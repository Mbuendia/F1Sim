/**
 * [MC1] Austin: la torre de 77 m con sus tubos rojos que caen hasta cubrir el escenario del anfiteatro, las lomas de hierba seca con
 * encinas, las campas llenas de camionetas y tiendas, las banderas de barras y estrellas y de Texas, y el centro de la ciudad a 18 km.
 */
import * as THREE from 'three';
import { barniz, propia, rgb } from './bigParts';
import { beside, farCity, flags, massif, parking, scatter, type Spot } from './extras';
import { clearance, type Site } from './sites';
import { dice, grained, lienzo, Tira, within, Workshop, type P, type Part } from './workshop';

type V = [number, number, number]; type Bar = [number[], number[], number];
const RED = '#c5202c', TX = 704, TY = 1234, F = -2.58, LAP = 5513;

/** La torre: dos fustes de celosía, escalera de caracol, el mirador de suelo de cristal y el velo de dieciocho tubos rojos. */
function tower(w: Workshop, s: Site): void {
  const z = s.ground(TX, TY), at = { x: TX, y: TY, z, r: F }, dark: Bar[] = [], red: Bar[] = [], rail: Bar[] = [], H = 70;
  // En el marco de la pieza: x, hacia el escenario; z, a lo ancho.
  for (const [a, b] of [[-3, -3], [3, -3], [3, 3], [-3, 3]]) dark.push([[a, 0, b], [a, H + 4, b], 0.24]);
  for (let h = 0; h < H; h += 5) for (const [a, b, c, d] of [[-3, -3, 3, -3], [3, -3, 3, 3], [3, 3, -3, 3], [-3, 3, -3, -3]]) dark.push([[a, h + 5, b], [c, h + 5, d], 0.12], [[a, h, b], [c, h + 5, d], 0.08], [[c, h, d], [a, h + 5, b], 0.08]);
  const T = new Tira(), N = 420, col = rgb('#7f868c'); for (let i = 0; i < N; i++) { const p = (k: number, r: number, y: number): V => { const a = k / 26 * 6.28319; return [Math.cos(a) * r, y + k * H / N, Math.sin(a) * r]; }; T.quad(p(i, 4.4, 0), p(i + 1, 4.4, 0), p(i + 1, 6.1, 0), p(i, 6.1, 0), [0, 1, 0], undefined, col); T.quad(p(i, 6.1, -0.18), p(i + 1, 6.1, -0.18), p(i + 1, 6.1, 0.1), p(i, 6.1, 0.1), [Math.cos(i / 26 * 6.28), 0, Math.sin(i / 26 * 6.28)], undefined, col); if (i % 2 === 0) rail.push([p(i, 6.05, 0), p(i, 6.05, 1.05), 0.03]); rail.push([p(i, 6.05, 1.05), p(i + 1, 6.05, 1.05), 0.04]); }
  // Mirador: losa, suelo de vidrio en voladizo y baranda.
  const O = w.O.en(TX, TY, z, F); O.caja('acero', -7, 7, -6.5, 6.5, H - 0.7, H, rgb('#5f666c'), true); O.caja('vidrio', -4, 4, 6.5, 9.4, H - 0.25, H, rgb('#87a7b5'), true); for (const [a, b, c, d] of [[-7, 7, 6.42, 6.5], [-7, 7, -6.5, -6.42], [-7, -6.92, -6.5, 6.5], [6.92, 7, -6.5, 6.5], [-4, 4, 9.32, 9.4]]) O.caja('vidrio', a, b, c, d, H, H + 1.3, rgb('#a9c3cd')); O.caja('ascensor', -2.4, 2.4, -2.4, 2.4, 0, H + 3.4, rgb('#39434a'));
  // Los tubos: nacen abiertos en abanico tras el mirador, lo cubren, bajan rectos y se abren hasta el techo del escenario.
  for (let i = 0; i < 18; i++) {
    const k = (i - 8.5) / 8.5, pts: V[] = [[-7.8, H - 7, k * 5.4], [-8.2, H + 1, k * 6.2], [-6.6, H + 5.4, k * 6.6], [-1, H + 7.2, k * 6.9], [5, H + 5.6, k * 6.6], [9.6, H + 0.6, k * 5.6], [10.2, H - 8, k * 4.6], [9.2, H - 24, k * 3.9], [8.6, 38, k * 3.8], [9.4, 30, k * 4.8], [12.8, 23.4, k * 7.6], [20, 19.2, k * 11.4], [31, 17.2, k * 14.6], [44, 16.4, k * 16.6], [56, 16.6, k * 17.6], [66, 18.2 + 1.6 * Math.abs(k), k * 18]];
    const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), q = c.getPoints(54); for (let j = 0; j + 1 < q.length; j++) red.push([q[j].toArray(), q[j + 1].toArray(), 0.17]);
  }
  for (const [x, h, y] of [[22, 18.6, 12.2], [36, 16.8, 15.6], [50, 16.4, 17.2]]) for (const e of [-1, 1]) { dark.push([[x, 0, (y + 2.4) * e], [x, h, y * e], 0.3]); } for (const [x, h, y] of [[22, 18.8, 12.4], [36, 16.9, 15.8], [50, 16.5, 17.4], [64, 18.2, 18.4]]) dark.push([[x, h - 0.35, -y], [x, h - 0.35, y], 0.22]);
  w.bars(dark, '#6a7177', 'torre-celosia', 0.5, at); w.bars(rail, '#9aa1a6', 'torre-baranda', 0.4, at); w.bars(red, RED, 'torre-tubos', 1.25, at); const m = new THREE.Mesh(T.geo(), w.mats.acero); m.position.set(TX, z, TY); m.rotation.y = -F; w.add(m, 'torre-escalera');
  w.sol.box('monumento', TX, TY, F, 18, 14, z, z + 78);
  // Escenario: tarima, telón negro con pantalla y luces.
  const p = (v: number): P => [TX + Math.cos(F) * v, TY + Math.sin(F) * v], sx = p(43); O.en(sx[0], sx[1], z, F); O.caja('telon', -15, 15, -13, 12, 0, 1.7, rgb('#22252a')); O.caja('telon', -16.5, 16.5, -14, -13.2, 0, 14.4, rgb('#17191d')); for (const e of [-1, 1]) O.caja('telon', e * 16.5 - 0.5, e * 16.5 + 0.5, -14, 4, 0, 13.4, rgb('#1d2025')); for (const u of [-11, 0, 11]) O.torno('foco', u, -9, 1.7, [[0.3, 0], [0.3, 0.7]], [1, 1, 1], 8); w.sol.box('escenario', sx[0], sx[1], F, 27, 34, z, z + 16);
  const S = new Tira(); S.quad(O.p(-10, -13.1, 3.4), O.p(10, -13.1, 3.4), O.p(10, -13.1, 12.6), O.p(-10, -13.1, 12.6), O.n(0, 1), [1, 0, 0, 0, 0, 1, 1, 1]); w.add(new THREE.Mesh(S.geo(), new THREE.MeshBasicMaterial({ map: star(1024, 470), side: THREE.DoubleSide })), 'pantalla-escenario', false);
  bowl(w, s, p(58), z);
}
/** Estrella solitaria. */
function star(W: number, H: number): THREE.Texture { return lienzo(W, H, g => { g.fillStyle = '#12224a'; g.fillRect(0, 0, W, H); g.fillStyle = '#a81e2b'; g.fillRect(0, H * 0.82, W, H); five(g, W / 2, H * 0.42, H * 0.33, '#f6f4ee'); }); }
function five(g: CanvasRenderingContext2D, x: number, y: number, r: number, c: string, turn = 0): void { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 10; i++) { const a = turn - Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.382 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); }

/** Las butacas del anfiteatro en abanico y la loma de césped de detrás. */
function bowl(w: Workshop, s: Site, c: P, z: number): void {
  const T = new Tira(), G = new Tira(), n = 40, A = 0.98, at = (a: number, r: number, h: number): V => { const g = F + a; return [c[0] + Math.cos(g) * r, z + h, c[1] + Math.sin(g) * r]; }, free = (a: number, r: number) => { const q = at(a, r, 0); return clearance(s)(q[0], q[2]) > s.half + 14 && !s.ed.ocupado(q[0], q[2], 3); };
  const ok = Array.from({ length: n }, (_, i) => { const a = -A + (i + 0.5) / n * 2 * A; let r = 18; while (r < 88 && free(a, r + 3)) r += 3; return r; });
  for (let i = 0; i < n; i++) { const a = -A + i / n * 2 * A, b = a + 2 * A / n, m = (a + b) / 2;
    for (let k = 0; k < 24; k++) { const r = 14 + k * 1.5, h = 0.2 + k * 0.24; if (r + 1.5 > ok[i] || i % 10 === 5) break; const tone = rgb(['#24407c', '#24407c', '#b0b4b8', '#a5202c'][Math.floor(k / 6) % 4]), dark = tone.map(v => v * 0.45); T.quad(at(a, r, h), at(b, r, h), at(b, r + 0.7, h), at(a, r + 0.7, h), [0, 1, 0], undefined, rgb('#8f9194')); T.quad(at(a, r + 0.7, h), at(b, r + 0.7, h), at(b, r + 0.7, h + 0.45), at(a, r + 0.7, h + 0.45), [-Math.cos(F + m), 0, -Math.sin(F + m)], undefined, dark); T.quad(at(a, r + 0.7, h + 0.45), at(b, r + 0.7, h + 0.45), at(b, r + 1.2, h + 0.45), at(a, r + 1.2, h + 0.45), [0, 1, 0], undefined, tone); T.quad(at(a, r + 1.2, h + 0.45), at(b, r + 1.2, h + 0.45), at(b, r + 1.3, h + 0.95), at(a, r + 1.3, h + 0.95), [-Math.cos(F + m), 0.2, -Math.sin(F + m)], undefined, tone); }
    if (ok[i] > 54) { const r1 = Math.min(82, ok[i]), H = (r: number) => 5.6 + 1.2 * Math.sin((r - 51) / (r1 - 51) * Math.PI * 0.5); for (let k = 0; k < 6; k++) { const r = 51 + (r1 - 51) * k / 6, e = 51 + (r1 - 51) * (k + 1) / 6; G.quad(at(a, r, H(r)), at(b, r, H(r)), at(b, e, H(e)), at(a, e, H(e)), [0, 1, 0]); } G.quad(at(a, r1, H(r1)), at(b, r1, H(r1)), at(b, r1 + 26, -4), at(a, r1 + 26, -4), [Math.cos(F + m) * 0.6, 0.8, Math.sin(F + m) * 0.6]); } }
  if (T.v.length) w.add(new THREE.Mesh(T.geo(), w.mats.acero), 'anfiteatro'); if (G.v.length) w.add(new THREE.Mesh(G.geo(), grained({ color: '#8d8a49', side: THREE.DoubleSide }, w.u, { grain: 0.8, night: 0.3 })), 'anfiteatro-loma');
}

/** Tiendas de campaña y caravanas junto a los coches. */
export function camp(w: Workshop, s: Site, at: Spot[], tones = ['#d9662b', '#2f6fb0', '#e8e4da', '#4f8a46', '#c9a227']): void {
  const r = dice(31), tents: Spot[] = [], vans: Spot[] = []; for (const q of at) { const e = r(); if (e < 0.55) tents.push({ ...q, s: 0.9 + r() * 0.5, c: tones[Math.floor(r() * tones.length)] }); else vans.push(q); }
  const T = new Tira(), rib = 5; for (let i = 0; i < 8; i++) for (let j = 0; j < rib; j++) { const p = (a: number, b: number): V => { const h = Math.sin(b / rib * Math.PI / 2), q = Math.cos(b / rib * Math.PI / 2) * 1.7, g = a / 8 * 6.283; return [Math.cos(g) * q, h * 1.5, Math.sin(g) * q]; }, m = p(i + 0.5, j + 0.5); T.quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), [m[0], m[1] * 1.3, m[2]], undefined, j < 3 && i === 0 ? [0.25, 0.25, 0.28] : [1, 1, 1]); }
  w.copies(T.geo(), propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), w.u, 0.5), tents, 'tiendas');
  const V1 = new Tira(), box = (x0: number, x1: number, y0: number, y1: number, d: number, c: number[]) => { for (const e of [1, -1]) V1.quad([x0, y0, d * e], [x1, y0, d * e], [x1, y1, d * e], [x0, y1, d * e], [0, 0, e], undefined, c); V1.quad([x0, y1, d], [x1, y1, d], [x1, y1, -d], [x0, y1, -d], [0, 1, 0], undefined, c); for (const e of [x0, x1]) V1.quad([e, y0, d], [e, y0, -d], [e, y1, -d], [e, y1, d], [e === x0 ? -1 : 1, 0, 0], undefined, c); };
  box(-4.4, 4.2, 0.55, 3.2, 1.22, rgb('#eceae4')); box(-4.42, 4.22, 1.15, 1.35, 1.235, rgb('#9a3b2c')); box(4.2, 4.7, 0.6, 1.9, 1.15, rgb('#dcd8cf')); for (const x of [-3, -0.4, 2]) box(x, x + 1.3, 1.8, 2.6, 1.24, rgb('#1c2328')); box(-0.9, 0.3, 3.2, 3.5, 0.5, rgb('#cfccc4')); for (const x of [-2.6, 2.6]) box(x - 0.42, x + 0.42, 0, 0.8, 1.12, rgb('#15171a')); for (let i = 0; i < 2; i++) V1.quad([-2.4 + i * 0.01, 2.9, 1.23], [2.2, 2.9, 1.23], [2.2, 2.45, 3.3], [-2.4, 2.45, 3.3], [0, 1, 0.2], undefined, rgb('#b5482f'));
  w.copies(V1.geo(), barniz({ vertexColors: true, roughness: 0.4, side: THREE.DoubleSide }, w.u, 0.07, 0.35), vans, 'caravanas'); for (const q of tents) w.sol.round('tienda', q.x, q.y, 1.6, q.z, q.z + 1.6); for (const q of vans) w.sol.box('caravana', q.x, q.y, q.r, 9, 2.5, q.z, q.z + 3.4);
}

export function austin(s: Site): Part {
  const w = new Workshop('austin', s.sol, s.u, s.ground);
  w.mats.acero = propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2, side: THREE.DoubleSide }), s.u, 0.35); w.mats.telon = propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), s.u, 0.5); w.mats.ascensor = barniz({ vertexColors: true, roughness: 0.15 }, s.u, 0.12, 0.9); w.mats.foco = w.light(0.9, 4, '#fff2da');
  tower(w, s);
  // Banderas: las dos de verdad, en fila sobre la recta y en lo alto de la curva 1; una enorme en la loma.
  const usa = (g: CanvasRenderingContext2D, W: number, H: number) => { for (let i = 0; i < 13; i++) { g.fillStyle = i % 2 ? '#f5f3ee' : '#b22234'; g.fillRect(0, i * H / 13, W, H / 13 + 1); } g.fillStyle = '#2b3a72'; g.fillRect(0, 0, W * 0.4, H * 7 / 13); for (let j = 0; j < 9; j++) for (let i = 0; i < (j % 2 ? 5 : 6); i++) five(g, W * 0.4 * ((i + (j % 2 ? 1 : 0.5)) / 6), H * 7 / 13 * (j + 1) / 10, H * 0.028, '#fff'); };
  const texas = (g: CanvasRenderingContext2D, W: number, H: number) => { g.fillStyle = '#f5f3ee'; g.fillRect(0, 0, W, H); g.fillStyle = '#bf1e2e'; g.fillRect(0, H / 2, W, H / 2); g.fillStyle = '#1f3270'; g.fillRect(0, 0, W / 3, H); five(g, W / 6, H / 2, H * 0.22, '#fff'); };
  const row = [...beside(s, LAP, 60, 560, 22, 34, -1, 1.5, 12), ...beside(s, LAP, 560, 760, 20, 26, -1, 1.5, 12)]; flags(w, 'eeuu', row.filter((_, i) => i % 2 === 0), [3.6, 2.1], 11, usa); flags(w, 'texas', row.filter((_, i) => i % 2 === 1), [3.6, 2.1], 11, texas);
  const hill = [[1085, 1672], [1105, 1650], [1062, 1690]].map(([x, y]) => ({ x, y, z: s.ground(x, y), r: 0.4 })).filter(q => !s.ed.ocupado(q.x, q.y, 2) && !s.covers(q.x, q.y, 1, 0, 40)); flags(w, 'grande', hill.slice(0, 1), [15, 8.6], 38, usa); flags(w, 'grande-texas', hill.slice(1, 2), [15, 8.6], 32, texas);
  // Campas: coches, camionetas, tiendas y caravanas en los prados de fuera.
  const tones = ['#e8e8e6', '#17191c', '#8d9499', '#b01e22', '#1f3f73', '#d9d9d4', '#2b2e33', '#6d6a58', '#efefec'];
  parking(w, s, [{ x: 330, y: 1640, r: 0.26, l: 300, w: 60 }, { x: 640, y: 1770, r: 0.26, l: 280, w: 50 }, { x: 1330, y: 1250, r: -1.2, l: 200, w: 90 }, { x: 1010, y: 560, r: -0.55, l: 260, w: 70 }, { x: 1500, y: 1000, r: 0.1, l: 170, w: 70 }, { x: 860, y: 330, r: -0.6, l: 240, w: 60 }], tones);
  const near = clearance(s), r = dice(53), sites: Spot[] = []; for (const [x0, y0, a, b] of [[1230, 1480, 130, 90], [1090, 330, 150, 70], [1560, 800, 60, 120]]) for (let u = -a; u < a; u += 13) for (let v = -b; v < b; v += 10) { const x = x0 + u + r() * 3, y = y0 + v + r() * 3; if (r() < 0.62 && near(x, y) > s.half + 30 && !s.ed.ocupado(x, y, 5) && !s.covers(x, y, 5, 0, 4) && !s.sc.water.some(q => within(q.map(o => [o.x, o.y] as P), x, y))) sites.push({ x, y, z: s.ground(x, y), r: (r() - 0.5) * 0.4 }); }
  camp(w, s, sites); void scatter;
  const c = { cx: 900, cy: 900, r: 9000 };
  w.grupo.add(massif(s.u, { ...c, shape: [[-3.14, 60], [-2.9, 95], [-2.6, 130], [-2.3, 110], [-2.0, 70], [-1.6, 40], [-1.2, 0]], rough: 26, seed: 6, tone: '#66785a', haze: 0.55 })); w.grupo.add(massif(s.u, { ...c, shape: [[-0.9, 0], [-0.4, 34], [0.3, 26], [1.0, 44], [1.8, 30], [2.6, 48], [3.14, 60]], rough: 18, seed: 2, tone: '#75814f', haze: 0.50 }));
  const list: [number, number, number][] = [[-2.592, 26, 150], [-2.586, 24, 134], [-2.601, 22, 122], [-2.578, 28, 108], [-2.61, 26, 100], [-2.57, 22, 118], [-2.597, 30, 88], [-2.565, 26, 80], [-2.62, 24, 76]], q = dice(3); for (let i = 0; i < 46; i++) { const e = (q() + q() - 1) * 0.085; list.push([-2.59 + e, 18 + q() * 20, 24 + q() * 70 * (1 - Math.abs(e) * 8)]); } w.grupo.add(farCity(s.u, { ...c, r: 8800, list, tone: '#4c5868', haze: 0.40 }));
  return w.done();
}
