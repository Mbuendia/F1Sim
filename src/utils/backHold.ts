/** [Móvil P2] Quién atiende «atrás»: mientras la carrera lo tiene cogido (useLeaveGuard), el resto del juego no lo toca. */
let holders = 0;
export const backHeld = (): boolean => holders > 0;
export function holdBack(): () => void {
  holders++;
  let released = false;
  return () => { if (!released) { released = true; holders--; } };
}
