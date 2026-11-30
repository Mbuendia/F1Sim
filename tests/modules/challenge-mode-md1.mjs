// MD1 — El modo Desafío y su partida (Sprint 17). Contrato aprobado por el usuario el 26/11/2026 («Sí, adelante»):
//  1. El menú ya no dice «próximamente»: la tarjeta Desafío enseña la línea de años y abre la pantalla de inicio.
//  2. Una partida nueva siempre es de 2023, con el equipo elegido, el calendario y los coches de 2023, marcada como
//     Desafío y con su semilla.
//  3. El mismo texto da la misma semilla, la misma semilla la misma partida, otra semilla otra partida, y el dado da
//     semillas válidas.
//  4. Cerrando temporadas: 2023 → 2024 → 2025 → 2026 con sus datos y luego 2027 y 2028 con las 24 rondas de 2026 y el
//     coche evolucionado; igual con la misma semilla.
//  5. Entrar en el Desafío y volver deja la carrera profesional idéntica, y cada modo solo lista sus partidas.
//  6. Capturas del menú y de la pantalla de inicio, en escritorio y en móvil.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, existsSync, statSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

function memoryStorage(init = {}) {
  const map = new Map(Object.entries(init));
  return {
    getItem: k => (map.has(k) ? map.get(k) : null), setItem: (k, v) => { map.set(k, String(v)); }, removeItem: k => { map.delete(k); },
    dump: () => Object.fromEntries([...map.entries()].sort(([a], [b]) => a.localeCompare(b))),
  };
}

export default async function run({ server, assert, test }) {
  const C = await server.ssrLoadModule('/src/simulation/Challenge.ts');
  const saves = await server.ssrLoadModule('/src/simulation/SaveGame.ts');
  const S = await server.ssrLoadModule('/src/simulation/Season.ts');
  const career = await server.ssrLoadModule('/src/simulation/Career.ts');
  const { calendarFor } = await server.ssrLoadModule('/src/data/calendar.ts');
  const seasons = await server.ssrLoadModule('/src/data/seasons.ts');
  const { TEAMS } = await server.ssrLoadModule('/src/data/teams.ts');
  const render = async (path, name, props) => renderToStaticMarkup(createElement((await server.ssrLoadModule(path))[name], props));
  const noop = () => {};
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const SEED = 'BRV-7Q2-PALOMA';

  await test('MD1.1: la tarjeta del Desafío abre su pantalla de inicio', async () => {
    const menu = await render('/src/components/GameMenuScreen.tsx', 'GameMenuScreen', { current: null, slots: [], onContinue: noop, onNew: noop, onLoad: noop, onFree: noop, onChallenge: noop, challenge: null });
    const i = menu.indexOf('data-mode="desafio"');
    const panelOk = /Empezar el desafío/.test(menu) && !/data-soon/.test(menu) && !/Próximamente/.test(menu)
      && ['2023', '2024', '2025', '2026', '∞'].every(y => menu.includes(y));
    const start = await render('/src/components/ChallengeStartScreen.tsx', 'ChallengeStartScreen', { onStart: noop, onBack: noop, initialSeed: SEED });
    const startOk = /Empezar 2023/.test(start) && start.includes(SEED) && Object.values(TEAMS).every(t => start.includes(t.name));
    const app = src('src/App.tsx');
    const wired = /currentView === 'desafio'/.test(app) && /<ChallengeStartScreen/.test(app) && /onChallenge=/.test(app);
    assert(panelOk && startOk && wired, 'MD1: el menú enseña el Desafío con la línea 2023 → ∞ y «Empezar el desafío» (sin «Próximamente»), y su botón lleva a la pantalla de inicio con los diez equipos, la semilla y «Empezar 2023»',
      JSON.stringify({ panelOk, startOk, wired, panel: i }));
  });

  await test('MD1.2: la partida nueva empieza en 2023', () => {
    const fresh = C.newChallenge('williams', SEED);
    const season = fresh.career.season;
    const ok = S.seasonYear(season) === 2023 && S.seasonRounds(season) === calendarFor(2023).length
      && fresh.selection.circuitId === calendarFor(2023)[0].circuitId && fresh.career.management.playerTeamId === 'williams'
      && same(Object.keys(season.form).map(id => season.form[id].carPerformance), Object.keys(season.form).map(id => seasons.teamFormFor(2023)[id].carPerformance))
      && fresh.career.challenge?.seed === SEED && C.isChallengeSave(saves.createSave({ ...fresh, savedAt: '2026-11-26T10:00:00.000Z', race: null }))
      && !C.isChallengeSave(saves.createSave({ ...career.newCareer('williams', 'x', 3, 2023), savedAt: '2026-11-26T10:00:00.000Z', race: null }));
    assert(ok, 'MD1: una partida de Desafío nueva es de 2023, con el equipo elegido, el calendario y los coches de 2023, marcada como Desafío y con su semilla',
      JSON.stringify({ year: S.seasonYear(season), rounds: S.seasonRounds(season), challenge: fresh.career.challenge, team: fresh.career.management.playerTeamId }));
  });

  await test('MD1.3: la semilla', () => {
    const text = C.challengeSeedNumber(' brv-7q2-paloma ') === C.challengeSeedNumber(SEED) && C.normalizeSeed(' brv-7q2-paloma ') === SEED;
    const a = C.newChallenge('haas', SEED), b = C.newChallenge('haas', SEED), c = C.newChallenge('haas', 'OTR-4K9-BOTIJO');
    const repeat = same(a, b) && !same(a.career.management, c.career.management) && a.career.season.weatherSeed !== c.career.season.weatherSeed;
    let x = 1; const rng = () => ((x = (x * 16807) % 2147483647) / 2147483647);
    const dice = Array.from({ length: 50 }, () => C.randomSeed(rng));
    const valid = dice.every(C.isValidSeed) && new Set(dice).size >= 45 && !C.isValidSeed('') && !C.isValidSeed('¡¡') && C.isValidSeed(SEED);
    assert(text && repeat && valid, 'MD1: el mismo texto da la misma semilla, la misma semilla la misma partida, otra semilla otra partida, y el dado da semillas válidas',
      JSON.stringify({ text, repeat, valid, dice: dice.slice(0, 5) }));
  });

  await test('MD1.4: los años, de 2023 sin fin', () => {
    const story = seed => {
      const fresh = C.newChallenge('alpine', seed);
      let progress = { championship: fresh.career.championship, components: fresh.career.components, program: fresh.career.program, archive: [], season: fresh.career.season };
      const out = [];
      for (let k = 0; k < 6; k++) {
        const season = progress.season;
        out.push({ year: S.seasonYear(season), rounds: S.seasonRounds(season), circuits: S.seasonCalendar(season).map(r => r.circuitId), form: season.form, weatherSeed: season.weatherSeed });
        const next = S.closeSeason(progress);
        progress = { ...next, season: C.challengeSeason(next.season, seed) };
      }
      return out;
    };
    const s1 = story(SEED), s2 = story(SEED), s3 = story('OTR-4K9-BOTIJO');
    const years = s1.map(y => y.year).join(',') === '2023,2024,2025,2026,2027,2028';
    const rounds = s1.map(y => y.rounds).join(',') === [2023, 2024, 2025, 2026, 2026, 2026].map(y => calendarFor(y).length).join(',') && s1[4].rounds === 24;
    const calendars = s1.every((y, i) => same(y.circuits, calendarFor(Math.min(2026, 2023 + i)).map(r => r.circuitId)));
    const engines26 = s1.slice(3).every(y => Object.keys(y.form).every(id => y.form[id].engineManufacturer === seasons.teamFormFor(2026)[id].engineManufacturer));
    const evolved = !same(s1[4].form, s1[3].form) && !same(s1[5].form, s1[4].form) && s1.every(y => Number.isInteger(y.weatherSeed));
    const repeat = same(s1, s2) && !same(s1[2].form, s3[2].form);
    assert(years && rounds && calendars && engines26 && evolved && repeat, 'MD1: cerrando temporadas se pasa de 2023 a 2024, 2025 y 2026 con su calendario, y luego a 2027 y 2028 con las 24 rondas de 2026, los motores de 2026 y el coche evolucionado; la misma semilla da la misma historia y otra, otra',
      JSON.stringify({ years, rounds, calendars, engines26, evolved, repeat }));
  });

  await test('MD1.5: el Desafío no toca la carrera profesional', () => {
    const live = { f1_round_report: '{"r":1}', f1_winter: '{"w":2}', f1_save_name: 'Mi carrera', f1_career_name: 'Mi carrera', f1_championship: '{"version":1,"races":[1]}' };
    const storage = memoryStorage(live);
    const careerSave = saves.createSave({ ...career.newCareer('ferrari', 'Mi carrera', 9, 2025), savedAt: '2026-11-26T10:00:00.000Z', race: null });
    C.parkLive(storage, 'career', careerSave);
    const parked = C.readParked(storage, 'career');
    const extrasCleared = C.PARKED_EXTRA_KEYS.every(k => storage.getItem(k) === null);
    const back = C.unparkLive(storage, 'career');
    const restored = same(back, careerSave) && C.PARKED_EXTRA_KEYS.every(k => storage.getItem(k) === live[k]) && C.readParked(storage, 'career') === null;
    // Ranuras: cada modo la suya, y su autoguardado.
    const slots = memoryStorage();
    const careerStore = new saves.SaveStore(slots), challengeStore = new saves.SaveStore(slots, C.CHALLENGE_SLOTS);
    const challengeSave = saves.createSave({ ...C.newChallenge('ferrari', SEED), savedAt: '2026-11-26T11:00:00.000Z', race: null });
    careerStore.save(careerSave); careerStore.save(careerSave, { auto: true });
    challengeStore.save(challengeSave); challengeStore.save(challengeSave, { auto: true });
    const lists = careerStore.list().length === 2 && challengeStore.list().length === 2
      && careerStore.list().every(s => s.name === 'Mi carrera' || s.auto) && challengeStore.list().every(s => s.name === challengeSave.name || s.auto)
      && same(careerStore.load(saves.AUTOSAVE_ID).save, careerSave) && same(challengeStore.load(saves.AUTOSAVE_ID).save, challengeSave);
    const app = src('src/App.tsx');
    const wired = /parkLive\(/.test(app) && /unparkLive\(/.test(app);
    assert(parked && same(parked.save, careerSave) && extrasCleared && restored && lists && wired,
      'MD1: al entrar en el Desafío la carrera profesional se aparca entera y al volver sale idéntica; las partidas guardadas y el autoguardado de cada modo solo se ven en su modo',
      JSON.stringify({ parked: Boolean(parked), extrasCleared, restored, lists, wired }));
  });

  await test('MD1.6: capturas', () => {
    const shots = ['menu-escritorio.png', 'menu-movil.png', 'inicio-escritorio.png', 'inicio-movil.png'].map(f => `docs/md1/${f}`);
    const ok = shots.every(f => existsSync(f) && statSync(f).size > 20000);
    assert(ok, 'MD1: capturas del menú del Desafío y de su pantalla de inicio en escritorio y en móvil (docs/md1/)', JSON.stringify(shots.map(f => [f, existsSync(f)])));
  });
}
