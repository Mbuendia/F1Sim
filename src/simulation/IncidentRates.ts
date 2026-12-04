import { safetyCarOdds } from '../data/safetyCarOdds';
import { OFFICIAL_CIRCUITS } from '../data/circuits';
import type { Rng } from './Random';

/**
 * [MD26, 03/12/2026] Frecuencia real de Safety Car y VSC en el motor. De las probabilidades de ES4 (carreras con al menos
 * uno) sale cuántos incidentes que piden cada neutralización hay por carrera: si llegan al azar (Poisson),
 * P(al menos un SC) = 1 − e^(−λ_SC), así que λ_SC = −ln(1 − p_SC); igual con el VSC. Como siempre, un accidente saca el
 * Safety Car; un coche parado sin accidente (avería, trompo con el coche calado) saca el VSC si el circuito lo tiene en su
 * historial. Los errores de pilotaje ponen los accidentes y los coches parados que faltan tras contar las averías.
 */

/** Tope de las probabilidades (Yeda tiene 100 %: con 100 el ritmo sería infinito). */
export const MAX_ODDS_PERCENT = 95;
/** Velocidad media de referencia para pasar vueltas a segundos (m/s, unos 210 km/h). */
export const REFERENCE_SPEED_MS = 58;
/** Vueltas finales en que Dirección de Carrera prefiere el VSC (ver SafetyCarModel.evaluateResponse). */
export const LAST_LAPS_VSC = 5;
/** Parrilla para la que valen las probabilidades (la del juego): con menos coches en pista, menos errores. */
export const FULL_GRID = 20;
/** Coches parados sin accidente que no tienen sitio seguro donde apartarse y piden Safety Car (el resto, VSC). */
export const STOP_SC_SHARE = 0.1;
/** Reparto de una avería del motor (carStep): 5 % accidente grave, 15 % accidente, 80 % coche parado. */
export const FAILURE_CRASH_SHARE = 0.15, FAILURE_STOP_SHARE = 0.8;

export interface NeutralizationRates {
  /** Carreras con Safety Car, como ritmo por carrera (λ_SC). */
  scPerRace: number;
  /** Carreras con VSC, como ritmo por carrera (λ_VSC). */
  vscPerRace: number;
  /**
   * Accidentes (Safety Car) por carrera. En las 5 últimas vueltas Dirección de Carrera prefiere el VSC, así que se
   * compensa para que el total de Safety Car sea el del circuito.
   */
  crashPerRace: number;
  /** Coches parados sin accidente por carrera, descontando los accidentes del final que ya acaban en VSC. */
  stopPerRace: number;
  /** Proporción de coches parados sin accidente que piden Safety Car: STOP_SC_SHARE si el circuito tiene VSC, 1 si no (Spa). */
  scShare: number;
  /** El circuito tiene VSC en su historial (si no, tampoco al final: Spa). */
  hasVsc: boolean;
}

const rate = (percent: number) => -Math.log(1 - Math.min(MAX_ODDS_PERCENT, Math.max(0, percent)) / 100);

/** Ritmos de neutralización de un circuito (con su número de vueltas, para compensar el VSC del final). */
export function neutralizationRates(circuitId: string | null | undefined, totalLaps?: number): NeutralizationRates {
  const odds = safetyCarOdds(circuitId);
  const scPerRace = rate(odds.sc), vscPerRace = rate(odds.vsc), hasVsc = vscPerRace > 0;
  const laps = totalLaps ?? (circuitId ? OFFICIAL_CIRCUITS[circuitId]?.totalLaps : undefined) ?? 0;
  const early = hasVsc && laps > LAST_LAPS_VSC ? (laps - LAST_LAPS_VSC) / laps : 1;
  // Antes de las últimas vueltas, SC = accidentes + parte de los coches parados; al final, todo es VSC:
  // e·(C + s·S) = λ_SC y e·(1 − s)·S + (1 − e)·(C + S) = λ_VSC.
  const scShare = hasVsc ? STOP_SC_SHARE : 1;
  const stopPerRace = hasVsc ? Math.max(0, vscPerRace - scPerRace * (1 - early) / early) / (1 - scShare) : 0;
  const crashPerRace = Math.max(0, scPerRace / early - scShare * stopPerRace);
  return { scPerRace, vscPerRace, crashPerRace, stopPerRace, scShare, hasVsc };
}

/** Duración aproximada de la carrera (s) para pasar el riesgo de avería por segundo a riesgo por carrera. */
export function referenceRaceSec(circuitId: string, totalLaps: number): number {
  const c = OFFICIAL_CIRCUITS[circuitId] || OFFICIAL_CIRCUITS.barcelona;
  return totalLaps * c.lapLengthMeters / REFERENCE_SPEED_MS;
}

/**
 * Probabilidad, en cada vuelta del líder, de un error de pilotaje: de accidente (Safety Car) y de coche parado (VSC).
 * Son los que pide el circuito menos los que ya dan las averías esperadas (`failuresPerRace`), repartidos entre las vueltas
 * y en proporción a los coches inscritos (`runningCars`) frente a una parrilla completa.
 */
export function driverErrorPerLap(circuitId: string, totalLaps: number, failuresPerRace: number, runningCars = FULL_GRID): { crash: number; stop: number } {
  if (!(totalLaps > 0)) return { crash: 0, stop: 0 };
  const r = neutralizationRates(circuitId, totalLaps);
  const failureCrash = failuresPerRace * FAILURE_CRASH_SHARE, failureStop = failuresPerRace * FAILURE_STOP_SHARE;
  const crash = Math.max(0, r.crashPerRace - failureCrash - (r.hasVsc ? 0 : failureStop));
  const stop = r.hasVsc ? Math.max(0, r.stopPerRace - failureStop) : 0;
  const share = Math.min(1, Math.max(0, runningCars) / FULL_GRID) / totalLaps;
  return { crash: crash * share, stop: stop * share };
}

/** Duración típica de cada neutralización en vueltas (para el modelo rápido). */
const SC_LAPS = 4, VSC_LAPS = 1;

/**
 * Modelo rápido de incidentes y respuestas, sin correr la carrera: por vuelta llegan accidentes y coches parados al ritmo
 * del circuito y se responde con las reglas del motor (con Safety Car en pista, nada; en las 5 últimas vueltas, VSC si el
 * circuito lo tiene; si no, un accidente saca Safety Car y un coche parado, VSC). Devuelve el % de carreras con Safety Car
 * y con VSC.
 */
export function simulateNeutralizations(circuitId: string, races: number, rng: Rng): { sc: number; vsc: number } {
  const c = OFFICIAL_CIRCUITS[circuitId] || OFFICIAL_CIRCUITS.barcelona;
  const laps = c.totalLaps, r = neutralizationRates(circuitId, laps);
  const crashPerLap = r.crashPerRace / laps, stopPerLap = r.stopPerRace / laps;
  let sc = 0, vsc = 0;
  for (let race = 0; race < races; race++) {
    let scUntil = 0, hadSc = false, hadVsc = false;
    for (let lap = 1; lap <= laps; lap++) {
      const roll = rng();
      if (roll >= crashPerLap + stopPerLap) continue;
      if (lap < scUntil) continue;
      if (r.hasVsc && laps - lap <= LAST_LAPS_VSC) { hadVsc = true; continue; }
      const crash = roll < crashPerLap || rng() < r.scShare;
      if (crash) { hadSc = true; scUntil = lap + SC_LAPS; } else { hadVsc = true; scUntil = Math.max(scUntil, lap + VSC_LAPS); }
    }
    sc += hadSc ? 1 : 0; vsc += hadVsc ? 1 : 0;
  }
  return { sc: 100 * sc / races, vsc: 100 * vsc / races };
}
