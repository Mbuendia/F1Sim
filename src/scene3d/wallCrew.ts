/**
 * [AV5] La gente del muro (maqueta docs/design/av5-muro/index.html, tercera versión, aprobada el 22/12/2026): los mecánicos
 * salen a la valla, se apoyan en el muro por los huecos y celebran con los brazos, sin banderas, pancartas ni bengalas; en
 * el altillo, el comisario da la salida y agita la bandera a cuadros. Los gestos son grabaciones de personas reales
 * (Rocketbox) y por código solo se apoya el cuerpo en el muro, se levantan los puños articulación por articulación y se
 * gira la cabeza hacia el coche: nadie pasa de los límites de un cuerpo humano (bodyLimits.ts, que miden las pruebas).
 */
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { TrackDefinition } from '../data/barcelonaTrack';
import { PARTY_TIMES, partyCrew, partyShot, type PartyLevel } from '../simulation/WallParty';
import type { CameraView } from './cameras';
import { FlagCloth } from './chequeredFlag';
import { at as posOf, createArm, fist, grab, reach, setWorldTurn, turnBone, worldTurn, type Arm, type Side } from './handGrip';
import { dressCrew } from './pitCrew3d';
import { paintedTexture, STAND, WALL, wallFrame, wallSite, type WallFrame, type WallSite } from './pitWall';

/** Lo que hace el comisario: da la salida, mira la carrera en la baranda o lleva la bandera a cuadros. */
export type MarshalDuty = 'salida' | 'carrera' | 'bandera';
export type CrewRole = 'hueco' | 'detras' | 'comisario';
export interface CrewUpdate {
  /** Segundos desde que tu coche cruza la meta (null: sin fiesta) y reloj de la animación. */
  t: number | null; clock: number;
  /** El coche al que miran (null: ninguno cerca). */
  car: { x: number; y: number; z: number } | null;
  duty: MarshalDuty; waving: boolean;
}
export interface WallPerson { root: THREE.Object3D; role: CrewRole; u: number; bone(name: string): THREE.Object3D; L: Arm; R: Arm; source: THREE.Object3D }
export interface Footing { /** Altura de los pies sobre el suelo y su sitio hacia la pista. */ height: number; v: number; /** Dónde queda la cabeza hacia la pista y respecto al centro de su hueco. */ headV: number; gapU: number }
export interface WallCrew {
  group: THREE.Group; people: readonly { root: THREE.Object3D; role: CrewRole }[];
  /** Va creando la gente de un nivel, uno por llamada, para no dar tirones; true cuando ya está toda. */
  prepare(level: PartyLevel): boolean;
  setLevel(level: PartyLevel | null): void;
  update(o: CrewUpdate): void;
  view(t: number, aspect: number): CameraView;
  dispose(): void;
}
interface CrewInput { track: TrackDefinition; circuitId: string; heightAt: (x: number, y: number) => number; livery: { primary: string; secondary: string }; small: boolean; still: boolean }
export interface CrewModels { mechanic?: GLTF; engineer?: GLTF; driver: GLTF; marshal: GLTF }

const RAD = Math.PI / 180, UP = new THREE.Vector3(0, 1, 0);
const ease = (k: number) => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };
const rand = (seed: number) => { const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const pingPong = (x: number, from: number, to: number) => { const d = to - from, k = ((x % (2 * d)) + 2 * d) % (2 * d); return from + (k < d ? k : 2 * d - k); };
const MARSHAL_WEAR = { primary: '#1f3c68', secondary: '#e9edf2' };

/** Los gestos, con el tramo bueno de cada grabación (s): va y vuelve por él. `arms`: cuántos puños van en alto. */
const MOVES = {
  espera: { clip: 'quieto', from: 0, to: 6, arms: 0 }, brazos: { clip: 'quieto', from: 0, to: 6, arms: 2 }, puno: { clip: 'quieto', from: 0, to: 6, arms: 1 },
  celebrar: { clip: 'celebrar', from: 3.7, to: 5.6, arms: 0 }, palmas: { clip: 'aplaudir', from: 0.6, to: 2.9, arms: 0 },
} as const;
/** El puño en alto, en grados de cada articulación: arriba y abajo del bombeo. `plane`: cuánto se adelanta el brazo respecto al costado. */
const FIST = { up: { lift: 150, elbow: 32 }, down: { lift: 104, elbow: 88 }, rest: { lift: 30, elbow: 70 }, plane: 36 };

interface Spot { role: CrewRole; u: number; v: number; model: number; side: number }
/** Dónde va cada uno: dos asomados a cada hueco, dos de pie en cada paño de valla y, con los que sobran, uno detrás de cada hueco. */
function spotsFor(level: PartyLevel, small: boolean): Spot[] {
  const { gaps, behind } = partyCrew(level, small), first = -Math.ceil(gaps / 2), centres = Array.from({ length: gaps }, (_, i) => (first + i) * WALL.module + WALL.module / 2), spots: Spot[] = [];
  centres.forEach((c, i) => { for (const s of [-1, 1]) spots.push({ role: 'hueco', side: s, u: c + s * 0.36 + (rand(i * 5 + s) - 0.5) * 0.06, v: -WALL.half - 0.13, model: [0, 2, 2, 0, 1, 2, 0, 2, 2, 0][(i * 2 + (s > 0 ? 1 : 0)) % 10] }); });
  for (let i = 0; i < behind; i++) {
    const zones = (gaps + 1) * 2, back = i >= zones, centre = back ? centres[((i - zones) * 2) % gaps] : (first + (Math.floor(i / 2) % (gaps + 1))) * WALL.module;
    spots.push({ role: 'detras', side: 0, u: centre + (back ? 0 : i % 2 ? 0.37 : -0.37) + (rand(i + 3) - 0.5) * 0.1, v: back ? -0.98 : -0.68 - rand(i + 8) * 0.12, model: [2, 0, 1, 2, 0, 2, 0][i % 7] });
  }
  return spots;
}

/** La ropa con los colores del equipo: la textura los lleva en gris (0,7) y la máscara dice dónde va cada uno. */
function teamWear(source: THREE.Material, mask: THREE.Texture, wear: { primary: string; secondary: string }): THREE.Material {
  const m = (source as THREE.MeshStandardMaterial).clone();
  const c1 = new THREE.Color(wear.primary).multiplyScalar(1 / 0.7), c2 = new THREE.Color(wear.secondary).multiplyScalar(1 / 0.7);
  m.onBeforeCompile = shader => {
    shader.uniforms.mascara = { value: mask }; shader.uniforms.equipo1 = { value: c1 }; shader.uniforms.equipo2 = { value: c2 };
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform sampler2D mascara;\nuniform vec3 equipo1;\nuniform vec3 equipo2;\nvoid main() {')
      .replace('#include <map_fragment>', '#include <map_fragment>\n#ifdef USE_MAP\n  vec2 mk = texture2D(mascara, vMapUv).rg;\n  diffuseColor.rgb *= mix(vec3(1.0), equipo1, mk.r) * mix(vec3(1.0), equipo2, mk.g);\n#endif');
  };
  m.customProgramCacheKey = () => 'muro-equipo';
  return m;
}

/** Quita lo que el personaje lleva en la mano (la carpeta, la tableta): trozos de malla que solo se mueven con ella. */
function emptyHands(g: GLTF): void {
  g.scene.traverse(x => {
    const m = x as THREE.SkinnedMesh; if (!m.isSkinnedMesh || m.userData.emptyHands) return; m.userData.emptyHands = true;
    const geo = m.geometry, P = geo.attributes.position, I = geo.index, SI = geo.attributes.skinIndex, SW = geo.attributes.skinWeight; if (!I || !SI) return;
    const parent = new Int32Array(P.count).map((_, i) => i), root = (i: number): number => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; }, seen = new Map<string, number>();
    for (let i = 0; i < P.count; i++) { const k = [P.getX(i), P.getY(i), P.getZ(i)].map(v => v.toFixed(5)).join(), j = seen.get(k); if (j === undefined) seen.set(k, i); else parent[root(i)] = root(j); }
    for (let i = 0; i < I.count; i += 3) { parent[root(I.getX(i + 1))] = root(I.getX(i)); parent[root(I.getX(i + 2))] = root(I.getX(i)); }
    const isHand = m.skeleton.bones.map(b => /Hand$/.test(b.name)), held = new Map<number, boolean>();
    for (let i = 0; i < P.count; i++) { let w = 0; for (let k = 0; k < 4; k++) if (isHand[SI.getComponent(i, k)]) w += SW.getComponent(i, k); const r = root(i); held.set(r, (held.get(r) ?? true) && w > 0.98); }
    const keep: number[] = []; for (let i = 0; i < I.count; i += 3) if (!held.get(root(I.getX(i)))) keep.push(I.getX(i), I.getX(i + 1), I.getX(i + 2));
    if (keep.length < I.count) { geo.setIndex(keep); geo.clearGroups(); }
  });
}

/** La bandera a cuadros: el asta y su tela, la única que hay en el muro. */
function createFlag(group: THREE.Group) {
  const RADIUS = 0.014, LENGTH = 1.35, HEIGHT = 0.74;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(RADIUS, RADIUS, LENGTH, 10), new THREE.MeshStandardMaterial({ color: '#d9c7a2', roughness: 0.6 }));
  const map = paintedTexture(512, 400, x => { for (let i = 0; i < 8; i++) for (let j = 0; j < 6; j++) { x.fillStyle = (i + j) % 2 ? '#f4f5f6' : '#0d0e10'; x.fillRect(i * 64, j * 400 / 6, 65, 68); } });
  const cloth = new FlagCloth(0.95, HEIGHT, map);
  pole.name = 'asta-a-cuadros'; cloth.mesh.name = 'bandera-a-cuadros'; pole.castShadow = true; pole.visible = cloth.mesh.visible = false; group.add(pole, cloth.mesh);
  return {
    radius: RADIUS,
    /** Pone el asta con la mano en `C` (a `tail` metros de su extremo de abajo) y mueve la tela. */
    place(C: THREE.Vector3, dir: THREE.Vector3, tail: number, wind: THREE.Vector3, dt: number, jump: boolean) {
      const appears = !pole.visible; pole.visible = cloth.mesh.visible = true;
      pole.position.copy(C).addScaledVector(dir, LENGTH / 2 - tail); pole.quaternion.setFromUnitVectors(UP, dir);
      const tip = C.clone().addScaledVector(dir, LENGTH - tail - 0.02), low = tip.clone().addScaledVector(dir, -HEIGHT);
      if (jump || appears) { cloth.spread(tip, low, wind.clone().normalize().addScaledVector(UP, -0.25).normalize()); for (let i = 0; i < 30; i++) cloth.step(1 / 30, tip, low, wind); } else if (dt > 0) cloth.step(dt, tip, low, wind);
    },
    hide() { pole.visible = cloth.mesh.visible = false; },
    dispose() { for (const m of [pole, cloth.mesh]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } map?.dispose(); },
  };
}

/** Las cuatro tomas: la llegada, el muro desde el otro lado de la pista, la bandera a cuadros y el equipo de cerca. */
function shots(site: WallSite, frame: WallFrame, trackWidth: number, still: boolean) {
  return (t: number, aspect: number): CameraView => {
    const g = (u: number, v: number, h: number) => { const w = frame.at(u, v, h); return { x: w.x, y: w.z, z: w.y }; }, shot = still ? 1 : partyShot(t), tall = aspect < 1, T = PARTY_TIMES, S = frame.standU;
    const edge = site.toAxis + trackWidth / 2, fov = (width: number, far: number) => 2 * Math.atan(width / 2 / far / aspect) / RAD, between = (a: number, b: number) => ease((t - a) / (b - a));
    if (shot === 0) { const k = between(T.from, T.wall); return { position: g(9.6 - k * 0.8, Math.max(3.2, Math.min(4.9, (site.toAxis - trackWidth / 2) * 1.2)), 1.75), target: g(S - 1, 0.2, 2.35), fov: tall ? 66 : 40 }; }
    if (shot === 2) { const k = between(T.flag, T.close); return { position: g(S + 3.6 - k * 0.5, Math.min(6, edge * 0.7), 3.5), target: g(S + 0.1, 0.1, 4.3), fov: fov(tall ? 2.9 : 4.7 - k * 0.4, 7) }; }
    if (shot === 3) { const k = between(T.close, T.end), v = Math.min(9, edge * 0.8); return { position: g(-4.6 + k * 0.8, v, 1.7), target: g(tall ? -0.5 : 0.5, 0, tall ? 1.5 : 1.72), fov: fov(tall ? 4.2 : 6.6 - k * 0.7, Math.hypot(4.4, v)) }; }
    const k = still ? 0.5 : between(T.wall, T.flag), v = edge + 0.4;
    return { position: g(8.4 - k * 0.8, v, 1.6), target: g(tall ? -0.7 : 0.6, 0, tall ? 1.8 : 1.95), fov: fov(tall ? 6.4 : 11.2 - k * 1.2, Math.hypot(8, v)) };
  };
}

interface Person extends WallPerson {
  mixer: THREE.AnimationMixer; actions: Map<string, THREE.AnimationAction>; clip: string; phase: number; n: number; v: number; side: number;
  fists: { b: THREE.Object3D; q: THREE.Quaternion }[]; clean: { b: THREE.Object3D; q: THREE.Quaternion }[];
  face: { b: THREE.Object3D; q0: THREE.Quaternion; q1: THREE.Quaternion; p0: THREE.Vector3; p1: THREE.Vector3 }[];
  pelvis: THREE.Vector3; soles: number; scale: number; yaw: number; lean: number; look: number; closed: number; arm: Record<Side, number>; chest: THREE.Quaternion;
}

/** El muro no existe junto a la meta (no pasa en ningún circuito del juego): sin gente. */
const siteOf = (o: CrewInput) => { const site = wallSite(o.track, o.circuitId); if (!site) throw new Error('Sin muro junto a la meta'); return site; };

export function createWallCrew(o: CrewInput & { models: CrewModels }): WallCrew & { people: readonly WallPerson[]; footing(p: WallPerson): Footing } {
  const site = siteOf(o), frame = wallFrame(site, o.heightAt), { at, axes, side, standU } = frame, clips = o.models.driver.animations;
  const group = new THREE.Group(); group.name = 'gente-del-muro';
  const owned: { dispose(): void }[] = [];

  // --- La ropa de cada modelo, una vez por modelo ---
  const wardrobe = new Map<GLTF, (m: THREE.Material) => THREE.Material>();
  const dresser = (g: GLTF, wear: { primary: string; secondary: string }) => {
    let dress = wardrobe.get(g); if (dress) return dress;
    let mask: THREE.Texture | null = null;
    g.scene.traverse(x => { const m = x as THREE.Mesh; if (m.isMesh && x.name.startsWith('mascara')) { mask ??= (m.material as THREE.MeshStandardMaterial).map; m.visible = false; } });
    const mk = mask as THREE.Texture | null, made = new Map<THREE.Material, THREE.Material>();
    if (mk) { mk.colorSpace = THREE.NoColorSpace; mk.needsUpdate = true; }
    dress = m => { if (!mk || m.name !== 'ropa') return m; let r = made.get(m); if (!r) { made.set(m, r = teamWear(m, mk, wear)); owned.push(r); } return r; };
    wardrobe.set(g, dress); return dress;
  };

  const create = (s: Spot, i: number): Person => {
    const official = s.role === 'comisario', { mechanic, engineer, driver, marshal } = o.models;
    const g = official ? marshal : [mechanic, engineer, driver][s.model] ?? driver, dress = dresser(g, official ? MARSHAL_WEAR : o.livery);
    if (g === marshal || g === engineer) emptyHands(g);
    const root = cloneSkinned(g.scene), e = axes(s.u);
    root.traverse(x => { const m = x as THREE.Mesh; if (!m.isMesh) return; m.castShadow = true; m.frustumCulled = false; m.material = Array.isArray(m.material) ? m.material.map(dress) : dress(m.material); if ((m as THREE.SkinnedMesh).isSkinnedMesh) owned.push((m as THREE.SkinnedMesh).skeleton); });
    const scale = official ? 1 : 0.95 + rand(i + 4) * 0.08; root.scale.setScalar(scale); group.add(root); root.updateMatrixWorld(true);
    const mixer = new THREE.AnimationMixer(root), known = new Map<string, THREE.Object3D>();
    const bone = (n: string) => { let b = known.get(n); if (!b) known.set(n, b = root.getObjectByName('Bip01_' + n.replace(/ /g, '_')) ?? root.getObjectByName('Bip01 ' + n) ?? root); return b; };
    const L = createArm(root, bone, 'L'), R = createArm(root, bone, 'R');
    const p: Person = {
      root, role: s.role, u: s.u, v: s.v, side: s.side, bone, L, R, source: g.scene, mixer, actions: new Map(clips.map(c => [c.name, mixer.clipAction(c)] as const)), clip: '', phase: rand(i + 33), n: i,
      fists: [...fist(L), ...fist(R)], clean: [], face: [], pelvis: root.worldToLocal(posOf(bone('Pelvis'))), soles: root.worldToLocal(posOf(bone('L Foot'))).y, scale,
      yaw: Math.atan2(e.n.x, e.n.z) + (official ? 0 : (rand(i + 21) - 0.5) * (s.role === 'detras' ? 0.6 : 0.3)), lean: s.role === 'hueco' ? 36 + rand(i + 51) * 13 : 0,
      look: 0, closed: 0, arm: { L: 0, R: 0 }, chest: worldTurn(root).invert().multiply(worldTurn(bone('Spine2'))).invert(),
    };
    root.traverse(b => { if ((b as THREE.Bone).isBone) p.clean.push({ b, q: b.quaternion.clone() }); });
    // La boca abierta y sonriente: la mandíbula baja y las comisuras suben y se abren.
    const across = posOf(bone('LMouthCorner')).sub(posOf(bone('RMouthCorner'))).normalize(), jaw = bone('MJaw');
    p.face.push({ b: jaw, q0: jaw.quaternion.clone(), q1: worldTurn(jaw.parent!).invert().multiply(new THREE.Quaternion().setFromAxisAngle(across, 0.42)).multiply(worldTurn(jaw)), p0: jaw.position.clone(), p1: jaw.position.clone() });
    for (const [n, out, up] of [['LMouthCorner', 0.012, 0.011], ['RMouthCorner', -0.012, 0.011], ['LCheek', 0.003, 0.008], ['RCheek', -0.003, 0.008], ['MUpperLip', 0, 0.003], ['LInnerEyebrow', 0, 0.003], ['RInnerEyebrow', 0, 0.003], ['LOuterEyebrow', 0, 0.003], ['ROuterEyebrow', 0, 0.003]] as const) {
      const b = bone(n), to = posOf(b).addScaledVector(across, out).addScaledVector(UP, up); p.face.push({ b, q0: b.quaternion.clone(), q1: b.quaternion.clone(), p0: b.position.clone(), p1: b.parent!.worldToLocal(to) });
    }
    return p;
  };
  const retire = (p: Person) => { p.mixer.stopAllAction(); p.mixer.uncacheRoot(p.root); p.root.removeFromParent(); };

  const official = create({ role: 'comisario', u: standU - 0.05, v: STAND.front - 0.3, model: 0, side: 0 }, 0);
  const people: Person[] = [official];
  let planned: PartyLevel | null = null, spots: Spot[] = [], level: PartyLevel | null = null;
  const plan = (next: PartyLevel) => { if (planned === next) return; people.splice(1).forEach(retire); planned = next; spots = spotsFor(next, o.small); };
  const addOne = () => { people.push(create(spots[people.length - 1], people.length)); };

  /** El puño en alto, articulación por articulación: la clavícula pone una parte de la elevación; luego, el hombro y el codo. */
  const raise = (p: Person, l: Side, high: number, w: number) => {
    const s = l === 'L' ? 1 : -1, mix = (a: number, b: number, k: number) => a + (b - a) * k, q = worldTurn(p.bone('Spine2')).multiply(p.chest);
    const lift = mix(FIST.rest.lift, mix(FIST.down.lift, FIST.up.lift, high), w), elbow = mix(FIST.rest.elbow, mix(FIST.down.elbow, FIST.up.elbow, high), w);
    turnBone(p.bone(l + ' Clavicle'), new THREE.Vector3(0, 0, 1).applyQuaternion(q), s * Math.max(0, lift - 60) * 0.2 * RAD * w);
    const out = new THREE.Vector3(s * Math.cos(FIST.plane * RAD), 0, Math.sin(FIST.plane * RAD)), upper = new THREE.Vector3(0, -Math.cos(lift * RAD), 0).addScaledVector(out, Math.sin(lift * RAD));
    // El antebrazo se dobla hacia arriba y hacia delante, como en un puño de victoria.
    const towards = new THREE.Vector3(0, 1, 0.45), bend = towards.addScaledVector(upper, -towards.dot(upper)).normalize(), fore = upper.clone().multiplyScalar(Math.cos(elbow * RAD)).addScaledVector(bend, Math.sin(elbow * RAD));
    upper.applyQuaternion(q); fore.applyQuaternion(q); const b = p[l];
    reach(b, posOf(b.sup).addScaledVector(upper, b.L1).addScaledVector(fore, b.L2), upper.clone(), 12, Math.min(1, w * 1.6));
  };

  // --- El comisario ---
  const flag = createFlag(group), wind = axes(0).t.clone().multiplyScalar(3.4 * side).addScaledVector(axes(0).n, 0.8);
  const marshal = { duty: 'carrera' as MarshalDuty, from: 'carrera' as MarshalDuty, mix: 1, wave: 0 };
  /** Dónde va la mano derecha del comisario en cada momento, y hacia dónde queda el pulgar. */
  const rightHand = (duty: MarshalDuty, clock: number) => {
    const p = official, e = axes(p.u), right = e.t.clone().multiplyScalar(-side), left = right.clone().negate();
    if (duty === 'carrera') return { C: at(p.u, STAND.front, STAND.floor + STAND.rail + 0.02).addScaledVector(right, 0.27), d: left, r: 0.026, elbow: 0.7 };
    if (duty === 'salida') return { C: at(p.u, STAND.front - 0.1, STAND.floor + STAND.rail + 0.05).addScaledVector(right, STAND.button - 0.05), d: left, r: 0.024, elbow: 0.7 };
    const w = clock * 5, s = Math.sin(w) * marshal.wave, s2 = Math.sin(w * 2 + 0.6) * marshal.wave;
    return { C: posOf(p.R.sup).addScaledVector(e.n, 0.4).addScaledVector(UP, -0.17 + 0.06 * s2).addScaledVector(right, 0.03).addScaledVector(e.t, 0.13 * s),
      d: e.n.clone().multiplyScalar(0.26).addScaledVector(UP, 0.8 + 0.12 * s2).addScaledVector(e.t, (o.still ? 0.35 : 0.1) + Math.sin(w + 0.45) * marshal.wave).normalize(), r: flag.radius, elbow: 0.4 };
  };
  const marshalHands = (u: CrewUpdate, dt: number, jump: boolean) => {
    const p = official, e = axes(p.u), right = e.t.clone().multiplyScalar(-side), left = right.clone().negate(), down = (dir: THREE.Vector3, k: number) => dir.clone().multiplyScalar(k).addScaledVector(UP, -1).normalize();
    if (u.duty !== marshal.duty) { marshal.from = marshal.duty; marshal.duty = u.duty; marshal.mix = 0; }
    marshal.mix = jump || o.still ? 1 : Math.min(1, marshal.mix + dt / 0.9);
    const wave = Number(u.waving && !o.still); marshal.wave = jump ? wave : marshal.wave + Math.max(-dt / 0.6, Math.min(dt / 0.6, wave - marshal.wave));
    const to = rightHand(marshal.duty, u.clock);
    if (marshal.mix < 1) { const a = rightHand(marshal.from, u.clock), k = ease(marshal.mix); to.C.lerpVectors(a.C, to.C.clone(), k); to.d.lerpVectors(a.d, to.d.clone(), k).normalize(); to.elbow = a.elbow + (to.elbow - a.elbow) * k; }
    grab(p.R, to.C, to.d, to.r, down(right, to.elbow), 1, !jump);
    grab(p.L, at(p.u, STAND.front, STAND.floor + STAND.rail + 0.02).addScaledVector(left, 0.27), right, 0.026, down(left, 0.7), 1, !jump);
    if (marshal.duty === 'bandera') flag.place(to.C, to.d, 0.12, wind, dt, jump); else flag.hide();
  };

  let last = -Infinity;
  const car = new THREE.Vector3();
  function update(u: CrewUpdate) {
    const jump = u.clock < last || u.clock - last > 0.5, dt = jump ? 0 : u.clock - last, moving = o.still ? 0 : 1, clock = u.clock, t = u.t ?? -99; last = clock;
    if (u.car) car.set(u.car.x, u.car.z + 0.6, u.car.y);
    for (const p of people) {
      if (!p.root.visible) continue;
      const e = axes(p.u), across = UP.clone().cross(e.n).normalize(), isMarshal = p === official;
      // --- El gesto: esperan mirando a la meta, estallan al cruzar tu coche y luego alternan celebrar, aplaudir y levantar los puños ---
      const start = -0.35 + p.phase * 0.5, back = PARTY_TIMES.end - 1 + p.phase * 0.5, party = isMarshal ? 0 : o.still && u.t !== null ? 1 : ease((t - start) / 0.45) * (1 - ease((t - back) / 0.6));
      const round = o.still ? 0 : Math.floor((t - start) / (2.2 + p.phase * 0.9)), dice = rand(p.n * 7 + Math.max(0, round) * 13 + 2), mood = level === 'victoria' ? 1 : level === 'podio' ? 0.9 : 0.6;
      const waits = isMarshal || (o.still ? u.t === null : t < start || t > back);
      const name = waits ? 'espera' : dice < (p.role === 'hueco' ? 0.24 : 0.46) * mood ? 'brazos' : dice < 0.76 * mood ? 'puno' : dice < 0.88 ? 'celebrar' : 'palmas';
      const move = MOVES[name], pace = 0.95 + p.phase * 0.4;
      if (move.clip !== p.clip) {
        const next = p.actions.get(move.clip), prev = p.actions.get(p.clip);
        if (next) { next.reset().setEffectiveWeight(1).setEffectiveTimeScale(0).play(); if (prev && !jump) next.crossFadeFrom(prev, 0.35, false); else prev?.stop(); }
        p.clip = move.clip;
      }
      const action = p.actions.get(p.clip); if (action) action.time = o.still ? move.from + (move.to - move.from) * p.phase : pingPong((clock + 9) * (move.clip === 'quieto' ? 1 : pace) + p.phase * 7, move.from, move.to);
      for (const h of p.clean) h.b.quaternion.copy(h.q);
      p.mixer.update(o.still ? 1e-4 : dt); for (const h of p.clean) h.q.copy(h.b.quaternion);
      const follow = jump ? 1 : Math.min(1, dt * 6.5), oneArm: Side = p.role === 'hueco' ? (p.side * side > 0 ? 'L' : 'R') : p.n % 3 ? 'R' : 'L';
      p.closed += (Number(name !== 'espera' && name !== 'palmas') - p.closed) * follow;
      for (const l of ['L', 'R'] as const) p.arm[l] += (Number(move.arms === 2 || (move.arms === 1 && l === oneArm)) - p.arm[l]) * follow;

      // --- El cuerpo: de pie en la plataforma; los de los huecos, con los muslos contra el muro y doblados por la cadera ---
      const lean = p.role === 'hueco' ? p.lean * (0.6 + 0.4 * party) + 3 * Math.sin(clock * 4.3 * pace + p.phase * 9) * party * moving : 0, legs = lean * 0.2, spine = lean * 0.22, hips = lean - legs - spine;
      const tilt = new THREE.Quaternion().setFromAxisAngle(across, (legs + hips) * RAD).multiply(new THREE.Quaternion().setFromAxisAngle(UP, p.yaw));
      const pelvisAt = at(p.u, p.v, (isMarshal ? STAND.floor : WALL.platform) + p.pelvis.y * p.scale * Math.cos(legs * RAD));
      p.root.quaternion.copy(tilt); p.root.position.copy(pelvisAt).sub(p.pelvis.clone().multiplyScalar(p.scale).applyQuaternion(tilt)); p.root.updateMatrixWorld(true);
      if (lean) { for (const l of ['L', 'R']) turnBone(p.bone(l + ' Thigh'), across, -hips * RAD); for (const h of ['Spine1', 'Spine2']) turnBone(p.bone(h), across, spine / 2 * RAD); for (const h of ['Neck', 'Head']) turnBone(p.bone(h), across, -lean * 0.38 * RAD); }
      // La cabeza sigue al coche y luego vuelve a la fiesta; el pecho acompaña un poco.
      const head = p.bone('Head'), d = car.clone().sub(posOf(head)); d.y = 0; d.normalize(); const turnSign = Math.sign(UP.clone().cross(e.n).dot(e.t)) || 1;
      const want = Math.max(-1.05, Math.min(1.05, Math.atan2(d.dot(e.t), d.dot(e.n)))) * (o.still || !u.car ? 0 : isMarshal ? 0.8 * (1 - ease((t - 0.8) / 0.8)) : 1 - ease((t - 1.1) / 1)) + moving * ease((t - 2) / 1) * 0.3 * Math.sin(clock * 0.8 + p.phase * 9);
      p.look = jump ? want : p.look + (want - p.look) * Math.min(1, dt * 8);
      if (!isMarshal) turnBone(p.bone('Spine2'), UP, p.look * 0.2 * turnSign); turnBone(p.bone('Neck'), UP, p.look * 0.35 * turnSign); turnBone(head, UP, p.look * 0.45 * turnSign);
      const joy = isMarshal ? 0.25 : Math.max(party, 0.45 * ease((t + 0.6) / 0.5)), shout = party * (0.5 + 0.5 * Math.sin(clock * (4.1 + p.phase * 2) * moving + p.phase * 11)) * (name === 'palmas' ? 0.3 : 1);
      p.face.forEach((c, k) => { c.b.quaternion.slerpQuaternions(c.q0, c.q1, k ? 0 : Math.max(shout, joy * 0.2)); c.b.position.lerpVectors(c.p0, c.p1, k ? joy : 0); });
      for (const l of ['L', 'R']) p.bone(l + ' Clavicle').updateMatrixWorld(true);

      if (isMarshal) { marshalHands(u, dt, jump); continue; }
      // --- Los puños en alto: suben y bajan, cada brazo a su tiempo ---
      for (const l of ['L', 'R'] as const) if (p.arm[l] > 0.01) raise(p, l, o.still ? 1 - p.phase * 0.3 : 0.5 + 0.5 * Math.sin(clock * (6.2 + p.phase * 2.2) + p.phase * 9 + (l === 'L' ? 0.3 + p.phase * 0.5 : 0)), ease(p.arm[l]));
      if (p.closed > 0.01) for (const h of p.fists) h.b.quaternion.slerp(h.q, p.closed * 0.92);
    }
  }

  return {
    group, people,
    prepare(next) { plan(next); if (people.length <= spots.length) addOne(); return people.length > spots.length; },
    setLevel(next) {
      level = next;
      if (!next) { people.splice(1).forEach(retire); planned = null; spots = []; return; }
      plan(next); while (people.length <= spots.length) addOne();
    },
    update, view: shots(site, frame, o.track.trackWidthMeters, o.still),
    footing(person) {
      const p = person as Person, e = axes(p.u), base = at(p.u, 0, 0), feet = [posOf(p.bone('L Foot')), posOf(p.bone('R Foot'))], head = posOf(p.bone('Head')), along = (x: THREE.Vector3, axis: THREE.Vector3) => x.clone().sub(base).dot(axis);
      const headU = p.u + along(head, e.t);
      return { height: Math.min(...feet.map(f => f.y)) - p.soles * p.scale - base.y, v: (along(feet[0], e.n) + along(feet[1], e.n)) / 2, headV: along(head, e.n), gapU: headU - (Math.floor(headU / WALL.module) + 0.5) * WALL.module };
    },
    dispose() { people.forEach(retire); flag.dispose(); owned.forEach(x => x.dispose()); group.removeFromParent(); },
  };
}

/**
 * La gente de respaldo, si no llegan los personajes de la previa (sin conexión y sin haberla visto antes): los mecánicos
 * de los boxes, que ya están en el juego. Esperan y dan saltos en el muro; la bandera a cuadros va en un mástil del altillo.
 */
export function fallbackCrew(o: CrewInput & { model: GLTF }): WallCrew {
  const site = siteOf(o), frame = wallFrame(site, o.heightAt), group = new THREE.Group(); group.name = 'gente-del-muro';
  const wait = o.model.animations.find(c => c.name === 'esperar'), owned: { dispose(): void }[] = [], flag = createFlag(group), wind = frame.axes(0).t.clone().multiplyScalar(3.4 * frame.side).addScaledVector(frame.axes(0).n, 0.8);
  type Spare = { root: THREE.Object3D; role: CrewRole; mixer: THREE.AnimationMixer; phase: number; base: THREE.Vector3 };
  // Este esqueleto es sencillo: cada hueso apunta (+Y) al siguiente. El brazo va a su sitio con el codo doblado y la muñeca recta.
  const aim = (b: THREE.Object3D, dir: THREE.Vector3, w: number) => setWorldTurn(b, new THREE.Quaternion().setFromUnitVectors(UP.clone().applyQuaternion(worldTurn(b)), dir).multiply(worldTurn(b)), w);
  const FIST = 0.09;
  /** Lleva el puño a `C` (con peso `w`); `elbow`: hacia dónde cae el codo. */
  const carry = (p: Spare, side: 'l' | 'r', C: THREE.Vector3, elbow: THREE.Vector3, w: number) => {
    const [up, fore, hand] = ['brazo_', 'antebrazo_', 'mano_'].map(n => p.root.getObjectByName(n + side)!), S = posOf(up), L1 = S.distanceTo(posOf(fore)), L2 = posOf(fore).distanceTo(posOf(hand)) + FIST;
    const u = C.clone().sub(S), D = Math.min((L1 + L2) * 0.98, Math.max(0.12, u.length())); u.normalize();
    const cos = (L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), side1 = elbow.clone().addScaledVector(u, -elbow.dot(u)).normalize();
    const E = S.clone().addScaledVector(u, L1 * cos).addScaledVector(side1, L1 * Math.sqrt(Math.max(0, 1 - cos * cos))), a = S.clone().addScaledVector(u, D).sub(E).normalize();
    aim(up, E.sub(S).normalize(), w); aim(fore, a, w); aim(hand, a, w);
    return posOf(hand).addScaledVector(UP.clone().applyQuaternion(worldTurn(hand)), FIST);
  };
  const DOWN = UP.clone().negate();
  const create = (s: Spot, i: number): Spare => {
    const root = cloneSkinned(o.model.scene), e = frame.axes(s.u), copies = new Map<THREE.Material, THREE.Material>(), copy = (m: THREE.Material) => { let c = copies.get(m); if (!c) { copies.set(m, c = m.clone()); owned.push(c); } return c; };
    root.traverse(x => { const m = x as THREE.Mesh; if (!m.isMesh) return; m.castShadow = true; m.frustumCulled = false; m.material = Array.isArray(m.material) ? m.material.map(copy) : copy(m.material); if ((m as THREE.SkinnedMesh).isSkinnedMesh) owned.push((m as THREE.SkinnedMesh).skeleton); });
    dressCrew(root, s.role === 'comisario' ? MARSHAL_WEAR : o.livery);
    // Este modelo mira hacia +X.
    root.rotation.y = Math.atan2(-e.n.z, e.n.x); const base = frame.at(s.u, s.v, s.role === 'comisario' ? STAND.floor : WALL.platform); root.position.copy(base); group.add(root);
    const mixer = new THREE.AnimationMixer(root); if (wait) { const a = mixer.clipAction(wait); a.play(); a.time = rand(i + 33) * wait.duration; } mixer.update(1e-4);
    return { root, role: s.role, mixer, phase: rand(i + 7), base };
  };
  const people: Spare[] = [create({ role: 'comisario', u: frame.standU - 0.05, v: STAND.front - 0.45, model: 0, side: 0 }, 0)];
  const retire = (p: Spare) => { p.mixer.stopAllAction(); p.root.removeFromParent(); };
  let planned: PartyLevel | null = null, spots: Spot[] = [], last = -Infinity, sway = 0;
  const plan = (next: PartyLevel) => { if (planned === next) return; people.splice(1).forEach(retire); planned = next; spots = spotsFor(next, o.small).map(s => (s.role === 'hueco' ? { ...s, v: s.v - 0.12 } : s)); };
  const addOne = () => { people.push(create(spots[people.length - 1], people.length)); };
  return {
    group, people,
    prepare(next) { plan(next); if (people.length <= spots.length) addOne(); return people.length > spots.length; },
    setLevel(next) { if (!next) { people.splice(1).forEach(retire); planned = null; spots = []; return; } plan(next); while (people.length <= spots.length) addOne(); },
    update(u) {
      const jump = u.clock < last || u.clock - last > 0.5, dt = jump ? 0 : u.clock - last; last = u.clock;
      const party = u.t === null || o.still ? 0 : ease((u.t + 0.2) / 0.4) * (1 - ease((u.t - PARTY_TIMES.end + 1) / 0.6));
      for (const p of people) { if (!o.still) p.mixer.update(dt); p.root.position.copy(p.base); if (p.role !== 'comisario') p.root.position.y += Math.abs(Math.sin(u.clock * (5 + p.phase * 1.6) + p.phase * 9)) * 0.12 * party; }
      if (party > 0) people.forEach((p, i) => {
        if (p.role === 'comisario') return; p.root.updateMatrixWorld(true);
        // Brazos arriba con el puño cerrado: unos los dos, otros uno.
        const e = frame.axes(0), right = e.t.clone().multiplyScalar(-frame.side), beat = Math.sin(u.clock * (5 + p.phase * 1.6) * 2 + p.phase * 9) * 0.05;
        for (const s of ['r', 'l'] as const) { if (i % 3 && s === (i % 2 ? 'r' : 'l')) continue; const out = right.clone().multiplyScalar(s === 'r' ? 1 : -1); carry(p, s, posOf(p.root.getObjectByName('brazo_' + s)!).addScaledVector(UP, 0.44 + beat).addScaledVector(e.n, 0.14).addScaledVector(out, 0.12), out.clone().addScaledVector(e.n, 0.5), party); }
      });
      if (u.duty === 'bandera') {
        // El comisario lleva el mástil en el puño, por delante del hombro, y lo mece de lado a lado.
        const p = people[0], e = frame.axes(frame.standU), w = u.clock * 5; sway += ((u.waving && !o.still ? 1 : 0) - sway) * Math.min(1, dt * 3); const s = Math.sin(w) * sway; p.root.updateMatrixWorld(true);
        const C = carry(p, 'r', posOf(p.root.getObjectByName('brazo_r')!).addScaledVector(e.n, 0.42).addScaledVector(UP, -0.1).addScaledVector(e.t, 0.12 * s - 0.14 * frame.side), DOWN, 1);
        flag.place(C, UP.clone().addScaledVector(e.n, 0.3).addScaledVector(e.t, 0.1 + Math.sin(w + 0.45) * 0.8 * sway).normalize(), 0.12, wind, o.still ? 0 : dt, jump);
      } else flag.hide();
    },
    view: shots(site, frame, o.track.trackWidthMeters, o.still),
    dispose() { people.forEach(retire); flag.dispose(); owned.forEach(x => x.dispose()); group.removeFromParent(); },
  };
}
