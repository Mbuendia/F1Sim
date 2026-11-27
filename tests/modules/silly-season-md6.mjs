// MD6 — Silly season y años sin fin (Sprint 17). Contrato aprobado por el usuario el 27/11/2026 («Sí, adelante»):
//  1. Rumores: desde la mitad de la temporada, de 2 a 4, sobre pilotos que acaban contrato; la misma semilla da los
//     mismos; en el invierno cada uno queda como «Se cumplió» o «Humo» según el mercado real.
//  2. Fichaje sonado: como mucho uno por invierno (la semilla decide), una estrella que cambia a un rival pagando la
//     cláusula, nunca uno de tus pilotos, y queda con su titular.
//  3. Pide salir: tu piloto con el ánimo por debajo de 20 al cerrar la temporada deja el equipo; su sustituto empieza
//     con ánimo 70.
//  4. Mercado por el coche del año: en el Desafío elige antes el equipo con mejor coche ese año; en la carrera
//     profesional el mercado da exactamente lo mismo que antes.
//  5. Años sin fin: en 15 temporadas seguidas siempre hay 20 pilotos, dos por equipo, con nombres y dorsales sin repetir;
//     los veteranos se retiran y entran novatos con nombres de parodia.
//  6. Panel de rumores y paso «Silly season» del invierno, con capturas en escritorio y en móvil, y prueba en el juego.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, existsSync, statSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

export default async function run({ server, assert, test }) {
  const C = await server.ssrLoadModule('/src/simulation/Challenge.ts');
  const S = await server.ssrLoadModule('/src/simulation/Season.ts');
  const K = await server.ssrLoadModule('/src/simulation/Contracts.ts');
  const M = await server.ssrLoadModule('/src/simulation/Management.ts');
  const career = await server.ssrLoadModule('/src/simulation/Career.ts');
  const { TEAMS } = await server.ssrLoadModule('/src/data/teams.ts');
  const { DRIVERS } = await server.ssrLoadModule('/src/data/drivers.ts');
  const { teamFormFor } = await server.ssrLoadModule('/src/data/seasons.ts');
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const SEED = 'BRV-7Q2-PALOMA', team = 'williams';
  const nameOf = id => TEAMS[id]?.name ?? id;

  // Cierra temporadas saltando rondas, como en el juego (con el cierre del Desafío).
  const story = (seed, seasons, tweak = x => x) => {
    const fresh = C.newChallenge(team, seed);
    let info = fresh.career.challenge;
    let p = { championship: fresh.career.championship, components: fresh.career.components, program: fresh.career.program, season: fresh.career.season, archive: [], management: fresh.career.management };
    const out = [];
    for (let k = 0; k < seasons; k++) {
      ({ info, p } = tweak({ info, p, k }));
      let settled = p;
      for (let i = 0; i < 30; i++) { settled = S.settleSkip(settled, []); if (settled.closed) break; }
      const closed = C.closeChallengeSeason(info, settled.final, { season: C.challengeSeason(settled.season, seed), management: settled.management });
      info = { ...closed.challenge, over: undefined, seasons: [] };
      p = { ...settled, season: C.challengeSeason(settled.season, seed), management: closed.management };
      out.push({ info, p, before: settled.final });
    }
    return out;
  };

  await test('MD6.1: rumores', () => {
    const fresh = C.newChallenge(team, SEED), m = fresh.career.management, form = teamFormFor(2023);
    const a = C.queueRumors({ seed: SEED }, 2023, m, form, nameOf), b = C.queueRumors({ seed: SEED }, 2023, m, form, nameOf);
    const rumors = a.rumors ?? [];
    const season = m.finance.season, all = m.contracts.contracts;
    const shape = rumors.length >= 2 && rumors.length <= 4 && rumors.every(r => all[r.driverId].until <= season && r.to !== r.from && r.text.includes(r.name))
      && same(a, b) && C.queueRumors(a, 2023, m, form, nameOf) === a;
    // En el invierno, cada rumor del año queda resuelto con el mercado real.
    const [first] = story(SEED, 1, ({ info, p }) => ({ info: C.queueRumors(info, 2023, p.management, form, nameOf), p }));
    const contracts = first.p.management.contracts.contracts;
    const resolved = (first.info.rumors ?? []).length >= 2 && first.info.rumors.every(r => r.result === (contracts[r.driverId]?.teamId === r.to ? 'cumplido' : 'humo'));
    const app = src('src/App.tsx');
    const wired = /seasonRounds\(settled\.season\) \/ 2\)\) next = queueRumors\(next, year, managed, form/.test(app);
    assert(shape && resolved && wired, 'MD6: a mitad de temporada salen de 2 a 4 rumores sobre pilotos que acaban contrato, la misma semilla da los mismos y en el invierno cada uno queda como «Se cumplió» o «Humo» según el mercado',
      JSON.stringify({ shape, resolved, wired, rumors: rumors.map(r => r.text), results: (first.info.rumors ?? []).map(r => r.result) }));
  });

  await test('MD6.2: el fichaje sonado', () => {
    const winters = ['BRV-7Q2-PALOMA', 'OTR-4K9-BOTIJO', 'AAA-2B2-TAPA', 'XKQ-9M3-CHURRO'].flatMap(seed => story(seed, 3).map(x => ({ before: x.before.management, after: x.p.management })));
    const bombazos = winters.filter(w => w.after.lastBombazo);
    const ok = bombazos.length >= 2 && bombazos.length < winters.length && bombazos.every(({ before, after }) => {
      const b = after.lastBombazo;
      return b.from !== team && b.to !== team && b.from !== b.to && before.contracts.contracts[b.driverId].teamId === b.from && before.contracts.contracts[b.driverId].until > before.finance.season
        && after.contracts.contracts[b.driverId].teamId === b.to && b.name.length > 3;
    });
    const fresh = C.newChallenge(team, SEED).career.management;
    const again = same(M.pickBombazo(fresh), M.pickBombazo(fresh));
    const careerNone = career.newCareer(team, 'x', 3, 2023).career.management.marketByForm === undefined;
    assert(ok && again && careerNone, 'MD6: algunos inviernos (no todos) hay un fichaje sonado: una estrella rival con contrato cambia a otro rival, nunca de ni hacia tu equipo, con la misma semilla igual; en la carrera profesional no hay',
      JSON.stringify({ winters: winters.length, bombazos: bombazos.map(w => w.after.lastBombazo), again, careerNone }));
  });

  await test('MD6.3: el que pide salir se va', () => {
    const [first] = story(SEED, 1, ({ info, p }) => {
      const pair = K.pairOf(p.management.contracts, team);
      return { info: { ...info, morale: { [pair[0]]: 10, [pair[1]]: 80 } }, p: { ...p, management: { ...p.management, wantsOut: [pair[0]] } } };
    });
    const before = K.pairOf(first.before.contracts ?? first.before.management.contracts, team);
    const after = K.pairOf(first.p.management.contracts, team);
    const gone = !after.includes(before[0]) && after.length === 2;
    const morale = first.info.morale ?? {};
    const fresh = after.filter(id => !before.includes(id)).every(id => morale[id] === undefined) && morale[before[0]] === undefined;
    const app = src('src/App.tsx');
    const wired = /const leaving = wantsOutOf\(next, pair\);/.test(app) && /wantsOut: wantsOutOf\(withPerkMorale\(decided\.challenge/.test(app);
    assert(gone && fresh && wired, 'MD6: tu piloto con ánimo por debajo de 20 deja el equipo en el invierno y quien llega empieza con ánimo 70 (sin anotar)',
      JSON.stringify({ before, after, morale, wired }));
  });

  await test('MD6.4: el mercado mira el coche del año', () => {
    const base = C.newChallenge(team, SEED).career.management.contracts;
    const open = { ...base, contracts: Object.fromEntries(Object.entries(base.contracts).map(([id, c]) => [id, { ...c, until: 1 }])) };
    const byLevel = Object.keys(TEAMS).sort((a, b) => TEAMS[b].carPerformance - TEAMS[a].carPerformance);
    const plain = K.resolveMarket(open, 1, 7), sameOrder = K.resolveMarket(open, 1, 7, [], [], { teamOrder: byLevel }), reversed = K.resolveMarket(open, 1, 7, [], [], { teamOrder: [...byLevel].reverse() });
    const ordered = same(plain, sameOrder) && !same(plain, reversed);
    const season = src('src/simulation/Season.ts');
    const wired = /career\.management\.marketByForm && form \? Object\.keys\(form\)\.sort\(\(a, b\) => form\[b\]\.carPerformance - form\[a\]\.carPerformance/.test(season)
      && /closeManagementSeason\(career\.management, order, teamOrder \? \{ teamOrder \} : \{\}\)/.test(season);
    assert(ordered && wired, 'MD6: en el Desafío los equipos eligen por el orden de su coche del año que empieza; sin ese orden (carrera profesional) el mercado da exactamente lo mismo que antes',
      JSON.stringify({ ordered, wired }));
  });

  await test('MD6.5: años sin fin', () => {
    const years = story(SEED, 15);
    const realNames = /\b(Verstappen|Hamilton|Leclerc|Norris|Alonso|Russell|Sainz|Piastri|Gasly|Ocon|Albon|Stroll|Hulkenberg|Tsunoda|Bottas|Zhou|Magnussen|Perez|Sargeant|Lawson|Bearman|Antonelli|Colapinto|Hadjar|Bortoleto|Doohan)\b/;
    const checks = years.map(({ p }) => {
      const roster = K.rosterOf(p.management.contracts), ids = Object.keys(roster);
      return {
        n: ids.length, pairs: Object.keys(TEAMS).every(t => K.pairOf(p.management.contracts, t).length === 2),
        names: new Set(ids.map(id => `${roster[id].firstName} ${roster[id].lastName}`)).size === ids.length, numbers: new Set(ids.map(id => roster[id].number)).size === ids.length,
        original: ids.filter(id => DRIVERS[id]).length, newNames: ids.filter(id => !DRIVERS[id]).map(id => `${roster[id].firstName} ${roster[id].lastName}`),
        maxAge: Math.max(...ids.map(id => p.management.ages[id] ?? 0)),
      };
    });
    const grid = checks.every(c => c.n === 20 && c.pairs && c.names && c.numbers && c.maxAge <= M.CHALLENGE_RETIRE_AGE);
    const renewal = checks[0].original > checks[14].original && checks[14].newNames.length >= 6 && checks.every(c => c.newNames.every(name => !realNames.test(name)));
    assert(grid && renewal, 'MD6: en 15 temporadas seguidas siempre hay 20 pilotos, dos por equipo, sin nombres ni dorsales repetidos y nadie pasa de 41 años; los veteranos se retiran y entran novatos con nombres de parodia',
      JSON.stringify({ years: checks.map(c => [c.n, c.pairs, c.names, c.numbers, c.original, c.maxAge]), last: checks[14].newNames }));
  });

  await test('MD6.6: pantallas y capturas', async () => {
    const { ChallengeRumorsPanel, ChallengeSillySeason } = await server.ssrLoadModule('/src/components/ChallengeSillySeason.tsx');
    const { WinterScreen } = await server.ssrLoadModule('/src/components/WinterScreen.tsx');
    const rumors = [{ year: 2023, driverId: 'a', name: 'Pilo Toez', from: 'haas', to: 'ferrari', text: 'Fuentes del paddock sitúan a Pilo Toez en Scuderia.', result: 'cumplido' }, { year: 2023, driverId: 'b', name: 'Otro', from: 'haas', to: 'alpine', text: 'Otro rumor.', result: 'humo' }];
    const panel = renderToStaticMarkup(createElement(ChallengeRumorsPanel, { rumors }));
    const report = { version: 1, season: 1, nextSeason: 2, year: 2023, teamId: team, teamName: 'Vowlliams', close: { champion: 'X', constructorsChampion: 'Y', races: 22, position: 7, points: 40, prize: 1000, balance: 2000 },
      board: { objective: 7, position: 7, met: true, money: 0, dismissed: false, lastChance: false, newTeamName: null, confidence: 60, nextObjective: 7 },
      market: { retired: [{ name: 'Vete Rano', age: 41, teamName: 'Haas' }], moves: [], promoted: [{ name: 'Nova To', to: 'Haas' }], left: [] }, grid: [], car: { teamName: 'Vowlliams', legacy: [], objective: 7, balance: 2000 } };
    const silly = createElement(ChallengeSillySeason, { report, rumors, bombazo: { name: 'Estre Lla', from: 'ferrari', to: 'mclaren' }, teamName: nameOf });
    const sillyHtml = renderToStaticMarkup(silly);
    const winter = renderToStaticMarkup(createElement(WinterScreen, { report, onConfirm: () => {}, silly, initialStep: 3 }));
    const ok = /Rumores del paddock/.test(panel) && /Bombazo en el mercado/.test(sillyHtml) && /Se cumplió/.test(sillyHtml) && /Humo/.test(sillyHtml) && /Vete Rano/.test(sillyHtml) && /Nova To/.test(sillyHtml)
      && /Paso 4 de 6 · Silly season/.test(winter) && /Bombazo en el mercado/.test(winter);
    const shots = ['rumores-escritorio.png', 'rumores-movil.png', 'silly-escritorio.png', 'silly-movil.png'].map(f => `docs/md6/${f}`);
    const shotsOk = shots.every(f => existsSync(f) && statSync(f).size > 20000);
    assert(ok && shotsOk, 'MD6: panel de rumores en la sede y paso «Silly season» del invierno con el fichaje sonado, los rumores resueltos, retiradas y novatos; capturas en escritorio y en móvil (docs/md6/)',
      JSON.stringify({ ok, shots: shots.map(f => [f, existsSync(f)]) }));
  });
}
