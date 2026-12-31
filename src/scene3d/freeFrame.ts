/**
 * [TF1] El encuadre cuando algo tapa la parte de abajo de la imagen. Los paneles de la vuelta de formación, en ordenador, cubrían el centro,
 * justo donde las cámaras ponen el coche: mientras están, la imagen sube y el coche queda en el medio de la franja libre. Lo que tapa se marca
 * con `data-covers-view`; si va debajo de la imagen, como en el móvil, no cuenta.
 */
import type * as THREE from 'three';

/** Cada cuánto se mira qué hay encima, y lo que tarda en acomodarse el encuadre (s). */
const LOOK_SEC = 0.25, EASE_SEC = 0.25;

/** Parte del alto de la imagen que sube el encuadre si solo se ve hasta `top` píxeles desde arriba (null: se ve entera). */
export const viewLift = (height: number, top: number | null): number => (top === null || height <= 0 ? 0 : Math.max(0, height - Math.max(0, top)) / 2 / height);

/** Sube el encuadre de la cámara, o lo deja como siempre. Lo que ve sigue siendo coherente al tocar y al rotular: solo cambia su proyección. */
export function liftCamera(camera: THREE.PerspectiveCamera, width: number, height: number, lift: number): void {
  if (lift > 0.0005) camera.setViewOffset(width, height, 0, height * lift, width, height);
  else if (camera.view?.enabled) camera.clearViewOffset();
}

/** Hasta dónde se ve la imagen (px desde arriba), o null si nada la tapa por abajo. */
function freeUntil(canvas: Element): number | null {
  const cover = document.querySelector('[data-covers-view]'); if (!cover) return null;
  const c = cover.getBoundingClientRect(), v = canvas.getBoundingClientRect();
  return c.width > v.width / 2 && c.top > v.top && c.top < v.bottom - 8 && c.bottom > (v.top + v.bottom) / 2 ? c.top - v.top : null;
}

export class FrameLift {
  private now = 0;
  private goal = 0;
  private since = Infinity;
  /** Lo que sube el encuadre en este fotograma; `dt`, segundos reales. */
  next(canvas: Element, dt: number, still: boolean): number {
    this.since += dt;
    if (this.since >= LOOK_SEC) { this.since = 0; this.goal = viewLift(canvas.getBoundingClientRect().height, freeUntil(canvas)); }
    this.now += (this.goal - this.now) * (still ? 1 : 1 - Math.exp(-dt / EASE_SEC));
    if (Math.abs(this.goal - this.now) < 0.0005) this.now = this.goal;
    return this.now;
  }
}
