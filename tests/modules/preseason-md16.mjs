// MD16 — Pretemporada (Sprint 17). Alcance aprobado por el usuario el 29/11/2026 («Sí, adelante»): en el Desafío, al
// empezar cada temporada (también la primera), una pantalla «Pretemporada» tras la presentación y antes de la primera
// carta de evento. Se reparten 6 días de test entre fiabilidad, rendimiento, neumáticos y correlación del túnel; cada
// área sale mejor o peor según el azar, nunca se enseña cuánto y solo cuenta en los 4 primeros Grandes Premios. Tabla de
// tiempos de test engañosos de los 10 equipos y 3 rumores del paddock, unos ciertos y otros falsos. Contrato:
//  1. 6 días entre 4 áreas, guardado con la temporada, las partidas de antes cargan bien y con la misma semilla lo mismo.
//  2. Más días en un área dan más de su efecto en los 4 primeros Grandes Premios (fiabilidad, ritmo, margen de neumáticos
//     en los libres y el primer proyecto más corto) y desde el 5.º todo igual.
//  3. Con muchas semillas el orden de los tiempos de test no coincide con el real al menos en el 30 % de los casos y el
//     coche más rápido sale entre los 5 primeros de la tabla al menos el 80 %.
//  4. 3 rumores por pretemporada, al menos uno cierto y uno falso, solo con nombres de parodia.
//  5. Ninguna pantalla enseña el efecto real en cifras; MD2, MD5, MD13 y MD15 siguen pasando (sus módulos, en la suite).
//  6. En el juego, al empezar una temporada se reparten los días y se ven los tiempos y los rumores, con capturas de
//     escritorio y móvil en docs/md16/ y su explicación.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const SEED = 'MD16-PRET';

export default async function run({ server, assert, test }) {
  const P = await server.ssrLoadModule('/src/simulation/Preseason.ts');
  const C = await server.ssrLoadModule('/src/simulation/Challenge.ts');
  const D = await server.ssrLoadModule('/src/simulation/Development.ts');
  const practice = await server.ssrLoadModule('/src/simulation/Practice.ts');
  const { RaceSimulation } = await server.ssrLoadModule('/src/simulation/RaceSimulation.ts');
  const { teamFormFor, evolveForm } = await server.ssrLoadModule('/src/data/seasons.ts');
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const days = (f, r, n, c) => ({ fiabilidad: f, rendimiento: r, neumaticos: n, correlacion: c });
  const form = teamFormFor(2025);
  const seedOf = (text, year) => C.challengeSeed(text, `pretemporada-${year}`);

  await test('MD16.1: el reparto de los 6 días, guardado', () => {
    const ok = P.makePreseason(2025, days(2, 2, 1, 1)), seven = P.makePreseason(2025, days(3, 2, 1, 1)), five = P.makePreseason(2025, days(2, 1, 1, 1)), neg = P.makePreseason(2025, days(7, -1, 0, 0));
    assert(P.PRESEASON.DAYS === 6 && P.PRESEASON_AREAS.length === 4 && ok && !seven && !five && !neg, 'MD16: se reparten exactamente 6 días entre fiabilidad, rendimiento, neumáticos y correlación');
    const info = C.choosePreseason({ seed: SEED }, 2025, days(2, 2, 1, 1));
    const back = C.parseChallenge(JSON.parse(JSON.stringify(info)));
    assert(same(back.preseason, { year: 2025, days: days(2, 2, 1, 1) }) && !C.needsPreseason(back, 2025) && C.needsPreseason(back, 2026), 'MD16: el reparto se guarda con su año y al año siguiente toca otra pretemporada');
    const old = C.parseChallenge({ seed: SEED }), broken = C.parseChallenge({ seed: SEED, preseason: { year: 2025, days: days(6, 6, 0, 0) } });
    assert(old.preseason === undefined && broken.preseason === undefined && C.needsPreseason(old, 2025), 'MD16: las partidas de antes cargan sin pretemporada (y un reparto roto se descarta)');
    assert(same(C.choosePreseason(info, 2025, days(0, 0, 0, 6)), info), 'MD16: hecha la de un año, no se cambia');
    const s = seedOf(SEED, 2025), st = P.makePreseason(2025, days(2, 2, 1, 1));
    assert(same(P.preseasonEffects(st, s), P.preseasonEffects(st, seedOf(SEED, 2025))) && same(P.testTimes(form, 'haas', s), P.testTimes(form, 'haas', s)) && same(P.preseasonRumors(form, 'haas', s), P.preseasonRumors(form, 'haas', s)),
      'MD16: con la misma semilla, los mismos efectos, tiempos y rumores');
    assert(!same(P.testTimes(form, 'haas', s), P.testTimes(form, 'haas', seedOf('OTRA-SEMILLA', 2025))), 'MD16: con otra semilla, otros tiempos');
  });

  await test('MD16.2: más días, más efecto, solo en los 4 primeros Grandes Premios', () => {
    const seeds = Array.from({ length: 60 }, (_, i) => seedOf(`S${i}`, 2025));
    // Los días que no van al área van a la siguiente: 0, 3 y 6 días en el área.
    const split = (area, n) => { const next = P.PRESEASON_AREAS[(P.PRESEASON_AREAS.indexOf(area) + 1) % 4]; return days(...P.PRESEASON_AREAS.map(a => (a === area ? n : a === next ? 6 - n : 0))); };
    const all = (area, key) => seeds.every(s => {
      const [none, half, full] = [0, 3, 6].map(n => P.preseasonEffects(P.makePreseason(2025, split(area, n)), s)[key]);
      return full >= half && half >= none && full > none;
    });
    assert(all('fiabilidad', 'reliability') && all('rendimiento', 'pace') && all('neumaticos', 'tyreLaps') && all('correlacion', 'correlation'), 'MD16: en cada área, 6 días dan más que 3 y 3 más que ninguno');
    // Suerte: el mismo reparto no da lo mismo en todas las partidas.
    const paces = new Set(seeds.map(s => P.preseasonEffects(P.makePreseason(2025, days(0, 6, 0, 0)), s).pace));
    assert(paces.size > 20, 'MD16: cada área sale mejor o peor según el azar de la partida', `${paces.size} valores distintos de 60`);
    // En la carrera y la simulación rápida: ritmo y fiabilidad del coche, solo del tuyo y solo hasta el 4.º Gran Premio.
    const st = P.makePreseason(2025, days(3, 3, 0, 0)), s = seedOf(SEED, 2025);
    const early = P.activeEffects(st, 2025, 3, s), late = P.activeEffects(st, 2025, 4, s), otherYear = P.activeEffects(st, 2026, 0, s);
    const boosted = P.withPreseason(form, 'haas', early);
    assert(boosted.haas.carPerformance > form.haas.carPerformance && boosted.haas.reliability > form.haas.reliability && same(boosted.mclaren, form.mclaren), 'MD16: en los primeros Grandes Premios tu coche va algo más rápido y se rompe menos (los rivales, igual)');
    assert(same(P.withPreseason(form, 'haas', late), form) && same(P.withPreseason(form, 'haas', otherYear), form), 'MD16: desde el 5.º Gran Premio (y con la pretemporada de otro año) todo igual', JSON.stringify(late));
    // Neumáticos: menos margen en la vida estimada de los libres.
    const sim = new RaceSimulation('barcelona'), car = sim.cars[0];
    const drivers = sim.cars.map(c => ({ driverId: c.driver.id, code: c.driver.code, teamId: c.driver.teamId, simulatorLevel: 1, lapTable: sim.setupLapTable(c.driver.id, practice.allSetups().slice(0, 6)), tyreWear: 1 }));
    const learn = (sprint, laps) => practice.runPractice({ round: 1, seed: 3, sprintWeekend: sprint, lapLengthMeters: 4657, programs: { [car.driver.id]: 'tanda-larga' },
      drivers: drivers.map(d => (d.driverId === car.driver.id ? { ...d, tyreBonus: laps } : d)) }).learning[car.driver.id].tyreLifeMargin;
    assert(learn(false, 1) < learn(false, 0) && learn(true, 2) < learn(true, 1) && learn(true, 1) < learn(true, 0) && learn(false, 9) === 1, 'MD16: con los días de neumáticos la vida estimada sale con menos margen (nunca cero)', `${learn(false, 0)} → ${learn(false, 1)}; sprint ${learn(true, 0)} → ${learn(true, 1)} → ${learn(true, 2)}`);
    // Correlación: el primer proyecto de la temporada tarda un Gran Premio menos; el segundo, no.
    const started = D.startProject(D.emptyProgram ? D.emptyProgram() : { teams: {} }, 'haas', 'alerones', 1, 7).program;
    const on = { reliability: 0, pace: 0, tyreLaps: 0, correlation: 1 }, off = { ...on, correlation: 0 };
    const first = P.shortenFirstProject(started, 'haas', on, false, 1), none = P.shortenFirstProject(started, 'haas', off, false, 1), again = P.shortenFirstProject(started, 'haas', on, true, 1);
    const end = p => p.teams.haas.projects.at(-1);
    assert(first.used && end(first.program).researchEndRace === end(started).researchEndRace - 1 && end(first.program).readyRace === end(started).readyRace - 1 && same(none.program, started) && same(again.program, started),
      'MD16: con correlación el primer proyecto tarda un Gran Premio menos; sin ella, o ya usada, igual', `${end(started).researchEndRace} → ${end(first.program).researchEndRace}`);
    const app = src('src/App.tsx');
    assert(/withPreseason\(/.test(app) && /tyreBonus: /.test(app) && /shortenFirstProject\(/.test(app) && /tyreBonus \?\? 0/.test(src('src/simulation/Practice.ts')),
      'MD16: la aplicación lleva la pretemporada a la carrera, la simulación rápida, los libres y el primer proyecto');
  });

  await test('MD16.3: tiempos de test engañosos', () => {
    let differ = 0, bestTop5 = 0;
    const runs = 400;
    for (let i = 0; i < runs; i++) {
      const f = i % 2 ? form : evolveForm(form, 2026 + (i % 7), { legacy: {} }, i + 1);
      const real = Object.keys(f).sort((a, b) => f[b].carPerformance - f[a].carPerformance);
      const player = real[(i * 3) % 10];
      const shown = P.testTimes(f, player, seedOf(`T${i}`, 2025)).map(t => t.teamId);
      if (shown.join() !== real.join()) differ++;
      if (shown.slice(0, 5).includes(real[0])) bestTop5++;
    }
    assert(differ / runs >= 0.3, 'MD16: el orden de los tiempos de test no coincide con el real al menos en el 30 % de los casos', `${(differ / runs * 100).toFixed(1)} %`);
    assert(bestTop5 / runs >= 0.8, 'MD16: y el coche más rápido sale entre los 5 primeros de la tabla al menos el 80 %', `${(bestTop5 / runs * 100).toFixed(1)} %`);
    const t = P.testTimes(form, 'haas', seedOf(SEED, 2025));
    assert(t.length === 10 && new Set(t.map(x => x.teamId)).size === 10 && t.every((x, k) => k === 0 || x.lapSec >= t[k - 1].lapSec), 'MD16: los 10 equipos, del más rápido al más lento');
  });

  await test('MD16.4: los rumores del paddock', () => {
    const REAL = /\b(Red Bull|Ferrari|Mercedes|McLaren|Williams|Haas|Alpine|Aston Martin|Sauber|Racing Bulls|Kick|Stake|Visa|Cash App|Oracle|Petronas|Aramco|MoneyGram)\b/;
    let ok = true, why = '';
    for (let i = 0; i < 200; i++) {
      const f = i % 2 ? form : evolveForm(form, 2027, { legacy: {} }, i + 1);
      const player = Object.keys(f)[i % 10];
      const r = P.preseasonRumors(f, player, seedOf(`R${i}`, 2025));
      const good = r.length === 3 && r.some(x => x.true) && r.some(x => !x.true) && r.every(x => x.teamId !== player && !REAL.test(x.text)) && new Set(r.map(x => x.teamId)).size === 3;
      if (!good) { ok = false; why = JSON.stringify(r); break; }
    }
    assert(ok, 'MD16: 3 rumores sobre rivales distintos, al menos uno cierto y uno falso, sin marcas reales', why);
  });

  await test('MD16.5: el efecto real no se enseña', async () => {
    const { PreseasonScreen } = await server.ssrLoadModule('/src/components/PreseasonScreen.tsx');
    const html = renderToStaticMarkup(createElement(PreseasonScreen, { year: 2025, form, playerTeamId: 'haas', seed: seedOf(SEED, 2025), onDone: () => {} }));
    const text = html.replace(/<[^>]+>/g, ' ');
    assert(/Pretemporada/.test(text) && /Fiabilidad/.test(text) && /Correlación del túnel/.test(text) && /6 días|Quedan 6/.test(text), 'MD16: la pantalla de la pretemporada reparte los 6 días entre las 4 áreas');
    assert(!/[▲▼%]|\+0,|0\.00|décima/.test(text), 'MD16: sin cifras del efecto real', text.slice(0, 300));
    const shown = ['src/components/PreseasonScreen.tsx', 'src/components/HubHome.tsx'].map(src).join('\n');
    assert(!/RELIABILITY_PER_DAY|PACE_PER_DAY|preseasonEffects|activeEffects/.test(shown), 'MD16: ninguna pantalla lee el efecto real');
  });

  await test('MD16.6: probado en el juego', () => {
    const shots = ['docs/md16/pretemporada-escritorio.png', 'docs/md16/pretemporada-movil.png'];
    const doc = existsSync('docs/md16-pretemporada.md') ? src('docs/md16-pretemporada.md') : '';
    assert(shots.every(f => existsSync(f) && statSync(f).size > 20000) && /tiempos/i.test(doc) && /rumores/i.test(doc), 'MD16: la pretemporada en el juego, capturada en escritorio y móvil y explicada');
  });
}
