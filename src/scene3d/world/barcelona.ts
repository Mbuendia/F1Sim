/**
 * [MC1] Barcelona-Catalunya: el circuito de Montmeló en su valle. La torre de control, la azotea nueva del paddock, los pinares sobre
 * las lomas rojizas, las naves de los polígonos y las sierras de verdad: Montserrat en dientes de sierra, el Montseny y el Tibidabo.
 */
import * as THREE from 'three';
import { barniz, propia, rgb } from './bigParts';
import { beside, farShape, flags, massif, parking } from './extras';
import type { Site } from './sites';
import { grained, ribbon, Tira, Workshop, type P, type Part } from './workshop';

type V = [number, number, number]; type Bar = [number[], number[], number];
const LAP = 4657, WHITE = rgb('#ebe8e0'), GREY = rgb('#a9a8a3');

/** Torre de control: fuste de hormigón de 40 m con las plantas acristaladas en voladizo y el marcador vertical. */
function controlTower(w: Workshop, s: Site, x: number, y: number): void {
  const F = 2.59, z = s.ground(x, y), O = w.O.en(x, y, z, F), l: Bar[] = [];
  O.caja('hormigon', -3.4, 3.4, -2.6, 2.6, 0, 40, GREY); O.caja('hormigon', -5.2, -3.4, -1.6, 1.6, 0, 36, rgb('#8f8e8a')); for (let h = 4; h < 38; h += 4) O.caja('hormigon', -3.46, 3.46, -2.66, 2.66, h, h + 0.12, rgb('#7f7e7a'));
  for (const [h, r] of [[25, 8.2], [30.4, 9.4]]) { O.torno('hormigon', 0, 0, h, [[3.6, -2.2], [r, 0], [r, 0.5]], WHITE, 28); O.torno('vidrio', 0, 0, h + 0.5, [[r - 0.6, 0], [r - 0.1, 3.4]], rgb('#33505e'), 28); O.torno('hormigon', 0, 0, h + 3.9, [[r + 0.6, 0], [r + 0.6, 0.55], [r - 2, 0.8], [0, 0.8]], WHITE, 28); }
  O.torno('rojo', 0, 0, 34.9, [[9.5, 0], [9.5, 0.7]], rgb('#c23b22'), 28); O.torno('metalc', 0, 0, 40, [[0.5, 0], [0.32, 9], [0.1, 16]], rgb('#d9dcde'), 8); O.torno('neon', 0, 0, 34.0, [[10.1, 0], [10.1, 0.16]], [1, 1, 1], 28);
  for (let i = 0; i < 28; i++) { const a = i / 28 * 6.283; l.push([[Math.cos(a) * 9.9, 35.2, Math.sin(a) * 9.9], [Math.cos(a) * 9.9, 36.3, Math.sin(a) * 9.9], 0.04]); const b = (i + 1) / 28 * 6.283; l.push([[Math.cos(a) * 9.9, 36.3, Math.sin(a) * 9.9], [Math.cos(b) * 9.9, 36.3, Math.sin(b) * 9.9], 0.05]); } w.bars(l, '#d9dcde', 'torre-baranda', 0.4, { x, y, z, r: F });
  const G = new THREE.Group(); O.rotulo('CATALUNYA', 0, 2.72, 8, 6.2, 1.5, '#ffffff', '#c23b22', G, [], 'Arial, sans-serif'); w.add(G, 'torre-rotulo', false); w.sol.round('torre', x, y, 4, z, z + 24); w.sol.round('torre', x, y, 9.6, z + 24, z + 56);
}

/** La azotea del paddock (2024): losa blanca ondulada sobre pilares, con pérgola de lamas y jardineras. */
function rooftop(w: Workshop, s: Site): void {
  const p: P[] = [[888, 450], [904, 442], [927, 486], [937, 490], [928, 509], [910, 501], [914, 493]], T = new Tira(), at = (q: P, y: number): V => [q[0], y + s.ground(q[0], q[1]), q[1]], c: P = [914, 480], H = 9.4;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [(b[1] - a[1]) / l, 0, -(b[0] - a[0]) / l], k = n[0] * ((a[0] + b[0]) / 2 - c[0]) + n[2] * ((a[1] + b[1]) / 2 - c[1]) > 0 ? 1 : -1, N = n.map(v => v * k), out = (q: P, d: number): P => [q[0] + N[0] * d, q[1] + N[2] * d]; T.quad(at(out(a, 1.6), H), at(out(b, 1.6), H), at(out(b, 1.6), H + 0.9), at(out(a, 1.6), H + 0.9), N, undefined, WHITE); T.quad(at(out(a, 1.6), H + 0.9), at(out(b, 1.6), H + 0.9), at(c, H + 0.9), at(c, H + 0.9), [0, 1, 0], undefined, rgb('#c9b594')); T.quad(at(out(a, 1.6), H), at(out(b, 1.6), H), at(c, H), at(c, H), [0, -1, 0], undefined, rgb('#d8d5cc'));
    const w0 = w.O; w0.en(a[0], a[1], s.ground(a[0], a[1]), 0); w0.torno('hormigon', 0, 0, 0, [[0.35, 0], [0.35, H]], WHITE, 10); }
  w.add(new THREE.Mesh(T.geo(), propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }), w.u, 0.5)), 'azotea'); const L = new Tira(); ribbon(L, p, H + 0.2 + s.ground(914, 480), 0.18, 1.7); w.add(new THREE.Mesh(L.geo(), w.light(0.5, 3, '#ffd9a0')), 'azotea-luz', false);
  const O = w.O.en(906, 464, s.ground(906, 464) + H + 0.9, 0.5); for (let i = 0; i < 9; i++) O.caja('madera', -9 + i * 2.2, -8.75 + i * 2.2, -5, 5, 3, 3.2, rgb('#a7794a'), true); for (const u of [-9, 9]) for (const v of [-4.6, 4.6]) O.caja('madera', u - 0.12, u + 0.12, v - 0.12, v + 0.12, 0, 3, rgb('#8d6238')); for (const u of [-6, 0, 6]) O.caja('seto', u - 1.6, u + 1.6, -6.2, -5.4, 0, 0.9, rgb('#5d7a3c')); w.sol.add('azotea', p.map(([x, y]) => ({ x, y })), H, H + 4);
}

export function barcelona(s: Site): Part {
  const w = new Workshop('barcelona', s.sol, s.u, s.ground);
  w.mats.hormigon = grained({}, s.u, { grain: 0.5, night: 0.5, reach: 60 }); w.mats.rojo = propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), s.u, 0.9); w.mats.metalc = propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.3 }), s.u, 0.3); w.mats.neon = w.light(0.7, 3, '#ffe0b0'); w.mats.madera = grained({}, s.u, { grain: 0.8, night: 0.5 }); w.mats.seto = grained({}, s.u, { grain: 1, night: 0.2 });
  controlTower(w, s, 1017, 736); rooftop(w, s);
  const bars = (g: CanvasRenderingContext2D, W: number, H: number) => { g.fillStyle = '#f7c600'; g.fillRect(0, 0, W, H); g.fillStyle = '#d3202b'; for (let i = 0; i < 4; i++) g.fillRect(0, H * (1 + 2 * i) / 9, W, H / 9); }, spain = (g: CanvasRenderingContext2D, W: number, H: number) => { g.fillStyle = '#b8172a'; g.fillRect(0, 0, W, H); g.fillStyle = '#f6bf1a'; g.fillRect(0, H / 4, W, H / 2); }, eu = (g: CanvasRenderingContext2D, W: number, H: number) => { g.fillStyle = '#1f3f94'; g.fillRect(0, 0, W, H); g.fillStyle = '#f8cf1c'; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; g.beginPath(); g.arc(W / 2 + Math.cos(a) * H * 0.32, H / 2 + Math.sin(a) * H * 0.32, H * 0.045, 0, 7); g.fill(); } };
  const row = [...beside(s, LAP, 20, 700, 24, 30, -1, 1.4, 11), ...beside(s, LAP, 800, 1000, 22, 26, -1, 1.4, 11), ...beside(s, LAP, 3650, 4000, 24, 26, -1, 1.4, 11)]; flags(w, 'senyera', row.filter((_, i) => i % 3 === 0), [3.4, 2.2], 10.5, bars); flags(w, 'espana', row.filter((_, i) => i % 3 === 1), [3.4, 2.2], 10.5, spain); flags(w, 'europa', row.filter((_, i) => i % 3 === 2), [3.4, 2.2], 10.5, eu);
  parking(w, s, [{ x: 1130, y: 860, r: 2.13, l: 210, w: 46 }, { x: 1210, y: 640, r: 2.13, l: 220, w: 50 }, { x: 980, y: 1160, r: 2.13, l: 180, w: 60 }, { x: 330, y: 520, r: 0.4, l: 170, w: 70 }, { x: 160, y: 760, r: 2.1, l: 190, w: 60 }, { x: 620, y: 190, r: -0.35, l: 190, w: 56 }, { x: 1300, y: 400, r: 1.3, l: 170, w: 60 }], ['#e8e8e6', '#17191c', '#8d9499', '#b01e22', '#1f3f73', '#d9d9d4', '#2b2e33', '#c23b22', '#6d7278']);
  // Montserrat: un muro de agujas de roca; Montseny al nordeste, La Mola y Collserola con su torre de comunicaciones.
  const c = { cx: 700, cy: 780, r: 9000 };
  const saw = massif(s.u, { ...c, shape: [[-3.42, 0], [-3.32, 70], [-3.23, 95], [-3.185, 150], [-3.165, 215], [-3.14, 246], [-3.115, 262], [-3.09, 268], [-3.06, 285], [-3.035, 270], [-3.005, 235], [-2.985, 150], [-2.95, 120], [-2.86, 240], [-2.80, 330], [-2.772, 410], [-2.745, 385], [-2.70, 250], [-2.62, 190], [-2.5, 130], [-2.35, 90], [-2.15, 0]], rough: 16, jag: 78, seed: 3, tone: '#6b7480', haze: 0.30 }); saw.scale.y = 1.45; w.grupo.add(saw);
  w.grupo.add(massif(s.u, { ...c, shape: [[-1.95, 0], [-1.7, 90], [-1.5, 200], [-1.32, 330], [-1.16, 420], [-1.04, 515], [-0.98, 530], [-0.93, 480], [-0.86, 505], [-0.78, 400], [-0.62, 260], [-0.42, 170], [-0.2, 110], [0.1, 0]], rough: 70, seed: 8, tone: '#4d6654', haze: 0.33 }));
  w.grupo.add(massif(s.u, { ...c, shape: [[0.5, 0], [0.8, 130], [1.1, 170], [1.4, 120], [1.75, 100], [1.98, 140], [2.12, 178], [2.19, 188], [2.27, 166], [2.45, 120], [2.62, 0]], rough: 40, seed: 12, tone: '#5a7052', haze: 0.47, lights: 1.2 }));
  w.grupo.add(farShape(s.u, { x: 700 + Math.cos(2.225) * 7450, y: 780 + Math.sin(2.225) * 7450, to: [700, 780], tone: '#7f8894', haze: 0.35, shapes: [[[-1.6, 130], [1.6, 130], [1.6, 238], [-1.6, 238]], [[-7, 168], [7, 168], [7, 194], [-7, 194]]] })); void barniz;
  return w.done();
}
