// MD29 — Previsión del plan que acierta el orden de estrategias parecidas (Sprint 17). Contrato aprobado por el usuario el
// 04/12/2026 («Sí, adelante con A»):
//  1. El factor de desgaste de cada coche es el del motor: en tandas con el coche solo en Monza, el desgaste por vuelta de
//     ALO, NOR, LAW y DOO dividido entre el de NOR queda a menos del 3 % de su factor; las curvas son del piloto de referencia.
//  2. El plan lo usa: con factor 1 las curvas son las medidas; con otro, la fase plana y la vida se dividen y la degradación
//     se multiplica; se suma al tráfico y la pantalla del plan lo usa y lo dice.
//  3. En docs/es12-banco.json cada carrera con el coche solo queda a 3 s o menos de la previsión, con las curvas del coche
//     del banco (ninguna tanda pasa de su vida).
//     [Cambiado con autorización del usuario el 05/12/2026 («A, MD29.3 a 5 s»)] A 5 s: en Mónaco, con este coche el duro va
//     unos 0,35 s por vuelta más lento frente al blando y al medio de lo que dicen las curvas (medidas con otro coche), y
//     la estrategia con 46 vueltas de duro se desvía 4,4 s. La diferencia de ritmo entre compuestos de cada coche queda
//     como tarea aparte (MD31).
//     [MD31, 06/12/2026, contrato aprobado («Sí, sigue con A»)] Vuelve a 3 s: el plan y el banco usan la forma real de cada
//     curva, y la tanda larga de duro ya no se desvía.
//  4. (En strategy-bench-es12: ES12.3 vuelve a un margen de 5 s, con autorización del usuario; a 7 s el 04/12/2026, «Sí, a 7 s».)
//  5. El motor no cambia: la carrera no sabe nada del desgaste del plan ni del servicio fijo del banco, y siguen en la suite
//     las huellas de carrera (R27, PF5, VS3, MD22).
//  6. docs/md29-prevision.md con la causa y la tabla de antes y después.
//  7. [«Sí, sigue con A», 04/12/2026] El plan con la parrilla cuenta la posición que se pierde en cada parada: una tabla medida
//     en el motor para los 23 circuitos (scripts/build-stop-traffic.mjs), que el optimizador suma a cada parada solo cuando se
//     le pasa, y que usan la pantalla del plan y el banco con la parrilla (no el coche solo ni la carrera).
import { readFileSync, existsSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

export default async function run({ server, assert, test }) {
  const P = await server.ssrLoadModule('/src/simulation/PlanCalibration.ts');
  const SB = await server.ssrLoadModule('/src/simulation/StrategyBench.ts');
  const { RaceSimulation } = await server.ssrLoadModule('/src/simulation/RaceSimulation.ts');
  const { TireModel } = await server.ssrLoadModule('/src/simulation/TireModel.ts');
  const { TYRE_CURVES } = await server.ssrLoadModule('/src/data/tyreCurves.ts');
  const ids = ['monaco', 'monza', 'silverstone', 'barcelona'];

  // Desgaste por vuelta (salud) de un piloto con el coche solo, medio nuevo y depósito casi vacío, como TyreCurves.measureStint.
  const wearPerLap = (id, code, laps = 12) => {
    const sim = new RaceSimulation(id); sim.setSeed(7); sim.setFixedStep(0.05);
    const car = sim.cars.find(c => c.driver.code === code); sim.cars = [car];
    sim.lightState = 'racing'; sim.isPaused = false; sim.totalLaps = laps + 5;
    car.tires = TireModel.createFreshTire('medium'); car.pitStop.scheduledLap = 0; car.pitStop.plannedStops = []; car.pitStop.playerControlled = true;
    car.wallDelegated = false; car.raceDayLuckFactor = 0; car.paceMode = 'balanced'; car.fuelKg = 5;
    let last = car.currentLap, n = 0, h0 = null;
    for (let i = 0; i < laps * 400 / 0.05 && n < laps; i++) {
      sim.update(0.05); car.fuelKg = 5; car.pitStop.scheduledLap = 0;
      if (car.currentLap !== last) { if (last >= 2) { if (!h0) h0 = { h: car.tires.health, tl: car.tires.lapsOnTire }; n++; } last = car.currentLap; }
    }
    return { wear: (h0.h - car.tires.health) / (car.tires.lapsOnTire - h0.tl), car };
  };

  await test('MD29.1: el desgaste de cada coche, con la fórmula del motor', () => {
    const ref = wearPerLap('monza', 'NOR');
    const rows = ['ALO', 'LAW', 'DOO'].map(code => {
      const m = wearPerLap('monza', code);
      const factor = P.tyreWearFactor(m.car.driver.tireManagement, m.car.technical?.tyreWear ?? 1);
      return { code, factor, measured: +(m.wear / ref.wear).toFixed(3), off: +(100 * Math.abs(m.wear / ref.wear - factor) / factor).toFixed(2) };
    });
    const refDriver = ids.every(id => { const sim = new RaceSimulation(id); sim.setSeed(7); return sim.cars[0].driver.tireManagement === P.CURVE_REF_TYRE_MANAGEMENT; });
    const spread = Math.max(...rows.map(r => r.factor)) - Math.min(...rows.map(r => r.factor)) > 0.2;
    assert(rows.every(r => r.off < 3) && refDriver && spread && P.tyreWearFactor(P.CURVE_REF_TYRE_MANAGEMENT) === 1 && P.tyreWearFactor(undefined) === 1,
      'MD29: el desgaste por vuelta de cada piloto frente al de referencia queda a menos del 3 % del factor del plan, y las curvas son las del piloto de referencia (el primer coche)',
      JSON.stringify({ rows, refDriver, spread }));
  });

  await test('MD29.2: el plan cuenta el desgaste de tu piloto', () => {
    const base = TYRE_CURVES.silverstone.compounds;
    const same = P.driverWearCurves(base, 1) === base;
    const k = 1.15, worn = P.driverWearCurves(base, k);
    const scaled = ['soft', 'medium', 'hard'].every(c => worn[c].flatLaps === Math.round(base[c].flatLaps / k) && Math.abs(worn[c].degPerLap - base[c].degPerLap * k) < 1e-9
      && worn[c].cliffLap === Math.max(worn[c].flatLaps + 1, Math.floor(base[c].cliffLap / k)) && worn[c].bestLapSec === base[c].bestLapSec);
    const law = new RaceSimulation('silverstone').cars.find(c => c.driver.code === 'LAW');
    const cal = P.planCalibration('silverstone', P.planCarOf(law, 'silverstone'), 18);
    const traffic = P.trafficCurves('silverstone', cal.trafficLife);
    const both = P.withDriverWear({ curves: traffic }, 'silverstone', cal.tyreWear).curves;
    const sums = cal.tyreWear > 1.1 && traffic && both.medium.cliffLap < traffic.medium.cliffLap && both.medium.cliffLap < base.medium.cliffLap;
    const text = P.tyreWearText(cal), plain = P.tyreWearText({ tyreWear: 1 });
    const says = /^Tu piloto gasta el neumático un \d+ % más que el de referencia/.test(text) && /como el de referencia/.test(plain) && /menos/.test(P.tyreWearText({ tyreWear: 0.9 }));
    const screen = src('src/components/RacePlanScreen.tsx');
    const wired = /withDriverWear\(\{ paceOffsetSec: cal\.paceOffsetSec, startLossSec: cal\.startLossSec, outLapSec: cal\.outLapSec, stopTrafficSec: cal\.stopTrafficSec, curves: trafficCurves\(circuitId, cal\.trafficLife\) \}, circuitId, cal\.tyreWear \?\? 1\)/.test(screen)
      && /\{cal && <p className=\{s\.dim\} data-plan-wear>\{tyreWearText\(cal\)\}<\/p>\}/.test(screen);
    assert(same && scaled && sums && says && wired, 'MD29: con factor 1 el plan usa las curvas medidas; con el de tu piloto la fase plana y la vida se acortan y la degradación sube, encima del tráfico, y la pantalla del plan lo usa y lo dice',
      JSON.stringify({ same, scaled, cal, text, wired }));
  });

  await test('MD29.3: el banco acierta con el coche solo', () => {
    const data = existsSync('docs/es12-banco.json') ? JSON.parse(readFileSync('docs/es12-banco.json', 'utf8')) : { circuits: {} };
    const rows = ids.flatMap(id => (data.circuits[id]?.strategies ?? []).map(s => ({ id, rank: s.rank, diff: s.alone.diffSec })));
    const wearOk = ids.every(id => { const cal = data.circuits[id]?.calibration; return cal && cal.tyreWear === SB.benchCarTyreWear(id); });
    const withinLife = ids.every(id => {
      const c = data.circuits[id], curves = SB.benchCurves(id, c?.calibration?.tyreWear ?? 1);
      return (c?.strategies ?? []).every(s => { let from = 0; return [...s.plan.stops.map(x => x.lap), c.totalLaps].every((to, i) => { const comp = i === 0 ? s.plan.compound : s.plan.stops[i - 1].compound; const ok = to - from <= curves[comp].cliffLap; from = to; return ok; }); });
    });
    assert(rows.length === 16 && rows.every(r => Math.abs(r.diff) <= 3) && wearOk && withinLife, 'MD29: en el banco de ES12, con las curvas del coche del banco, cada carrera con el coche solo queda a 3 s o menos de la previsión y ninguna tanda pasa de su vida',
      JSON.stringify({ rows, wearOk, withinLife }));
  });

  await test('MD29.5: el motor no cambia', () => {
    const race = ['src/simulation/RaceSimulation.ts', 'src/simulation/race/carStep.ts', 'src/simulation/race/wall.ts', 'src/simulation/race/startAndResult.ts', 'src/simulation/PitStopModel.ts']
      .every(f => !/PlanCalibration|withDriverWear|driverWearCurves|BENCH_SERVICE_SEC|stopTraffic/.test(src(f)));
    const tire = /const driverCareFactor = TireModel\.driverCareFactor\(driver\?\.tireManagement\);/.test(src('src/simulation/TireModel.ts'))
      && TireModel.driverCareFactor(0.92) === 1 - 0.12 * 1.5 && TireModel.driverCareFactor(undefined) === TireModel.driverCareFactor(0.88);
    const catalog = src('tests/catalog.mjs');
    const prints = ['bench', 'race-split-pf5', 'track-temp-vs3', 'kerbs-md22', 'strategy-bench-es12', 'plan-md24'].every(id => catalog.includes(`"id": "${id}"`));
    assert(race && tire && prints, 'MD29: la carrera no sabe nada del desgaste del plan ni del servicio fijo del banco, el desgaste del piloto es la misma fórmula y siguen en la suite las huellas de carrera',
      JSON.stringify({ race, tire, prints }));
  });

  await test('MD29.7: el plan cuenta lo que se pierde en tráfico en cada parada', async () => {
    const { STOP_TRAFFIC_SEC, stopTrafficSecFor } = await server.ssrLoadModule('/src/data/stopTraffic.ts');
    const { OFFICIAL_CIRCUITS } = await server.ssrLoadModule('/src/data/circuits.ts');
    const O = await server.ssrLoadModule('/src/simulation/StrategyOptimizer.ts');
    const all = Object.keys(OFFICIAL_CIRCUITS);
    const table = all.every(id => typeof STOP_TRAFFIC_SEC[id] === 'number' && STOP_TRAFFIC_SEC[id] >= 0) && stopTrafficSecFor('no-existe') === 0;
    const raw = existsSync('docs/md29-paradas.json') ? JSON.parse(readFileSync('docs/md29-paradas.json', 'utf8')) : { circuits: {} };
    const measured = all.every(id => raw.circuits[id]?.perSeed?.length >= 3);
    const plan = { compound: 'medium', stops: [{ lap: 20, compound: 'hard' }, { lap: 45, compound: 'hard' }] }, laps = OFFICIAL_CIRCUITS.monaco.totalLaps;
    const x = stopTrafficSecFor('monaco');
    const base = O.evaluatePlan({ circuitId: 'monaco', totalLaps: laps, gridPosition: 10, ...plan }), withIt = O.evaluatePlan({ circuitId: 'monaco', totalLaps: laps, gridPosition: 10, stopTrafficSec: x, ...plan });
    const sums = x > 0 && Math.abs(withIt.totalSec - base.totalSec - 2 * x) < 1e-6;
    const optIn = O.optimizeStrategy({ circuitId: 'monaco', totalLaps: laps, gridPosition: 10 }).best.totalSec === O.optimizeStrategy({ circuitId: 'monaco', totalLaps: laps, gridPosition: 10, stopTrafficSec: 0 }).best.totalSec;
    const law = new RaceSimulation('monaco').cars.find(c => c.driver.code === 'LAW');
    const cal = P.planCalibration('monaco', P.planCarOf(law, 'monaco'), 10);
    const bench = src('src/simulation/StrategyBench.ts'), script = src('scripts/strategy-bench.mjs');
    const wired = cal.stopTrafficSec === x && /\.\.\.\(opts\.alone \? \{\} : \{ gridPosition: grid, stopTrafficSec: stopTrafficSecFor\(circuitId\) \}\)/.test(bench)
      && /gridPosition: SB\.BENCH_GRID, curves, stopTrafficSec: stopTrafficSecFor\(id\)/.test(script);
    assert(table && measured && sums && optIn && wired, 'MD29: una tabla medida para los 23 circuitos con lo que se pierde en tráfico en cada parada; el optimizador la suma a cada parada solo cuando se le pasa, y la usan el plan y el banco con la parrilla',
      JSON.stringify({ table, measured, x, sums, optIn, wired }));
  });

  await test('MD29.6: documento', () => {
    const doc = existsSync('docs/md29-prevision.md') ? src('docs/md29-prevision.md') : '';
    const ok = /tireManagement/.test(doc) && /servicio/i.test(doc) && ['Mónaco', 'Monza', 'Silverstone', 'Barcelona'].every(c => doc.includes(c)) && /antes/i.test(doc) && /después/i.test(doc);
    assert(ok, 'MD29: docs/md29-prevision.md explica la causa (el desgaste de cada piloto y la suerte en boxes) con la tabla de antes y después de los cuatro circuitos', JSON.stringify({ length: doc.length }));
  });
}
