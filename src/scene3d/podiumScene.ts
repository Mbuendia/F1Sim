/**
 * [AV4] La escena 3D del podio (maqueta docs/design/av4-podio/index.html, aprobada el 19/12/2026): el podio modelado en
 * Blender (public/podio/podio.glb), los tres pilotos con el mono de la previa y los colores de su equipo, y la ceremonia
 * en tres tiempos (src/simulation/Podium.ts): saludan, reciben el trofeo del 1.º al 3.º y celebran con champán y confeti,
 * con una cámara de televisión que se acerca despacio. La mano se cierra alrededor del pie de la copa o del cuerpo de la
 * botella. Desenfoque de tele (BokehPass) solo en pantallas grandes; con «reducir movimiento», la foto fija. Solo la
 * importa Podium3D (que va en su propio trozo); si no llegan los modelos, la promesa falla y la ventana vuelve al
 * podio de hoy. dispose() lo libera todo.
 */
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { loadModel } from '../renderer/modelScene';
import { modelUrl } from '../renderer/carModel3d';
import { PODIUM_FILES, PODIUM_STILL_T, PODIUM_TIMES, podiumBeat, podiumPhase, type PodiumEntry, type PodiumQuality } from '../simulation/Podium';

export interface PodiumSceneInput {
  base: string;
  /** Los tres del podio (podiumLineup): cada uno a su escalón, con los colores de su equipo. */
  lineup: PodiumEntry[];
  gpName: string;
  circuitName: string;
  year?: number;
  quality: PodiumQuality;
  /** Cómo se baja cada modelo (el del juego si no se dice). */
  load?: (url: string) => Promise<GLTF>;
}

export interface PodiumScene { dispose(): void }

/** El mono con los colores del equipo: la textura lleva el principal y el secundario en gris (0,7) y la máscara dice dónde. */
function teamWear(source: THREE.Material, mask: THREE.Texture, primary: string, secondary: string): THREE.Material {
  const m = (source as THREE.MeshStandardMaterial).clone();
  const c1 = new THREE.Color(primary).multiplyScalar(1 / 0.7), c2 = new THREE.Color(secondary).multiplyScalar(1 / 0.7);
  m.onBeforeCompile = shader => {
    shader.uniforms.mascara = { value: mask }; shader.uniforms.equipo1 = { value: c1 }; shader.uniforms.equipo2 = { value: c2 };
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform sampler2D mascara;\nuniform vec3 equipo1;\nuniform vec3 equipo2;\nvoid main() {')
      .replace('#include <map_fragment>', '#include <map_fragment>\n#ifdef USE_MAP\n  vec2 mk = texture2D(mascara, vMapUv).rg;\n  diffuseColor.rgb *= mix(vec3(1.0), equipo1, mk.r) * mix(vec3(1.0), equipo2, mk.g);\n#endif');
  };
  m.customProgramCacheKey = () => 'podio-equipo';
  return m;
}

/** El cartel del fondo: el Gran Premio, el circuito (y el año) sobre la marca del juego repetida. */
function backdrop(gp: string, circuit: string, year: number | undefined, small: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 896;
  const x = c.getContext('2d')!;
  const g = x.createLinearGradient(0, 0, 0, c.height); g.addColorStop(0, '#15161a'); g.addColorStop(1, '#070708');
  x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
  x.save(); x.globalAlpha = 0.09; x.fillStyle = '#ffffff'; x.font = 'italic 800 54px "Barlow Condensed", "Arial Narrow", sans-serif'; x.textAlign = 'center';
  for (let row = 0; row < 9; row++) for (let col = 0; col < 8; col++) x.fillText('F-UNO', 128 + col * 256 + (row % 2) * 128, 70 + row * 100);
  x.restore();
  x.fillStyle = '#e10600'; x.fillRect(0, 300, c.width, 10); x.fillRect(0, 600, c.width, 10);
  x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = 'italic 800 150px "F-Uno Titular", "Barlow Condensed", "Arial Narrow", sans-serif';
  // Lo que ve la cámara de cerca es la parte del medio (en el móvil, en vertical, la mitad).
  x.fillText(gp.toUpperCase(), c.width / 2, 400, c.width * (small ? 0.5 : 0.72));
  x.font = '700 64px "Barlow Condensed", "Arial Narrow", sans-serif'; x.fillStyle = '#b5b5b5';
  x.fillText(year ? `${circuit.toUpperCase()} · ${year}` : circuit.toUpperCase(), c.width / 2, 520, c.width * 0.5);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4;
  return t;
}

function softDot(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!; const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

/** El chorro de champán de una botella: gotas con gravedad que salen del cuello, en el sentido de la botella. */
class Spray {
  readonly points: THREE.Points;
  private pos: Float32Array; private vel: Float32Array; private life: Float32Array; private next = 0;
  constructor(private count: number, dot: THREE.Texture) {
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(count * 3).fill(-999); this.vel = new Float32Array(count * 3); this.life = new Float32Array(count);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    const mat = new THREE.PointsMaterial({ size: 0.045, map: dot, color: 0xfff1c4, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    this.points = new THREE.Points(geo, mat); this.points.frustumCulled = false;
  }
  emit(from: THREE.Vector3, dir: THREE.Vector3, n: number) {
    for (let i = 0; i < n && this.count > 0; i++) {
      const k = this.next; this.next = (this.next + 1) % this.count;
      const spread = 0.22, speed = 3.2 + Math.random() * 2.2;
      const d = dir.clone().add(new THREE.Vector3((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread)).normalize();
      this.pos.set([from.x, from.y, from.z], k * 3); this.vel.set([d.x * speed, d.y * speed, d.z * speed], k * 3); this.life[k] = 1.1 + Math.random() * 0.5;
    }
  }
  step(dt: number) {
    for (let k = 0; k < this.count; k++) {
      if (this.life[k] <= 0) continue;
      this.life[k] -= dt;
      if (this.life[k] <= 0) { this.pos[k * 3 + 1] = -999; continue; }
      this.vel[k * 3 + 1] -= 9.8 * dt;
      for (let i = 0; i < 3; i++) this.pos[k * 3 + i] += this.vel[k * 3 + i] * dt;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
  }
}

/** El confeti: papelitos que caen girando, con los colores de los tres equipos, oro y blanco. */
class Confetti {
  readonly mesh: THREE.InstancedMesh;
  private p: { x: number; y: number; z: number; vy: number; sway: number; phase: number; rx: number; ry: number; spin: number }[];
  private fired = false;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private v = new THREE.Vector3(); private one = new THREE.Vector3(1, 1, 1);
  constructor(readonly count: number, colors: string[]) {
    const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.4, metalness: 0.3 });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.05, 0.03), mat, Math.max(1, count)); this.mesh.frustumCulled = false;
    this.mesh.visible = count > 0;
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) { c.set(colors[i % colors.length]); this.mesh.setColorAt(i, c); }
    // Escondidos hasta que se lanza (justo antes del champán).
    this.p = Array.from({ length: count }, () => ({ x: (Math.random() - 0.5) * 9, y: -50, z: -1 + Math.random() * 6,
      vy: 0.5 + Math.random() * 0.6, sway: 0.2 + Math.random() * 0.4, phase: Math.random() * 6.28, rx: Math.random() * 6, ry: Math.random() * 6, spin: 2 + Math.random() * 5 }));
  }
  step(dt: number, t: number) {
    if (!this.fired && t >= PODIUM_TIMES.champagne - 0.2) { this.fired = true; for (const p of this.p) { p.y = 3.2 + Math.random() * 3.5; p.x = (Math.random() - 0.5) * 9; } }
    this.p.forEach((p, i) => {
      p.y -= p.vy * dt; p.rx += p.spin * dt; p.ry += p.spin * 0.7 * dt;
      if (p.y < -1.4 && p.y > -40) p.y = 3 + Math.random() * 3;
      this.e.set(p.rx, p.ry, 0); this.q.setFromEuler(this.e);
      this.m.compose(this.v.set(p.x + Math.sin(t * 1.3 + p.phase) * p.sway, p.y, p.z), this.q, this.one);
      this.mesh.setMatrixAt(i, this.m);
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

interface Driver {
  root: THREE.Object3D; mixer: THREE.AnimationMixer; actions: Map<string, THREE.AnimationAction>; current: string; place: 1 | 2 | 3;
  arm: THREE.Object3D; fore: THREE.Object3D; hand: THREE.Object3D; trophy: THREE.Object3D; bottle: THREE.Object3D;
  /** Los dedos de la mano derecha, del pulgar (0) al meñique (4), cada uno con sus tres huesos. */
  fingers: THREE.Object3D[][];
  /** Cómo está cada hueso de los dedos en la postura de partida (la mano abierta). */
  open: THREE.Quaternion[][];
  /** Cuánto manda la pose del brazo derecho (0: la animación; 1: el trofeo arriba o la botella hacia delante). */
  raise: number;
}

/**
 * Hacia dónde apuntan el brazo y el antebrazo derechos y hacia dónde va la copa o el cuello de la botella (en el sitio
 * del piloto: x a su izquierda, y arriba, z al frente). La botella, de lado para que se lea desde la cámara: el 1.º hacia
 * arriba y al público, el 2.º y el 3.º hacia el ganador.
 */
const GRIP = {
  trofeo: { arm: [-0.5, 0.75, 0.3], fore: [-0.45, 0.75, 0.45], axis: [-0.3, 1, 0.15] },
  botella: [
    { arm: [-0.3, -0.55, 0.78], fore: [-0.55, 0.15, 0.82], axis: [-0.15, 0.8, 0.58] },
    { arm: [-0.05, -0.55, 0.83], fore: [0.2, 0.1, 0.97], axis: [0.8, 0.55, 0.15] },
    { arm: [-0.4, -0.45, 0.8], fore: [-0.45, 0.15, 0.88], axis: [-0.8, 0.55, 0.1] },
  ],
};
/** Dónde se coge cada copa: la altura del pie desde la base (el trofeo del 1.º es el más alto). */
const STEM = [0.6, 0.48, 0.44].map(h => 0.135 * h / 0.55);

export async function createPodiumScene(canvas: HTMLCanvasElement, input: PodiumSceneInput): Promise<PodiumScene> {
  const load = input.load ?? loadModel;
  const [driverG, stageG] = await Promise.all([load(modelUrl(input.base, PODIUM_FILES.driver)), load(modelUrl(input.base, PODIUM_FILES.stage))]);
  const q = input.quality, small = !q.dof;
  // Las letras del cartel, con las fuentes del juego (si no llegan, las de repuesto).
  await Promise.all(['italic 800 150px "F-Uno Titular"', '700 64px "Barlow Condensed"'].map(f => document.fonts?.load(f).catch(() => null)));

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: q.antialias, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#07080b'); scene.fog = new THREE.Fog('#07080b', 14, 30);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = environment; scene.environmentIntensity = 0.3;

  // Luces: la principal de frente (con sombras), dos de contra y un relleno frío desde abajo, como en la tele.
  scene.add(new THREE.HemisphereLight('#c9d6ff', '#1b1410', 0.35));
  const key = new THREE.SpotLight('#fff4e5', 90, 30, 0.42, 0.55, 1.2); key.position.set(1.5, 7.5, 8.5); key.target.position.set(0, 1.2, 0);
  key.castShadow = true; key.shadow.mapSize.set(q.shadowMap, q.shadowMap); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  for (const [x, c] of [[-5, '#9cc8ff'], [5, '#ffd6a0']] as const) {
    const rim = new THREE.SpotLight(c, 60, 20, 0.5, 0.6, 1.2); rim.position.set(x, 6, -1.5); rim.target.position.set(x * 0.15, 1.4, 0.2); scene.add(rim, rim.target);
  }
  const fill = new THREE.PointLight('#7f9cff', 18, 14, 1.8); fill.position.set(0, -0.5, 5); scene.add(fill);

  // El podio, con el cristal de la barandilla transparente de verdad (y sin tapar la sombra).
  const stage = stageG.scene;
  stage.traverse(o => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    m.castShadow = true; m.receiveShadow = true;
    for (const x of Array.isArray(m.material) ? m.material : [m.material]) {
      if (x.name === 'cristal') { Object.assign(x, { transparent: true, opacity: 0.07, depthWrite: false, envMapIntensity: 0.25 }); m.castShadow = false; }
    }
  });
  const sign = stage.getObjectByName('cartel') as THREE.Mesh | undefined;
  if (sign) {
    const map = backdrop(input.gpName, input.circuitName, input.year, small);
    sign.material = new THREE.MeshStandardMaterial({ map, emissiveMap: map, roughness: 0.7, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.22 });
  }
  scene.add(stage);
  const props = ['trofeo-1', 'trofeo-2', 'trofeo-3', 'botella'].map(n => { const o = stage.getObjectByName(n); o?.removeFromParent(); return o ?? new THREE.Object3D(); });

  // El público de abajo: una masa oscura con banderas de los colores de los tres equipos (se ve desenfocada).
  const crowd = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.2, 0.35, 4, 8), new THREE.MeshStandardMaterial({ color: '#0c0d10', roughness: 0.9 }), 160);
  const mm = new THREE.Matrix4();
  for (let i = 0; i < 160; i++) {
    const row = Math.floor(i / 40), x = -6 + (i % 40) * 0.31 + (row % 2) * 0.15 + (Math.random() - 0.5) * 0.1;
    crowd.setMatrixAt(i, mm.makeTranslation(x, -1.55 + Math.random() * 0.18 - row * 0.12, 2.4 + row * 0.55));
  }
  scene.add(crowd);
  const flags = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.42, 0.28), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), 26);
  scene.add(flags);

  // Los pilotos, con el mono de su equipo y sus cosas en la mano derecha.
  let mask: THREE.Texture | null = null;
  driverG.scene.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.name.startsWith('mascara')) return;
    mask ??= (m.material as THREE.MeshStandardMaterial).map; m.visible = false;
  });
  const teamMask = mask as THREE.Texture | null;
  if (teamMask) { teamMask.colorSpace = THREE.NoColorSpace; teamMask.needsUpdate = true; }
  const drivers: Driver[] = input.lineup.map(entry => {
    const place = entry.place;
    const root = cloneSkinned(driverG.scene);
    root.traverse(o => {
      const m = o as THREE.Mesh; if (!m.isMesh) return;
      m.castShadow = true; m.frustumCulled = false;
      const swap = (mat: THREE.Material) => (teamMask && mat.name === 'ropa' ? teamWear(mat, teamMask, entry.primary, entry.secondary) : mat);
      m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material);
    });
    const spot = stage.getObjectByName(`sitio-${place}`);
    if (spot) root.position.copy(spot.getWorldPosition(new THREE.Vector3()));
    root.rotation.y = place === 1 ? 0 : place === 2 ? 0.18 : -0.18;
    scene.add(root);
    const mixer = new THREE.AnimationMixer(root);
    const actions = new Map(driverG.animations.map(c => [c.name, mixer.clipAction(c)] as const));
    const bone = (n: string) => root.getObjectByName('Bip01_' + n.replace(/ /g, '_')) ?? root.getObjectByName('Bip01 ' + n) ?? root;
    // El trofeo y la botella van en la escena y siguen a la mano.
    const loose = (src: THREE.Object3D) => {
      const o = src.clone(); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0);
      o.traverse(x => { if ((x as THREE.Mesh).isMesh) (x as THREE.Mesh).castShadow = true; }); o.visible = false; scene.add(o); return o;
    };
    const fingers = [0, 1, 2, 3, 4].map(k => [bone(`R Finger${k}`), bone(`R Finger${k}1`), bone(`R Finger${k}2`)]);
    return { root, mixer, actions, current: '', place, arm: bone('R UpperArm'), fore: bone('R Forearm'), hand: bone('R Hand'),
      trophy: loose(props[place - 1]), bottle: loose(props[3]), raise: 0, fingers, open: fingers.map(c => c.map(b => b.quaternion.clone())) };
  });

  const colors = input.lineup.map(e => e.primary);
  const confetti = new Confetti(q.confetti, [...colors, '#ffd23f', '#ffffff', '#ffd23f', '#e10600']);
  scene.add(confetti.mesh);
  const fc = new THREE.Color();
  for (let i = 0; i < 26; i++) flags.setColorAt(i, fc.set(colors[i % colors.length] ?? '#ffffff'));
  const dot = softDot();
  const sprays = drivers.map(() => new Spray(q.spray, dot));
  sprays.forEach(s => scene.add(s.points));

  // La cámara de televisión: desde abajo, delante del balcón, se acerca despacio; un poco de pulso de cámara al hombro.
  const camera = new THREE.PerspectiveCamera(small ? 36 : 30, 16 / 9, 0.1, 60);
  let composer: EffectComposer | null = null, bokeh: BokehPass | null = null;
  if (q.dof) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bokeh = new BokehPass(scene, camera, { focus: 8, aperture: 0.0016, maxblur: 0.008 });
    composer.addPass(bokeh); composer.addPass(new OutputPass());
  }

  const play = (d: Driver, name: string, fade = 0.35) => {
    if (d.current === name) return;
    const next = d.actions.get(name); if (!next) return;
    const prev = d.current ? d.actions.get(d.current) : null;
    next.reset().setEffectiveWeight(1).play();
    if (prev) prev.crossFadeTo(next, fade, false);
    d.current = name;
  };
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion();
  const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
  /** Gira un hueso para que su hijo quede en la dirección `target` (en el mundo), mezclado con la animación según `w`. */
  function aim(bone: THREE.Object3D, child: THREE.Object3D, target: THREE.Vector3, w: number) {
    if (w <= 0 || !bone.parent) return;
    bone.updateWorldMatrix(true, true);
    const cur = child.getWorldPosition(v2).sub(bone.getWorldPosition(v1)).normalize();
    q3.setFromUnitVectors(cur, target).multiply(bone.getWorldQuaternion(q1));
    bone.quaternion.slerp(bone.parent.getWorldQuaternion(q2).invert().multiply(q3), w);
  }
  const local = (d: Driver, v: number[]) => new THREE.Vector3(v[0], v[1], v[2]).normalize().applyQuaternion(d.root.quaternion);
  const up = new THREE.Vector3(0, 1, 0);
  /** Ejes de la mano derecha ahora: f hacia los nudillos, s del índice al meñique, n hacia donde mira la palma. */
  function handAxes(d: Driver) {
    d.root.updateMatrixWorld(true);
    const h = at(d.hand), f = at(d.fingers[2][0]).sub(h).normalize();
    const s = at(d.fingers[4][0]).sub(at(d.fingers[1][0])); s.addScaledVector(f, -s.dot(f)).normalize();
    return { f, s, n: new THREE.Vector3().crossVectors(f, s) };
  }
  /** Gira un hueso (en el mundo) `angle` radianes alrededor de `axis`. */
  function turn(bone: THREE.Object3D, axis: THREE.Vector3, angle: number) {
    bone.updateWorldMatrix(true, false);
    const w = new THREE.Quaternion().setFromAxisAngle(axis, angle).multiply(bone.getWorldQuaternion(new THREE.Quaternion()));
    bone.quaternion.copy(bone.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(w));
  }
  /**
   * Cierra la mano derecha alrededor de un cilindro de radio `r` cuyo eje va hacia `axis` (el lado del índice; el meñique,
   * al otro). Gira la muñeca lo justo, dobla los dedos alrededor desde la mano abierta (las animaciones ya cierran el
   * puño) y pone el pulgar por delante. Devuelve el centro del puño.
   */
  function grip(d: Driver, axis: THREE.Vector3, r: number, w: number) {
    const now = handAxes(d);
    const s = axis.clone().negate();
    const fore = at(d.hand).sub(at(d.fore)).normalize();
    const f = fore.addScaledVector(s, -fore.dot(s)); if (f.lengthSq() < 1e-4) f.copy(now.f); f.normalize();
    const n = new THREE.Vector3().crossVectors(f, s);
    const rot = new THREE.Matrix4().makeBasis(f, s, n).multiply(new THREE.Matrix4().makeBasis(now.f, now.s, now.n).transpose());
    const world = new THREE.Quaternion().setFromRotationMatrix(rot).multiply(d.hand.getWorldQuaternion(new THREE.Quaternion()));
    d.hand.quaternion.slerp(d.hand.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world), w);
    const ax = handAxes(d);
    // Lo que se coge toca la palma: su eje, a `r` más el medio grueso de la palma del nudillo del corazón.
    const thin = r < 0.03;
    const c = at(d.fingers[2][0]).addScaledVector(ax.f, thin ? -0.008 : -0.03).addScaledVector(ax.n, thin ? 0.028 : 0.012 + r);
    // Cada dedo se apoya en la superficie: sus articulaciones, sobre un círculo de radio `r` más el medio grueso del dedo.
    const R = r + 0.009;
    const flat = (p: THREE.Vector3) => { const v = p.clone().sub(c); return [v.dot(ax.f), v.dot(ax.n)]; };
    const dir = (a: number[], b: number[]) => ax.f.clone().multiplyScalar(b[0] - a[0]).addScaledVector(ax.n, b[1] - a[1]).normalize();
    const spin = (p: number[], a: number) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];
    const step = (len: number) => 2 * Math.asin(Math.min(1, len / (2 * R)));
    const norm = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
    for (let i = 1; i <= 4; i++) {
      const [b0, b1, b2] = d.fingers[i];
      const L1 = at(b1).distanceTo(at(b0)), L2 = at(b2).distanceTo(at(b1));
      const k = flat(at(b0));
      // La primera falange: el ángulo (desde f, hacia la palma) con el que su punta cae en el círculo.
      const A = 2 * L1 * k[0], B = 2 * L1 * k[1], C = R * R - k[0] * k[0] - k[1] * k[1] - L1 * L1, M = Math.hypot(A, B);
      if (M < 1e-9 || Math.abs(C / M) > 1) continue; // no llega: se queda como la animación
      const phi = Math.atan2(B, A), dl = Math.acos(C / M);
      const th = [norm(phi + dl), norm(phi - dl)].filter(a => a > -0.2).sort((a, b) => a - b)[0];
      if (th === undefined) continue;
      const j1 = [k[0] + L1 * Math.cos(th), k[1] + L1 * Math.sin(th)], j2 = spin(j1, step(L2)), j3 = spin(j2, step(L2 * 0.8));
      const d2 = dir(j1, j2), d3 = dir(j2, j3);
      aim(b0, b1, dir(k, j1), w); aim(b1, b2, d2, w);
      // La última falange no tiene hueso detrás: se deja recta sobre la segunda y se dobla lo que toca.
      const keep = b2.quaternion.clone(); b2.quaternion.copy(d.open[i][2]);
      turn(b2, ax.s, Math.atan2(new THREE.Vector3().crossVectors(d2, d3).dot(ax.s), d2.dot(d3)));
      const want = b2.quaternion.clone(); b2.quaternion.copy(keep).slerp(want, w);
    }
    // El pulgar, por delante: en la copa cruza hacia el meñique; en la botella va a lo largo, hacia el cuello.
    const thumb = d.fingers[0];
    const t1 = ax.f.clone().multiplyScalar(0.55).addScaledVector(ax.n, 0.8).addScaledVector(ax.s, -0.1).normalize();
    const t2 = thin ? ax.s.clone().multiplyScalar(0.75).addScaledVector(ax.n, 0.2).addScaledVector(ax.f, 0.35).normalize()
      : ax.s.clone().multiplyScalar(-0.55).addScaledVector(ax.n, 0.35).addScaledVector(ax.f, 0.75).normalize();
    aim(thumb[0], thumb[1], t1, w); aim(thumb[1], thumb[2], t2, w);
    d.root.updateMatrixWorld(true);
    return c;
  }

  function pose(time: number, dt: number) {
    drivers.forEach((d, i) => {
      const beat = podiumBeat(d.place, time, q.still);
      play(d, beat.clip, q.still ? 0 : 0.35);
      if (q.still) { d.mixer.setTime(0.6); d.raise = 1; } // la foto fija: cada uno con su trofeo en alto
      else {
        d.mixer.update(dt);
        d.raise = beat.holds ? Math.min(1, d.raise + dt / 0.45) : Math.max(0, d.raise - dt / 0.3);
      }
      const holds = beat.holds, e = d.raise * d.raise * (3 - 2 * d.raise);
      d.trophy.visible = holds === 'trofeo'; d.bottle.visible = holds === 'botella';
      if (!holds) return;
      const g = holds === 'botella' ? GRIP.botella[d.place - 1] : GRIP.trofeo;
      // La botella se agita un poco mientras rocía.
      const shake = holds === 'botella' && !q.still ? Math.sin(time * 18 + i) * 0.06 : 0;
      aim(d.arm, d.fore, local(d, g.arm), e);
      aim(d.fore, d.hand, local(d, [g.fore[0], g.fore[1] + shake, g.fore[2]]), e);
      const axis = local(d, g.axis);
      const c = grip(d, axis, holds === 'trofeo' ? 0.0125 : 0.047, e);
      const thing = holds === 'trofeo' ? d.trophy : d.bottle;
      thing.quaternion.setFromUnitVectors(up, axis);
      // La copa, cogida por el pie; la botella, por la parte de abajo del cuerpo (su origen está en el medio).
      thing.position.copy(c).addScaledVector(axis, holds === 'trofeo' ? -STEM[d.place - 1] : 0.07);
    });
  }

  const focusAt = new THREE.Vector3(0, 1.4, 0.05);
  function camAt(time: number) {
    const k = q.still ? 1 : Math.min(1, time / 7), e = k * k * (3 - 2 * k);
    const z = (small ? 10.5 : 9.2) - e * (small ? 1.7 : 2.6);
    const sway = q.still ? 0 : Math.sin(time * 0.7) * 0.05 + Math.sin(time * 1.9) * 0.02;
    camera.position.set(sway + (small ? 0 : 0.35 - e * 0.35), (small ? 1.3 : 1.05) + e * 0.2, z);
    camera.lookAt(0, 1.75, 0);
    if (bokeh) (bokeh.uniforms as Record<string, THREE.IUniform>).focus.value = camera.position.distanceTo(focusAt);
  }

  function resize() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false); composer?.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix();
  }

  const dir = new THREE.Vector3(), from = new THREE.Vector3(), fq = new THREE.Quaternion(), fe = new THREE.Euler(), fp = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  let t = 0, last = performance.now(), raf = 0;
  function frame() {
    const now = performance.now(), dt = q.still ? 0 : Math.min(0.05, (now - last) / 1000); last = now;
    t += dt;
    const time = q.still ? PODIUM_STILL_T : t;
    pose(time, dt);
    camAt(time);
    // Champán: cada botella echa gotas por el cuello hacia donde apunta.
    const pouring = !q.still && podiumPhase(time) === 'champan';
    drivers.forEach((d, i) => {
      if (pouring) {
        dir.set(0, 1, 0).applyQuaternion(d.bottle.quaternion); from.copy(d.bottle.position).addScaledVector(dir, 0.17);
        sprays[i].emit(from, dir.normalize(), q.perFrame);
      }
      if (!q.still) sprays[i].step(dt);
    });
    if (!q.still) confetti.step(dt, time);
    // Banderas del público, ondeando.
    for (let i = 0; i < 26; i++) {
      const x = -5.2 + i * 0.42 + (i % 3) * 0.05, wave = q.still ? 0 : Math.sin(time * 2.2 + i) * 0.35;
      flags.setMatrixAt(i, mm.compose(fp.set(x, -0.9 + (i % 2) * 0.15, 2.6 + (i % 4) * 0.4), fq.setFromEuler(fe.set(0, wave, wave * 0.3)), one));
    }
    flags.instanceMatrix.needsUpdate = true;
    if (composer) composer.render(dt); else renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }

  resize();
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  observer?.observe(canvas);
  raf = requestAnimationFrame(frame);
  return {
    dispose() {
      cancelAnimationFrame(raf);
      observer?.disconnect();
      drivers.forEach(d => d.mixer.stopAllAction());
      const textures = new Set<THREE.Texture>([environment, dot]);
      scene.traverse(o => {
        const m = o as THREE.Mesh;
        if (!m.geometry) return;
        m.geometry.dispose();
        for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
          for (const v of Object.values(mat)) if (v instanceof THREE.Texture) textures.add(v);
          mat.dispose();
        }
      });
      textures.forEach(x => x.dispose());
      composer?.dispose(); bokeh?.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
