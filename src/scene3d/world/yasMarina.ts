/**
 * [MC1] Yas Marina: la isla al anochecer. El hotel a caballo de la pista (su cubierta de luces es la del juego), el puerto deportivo lleno,
 * el techo rojo del parque de la isla al norte de la horquilla, el pabellón del sur, la moneda de Aldar en la otra orilla y el desierto.
 */
import * as THREE from 'three';
import { barniz, propia, rgb, yate } from './bigParts';
import { curtain, loft } from './curtain';
import { ridge } from './coast';
import { beside, farCity, farShape, flags, type Spot } from './extras';
import { clearance, type Site } from './sites';
import { barras, dice, grained, noise, ribbon, screen, smooth, Tira, within, Workshop, type P, type Part } from './workshop';

const LAP = 5281, WHITE = rgb('#f3efe6');

/** El parque del techo rojo: una carpa de tres brazos que nace del suelo y sube a 48 m, con su embudo de vidrio en el centro. */
function redRoof(w: Workshop, p: P[]): void {
  const xs = p.map(q => q[0]), ys = p.map(q => q[1]), C = 7, x0 = Math.min(...xs) - 14, y0 = Math.min(...ys) - 14, nx = Math.ceil((Math.max(...xs) + 14 - x0) / C), ny = Math.ceil((Math.max(...ys) + 14 - y0) / C), pos: number[] = [], index: number[] = [], inside: boolean[] = [];
  const edge = (x: number, y: number) => { let m = 1e9; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / l)); m = Math.min(m, Math.hypot(x - a[0] - (b[0] - a[0]) * t, y - a[1] - (b[1] - a[1]) * t)); } return m; };
  const rim = (x: number, y: number): P => { let m = 1e9, o: P = [x, y]; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / l)), q: P = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], d = Math.hypot(x - q[0], y - q[1]); if (d < m) { m = d; o = q; } } return o; };
  // Los puntos de fuera se llevan al borde: el contorno sale limpio, sin dientes. Costillas oscuras cada 24 m y triángulos de luz.
  const col: number[] = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = x0 + i * C, y = y0 + j * C, ok = within(p, x, y), d = edge(x, y), k = Math.hypot(x - 800, y + 215), q = ok ? [x, y] as P : rim(x, y), t = ok ? 1 - 0.32 * smooth(0.86, 1, Math.abs(Math.sin(Math.atan2(y + 215, x - 800) * 15))) : 0.55; inside.push(ok); pos.push(q[0], ok ? 48 * Math.pow(smooth(0, 150, d), 0.72) + 1.2 - 7 * smooth(46, 12, k) : 0, q[1]); col.push(t, t, t); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; if (inside[a] || inside[b] || inside[c] || inside[d]) index.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals(); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  w.add(new THREE.Mesh(g, barniz({ color: '#9c0f19', vertexColors: true, roughness: 0.35, side: THREE.DoubleSide }, w.u, 0.06, 0.32)), 'techo-rojo');
  const O = w.O.en(800, -215, 38, 0); O.torno('vidrio', 0, 0, 0, [[30, 1], [24, 4.4], [9, 0.8], [3, -6]], rgb('#c7dbe2'), 40); O.torno('neon', 0, 0, 0, [[31, 0.9], [30.4, 1.7]], [1, 1, 1], 48); w.sol.add('monumento', p.map(([x, y]) => ({ x, y })), 0, 20);
}

/** El puerto: pantalanes con fila doble de yates, grandes en los muelles del hotel, y las luces de popa. */
function marina(w: Workshop, s: Site): void {
  const seas = s.sc.water.map(q => q.map(o => [o.x, o.y] as P)), wet = (x: number, y: number, r: number) => [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([u, v]) => seas.some(p => within(p, x + u, y + v))), near = clearance(s), O = w.O, g = -0.135, C = Math.cos(g), S = Math.sin(g), sets: Spot[][] = [[], [], []], r = dice(17);
  const at = (u: number, v: number): P => [770 + u * C - v * S, 1470 + u * S + v * C];
  for (let row = -4; row <= 4; row++) for (let i = -17; i <= 17; i++) {
    const [x, y] = at(row * 84, i * 14.5); if (x > 990 || !wet(x, y, 26) || near(x, y) < s.half + 34 || s.ed.ocupado(x, y, 20)) continue;
    O.en(x, y, 0.1, g); O.caja('muelle', -7.4, 7.4, -1.4, 1.4, 0, 0.6, rgb('#9a8f7e')); if (i % 2 === 0) { O.torno('metalc', 0, 0, 0.6, [[0.1, 0], [0.09, 1.0]], WHITE, 6); O.torno('neon', 0, 0, 1.6, [[0.15, 0], [0.15, 0.2]], [1, 1, 1], 6); }
    for (const k of [-1, 1]) { if (r() < 0.24) continue; const big = (row + 6) % 3 === 1, q = big ? 2 : r() < 0.5 ? 0 : 1; if (big && i % 2) continue; const [a, b] = at(row * 84 + k * (big ? 18.5 : 14), i * 14.5); if (!wet(a, b, big ? 15 : 10)) continue; sets[q].push({ x: a, y: b, z: 0.05, r: g + (k > 0 ? 0 : Math.PI), c: ['#b9bcc0', '#8f959c', '#a8a294', '#6f7f92', '#c4c4c0'][Math.floor(r() * 5)] }); }
  }
  const T = new Tira(), kind: [number, number, number, string][] = [[22, 5.6, 9.5, '#eef0f0'], [19, 5.2, 8, '#1d2f45'], [33, 7.4, 13, '#e8eaeb']];
  sets.forEach((l, k) => { if (!l.length) return; const [L, W, H, c] = kind[k], y = yate(L, W, H, false, rgb(c)); w.copies(y.K, barniz({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.35 }, w.u, 0.05, 0.4), l, 'yates'); w.copies(y.V, barniz({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.1 }, w.u, 0.16, 0.9), l, 'yates-cristal'); for (const q of l) { w.sol.box('barco', q.x, q.y, q.r, L, W, 0, H * 0.8); const c1 = Math.cos(q.r), s1 = Math.sin(q.r), P0 = (u: number, v: number): P => [q.x + u * c1 - v * s1, q.y + u * s1 + v * c1]; ribbon(T, [P0(-L * 0.42, -W * 0.44), P0(L * 0.2, -W * 0.44), P0(L * 0.2, W * 0.44), P0(-L * 0.42, W * 0.44)], 1.5, 0.12, 0.12); } });
  if (T.v.length) w.add(new THREE.Mesh(T.geo(), w.light(0.0, 2.4, '#7fd8ff')), 'yates-luz', false);
  // Reflejo cálido de las luces de popa en el agua: una mancha suave detrás de cada barco grande.
  const m = screen(w.u, 'reflejo-popa', 'float d = length(vUs - 0.5) * 2.0; c = vec3(0.35, 0.85, 1.0); a = uNoche * 0.34 * pow(max(0.0, 1.0 - d), 1.8) * (0.8 + 0.2 * sin(t * 1.3 + vPl.x));', { night: 1, transparent: true, additive: true, side: THREE.DoubleSide }); w.copies(new THREE.PlaneGeometry(26, 15).rotateX(-Math.PI / 2), m, sets[2].map(q => ({ ...q, z: 0.16, x: q.x - Math.cos(q.r) * 14, y: q.y - Math.sin(q.r) * 14 })), 'reflejo', false);
}

/** Las dos torres del hotel, bajo la cubierta de luces: plantas de vidrio encendidas con el canto blanco de cada forjado. */
function hotel(w: Workshop): void {
  const T = new Tira(), H = 36.5, F = 3.65; for (const [x, y, h, L, W, key] of [[739, 1420, 1.47, 130, 36, 'a'], [625, 1462, -0.145, 130, 45, 'b']] as [number, number, number, number, number, string][]) {
    const ring = (a: number, o = 0): P => { const c = Math.cos(a), s = Math.sin(a), k = Math.pow(Math.pow(Math.abs(c), 2.5) + Math.pow(Math.abs(s), 2.5), -0.4); return [c * k * (L / 2 - 2.4 + o), s * k * (W / 2 - 2.4 + o)]; }, C = Math.cos(h), S = Math.sin(h), at = (q: P, z: number) => [x + q[0] * C - q[1] * S, z, y + q[0] * S + q[1] * C];
    const m = new THREE.Mesh(loft(H, 2, 64, (_, a) => ring(a)), curtain(w.u, { key: 'hotel-yas', glass: '#5d7f8c', frame: '#e9e6df', floor: F, bay: 3.4, lit: 0.62 })); m.position.set(x, 0, y); m.rotation.y = -h; w.add(m, 'hotel-' + key);
    for (let f = 1; f <= 10; f++) for (let i = 0; i < 64; i++) { const a = i / 64 * 6.28319, b = (i + 1) / 64 * 6.28319, z = f * F, o = f === 10 ? 2.2 : 1.7, n = at(ring((a + b) / 2, 1), 0), N = [n[0] - x, 0, n[2] - y], l = Math.hypot(N[0], N[2]), P0 = ring(a, o), P1 = ring(b, o), Q0 = ring(a, -0.2), Q1 = ring(b, -0.2); T.quad(at(P0, z - 0.45), at(P1, z - 0.45), at(P1, z), at(P0, z), N.map(v => v / l), undefined, WHITE); T.quad(at(Q0, z), at(Q1, z), at(P1, z), at(P0, z), [0, 1, 0], undefined, WHITE); T.quad(at(Q0, z - 0.45), at(Q1, z - 0.45), at(P1, z - 0.45), at(P0, z - 0.45), [0, -1, 0], undefined, WHITE); if (f === 10) T.quad(at([0, 0], z), at([0, 0], z), at(Q1, z), at(Q0, z), [0, 1, 0], undefined, rgb('#8d8a84')); }
    w.sol.box('hotel', x, y, h, L - 14, W - 10, 0, H);
  }
  w.add(new THREE.Mesh(T.geo(), propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }), w.u, 0.7)), 'hotel-forjados');
}

/** Pabellón del sur (Etihad Arena): un tambor ovalado de lamas de bronce que ondulan, encendido por dentro. */
function arena(w: Workshop, x: number, y: number): void {
  const l: [number[], number[], number][] = [], R = (a: number): P => { const c = Math.cos(a), s = Math.sin(a), k = Math.pow(Math.pow(Math.abs(c), 3.2) + Math.pow(Math.abs(s), 3.2), -1 / 3.2); return [c * k * 82, s * k * 72]; }, O = w.O;
  for (let i = 0; i < 180; i++) { const a = i / 180 * 6.28319, p = R(a), h = 21 + 4.5 * Math.sin(a * 3 + 0.6), t = 1.03 + 0.03 * Math.sin(a * 7); l.push([[p[0], 0.4, p[1]], [p[0] * t, h, p[1] * t], 0.3]); } w.bars(l, '#b58a55', 'pabellon-lamas', 1.0, { x, y, z: 0, r: 0.1 });
  const T = new Tira(); for (let i = 0; i < 90; i++) { const a = i / 90 * 6.28319, b = (i + 1) / 90 * 6.28319, p = R(a), q = R(b), k = 0.965; T.quad([p[0] * k, 0, p[1] * k], [q[0] * k, 0, q[1] * k], [q[0] * k, 19, q[1] * k], [p[0] * k, 19, p[1] * k], [Math.cos(a), 0, Math.sin(a)], undefined, rgb('#5a4a38')); for (let j = 0; j < 4; j++) { const f = k * (1 - j / 4), e = k * (1 - (j + 1) / 4), H = (v: number) => 19 + 7 * (1 - v * v); T.quad([p[0] * f, H(f), p[1] * f], [q[0] * f, H(f), q[1] * f], [q[0] * e, H(e), q[1] * e], [p[0] * e, H(e), p[1] * e], [0, 1, 0], undefined, rgb(j % 2 ? '#7f7668' : '#8c8373')); } }
  const m = new THREE.Mesh(T.geo(), w.mats.claro); m.position.set(x, 0, y); m.rotation.y = -0.1; w.add(m, 'pabellon'); void O; w.sol.box('monumento', x, y, 0.1, 160, 140, 0, 24);
}

export function yasMarina(s: Site): Part {
  const w = new Workshop('yas-marina', s.sol, s.u, s.ground);
  w.mats.muelle = propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), s.u, 0.45); w.mats.metalc = propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.3 }), s.u, 0.4); w.mats.neon = w.light(0.7, 2.2, '#fff0cf'); w.mats.claro = propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }), s.u, 0.35); w.mats.hormigon = grained({}, s.u, { grain: 0.4, night: 0.6, reach: 60 });
  const red = s.d.edificios.find(b => b.o === 'way/139010069'); if (red) redRoof(w, red.p);
  marina(w, s); arena(w, 470, 2222); hotel(w);
  // La sede de Aldar: dos casquetes de vidrio que forman una moneda de 121 m, de pie en la otra orilla.
  const r = dice(29), coin: [number, number][] = Array.from({ length: 40 }, (_, i) => [Math.cos(i / 40 * 6.28319) * 60, 58 + Math.sin(i / 40 * 6.28319) * 60]); w.grupo.add(farShape(s.u, { x: -2471, y: 4285, to: [600, 1050], shapes: [coin], tone: '#6f97a6', haze: 0.25, lit: 0.85 }));
  // Torres de Al Raha, frente a la isla, y el paseo con sus luces.
  w.grupo.add(farCity(s.u, { cx: 600, cy: 1050, r: 3900, list: Array.from({ length: 22 }, (_, i) => [1.62 + i * 0.034 + r() * 0.02, 17 + r() * 13, 32 + r() * 62] as [number, number, number]), tone: '#8f8a80', haze: 0.35 }));
  for (const [r1, from, to, seed] of [[7450, 2.55, 3.65, 3], [4000, 1.5, 2.45, 5]]) w.grupo.add(ridge(s.u, { cx: 600, cy: 1050, r: r1, from, to, low: 6, high: 16, seed, tone: '#8a7c62', haze: 0.45, lights: 2.2 }));
  const uae = (g: CanvasRenderingContext2D, W: number, H: number) => { g.fillStyle = '#0f7a3f'; g.fillRect(0, 0, W, H / 3); g.fillStyle = '#f7f5f0'; g.fillRect(0, H / 3, W, H / 3); g.fillStyle = '#14161a'; g.fillRect(0, H * 2 / 3, W, H / 3 + 1); g.fillStyle = '#c8202c'; g.fillRect(0, 0, W / 4, H); };
  flags(w, 'emiratos', [...beside(s, LAP, 10, 330, 22, 19, -1, 1.4, 12), ...beside(s, LAP, 1180, 1330, 20, 14, 1, 1.4, 12), ...beside(s, LAP, 4900, 5200, 22, 16, -1, 1.4, 12)], [3.8, 1.9], 11, uae);
  const list: [number, number, number][] = [[3.06, 30, 172], [3.075, 28, 150], [3.09, 34, 160], [3.045, 26, 140], [3.115, 30, 138], [3.02, 28, 122]]; for (let i = 0; i < 70; i++) { const e = (r() + r() - 1) * 0.34; list.push([3.08 + e, 20 + r() * 22, 22 + r() * 90 * (1 - Math.abs(e) * 2)]); } w.grupo.add(farCity(s.u, { cx: 600, cy: 1050, r: 9000, list, tone: '#9a93a6', haze: 0.55 }));
  void barras; void noise; return w.done();
}
