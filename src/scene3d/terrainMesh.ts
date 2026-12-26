/**
 * [RV2] La malla del terreno de los circuitos con cuestas (antes, `buildTerrain` en RaceScene3D). Es una rejilla de 9 a 12 m con el
 * color de dentro y de fuera, y lo pintado (pista, boxes, escapatorias) va encima, a 15 cm. En una cuesta, una celda de 12 m puede
 * asomar por encima de lo pintado: donde pasa se parte en nueve y, si aún asoma, se baja lo justo. Donde el suelo cae de golpe (las
 * terrazas de Mónaco, el muro entre dos tramos pegados) la malla se corta por ahí. En el puerto de Mónaco se corta por la orilla, con su
 * muelle hasta el agua.
 */
import * as THREE from 'three';
import type { TrackDefinition } from '../data/barcelonaTrack';
import { MAX_GROUND_TRIANGLES, terrainSize, type Relief } from './relief';
import { solidNormals } from './normals';
import { finish } from '../utils/breath';

type Pt = { x: number; y: number };

/** Algo que se apoya en el suelo con su planta. `z`: a qué altura; `dig`: se abre sitio en la ladera (las gradas, que si no quedan medio enterradas). */
export interface Standing { x: number; y: number; heading: number; length: number; width: number; z: number; dig: boolean }

export interface TerrainOptions {
  track: TrackDefinition;
  relief: Relief;
  /** Lo que va pintado encima: triángulos seguidos, con cada punto como en three (x, alto, y). */
  painted: number[];
  /** Qué parte de `painted` es agua (desde, hasta): esa no cuenta. */
  lakes: [number, number];
  infield: Pt[][];
  /** Gradas y edificios: donde el suelo no les llega, un zócalo. */
  standing: Standing[];
  /** El agua que se ve entera: el terreno se corta por su orilla, y el muelle baja hasta el agua. */
  harbour: Pt[][];
  colors: { outside: string; inside: string; wall: string; plinth: string; glow?: string };
  /** Pendiente desde la que el terreno se pinta como muro. */
  wallSlope: number;
}

/** En cuántas partes se divide el lado de una celda afinada, cada cuánto se comprueba lo pintado y cuánto queda por debajo (m). */
const FINE = 3, SAMPLE_M = 1.5, UNDER_M = 0.06;
/** Donde el borde de lo pintado queda más alto que esto sobre el terreno (m), un murete lo cierra hasta abajo. */
const HANG_M = 0.35;
/** Lo que sobresale, como mucho, el zócalo de una grada, un edificio o un muro (m). */
const PLINTH_M = 0.3;
/** El muelle asoma al menos esto sobre el agua, y su muro baja esto por debajo de ella (m). */
const QUAY_M = 0.3, QUAY_DEPTH_M = 0.6;

export function inPolygon(x: number, y: number, poly: Pt[]): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if ((poly[i].y > y) !== (poly[j].y > y) && x < (poly[j].x - poly[i].x) * (y - poly[i].y) / (poly[j].y - poly[i].y) + poly[i].x) c = !c;
  return c;
}

export const buildTerrain = (o: TerrainOptions): THREE.Mesh => finish(terrainSteps(o));
/** La misma malla, por pasos: con cuestas cuesta más de un segundo. */
export function* terrainSteps(o: TerrainOptions): Generator<void, THREE.Mesh> {
  const { relief, painted } = o, { x0, y0, cell, cols, rows } = terrainSize(o.track), base = cols * rows;
  const X: number[] = new Array(base), Y: number[] = new Array(base), Z: number[] = new Array(base);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { if (!c) yield; const k = r * cols + c; X[k] = x0 + c * cell; Y[k] = y0 + r * cell; Z[k] = relief.groundHeight(X[k], Y[k]); }

  const ports = o.harbour.map(poly => ({ poly, level: relief.waterLevel(poly), minX: Math.min(...poly.map(p => p.x)), maxX: Math.max(...poly.map(p => p.x)), minY: Math.min(...poly.map(p => p.y)), maxY: Math.max(...poly.map(p => p.y)) }));
  // Dentro del puerto y en su orilla, el suelo (el del muelle, que luego se corta) no baja del agua.
  const dry = (x: number, y: number, z: number) => {
    for (const p of ports) if (z < p.level + QUAY_M && x > p.minX - 2 * cell && x < p.maxX + 2 * cell && y > p.minY - 2 * cell && y < p.maxY + 2 * cell && (inPolygon(x, y, p.poly) || shoreDistance(x, y, p.poly) < 2 * cell)) return p.level + QUAY_M;
    return z;
  };
  /** Altura del suelo en cada vértice, antes de tocar nada. */
  const raw = Z.slice();
  if (ports.length) for (let k = 0; k < base; k++) Z[k] = dry(X[k], Y[k], Z[k]);

  /** Recorre lo pintado de metro y medio en metro y medio: punto y altura. */
  const overPainted = (visit: (x: number, y: number, z: number) => void) => {
    for (let t = 0; t + 8 < painted.length; t += 9) {
      if (t >= o.lakes[0] && t < o.lakes[1]) continue;
      const ax = painted[t], az = painted[t + 1], ay = painted[t + 2], ux = painted[t + 3] - ax, uz = painted[t + 4] - az, uy = painted[t + 5] - ay, vx = painted[t + 6] - ax, vz = painted[t + 7] - az, vy = painted[t + 8] - ay;
      const n = Math.max(1, Math.ceil(Math.max(Math.hypot(ux, uy), Math.hypot(vx, vy), Math.hypot(vx - ux, vy - uy)) / SAMPLE_M));
      for (let i = 0; i <= n; i++) for (let j = 0; i + j <= n; j++) visit(ax + (ux * i + vx * j) / n, ay + (uy * i + vy * j) / n, az + (uz * i + vz * j) / n);
    }
  };

  // Las gradas metidas en la ladera, y las celdas que hay que partir para abrirles sitio.
  const third = cell / FINE, room4 = third * 1.5, dug = new Set<number>(), busy = new Set<number>(), wide = (cols - 1) * FINE + 1;
  const buried = o.standing.filter(s => s.dig && [-1, -0.5, 0, 0.5, 1].some(u => [-1, 0, 1].some(v => { const p = onPlan(s, u * s.length / 2, v * s.width / 2); return relief.groundHeight(p.x, p.y) > s.z + HANG_M; })));
  const around = (s: Standing, reach: number, size: number, visit: (i: number, j: number) => void) => {
    const R = Math.hypot(s.length, s.width) / 2 + reach;
    for (let j = Math.max(0, Math.floor((s.y - R - y0) / size)); j <= Math.min((rows - 1) * cell / size, Math.ceil((s.y + R - y0) / size)); j++) for (let i = Math.max(0, Math.floor((s.x - R - x0) / size)); i <= Math.min((cols - 1) * cell / size, Math.ceil((s.x + R - x0) / size)); i++) visit(i, j);
  };
  for (const s of buried) around(s, room4 + cell, cell, (c, r) => { if (c + 1 < cols && r + 1 < rows && offPlan(s, x0 + (c + 0.5) * cell, y0 + (r + 0.5) * cell) < room4 + cell * 0.71) dug.add(r * cols + c); });

  // 1. Qué celdas asoman por encima de lo pintado, y cuánto.
  const over = new Map<number, number>();
  overPainted((x, y, z) => {
    const fx = (x - x0) / cell, fy = (y - y0) / cell, c = Math.floor(fx), r = Math.floor(fy);
    if (c < 0 || r < 0 || c + 1 >= cols || r + 1 >= rows) return;
    if (dug.has(r * cols + c)) busy.add(Math.floor(fy * FINE) * wide + Math.floor(fx * FINE));
    const u = fx - c, v = fy - r, a = r * cols + c, top = u + v <= 1 ? Z[a] * (1 - u - v) + Z[a + 1] * u + Z[a + cols] * v : Z[a + cols + 1] * (u + v - 1) + Z[a + 1] * (1 - v) + Z[a + cols] * (1 - u), poke = top - z + UNDER_M;
    if (poke > 0 && poke > (over.get(a) ?? 0)) over.set(a, poke);
  });
  // 2. Esas celdas, partidas en nueve, empezando por las peores, hasta donde dejan los triángulos.
  const room = Math.floor((MAX_GROUND_TRIANGLES - 2 * (cols - 1) * (rows - 1) - 8 - (o.harbour.length ? HARBOUR_TRIANGLES : WALL_TRIANGLES)) / (2 * FINE * FINE - 2));
  const fine = new Set([...[...over].sort((a, b) => b[1] - a[1]).map(([a]) => a), ...dug].slice(0, Math.max(0, room)));
  const extra = new Map<number, number>(), tied = new Map<number, [number, number, number]>();
  /** Vértice de la rejilla fina (columna y fila en tercios de celda). */
  const vertex = (i: number, j: number) => {
    if (i % FINE === 0 && j % FINE === 0) return (j / FINE) * cols + i / FINE;
    const key = j * wide + i, hit = extra.get(key);
    if (hit !== undefined) return hit;
    const k = X.length; X.push(x0 + i * cell / FINE); Y.push(y0 + j * cell / FINE); raw.push(relief.groundHeight(X[k], Y[k])); Z.push(dry(X[k], Y[k], raw[k])); extra.set(key, k);
    // En el borde con una celda sin partir va sobre su lado, que si no quedaría una rendija.
    const c = Math.floor(i / FINE), r = Math.floor(j / FINE);
    if (j % FINE === 0 && !(fine.has(r * cols + c) && fine.has((r - 1) * cols + c))) tied.set(k, [r * cols + c, r * cols + c + 1, i % FINE / FINE]);
    else if (i % FINE === 0 && !(fine.has(r * cols + c) && fine.has(r * cols + c - 1))) tied.set(k, [r * cols + c, (r + 1) * cols + c, j % FINE / FINE]);
    return k;
  };
  const index: number[] = [];
  for (let r = 0; r + 1 < rows; r++) for (let c = 0; c + 1 < cols; c++) {
    if (!c) yield;
    const a = r * cols + c, n = fine.has(a) ? FINE : 1, step = FINE / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = (di: number, dj: number) => (n === 1 ? (r + dj) * cols + c + di : vertex(c * FINE + (i + di) * step, r * FINE + (j + dj) * step)), p = q(0, 0), b = q(1, 0), d = q(0, 1), e = q(1, 1); index.push(p, d, b, b, d, e); }
  }
  // Los cortes: en qué lados de la malla cae el suelo de golpe, y a qué altura queda por cada parte.
  const drops = new Map<number, Drop | null>(), along = (k: number, a: number, b: number) => { const t = tied.get(k); return k === a ? 0 : k === b ? 1 : t && t[0] === a && t[1] === b ? t[2] : null; };
  const dropOn = (p: number, q: number): Drop | null => {
    // Un trozo del lado de una celda sin partir tiene el corte de ese lado, si le toca.
    const t = tied.get(p) ?? tied.get(q), pu = t ? along(p, t[0], t[1]) : null, qu = t ? along(q, t[0], t[1]) : null;
    if (t && pu !== null && qu !== null) { const d = dropOn(t[0], t[1]); return d && d.u > Math.min(pu, qu) && d.u <= Math.max(pu, qu) ? d : null; }
    const a = Math.min(p, q), b = Math.max(p, q), key = a * 1e6 + b, hit = drops.get(key);
    if (hit !== undefined) return hit;
    const d = Math.abs(raw[a] - raw[b]) > 0.5 ? relief.drop({ x: X[a], y: Y[a] }, { x: X[b], y: Y[b] }) : null, own = d ? { ...d, a, b } : null;
    drops.set(key, own);
    return own;
  };
  /** De qué lado del corte está un vértice de ese lado de la malla. */
  const before = (d: Drop, k: number) => (along(k, d.a, d.b) ?? 0) < d.u;
  const cutTriangle = (p: number, q: number, r: number) => !!(dropOn(p, q) || dropOn(q, r) || dropOn(r, p));
  /** De qué vértices depende la altura de uno: de sí mismo o, si va sobre el lado de una celda sin partir, de sus puntas. */
  const share = (k: number): [number, number][] => { const t = tied.get(k); if (!t) return [[k, 1]]; const d = dropOn(t[0], t[1]); return d ? [[t[2] < d.u ? t[0] : t[1], 1]] : [[t[0], 1 - t[2]], [t[1], t[2]]]; };
  const height = (k: number) => {
    const t = tied.get(k); if (!t) return Z[k];
    const d = dropOn(t[0], t[1]), [a, b, w] = t;
    return !d ? Z[a] * (1 - w) + Z[b] * w : w < d.u ? Z[a] + (d.za - raw[a]) * w / d.u : Z[b] + (d.zb - raw[b]) * (1 - w) / (1 - d.u);
  };

  yield;
  // El sitio de cada grada en la ladera, sin tocar lo que hay junto a algo pintado.
  for (const s of buried) around(s, room4, third, (i, j) => {
    const k = i % FINE === 0 && j % FINE === 0 ? (j / FINE) * cols + i / FINE : extra.get(j * wide + i);
    if (k === undefined || tied.has(k) || offPlan(s, X[k], Y[k]) > room4 || [0, 1].some(a => [0, 1].some(b => busy.has((j - a) * wide + i - b)))) return;
    Z[k] = Math.min(Z[k], s.z - 0.1);
  });

  yield;
  // 3. Lo que todavía asoma se baja lo justo. Bajar un punto nunca hace asomar a otro: con una pasada basta.
  const push = (ks: number[], ws: number[], z: number) => {
    let top = 0; for (let q = 0; q < 3; q++) top += height(ks[q]) * ws[q];
    const poke = top - z + UNDER_M;
    // Un triángulo cortado sigue al suelo por los dos lados: no asoma.
    if (poke <= 0 || cutTriangle(ks[0], ks[1], ks[2])) return;
    const own = new Map<number, number>();
    for (let q = 0; q < 3; q++) for (const [k, w] of share(ks[q])) own.set(k, (own.get(k) ?? 0) + ws[q] * w);
    let sq = 0; for (const w of own.values()) sq += w * w;
    for (const [k, w] of own) Z[k] -= poke * w / sq;
  };
  overPainted((x, y, z) => {
    const fx = (x - x0) / cell, fy = (y - y0) / cell, c = Math.floor(fx), r = Math.floor(fy), a = r * cols + c;
    if (!over.has(a)) return;
    const n = fine.has(a) ? FINE : 1, gx = (fx - c) * n, gy = (fy - r) * n, i = Math.min(n - 1, Math.floor(gx)), j = Math.min(n - 1, Math.floor(gy)), u = gx - i, v = gy - j, q = (di: number, dj: number) => (n === 1 ? (r + dj) * cols + c + di : vertex(c * FINE + i + di, r * FINE + j + dj));
    if (u + v <= 1) push([q(0, 0), q(1, 0), q(0, 1)], [1 - u - v, u, v], z); else push([q(1, 1), q(1, 0), q(0, 1)], [u + v - 1, 1 - v, 1 - u], z);
  });
  for (const [k, z] of [...tied.keys()].map(k => [k, height(k)])) Z[k] = z;

  // 4. Los triángulos por los que pasa un corte: lo de arriba, lo de abajo y el muro entre los dos.
  const cut: number[] = [], walls: number[][] = [];
  const lip = (d: Drop, k: number) => {
    const first = before(d, k), made = first ? d.ka : d.kb;
    if (made !== undefined) return made;
    const v = X.length; X.push(X[d.a] + (X[d.b] - X[d.a]) * d.u); Y.push(Y[d.a] + (Y[d.b] - Y[d.a]) * d.u); Z.push(first ? d.za + Z[d.a] - raw[d.a] : d.zb + Z[d.b] - raw[d.b]);
    if (first) d.ka = v; else d.kb = v;
    return v;
  };
  for (let t = 0; t < index.length; t += 3) {
    if (t % 3000 === 0) yield;
    let A = index[t], B = index[t + 1], C = index[t + 2], ab = dropOn(A, B), bc = dropOn(B, C), ca = dropOn(C, A);
    const n = +!!ab + +!!bc + +!!ca;
    if (!n) { cut.push(A, B, C); continue; }
    // Se gira para tener siempre el corte (si hay uno) en AB, o (si hay dos) el vértice que se queda solo en A.
    while (n === 1 ? !ab : n === 2 && bc) [A, B, C, ab, bc, ca] = [B, C, A, bc, ca, ab];
    const p = lip(ab!, A), q = lip(ab!, B);
    if (n === 1) { cut.push(A, p, C, q, B, C); walls.push([p, q, C, C]); continue; }
    const r = lip(ca!, A), s = lip(ca!, C);
    if (n === 2) { cut.push(A, p, r, q, B, C, q, C, s); walls.push([p, r, s, q]); continue; }
    const v = lip(bc!, B), w = lip(bc!, C), low = (i: number, j: number) => (Z[i] < Z[j] ? i : j), m = [low(p, q), low(v, w), low(s, r)];
    cut.push(A, p, r, B, v, q, C, s, w, ...m); walls.push([p, r, m[2], m[0]], [v, q, m[0], m[1]], [s, w, m[1], m[2]]);
  }

  /** Altura de la malla en un punto. */
  const heightAt = (x: number, y: number) => {
    const fx = (x - x0) / cell, fy = (y - y0) / cell, c = Math.min(cols - 2, Math.max(0, Math.floor(fx))), r = Math.min(rows - 2, Math.max(0, Math.floor(fy))), n = fine.has(r * cols + c) ? FINE : 1;
    const gx = (fx - c) * n, gy = (fy - r) * n, i = Math.min(n - 1, Math.max(0, Math.floor(gx))), j = Math.min(n - 1, Math.max(0, Math.floor(gy))), u = gx - i, v = gy - j, q = (di: number, dj: number) => (n === 1 ? (r + dj) * cols + c + di : vertex(c * FINE + i + di, r * FINE + j + dj));
    const [a, b, d] = u + v <= 1 ? [q(0, 0), q(1, 0), q(0, 1)] : [q(1, 1), q(0, 1), q(1, 0)];
    if (cutTriangle(a, b, d)) return relief.groundHeight(x, y);
    return u + v <= 1 ? Z[a] * (1 - u - v) + Z[b] * u + Z[d] * v : Z[a] * (u + v - 1) + Z[b] * (1 - u) + Z[d] * (1 - v);
  };

  // Color: dentro y fuera del circuito y, donde pasa de `wallSlope`, muro de hormigón en la ciudad y roca en el campo, como en el real.
  const out = new THREE.Color(o.colors.outside), inn = new THREE.Color(o.colors.inside), wall = new THREE.Color(o.colors.wall), count = X.length, tint = new Float32Array(count * 3), steep = new Float32Array(count);
  for (let t = 0; t < cut.length; t += 3) for (let q = 0; q < 3; q++) { const a = cut[t + q], b = cut[t + (q + 1) % 3], along = X[a] === X[b] || Y[a] === Y[b]; if (!along) continue; const s = Math.abs(Z[a] - Z[b]) / Math.hypot(X[a] - X[b], Y[a] - Y[b]); if (s > steep[a]) steep[a] = s; if (s > steep[b]) steep[b] = s; }
  const spots = o.infield.map(poly => ({ poly, minX: Math.min(...poly.map(p => p.x)), maxX: Math.max(...poly.map(p => p.x)), minY: Math.min(...poly.map(p => p.y)), maxY: Math.max(...poly.map(p => p.y)) }));
  for (let k = 0; k < count; k++) { const x = X[k], y = Y[k], c = steep[k] > o.wallSlope ? wall : spots.some(b => x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY && inPolygon(x, y, b.poly)) ? inn : out; tint.set([c.r, c.g, c.b], k * 3); }

  const pos: number[] = [], col: number[] = [];
  for (let k = 0; k < count; k++) { pos.push(X[k], Z[k], Y[k]); col.push(tint[k * 3], tint[k * 3 + 1], tint[k * 3 + 2]); }
  for (const w of walls) { const at = pos.length / 3; for (const k of w) { pos.push(X[k], Z[k], Y[k]); col.push(wall.r, wall.g, wall.b); } cut.push(at, at + 1, at + 2, at, at + 2, at + 3); }
  const land = ports.length ? cutPorts(pos, col, cut, ports, wall) : cut;
  hangingEdges(o, heightAt, (a, b) => {
    const at = pos.length / 3;
    for (const [q, z] of [[a, a.z], [b, b.z], [b, b.foot], [a, a.foot]] as const) { pos.push(q.x, z, q.y); col.push(wall.r, wall.g, wall.b); }
    land.push(at, at + 1, at + 2, at, at + 2, at + 3);
  });
  // Zócalos: de la planta de cada grada o edificio que cuelga hasta el suelo.
  const concrete = new THREE.Color(o.colors.plinth), quad = (list: [Pt, number][]) => { const at = pos.length / 3; for (const [q, z] of list) { pos.push(q.x, z, q.y); col.push(concrete.r, concrete.g, concrete.b); } land.push(at, at + 1, at + 2, at, at + 2, at + 3); };
  for (const s of o.standing) {
    const lip = Math.min(PLINTH_M, s.width / 10), L = s.length / 2 + lip, W = s.width / 2 + lip, plan = [onPlan(s, -L, -W), onPlan(s, L, -W), onPlan(s, L, W), onPlan(s, -L, W)], rim: Pt[] = [], top = s.z - 0.02;
    plan.forEach((a, k) => { const b = plan[(k + 1) % 4], n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / cell); for (let i = 0; i < n; i++) rim.push({ x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n }); });
    const feet = rim.map(p => Math.min(top, heightAt(p.x, p.y)) - 0.3);
    if (top - Math.min(...feet) < HANG_M + 0.3) continue;
    rim.forEach((a, k) => { const m = (k + 1) % rim.length; quad([[a, top], [rim[m], top], [rim[m], feet[m]], [a, feet[k]]]); });
    quad(plan.map(p => [p, top]));
  }
  // Faldón hasta el horizonte (3 km), a la altura más baja del borde de la rejilla: que no se vea el final del terreno.
  let edge = Infinity;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (r === 0 || c === 0 || r === rows - 1 || c === cols - 1) edge = Math.min(edge, Z[r * cols + c]);
  const far = 3000, x1 = x0 + (cols - 1) * cell, y1 = y0 + (rows - 1) * cell, rim = pos.length / 3;
  for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0 - far, y0 - far], [x1 + far, y0 - far], [x1 + far, y1 + far], [x0 - far, y1 + far]]) { pos.push(x, edge - 0.3, y); col.push(out.r, out.g, out.b); }
  for (let k = 0; k < 4; k++) { const i0 = rim + k, i1 = rim + (k + 1) % 4, o0 = rim + 4 + k, o1 = rim + 4 + (k + 1) % 4; land.push(i0, o0, i1, i1, o0, o1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(land);
  solidNormals(g);
  // [CR4] Con glow (Mónaco) las caras a la sombra no se quedan negras: es piedra clara a pleno sol.
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, ...(o.colors.glow ? { emissive: new THREE.Color(o.colors.glow) } : {}) }));
  mesh.receiveShadow = true;
  return mesh;
}

/** Triángulos que se guardan para los muros y, en Mónaco, además para la orilla del puerto. */
const WALL_TRIANGLES = 1500, HARBOUR_TRIANGLES = 9000;

/** Punto de la planta de algo (a lo largo y a lo ancho) en el mundo. */
const onPlan = (s: Standing, u: number, v: number): Pt => { const c = Math.cos(s.heading), q = Math.sin(s.heading); return { x: s.x + u * c - v * q, y: s.y + u * q + v * c }; };
/** A cuántos metros queda un punto de esa planta (0 dentro). */
const offPlan = (s: Standing, x: number, y: number) => { const c = Math.cos(s.heading), q = Math.sin(s.heading), dx = x - s.x, dy = y - s.y; return Math.hypot(Math.max(0, Math.abs(dx * c + dy * q) - s.length / 2), Math.max(0, Math.abs(dy * c - dx * q) - s.width / 2)); };

/** Distancia de un punto a la orilla (m). */
function shoreDistance(x: number, y: number, poly: Pt[]): number {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[j], dx = poly[i].x - a.x, dy = poly[i].y - a.y, u = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1))); best = Math.min(best, Math.hypot(a.x + dx * u - x, a.y + dy * u - y)); }
  return best;
}

/** Un corte del suelo en un lado de la malla, del vértice `a` al `b`: a qué fracción cae, la altura a cada parte y sus dos vértices. */
interface Drop { a: number; b: number; u: number; za: number; zb: number; ka?: number; kb?: number }
interface Edge { x: number; y: number; z: number; foot: number }
/** Bordes de lo pintado que se quedan en el aire (la carretera de arriba de una horquilla, el carril junto a la Piscina): de cada uno, su lado y hasta dónde baja el terreno. */
function hangingEdges(o: TerrainOptions, heightAt: (x: number, y: number) => number, add: (a: Edge, b: Edge) => void): void {
  const p = o.painted, SIZE = 4, key = (x: number, y: number) => Math.floor(x / SIZE) * 100003 + Math.floor(y / SIZE), sides: { a: Edge; b: Edge; x: number; y: number; z: number }[] = [], near = new Map<number, number[]>(), wet = (t: number) => t >= o.lakes[0] && t < o.lakes[1];
  for (let t = 0; t + 8 < p.length; t += 9) {
    if (wet(t)) continue;
    const turn = (p[t + 3] - p[t]) * (p[t + 8] - p[t + 2]) - (p[t + 5] - p[t + 2]) * (p[t + 6] - p[t]);
    if (Math.abs(turn) < 1e-6) continue;
    for (let q = 0; q < 3; q++) {
      const i = t + q * 3, j = t + (q + 1) % 3 * 3, end = (k: number): Edge => { const foot = heightAt(p[k], p[k + 2]); return { x: p[k], y: p[k + 2], z: p[k + 1], foot }; }, a = end(i), b = end(j);
      if (Math.max(a.z - a.foot, b.z - b.foot) < HANG_M) continue;
      // Un paso hacia fuera desde la mitad del lado: si ahí también hay algo pintado a su altura, no es un borde.
      const L = Math.hypot(b.x - a.x, b.y - a.y), s = Math.sign(turn) * 0.25 / (L || 1), x = (a.x + b.x) / 2 + (b.y - a.y) * s, y = (a.y + b.y) / 2 - (b.x - a.x) * s;
      if (L < 0.05) continue;
      sides.push({ a, b, x, y, z: (a.z + b.z) / 2 });
      if (!near.has(key(x, y))) near.set(key(x, y), []);
    }
  }
  if (!sides.length) return;
  for (let t = 0; t + 8 < p.length; t += 9) {
    if (wet(t)) continue;
    const c0 = Math.floor(Math.min(p[t], p[t + 3], p[t + 6]) / SIZE), c1 = Math.floor(Math.max(p[t], p[t + 3], p[t + 6]) / SIZE), r0 = Math.floor(Math.min(p[t + 2], p[t + 5], p[t + 8]) / SIZE), r1 = Math.floor(Math.max(p[t + 2], p[t + 5], p[t + 8]) / SIZE);
    for (let c = c0; c <= c1; c++) for (let r = r0; r <= r1; r++) near.get(c * 100003 + r)?.push(t);
  }
  const covered = (x: number, y: number, z: number) => near.get(key(x, y))!.some(t => {
    const d = (p[t + 5] - p[t + 8]) * (p[t] - p[t + 6]) + (p[t + 6] - p[t + 3]) * (p[t + 2] - p[t + 8]);
    if (Math.abs(d) < 1e-9) return false;
    const u = ((p[t + 5] - p[t + 8]) * (x - p[t + 6]) + (p[t + 6] - p[t + 3]) * (y - p[t + 8])) / d, v = ((p[t + 8] - p[t + 2]) * (x - p[t + 6]) + (p[t] - p[t + 6]) * (y - p[t + 8])) / d;
    return u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6 && u * p[t + 1] + v * p[t + 4] + (1 - u - v) * p[t + 7] > z - 0.3;
  });
  for (const e of sides) if (!covered(e.x, e.y, e.z)) add({ ...e.a, z: e.a.z - 0.02, foot: Math.min(e.a.z - 0.02, e.a.foot) - 0.3 }, { ...e.b, z: e.b.z - 0.02, foot: Math.min(e.b.z - 0.02, e.b.foot) - 0.3 });
}

/** Corta el terreno por la orilla: lo de dentro se quita (el agua lo tapa todo) y del borde baja el muro del muelle. Devuelve los triángulos que quedan. */
function cutPorts(pos: number[], col: number[], index: number[], ports: { poly: Pt[]; level: number; minX: number; maxX: number; minY: number; maxY: number }[], wall: THREE.Color): number[] {
  type V = [number, number, number, number, number, number];
  let kept = index;
  for (const port of ports) {
    const { poly } = port, next: number[] = [], add = (v: V) => { pos.push(v[0], v[2], v[1]); col.push(v[3], v[4], v[5]); return pos.length / 3 - 1; };
    const segments = poly.map((a, i) => ({ a, b: poly[(i + 1) % poly.length] })).filter(e => Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y) > 1e-6);
    for (let t = 0; t < kept.length; t += 3) {
      const ks = [kept[t], kept[t + 1], kept[t + 2]], vs = ks.map((k): V => [pos[k * 3], pos[k * 3 + 2], pos[k * 3 + 1], col[k * 3], col[k * 3 + 1], col[k * 3 + 2]]), lowX = Math.min(vs[0][0], vs[1][0], vs[2][0]), highX = Math.max(vs[0][0], vs[1][0], vs[2][0]), lowY = Math.min(vs[0][1], vs[1][1], vs[2][1]), highY = Math.max(vs[0][1], vs[1][1], vs[2][1]);
      if (highX < port.minX || lowX > port.maxX || highY < port.minY || lowY > port.maxY) { next.push(...ks); continue; }
      const crossing = segments.filter(e => crosses(vs, e.a, e.b));
      if (!crossing.length) { if (!inPolygon((vs[0][0] + vs[1][0] + vs[2][0]) / 3, (vs[0][1] + vs[1][1] + vs[2][1]) / 3, poly)) next.push(...ks); continue; }
      let pieces: V[][] = [vs];
      for (const e of crossing) pieces = pieces.flatMap(piece => (crosses(piece, e.a, e.b) ? split(piece, e.a, e.b) : [piece]));
      for (const piece of pieces) {
        const m = piece.length, cx = piece.reduce((s, v) => s + v[0], 0) / m, cy = piece.reduce((s, v) => s + v[1], 0) / m;
        if (inPolygon(cx, cy, poly)) continue;
        const own = piece.map(add);
        for (let q = 1; q + 1 < m; q++) next.push(own[0], own[q], own[q + 1]);
        // Los lados que dan al agua, con su muro.
        for (let q = 0; q < m; q++) {
          const a = piece[q], b = piece[(q + 1) % m], mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, out = Math.hypot(mx - cx, my - cy) || 1;
          if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.02 || !inPolygon(mx + (mx - cx) / out * 0.02, my + (my - cy) / out * 0.02, poly) || shoreDistance(mx, my, poly) > 0.01) continue;
          const foot = port.level - QUAY_DEPTH_M, quad = [a, b, [b[0], b[1], foot, 0, 0, 0], [a[0], a[1], foot, 0, 0, 0]].map(v => add([v[0], v[1], v[2], wall.r, wall.g, wall.b] as V));
          next.push(quad[0], quad[1], quad[2], quad[0], quad[2], quad[3]);
        }
      }
    }
    kept = next;
  }
  return kept;
}

/** Si un lado de la orilla atraviesa un trozo convexo de terreno (no basta con tocarlo). */
function crosses(piece: number[][], a: Pt, b: Pt): boolean {
  // El lado, recortado por cada borde del trozo.
  const dx = b.x - a.x, dy = b.y - a.y, m = piece.length;
  let area = 0; for (let i = 0; i < m; i++) { const p = piece[i], q = piece[(i + 1) % m]; area += p[0] * q[1] - q[0] * p[1]; }
  let lo = 0, hi = 1;
  for (let i = 0; i < m; i++) {
    const p = piece[i], q = piece[(i + 1) % m], ex = (q[0] - p[0]) * Math.sign(area), ey = (q[1] - p[1]) * Math.sign(area), L = Math.hypot(ex, ey) || 1;
    const start = (ex * (a.y - p[1]) - ey * (a.x - p[0])) / L - 1e-4, slope = (ex * dy - ey * dx) / L;
    if (Math.abs(slope) < 1e-12) { if (start < 0) return false; continue; }
    const at = -start / slope;
    if (slope > 0) lo = Math.max(lo, at); else hi = Math.min(hi, at);
    if (lo >= hi) return false;
  }
  return (hi - lo) * Math.hypot(dx, dy) > 1e-3;
}

/** Parte un trozo convexo por la recta que pasa por dos puntos. */
function split<V extends number[]>(piece: V[], a: Pt, b: Pt): V[][] {
  const side = (v: V) => (b.x - a.x) * (v[1] - a.y) - (b.y - a.y) * (v[0] - a.x), one: V[] = [], two: V[] = [];
  for (let i = 0; i < piece.length; i++) {
    const p = piece[i], q = piece[(i + 1) % piece.length], sp = side(p), sq = side(q);
    if (sp >= 0) one.push(p);
    if (sp <= 0) two.push(p);
    if ((sp > 0 && sq < 0) || (sp < 0 && sq > 0)) { const u = sp / (sp - sq), cut = p.map((v, k) => v + (q[k] - v) * u) as V; one.push(cut); two.push(cut); }
  }
  return [one, two].filter(r => r.length >= 3);
}
