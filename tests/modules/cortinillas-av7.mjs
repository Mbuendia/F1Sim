// AV7 — Cortinillas (Sprint 21). Contrato aprobado por el usuario el 25/12/2026 («Sí, empieza AV7»), con la maqueta
// docs/design/av7-cortinillas/index.html y las siete decisiones recomendadas de docs/design/av7-cortinillas/propuesta.md.
//  1. Cuándo. Cada cortinilla sale una vez y en su sitio. Ninguna sale en sprint, multijugador, carrera automática,
//     partida reanudada ni con el ajuste apagado.
//  2. Datos. Parrilla, situación en el campeonato, margen, victorias y ventaja por ronda coinciden con los del juego. El
//     ganador es el del podio, con sanciones y descalificaciones; el campeón y el de constructores, los del cierre. En
//     carrera libre no se inventa ronda ni campeonato. Vale para los 23 circuitos y los nombres más largos.
//  3. No tapan ni repiten. El muro y los fuegos acaban antes. La previa empieza en su segundo cero después de la
//     cortinilla. El podio, el dado y los avisos de abandono esperan.
//  4. Saltar. Botón visible desde el primer momento, de 44 px o más, y Escape. Una pulsación salta una sola pantalla,
//     aunque se deje la tecla apretada. Si el 3D falla o tarda, la cortinilla acaba en su tiempo y la partida sigue.
//  5. Se lee y no molesta. Con «reducir movimiento», imagen quieta con todos los datos. En escritorio y móvil nada se
//     corta, el texto mide 14 px o más y contrasta en los 10 equipos (4,5 a 1 o más). No hay más de tres destellos por
//     segundo. (Lo que solo se ve pintado lo mide `npm run cortinillas:medir` en Chrome y lo deja en medidas.json.)
//  6. Música. Suena la pista que ya toca en ese momento, sin cortes al pasar a la pantalla siguiente. Con el sonido
//     apagado no se crea audio.
//  7. Peso y motor. Van en su propio trozo, sin librerías nuevas. Paquete principal en 85 KB como mucho, modelos iguales,
//     resultados de carrera iguales y funciona sin conexión. La instalación se mide y se anota.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const src = f => (existsSync(f) ? readFileSync(f, 'utf8').replace(/\r\n/g, '\n') : '');
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(d => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name).replace(/\\/g, '/')]));
const text = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const lum = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
/** Un reloj de mentira: el tiempo pasa cuando lo dice la prueba. */
function fakeClock() {
  let now = 0, id = 0; const queue = new Map();
  return {
    set: (f, ms) => { queue.set(++id, { f, at: now + ms }); return id; }, clear: i => { queue.delete(i); }, get now() { return now; },
    async run(ms) { const end = now + ms; for (;;) { await flush(); const next = [...queue].filter(([, t]) => t.at <= end + 1e-6).sort((a, b) => a[1].at - b[1].at)[0]; if (!next) break; queue.delete(next[0]); now = next[1].at; next[1].f(); } now = end; await flush(); },
  };
}
const FILES = ['src/simulation/Curtains.ts', 'src/state/curtainStage.ts', 'src/settings/curtains.ts', 'src/components/CurtainHost.tsx', 'src/components/CurtainScreen.tsx', 'src/renderer/carLarge.ts', 'src/data/carLarge.json'];

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const exists = FILES.every(f => existsSync(f));
  const missing = () => assert(false, 'AV7: existen las cuentas (Curtains.ts), el turno (curtainStage.ts), el ajuste (curtains.ts), el sitio (CurtainHost.tsx), la pantalla (CurtainScreen.tsx) y los coches en grande (carLarge.ts y carLarge.json)', FILES.filter(f => !existsSync(f)).join(', '));
  const C = exists ? await load('/src/simulation/Curtains.ts') : null, S = exists ? await load('/src/state/curtainStage.ts') : null, app = src('src/App.tsx');
  const Screen = exists ? (await load('/src/components/CurtainScreen.tsx')).default : null;
  const paint = (card, still = false) => renderToStaticMarkup(createElement(Screen, { card, still, onSkip() {} }));

  const { OFFICIAL_CIRCUITS } = await load('/src/data/circuits.ts'), { TEAMS } = await load('/src/data/teams.ts'), { teamAccent } = await load('/src/data/teamAccents.ts');
  const { DRIVERS } = await load('/src/data/drivers.ts'), { teamFormFor } = await load('/src/data/seasons.ts'), { calendarFor } = await load('/src/data/calendar.ts');
  const champ = await load('/src/simulation/Championship.ts'), Season = await load('/src/simulation/Season.ts'), { classify } = await load('/src/simulation/RaceResult.ts');
  const contracts = await load('/src/simulation/Contracts.ts'), dev = await load('/src/simulation/DriverDevelopment.ts'), quick = await load('/src/simulation/QuickSim.ts');
  const { streamSeed } = await load('/src/simulation/Random.ts'), { regulationFor } = await load('/src/rules/regulations.ts'), { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts');

  /** Una temporada de 2026 corrida con la simulación rápida del juego. */
  const YEAR = 2026, form = teamFormFor(YEAR), roster = Object.values(contracts.rosterOf(contracts.startContracts(1, 0, YEAR))), byCode = Object.fromEntries(roster.map(d => [d.code, d]));
  const cars = quick.quickCars(roster, d => dev.baseAttributes(d), form, () => 0), calendar = calendarFor(YEAR);
  function season(seed) {
    let c = champ.emptyChampionship(); const states = [];
    for (const r of calendar) {
      const spec = OFFICIAL_CIRCUITS[r.circuitId];
      const go = (format, laps) => quick.quickRace({ cars, seed: streamSeed(seed, `${r.round}-${format}`), format, totalLaps: laps, lapLengthMeters: spec.lapLengthMeters, rain: false, teamName: id => form[id].name, points: regulationFor(YEAR).points });
      const before = c;
      if (r.sprint) c = champ.addRace(c, `${r.round}s`, r.circuitId, go('sprint', 20), 'sprint');
      const result = go('gp', spec.totalLaps), atGrid = c;
      c = champ.addRace(c, `${r.round}g`, r.circuitId, result, 'gp');
      states.push({ round: r, before, atGrid, result, after: c });
    }
    return { states, final: c };
  }
  const drivers = d => ({ code: d.code, firstName: d.firstName, lastName: d.lastName, number: d.number });
  const teamOf = id => ({ id, name: form[id].name, color: teamAccent(id) });
  /** La cortinilla del Gran Premio de una ronda, con los datos que le da el juego. */
  const gpCard = (circuitId, { state, own = ['mclaren'], free = false, sim = new RaceSimulation(circuitId) } = {}) => C.gpCurtain({
    circuit: OFFICIAL_CIRCUITS[circuitId], points: sim.activeTrack.points, round: free ? null : state.round.round, rounds: free ? null : calendar.length,
    championship: free ? null : state.atGrid, own: roster.filter(d => own.includes(d.teamId)).map((d, i) => ({ ...drivers(d), team: teamOf(d.teamId), start: 3 + i })),
  });
  const winnerCard = (state, { free = false, result = state.result, start = 2, playerTeam = 'mclaren', podium } = {}) => { const w = byCode[podium ?? result.rows[0].driverCode]; return C.winnerCurtain({
    circuit: OFFICIAL_CIRCUITS[state.round.circuitId], winner: { ...drivers(w), team: teamOf(w.teamId), start }, result, championship: free ? null : state.atGrid, own: w.teamId === playerTeam, car: { id: w.teamId, year: YEAR, livery: form[w.teamId].livery },
  }); };
  const championCard = (final, { playerTeam = 'mclaren' } = {}) => C.championCurtain({
    year: YEAR, championship: final, driver: code => ({ ...drivers(byCode[code]), id: byCode[code].id }), team: teamOf, place: id => OFFICIAL_CIRCUITS[id].location, playerTeam, car: id => ({ id, year: YEAR, livery: form[id].livery }),
  });

  await test('AV7.1: cada cortinilla sale una vez y en su sitio', async () => {
    if (!exists) return missing();
    const base = { on: true, mode: 'career', format: 'gp', shared: false, auto: false, resumed: false, seen: false, counts: true, last: true }, kinds = ['gp', 'ganador', 'campeon'];
    assert(kinds.every(k => C.curtainDue(k, base)), 'AV7: en el Gran Premio de una partida salen la entrada, el ganador y, en la última carrera, el campeón');
    const never = { 'en el sprint': { format: 'sprint' }, 'en multijugador': { shared: true }, 'en la carrera automática': { auto: true }, 'al reanudar': { resumed: true }, 'con el ajuste apagado': { on: false }, 'dos veces': { seen: true } };
    const leaks = Object.entries(never).flatMap(([name, change]) => kinds.filter(k => C.curtainDue(k, { ...base, ...change })).map(k => `${k} ${name}`));
    assert(leaks.length === 0, 'AV7: ninguna sale en sprint, multijugador, carrera automática, al reanudar, con el ajuste apagado ni por segunda vez', leaks.join(', '));
    assert(C.curtainDue('gp', { ...base, mode: 'free', counts: false, last: false }) && C.curtainDue('ganador', { ...base, mode: 'free', counts: false, last: false }) && !C.curtainDue('campeon', { ...base, mode: 'free' })
      && !C.curtainDue('campeon', { ...base, last: false }) && !C.curtainDue('campeon', { ...base, counts: false }), 'AV7: en carrera libre salen la entrada y el ganador; el campeón, solo al salir de la última carrera de la temporada');
    const { readCurtainsOn, writeCurtainsOn, CURTAINS_KEY } = await load('/src/settings/curtains.ts'), store = new Map(), storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
    const first = readCurtainsOn(storage), broken = readCurtainsOn({ getItem() { throw new Error('sin permiso'); }, setItem() {} });
    writeCurtainsOn(storage, false); const off = readCurtainsOn(storage), kept = store.get(CURTAINS_KEY); writeCurtainsOn(storage, true);
    const SettingsScreen = (await load('/src/components/SettingsScreen.tsx')).default;
    assert(first && broken && !off && kept === 'no' && readCurtainsOn(storage) && typeof SettingsScreen === 'function' && /label="Cortinillas"[\s\S]{0,260}label: 'Sí'[\s\S]{0,60}label: 'No'/.test(src('src/components/SettingsScreen.tsx')), 'AV7: «Cortinillas: Sí / No» en Ajustes, encendidas de serie, y se recuerda');
    // En su sitio: la entrada, al confirmar el plan; el ganador, cuando ya toca el podio; el campeón, al salir de la carrera.
    const plan = app.slice(app.indexOf('const handlePlanConfirm'), app.indexOf('const handleStartFormationLap')), home = app.slice(app.indexOf('const handleGoHome'), app.indexOf('const goHomeNow'));
    assert(/curtainStage\.play\(/.test(plan) && plan.indexOf('curtainStage.play(') < plan.indexOf('openStartRadio()') && /curtainStage\.play\([\s\S]*goHomeRef\.current\(\)/.test(home) && (app.match(/curtainStage\.play\(/g) ?? []).length === 3
      && ['gp', 'ganador', 'campeon'].every(k => new RegExp(`curtainDue\\('${k}'`).test(app)), 'AV7: el juego las pone tras el plan de carrera, antes del podio y al salir de la última carrera, y en ningún sitio más');
    assert(/autoRan\.current = true/.test(app) && /resumed: !sawRunning\.current/.test(app), 'AV7: el juego sabe si la carrera ha sido automática y si se ha abierto ya acabada');
  });

  await test('AV7.2: los datos son los del juego', async () => {
    if (!exists) return missing();
    const { states, final } = season(7), bad = [];
    for (const state of [states[0], states[1], states[11], states.at(-1)]) {
      const card = gpCard(state.round.circuitId, { state }), table = champ.driverStandings(state.atGrid), lead = table[0]?.points ?? 0;
      if (card.label !== `Ronda ${state.round.round} de ${calendar.length}` || !same(card.own.map(o => o.start), ['P3', 'P4'])) bad.push(`${state.round.round}: ${card.label} ${card.own.map(o => o.start)}`);
      for (const o of card.own) {
        const i = table.findIndex(r => r.driverCode === o.code), mine = table[i]?.points ?? 0;
        const note = !state.atGrid.races.length ? 'Primera carrera del año' : i === 0 ? (mine > table[1].points ? `Líder del campeonato, con ${mine - table[1].points} de ventaja` : 'Líder del campeonato, empatado') : lead === mine ? `${i + 1}.º del campeonato, empatado` : `${i + 1}.º del campeonato, a ${lead - mine} ${lead - mine === 1 ? 'punto' : 'puntos'}`;
        if (o.note !== note) bad.push(`${o.code}: ${o.note} ≠ ${note}`);
      }
    }
    assert(bad.length === 0, 'AV7: la ronda, el puesto de salida y la situación en el campeonato son los del juego, también en la primera carrera', bad.join(' | '));

    const state = states[11], w = winnerCard(state), wins = states.slice(0, 12).filter(s => s.result.rows[0].driverCode === state.result.rows[0].driverCode).length, [a, b] = state.result.rows;
    const facts = Object.fromEntries(w.facts.map(f => [f.label, f.value])), second = byCode[b.driverCode].lastName;
    assert(w.driver.last === byCode[a.driverCode].lastName && facts['Su puesto de salida'] === 'P2' && facts[`Sobre ${second}`] === `${(b.timeSec - a.timeSec).toFixed(3).replace('.', ',')} s` && facts['Victoria del año'] === `${wins}.ª`,
      'AV7: el ganador, de dónde salía, su margen y cuántas victorias lleva son los del resultado y el campeonato', JSON.stringify(w.facts));
    // Con sanción y descalificación: el primero en la meta no gana; gana el del podio.
    const entry = (code, i, extra = {}) => { const d = byCode[code]; return { carId: i, driverCode: code, driverName: `${d.firstName} ${d.lastName}`, teamId: d.teamId, teamName: form[d.teamId].name, laps: 50, timeSec: 5000 + i * 2, penaltySec: 0, retired: false, dsq: false, progress: 50, ...extra }; };
    const codes = roster.slice(0, 12).map(d => d.code), rows = classify(codes.map((code, i) => entry(code, i, i === 0 ? { dsq: true } : i === 1 ? { penaltySec: 5 } : {})), { totalLaps: 50, sprint: false, neutralized: false, leaderLaps: 50 });
    const punished = winnerCard(state, { result: { ...state.result, rows }, start: 1 });
    assert(rows[0].driverCode === codes[2] && punished.driver.last === byCode[codes[2]].lastName && punished.facts.some(f => f.value === '2,000 s' && f.label === `Sobre ${byCode[rows[1].driverCode].lastName}`) && punished.facts.some(f => f.value === 'P1' && /pole/.test(f.label)),
      'AV7: con una descalificación y una sanción, gana el del podio y el margen es el del resultado', JSON.stringify([rows.slice(0, 3).map(r => r.driverCode), punished.facts]));
    const lapped = winnerCard(state, { result: { ...state.result, rows: [rows[0], { ...rows[1], laps: 49 }] } }), box = winnerCard(state, { start: null });
    assert(lapped.facts.some(f => f.value === '1 vuelta') && box.facts.some(f => f.value === 'Pit lane'), 'AV7: con el segundo doblado, el margen va en vueltas; si salió desde el pit lane, lo dice', JSON.stringify([lapped.facts, box.facts]));

    // El campeón, contra el cierre de temporada del juego y contra la cuenta hecha aparte.
    const closing = Season.closeSeason({ championship: final, components: (await load('/src/simulation/ComponentPool.ts')).emptyComponents(), program: (await load('/src/simulation/Development.ts')).emptyProgram(), archive: [], season: { ...Season.emptySeason(YEAR), form } }).summary;
    const card = championCard(final), code = closing.champion, gps = final.races.filter(r => r.format === 'gp'), place = (race, p) => race.rows.find(r => r.driverCode === code)?.position <= p && race.rows.find(r => r.driverCode === code)?.position != null;
    const lead = states.map(s => { const t = champ.driverStandings(s.after), mine = t.find(r => r.driverCode === code).points; return mine - Math.max(...t.filter(r => r.driverCode !== code).map(r => r.points)); });
    assert(`${card.driver.first} ${card.driver.last}` === closing.championName && card.makers.name === closing.constructorsChampion && card.points === closing.championPoints && card.year === closing.year && same(card.lead, lead) && card.lead.at(-1) === closing.drivers[0].points - closing.drivers[1].points,
      'AV7: el campeón, sus puntos y el campeón de constructores son los del cierre de temporada, y la ventaja de cada ronda, la del campeonato (con los puntos del sprint)', JSON.stringify([card.driver, closing.championName, card.lead, lead]));
    assert(card.wins.length === gps.filter(r => place(r, 1)).length && same(card.wins, states.map((s, i) => (s.result.rows[0].driverCode === code ? i : -1)).filter(i => i >= 0)) && card.figures.includes(`${card.points} puntos`) && card.figures.includes(`${gps.filter(r => place(r, 3)).length} podio`), 'AV7: las victorias y los podios del campeón son los de sus Grandes Premios', card.figures);

    // Carrera libre: ni ronda ni campeonato.
    const free = gpCard('monza', { free: true }), freeWin = winnerCard(state, { free: true }), words = text(paint(free) + paint(freeWin));
    assert(free.label === 'Carrera libre' && !/Ronda|campeonato|puntos|Victoria del año/i.test(words), 'AV7: en carrera libre no se inventa ronda ni campeonato', words);

    // Los 23 circuitos: su nombre entero y su trazado, desde la línea de meta y en el sentido de la carrera.
    const ids = [...new Set(Object.keys(OFFICIAL_CIRCUITS))], wrong = [];
    for (const id of ids) {
      const sim = new RaceSimulation(id), c = gpCard(id, { free: true, sim }), pts = sim.activeTrack.points, xs = pts.map(p => p.x), ys = pts.map(p => p.y), k = 1000 / Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
      const nums = c.outline.path.match(/-?[\d.]+/g).map(Number), start = [(pts[0].x - Math.min(...xs)) * k, (pts[0].y - Math.min(...ys)) * k], name = c.title.map(t => t.text).join(' ').replace("d' ", "d'");
      const inside = nums.every((v, i) => v >= -0.1 && v <= (i % 2 ? c.outline.height : c.outline.width) + 0.6);
      if (name !== OFFICIAL_CIRCUITS[id].officialGpName || Math.hypot(nums[0] - start[0], nums[1] - start[1]) > 0.2 || !inside || nums.length < 200 || Math.max(c.outline.width, c.outline.height) !== 1000 || !c.title.some(t => t.big)) wrong.push(`${id}: ${name}`);
    }
    assert(ids.length >= 23 && wrong.length === 0, 'AV7: en los 23 circuitos, el nombre oficial del Gran Premio y el trazado del juego', wrong.join(', '));
    // Nadie se queda sin nombre: todos los pilotos, tal cual en la cortinilla.
    const lost = Object.values(DRIVERS).filter(d => !text(paint({ ...w, driver: { first: d.firstName, last: d.lastName, number: d.number } })).includes(d.lastName)).map(d => d.lastName);
    assert(lost.length === 0, 'AV7: el apellido de cada piloto sale entero', lost.join(', '));
  });

  await test('AV7.3: no tapan ni repiten', async () => {
    if (!exists) return missing();
    assert(/const podiumReady = isFinished && podiumCars\.length >= 3 && !partyHold;/.test(app) && /const winnerDue = podiumReady && [^;]*curtainDue\('ganador'/.test(app), 'AV7: la cortinilla del ganador no toca hasta que acaban el muro y los fuegos');
    assert(/isFinished && podiumCars\.length >= 3 && !partyHold && !winnerDue && \(\s*<PodiumModal/.test(app) && /notification=\{winnerDue \? null : activeDnf\}/.test(app) && /\{!winnerDue && ownLuckEvent && activeLuckEvent && !partyCut && \(/.test(app),
      'AV7: el podio, los avisos de abandono y el dado esperan a la cortinilla del ganador');
    assert(/preRace && !entryCurtain && \(\s*<Suspense[^>]*>\s*<PreRaceScreen/.test(app) && /preRace=\{preRace\?\.run \?\? null\}/.test(app), 'AV7: mientras dura la entrada, la parrilla se va cargando detrás y la pantalla de la previa espera');
    const { createPreRaceRun } = await load('/src/scene3d/preRaceRun.ts'), { preRaceScript } = await load('/src/simulation/PreRace.ts'), clock = fakeClock(), stage = S.createCurtainStage({ load: async () => {}, timers: clock });
    const run0 = createPreRaceRun(preRaceScript('gp'), 1, 1, false), order = [], { states } = season(7), card = gpCard('monza', { free: true });
    const end = stage.play(card, { covered: () => order.push(['tapa', clock.now]), reveal: () => order.push(['destapa', clock.now]) }).then(r => order.push(['fin', clock.now, r]));
    await clock.run(C.CURTAIN_SECONDS.gp * 1000 + 500); await end;
    const at = Object.fromEntries(order.map(([k, t]) => [k, t / 1000]));
    assert(same(order.map(o => o[0]), ['tapa', 'destapa', 'fin']) && order[2][2] === 'vista' && Math.abs(at.tapa - C.BLADE_SECONDS) < 0.02 && Math.abs(at.destapa - (C.CURTAIN_SECONDS.gp - C.BLADE_SECONDS)) < 0.06 && Math.abs(at.fin - C.CURTAIN_SECONDS.gp) < 0.1 && run0.t === 0,
      'AV7: la pantalla de antes se va cuando la cuchilla la tapa, la siguiente se pone cuando vuelve a tapar y la previa sigue en su segundo cero al acabar', JSON.stringify(order));
    assert(same(C.CURTAIN_SECONDS, { gp: 5, ganador: 4.6, campeon: 8 }), 'AV7: 5 s la entrada, 4,6 s el ganador y 8 s el campeón', JSON.stringify(C.CURTAIN_SECONDS));
    // Una detrás de otra, nunca a la vez.
    const seen = [], two = [stage.play(card, { covered: () => seen.push('a') }), stage.play(winnerCard(states[0]), { covered: () => seen.push('b') })];
    await clock.run(1000); const during = [...seen]; await clock.run(12000); await Promise.all(two);
    assert(same(during, ['a']) && same(seen, ['a', 'b']) && stage.current() === null, 'AV7: dos cortinillas nunca van a la vez y al acabar no queda nada encima', JSON.stringify([during, seen]));
  });

  await test('AV7.4: saltar', async () => {
    if (!exists) return missing();
    const { states, final } = season(7), all = [gpCard('monza', { free: true }), winnerCard(states[0]), championCard(final)], css = src('src/components/CurtainScreen.module.css');
    const buttons = all.flatMap(card => [false, true].map(still => (paint(card, still).match(/<button[^>]*type="button"[^>]*>Saltar/g) ?? []).length)), rule = /\.skip\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    assert(buttons.every(n => n === 1) && /min-height:\s*var\(--toque\)/.test(rule) && !/animation|opacity|visibility|display:\s*none/.test(rule), 'AV7: «Saltar» está desde el primer momento, mide 44 px o más y no entra con ninguna animación', JSON.stringify(buttons));
    const setup = () => { const clock = fakeClock(), stage = S.createCurtainStage({ load: async () => {}, timers: clock }); return { clock, stage, keys: S.createKeyGuard(stage), log: [] }; };
    const press = (key, repeat = false) => { const e = { key, repeat, ctrlKey: false, metaKey: false, altKey: false, prevented: false, stopped: false, preventDefault() { e.prevented = true; }, stopImmediatePropagation() { e.stopped = true; } }; return e; };
    const bad = [];
    for (const at of [0, 100, 900, 4500]) for (const card of all) {
      const { clock, stage, keys, log } = setup(), end = stage.play(card, { covered: () => log.push('tapa'), reveal: () => log.push('destapa') }).then(r => log.push(r));
      await flush(); await clock.run(at); keys.down(press('Escape')); await clock.run(1); await end;
      if (!same(log, ['tapa', 'destapa', 'saltada']) || stage.current()) bad.push(`${card.kind} a ${at} ms: ${log}`);
    }
    assert(bad.length === 0, 'AV7: con Escape se quita en cualquier momento, y la partida recibe lo mismo que si se hubiera visto entera', bad.join(' | '));
    for (const key of ['Escape', 'Enter', ' ']) {
      const { clock, stage, keys } = setup(), one = stage.play(all[0]); await clock.run(500);
      const downs = [press(key), press(key, true), press(key, true)]; keys.down(downs[0]); await clock.run(50); await one;
      const two = stage.play(all[1]); await clock.run(50); downs.slice(1).forEach(e => keys.down(e)); await clock.run(50);
      const stays = stage.current()?.card.kind === 'ganador', held = downs.every(e => e.prevented && e.stopped); keys.up(press(key)); keys.down(press(key)); await clock.run(1);
      assert(stays && held && stage.current() === null, `AV7: con «${key === ' ' ? 'Espacio' : key}» apretada se salta una sola pantalla; al soltar y volver a pulsar, la siguiente`, JSON.stringify({ stays, held }));
      await clock.run(9000); await two;
      // Y tras la última, la tecla que sigue apretada no llega a la pantalla del juego que viene (la previa, el podio).
      const three = stage.play(all[0]); await clock.run(500); keys.down(press(key)); await clock.run(1); await three;
      const after = press(key, true), fresh = press(key); keys.down(after); keys.up(press(key)); keys.down(fresh);
      assert(after.prevented && after.stopped && !fresh.prevented && !fresh.stopped, 'AV7: la tecla que sigue apretada no salta también la pantalla que viene detrás');
    }
    { const { clock, stage, keys } = setup(), end = stage.play(all[0]); await clock.run(500); const space = press('p'), idle = setup().keys, free = press('p'); keys.down(space); idle.down(free);
      assert(space.stopped && stage.current() !== null && !free.stopped, 'AV7: los atajos de la carrera no se disparan debajo de la cortinilla y vuelven al acabar'); stage.skip(); await end; }
    // Si algo falla o tarda, la partida sigue.
    const outcomes = {};
    for (const [name, loader] of [['falla', async () => { throw new Error('sin red'); }], ['no llega', () => new Promise(() => {})]]) {
      const clock = fakeClock(), stage = S.createCurtainStage({ load: loader, timers: clock }), log = [], end = stage.play(all[0], { covered: () => log.push('tapa'), reveal: () => log.push('destapa') }).then(r => log.push(r)); await clock.run(2000); await end; outcomes[name] = [log, stage.current()];
    }
    assert(Object.values(outcomes).every(([log, left]) => same(log, ['tapa', 'destapa', 'sin cortinilla']) && left === null), 'AV7: si la cortinilla no se puede cargar o tarda más de lo que se espera, la partida sigue sin ella', JSON.stringify(outcomes));
    { const clock = fakeClock(), stage = S.createCurtainStage({ load: async () => {}, timers: clock }), log = [], end = stage.play(all[0], { covered: () => { log.push('tapa'); throw new Error('el 3D falla'); }, reveal: () => log.push('destapa') }).then(r => log.push(r)); await clock.run(6000); await end;
      assert(same(log, ['tapa', 'destapa', 'vista']) && !/has3d|loading/.test(src('src/state/curtainStage.ts') + src('src/components/CurtainHost.tsx') + src('src/components/CurtainScreen.tsx')), 'AV7: si la pantalla de detrás falla o tarda, la cortinilla acaba en su tiempo: no espera al 3D', JSON.stringify(log)); }
    assert(/getDerivedStateFromError/.test(src('src/components/CurtainHost.tsx')) && /curtainStage\.skip\(\)/.test(src('src/components/CurtainHost.tsx')), 'AV7: si la cortinilla falla al pintarse, se quita sola');
  });

  await test('AV7.5: se lee y no molesta', async () => {
    if (!exists) return missing();
    const { states, final } = season(7), css = src('src/components/CurtainScreen.module.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const all = [gpCard('monza', { state: states[11] }), winnerCard(states[11]), championCard(final)], lost = [];
    for (const card of all) if (text(paint(card, true)) !== text(paint(card, false))) lost.push(card.kind);
    assert(lost.length === 0 && all.every(card => /data-quieta="true"/.test(paint(card, true))) && /\[data-quieta='true'\][^{]*\*[^{]*\{[^}]*animation:\s*none\s*!important/.test(css), 'AV7: con «reducir movimiento», imagen quieta con los mismos datos', lost.join(', '));
    const clock = fakeClock(), stage = S.createCurtainStage({ load: async () => {}, timers: clock }), log = [], end = stage.play(all[0], { covered: () => log.push(clock.now), reveal: () => log.push(clock.now) }, { still: true }).then(() => log.push(clock.now)); await clock.run(9000); await end;
    assert(same(C.CURTAIN_STILL_SECONDS, { gp: 3, ganador: 3, campeon: 5 }) && log[0] === 0 && log[2] === 3000, 'AV7: quieta, dura 3 s (5 s el campeón) y se quita sola', JSON.stringify(log));
    const ratios = Object.keys(TEAMS).map(id => { const color = teamAccent(id); return [id, contrast(color, C.inkOn(color))]; }), any = Array.from({ length: 256 }, (_, i) => `#${i.toString(16).padStart(2, '0').repeat(3)}`).every(c => contrast(c, C.inkOn(c)) >= 4.5);
    assert(ratios.length === 10 && ratios.every(([, r]) => r >= 4.5) && any, 'AV7: el texto sobre el color de los 10 equipos contrasta 4,5 a 1 o más, y también con un color propio', JSON.stringify(ratios.map(([id, r]) => [id, +r.toFixed(1)])));
    // Lo pintado: medido en Chrome por `npm run cortinillas:medir`, con la huella de lo que se midió.
    const file = 'docs/design/av7-cortinillas/juego/medidas.json', m = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {}, h = createHash('sha256');
    for (const f of ['src/components/CurtainScreen.tsx', 'src/components/CurtainScreen.module.css', 'src/simulation/Curtains.ts']) h.update(src(f));
    assert(m.huella === h.digest('hex'), 'AV7: las medidas en Chrome son de las cortinillas de hoy (si no, `npm run cortinillas:medir`)', m.huella ? 'medidas de otra versión' : 'sin medir');
    assert(m.textos >= 1500 && m.cortados === 0 && m.letraMin >= 14 && m.pantallas?.some(p => p.w >= 1280) && m.pantallas?.some(p => p.w <= 390) && m.circuitos >= 23 && m.equipos === 10, 'AV7: en escritorio y móvil nada se corta y el texto mide 14 px o más, en los 23 circuitos, los 10 equipos y los nombres más largos', JSON.stringify({ ...m, huella: undefined }));
    assert(m.saltarMin >= 44 && m.contrasteMin >= 4.5, 'AV7: «Saltar» mide 44 px o más y el texto pintado contrasta 4,5 a 1 o más', JSON.stringify([m.saltarMin, m.contrasteMin]));
    assert(m.destellosPorSegundo <= 3 && (css.match(/infinite/g) ?? []).length <= 1, 'AV7: no hay más de tres destellos por segundo', String(m.destellosPorSegundo));
  });

  await test('AV7.6: la música que ya toca', async () => {
    if (!exists) return missing();
    const { musicScene } = await load('/src/audio/music.ts'), at = (view, extra) => musicScene({ view, preRace: false, podium: false, seasonEnd: false, ...extra });
    const call = /musicScene\((\{[^}]*\})\)/.exec(app)?.[1] ?? '';
    const scene = state => { const keys = ['currentView', 'preRace', 'entryCurtain', 'isFinished', 'podiumCars', 'partyHold', 'seasonEnd', 'titleMusic']; return musicScene(new Function(...keys, `return (${call});`)(...keys.map(k => ({ currentView: 'race', preRace: null, entryCurtain: false, isFinished: false, podiumCars: [], partyHold: false, seasonEnd: null, titleMusic: false, ...state })[k]))); };
    const three = [1, 2, 3];
    const steps = { entrada: [scene({ entryCurtain: true }), scene({ entryCurtain: true, preRace: {} }), scene({ preRace: {} })], ganador: [scene({ isFinished: true, podiumCars: three, partyHold: true }), scene({ isFinished: true, podiumCars: three })], campeon: [scene({ currentView: 'report', titleMusic: true }), scene({ currentView: 'home', titleMusic: true }), scene({ currentView: 'home', seasonEnd: {} }), scene({ currentView: 'home' })] };
    assert(same(steps, { entrada: ['previa', 'previa', 'previa'], ganador: [null, 'podio'], campeon: ['final', 'final', 'final', 'menu'] }) && at('race') === null, 'AV7: la entrada suena con la previa, el ganador con el podio y el campeón con el final de temporada, y la pantalla siguiente sigue con la misma pista', JSON.stringify(steps));
    const code = FILES.filter(f => f.endsWith('.ts') || f.endsWith('.tsx')).map(src).join('\n');
    assert(!/AudioContext|new Audio\b|audio\.play|\.m4a|sounds?['"/]/.test(code), 'AV7: las cortinillas no crean audio propio: con el sonido apagado no hay ninguno');
  });

  await test('AV7.7: su propio trozo, sin librerías y con el motor igual', async () => {
    if (!exists) return missing();
    const sources = walk('src').filter(f => /\.(ts|tsx)$/.test(f)), importers = mod => sources.filter(f => src(f).split('\n').some(line => new RegExp(`^(import|export)\\s+[^;]*from\\s+['"][^'"]*/${mod}['"]`).test(line) && !/^import\s+type\b/.test(line)));
    const leaks = [...importers('CurtainScreen'), ...importers('carLarge').filter(f => f !== 'src/components/CurtainScreen.tsx')];
    assert(leaks.length === 0 && /import\('\.\.\/components\/CurtainScreen'\)|import\('\.\/CurtainScreen'\)/.test(src('src/components/CurtainHost.tsx') + src('src/state/curtainStage.ts')) && !/[Cc]urtain/.test(src('src/Root.tsx') + src('src/main.tsx')), 'AV7: las cortinillas van en su propio trozo y el paquete principal no las nombra', leaks.join(', '));
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')), deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    assert(!deps.some(d => /remotion|lottie|gsap|framer|motion/.test(d)), 'AV7: ninguna librería nueva', deps.join(', '));
    const budget = JSON.parse(readFileSync('docs/perf/presupuesto.json', 'utf8')), offline = src('scripts/vite-offline.mjs'), index = JSON.parse(readFileSync('src/data/carLarge.json', 'utf8')).coches, files = existsSync('public/retratos-grandes') ? readdirSync('public/retratos-grandes') : [];
    assert(budget.limits.mainBundleKB === 85 && budget.limits.modelsKB === 3686 && typeof budget.notaAV7 === 'string' && /\d/.test(budget.notaAV7), 'AV7: el paquete principal sigue en 85 KB (PF8.2 lo mide compilando), los modelos no cambian y la instalación va con su cifra medida', JSON.stringify([budget.limits, budget.notaAV7]));
    // Los coches en grande: los de 2023 a 2026 y los de la carrera libre, con la livery de hoy y dentro de la instalación.
    const { premadeLargeCar } = await load('/src/renderer/carLarge.ts'), { seasonPortraitJobs, PORTRAIT_YEARS } = await load('/src/data/seasonPortraits.ts'), { carLivery } = await load('/src/data/liveries.ts');
    const jobs = [...PORTRAIT_YEARS.flatMap(y => seasonPortraitJobs(y)).map(j => ({ id: j.id, year: j.year, livery: j.livery })), ...Object.values(TEAMS).map(t => ({ id: t.id, year: null, livery: carLivery(t) }))], urls = jobs.map(j => premadeLargeCar(j, '/')), gone = urls.filter(u => !u || !existsSync(`public${u}`)).length;
    const bytes = files.reduce((n, f) => n + statSync(`public/retratos-grandes/${f}`).size, 0), own = premadeLargeCar({ ...jobs[0], livery: { ...jobs[0].livery, primary: '#123456' } }, '/');
    assert(jobs.length === 50 && gone === 0 && new Set(urls).size === 50 && files.length === 50 && Object.keys(index).length === 50 && own === undefined && bytes < 1300 * 1024 && !/retratos-grandes/.test(offline), 'AV7: los coches en grande son los de hoy, van dentro de la instalación y una livery propia no usa el de serie', JSON.stringify({ coches: jobs.length, faltan: gone, archivos: files.length, kb: Math.round(bytes / 1024) }));
    const race0 = ['src/simulation/RaceSimulation.ts', 'src/simulation/RejoinModel.ts', 'src/simulation/TireModel.ts', 'src/simulation/Setup.ts', 'src/simulation/WeatherModel.ts', 'src/simulation/TrackTemperature.ts', 'src/simulation/WeatherForecast.ts',
      ...readdirSync('src/simulation/race').filter(f => f.endsWith('.ts')).sort().map(f => `src/simulation/race/${f}`)];
    const views = ['src/engine/RaceView.ts', 'src/engine/engineCore.ts', 'src/engine/engine.worker.ts', 'src/simulation/PowertrainModel.ts'];
    const sha = list => { const h = createHash('sha256'); for (const f of list) h.update(src(f)); return h.digest('hex'); };
    // [DC1, 01/01/2027] Huella nueva, con el visto bueno del usuario: la grúa retira el coche y el Safety Car se va con ella.
    // [DC5, 01/01/2027] Y otra, con el visto bueno del usuario («Sí, apruébalas»): los errores de pilotaje pasan a las curvas y se puede elegir cuántos hay (antes 2ce4e374…).
    assert(sha(race0) === '8bfe53c6a704aebaccc6ed6eaf11adc7b0cc12179793a4e278f62ca8ca7371c6' && sha(views) === '0fb75e76182efd4bbf2afb5dbf4366ea7bc184cb9d33080c9257772c3dc7771d', 'AV7: el motor de carrera y sus vistas no cambian (las huellas de GP6 y AV1)');
  });
}
