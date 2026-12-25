/**
 * [MC1] Lusail: arena llana y una ciudad nueva en el horizonte. La cubierta plegada como papel sobre la grada de 400 m, el pabellón de terrazas de la
 * primera curva, la torre de comunicaciones, y al sur las torres curvas de la plaza, las cimitarras de Katara y el cuenco dorado del estadio.
 */
import * as THREE from 'three';
import { barniz, propia, rgb } from './bigParts';
import { rowOf } from './canopies';
import { ridge } from './coast';
import { beside, farCity, farShape, flags, glassDrum, lanterns, parking, signboards, yard } from './extras';
import { PAVED } from './paved';
import type { Site } from './sites';
import { dice, Tira, Workshop, type Part } from './workshop';

type V = [number, number, number]; type Bar = [number[], number[], number];
const LAP = 5419, WHITE = rgb('#f2eee4'), SAND = rgb('#dcc9a2'), MAROON = rgb('#7a1f3d'), GLASS = rgb('#8a7e6a');
const facet = (a: V, b: V, c: V, up: number): V => { const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize(); if (n.y * up < 0) n.negate(); return [n.x, n.y, n.z]; };

/** La cubierta plegada: triángulos que suben y bajan, con una línea de luz en cada pliegue, y por detrás una celosía de rombos. */
function origami(w: Workshop, s: Site): void {
  const st = s.stands.filter(q => /^tribuna-principal-lusail/.test(q.id)); if (!st.length) return;
  const r = rowOf(s, st), n = 2 * Math.round((r.A1 - r.A0) / 25), l = (r.A1 - r.A0) / n, V0 = -r.W / 2 - 6, V1 = r.W / 2 + 6, VM = 0.8, E = r.H * 0.78 + 5.2, T = new Tira(), U = new Tira(), L = new Tira(), G = new Tira(), M = new Tira(), B: Bar[] = [];
  const at = (i: number, k: 0 | 1 | 2): V => { const a = r.A0 + i * l, odd = i % 2; return k === 0 ? r.p(a, V0 + (odd ? 0 : 2.4), E + (odd ? 4.4 : 0.4)) : k === 1 ? r.p(a, VM, E + (odd ? 1.2 : 5.6)) : r.p(a, V1 - (odd ? 2 : 0), E + (odd ? 5.0 : -1.2)); };
  const strip = (a: V, b: V, d = 0.12) => { const h: V = [0, -0.16, 0], m = new THREE.Vector3(b[0] - a[0], 0, b[2] - a[2]).normalize(), q = [-m.z * d, 0, m.x * d]; L.quad([a[0] - q[0], a[1] + h[1], a[2] - q[2]], [b[0] - q[0], b[1] + h[1], b[2] - q[2]], [b[0] + q[0], b[1] + h[1], b[2] + q[2]], [a[0] + q[0], a[1] + h[1], a[2] + q[2]], [0, -1, 0]); };
  for (let i = 0; i < n; i++) for (const k of [0, 1] as const) {
    const a = at(i, k), b = at(i + 1, k), c = at(i + 1, (k + 1) as 1 | 2), d = at(i, (k + 1) as 1 | 2), swap = (i + k) % 2 === 0, tri: [V, V, V, V][] = swap ? [[a, b, c, WHITE as V], [a, c, d, SAND as V]] : [[a, b, d, SAND as V], [b, c, d, WHITE as V]];
    tri.forEach(([p, q, o, col], j) => { const up = facet(p, q, o, 1), dn = facet(p, q, o, -1), lo = (v: V): V => [v[0], v[1] - 0.35, v[2]], mar = k === 1 && (i * 2 + j) % 5 === 0; T.quad(p, q, o, o, up, undefined, mar ? MAROON : col); U.quad(lo(p), lo(q), lo(o), lo(o), [r.F[0] * 0.55 + dn[0] * 0.5, 0.2, r.F[2] * 0.55 + dn[2] * 0.5], undefined, (mar ? MAROON : col).map(v => v * 0.92)); });
    if (swap) strip(a, c); else strip(b, d); strip(d, c);
    if (k === 0) { const lo = (v: V): V => [v[0], v[1] - 0.95, v[2]]; T.quad(lo(a), lo(b), b, a, r.F, undefined, MAROON); const f = (v: V, y: number): V => [v[0] + r.F[0] * 0.04, v[1] + y, v[2] + r.F[2] * 0.04]; L.quad(f(a, -0.30), f(b, -0.30), f(b, -0.10), f(a, -0.10), r.F); }
    else { const lo = (v: V): V => [v[0], v[1] - 0.8, v[2]]; T.quad(lo(d), lo(c), c, d, r.K, undefined, WHITE); }
  }
  for (let i = 0; i <= n; i += 2) { const a = r.A0 + i * l, f = r.p(a, r.W / 2 + 2.2, -0.4); B.push([f, r.p(a, r.W / 2 + 2.2, E - 5), 0.34]); for (const [e, k] of [[-1, 1], [0, 1], [1, 1], [-1, 2], [1, 2], [0, 0]] as [number, 0 | 1 | 2][]) if (i + e >= 0 && i + e <= n) { const q = at(i + e, k); B.push([r.p(a, r.W / 2 + 2.2, E - 5), [q[0], q[1] - 0.4, q[2]], k === 0 ? 0.2 : 0.15]); } }
  for (const q of st) { const m = r.p(0, 0, 0), u = (q.x - m[0]) * r.S[0] + (q.y - m[2]) * r.S[2], o = r.p(u, (V0 + V1) / 2, 0); w.sol.box('grada', o[0], o[2], q.heading, q.length, V1 - V0, o[1], o[1] + E + 5.8); }
  // La trasera: vestíbulo de cristal encendido y, delante, los rombos blancos.
  const vb = r.W / 2 + 0.9, top = r.H * 0.78 - 1.6, m = Math.round((r.A1 - r.A0) / 5), lm = (r.A1 - r.A0) / m; const q0 = dice(13); T.quad(r.p(r.A0, vb - 0.05, 0), r.p(r.A1, vb - 0.05, 0), r.p(r.A1, vb - 0.05, top), r.p(r.A0, vb - 0.05, top), r.K, undefined, rgb('#5a5a58')); for (let i = 0; i < m * 2; i++) for (let e = 0; e < 3; e++) { const a = r.A0 + i * lm / 2, y0 = 0.1 + e * top / 3, k = q0() < 0.2 ? 0.16 : 0.4 + 0.6 * q0(); G.quad(r.p(a + 0.08, vb, y0), r.p(a + lm / 2 - 0.08, vb, y0), r.p(a + lm / 2 - 0.08, vb, y0 + top / 3 - 0.45), r.p(a + 0.08, vb, y0 + top / 3 - 0.45), r.K, undefined, GLASS.map(v => v * k)); }
  for (const y of [0.2, top / 2, top]) M.quad(r.p(r.A0, vb + 0.5, y - 0.25), r.p(r.A1, vb + 0.5, y - 0.25), r.p(r.A1, vb + 0.5, y + 0.25), r.p(r.A0, vb + 0.5, y + 0.25), r.K, undefined, WHITE);
  for (let i = 0; i < m; i++) { const a = r.A0 + i * lm, c = a + lm; for (const [y0, y1] of [[0, top / 2], [top / 2, top]]) { B.push([r.p(a, vb + 0.55, y0), r.p(c, vb + 0.55, y1), 0.11], [r.p(c, vb + 0.55, y0), r.p(a, vb + 0.55, y1), 0.11]); if ((i * 7 + (y0 ? 3 : 0)) % 4 === 0) { const ym = (y0 + y1) / 2, am = (a + c) / 2, h = (y1 - y0) / 2; M.quad(r.p(a + 0.2, vb + 0.45, ym), r.p(am, vb + 0.45, ym - h + 0.3), r.p(c - 0.2, vb + 0.45, ym), r.p(am, vb + 0.45, ym + h - 0.3), r.K, undefined, i % 3 ? SAND : MAROON); } } }
  w.add(new THREE.Mesh(T.geo(), w.mats.pliegue), 'cubierta'); w.add(new THREE.Mesh(U.geo(), w.mats.panza), 'cubierta-panza'); w.add(new THREE.Mesh(G.geo(), w.mats.vestibulo), 'grada-vestibulo'); w.add(new THREE.Mesh(M.geo(), w.mats.pliegue), 'grada-paneles'); w.add(new THREE.Mesh(L.geo(), w.mats.luz), 'cubierta-luz', false); w.bars(B, '#f0ece2', 'cubierta-acero', 0.42);
}

/** El pabellón de la primera curva: terrazas en óvalo, cada una girada y más corta, con su barandilla de luz y una sombrilla de rombos encima. */
function pavilion(w: Workshop, x: number, y: number): void {
  const O = w.O.en(x, y, 0, 0), B: Bar[] = [], N = 4, F = 4.6, r = dice(37); for (let k = 0; k < N; k++) { const R = 27 - k * 3.6, h = k * F, eu = 1.12, ev = 0.94; O.torno('claro', 0, 0, h, [[R - 2.7, 0], [R - 2.7, F - 0.5]], rgb('#565654') as V, 44, 0, ev, eu); glassDrum(O.m('vidriera'), x, y, R - 2.58, R - 2.58, h + 0.1, h + F - 0.6, 48, r, GLASS, eu, ev); O.torno('claro', 0, 0, h + F, [[R - 3, -0.6], [R, -0.5], [R + 0.1, 0], [R + 0.1, 1.05], [R - 0.1, 1.05], [R - 0.1, 0.05], [2, 0.05]], WHITE as V, 44, 0, ev, eu); O.torno('luz', 0, 0, h + F, [[R + 0.16, -0.42], [R + 0.18, -0.2]], [1, 1, 1], 44, 0, ev, eu); }
  const h = N * F + 0.1, R = 17; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28319, b = (i + 1) / 12 * 6.28319, P = (g: number, q: number, z: number) => [x + Math.cos(g) * q, h + z, y + Math.sin(g) * q]; B.push([P(a, 7, 0), P(a, R, 6.4), 0.13], [P(a, R, 6.4), P(b, R, 6.4), 0.12], [P(a, R, 6.4), P((a + b) / 2, 9, 7.6), 0.09], [P(b, R, 6.4), P((a + b) / 2, 9, 7.6), 0.09], [P((a + b) / 2, 9, 7.6), P((a + b) / 2, 0.4, 8.6), 0.09]); }
  O.torno('claro', 0, 0, h, [[R + 0.3, 6.5], [9, 7.8], [0.1, 8.8]], WHITE as V, 12); O.torno('claro', 0, 0, h, [[R + 0.3, 6.45], [0.1, 6.9]], SAND as V, 12); w.bars(B, '#f0ece2', 'pabellon-acero', 0.4); w.sol.round('edificio', x, y, 27, 0, h + 9);
}
/** La torre de comunicaciones, de celosía, con sus parábolas y sus luces rojas. */
function mast(w: Workshop, x: number, y: number): void {
  const B: Bar[] = [], H = 64, N = 14, R = (t: number) => 2.7 * (1 - 0.72 * t); for (let k = 0; k < N; k++) for (let i = 0; i < 4; i++) { const p = (q: number, j: number) => { const a = q * Math.PI / 2 + 0.785, t = j / N; return [x + Math.cos(a) * R(t), H * t, y + Math.sin(a) * R(t)]; }; B.push([p(i, k), p(i, k + 1), 0.1], [p(i, k), p(i + 1, k + 1), 0.05], [p(i + 1, k), p(i, k + 1), 0.05], [p(i, k + 1), p(i + 1, k + 1), 0.05]); } B.push([[x, H, y], [x, H + 7, y], 0.07]); w.bars(B, '#dedbd2', 'antena', 0.25);
  const O = w.O.en(x, y, 0, 0); for (const [a, z] of [[0.3, 46], [2.2, 50], [4.1, 43], [5.4, 54]]) O.torno('claro', Math.cos(a) * 1.9, Math.sin(a) * 1.9, z, [[0.1, 0], [0.95, 0.2], [0.95, 0.5], [0.1, 0.7]], WHITE as V, 14); for (const z of [H * 0.5, H, H + 7]) O.torno('baliza', 0, 0, z, [[0.32, -0.3], [0.32, 0.3]], [1, 1, 1], 8); w.sol.round('pilar', x, y, 2.8, 0, H);
}

/** El perfil de la ciudad, al sur: lo que está a más de 7 km se acerca y se encoge lo mismo. */
function skyline(s: Site, G: THREE.Group): void {
  const cx = 860, cy = 640, far = (a: number, d: number, shapes: [number, number][][], tone: string, haze: number, lit: number) => { const k = Math.min(1, 7000 / d); G.add(farShape(s.u, { x: cx + Math.cos(a) * d * k, y: cy + Math.sin(a) * d * k, to: [cx, cy], shapes: shapes.map(p => p.map(([u, h]) => [u * k, h * k] as [number, number])), tone, haze, lit })); };
  // Las cuatro torres de la plaza: hojas curvas que se miran de dos en dos.
  const leaf = (u: number, W: number, h: number, e: number): [number, number][] => { const o: [number, number][] = [[u - W / 2, 0], [u + W / 2, 0]]; for (let i = 1; i <= 10; i++) { const t = i / 10; o.push([u + W / 2 * (1 - (e > 0 ? 0.10 : 0.95) * t * t * t), h * (e > 0 ? t : t * 0.86)]); } for (let i = 10; i >= 1; i--) { const t = i / 10; o.push([u - W / 2 * (1 - (e > 0 ? 0.95 : 0.10) * t * t * t), h * (e > 0 ? t * 0.86 : t)]); } return o; };
  far(1.0, 9500, [leaf(-330, 78, 215, 1), leaf(-120, 84, 301, 1), leaf(120, 84, 301, -1), leaf(330, 78, 215, -1)], '#8fa0a8', 0.24, 0.75);
  // Katara: las dos cimitarras cruzadas del escudo.
  const moon: [number, number][] = []; for (let i = 0; i <= 28; i++) { const a = 0.708 - (Math.PI + 1.416) * i / 28; moon.push([Math.cos(a) * 120, 112 + Math.sin(a) * 120]); } for (let i = 1; i < 28; i++) { const a = Math.PI - 0.501 + (Math.PI + 1.002) * i / 28; moon.push([Math.cos(a) * 104, 140 + Math.sin(a) * 104]); } far(0.80, 10900, [moon.map(([u, h]) => [u, Math.max(0, h)])], '#c2b596', 0.24, 0.9);
  far(1.12, 8500, [[[-128, 0], [128, 0], [158, 42], [146, 66], [96, 74], [-96, 74], [-146, 66], [-158, 42]]], '#b08a4e', 0.18, 0.9);
  const r = dice(47), near: [number, number, number][] = [], doha: [number, number, number][] = []; for (let i = 0; i < 64; i++) near.push([0.66 + r() * 0.62, 30 + r() * 30, 26 + r() * r() * 120]); for (let i = 0; i < 60; i++) { const e = (r() + r() - 1) * 0.16; doha.push([1.24 + e, 38 + r() * 26, 90 + r() * 190 * (1 - Math.abs(e) * 4)]); }
  G.add(farCity(s.u, { cx, cy, r: 9300, list: near, tone: '#a89f8c', haze: 0.40 })); G.add(farCity(s.u, { cx, cy, r: 19000, list: doha, tone: '#8d95a0', haze: 0.62 }));
  for (const [from, to, seed, q] of [[1.2, 4.2, 7, 6800], [3.9, 7.0, 11, 7000]]) G.add(ridge(s.u, { cx, cy, r: q, from, to, low: 4, high: 13, seed, tone: '#a8946c', haze: 0.48, lights: 1.6 }));
}

export function lusail(s: Site): Part {
  const w = new Workshop('lusail', s.sol, s.u, s.ground), two = (p: THREE.MeshStandardMaterialParameters, n: number, d = 0) => propia(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...p }), s.u, n, d);
  w.mats.pliegue = two({ roughness: 0.5, metalness: 0.1 }, 0.34); w.mats.panza = two({ roughness: 0.6 }, 0.55, 0.05); w.mats.vestibulo = two({ roughness: 0.15, metalness: 0.2 }, 1.5); w.mats.claro = two({ roughness: 0.6 }, 0.42); w.mats.vidriera = two({ roughness: 0.12, metalness: 0.3 }, 1.4); w.mats.luz = w.light(0.9, 3.6, '#fff0d6'); w.mats.baliza = w.light(0.7, 3.0, '#ff3a2c'); void barniz;
  lanterns(w, 'paddock', [...yard(s, PAVED.lusail[0], 29), ...yard(s, [[700, 1190], [1100, 1190], [1100, 1225], [700, 1225]], 34)]);
  origami(w, s); pavilion(w, 360, 1058); mast(w, 93, 604); skyline(s, w.grupo);
  parking(w, s, [{ x: 640, y: 1290, r: 0, l: 420, w: 110 }, { x: 1180, y: 1270, r: 0, l: 380, w: 110 }, { x: 1560, y: 1190, r: 1.57, l: 160, w: 80 }], ['#f4f4f2', '#f4f4f2', '#f4f4f2', '#17191c', '#d9cdb4', '#8d9499', '#7a1f3d', '#efefec']);
  const flag = (g: CanvasRenderingContext2D, W: number, H: number) => { g.fillStyle = '#7a1f3d'; g.fillRect(0, 0, W, H); g.fillStyle = '#f7f5f0'; g.beginPath(); g.moveTo(0, 0); g.lineTo(W * 0.29, 0); for (let i = 0; i < 9; i++) { g.lineTo(W * 0.38, (i + 0.5) * H / 9); g.lineTo(W * 0.29, (i + 1) * H / 9); } g.lineTo(0, H); g.closePath(); g.fill(); };
  flags(w, 'catar', [...beside(s, LAP, 40, 460, 20, 22, 1, 1.4, 12), ...beside(s, LAP, 900, 1010, 18, 24, 1, 1.4, 12), ...beside(s, LAP, 4960, 5160, 20, 22, 1, 1.4, 12)], [4.6, 1.85], 12, flag);
  signboards(w, s, LAP, [[560, 1, 'لوسيل'], [1700, 1, 'LUSAIL'], [3300, 1, 'قطر'], [4600, 1, 'QATAR']], { size: [6.6, 1.7], low: 2, off: 15, back: '#7a1f3d', ink: '#fdf6e6', trim: '#dcc9a2', font: '700 {}px "Segoe UI", "Noto Sans Arabic", sans-serif' });
  return w.done();
}
