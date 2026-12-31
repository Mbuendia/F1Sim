/** [Móvil P0, 26/12/2026] Con un menú de carrera abierto, la carrera se para; al cerrarlo sigue, si la paró el menú. */
export interface MenuPauseState {
  /** Hay un menú o una ventana abiertos encima de la carrera. */
  open: boolean;
  /** La carrera está en pausa ahora. */
  paused: boolean;
  /** La pausa la puso el menú (no quien juega). */
  held: boolean;
  /** Hay invitados en la sala: el menú de uno no para la carrera de todos. */
  guests: boolean;
}

/** Si el menú sigue siendo quien tiene la carrera parada y, si toca, la orden: `true` para y `false` sigue. */
export function menuPause({ open, paused, held, guests }: MenuPauseState): { held: boolean; pause?: boolean } {
  if (open) return paused || guests ? { held: held && paused } : { held: true, pause: true };
  return held && paused ? { held: false, pause: false } : { held: false };
}
