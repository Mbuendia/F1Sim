/**
 * [MC1] Interlagos: el autódromo en su hoya, con São Paulo encima. La torre de control que se abre hacia arriba, las carpas blancas en la
 * azotea de los boxes, la grada cubierta de la recta, los grandes depósitos de agua pintados y los barrios de ladrillo por las lomas.
 */
import * as THREE from 'three';
import { barniz, propia, rgb } from './bigParts';
import { canopy } from './canopies';
import { beside, farCity, flags, massif, signboards, type Spot } from './extras';
import type { Site } from './sites';
import { dice, grained, lienzo, Tira, Workshop, type Part } from './workshop';

type V = [number, number, number];
const LAP = 4309, WHITE = rgb('#f0efea'), GREEN = '#0a8a3f', YELLOW = '#f2c230';

/** La torre de control: seis plantas que crecen hacia arriba, con sus bandas de cristal oscuro y el remate verde y amarillo. */
function tower(w: Workshop, s: Site, x: number, y: number, r: number): void {
  const z = s.ground(x, y), O = w.O.en(x, y, z, r), dark = rgb('#25323a'); O.caja('losa', -5.4, 5.4, -4.4, 4.4, -2, 4.2, WHITE); O.caja('cristal', -4.4, 4.4, 4.4, 4.46, 0.2, 3.4, dark);
  for (let f = 0; f < 6; f++) { const e = 0.42 * f, y0 = 4.2 + f * 3.4, u = 5.6 + e, v = 4.6 + e; O.caja('losa', -u - 0.5, u + 0.5, -v - 0.5, v + 0.5, y0, y0 + 0.85, WHITE, true); O.caja('cristal', -u, u, -v, v, y0 + 0.85, y0 + 3.4, dark); for (let k = -3; k <= 3; k++) { const a = k * u / 3; for (const q of [-1, 1]) O.caja('acero', a - 0.07, a + 0.07, q * v - 0.06, q * v + 0.06, y0 + 0.85, y0 + 3.4, WHITE); } }
  const u = 8.4, v = 7.4, H = 24.6; O.caja('losa', -u, u, -v, v, H, H + 0.9, WHITE, true); O.caja('acero', -u - 0.03, u + 0.03, -v - 0.03, v + 0.03, H + 0.3, H + 0.46, rgb(YELLOW)); O.caja('acero', -u - 0.03, u + 0.03, -v - 0.03, v + 0.03, H + 0.46, H + 0.62, rgb(GREEN)); O.caja('losa', -3, 3, -2.4, 2.4, H + 0.9, H + 3.4, WHITE); O.torno('acero', 1.8, 0, H + 3.4, [[0.14, 0], [0.05, 8]], rgb('#cfd4d6'), 8);
  w.sol.box('torre', x, y, r - Math.PI / 2, 17, 15, z, z + 28);
}

/** Las carpas de lona blanca de la azotea: pirámides de lados curvos sobre cuatro postes. */
function tents(w: Workshop, s: Site, roof: number): void {
  const pb = (s.sc as unknown as { pitBuilding?: { points: { x: number; y: number }[] } }).pitBuilding; if (!pb) return;
  const T = new Tira(), S = 4.6, H = 3.4, n = 8, at = (q: number, t: number, h: number): V => { const a = q * Math.PI / 2 + Math.PI / 4, b = a + Math.PI / 2, k = (1 - h) ** 1.7, A = [Math.cos(a) * S * 1.414, Math.sin(a) * S * 1.414], B = [Math.cos(b) * S * 1.414, Math.sin(b) * S * 1.414]; return [(A[0] + (B[0] - A[0]) * t) * k, 2.3 + H * h - 0.35 * Math.sin(t * Math.PI) * (1 - h) ** 2, (A[1] + (B[1] - A[1]) * t) * k]; };
  for (let q = 0; q < 4; q++) { const m = q * Math.PI / 2 + Math.PI / 2; for (let i = 0; i < 4; i++) for (let j = 0; j < n; j++) T.quad(at(q, i / 4, j / n), at(q, (i + 1) / 4, j / n), at(q, (i + 1) / 4, (j + 1) / n), at(q, i / 4, (j + 1) / n), [Math.cos(m) * 0.6, 0.8, Math.sin(m) * 0.6], undefined, [1, 1, 1]); const a = q * Math.PI / 2 + Math.PI / 4, X = Math.cos(a) * S * 1.4, Z = Math.sin(a) * S * 1.4; for (const [g, k] of [[0.06, 0], [0, 0.06]]) T.quad([X - g, 0, Z - k], [X + g, 0, Z + k], [X + g, 2.3, Z + k], [X - g, 2.3, Z - k], [k ? 1 : 0, 0, g ? 1 : 0], undefined, [0.75, 0.77, 0.78]); }
  const list: Spot[] = [], p = pb.points; let d = 6; for (let i = 0; i + 1 < p.length; i++) { const a = p[i], b = p[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y); while (d < l) { if (a.x > 352) break; const k = d / l, x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k; list.push({ x, y, z: s.ground(x, y) + roof, r: Math.atan2(b.y - a.y, b.x - a.x) }); d += 11.5; } d -= l; }
  w.copies(T.geo(), propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), w.u, 0.9), list, 'carpas'); for (const q of list) w.sol.box('carpa', q.x, q.y, q.r, 9.2, 9.2, q.z, q.z + 6);
}

/** Los depósitos de agua del alto, con un mural de triángulos de colores en el muro que da a la pista. */
function tanks(w: Workshop, s: Site): void {
  const mural = lienzo(2048, 192, g => { const r = dice(77), c = ['#0a8a3f', '#f2c230', '#1f3f8a', '#e2572b', '#f4f0e6', '#2aa7a0', '#d02f56', '#7a3f98'], N = 32, W = 2048 / N, H = 96; g.fillStyle = '#e8e4d8'; g.fillRect(0, 0, 2048, 192); for (let i = 0; i < N; i++) for (let j = 0; j < 2; j++) for (const e of [0, 1]) { g.fillStyle = c[Math.floor(r() * c.length)]; const x = i * W, y = j * H, k = (i + j) % 2; g.beginPath(); if (k) { g.moveTo(x, y); g.lineTo(x + W, e ? y + H : y); g.lineTo(e ? x : x + W, y + H); } else { g.moveTo(x + W, y); g.lineTo(e ? x : x + W, e ? y : y + H); g.lineTo(x, y + H); } g.closePath(); g.fill(); } });
  const M = propia(new THREE.MeshStandardMaterial({ map: mural, roughness: 0.85 }), w.u, 0.5); for (const [x, y, R] of [[183, 236, 17], [192, 128, 24], [144, 144, 23], [185, 188, 24], [174, 270, 16]]) { const z = Math.min(s.ground(x + R, y), s.ground(x - R, y), s.ground(x, y + R), s.ground(x, y - R)) - 0.3, top = s.ground(x, y) + 8.6 - z, O = w.O.en(x, y, z, 0), m = new THREE.Mesh(new THREE.CylinderGeometry(R, R, top, 56, 1, true), M); m.position.set(x, z + top / 2, y); m.rotation.y = 1.3; w.add(m, 'deposito-mural'); O.torno('losa', 0, 0, top - 0.1, [[R + 0.35, 0], [R + 0.35, 0.55], [R * 0.6, 1.5], [0, 1.9]], [rgb('#d8d5cb'), rgb('#cfccc2'), rgb('#c6c3b9')], 56); w.sol.round('deposito', x, y, R, z, z + top + 2); }
}

export function interlagos(s: Site): Part {
  const w = new Workshop('interlagos', s.sol, s.u, s.ground);
  w.mats.acero = propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25, side: THREE.DoubleSide }), s.u, 0.5); w.mats.losa = grained({}, s.u, { grain: 0.5, night: 0.5 }); w.mats.cristal = barniz({ vertexColors: true, roughness: 0.12, side: THREE.DoubleSide }, s.u, 0.12, 0.8); w.mats.luz = w.light(0.8, 3.6, '#ffe9c8');
  const pts = s.axis as { x: number; y: number }[], i = Math.round(8 / LAP * pts.length), a = pts[i - 3 < 0 ? i - 3 + pts.length : i - 3], b = pts[i + 3], l = Math.hypot(b.x - a.x, b.y - a.y), t = [(b.x - a.x) / l, (b.y - a.y) / l], F = s.pit.fastLane.reduce((m, q) => (Math.hypot(q.x - pts[i].x, q.y - pts[i].y) < Math.hypot(m.x - pts[i].x, m.y - pts[i].y) ? q : m)), side = Math.sign((F.x - pts[i].x) * -t[1] + (F.y - pts[i].y) * t[0]), n = [-t[1] * side, t[0] * side], off = Math.hypot(F.x - pts[i].x, F.y - pts[i].y) + 38;
  tower(w, s, pts[i].x + n[0] * off, pts[i].y + n[1] * off, Math.atan2(-n[1], -n[0])); tents(w, s, s.ficha.pit.heightM); tanks(w, s);
  // La grada cubierta, frente a los boxes: techo colgado de cerchas de acero a la vista.
  const row = s.stands.filter(q => Math.hypot(q.x - 238, q.y - 905) < 62); if (row.length) canopy(w, s, 'grada-cubierta', row, { front: row[0].height + 6.2, back: row[0].height + 4.4, ahead: 1.6, behind: 3.2, bay: 9, above: true, sheet: '#e9eae6', under: '#c5cac9', steel: '#f0f0ec', fascia: '#0a8a3f', stripes: ['#f2c230', '#f2c230'] });
  signboards(w, s, LAP, [[250, -1, 'S DO SENNA'], [590, 1, 'CURVA DO SOL'], [760, 1, 'RETA OPOSTA'], [1240, 1, 'DESCIDA DO LAGO'], [1830, -1, 'FERRADURA'], [2230, 1, 'PINHEIRINHO'], [2480, -1, 'BICO DE PATO'], [2840, 1, 'MERGULHO'], [3230, 1, 'JUNÇÃO']], { size: [7.4, 1.35], low: 2.1, off: 12, back: GREEN, ink: '#fdf6dc', trim: YELLOW });
  const brazil = (g: CanvasRenderingContext2D, W: number, H: number) => { g.fillStyle = '#0b9444'; g.fillRect(0, 0, W, H); g.fillStyle = '#fdd116'; g.beginPath(); g.moveTo(W * 0.085, H / 2); g.lineTo(W / 2, H * 0.12); g.lineTo(W * 0.915, H / 2); g.lineTo(W / 2, H * 0.88); g.fill(); g.fillStyle = '#1b2f7e'; g.beginPath(); g.arc(W / 2, H / 2, H * 0.25, 0, 7); g.fill(); g.save(); g.clip(); g.strokeStyle = '#f7f6f1'; g.lineWidth = H * 0.05; g.beginPath(); g.arc(W * 0.42, H * 0.95, H * 0.46, 0, 7); g.stroke(); g.restore(); }, state = (g: CanvasRenderingContext2D, W: number, H: number) => { for (let k = 0; k < 13; k++) { g.fillStyle = k % 2 ? '#f5f3ee' : '#1a1a1c'; g.fillRect(0, k * H / 13, W, H / 13 + 1); } g.fillStyle = '#c8202c'; g.fillRect(0, 0, W * 0.36, H * 5 / 13); g.fillStyle = '#f5f3ee'; g.beginPath(); g.arc(W * 0.18, H * 2.5 / 13, H * 0.13, 0, 7); g.fill(); }, crew = (g: CanvasRenderingContext2D, W: number, H: number) => { for (const [k, c] of [[0, '#0a8a3f'], [1, '#f2c230'], [2, '#1f3f8a']] as [number, string][]) { g.fillStyle = c; g.fillRect(0, k * H / 3, W, H / 3 + 1); } };
  const pole = [...beside(s, LAP, 180, 420, 20, 22, 1, 1.4, 11), ...beside(s, LAP, 600, 860, 22, 20, 1, 1.4, 11), ...beside(s, LAP, 3560, 3860, 24, 18, 1, 1.4, 11)]; flags(w, 'brasil', pole.filter((_, k) => k % 3 !== 1), [3.4, 2.4], 10.5, brazil); flags(w, 'sao-paulo', pole.filter((_, k) => k % 6 === 1), [3.4, 2.27], 10.5, state); flags(w, 'verdeamarela', pole.filter((_, k) => k % 6 === 4), [3.4, 2.27], 10.5, crew);
  // São Paulo hasta donde alcanza la vista: torres al norte y al nordeste, y la sierra de Cantareira detrás con el pico del Jaraguá.
  const c = { cx: 550, cy: 750 }, az = (g: number) => (g - 90) * Math.PI / 180, q = dice(29), city: [number, number, number][] = []; for (let k = 0; k < 230; k++) { const g = -62 + q() * 150, h = 40 + q() * q() * 90 + 40 * Math.exp(-(((g - 14) / 16) ** 2)); city.push([az(g), 24 + q() * 30, 60 + h * 1.1]); } w.grupo.add(farCity(s.u, { ...c, r: 6600, list: city, tone: '#4a6078', haze: 0.34, mist: 34 }));
  w.grupo.add(massif(s.u, { ...c, r: 32000, shape: ([[-60, 0], [-48, 260], [-38, 330], [-33, 620], [-31, 700], [-28, 420], [-14, 480], [2, 560], [16, 620], [30, 520], [46, 380], [64, 0]] as [number, number][]).map(([g, h]) => [az(g), h]), rough: 120, broad: 1.6, seed: 5, tone: '#46607a', haze: 0.40 }));
  return w.done();
}
