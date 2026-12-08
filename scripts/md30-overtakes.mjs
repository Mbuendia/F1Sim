// [MD30] Adelantamientos en verde en carreras completas (20 coches de la IA), como los cuentan las estadísticas.
// Uso: node scripts/md30-overtakes.mjs            → mide Mónaco, Barcelona, Monza y Baréin con 4 semillas y escribe
//                                                   docs/md30-adelantamientos.json
//      node scripts/md30-overtakes.mjs <circuito> <semilla…>   → solo imprime los recuentos
// No cuenta: bandera amarilla, SC o VSC; la primera vuelta; coches en el pit lane; al coche que está en su vuelta de
// salida de boxes (vuelve más lento y se le pasa siempre), ni al que va con una avería (más del 15 % más lento).
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const MD30_CIRCUITS = ['monaco', 'barcelona', 'monza', 'bahrain'];
export const MD30_SEEDS = [11, 23, 37, 51];
export const MD30_STEP = 0.05;

/** Corre una carrera completa con la semilla dada y devuelve los adelantamientos en verde y los descartados. */
export function countOvertakes(RaceSimulation, circuit, seed) {
  const sim = new RaceSimulation(circuit);
  sim.seededPreparation = true;
  sim.setSeed(seed);
  sim.setCircuit(circuit);
  sim.setFixedStep(MD30_STEP);
  sim.lightsRandomDelay = 1.2;
  sim.startRaceSequence();
  for (let i = 0; i < 40000 && sim.lightState !== 'grid-ready'; i++) sim.update(MD30_STEP);
  sim.confirmRaceStart();
  const onTrack = c => !c.isInPitLane && c.status !== 'out' && c.status !== 'finished';
  const snap = () => new Map(sim.cars.map(c => [c.id, { p: c.progress, on: onTrack(c) }]));
  let prev = snap();
  const out = { circuit, seed, green: 0, outLap: 0, crippled: 0, firstLap: 0, neutral: 0 };
  const exitLap = new Map(), wasPit = new Map();
  sim.onFixedStep = () => {
    for (const c of sim.cars) { if (wasPit.get(c.id) && !c.isInPitLane) exitLap.set(c.id, c.currentLap); wasPit.set(c.id, c.isInPitLane); }
    const cars = sim.cars.filter(onTrack);
    for (const a of cars) for (const b of cars) {
      const pa = prev.get(a.id), pb = prev.get(b.id);
      if (a === b || !pa?.on || !pb?.on) continue;
      if (pa.p < pb.p && a.progress > b.progress && Math.abs(a.progress - b.progress) < 0.5) {
        if (sim.raceFlagState !== 'green') out.neutral++;
        else if (a.currentLap <= 1) out.firstLap++;
        else if (exitLap.get(b.id) === b.currentLap) out.outLap++;
        else if (a.paceIndex / b.paceIndex - 1 > RaceSimulation.OVERTAKE.ANYWHERE_ADVANTAGE) out.crippled++;
        else out.green++;
      }
    }
    prev = snap();
  };
  const limit = (sim.totalLaps + 3) * 400 / MD30_STEP;
  for (let i = 0; i < limit; i++) {
    sim.update(MD30_STEP);
    if (sim.lightState === 'lights-out') sim.lightState = 'racing';
    if (sim.cars.every(c => c.status === 'finished' || c.status === 'out')) break;
  }
  sim.onFixedStep = null;
  return { ...out, laps: sim.totalLaps };
}

export const median = values => {
  const s = [...values].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** Constantes que fijan el resultado: el test compara las guardadas con las del motor. */
export const md30Constants = (RaceSimulation, ZONES) => ({
  MIN_ADVANTAGE: RaceSimulation.OVERTAKE.MIN_ADVANTAGE,
  CLOSING_AID_PER_KMH: RaceSimulation.OVERTAKE.CLOSING_AID_PER_KMH,
  CLOSING_AID_MAX: RaceSimulation.OVERTAKE.CLOSING_AID_MAX,
  DEFENCE_FACTOR: RaceSimulation.OVERTAKE.DEFENCE_FACTOR,
  MAX_DIFFICULTY: ZONES.MAX_DIFFICULTY,
  DIFFICULTY_EXP: ZONES.DIFFICULTY_EXP,
  DIFFICULTY_FULL_M: ZONES.DIFFICULTY_FULL_M,
});

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { createServer } = await import('vite');
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
  const { RaceSimulation } = await server.ssrLoadModule('/src/simulation/RaceSimulation.ts');
  const { ZONES } = await server.ssrLoadModule('/src/simulation/OvertakingZones.ts');
  const [only, ...seedArgs] = process.argv.slice(2);
  if (only) {
    for (const seed of (seedArgs.length ? seedArgs.map(Number) : MD30_SEEDS)) console.log(JSON.stringify(countOvertakes(RaceSimulation, only, seed)));
  } else {
    const circuits = {};
    for (const id of MD30_CIRCUITS) {
      const races = MD30_SEEDS.map(seed => countOvertakes(RaceSimulation, id, seed));
      circuits[id] = { races, green: races.map(r => r.green), median: median(races.map(r => r.green)) };
      console.log(id, circuits[id].green.join(' '), '→ mediana', circuits[id].median);
    }
    const data = { measured: new Date().toISOString().slice(0, 10), step: MD30_STEP, seeds: MD30_SEEDS, constants: md30Constants(RaceSimulation, ZONES), circuits };
    writeFileSync('docs/md30-adelantamientos.json', JSON.stringify(data, null, 2) + '\n');
    console.log('docs/md30-adelantamientos.json escrito');
  }
  await server.close();
}
