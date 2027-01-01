/**
 * [AV8] Lo que hay fuera de la pista para un coche que se va: alturas, suelo y barreras. No es una copia: pregunta a lo que ha
 * apuntado el propio mundo del circuito al pintarse (`world/solids.ts`), así que el choque es contra lo que se ve.
 */
import type { TrackDefinition } from '../data/barcelonaTrack';
import { bridgeRoadHeight, DECK_HALF_M, RAMP_M, SIDE_M } from '../renderer/BridgeRenderer';
import { overpassFor } from '../renderer/overpass';
import { getPitLaneGeometry } from '../utils/pitLaneGeometry';
import { reliefFor } from './relief';
import type { Solid } from './world/solids';

export type Floor = 'asfalto' | 'grava' | 'hierba' | 'agua';
/** La cara de una barrera que da a la pista: de `a` a `b`, con la normal hacia la pista. */
export interface Wall { ax: number; ay: number; bx: number; by: number; nx: number; ny: number; length: number; height: number; /** Lo que cede (m): los neumáticos y los TecPro se hunden; el hormigón, no. */ soft: number }
/** Lo que pinta el mundo del circuito (`World` y `WorldPlan` lo cumplen). */
export interface Painted { solids: readonly Solid[]; surfaceAt(x: number, y: number): { kind: string } }
/** El eje más cercano: su fracción de vuelta, su dirección y a cuántos metros queda (positivo, a la izquierda de la marcha). */
export interface OnAxis { t: number; angle: number; side: number; dist: number }
export interface CrashSite {
  readonly half: number;
  heightAt(x: number, y: number): number;
  floorAt(x: number, y: number): Floor;
  /** Las barreras a unos `r` metros. */
  near(x: number, y: number, r: number): Wall[];
  /** Metros que se ha metido un punto en algo pintado (0: en nada). `give`: sin contar lo que cede. */
  inside(x: number, y: number, give?: boolean): number;
  /** Si algo pintado parte una caja puesta ahí (`front`, `back` y `wide`: metros desde su centro), aunque no tenga ninguna esquina dentro: la punta de un muro fino, un poste. */
  splits(p: { x: number; y: number; a: number }, front: number, back: number, wide: number): boolean;
  /** Hasta dónde llega lo que hay pintado en un punto (altura del mundo; -Infinity: nada). */
  topAt(x: number, y: number): number;
  /** Si algo tapa la vista desde la cámara hasta `k` del camino a un punto, aunque no llegue al suelo (un cartel, un puente, la copa de un árbol) o sea fino. */
  blocks(eye: Spot, to: Spot, k: number): boolean;
  axis(x: number, y: number): OnAxis;
}
export interface CrashSites { at(t: number): CrashSite }

const SOFT: Record<string, number> = { neumaticos: 0.55, tecpro: 0.4 }, FLOOR: Record<string, Floor> = { grava: 'grava', arena: 'grava', cesped: 'hierba', agua: 'agua' };
const CELL = 10, NEAR_AXIS = 16, key = (i: number, j: number) => i * 100003 + j;
/** Lo que tapa menos de estos metros a la distancia del coche (un poste) no estorba. */
const THIN = 1.6;
type Spot = { x: number; y: number; z: number };
/** A más distancia de la pista no llega ningún coche (m). */
const REACH = 130;
type Kept = { points: readonly { x: number; y: number }[]; top: number; soft: number };

function put<T>(cells: Map<number, T[]>, size: number, x0: number, y0: number, x1: number, y1: number, v: T): void {
  for (let i = Math.floor(x0 / size); i <= Math.floor(x1 / size); i++) for (let j = Math.floor(y0 / size); j <= Math.floor(y1 / size); j++) { const k = key(i, j), l = cells.get(k); if (l) l.push(v); else cells.set(k, [v]); }
}
/** Metros de un punto a la línea de un polígono si está dentro; si no, 0. */
function depth(x: number, y: number, P: Kept['points']): number {
  let on = false, d = Infinity;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[i], b = P[j], dx = b.x - a.x, dy = b.y - a.y, u = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    if ((a.y > y) !== (b.y > y) && x < dx * (y - a.y) / dy + a.x) on = !on;
    d = Math.min(d, Math.hypot(x - a.x - dx * u, y - a.y - dy * u));
  }
  return on ? d : 0;
}

/** Si la línea de `e` a `q` cruza ese cuerpo, entre esas alturas, antes de `k` de su camino. Se cortan sus lados: dando pasos, un cartel fino se cuela entre dos. */
function crosses(P: Kept['points'], low: number, top: number, e: Spot, q: Spot, k: number): boolean {
  const dx = q.x - e.x, dy = q.y - e.y, far = Math.hypot(dx, dy) || 1, cuts: number[] = []; let left = Infinity, right = -Infinity, on = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const a = P[i], b = P[j], p = (a.x - e.x) * dy - (a.y - e.y) * dx, r = (b.x - e.x) * dy - (b.y - e.y) * dx; left = Math.min(left, p / far); right = Math.max(right, p / far);
    if ((p > 0) === (r > 0)) continue; const w = p / (p - r), u = ((a.x + (b.x - a.x) * w - e.x) * dx + (a.y + (b.y - a.y) * w - e.y) * dy) / far / far; if (u < 0) on = !on; else cuts.push(u);
  }
  if (!cuts.length) return false; if (on) cuts.push(0); cuts.sort((a, b) => a - b); if ((right - left) / Math.max(cuts[0], 0.02) < THIN) return false;
  const z = (u: number) => e.z + (q.z - e.z) * u;
  for (let i = 0; i + 1 < cuts.length && cuts[i] < k; i += 2) { const a = z(cuts[i]), b = z(Math.min(k, cuts[i + 1])); if (Math.max(a, b) > low && Math.min(a, b) < top) return true; }
  return false;
}

/** Si el borde de un polígono pasa por dentro de esa caja, quitándole `give` por cada lado. */
function through(P: Kept['points'], p: { x: number; y: number; a: number }, front: number, back: number, wide: number, give: number): boolean {
  const c = Math.cos(p.a), z = Math.sin(p.a), on = P.map(q => [(q.x - p.x) * c + (q.y - p.y) * z, (q.y - p.y) * c - (q.x - p.x) * z]), box = [[-back, front], [-wide, wide]];
  return on.some((a, i) => { const b = on[(i + 1) % on.length]; let from = 0, to = 1; box.forEach(([low, high], k) => { const d = b[k] - a[k] || 1e-9, u = (low + give - a[k]) / d, w = (high - give - a[k]) / d; from = Math.max(from, Math.min(u, w)); to = Math.min(to, Math.max(u, w)); }); return from < to; });
}

/** El sitio de un circuito, en pasos cortos. Sin mundo pintado no hay barreras: solo el suelo. */
export function* crashSiteSteps(track: TrackDefinition, circuitId: string, painted: Painted | null): Generator<void, CrashSites> {
  const points = track.points, n = points.length, lap = track.lapLengthMeters || n, half = (track.trackWidthMeters || 12) / 2, relief = reliefFor(circuitId);
  const way = new Map<number, number[]>(); points.forEach((p, i) => put(way, NEAR_AXIS, p.x, p.y, p.x, p.y, i));

  /** Alrededor del punto más cercano, el tramo de eje más cercano. `only`: los puntos que valen (en un cruce, los de esa carretera). */
  const axisOf = (x: number, y: number, only?: (i: number) => boolean): OnAxis => {
    const cx = Math.floor(x / NEAR_AXIS), cy = Math.floor(y / NEAR_AXIS); let best = -1, m = Infinity;
    for (let r = 0; r * NEAR_AXIS <= REACH + NEAR_AXIS && (best < 0 || m > ((r - 1) * NEAR_AXIS) ** 2); r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
      for (const k of way.get(key(cx + i, cy + j)) ?? []) { if (only && !only(k)) continue; const d = (points[k].x - x) ** 2 + (points[k].y - y) ** 2; if (d < m) { m = d; best = k; } }
    }
    if (best < 0) return { t: 0, angle: 0, side: REACH * 2, dist: REACH * 2 };
    const p = points[best], c = Math.cos(p.angle), s = Math.sin(p.angle), ahead = (x - p.x) * c + (y - p.y) * s, side = -(x - p.x) * s + (y - p.y) * c;
    return { t: (((best + ahead * n / lap) / n) % 1 + 1) % 1, angle: p.angle, side, dist: Math.abs(side) > Math.sqrt(m) - 1.5 ? Math.abs(side) : Math.sqrt(m) };
  };

  // Alturas y suelo, por casillas de un metro: cada trozo los pregunta cientos de veces en el mismo sitio.
  const tall = new Map<number, number>(), kinds = new Map<number, Floor>();
  const corner = (i: number, j: number) => { const k = key(i, j); let v = tall.get(k); if (v === undefined) tall.set(k, v = relief ? relief.groundHeight(i, j) : 0); return v; };
  const ground = (x: number, y: number) => { if (!relief) return 0; const i = Math.floor(x), j = Math.floor(y), u = x - i, w = y - j; return (corner(i, j) * (1 - u) + corner(i + 1, j) * u) * (1 - w) + (corner(i, j + 1) * (1 - u) + corner(i + 1, j + 1) * u) * w; };
  const floorAt = (x: number, y: number): Floor => { const i = Math.round(x), j = Math.round(y), k = key(i, j); let v = kinds.get(k); if (v === undefined) kinds.set(k, v = axisOf(i, j).dist < half ? 'asfalto' : painted ? FLOOR[painted.surfaceAt(i, j).kind] ?? 'asfalto' : 'hierba'); return v; };

  const walls = new Map<number, (Wall & { stamp: number })[]>(), bodies = new Map<number, Kept[]>(), high = new Map<number, (Kept & { low: number })[]>(); let stamp = 0, count = 0;
  const wall = (cells: typeof walls, a: { x: number; y: number }, b: { x: number; y: number }, nx: number, ny: number, height: number, soft: number) =>
    put(cells, CELL, Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.x, b.x), Math.max(a.y, b.y), { ax: a.x, ay: a.y, bx: b.x, by: b.y, nx, ny, length: Math.hypot(b.x - a.x, b.y - a.y), height, soft, stamp: 0 });
  for (const s of painted?.solids ?? []) {
    if (++count % 60 === 0) yield;
    const P = s.points;
    let cx = 0, cy = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, area = 0;
    P.forEach((p, i) => { const q = P[(i + 1) % P.length]; cx += p.x / P.length; cy += p.y / P.length; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); area += p.x * q.y - q.x * p.y; });
    const at = axisOf(cx, cy); if (at.dist > REACH) continue;
    const z = ground(P[0].x, P[0].y); if (s.kind === 'planta' || s.z0 > z + 1.2) { put(high, CELL, x0, y0, x1, y1, { points: P, low: s.z0, top: s.z1, soft: 0 }); continue; } if (s.z1 < z + 0.35) continue;
    put(bodies, CELL, x0, y0, x1, y1, { points: P, top: s.z1, soft: SOFT[s.kind] ?? 0 });
    // Las caras que miran a la pista, que es por donde llega el coche.
    const f = at.side > 0 ? 1 : -1, tx = Math.sin(at.angle) * f, ty = -Math.cos(at.angle) * f, turn = area > 0 ? 1 : -1;
    P.forEach((a, i) => { const b = P[(i + 1) % P.length], l = Math.hypot(b.x - a.x, b.y - a.y); if (l < 0.6) return; const nx = (b.y - a.y) / l * turn, ny = -(b.x - a.x) / l * turn; if (nx * tx + ny * ty > 0.5) wall(walls, a, b, nx, ny, s.z1 - z, SOFT[s.kind] ?? 0); });
  }
  yield;
  // El muro de boxes lo pinta el juego aparte.
  const pit = getPitLaneGeometry(track);
  for (const line of pit.walls) for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], l = Math.hypot(b.x - a.x, b.y - a.y); if (l < 0.05) continue;
    const at = axisOf((a.x + b.x) / 2, (a.y + b.y) / 2); let nx = -(b.y - a.y) / l, ny = (b.x - a.x) / l; if ((nx * Math.sin(at.angle) - ny * Math.cos(at.angle)) * at.side < 0) { nx = -nx; ny = -ny; }
    const w = pit.wallWidth / 2; wall(walls, { x: a.x + nx * w, y: a.y + ny * w }, { x: b.x + nx * w, y: b.y + ny * w }, nx, ny, 1.1, 0);
  }

  const around = (cells: typeof walls, x: number, y: number, r: number): Wall[] => {
    const out: Wall[] = []; stamp++;
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((y - r) / CELL); j <= Math.floor((y + r) / CELL); j++) for (const w of cells.get(key(i, j)) ?? []) if (w.stamp !== stamp) { w.stamp = stamp; out.push(w); }
    return out;
  };
  const inside = (x: number, y: number, give = false) => { let d = 0; for (const b of bodies.get(key(Math.floor(x / CELL), Math.floor(y / CELL))) ?? []) d = Math.max(d, depth(x, y, b.points) - (give ? b.soft : 0)); return d; };
  const splits: CrashSite['splits'] = (p, front, back, wide) => {
    for (let i = Math.floor((p.x - 3) / CELL); i <= Math.floor((p.x + 3) / CELL); i++) for (let j = Math.floor((p.y - 3) / CELL); j <= Math.floor((p.y + 3) / CELL); j++) for (const b of bodies.get(key(i, j)) ?? []) if (through(b.points, p, front, back, wide, 0.25 + b.soft)) return true;
    return false;
  };
  const topAt = (x: number, y: number) => { let z = -Infinity; for (const b of bodies.get(key(Math.floor(x / CELL), Math.floor(y / CELL))) ?? []) if (b.top > z && depth(x, y, b.points) > 0) z = b.top; return z; };
  const blocks: CrashSite['blocks'] = (e, q, k) => {
    // Las casillas por las que pasa la línea, columna a columna.
    const x1 = e.x + (q.x - e.x) * k, y1 = e.y + (q.y - e.y) * k, at = (x: number) => (Math.abs(x1 - e.x) < 1e-9 ? [e.y, y1] : [e.y + (y1 - e.y) * Math.max(0, Math.min(1, (x - e.x) / (x1 - e.x)))]);
    for (let i = Math.floor(Math.min(e.x, x1) / CELL); i <= Math.floor(Math.max(e.x, x1) / CELL); i++) {
      const ys = [...at(i * CELL), ...at((i + 1) * CELL)];
      for (let j = Math.floor(Math.min(...ys) / CELL); j <= Math.floor(Math.max(...ys) / CELL); j++) { const c = key(i, j); if (bodies.get(c)?.some(b => crosses(b.points, -Infinity, b.top, e, q, k)) || high.get(c)?.some(b => crosses(b.points, b.low, b.top, e, q, k))) return true; }
    }
    return false;
  };
  const base: CrashSite = { half, heightAt: ground, floorAt, near: (x, y, r) => around(walls, x, y, r), inside, splits, topAt, blocks, axis: (x, y) => axisOf(x, y) };

  // Suzuka: por el puente la calzada va en alto, con un pretil a cada lado, y debajo pasa otro tramo.
  const bridge = overpassFor(circuitId); if (!bridge) return { at: () => base };
  const away = (t: number) => (((t - bridge.upperT + 1.5) % 1) - 0.5) * lap, span = DECK_HALF_M + RAMP_M, edge = half + SIDE_M, up = (i: number) => { const d = away(i / n); return d > -500 && d < 260; };
  const rails = new Map<number, (Wall & { stamp: number })[]>(), axis = (x: number, y: number) => axisOf(x, y, up), on = (a: OnAxis) => Math.abs(a.side) < edge + 0.4 && Math.abs(away(a.t)) < span;
  for (let i = 0; i < n; i++) if (Math.abs(away(i / n)) < span) for (const s of [1, -1]) {
    const p = points[i], q = points[(i + 1) % n], out = (v: typeof p) => ({ x: v.x - Math.sin(v.angle) * edge * s, y: v.y + Math.cos(v.angle) * edge * s });
    wall(rails, out(p), out(q), Math.sin(p.angle) * s, -Math.cos(p.angle) * s, 1, 0);
  }
  const deck: CrashSite = {
    half, axis, topAt, blocks, floorAt: (x, y) => (on(axis(x, y)) ? 'asfalto' : floorAt(x, y)),
    heightAt: (x, y) => { const a = axis(x, y); return on(a) ? (relief?.trackHeight(a.t) ?? 0) + bridgeRoadHeight(bridge, a.t, lap) : ground(x, y); },
    near: (x, y, r) => [...(on(axis(x, y)) ? [] : around(walls, x, y, r)), ...around(rails, x, y, r)],
    inside: (x, y, give) => (on(axis(x, y)) ? 0 : inside(x, y, give)), splits: (p, ...box) => !on(axis(p.x, p.y)) && splits(p, ...box),
  };
  return { at: t => { const d = away(t); return d > -420 && d < span ? deck : base; } };
}
