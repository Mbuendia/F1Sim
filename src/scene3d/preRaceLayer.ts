/**
 * [GP5] La parrilla viva de la previa en la escena 3D de la carrera: los coches en sus cajones (escalonados), y en cada
 * uno sus mecánicos sin casco, el ingeniero de pista con la tableta y el piloto (con el chaleco y luego con el mono),
 * todos con los colores de su equipo; las mantas de las cuatro ruedas, el aire acondicionado, el generador, las ruedas de
 * recambio, el carro del ingeniero, el cartel y el cordón; la entrevista con el micro y el cámara; los famosos que
 * pasan; la gente y las máquinas de los boxes y el público de las gradas donde pasa la cámara. Se carga aparte (import
 * dinámico desde RaceCanvas, solo cuando sale la previa) y se libera entera al acabar o saltar (dispose).
 */
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { disposeModel, loadModel } from '../renderer/modelScene';
import { modelUrl } from '../renderer/carModel3d';
import { clockAt, commentatorFor, type PreRaceCallout, type PreRaceScript } from '../simulation/PreRace';
import { carLivery } from '../data/liveries';
import type { CarState } from '../types/f1';
import { CREW_MODEL, dressCrew } from './pitCrew3d';
import { PRE_RACE_PEOPLE, actorAt, availableActors, preRaceCamera, preRaceLayout, type ActorClip, type GridSlot, type LayoutInput, type PersonModel, type Point3, type PreRaceActor, type PreRaceLayout, type PreRaceProp, type PreRaceView } from './preRaceLayout';

const W = (x: number, y: number, z = 0) => new THREE.Vector3(x, z, y);
/** Lo que se espera al paquete de la previa antes de empezar: se pide antes (al abrir el plan de carrera) y, si aun así
 *  no ha llegado, esta previa sale solo con los mecánicos de los boxes; la siguiente ya lo tiene guardado. */
const PACK_WAIT_MS = 1100;
/** Público con figuras a esta distancia de lo que mira la cámara en cada paso: cerca (CROWD_NEAR_M), cuatro por asiento
 *  (dos a cada lado y otra fila detrás), y más lejos dos; hasta CROWD_FIGURES (si no caben, un asiento de cada tantos
 *  de los lejanos). Para que la grada se vea llena de gente de colores (como en las fotos), no de puntos. */
const CROWD_FIGURES = 10000, CROWD_NEAR_M = 60, CROWD_RADIUS_M = 260;
/** Las personas lejos de la cámara (o detrás) no animan: quietas no se nota y ahorra mucho con tanta gente. */
const ANIMATE_M = 70;
const SKIN = ['#e0b49a', '#c68e6c', '#8d5a3c', '#f1c9a9', '#5b3a29'];

export interface Livery { primary: string; secondary: string }
export interface PreRaceLayerInput extends LayoutInput {
  liveries: ReadonlyMap<string, Livery>;
  /** Asientos del público (m, con su altura) y su color. */
  seats: readonly { x: number; y: number; z: number; color: string }[];
  /** La altura de la grada encima de cada punto (null si no hay): el público se pone sobre los escalones que se ven. */
  surfaceAt?: (points: readonly Point3[]) => Promise<(number | null)[]>;
  /** import.meta.env.BASE_URL */
  base: string;
}
export interface PreRaceLayer {
  group: THREE.Group;
  layout: PreRaceLayout;
  /** Personas que salen (sin el paquete, solo mecánicos). */
  people: number;
  /** Pone a cada uno donde le toca en el segundo `t` de la previa (anima solo a los que están cerca de la cámara). */
  update(t: number, dt: number, view?: PreRaceView): void;
  /** Dónde apuntan los rótulos de la parrilla. */
  anchors(t: number): Partial<Record<PreRaceCallout, Point3>>;
  dispose(): void;
}

interface Live {
  actor: PreRaceActor;
  root: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  clip: string;
  z: number;
  /** Hacia dónde mira el modelo: el mecánico de los boxes hacia +X; las personas de Rocketbox, hacia +Z. */
  turn: number;
  crew: boolean;
  phase: number;
}

/** El clip de cada modelo para lo que pide el guion: [nombre, velocidad]; si el modelo no lo tiene, «quieto». */
const CREW_CLIP: Record<ActorClip, [string, number]> = { quieto: ['esperar', 1], hablar: ['esperar', 1], mirar: ['esperar', 1], animar: ['esperar', 1], foto: ['esperar', 1], entrevista: ['esperar', 1], 'entrevista-piloto': ['esperar', 1], 'entrevista-ingeniero': ['esperar', 1], andar: ['correr', 0.5], correr: ['correr', 1] };
const PERSON_CLIP: Record<ActorClip, [string, number]> = { quieto: ['quieto', 1], hablar: ['hablar', 1], mirar: ['mirar', 1], animar: ['animar', 1], foto: ['foto', 1], entrevista: ['entrevista', 1], 'entrevista-piloto': ['entrevista-piloto', 1], 'entrevista-ingeniero': ['entrevista-ingeniero', 1], andar: ['andar', 1], correr: ['andar', 1.7] };

/**
 * La ropa de los personajes de los estudios con los colores de su equipo: la textura horneada lleva el color principal y
 * el secundario en gris (0,7) y la máscara dice dónde va cada uno (rojo el principal, verde el secundario).
 */
function teamWear(source: THREE.Material, mask: THREE.Texture, livery: Livery): THREE.Material {
  const m = (source as THREE.MeshStandardMaterial).clone();
  const c1 = new THREE.Color(livery.primary).multiplyScalar(1 / 0.7), c2 = new THREE.Color(livery.secondary).multiplyScalar(1 / 0.7);
  m.onBeforeCompile = shader => {
    shader.uniforms.mascara = { value: mask };
    shader.uniforms.equipo1 = { value: c1 };
    shader.uniforms.equipo2 = { value: c2 };
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform sampler2D mascara;\nuniform vec3 equipo1;\nuniform vec3 equipo2;\nvoid main() {')
      .replace('#include <map_fragment>', '#include <map_fragment>\n#ifdef USE_MAP\n  vec2 mk = texture2D(mascara, vMapUv).rg;\n  diffuseColor.rgb *= mix(vec3(1.0), equipo1, mk.r) * mix(vec3(1.0), equipo2, mk.g);\n#endif');
  };
  m.customProgramCacheKey = () => 'previa-equipo';
  return m;
}

/** La cara del cartel de un coche: su número grande y el nombre corto del piloto («14 · R. VEGA»), sobre el color del equipo. */
function boardTexture(number: number | undefined, short: string | undefined, livery: Livery): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#f4f4f2'; ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = livery.primary; ctx.fillRect(0, 0, 256, 14); ctx.fillRect(0, 114, 256, 14);
  ctx.fillStyle = '#16181d'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '900 62px "Arial Black", Arial, sans-serif';
  ctx.fillText(number === undefined ? '' : String(number), 128, 54);
  ctx.font = '700 24px Arial, sans-serif';
  ctx.fillText((short ?? '').toUpperCase(), 128, 96);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  // Las coordenadas de textura de los modelos glTF van sin voltear.
  texture.flipY = false;
  return texture;
}

function settle<T>(promises: Promise<T>[], ms: number): Promise<void> {
  return Promise.race([Promise.allSettled(promises).then(() => undefined), new Promise<void>(resolve => setTimeout(resolve, ms))]);
}

export async function createPreRaceLayer(input: PreRaceLayerInput): Promise<PreRaceLayer> {
  const url = (file: string) => modelUrl(input.base, file);
  const pack = new Map<string, GLTF>();
  let built = false, disposed = false;
  const packLoads = [...PRE_RACE_PEOPLE, 'parrilla'].map(name => loadModel(url(`previa/${name}.glb`)).then(g => {
    // Lo que llega tarde no entra en esta previa (ya queda guardado para la siguiente).
    if (built) disposeModel(g.scene); else pack.set(name, g);
  }).catch(() => undefined));
  await settle(packLoads, PACK_WAIT_MS);
  // Sin el mecánico del paquete, el de los boxes (va con el juego).
  const crew = pack.has('mecanico') ? null : await loadModel(url(CREW_MODEL)).catch(() => null);
  built = true;

  const loaded = new Set<PersonModel>(PRE_RACE_PEOPLE.filter(name => pack.has(name)));
  if (crew) loaded.add('mecanico');
  const layout = preRaceLayout(input);
  const group = new THREE.Group();
  group.name = 'previa';
  const owned: { dispose(): void }[] = [];
  const bySlot = new Map(input.slots.map(s => [s.carId, s] as const));
  const nearestZ = (x: number, y: number) => input.slots.reduce((a, b) => ((b.x - x) ** 2 + (b.y - y) ** 2 < (a.x - x) ** 2 + (a.y - y) ** 2 ? b : a)).z;
  let seed = input.seed >>> 0;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const livery = (teamId: string | null) => (teamId && input.liveries.get(teamId)) || { primary: '#9aa0a8', secondary: '#2b2f36' };

  // La máscara del equipo de cada personaje (el triángulo «mascara» del archivo, que no se pinta).
  const masks = new Map<string, THREE.Texture>();
  for (const [name, g] of pack) {
    let holder: THREE.Mesh | null = null;
    g.scene.traverse(o => { if (!holder && (o as THREE.Mesh).isMesh && o.name.startsWith('mascara')) holder = o as THREE.Mesh; });
    const mesh = holder as THREE.Mesh | null;
    const map = mesh ? (mesh.material as THREE.MeshStandardMaterial).map : null;
    if (mesh && map) { map.colorSpace = THREE.NoColorSpace; map.needsUpdate = true; masks.set(name, map); }
    mesh?.removeFromParent();
  }

  // Materiales por equipo, uno por equipo y por material de origen, compartidos.
  const teamMats = new Map<string, Map<THREE.Material, THREE.Material>>();
  const teamMaterial = (teamId: string, source: THREE.Material, make: (m: THREE.Material) => THREE.Material) => {
    let byTeam = teamMats.get(teamId);
    if (!byTeam) teamMats.set(teamId, byTeam = new Map());
    let m = byTeam.get(source);
    if (!m) { byTeam.set(source, m = make(source)); owned.push(m); }
    return m;
  };

  const lives: Live[] = [];
  for (const actor of availableActors(layout.actors, loaded)) {
    const isCrew = actor.model === 'mecanico' && !pack.has('mecanico');
    const source = isCrew ? crew! : pack.get(actor.model)!;
    const root = cloneSkinned(source.scene);
    const team = actor.teamId ?? '', mask = masks.get(actor.model);
    root.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      const swap = (m: THREE.Material) => isCrew ? teamMaterial(team, m, x => x.clone())
        : mask && actor.teamId && m.name === 'ropa' ? teamMaterial(team, m, x => teamWear(x, mask, livery(actor.teamId))) : m;
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
    });
    if (isCrew) dressCrew(root, livery(actor.teamId));
    const mixer = new THREE.AnimationMixer(root);
    const actions = new Map(source.animations.map(clip => [clip.name, mixer.clipAction(clip)] as const));
    const slot = actor.carId === null ? null : bySlot.get(actor.carId) ?? null;
    const first = actor.beats[0];
    lives.push({ actor, root, mixer, actions, clip: '', z: slot ? slot.z : nearestZ(first.x, first.y), turn: isCrew ? 0 : Math.PI / 2, crew: isCrew, phase: rand() });
    root.visible = false;
    group.add(root);
  }

  // Las cosas de la parrilla y de los boxes, con instancias (una llamada de dibujo por pieza y tipo); las de color de
  // equipo, con el suyo (principal o secundario) en cada instancia.
  const parrilla = pack.get('parrilla');
  const instanced: { mesh: THREE.InstancedMesh; props: PreRaceProp[]; rel: THREE.Matrix4; turn: number }[] = [];
  const boards: { mesh: THREE.Mesh; prop: PreRaceProp; rel: THREE.Matrix4 }[] = [];
  if (parrilla) {
    parrilla.scene.updateMatrixWorld(true);
    const nodes = [...new Set(layout.props.map(p => p.node))];
    for (const node of nodes) {
      const root = parrilla.scene.getObjectByName(node);
      if (!root) continue;
      const props = layout.props.filter(p => p.node === node);
      const inv = root.matrixWorld.clone().invert();
      const turn = node === 'carro' || node === 'pantalla' ? Math.PI / 2 : 0;
      root.traverse(o => {
        const part = o as THREE.Mesh;
        if (!part.isMesh) return;
        const base = part.material as THREE.MeshStandardMaterial;
        const rel = inv.clone().multiply(part.matrixWorld);
        // La cara del cartel, una por coche con su número y su nombre, por delante y por detrás (la de detrás, girada
        // media vuelta sobre el poste).
        if (base.name === 'cartel_cara') {
          const back = new THREE.Matrix4().makeRotationY(Math.PI).multiply(rel);
          for (const prop of props) {
            const slot = prop.carId === null ? null : bySlot.get(prop.carId);
            const texture = boardTexture(slot?.number, slot?.short, livery(prop.teamId));
            const material = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.6 });
            owned.push(material); if (texture) owned.push(texture);
            for (const side of [rel, back]) {
              const mesh = new THREE.Mesh(part.geometry, material);
              mesh.matrixAutoUpdate = false;
              boards.push({ mesh, prop, rel: side });
              group.add(mesh);
            }
          }
          return;
        }
        const team = base.name.endsWith('_equipo') ? 1 : base.name.endsWith('_equipo2') ? 2 : 0;
        const material = team ? base.clone() : base;
        if (team) { material.color.set('#ffffff'); owned.push(material); }
        const mesh = new THREE.InstancedMesh(part.geometry, material, props.length);
        mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
        if (team) props.forEach((p, i) => mesh.setColorAt(i, new THREE.Color(team === 1 ? livery(p.teamId).primary : livery(p.teamId).secondary)));
        instanced.push({ mesh, props, rel, turn });
        group.add(mesh);
      });
    }
    // Público con figuras en las gradas cerca de lo que mira la cámara (el resto sigue con puntos), de cara a la parrilla.
    const figure = parrilla.scene.getObjectByName('figura-grada');
    const seats = figure ? await crowdSpots(input, layout, rand) : [];
    if (figure && seats.length) {
      const inv = figure.matrixWorld.clone().invert(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1);
      const sizes = seats.map(() => 0.9 + rand() * 0.2);
      figure.traverse(o => {
        const part = o as THREE.Mesh;
        if (!part.isMesh) return;
        const material = (part.material as THREE.MeshStandardMaterial).clone();
        material.color.set('#ffffff'); owned.push(material);
        const rel = inv.clone().multiply(part.matrixWorld);
        const mesh = new THREE.InstancedMesh(part.geometry, material, seats.length);
        const skin = material.name.includes('piel');
        seats.forEach((seat, i) => {
          // Sentados en su escalón, mirando hacia la parrilla; unos más altos que otros.
          q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2 - seat.face);
          s.setScalar(sizes[i]);
          mesh.setMatrixAt(i, m.compose(W(seat.x, seat.y, seat.z + 0.35), q, s).multiply(rel));
          mesh.setColorAt(i, new THREE.Color(skin ? SKIN[i % SKIN.length] : seat.color));
        });
        mesh.frustumCulled = false;
        group.add(mesh);
        instanced.push({ mesh, props: [], rel, turn: 0 });
      });
    }
  }

  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), yAxis = new THREE.Vector3(0, 1, 0);
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  const placed = new Map<THREE.Object3D, string>();
  const propMatrix = (p: PreRaceProp, turn: number, rel: THREE.Matrix4) => {
    q4.setFromAxisAngle(yAxis, turn - p.heading);
    return m4.compose(W(p.x, p.y, p.z), q4, one).multiply(rel);
  };
  const placeProps = (t: number) => {
    for (const item of instanced) {
      if (!item.props.length) continue;
      const key = item.props.map(p => (t < p.to ? 1 : 0)).join('');
      if (placed.get(item.mesh) === key) continue;
      item.props.forEach((p, i) => item.mesh.setMatrixAt(i, t >= p.to ? hidden : propMatrix(p, item.turn, item.rel)));
      item.mesh.instanceMatrix.needsUpdate = true;
      placed.set(item.mesh, key);
    }
    for (const b of boards) {
      const key = t < b.prop.to ? '1' : '0';
      if (placed.get(b.mesh) === key) continue;
      b.mesh.visible = key === '1';
      b.mesh.matrix.copy(propMatrix(b.prop, 0, b.rel));
      placed.set(b.mesh, key);
    }
  };

  const eye = new THREE.Vector3(), look = new THREE.Vector3(), toActor = new THREE.Vector3();
  const update = (t: number, dt: number, view?: PreRaceView) => {
    if (disposed) return;
    placeProps(t);
    if (view) { eye.copy(W(view.position.x, view.position.y, view.position.z)); look.copy(W(view.target.x, view.target.y, view.target.z)).sub(eye).normalize(); }
    for (const live of lives) {
      const s = actorAt(live.actor, t);
      live.root.visible = s.visible;
      if (!s.visible) continue;
      live.root.position.copy(W(s.x, s.y, live.z));
      live.root.rotation.y = live.turn - s.heading;
      const [name, speed] = (live.crew ? CREW_CLIP : PERSON_CLIP)[s.clip];
      const want = live.actions.has(name) ? name : s.clip === 'entrevista' && live.actions.has('hablar') ? 'hablar' : live.actions.has('quieto') ? 'quieto' : live.actions.keys().next().value ?? '';
      if (want !== live.clip) {
        const next = live.actions.get(want), last = live.actions.get(live.clip);
        if (next) {
          next.reset().setEffectiveTimeScale(speed).play();
          next.time = live.phase * next.getClip().duration;
          if (last) next.crossFadeFrom(last, 0.25, false);
        }
        live.clip = want;
        live.mixer.update(0);
      }
      // Lejos de la cámara o detrás de ella no se anima (sí al cambiar de clip, para que no se quede a medias).
      if (view) {
        toActor.copy(live.root.position).sub(eye);
        const d = toActor.length();
        if (d > ANIMATE_M || toActor.dot(look) < -2) continue;
      }
      live.mixer.update(dt);
    }
  };

  const own = input.slots.filter(s => s.own).sort((a, b) => a.grid - b.grid)[0] ?? input.slots[0];
  const anchors = (t: number): Partial<Record<PreRaceCallout, Point3>> => {
    const out: Partial<Record<PreRaceCallout, Point3>> = {};
    const prop = (node: string) => layout.props.find(p => p.node === node && p.carId === own?.carId && t < p.to);
    const manta = prop('manta-FL') ?? prop('manta-FR'), gen = prop('generador');
    if (manta && parrilla) out.mantas = { x: manta.x, y: manta.y, z: manta.z + 0.75 };
    if (gen && parrilla) out.generador = { x: gen.x, y: gen.y, z: gen.z + 0.8 };
    // El famoso más cerca de lo que mira la cámara en ese paso; la gente se señala a la altura del pecho.
    const focus = layout.focus[clockAt(input.script, t).index];
    let guest: { x: number; y: number; z: number } | null = null, best = Infinity;
    for (const l of lives) {
      if (l.actor.kind !== 'invitado') continue;
      const s = actorAt(l.actor, t);
      const d = focus ? (s.x - focus.x) ** 2 + (s.y - focus.y) ** 2 : 0;
      if (s.visible && d < best) { best = d; guest = { x: s.x, y: s.y, z: l.z }; }
    }
    if (guest) out.invitados = { x: guest.x, y: guest.y, z: guest.z + 1.3 };
    const driver = lives.find(l => l.actor.kind === 'piloto' && l.actor.carId === own?.carId && actorAt(l.actor, t).visible);
    if (driver) { const s = actorAt(driver.actor, t); out.piloto = { x: s.x, y: s.y, z: driver.z + 1.3 }; }
    else if (own) out.piloto = { x: own.x, y: own.y, z: own.z + 1.4 };
    return out;
  };

  update(0, 0);
  return {
    group, layout, people: lives.length, update, anchors,
    dispose() {
      if (disposed) return;
      disposed = true;
      group.removeFromParent();
      for (const live of lives) {
        live.mixer.stopAllAction();
        live.mixer.uncacheRoot(live.root);
        live.root.traverse(o => { const skinned = o as THREE.SkinnedMesh; if (skinned.isSkinnedMesh) skinned.skeleton.dispose(); });
      }
      for (const item of instanced) item.mesh.dispose();
      for (const m of owned) m.dispose();
      if (crew) disposeModel(crew.scene);
      for (const g of pack.values()) disposeModel(g.scene);
      for (const tex of masks.values()) tex.dispose();
      pack.clear();
      lives.length = 0;
    },
  };
}

/**
 * Dónde va cada figura del público: los asientos a menos de CROWD_RADIUS_M de lo que mira la cámara; cerca, cuatro
 * figuras apretadas por asiento, y lejos dos (repartidos si no caben todos). Cada una sobre la superficie de su grada
 * (sin ella, donde dice el asiento), de cara al coche de la parrilla más cercano y con algo de giro; un tercio con la
 * ropa de otro color.
 */
async function crowdSpots(input: PreRaceLayerInput, layout: PreRaceLayout, rand: () => number): Promise<{ x: number; y: number; z: number; color: string; face: number }[]> {
  if (!input.seats.length || !input.slots.length) return [];
  const r2 = CROWD_RADIUS_M ** 2;
  const near = input.seats.map(s => ({ s, d: Math.min(...layout.focus.map(f => (s.x - f.x) ** 2 + (s.y - f.y) ** 2)) }))
    .filter(e => e.d <= r2).sort((a, b) => a.d - b.d);
  let dense = near.findIndex(e => e.d > CROWD_NEAR_M ** 2);
  if (dense < 0) dense = near.length;
  dense = Math.min(dense, Math.floor(CROWD_FIGURES / 4));
  const far = near.slice(dense), room = Math.floor((CROWD_FIGURES - dense * 4) / 2);
  const step = far.length > room ? far.length / room : 1;
  const picked = [...near.slice(0, dense), ...Array.from({ length: Math.min(room, far.length) }, (_, i) => far[Math.floor(i * step)])];
  const spots: { x: number; y: number; z: number; color: string; face: number; back: boolean }[] = [];
  picked.forEach(({ s }, i) => {
    let to = input.slots[0], best = Infinity;
    for (const slot of input.slots) { const d = (slot.x - s.x) ** 2 + (slot.y - s.y) ** 2; if (d < best) { best = d; to = slot; } }
    const face = Math.atan2(to.y - s.y, to.x - s.x), fx = Math.cos(face), fy = Math.sin(face);
    const offsets = i < dense ? [[-0.24, 0], [0.24, 0], [-0.24, -0.75], [0.24, -0.75]] : [[-0.24, 0], [0.24, 0]];
    for (const [side, back] of offsets) {
      const color = rand() < 0.35 ? input.seats[Math.floor(rand() * input.seats.length)].color : s.color;
      spots.push({ x: s.x - fy * side + fx * back, y: s.y + fx * side + fy * back, z: s.z + (back ? 0.45 : 0), color, face: face + (rand() - 0.5) * 0.5, back: back !== 0 });
    }
  });
  const ground = input.surfaceAt ? await input.surfaceAt(spots) : spots.map(() => null);
  const out: { x: number; y: number; z: number; color: string; face: number }[] = [];
  spots.forEach((p, i) => {
    const z = ground[i] ?? (p.back ? null : p.z - 0.6);
    if (z !== null) out.push({ x: p.x, y: p.y, z, color: p.color, face: p.face });
  });
  return out;
}

export { preRaceCamera };

/** Dónde va un coche en la parrilla con un desplazamiento lateral (−1 a 1, como el motor): lo da RaceCanvas. */
export type GridPose = (car: CarState, lateralOffset: number) => { worldX: number; worldY: number; worldAngle: number };

export interface PreRaceStart {
  run: { script: PreRaceScript; round: number; seed: number };
  /** Los coches en la parrilla (el último fotograma antes del semáforo). */
  cars: readonly CarState[];
  heightOf: (car: CarState) => number;
  playerTeamId: string | null;
  pitLane: readonly { x: number; y: number }[];
  /** Sol fuerte o lluvia: paraguas en la parrilla. */
  umbrellas: boolean;
  seats: PreRaceLayerInput['seats'];
  surfaceAt?: PreRaceLayerInput['surfaceAt'];
  base: string;
  /** La parrilla escalonada de la previa: cada coche en su cajón (sin ella, como los deja el motor). */
  gridPose?: GridPose;
  /** El desplazamiento lateral de cada cajón (el de los cajones pintados). */
  gridLateral?: number;
}
export interface PreRaceStarted extends PreRaceLayer {
  slots: GridSlot[];
  pitSide: 1 | -1;
  /** La cámara de televisión en el segundo `t` (quieta con «reducir movimiento»). */
  view(t: number, still: boolean): ReturnType<typeof preRaceCamera>;
  /** Los coches como se pintan en la previa: en sus cajones. */
  placeCars<C extends CarState>(cars: readonly C[]): C[];
}

/** Monta la previa desde los coches de la parrilla: huecos (escalonados), lado del pit lane, colores de cada equipo y la gente. */
export async function startPreRace(o: PreRaceStart): Promise<PreRaceStarted> {
  const slots = gridSlots(o.cars, o.heightOf, o.playerTeamId, o.gridPose, o.gridLateral);
  const pole = slots.reduce((a, b) => (b.grid < a.grid ? b : a));
  let near = o.pitLane[0] ?? null;
  for (const p of o.pitLane) if ((p.x - pole.x) ** 2 + (p.y - pole.y) ** 2 < (near!.x - pole.x) ** 2 + (near!.y - pole.y) ** 2) near = p;
  // Izquierda del coche: (sen, −cos) del rumbo; el pit lane, a ese lado o al otro.
  const pitSide: 1 | -1 = near && (near.x - pole.x) * Math.sin(pole.heading) - (near.y - pole.y) * Math.cos(pole.heading) < 0 ? -1 : 1;
  const liveries = new Map<string, Livery>();
  for (const car of o.cars) if (!liveries.has(car.team.id)) { const l = carLivery(car.team); liveries.set(car.team.id, { primary: l.primary, secondary: l.secondary }); }
  const layer = await createPreRaceLayer({
    script: o.run.script, slots, pitSide, pitLane: o.pitLane, umbrellas: o.umbrellas, commentator: commentatorFor(o.run.round), seed: o.run.seed,
    liveries, seats: o.seats, surfaceAt: o.surfaceAt, base: o.base,
  });
  const pose = new Map(slots.map(s => [s.carId, s] as const));
  return {
    ...layer, slots, pitSide,
    view: (t, still) => preRaceCamera(o.run.script, slots, pitSide, t, still),
    placeCars: cars => cars.map(car => { const s = pose.get(car.id); return s ? { ...car, worldX: s.x, worldY: s.y, worldAngle: s.heading } : car; }),
  };
}

/**
 * Monta la parrilla y la mete en la escena sin parar la página: se ve cuando la tarjeta gráfica tiene todo lo suyo (veil.ts); de
 * golpe era un parón de unos 2 s. Si entretanto ya no hace falta (`gone`), se libera sin llegar a salir y devuelve null.
 */
export async function enterPreRace(scene: { addPreRace(root: THREE.Object3D, calm?: boolean): void; ready(root: THREE.Object3D): Promise<void> }, start: () => Promise<PreRaceStarted>, gone: () => boolean): Promise<PreRaceStarted | null> {
  const layer = await start();
  if (!gone()) {
    layer.group.visible = false;
    scene.addPreRace(layer.group, true);
    await scene.ready(layer.group);
    layer.group.visible = true;
  }
  if (!gone()) return layer;
  layer.dispose();
  return null;
}

/** Los huecos de la parrilla desde los coches de la salida; con `gridPose`, cada coche en su cajón (uno a cada lado). */
export function gridSlots<C extends { id: number; team: { id: string }; currentPosition: number; worldX: number; worldY: number; worldAngle: number; driver?: { number?: number; firstName?: string; lastName?: string } }>(
  cars: readonly C[], heightOf: (car: C) => number, playerTeamId: string | null, gridPose?: (car: C, lateralOffset: number) => { worldX: number; worldY: number; worldAngle: number }, lateral = 0.65,
): GridSlot[] {
  return cars.map(car => {
    // Los cajones pintados: el de la pole, a la derecha (+), y luego uno a cada lado.
    const offset = (car.currentPosition - 1) % 2 === 0 ? lateral : -lateral;
    const placed = gridPose ? gridPose(car, offset) : null, middle = gridPose ? gridPose(car, 0) : null;
    const x = placed?.worldX ?? car.worldX, y = placed?.worldY ?? car.worldY, heading = placed?.worldAngle ?? car.worldAngle;
    const toCenter = middle ? Math.hypot(middle.worldX - x, middle.worldY - y) : 0;
    const first = car.driver?.firstName ?? '', last = car.driver?.lastName ?? '';
    return {
      carId: car.id, teamId: car.team.id, grid: car.currentPosition, own: car.team.id === playerTeamId,
      x, y, z: heightOf({ ...car, worldX: x, worldY: y }), heading,
      inward: (offset > 0 ? 1 : -1) as 1 | -1, toCenter,
      number: car.driver?.number, short: last ? `${first ? `${first[0]}. ` : ''}${last}` : undefined,
    };
  });
}
