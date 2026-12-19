// [PW4, 10/12/2026] La marca del editor de livery en el coche 3D (maqueta pw4-color, aprobada por el usuario): lo que
// cambia, a plena luz, y lo demás, oscurecido, durante 1,5 s (lo decide el editor). La carrocería lee los lienzos de la
// marca (liveryPaint.highlightTextures: el resto oscurecido y un contorno azul); las piezas aparte (alerones, placas,
// halo y dorsales) se quedan a plena luz con un brillo azul si cambian, y si no, se oscurecen. Quitar la marca deja cada
// material como estaba.
import * as THREE from 'three';
import type { LiveryArt } from '../data/liveryArt';
import type { LiveryHighlight } from '../data/liveryHighlight';
import { CAR_MODEL } from './carModel3d';
import { highlightTextures, projectedMaterial, type CarFrame } from './liveryPaint';

/** [TL4] Zonas de la carrocería que pinta la librea dibujada. */
export const BODY_ZONES = new Set(['zona_cuerpo', 'zona_punta', 'zona_tapa', 'zona_aleta', 'zona_ponton', 'zona_costado', 'zona_lateral']);
const NUMBER_DECALS = new Set<string>([CAR_MODEL.decals.nose, CAR_MODEL.decals.fin]);
// DIM va en espacio lineal (el de THREE.Color): 0,05 se ve como el 26 % de luz, lo mismo que la carrocería oscurecida.
const DIM = 0.05, GLOW = '#5aa9ff', GLOW_INTENSITY = 0.35;

type Marked = { color?: THREE.Color; emissive?: THREE.Color; emissiveIntensity?: number };
const materialsOf = (mesh: THREE.Mesh) => (Array.isArray(mesh.material) ? mesh.material : [mesh.material]);

/** Pone la marca (o la quita con null). `livery` es la que lleva puesta el coche: sin dibujo, la carrocería se oscurece entera. */
export function markCar(root: THREE.Object3D, livery: { primary?: string; art?: LiveryArt; artKey?: string } | null, mark: Pick<LiveryHighlight, 'mask' | 'parts' | 'key'> | null): void {
  // Primero, todo como estaba.
  root.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.userData.lvMarkBody) {
      const shown = materialsOf(mesh);
      mesh.material = mesh.userData.lvMarkBody;
      delete mesh.userData.lvMarkBody;
      for (const m of shown) if (!materialsOf(mesh).includes(m)) m.dispose();
    }
    for (const m of materialsOf(mesh)) {
      const saved = m.userData.lvMark as Marked | undefined;
      if (!saved) continue;
      const mat = m as THREE.MeshStandardMaterial;
      if (saved.color) mat.color.copy(saved.color);
      if (saved.emissive) { mat.emissive.copy(saved.emissive); mat.emissiveIntensity = saved.emissiveIntensity ?? 1; }
      delete m.userData.lvMark;
    }
  });
  if (!mark) return;
  const frame = root.userData.carFrame as CarFrame | undefined;
  const tex = livery?.art && frame ? highlightTextures(livery.artKey ?? String(JSON.stringify(livery.art).length), livery.art, mark.key, mark.mask, frame) : null;
  const lit = (name: string) => mark.parts.includes(name) || (mark.parts.includes('dorsal') && NUMBER_DECALS.has(name));
  root.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const list = materialsOf(mesh);
    if (tex && frame && list.some(m => BODY_ZONES.has(m.name))) {
      mesh.userData.lvMarkBody = mesh.material;
      const next = list.map(m => (BODY_ZONES.has(m.name) ? projectedMaterial(m, tex, frame) : m));
      mesh.material = Array.isArray(mesh.material) ? next : next[0];
    }
    for (const m of materialsOf(mesh)) {
      if ((tex && BODY_ZONES.has(m.name)) || m.userData.lvMark) continue;
      const mat = m as THREE.MeshStandardMaterial;
      if (lit(m.name)) {
        if (!mat.emissive) continue;
        m.userData.lvMark = { emissive: mat.emissive.clone(), emissiveIntensity: mat.emissiveIntensity } satisfies Marked;
        mat.emissive.set(GLOW); mat.emissiveIntensity = GLOW_INTENSITY;
      } else if (mat.color) {
        m.userData.lvMark = { color: mat.color.clone() } satisfies Marked;
        // Oscurecida y sin color, como la carrocería: lo que cambia destaca también por su tono.
        const c = mat.color;
        c.setScalar((0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) * DIM);
      }
    }
  });
}
