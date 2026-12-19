// [PW1, 10/12/2026] Velocidades de la carrera para el jugador: ×1, ×2, ×4 y ×8, en la barra, con las teclas y al cargar una
// partida. El motor sigue sabiendo ir más deprisa (la carrera automática del inicio va a ×32), pero el jugador no pasa de ×8.

export const RACE_SPEEDS = [1, 2, 4, 8] as const;
export const MAX_RACE_SPEED = 8;

const SPEED_KEYS = ['1', '2', '3', '4'];

/** La velocidad de la lista más alta que no pasa de `speed`: ×16 y ×32 (partidas de antes de PW1) se quedan en ×8, y lo que no
 *  sea una velocidad, en ×1. */
export function savedRaceSpeed(speed: number): number {
  return [...RACE_SPEEDS].reverse().find(s => s <= speed) ?? RACE_SPEEDS[0];
}

/** Lo que pide una tecla en carrera: 1 a 4 ponen ×1, ×2, ×4 y ×8; Espacio pausa o, en pausa, sigue a la velocidad que se
 *  llevaba. Cualquier otra tecla (también el 5 y el 6) da null y no cambia nada. */
export function raceKeySpeed(key: string, isPaused: boolean, speed: number): number | null {
  if (key === ' ') return isPaused ? savedRaceSpeed(speed) : 0;
  const index = SPEED_KEYS.indexOf(key);
  return index < 0 ? null : RACE_SPEEDS[index];
}

/** El botón único del móvil: la siguiente velocidad hasta `max` y, después de la última, otra vez ×1. */
export function nextSpeed(current: number, max: number = MAX_RACE_SPEED): number {
  return RACE_SPEEDS.find(s => s > current && s <= max) ?? RACE_SPEEDS[0];
}

/** Una partida cargada arranca en pausa y, al seguir, va como mucho a ×8. */
export function pauseSavedRace(sim: { speedMultiplier: number; setSpeed(speed: number): void }): void {
  sim.speedMultiplier = savedRaceSpeed(sim.speedMultiplier);
  sim.setSpeed(0);
}
