/**
 * [MC1] Bakú: la muralla de la Ciudad Vieja pegada a la subida más estrecha del calendario, la Torre de la Doncella, las Torres de
 * Fuego en su colina, la Casa del Gobierno, el Museo de la Alfombra, el hotel de la media luna y el paseo del Caspio.
 */
import * as THREE from 'three';
import { propia, rgb } from './bigParts';
import { ridge } from './coast';
import { curtain, loft } from './curtain';
import { clearance, type Site } from './sites';
import { barras, grained, lienzo, smooth, Tira, Workshop, type P, type Part } from './workshop';

const STONE = rgb('#cfb385'), PALE = rgb('#dfc99f'), DARK = rgb('#a98d63');

/** La muralla: paños almenados y torreones redondos por el lado de dentro del trazado, donde no hay casas. */
function cityWall(w: Workshop, s: Site): void {
  const axis = s.axis as { x: number; y: number; angle: number }[], lap = 6003, n = axis.length, near = clearance(s), O = w.O, H = 8.4;
  const spots: { x: number; y: number; a: number; m: number }[] = [];
  for (let m = 2470; m < 3700; m += 3) {
    const p = axis[Math.round(m / lap * n) % n], nx = -Math.sin(p.angle), ny = Math.cos(p.angle), k = (480 - p.x) * nx + (1790 - p.y) * ny > 0 ? 1 : -1, off = s.half + 9.5, x = p.x + nx * k * off, y = p.y + ny * k * off;
    if (near(x, y) < s.half + 7.5 || s.ed.ocupado(x, y, 3) || s.covers(x, y, 1.6, 3, H + 2)) continue;
    spots.push({ x, y, a: Math.atan2(-ny * k, -nx * k), m });
  }
  let run = 0;
  spots.forEach((q, i) => {
    const next = spots[i + 1], joined = next && next.m - q.m < 4;
    run = joined ? run + 1 : 0;
    if (joined) {
      const L = Math.hypot(next.x - q.x, next.y - q.y), cx = (q.x + next.x) / 2, cy = (q.y + next.y) / 2, front = Math.atan2(next.y - q.y, next.x - q.x) + (Math.cos(q.a - Math.atan2(next.y - q.y, next.x - q.x) - Math.PI / 2) > 0 ? Math.PI / 2 : -Math.PI / 2);
      O.en(cx, cy, w.ground(cx, cy), front);
      const h = L / 2 + 0.06;
      O.caja('muralla', -h, h, -1.05, 1.05, 0, H, STONE); O.caja('muralla', -h, h, 1.05, 1.32, 0, 1.5, DARK); O.caja('muralla', -h, h, 1.05, 1.2, H - 0.9, H - 0.55, PALE);
      for (const u of [-L / 4, L / 4]) { O.caja('muralla', u - 0.48, u + 0.48, 0.5, 1.05, H, H + 1.05, STONE); O.caja('muralla', u - 0.36, u + 0.36, 0.55, 1.0, H + 1.05, H + 1.38, PALE); O.caja('hueco', u - 0.07, u + 0.07, 1.04, 1.075, H + 0.25, H + 0.8, [0.03, 0.025, 0.02]); }
      if (run % 5 === 3) O.caja('hueco', -0.09, 0.09, 1.04, 1.075, 4.6, 5.9, [0.03, 0.025, 0.02]);
      O.solido(w.sol, 'muralla', -h, h, -1.05, 1.32, 0, H + 1.3);
    }
    if (run % 14 === 6 && near(q.x, q.y) > s.half + 8.6) {
      const R = 3.3, top = H + 2.6; O.en(q.x, q.y, w.ground(q.x, q.y), q.a);
      O.torno('muralla', 0, -1.2, 0, [[R + 0.55, 0], [R + 0.12, 2.2], [R, top - 1.3], [R + 0.3, top - 0.9], [R + 0.3, top]], [DARK, STONE, PALE, STONE], 18);
      O.torno('muralla', 0, -1.2, top, [[R + 0.3, 0], [0, 0.02]], DARK, 18);
      for (let k = 0; k < 11; k++) { const a = k / 11 * 6.28319, c = Math.cos(a) * R, d = Math.sin(a) * R - 1.2; O.caja('muralla', c - 0.42, c + 0.42, d - 0.42, d + 0.42, top, top + 1.2, STONE); }
      w.sol.round('muralla', O.p(0, -1.2, 0)[0], O.p(0, -1.2, 0)[2], R + 0.5, w.ground(q.x, q.y), w.ground(q.x, q.y) + top + 1.2);
    }
  });
}

/** Torre de la Doncella: cilindro de piedra a anillos, con su contrafuerte hacia el mar. */
function maidenTower(w: Workshop, x: number, y: number): void {
  const O = w.O.en(x, y, w.ground(x, y), 0.25), rings: [number, number][] = [[8.9, 0], [8.7, 0.8], [8.45, 0.8]];
  for (let h = 0.8; h < 13.5; h += 0.62) rings.push([8.42, h], [8.42, h + 0.55], [8.36, h + 0.55], [8.36, h + 0.62]);
  for (let h = 13.5; h < 27.4; h += 0.92) rings.push([8.12, h], [8.12, h + 0.42], [8.46, h + 0.46], [8.46, h + 0.90]);
  rings.push([8.5, 27.4], [8.5, 28.2], [7.6, 28.2], [7.6, 27.5], [0, 27.5]);
  O.torno('muralla', 0, 0, 0, rings, PALE, 36);
  O.caja('muralla', -2.5, 2.5, 6.5, 13.6, 0, 27.6, STONE); O.torno('muralla', 0, 13.6, 0, [[2.5, 0], [2.5, 27.6], [0, 27.7]], STONE, 18);
  for (let k = 0; k < 7; k++) O.caja('hueco', -8.6 + 0.2, -8.2, 1 + (k % 2), 1.5 + (k % 2), 4 + k * 3.1, 5.3 + k * 3.1, [0.03, 0.025, 0.02]);
  O.torno('metal', 0, 0, 28.2, [[8.3, 0], [8.3, 1.05], [8.24, 1.05]], rgb('#5c5146'), 36);
  w.sol.round('monumento', x, y, 9, w.ground(x, y), w.ground(x, y) + 29);
  const q = O.p(0, 11, 0); w.sol.round('monumento', q[0], q[2], 4.2, w.ground(x, y), w.ground(x, y) + 27.6);
}

/** Tres llamas de cristal en la colina: azules de día y, de noche, fuego que sube por la fachada. */
function flameTowers(w: Workshop): void {
  const show = `{ float s = vUc.x * 0.034, y = vUc.y; float n = texture2D(uRuido, vec2(s, y * 0.0052 - uTiempo * 0.055)).g * 0.62 + texture2D(uRuido, vec2(s * 2.3 + 0.4, y * 0.013 - uTiempo * 0.12)).r * 0.38; float l = smoothstep(0.30, 0.72, n + 0.22 - y / 640.0); vec3 fuego = mix(vec3(0.75, 0.03, 0.01), vec3(1.0, 0.42, 0.04), smoothstep(0.2, 0.75, l)); fuego = mix(fuego, vec3(1.0, 0.85, 0.35), smoothstep(0.75, 1.0, l)); luzC = mix(luzC, fuego * (0.10 + 1.7 * l) * (0.55 + 0.45 * step(0.25, f.y)), uNoche); }`;
  const m = curtain(w.u, { key: 'llamas', glass: '#33586e', frame: '#b9c6cc', floor: 4.1, bay: 2.1, show, frames: 0.75 });
  const c = [39, 2684];
  for (const [k, H, a] of [[0, 182, -0.95], [1, 165, 1.15], [2, 161, 3.2]]) {
    const x = c[0] + Math.cos(a) * 62, y = c[1] + Math.sin(a) * 62;
    const g = loft(H, 40, 40, (t, an) => {
      const wide = 25 * (0.80 + 0.36 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.92))) * Math.pow(Math.max(0, 1 - Math.pow(t, 2.6)), 0.62) + 0.35, deep = wide * (0.62 - 0.12 * t), lean = -16 * t * t * t + 7 * Math.sin(t * Math.PI), ca = Math.cos(an), sa = Math.sin(an);
      return [Math.sign(ca) * Math.pow(Math.abs(ca), 0.86) * wide, (sa * deep * (sa > 0 ? 1.15 : 0.72)) + lean];
    });
    const mesh = new THREE.Mesh(g, m); mesh.position.set(x, w.ground(x, y) - 3, y); mesh.rotation.y = Math.PI / 2 - a; w.add(mesh, `llama-${k}`);
    w.sol.round('torre', x, y, 26, w.ground(x, y), w.ground(x, y) + H);
  }
  const O = w.O.en(c[0], c[1], w.ground(c[0], c[1]), 0.6); O.torno('piedra', 0, 0, -8, [[104, 0], [104, 12], [98, 12.4], [0, 12.6]], [PALE, PALE, rgb('#b7b1a4')], 48);
}

/** Casa del Gobierno: palacio de piedra con arcadas abajo y logias arriba, cuerpos escalonados y torres en las esquinas. */
function governmentHouse(w: Workshop, x: number, y: number): void {
  const O = w.O, F = 0.859, z = w.ground(x, y), at = (u: number, v: number, t: number) => { const q = O.en(x, y, z, F).p(u, v, 0); O.en(q[0], q[2], z, F + t); };
  const block = (u: number, v: number, L: number, D: number, H: number) => {
    for (const [t, len, d] of [[0, L, D / 2], [Math.PI, L, D / 2], [Math.PI / 2, D, L / 2], [-Math.PI / 2, D, L / 2]]) {
      at(u, v, t); const bays = Math.max(1, Math.round(len / 5.2)), b = len / bays;
      for (let i = 0; i < bays; i++) {
        const u0 = -len / 2 + i * b, u1 = u0 + b, um = (u0 + u1) / 2;
        O.arco('palacio', u0, u1, 0, 9.4, d, 3.4, 0, 5.6, PALE, 1.4); O.arco('palacio', u0, u1, H - 8, H - 1.6, d, 3.0, H - 7.4, H - 4.4, PALE, 1.0);
        O.caja('palacio', u0, u1, d - 0.5, d, 9.4, H - 8, STONE); O.caja('palacio', u0 - 0.35, u0 + 0.35, d, d + 0.42, 9.8, H - 8.4, PALE);
        for (let h = 10.6; h < H - 10.4; h += 3.7) { O.caja('vidrio', um - 0.85, um + 0.85, d, d + 0.03, h, h + 2.3, rgb('#1d262b')); O.caja('palacio', um - 1.05, um + 1.05, d, d + 0.16, h + 2.3, h + 2.55, PALE); O.caja('palacio', um - 1.05, um + 1.05, d, d + 0.2, h - 0.22, h, PALE); }
      }
      O.caja('palacio', -len / 2 - 0.5, len / 2 + 0.5, d - 0.6, d + 0.7, 9.0, 9.75, PALE); O.caja('palacio', -len / 2 - 0.8, len / 2 + 0.8, d - 0.8, d + 1.1, H - 1.6, H - 0.6, PALE); O.baranda('palacio', -len / 2, len / 2, d + 0.3, H - 0.6, PALE, 1.1);
    }
    at(u, v, 0); O.caja('palacio', -L / 2 + 1.5, L / 2 - 1.5, -D / 2 + 1.5, D / 2 - 1.5, 0, H - 0.5, STONE); O.solido(w.sol, 'monumento', -L / 2, L / 2, -D / 2, D / 2, 0, H);
  };
  block(0, -4, 74, 30, 31); for (const s of [-1, 1]) block(s * 43.5, 0, 21, 52, 37);
  for (const s of [-1, 1]) for (const v of [-19, 19]) { at(s * 43.5, v, 0); O.caja('palacio', -6, 6, -6, 6, 36, 43, PALE); O.caja('palacio', -6.7, 6.7, -6.7, 6.7, 43, 43.9, STONE); O.torno('palacio', 0, 0, 43.9, [[4.4, 0], [4.4, 4.2], [5, 4.3], [5, 4.9], [2.6, 6.6], [0.3, 8.4], [0.12, 13]], [PALE, STONE, STONE, DARK, DARK, DARK], 8); }
}

/** Museo de la Alfombra: una alfombra a medio desenrollar de 124 m. */
function carpetMuseum(w: Workshop, x: number, y: number): void {
  const map = lienzo(1024, 512, g => {
    const C = ['#7d1f22', '#1d2f52', '#d9b56a', '#efe2c0', '#a8382c', '#2f5a52']; g.fillStyle = C[0]; g.fillRect(0, 0, 1024, 512);
    const rombo = (x: number, y: number, r: number, c: string) => { g.fillStyle = c; g.beginPath(); g.moveTo(x - r, y); g.lineTo(x, y - r * 0.8); g.lineTo(x + r, y); g.lineTo(x, y + r * 0.8); g.fill(); };
    for (const [m, c] of [[0, C[1]], [26, C[2]], [34, C[4]], [70, C[2]], [78, C[0]]] as [number, string][]) { g.fillStyle = c; g.fillRect(0, m, 1024, 512 - 2 * m); }
    for (let i = 0; i < 32; i++) for (const q of [13, 499]) rombo(i * 32 + 16, q, 11, i % 2 ? C[3] : C[2]);
    for (let i = 0; i < 20; i++) for (const q of [52, 460]) { rombo(i * 51.2 + 25, q, 17, C[1]); rombo(i * 51.2 + 25, q, 9, C[3]); }
    for (let i = 0; i < 4; i++) { const u = 128 + i * 256; [[118, C[1]], [100, C[2]], [90, C[4]], [66, C[3]], [54, C[5]], [32, C[2]], [18, C[0]]].forEach(([r, c]) => rombo(u, 256, r as number, c as string)); for (const [a, b] of [[-104, -108], [104, -108], [-104, 108], [104, 108]]) { rombo(u + a, 256 + b, 26, C[2]); rombo(u + a, 256 + b, 17, C[1]); rombo(u + a, 256 + b, 7, C[3]); } }
  });
  const T = new Tira(), pts: P[] = [[34, 0.4], [26, 0.9], [18, 0.5], [9, 0.15], [3, 0]]; for (let i = 0; i <= 44; i++) { const a = -Math.PI / 2 - i / 44 * 5.9, r = 12.6 - i / 44 * 1.6; pts.push([Math.cos(a) * r, 12.7 + Math.sin(a) * r]); }
  let run = 0; const L = 62;
  for (let i = 0; i + 1 < pts.length; i++) { const [a, b] = [pts[i], pts[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [0, (a[0] - b[0]) / l * -1, (b[1] - a[1]) / l]; const nn = i < 4 ? [0, 1, 0] : [0, a[1] + b[1] > 0 ? ((a[1] + b[1]) / 2 - 12.7) / 12 : -1, (a[0] + b[0]) / 2 / 12]; void n; T.quad([-L, a[1], a[0]], [L, a[1], a[0]], [L, b[1], b[0]], [-L, b[1], b[0]], nn, [0, run / 52, 2, run / 52, 2, (run + l) / 52, 0, (run + l) / 52]); run += l; }
  const G = new THREE.Group(); G.add(new THREE.Mesh(T.geo(), propia(new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.85 }), w.u, 0.4)));
  for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.CircleGeometry(11.2, 40), curtain(w.u, { key: 'alfombra', glass: '#24343c', frame: '#c9c2b2', floor: 3.6, bay: 2.4 })); c.position.set(s * (L - 2.5), 12.7, 0); c.rotation.y = s * Math.PI / 2; G.add(c); }
  G.position.set(x, w.ground(x, y), y); G.rotation.y = -3.0; w.add(G, 'alfombra'); w.sol.box('monumento', x, y, 3.0, 124, 26, 0, 25);
}

/** El hotel de la media luna, con las puntas en el agua. */
function crescent(w: Workshop): void {
  const sh = new THREE.Shape(), N = 40, P = (a: number, rx: number, ry: number, cy: number): [number, number] => [Math.cos(a) * rx, cy + Math.sin(a) * ry];
  for (let i = 0; i <= N; i++) { const [a, b] = P(-0.42 + i / N * (Math.PI + 0.84), 74, 118, 48); i ? sh.lineTo(a, b) : sh.moveTo(a, b); }
  for (let i = N; i >= 0; i--) { const [a, b] = P(-0.40 + i / N * (Math.PI + 0.80), 56, 74, 28); sh.lineTo(a, b); }
  const g = new THREE.ExtrudeGeometry(sh, { depth: 24, bevelEnabled: false }).translate(0, 0, -12), m = new THREE.Mesh(g, curtain(w.u, { key: 'luna', glass: '#3c6a83', frame: '#e6eaec', floor: 3.8, bay: 1.8, lit: 0.5 }));
  m.position.set(2267, 0, 540); m.rotation.y = -0.05; w.add(m, 'media-luna'); w.sol.box('torre', 2267, 540, 0.05, 146, 24, 0, 166);
}

/** El paseo marítimo: balaustrada de piedra y farolas de globos a lo largo de la costa. */
function promenade(w: Workshop, s: Site): void {
  const c = s.d.costa[1].filter(q => q[1] < 2100 && q[1] > 860), near = clearance(s), rail: { x: number; y: number; z: number; r: number }[] = [], lamps: { x: number; y: number; z: number; r: number }[] = [];
  let rest = 0, k = 0;
  for (let i = 0; i + 1 < c.length; i++) { const [a, b] = [c[i], c[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), r = Math.atan2(b[1] - a[1], b[0] - a[0]); for (; rest < l; rest += 2.4) { const x = a[0] + (b[0] - a[0]) * rest / l + Math.sin(r) * 1.4, y = a[1] + (b[1] - a[1]) * rest / l - Math.cos(r) * 1.4; if (near(x, y) > s.half + 9) { rail.push({ x, y, z: 0, r }); if (k++ % 9 === 4) lamps.push({ x: x + Math.sin(r) * 4, y: y - Math.cos(r) * 4, z: 0, r }); } } rest -= l; }
  const T = new Tira(), box = (x0: number, x1: number, y0: number, y1: number, d: number) => { for (const e of [1, -1]) T.quad([x0, y0, d * e], [x1, y0, d * e], [x1, y1, d * e], [x0, y1, d * e], [0, 0, e]); T.quad([x0, y1, d], [x1, y1, d], [x1, y1, -d], [x0, y1, -d], [0, 1, 0]); for (const e of [x0, x1]) T.quad([e, y0, d], [e, y0, -d], [e, y1, -d], [e, y1, d], [e === x0 ? -1 : 1, 0, 0]); };
  box(-1.2, 1.2, 0, 0.18, 0.17); box(-1.2, 1.2, 0.84, 0.98, 0.17); box(-1.2, -0.92, 0.18, 1.1, 0.2); for (let i = 0; i < 6; i++) box(-0.72 + i * 0.32, -0.58 + i * 0.32, 0.18, 0.84, 0.07);
  w.copies(T.geo(), grained({ color: '#e2d2ae' }, w.u, { night: 0.5 }), rail, 'balaustrada');
  const post = barras([[[0, 0, 0], [0, 4.6, 0], 0.075], [[-0.7, 4.3, 0], [0.7, 4.3, 0], 0.04], [[0, 0, 0], [0, 0.7, 0], 0.17]], '#1d2422'); w.copies(post.geometry, post.material as THREE.Material, lamps, 'farol-paseo');
  const globe = new THREE.SphereGeometry(0.23, 10, 8), three = [[-0.7, 4.55], [0.7, 4.55], [0, 4.85]].map(([a, b]) => globe.clone().translate(a, b, 0)); for (const g of three) w.copies(g, w.light(0.95, 4, '#fff0d2'), lamps, 'globo-paseo', false);
  for (const q of lamps) w.sol.round('farola', q.x, q.y, 0.2, 0, 5);
}

export function baku(s: Site): Part {
  const w = new Workshop('baku', s.sol, s.u, s.ground);
  w.mats.muralla = grained({}, s.u, { row: 0.44, brick: 0.95, grain: 0.8, night: 0.9, reach: 14 }); w.mats.palacio = grained({}, s.u, { row: 0.7, brick: 1.5, grain: 0.45, night: 0.7, reach: 30 }); w.mats.hueco = new THREE.MeshLambertMaterial({ vertexColors: true });
  cityWall(w, s); maidenTower(w, 722, 1688); flameTowers(w); governmentHouse(w, 1726, 471); carpetMuseum(w, 796, 2399); crescent(w); promenade(w, s);
  // La torre de televisión, en lo alto.
  const O = w.O.en(-28, 3507, w.ground(-28, 3507), 0); O.torno('estuco', 0, 0, 0, [[15, 0], [7.5, 22], [4.6, 90], [3.6, 168], [10.5, 176], [12, 182], [12, 190], [8, 196], [3, 200], [2.4, 236]], [rgb('#d9d6cd'), rgb('#d9d6cd'), rgb('#d9d6cd'), rgb('#9aa4aa'), rgb('#40515c'), rgb('#e4e4e0'), rgb('#9aa4aa'), rgb('#d9d6cd')], 20);
  for (let k = 0; k < 6; k++) O.torno('metal', 0, 0, 236 + k * 12, [[1.6 - k * 0.2, 0], [1.4 - k * 0.2, 12]], k % 2 ? rgb('#e9e9e6') : rgb('#b3261e'), 10);
  w.grupo.add(ridge(s.u, { cx: 900, cy: 1300, r: 5200, from: 2.0, to: 5.2, low: 60, high: 330, seed: 3, tone: '#a89672', haze: 0.52, lights: 1.2 }));
  void smooth;
  return w.done();
}
