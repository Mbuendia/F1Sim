/**
 * [MC1] Silverstone: la llanura inglesa sobre un aeródromo de guerra. El ala con su aleta (su cubierta va con los boxes), el hotel que
 * mira a la recta, el club de pilotos con su carpa, el pueblo de piedra y ladrillo, las pistas de avión viejas y los campos con setos.
 */
import * as THREE from 'three';
import { camp } from './austin';
import { barniz, propia, rgb } from './bigParts';
import { bales, church, fields, strips } from './countryside';
import { beside, flags, massif, parking, signboards, type Spot } from './extras';
import { clearance, type Site } from './sites';
import { dice, grained, Tira, Workshop, type Part } from './workshop';

type V = [number, number, number];
const LAP = 5891;

/** El hotel de la recta: seis plantas con su rejilla de ventanas, bajos oscuros y una terraza corrida arriba que mira a la pista. */
function hotel(w: Workshop, s: Site, x: number, y: number, r: number, L: number, D: number): void {
  const z = s.ground(x, y), O = w.O.en(x, y, z, r), U = L / 2, V0 = D / 2, F = 3.3, n = Math.round(L / 3.4), step = L / n, pale = rgb('#d9dcdc'), dark = rgb('#30363c'), frame = rgb('#8f979c'), glass = rgb('#3c4d58');
  O.caja('metal', -U, U, -V0, V0, 0, 4.2, dark); O.caja('metal', -U, U, -V0, V0, 4.2, 4.2 + F * 4, pale); O.caja('metal', -U + 2, U - 2, -V0 + 1, V0 - 4.5, 4.2 + F * 4, 4.2 + F * 5, dark); O.caja('metal', -U + 1, U - 1, -V0, V0 - 2.2, 4.2 + F * 5, 4.8 + F * 5, pale);
  for (const e of [1, -1]) for (let i = 0; i < n; i++) { const u = -U + (i + 0.5) * step, v = (a: number, b: number): [number, number] => (e > 0 ? [V0 + a, V0 + b] : [-V0 - b, -V0 - a]); O.caja('cristal', u - step * 0.44, u + step * 0.44, ...v(0, 0.04), 0.5, 3.7, glass);
    for (let f = 0; f < 4; f++) { const y0 = 4.2 + f * F, tone = (i * 5 + f * 3) % 7 < 2 ? frame : pale; O.caja('cristal', u - 1.0, u + 1.0, ...v(0, 0.05), y0 + 0.55, y0 + 2.75, glass); O.caja('metal', u + 1.0, u + step - 1.0, ...v(0, 0.12), y0 + 0.3, y0 + 3.0, tone); } }
  for (let f = 1; f < 5; f++) for (const e of [1, -1]) O.caja('metal', -U - 0.1, U + 0.1, e > 0 ? V0 : -V0 - 0.22, e > 0 ? V0 + 0.22 : -V0, 4.0 + f * F - 0.12, 4.0 + f * F + 0.1, frame);
  O.caja('cristal', -U + 0.3, U - 0.3, V0 - 0.35, V0 - 0.28, 4.2 + F * 4, 5.35 + F * 4, rgb('#8fa3ac')); for (let i = 0; i < n; i++) { const u = -U + (i + 0.5) * step; O.caja('cristal', u - step * 0.42, u + step * 0.42, V0 - 4.5, V0 - 4.42, 4.6 + F * 4, 3.9 + F * 5, glass); if (i % 4 === 1) O.caja('luz', u - 0.8, u + 0.8, V0 - 3.6, V0 - 3.4, 4.0 + F * 5, 4.1 + F * 5, rgb('#ffffff')); }
  O.solido(w.sol, 'edificio', -U, U, -V0, V0, 0, 5 + F * 5);
}

/** El club de pilotos: tres plantas de cristal con terrazas y encima una carpa blanca de picos, con la bandera. */
function club(w: Workshop, s: Site, x: number, y: number, r: number, L: number, D: number): void {
  const z = s.ground(x, y), O = w.O.en(x, y, z, r), U = L / 2, V0 = D / 2, white = rgb('#f1f2ef'), glass = rgb('#4d606b');
  for (let f = 0; f < 3; f++) { const y0 = f * 3.5, k = f * 0.8; O.caja('cristal', -U + 0.6 + k, U - 0.6 - k, -V0 + 0.5, V0 - 1.4 - k, y0, y0 + 3.1, glass); O.caja('metal', -U + k * 0.6, U - k * 0.6, -V0, V0 - k, y0 + 3.1, y0 + 3.5, white); for (let i = 0; i <= 12; i++) { const u = -U + 0.8 + k + i * (L - 1.6 - 2 * k) / 12; O.caja('metal', u - 0.06, u + 0.06, V0 - 1.45 - k, V0 - 1.3 - k, y0, y0 + 3.1, white); } if (f) O.caja('cristal', -U + k, U - k, V0 - k + 0.75, V0 - k + 0.8, y0, y0 + 1.05, rgb('#a9bcc4')); }
  const T = new Tira(), n = 5, Q = 10, bay = (L + 3) / n, H = 10.9; // La carpa: un pico por vano, con el borde en ondas.
  for (let i = 0; i < n; i++) { const c = -U - 1.5 + (i + 0.5) * bay; const p = (a: number, t: number) => { const g = a / Q * 6.2832, sq = 1 / Math.max(Math.abs(Math.cos(g)), Math.abs(Math.sin(g))), e = 1 - t, low = 0.9 * Math.pow(Math.abs(Math.cos(2 * g)), 2); return O.p(c + Math.cos(g) * sq * bay / 2 * e, Math.sin(g) * sq * (V0 + 1.4) * e, H + low * e * e + 4.4 * Math.pow(t, 1.9)); };
    for (let a = 0; a < Q; a++) for (let k = 0; k < 6; k++) { const m = (a + 0.5) / Q * 6.2832, N = O.n(Math.cos(m) * 0.5, Math.sin(m) * 0.5, 0.85); T.quad(p(a, k / 6), p(a + 1, k / 6), p(a + 1, (k + 1) / 6), p(a, (k + 1) / 6), N, undefined, white); } }
  w.add(new THREE.Mesh(T.geo(), w.mats.lona), 'club-carpa'); O.solido(w.sol, 'edificio', -U, U, -V0, V0, 0, 15);
}

export function silverstone(s: Site): Part {
  const w = new Workshop('silverstone', s.sol, s.u, s.ground);
  w.mats.cristal = barniz({ vertexColors: true, roughness: 0.12, side: THREE.DoubleSide }, s.u, 0.1, 0.8); w.mats.luz = w.light(0.8, 3.6, '#ffe9c8'); w.mats.lona = propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide }), s.u, 0.7); w.mats.teja = grained({ side: THREE.DoubleSide }, s.u, { grain: 1, night: 0.2 }); w.mats.cobre = grained({ side: THREE.DoubleSide }, s.u, { grain: 0.5, night: 0.2 });
  hotel(w, s, 306, 1243, 0.67, 122, 19); club(w, s, 558, 322, 0.75 - Math.PI / 2, 37, 16);
  church(w, s, { x: 60, y: -640, r: -1.35, l: 24, w: 10, eave: 6.4, ridge: 12.4, tower: 13, wall: '#b9a27c', roof: '#7d5a45', top: '#5b5f63', cap: 'aguja', stone: true, side: -1 });
  // Campos con setos: trigo, prado y rastrojo, y sus balas.
  const free = fields(w, s, strips(47, [-230, -230, 1670, 2340], -0.52, [210, 120], 10, r => (r < 0.40 ? 'trigo' : r < 0.78 ? 'prado' : null)), 80);
  bales(w, free.filter((q, i) => q.crop === 'trigo' && i % 7 === 0).slice(0, 130), ['#d8bf74', '#c9ae62', '#17191c']);
  // Campings y aparcamientos en los prados: medio millón de personas en el fin de semana.
  const near = clearance(s), r = dice(67), at: Spot[] = []; for (const [x0, y0, a, b] of [[1330, 1560, 110, 90], [250, 1900, 120, 90], [60, 760, 70, 120], [1400, 420, 60, 110]]) for (let u = -a; u < a; u += 11) for (let v = -b; v < b; v += 9) { const x = x0 + u + r() * 3, y = y0 + v + r() * 3; if (r() < 0.72 && near(x, y) > s.half + 45 && !s.ed.ocupado(x, y, 5) && !s.covers(x, y, 5, 0, 4) && !s.sc.water.some(q => q.some(o => Math.hypot(o.x - x, o.y - y) < 14))) at.push({ x, y, z: s.ground(x, y), r: (r() - 0.5) * 0.5 }); }
  camp(w, s, at, ['#2f5f96', '#c8432e', '#4a7a4a', '#e2ded2', '#d9862b', '#5a6f86']);
  parking(w, s, [{ x: 820, y: 60, r: 0.02, l: 330, w: 80 }, { x: 1290, y: 620, r: 1.4, l: 200, w: 80 }, { x: 980, y: 1700, r: -0.95, l: 260, w: 90 }, { x: 130, y: 1180, r: 0.9, l: 200, w: 80 }], ['#e8e8e6', '#17191c', '#8d9499', '#b01e22', '#1f3f73', '#d9d9d4', '#2b2e33', '#4a5a4a', '#efefec']);
  const jack = (g: CanvasRenderingContext2D, W: number, H: number) => { const line = (c: string, l: number, d: boolean) => { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); if (d) { g.moveTo(0, 0); g.lineTo(W, H); g.moveTo(W, 0); g.lineTo(0, H); } else { g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.moveTo(0, H / 2); g.lineTo(W, H / 2); } g.stroke(); }; g.fillStyle = '#1b2f6b'; g.fillRect(0, 0, W, H); line('#f4f3ef', H * 0.2, true); line('#c8142e', H * 0.07, true); line('#f4f3ef', H * 0.33, false); line('#c8142e', H * 0.2, false); };
  const row = [...beside(s, LAP, 60, 260, 20, 17, 1, 1.4, 11), ...beside(s, LAP, 3140, 3340, 20, 20, 1, 1.4, 11), ...beside(s, LAP, 4300, 4620, 32, 22, 1, 1.4, 11), ...beside(s, LAP, 5560, 5700, 16, 18, 1, 1.4, 11)];
  flags(w, 'union', row.filter((_, i) => i % 2 === 0), [3.8, 2.0], 10.5, jack); flags(w, 'inglaterra', row.filter((_, i) => i % 2 === 1), [3.6, 2.1], 10.5, (g, W, H) => { g.fillStyle = '#f5f4f0'; g.fillRect(0, 0, W, H); g.fillStyle = '#c8142e'; g.fillRect(W * 0.43, 0, W * 0.14, H); g.fillRect(0, H * 0.39, W, H * 0.22); });
  signboards(w, s, LAP, [[430, -1, 'ABBEY'], [1000, 1, 'VILLAGE'], [2120, -1, 'BROOKLANDS'], [2340, 1, 'LUFFIELD'], [3050, 1, 'COPSE'], [3600, -1, 'MAGGOTTS'], [3800, 1, 'BECKETTS'], [4140, 1, 'CHAPEL'], [4980, 1, 'STOWE'], [5640, 1, 'CLUB']], { size: [6.4, 1.3], low: 1.9, off: 12, back: '#1f2f5c', ink: '#f4f4f0' });
  // Tierra llana: solo una loma con bosque, baja, en el horizonte.
  const c = { cx: 720, cy: 1050 };
  w.grupo.add(massif(s.u, { ...c, r: 8600, shape: [[-3.15, 95], [-2.5, 120], [-1.9, 80], [-1.2, 110], [-0.5, 130], [0.2, 90], [0.9, 105], [1.6, 85], [2.3, 115], [3.15, 95]], rough: 14, broad: 2.4, seed: 6, tone: '#73867c', haze: 0.55 })); w.grupo.add(massif(s.u, { ...c, r: 4300, shape: [[-3.15, 30], [-2.6, 42], [-2.0, 26], [-1.3, 38], [-0.6, 46], [0.1, 32], [0.8, 40], [1.5, 28], [2.2, 44], [3.15, 30]], rough: 13, broad: 1, seed: 2, tone: '#4a6340', haze: 0.30 }));
  return w.done();
}
