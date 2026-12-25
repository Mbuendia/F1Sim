/**
 * [MC] Taller común de lo propio de cada circuito: un marco para levantar piezas, sus materiales con grano y su luz de noche, y las
 * formas que se repiten (noria, tira de luz, malla de alturas). Lo especial de cada sitio está en su módulo.
 */
import * as THREE from 'three';
import { barniz, luzMat, propia } from './bigParts';
import { Obra } from './monacoPlaces';
import { barras, lienzo, Tira } from './pieces';
import type { Solids } from './solids';
import { carve } from './surfaceMaps';
import type { Uniforms } from './uniforms';

export type P = [number, number];
export interface Q { x: number; y: number }
export interface Part { grupo: THREE.Group; luz?(night: boolean): void }

/** Hacia dónde mira cada punto de una línea: las franjas pegadas a ella no se abren en los quiebros. */
export const sides = (p: readonly P[]): P[] => p.map((_, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
export const within = (p: readonly P[], x: number, y: number): boolean => {
  let ok = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) ok = !ok;
  return ok;
};
export const smooth = (a: number, b: number, v: number): number => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const hash = (i: number, j: number) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Ruido suave entre 0 y 1. */
export const noise = (x: number, y: number): number => {
  const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
};

/** Piedra, hormigón o estuco: el grano sale del ruido común, con hiladas cada `row` metros y luz de abajo de noche. */
export function grained(p: THREE.MeshStandardMaterialParameters, u: Uniforms, o: { grain?: number; row?: number; brick?: number; night?: number; reach?: number } = {}): THREE.MeshStandardMaterial {
  const { grain = 0.4, row = 0, brick = 0, night = 0, reach = 40 } = o, m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, ...p });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uRuido: u.uRuido, uNoche: u.uNoche });
    sh.vertexShader = 'varying vec3 vPg;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vPg = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'uniform sampler2D uRuido; uniform float uNoche; varying vec3 vPg;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
 { vec3 Ng = normalize(cross(dFdx(vPg), dFdy(vPg))); float techo = step(0.7, abs(Ng.y)); vec2 q = mix(vec2(vPg.x * -Ng.z + vPg.z * Ng.x, vPg.y), vPg.xz, techo);
   vec4 g1 = texture2D(uRuido, q * 0.31), g2 = texture2D(uRuido, q * 0.037 + 0.3), g3 = texture2D(uRuido, vec2(q.x * 0.19, q.y * 0.009));
   float k = mix(1.0, (0.70 + 0.6 * g1.r) * (0.80 + 0.4 * g2.g) * (0.86 + 0.28 * g3.r), ${grain.toFixed(2)});
   ${row > 0 ? `float cerca = smoothstep(140.0, 25.0, length(cameraPosition - vPg)) * (1.0 - techo), fila = floor(q.y / ${row.toFixed(2)}), jy = abs(fract(q.y / ${row.toFixed(2)}) - 0.5); float jx = ${brick > 0 ? `abs(fract(q.x / ${brick.toFixed(2)} + 0.5 * mod(fila, 2.0)) - 0.5)` : '0.0'};
   k *= 1.0 - 0.42 * cerca * max(smoothstep(0.44, 0.49, jy), smoothstep(${(0.5 - 0.03 / Math.max(0.1, brick)).toFixed(3)}, 0.497, jx)); k *= 1.0 + 0.20 * cerca * (fract(sin(dot(vec2(fila, floor(q.x / ${(brick || 9).toFixed(2)} + 0.5 * mod(fila, 2.0))), vec2(12.9, 78.2))) * 4375.5) - 0.5);` : ''}
   diffuseColor.rgb *= k; }`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
 totalEmissiveRadiance += diffuseColor.rgb * uNoche * ${night.toFixed(3)} * (0.25 + 0.75 * exp(-max(0.0, vPg.y) / ${reach.toFixed(1)}));`);
    carve(sh, u.uRelieve, 'hormigon', 0.2 + 0.7 * grain);
  };
  m.customProgramCacheKey = () => `grano${grain}/${row}/${brick}/${night}/${reach}/${u.uRelieve ? 1 : 0}`;
  return m;
}

/** Montaje de lo propio de un circuito. */
export class Workshop {
  readonly grupo = new THREE.Group();
  readonly O = new Obra();
  readonly mats: Record<string, THREE.Material> = {};
  private readonly luces: THREE.MeshBasicMaterial[] = [];
  private readonly extra: ((night: boolean) => void)[] = [];
  constructor(readonly name: string, readonly sol: Solids, readonly u: Uniforms, readonly ground: (x: number, y: number) => number) {
    this.grupo.name = `mundo-${name}`;
    this.mats.vidrio = barniz({ vertexColors: true, roughness: 0.1 }, u, 0.12, 0.35);
    this.mats.metal = propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.45 }), u, 0.08, 0, 'chapa');
    this.mats.piedra = grained({}, u, { row: 0.55, brick: 1.2, night: 0.5 });
    this.mats.estuco = grained({}, u, { grain: 0.3, night: 0.5 });
  }
  /** Material de luz: `day` y `night`, cuánto brilla. */
  light(day: number, night: number, color: string): THREE.MeshBasicMaterial { const m = luzMat(day, night, color); this.luces.push(m); return m; }
  onNight(f: (night: boolean) => void): void { this.extra.push(f); }
  add<T extends THREE.Object3D>(o: T, name: string, shadow = true): T {
    o.name = `mundo-${name}`;
    o.traverse(q => { const m = q as THREE.Mesh; if (!m.isMesh) return; const mat = m.material as THREE.Material; m.castShadow = shadow && !mat.transparent && mat.type !== 'MeshBasicMaterial'; m.receiveShadow = true; });
    this.grupo.add(o);
    return o;
  }
  /** Copias de una pieza. */
  copies(g: THREE.BufferGeometry, m: THREE.Material, list: { x: number; y: number; z: number; r?: number; s?: number; sy?: number; c?: string }[], name: string, shadow = true): THREE.InstancedMesh | null {
    if (!list.length) return null;
    const im = new THREE.InstancedMesh(g, m, list.length), M = new THREE.Object3D(), C = new THREE.Color();
    list.forEach((q, i) => { M.position.set(q.x, q.z, q.y); M.rotation.set(0, -(q.r ?? 0), 0); M.scale.set(q.s ?? 1, (q.s ?? 1) * (q.sy ?? 1), q.s ?? 1); M.updateMatrix(); im.setMatrixAt(i, M.matrix); if (q.c) im.setColorAt(i, C.set(q.c)); });
    im.computeBoundingSphere();
    return this.add(im, name, shadow);
  }
  bars(list: [number[], number[], number][], color: string, name: string, night = 0, at?: { x: number; y: number; z: number; r: number }): THREE.Mesh {
    const b = barras(list, color);
    if (night) b.material = propia(b.material as THREE.Material, this.u, night) as never;
    if (at) { b.position.set(at.x, at.z, at.y); b.rotation.y = -at.r; }
    return this.add(b, name);
  }
  done(): Part {
    this.O.mallas(this.mats, this.grupo, this.name);
    return { grupo: this.grupo, luz: night => { for (const l of this.luces) l.userData.set(night); for (const f of this.extra) f(night); } };
  }
}

/** Cinta de luz a lo largo de un contorno, a la altura `z`. */
export function ribbon(T: Tira, p: readonly P[], z: number, h: number, out = 0.15, closed = true): void {
  const area = p.reduce((s, q, i) => { const n = p[(i + 1) % p.length]; return s + q[0] * n[1] - n[0] * q[1]; }, 0), k = area > 0 ? 1 : -1;
  for (let i = 0; i < p.length - (closed ? 0 : 1); i++) {
    const a = p[i], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 0.2) continue;
    const n = [(b[1] - a[1]) / l * k, 0, -(b[0] - a[0]) / l * k], x = n[0] * out, y = n[2] * out;
    T.quad([a[0] + x, z, a[1] + y], [b[0] + x, z, b[1] + y], [b[0] + x, z + h, b[1] + y], [a[0] + x, z + h, a[1] + y], n, [0, 0, l / h, 0, l / h, 1, 0, 1]);
  }
}

/** Noria gigante: dos aros de celosía, tirantes, patas y cabinas encendidas. */
export function wheel(w: Workshop, o: { x: number; y: number; heading: number; R: number; low: number; cabins: number; ring: string; second: string; steel: string }): void {
  const G = new THREE.Group(), { R } = o, y0 = o.low + R, N = 48, l: [number[], number[], number][] = [], c: [number[], number[], number][] = [];
  const q = (k: number, r: number, z: number) => [Math.cos(k / N * 6.28319) * r, y0 + Math.sin(k / N * 6.28319) * r, z];
  for (let k = 0; k < N; k++) {
    for (const z of [-1.3, 1.3]) l.push([q(k, R, z), q(k + 1, R, z), 0.3], [q(k, R, z), q(k + 0.5, R - 2.4, 0), 0.1], [q(k + 0.5, R - 2.4, 0), q(k + 1, R, z), 0.1]);
    l.push([q(k, R - 2.4, 0), q(k + 1, R - 2.4, 0), 0.2]);
    c.push([q(k, R - 2.4, 0), [0, y0, k % 2 ? 3.5 : -3.5], 0.06]);
  }
  for (const s of [-1, 1]) for (const x of [-R * 0.42, R * 0.42]) l.push([[x, 0, s * 13], [0, y0, s * 4.5], 1.2]);
  for (const [list, col, night] of [[l, o.steel, 0.55], [c, '#c9d2da', 0.35]] as [typeof l, string, number][]) { const b = barras(list, col); b.material = propia(b.material as THREE.Material, w.u, night) as never; G.add(b); }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.4, 11, 20).rotateX(Math.PI / 2), w.mats.metal); hub.position.y = y0; hub.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(hub.geometry.attributes.position.count * 3).fill(0.8), 3)); G.add(hub);
  const pods = new THREE.InstancedMesh(new THREE.SphereGeometry(3.1, 16, 12), barniz({ color: '#3d5266', roughness: 0.1 }, w.u, 0.14, 1.0), o.cabins), glow = new THREE.InstancedMesh(new THREE.CylinderGeometry(3.12, 3.12, 1.1, 16, 1, true), w.light(0.8, 2.6, '#ffe6c0'), o.cabins), M = new THREE.Matrix4();
  for (let k = 0; k < o.cabins; k++) { const a = k / o.cabins * 6.28319; M.makeTranslation(Math.cos(a) * (R + 3.6), y0 + Math.sin(a) * (R + 3.6), 0); pods.setMatrixAt(k, M); glow.setMatrixAt(k, M); }
  pods.computeBoundingSphere(); glow.computeBoundingSphere(); G.add(pods, glow);
  for (const [r, col, z] of [[R + 0.3, o.ring, 1.7], [R + 0.3, o.ring, -1.7], [R - 2.8, o.second, 0]] as [number, string, number][]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.32, 6, 140), w.light(0.7, 4.4, col)); t.position.set(0, y0, z); G.add(t); }
  w.sol.box('noria', o.x, o.y, o.heading, 2 * R, 5, y0 - R, y0 + R);
  for (const s of [-1, 1]) for (const x of [-R * 0.42, R * 0.42]) { const C = Math.cos(o.heading), S = Math.sin(o.heading); w.sol.round('noria', o.x + x * C - s * 13 * S, o.y + x * S + s * 13 * C, 1.6, 0, y0 * 0.5); }
  G.position.set(o.x, w.ground(o.x, o.y), o.y); G.rotation.y = -o.heading;
  w.add(G, 'noria');
}

/** Rejilla con la distancia a lo que se ha marcado: sirve para que el terreno respete pista, boxes, gradas y casas. */
export class Field {
  readonly nx: number; readonly ny: number; readonly d: Float32Array;
  constructor(readonly x0: number, readonly y0: number, x1: number, y1: number, readonly cell: number) { this.nx = Math.ceil((x1 - x0) / cell) + 1; this.ny = Math.ceil((y1 - y0) / cell) + 1; this.d = new Float32Array(this.nx * this.ny).fill(1e6); }
  /** Marca un punto: ahí la distancia es −r (dentro) y crece hacia fuera. */
  mark(x: number, y: number, r = 0): void {
    const i = Math.round((x - this.x0) / this.cell), j = Math.round((y - this.y0) / this.cell);
    if (i >= 0 && j >= 0 && i < this.nx && j < this.ny) { const k = j * this.nx + i; this.d[k] = Math.min(this.d[k], -r); }
  }
  line(p: readonly Q[], r = 0): void { for (let i = 0; i + 1 < p.length; i++) { const n = Math.max(1, Math.ceil(Math.hypot(p[i + 1].x - p[i].x, p[i + 1].y - p[i].y) / this.cell)); for (let k = 0; k <= n; k++) this.mark(p[i].x + (p[i + 1].x - p[i].x) * k / n, p[i].y + (p[i + 1].y - p[i].y) * k / n, r); } }
  area(p: readonly P[], r = 0): void {
    const ys = p.map(q => q[1]), c = this.cell, j0 = Math.max(0, Math.ceil((Math.min(...ys) - this.y0) / c)), j1 = Math.min(this.ny - 1, Math.floor((Math.max(...ys) - this.y0) / c));
    // Fila a fila: los cortes del contorno con cada una, y dentro lo que cae entre cada dos.
    for (let j = j0; j <= j1; j++) {
      const y = this.y0 + j * c, cuts: number[] = [];
      for (let i = 0, k = p.length - 1; i < p.length; k = i++) if ((p[i][1] > y) !== (p[k][1] > y)) cuts.push(((p[k][0] - p[i][0]) * (y - p[i][1]) / (p[k][1] - p[i][1]) + p[i][0] - this.x0) / c);
      cuts.sort((a, b) => a - b);
      for (let q = 0; q + 1 < cuts.length; q += 2) for (let i = Math.max(0, Math.ceil(cuts[q])), e = Math.min(this.nx - 1, Math.floor(cuts[q + 1])); i <= e; i++) { const k = j * this.nx + i; if (this.d[k] > -r) this.d[k] = -r; }
    }
    this.line([...p, p[0]].map(q => ({ x: q[0], y: q[1] })), r);
  }
  /** Extiende las distancias (dos pasadas). */
  spread(): this {
    const { nx, ny, d, cell: c } = this, g = c * Math.SQRT2;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; let m = d[k]; if (i) m = Math.min(m, d[k - 1] + c); if (j) { m = Math.min(m, d[k - nx] + c); if (i) m = Math.min(m, d[k - nx - 1] + g); if (i < nx - 1) m = Math.min(m, d[k - nx + 1] + g); } d[k] = m; }
    for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i; let m = d[k]; if (i < nx - 1) m = Math.min(m, d[k + 1] + c); if (j < ny - 1) { m = Math.min(m, d[k + nx] + c); if (i < nx - 1) m = Math.min(m, d[k + nx + 1] + g); if (i) m = Math.min(m, d[k + nx - 1] + g); } d[k] = m; }
    return this;
  }
  at(x: number, y: number): number {
    const u = Math.min(this.nx - 1.001, Math.max(0, (x - this.x0) / this.cell)), v = Math.min(this.ny - 1.001, Math.max(0, (y - this.y0) / this.cell)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * this.nx + i, d = this.d;
    return (d[k] * (1 - a) + d[k + 1] * a) * (1 - b) + (d[k + this.nx] * (1 - a) + d[k + this.nx + 1] * a) * b;
  }
}

/** Material de pantalla de luces: `body` escribe `vec3 c` a partir de `vUv` (0–1), `t` (segundos) y `vPl` (posición propia). */
export function screen(u: Uniforms, key: string, body: string, o: { day?: number; night?: number; side?: THREE.Side; transparent?: boolean; additive?: boolean; head?: string; vertex?: string } = {}): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: '#ffffff', side: o.side ?? THREE.FrontSide, transparent: o.transparent ?? false, depthWrite: !(o.transparent ?? false), ...(o.additive ? { blending: THREE.AdditiveBlending } : {}) });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uTiempo: u.uTiempo, uNoche: u.uNoche, uRuido: u.uRuido });
    sh.vertexShader = 'varying vec2 vUs; varying vec3 vPl; uniform float uTiempo, uNoche;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vUs = uv; vPl = position; ${o.vertex ?? ''}`);
    sh.fragmentShader = `varying vec2 vUs; varying vec3 vPl; uniform float uTiempo, uNoche; uniform sampler2D uRuido;\n${o.head ?? ''}\n` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n { vec3 c = vec3(0.0); float a = 1.0, t = uTiempo; ${body}\n diffuseColor.rgb = c * mix(${(o.day ?? 0.8).toFixed(3)}, ${(o.night ?? 1.5).toFixed(3)}, uNoche); diffuseColor.a = a; }`);
  };
  m.customProgramCacheKey = () => `pantalla:${key}`;
  return m;
}
export { barras, lienzo, Tira };
