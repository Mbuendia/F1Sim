// [MD31] Diferencia de ritmo entre compuestos de cada coche: el plan frente al motor.
// Uso: node scripts/md31-compounds.mjs            → mide Mónaco, Monza, Silverstone y Barcelona con los coches que salen
//                                                   P1, P5, P10, P15 y P20 (semilla 11) y escribe docs/md31-compuestos.json
//      node scripts/md31-compounds.mjs <circuito> <puesto…>  → solo lo imprime
// Cada coche rueda solo una tanda de cada compuesto con el depósito casi vacío (como las curvas de ES1). Se compara cada
// vuelta con la que prevé el plan con sus curvas (las del circuito, con la forma real escalada con su desgaste, como
// benchCurves) y se apunta la media de la diferencia en la tanda útil (hasta el 85 % de su vida). Lo que importa es la
// diferencia entre compuestos: la media de cada compuesto menos la del medio, y la del plan lineal (sin forma) para comparar.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const MD31_CIRCUITS = ['monaco', 'monza', 'silverstone', 'barcelona'];
export const MD31_GRIDS = [1, 5, 10, 15, 20];
export const MD31_SEED = 11;
export const MD31_STEP = 0.05;
/** Parte de la vida del neumático que se mide (la tanda útil: nadie apura hasta la caída). */
export const MD31_LIFE_SHARE = 0.85;

/** Mide un coche (el que sale en `grid` con la semilla de MD31) en un circuito: media por compuesto, con y sin forma. */
export function measureCar(mods, circuit, grid) {
  const { RaceSimulation, TireModel, SB, O, P, TYRE_CURVES } = mods;
  const row = { grid, compounds: {} };
  for (const compound of ['soft', 'medium', 'hard']) {
    const sim = new RaceSimulation(circuit);
    sim.seededPreparation = true; sim.setSeed(MD31_SEED); sim.setCircuit(circuit); sim.setFixedStep(MD31_STEP);
    const car = sim.cars[grid - 1];
    sim.cars = [car]; sim.lightState = 'racing'; sim.isPaused = false;
    const wear = P.tyreWearFactor(car.driver.tireManagement, car.technical?.tyreWear ?? 1);
    const shaped = SB.benchCurves(circuit, wear)[compound];
    const linear = P.driverWearCurves(TYRE_CURVES[circuit].compounds, wear)[compound];
    const usable = Math.floor(shaped.cliffLap * MD31_LIFE_SHARE);
    sim.totalLaps = usable + 8;
    car.tires = TireModel.createFreshTire(compound);
    car.pitStop.scheduledLap = 0; car.pitStop.plannedStops = []; car.pitStop.playerControlled = true;
    car.wallDelegated = false; car.raceDayLuckFactor = 0; car.paceMode = 'balanced'; car.fuelKg = 5;
    const withShape = [], withLine = [];
    let last = car.currentLap;
    for (let i = 0; i < (usable + 4) * 400 / MD31_STEP && car.tires.lapsOnTire <= usable; i++) {
      sim.update(MD31_STEP); car.fuelKg = 5; car.pitStop.scheduledLap = 0; car.pitStop.plannedStops = [];
      if (car.currentLap !== last) {
        const lap = car.lapHistory?.[car.lapHistory.length - 1], age = car.tires.lapsOnTire;
        // Como las curvas: sin la vuelta lanzada ni la primera (last < 2).
        if (lap && last >= 2 && age <= usable) { withShape.push(lap.lapTime - O.tyreLapSec(shaped, age)); withLine.push(lap.lapTime - O.tyreLapSec(linear, age)); }
        last = car.currentLap;
      }
      if (car.status !== 'running') break;
    }
    const mean = xs => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
    row.driver = car.driver.code; row.tyreWear = wear;
    row.compounds[compound] = { laps: withShape.length, shape: Math.round(mean(withShape) * 1000) / 1000, linear: Math.round(mean(withLine) * 1000) / 1000 };
  }
  const d = (k, c) => Math.round((row.compounds[c][k] - row.compounds.medium[k]) * 1000) / 1000;
  row.error = { soft: d('shape', 'soft'), hard: d('shape', 'hard') };
  row.errorLinear = { soft: d('linear', 'soft'), hard: d('linear', 'hard') };
  return row;
}

export async function loadMods(server) {
  return {
    RaceSimulation: (await server.ssrLoadModule('/src/simulation/RaceSimulation.ts')).RaceSimulation,
    TireModel: (await server.ssrLoadModule('/src/simulation/TireModel.ts')).TireModel,
    SB: await server.ssrLoadModule('/src/simulation/StrategyBench.ts'),
    O: await server.ssrLoadModule('/src/simulation/StrategyOptimizer.ts'),
    P: await server.ssrLoadModule('/src/simulation/PlanCalibration.ts'),
    TYRE_CURVES: (await server.ssrLoadModule('/src/data/tyreCurves.ts')).TYRE_CURVES,
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { createServer } = await import('vite');
  const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
  try {
    const mods = await loadMods(server);
    const [only, ...grids] = process.argv.slice(2);
    const circuits = only ? [only] : MD31_CIRCUITS;
    const out = { measured: new Date().toISOString().slice(0, 10), seed: MD31_SEED, step: MD31_STEP, lifeShare: MD31_LIFE_SHARE, circuits: {} };
    for (const id of circuits) {
      out.circuits[id] = [];
      for (const g of grids.length ? grids.map(Number) : MD31_GRIDS) {
        const r = measureCar(mods, id, g);
        out.circuits[id].push(r);
        console.log(`${id.padEnd(12)} P${String(g).padEnd(3)} ${r.driver} desgaste ${r.tyreWear} · blando−medio ${r.error.soft} (recta ${r.errorLinear.soft}) · duro−medio ${r.error.hard} (recta ${r.errorLinear.hard})`);
      }
    }
    if (!only) { writeFileSync('docs/md31-compuestos.json', JSON.stringify(out, null, 1) + '\n'); console.log('Escrito docs/md31-compuestos.json'); }
  } finally { await server.close(); }
}
