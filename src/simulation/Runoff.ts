// [T3.1] Escapatorias y muros: qué hay fuera de la pista en el punto de un incidente y qué pide a Dirección de Carrera.
// La superficie sale de los tramos que ya describen cada circuito (los mismos que se pintan); fuera de un tramo vale la
// superficie general del circuito. [DC1, 01/01/2027] La superficie ya no pide vueltas de Safety Car: se va cuando la grúa ha
// retirado el coche y la fila está formada (decisión del usuario; antes, de 10 a 12 vueltas contra un muro en ciudad).
import type { RunoffSurface, RunoffZone } from '../data/scenarioTypes';

export const RUNOFF = {
  /** Vueltas que da el Safety Car al frente de la fila como poco, en cualquier circuito. */
  SC_MIN_LAPS: 1,
  /** Salida a una escapatoria de asfalto: tiempo que se pierde (s). */
  ASPHALT_LOSS_SEC: [4, 8],
  /** Mientras está fuera rueda a esta fracción de la velocidad normal del tramo. */
  EXCURSION_SPEED_FACTOR: 0.4,
  /** Parte del tiempo que se pierde al volver a acelerar (s): la salida termina ese tanto antes. */
  REJOIN_SEC: 0.25,
  /** Ritmo que ven los demás en un coche fuera de pista: lo pasan en cualquier punto, como a uno con pinchazo. */
  EXCURSION_PACE: 0.35,
};

export interface RunoffProfile { defaultRunoffSurface: RunoffSurface; runoffZones: RunoffZone[] }

const normalize = (t: number) => ((t % 1) + 1) % 1;

/** Superficie que hay fuera de la pista en `trackT`: la del tramo que lo contiene o, si no hay, la general. */
export function surfaceAt(profile: RunoffProfile, trackT: number): RunoffSurface {
  const t = normalize(trackT);
  return profile.runoffZones.find(zone => t >= zone.startT && t < zone.endT)?.surface ?? profile.defaultRunoffSurface;
}

/** Muro o barrera pegados a la pista: el coche no tiene dónde salirse. */
export const isWall = (surface: RunoffSurface) => surface === 'wall' || surface === 'tecpro';

const SURFACE_TEXT: Record<RunoffSurface, string> = {
  wall: 'muro', tecpro: 'barrera', gravel: 'escapatoria de grava', grass: 'escapatoria de hierba', asphalt: 'escapatoria de asfalto',
};

/** Motivo del abandono por accidente según la superficie. */
export function crashReason(surface: RunoffSurface): string {
  if (isWall(surface)) return '💥 ACCIDENTE CONTRA MURO';
  if (surface === 'gravel') return '💥 ACCIDENTE: ATRAPADO EN LA GRAVA';
  if (surface === 'grass') return '💥 ACCIDENTE: ATRAPADO EN LA HIERBA';
  return '💥 ACCIDENTE EN LA ESCAPATORIA';
}

/** Hasta cuándo sigue el Safety Car por un coche parado en esa superficie. */
export function safetyCarText(surface: RunoffSurface): string {
  return `${SURFACE_TEXT[surface]}: hasta que la grúa retire el coche`;
}

/** Texto del registro cuando el perfil de reglas no fija un mínimo de vueltas. */
export function noMinimumText(surface: RunoffSurface): string {
  return `${SURFACE_TEXT[surface]}: perfil FAI, sin mínimo de vueltas`;
}

/** [DC5] Lo que dura un trompo del que se sigue (s): resbala hasta pararse (a `SPIN_DECEL` m/s²) y se queda quieto al menos `SPIN_HOLD` s; el resto de lo que pierde se va en volver a acelerar. Arrancar y dar la vuelta cuesta `SPIN_MORE` s más que volver de una escapatoria. */
export const SPIN_DECEL = 17, SPIN_HOLD = 0.9, SPIN_MORE = 2.5;
export function spinOf(speedMs: number, lossSec: number): number {
  const stop = speedMs / SPIN_DECEL; return stop + Math.max(SPIN_HOLD, lossSec + SPIN_MORE - stop / 2 - speedMs / 20);
}

/** Tiempo que pierde un coche que se sale por una escapatoria de asfalto (s). */
export function asphaltLossSec(rng: () => number): number {
  const [low, high] = RUNOFF.ASPHALT_LOSS_SEC;
  return low + rng() * (high - low);
}
