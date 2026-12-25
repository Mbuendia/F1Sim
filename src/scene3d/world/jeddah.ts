/**
 * [MC1] Yeda: la Corniche de noche. La mezquita flotante, la fuente del rey Fahd, el puerto de yates de la laguna y el paseo del
 * mar Rojo con sus toldos y sus palmeras encendidas.
 */
import * as THREE from 'three';
import { barniz, propia, rgb, yate } from './bigParts';
import { basinSize, ridge } from './coast';
import { clearance, type Site } from './sites';
import { grained, screen, Tira, within, Workshop, type P, type Part } from './workshop';

const WHITE = rgb('#f2efe6'), CREAM = rgb('#e6dcc6'), TEAL = rgb('#2f8f97'), DARK = rgb('#20282b');

/** Mezquita Al Rahma, sobre pilotes en el agua: cúpula turquesa, cupulines, arcos de celosía y alminar. */
function mosque(w: Workshop, x: number, y: number): void {
  const O = w.O, F = -Math.PI / 2, z = 0;
  O.en(x, y, z, F);
  for (let i = -5; i <= 5; i++) for (const v of [-19, -6, 7, 19]) O.torno('estuco', i * 6, v, -1, [[0.55, 0], [0.55, 2.4]], CREAM, 8);
  O.caja('estuco', -33, 33, -21, 21, 1.4, 2.2, CREAM, true);
  const T = new Tira(); void T;
  const wall = (t: number, len: number, d: number, H: number, y0: number) => {
    O.en(x, y, z + y0, F + t); const bays = Math.round(len / 4.4), b = len / bays;
    for (let i = 0; i < bays; i++) { const u0 = -len / 2 + i * b, um = u0 + b / 2; O.arco('blanco', u0, u0 + b, 0, H, d, 2.5, 0.9, H * 0.52, WHITE, 0.5); O.caja('ventana', um - 1.2, um + 1.2, d - 0.48, d - 0.46, 1.0, H * 0.52 + 1.1, [1, 1, 1]); for (const q of [-0.62, 0, 0.62]) O.caja('blanco', um + q - 0.05, um + q + 0.05, d - 0.46, d - 0.34, 0.9, H * 0.52 + 1.1, WHITE); }
    O.caja('blanco', -len / 2 - 0.4, len / 2 + 0.4, d - 0.5, d + 0.5, H, H + 0.7, WHITE); for (let i = 0; i < bays * 3; i++) { const u = -len / 2 + (i + 0.5) * b / 3; O.caja('blanco', u - 0.32, u + 0.32, d - 0.05, d + 0.3, H + 0.7, H + 1.55, WHITE); }
    O.caja('neon', -len / 2, len / 2, d + 0.5, d + 0.56, H + 0.02, H + 0.16, [1, 1, 1]);
  };
  for (const [t, len, d] of [[0, 46, 15], [Math.PI, 46, 15], [Math.PI / 2, 30, 23], [-Math.PI / 2, 30, 23]]) wall(t, len, d, 10.5, 2.2);
  O.en(x, y, z, F); O.caja('blanco', -22.4, 22.4, -14.4, 14.4, 2.2, 12.8, WHITE);
  const dome = (u: number, v: number, y0: number, R: number, c = TEAL, n = 28) => { O.torno('blanco', u, v, y0, [[R * 1.05, 0], [R * 1.05, R * 0.38], [R * 1.12, R * 0.42], [R * 1.0, R * 0.5]], WHITE, n); const p: [number, number][] = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI / 2; p.push([Math.cos(a) * R * (1 + 0.10 * Math.sin(2 * a)), R * 0.5 + Math.sin(a) * R * 1.12]); } O.torno('teja', u, v, y0, p, c, n); O.torno('oro', u, v, y0 + R * 1.62, [[0.12, 0], [0.34, 0.5], [0.1, 1.0], [0.24, 1.4], [0.05, 1.8], [0.03, 2.8]], rgb('#d9ac4a'), 8); };
  O.torno('blanco', 0, 0, 12.8, [[10.6, 0], [10.6, 3.4], [10.0, 3.6]], WHITE, 8); for (let k = 0; k < 16; k++) { const a = k / 16 * 6.28319; O.torno('ventana', Math.cos(a) * 9.75, Math.sin(a) * 9.75, 13.6, [[0.55, 0], [0.55, 1.8], [0, 2.4]], [1, 1, 1], 6); }
  dome(0, 0, 16.2, 9.4); for (const u of [-19, -9.5, 9.5, 19]) for (const v of [-11.5, 11.5]) dome(u, v, 12.8, 2.5, TEAL, 14); for (const u of [-19, 19]) dome(u, 0, 12.8, 2.5, TEAL, 14);
  // Alminar.
  O.en(x + 27, y + 14, z, F); O.caja('blanco', -2.3, 2.3, -2.3, 2.3, 1.4, 20, WHITE); O.caja('blanco', -2.9, 2.9, -2.9, 2.9, 20, 20.8, WHITE); O.baranda('blanco', -2.8, 2.8, 2.7, 20.8, WHITE, 0.6);
  O.torno('blanco', 0, 0, 20.8, [[1.95, 0], [1.85, 12], [2.7, 12.6], [2.7, 13.3], [1.5, 13.4], [1.45, 20], [2.0, 20.4], [2.0, 21], [1.2, 21.1]], WHITE, 8); O.torno('teja', 0, 0, 41.8, [[1.25, 0], [1.5, 0.9], [1.1, 2.1], [0.12, 4.4]], TEAL, 14); O.torno('oro', 0, 0, 46.2, [[0.1, 0], [0.26, 0.4], [0.04, 1.6]], rgb('#d9ac4a'), 8);
  for (const h of [20.85, 33.9]) O.torno('neon', 0, 0, h, [[2.72, 0], [2.72, 0.12]], [1, 1, 1], 8);
  w.sol.box('monumento', x, y, 0, 66, 42, 0, 14); w.sol.round('monumento', x, y, 10, 14, 32); w.sol.round('monumento', x + 27, y + 14, 3, 0, 48);
}

/** La fuente del rey Fahd: un chorro de 260 m que se abre y deriva con la brisa, iluminado desde el agua. */
function fountain(w: Workshop, x: number, y: number, H: number): void {
  const m = screen(w.u, 'chorro', `float y = vUs.y, dr = 0.17 * y * y + 0.03 * sin(t * 0.4 + y * 3.0) * y, x = vUs.x - 0.40 - dr; float an = mix(0.010, 0.046, pow(y, 1.2)); float n = texture2D(uRuido, vec2(x * 1.6 + 0.3, y * 1.4 - t * 0.33)).g, n2 = texture2D(uRuido, vec2(x * 5.0, y * 3.4 - t * 0.62)).r;
   float nucleo = exp(-pow(x / an, 2.0)) * smoothstep(1.0, 0.80, y + 0.22 * (n - 0.5)); float cae = smoothstep(-0.01, 0.03, x) * exp(-max(x, 0.0) / (0.035 + 0.075 * y)) * smoothstep(0.02, 0.5, y) * smoothstep(1.0, 0.70, y + 0.15 * n) * (0.35 + 0.9 * n * n2);
   a = clamp(nucleo * (0.55 + 0.6 * n2) + 0.42 * cae, 0.0, 1.0) * smoothstep(0.0, 0.03, vUs.x) * smoothstep(1.0, 0.9, vUs.x); c = mix(vec3(0.86, 0.92, 0.96), vec3(0.80, 0.90, 1.0) * (1.5 - 0.9 * y), uNoche); a *= mix(0.80, 0.72, uNoche);`, { day: 1, night: 1.15, side: THREE.DoubleSide, transparent: true, vertex: 'transformed.xz = normalize(vec2(viewMatrix[0][0], viewMatrix[2][0])) * position.x;' });
  const G = new THREE.Group(), p = new THREE.Mesh(new THREE.PlaneGeometry(H * 0.62, H).translate(H * 0.062, H / 2 + 3, 0), m); p.renderOrder = 4; p.frustumCulled = false; G.add(p);
  G.position.set(x, 0, y); w.add(G, 'fuente', false);
  const O = w.O.en(x, y, 0, 0); O.torno('blanco', 0, 0, -0.5, [[13, 0], [13, 1.8], [10, 2.2], [4.4, 3], [2.6, 5.5], [3.6, 7], [1.2, 7.4]], CREAM, 24); O.torno('neon', 0, 0, 1.35, [[13.1, 0], [13.1, 0.25]], [1, 1, 1], 24);
  w.sol.round('fuente', x, y, 5, 0, H * 0.6);
}

/** Puerto de yates en la laguna: pantalanes con sus barcos encendidos. */
function marina(w: Workshop, s: Site): void {
  const lake = s.sc.water.map(q => ({ q, a: basinSize(q) })).filter(q => q.a > 40000 && q.a < 200000)[0]?.q; if (!lake) return;
  const p = lake.map(q => [q.x, q.y] as P), near = clearance(s), O = w.O, g = -0.62, C = Math.cos(g), S = Math.sin(g), berths: { x: number; y: number; z: number; r: number }[][] = [[], []], inner = (x: number, y: number, r: number) => [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([u, v]) => within(p, x + u, y + v));
  for (let row = -4; row <= 4; row++) for (let i = -14; i <= 14; i++) {
    const cx = 2320 + row * 46 * C - i * 15 * S, cy = 520 + row * 46 * S + i * 15 * C;
    if (!inner(cx, cy, 24) || near(cx, cy) < 38) continue;
    O.en(cx, cy, 0.1, g); O.caja('muelle', -7.6, 7.6, -1.3, 1.3, 0, 0.55, rgb('#8f8474')); if (i % 3 === 0) { O.torno('blanco', 0, 0, 0.5, [[0.12, 0], [0.1, 1.1]], WHITE, 6); O.torno('neon', 0, 0, 1.6, [[0.16, 0], [0.16, 0.22]], [1, 1, 1], 6); }
    for (const k of [-1, 1]) if ((row * 7 + i * 3 + k) % 5 !== 0) berths[(row + i) & 1 ? 0 : 1].push({ x: cx + k * 13 * C, y: cy + k * 13 * S, z: 0.05, r: g + (k > 0 ? 0 : Math.PI) });
  }
  berths.forEach((l, k) => { if (!l.length) return; const y = k ? yate(21, 5.4, 9, false, rgb('#e9ecec')) : yate(17, 4.6, 7.5, false, rgb('#21344c')); w.copies(y.K, barniz({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.35 }, w.u, 0.05), l, 'yates'); w.copies(y.V, barniz({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.1 }, w.u, 0.16), l, 'yates-cristal'); for (const q of l) w.sol.box('barco', q.x, q.y, q.r, 20, 5, 0, 8); });
}

/** El paseo: pérgolas de lona blanca y faroles entre la pista y el mar. */
function corniche(w: Workshop, s: Site): void {
  const c = s.d.costa[0].filter(q => q[0] > 430 && q[0] < 2700), near = clearance(s), tents: { x: number; y: number; z: number; r: number }[] = [], lamps: typeof tents = [], wet = (x: number, y: number) => s.sc.water.some(q => within(q.map(v => [v.x, v.y] as P), x, y));
  let rest = 0, k = 0;
  for (let i = 0; i + 1 < c.length; i++) { const [a, b] = [c[i], c[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), r = Math.atan2(b[1] - a[1], b[0] - a[0]); for (; rest < l; rest += 15) { for (const e of [1, -1]) { const x = a[0] + (b[0] - a[0]) * rest / l + Math.sin(r) * 13 * e, y = a[1] + (b[1] - a[1]) * rest / l - Math.cos(r) * 13 * e; if (wet(x, y) || near(x, y) < s.half + 14 || s.ed.ocupado(x, y, 6) || s.covers(x, y, 5, 0, 6)) continue; (k++ % 3 === 0 ? tents : lamps).push({ x, y, z: 0, r }); break; } } rest -= l; }
  const T = new Tira(), top = [0, 5.2, 0]; for (let i = 0; i < 4; i++) { const a = [[-4, -4], [4, -4], [4, 4], [-4, 4]], p = a[i], q = a[(i + 1) % 4], P1 = [p[0], 3.0, p[1]], P2 = [q[0], 3.0, q[1]], m = [(p[0] + q[0]) / 2 * 0.5, 3.75, (p[1] + q[1]) / 2 * 0.5]; T.quad(P1, P2, m, m, [(p[0] + q[0]) / 8, 0.8, (p[1] + q[1]) / 8]); T.quad(P2, top, m, m, [(p[0] + q[0]) / 8, 0.8, (p[1] + q[1]) / 8]); T.quad(top, P1, m, m, [(p[0] + q[0]) / 8, 0.8, (p[1] + q[1]) / 8]); for (const e of [1, -1]) T.quad([p[0] * 0.97, 0, p[1] * 0.97 + 0.05 * e], [p[0] * 0.97 + 0.1, 0, p[1] * 0.97 + 0.05 * e], [p[0] * 0.97 + 0.1, 3, p[1] * 0.97 + 0.05 * e], [p[0] * 0.97, 3, p[1] * 0.97 + 0.05 * e], [0, 0, e]); }
  w.copies(T.geo(), propia(new THREE.MeshStandardMaterial({ color: '#f4f0e6', roughness: 0.8, side: THREE.DoubleSide }), w.u, 0.85), tents, 'jaima'); for (const q of tents) w.sol.box('jaima', q.x, q.y, q.r, 8, 8, 2.6, 5.2);
  w.copies(new THREE.CylinderGeometry(0.10, 0.16, 6.4, 8).translate(0, 3.2, 0), new THREE.MeshStandardMaterial({ color: '#d9d6cc', roughness: 0.5 }), lamps, 'farol'); w.copies(new THREE.CylinderGeometry(0.30, 0.16, 1.5, 8).translate(0, 6.9, 0), w.light(0.9, 3.6, '#ffe2b4'), lamps, 'farol-luz', false); for (const q of lamps) w.sol.round('farola', q.x, q.y, 0.2, 0, 7.6);
}

export function jeddah(s: Site): Part {
  const w = new Workshop('jeddah', s.sol, s.u, s.ground);
  w.mats.blanco = grained({}, s.u, { grain: 0.22, night: 0.42, reach: 60 }); w.mats.teja = barniz({ vertexColors: true, roughness: 0.3 }, s.u, 0.06, 0.55); w.mats.ventana = w.light(0.5, 2.1, '#ffd08a'); w.mats.neon = w.light(0.8, 1.5, '#fff0cf'); w.mats.oro = propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.6 }), s.u, 0.8); w.mats.muelle = propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), s.u, 0.35);
  mosque(w, 406, 1690); fountain(w, 3052, 272, 250); marina(w, s); corniche(w, s);
  w.grupo.add(ridge(s.u, { cx: 1400, cy: 800, r: 5600, from: 2.9, to: 5.9, low: 20, high: 170, seed: 8, tone: '#8f7a5e', haze: 0.60, lights: 2.4 }));
  void DARK;
  return w.done();
}
