// [R55] Utilidades de three para los visores de modelos (solo las importan los visores, que se cargan bajo demanda).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { CAR_MODEL, DECAL_BACKGROUND, SAFETY_CAR_MODEL, applyLivery, carModelFiles, decalTexts, liveryColors, modelUrl, textColorOn, upgradePartsFile } from './carModel3d';
import { upgradeNodeNames } from '../simulation/upgradeParts';
import type { UpgradeLevels } from '../simulation/upgradeParts';
import { SAFETY_CAR_LIVERY } from '../data/liveries';
import { brandStyle } from '../data/brands';
import type { BrandEmblem } from '../data/brands';
import { EMBLEMS, LOGOS } from './logos';
import { carbonWeave, liveryTextures, projectedMaterial, studioEnvironment } from './liveryPaint';
import { BODY_ZONES } from './carMark';
import { breath } from '../utils/breath';
// [PW4] La marca del editor de livery va con el coche (se baja con él).
export { markCar } from './carMark';
import type { CarFrame, LiveryStore } from './liveryPaint';
import type { LiveryArt } from '../data/liveryArt';

/** [PF3] Los modelos van comprimidos con meshopt (scripts/compress-models.mjs): el cargador lleva su descompresor. */
export function loadModel(url: string, onProgress?: (event: ProgressEvent) => void): Promise<GLTF> {
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url, onProgress);
}

/**
 * [TL7] El coche de un año (carModelFiles): si su archivo no llega (sin conexión y sin haberlo usado antes), el de 2025.
 * `lod`: la versión lejana. [PW2] `onProgress`: lo que lleva bajado, para la silueta de carga del visor.
 */
export async function loadCarModel(base: string, year: number | null | undefined, lod = false, onProgress?: (event: ProgressEvent) => void): Promise<GLTF> {
  const files = carModelFiles(year), fallback = carModelFiles(null);
  const file = lod ? files.lod : files.file;
  let gltf: GLTF;
  try {
    gltf = await loadModel(modelUrl(base, file), onProgress);
  } catch (error) {
    if (file === (lod ? fallback.lod : fallback.file)) throw error;
    gltf = await loadModel(modelUrl(base, lod ? fallback.lod : fallback.file), onProgress);
  }
  await paintZones(gltf.scene);
  splitNose(gltf.scene);
  return gltf;
}

/**
 * [TL4, 19/11/2026, el usuario: «que se puedan cambiar el morro»] Separa el morro (con el alerón delantero) del resto de
 * la carrocería: las caras por delante del eje delantero, menos las tomas de freno y la suspensión junto a la rueda. Las
 * piezas nuevas se llaman «morro» y la parada las mueve al cambiarlo. Vale para los cuatro coches (se hace al cargar).
 */
export function splitNose(root: THREE.Object3D): number {
  const frame = root.userData.carFrame as CarFrame | undefined;
  if (!frame) return 0;
  const cut = frame.xf + 0.2;
  const p = new THREE.Vector3();
  const meshes: THREE.Mesh[] = [];
  root.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry.index || /wheel|band|mejora|morro/.test(m.name + (m.parent?.name ?? ''))) return;
    if (m.name.startsWith('decal') || m.parent?.name.startsWith('decal')) {
      // El dorsal y los rótulos del morro se van con él.
      if (new THREE.Box3().setFromObject(m).getCenter(p).x > cut) m.userData.morro = true;
      return;
    }
    meshes.push(m);
  });
  let moved = 0;
  for (const mesh of meshes) {
    const geo = mesh.geometry, pos = geo.attributes.position, idx = geo.index!;
    const groups = geo.groups.length ? geo.groups : [{ start: 0, count: idx.count, materialIndex: 0 }];
    const keep: { index: number[]; groups: { start: number; count: number; materialIndex: number }[] } = { index: [], groups: [] };
    const nose: typeof keep = { index: [], groups: [] };
    for (const g of groups) {
      const k0 = keep.index.length, n0 = nose.index.length;
      for (let i = g.start; i < g.start + g.count; i += 3) {
        let x = 0, az = 0;
        for (let j = 0; j < 3; j++) { p.fromBufferAttribute(pos, idx.getX(i + j)).applyMatrix4(mesh.matrixWorld); x += p.x / 3; az += Math.abs(p.z) / 3; }
        const isNose = x > cut && !(az > 0.4 && x < frame.xf + 0.42);
        (isNose ? nose : keep).index.push(idx.getX(i), idx.getX(i + 1), idx.getX(i + 2));
      }
      if (keep.index.length > k0) keep.groups.push({ start: k0, count: keep.index.length - k0, materialIndex: g.materialIndex ?? 0 });
      if (nose.index.length > n0) nose.groups.push({ start: n0, count: nose.index.length - n0, materialIndex: g.materialIndex ?? 0 });
    }
    if (!nose.index.length) continue;
    const make = (part: typeof keep) => {
      const out = new THREE.BufferGeometry();
      for (const [name, attr] of Object.entries(geo.attributes)) out.setAttribute(name, attr);
      out.setIndex(part.index);
      for (const g of part.groups) out.addGroup(g.start, g.count, g.materialIndex);
      return out;
    };
    const piece = new THREE.Mesh(make(nose), mesh.material);
    piece.name = 'morro'; piece.userData.morro = true;
    piece.position.copy(mesh.position); piece.quaternion.copy(mesh.quaternion); piece.scale.copy(mesh.scale);
    mesh.geometry = make(keep);
    mesh.parent?.add(piece);
    moved += nose.index.length / 3;
  }
  return moved;
}

/** [TL4, 19/11/2026] Por debajo de esta altura (m), lo pintado es fondo plano. */
const FLOOR_TOP = 0.06;

/**
 * [TL4, 19/11/2026] Zonas de pintura limpias. Revisión del usuario: «los colores del coche… parece que están puestos a
 * parches… la livery tiene que ser igual» que la del coche real. Los modelos traían las zonas de color de su autor, rotas
 * al reducirlos (trozos de «carbono» en mitad de los paneles). Al cargar cada coche, cada cara de la carrocería se
 * clasifica por su sitio (relativo a los ejes de las ruedas, así sirve para los cuatro coches) en una zona con su
 * material, que la librea pinta: fondo plano y halo en carbono, y morro, punta, tapa motor, aleta, pontón, lateral,
 * alerones y placas. Sin tocar los archivos (el presupuesto de modelos no da para reexportarlos).
 */
type CarbonPiece = 'carbon' | 'halo' | 'paint';
/** Los vértices que están en el mismo milímetro (las costuras los llevan repetidos), con el mismo número cada grupo. */
function weld(pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, matrix?: THREE.Matrix4): { id: Uint32Array; count: number } {
  const p = new THREE.Vector3(), id = new Uint32Array(pos.count), size = 2 ** Math.ceil(Math.log2(pos.count * 2 + 2)), slots = new Int32Array(size).fill(-1), at = new Int32Array(pos.count * 3);
  let count = 0;
  for (let v = 0; v < pos.count; v++) {
    p.fromBufferAttribute(pos, v); if (matrix) p.applyMatrix4(matrix);
    const x = Math.round(p.x * 1000), y = Math.round(p.y * 1000), z = Math.round(p.z * 1000);
    let slot = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (size - 1);
    for (;;) {
      const g = slots[slot];
      if (g < 0) { slots[slot] = count; at[count * 3] = x; at[count * 3 + 1] = y; at[count * 3 + 2] = z; id[v] = count++; break; }
      if (at[g * 3] === x && at[g * 3 + 1] === y && at[g * 3 + 2] === z) { id[v] = g; break; }
      slot = (slot + 1) & (size - 1);
    }
  }
  return { id, count };
}
/** [19/11/2026] Qué es cada pieza suelta de lo que el modelo trae en carbono (por su caja), una respuesta por cara. */
function carbonShells(mesh: THREE.Mesh, f: { xf: number; xr: number; top: number }, isCarbon = true): CarbonPiece[] {
  const geo = mesh.geometry, pos = geo.attributes.position, idx = geo.index!;
  const p = new THREE.Vector3();
  const { id: keys, count } = weld(pos, mesh.matrixWorld), parent = new Int32Array(count);
  for (let i = 0; i < count; i++) parent[i] = i;
  const find = (k: number) => { let r = k; while (parent[r] !== r) r = parent[r]; parent[k] = r; return r; };
  for (let i = 0; i < idx.count; i += 3) {
    const a = find(keys[idx.getX(i)]);
    for (const j of [1, 2]) { const b = find(keys[idx.getX(i + j)]); if (a !== b) parent[b] = a; }
  }
  const box = new Map<number, { n: number; mn: THREE.Vector3; mx: THREE.Vector3 }>();
  const faceRoot: number[] = [];
  for (let i = 0; i < idx.count; i += 3) {
    const r = find(keys[idx.getX(i)]); faceRoot.push(r);
    let b = box.get(r); if (!b) box.set(r, b = { n: 0, mn: new THREE.Vector3(Infinity, Infinity, Infinity), mx: new THREE.Vector3(-Infinity, -Infinity, -Infinity) });
    b.n++;
    for (let k = 0; k < 3; k++) { p.fromBufferAttribute(pos, idx.getX(i + k)).applyMatrix4(mesh.matrixWorld); b.mn.min(p); b.mx.max(p); }
  }
  const kind = new Map<number, CarbonPiece>();
  for (const [r, { n, mn, mx }] of box) {
    const dx = mx.x - mn.x, dz = mx.z - mn.z, az = Math.max(Math.abs(mn.z), Math.abs(mx.z));
    const nearWheel = dx < 0.8 && ((mx.x > f.xf - 0.45 && mn.x < f.xf + 0.45) || (mx.x > f.xr - 0.45 && mn.x < f.xr + 0.45));
    let k: CarbonPiece = 'carbon';
    if (!isCarbon) { kind.set(r, 'paint'); continue; }
    if (mx.y < 0.33 && mn.y < 0.08) k = 'carbon';                                       // fondo plano y sus bordes
    else if (mn.x > f.xr + 1.2 && mx.x < f.xf - 0.6 && mn.y > 0.5 && mx.y > 0.8 && dz > 0.35) k = 'halo';
    else if (mx.x < f.xr && mn.y > 0.3) k = 'paint';                                    // alerón trasero (lo reparte la regla del alerón)
    else if (nearWheel && az > 0.4) k = 'carbon';                                       // suspensión y tomas de freno
    else if (n >= 900) k = 'paint';
    else if (!nearWheel && n >= 30 && mn.y > 0.3 && mx.y < 0.82 && az < 0.5) k = 'paint';            // paneles pequeños del costado                                                     // paneles grandes: pontón, bajos del morro
    else if (dz < 0.12 && mx.y > 0.8 * f.top && n >= 200) k = 'paint';                  // aleta de la tapa motor
    // [MJ14, 20/11/2026, el usuario: «esos parches negros no tienen sentido»] Los trozos sueltos que el modelo traía en
    // carbono en mitad de la carrocería (manchas negras en pontones y costados) van pintados; siguen de carbono los
    // retrovisores (pequeños, altos y hacia fuera).
    else if (!nearWheel && ((mn.y > 0.18 && az < 0.62 && !(mn.y > 0.5 && az > 0.3 && dx < 0.45)) || mn.x > f.xf + 0.3)) k = 'paint';   // y en el morro y el ala
    kind.set(r, k);
  }
  // Una pieza gigante (todo el coche soldado, como el de 2024): se reparte cara a cara por dónde está cada una. El aro del
  // halo encima de la cabina es halo; lo que sale hacia las ruedas (brazos y tomas de freno) es carbono.
  return faceRoot.map((r, i) => {
    const k = kind.get(r)!;
    const b = box.get(r)!;
    if (b.mx.x - b.mn.x < 3) return k;
    let x = 0, y = 0, az = 0;
    for (let j = 0; j < 3; j++) { p.fromBufferAttribute(pos, idx.getX(i * 3 + j)).applyMatrix4(mesh.matrixWorld); x += p.x / 3; y += p.y / 3; az += Math.abs(p.z) / 3; }
    if (y > 0.8 && x > f.xr + 1.95 && x < f.xf - 0.7 && az < 0.34) return 'halo';
    if (y > 0.15 && y < 0.62 && Math.abs(x - f.xf) < 0.45 && az > 0.3) return 'carbon';
    if (y > 0.15 && y < 0.6 && Math.abs(x - f.xr) < 0.45 && az > 0.38) return 'carbon';
    return k;
  });
}

export async function paintZones(root: THREE.Object3D): Promise<number> {
  const named = new Map<string, THREE.Material>();
  root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) for (const x of materialsOf(m)) if (!named.has(x.name)) named.set(x.name, x); });
  const carbon = named.get(CAR_MODEL.materials.carbon), paint = named.get(CAR_MODEL.materials.primary) ?? named.get(CAR_MODEL.materials.secondary);
  if (!carbon || !paint) return 0;
  root.updateMatrixWorld(true);
  const wheel = (n: string) => { const w = root.getObjectByName(n); return w ? new THREE.Vector3().setFromMatrixPosition(w.matrixWorld) : null; };
  const fl = wheel('wheel_FL'), rl = wheel('wheel_RL');
  if (!fl || !rl) return 0;
  const xf = fl.x, xr = rl.x, base = xf - xr;
  const zoneMat = new Map<string, THREE.Material>();
  const matFor = (zone: string) => {
    if (zone === 'carbon') return carbon;
    let m = zoneMat.get(zone);
    if (!m) { m = paint.clone(); m.name = zone; zoneMat.set(zone, m); }
    return m;
  };
  const painted = new Set<string>([CAR_MODEL.materials.primary, CAR_MODEL.materials.secondary]);
  let top = 0, front = -Infinity;
  const pending: { mesh: THREE.Mesh; faceZone: string[]; faceX: number[]; faceAz: number[]; faceY: number[]; faceHalo: boolean[]; faceOut: number[]; faceUp: number[] }[] = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  const meshes: THREE.Mesh[] = [];
  root.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material) || mesh.name.startsWith('decal') || mesh.parent?.name.startsWith('decal')) return;
    const name = mesh.material.name;
    if (!painted.has(name) && name !== CAR_MODEL.materials.carbon) return;
    if (/wheel|band|mejora/.test(mesh.name) || /wheel|band|mejora/.test(mesh.parent?.name ?? '')) return;
    meshes.push(mesh);
    const pos = mesh.geometry.attributes.position;
    for (let i = 0; i < pos.count; i += 3) {
      a.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
      top = Math.max(top, a.y);
      if (painted.has(name) && Math.abs(a.z) < 0.2 && a.y > 0.12 && a.y < 0.6) front = Math.max(front, a.x);
    }
  });
  let moved = 0;
  // La raya entre costado y lateral, recta: los triángulos que la cruzan se cortan por esa altura antes de pintar.
  const splitY = 0.42 * top;
  for (const mesh of meshes) { mesh.geometry = splitAtHeight(mesh.geometry, mesh.matrixWorld, splitY); await breath(30); }
  // [19/11/2026] Y el borde del fondo plano, también recto (antes salía en sierra por los triángulos).
  for (const mesh of meshes) { mesh.geometry = splitAtHeight(mesh.geometry, mesh.matrixWorld, FLOOR_TOP); await breath(30); }
  // [MJ14] Y el del suelo de carbono (0,17 m), recto también.
  for (const mesh of meshes) { mesh.geometry = splitAtHeight(mesh.geometry, mesh.matrixWorld, 0.17); await breath(30); }
  for (const mesh of meshes) { mesh.geometry = splitAtHeight(mesh.geometry, mesh.matrixWorld, 0.62); await breath(30); }
  for (const mesh of meshes) {
    const geo = mesh.geometry, pos = geo.attributes.position, idx = geo.index;
    if (!idx) continue;
    const wasCarbon = (mesh.material as THREE.Material).name === CAR_MODEL.materials.carbon;
    // [19/11/2026, el usuario: «define bien todo el coche con todas las piezas por separado»] Lo que el modelo trae en
    // carbono son piezas sueltas (halo, brazos de suspensión, tomas de freno, fondo, laterales del pontón, aleta…). Cada
    // pieza se decide entera: carbono, halo, alerón o carrocería pintada. Así no quedan piezas pintadas a medias, en sierra.
    const shellOf = carbonShells(mesh, { xf, xr, top }, wasCarbon);
    await breath(30);
    const faceZone: string[] = [];
    const faceX: number[] = [], faceAz: number[] = [], faceNy: number[] = [], faceYs: number[] = [], faceHalo: boolean[] = [], faceOut: number[] = [], faceUp: number[] = [];
    for (let i = 0; i < idx.count; i += 3) {
      if (i % 60000 === 0) await breath(30);
      const i0 = idx.getX(i), i1 = idx.getX(i + 1), i2 = idx.getX(i + 2);
      a.fromBufferAttribute(pos, i0).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(pos, i1).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(pos, i2).applyMatrix4(mesh.matrixWorld);
      const x = (a.x + b.x + c.x) / 3, y = (a.y + b.y + c.y) / 3, z = (a.z + b.z + c.z) / 3, az = Math.abs(z);
      n.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)).normalize();
      const u = (x - xr) / base;
      let zone: string;
      // El ala delantera, menos el morro que pasa por encima de su centro.
      const frontWing = x > xf + 0.35 && (y < 0.36 || (az > 0.5 && y < 0.6)) && !(az < 0.17 && y > 0.11 && !(Math.abs(n.y) > 0.75 && az > 0.08 && y < 0.2));
      // [MJ14, 20/11/2026] El alerón trasero empieza más arriba: por debajo (viga, brazos de la suspensión trasera) es carbono.
      const rearWing = x < xr - 0.15 && (y > 0.62 || (az > 0.4 && y > 0.36));   // las placas bajan más
      // [19/11/2026, el usuario: «revisa la parte de atrás»] Detrás del eje trasero y por debajo del alerón (difusor, viga y
      // estructura de choque) todo es carbono: antes salía pintado a trozos.
      // [MJ14] Hasta la altura del alerón (antes 0,36 m): la viga y la estructura de detrás del eje, de carbono.
      const rearLow = x < xr - 0.1 && y <= 0.62;
      // Placas: las caras de los extremos que miran de lado.
      // Las piezas sueltas que son carbono (tomas de freno, suspensión) lo son entero, estén donde estén.
      // [MJ14, 20/11/2026] (el usuario: «¿por qué los coches tienen la suspensión pintada, el halo pintado, el asiento pintado?…
      // Hay partes del suelo que evidentemente no tienen que estar pintado») Sin livery: la suspensión y las tomas de freno
      // junto a las ruedas (lo que sale de la carrocería hacia ellas), el suelo y sus bordes, y detrás del eje trasero por
      // debajo del alerón. El halo, el asiento y la cabina se deciden abajo, con la caja del halo.
      const suspFront = x > xf - 0.55 && x < xf + 0.3 && az > 0.27 && y > 0.1 && y < 0.7;
      const suspRear = Math.abs(x - xr) < 0.55 && (az > 0.42 || x < xr - 0.1) && az > 0.12 && y > 0.1 && y < 0.62;
      const floor = y < 0.17 && !(x > xf + 0.35);
      if (shellOf && shellOf[i / 3] === 'carbon') zone = 'carbon';
      else if (suspFront || suspRear || floor) zone = 'carbon';
      else if (frontWing) zone = az > 0.6 && Math.abs(n.z) > 0.6 ? 'zona_placas' : 'zona_alerones';
      else if (rearLow) zone = 'carbon';
      // [MJ14] El pilar del alerón trasero (vertical, en el centro), de carbono.
      else if (x < xr + 0.1 && y > 0.62 && y < 0.88 && az < 0.12 && Math.abs(n.y) < 0.35) zone = 'carbon';
      // Placas del alerón trasero: las caras de los extremos que miran de lado; los planos (casi horizontales) son alerón.
      else if (rearWing) zone = az > 0.3 && Math.abs(n.z) > 0.6 ? 'zona_placas' : 'zona_alerones';
      // [19/11/2026, el usuario: «el suelo es una parte más pequeña»] Solo el borde fino del fondo plano y su cara de arriba,
      // plana y pegada al suelo; lo de debajo del pontón es carrocería y va pintado.
      else if (y < FLOOR_TOP || (n.y > 0.85 && y < 0.12 && u > 0.05 && u < 0.85) || (n.y < -0.7 && y < 0.1)) zone = 'carbon';
      else {
        const piece = shellOf ? shellOf[i / 3] : 'paint';
        if (piece === 'carbon') zone = 'carbon';
        else if (piece === 'halo') zone = 'carbon';   // [MJ14, 20/11/2026] el halo no lleva livery
        else if (x > front - 0.45 && az < 0.25) zone = 'zona_punta';
        else if (x > xf - 0.05) zone = y > 0.42 * top || n.y > 0.5 ? 'zona_cuerpo' : 'zona_lateral';
        else if (az < 0.05 && y > 0.75 * top && u < 0.55) zone = 'zona_aleta';
        else if (u < 0.6 && az < 0.24 && n.y > 0.15 && y > 0.45 * top) zone = 'zona_tapa';
        else if (u > 0.2 && u < 0.78 && az > 0.24 && n.y > 0.35 && y > 0.42 * top) zone = 'zona_ponton';
        else if (u >= 0.6 && n.y > 0.3 && y > 0.42 * top) zone = 'zona_cuerpo';
        // Los costados, partidos en alto y bajo (casi todas las libreas los parten así).
        else zone = y > 0.42 * top ? 'zona_costado' : 'zona_lateral';
      }
      faceZone.push(zone); faceX.push(x); faceAz.push(az); faceNy.push(Math.abs(n.y)); faceYs.push(y);
      faceHalo.push(Boolean(shellOf && shellOf[i / 3] === 'halo'));
      faceOut.push(z === 0 ? 0 : n.z * Math.sign(z)); faceUp.push(n.y);
    }
    // Fronteras sin dientes: dos pasadas en las que cada cara pintada toma la zona que más tienen ella y sus vecinas
    // (las que comparten vértice). El carbono no se mueve.
    // Los vértices de las costuras van repetidos: se reconocen por su posición (al milímetro).
    await breath(30);
    const { id: spot, count: spots } = weld(pos), faces = faceZone.length, corner = new Uint32Array(faces * 3), first = new Uint32Array(spots + 1);
    for (let i = 0; i < corner.length; i++) { corner[i] = spot[idx.getX(i)]; first[corner[i] + 1]++; }
    for (let i = 0; i < spots; i++) first[i + 1] += first[i];
    const near = new Uint32Array(corner.length), filled = first.slice();
    for (let i = 0; i < corner.length; i++) near[filled[corner[i]]++] = Math.floor(i / 3);
    const zoneNames = [...new Set(faceZone)], CARBON = zoneNames.indexOf('carbon'), sides = zoneNames.map(z => z === 'zona_costado' || z === 'zona_lateral');
    let codes = Uint8Array.from(faceZone, z => zoneNames.indexOf(z));
    const votes = new Uint32Array(zoneNames.length), order: number[] = [];
    for (let pass = 0; pass < 3; pass++) {
      await breath(30);
      const next = codes.slice();
      for (let f = 0; f < faces; f++) {
        if (codes[f] === CARBON) continue;
        order.length = 0;
        for (let k = 0; k < 3; k++) for (let i = first[corner[f * 3 + k]], end = first[corner[f * 3 + k] + 1]; i < end; i++) {
          const z = codes[near[i]]; if (z !== CARBON && !votes[z]++) order.push(z);
        }
        let best = codes[f], most = 0;
        for (const z of order) { if (votes[z] > most) { best = z; most = votes[z]; } votes[z] = 0; }
        // Entre costado y lateral manda la altura (la raya es recta, ya cortada).
        next[f] = sides[codes[f]] && sides[best] ? codes[f] : best;
      }
      codes = next;
    }
    for (let f = 0; f < faces; f++) faceZone[f] = zoneNames[codes[f]];
    // [19/11/2026, el usuario: «el morro… pinta parte del alerón por los laterales»] El morro es la pieza que sigue unida
    // a la carrocería; las piezas sueltas del ala delantera son alerón aunque pasen por debajo del morro. Se recorre la malla
    // desde la carrocería por los vértices compartidos; si el ala está soldada al morro (todo alcanzado), se deja la regla.
    {
      const reached = new Uint8Array(faceZone.length), queue: number[] = [];
      for (let f = 0; f < faceZone.length; f++) if (faceX[f] < xf && faceZone[f] !== 'carbon') { reached[f] = 1; queue.push(f); }
      const seeded = queue.length > 0;
      while (queue.length) {
        const f = queue.pop()!;
        for (let k = 0; k < 3; k++) for (let i = first[corner[f * 3 + k]], end = first[corner[f * 3 + k] + 1]; i < end; i++) { const g = near[i]; if (!reached[g]) { reached[g] = 1; queue.push(g); } }
      }
      const ahead = faceZone.map((_, f) => f).filter(f => faceX[f] > xf + 0.35 && faceZone[f] !== 'carbon');
      const loose = ahead.filter(f => !reached[f]);
      // Una parte de la malla sin nada de la carrocería (solo el ala, por ejemplo) se queda con la regla de antes.
      if (seeded && loose.length > ahead.length * 0.15) for (const f of ahead) {
        if (!reached[f]) { if (faceZone[f] !== 'zona_placas') faceZone[f] = 'zona_alerones'; }
        else if (faceZone[f] === 'zona_alerones' && faceAz[f] < 0.25) faceZone[f] = 'zona_punta';
      }
      // [19/11/2026, el usuario: «en el morro hay dos líneas negras»] Las caras que no son planas (de lado o de frente)
      // pegadas a la punta del morro son morro, no alerón: los elementos del ala son láminas casi horizontales.
      for (const f of ahead) if (faceZone[f] === 'zona_alerones' && faceAz[f] < 0.17 && faceNy[f] < 0.6) faceZone[f] = 'zona_punta';
    }
    pending.push({ mesh, faceZone, faceX, faceAz, faceY: faceYs, faceHalo, faceOut, faceUp });
  }
  // [MJ14, 20/11/2026] El asiento y el interior de la cabina, de carbono: las caras dentro de la planta del halo (con un poco de margen
  // hacia atrás, el reposacabezas) y por debajo de su base. La caja del halo sale de sus caras.
  const halo = { x0: Infinity, x1: -Infinity, y0: Infinity, az: 0 };
  for (const p of pending) p.faceHalo.forEach((h, f) => { if (!h) return; halo.x0 = Math.min(halo.x0, p.faceX[f]); halo.x1 = Math.max(halo.x1, p.faceX[f]); halo.y0 = Math.min(halo.y0, p.faceY[f]); halo.az = Math.max(halo.az, p.faceAz[f]); });
  const cockpit = Number.isFinite(halo.x0) ? { x0: halo.x0 - 0.12, x1: halo.x1 - 0.35, az: halo.az * 0.82, y1: halo.y0 + 0.04 } : null;
  for (const { mesh, faceZone, faceX, faceAz, faceY, faceOut, faceUp } of pending) {
    if (cockpit) for (let f = 0; f < faceZone.length; f++) {
      // Solo lo de dentro: caras que no miran hacia fuera (el costado del monocasco sí va pintado) y, las que miran hacia
      // arriba (asiento, fondo de la cabina), más cerca del centro que el borde de la cabina.
      const inside = faceOut[f] < 0.3 && (faceUp[f] < 0.5 || faceAz[f] < cockpit.az * 0.8);
      if (inside && faceZone[f] !== 'carbon' && faceX[f] > cockpit.x0 && faceX[f] < cockpit.x1 && faceAz[f] < cockpit.az && faceY[f] < cockpit.y1 && faceY[f] > 0.3) faceZone[f] = 'carbon';
    }
    await breath(30);
    const geo = mesh.geometry, pos = geo.attributes.position, idx = geo.index!;
    const buckets = new Map<string, number[]>();
    for (let f = 0; f < faceZone.length; f++) {
      const zone = faceZone[f];
      if (!buckets.has(zone)) buckets.set(zone, []);
      buckets.get(zone)!.push(idx.getX(f * 3), idx.getX(f * 3 + 1), idx.getX(f * 3 + 2));
    }
    const zones = [...buckets.keys()];
    const index: number[] = [];
    geo.clearGroups();
    zones.forEach((zone, k) => { const list = buckets.get(zone)!; geo.addGroup(index.length, list.length, k); for (const v of list) index.push(v); });
    geo.setIndex(index);
    // [TL4] Posición y normal de cada vértice en el coche, para la pintura proyectada (liveryPaint.ts).
    const cp = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { a.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld); cp[i * 3] = a.x; cp[i * 3 + 1] = a.y; cp[i * 3 + 2] = a.z; }
    geo.setAttribute('carPos', new THREE.BufferAttribute(cp, 3));
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const nm = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld), nrm = geo.attributes.normal, cn = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) { n.fromBufferAttribute(nrm, i).applyMatrix3(nm).normalize(); cn[i * 3] = n.x; cn[i * 3 + 1] = n.y; cn[i * 3 + 2] = n.z; }
    geo.setAttribute('carNormal', new THREE.BufferAttribute(cn, 3));
    mesh.material = zones.map(matFor);
    moved += zones.length;
  }
  // Medidas para la proyección.
  let x0 = Infinity, x1 = -Infinity, half = 0;
  root.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i += 7) { a.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); x0 = Math.min(x0, a.x); x1 = Math.max(x1, a.x); half = Math.max(half, Math.abs(a.z)); } });
  root.userData.carFrame = { x0, x1, xr, xf, top, half };
  return moved;
}

/**
 * [TL4] Corta por la altura `h` (en el mundo) los triángulos que la cruzan, para que una frontera de color a esa altura
 * salga recta. Devuelve una geometría con índice nuevo; todos los atributos se interpolan en el corte.
 */
function splitAtHeight(geo: THREE.BufferGeometry, world: THREE.Matrix4, h: number): THREE.BufferGeometry {
  // Lo que ya se cortó a otra altura viene suelto (cada cara con sus tres vértices): no hay que volver a soltarlo.
  const loose = geo.userData.suelta === true, src = !loose && geo.index ? geo.toNonIndexed() : geo;
  const pos = src.attributes.position;
  const v = new THREE.Vector3();
  const ys = new Float64Array(pos.count);
  for (let i = 0; i < pos.count; i++) ys[i] = v.fromBufferAttribute(pos, i).applyMatrix4(world).y;
  // Cada vértice que sale es uno de los de antes (`from`) o el corte entre dos (`to` y cuánto, `s`). Apuntarlo en listas de
  // números, sin un objeto por vértice, baja la preparación del coche de segundos a décimas.
  let cuts = 0;
  for (let t = 0; t < pos.count; t += 3) { const n = Number(ys[t] > h) + Number(ys[t + 1] > h) + Number(ys[t + 2] > h); if (n === 1 || n === 2) cuts++; }
  if (loose && !cuts) return geo;
  const count = pos.count + cuts * 6, from = new Uint32Array(count), to = new Uint32Array(count), s = new Float64Array(count);
  let w = 0;
  const vert = (i: number) => { from[w] = i; to[w++] = i; };
  const cut = (i: number, j: number) => { from[w] = i; to[w] = j; s[w++] = (h - ys[i]) / (ys[j] - ys[i]); };
  for (let t = 0; t < pos.count; t += 3) {
    const up0 = ys[t] > h, up1 = ys[t + 1] > h, up2 = ys[t + 2] > h;
    if (up0 === up1 && up1 === up2) { vert(t); vert(t + 1); vert(t + 2); continue; }
    // El vértice solo a un lado (a) y los otros dos (b, c), conservando el orden de las caras.
    const k = up1 === up2 ? 0 : up0 === up2 ? 1 : 2, a = t + k, b = t + (k + 1) % 3, c = t + (k + 2) % 3;
    vert(a); cut(a, b); cut(a, c);
    cut(a, b); vert(b); vert(c);
    cut(a, b); vert(c); cut(a, c);
  }
  const res = new THREE.BufferGeometry();
  for (const [name, attr] of Object.entries(src.attributes)) {
    const size = attr.itemSize, out = new Float32Array(count * size), plain = attr instanceof THREE.BufferAttribute && !attr.normalized;
    const all = plain ? attr.array : new Float64Array(attr.count * size);
    if (!plain) for (let i = 0; i < attr.count; i++) for (let k = 0; k < size; k++) all[i * size + k] = attr.getComponent(i, k);
    for (let i = 0; i < count; i++) for (let k = 0; k < size; k++) { const x = all[from[i] * size + k]; out[i * size + k] = from[i] === to[i] ? x : x + (all[to[i] * size + k] - x) * s[i]; }
    res.setAttribute(name, new THREE.BufferAttribute(out, size));
  }
  const index = new (count > 65535 ? Uint32Array : Uint16Array)(count);
  for (let i = 0; i < count; i++) index[i] = i;
  res.setIndex(new THREE.BufferAttribute(index, 1));
  res.userData.suelta = true;
  return res;
}

/** [TL4] Piezas de las mejoras del coche de un año (una vez por archivo); null si no llegan: el coche se ve sin ellas. */
const upgradeCache = new Map<string, Promise<THREE.Object3D | null>>();
export function loadUpgradeParts(base: string, year: number | null | undefined): Promise<THREE.Object3D | null> {
  const file = upgradePartsFile(year);
  if (!upgradeCache.has(file)) upgradeCache.set(file, loadModel(modelUrl(base, file)).then(g => g.scene).catch(() => null));
  return upgradeCache.get(file)!;
}

/**
 * [TL4] Monta en un coche las piezas de sus mejoras (las de cada pieza hasta su nivel), pintadas con su librea. Devuelve
 * el grupo montado (para quitarlo) o null si no hay ninguna.
 */
export function mountUpgrades(root: THREE.Object3D, parts: THREE.Object3D | null, levels: UpgradeLevels | null | undefined,
  livery: { primary: string; secondary: string }): THREE.Object3D | null {
  root.getObjectByName('mejoras')?.removeFromParent();
  if (!parts || !levels) return null;
  const names = new Set(upgradeNodeNames(levels));
  if (!names.size) return null;
  const group = new THREE.Group();
  group.name = 'mejoras';
  parts.traverse(o => {
    if (!names.has(o.name)) return;
    const copy = o.clone(true);
    copy.traverse(n => {
      const mesh = n as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(m => m.clone()) : mesh.material.clone();
      mesh.castShadow = true;
    });
    group.add(copy);
  });
  applyLivery(group, liveryColors(livery, '#ffffff'));
  root.add(group);
  return group;
}

const materialsOf = (mesh: THREE.Mesh) => (Array.isArray(mesh.material) ? mesh.material : [mesh.material]);

/** Textura con un texto centrado para una superficie de rótulos (coordenadas de glTF: sin voltear). */
export function textTexture(text: string, color: string, aspect: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.height = 128;
  canvas.width = Math.max(48, Math.round(128 * aspect));
  const ctx = canvas.getContext('2d');
  if (ctx && text) {
    const label = text.toUpperCase(), limit = canvas.width * 0.92;
    let size = 96;
    ctx.font = `800 ${size}px sans-serif`;
    const width = ctx.measureText(label).width;
    if (width > limit) size = Math.floor(size * limit / width);
    ctx.font = `800 ${size}px sans-serif`;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, canvas.width / 2, 68);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** [TL7] Letras de los logotipos: las de la interfaz (ya cargadas), con respaldo del sistema. */
const LOGO_FONT = {
  condensada: '"Barlow Condensed", "Arial Narrow", sans-serif',
  redonda: '"Barlow", "Segoe UI", Arial, sans-serif',
  pesada: '"Arial Black", "Barlow", sans-serif',
};
if (typeof document !== 'undefined') {
  for (const f of ['800 64px "Barlow Condensed"', 'italic 800 64px "Barlow Condensed"', '700 64px "Barlow"', '600 64px "Barlow"']) void document.fonts?.load?.(f).catch(() => undefined);
}

/** Emblema de un logotipo, centrado en (cx, cy) y de alto `s`. */
function drawEmblem(ctx: CanvasRenderingContext2D, kind: BrandEmblem | undefined, cx: number, cy: number, s: number, color: string, ink: string): void {
  const r = s / 2;
  ctx.save();
  ctx.fillStyle = color; ctx.strokeStyle = ink;
  ctx.beginPath();
  switch (kind) {
    case 'circulo': ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.fillStyle = ink; ctx.arc(cx, cy, r * 0.42, 0, Math.PI * 2); ctx.fill(); break;
    case 'escudo': ctx.moveTo(cx - r * 0.8, cy - r); ctx.lineTo(cx + r * 0.8, cy - r); ctx.lineTo(cx + r * 0.8, cy + r * 0.1); ctx.quadraticCurveTo(cx + r * 0.6, cy + r * 0.8, cx, cy + r); ctx.quadraticCurveTo(cx - r * 0.6, cy + r * 0.8, cx - r * 0.8, cy + r * 0.1); ctx.closePath(); ctx.fill();
      ctx.fillStyle = ink; ctx.fillRect(cx - r * 0.12, cy - r * 0.75, r * 0.24, r * 1.35); break;
    case 'rombo': ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r * 0.85, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r * 0.85, cy); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.fillStyle = ink; ctx.moveTo(cx, cy - r * 0.45); ctx.lineTo(cx + r * 0.38, cy); ctx.lineTo(cx, cy + r * 0.45); ctx.lineTo(cx - r * 0.38, cy); ctx.closePath(); ctx.fill(); break;
    case 'ala': ctx.moveTo(cx - r, cy + r * 0.6); ctx.quadraticCurveTo(cx - r * 0.1, cy - r * 1.1, cx + r * 1.1, cy - r * 0.7); ctx.quadraticCurveTo(cx + r * 0.1, cy - r * 0.2, cx - r * 0.35, cy + r * 0.6); ctx.closePath(); ctx.fill(); break;
    case 'estrella': for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * 0.42 : r, a = -Math.PI / 2 + i * Math.PI / 5; ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); break;
    case 'barras': for (let i = 0; i < 4; i++) { const h = s * (0.45 + i * 0.18); ctx.fillRect(cx - r + i * r * 0.52, cy + r - h, r * 0.38, h); } break;
    case 'gota': ctx.moveTo(cx, cy - r); ctx.bezierCurveTo(cx + r * 1.05, cy - r * 0.05, cx + r * 0.85, cy + r, cx, cy + r); ctx.bezierCurveTo(cx - r * 0.85, cy + r, cx - r * 1.05, cy - r * 0.05, cx, cy - r); ctx.fill(); break;
    case 'concha': for (let i = 0; i < 7; i++) { const a = Math.PI + (i / 6) * Math.PI; ctx.moveTo(cx, cy + r * 0.8); ctx.lineTo(cx + Math.cos(a - 0.2) * r, cy + r * 0.8 + Math.sin(a - 0.2) * r * 1.6); ctx.lineTo(cx + Math.cos(a + 0.2) * r, cy + r * 0.8 + Math.sin(a + 0.2) * r * 1.6); ctx.closePath(); } ctx.fill(); break;
    default: break;
  }
  ctx.restore();
}

/**
 * [TL7] Logotipo de un patrocinador (data/brands.ts) para una superficie de proporción `aspect`: palabra grande que
 * llena el alto, letra pesada y trabajada, con su placa, emblema, dos tonos o trazo. `under` es el color de lo que hay
 * debajo, para que la letra contraste cuando la marca no tiene color propio.
 */
export function brandTexture(name: string, under: string, aspect: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.height = 256;
  canvas.width = Math.max(128, Math.round(256 * aspect));
  const ctx = canvas.getContext('2d');
  // [TL7] Los patrocinadores principales llevan su logotipo dibujado a mano (logos.ts).
  // [TL4] «@toro»: emblema del equipo.
  const hand = name.startsWith('@') ? EMBLEMS[name.slice(1)] : LOGOS[name];
  if (ctx && name && hand) {
    hand(ctx, canvas.width, canvas.height, textColorOn(under) === '#ffffff');
  } else if (ctx && name) {
    const style = brandStyle(name);
    const W = canvas.width, H = canvas.height;
    const auto = textColorOn(under);
    const readable = (c: string | undefined) => (c && contrast(c, under) >= 2.4 ? c : auto);
    const lower = style.kind === 'minusculas';
    const label = lower ? name.toLowerCase() : name.toUpperCase();
    // Letra, cursiva y separación de cada forma.
    const look: Record<string, { font: string; weight: number; italic: boolean; track: number; fill: number }> = {
      bloque: { font: LOGO_FONT.pesada, weight: 900, italic: true, track: -0.02, fill: 0.78 },
      ancho: { font: LOGO_FONT.pesada, weight: 900, italic: false, track: -0.04, fill: 0.8 },
      espaciado: { font: LOGO_FONT.pesada, weight: 900, italic: false, track: 0.16, fill: 0.62 },
      minusculas: { font: LOGO_FONT.redonda, weight: 700, italic: false, track: -0.03, fill: 0.92 },
      caja: { font: LOGO_FONT.condensada, weight: 800, italic: true, track: 0.02, fill: 0.58 },
      insignia: { font: LOGO_FONT.condensada, weight: 800, italic: false, track: 0.03, fill: 0.74 },
      'dos-tonos': { font: LOGO_FONT.condensada, weight: 800, italic: true, track: 0, fill: 0.8 },
      subrayado: { font: LOGO_FONT.condensada, weight: 800, italic: true, track: 0.02, fill: 0.66 },
    };
    const L = look[style.kind];
    let size = Math.round(H * L.fill);
    const setFont = () => { ctx.font = `${L.italic ? 'italic ' : ''}${L.weight} ${size}px ${L.font}`; ctx.letterSpacing = `${Math.round(L.track * size)}px`; };
    setFont();
    const emblemW = style.kind === 'insignia' ? H * 0.78 : 0;
    const margin = style.kind === 'caja' ? H * 0.34 : H * 0.06;
    const room = W - margin * 2 - emblemW;
    let textW = ctx.measureText(label).width, squeeze = 1;
    if (textW > room) {
      squeeze = Math.max(0.68, room / textW);
      if (textW * squeeze > room) { size = Math.floor(size * room / (textW * squeeze)); setFont(); textW = ctx.measureText(label).width; }
    }
    const wordW = textW * squeeze, total = wordW + emblemW;
    let x = (W - total) / 2;
    const cy = H / 2;
    if (style.kind === 'caja') {
      const bh = H * 0.86, bw = Math.min(W - 4, wordW + H * 0.5), bx = (W - bw) / 2, sl = bh * 0.22;
      ctx.fillStyle = style.bg ?? '#111111';
      ctx.beginPath(); ctx.moveTo(bx + sl, cy - bh / 2); ctx.lineTo(bx + bw, cy - bh / 2); ctx.lineTo(bx + bw - sl, cy + bh / 2); ctx.lineTo(bx, cy + bh / 2); ctx.closePath(); ctx.fill();
    }
    if (emblemW) { drawEmblem(ctx, style.emblem, x + emblemW * 0.45, cy, H * 0.7, style.bg ?? '#e10600', under); x += emblemW; }
    const ink = style.kind === 'caja' ? (style.fg ?? textColorOn(style.bg ?? '#111111')) : readable(style.fg);
    ctx.save();
    ctx.translate(x, cy + size * 0.05);
    ctx.scale(squeeze, 1);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    if (style.kind === 'dos-tonos') {
      const cut = Math.min(label.length - 1, style.split ?? Math.ceil(label.length / 2));
      const first = label.slice(0, cut), rest = label.slice(cut);
      ctx.fillStyle = ink; ctx.fillText(first, 0, 0);
      ctx.fillStyle = readable(style.bg); ctx.fillText(rest, ctx.measureText(first).width, 0);
    } else {
      ctx.fillStyle = ink; ctx.fillText(label, 0, 0);
    }
    ctx.restore();
    if (style.kind === 'subrayado') {
      ctx.fillStyle = readable(style.bg);
      const y = cy + size * 0.48, x0 = (W - total) / 2;
      ctx.beginPath(); ctx.moveTo(x0, y + H * 0.05); ctx.quadraticCurveTo(x0 + wordW * 0.5, y - H * 0.06, x0 + wordW, y - H * 0.02); ctx.lineTo(x0 + wordW, y + H * 0.03); ctx.quadraticCurveTo(x0 + wordW * 0.5, y, x0, y + H * 0.1); ctx.closePath(); ctx.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Contraste aproximado entre dos colores (relación de luminancias, como en WCAG). */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => { const n = (i: number) => { const c = parseInt(hex.slice(i, i + 2), 16) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * n(1) + 0.7152 * n(3) + 0.0722 * n(5); };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** Pone la textura en las mallas que usan el material `name` (superficies transparentes pegadas a la carrocería). */
export function setDecal(root: THREE.Object3D, name: string, texture: THREE.Texture): void {
  root.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const material of materialsOf(mesh)) {
      if (material.name !== name) continue;
      const decal = material as THREE.MeshStandardMaterial;
      decal.map = texture;
      decal.color.set('#ffffff');
      decal.transparent = true;
      decal.opacity = 1;
      decal.alphaTest = 0;
      decal.depthWrite = false;
      decal.polygonOffset = true;
      decal.polygonOffsetFactor = -2;
      decal.needsUpdate = true;
    }
  });
}

/** Materiales del modelo con ese nombre. */
export function materialsNamed(root: THREE.Object3D, name: string): THREE.MeshStandardMaterial[] {
  const found = new Set<THREE.MeshStandardMaterial>();
  root.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (mesh.isMesh) for (const material of materialsOf(mesh)) if (material.name === name) found.add(material as THREE.MeshStandardMaterial);
  });
  return [...found];
}

/** Proporción (ancho/alto) de cada superficie de rótulos del monoplaza. */
const DECAL_ASPECT: Record<string, number> = {
  // [TL7] Medidas en el coche (ancho/alto de cada superficie, medidas en Blender): antes el morro se dibujaba como si
  // fuera alto (0,55) y el alerón trasero, como la mitad de ancho, y el texto salía estirado o aplastado.
  [CAR_MODEL.decals.sidepod]: 2.35, [CAR_MODEL.decals.engine]: 3.55, [CAR_MODEL.decals.rearwing]: 4.55, [CAR_MODEL.decals.nose]: 1.93,
  [CAR_MODEL.decals.frontwing]: 3.58, [CAR_MODEL.decals.noseside]: 4.95, [CAR_MODEL.decals.endplate]: 1.65, [CAR_MODEL.decals.fin]: 2.11,
  [CAR_MODEL.decals.sidepodside]: 3.85, [CAR_MODEL.decals.enginebig]: 3.34, [CAR_MODEL.decals.nosetop]: 3.85, [CAR_MODEL.decals.halo]: 3.01, [CAR_MODEL.decals.nosecone]: 4.58,
};
/** Superficies del dorsal: llevan el número, no una marca. */
const NUMBER_DECALS = new Set<string>([CAR_MODEL.decals.nose, CAR_MODEL.decals.fin]);
/** Color de fondo de las superficies que van sobre la fibra (sin pintar). */
const CARBON_BACKGROUND = '#111111';

/**
 * Viste el monoplaza con una librea: pintura, patrocinadores, dorsal y banda del compuesto. Devuelve cómo liberar
 * las texturas de los rótulos (para vestir después el mismo modelo con otra librea).
 */
export function dressCar(
  root: THREE.Object3D, livery: { primary: string; secondary: string; sponsors: string[]; zones?: Partial<Record<string, string>>; emblem?: string; art?: LiveryArt; artKey?: string; numberColor?: string; decalSlots?: Partial<Record<string, string>> }, number: number, compoundColor: string, own?: LiveryStore,
): () => void {
  applyLivery(root, liveryColors(livery, compoundColor));
  // [MD18] Acabado de los alerones (son piezas aparte del modelo; la livery no añade ninguna).
  finishWings(root, livery.art?.finish?.wings);
  // [TL4] Librea dibujada: la carrocería lee el dibujo proyectado y los rótulos sueltos se apagan (salvo los dorsales).
  const frame = root.userData.carFrame as CarFrame | undefined;
  if (livery.art && frame) {
    const tex = liveryTextures(livery.artKey ?? JSON.stringify(livery.art).length + livery.primary, livery.art, frame, own);
    root.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      if (!list.some(m => BODY_ZONES.has(m.name))) return;
      const next = list.map(m => (BODY_ZONES.has(m.name) ? projectedMaterial(m, tex, frame) : m));
      mesh.material = Array.isArray(mesh.material) ? next : next[0];
    });
    // El halo, de una pieza y de un color (el de la librea).
    const halo = livery.art.halo ?? livery.art.base;
    root.traverse(o => { const mesh = o as THREE.Mesh; if (mesh.isMesh) for (const m of materialsOf(mesh)) if (m.name === 'zona_halo') (m as THREE.MeshStandardMaterial).color.set(halo); });
  }
  const textures: THREE.Texture[] = [];
  for (const [material, rawText] of Object.entries(decalTexts(livery, number))) {
    // [TL5] Con librea dibujada solo quedan los dorsales y los rótulos que la librea pide (las placas del alerón de tu librea).
    const text = livery.art && !NUMBER_DECALS.has(material) ? livery.decalSlots?.[material] ?? '' : rawText;
    // [26/12/2026, el usuario: el iPhone cerraba la página al entrar en carrera] Los que van apagados no llevan lienzo: eran 11 vacíos por coche.
    if (livery.art && !text && !NUMBER_DECALS.has(material)) continue;
    const background = DECAL_BACKGROUND[material] ?? 'primary';
    // [TL4] Lo que hay debajo de cada rótulo: el color de su zona, si la librea lo dice.
    const zone = DECAL_ZONE[material];
    const under = background === 'carbon' ? CARBON_BACKGROUND : (zone && livery.zones?.[zone]) || livery[background];
    const aspect = DECAL_ASPECT[material] ?? 4;
    const texture = NUMBER_DECALS.has(material) ? textTexture(text, livery.numberColor ?? textColorOn(under), aspect) : brandTexture(text, under, aspect);
    // [TL7] El plano del alerón trasero tiene sus coordenadas de textura al revés: sin esto, el rótulo sale en espejo.
    if (material === CAR_MODEL.decals.rearwing) { texture.wrapS = THREE.RepeatWrapping; texture.repeat.x = -1; texture.offset.x = 1; }
    setDecal(root, material, texture);
    textures.push(texture);
  }
  // [19/11/2026, el usuario: «en el morro hay dos líneas negras»] Con librea dibujada, los rótulos vacíos no se ven: eran
  // rectángulos del color de su zona (los de los lados del morro salían como dos rayas negras). Los dorsales, sí.
  const decalNames = new Set(Object.keys(DECAL_ASPECT));
  root.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (decalNames.has(m.name)) m.visible = !livery.art || NUMBER_DECALS.has(m.name) || Boolean(livery.decalSlots?.[m.name]);
    }
  });
  return () => { for (const texture of textures) texture.dispose(); };
}

/** [MD18] Materiales de los alerones: el acabado elegido (o el del modelo, guardado la primera vez). */
const WING_ZONES = new Set(['zona_alerones', 'zona_placas']);
function finishWings(root: THREE.Object3D, finish: { roughness: number; metalness: number; carbon: number } | undefined): void {
  root.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of materialsOf(mesh)) {
      if (!WING_ZONES.has(m.name)) continue;
      const mat = m as THREE.MeshStandardMaterial;
      const saved = (mat.userData.original ??= { roughness: mat.roughness, metalness: mat.metalness, map: mat.map, envMap: mat.envMap });
      mat.roughness = finish ? finish.roughness : saved.roughness;
      mat.metalness = finish ? finish.metalness : saved.metalness;
      mat.envMap = finish ? studioEnvironment() : saved.envMap;
      mat.map = finish?.carbon ? carbonWeave() : saved.map;
      if (finish?.carbon) mat.color.set('#ffffff');
      mat.needsUpdate = true;
    }
  });
}

/** [TL4] Zonas de la carrocería que pinta la librea dibujada: BODY_ZONES, en carMark.ts ([PW4] la marca también las usa). */

/** [TL4] Zona de la carrocería sobre la que va cada rótulo. */
const DECAL_ZONE: Record<string, string> = {
  [CAR_MODEL.decals.sidepod]: 'zona_ponton', [CAR_MODEL.decals.sidepodside]: 'zona_lateral', [CAR_MODEL.decals.enginebig]: 'zona_costado',
  [CAR_MODEL.decals.engine]: 'zona_tapa', [CAR_MODEL.decals.rearwing]: 'zona_alerones', [CAR_MODEL.decals.nose]: 'zona_cuerpo',
  [CAR_MODEL.decals.nosetop]: 'zona_cuerpo', [CAR_MODEL.decals.noseside]: 'zona_costado', [CAR_MODEL.decals.frontwing]: 'zona_placas',
  [CAR_MODEL.decals.endplate]: 'zona_placas', [CAR_MODEL.decals.fin]: 'zona_aleta', [CAR_MODEL.decals.nosecone]: 'zona_cuerpo',
};

/** Viste el Safety Car (pintura y rótulos) y devuelve los materiales de su barra de luces. */
export function dressSafetyCar(root: THREE.Object3D): THREE.MeshStandardMaterial[] {
  for (const paint of materialsNamed(root, SAFETY_CAR_MODEL.materials.paint)) paint.color.set(SAFETY_CAR_LIVERY.body);
  setDecal(root, SAFETY_CAR_MODEL.decals.door, textTexture('Safety Car', SAFETY_CAR_LIVERY.accent, 3.8));
  setDecal(root, SAFETY_CAR_MODEL.decals.hood, textTexture(SAFETY_CAR_LIVERY.sponsors[0] ?? '', textColorOn(SAFETY_CAR_LIVERY.body), 1.7));
  return materialsNamed(root, SAFETY_CAR_MODEL.materials.lightbar);
}

/** Libera geometrías, materiales y texturas del modelo. */
export function disposeModel(root: THREE.Object3D): void {
  root.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    for (const material of materialsOf(mesh)) {
      (material as THREE.MeshStandardMaterial).map?.dispose();
      material.dispose();
    }
  });
}
