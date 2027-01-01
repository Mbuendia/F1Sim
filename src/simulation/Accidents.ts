/**
 * [DC5, 01/01/2027] Cuántos accidentes hay, a quién le tocan y dónde. Hasta ahora se sorteaban justo cuando el líder cruzaba la meta, y
 * dos de cada tres caían en esa recta. Ahora el sorteo de cada vuelta es el mismo, pero el error espera a que el coche llegue a una
 * curva. Los niveles «Más» y «Muchos» añaden lo que falta hasta su media, igual en 5 vueltas que en un Gran Premio entero. Con la misma
 * semilla y el mismo nivel sale la misma carrera.
 */
import { OFFICIAL_CIRCUITS } from '../data/circuits';
import type { TrackDefinition } from '../data/barcelonaTrack';
import type { CarState } from '../types/f1';
import { inCorner } from './Bends';
import { neutralizationRates } from './IncidentRates';
import { random, type Rng } from './Random';
import type { RaceSimulation } from './RaceSimulation';
import { isWall } from './Runoff';

export const ACCIDENT_LEVELS = ['realistas', 'mas', 'muchos'] as const;
export type AccidentLevel = (typeof ACCIDENT_LEVELS)[number];
export const isAccidentLevel = (v: unknown): v is AccidentLevel => ACCIDENT_LEVELS.includes(v as AccidentLevel);
/** Media por carrera: accidentes con abandono, y trompos o salidas de los que el coche sigue. En «Realistas», los del circuito. */
export const ACCIDENT_GOALS: Record<AccidentLevel, { crash: number; scare: number }> = { realistas: { crash: 0, scare: 0 }, mas: { crash: 1, scare: 2 }, muchos: { crash: 2, scare: 4 } };
/** Con estos coches fuera, los niveles ya no añaden más accidentes: la carrera tiene que llegar a la meta con parrilla. */
const MOST_OUT = 5;
/** Cuánto más adelante le puede tocar (fracción de vuelta). */
const REACH = 0.5;

/** Un error ya sorteado que espera su momento (`at`, en vueltas del líder), su coche y su curva (`spot`, en vueltas de ese coche). */
export interface PendingError { kind: 'crash' | 'stop' | 'scare'; at: number; /** Lo ha añadido el nivel. */ extra: boolean; carId: number | null; spot: number | null }

/** Accidentes de un circuito en una carrera de esas vueltas, sin contar lo que añada el nivel. */
const own = (circuitId: string, laps: number) => { const gp = OFFICIAL_CIRCUITS[circuitId]?.totalLaps ?? laps; return neutralizationRates(circuitId, gp).crashPerRace * laps / gp; };
/** Lo que añade el nivel a los del circuito, por carrera. */
export function extraErrors(circuitId: string, laps: number, level: AccidentLevel): { crash: number; scare: number } {
  const goal = ACCIDENT_GOALS[level]; return { crash: Math.max(0, goal.crash - own(circuitId, laps)), scare: goal.scare };
}
/** Cuántos salen de una media, si llegan al azar. */
const poisson = (mean: number, rng: Rng) => { if (!(mean > 0)) return 0; const end = Math.exp(-mean); let n = 0; for (let p = rng(); p > end; p *= rng()) n++; return n; };
/** Los que añade el nivel en una vuelta del líder, desde la segunda. En la última, en su primera mitad: después no da tiempo. */
function* extrasOf(circuitId: string, laps: number, level: AccidentLevel, lap: number, rng: Rng): Generator<PendingError> {
  if (level === 'realistas' || lap < 2 || lap > laps) return; const more = extraErrors(circuitId, laps, level);
  for (const kind of ['crash', 'scare'] as const) for (let n = poisson(more[kind] / (laps - 1), rng); n > 0; n--) yield { kind, at: lap + rng() * (lap === laps ? 0.5 : 1), extra: true, carId: null, spot: null };
}

/** Modelo rápido, sin correr la carrera: media de accidentes y de sustos, y qué parte de las carreras tiene algún accidente. */
export function simulateErrors(circuitId: string, laps: number, level: AccidentLevel, races: number, rng: Rng): { crash: number; scare: number; some: number } {
  const perLap = own(circuitId, laps) / laps; let crash = 0, scare = 0, some = 0;
  for (let race = 0; race < races; race++) {
    let mine = 0; for (let lap = 1; lap <= laps; lap++) { mine += poisson(perLap, rng); for (const e of extrasOf(circuitId, laps, level, lap, rng)) if (e.kind === 'scare') scare++; else if (mine < MOST_OUT) mine++; }
    crash += mine; if (mine) some++;
  }
  return { crash: crash / races, scare: scare / races, some: some / races };
}

/** Los puntos de la vuelta donde se puede ir un coche: las curvas y sus frenadas, cada 5 m. */
const SPOTS = new WeakMap<TrackDefinition, number[]>();
export function cornerSpots(track: TrackDefinition): number[] {
  let list = SPOTS.get(track); if (!list) { const n = Math.round((track.lapLengthMeters || 5000) / 5); SPOTS.set(track, list = Array.from({ length: n }, (_, i) => i / n).filter(t => inCorner(track, t))); }
  return list;
}

/** El error sale ya; pasará cuando el coche llegue a su curva. `part`: en qué momento de la vuelta del líder, de 0 a 1. */
export function queueError(sim: RaceSimulation, kind: 'crash' | 'stop', part: number): void { sim.pendingErrors.push({ kind, at: (sim.lastLeaderLap ?? 1) + part, extra: false, carId: null, spot: null }); }
/** Al empezar cada vuelta del líder, los que añade el nivel. */
export function rollExtraErrors(sim: RaceSimulation): void {
  if (sim.accidentLevel === 'realistas') return; const rng = sim.stream(`accidentes-${sim.circuitId}`) ?? random;
  sim.pendingErrors.push(...extrasOf(sim.circuitId, sim.totalLaps, sim.accidentLevel, sim.lastLeaderLap ?? 1, rng));
}

const fit = (c: CarState | undefined): c is CarState => Boolean(c && c.status === 'running' && c.currentLap >= 2 && !c.isInPitLane && !c.pitStop.isPitting && !c.offTrack && !c.pitLaneStart);
/** En cada paso: elige coche y curva para los errores a los que les ha llegado la hora, y los provoca al llegar. */
export function stepErrors(sim: RaceSimulation): void {
  const list = sim.pendingErrors; if (!list.length) return;
  if (sim.isFinished || sim.leaderFinished) { list.length = 0; return; }
  const held = sim.isNeutralized() || sim.raceFlagState === 'red' || sim.safetyCar.isDeployed, rng = sim.stream(`curvas-${sim.circuitId}`) ?? random; let lead = 0; for (const c of sim.cars) if (c.status === 'running') lead = Math.max(lead, c.progress);
  for (const e of [...list]) {
    if (lead < e.at) continue;
    // Detrás del Safety Car nadie se sale: se vuelve a elegir con la pista libre.
    if (held) { e.carId = e.spot = null; continue; }
    if (e.extra && e.kind === 'crash' && sim.cars.filter(c => c.status === 'out').length >= MOST_OUT) { list.splice(list.indexOf(e), 1); continue; }
    let car = sim.cars.find(c => c.id === e.carId);
    if (!fit(car) || e.spot === null) {
      const able = sim.cars.filter(fit); if (!able.length) continue; car = able[Math.floor(rng() * able.length)];
      const all = cornerSpots(sim.activeTrack), hard = e.kind === 'crash' ? all.filter(t => sim.runoffSurfaceAt(t) !== 'asphalt') : all, ahead = (hard.length ? hard : all).map(t => (((t - car!.progress) % 1) + 1) % 1).filter(d => d > 0.002), near = ahead.filter(d => d <= REACH), from = near.length ? near : ahead;
      if (!from.length) { list.splice(list.indexOf(e), 1); continue; }
      e.carId = car.id; e.spot = car.progress + from[Math.floor(rng() * from.length)]; continue;
    }
    if (car.progress < e.spot) continue;
    list.splice(list.indexOf(e), 1);
    if (e.kind === 'crash') { sim.reportIncident(car, 'crash'); return; }
    if (e.kind === 'stop') { car.dnfReason = '🔄 TROMPO: COCHE CALADO'; sim.reportIncident(car, 'dnf'); const last = sim.incidents.at(-1); if (last?.carId === car.id) { last.cause = 'trompo'; last.responsibility = 'propio'; } return; }
    // Entre muros no hay por dónde salirse: trompo.
    sim.runWide(car, isWall(sim.runoffSurfaceAt(car.trackT)) || rng() < 0.5 ? '🔄 TROMPO' : undefined);
  }
}
