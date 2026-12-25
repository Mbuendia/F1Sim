/**
 * [MC1] Zandvoort: dunas de verdad, barrón al viento, la playa y el mar del Norte con sus aerogeneradores, los pabellones de madera, la
 * torre de agua y la iglesia del pueblo.
 */
import * as THREE from 'three';
import { propia, rgb } from './bigParts';
import { clearance, type Site } from './sites';
import { dice, grained, sides, Tira, Workshop, type P, type Part } from './workshop';

type At = { x: number; y: number; z: number; r: number; s?: number; c?: string };

/** Aerogeneradores en el mar: el rotor gira en el sombreado, cada uno a su paso. */
function windFarm(w: Workshop): void {
  const list: At[] = [], r = dice(5); for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) list.push({ x: -4300 - j * 620 + i * 130, y: -2600 + i * 640 + (j % 2) * 300, z: 0, r: 0.35, s: 0.95 + 0.1 * r() });
  const pale = (key: string, spin: boolean) => { const m = new THREE.MeshBasicMaterial({ color: '#f2f4f5', fog: false, side: THREE.DoubleSide }); m.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uTiempo: w.u.uTiempo, uHorizonte: w.u.uHorizonte, uNoche: w.u.uNoche }); sh.vertexShader = 'uniform float uTiempo; varying vec3 vNe;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vNe = normal; ${spin ? '{ float a = uTiempo * 0.9 + instanceMatrix[3].x * 0.37, c = cos(a), s = sin(a); vec2 q = position.yz - vec2(88.0, 0.0); transformed.yz = vec2(88.0, 0.0) + vec2(q.x * c - q.y * s, q.x * s + q.y * c); }' : ''}`); sh.fragmentShader = 'uniform vec3 uHorizonte; uniform float uNoche; varying vec3 vNe;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb * mix(0.80 + 0.2 * vNe.z, 0.06, uNoche), uHorizonte, 0.36);'); }; m.customProgramCacheKey = () => key; return m; };
  w.copies(new THREE.CylinderGeometry(1.7, 2.9, 88, 10).translate(0, 44, 0), pale('mastil', false), list, 'aerogenerador', false);
  const T = new Tira(); for (let k = 0; k < 3; k++) { const a = k * 2.0944, p = (d: number, e: number) => [3.2, 88 + Math.cos(a) * d - Math.sin(a) * e, Math.sin(a) * d + Math.cos(a) * e]; T.quad(p(1.5, -1.6), p(1.5, 1.6), p(18, 2.4), p(18, -1.4), [1, 0, 0.3]); T.quad(p(18, -1.4), p(18, 2.4), p(57, 0.4), p(57, -0.3), [1, 0, 0.3]); } w.copies(T.geo(), pale('rotor', true), list, 'rotor', false);
}

/** Pabellones de playa: cabaña de madera sobre pilotes con terraza acristalada, toldos y banderas. */
function beach(w: Workshop, s: Site): void {
  const c = s.d.costa[0].filter(q => q[1] > -1700 && q[1] < 3000), O = w.O, r = dice(17), T = new Tira(), flags: At[] = [], colors = ['#ff6a13', '#1d3f8a', '#ffffff', '#c8102e', '#f2c230', '#2f8f97']; let rest = 40, k = 0; const M = sides(c).map(q => (q[0] > 0 ? q : [-q[0], -q[1]]));
  for (let i = 0; i + 1 < c.length; i++) {
    const [a, b] = [c[i], c[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l], sgn = n[0] > 0 ? 1 : -1, N = [n[0] * sgn, n[1] * sgn];
    for (const [d0, d1, col] of [[-14, 16, [0.50, 0.43, 0.32]], [16, 104, [0.80, 0.70, 0.52]]] as [number, number, number[]][]) T.quad([a[0] + M[i][0] * d0, 0.12, a[1] + M[i][1] * d0], [b[0] + M[i + 1][0] * d0, 0.12, b[1] + M[i + 1][1] * d0], [b[0] + M[i + 1][0] * d1, 0.12, b[1] + M[i + 1][1] * d1], [a[0] + M[i][0] * d1, 0.12, a[1] + M[i][1] * d1], [0, 1, 0], undefined, col);
    for (; rest < l; rest += 92) {
      const x = a[0] + (b[0] - a[0]) * rest / l + N[0] * 66, y = a[1] + (b[1] - a[1]) * rest / l + N[1] * 66, z = 0.1; if (y < -400 || y > 2700) continue;
      O.en(x, y, z, Math.atan2(-N[1], -N[0])); const L = 11 + r() * 5, wood = rgb(['#8a6a48', '#e9e6dc', '#4a4038', '#a98a5e'][k % 4]); for (let u = -L; u <= L; u += 4) for (const v of [-6, 0, 6, 13]) O.torno('madera', u, v, 0, [[0.16, 0], [0.15, 1.5]], rgb('#5d4b36'), 6);
      O.caja('madera', -L - 1, L + 1, -7, 15, 1.4, 1.7, rgb('#9c8058'), true); O.caja('madera', -L, L, -6, 5, 1.7, 5.2, wood); O.caja('vidrio', -L + 0.6, L - 0.6, 5, 5.05, 2.1, 4.6, rgb('#27363d')); O.caja('madera', -L - 0.7, L + 0.7, -6.8, 6.6, 5.2, 5.6, rgb('#d9d4c6'), true); O.caja('madera', -L * 0.4, L * 0.4, -5, 2, 5.6, 7.6, wood); for (let u = -L; u <= L; u += 2.6) O.caja('vidrio', u, u + 2.5, 14.6, 14.66, 1.7, 3.2, rgb('#5d7680')); O.solido(w.sol, 'pabellon', -L, L, -7, 15, 0, 7.6);
      for (const u of [-L - 3, L + 3]) { const q = O.p(u, 12, 0); flags.push({ x: q[0], y: q[2], z, r: 0.35, c: colors[(k + (u > 0 ? 1 : 0)) % 6] }); } k++;
    }
    rest -= l;
  }
  const sand = new THREE.Mesh(T.geo(), grained({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 }, s.u, { grain: 0.45 })); sand.renderOrder = -9.5; w.add(sand, 'playa', false);
  w.copies(new THREE.CylinderGeometry(0.05, 0.07, 9, 6).translate(0, 4.5, 0), new THREE.MeshStandardMaterial({ color: '#e9ebec' }), flags.map(q => ({ ...q, c: undefined })), 'mastil-playa'); w.copies(banner(), wave(w), flags, 'bandera');
}
const banner = () => { const g = new THREE.PlaneGeometry(2.6, 1.6, 8, 2).translate(1.35, 8.1, 0); return g; };
function wave(w: Workshop): THREE.Material {
  const m = new THREE.MeshLambertMaterial({ color: '#ffffff', side: THREE.DoubleSide }); m.onBeforeCompile = sh => { sh.uniforms.uTiempo = w.u.uTiempo; sh.vertexShader = 'uniform float uTiempo;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n { float k = position.x / 2.6; transformed.z += sin(position.x * 2.6 - uTiempo * 6.0 + instanceMatrix[3].x) * 0.22 * k; transformed.y += sin(position.x * 1.7 - uTiempo * 4.0) * 0.08 * k; }'); }; m.customProgramCacheKey = () => 'bandera'; return m;
}

/** Banderas naranjas en lo alto de las gradas y del paddock. */
function orange(w: Workshop, s: Site): void {
  const near = clearance(s), list: At[] = [], axis = s.axis as { x: number; y: number; angle: number }[], r = dice(23);
  for (const it of s.items.filter(q => q.kind === 'grandstand')) { const C = Math.cos(it.heading), S = Math.sin(it.heading); for (const u of [-0.46, 0, 0.46]) { const x = it.x + C * it.length * u, y = it.y + S * it.length * u; let q = axis[0], d = 1e9; for (let i = 0; i < axis.length; i += 6) { const e = Math.hypot(axis[i].x - x, axis[i].y - y); if (e < d) { d = e; q = axis[i]; } } const a = Math.atan2(y - q.y, x - q.x), X = x + Math.cos(a) * (it.width / 2 + 1.6), Y = y + Math.sin(a) * (it.width / 2 + 1.6); if (near(X, Y) > s.half + 10 && !s.covers(X, Y, 1.5, 0, 14)) list.push({ x: X, y: Y, z: w.ground(X, Y) + 3.5, r: 0.35, c: ['#ff6a13', '#ff6a13', '#c8102e', '#ff8c33', '#1d3f8a'][Math.floor(r() * 5)] }); } }
  w.copies(new THREE.CylinderGeometry(0.05, 0.07, 12.5, 6).translate(0, 2.75, 0), new THREE.MeshStandardMaterial({ color: '#e9ebec' }), list.map(q => ({ ...q, c: undefined })), 'mastil-grada'); w.copies(banner(), wave(w), list, 'bandera-grada'); for (const q of list) w.sol.round('poste', q.x, q.y, 0.1, q.z - 3.5, q.z + 9);
}

export function zandvoort(s: Site): Part {
  const w = new Workshop('zandvoort', s.sol, s.u, s.ground), O = w.O, BRICK = rgb('#9a5a40'), SLATE = rgb('#4c5258'), CREAM = rgb('#e6dfce');
  w.mats.madera = grained({}, s.u, { grain: 0.7, night: 0.25 }); w.mats.ladrillo = grained({}, s.u, { row: 0.24, brick: 0.5, grain: 0.5, night: 0.4 });
  windFarm(w); beach(w, s); orange(w, s);
  // Torre de agua, con el mirador en lo alto.
  O.en(-568, 2328, 0, 0.4); O.torno('ladrillo', 0, 0, 0, [[9, 0], [7.6, 6], [7.2, 27], [9.6, 30], [9.6, 39], [10.2, 39.4], [10.2, 40.2]], [BRICK, BRICK, CREAM, BRICK, CREAM, CREAM], 12); O.torno('vidrio', 0, 0, 40.2, [[8.8, 0], [8.8, 3.6]], rgb('#2c3b42'), 12); O.torno('estuco', 0, 0, 43.8, [[10, 0], [9.6, 0.8], [0.6, 5.8], [0.2, 12]], SLATE, 12); for (let k = 0; k < 12; k++) { const a = (k + 0.5) / 12 * 6.283; for (const h of [10, 18, 33]) O.torno('vidrio', Math.cos(a) * (h === 33 ? 9.4 : 7.2), Math.sin(a) * (h === 33 ? 9.4 : 7.2), h, [[0.5, 0], [0.5, 2.4]], rgb('#27343a'), 6); } w.sol.round('torre', -568, 2328, 10, 0, 55);
  // Iglesia del pueblo.
  O.en(-164, 2316, 0, 1.2); O.caja('ladrillo', -7, 7, -28, 10, 0, 11, BRICK); const ridgeTop = 19; for (const e of [-1, 1]) { const T = O.m('estuco'); T.quad(O.p(7.6 * e, -28.5, 10.6), O.p(7.6 * e, 10.5, 10.6), O.p(0, 10.5, ridgeTop), O.p(0, -28.5, ridgeTop), O.n(0.75 * e, 0, 0.66), undefined, SLATE); } for (const v of [-28, 10]) O.m('ladrillo').quad(O.p(-7, v, 11), O.p(7, v, 11), O.p(0, v, 18.8), O.p(0, v, 18.8), O.n(0, v > 0 ? 1 : -1), undefined, BRICK);
  O.caja('ladrillo', -4.2, 4.2, 9.5, 18, 0, 25, BRICK); O.caja('estuco', -4.7, 4.7, 9, 18.5, 25, 25.8, CREAM); O.torno('estuco', 0, 13.75, 25.8, [[6.4, 0], [3.0, 7], [0.3, 21]], SLATE, 4, Math.PI / 4); O.torno('metal', 0, 13.75, 46.8, [[0.12, 0], [0.4, 0.8], [0.05, 2.6]], rgb('#d9ac4a'), 8); for (const u of [-2.2, 0, 2.2]) O.caja('vidrio', u - 0.5, u + 0.5, 18, 18.05, 17, 22, rgb('#1f2a30')); w.sol.box('monumento', -164, 2316, 1.2, 46, 15, 0, 19);
  // El suelo del pueblo: calles de ladrillo y aceras, no arena.
  const town = new THREE.Shape(([[-330, 1330], [760, 1330], [760, 3000], [-1000, 3000], [-800, 2560], [-560, 1960]] as P[]).map(([x, y]) => new THREE.Vector2(x, -y))), floor = new THREE.Mesh(new THREE.ShapeGeometry(town).rotateX(-Math.PI / 2), grained({ color: '#8f8377', vertexColors: false, polygonOffset: true, polygonOffsetFactor: -1 }, s.u, { grain: 0.7 })); floor.position.y = 0.06; floor.renderOrder = -9.6; w.add(floor, 'suelo-pueblo', false);
  void propia;
  return w.done();
}
