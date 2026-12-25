/**
 * [MC2–MC5] Lo que ocupa sitio en el mundo de un circuito: cada cuerpo, con su planta (m del juego) y sus alturas. Lo apuntan
 * las mismas funciones que dibujan, para que las pruebas midan lo que se ve. `valla` es malla: se ve a través.
 */
export interface Pt { x: number; y: number }
export interface Solid { id: string; kind: string; points: Pt[]; z0: number; z1: number }

export class Solids {
  readonly list: Solid[] = [];
  private n = 0;
  add(kind: string, points: Pt[], z0: number, z1: number, id = `${kind}-${this.n}`): void {
    this.n++;
    if (points.length > 2 && z1 > z0) this.list.push({ id, kind, points, z0, z1 });
  }
  /** Caja girada: `length` en la dirección de `heading`. */
  box(kind: string, x: number, y: number, heading: number, length: number, width: number, z0: number, z1: number, id?: string): void {
    const c = Math.cos(heading), s = Math.sin(heading), l = length / 2, w = width / 2;
    this.add(kind, [[-l, -w], [l, -w], [l, w], [-l, w]].map(([u, v]) => ({ x: x + u * c - v * s, y: y + u * s + v * c })), z0, z1, id);
  }
  /** Copa, poste o bidón: un hexágono. */
  round(kind: string, x: number, y: number, r: number, z0: number, z1: number, id?: string): void {
    this.add(kind, Array.from({ length: 6 }, (_, i) => ({ x: x + Math.cos(i * Math.PI / 3) * r, y: y + Math.sin(i * Math.PI / 3) * r })), z0, z1, id);
  }
  /** Pared de `width` metros entre dos puntos. */
  wall(kind: string, a: Pt, b: Pt, width: number, z0: number, z1: number, id?: string): void {
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (l > 0.05) this.box(kind, (a.x + b.x) / 2, (a.y + b.y) / 2, Math.atan2(b.y - a.y, b.x - a.x), l, width, z0, z1, id);
  }
}
