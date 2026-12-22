/**
 * [AV5] La clasificación prevista mientras se llega a la meta: cada coche con lo que le falta hasta su paso por la línea,
 * las sanciones que lleva pendientes (convertidas como al final) y las descalificaciones que le esperan. Solo lee el motor;
 * viaja con la vista lenta desde la última vuelta, para que el equipo celebre al cruzar sin adelantarse a una sanción.
 */
import type { RaceSimulation } from '../simulation/RaceSimulation';
import { classify } from '../simulation/RaceResult';
import { LATE_CONVERSION_SEC } from '../simulation/Stewards';

/** [carId, puesto] de cada coche (null: descalificado o sin clasificar); null hasta que el líder empieza su última vuelta. */
export function projectedFinish(sim: RaceSimulation): [number, number | null][] | null {
  const now = sim.raceTimeSec;
  const timeUp = now - sim.redFlag.suspensionSec >= sim.raceTimeLimitSec || now >= sim.totalTimeLimitSec;
  if (sim.lightState !== 'racing' && sim.lightState !== 'finished') return null;
  if (!sim.leaderFinished && !timeUp && Math.max(sim.leaderLap, ...sim.cars.map(car => car.currentLap + 1)) < sim.totalLaps) return null;

  const lapSec = (car: RaceSimulation['cars'][number]) => {
    const best = car.bestLapTime ?? car.lastLapTime ?? 90;
    return Math.min(car.lastLapTime ?? best, best * 1.07);
  };
  const toLine = (car: RaceSimulation['cars'][number]) => (1 - (((car.progress % 1) + 1) % 1)) * lapSec(car);
  const going = sim.cars.filter(car => car.status !== 'out' && car.status !== 'finished');
  const leader = [...going].sort((a, b) => b.progress - a.progress)[0];
  // Cuándo cae la bandera a cuadros: ya ha caído, o cuando llegue el líder.
  const flagAt = sim.leaderFinished || !leader ? -Infinity : now + toLine(leader);

  const entries = sim.resultEntries(null).map(entry => {
    const car = sim.getCarById(entry.carId);
    if (!car || car.status === 'out' || car.status === 'finished') return entry;
    let laps = car.currentLap + 1, timeSec = now + toLine(car);
    while (timeSec < flagAt - 1e-6) { laps++; timeSec += lapSec(car); }
    const pending = sim.stewards.pending(car.id);
    return {
      ...entry, laps, timeSec, progress: laps,
      penaltySec: entry.penaltySec + pending.reduce((sum, d) => sum + (d.penalty === 'dsq' ? 0 : LATE_CONVERSION_SEC[d.penalty]), 0),
      dsq: entry.dsq || pending.some(d => d.penalty === 'dsq') || !sim.getTireCompliance(car.id).satisfied,
    };
  });
  return classify(entries, { totalLaps: sim.totalLaps, suspended: false, greenLaps: sim.greenLapsLed, format: sim.raceFormat }).map(row => [row.carId, row.position]);
}
