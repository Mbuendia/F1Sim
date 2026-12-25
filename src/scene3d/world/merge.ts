/**
 * [MC7] Junta en una malla todas las piezas quietas que se pintan igual: mismo material salvo el color, que pasa a los vértices.
 * Baja las llamadas de dibujo sin quitar nada de lo que se ve.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

type Lit = THREE.MeshStandardMaterial;
/** Lo que distingue a dos materiales aparte del color. La luz propia (`luzMat`) cambia de color de noche: va con sus valores. */
function look(m: Lit): string {
  const glow = m.userData.clave as string | undefined;
  return [m.type, m.side, m.roughness, m.metalness, m.transparent, m.opacity, m.alphaTest, m.depthWrite, m.depthTest, m.toneMapped, m.map?.uuid, m.emissive?.getHex(), m.emissiveIntensity,
    m.polygonOffset && `${m.polygonOffsetFactor},${m.polygonOffsetUnits}`, glow ?? (m.toneMapped === false ? m.color?.toArray().join() : ''), m.customProgramCacheKey()].join('|');
}
/** Geometría suelta, en el sitio del mundo y con los atributos de todas: posición, normal, uv y color (ya multiplicado por el del material). */
function bake(mesh: THREE.Mesh, m: Lit): THREE.BufferGeometry {
  const src = mesh.geometry, g = (src.index ? src.toNonIndexed() : src.clone()).applyMatrix4(mesh.matrixWorld), n = g.attributes.position.count;
  const tint = m.userData.clave || !m.color ? [1, 1, 1] : [m.color.r, m.color.g, m.color.b], old = m.vertexColors ? g.attributes.color : null, color = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { color[i * 3] = tint[0] * (old ? old.getX(i) : 1); color[i * 3 + 1] = tint[1] * (old ? old.getY(i) : 1); color[i * 3 + 2] = tint[2] * (old ? old.getZ(i) : 1); }
  const uv = g.attributes.uv ?? new THREE.BufferAttribute(new Float32Array(n * 2), 2);
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  g.setAttribute('uv', uv);
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.morphAttributes = {};
  return g;
}
/** Una malla que lee atributos propios (fachadas) no se toca, ni las repetidas, ni lo pintado en el suelo. */
const own = (g: THREE.BufferGeometry) => Object.keys(g.attributes).some(k => !['position', 'normal', 'uv', 'color', 'uv1', 'tangent'].includes(k));

export function mergeStatic(root: THREE.Group): void {
  root.updateMatrixWorld(true);
  const groups = new Map<string, { mesh: THREE.Mesh; m: Lit }[]>();
  root.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh || Array.isArray(mesh.material) || !mesh.visible || mesh.renderOrder !== 0 || own(mesh.geometry)) return;
    const m = mesh.material as Lit, key = `${look(m)}|${mesh.castShadow}|${mesh.receiveShadow}`;
    (groups.get(key) ?? groups.set(key, []).get(key)!).push({ mesh, m });
  });
  let k = 0;
  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const merged = mergeGeometries(list.map(q => bake(q.mesh, q.m)));
    if (!merged) continue;
    const first = list[0].m, material = first.clone();
    material.onBeforeCompile = first.onBeforeCompile;
    material.customProgramCacheKey = first.customProgramCacheKey;
    material.vertexColors = true;
    // La luz propia guarda su color aparte y lo cambia de noche: su material nuevo tiene que hacer lo mismo.
    if (first.userData.clave) for (const q of list) (q.m.userData.iguales ??= []).push(material);
    else material.color?.set('#ffffff');
    const out = new THREE.Mesh(merged, material);
    out.name = `mundo-junto:${k++}:${list[0].mesh.name || list[0].mesh.parent?.name || ''}`;
    out.castShadow = list[0].mesh.castShadow; out.receiveShadow = list[0].mesh.receiveShadow;
    out.applyMatrix4(root.matrixWorld.clone().invert());
    for (const { mesh } of list) { mesh.removeFromParent(); mesh.geometry.dispose(); }
    root.add(out);
  }
}

/** Los datos de cada malla, en menos sitio: direcciones y colores en 8 bits, y sin coordenadas de textura si son todas cero. */
export function compact(root: THREE.Object3D): void {
  const done = new Set<THREE.BufferGeometry>();
  root.traverse(o => {
    const g = (o as THREE.Mesh).geometry;
    if (!(o as THREE.Mesh).isMesh || done.has(g)) return;
    done.add(g);
    for (const [name, a] of Object.entries(g.attributes)) {
      if (!(a.array instanceof Float32Array) || (a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute) continue;
      const src = a.array, n = a.count;
      if (name === 'normal') { const out = new Int8Array(n * 4); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, src[i * 3 + k])) * 127); g.setAttribute(name, new THREE.BufferAttribute(out, 4, true)); }
      else if ((name === 'color' || name === 'aAcento') && a.itemSize === 3) { let top = 0; for (const v of src) if (v > top) top = v; 
        // Todos los colores, de cuatro en cuatro: el mismo material con tres o con cuatro pide dos programas, y al bajar de calidad en carrera el segundo paraba la imagen.
        if (top > 1) { const wide = new Float32Array(n * 4).fill(1); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) wide[i * 4 + k] = src[i * 3 + k]; g.setAttribute(name, new THREE.BufferAttribute(wide, 4)); continue; }
        const out = new Uint8Array(n * 4).fill(255); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.round(src[i * 3 + k] * 255); g.setAttribute(name, new THREE.BufferAttribute(out, 4, true)); }
      else if (name === 'uv' && !src.some(v => v !== 0)) g.deleteAttribute(name);
    }
  });
}
