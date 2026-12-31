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
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { loadModel } from '../renderer/modelScene';
import { modelUrl } from '../renderer/carModel3d';
import { createPodiumDriver, posePodiumDriver, type PodiumDriver } from './podiumPose';
import { PODIUM_LAYERS, podiumStage, suit } from './world/surfaceDress';
import { Surfaces } from './world/surfaceMaps';
import { PODIUM_FILES, PODIUM_STILL_T, PODIUM_TIMES, podiumPhase, type PodiumEntry, type PodiumQuality } from '../simulation/Podium';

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

interface Driver { body: PodiumDriver; place: 1 | 2 | 3; trophy: THREE.Object3D; bottle: THREE.Object3D }

/** Dónde se coge cada copa: la altura del pie desde la base (el trofeo del 1.º es el más alto). */
const STEM = [0.6, 0.48, 0.44].map(h => 0.135 * h / 0.55);

export async function createPodiumScene(canvas: HTMLCanvasElement, input: PodiumSceneInput): Promise<PodiumScene> {
  const load = input.load ?? loadModel;
  const q = input.quality, small = !q.dof;
  // [AV9] Las texturas del suelo, el metal, la lona y los monos se calculan en otro hilo mientras llegan los modelos.
  const surfaces = new Surfaces(null, PODIUM_LAYERS), relief = { value: surfaces.texture }, textures3d = surfaces.want(small ? 256 : 512);
  const [driverG, stageG] = await Promise.all([load(modelUrl(input.base, PODIUM_FILES.driver)), load(modelUrl(input.base, PODIUM_FILES.stage)), textures3d]).catch(error => { surfaces.dispose(); throw error; });
  // Las letras del cartel, con las fuentes del juego (si no llegan, las de repuesto).
  await Promise.all(['italic 800 150px "F-Uno Titular"', '700 64px "Barlow Condensed"'].map(f => document.fonts?.load(f).catch(() => null)));

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: q.antialias, powerPreference: 'high-performance' });
  // Una vez en la tarjeta, la copia sobra; si el navegador se la quita, se calculan de nuevo.
  renderer.initTexture(surfaces.texture); surfaces.release();
  const restored = () => void surfaces.again();
  canvas.addEventListener('webglcontextrestored', restored);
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
  podiumStage(stage, relief);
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
    const body = createPodiumDriver(driverG, place), root = body.root;
    root.traverse(o => {
      const m = o as THREE.Mesh; if (!m.isMesh) return;
      m.castShadow = true; m.frustumCulled = false;
      const swap = (mat: THREE.Material) => (teamMask && mat.name === 'ropa' ? suit(teamWear(mat, teamMask, entry.primary, entry.secondary), relief) : mat);
      m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material);
    });
    const spot = stage.getObjectByName(`sitio-${place}`);
    if (spot) root.position.copy(spot.getWorldPosition(new THREE.Vector3()));
    root.rotation.y = place === 1 ? 0 : place === 2 ? 0.18 : -0.18;
    scene.add(root);
    // El trofeo y la botella van en la escena y siguen a la mano.
    const loose = (src: THREE.Object3D) => {
      const o = src.clone(); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0);
      o.traverse(x => { if ((x as THREE.Mesh).isMesh) (x as THREE.Mesh).castShadow = true; }); o.visible = false; scene.add(o); return o;
    };
    return { body, place, trophy: loose(props[place - 1]), bottle: loose(props[3]) };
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

  const up = new THREE.Vector3(0, 1, 0);
  function pose(time: number, dt: number) {
    for (const d of drivers) {
      const hold = posePodiumDriver(d.body, time, dt, q.still);
      d.trophy.visible = hold?.what === 'trofeo'; d.bottle.visible = hold?.what === 'botella';
      if (!hold) continue;
      const thing = hold.what === 'trofeo' ? d.trophy : d.bottle;
      thing.quaternion.setFromUnitVectors(up, hold.axis);
      // La copa, cogida por el pie; la botella, por la parte de abajo del cuerpo (su origen está en el medio).
      thing.position.copy(hold.at).addScaledVector(hold.axis, hold.what === 'trofeo' ? -STEM[d.place - 1] : 0.07);
    }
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
      drivers.forEach(d => d.body.mixer.stopAllAction());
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
      canvas.removeEventListener('webglcontextrestored', restored); surfaces.dispose();
      composer?.dispose(); bokeh?.dispose();
      pmrem.dispose();
      renderer.dispose();
      // Con la ventana cerrada, fuera también su memoria gráfica (si la escena se rehace, el lienzo es el mismo).
      if (!canvas.isConnected) renderer.forceContextLoss();
    },
  };
}
