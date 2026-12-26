/**
 * [GP5] La altura de lo que hay encima de cada punto (una grada, sus escalones), o null si no hay nada: las figuras del
 * público de la previa se ponen sobre los escalones que se ven, también en las gradas del escenario cuyos asientos
 * calculados quedan por debajo. `z` es la altura del asiento calculado: vale lo que mira hacia arriba entre 1,2 m por
 * debajo y 4 m por encima (no el techo ni los suelos de dentro), y de eso lo más alto. Solo piezas de menos de 200 m (no el
 * terreno ni la pista), instancias incluidas, con un índice por celdas de 25 m. Por pasos, y mirando de cada pieza solo los
 * triángulos que caen encima del punto: con todos, en Mónaco paraba la página 2 s.
 */
import * as THREE from 'three';

const CELL = 25;
/** Lo que se ensancha cada triángulo visto desde arriba (m), para no perder ninguno por el redondeo. */
const EDGE_M = 0.01;
/** Puntos por paso. */
const POINTS = 40;

/** Los triángulos de una pieza: sus vértices y, vistos desde arriba, entre qué x y qué z están. */
interface Flat { corners: Uint32Array; box: Float64Array }
interface Part { geometry: THREE.BufferGeometry; material: THREE.Material | THREE.Material[]; matrix: THREE.Matrix4; box: THREE.Box3; flat?: Flat | null }

function flatten({ geometry, material, matrix }: Part): Flat | null {
  const { index, drawRange } = geometry, position = geometry.attributes.position;
  // Con varios materiales o pintada a medias, se mira entera.
  if (Array.isArray(material) || drawRange.start !== 0 || drawRange.count !== Infinity) return null;
  const x = new Float64Array(position.count), z = new Float64Array(position.count), v = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) { v.fromBufferAttribute(position, i).applyMatrix4(matrix); x[i] = v.x; z[i] = v.z; }
  const count = Math.floor((index ?? position).count / 3), corners = new Uint32Array(count * 3), box = new Float64Array(count * 4);
  for (let t = 0; t < count; t++) {
    const [a, b, c] = [0, 1, 2].map(k => (corners[t * 3 + k] = index ? index.getX(t * 3 + k) : t * 3 + k));
    box[t * 4] = Math.min(x[a], x[b], x[c]) - EDGE_M; box[t * 4 + 1] = Math.max(x[a], x[b], x[c]) + EDGE_M;
    box[t * 4 + 2] = Math.min(z[a], z[b], z[c]) - EDGE_M; box[t * 4 + 3] = Math.max(z[a], z[b], z[c]) + EDGE_M;
  }
  return { corners, box };
}

/** La pieza con solo los triángulos que hay encima o debajo del punto (null, ninguno). */
function above(part: Part, x: number, z: number): THREE.BufferGeometry | null {
  if (part.flat === undefined) part.flat = flatten(part);
  if (!part.flat) return part.geometry;
  const { corners, box } = part.flat, index: number[] = [];
  for (let t = 0, i = 0; i < box.length; t += 3, i += 4) if (x >= box[i] && x <= box[i + 1] && z >= box[i + 2] && z <= box[i + 3]) index.push(corners[t], corners[t + 1], corners[t + 2]);
  if (!index.length) return null;
  const few = new THREE.BufferGeometry();
  few.setAttribute('position', part.geometry.attributes.position); few.setIndex(index);
  if (!part.geometry.boundingSphere) part.geometry.computeBoundingSphere();
  few.boundingSphere = part.geometry.boundingSphere; few.boundingBox = part.geometry.boundingBox;
  return few;
}

export function* standSurfaceSteps(world: THREE.Object3D, points: readonly { x: number; y: number; z: number }[]): Generator<void, (number | null)[]> {
  const cells = new Map<string, number[]>(), parts: Part[] = [], at = new THREE.Matrix4();
  world.updateMatrixWorld(true);
  world.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh || !mesh.visible) return;
    const geometry = mesh.geometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    const inst = mesh as THREE.InstancedMesh, count = inst.isInstancedMesh ? inst.count : 1;
    for (let i = 0; i < count; i++) {
      const matrix = inst.isInstancedMesh ? (inst.getMatrixAt(i, at), mesh.matrixWorld.clone().multiply(at)) : mesh.matrixWorld.clone();
      const box = geometry.boundingBox!.clone().applyMatrix4(matrix);
      if (box.max.x - box.min.x > 200 || box.max.z - box.min.z > 200 || box.max.y - box.min.y < 1.5) continue;
      const id = parts.push({ geometry, material: mesh.material, matrix, box }) - 1;
      for (let cx = Math.floor(box.min.x / CELL); cx <= Math.floor(box.max.x / CELL); cx++)
        for (let cz = Math.floor(box.min.z / CELL); cz <= Math.floor(box.max.z / CELL); cz++) {
          const key = `${cx},${cz}`, list = cells.get(key);
          if (list) list.push(id); else cells.set(key, [id]);
        }
    }
  });
  const proxy = new THREE.Mesh(), ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), from = new THREE.Vector3(), normal = new THREE.Vector3();
  const hits: THREE.Intersection[] = [], out: (number | null)[] = [];
  proxy.matrixAutoUpdate = false;
  for (const p of points) {
    if (out.length % POINTS === 0) yield;
    let best: number | null = null;
    for (const id of cells.get(`${Math.floor(p.x / CELL)},${Math.floor(p.y / CELL)}`) ?? []) {
      const part = parts[id], box = part.box;
      if (p.x < box.min.x || p.x > box.max.x || p.y < box.min.z || p.y > box.max.z || box.max.y < p.z - 1.2) continue;
      const geometry = above(part, p.x, p.y);
      if (!geometry) continue;
      proxy.geometry = geometry;
      proxy.material = part.material;
      proxy.matrixWorld.copy(part.matrix);
      ray.set(from.set(p.x, box.max.y + 1, p.y), down);
      hits.length = 0;
      proxy.raycast(ray, hits);
      for (const h of hits) {
        if (!h.face || h.point.y < p.z - 1.2 || h.point.y > p.z + 4) continue;
        if (normal.copy(h.face.normal).transformDirection(part.matrix).y < 0.5) continue;
        if (best === null || h.point.y > best) best = h.point.y;
      }
    }
    out.push(best);
  }
  return out;
}
