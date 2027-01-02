/**
 * [DC8] Dónde va cada recuadro sobre la pista, en píxeles: una columna abajo a la derecha, sin tocar el coche que sigues, el minimapa ni los
 * botones. En el móvil, uno, en el sitio de la ventana de la repetición.
 */
export interface Box { x: number; y: number; w: number; h: number }

/** Lo que se ve de ancho el coche que sigues, a cada lado del centro, por alto de la pista; lo que queda libre arriba; márgenes (px) y ancho mínimo. */
const HALF_CAR = 0.4, TOP = 45, EDGE = 12, GAP = 8, LEAST = 180, beside = (w: number, h: number) => w / 2 - h * HALF_CAR - 20;
/** El móvil: una pista estrecha o muy baja, o una tableta de pie, donde al lado del coche no cabe una columna que se lea. */
export const isPhone = (w: number, h: number) => w <= 480 || h < 420 || beside(w, h) < LEAST;

const size = (w: number, h: number, n: number) => {
  const most = Math.min(320, beside(w, h)), tall = Math.min((most * 9) / 16, (h - TOP - EDGE - (n - 1) * GAP) / n);
  return { w: (tall * 16) / 9, h: tall };
};
/** El del móvil. */
const small = (w: number) => { const bw = Math.min(200, w - 156); return { w: bw, h: (bw * 5) / 8 }; };
/** Cuántos recuadros caben. Ninguno si casi no hay pista que ver (una ventana muy baja). */
export function fightRoom(w: number, h: number): number { if (isPhone(w, h)) return h < TOP + small(w).h + 8 ? 0 : 1; let n = 3; while (n > 1 && size(w, h, n).w < LEAST) n--; return n; }
/** El sitio del recuadro `slot` (0, el de abajo) cuando la columna llega a `n`. */
export function fightBox(w: number, h: number, slot: number, n: number): Box {
  if (isPhone(w, h)) { const s = small(w); return { ...s, x: w - 8 - s.w, y: h - 8 - s.h }; }
  const s = size(w, h, n); return { ...s, x: w - EDGE - s.w, y: h - EDGE - s.h - slot * (s.h + GAP) };
}
