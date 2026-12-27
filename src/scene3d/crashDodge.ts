/**
 * [AV8] Los demás coches al pasar junto a uno accidentado: si se ha quedado con medio coche en la pista, se arriman al otro lado y
 * vuelven a su línea. Es solo dibujo: el motor no sabe dónde ha acabado.
 */
import type { TrackDefinition } from '../data/barcelonaTrack';
import { EDGE_MARGIN_M } from '../utils/carPosition';

/** Lo que tapa un coche parado: en qué punto de la vuelta, a qué lado y hasta dónde llega (m desde el eje; negativo, ya al otro lado). */
export interface Blocked { t: number; side: 1 | -1; edge: number }
type Drawn = { trackT: number; worldX: number; worldY: number; worldAngle: number };

/** Medio coche y un palmo (m), a cuántos metros antes empieza a apartarse y hasta dónde sigue apartado. */
const BESIDE = 1.3, FROM = 52, FULL = 8;
const L = 2.7, W = 0.98;

export function blockedBy(track: TrackDefinition, p: { x: number; y: number; a: number }): Blocked | null {
  const pts = track.points, half = (track.trackWidthMeters || 12) / 2; let k = 0, m = Infinity;
  for (let i = 0; i < pts.length; i++) { const d = (pts[i].x - p.x) ** 2 + (pts[i].y - p.y) ** 2; if (d < m) { m = d; k = i; } }
  const n = pts.length, sideOf = (x: number, y: number) => { let at = k, best = Infinity; for (let i = -6; i <= 6; i++) { const j = (k + i + n) % n, d = (pts[j].x - x) ** 2 + (pts[j].y - y) ** 2; if (d < best) { best = d; at = j; } } const q = pts[at]; return -(x - q.x) * Math.sin(q.angle) + (y - q.y) * Math.cos(q.angle); };
  const side = sideOf(p.x, p.y) >= 0 ? 1 : -1; let edge = Infinity;
  for (const [u, v] of [[L, W], [L, -W], [-L, -W], [-L, W], [0, W], [0, -W]]) edge = Math.min(edge, side * sideOf(p.x + u * Math.cos(p.a) - v * Math.sin(p.a), p.y + u * Math.sin(p.a) + v * Math.cos(p.a)));
  return edge > half + 0.2 ? null : { t: k / n, side, edge };
}

/** El mismo coche, apartado lo justo. `ease` (0–1): cuánto se ha apartado ya la fila desde el accidente. */
export function dodge<C extends Drawn>(track: TrackDefinition, blocked: readonly Blocked[], car: C, ease = 1): C {
  const pts = track.points, n = pts.length, lap = track.lapLengthMeters || n, reach = (track.trackWidthMeters || 12) / 2 - EDGE_MARGIN_M; let out = car;
  for (const b of blocked) {
    const ds = (((car.trackT - b.t + 1.5) % 1) - 0.5) * lap, far = Math.abs(ds); if (far > FROM) continue;
    const e = car.trackT * n, i = Math.floor(e) % n, p = pts[i], q = pts[(i + 1) % n], f = e - Math.floor(e), a = p.angle + Math.atan2(Math.sin(q.angle - p.angle), Math.cos(q.angle - p.angle)) * f, nx = -Math.sin(a), ny = Math.cos(a);
    const now = (out.worldX - p.x - (q.x - p.x) * f) * nx + (out.worldY - p.y - (q.y - p.y) * f) * ny, c = now * b.side, top = Math.max(-reach, b.edge - BESIDE); if (top >= reach) continue;
    // Se encogen todas las líneas por igual: los que van en paralelo siguen en paralelo.
    const to = -reach + Math.min(1, Math.max(0, (c + reach) / (2 * reach))) * (top + reach), u = Math.min(1, Math.max(0, (far - FULL) / (FROM - FULL))), k = 1 - u * u * (3 - 2 * u), move = Math.min(0, to - c) * b.side * ease;
    const slope = far > FULL ? move * -6 * u * (1 - u) / (FROM - FULL) * Math.sign(ds) : 0;
    out = { ...out, worldX: out.worldX + nx * move * k, worldY: out.worldY + ny * move * k, worldAngle: out.worldAngle + Math.atan(slope) };
  }
  return out;
}
