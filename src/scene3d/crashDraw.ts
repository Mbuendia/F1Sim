/**
 * [AV8] El dibujo del choque: una sola malla repetida para todas las placas; una sola nube de puntos para polvo, piedras, agua, humo,
 * trocitos y chispas (la mueve la tarjeta gráfica con el reloj); la chapa del propio coche, que se abolla donde da, con su alerón
 * partido en dos; y los neumáticos o bloques de la barrera, que se hunden.
 */
import * as THREE from 'three';
import { solidNormals } from './normals';
import { poseAt, type CrashPlan, type Debris, type Hit, type Pose } from './crashPath';
import type { CrashSite, Floor } from './crashSite';

/** Una placa de carbono rota: contorno irregular, apenas curvada. */
function shard(): THREE.BufferGeometry {
  const c = [[1, 0.35], [0.55, 0.95], [-0.2, 0.7], [-0.85, 1], [-1, -0.1], [-0.6, -0.55], [-0.75, -1], [0.3, -0.8], [0.85, -0.6]], pos: number[] = [], tall = (x: number, z: number) => 0.9 * (x * x - 0.3) + 0.5 * x * z, idx: number[] = [], n = c.length;
  for (const y of [1, -1]) { pos.push(0, tall(0, 0) + y * 0.5, 0); for (const [x, z] of c) pos.push(x, tall(x, z) + y * 0.5, z); }
  for (let i = 0; i < n; i++) { const a = 1 + i, b = 1 + (i + 1) % n, o = n + 1; idx.push(0, b, a, o, o + a, o + b, a, b, o + a, b, o + b, o + a); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const f = g.toNonIndexed(); g.dispose(); solidNormals(f); return f;
}
const NONE = new THREE.Matrix4().makeScale(0, 0, 0);
/** Las placas de todos los choques a la vez, con sitio para `slots`. */
export function createShards(slots: number) {
  const mesh = new THREE.InstancedMesh(shard(), new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.1, side: THREE.DoubleSide }), slots), free = Array.from({ length: slots }, (_, i) => slots - 1 - i), tint = new THREE.Color();
  mesh.name = 'choque-trozos'; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  for (let i = 0; i < slots; i++) { mesh.setMatrixAt(i, NONE); mesh.setColorAt(i, tint.setScalar(0.02)); }
  const M = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  return {
    mesh,
    get used() { return slots - free.length; },
    /** Un sitio para una placa (-1: no queda), del color de la livery o de carbono. */
    take(d: Debris, paint: string, rng: () => number): number { const i = free.pop() ?? -1; if (i >= 0) { mesh.setColorAt(i, d.kind === 'pintura' ? tint.set(paint) : tint.setScalar(0.012 + rng() * 0.03)); mesh.instanceColor!.needsUpdate = true; } return i; },
    put(i: number, d: Debris, t: number): void { if (t < d.born) mesh.setMatrixAt(i, NONE); else { readDebris(d, t, p, q); mesh.setMatrixAt(i, M.compose(p, q, s.set(...d.half))); } mesh.instanceMatrix.needsUpdate = true; },
    drop(i: number): void { mesh.setMatrixAt(i, NONE); mesh.instanceMatrix.needsUpdate = true; free.push(i); },
    dispose(): void { mesh.removeFromParent(); mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); mesh.dispose(); },
  };
}
const e1 = new THREE.Vector3(), q1 = new THREE.Quaternion(), RATE = 60;
/** Dónde está un trozo en el segundo `t`. */
export function readDebris(d: Debris, t: number, p: THREE.Vector3, q: THREE.Quaternion): void {
  const last = d.pos.length / 3 - 1, f = Math.min(last - 1e-3, Math.max(0, t * RATE)), i = Math.floor(f), u = f - i;
  p.fromArray(d.pos, i * 3).lerp(e1.fromArray(d.pos, i * 3 + 3), u); q.fromArray(d.rot, i * 4).slerp(q1.fromArray(d.rot, i * 4 + 4), u);
}

const VERT = `
attribute vec3 vel; attribute vec4 fate; attribute vec4 shape; attribute vec3 tint; uniform float uT, uPx; varying vec4 vC; varying float vSeed, vKind;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() { float t = uT - fate.x, life = fate.y; vC = vec4(0.0); vSeed = fate.z; vKind = shape.w;
  if (t < 0.0 || t > life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  float k = shape.z; vec3 p = position + vel * (1.0 - exp(-k * t)) / k;
  // Las piedras caen y se quedan donde caen.
  if (fate.w > 0.0) { float fall = (vel.y + sqrt(max(0.0, vel.y * vel.y + 2.0 * fate.w * 0.02))) / fate.w, s = min(t, fall); p = position + vel * (1.0 - exp(-k * s)) / k; p.y = position.y + vel.y * s - fate.w * s * s * 0.5; }
  float u = t / life; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
  gl_PointSize = min(900.0, (shape.x + shape.y * (1.0 - exp(-1.6 * t))) * uPx / max(0.5, -mv.z));
  vC = vec4(tint, vKind > 0.5 ? smoothstep(0.0, 0.08, u) * pow(1.0 - u, 1.7) : 1.0 - smoothstep(0.85, 1.0, u)); }`;
const FRAG = `
uniform float uLight; varying vec4 vC; varying float vSeed, vKind;
#include <common>
#include <logdepthbuf_pars_fragment>
float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1)) + vSeed * 17.0) * 43758.5); }
float r(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() { if (vC.a <= 0.0) discard;
  #include <logdepthbuf_fragment>
  vec2 q = gl_PointCoord * 2.0 - 1.0; float d = length(q), a, cover = 1.0; vec3 c = vC.rgb;
  if (vKind > 1.5) { a = (1.0 - smoothstep(0.1, 1.0, d)) * vC.a; c *= 2.0; cover = 0.0; }
  else if (vKind > 0.5) { float n = r(q * 2.2 + 3.0) * 0.6 + r(q * 5.0) * 0.4; a = smoothstep(1.0, 0.15, d + (n - 0.5) * 0.75) * vC.a * 0.3; c *= uLight * (0.86 + 0.28 * n - q.y * 0.1); }
  else { if (d > 0.95) discard; a = vC.a; c *= uLight * (0.7 - q.y * 0.35); }
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * cover); // El revelado va antes de mezclar: si no, en calidad media el polvo se quema.
}`;
const TINT: Record<Floor, readonly number[]> = { grava: [0.62, 0.52, 0.38], hierba: [0.36, 0.3, 0.2], asfalto: [0.74, 0.75, 0.78], agua: [0.7, 0.75, 0.8] };
const WIDE = 17, FIELDS = [['position', 3], ['vel', 3], ['fate', 4], ['shape', 4], ['tint', 3]] as const;

/** Polvo y piedras donde pisa grava o hierba, humo donde resbala en asfalto y chispas donde roza el muro: los más nuevos tapan a los más viejos. */
export function createDust(room: number, much: number) {
  const data = new THREE.InterleavedBuffer(new Float32Array(room * WIDE).fill(0), WIDE), g = new THREE.BufferGeometry(); data.setUsage(THREE.DynamicDrawUsage);
  let at = 0; for (const [name, size] of FIELDS) { g.setAttribute(name, new THREE.InterleavedBufferAttribute(data, size, at)); at += size; }
  const u = { uT: { value: 0 }, uPx: { value: 800 }, uLight: { value: 1 } }, m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const points = new THREE.Points(g, m), size = new THREE.Vector2(); points.name = 'choque-polvo'; points.frustumCulled = false; points.renderOrder = 5; g.userData.used = 0;
  points.onBeforeRender = (renderer, _scene, camera) => { u.uPx.value = renderer.getDrawingBufferSize(size).y / 2 * (camera as THREE.PerspectiveCamera).projectionMatrix.elements[5]; };
  let next = 0, from = -1, until = -1, now = 0;
  const add = (x: number, z: number, y: number, vx: number, vz: number, vy: number, life: number, fall: number, big: number, grows: number, drag: number, kind: number, seed: number, c: readonly number[], k = 1) => {
    if (from < 0) from = next; data.array.set([x, z, y, vx, vz, vy, now, life, seed, fall, big, grows, drag, kind, c[0] * k, c[1] * k, c[2] * k], next * WIDE); next = (next + 1) % room; g.userData.used++; until = Math.max(until, now + life);
  };
  return {
    points,
    /** Lo que levanta un coche al ir de una posición a la siguiente (`dt` segundos después). `wet`: agua en la pista (0–1). `locked`: va con las ruedas bloqueadas. `rest`: lo que sobró de la anterior. */
    trail(a: Pose, b: Pose, dt: number, s: CrashSite, rng: () => number, wet: number, locked: boolean, rest: number): number {
      if (b.v < 1.5 || dt <= 0) return rest;
      const r = (lo: number, hi: number) => lo + (hi - lo) * rng(), vx = (b.x - a.x) / dt, vy = (b.y - a.y) / dt, across = Math.max(locked ? 0.55 : 0, Math.abs(Math.sin(Math.atan2(vy, vx) - b.a))), spray = wet > 0.25, soft = b.floor !== 'asfalto', z = s.heightAt(b.x, b.y), k = dt * RATE;
      rest += (soft ? b.v * (b.floor === 'grava' ? 0.2 : 0.12) : b.v * (Math.max(0, across - 0.12) * 0.1 + (spray ? 0.05 + across * 0.06 : 0))) * much * k;
      while (rest > 1) {
        rest--; const u = rng() < (locked ? 0.8 : spray ? 0.2 : 0.5) ? 1.7 : -1.6, q = r(-0.9, 0.9), x = b.x + u * Math.cos(b.a) - q * Math.sin(b.a), y = b.y + u * Math.sin(b.a) + q * Math.cos(b.a);
        add(x, z + 0.15, y, vx * r(0.1, 0.5) + r(-2, 2), r(0.6, soft ? 3.6 : 1.4), vy * r(0.1, 0.5) + r(-2, 2), r(1.4, soft ? 4.2 : 2.6), 0, r(0.4, 0.9), soft ? r(2.4, 5) : spray ? r(2.6, 5) : r(1.6, 3.4), 1.7, 1, rng(), TINT[spray && !soft ? 'agua' : b.floor], r(0.9, 1.1));
        if (soft) for (let j = 0; j < (b.floor === 'grava' ? 9 : 3) * much; j++) add(x + r(-0.3, 0.3), z + 0.02, y + r(-0.3, 0.3), vx * r(0.1, 0.75) + r(-3.5, 3.5), r(0.8, 6), vy * r(0.1, 0.75) + r(-3.5, 3.5), 40, 9.81, r(0.035, 0.1), 0, 0.5, 0, rng(), TINT[b.floor], r(0.6, 1.25));
      }
      return rest;
    },
    /** Las chispas, el polvo y los trocitos de un golpe, que se quedan en el suelo. */
    burst(h: Hit, v: { x: number; y: number }, paint: THREE.Color, rng: () => number): void {
      const r = (lo: number, hi: number) => lo + (hi - lo) * rng();
      for (let j = 0; j < (h.scrape ? 10 : 26) * much; j++) add(h.x, h.z + r(-0.25, 0.1), h.y, v.x * r(0.3, 0.9) + h.nx * r(0, 4) + r(-1.5, 1.5), r(0.2, 3.5), v.y * r(0.3, 0.9) + h.ny * r(0, 4) + r(-1.5, 1.5), r(0.15, 0.6), 9.81, 0.07, 0, 1.2, 2, rng(), [1, 0.6, 0.22]);
      if (!h.scrape) for (let j = 0; j < Math.min(90, 12 + h.strength * 4) * much; j++) add(h.x + h.nx * 0.2, h.z + r(-0.1, 0.4), h.y + h.ny * 0.2, v.x * r(0, 0.6) + h.nx * r(0.3, 5) + r(-3, 3), r(0.4, 4.2), v.y * r(0, 0.6) + h.ny * r(0.3, 5) + r(-3, 3), 90, 9.81, r(0.03, 0.1), 0, 0.7, 0, rng(), rng() < 0.65 ? [0.03, 0.03, 0.035] : paint.toArray());
      if (!h.scrape) for (let j = 0; j < 7 * much; j++) add(h.x, h.z, h.y, h.nx * r(0.5, 4) + v.x * 0.2 + r(-1.5, 1.5), r(0.3, 2.4), h.ny * r(0.5, 4) + v.y * 0.2 + r(-1.5, 1.5), r(0.8, 2), 0, 0.5, r(1.2, 2.6), 2, 1, rng(), [0.5, 0.5, 0.52]);
    },
    /** Se retira todo lo que queda. */
    clear(): void { data.array.fill(0); data.clearUpdateRanges(); data.needsUpdate = true; until = next = 0; from = -1; g.userData.used = 0; },
    frame(clock: number, light: number): void {
      if (from >= 0) { data.clearUpdateRanges(); if (next > from) data.addUpdateRange(from * WIDE, (next - from) * WIDE); data.needsUpdate = true; from = -1; }
      now = u.uT.value = clock; u.uLight.value = light; points.visible = until > clock;
    },
    dispose(): void { points.removeFromParent(); g.dispose(); m.dispose(); g.userData.used = 0; },
  };
}

type Car = THREE.Object3D | null;
const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), m0 = new THREE.Matrix4(), m1 = new THREE.Matrix4();
/** Otra malla con los vértices de `g`, menos los que se le pongan. */
const like = (g: THREE.BufferGeometry) => { const o = new THREE.BufferGeometry(); for (const [n, a] of Object.entries(g.attributes)) o.setAttribute(n, a); o.setIndex(g.index); for (const p of g.groups) o.addGroup(p.start, p.count, p.materialIndex); o.boundingSphere = g.boundingSphere; return o; };
/** La suelta sin tocar lo que comparte con el coche entero. */
const letGo = (g: THREE.BufferGeometry, whole: THREE.BufferGeometry) => { for (const n of Object.keys(g.attributes)) if (g.attributes[n] === whole.attributes[n]) g.deleteAttribute(n); if (g.index === whole.index) g.setIndex(null); g.dispose(); };

interface Part { i: number[]; g: [number, number, number][] }
/** La misma malla con solo unos triángulos. */
const cut = (g: THREE.BufferGeometry, part: Part) => { const o = like(g); o.clearGroups(); o.setIndex(part.i); part.g.forEach(x => o.addGroup(...x)); return o; };
/** Esos triángulos en una malla propia, solo con sus vértices. */
function pick(g: THREE.BufferGeometry, part: Part): THREE.BufferGeometry {
  const at = new Map<number, number>(), index = part.i.map(i => { let k = at.get(i); if (k === undefined) at.set(i, k = at.size); return k; }), o = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) {
    const mixed = (a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute ? (a as THREE.InterleavedBufferAttribute) : null, from = mixed ? mixed.data.array : a.array, step = mixed ? mixed.data.stride : a.itemSize, skip = mixed?.offset ?? 0, to = new (from.constructor as Float32ArrayConstructor)(at.size * a.itemSize);
    for (const [i, k] of at) for (let c = 0; c < a.itemSize; c++) to[k * a.itemSize + c] = from[skip + i * step + c];
    o.setAttribute(name, new THREE.BufferAttribute(to, a.itemSize, a.normalized));
  }
  o.setIndex(index); part.g.forEach(x => o.addGroup(...x)); return o;
}
/** El morro, en tres: la punta, que se queda en el coche, y los dos medios alerones. */
function splitWing(m: THREE.Mesh, g: THREE.BufferGeometry, toCar: THREE.Matrix4): Part[] {
  const ix = g.index!, pos = g.attributes.position, parts: Part[] = [0, 1, 2].map(() => ({ i: [], g: [] })), mats = Array.isArray(m.material) ? m.material : [m.material];
  for (const k of g.groups.length ? g.groups : [{ start: 0, count: ix.count, materialIndex: 0 }]) {
    const had = parts.map(p => p.i.length), name = mats[k.materialIndex ?? 0]?.name ?? '';
    for (let i = k.start; i < k.start + k.count; i += 3) { let az = 0, z = 0; for (let j = 0; j < 3; j++) { const q = v0.fromBufferAttribute(pos, ix.getX(i + j)).applyMatrix4(toCar).z / 3; z += q; az += Math.abs(q); } parts[/alerones|placas/.test(name) || az > 0.2 ? (z > 0 ? 1 : 2) : 0].i.push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)); }
    parts.forEach((p, q) => { if (p.i.length > had[q]) p.g.push([had[q], p.i.length - had[q], k.materialIndex ?? 0]); });
  }
  return parts;
}

/** Un golpe visto desde el coche: dónde (adelante, izquierda), hacia dónde empuja la chapa, cuánto y a qué distancia llega. */
interface Dent { t: number; u: number; q: number; nu: number; nq: number; depth: number; reach: number }
/** Los golpes fuertes de un accidente, como abolladuras. */
export function dentsOf(plan: CrashPlan): Dent[] {
  return plan.hits.filter(h => !h.scrape && h.strength > 4).slice(0, 4).map(h => { const p = poseAt(plan, h.t), c = Math.cos(p.a), z = Math.sin(p.a), dx = h.x - p.x, dy = h.y - p.y; return { t: h.t, u: dx * c + dy * z, q: -dx * z + dy * c, nu: h.nx * c + h.ny * z, nq: -h.nx * z + h.ny * c, depth: Math.min(0.42, 0.06 + h.strength * 0.014), reach: Math.min(1.35, 0.7 + h.strength * 0.025) }; });
}
/** Los vértices que mueve un golpe y cómo quedan. */
interface Step { t: number; ix: Uint32Array; pos: Float32Array; nor: Float32Array }
/** Si un golpe llega a esta malla. */
const reaches = (g: THREE.BufferGeometry, toCar: THREE.Matrix4, d: Dent) => { if (!g.boundingSphere) g.computeBoundingSphere(); v0.copy(g.boundingSphere!.center).applyMatrix4(toCar); return Math.hypot(v0.x - d.u, v0.z - d.q) <= g.boundingSphere!.radius * toCar.getMaxScaleOnAxis() + d.reach; };
/** Hunde los vértices cercanos a un golpe, con sus arrugas, y dice cuáles. La célula del piloto aguanta. null: no toca ninguno. */
function crumple(pos: Float32Array, nor: Float32Array, toCar: THREE.Matrix4, d: Dent): Step | null {
  const back = m1.copy(toCar).invert(), ix: number[] = [];
  for (let i = 0; i < pos.length; i += 3) {
    v0.fromArray(pos, i).applyMatrix4(toCar); const { x, y, z } = v0, r = Math.hypot(x - d.u, (y - 0.4) * 0.7, z - d.q) / d.reach; if (r >= 1) continue;
    const cell = Math.min(1, Math.hypot(Math.max(0, Math.abs(z) - 0.42), Math.max(0, x - 1.5, -1.3 - x)) / 0.3); if (cell <= 0) continue;
    const a = x * 19 + z * 23, b = y * 21 + x * 13, k = (1 - r) * (1 - r) * (1 + 2 * r) * cell, deep = d.depth * k * (0.72 + 0.28 * Math.sin(a) * Math.sin(b)); ix.push(i / 3);
    v0.set(x + d.nu * deep, y - deep * 0.18, z + d.nq * deep).applyMatrix4(back).toArray(pos, i);
    v1.fromArray(nor, i); v1.set(v1.x + k * 0.55 * Math.cos(a), v1.y + k * 0.3 * Math.sin(b), v1.z + k * 0.55 * Math.cos(b)).normalize().toArray(nor, i);
  }
  if (!ix.length) return null; const step: Step = { t: d.t, ix: Uint32Array.from(ix), pos: new Float32Array(ix.length * 3), nor: new Float32Array(ix.length * 3) };
  ix.forEach((i, k) => { for (let c = 0; c < 3; c++) { step.pos[k * 3 + c] = pos[i * 3 + c]; step.nor[k * 3 + c] = nor[i * 3 + c]; } }); return step;
}

/** Los vértices abollados de una lista, una sola copia para todas las mallas que la comparten: cada golpe cambia los suyos. Copiar la lista en cada golpe y en cada malla eran 100 MB por accidente en un iPhone. */
interface Sheet { whole: THREE.BufferGeometry; toCar: THREE.Matrix4; pos: THREE.BufferAttribute; nor: THREE.BufferAttribute; steps: Step[]; /** Cuántos golpes lleva puestos. */ done: number }
interface Panel { mesh: THREE.Mesh; whole: THREE.BufferGeometry; sheet: Sheet | null; dented: THREE.BufferGeometry | null; /** Sin los medios alerones, y desde cuándo. */ bare: THREE.BufferGeometry | null; bareAt: number }
/** Deja la chapa como estaba tras los `k` primeros golpes. */
function strikeTo(s: Sheet, k: number): void {
  if (k === s.done) return; const pos = s.pos.array as Float32Array, nor = s.nor.array as Float32Array; let low = Infinity, high = -1;
  const span = (x: Uint32Array) => { low = Math.min(low, x[0]); high = Math.max(high, x[x.length - 1]); };
  if (k < s.done) { for (const { ix } of s.steps.slice(0, s.done)) { span(ix); for (const i of ix) copyOf(s.whole, i, pos, nor); } s.done = 0; }
  for (; s.done < k; s.done++) { const { ix, pos: p, nor: n } = s.steps[s.done]; span(ix); ix.forEach((i, j) => { for (let c = 0; c < 3; c++) { pos[i * 3 + c] = p[j * 3 + c]; nor[i * 3 + c] = n[j * 3 + c]; } }); }
  for (const a of [s.pos, s.nor]) { a.addUpdateRange(low * 3, (high - low + 1) * 3); a.needsUpdate = true; }
}
const copyOf = (g: THREE.BufferGeometry, i: number, pos: Float32Array, nor: Float32Array) => { v0.fromBufferAttribute(g.attributes.position, i).toArray(pos, i * 3); if (g.attributes.normal) v1.fromBufferAttribute(g.attributes.normal, i).toArray(nor, i * 3); };
/** El coche accidentado de la escena: la chapa se abolla, el alerón se parte y se suelta, y las ruedas golpeadas se doblan. Al acabar, todo vuelve a como estaba. */
export function createWreck() {
  const cars = new Map<THREE.Object3D, { panels: Panel[]; wheels: { node: THREE.Object3D; name: string; at: THREE.Vector3 }[] }>(), made: [THREE.BufferGeometry, THREE.BufferGeometry][] = [];
  let flying: THREE.Object3D | null = null, waiting: { holder: THREE.Object3D; root: THREE.Object3D }[] = []; const bend = new THREE.Quaternion(), lean = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0);
  return {
    /** El alerón suelto, en dos mitades (null hasta que la escena enseña el coche). */
    get wing() { return flying; },
    /** La escena ha enseñado un coche que aún no está preparado. */
    get pending() { return waiting.length > 0; },
    /** Prepara las abolladuras de lo que la escena haya enseñado, malla a malla. */
    *prepare(plan: CrashPlan): Generator<void, void> {
      const dents = dentsOf(plan); while (waiting.length) {
        const { holder, root } = waiting.shift()!, panels: Panel[] = [], sheets: Sheet[] = [], halves: [THREE.Mesh, (THREE.BufferGeometry | null)[], THREE.Matrix4][] = [], meshes: THREE.Mesh[] = []; holder.updateMatrixWorld(true); const back = holder.matrixWorld.clone().invert();
        const walk = (o: THREE.Object3D) => { if (/^(wheel|band)_/.test(o.name)) return; if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.attributes.position) meshes.push(o as THREE.Mesh); o.children.forEach(walk); }; walk(root);
        const places = meshes.map(m => new THREE.Matrix4().multiplyMatrices(back, m.matrixWorld)); yield;
        for (const [i, mesh] of meshes.entries()) {
          const whole = mesh.geometry, from = whole.attributes.position, toCar = places[i], off = plan.wingAt !== null && mesh.userData.morro && whole.index && !mesh.name.startsWith('decal') ? dents.find(d => d.t >= plan.wingAt!) : undefined, near = dents.filter(d => reaches(whole, toCar, d));
          let sheet = sheets.find(x => x.whole.attributes.position === from && x.whole.attributes.normal === whole.attributes.normal && x.toCar.equals(toCar));
          if (!sheet && near.length) {
            const pos = new Float32Array(from.count * 3), nor = new Float32Array(from.count * 3); for (let k = 0; k < from.count; k++) copyOf(whole, k, pos, nor);
            sheet = { whole, toCar, pos: new THREE.BufferAttribute(pos, 3), nor: new THREE.BufferAttribute(nor, 3), steps: [], done: 0 }; sheets.push(sheet); yield;
            for (const d of near) { const step = crumple(pos, nor, toCar, d); if (step) sheet.steps.push(step); yield; }
            sheet.done = sheet.steps.length; strikeTo(sheet, 0);
          }
          const p: Panel = { mesh, whole, sheet: sheet?.steps.length ? sheet : null, dented: null, bare: null, bareAt: Infinity };
          if (p.sheet) { p.dented = like(whole); p.dented.setAttribute('position', p.sheet.pos); if (whole.attributes.normal) p.dented.setAttribute('normal', p.sheet.nor); made.push([p.dented, whole]); }
          if (off) { const parts = splitWing(mesh, whole, toCar), pair = [1, 2].map(k => (parts[k].i.length ? pick(whole, parts[k]) : null)); p.bare = cut(p.dented ?? whole, parts[0]); p.bareAt = off.t; made.push([p.bare, whole]); for (const g of pair) if (g) made.push([g, whole]); halves.push([mesh, [null, ...pair], toCar]); yield; }
          if (p.dented || p.bare) panels.push(p);
        }
        // Cada medio alerón: el mismo dibujo y la misma pintura, girando sobre su centro.
        if (!flying && halves.length) {
          flying = new THREE.Object3D(); flying.name = 'choque-ala'; flying.visible = false;
          for (const k of [1, 2]) {
            const half = new THREE.Object3D(), box = new THREE.Box3(); flying.add(half);
            for (const [mesh, parts, at] of halves) { const g = parts[k]; if (!g) continue; const c = new THREE.Mesh(g, mesh.material); at.decompose(c.position, c.quaternion, c.scale); c.castShadow = true; c.frustumCulled = false; c.userData.shared = true; c.updateMatrix(); const ix = g.index!, pos = g.attributes.position; for (let j = 0; j < ix.count; j += 3) box.expandByPoint(v0.fromBufferAttribute(pos, ix.getX(j)).applyMatrix4(c.matrix)); half.add(c); }
            const mid = box.getCenter(new THREE.Vector3()); for (const c of half.children) c.position.sub(mid);
          }
        }
        const wheels: { node: THREE.Object3D; name: string; at: THREE.Vector3 }[] = []; root.traverse(o => { const w = /^(?:wheel|band)_([FR][LR])$/.exec(o.name); if (w && !/^(wheel|band)_/.test(o.parent?.name ?? '')) wheels.push({ node: o, name: w[1], at: o.position.clone() }); });
        cars.set(root, { panels, wheels }); yield;
      }
    },
    /** Cómo está el coche en el segundo `T`. */
    pose(holder: THREE.Object3D, roots: readonly Car[], plan: CrashPlan, T: number): void {
      for (const root of roots) {
        if (!root) continue; const car = cars.get(root); if (!car) { if (!waiting.some(w => w.root === root)) waiting.push({ holder, root }); continue; }
        for (const p of car.panels) { const k = p.sheet?.steps.filter(x => x.t <= T).length ?? 0, g = p.bare && T >= p.bareAt ? p.bare : k ? p.dented! : p.whole; if (p.sheet) strikeTo(p.sheet, k); if (p.mesh.geometry !== g) p.mesh.geometry = g; }
        // La rueda golpeada queda colgando de sus cables, sin salir volando (en un F1 van atadas), y la otra de delante, girada.
        if (root.visible) for (const { t, front, side } of plan.wheels) if (T >= t) for (const w of car.wheels) {
          const mine = w.name === (front ? 'F' : 'R') + (side === 1 ? 'R' : 'L'), k = Math.min(1, (T - t) / 0.12); if (!mine && !(front && w.name[0] === 'F' && !plan.wheels.some(o => o.front && o.side !== side))) continue;
          if (!mine) { w.node.quaternion.premultiply(bend.setFromAxisAngle(Y, 0.42 * side * k)); continue; }
          bend.setFromAxisAngle(X, 0.42 * side * k).multiply(lean.setFromAxisAngle(Y, 0.55 * side * k)); w.node.quaternion.premultiply(bend); w.node.position.set(w.at.x - 0.16 * k * (front ? 1 : -1), w.at.y + 0.03 * k, w.at.z + 0.05 * side * k);
        }
      }
    },
    restore(): void {
      for (const car of cars.values()) { for (const p of car.panels) p.mesh.geometry = p.whole; for (const w of car.wheels) w.node.position.copy(w.at); }
      flying?.removeFromParent(); for (const [g, whole] of made) letGo(g, whole); made.length = 0; cars.clear(); waiting = []; flying = null;
    },
  };
}

/** Los neumáticos y bloques TecPro de la barrera golpeada, uno a uno: se hunden donde da el coche y vuelven a su sitio al retirarlo. */
export function createDent(group: THREE.Object3D | undefined, hits: readonly Hit[]) {
  const moved: { im: THREE.InstancedMesh; i: number; from: THREE.Matrix4; h: Hit; push: number; turn: number }[] = [], turn = new THREE.Matrix4(); let done = -1;
  const soft = hits.filter(h => h.deep > 0.05);
  if (soft.length) group?.traverse(o => { const im = o as THREE.InstancedMesh; if (!im.isInstancedMesh || !/^mundo-(neumatico|tecpro)$/.test(im.name)) return;
    const e = im.instanceMatrix.array; for (let i = 0; i < im.count; i++) { let best: (typeof moved)[number] | null = null; for (const h of soft) { const dx = e[i * 16 + 12] - h.x, dy = e[i * 16 + 14] - h.y; if (Math.abs(dx) + Math.abs(dy) > 5) continue; const a = -dx * h.ny + dy * h.nx, b = -(dx * h.nx + dy * h.ny), near = Math.exp(-((a / 1.05) ** 2)); if (b < -1 || b > 1.7 || near < 0.03) continue; const push = h.deep * near * (1 - Math.max(0, b) / 2.2); if (!best || push > best.push) best = { im, i, from: new THREE.Matrix4().fromArray(e, i * 16), h, push, turn: 2 * a / 1.1 * push * 0.6 }; } if (best) moved.push(best); } });
  const put = (T: number) => { const meshes = new Map<THREE.InstancedMesh, [number, number]>(); for (const m of moved) { const k = Math.max(0, Math.min(1, (T - m.h.t) / 0.16)); m0.copy(m.from); m0.multiply(turn.makeRotationY(m.turn * k)); m0.elements[12] -= m.h.nx * m.push * k; m0.elements[14] -= m.h.ny * m.push * k; m.im.setMatrixAt(m.i, m0); const r = meshes.get(m.im); if (r) { r[0] = Math.min(r[0], m.i); r[1] = Math.max(r[1], m.i); } else meshes.set(m.im, [m.i, m.i]); }
    for (const [im, [a, b]] of meshes) { im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(a * 16, (b - a + 1) * 16); im.instanceMatrix.needsUpdate = true; } };
  const end = Math.max(0, ...soft.map(h => h.t)) + 0.2;
  return { count: moved.length, frame(T: number): void { if (!moved.length || done >= end && T >= done) return; put(T); done = T; }, restore(): void { if (moved.length) put(-1); moved.length = 0; } };
}
