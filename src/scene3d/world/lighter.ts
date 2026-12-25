/**
 * [MC7] El mismo mundo con menos triángulos para las calidades media y baja: los detalles más pequeños que una casilla se
 * funden con su vecino, y lo que se repite miles de veces (neumáticos, postes, bloques, coches aparcados) usa una pieza sencilla. En alta no se toca nada.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { QualityLevel } from '../../settings/quality';

/** Lleva cada vértice al primero de su casilla y quita los triángulos que se quedan sin superficie. `whole`: con su dibujo y su luz (lo pintado en el suelo). */
export function cluster(source: THREE.BufferGeometry, cell: number, whole = false): THREE.BufferGeometry {
  const g = source.index ? source.toNonIndexed() : source, p = g.attributes.position, n = p.count, first = new Map<number, number>(), rep = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const k = ((Math.floor(p.getX(i) / cell) + 131072) * 262144 + Math.floor(p.getZ(i) / cell) + 131072) * 16384 + Math.floor(p.getY(i) / cell) + 4096, f = first.get(k);
    if (f === undefined) { first.set(k, i); rep[i] = i; } else rep[i] = f;
  }
  const keep: number[] = [];
  for (let i = 0; i + 2 < n; i += 3) if (rep[i] !== rep[i + 1] && rep[i + 1] !== rep[i + 2] && rep[i] !== rep[i + 2]) keep.push(i, i + 1, i + 2);
  const out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(g.attributes)) {
    const s = a.itemSize, from = whole || name === 'position' ? rep : null, data = new Float32Array(keep.length * s);
    for (let j = 0; j < keep.length; j++) { const i = from ? from[keep[j]] : keep[j]; for (let c = 0; c < s; c++) data[j * s + c] = a.getComponent(i, c); }
    out.setAttribute(name, new THREE.BufferAttribute(data, s));
  }
  return out;
}

const painted = (g: THREE.BufferGeometry, hex: string): THREE.BufferGeometry => {
  const c = new THREE.Color(hex), n = g.attributes.position.count;
  return g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3));
};
const tube = (r: number, h: number, sides: number) => new THREE.CylinderGeometry(r, r, h, sides, 1, true).translate(0, h / 2, 0);
/** La pieza sencilla de lo que más se repite. */
const SIMPLE: Record<string, (low: boolean) => THREE.BufferGeometry> = {
  'mundo-neumatico': low => low ? new THREE.CylinderGeometry(0.31, 0.335, 0.21, 6, 1, true).translate(0, 0.10, 0) : new THREE.LatheGeometry([[0.30, -0.01], [0.335, 0.10], [0.30, 0.21], [0.14, 0.19]].map(([x, y]) => new THREE.Vector2(x, y)).slice(0, 3), 8),
  'mundo-poste-valla': low => mergeGeometries([tube(0.045, 3.12, low ? 3 : 5), tube(0.036, 0.90, low ? 3 : 5).rotateZ(-0.74).translate(0, 3.10, 0)])!,
  'mundo-tecpro': () => new THREE.BoxGeometry(1.46, 1.15, 0.62).translate(0, 0.58, 0),
  'mundo-mastiles': low => tube(0.042, 3.1, low ? 3 : 5),
  'mundo-postes': low => (low ? tube(0.075, 1.12, 3) : new THREE.BoxGeometry(0.11, 1.12, 0.07).translate(0, 0.56, 0)),
  'mundo-codos': low => tube(0.033, 0.86, low ? 3 : 5).rotateZ(-0.70).translate(0, 3.08, 0),
};
const LOW_ONLY: Record<string, () => THREE.BufferGeometry> = {
  'mundo-aparcados': () => mergeGeometries([painted(new THREE.BoxGeometry(4.3, 0.62, 1.8).translate(0, 0.62, 0), '#ffffff'), painted(new THREE.BoxGeometry(2.3, 0.5, 1.55).translate(-0.15, 1.18, 0), '#1d2329')])!,
  'mundo-farolas': () => painted(mergeGeometries([tube(0.075, 5.6, 4), new THREE.BoxGeometry(1.6, 0.08, 0.16).translate(0.8, 5.74, 0)].map(g => g.toNonIndexed()))!, '#23272b'),
  'mundo-focos': () => new THREE.BoxGeometry(0.34, 0.1, 0.24).translate(1.5, 5.66, 0),
};
/** Cables de la valla y juncos de la red: de lejos no se ven, y en baja no se pintan. */
const DROP_LOW = new Set(['mundo-cables', 'mundo-cable']);
/** Atributos propios de un sombreado (casillas de fachada, plantas): esas mallas ya vienen aligeradas de su sitio. */
const own = (g: THREE.BufferGeometry) => Object.keys(g.attributes).some(k => !['position', 'normal', 'uv', 'color'].includes(k));

export function lighten(root: THREE.Object3D, level: QualityLevel): void {
  if (level === 'alto') return;
  const low = level === 'bajo', drop: THREE.Object3D[] = [], done = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
  root.traverse(o => {
    const mesh = o as THREE.InstancedMesh;
    if (!mesh.isMesh) return;
    if (low && DROP_LOW.has(mesh.name)) { drop.push(mesh); return; }
    const make = SIMPLE[mesh.name] ?? (low ? LOW_ONLY[mesh.name] : undefined), old = mesh.geometry;
    if (make) { mesh.geometry = make(low); old.dispose(); return; }
    if (low && mesh.name.startsWith('mundo-tapiz')) { mesh.geometry = done.get(old) ?? done.set(old, cluster(old, 4.1, true)).get(old)!; return; }
    if (mesh.name === 'mundo-guardarrail' || own(old) || mesh.renderOrder !== 0 || (old.index?.count ?? old.attributes.position.count) < (mesh.isInstancedMesh ? 200 : 900)) return;
    const boat = mesh.name.startsWith('mundo-barco'), cell = low && /^mundo-(balaustrada|baku:)/.test(mesh.name) ? 1.3 : boat ? (low ? 1.5 : 0.35) : mesh.isInstancedMesh ? (low ? 0.4 : mesh.name === 'mundo-aparcados' ? 0.3 : 0.15) : low ? 0.4 : 0.12;
    const light = done.get(old) ?? done.set(old, cluster(old, cell)).get(old)!;
    mesh.geometry = light;
  });
  for (const [old] of done) old.dispose();
  for (const o of drop) { o.removeFromParent(); (o as THREE.Mesh).geometry.dispose(); }
}
