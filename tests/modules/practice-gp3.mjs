// GP3 — Libres que cambian el fin de semana (Sprint 20). Contrato aprobado por el usuario el 11/12/2026 («Empieza»), con
// la maqueta docs/design/gp-maquetas/gp3-libres.html aprobada el mismo día. Decisiones aprobadas: el coste de estar lejos
// del setup ideal es el que ya da el motor (no se toca el motor); cada sesión de «buscar el setup» deja montado un ajuste
// un punto más cerca del ideal.
//  1. Sesiones: tres (una en la sprint), en orden y sin repetir; cada una suma sus kilómetros a todos y gasta un juego
//     por piloto, el de su programa (setup y simulación de clasificación, blando; tanda larga, el elegido); los rivales
//     hacen las suyas; misma semilla, mismo resultado; se guarda con la partida y las de antes se leen.
//  2. Setup: acierto 100 % en el ideal (el más rápido de la tabla del motor) y 0 % en el peor, siempre a más cuanto
//     menos se pierde; una sesión de setup mueve un ajuste un punto (el que más gana) y el acierto no baja; cada sesión
//     de setup acota más y el ideal sigue dentro; la pista de cada ajuste conocido es la buena; la pérdida es la real.
//  3. Tanda larga y plan: lo medido es la vida real; lo estimado, dentro del margen, que se estrecha con más tandas;
//     sin libres, el margen más ancho; el plan del debrief y el de la carrera profesional usan esas curvas; la carrera
//     libre, las de siempre; «Usar este plan» hace que el plan de carrera arranque con él.
//  4. Clasificación y espionaje: el puesto real cae dentro del margen (4, 3 y 2 con 1, 2 y 3 simulaciones) y la
//     distancia a la pole es la real, con el setup que lleva cada coche; los espiados a fondo, exactos, con su ritmo en
//     tanda larga; los no espiados, con más margen.
//  5. Pantallas: línea FP1 · FP2 · FP3; tarjetas de programa con el juego que gastan; «Empezar la FPn»; lo que sabes
//     (acierto, ingeniero y degradación); sesión con tabla, reloj, garaje e «Ir al final de la sesión»; debrief al acabar
//     el viernes con plan, «Usar este plan», setup y dos gráficas con su «i»; móvil.
//  6. Peso y regresiones: pantallas cargadas aparte; el motor no cambia; sin imágenes ni vídeos nuevos; T4.13, GP1, V9,
//     T4.5, MD16, ES1, ES3, T4.21, R49, PW8, PF8 y GP2 siguen en la batería (se comprueba corriendo esos módulos).
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ');
const count = (html, re) => (html.match(re) ?? []).length;
const noop = () => {};
const same = (a, b) => a.wing === b.wing && a.stiffness === b.stiffness && a.gearing === b.gearing;
const KEYS = ['wing', 'stiffness', 'gearing'];

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const practice = await load('/src/simulation/Practice.ts');
  const season = await load('/src/simulation/Season.ts');
  const hub = await load('/src/simulation/Hub.ts');
  const spy = await load('/src/simulation/Spy.ts');
  const racePlan = await load('/src/utils/racePlan.ts');
  const { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts');
  const { tyreLifeLaps, TYRE_CURVES } = await load('/src/data/tyreCurves.ts');
  const { optimizeStrategy } = await load('/src/simulation/StrategyOptimizer.ts');
  const { NEUTRAL_SETUP, SETUP_RANGE } = await load('/src/simulation/Setup.ts');
  const render = async (path, name, props) => renderToStaticMarkup(createElement((await load(path))[name], props));

  const circuitId = 'barcelona', totalLaps = 66;
  const sim = new RaceSimulation(circuitId);
  const setups = practice.allSetups();
  const TEAM = sim.cars[0].driver.teamId;
  const [A, B] = sim.cars.filter(car => car.driver.teamId === TEAM).map(car => car.driver.id);
  const drivers = sim.cars.map((car, index) => ({
    driverId: car.driver.id, code: car.driver.code, teamId: car.driver.teamId, simulatorLevel: 1 + (index % 5),
    lapTable: sim.setupLapTable(car.driver.id, setups), tyreWear: car.technical?.tyreWear ?? 1,
  }));
  const driver = id => drivers.find(d => d.driverId === id);
  const table = id => driver(id).lapTable;
  const lapOf = (id, setup) => table(id).find(entry => same(entry.setup, setup)).lapSec;
  const ranked = id => [...table(id)].sort((a, b) => a.lapSec - b.lapSec);
  const teamOf = Object.fromEntries(drivers.map(d => [d.driverId, d.teamId]));
  const rivals = drivers.filter(d => d.teamId !== TEAM);
  const lapLength = sim.activeTrack.lapLengthMeters;
  const input = (programs, extra = {}) => ({ round: 9, seed: 4242, sprintWeekend: false, lapLengthMeters: lapLength, circuitId, drivers, programs, ...extra });
  const sessionKm = Math.round(practice.PRACTICE.LAPS_PER_SESSION * lapLength / 100) / 10;
  const total = use => use.soft + use.medium + use.hard;

  // Un fin de semana entero: A busca el setup, simula la clasificación y hace una tanda larga con medio; B, tanda
  // larga con duro, setup y simulación.
  const start = { [A]: { ...NEUTRAL_SETUP }, [B]: { wing: 2, stiffness: -2, gearing: 2 } };
  const s1 = practice.runPracticeSession(input({ [A]: 'setup', [B]: 'tanda-larga' }, { compounds: { [B]: 'hard' }, setups: start }), null);
  const s2 = practice.runPracticeSession(input({ [A]: 'clasificacion', [B]: 'setup' }, { setups: s1.setups }), s1);
  const s3 = practice.runPracticeSession(input({ [A]: 'tanda-larga', [B]: 'clasificacion' }, { compounds: { [A]: 'medium' }, setups: s2.setups }), s2);

  await test('GP3.1: sesiones una a una', () => {
    assert(s1.sessions === 3 && s1.done === 1 && s1.log.length === 1 && s1.log[0].session === 1 && practice.remainingSessions(s1) === 2,
      'GP3: la FP1 es la primera de tres', `${s1.done}/${s1.sessions}`);
    assert(Object.keys(s1.km).length === 20 && Object.values(s1.km).every(km => Math.abs(km - sessionKm) < 0.06),
      'GP3: cada sesión suma sus kilómetros a los veinte coches', `${Object.values(s1.km)[0]} km`);
    assert(s1.tyreUse[A].soft === 1 && total(s1.tyreUse[A]) === 1 && s1.tyreUse[B].hard === 1 && total(s1.tyreUse[B]) === 1,
      'GP3: buscar el setup gasta un blando y la tanda larga, el compuesto elegido', JSON.stringify([s1.tyreUse[A], s1.tyreUse[B]]));
    assert(rivals.every(d => total(s1.tyreUse[d.driverId]) === 1) && rivals.every(d => total(s3.tyreUse[d.driverId]) === 3),
      'GP3: los rivales también gastan un juego por sesión');
    assert(s3.done === 3 && s3.log.map(l => l.session).join() === '1,2,3' && Object.values(s3.km).every(km => Math.abs(km - 3 * sessionKm) < 0.15)
      && s3.tyreUse[A].soft === 2 && s3.tyreUse[A].medium === 1 && s3.tyreUse[B].hard === 1 && s3.tyreUse[B].soft === 2,
      'GP3: las tres sesiones suman sus kilómetros y sus juegos', JSON.stringify([s3.tyreUse[A], s3.tyreUse[B]]));
    const again = practice.runPracticeSession(input({ [A]: 'setup', [B]: 'setup' }, { setups: s3.setups }), s3);
    assert(JSON.stringify(again) === JSON.stringify(s3) && practice.remainingSessions(s3) === 0, 'GP3: hechas las tres, no se repite ninguna');
    const twin = practice.runPracticeSession(input({ [A]: 'setup', [B]: 'tanda-larga' }, { compounds: { [B]: 'hard' }, setups: start }), null);
    assert(JSON.stringify(twin) === JSON.stringify(s1), 'GP3: misma semilla, misma sesión');
    const P = { [A]: 'setup', [B]: 'tanda-larga' };
    let folded = null;
    for (let i = 0; i < 3; i++) folded = practice.runPracticeSession(input(P, folded ? { setups: folded.setups } : {}), folded);
    assert(JSON.stringify(practice.runPractice(input(P))) === JSON.stringify(folded), 'GP3: runPractice hace las sesiones que quedan con los mismos programas');
    const sprint = practice.runPracticeSession(input(P, { sprintWeekend: true }), null);
    assert(sprint.sessions === 1 && sprint.done === 1 && practice.remainingSessions(sprint) === 0 && rivals.every(d => sprint.tyreUse[d.driverId].medium === 1),
      'GP3: en la sprint hay una sola sesión', `${sprint.done}/${sprint.sessions}`);
    const empty = season.emptySeason();
    const back = season.parseSeason(JSON.stringify(season.withPractice(empty, s2)));
    assert(JSON.stringify(season.practiceFor(back, 9)) === JSON.stringify(s2), 'GP3: las sesiones hechas vuelven con la partida');
    const { done, log, setups: _s, tables, pace, ...legacy } = s3;
    const old = practice.readPractice(JSON.parse(JSON.stringify(legacy)));
    assert(old !== null && practice.sessionsDone(old) === old.sessions && practice.remainingSessions(old) === 0, 'GP3: unos libres de antes se leen como hechos');
  });

  await test('GP3.2: setup', () => {
    const t = table(A), best = ranked(A)[0], worst = ranked(A).at(-1);
    assert(practice.setupFit(t, best.setup) === 100 && practice.setupFit(t, worst.setup) === 0, 'GP3: acierto 100 % en el ideal y 0 % en el peor');
    const fits = ranked(A).map(entry => practice.setupFit(t, entry.setup));
    assert(fits.every((fit, i) => i === 0 || fit <= fits[i - 1]), 'GP3: el acierto sube cuanto menos se pierde por vuelta');
    assert(Math.abs(practice.setupLossSec(t, NEUTRAL_SETUP) - (lapOf(A, NEUTRAL_SETUP) - best.lapSec)) < 0.001, 'GP3: lo que se pierde con un setup es lo que dice el motor');
    const moves = s => KEYS.flatMap(key => [-1, 1].map(d => ({ ...s, [key]: s[key] + d }))).filter(m => KEYS.every(key => m[key] >= SETUP_RANGE[key].min && m[key] <= SETUP_RANGE[key].max));
    const bad = setups.find(s => {
      const next = practice.setupStep(t, s), changed = KEYS.filter(key => next[key] !== s[key]);
      const bestMove = Math.min(...moves(s).map(m => lapOf(A, m)));
      if (bestMove < lapOf(A, s) - 1e-9) return changed.length !== 1 || Math.abs(next[changed[0]] - s[changed[0]]) !== 1 || Math.abs(lapOf(A, next) - bestMove) > 1e-9;
      return changed.length !== 0;
    });
    assert(!bad, 'GP3: una sesión de setup mueve un ajuste un punto, el que más gana, y nunca empeora', JSON.stringify(bad));
    const move = s1.log[0].moves[A];
    assert(same(s1.setups[A], practice.setupStep(t, start[A])) && same(move.from, start[A]) && same(move.to, s1.setups[A]) && move.fitTo >= move.fitFrom
      && move.fitTo === practice.setupFit(t, s1.setups[A]) && same(s1.setups[B], start[B]),
      'GP3: la sesión de setup deja montado ese ajuste y lo cuenta; los demás programas no tocan el setup', JSON.stringify(move));
    let chain = null, last = Infinity, bestInside = true;
    for (let i = 0; i < 3; i++) {
      chain = practice.runPracticeSession(input({ [A]: 'setup', [B]: 'setup' }, chain ? { setups: chain.setups } : {}), chain);
      const candidates = chain.learning[A].setupCandidates;
      bestInside &&= candidates.some(c => same(c, best.setup)) && candidates.length <= last && candidates.length >= practice.PRACTICE.SETUP_MIN_CANDIDATES;
      last = candidates.length;
    }
    assert(bestInside && chain.learning[A].setupSessions === 3, 'GP3: cada sesión de setup acota más y el ideal sigue dentro');
    const candidates = s1.learning[A].setupCandidates, hints = practice.setupHints(candidates, s1.setups[A]);
    const wrong = hints.find(h => {
      const known = candidates.every(c => c[h.key] === candidates[0][h.key]);
      if (known !== h.known) return true;
      if (!known) return !/aún no lo sabemos/i.test(h.text);
      const delta = best.setup[h.key] - s1.setups[A][h.key];
      return h.target !== best.setup[h.key] || h.delta !== delta || !(delta > 0 ? /sube/i : delta < 0 ? /baja/i : /está bien/i).test(h.text);
    });
    assert(hints.length === 3 && !wrong, 'GP3: el ingeniero dice hacia dónde mover cada ajuste que conoce, y bien', JSON.stringify(wrong ?? hints));
    assert(practice.setupHints([], NEUTRAL_SETUP).every(h => !h.known), 'GP3: sin buscar el setup no sabe nada');
    const stored = practice.storedTable(s1, A);
    assert(stored.length === 75 && stored.every(entry => Math.abs(entry.lapSec - lapOf(A, entry.setup)) < 0.0006), 'GP3: la tabla de tus pilotos queda guardada para el acierto de cada momento');
    const app = src('src/App.tsx');
    assert(/runPracticeSession\(/.test(app) && /saveSetups\(\{ \.\.\.setups, \.\.\.next\.setups \}\)/.test(app) && /setCarSetups\(\{ \.\.\.practice\?\.rivalSetups, \.\.\.playerSetups \}\)/.test(app),
      'GP3: la aplicación guarda el setup que deja cada sesión y la clasificación y la carrera corren con él');
  });

  await test('GP3.3: tanda larga y plan', () => {
    const wear = id => Math.max(0.5, driver(id).tyreWear), real = (id, c) => tyreLifeLaps(c, circuitId) / wear(id);
    const b = s1.learning[B], margin1 = practice.PRACTICE.LIFE_MARGIN_LAPS[1];
    assert(b.measured.join() === 'hard' && b.tyreLife.hard === Math.round(real(B, 'hard')) && b.tyreLifeMargin === margin1
      && ['soft', 'medium'].every(c => Math.abs(b.tyreLife[c] - real(B, c)) <= margin1 + 0.5),
      'GP3: la tanda larga mide la vida real del compuesto elegido; los otros, dentro del margen', JSON.stringify(b.tyreLife));
    let two = null;
    for (const compound of ['hard', 'soft']) two = practice.runPracticeSession(input({ [A]: 'setup', [B]: 'tanda-larga' }, { compounds: { [B]: compound } }), two);
    const margins = [6, 4, 3, 2].map((_, n) => practice.PRACTICE.LIFE_MARGIN_LAPS[n]);
    assert(two.learning[B].measured.join() === 'hard,soft' && two.learning[B].tyreLifeMargin === practice.PRACTICE.LIFE_MARGIN_LAPS[2]
      && margins.every((m, i) => i === 0 || m < margins[i - 1]), 'GP3: el margen de lo estimado se estrecha con cada tanda larga', JSON.stringify(margins));
    const f = practice.practiceLifeFactors(circuitId, s1, B, 7, driver(B).tyreWear);
    assert(f.hard === 1 && ['soft', 'medium'].every(c => Math.abs(f[c] - b.tyreLife[c] / real(B, c)) < 1e-9), 'GP3: el plan usa lo medido tal cual y lo estimado como lo enseña el ingeniero', JSON.stringify(f));
    const none = practice.practiceLifeFactors(circuitId, null, B, 7, driver(B).tyreWear), noneAgain = practice.practiceLifeFactors(circuitId, null, B, 7, driver(B).tyreWear);
    assert(['soft', 'medium', 'hard'].every(c => Math.abs(none[c] * real(B, c) - real(B, c)) <= practice.PRACTICE.LIFE_MARGIN_LAPS[0] + 0.5)
      && JSON.stringify(none) === JSON.stringify(noneAgain) && Object.values(none).some(v => v !== 1),
      'GP3: sin tanda larga el plan estima con el margen más ancho y se puede equivocar', JSON.stringify(none));
    const base = TYRE_CURVES[circuitId].compounds, scaled = practice.scaleCurves(base, { soft: 1, medium: 1.2, hard: 1 });
    assert(JSON.stringify(scaled.soft) === JSON.stringify(base.soft) && scaled.medium.cliffLap === Math.round(base.medium.cliffLap * 1.2) && scaled.medium.degPerLap < base.medium.degPerLap,
      'GP3: una vida estimada más larga estira la curva');
    const plan = practice.debriefPlan({ circuitId, totalLaps, practice: s3, driverId: A, seed: 7, tyreWear: driver(A).tyreWear });
    const ref = optimizeStrategy({ circuitId, totalLaps, curves: plan.curves, gridPosition: plan.grid }).best;
    const factors = practice.practiceLifeFactors(circuitId, s3, A, 7, driver(A).tyreWear);
    assert(plan.best && JSON.stringify(plan.curves) === JSON.stringify(practice.scaleCurves(base, factors)) && JSON.stringify(plan.best.stopLaps) === JSON.stringify(ref.stopLaps)
      && plan.best.stints.map(st => st.compound).join() === ref.stints.map(st => st.compound).join(), 'GP3: el plan del debrief sale del estratega con las curvas de los libres');
    const app = src('src/App.tsx'), screen = src('src/components/RacePlanScreen.tsx');
    assert(/practiceLifeFactors\(/.test(app) && /lifeFactors/.test(app) && /scaleCurves\(/.test(screen) && /lifeFactors/.test(screen) && !/practice/i.test(src('src/freeRace/freeRace.ts')),
      'GP3: el plan de la carrera profesional usa las curvas de los libres; la carrera libre, las de siempre');
    const suggested = racePlan.planFromSuggestion({ compound: 'medium', stops: [{ lap: 27, compound: 'hard' }] }, 66, ['soft', 'medium', 'hard']);
    const missing = racePlan.planFromSuggestion({ compound: 'medium', stops: [{ lap: 27, compound: 'hard' }] }, 66, ['soft', 'medium']);
    assert(suggested && suggested.compound === 'medium' && suggested.stops.length === 1 && suggested.stops[0].lap === 27 && suggested.stops[0].compound === 'hard' && missing === null
      && /planFromSuggestion\(/.test(screen) && /onUsePlan=\{/.test(app), 'GP3: «Usar este plan» hace que el plan de carrera arranque con él (si quedan esos juegos)');
  });

  await test('GP3.4: clasificación y espionaje', () => {
    const worstA = ranked(A).at(-1).setup, bestA = ranked(A)[0].setup;
    const runQ = (setupsA, n) => {
      let r = null;
      for (let i = 0; i < n; i++) r = practice.runPracticeSession(input({ [A]: 'clasificacion', [B]: 'clasificacion' }, { setups: { [A]: setupsA, [B]: NEUTRAL_SETUP } }), r);
      return r;
    };
    const check = (r, label) => {
      const laps = Object.fromEntries(drivers.map(d => [d.driverId, d.teamId === TEAM ? lapOf(d.driverId, d.driverId === A ? r.setups[A] : r.setups[B]) : lapOf(d.driverId, r.rivalSetups[d.driverId])]));
      const order = Object.keys(laps).sort((x, y) => laps[x] - laps[y] || x.localeCompare(y)), rank = order.indexOf(A) + 1, l = r.learning[A];
      const paceOk = drivers.every(d => Math.abs(r.pace[d.driverId] - laps[d.driverId]) < 0.0006);
      return { ok: Math.abs(l.paceRank - rank) <= l.paceRankMargin && Math.abs(l.paceGapSec - (laps[A] - laps[order[0]])) < 0.006 && paceOk, rank, l, label };
    };
    const q = [1, 2, 3].map(n => check(runQ(worstA, n), `${n}`));
    assert(q.every(x => x.ok) && q.map(x => x.l.paceRankMargin).join() === '4,3,2', 'GP3: el puesto real cae dentro del margen, que pasa de 4 a 3 y a 2', JSON.stringify(q.map(x => [x.rank, x.l.paceRank, x.l.paceRankMargin])));
    const good = check(runQ(bestA, 1), 'mejor');
    assert(good.ok && good.l.paceGapSec < q[0].l.paceGapSec && good.rank <= q[0].rank, 'GP3: con el setup peor, peor ritmo a una vuelta (cuenta el setup que lleva cada coche)', `${good.l.paceGapSec} frente a ${q[0].l.paceGapSec}`);
    const rivalTeam = rivals[0].teamId, otherTeam = rivals.find(d => d.teamId !== rivalTeam).teamId;
    const teamSetups = id => Object.fromEntries(drivers.filter(d => d.teamId === id).map(d => [d.driverId, s3.rivalSetups[d.driverId]]));
    const tables = id => Object.fromEntries(drivers.filter(d => d.teamId === id).map(d => [d.driverId, d.lapTable]));
    const wears = Object.fromEntries(drivers.map(d => [d.driverId, d.tyreWear]));
    const deep = practice.withSpyPace(spy.runSpy({ round: 9, seed: 4242, teamId: rivalTeam, level: 'a-fondo', setups: teamSetups(rivalTeam) }), tables(rivalTeam), circuitId, wears);
    const basic = practice.withSpyPace(spy.runSpy({ round: 9, seed: 4242, teamId: otherTeam, level: 'basico', setups: teamSetups(otherTeam) }), tables(otherTeam), circuitId, wears);
    assert(Object.entries(deep.paceSec).every(([id, sec]) => Math.abs(sec - lapOf(id, s3.rivalSetups[id])) < 1e-9 && Math.abs(deep.longRunSec[id] - practice.longRunPace(sec, circuitId, wears[id])) < 1e-9),
      'GP3: el informe a fondo da el ritmo real del rival a una vuelta y en tanda larga');
    const rows = practice.paceChart({ practice: s3, reports: [deep, basic], teamOf, playerTeamId: TEAM });
    const truth = team => Math.min(...drivers.filter(d => d.teamId === team).map(d => s3.pace[d.driverId]));
    const row = team => rows.find(r => r.teamId === team), width = r => r.highSec - r.lowSec;
    const teams = [...new Set(drivers.map(d => d.teamId))];
    const inside = r => r.lowSec - 1e-9 <= truth(r.teamId) && truth(r.teamId) <= r.highSec + 1e-9;
    const estimated = rows.filter(r => r.kind === 'estimado');
    assert(rows.length === teams.length && row(TEAM).kind === 'propio' && row(rivalTeam).kind === 'a-fondo' && row(otherTeam).kind === 'basico' && estimated.length === teams.length - 3,
      'GP3: la gráfica de ritmo tiene cada equipo una vez: el tuyo, los espiados y los demás', rows.map(r => `${r.teamId}:${r.kind}`).join());
    assert(inside(row(TEAM)) && inside(row(rivalTeam)) && estimated.every(inside) && width(row(TEAM)) <= 0.1 && width(row(rivalTeam)) <= 0.1
      && estimated.every(r => width(r) > width(row(otherTeam)) && width(row(otherTeam)) > width(row(rivalTeam))) && row(rivalTeam).longRunSec > 0 && row(otherTeam).longRunSec > 0
      && estimated.every(r => r.longRunSec === undefined),
      'GP3: tu equipo y los espiados a fondo, estrechos y exactos; los básicos, algo más anchos; los demás, con más margen', rows.map(r => `${r.teamId}:${width(r).toFixed(2)}`).join());
    assert(/withSpyPace\(/.test(src('src/App.tsx')), 'GP3: la aplicación guarda el ritmo de lo espiado');
  });

  await test('GP3.5: pantallas', async () => {
    const names = list => list.map(x => x.name).join(), cur = list => list.find(x => x.current)?.name, done = list => list.filter(x => x.done).map(x => x.name).join();
    const q1 = hub.weekendSessions('clasificacion', false, false, { done: 1, total: 3 }), sp = hub.weekendSessions('sprint', false, false, { done: 0, total: 1 }), all = hub.weekendSessions('clasificacion', false, true, { done: 3, total: 3 });
    assert(names(q1) === 'FP1,FP2,FP3,Clasificación,Carrera' && done(q1) === 'FP1' && cur(q1) === 'FP2' && names(sp) === 'FP1,Clasificación sprint,Sprint,Clasificación,Carrera' && cur(sp) === 'FP1'
      && done(all) === 'FP1,FP2,FP3' && cur(all) === 'Clasificación' && hub.SESSION_DAY.FP1 === 'viernes' && hub.SESSION_DAY.FP2 === 'viernes' && hub.SESSION_DAY.FP3 === 'sábado',
      'GP3: la línea del fin de semana enseña FP1, FP2 y FP3 con su día', `${names(q1)} | ${names(sp)}`);
    const people = [A, B].map(id => ({ id, code: driver(id).code }));
    const [ca, cb] = people.map(p => p.code);
    const base = { drivers: people, sprintWeekend: false, onProgram: noop, onCompound: noop, onRun: noop, onUsePlan: noop, primaryRun: true, circuitId, totalLaps, teamOf, playerTeamId: TEAM, seed: 7 };
    const before = await render('/src/components/PracticePanel.tsx', 'PracticePanel', { ...base, programs: { [A]: 'tanda-larga' }, compounds: { [A]: 'hard' }, result: null });
    assert(count(before, /type="radio"/g) === 6 && count(before, /Gasta 1 juego/gi) >= 5 && /Con duro · gasta 1 juego de duro/.test(text(before)) && count(before, /data-compound=/g) === 3
      && /<button[^>]*aria-pressed="true"[^>]*data-compound="hard"|<button[^>]*data-compound="hard"[^>]*aria-pressed="true"/.test(before),
      'GP3: cada piloto elige su programa en tarjetas que dicen qué juego gastan; la tanda larga, con su compuesto');
    assert(new RegExp(`La FP1 gasta 1 juego de duro \\(${ca}\\) y 1 de blando \\(${cb}\\)`).test(text(before)) && /<button[^>]*data-primary[^>]*>[\s\S]*?Empezar la FP1/.test(before),
      'GP3: abajo, lo que gasta la sesión y el botón rojo «Empezar la FP1»', text(before).slice(-200));
    const mid = await render('/src/components/PracticePanel.tsx', 'PracticePanel', { ...base, programs: {}, compounds: {}, result: s1, setups: s1.setups });
    const fitA = practice.setupFit(practice.storedTable(s1, A), s1.setups[A]);
    assert(/Empezar la FP2/.test(mid) && new RegExp(`data-fit="${A}"[\\s\\S]*?${fitA} %`).test(mid) && /data-engineer/.test(mid) && /<svg[^>]*data-chart="degradacion"/.test(mid) && /data-info="degradacion"/.test(mid) && !/data-plan/.test(mid),
      'GP3: entre sesiones, lo que sabes: el acierto de cada piloto, el ingeniero y la degradación con su «i»; el debrief aún no');
    const friday = await render('/src/components/PracticePanel.tsx', 'PracticePanel', { ...base, programs: {}, compounds: {}, result: s2, setups: s2.setups });
    const plan = practice.debriefPlan({ circuitId, totalLaps, practice: s2, driverId: A, seed: 7, tyreWear: 1 });
    assert(/data-plan/.test(friday) && count(friday, /data-stint/g) === plan.best.stints.length && /<button[^>]*data-use-plan[^>]*>[\s\S]*?Usar este plan/.test(friday) && /data-setup-card/.test(friday)
      && /<svg[^>]*data-chart="ritmo"/.test(friday) && /data-info="ritmo"/.test(friday) && /Puesto probable/.test(text(friday)) && /Empezar la FP3/.test(friday),
      'GP3: al acabar el viernes, el debrief: plan con sus tramos, «Usar este plan», setup y ritmo a una vuelta');
    const over = await render('/src/components/PracticePanel.tsx', 'PracticePanel', { ...base, programs: {}, compounds: {}, result: s3, setups: s3.setups });
    const sprintDone = practice.runPracticeSession(input({ [A]: 'setup', [B]: 'setup' }, { sprintWeekend: true }), null);
    const sprintView = await render('/src/components/PracticePanel.tsx', 'PracticePanel', { ...base, sprintWeekend: true, programs: {}, compounds: {}, result: sprintDone });
    assert(/Hechos/.test(over) && !/type="radio"/.test(over) && !/Empezar la FP/.test(over) && /data-plan/.test(over) && /data-plan/.test(sprintView),
      'GP3: hechos todos, no se elige nada y queda el debrief (en la sprint, tras su única sesión)');
    const info = await render('/src/components/ChartInfo.tsx', 'ChartInfo', { chart: 'degradacion', defaultOpen: true });
    const pace = await render('/src/components/ChartInfo.tsx', 'ChartInfo', { chart: 'ritmo', defaultOpen: true });
    assert(['Qué enseña', 'Abajo', 'A la izquierda', 'Línea continua', 'Discontinua', 'Zona verde', 'Ejemplo'].every(w => text(info).includes(w)) && /aria-expanded="true"/.test(info)
      && ['Qué enseña', 'Ejemplo'].every(w => text(pace).includes(w)), 'GP3: la «i» explica qué enseña la gráfica, sus ejes, sus líneas, la zona verde y un ejemplo');
    const teamName = id => id;
    const live = await render('/src/components/PracticeSession.tsx', 'PracticeSession', { session: 2, result: s2, drivers: people, teamOf, teamName, atEnd: false, onFinish: noop, onClose: noop });
    const end = await render('/src/components/PracticeSession.tsx', 'PracticeSession', { session: 2, result: s2, drivers: people, teamOf, teamName, atEnd: true, onFinish: noop, onClose: noop });
    const laps = [...end.matchAll(/data-lap="([\d.]+)"/g)].map(m => Number(m[1]));
    assert(count(end, /<tr[^>]*data-row/g) === 20 && laps.length === 20 && laps.every((l, i) => i === 0 || l >= laps[i - 1]) && count(end, /data-mine/g) === 2,
      'GP3: la sesión enseña la tabla de tiempos ordenada, con tus pilotos marcados');
    assert(/data-clock[^>]*>[\s\S]*?60:00/.test(live) && /data-clock[^>]*>[\s\S]*?0:00/.test(end) && /<button[^>]*data-finish[^>]*>[\s\S]*?Ir al final de la sesión/.test(live) && !/data-finish/.test(end)
      && count(end, /data-garage/g) >= 2 && /\d+ → \d+ %/.test(text(end)),
      'GP3: con su reloj, «Lo que pasa en tu garaje» (acierto de → a) e «Ir al final de la sesión»');
    const app = src('src/App.tsx'), view = src('src/components/PracticeSession.tsx'), css = src('src/components/Practice.module.css');
    assert(/reducedMotion/.test(view) && /weekendSessions\([^\n]*practiceProgress/.test(app) && /<PracticeSession/.test(app) && /@media \(max-width: 767px\)/.test(css),
      'GP3: con «reducir movimiento», el final directamente; la aplicación usa la línea por sesiones; móvil');
  });

  await test('GP3.6: peso y regresiones', () => {
    const app = src('src/App.tsx');
    assert(/lazy\(\(\) => import\('\.\/components\/PracticePanel'\)\)/.test(app) && /lazy\(\(\) => import\('\.\/components\/PracticeSession'\)\)/.test(app)
      && !/^import \{[^}]*\bPracticePanel\b[^}]*\} from '\.\/components\/PracticePanel'/m.test(app), 'GP3: las pantallas de los libres se cargan aparte');
    // Huella del motor tal como estaba al aprobar el contrato (11/12/2026), con los cambios sin commit de PW8 en Setup.ts.
    // [GP6, autorizado por el usuario el 18/12/2026 («Sí, empieza»)] La salida, la vuelta de formación y el rival vigilado cambian el motor: huella nueva (antes 2c4ebd63…).
    const files = ['src/simulation/RaceSimulation.ts', 'src/simulation/RejoinModel.ts', 'src/simulation/TireModel.ts', 'src/simulation/Setup.ts', ...readdirSync('src/simulation/race').filter(f => f.endsWith('.ts')).sort().map(f => `src/simulation/race/${f}`)];
    const hash = createHash('sha256');
    for (const f of files) hash.update(src(f));
    // [DC1, 01/01/2027] Huella nueva, con el visto bueno del usuario: la grúa retira el coche y el Safety Car se va con ella.
    // [DC5, 01/01/2027] Y otra, con el visto bueno del usuario («Sí, apruébalas»): los errores de pilotaje pasan a las curvas y se puede elegir cuántos hay (antes 3e9c239a…).
    assert(hash.digest('hex') === '9aa44b7aba71c716d1438c79d2526a801807d61cf7574b917e8be979628262bc', 'GP3: el motor no cambia (RaceSimulation, race/, RejoinModel, TireModel y Setup)', `${files.length} archivos`);
    const views = ['PracticePanel', 'PracticeSession', 'PracticeDebrief', 'ChartInfo'].map(n => src(`src/components/${n}.tsx`)).join('\n');
    assert(!/\.(png|jpe?g|webp|mp4|webm|glb)\b/.test(views), 'GP3: sin imágenes ni vídeos nuevos');
    const catalog = src('tests/catalog.mjs');
    const kept = ['practice-t413', 'weekend-gp1', 'spy-v9', 'staff-t45', 'preseason-md16', 'tyre-curves-es1', 'strategy-optimizer-es3', 'backlog-t421', 'setup-r49', 'coche-pw8', 'budget-pf8', 'presentation-gp2'];
    assert(kept.every(id => catalog.includes(`"id": "${id}"`)), 'GP3: T4.13, GP1, V9, T4.5, MD16, ES1, ES3, T4.21, R49, PW8, PF8 y GP2 siguen en la batería');
  });
}
