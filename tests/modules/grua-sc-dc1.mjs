// DC1 — El Safety Car se va en todos los circuitos (Sprint 22). Puntos 2 y 3 del contrato de grua-dc1.mjs, propuesto el 01/01/2027:
//  2. Sin mínimo de vueltas en ningún circuito: se va con el coche retirado y la fila formada; 5 vueltas como mucho hasta la verde.
//  3. Con un segundo coche parado, espera a que la grúa se lleve también ese.
import { advance } from '../support/race.mjs';

export default async function run({ server, assert, test }) {
  const { RaceSimulation } = await server.ssrLoadModule('/src/simulation/RaceSimulation.ts');

  /** Parrilla entera, lanzada; accidente en la vuelta 3 y vueltas del líder hasta la bandera verde. */
  const safetyCar = (circuit, second = false) => {
    const sim = new RaceSimulation(circuit); sim.setSeed(7); sim.setFixedStep(0.02); sim.totalLaps = 40; sim.driverErrors = false; sim.isPaused = false; sim.lightState = 'racing';
    sim.cars.forEach((c, i) => { c.progress = 2.95 - i * 0.004; c.trackT = c.progress % 1; c.currentLap = 2; c.currentSpeedKmh = 180; });
    advance(sim, 10);
    const lead = () => Math.max(...sim.cars.filter(c => c.status !== 'out').map(c => c.progress));
    const cars = [sim.cars[8], sim.cars[14]]; sim.reportIncident(cars[0], 'crash');
    const from = lead(); let early = false, late = null, hard = 0;
    for (let i = 0; i < 60000 && sim.raceFlagState !== 'green' && lead() - from < 7; i++) {
      const before = sim.cars.map(c => c.currentSpeedKmh), t0 = sim.raceTimeSec;
      sim.update(0.02);
      const sec = sim.raceTimeSec - t0;
      sim.cars.forEach((c, k) => { if (c.status === 'running' && !c.isInPitLane && !c.pitStop.isPitting && (before[k] - c.currentSpeedKmh) / 3.6 > 55 * sec + 1e-6) hard++; });
      if (second && late === null && sim.safetyCar.mode === 'leading') { sim.reportIncident(cars[1], 'crash'); late = sim.raceTimeSec; }
      if (sim.safetyCar.phase === 'retirada' && cars.some(c => c.isRetiredVisible)) early = true;
    }
    return { laps: lead() - from, green: sim.raceFlagState === 'green', early, late, hard };
  };
  for (const id of ['monaco', 'baku', 'barcelona']) await test(`DC1.2: Safety Car en ${id}`, () => {
    const r = safetyCar(id);
    assert(r.green && !r.early && r.laps <= 5, `DC1: en ${id} el Safety Car se va con el coche retirado, en 5 vueltas como mucho`, `${r.laps.toFixed(1)} vueltas, bandera verde ${r.green}, antes de tiempo ${r.early}`);
    assert(r.hard === 0, `DC1: en ${id} nadie frena de golpe detrás del Safety Car (más de 55 m/s²)`, String(r.hard));
  });

  await test('DC1.3: un segundo coche parado', () => {
    const r = safetyCar('baku', true);
    assert(r.green && r.late !== null && !r.early && r.laps <= 6, 'DC1: con otro coche parado espera a la segunda recogida, y luego se va', `${r.laps.toFixed(1)} vueltas, antes de tiempo ${r.early}`);
  });
}
