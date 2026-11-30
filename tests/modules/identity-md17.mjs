// MD17 — Nombre y colores (Sprint 17). Alcance aprobado por el usuario el 29/11/2026 («Sí, adelante», opción A): solo en
// el Desafío, un paso «Identidad» en la pantalla de inicio que se puede saltar: nombre largo (hasta 28), corto (hasta 12)
// y tres colores, con sus normas (no vacío, distinto de otro equipo, sin equipos ni marcas reales y colores que se
// distingan). Se guarda en la partida y vale todos los años; sale en la sede, las clasificaciones, la carrera (tabla y
// coche con tus tres colores), la presentación, la prensa, las publicaciones y el periódico. Contrato:
//  1. Se guarda en el Desafío con sus normas, las partidas de antes cargan con el nombre original y saltar el paso lo
//     deja igual.
//  2. En la sede, las clasificaciones, la tabla de carrera, la prensa, las publicaciones y el periódico sale el nombre
//     nuevo y nunca el original de tu equipo.
//  3. El coche usa tus tres colores en la carrera y en la presentación, y las tablas tu color.
//  4. De 2024 en adelante tu equipo sigue con tu nombre.
//  5. Siguen siendo diez equipos, los rivales igual, la carrera profesional, la carrera libre y el multijugador sin
//     cambios; MD1, TL5 y MD16 siguen pasando (sus módulos, en la suite).
//  6. En el juego, capturas de escritorio y móvil en docs/md17/ con su explicación.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const SEED = 'MD17-NOMBRE';
const TEAM = 'haas';
const MINE = { name: 'Escudería Lince', shortName: 'Lince', colors: ['#0E7C66', '#F2C230', '#FFFFFF'] };

export default async function run({ server, assert, test }) {
  const I = await server.ssrLoadModule('/src/data/teamIdentity.ts');
  const C = await server.ssrLoadModule('/src/simulation/Challenge.ts');
  const { TEAMS } = await server.ssrLoadModule('/src/data/teams.ts');
  const { seasonTeamName } = await server.ssrLoadModule('/src/data/seasonLiveries.ts');
  const { teamFormFor, evolveForm } = await server.ssrLoadModule('/src/data/seasons.ts');
  const { emptyProgram } = await server.ssrLoadModule('/src/simulation/Development.ts');
  const { seasonPresentation } = await server.ssrLoadModule('/src/data/presentation.ts');
  const { withPlayerLivery } = await server.ssrLoadModule('/src/data/playerLivery.ts');
  const { newCareer } = await server.ssrLoadModule('/src/simulation/Career.ts');
  const { RaceSimulation } = await server.ssrLoadModule('/src/simulation/RaceSimulation.ts');
  const Q = await server.ssrLoadModule('/src/simulation/QuickSim.ts');
  const { baseAttributes } = await server.ssrLoadModule('/src/simulation/DriverDevelopment.ts');
  const { DRIVERS } = await server.ssrLoadModule('/src/data/drivers.ts');
  const { addRace, constructorsChampionship, emptyChampionship } = await server.ssrLoadModule('/src/simulation/Championship.ts');
  const { summarize } = await server.ssrLoadModule('/src/simulation/SaveGame.ts');
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const app = src('src/App.tsx');
  // Los nombres originales de tu equipo: el largo de cada año, el de teams.ts y el corto.
  const originals = [...new Set([TEAMS[TEAM].name, TEAMS[TEAM].shortName, ...[2023, 2024, 2025, 2026].map(y => seasonTeamName(TEAM, y))])];
  const hasOriginal = text => originals.some(name => text.includes(name));

  const started = C.newChallenge(TEAM, SEED, undefined, [], MINE);
  const plain = C.newChallenge(TEAM, SEED);
  const form = started.career.season.form;

  await test('MD17.1: se guarda con sus normas; las de antes y saltar el paso, sin cambios', () => {
    assert(I.identityProblems(MINE, TEAM).length === 0, 'MD17: una identidad bien hecha vale', I.identityProblems(MINE, TEAM).join(' · '));
    const bad = patch => I.identityProblems({ ...MINE, ...patch }, TEAM).length > 0;
    assert(bad({ name: '   ' }) && bad({ shortName: '' }) && bad({ name: 'X'.repeat(29) }) && bad({ shortName: 'X'.repeat(13) }), 'MD17: nombre largo y corto obligatorios, hasta 28 y 12 letras');
    assert(bad({ shortName: 'McPapaya' }) && bad({ name: 'Oráculo Red Bulla Racing' }) && bad({ name: 'mcpapaya racing' }), 'MD17: no vale el nombre de otro equipo (sin mirar mayúsculas ni acentos)');
    assert(bad({ name: 'Scuderia Ferrari' }) && bad({ name: 'Equipo Red Bull' }) && bad({ shortName: 'Haas' }) && bad({ name: 'Lince Petronas' }), 'MD17: no valen equipos ni marcas reales');
    assert(!bad({ name: 'Haasta Luego Team' }) && !bad({ name: 'Rebeldes de Bullas' }), 'MD17: las parodias no se confunden con marcas reales (otra palabra)');
    assert(bad({ colors: ['#0E7C66', '#0F7D67', '#FFFFFF'] }) && bad({ colors: ['#0E7C66', '#F2C230', 'blanco'] }), 'MD17: los tres colores tienen que distinguirse y ser #rrggbb');
    assert(I.identityProblems(I.defaultIdentity(TEAM, 2023), TEAM).length === 0, 'MD17: la identidad de partida (tu equipo como está) vale');

    assert(same(started.career.challenge.identity, MINE), 'MD17: la identidad va en la partida del Desafío');
    assert(form[TEAM].name === MINE.name && form[TEAM].shortName === MINE.shortName && form[TEAM].color === MINE.colors[0], 'MD17: y en la fuerza del año de tu equipo');
    const back = C.parseChallenge(JSON.parse(JSON.stringify(started.career.challenge)));
    assert(same(back.identity, MINE), 'MD17: se lee bien al cargar la partida');
    const old = C.parseChallenge({ seed: SEED }), broken = C.parseChallenge({ seed: SEED, identity: { name: '', shortName: 'X', colors: ['#000000'] } });
    assert(old.identity === undefined && broken.identity === undefined, 'MD17: las partidas de antes cargan sin identidad (y una rota se descarta)');
    assert(plain.career.season.form[TEAM].name === seasonTeamName(TEAM, 2023) && plain.career.challenge.identity === undefined, 'MD17: sin identidad, el equipo original');
    assert(same(C.newChallenge(TEAM, SEED, undefined, [], undefined), plain), 'MD17: saltar el paso deja la partida igual que antes de MD17');
    assert(same(C.newChallenge(TEAM, SEED, undefined, [], { ...MINE, name: 'Ferrari' }), plain), 'MD17: una identidad que no cumple las normas no entra');
    const spaced = C.newChallenge(TEAM, SEED, undefined, [], { ...MINE, name: '  Escudería   Lince ', colors: ['#0e7c66', '#f2c230', '#ffffff'] });
    assert(same(spaced.career.challenge.identity, MINE), 'MD17: se guarda limpia (sin espacios de sobra, colores en mayúsculas)');
  });

  await test('MD17.2: el nombre nuevo en todo el juego y nunca el original', async () => {
    // Sede: el nombre corto sale de la fuerza del año; acento de tus colores.
    assert(/teamName: shortNameOf\(hubTeam\.id, seasonForm\(season\)\)/.test(app) && /identityAccent\(challenge\.identity\)/.test(app), 'MD17: la sede usa tu nombre corto y tu color');
    // Carrera: los coches de tu equipo llevan tu nombre.
    const sim = new RaceSimulation('barcelona');
    sim.setTeamForm(form);
    const mine = sim.cars.filter(car => car.team.id === TEAM);
    assert(mine.length === 2 && mine.every(car => car.team.name === MINE.name && car.team.shortName === MINE.shortName && car.team.color === MINE.colors[0]), 'MD17: en la carrera, tu nombre y tu color en la tabla');
    // Simulación rápida y clasificación de constructores.
    const drivers = Object.values(DRIVERS);
    const cars = Q.quickCars(drivers, baseAttributes, form, () => 0);
    const result = Q.quickRace({ cars, seed: 7, format: 'gp', totalLaps: 57, lapLengthMeters: 5412, rain: false, teamName: id => form[id]?.name ?? TEAMS[id].name });
    const table = constructorsChampionship(addRace(emptyChampionship(), 'r1', 'barcelona', result, 'gp'));
    const row = table.find(t => t.teamId === TEAM);
    assert(row?.teamName === MINE.name && !hasOriginal(JSON.stringify(result.rows.filter(r => r.teamId === TEAM))), 'MD17: en las clasificaciones sale tu nombre');
    // Prensa, publicaciones y periódico: las variables EQUIPO salen de la fuerza del año (o de tu identidad).
    const { raceMilestones, writeEntry } = await server.ssrLoadModule('/src/simulation/Chronicle.ts');
    const races = [1, 2, 3, 4, 5].map(n => ({ id: `r${n}`, circuitId: 'barcelona', format: 'gp', rows: Q.quickRace({ cars, seed: n * 13, format: 'gp', totalLaps: 57, lapLengthMeters: 5412, rain: false, teamName: id => form[id]?.name ?? TEAMS[id].name }).rows }));
    // Cada hito tiene varias frases; con distintas semillas salen las que nombran al equipo.
    const items = raceMilestones(races, 2023, TEAM, (r, i) => i + 1, () => 'Barcelona', form[TEAM].name);
    const chronicle = JSON.stringify(items.flatMap(item => Array.from({ length: 40 }, (_, n) => writeEntry(n + 1, item))));
    assert(chronicle.includes(MINE.name) && !hasOriginal(chronicle), 'MD17: la crónica (el periódico) dice tu nombre', chronicle.slice(0, 200));
    assert(/const team = seasonForm\(done\.season\)\?\.\[teamId\]\?\.name/.test(app), 'MD17: el juego escribe la crónica con el nombre de la fuerza del año');
    assert(/const team = form\[teamId\]\?\.name \?\? TEAMS\[teamId\]\?\.name \?\? teamId;/.test(app) && /teamName: shortNameOf\(management\.playerTeamId, seasonForm\(season\)\)/.test(app),
      'MD17: Rebufo, la prensa y el informe de la ronda toman el nombre de la fuerza del año');
    // Informe del invierno ya hecho con los nombres originales: se cambian por los tuyos.
    const winter = { teamId: TEAM, teamName: TEAMS[TEAM].shortName, grid: [{ teamId: TEAM, teamName: TEAMS[TEAM].shortName, player: true }, { teamId: 'ferrari', teamName: TEAMS.ferrari.shortName, player: false }],
      market: { moves: [{ name: 'X', from: TEAMS[TEAM].shortName, to: TEAMS.ferrari.shortName }] }, close: { champion: seasonTeamName(TEAM, 2023) } };
    const renamed = I.renameTeam(winter, TEAM, MINE);
    assert(!hasOriginal(JSON.stringify(renamed)) && renamed.teamName === MINE.shortName && renamed.close.champion === MINE.name && renamed.grid[1].teamName === TEAMS.ferrari.shortName,
      'MD17: el invierno cambia tu nombre original por el tuyo y no toca a los rivales');
    assert(/showWinter\(renameTeam\(settled\.winter/.test(app), 'MD17: el invierno del juego pasa por ese cambio');
    // Presentación de la temporada.
    const shown = seasonPresentation(2023, TEAM, { form });
    const card = shown.cards.find(c => c.teamId === TEAM);
    assert(card.name === MINE.name && !hasOriginal(JSON.stringify(card)), 'MD17: la presentación dice tu nombre');
    // Menú y partidas guardadas.
    const slot = summarize({ ...started, version: 1, savedAt: 0 }, 'auto', true, 100);
    assert(slot.team?.name === MINE.shortName && slot.team?.color === MINE.colors[0], 'MD17: el menú y las partidas guardadas, con tu nombre y tu color', JSON.stringify(slot.team));
    // Nada de lo guardado de tu equipo lleva el nombre original.
    const { identity: _i, livery: _l, ...rest } = form[TEAM]; void _i; void _l;
    assert(!hasOriginal(JSON.stringify(rest)) && !hasOriginal(JSON.stringify(started.career.challenge)), 'MD17: ni la fuerza del año ni la partida guardan el nombre original');
  });

  await test('MD17.3: tus tres colores en el coche y en las tablas', () => {
    const livery = form[TEAM].livery;
    assert(livery.primary === MINE.colors[0] && livery.secondary === MINE.colors[1], 'MD17: la livery de partida lleva tu principal y tu secundario');
    const art = JSON.stringify(livery.art);
    assert(livery.art.base === MINE.colors[0] && art.includes(MINE.colors[2]) && Object.values(livery.zones).every(c => MINE.colors.includes(c)), 'MD17: el dibujo proyectado usa tus tres colores', art.slice(0, 160));
    assert(same(withPlayerLivery(form, TEAM, 2023, undefined)[TEAM].livery, livery), 'MD17: sin livery propia del editor, la carrera usa la de tus colores');
    const sim = new RaceSimulation('barcelona');
    sim.setTeamForm(form);
    assert(sim.cars.filter(car => car.team.id === TEAM).every(car => car.team.livery?.primary === MINE.colors[0] && car.team.accentColor === MINE.colors[1]), 'MD17: el coche de la carrera, con tus colores');
    const card = seasonPresentation(2023, TEAM, { form }).cards.find(c => c.teamId === TEAM);
    assert(card.livery?.primary === MINE.colors[0] && card.livery?.art?.base === MINE.colors[0], 'MD17: y el de la presentación');
    assert(/teamFormFor\(year - 1\), management\.playerTeamId, year - 1, challenge\.identity/.test(app), 'MD17: la presentación compara con tu equipo del año anterior también con tu identidad');
    assert(form[TEAM].textColor === '#ffffff' && I.textColorOn('#F2C230') === '#141414', 'MD17: el texto sobre tu color se lee');
  });

  await test('MD17.4: de 2024 en adelante, tu nombre', () => {
    let f = form;
    const seen = [];
    for (let year = 2024; year <= 2032; year++) {
      f = evolveForm(f, year, emptyProgram(), 11);
      seen.push(f[TEAM].name === MINE.name && f[TEAM].shortName === MINE.shortName && f[TEAM].color === MINE.colors[0] && f[TEAM].livery.primary === MINE.colors[0] && same(f[TEAM].identity, MINE));
    }
    assert(seen.every(Boolean), 'MD17: tu nombre, tu corto y tus colores siguen todos los años', seen.join(','));
    const next = evolveForm(form, 2024, emptyProgram(), 11);
    assert(next.ferrari.name === seasonTeamName('ferrari', 2024), 'MD17: los rivales cambian de nombre como siempre');
    const named = seasonPresentation(2024, TEAM, { form: next, previousForm: I.withIdentity(teamFormFor(2023), TEAM, 2023, MINE) }).cards.find(c => c.teamId === TEAM);
    assert(named.name === MINE.name && named.previousName === null, 'MD17: la presentación de 2024 no dice que tu equipo ha cambiado de nombre');
  });

  await test('MD17.5: diez equipos, rivales igual y los demás modos sin cambios', () => {
    assert(Object.keys(form).length === 10 && Object.keys(TEAMS).length === 10, 'MD17: siguen siendo diez equipos');
    const strip = t => { const { name, shortName, color, accentColor, textColor, identity, livery, ...rest } = t; void name; void shortName; void color; void accentColor; void textColor; void identity; void livery; return rest; };
    const plainForm = plain.career.season.form;
    assert(Object.keys(form).filter(id => id !== TEAM).every(id => same(form[id], plainForm[id])) && same(strip(form[TEAM]), strip(plainForm[TEAM])), 'MD17: los rivales y la fuerza de tu coche no cambian');
    let a = form, b = plainForm;
    for (let year = 2024; year <= 2030; year++) { a = evolveForm(a, year, emptyProgram(), 5); b = evolveForm(b, year, emptyProgram(), 5); }
    assert(Object.keys(a).filter(id => id !== TEAM).every(id => same(a[id], b[id])) && a[TEAM].carPerformance === b[TEAM].carPerformance, 'MD17: con los años, los rivales y tu coche evolucionan igual');
    const career = newCareer(TEAM, 'Partida', 123, 2023);
    assert(career.career.season.form[TEAM].identity === undefined && career.career.season.form[TEAM].name === seasonTeamName(TEAM, 2023) && career.career.challenge === undefined, 'MD17: la carrera profesional, sin identidad');
    const free = new RaceSimulation('barcelona');
    assert(free.cars.filter(car => car.team.id === TEAM).every(car => car.team.name === TEAMS[TEAM].name), 'MD17: la carrera libre, con el equipo de siempre');
    assert(!/identity/.test(src('src/net/RoomService.ts')) && !/identity/.test(src('src/net/Lobby.ts')), 'MD17: el multijugador no se toca');
    // Pantalla de inicio: el paso de equipo como antes (con «Firmar») y el de identidad con sus campos y «Saltar».
    return (async () => {
      const { ChallengeStartScreen } = await server.ssrLoadModule('/src/components/ChallengeStartScreen.tsx');
      const first = renderToStaticMarkup(createElement(ChallengeStartScreen, { onStart() {}, onBack() {}, initialSeed: SEED }));
      const step = renderToStaticMarkup(createElement(ChallengeStartScreen, { onStart() {}, onBack() {}, initialSeed: SEED, initialStep: 'identidad' }));
      assert(/Firmar/.test(first) && /Elige tu equipo/.test(first), 'MD17: el paso del equipo sigue igual');
      assert(/Nombre largo/.test(step) && /Nombre corto/.test(step) && (step.match(/type="color"/g) ?? []).length === 3 && /data-identity-skip/.test(step) && /Saltar/.test(step) && !/role="alert"/.test(step),
        'MD17: el paso «Identidad» con los dos nombres, los tres colores y «Saltar» (la de partida, sin avisos)');
      assert(/newChallenge\(teamId, seed, choice, challengeUnlocks, identity\)/.test(app), 'MD17: el juego guarda la identidad elegida al empezar');
    })();
  });

  await test('MD17.6: capturas en docs/md17/ y su explicación', () => {
    const shots = ['docs/md17/identidad-escritorio.png', 'docs/md17/identidad-movil.png', 'docs/md17/sede-escritorio.png'];
    assert(shots.every(f => existsSync(f) && statSync(f).size > 20000), 'MD17: capturas de escritorio y móvil', shots.filter(f => !existsSync(f)).join(', '));
    const doc = existsSync('docs/md17-nombre-y-colores.md') ? src('docs/md17-nombre-y-colores.md') : '';
    assert(/Identidad/.test(doc) && /colores/.test(doc) && /Saltar/.test(doc), 'MD17: la explicación en docs/md17-nombre-y-colores.md');
  });
}
