/** [MC] Las casas del barrio de Suzuka: dos plantas, teja gris con su cumbrera, faldón sobre la planta baja, balcón, ventanas correderas y tapia baja. */
import * as THREE from 'three';
import { barniz, rgb } from './bigParts';
import type { Site } from './sites';
import { dice, grained, Tira, type Workshop } from './workshop';

type V = [number, number, number];
const L = 12, D = 8.4, TILE = rgb('#5a6067'), EDGE = rgb('#454a50'), ALU = rgb('#c9ccce'), GLASS = rgb('#4b5a63'), WOOD = rgb('#6d4a30'), BLOCK = rgb('#b5b2a9');

/** Una casa tipo, con el frente hacia +z. `k` cambia el lado del cuerpo alto, el balcón y el tejado. */
function minka(k: number): { walls: THREE.BufferGeometry; rest: THREE.BufferGeometry; glass: THREE.BufferGeometry } {
  const A = new Tira(), R = new Tira(), G = new Tira(), P = (x: number, y: number, z: number): V => [x, y, z], e = k % 2 ? -1 : 1;
  const box = (T: Tira, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, c: number[], lid = true) => { T.quad(P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1), [0, 0, 1], undefined, c); T.quad(P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0), [0, 0, -1], undefined, c); T.quad(P(x0, y0, z0), P(x0, y0, z1), P(x0, y1, z1), P(x0, y1, z0), [-1, 0, 0], undefined, c); T.quad(P(x1, y0, z0), P(x1, y0, z1), P(x1, y1, z1), P(x1, y1, z0), [1, 0, 0], undefined, c); if (lid) T.quad(P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1), [0, 1, 0], undefined, c); };
  // Un faldón de teja: hileras que alternan un poco el tono, con el alero grueso.
  const slope = (a: V, b: V, c: V, d: V, rows: number) => { const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize(); if (n.y < 0) n.negate(); const m = (p: V, q: V, t: number): V => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]; for (let i = 0; i < rows; i++) { const t0 = i / rows, t1 = (i + 1) / rows; R.quad(m(a, b, t0), m(a, b, t1), m(d, c, t1), m(d, c, t0), [n.x, n.y, n.z], undefined, TILE.map(v => v * (i % 2 ? 0.86 : 1.08))); } const lo = (p: V): V => [p[0], p[1] - 0.2, p[2]]; R.quad(lo(a), lo(b), b, a, [n.x, 0, n.z], undefined, EDGE); };
  const window = (x: number, y: number, w: number, h: number, z: number, s: number) => { R.quad(P(x - w / 2 - 0.09, y - 0.09, z + s * 0.03), P(x + w / 2 + 0.09, y - 0.09, z + s * 0.03), P(x + w / 2 + 0.09, y + h + 0.09, z + s * 0.03), P(x - w / 2 - 0.09, y + h + 0.09, z + s * 0.03), [0, 0, s], undefined, ALU); for (const q of [-1, 1]) G.quad(P(x + q * w / 4 - w / 4 + 0.04, y, z + s * 0.05), P(x + q * w / 4 + w / 4 - 0.04, y, z + s * 0.05), P(x + q * w / 4 + w / 4 - 0.04, y + h, z + s * 0.05), P(x + q * w / 4 - w / 4 + 0.04, y + h, z + s * 0.05), [0, 0, s], undefined, GLASS); };
  const x0 = -L / 2, x1 = L / 2, z0 = -D / 2, z1 = D / 2, H1 = 3.0, H2 = 5.7, u0 = e > 0 ? x0 : x0 + 3.2, u1 = e > 0 ? x1 - 3.2 : x1, v0 = z0 + 0.2, v1 = z1 - 1.3, o = 0.75;
  box(A, x0, x1, -0.6, H1, z0, z1, [1, 1, 1], false); box(A, u0, u1, H1, H2, v0, v1, [0.96, 0.96, 0.96], false); box(R, x0 - 0.06, x1 + 0.06, -0.6, 0.35, z0 - 0.06, z1 + 0.06, rgb('#8e8c86'), false);
  // El faldón que rodea la planta baja y sube hasta el cuerpo alto.
  slope(P(x0 - o, H1 - 0.05, z1 + o), P(x1 + o, H1 - 0.05, z1 + o), P(e > 0 ? u1 : x1, H1 + 0.95, v1), P(e > 0 ? x0 : u0, H1 + 0.95, v1), 12); const xs = e > 0 ? x1 + o : x0 - o, us = e > 0 ? u1 : u0; slope(P(xs, H1 - 0.05, z0 - 0.4), P(xs, H1 - 0.05, z1 + o), P(us, H1 + 1.35, v1), P(us, H1 + 1.35, v0), 8);
  // El tejado de arriba: a cuatro aguas con su hastial pequeño (o a dos, en una de las casas), la cumbrera y las limas.
  const a0 = u0 - o, a1 = u1 + o, b0 = v0 - o, b1 = v1 + o, y = H2 - 0.05, top = H2 + (k === 2 ? 1.75 : 2.05), zc = (b0 + b1) / 2, r = k === 2 ? 0.1 : (b1 - b0) * 0.36;
  slope(P(a0, y, b1), P(a1, y, b1), P(a1 - r, top, zc), P(a0 + r, top, zc), 10); slope(P(a1, y, b0), P(a0, y, b0), P(a0 + r, top, zc), P(a1 - r, top, zc), 10);
  if (k === 2) for (const q of [-1, 1]) A.quad(P(q < 0 ? u0 : u1, H2, v0), P(q < 0 ? u0 : u1, H2, v1), P(q < 0 ? u0 : u1, top - 0.2, zc), P(q < 0 ? u0 : u1, top - 0.2, zc), [q, 0, 0]); else { slope(P(a0, y, b0), P(a0, y, b1), P(a0 + r, top, zc), P(a0 + r, top, zc), 7); slope(P(a1, y, b1), P(a1, y, b0), P(a1 - r, top, zc), P(a1 - r, top, zc), 7); }
  box(R, a0 + r - 0.15, a1 - r + 0.15, top - 0.08, top + 0.24, zc - 0.17, zc + 0.17, EDGE); for (const q of [a0 + r - 0.2, a1 - r + 0.05]) box(R, q, q + 0.16, top + 0.1, top + 0.5, zc - 0.22, zc + 0.22, EDGE);
  R.quad(P(a0, y - 0.18, b0), P(a1, y - 0.18, b0), P(a1, y - 0.18, b1), P(a0, y - 0.18, b1), [0, -1, 0], undefined, rgb('#8a857b'));
  // Ventanas correderas, el balcón con su barandilla, la entrada con su tejadillo y el aire acondicionado.
  const um = (u0 + u1) / 2; window(um - 1.9, H1 + 1.1, 1.7, 1.3, v1, 1); window(um + 1.8, H1 + 1.1, 1.7, 1.3, v1, 1); window(e * -3.4, 0.55, 2.6, 1.9, z1, 1); window(e * 0.1, 0.9, 1.7, 1.3, z1, 1); window(um - 2, H1 + 1.2, 1.2, 1.0, v0, -1); window(um + 2, H1 + 1.2, 1.2, 1.0, v0, -1); window(-3, 1.1, 1.5, 1.0, z0, -1); window(3, 1.1, 1.5, 1.0, z0, -1);
  if (k !== 1) { box(R, um - 2.9, um + 2.9, H1 + 0.72, H1 + 0.86, v1, v1 + 1.25, ALU); for (const [p, q, s, t] of [[um - 2.9, um + 2.9, v1 + 1.19, v1 + 1.25], [um - 2.9, um - 2.84, v1, v1 + 1.25], [um + 2.84, um + 2.9, v1, v1 + 1.25]]) box(R, p, q, H1 + 0.86, H1 + 1.75, s, t, rgb('#e6e6e2')); }
  const xd = e * 4.1; box(R, xd - 0.62, xd + 0.62, 0.1, 2.2, z1, z1 + 0.05, WOOD); box(R, xd - 1.3, xd + 1.3, 0, 0.12, z1, z1 + 1.5, BLOCK); for (const q of [-1.2, 1.1]) box(R, xd + q, xd + q + 0.1, 0.1, 2.75, z1 + 1.3, z1 + 1.4, WOOD); box(R, e * -5.6 - 0.4, e * -5.6 + 0.4, 0.05, 0.72, z0 - 0.42, z0 - 0.1, rgb('#dcdcd8'));
  // La tapia de bloques, con el hueco de la entrada y el del coche.
  for (const [p, q] of [[x0 - 1.4, xd - (e > 0 ? 1.4 : -1.4)], [xd + (e > 0 ? 1.4 : -1.4), x1 + 1.4]].map(([p, q]) => (p < q ? [p, q] : [q, p]))) if (q - p > 0.6 && p > x0 - 2 && q < x1 + 2) box(R, p, q, -0.4, 1.15, z1 + 2.6, z1 + 2.74, BLOCK);
  return { walls: A.geo(), rest: R.geo(), glass: G.geo() };
}

/** Las levanta en los solares del barrio (los que el reparto de calles marca como `kawara`). */
export function machiya(w: Workshop, s: Site): void {
  const list = s.ed.buenos.filter(q => q.b.t === 'kawara'), r = dice(97), wall = grained({}, s.u, { grain: 0.35, night: 0.3 }), roof = grained({ side: THREE.DoubleSide }, s.u, { grain: 0.5, night: 0.25 }), glass = barniz({ vertexColors: true, roughness: 0.12 }, s.u, 0.1, 0.9), paint = ['#e6dfd0', '#cfc3ae', '#efeae0', '#b9a98f', '#dfe1e0', '#a9a59b', '#8d7a64'], at: { x: number; y: number; z: number; r: number; s: number; c: string }[][] = [[], [], []];
  for (const { p } of list) { const l = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]), d = Math.hypot(p[2][0] - p[1][0], p[2][1] - p[1][1]), i = l >= d ? 0 : 1, a = p[i], b = p[(i + 1) % p.length], x = p.reduce((q, o) => q + o[0], 0) / p.length, y = p.reduce((q, o) => q + o[1], 0) / p.length; at[Math.floor(r() * 3)].push({ x, y, z: s.ground(x, y), r: Math.atan2(b[1] - a[1], b[0] - a[0]) + (r() < 0.5 ? Math.PI : 0), s: Math.max(l, d) / L * 0.98, c: paint[Math.floor(r() * paint.length)] }); }
  at.forEach((q, k) => { const g = minka(k); w.copies(g.walls, wall, q, `minka-${k}`); w.copies(g.rest, roof, q.map(o => ({ ...o, c: undefined })), `minka-teja-${k}`); w.copies(g.glass, glass, q.map(o => ({ ...o, c: undefined })), `minka-cristal-${k}`, false); });
}
