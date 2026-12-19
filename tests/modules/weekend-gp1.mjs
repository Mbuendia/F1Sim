// GP1 — Calendario aparte y formato elegido antes (Sprint 20). Contrato aprobado por el usuario el 11/12/2026
// («Empieza»), con la maqueta docs/design/gp-maquetas/gp1-calendario.html aprobada el mismo día:
//  1. Calendario: la pestaña Fin de semana abre en el calendario y no en los libres; la ficha de la próxima ronda lleva
//     sus datos (vueltas, km, curvas y lluvia), el objetivo de la junta y «Entrar al fin de semana»; las 24 tarjetas
//     llevan el resultado de tus dos coches en las corridas, «Sprint» donde toca y «Ahora» en la siguiente.
//  2. Formato: el diálogo ofrece directo, con clasificación y sprint, cada uno con sus sesiones; sprint sale desactivado,
//     con el motivo, fuera de las rondas sprint; al entrar queda elegido; no se cambia después de la primera sesión.
//  3. Línea de sesiones: directo es solo la carrera; con clasificación, libres, clasificación y carrera; sprint, libres,
//     clasificación sprint, sprint, clasificación y carrera; «hecha» y «ahora» siguen lo que se ha corrido, y la tarjeta
//     de la sesión que toca enseña su acción.
//  4. Juegos de neumáticos: el reparto según el formato (normal o sprint) y los usados por sesión y piloto; cuadran con
//     los que recibe la carrera.
//  5. Objetivo de la junta: siempre el mismo para la misma ronda y acorde al nivel del equipo; +4 o −2 solo en Gran
//     Premio, con el motivo en el historial; las partidas viejas cargan.
//  6. Peso y regresiones: las vistas nuevas se cargan aparte, fuera del paquete principal (que mide PF8); V8, T4.3,
//     T4.13, R20, MD3, UX9, R51 y R52 siguen pasando sin tocarlos (se comprueba corriendo esos módulos).
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
/** Texto visible de un HTML: sin etiquetas y con los espacios juntos. */
const text = html => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
/** Etiqueta de apertura del elemento que lleva `attr="value"`. */
const tagWith = (html, attr, value) => (html.match(new RegExp(`<[a-z]+[^>]*${attr}="${value}"[^>]*>`)) ?? [''])[0];
const names = sessions => sessions.map(s => s.name).join();
const noop = () => {};
const PLAYER = 'astonmartin';

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const render = async (path, name, props) => renderToStaticMarkup(createElement((await load(path))[name], props));
  const hub = await load('/src/simulation/Hub.ts');
  const season = await load('/src/simulation/Season.ts');
  const board = await load('/src/simulation/Board.ts');
  const management = await load('/src/simulation/Management.ts');
  const weekend = await load('/src/simulation/Weekend.ts');
  const tyres = await load('/src/simulation/TireInventory.ts');
  const practice = await load('/src/simulation/Practice.ts');
  const { SEASON_CALENDAR } = await load('/src/data/calendar.ts');
  const { OFFICIAL_CIRCUITS } = await load('/src/data/circuits.ts');
  const { TEAMS } = await load('/src/data/teams.ts');
  const { DRIVERS } = await load('/src/data/drivers.ts');
  const app = src('src/App.tsx'), home = src('src/components/HomeScreen.tsx');

  const mine = TEAMS[PLAYER].drivers.map(id => DRIVERS[id]);
  /** Fila de resultado; los dos coches del jugador en `a` y `b` (null: no clasificado) y un ganador de otro equipo. */
  const row = (driver, position) => ({ driverCode: driver.code, driverName: driver.lastName, teamId: driver.teamId, teamName: TEAMS[driver.teamId].name, position, points: 0 });
  const winner = Object.values(DRIVERS).find(driver => driver.teamId !== PLAYER);
  const race = (id, circuitId, a, b) => ({ id, circuitId, format: 'gp', rows: [row(winner, 1), row(mine[0], a), row(mine[1], b)] });

  await test('GP1.1: calendario', async () => {
    assert(hub.weekendViewOpen(null, 3, false) === false && hub.weekendViewOpen(null, 3, true) === true
      && hub.weekendViewOpen({ round: 3, open: true }, 3, false) === true && hub.weekendViewOpen({ round: 3, open: false }, 3, true) === false
      && hub.weekendViewOpen({ round: 2, open: true }, 3, false) === false,
      'GP1: la pestaña abre en el calendario; entra al fin de semana al pedirlo o si ya ha empezado, y «Volver al calendario» vuelve');
    assert(/hub\.weekendOpen && hub\.correr/.test(home) && /weekendViewOpen\(/.test(app) && /onEnter:/.test(app),
      'GP1: Fin de semana enseña el calendario hasta que se entra al fin de semana');

    const championship = { version: 1, races: [race('a', SEASON_CALENDAR[0].circuitId, 3, 7), race('b', SEASON_CALENDAR[1].circuitId, 12, null)] };
    const rounds = season.calendarView(championship, season.emptySeason(), PLAYER);
    const next = rounds[2], circuit = OFFICIAL_CIRCUITS[next.circuitId];
    assert(JSON.stringify(rounds[0].mine) === '[3,7]' && JSON.stringify(rounds[1].mine) === '[12,null]' && rounds[2].mine === undefined
      && season.calendarView(championship, season.emptySeason())[0].mine === undefined, 'GP1: cada ronda corrida sabe dónde acabaron tus dos coches');
    const objective = board.gpObjective({ teamId: PLAYER, objective: 5, round: 3, year: 2026 });
    const html = await render('/src/components/SeasonCalendar.tsx', 'SeasonCalendar', {
      rounds, seasonNumber: 2026, selectedCircuitId: next.circuitId, onSelectNext: noop, onSkip: noop, onEnter: noop, objective, rainPercent: 12,
    });
    const t = text(html);
    const km = (circuit.lapLengthMeters / 1000).toFixed(3).replace('.', ',');
    assert(t.includes(circuit.officialGpName) && t.includes(`${circuit.totalLaps} vueltas`) && t.includes(`${km} km`) && t.includes(`${circuit.turns} curvas`) && t.includes('12 % lluvia')
      && html.includes(`circuits/minimal/${circuit.svgFile}`), 'GP1: la ficha de la próxima ronda lleva el trazado, las vueltas, los km, las curvas y la lluvia', t.slice(0, 400));
    assert(t.includes('Objetivo de la junta') && t.includes(objective.text) && /<button[^>]*data-enter[^>]*>/.test(html) && /Entrar al fin de semana/.test(t),
      'GP1: y el objetivo de la junta y «Entrar al fin de semana»');
    const sprints = SEASON_CALENDAR.filter(round => round.sprint).length;
    assert((html.match(/data-round="/g) ?? []).length === 24 && (html.match(/data-sprint="true"/g) ?? []).length === sprints && sprints > 0,
      'GP1: las 24 rondas, con «Sprint» en las rondas sprint');
    const card = n => { const i = html.indexOf(`data-round="${n}"`); return text(html.slice(i, html.indexOf('</li>', i))); };
    assert(card(1).includes('P3 · P7') && card(2).includes('P12 · —') && card(3).includes('Ahora') && !card(4).includes('Ahora'),
      'GP1: las corridas llevan el resultado de tus dos coches y la siguiente, «Ahora»', `${card(1)} | ${card(2)} | ${card(3)}`);
  });

  await test('GP1.2: formato antes de entrar', async () => {
    const choices = Object.fromEntries(hub.FORMAT_CHOICES.map(choice => [choice.id, choice]));
    assert(hub.FORMAT_CHOICES.map(choice => choice.id).join() === 'directo,clasificacion,sprint'
      && names(choices.directo.sessions.map(name => ({ name }))) === 'Carrera'
      && choices.clasificacion.sessions.join() === 'Entrenamientos libres,Clasificación,Carrera'
      && choices.sprint.sessions.join() === 'Entrenamientos libres,Clasificación sprint,Sprint,Clasificación,Carrera'
      && hub.FORMAT_CHOICES.every(choice => choice.label && choice.summary && choice.schedule.length > 0),
      'GP1: tres formatos, cada uno con sus sesiones y su horario');
    const props = { round: 9, circuitName: 'Barcelona-Catalunya', value: 'clasificacion', sprintAvailable: false, sprintReason: 'Barcelona-Catalunya no tiene sprint en 2026', onEnter: noop, onClose: noop };
    const html = await render('/src/components/WeekendFormatDialog.tsx', 'WeekendFormatDialog', props);
    const t = text(html);
    assert(/role="dialog"/.test(html) && /aria-modal="true"/.test(html) && (html.match(/role="radio"/g) ?? []).length === 3
      && ['Directo', 'Con clasificación', 'Sprint'].every(label => t.includes(label)) && hub.FORMAT_CHOICES.every(choice => choice.schedule.every(line => t.includes(line))),
      'GP1: el diálogo enseña los tres formatos con su horario');
    assert(/aria-checked="true"/.test(tagWith(html, 'data-format', 'clasificacion')) && /disabled=""/.test(tagWith(html, 'data-format', 'sprint')) && t.includes(props.sprintReason),
      'GP1: viene marcado el formato que llevas y el sprint, desactivado con su motivo', tagWith(html, 'data-format', 'sprint'));
    const open = await render('/src/components/WeekendFormatDialog.tsx', 'WeekendFormatDialog', { ...props, sprintAvailable: true, value: 'sprint' });
    assert(!/disabled=""/.test(tagWith(open, 'data-format', 'sprint')) && /aria-checked="true"/.test(tagWith(open, 'data-format', 'sprint')) && /Entrar al fin de semana/.test(text(open)) && /Volver/.test(text(open)),
      'GP1: en una ronda sprint se puede elegir, y se entra o se vuelve');
    assert(hub.formatLocked(false, false) === false && hub.formatLocked(true, false) === true && hub.formatLocked(false, true) === true,
      'GP1: el formato se puede cambiar hasta correr la primera sesión');
    assert(/setRaceFormat\(format\)/.test(app) && /formatLocked\(/.test(app) && /<WeekendFormatDialog/.test(app), 'GP1: al entrar, el formato elegido queda puesto; con el fin de semana empezado no se pregunta');
  });

  await test('GP1.3: línea de sesiones', async () => {
    const cur = sessions => sessions.filter(s => s.current).map(s => s.name).join();
    const done = sessions => sessions.filter(s => s.done).map(s => s.name).join();
    assert(names(hub.weekendSessions('directo', false)) === 'Carrera' && cur(hub.weekendSessions('directo', false)) === 'Carrera', 'GP1: directo es solo la carrera');
    const q = hub.weekendSessions('clasificacion', false, false), s = hub.weekendSessions('sprint', false, false);
    assert(names(q) === 'Entrenamientos libres,Clasificación,Carrera' && cur(q) === 'Entrenamientos libres', 'GP1: con clasificación, libres (ahora), clasificación y carrera', JSON.stringify(q));
    assert(names(s) === 'Entrenamientos libres,Clasificación sprint,Sprint,Clasificación,Carrera' && cur(s) === 'Entrenamientos libres', 'GP1: sprint, libres, clasificación sprint, sprint, clasificación y carrera');
    const afterPractice = hub.weekendSessions('clasificacion', false, true), afterSprint = hub.weekendSessions('clasificacion', true, true), noPractice = hub.weekendSessions('clasificacion', true, false);
    assert(done(afterPractice) === 'Entrenamientos libres' && cur(afterPractice) === 'Clasificación' && done(afterSprint) === 'Entrenamientos libres,Clasificación sprint,Sprint'
      && cur(afterSprint) === 'Clasificación' && cur(noPractice) === 'Clasificación' && !noPractice[0].done && !noPractice[0].current,
      'GP1: «hecha» y «ahora» siguen lo que se ha corrido');

    const drivers = mine.map(driver => ({ id: driver.id, code: driver.code, name: driver.lastName, number: driver.number }));
    const base = { round: { round: 9, circuitName: 'Barcelona-Catalunya', laps: 66, rainPercent: 12 }, drivers, followedId: drivers[0].id, onFollow: noop, onStart: noop, gpName: 'Gran Premio de España', formatLabel: 'Con clasificación' };
    const libres = await render('/src/components/RaceWeekendPanel.tsx', 'RaceWeekendPanel', { ...base, sessions: q, launchLabel: 'Ir a la clasificación sin libres', launchSecondary: true });
    const quali = await render('/src/components/RaceWeekendPanel.tsx', 'RaceWeekendPanel', { ...base, sessions: afterPractice, launchLabel: 'Clasificación y Gran Premio' });
    const heading = html => text((html.match(/<h2[^>]*data-now[^>]*>[\s\S]*?<\/h2>/) ?? [''])[0]).trim();
    assert(heading(libres) === 'Entrenamientos libres' && !/data-primary/.test(libres) && /Ir a la clasificación sin libres/.test(libres)
      && heading(quali) === 'Clasificación' && (quali.match(/data-primary/g) ?? []).length === 1 && /Clasificación y Gran Premio/.test(quali),
      'GP1: la tarjeta de la sesión que toca dice cuál es y su botón; con los libres por hacer, saltarlos es secundario', `${heading(libres)} | ${heading(quali)}`);
    assert((quali.match(/data-state="hecha"/g) ?? []).length === 1 && (quali.match(/data-state="ahora"/g) ?? []).length === 1 && /Volver al calendario|Gran Premio de España/.test(text(quali)),
      'GP1: la línea marca la sesión hecha y la que toca');
    const run = await render('/src/components/PracticePanel.tsx', 'PracticePanel', { drivers: drivers.map(({ id, code }) => ({ id, code })), programs: {}, sprintWeekend: false, onProgram: noop, onRun: noop, result: null, primaryRun: true });
    // [GP3, autorizado por el usuario el 11/12/2026 («Empieza»)] el botón rojo de los libres pasa a ser «Empezar la FP1».
    assert(/<button[^>]*data-primary[^>]*>[\s\S]*?Empezar la FP1/.test(run) && /primaryRun=\{/.test(app) && /launchSecondary=\{/.test(app),
      'GP1: con los libres por hacer, el botón rojo es hacerlos');
  });

  await test('GP1.4: juegos de neumáticos', async () => {
    const circuitId = 'barcelona', sprintId = SEASON_CALENDAR.find(round => round.sprint).circuitId;
    const count = (sets, compound) => sets.filter(set => set.compound === compound);
    const same = (view, sets) => view.every(group => count(sets, group.compound).length === group.total
      && count(sets, group.compound).filter(set => set.state !== 'nuevo').length === group.used.length);
    const fresh = weekend.weekendTyres({ circuitId, sprint: false });
    assert(fresh.map(group => `${group.compound}:${group.total}:${group.used.length}`).join() === ['soft', 'medium', 'hard', 'intermediate', 'wet'].map(c => `${c}:${tyres.ALLOCATION[c]}:0`).join(),
      'GP1: antes de los libres, todos los juegos nuevos con el reparto normal', JSON.stringify(fresh));
    const use = practice.PRACTICE.TYRE_USE[3];
    const normal = weekend.weekendTyres({ circuitId, sprint: false, practice: use });
    assert(same(normal, practice.practiceTyres(circuitId, { d: use }).d) && normal.filter(g => ['soft', 'medium', 'hard'].includes(g.compound)).every(g => g.used.length === 1 && g.used[0].label === 'Libres' && g.used[0].code === 'FP'),
      'GP1: tras los libres, un juego usado de cada compuesto, marcado «Libres», como los que recibe la carrera', JSON.stringify(normal));
    const sprintUse = practice.PRACTICE.TYRE_USE[1];
    const sprintView = weekend.weekendTyres({ circuitId: sprintId, sprint: true, practice: sprintUse });
    assert(same(sprintView, weekend.sprintWeekendTyres(sprintId, { d: sprintUse }).d) && count(weekend.sprintWeekendTyres(sprintId, { d: {} }).d, 'soft').length === tyres.SPRINT_ALLOCATION.soft
      && sprintView.find(g => g.compound === 'soft').total === tyres.SPRINT_ALLOCATION.soft, 'GP1: en una ronda sprint, el reparto sprint');
    const carried = weekend.sprintWeekendTyres(sprintId, { d: { medium: 2, soft: 1 } }).d;
    carried.find(set => set.compound === 'soft' && set.state === 'usado').laps = 19;
    const after = weekend.weekendTyres({ circuitId: sprintId, sprint: true, practice: { medium: 1 }, carried });
    const labels = compound => after.find(g => g.compound === compound).used.map(u => u.label).join();
    assert(same(after, carried) && labels('medium') === 'Libres,Clasificación sprint' && labels('soft') === 'Sprint',
      'GP1: corrido el sprint, cada juego usado dice la última sesión que lo gastó, con los juegos que recibe el Gran Premio', JSON.stringify(after));
    assert(weekend.weekendTyres({ circuitId: 'monaco', sprint: false }).find(g => g.compound === 'wet').total === tyres.MONACO_WET_SETS, 'GP1: Mónaco lleva sus juegos de lluvia');

    const drivers = mine.map(driver => ({ id: driver.id, code: driver.code, tyres: normal }));
    const objective = board.gpObjective({ teamId: PLAYER, objective: 5, round: 9, year: 2026 });
    const side = await render('/src/components/WeekendSide.tsx', 'WeekendSide', { objective, drivers });
    const t = text(side);
    assert(drivers.every(driver => t.includes(driver.code)) && (side.match(/aria-pressed="true"/g) ?? []).length === 1 && t.includes('7 nuevos · 1 usado') && /title="Usado en Libres"/.test(side)
      && /intermedio/i.test(t) && t.includes(objective.text), 'GP1: el panel enseña los juegos de cada piloto, nuevos y usados, la sesión que los gastó y los de lluvia resumidos', t.slice(0, 500));
    assert(/weekendTyres\(/.test(app) && /<WeekendSide/.test(app), 'GP1: el fin de semana enseña esos juegos');
  });

  await test('GP1.5: objetivo de la junta en cada Gran Premio', async () => {
    const order = Object.values(TEAMS).sort((a, b) => b.carPerformance - a.carPerformance).map(team => team.id);
    const kinds = (teamId, objective) => new Set(Array.from({ length: 24 }, (_, i) => board.gpObjective({ teamId, objective, round: i + 1, year: 2026 }).kind));
    const a = board.gpObjective({ teamId: PLAYER, objective: 5, round: 4, year: 2026 }), b = board.gpObjective({ teamId: PLAYER, objective: 5, round: 4, year: 2026 });
    assert(JSON.stringify(a) === JSON.stringify(b) && a.text, 'GP1: el objetivo de una ronda siempre es el mismo');
    const top = kinds(order[0], 1), mid = kinds(order[4], 4), low = kinds(order.at(-1), order.length);
    assert([...top].every(k => ['podio', 'rival'].includes(k)) && [...mid].every(k => ['puntuar-dos', 'rival'].includes(k)) && [...low].every(k => ['terminar-dos', 'rival'].includes(k))
      && [...kinds(order[6], 7)].every(k => ['puntuar-uno', 'rival'].includes(k)) && top.size === 2 && low.size === 2,
      'GP1: acorde al nivel del equipo (podio, puntuar con los dos, con uno o terminar con los dos) y, a veces, acabar por delante del rival', JSON.stringify([[...top], [...mid], [...low]]));
    const rival = Array.from({ length: 24 }, (_, i) => board.gpObjective({ teamId: PLAYER, objective: 5, round: i + 1, year: 2026 })).find(o => o.kind === 'rival');
    assert(rival && TEAMS[rival.rivalId] && rival.rivalId !== PLAYER && rival.text.includes(TEAMS[rival.rivalId].shortName), 'GP1: el rival es un equipo de nivel parecido', JSON.stringify(rival));

    const fresh = management.startManagement(PLAYER);
    const two = { kind: 'puntuar-dos', text: 'Puntuar con los dos coches' };
    const rows = (x, y) => [{ teamId: PLAYER, position: x, points: 0 }, { teamId: PLAYER, position: y, points: 0 }, { teamId: 'otro', position: 1, points: 25 }];
    const settle = (result, objective, format = 'gp', state = fresh) => management.settleManagementRound(state, { round: 1, format, points: {}, result, objective });
    const plain = settle(rows(9, 13)), met = settle(rows(4, 8), two), missed = settle(rows(9, 13), two);
    const last = state => state.board.history.at(-1);
    assert(met.board.confidence - settle(rows(4, 8)).board.confidence === board.GP_OBJECTIVE.MET && board.GP_OBJECTIVE.MET === 4 && /Objetivo del Gran Premio cumplido/.test(last(met).reason) && last(met).delta === 4,
      'GP1: cumplido, +4 con el motivo en el historial', JSON.stringify(met.board.history));
    assert(missed.board.confidence - plain.board.confidence === board.GP_OBJECTIVE.MISSED && board.GP_OBJECTIVE.MISSED === -2 && /Objetivo del Gran Premio fallado/.test(last(missed).reason),
      'GP1: fallado, −2 con el motivo', JSON.stringify(missed.board.history));
    assert(settle(rows(4, 8), two, 'sprint').board.confidence === fresh.board.confidence && settle(undefined, two, 'saltada').board.history.every(move => !/Objetivo/.test(move.reason)),
      'GP1: el sprint y las rondas saltadas no cuentan para el objetivo');
    const check = (objective, x, y, others = []) => board.gpObjectiveMet(objective, PLAYER, [...rows(x, y), ...others]);
    assert(check({ kind: 'podio' }, 3, null) && !check({ kind: 'podio' }, 4, 5) && check({ kind: 'puntuar-uno' }, 10, null) && !check({ kind: 'puntuar-uno' }, 11, 12)
      && check({ kind: 'terminar-dos' }, 18, 19) && !check({ kind: 'terminar-dos' }, 18, null)
      && check({ kind: 'rival', rivalId: 'x' }, 7, 15, [{ teamId: 'x', position: 8, points: 0 }]) && !check({ kind: 'rival', rivalId: 'x' }, 9, 15, [{ teamId: 'x', position: 8, points: 0 }]),
      'GP1: cada objetivo se juzga con el resultado de tus dos coches');
    const saved = JSON.stringify(met);
    assert(Object.keys(fresh.board).join() === 'objective,confidence,history' && management.parseManagement(saved, PLAYER).board.confidence === met.board.confidence
      && management.parseManagement(JSON.stringify(fresh), PLAYER).board.history.length === 0, 'GP1: la junta guarda lo mismo de siempre y las partidas viejas cargan');
    assert(/objective\?: GpObjective/.test(src('src/simulation/Management.ts')) && /'objective'/.test(src('src/simulation/Season.ts')) && (app.match(/objective: roundObjective/g) ?? []).length >= 2,
      'GP1: el Gran Premio, corrido o simulado, se liquida con el objetivo que fijó la junta');
  });

  await test('GP1.6: peso', () => {
    const lazy = (file, path) => new RegExp(`lazy\\(\\(\\) => import\\('${path.replace(/[./]/g, c => `\\${c}`)}'\\)\\)`).test(file);
    const ok = lazy(app, './components/RaceWeekendPanel') && lazy(app, './components/WeekendFormatDialog') && lazy(app, './components/WeekendSide') && lazy(home, './SeasonCalendar')
      && !/^import \{[^}]*\b(RaceWeekendPanel|SeasonCalendar)\b[^}]*\} from/m.test(app + home);
    assert(ok, 'GP1: el calendario, el diálogo de formato y la vista del fin de semana se cargan aparte, fuera del paquete principal');
  });
}
