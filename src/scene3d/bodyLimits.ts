/**
 * [AV5] Las articulaciones de una persona, en grados, y hasta dónde llegan en un adulto. Sirve para comprobar que nadie
 * hace un gesto imposible: cada articulación se mide respecto a la de la que cuelga, con la persona de pie como cero.
 * Lo usan las pruebas (tests/modules/muro-av5.mjs) con los mecánicos, el comisario y los pilotos del podio.
 */
import * as THREE from 'three';
import { at, worldTurn, wristAngles, type Arm } from './handGrip';

/** [mínimo, máximo] en grados: los límites activos habituales en las tablas clínicas, sin forzar. */
export const BODY_LIMITS = {
  'tronco, doblado': [-30, 80], 'tronco, girado': [-45, 45], 'tronco, de lado': [-35, 35],
  'cuello, doblado': [-60, 55], 'cuello, girado': [-80, 80], 'cuello, de lado': [-45, 45],
  'cadera, doblada': [-20, 120], 'cadera, abierta': [-30, 45], 'rodilla': [-5, 140],
  'hombro, atrás': [-180, 50], 'hombro, cruzado': [-180, 45], 'codo': [-5, 150],
  'antebrazo, girado': [-90, 90], 'muñeca, doblada': [-67, 74], 'muñeca, de lado': [-29, 39],
} as const satisfies Record<string, readonly [number, number]>;
export type Joint = keyof typeof BODY_LIMITS;
export type BodyReading = Record<Joint, [number, number]>;
const DEG = 180 / Math.PI, clamp = (x: number) => Math.max(-1, Math.min(1, x));

/** Lo que hace falta de una persona para medirla. `source`: su modelo sin animar, que da el cero. */
export interface Measurable { root: THREE.Object3D; bone(name: string): THREE.Object3D; L: Arm; R: Arm; source?: THREE.Object3D }

const boneOf = (root: THREE.Object3D, name: string) => root.getObjectByName('Bip01_' + name.replace(/ /g, '_')) ?? root.getObjectByName('Bip01 ' + name) ?? root;

/** El medidor de una persona: cada llamada da, por articulación, lo menos y lo más que se dobla (izquierda y derecha juntas). */
export function bodyGauge(person: Measurable, rest: THREE.Object3D | null = null): () => BodyReading {
  const still = rest ?? person.source ?? person.root;
  still.updateMatrixWorld(true);
  const zero = new Map(['Pelvis', 'Spine2', 'Head'].map(n => [n, worldTurn(still).invert().multiply(worldTurn(boneOf(still, n))).invert()] as const));
  const now = (n: string) => worldTurn(person.bone(n)).multiply(zero.get(n)!);
  const angles = (from: string, to: string) => { const e = new THREE.Euler().setFromQuaternion(now(from).invert().multiply(now(to)), 'YXZ'); return [e.x * DEG, e.y * DEG, e.z * DEG]; };
  return () => {
    person.root.updateMatrixWorld(true);
    const r = {} as BodyReading, put = (k: Joint, v: number) => { const a = r[k] ??= [v, v]; a[0] = Math.min(a[0], v); a[1] = Math.max(a[1], v); };
    const trunk = angles('Pelvis', 'Spine2'), neck = angles('Spine2', 'Head');
    put('tronco, doblado', trunk[0]); put('tronco, girado', trunk[1]); put('tronco, de lado', trunk[2]);
    put('cuello, doblado', neck[0]); put('cuello, girado', neck[1]); put('cuello, de lado', neck[2]);
    const toPelvis = now('Pelvis').invert(), toChest = now('Spine2').invert();
    for (const l of ['L', 'R'] as const) {
      const s = l === 'L' ? 1 : -1, hip = at(person.bone(l + ' Thigh')), knee = at(person.bone(l + ' Calf')), foot = at(person.bone(l + ' Foot'));
      const thigh = knee.clone().sub(hip).normalize().applyQuaternion(toPelvis), calf = foot.sub(knee).normalize().applyQuaternion(toPelvis);
      put('cadera, doblada', Math.atan2(thigh.z, -thigh.y) * DEG); put('cadera, abierta', Math.asin(clamp(thigh.x * s)) * DEG); put('rodilla', thigh.angleTo(calf) * DEG);
      const arm = person[l], upper = at(arm.ante).sub(at(arm.sup)).normalize().applyQuaternion(toChest), wrist = wristAngles(arm);
      // Detrás del plano del pecho, y cruzado por delante hacia el otro lado.
      put('hombro, atrás', Math.asin(clamp(-upper.z)) * DEG); put('hombro, cruzado', Math.asin(clamp(-upper.x * s)) * DEG);
      put('codo', wrist.codo); put('antebrazo, girado', wrist.giro); put('muñeca, doblada', wrist.flexion); put('muñeca, de lado', wrist.cubital);
    }
    return r;
  };
}

/** Las articulaciones que se pasan de su límite (con un grado de margen por el redondeo). */
export const overLimits = (r: BodyReading): Joint[] => (Object.keys(BODY_LIMITS) as Joint[]).filter(k => r[k] && (r[k][0] < BODY_LIMITS[k][0] - 1 || r[k][1] > BODY_LIMITS[k][1] + 1));
