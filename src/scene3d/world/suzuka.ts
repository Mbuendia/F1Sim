/**
 * [MC1] Suzuka: el circuito dentro del parque de atracciones. La noria de 50 m con sus patas rojas, la montaña rusa con su trazado de
 * verdad, la gran grada de la recta bajo su visera blanca, la torre del oeste, los nobori al viento y la sierra de Suzuka al fondo.
 */
import * as THREE from 'three';
import { barniz, propia, rgb } from './bigParts';
import { canopy } from './canopies';
import { beside, flags, massif, signboards } from './extras';
import { machiya } from './minka';
import type { Site } from './sites';
import { grained, lienzo, Workshop, type Part } from './workshop';

type V = [number, number, number]; type Bar = [number[], number[], number];
const LAP = 5807, RED = '#c8202c';

/** La noria: llanta doble con radios de cable blancos y grises, patas rojas en A, cabinas rojas y un tablero cuadrado en el eje. */
function bigWheel(w: Workshop, s: Site): void {
  const x = 1728, y = 478, r = 0.94, R = 23, N = 32, z = s.ground(x, y), y0 = 28, at = { x, y, z, r }, q = (k: number, d: number, e: number): V => [Math.cos(k / N * 6.28319) * d, y0 + Math.sin(k / N * 6.28319) * d, e];
  const rim: Bar[] = [], cable: Bar[] = [], legs: Bar[] = [];
  for (let k = 0; k < N; k++) {
    for (const e of [-1.5, 1.5]) { rim.push([q(k, R, e), q(k + 1, R, e), 0.2], [q(k, R - 1.8, e), q(k + 1, R - 1.8, e), 0.14], [q(k, R - 1.8, e), q(k + 1, R, e), 0.07], [q(k, R - 1.8, e), q(k, R, e), 0.08]); cable.push([q(k, R - 1.8, e), [Math.cos(k / N * 6.283 + 0.5) * 1.6, y0 + Math.sin(k / N * 6.283 + 0.5) * 1.6, e * 1.5], 0.06]); }
    rim.push([q(k, R, -1.5), q(k, R, 1.5), 0.1], [q(k, R - 1.8, -1.5), q(k + 1, R - 1.8, 1.5), 0.06]);
  }
  for (const e of [-1, 1]) { for (const u of [-11, 11]) legs.push([[u, -0.5, e * 7.5], [u * 0.07, y0, e * 3.1], 0.75]); legs.push([[-6.6, 11, e * 5.75], [6.6, 11, e * 5.75], 0.3], [[-11, 0.3, e * 7.5], [11, 0.3, e * 7.5], 0.35]); } legs.push([[0, y0, -3.6], [0, y0, 3.6], 1.0]);
  w.bars(rim, '#eef0f1', 'noria-llanta', 0.8, at); w.bars(cable, '#c9d0d4', 'noria-radios', 0.6, at); w.bars(legs, RED, 'noria-patas', 0.6, at);
  // Cabinas: cápsula roja con su banda de cristal y techo blanco, colgadas de la llanta.
  const cab = new THREE.CylinderGeometry(1.05, 0.95, 0.95, 14).translate(0, -1.55, 0), glass = new THREE.CylinderGeometry(1.0, 1.05, 0.85, 14, 1, true).translate(0, -0.65, 0), roof = new THREE.SphereGeometry(1.1, 14, 6, 0, 6.2832, 0, Math.PI / 2).scale(1, 0.5, 1).translate(0, -0.22, 0), spots = Array.from({ length: N }, (_, k) => { const p = q(k + 0.5, R - 0.1, 0); return { x: x + Math.cos(r) * p[0], y: y + Math.sin(r) * p[0], z: z + p[1], r }; });
  w.copies(cab, barniz({ color: RED, roughness: 0.3 }, w.u, 0.35, 0.7), spots, 'noria-cabinas'); w.copies(glass, barniz({ color: '#6f8894', roughness: 0.1, side: THREE.DoubleSide }, w.u, 0.4, 0.8), spots, 'noria-cristales', false); w.copies(roof, propia(new THREE.MeshStandardMaterial({ color: '#f3f2ee', roughness: 0.5 }), w.u, 0.6), spots, 'noria-techos', false);
  const hub = lienzo(512, 512, g => { g.fillStyle = '#f5f4ef'; g.fillRect(0, 0, 512, 512); g.strokeStyle = RED; g.lineWidth = 26; g.strokeRect(22, 22, 468, 468); g.fillStyle = RED; g.beginPath(); g.arc(256, 206, 112, 0, 7); g.fill(); g.fillStyle = '#22262b'; g.font = '800 78px Arial, sans-serif'; g.textAlign = 'center'; g.fillText('SUZUKA', 256, 424); });
  for (const e of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(7.4, 7.4), propia(new THREE.MeshStandardMaterial({ map: hub, roughness: 0.6 }), w.u, 1.1)), G = new THREE.Group(); m.position.set(0, y0, e * 3.9); if (e < 0) m.rotation.y = Math.PI; G.add(m); G.position.set(x, z, y); G.rotation.y = -r; w.add(G, 'noria-panel', false); }
  const O = w.O.en(x, y, z, r - Math.PI / 2); O.caja('losa', -14, 14, -9, 9, -0.6, 0.35, rgb('#c9c5bb')); O.caja('acero', -4, 4, 1.7, 7.2, 0.35, 3.2, rgb('#eceae4')); O.caja('acero', -4.5, 4.5, 1.4, 7.6, 3.2, 3.45, rgb(RED)); w.sol.box('noria', x, y, r, 2 * R + 3, 5, z + y0 - R - 1.5, z + y0 + R + 1.5); for (const u of [-1, 1]) for (const e of [-1, 1]) w.sol.round('noria', x + Math.cos(r) * u * 9 - Math.sin(r) * e * 7, y + Math.sin(r) * u * 9 + Math.cos(r) * e * 7, 1.6, z, z + 14);
}

/** La montaña rusa: el trazado en planta es el del mapa (con sus cruces); la altura, la de la atracción (17 m en la subida). */
function coaster(w: Workshop, s: Site): void {
  const path: V[] = [[2080, 428, 2], [2073, 419, 2], [2067, 411, 2.4], [2050, 389, 9.8], [2036, 372, 16], [2032, 367, 17], [2023, 362, 17], [2015, 361, 16.4], [2011, 363, 15.4], [2008.5, 367, 13.8], [2008.5, 373, 11], [2011, 379, 8], [2017, 381.5, 5.4], [2030, 385, 3], [2048, 388, 3.2], [2069, 391, 8.2], [2086, 394, 10.8], [2098, 396, 11.2], [2107, 398, 11.2], [2112, 405, 10.6], [2111.5, 414, 9.8], [2107, 419, 9.2], [2101, 420.5, 8.8], [2094, 419, 8.6], [2086, 415, 9], [2075, 409, 10], [2054, 397, 12.2], [2035, 387, 13], [2028, 382, 12.6], [2023, 374, 11.4], [2022, 367, 10.4], [2025, 360, 9.2], [2030, 356, 8], [2037, 354.5, 6.6], [2045, 357, 5.4], [2064, 382, 3.4], [2081, 405, 2.6], [2088, 415, 2.4], [2091.5, 421, 2.2], [2090, 427, 2], [2085, 429.5, 2]];
  const base = s.ground(2060, 392), C = new THREE.CatmullRomCurve3(path.map(([x, y, h]) => new THREE.Vector3(x, base + h, y)), true, 'centripetal'), n = 300, p = C.getSpacedPoints(n), rails: Bar[] = [], ties: Bar[] = [], posts: Bar[] = [];
  const side = p.map((_, i) => { const a = p[(i - 1 + n) % n], b = p[(i + 1) % n], c = p[i], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, t = [(b.x - a.x) / l, (b.z - a.z) / l], turn = Math.max(-0.75, Math.min(0.75, 5 * ((c.x - a.x) * (b.z - c.z) - (c.z - a.z) * (b.x - c.x)) / (l * l))); return { N: [-t[1] * Math.cos(turn), Math.sin(turn), t[0] * Math.cos(turn)], t }; });
  const at = (i: number, e: number, y = 0): V => { const k = ((i % n) + n) % n, c = p[k], N = side[k].N; return [c.x + N[0] * e, c.y - N[1] * e + y, c.z + N[2] * e]; };
  for (let i = 0; i < n; i++) { for (const e of [-0.6, 0.6]) rails.push([at(i, e), at(i + 1, e), 0.09]); rails.push([at(i, 0, -0.55), at(i + 1, 0, -0.55), 0.17]); ties.push([at(i, -0.6), at(i, 0, -0.55), 0.05], [at(i, 0.6), at(i, 0, -0.55), 0.05]);
    if (i % 6 === 0) { const c = p[i], g = s.ground(c.x, c.z); if (c.y - g > 1.4 && p.every(v => v.y > c.y - 1.4 || Math.hypot(v.x - c.x, v.z - c.z) > 1.7)) { posts.push([[c.x, g - 0.4, c.z], [c.x, c.y - 0.6, c.z], 0.2]); if (c.y - g > 8) { const N = side[i].N, l = Math.hypot(N[0], N[2]) || 1, k = 3.2; for (const e of [-1, 1]) { const q: V = [c.x + N[0] / l * k * e, g - 0.4, c.z + N[2] / l * k * e]; if (p.every(v => v.y > c.y - 2 || Math.hypot(v.x - q[0], v.z - q[2]) > 2)) posts.push([q, [c.x, c.y - 1.2, c.z], 0.13]); } } } } }
  w.bars(rails, RED, 'montana-rusa', 0.7); w.bars(ties, '#e6e7e6', 'montana-rusa-traviesas', 0.6); w.bars(posts, '#eceded', 'montana-rusa-pilares', 0.55);
  // El tren, coronando la subida, y la estación con su tejadillo.
  const cars = Array.from({ length: 6 }, (_, k) => { const i = Math.round(n * 0.105) - k * 2, c = p[i], a = side[i].t, b = p[(i + 2) % n], up = Math.atan2(b.y - p[i - 2].y, Math.hypot(b.x - p[i - 2].x, b.z - p[i - 2].z)); const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 1.5, 4, 10).rotateZ(Math.PI / 2).scale(1, 0.9, 1), w.mats.tren); m.position.set(c.x, c.y + 0.55, c.z); m.rotation.set(0, -Math.atan2(a[1], a[0]), up, 'YXZ'); return m; }); const G = new THREE.Group(); G.add(...cars); w.add(G, 'montana-rusa-tren');
  const O = w.O.en(2073, 420, s.ground(2073, 420), 0.92 - Math.PI / 2); O.caja('losa', -9, 9, -3.6, 3.6, -0.5, 1.5, rgb('#bdb9ae')); for (const u of [-8, 0, 8]) for (const v of [-3.2, 3.2]) O.torno('acero', u, v, 1.5, [[0.14, 0], [0.14, 3.6]], rgb('#eceded'), 8); O.caja('acero', -10, 10, -4.4, 4.4, 5.1, 5.35, rgb('#f2f1ec'), true); O.caja('acero', -10, 10, 4.3, 4.5, 4.7, 5.35, rgb(RED)); O.caja('acero', -10, 10, -4.5, -4.3, 4.7, 5.35, rgb(RED));
  w.sol.box('montana-rusa', 2060, 392, 0.2, 108, 76, base, base + 18.5);
}

/** La torre de control del oeste: fuste blanco y cabina acristalada que vuela. */
function westTower(w: Workshop, s: Site): void {
  const x = 536, y = 554, z = s.ground(x, y), O = w.O.en(x, y, z, -0.5), white = rgb('#efeee9'), dark = rgb('#2e3a42');
  O.caja('losa', -4, 4, -4, 4, -1.5, 10.6, white); for (let f = 0; f < 3; f++) for (const e of [-1, 1]) O.caja('cristal', -2.6, 2.6, e > 0 ? 4 : -4.06, e > 0 ? 4.06 : -4, 1.4 + f * 3.1, 2.9 + f * 3.1, dark); O.caja('losa', -5.6, 5.6, -5.6, 5.6, 10.6, 11.4, white, true); O.caja('cristal', -5.1, 5.1, -5.1, 5.1, 11.4, 14.1, dark); for (const u of [-5.1, -1.7, 1.7, 5.1]) for (const e of [-1, 1]) { O.caja('acero', u - 0.08, u + 0.08, e * 5.13 - 0.06, e * 5.13 + 0.06, 11.4, 14.1, white); O.caja('acero', e * 5.13 - 0.06, e * 5.13 + 0.06, u - 0.08, u + 0.08, 11.4, 14.1, white); } O.caja('losa', -6, 6, -6, 6, 14.1, 14.7, white, true); O.caja('acero', -6.05, 6.05, -6.05, 6.05, 14.3, 14.5, rgb(RED)); O.torno('acero', 0, 0, 14.7, [[0.12, 0], [0.05, 6]], rgb('#dfe2e4'), 8); w.sol.box('torre', x, y, -0.5, 12, 12, z, z + 15);
}

export function suzuka(s: Site): Part {
  const w = new Workshop('suzuka', s.sol, s.u, s.ground);
  w.mats.acero = propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.25, side: THREE.DoubleSide }), s.u, 0.5); w.mats.losa = grained({}, s.u, { grain: 0.5, night: 0.4 }); w.mats.cristal = barniz({ vertexColors: true, roughness: 0.12, side: THREE.DoubleSide }, s.u, 0.12, 0.8); w.mats.luz = w.light(0.8, 3.6, '#fff0d6'); w.mats.tren = barniz({ color: '#f2c230', roughness: 0.3 }, s.u, 0.3, 0.7);
  bigWheel(w, s); coaster(w, s); westTower(w, s); machiya(w, s);
  // La gran grada de la recta (V2): visera blanca con el canto rojo, en dos paños.
  const white = { front: 19.4, back: 15.4, ahead: 3.2, behind: 3.4, bay: 8, sheet: '#f1f1ee', under: '#d5d8d9', steel: '#e4e7e8', fascia: '#f4f3ef', stripes: ['#c8202c', '#c8202c', '#c8202c'] }; canopy(w, s, 'grada-v2', s.stands.filter(i => /^grada-osm-183394522-/.test(i.id)), white); canopy(w, s, 'grada-v1', s.stands.filter(i => /^grada-osm-183394524-/.test(i.id)), white);
  signboards(w, s, LAP, [[1010, 1, 'S CURVES'], [1800, 1, 'DUNLOP'], [2200, -1, 'DEGNER'], [2830, 1, 'HAIRPIN'], [3620, 1, 'SPOON'], [4760, -1, '130R'], [5150, 1, 'CHICANE']].filter(q => q[2] !== 'DUNLOP') as [number, 1 | -1, string][], { size: [6.4, 1.4], low: 2.1, off: 12, back: '#f5f4ef', ink: '#1b1f24', trim: RED });
  // Nobori: los estandartes altos y estrechos de los días de carrera, y la bandera de Japón.
  const nobori = (a: string, b: string) => (g: CanvasRenderingContext2D, W: number, H: number) => { g.fillStyle = a; g.fillRect(0, 0, W, H); g.fillStyle = b; g.fillRect(0, 0, W, H * 0.05); g.fillRect(0, H * 0.95, W, H * 0.05); g.beginPath(); g.arc(W / 2, H * 0.2, W * 0.3, 0, 7); g.fill(); for (let i = 0; i < 6; i++) { g.save(); g.translate(W / 2, H * (0.42 + i * 0.09)); g.rotate(-0.4); g.fillRect(-W * 0.32, -H * 0.012, W * 0.64, H * 0.024); g.restore(); } };
  const line = [...beside(s, LAP, 330, 640, 9, 13, 1, 1, 5), ...beside(s, LAP, 1840, 2050, 9, 13, 1, 1, 5), ...beside(s, LAP, 5330, 5560, 9, 13, 1, 1, 5), ...beside(s, LAP, 2720, 2860, 9, 13, -1, 1, 5)]; flags(w, 'nobori-rojo', line.filter((_, i) => i % 2 === 0), [0.95, 3.3], 4.4, nobori('#c8202c', '#f6f4ee')); flags(w, 'nobori-blanco', line.filter((_, i) => i % 2 === 1), [0.95, 3.3], 4.4, nobori('#f6f4ee', '#c8202c'));
  flags(w, 'japon', [...beside(s, LAP, 640, 820, 24, 22, 1, 1.4, 11), ...beside(s, LAP, 3500, 3700, 26, 18, -1, 1.4, 11)], [3.4, 2.27], 10.5, (g, W, H) => { g.fillStyle = '#f7f6f2'; g.fillRect(0, 0, W, H); g.fillStyle = '#bc002d'; g.beginPath(); g.arc(W / 2, H / 2, H * 0.3, 0, 7); g.fill(); });
  // La sierra de Suzuka al oeste: Gozaisho (1.212 m), Kama y Amagoi, a unos 18 km; más lejos y más bajas, las colinas del sur.
  const az = (b: number) => (b - 90) * Math.PI / 180, c = { cx: 1200, cy: 700 }, shape = (l: [number, number][]) => l.map(([b, h]) => [az(b), h] as [number, number]);
  w.grupo.add(massif(s.u, { ...c, r: 18500, shape: shape([[232, 0], [240, 420], [250, 700], [258, 880], [266, 820], [274, 1010], [281, 1161], [286, 1040], [292, 1212], [297, 1110], [303, 1180], [310, 1000], [318, 860], [328, 640], [340, 380], [352, 0]]), rough: 170, jag: 160, broad: 1.7, seed: 6, tone: '#4a6670', haze: 0.40 }));
  w.grupo.add(massif(s.u, { ...c, r: 12000, shape: shape([[180, 0], [195, 160], [212, 260], [226, 330], [240, 280], [256, 200], [272, 260], [290, 230], [308, 180], [326, 120], [345, 0]]), rough: 70, broad: 1.5, seed: 3, tone: '#3a5846', haze: 0.36 }));
  return w.done();
}
