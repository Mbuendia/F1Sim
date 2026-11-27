// MD8 — La crónica de la partida (Sprint 17). Contrato aprobado por el usuario el 27/11/2026 («Sí, adelante»):
//  1. Banco: cada tipo de hito tiene al menos 3 textos con titular y frase; rellenos no queda ningún hueco y solo hay
//     nombres de parodia.
//  2. Hitos en pista y por año: primeros puntos, primer podio y primera victoria se apuntan una sola vez y en su ronda; al
//     cerrar el año, el título, el mejor puesto, los objetivos y el despido; la misma semilla da los mismos textos.
//  3. Hitos de las otras tareas: una decisión (con su riesgo), una ventaja o maldición, el fichaje sonado, el piloto que se
//     fue y un rumor cumplido quedan en la crónica con sus nombres.
//  4. Historia por años: ordenada por año y ronda, cada año con su titular, y el archivo descargado contiene toda la
//     historia con la semilla y el equipo.
//  5. Historial: al acabar una partida, su resumen y su crónica quedan en «Partidas anteriores» (las 10 últimas), se
//     pueden abrir y sobreviven a empezar otra partida y a recargar.
//  6. Pantallas y capturas: «Tu crónica» en la sede, en el fin de partida y en el historial, en escritorio y en móvil, y
//     prueba en el juego.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, existsSync, statSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

export default async function run({ server, assert, test }) {
  const { CHRONICLE, CHRONICLE_WEIGHT } = await server.ssrLoadModule('/src/data/chronicle.ts');
  const K = await server.ssrLoadModule('/src/simulation/Chronicle.ts');
  const C = await server.ssrLoadModule('/src/simulation/Challenge.ts');
  const saves = await server.ssrLoadModule('/src/simulation/SaveGame.ts');
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const SEED = 'BRV-7Q2-PALOMA', TEAM = 'williams', NAME = 'Vowlliams Racing';
  const vars = { EQUIPO: NAME, PILOTO: 'Albonjour', COMPANERO: 'Sargentón', CIRCUITO: 'Bakú', PUESTO: 3, ANIO: 2024, TEMPORADAS: '3 temporadas', DECISION: 'Una colonia de ajo quiere tu alerón', OPCION: 'Pedir el doble', RIESGO: 'Pueden irse', VENTAJA: 'Túnel de viento de saldo', ESTRELLA: 'Carlos Sainzoperator', DESTINO: 'Totocedes-AMG' };
  // Una carrera del campeonato con tus dos pilotos en esos puestos (null: abandono).
  const race = (i, a, b, circuitId = `c${i}`) => ({ id: `r${i}`, circuitId, format: 'gp', rows: [
    { driverCode: 'ALB', driverName: 'Alex Albonjour', teamId: TEAM, teamName: NAME, position: a, points: a && a <= 10 ? 11 - a : 0 },
    { driverCode: 'SAR', driverName: 'Logan Sargentón', teamId: TEAM, teamName: NAME, position: b, points: b && b <= 10 ? 11 - b : 0 },
    { driverCode: 'VER', driverName: 'Max Verstapón', teamId: 'redbull', teamName: 'Oráculo Red Bulla Racing', position: 1, points: 25 },
  ] });
  const milestones = (races, year = 2024) => K.raceMilestones(races, year, TEAM, (r, i) => i + 1, id => `Circuito ${id}`, NAME);

  await test('MD8.1: el banco de textos', () => {
    const kinds = Object.keys(CHRONICLE);
    const enough = kinds.length >= 18 && kinds.every(k => CHRONICLE[k].length >= 3 && CHRONICLE[k].every(t => t.title && t.text) && Number.isFinite(CHRONICLE_WEIGHT[k]));
    const all = kinds.flatMap(k => CHRONICLE[k]);
    const filled = all.every(t => !/\{[A-Z]+\}/.test(K.fillChronicle(t.title + t.text, vars)) && !/\{[A-Z]+\}/.test(K.fillChronicle(t.title + t.text, {})));
    const real = /\b(Ferrari|Mercedes|Red Bull|McLaren|Williams|Alonso|Verstappen|Hamilton|Sainz|Albon|Twitter|Instagram|Marca)\b/i;
    const parody = !real.test(JSON.stringify(CHRONICLE));
    assert(enough && filled && parody, 'MD8: cada tipo de hito tiene al menos 3 textos con titular y frase, rellenos sin huecos y solo con nombres de parodia', JSON.stringify({ kinds: kinds.length, enough, filled, parody }));
  });

  await test('MD8.2: hitos en pista y por año', () => {
    // Una temporada: puntos en la 2, podio en la 4, victoria en la 6 y otra victoria en la 8; doble abandono en la 3.
    const races = [race(1, 14, 16), race(2, 9, 15), race(3, null, null), race(4, 3, 12), race(5, 2, 3), race(6, 1, 7), race(7, 5, 6), race(8, 1, 2)];
    let info = { seed: SEED };
    for (let n = 1; n <= races.length; n++) info = C.withChronicle(info, milestones(races.slice(0, n)));
    const at = id => info.chronicle.find(e => e.id === id);
    const once = ['primeros-puntos', 'primer-podio', 'primera-victoria'].every(id => info.chronicle.filter(e => e.id === id).length === 1);
    const rounds = at('primeros-puntos')?.round === 2 && at('primer-podio')?.round === 4 && at('primera-victoria')?.round === 6 && at('doble-abandono-2024')?.round === 3 && at('doble-podio-2024')?.round === 5;
    // El año siguiente no vuelve a contar los primeros.
    const next = C.withChronicle(info, milestones([race(1, 1, 2)], 2025));
    const noRepeat = next.chronicle.filter(e => e.kind === 'victoria').length === 1 && next.chronicle.some(e => e.id === 'doble-podio-2025');
    const season = K.seasonMilestones({ year: 2024, team: NAME, position: 1, failed: false, over: false, seasons: 2, bestBefore: 6, driverChampion: 'Albonjour' });
    const fired = K.seasonMilestones({ year: 2025, team: NAME, position: 4, failed: true, over: true, seasons: 3, bestBefore: 6 });
    const seasonOk = season.some(i => i.kind === 'campeon') && season.some(i => i.kind === 'campeonPiloto') && season.some(i => i.kind === 'objetivos') && !season.some(i => i.kind === 'mejorPuesto')
      && fired.some(i => i.kind === 'despido' && i.vars.TEMPORADAS === '3 temporadas') && fired.some(i => i.kind === 'mejorPuesto') && !fired.some(i => i.kind === 'fallado');
    const failedYear = K.seasonMilestones({ year: 2024, team: NAME, position: 9, failed: true, over: false, seasons: 1 }).some(i => i.kind === 'fallado');
    const again = C.withChronicle({ seed: SEED }, milestones(races));
    const deterministic = same(again.chronicle, C.withChronicle({ seed: SEED }, milestones(races)).chronicle) && !same(again.chronicle.map(e => e.text), C.withChronicle({ seed: 'OTR-4X4-CHURRO' }, milestones(races)).chronicle.map(e => e.text));
    const app = src('src/App.tsx');
    const wired = /withChronicle\(playing, raceMilestones\(done\.championship\.races/.test(app) && /posted = withChronicle\(posted, seasonMilestones\(/.test(app) && /driverStandings\(final\.championship\)/.test(app);
    assert(once && rounds && noRepeat && seasonOk && failedYear && deterministic && wired, 'MD8: primeros puntos, primer podio y primera victoria se apuntan una sola vez y en su ronda; al cerrar el año, títulos, mejor puesto, objetivos y despido; la misma semilla da los mismos textos',
      JSON.stringify({ once, rounds, noRepeat, seasonOk, failedYear, deterministic, wired, chronicle: info.chronicle.map(e => [e.id, e.round]) }));
  });

  await test('MD8.3: los hitos de las otras tareas', () => {
    let info = { seed: SEED };
    info = C.withChronicle(info, [
      { id: 'decision-2024-3', kind: 'riesgo', year: 2024, round: 3, vars: { DECISION: vars.DECISION, OPCION: vars.OPCION, RIESGO: vars.RIESGO } },
      { id: 'decision-2024-7', kind: 'decision', year: 2024, round: 7, vars: { DECISION: 'Tus pilotos se tocan', OPCION: 'Que se peleen' } },
      { id: 'ventaja-tunel', kind: 'ventaja', year: 2024, round: 0, vars: { VENTAJA: vars.VENTAJA } },
      { id: 'ventaja-espejo', kind: 'maldicion', year: 2024, round: 12, vars: { VENTAJA: 'Espejo roto' } },
      ...K.seasonMilestones({ year: 2024, team: NAME, position: 6, failed: false, over: false, seasons: 1, bombazo: { name: vars.ESTRELLA, to: vars.DESTINO }, rumor: { name: 'Lando Norriño', to: 'Mclarén' }, leavers: [{ id: 'sar', name: 'Sargentón', to: 'Haasta la Vista' }] }),
    ]);
    const text = e => e.title + ' ' + e.text, find = kind => info.chronicle.filter(e => e.kind === kind);
    const named = find('riesgo').some(e => text(e).includes(vars.RIESGO) || text(e).includes(vars.OPCION)) && find('decision').some(e => text(e).includes('Que se peleen') || text(e).includes('Tus pilotos se tocan'))
      && find('ventaja').some(e => text(e).includes(vars.VENTAJA)) && find('maldicion').some(e => text(e).includes('Espejo roto'))
      && find('fichaje').some(e => text(e).includes(vars.ESTRELLA) || text(e).includes(vars.DESTINO)) && find('seVa').some(e => text(e).includes('Sargentón'))
      && find('rumor').some(e => text(e).includes('Lando Norriño') || text(e).includes('Mclarén'));
    const app = src('src/App.tsx');
    const wired = /kind: decided\.hit\.length \? 'riesgo' : 'decision'/.test(app) && /perk\.rarity === 'maldicion' \? 'maldicion' as const : 'ventaja' as const/.test(app)
      && /bombazo: bombazo \? \{ name: bombazo\.name/.test(app) && /rumor: rumor \? \{ name: rumor\.name/.test(app) && /leavers: \(final\.management!\.wantsOut \?\? \[\]\)/.test(app);
    assert(named && wired, 'MD8: una decisión con su riesgo, una ventaja, una maldición, el fichaje sonado, el piloto que se fue y un rumor cumplido quedan en la crónica con sus nombres', JSON.stringify({ named, wired, chronicle: info.chronicle.map(text) }));
  });

  await test('MD8.4: la historia por años', () => {
    let info = { seed: SEED };
    // Se apunta desordenado: lo del cierre de 2024 antes que una carrera de 2024 y 2025 antes que 2024.
    info = C.withChronicle(info, K.seasonMilestones({ year: 2025, team: NAME, position: 5, failed: true, over: true, seasons: 2, bestBefore: 8 }));
    info = C.withChronicle(info, K.seasonMilestones({ year: 2024, team: NAME, position: 8, failed: false, over: false, seasons: 1 }));
    info = C.withChronicle(info, milestones([race(1, 9, 12), race(2, 1, 4)], 2024));
    const keys = info.chronicle.map(e => e.year * 1000 + (e.round ?? 999));
    const sorted = keys.every((k, i) => i === 0 || keys[i - 1] <= k);
    const years = K.chronicleByYear(info.chronicle);
    const headlines = years.length === 2 && years[0].headline.kind === 'victoria' && years[1].headline.kind === 'despido';
    const text = K.chronicleText({ seed: SEED, team: NAME, from: 2024, to: 2025, score: 21900, chronicle: info.chronicle });
    const file = text.includes(SEED) && text.includes(NAME) && text.includes('21.900') && info.chronicle.every(e => text.includes(e.title) && text.includes(e.text)) && /2024 · /.test(text) && /Ronda 2 · /.test(text) && /Final del año · /.test(text);
    const fresh = C.newChallenge(TEAM, SEED);
    const save = saves.createSave({ ...fresh, career: { ...fresh.career, challenge: { ...fresh.career.challenge, chronicle: info.chronicle } }, savedAt: '2026-11-27T12:00:00.000Z', race: null });
    const kept = same(C.parseChallenge(saves.importSave(JSON.stringify(save)).save.career.challenge).chronicle, info.chronicle);
    assert(sorted && headlines && file && kept, 'MD8: la crónica se ordena por año y ronda, cada año tiene su titular, el archivo lleva toda la historia con la semilla y el equipo, y se guarda con la partida',
      JSON.stringify({ sorted, headlines, file, kept, years: years.map(y => [y.year, y.headline.kind]) }));
  });

  await test('MD8.5: el historial de partidas', async () => {
    const store = new Map(), storage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
    const game = i => ({ seed: `PAR-${i}X${i}-PALOMA`, teamId: TEAM, team: NAME, from: 2023, to: 2024 + (i % 3), score: 1000 * i, seasons: 2 + (i % 3), endedAt: `2026-11-${10 + i}T12:00:00.000Z`, chronicle: [{ id: 'primer-podio', year: 2023, round: 4, kind: 'podio', title: `Primer podio ${i}`, text: 'Champán.' }] });
    for (let i = 1; i <= 12; i++) K.recordHistory(storage, game(i));
    K.recordHistory(storage, game(12));
    const list = K.readHistory(storage);
    const capped = list.length === 10 && list[0].seed === game(12).seed && list[9].seed === game(3).seed && list.filter(g => g.seed === game(12).seed).length === 1;
    // Recargar: se lee del mismo almacén; empezar otra partida no lo toca (no está entre las claves de la partida activa).
    const survives = same(K.readHistory({ getItem: k => store.get(k) ?? null }), list) && !C.LIVE_KEYS.includes(K.CHALLENGE_HISTORY_KEY) && list[0].chronicle[0].title === 'Primer podio 12';
    const broken = K.readHistory({ getItem: () => '{roto' }).length === 0;
    const app = src('src/App.tsx');
    const wired = /recordHistory\(localStorage, \{ seed: playing\.seed/.test(app) && /chronicle: closedChallenge\.challenge\.chronicle \?\? \[\]/.test(app) && /challengeHistory=\{challengeHistory\.length\} onChallengeHistory=/.test(app);
    const { GameMenuScreen } = await server.ssrLoadModule('/src/components/GameMenuScreen.tsx');
    const menu = renderToStaticMarkup(createElement(GameMenuScreen, { current: null, slots: [], onContinue() {}, onNew() {}, onLoad() {}, onFree() {}, onChallenge() {}, challengeHistory: 3, onChallengeHistory() {} }));
    const noHistory = renderToStaticMarkup(createElement(GameMenuScreen, { current: null, slots: [], onContinue() {}, onNew() {}, onLoad() {}, onFree() {}, onChallenge() {} }));
    const menuOk = /Partidas anteriores · 3/.test(menu) && /data-history/.test(menu) && !/Partidas anteriores/.test(noHistory);
    assert(capped && survives && broken && wired && menuOk, 'MD8: al acabar una partida, su resumen y su crónica quedan en «Partidas anteriores» (las 10 últimas, sin repetir), se abren desde el menú y sobreviven a otra partida y a recargar',
      JSON.stringify({ capped, survives, broken, wired, menuOk, seeds: list.map(g => g.seed) }));
  });

  await test('MD8.6: pantallas y capturas', async () => {
    const { ChallengeChronicleScreen, ChronicleList } = await server.ssrLoadModule('/src/components/ChallengeChronicle.tsx');
    const { ChallengeEndScreen } = await server.ssrLoadModule('/src/components/ChallengeEndScreen.tsx');
    const { ChallengeBoardPanel } = await server.ssrLoadModule('/src/components/ChallengeBoardPanel.tsx');
    let info = { seed: SEED };
    info = C.withChronicle(info, milestones([race(1, 9, 12), race(2, 1, 4)], 2023));
    info = C.withChronicle(info, K.seasonMilestones({ year: 2023, team: NAME, position: 7, failed: true, over: false, seasons: 1 }));
    info = C.withChronicle(info, K.seasonMilestones({ year: 2024, team: NAME, position: 8, failed: true, over: true, seasons: 2, bestBefore: 7 }));
    const game = { seed: SEED, team: NAME, from: 2023, to: 2024, score: 12000, seasons: 2, chronicle: info.chronicle };
    const screen = renderToStaticMarkup(createElement(ChallengeChronicleScreen, { games: [game], onBack() {} }));
    const history = renderToStaticMarkup(createElement(ChallengeChronicleScreen, { games: [game, { ...game, seed: 'OTR-4X4-CHURRO', team: 'Haasta la Vista' }], title: 'Partidas anteriores', onBack() {} }));
    const records = [2023, 2024].map(year => ({ year, teamId: TEAM, position: 7, points: 30, wins: 0, podiums: 0, goals: [{ kind: 'constructores', required: true, met: false }], noConfidence: false, failed: true }));
    const end = renderToStaticMarkup(createElement(ChallengeEndScreen, { challenge: { ...info, seasons: records, over: { year: 2024, score: 12000, seasons: 2 } }, teamId: TEAM, onNew() {}, onMenu() {} }));
    const panel = renderToStaticMarkup(createElement(ChallengeBoardPanel, { year: 2024, goals: [], confidence: 50, strikes: 0, chronicle: { count: info.chronicle.length, onOpen() {} } }));
    const titles = info.chronicle.every(e => screen.includes(e.title.replace(/«|»/g, '')) || screen.includes(e.title));
    const ok = titles && /Tu crónica/.test(screen) && /Guardar la crónica/.test(screen) && /data-year="2023"/.test(screen) && /data-headline/.test(screen)
      && (history.match(/data-game=/g) ?? []).length === 2 && /Partidas anteriores/.test(history)
      && /Tu crónica/.test(end) && /Guardar la crónica/.test(end) && !/Tus temporadas/.test(end) && /Tu crónica · \d+/.test(panel) && /data-chronicle/.test(panel)
      && renderToStaticMarkup(createElement(ChronicleList, { chronicle: [] })).includes('Todavía no ha pasado nada');
    // En la carrera profesional no hay crónica: solo se apunta con un Desafío en curso.
    const app = src('src/App.tsx');
    const onlyChallenge = /let playing = challengeRef\.current;\n    \/\/ \[MD8\][^\n]*\n    if \(playing && !playing\.over && settled\.management\)/.test(app) && /chronicleOf === 'live' && challenge/.test(app);
    const shots = ['sede-escritorio.png', 'sede-movil.png', 'cronica-escritorio.png', 'cronica-movil.png', 'despido-escritorio.png', 'despido-movil.png', 'historial-escritorio.png', 'historial-movil.png'].map(f => `docs/md8/${f}`);
    const shotsOk = shots.every(f => existsSync(f) && statSync(f).size > 20000);
    assert(ok && onlyChallenge && shotsOk, 'MD8: «Tu crónica» en la sede, a pantalla completa, en el fin de partida (con «Guardar la crónica») y en el historial de partidas; solo en el Desafío; capturas en escritorio y en móvil (docs/md8/)',
      JSON.stringify({ ok, titles, onlyChallenge, shots: shots.map(f => [f, existsSync(f)]) }));
  });
}
