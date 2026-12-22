/**
 * [AV5] La postura de los pilotos del podio (AV4): el guion de src/simulation/Podium.ts con las animaciones de la previa y
 * la mano derecha cogiendo la copa por el pie o la botella por el cuerpo. El brazo se coloca para que la muñeca quede casi
 * recta (handGrip.ts): antes la copa la doblaba 67°, más de lo que da una muñeca. Lo usa podiumScene.ts.
 */
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { podiumBeat, type PodiumBeat, type PodiumPlace } from '../simulation/Podium';
import { at as posOf, createArm, grab, type Arm } from './handGrip';

export interface PodiumDriver {
  root: THREE.Object3D; source: THREE.Object3D; place: PodiumPlace; bone(name: string): THREE.Object3D; L: Arm; R: Arm;
  mixer: THREE.AnimationMixer; actions: Map<string, THREE.AnimationAction>; current: string;
  /** Cuánto manda la postura del brazo derecho (0: la animación; 1: la copa en alto o la botella hacia delante). */
  raise: number;
}
/** Lo que lleva en la mano, por dónde lo coge y hacia dónde apunta (la copa o el cuello de la botella). */
export interface PodiumHold { what: NonNullable<PodiumBeat['holds']>; at: THREE.Vector3; axis: THREE.Vector3 }

/**
 * Desde el hombro derecho, dónde se coge (m) y hacia dónde va, en el sitio del piloto: x a su izquierda, y arriba, z al
 * frente. La botella, de lado para que se lea desde la cámara: el 1.º al público; el 2.º y el 3.º, hacia el ganador.
 */
const HOLD = {
  trofeo: { at: [-0.2, 0.2, 0.36], axis: [-0.12, 1, -0.2], elbow: [-0.6, -1, 0.1], r: 0.0125 },
  botella: [
    { at: [0.02, -0.2, 0.4], axis: [-0.15, 0.8, 0.58], elbow: [-0.5, -1, 0], r: 0.047 },
    { at: [0.08, -0.16, 0.4], axis: [0.6, 0.75, 0.25], elbow: [-0.5, -1, 0], r: 0.047 },
    { at: [-0.1, -0.16, 0.38], axis: [-0.6, 0.75, 0.25], elbow: [-0.5, -1, 0], r: 0.047 },
  ],
};

export function createPodiumDriver(driver: GLTF, place: PodiumPlace): PodiumDriver {
  const root = cloneSkinned(driver.scene), mixer = new THREE.AnimationMixer(root);
  const bone = (n: string) => root.getObjectByName('Bip01_' + n.replace(/ /g, '_')) ?? root.getObjectByName('Bip01 ' + n) ?? root;
  return { root, source: driver.scene, place, bone, L: createArm(root, bone, 'L'), R: createArm(root, bone, 'R'), mixer, actions: new Map(driver.animations.map(c => [c.name, mixer.clipAction(c)] as const)), current: '', raise: 0 };
}

function play(d: PodiumDriver, name: string, fade: number): void {
  if (d.current === name) return;
  const next = d.actions.get(name); if (!next) return;
  const prev = d.current ? d.actions.get(d.current) : null;
  next.reset().setEffectiveWeight(1).play();
  if (prev) prev.crossFadeTo(next, fade, false);
  d.current = name;
}

/** Pone a un piloto como toca en `time` y dice qué lleva en la mano (null: nada). */
export function posePodiumDriver(d: PodiumDriver, time: number, dt: number, still: boolean): PodiumHold | null {
  const beat = podiumBeat(d.place, time, still);
  play(d, beat.clip, still ? 0 : 0.35);
  if (still) { d.mixer.setTime(0.6); d.raise = 1; } // la foto fija: cada uno con su trofeo en alto
  else { d.mixer.update(dt); d.raise = beat.holds ? Math.min(1, d.raise + dt / 0.45) : Math.max(0, d.raise - dt / 0.3); }
  d.root.updateMatrixWorld(true);
  if (!beat.holds) { d.R.listo = false; return null; }
  const h = beat.holds === 'botella' ? HOLD.botella[d.place - 1] : HOLD.trofeo, e = d.raise * d.raise * (3 - 2 * d.raise);
  const local = (v: number[]) => new THREE.Vector3(v[0], v[1], v[2]).applyQuaternion(d.root.quaternion);
  // La botella se agita un poco mientras rocía.
  const shake = beat.holds === 'botella' && !still ? Math.sin(time * 18 + d.place) * 0.02 : 0;
  const at = posOf(d.R.sup).add(local(h.at)).add(new THREE.Vector3(0, shake, 0)), axis = local(h.axis).normalize();
  grab(d.R, at, axis, h.r, local(h.elbow).normalize(), e, d.R.listo);
  return { what: beat.holds, at, axis };
}
