// [DC1] La recogida de un coche parado: la grúa llega, lo engancha, lo levanta y se lo lleva. Un solo reloj para lo que se ve
// y para Dirección de Carrera: la pista queda limpia cuando el coche ya no está.

/** Lo que tarda la grúa desde que el coche se para hasta que se lo ha llevado (s). */
export const RECOVERY_SEC = 25;
/** En boxes no hay grúa: los mecánicos meten el coche en el garaje y el cajón queda libre (s). */
export const PIT_RECOVERY_SEC = 20;
/** Lo que tarda en desaparecer un coche que se acaba de parar. */
export const removalSec = (car: { isInPitLane: boolean }) => car.isInPitLane ? PIT_RECOVERY_SEC : RECOVERY_SEC;

export type RecoveryPhase = 'llega' | 'engancha' | 'levanta' | 'se lo lleva';

/** Segundo en el que acaba cada fase. */
export const RECOVERY_STEPS: readonly { phase: RecoveryPhase; until: number }[] = [
  { phase: 'llega', until: 9 }, { phase: 'engancha', until: 13 }, { phase: 'levanta', until: 18 }, { phase: 'se lo lleva', until: RECOVERY_SEC },
];

/** Fase de la recogida a los `sec` segundos de pararse el coche, y cuánto lleva de ella (de 0 a 1). */
export function recoveryAt(sec: number): { phase: RecoveryPhase; k: number } {
  const t = Math.min(RECOVERY_SEC, Math.max(0, sec)), i = RECOVERY_STEPS.findIndex(step => t < step.until);
  const step = RECOVERY_STEPS[i < 0 ? RECOVERY_STEPS.length - 1 : i], from = RECOVERY_STEPS[RECOVERY_STEPS.indexOf(step) - 1]?.until ?? 0;
  return { phase: step.phase, k: Math.min(1, (t - from) / (step.until - from)) };
}

/** Segundos de recogida que lleva un coche retirado, por lo que le queda a la vista. */
export const recoverySec = (retireTimer: number) => RECOVERY_SEC - retireTimer;
