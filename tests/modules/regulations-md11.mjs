// MD11 — El reglamento como datos (Sprint 17). Alcance aprobado por el usuario el 28/11/2026 («Opción A»): un reglamento
// de parodia de la FAI por año (2023, 2024, 2025 y 2026; de 2027 en adelante el de 2026 hasta las votaciones de MD12) que
// el motor lee de verdad, con lo que ya sabe hacer. Cambia según el año: el punto de la vuelta rápida (2023 y 2024), las
// dos paradas de Mónaco (desde 2025) y, en 2026, la energía (más eléctrica, sin MGU-H) y el «modo adelantamiento» en vez
// del DRS (se activa igual, a menos de 1 s). La carrera libre sigue con el perfil de siempre. Contrato:
//  1. Un reglamento por año con unidad y fuente en cada valor, válido; 2027+ el de 2026, antes de 2023 el de 2023.
//  2. Puntos y vuelta rápida: los mismos puntos de hoy, leídos del reglamento; el punto de la vuelta rápida solo en 2023
//     y 2024.
//  3. El motor usa el reglamento del año: Mónaco pide dos paradas desde 2025 y una antes; la carrera libre no cambia;
//     guardar y cargar conserva el reglamento.
//  4. 2026: energía de 2026 sin salirse de sus límites, adelantamiento a menos de 1 s, tiempos por vuelta cerca de los
//     de 2025 en el mismo circuito y con adelantamientos.
//  5. La interfaz: «Reglas: FAI 2026» en el inicio, lo que cambia en la presentación y «Adelantamiento» en vez de «DRS».
//  6. Capturas en docs/md11/ y su explicación, tras una partida que llega a 2026.
// [28/11/2026, con permiso del usuario] MD12: en los casos 2 y 5, los puntos de la simulación rápida y las etiquetas del
// inicio leen el reglamento de la temporada.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { raceFactory } from '../support/race.mjs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

export default async function run({ server, assert, test }) {
  const R = await server.ssrLoadModule('/src/rules/regulations.ts');
  const S = await server.ssrLoadModule('/src/rules/ruleSets.ts');
  const make = await raceFactory(server);

  await test('MD11.1: un reglamento por año, con unidad y fuente', () => {
    const years = [2023, 2024, 2025, 2026];
    const regs = years.map(y => R.regulationFor(y));
    const own = new Set(regs.map(r => r.ruleSetId)).size === 4 && regs.every((r, i) => r.year === years[i] && /FAI/.test(r.label));
    const valid = regs.every(r => S.ruleSetExists(r.ruleSetId) && S.validateRuleSet(S.getRuleSet(r.ruleSetId)).length === 0
      && Object.values(S.getRuleSet(r.ruleSetId).values).every(v => v.unit && v.source));
    const later = [2027, 2033, 2050].every(y => R.regulationFor(y) === R.regulationFor(2026)) && R.regulationFor(2019) === R.regulationFor(2023);
    const byId = regs.every(r => R.regulationByRuleSet(r.ruleSetId) === r);
    assert(own && valid && later && byId, 'MD11: un reglamento de la FAI para 2023, 2024, 2025 y 2026, válido y con unidad y fuente; de 2027 en adelante el de 2026 y antes de 2023 el de 2023',
      JSON.stringify({ own, valid, later, byId, ids: regs.map(r => r.ruleSetId) }));
  });

  await test('MD11.2: puntos y vuelta rápida del reglamento', async () => {
    const { pointsTable, POINTS_2025, SPRINT_POINTS } = await server.ssrLoadModule('/src/simulation/RaceResult.ts');
    const { fastestLapPoint } = await server.ssrLoadModule('/src/data/calendar.ts');
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const points = [2023, 2024, 2025, 2026, 2031].every(y => same(R.regulationFor(y).points.race, POINTS_2025) && same(R.regulationFor(y).points.sprint, SPRINT_POINTS));
    const flap = [2023, 2024].every(y => R.regulationFor(y).fastestLapPoint && fastestLapPoint(y)) && [2025, 2026, 2030].every(y => !R.regulationFor(y).fastestLapPoint && !fastestLapPoint(y));
    // La tabla de la carrera sale del reglamento que se le pasa (sin él, la de siempre).
    const ctx = { totalLaps: 50, suspended: false, greenLaps: 50, leaderLaps: 50 };
    const custom = { race: [9, 5, 1], sprint: [3, 1] };
    const read = same(pointsTable({ ...ctx, points: custom }), custom.race) && same(pointsTable({ ...ctx, format: 'sprint', points: custom }), custom.sprint) && same(pointsTable(ctx), POINTS_2025);
    // [Cambiado el 28/11/2026 con permiso del usuario, por MD12] La simulación rápida lee los puntos del reglamento de la
    // temporada (seasonRegulation: el del año o, en el Desafío desde 2027, el votado).
    const wired = /points: regulationByRuleSet\(sim\.rules\.id\)/.test(src('src/simulation/race/startAndResult.ts')) && /points: seasonRegulation\(season\)\.points/.test(src('src/App.tsx'));
    assert(points && flap && read && wired, 'MD11: los puntos de carrera y sprint salen del reglamento del año (los mismos de hoy) y el punto de la vuelta rápida solo en 2023 y 2024',
      JSON.stringify({ points, flap, read, wired }));
  });

  await test('MD11.3: el motor usa el reglamento del año', async () => {
    const { tireCompliance } = await server.ssrLoadModule('/src/simulation/TireInventory.ts');
    const { minStopsFor } = await server.ssrLoadModule('/src/simulation/StrategyOptimizer.ts');
    const { createSnapshot, restoreSnapshot } = await server.ssrLoadModule('/src/simulation/Snapshot.ts');
    const sim = make('monaco', 1);
    const sets = y => { sim.setRuleSet(S.getRuleSet(R.regulationFor(y).ruleSetId)); return sim.rule('monacoSetsRequired'); };
    const monaco = sets(2023) === 0 && sets(2024) === 0 && sets(2025) === 3 && sets(2026) === 3;
    // Dos juegos usados de dos compuestos: vale en 2024 y no en 2025.
    const inv = { sets: [{ id: 'a', compound: 'soft' }, { id: 'b', compound: 'medium' }], usedIds: ['a', 'b'], mountedId: 'b' };
    const comply = tireCompliance(inv, 'monaco', true, 0).satisfied && !tireCompliance(inv, 'monaco', true, 3).satisfied && !tireCompliance(inv, 'monaco').satisfied;
    const stops = minStopsFor('monaco', 0) === 1 && minStopsFor('monaco', 3) === 2 && minStopsFor('monaco') === 2 && minStopsFor('monza', 3) === 1;
    const app = src('src/App.tsx');
    const free = /simulation\.setRuleSet\(getRuleSet\(mode === 'career' \? regulationFor\(seasonYear\(season\)\)\.ruleSetId : DEFAULT_RULE_SET_ID\)\)/.test(app)
      && new (sim.constructor)('barcelona').rules.id === S.DEFAULT_RULE_SET_ID;
    sim.setRuleSet(S.getRuleSet(R.regulationFor(2026).ruleSetId));
    const snap = JSON.parse(JSON.stringify(createSnapshot(sim)));
    const other = make('monaco', 1);
    const outcome = restoreSnapshot(other, snap);
    const kept = snap.ruleSetId === 'temporada-2026' && (outcome.ok ?? true) && other.rules.id === 'temporada-2026';
    assert(monaco && comply && stops && free && kept, 'MD11: Mónaco pide dos paradas desde 2025 y una antes, la carrera libre sigue con el perfil de siempre y una carrera guardada conserva su reglamento',
      JSON.stringify({ monaco, comply, stops, free, kept, restored: other.rules.id }));
  });

  await test('MD11.4: 2026, energía y adelantamiento', async () => {
    const set26 = S.getRuleSet(R.regulationFor(2026).ruleSetId), set25 = S.getRuleSet(R.regulationFor(2025).ruleSetId);
    const v = k => S.ruleValue(set26, k);
    const energy = v('mgukMaxPowerKw') === 350 && v('esRecoverMaxMjPerLap') > S.ruleValue(set25, 'esRecoverMaxMjPerLap') && v('mguhDirectKw') === 0 && S.ruleValue(set25, 'mguhDirectKw') > 0;
    const gate = v('drsGapSec') === 1 && R.regulationFor(2026).overtakeName === 'Adelantamiento' && R.regulationFor(2025).overtakeName === 'DRS';
    // Tres vueltas con un coche en Barcelona, misma semilla, con los dos reglamentos.
    const laps = set => {
      const sim = make('barcelona', 1); sim.setRuleSet(set); sim.setSeed(7); sim.setFixedStep(0.02);
      const car = sim.cars[0], times = [];
      let stored = [Infinity, -Infinity], lap = car.currentLap, t0 = null;
      while (times.length < 3 && sim.raceTimeSec < 600) {
        sim.update(1 / 60);
        if (car.energy) stored = [Math.min(stored[0], car.energy.storedMJ), Math.max(stored[1], car.energy.storedMJ)];
        if (car.currentLap !== lap) { if (t0 !== null) times.push(sim.raceTimeSec - t0); t0 = sim.raceTimeSec; lap = car.currentLap; }
      }
      return { mean: times.reduce((a, b) => a + b, 0) / Math.max(1, times.length), stored, limit: sim.energyLimits.storageMj, n: times.length };
    };
    const a = laps(set25), b = laps(set26);
    const close = a.n === 3 && b.n === 3 && Math.abs(b.mean - a.mean) / a.mean <= 0.02;
    const bounded = b.stored[0] >= -1e-9 && b.stored[1] <= b.limit + 1e-9;
    // Un blando nuevo detrás de un duro gastado, con el reglamento de 2026: adelanta.
    const sim = make('barcelona', 2), [ahead, behind] = sim.cars;
    sim.setRuleSet(set26);
    behind.team = structuredClone(ahead.team); behind.driver = structuredClone(ahead.driver);
    behind.technical = ahead.technical ? structuredClone(ahead.technical) : undefined;
    const L = sim.activeTrack.lapLengthMeters, pb = 3.2 - 55 / L;
    Object.assign(ahead, { progress: 3.2, trackT: 0.2, currentLap: 3, currentSpeedKmh: 200 });
    Object.assign(behind, { progress: pb, trackT: ((pb % 1) + 1) % 1, currentLap: Math.floor(pb), currentSpeedKmh: 200 });
    const tyres = (car, compound, health) => Object.assign(car.tires, { compound, health, healthFL: health, healthFR: health, healthRL: health, healthRR: health });
    tyres(ahead, 'hard', 35); tyres(behind, 'soft', 100); ahead.pitStop.playerControlled = true;
    sim.setSeed(42); sim.setFixedStep(0.02);
    const lap0 = behind.currentLap;
    while (behind.progress < ahead.progress && behind.currentLap <= lap0 + 3 && sim.raceTimeSec < 900) sim.update(1 / 60);
    const passed = behind.progress > ahead.progress;
    assert(energy && gate && close && bounded && passed, 'MD11: en 2026 la energía es la de 2026 sin salirse de sus límites, el adelantamiento se activa a menos de 1 s, el ritmo queda a menos del 2 % del de 2025 y se adelanta',
      JSON.stringify({ energy, gate, close, bounded, passed, lap25: +a.mean.toFixed(3), lap26: +b.mean.toFixed(3), stored: b.stored.map(x => +x.toFixed(3)) }));
  });

  await test('MD11.5: la interfaz con el reglamento del año', () => {
    const home = src('src/components/HomeScreen.tsx'), app = src('src/App.tsx');
    // En la carrera profesional el inicio es el de la gestión (HubHome): la etiqueta va en la tarjeta de la siguiente carrera.
    // [Cambiado el 28/11/2026 con permiso del usuario, por MD12] Las dos etiquetas leen el reglamento de la temporada
    // (seasonRegulation: el del año o, en el Desafío desde 2027, el votado), no regulationFor(seasonYear(season)).
    const hub = /Reglas: <b>\{next\.rules\}<\/b>/.test(src('src/components/HubHome.tsx')) && /rules: seasonRegulation\(season\)\.label/.test(app);
    const label = hub && /Reglas: <strong>\{rulesLabel/.test(home) && /rulesLabel=\{mode === 'career' \? seasonRegulation\(season\)\.label/.test(app) && R.regulationFor(2026).label === 'FAI 2026';
    const pres = /data-rules/.test(src('src/components/SeasonPresentation.tsx')) && R.regulationFor(2026).changes.length >= 2 && R.regulationFor(2025).changes.length >= 1;
    const badge = src('src/components/DrsStatusBadge.tsx');
    const overtake = /activeRegulation\(\)\.overtakeName/.test(badge) && /setActiveRegulation\(/.test(app);
    assert(label && pres && overtake, 'MD11: «Reglas: FAI 2026» en el inicio, lo que cambia ese año en la presentación de la temporada y «Adelantamiento» en vez de «DRS» en 2026',
      JSON.stringify({ label, pres, overtake }));
  });

  await test('MD11.6: capturas y documentación', () => {
    const shots = ['inicio-escritorio.png', 'inicio-movil.png', 'presentacion-escritorio.png', 'presentacion-movil.png', 'carrera-escritorio.png', 'carrera-movil.png'].map(f => `docs/md11/${f}`);
    const shotsOk = shots.every(f => existsSync(f) && statSync(f).size > 20000);
    const doc = existsSync('docs/md11-reglamento.md') ? src('docs/md11-reglamento.md') : '';
    const docOk = doc.includes('MD11') && doc.includes('Probado en el juego') && /2026/.test(doc) && !/PENDIENTE/.test(doc);
    assert(shotsOk && docOk, 'MD11: capturas del inicio, la presentación y la carrera de 2026 en escritorio y en móvil (docs/md11/) y su explicación, tras una partida que llega a 2026',
      JSON.stringify({ shots: shots.map(f => [f, existsSync(f)]), docOk }));
  });
}
