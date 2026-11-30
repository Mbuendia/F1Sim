/**
 * [MD20, 30/11/2026] Escena 3D en tiempo real de una pantalla del Desafío: carga su .glb (desafio/escenas/), toma la
 * cámara final de Blender y hace la entrada (introCamera); las luces del .glb (focos de Blender), las piezas que brillan
 * con resplandor en calidad alta y, si la escena tiene el sitio «coche», el modelo de siempre con tu livery. En la sala
 * de la federación, las luces de voto de cada pupitre con el voto real. Al cerrarla se libera todo (también el contexto
 * WebGL), para que pasar por varias escenas no acumule memoria.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { CHALLENGE_SCENES, INTRO_SECONDS, introCamera, sceneFile } from '../data/challengeScenes';
import type { ChallengeSceneId } from '../data/challengeScenes';
import { modelUrl } from './carModel3d';
import { dressCar, loadCarModel, loadModel } from './modelScene';

export type SceneVote = 'si' | 'no' | 'pend';
export interface SceneCar { livery: Parameters<typeof dressCar>[1]; number: number; year: number }
export interface ChallengeScene3DOptions {
  base: string;
  /** Resplandor de lo que brilla (solo en calidad alta, como en la carrera). */
  bloom: boolean;
  pixelRatioMax: number;
  /** Con «reducir movimiento», directamente el encuadre final y quieto. */
  reduced: boolean;
  car?: SceneCar;
  votes?: Record<string, SceneVote>;
  /** Primer fotograma dibujado con la escena ya cargada. */
  onReady?: () => void;
  onError?: () => void;
}

/** Las luces de Blender llegan en vatios pasados a candelas: este factor las deja como en el render. */
export const SCENE_LIGHT_SCALE = 0.0003;
/** Ningún foco por encima de esto (el de tu silla en la sala de prensa quemaba los micrófonos). */
export const SCENE_LIGHT_MAX = 36;
const VOTE_COLORS: Record<SceneVote, string> = { si: '#57d9a3', no: '#e10600', pend: '#8f8f8f' };

export function mountChallengeScene(host: HTMLElement, id: ChallengeSceneId, options: ChallengeScene3DOptions): () => void {
  const width = host.clientWidth || 800, height = host.clientHeight || 450;
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, options.pixelRatioMax));
  renderer.setSize(width, height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.style.display = 'block';
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#030303');
  scene.fog = new THREE.FogExp2('#030303', 0.018);
  scene.add(new THREE.HemisphereLight(0xb8c8ff, 0x140c08, 0.35));
  const camera = new THREE.PerspectiveCamera(40, width / height, 0.05, 200);
  const composer = options.bloom ? new EffectComposer(renderer) : null;
  if (composer) {
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(width, height), 0.4, 0.35, 0.9));
    composer.addPass(new OutputPass());
  }
  const info = CHALLENGE_SCENES[id];
  let final: { position: [number, number, number]; target: [number, number, number] } | null = null;
  let disposed = false, frame = 0, start = 0, ready = false;
  let release: (() => void) | null = null;
  const owned: THREE.Material[] = [];

  const draw = () => { if (composer) composer.render(); else renderer.render(scene, camera); };
  const tick = () => {
    if (disposed) return;
    if (final) {
      const t = options.reduced ? INTRO_SECONDS : (performance.now() - start) / 1000;
      const cam = introCamera(t, final, info.intro);
      camera.position.set(...cam.position);
      camera.lookAt(...cam.target);
      draw();
      if (!ready) { ready = true; options.onReady?.(); }
      // Acabada la entrada (o quieta), no hace falta seguir dibujando: se redibuja solo al cambiar de tamaño.
      if (t >= INTRO_SECONDS) return;
    }
    frame = requestAnimationFrame(tick);
  };

  Promise.all([
    loadModel(modelUrl(options.base, sceneFile(id))),
    options.car ? loadCarModel(options.base, options.car.year).catch(() => null) : Promise.resolve(null),
  ]).then(([gltf, carModel]) => {
    if (disposed) return;
    const root = gltf.scene;
    scene.add(root);
    root.updateMatrixWorld(true);
    // Las luces de Blender, a la escala del render; las piezas que brillan, algo más en calidad baja (sin resplandor).
    root.traverse(o => {
      const light = o as THREE.Light;
      if (light.isLight) {
        light.intensity = Math.min(SCENE_LIGHT_MAX, light.intensity * SCENE_LIGHT_SCALE);
        const spot = light as THREE.SpotLight;
        if (spot.isSpotLight) { spot.decay = 1.2; spot.distance = 0; }
      }
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        const m = mesh.material as THREE.MeshStandardMaterial;
        if (m.emissive && m.emissiveIntensity > 0 && m.emissive.getHex() !== 0) m.emissiveIntensity = Math.min(options.bloom ? 1.2 : 2, m.emissiveIntensity);
      }
    });
    // La cámara final, la de Blender: su sitio y lo que mira (unos metros por delante).
    const blenderCamera = gltf.cameras[0] as THREE.PerspectiveCamera | undefined;
    if (blenderCamera) {
      blenderCamera.updateMatrixWorld(true);
      const position = new THREE.Vector3().setFromMatrixPosition(blenderCamera.matrixWorld);
      const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(blenderCamera.getWorldQuaternion(new THREE.Quaternion()));
      const target = position.clone().add(ahead.multiplyScalar(7));
      final = { position: position.toArray() as [number, number, number], target: target.toArray() as [number, number, number] };
      camera.fov = blenderCamera.fov;
      camera.updateProjectionMatrix();
    } else {
      final = { position: [6, 2, 6], target: [0, 1, 0] };
    }
    // El coche: el modelo de siempre, con tu livery, donde estaba en Blender.
    const slot = root.getObjectByName('coche');
    if (slot && carModel && options.car) {
      const car = carModel.scene.clone(true);
      car.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.material = Array.isArray(m.material) ? m.material.map(x => x.clone()) : m.material.clone(); owned.push(...(Array.isArray(m.material) ? m.material : [m.material])); } });
      release = dressCar(car, options.car.livery, options.car.number, '#1a1a1a');
      slot.add(car);
      // En Blender lo alumbraban luces de área (en tiempo real no hay): un foco encima y una luz de recorte detrás.
      const at = new THREE.Vector3().setFromMatrixPosition(slot.matrixWorld);
      const key = new THREE.SpotLight(0xf2f6ff, 26, 0, 0.75, 0.6, 1.2);
      key.position.set(at.x + 1.2, at.y + 4.2, at.z + 1.6);
      key.target.position.copy(at);
      const rim = new THREE.PointLight(0xffd9b0, 6, 0, 1.4);
      rim.position.set(at.x - 2.5, at.y + 1.4, at.z - 2);
      scene.add(key, key.target, rim);
    }
    // La votación: cada pupitre con su voto.
    if (options.votes) {
      for (const [teamId, vote] of Object.entries(options.votes)) {
        const mesh = root.getObjectByName(`voto_${teamId}`) as THREE.Mesh | undefined;
        if (!mesh?.isMesh) continue;
        const m = (mesh.material as THREE.MeshStandardMaterial).clone();
        m.color.set(VOTE_COLORS[vote]); m.emissive.set(VOTE_COLORS[vote]);
        mesh.material = m; owned.push(m);
      }
    }
    start = performance.now();
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(tick);
  }).catch(() => { if (!disposed) options.onError?.(); });

  const onResize = () => {
    const w = host.clientWidth || width, h = host.clientHeight || height;
    renderer.setSize(w, h);
    composer?.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (final) draw();
  };
  const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
  observer?.observe(host);
  onResize();

  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    observer?.disconnect();
    release?.();
    owned.forEach(m => m.dispose());
    scene.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry?.dispose();
      (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach(m => m?.dispose());
    });
    composer?.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  };
}
