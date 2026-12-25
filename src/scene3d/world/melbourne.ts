/**
 * [MC1] Melbourne: Albert Park en otoño. Veleros y cisnes negros en el lago, embarcaderos de madera, el centro de rascacielos al norte,
 * la aguja del Centro de las Artes, el Santuario del Recuerdo y la bahía al sur.
 */
import * as THREE from 'three';
import { barniz, propia, rgb } from './bigParts';
import { basinSize, ridge } from './coast';
import { curtain } from './curtain';
import { clearance, type Site } from './sites';
import { barras, dice, grained, sides, Tira, within, Workshop, type P, type Part } from './workshop';

type At = { x: number; y: number; z: number; r: number; s?: number };

/** Balandro de vela ligera: casco, mástil, mayor y foque. */
function sloop(): { hull: THREE.BufferGeometry; sail: THREE.BufferGeometry } {
  const T = new Tira(), S = new Tira(), N = 10, L = 6.4, half = (t: number) => 0.95 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.78)), 0.75);
  for (let i = 0; i < N; i++) for (const e of [1, -1]) { const a = i / N, b = (i + 1) / N, X = (t: number) => -L / 2 + L * t, h = (t: number) => 0.55 + 0.25 * t * t; T.quad([X(a), -0.1, half(a) * 0.45 * e], [X(b), -0.1, half(b) * 0.45 * e], [X(b), h(b), half(b) * e], [X(a), h(a), half(a) * e], [0, 0.1, e], undefined, [0.92, 0.93, 0.93]); T.quad([X(a), h(a) - 0.04, 0], [X(b), h(b) - 0.04, 0], [X(b), h(b), half(b) * e], [X(a), h(a), half(a) * e], [0, 1, 0], undefined, [0.62, 0.46, 0.28]); }
  for (const [x0, y0, x1, y1, r] of [[0.5, 0.4, 0.5, 9.2, 0.05], [0.5, 1.35, -2.8, 1.35, 0.04]]) for (const e of [1, -1]) { const v = x0 === x1; T.quad(v ? [x0 - r, y0, r * e] : [x0, y0 - r, r * e], v ? [x0 + r, y0, r * e] : [x1, y1 - r, r * e], v ? [x1 + r, y1, r * e] : [x1, y1 + r, r * e], v ? [x1 - r, y1, r * e] : [x0, y0 + r, r * e], [0, 0, e], undefined, [0.8, 0.81, 0.82]); }
  const M = 7; for (let i = 0; i < M; i++) { const a = i / M, b = (i + 1) / M, bow = (t: number) => 0.42 * Math.sin(Math.PI * Math.min(1, t * 1.1)), w = (t: number) => 3.2 * Math.pow(1 - t, 0.85); S.quad([0.45, 1.5 + 7.5 * a, 0], [0.45 - w(a), 1.5 + 7.5 * a, bow(a) * 1.4], [0.45 - w(b), 1.5 + 7.5 * b, bow(b) * 1.4], [0.45, 1.5 + 7.5 * b, 0], [0.1, 0, 1]); S.quad([0.6, 1.2 + 6.4 * a, 0], [3.1 - 2.5 * a, 0.8 + 6.8 * a, 0], [3.1 - 2.5 * b, 0.8 + 6.8 * b, 0], [0.6, 1.2 + 6.4 * b, 0], [0.1, 0, 1]); }
  return { hull: T.geo(), sail: S.geo() };
}

function lake(w: Workshop, s: Site): void {
  const big = s.sc.water.map(q => ({ q, a: basinSize(q) })).sort((a, b) => b.a - a.a).find(q => q.a < 900000); if (!big) return;
  const p = big.q.map(q => [q.x, q.y] as P), xs = p.map(q => q[0]), ys = p.map(q => q[1]), r = dice(41), O = w.O, near = clearance(s), wet = (x: number, y: number, m: number) => [[0, 0], [m, 0], [-m, 0], [0, m], [0, -m]].every(([a, b]) => within(p, x + a, y + b));
  const sails: At[] = [], moored: At[] = [], swans: At[] = [];
  for (let i = 0; i < 4000 && sails.length < 46; i++) { const x = Math.min(...xs) + r() * (Math.max(...xs) - Math.min(...xs)), y = Math.min(...ys) + r() * (Math.max(...ys) - Math.min(...ys)); if (wet(x, y, 28) && !sails.some(q => Math.hypot(q.x - x, q.y - y) < 34)) sails.push({ x, y, z: 0.1, r: 0.6 + (r() - 0.5) * 1.1 }); }
  // Embarcaderos de tablas desde la orilla, con barcas a los lados.
  for (let i = 6; i < p.length; i += 13) {
    const a = p[i], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; if (!within(p, a[0] + n[0] * 14, a[1] + n[1] * 14)) n = [-n[0], -n[1]]; if (!wet(a[0] + n[0] * 22, a[1] + n[1] * 22, 5) || near(a[0], a[1]) < s.half + 10) continue;
    O.en(a[0], a[1], 0, Math.atan2(n[1], n[0])); O.caja('madera', -1.3, 1.3, -1.5, 21, 0.45, 0.62, rgb('#8d7452'), true); O.caja('madera', -6, 6, 18.5, 21, 0.45, 0.62, rgb('#8d7452'), true); for (let v = 1; v < 21; v += 4) for (const u of [-1.35, 1.35]) O.torno('madera', u, v, -0.8, [[0.14, 0], [0.13, 2.2]], rgb('#5d4b36'), 6); O.solido(w.sol, 'embarcadero', -1.3, 1.3, 0, 21, 0, 0.62);
    for (const k of [-1, 1]) { const q = O.p(k * 5.2, 14, 0); if (wet(q[0], q[2], 4)) moored.push({ x: q[0], y: q[2], z: 0.1, r: Math.atan2(n[1], n[0]) }); }
  }
  for (let i = 0; i < p.length; i += 5) { const a = p[i]; for (let k = 0; k < 5; k++) { const x = a[0] + (r() - 0.5) * 44, y = a[1] + (r() - 0.5) * 44; if (wet(x, y, 3)) swans.push({ x, y, z: 0.08, r: r() * 6.28, s: 0.85 + r() * 0.3 }); } }
  const b = sloop(), hull = barniz({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.4 }, w.u, 0.05, 0.05); w.copies(b.hull, hull, [...sails, ...moored], 'balandros'); w.copies(b.sail, propia(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, side: THREE.DoubleSide }), w.u, 0.06, 0.12), sails.map((q, i) => ({ ...q, c: ['#fbfbf7', '#fbfbf7', '#f2c230', '#fbfbf7', '#d9413a', '#fbfbf7', '#2f6fb0'][i % 7] })), 'velas'); for (const q of sails) w.sol.round('barco', q.x, q.y, 2.6, 0, 9);
  // Cisne negro: cuerpo, cuello en ese y pico rojo.
  const T = new Tira(), ink = [0.02, 0.02, 0.022], ring = (x0: number, y0: number, r0: number, x1: number, y1: number, r1: number, c: number[]) => { for (let i = 0; i < 6; i++) { const f = (a: number, x: number, y: number, q: number) => [x, y + Math.cos(a) * q, Math.sin(a) * q], a = i / 6 * 6.283, d = (i + 1) / 6 * 6.283; T.quad(f(a, x0, y0, r0), f(d, x0, y0, r0), f(d, x1, y1, r1), f(a, x1, y1, r1), [0.1, Math.cos(a + 0.5), Math.sin(a + 0.5)], undefined, c); } };
  ring(-0.52, 0.24, 0.02, -0.25, 0.17, 0.2, ink); ring(-0.25, 0.17, 0.2, 0.15, 0.15, 0.22, ink); ring(0.15, 0.15, 0.22, 0.42, 0.2, 0.07, ink); ring(0.38, 0.2, 0.07, 0.5, 0.45, 0.04, ink); ring(0.5, 0.45, 0.04, 0.44, 0.75, 0.04, ink); ring(0.44, 0.75, 0.05, 0.58, 0.76, 0.05, ink); ring(0.58, 0.75, 0.035, 0.72, 0.71, 0.012, [0.55, 0.02, 0.02]); w.copies(T.geo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }), swans, 'cisnes');
}

function skyline(w: Workshop): void {
  const O = w.O, g = -0.33 - Math.PI / 2;
  // Corona dorada, estrella, agujas y la torre de celosía del Centro de las Artes.
  O.en(414.7, -1622.5, 0, g); O.caja('dorado', -18.4, 18.4, -16.4, 16.4, 262, 299, rgb('#e2ad3a')); for (let i = 0; i < 6; i++) O.caja('metal', -18.6 + i * 6, -18.2 + i * 6, 16.4, 16.7, 40, 262, rgb('#f0f0ee'));
  O.en(256.8, -1377.4, 0, g); for (let k = 0; k < 9; k++) O.torno('dorado', 0, 0, 212 + k * 2.6, [[25 - Math.abs(k - 4) * 1.1, 0], [25 - Math.abs(k - 4) * 1.1, 1.2]], rgb('#e2ad3a'), 18);
  O.en(844.4, -2447, 243, g); O.torno('metal', 0, 0, 0, [[9, 0], [4, 14], [0.7, 15], [0.35, 24]], rgb('#c9ccd0'), 8); O.en(-192, -1933, 251, g); for (const k of [-10, 10]) O.torno('metal', k, 0, 0, [[1.4, 0], [0.4, 19]], rgb('#c9ccd0'), 6);
  const x = 792, y = -1640, l: [number[], number[], number][] = [], R = (h: number) => 17 * Math.pow(Math.max(0, 1 - h / 162), 1.9) + 0.5; for (let h = 0; h < 150; h += 10) for (let i = 0; i < 8; i++) { const p = (k: number, t: number) => [Math.cos(k / 8 * 6.283) * R(t), t, Math.sin(k / 8 * 6.283) * R(t)]; l.push([p(i, h), p(i + 1, h + 10), 0.42], [p(i + 1, h), p(i, h + 10), 0.42], [p(i, h), p(i + 1, h), 0.3]); } l.push([[0, 145, 0], [0, 162, 0], 0.5]); w.bars(l, '#eef0f2', 'aguja-artes', 0.9, { x, y, z: 0, r: 0 }); w.sol.round('torre', x, y, 8, 0, 120);
  // Santuario del Recuerdo: columnata y pirámide escalonada sobre su colina.
  O.en(1189, -633, 0, 1.2); O.caja('granito', -34, 34, -34, 34, 0, 2.5, rgb('#c4bca9')); O.caja('granito', -24, 24, -24, 24, 2.5, 5, rgb('#c4bca9')); O.caja('granito', -13.5, 13.5, -13.5, 13.5, 5, 19, rgb('#bdb4a0')); for (let i = 0; i < 11; i++) { const q = 14.5 - i * 1.25; O.caja('granito', -q, q, -q, q, 19 + i * 1.5, 20.5 + i * 1.5, rgb('#b4ab97')); } for (const v of [0, Math.PI]) { O.en(1189, -633, 5, 1.2 + v); for (let i = 0; i < 8; i++) O.torno('granito', -9.8 + i * 2.8, 18, 0, [[1.05, 0], [0.85, 10], [1.2, 10.6]], rgb('#cbc3b0'), 12); O.caja('granito', -11.5, 11.5, 13, 19.4, 10.6, 13, rgb('#cbc3b0')); } w.sol.box('monumento', 1189, -633, 1.2, 40, 40, 0, 36);
}

export function melbourne(s: Site): Part {
  const w = new Workshop('melbourne', s.sol, s.u, s.ground);
  w.mats.madera = grained({}, s.u, { grain: 0.8 }); w.mats.granito = grained({}, s.u, { row: 0.8, brick: 1.8, night: 0.7 }); w.mats.dorado = barniz({ vertexColors: true, roughness: 0.2, metalness: 0.3 }, s.u, 0.35, 0.5);
  lake(w, s); skyline(w); void curtain; void barras;
  // La playa de la bahía.
  const c = s.d.costa[0].filter(q => q[0] > -2500 && q[1] > 600 && q[0] < 1400), T = new Tira(), N = sides(c); for (let i = 0; i + 1 < c.length; i++) { const [a, b] = [c[i], c[i + 1]], n = N[i], m = N[i + 1]; T.quad([a[0], 0.05, a[1]], [b[0], 0.05, b[1]], [b[0] + m[0] * 34, 0.05, b[1] + m[1] * 34], [a[0] + n[0] * 34, 0.05, a[1] + n[1] * 34], [0, 1, 0]); }
  const sand = new THREE.Mesh(T.geo(), grained({ color: '#dcc79a', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 }, s.u, { grain: 0.5 })); sand.renderOrder = -9.5; w.add(sand, 'playa', false);
  w.grupo.add(ridge(s.u, { cx: 900, cy: 900, r: 7600, from: -1.1, to: 1.0, low: 20, high: 300, seed: 12, tone: '#5f7360', haze: 0.62, scale: 5 }));
  return w.done();
}
