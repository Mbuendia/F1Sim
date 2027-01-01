/**
 * [DC1] La grúa del kit (models/kit/grua.glb, una sola malla) partida en lo que se mueve: chasis, torreta, pluma telescópica y pistón.
 * Se mueven sus vértices, así cada grúa sigue siendo una sola llamada de dibujo. Aparte van el cable, el gancho y las eslingas.
 */
import * as THREE from 'three';
import { boomFor, CRANE, HANG_M, type CranePose } from './cranePlan';

/** El chasis del modelo está girado, y el centro de la torreta no está en el origen. */
const AXIS = -50.5 * Math.PI / 180, TURRET = { along: 0.1, across: -2.35 };
/** Pluma en el modelo: inclinación, y el punto del pistón (a lo largo y por debajo de ella). */
const PITCH = Math.atan2(30.25, 12.4), FOLDED = 0.16, TIP_IN = 0.6, RAM_FOOT = { b: 0.3, y: 2 };
type Part = 0 | 1 | 2 | 3; // chasis, torreta, pluma, pistón

export interface CraneMesh {
  group: THREE.Group;
  /** Coloca la pluma: hacia dónde (ángulo del mundo), a qué distancia tiene el gancho y, si lleva coche, su techo. */
  set(pose: CranePose, at: { x: number; y: number; z: number; heading: number }, aim: { angle: number; reach: number; rise: number }, car: { x: number; y: number; z: number; angle: number } | null): void;
  dispose(): void;
}
/** Las partes de la malla, por trozos unidos: los de arriba giran con la torreta. */
function partsOf(g: THREE.BufferGeometry, P: Float32Array): Uint8Array {
  const n = P.length / 3, index = g.getIndex()!, ids = new Map<string, number>(), id = new Int32Array(n), up: number[] = [];
  for (let i = 0; i < n; i++) { const k = `${Math.round(P[i * 3] * 200)},${Math.round(P[i * 3 + 1] * 200)},${Math.round(P[i * 3 + 2] * 200)}`; let v = ids.get(k); if (v === undefined) { v = up.length; ids.set(k, v); up.push(v); } id[i] = v; }
  const find = (a: number): number => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; };
  for (let i = 0; i < index.count; i += 3) { const a = find(id[index.getX(i)]); up[find(id[index.getX(i + 1)])] = a; up[find(id[index.getX(i + 2)])] = find(a); }
  const box = new Map<number, [number, number, number, number, number]>(); // alto mín., alto máx., largo mín., largo máx., ancho del brazo
  for (let i = 0; i < n; i++) { const r = find(id[i]), [x, y, z] = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], b = box.get(r) ?? box.set(r, [9e9, -9e9, 9e9, -9e9, 0]).get(r)!; b[0] = Math.min(b[0], y); b[1] = Math.max(b[1], y); b[2] = Math.min(b[2], x); b[3] = Math.max(b[3], x); b[4] = Math.max(b[4], Math.abs(z)); }
  const kind = (b: [number, number, number, number, number]): Part => (b[0] < 1.7 || b[2] < -1 || b[3] > 1.5 ? 0 : b[1] > 9.5 ? 2 : b[1] > 5 ? 3 : 1);
  return Uint8Array.from({ length: n }, (_, i) => kind(box.get(find(id[i]))!));
}

export interface CraneShape { index: THREE.BufferAttribute; uv: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined; P: Float32Array; N: Float32Array; part: Uint8Array; material: THREE.Material }
/** Se prepara una vez: los vértices en los ejes del chasis (morro hacia +X) o en los de la torreta (pluma hacia +X). */
export function craneShape(source: THREE.Mesh): CraneShape {
  source.updateWorldMatrix(true, false);
  const g = source.geometry, p = g.getAttribute('position'), nn = g.getAttribute('normal'), n = p.count, P = new Float32Array(n * 3), N = new Float32Array(n * 3), v = new THREE.Vector3(), m3 = new THREE.Matrix3().getNormalMatrix(source.matrixWorld);
  // Medio giro más el del modelo: la cabina queda hacia +X y el giro de la torreta, en el origen.
  const c = Math.cos(AXIS), s = Math.sin(AXIS), turn = (x: number, z: number, move: 0 | 1) => [-(x * c + z * s - TURRET.along * move), -(-x * s + z * c - TURRET.across * move)] as const;
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(source.matrixWorld); let [a, b] = turn(v.x, v.z, 1); P.set([a, v.y, b], i * 3);
    v.fromBufferAttribute(nn, i).applyMatrix3(m3).normalize(); [a, b] = turn(v.x, v.z, 0); N.set([a, v.y, b], i * 3);
  }
  const part = partsOf(g, P);
  // La torreta, en sus ejes: la pluma del modelo sale hacia -Z.
  for (let i = 0; i < n; i++) if (part[i]) for (const A of [P, N]) { const x = A[i * 3], z = A[i * 3 + 2]; A[i * 3] = -z; A[i * 3 + 2] = x; }
  return { index: g.getIndex()!, uv: g.getAttribute('uv') as CraneShape['uv'], P, N, part, material: source.material as THREE.Material };
}

const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export function createCrane(shape: CraneShape, shadows: boolean): CraneMesh {
  const { P, N, part } = shape, n = part.length, g = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(P.slice(), 3), nor = new THREE.BufferAttribute(N.slice(), 3);
  pos.setUsage(THREE.DynamicDrawUsage); nor.setUsage(THREE.DynamicDrawUsage); g.setIndex(shape.index); g.setAttribute('position', pos); g.setAttribute('normal', nor); if (shape.uv) g.setAttribute('uv', shape.uv);
  const body = new THREE.Mesh(g, shape.material); body.castShadow = shadows; body.receiveShadow = true; body.frustumCulled = false; body.name = 'grua-recogida';
  const rig = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.6, metalness: 0.4 }), 7); rig.frustumCulled = false; rig.name = 'grua-gancho';
  const group = new THREE.Group(); group.add(body, rig); group.visible = false;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), size = new THREE.Vector3(), none = new THREE.Matrix4().makeScale(0, 0, 0);
  /** Un palo recto entre dos puntos. */
  const rod = (i: number, from: THREE.Vector3, to: THREE.Vector3, w: number) => { d.subVectors(to, from); const l = Math.max(0.01, d.length()); q.setFromUnitVectors(up, d.divideScalar(l)); rig.setMatrixAt(i, m.compose(size.addVectors(from, to).multiplyScalar(0.5).clone(), q, new THREE.Vector3(w, l, w))); };

  return {
    group,
    set(pose, at, aim, car) {
      const want = boomFor(aim.reach, aim.rise), pitch = mix(FOLDED, want.pitch, pose.raise), length = mix(CRANE.short, want.length, pose.extend), k = length / CRANE.long;
      // Recogida, la pluma va sobre la cabina; desplegada, hacia el gancho, por el lado corto.
      const yaw = Math.atan2(Math.sin(aim.angle - at.heading), Math.cos(aim.angle - at.heading)) * pose.turn, cy = Math.cos(yaw), sy = Math.sin(yaw);
      const bend = pitch - PITCH, cb = Math.cos(bend), sb = Math.sin(bend), cp = Math.cos(PITCH), sp = Math.sin(PITCH), fx = -CRANE.footBack, fy = CRANE.footUp;
      /** Un punto de la pluma del modelo, extendida y levantada lo que toca. */
      const boom = (x: number, y: number): [number, number] => { const u = x - fx, w = y - fy, s = (u * cp + w * sp) * k, o = -u * sp + w * cp, c1 = Math.cos(pitch), s1 = Math.sin(pitch); return [fx + s * c1 - o * s1, fy + s * s1 + o * c1]; };
      const ramTop0: [number, number] = [1.15, 8.7], ramTop = boom(...ramTop0), l0 = Math.hypot(ramTop0[0] - RAM_FOOT.b, ramTop0[1] - RAM_FOOT.y), l1 = Math.hypot(ramTop[0] - RAM_FOOT.b, ramTop[1] - RAM_FOOT.y), r0 = Math.atan2(ramTop0[1] - RAM_FOOT.y, ramTop0[0] - RAM_FOOT.b), r1 = Math.atan2(ramTop[1] - RAM_FOOT.y, ramTop[0] - RAM_FOOT.b);
      const A = pos.array as Float32Array, B = nor.array as Float32Array;
      for (let i = 0; i < n; i++) {
        const kind = part[i]; if (!kind) continue; const j = i * 3; let x = P[j], y = P[j + 1], nx = N[j], ny = N[j + 1]; const z = P[j + 2], nz = N[j + 2];
        if (kind === 2) { [x, y] = boom(x, y); [nx, ny] = [nx * cb - ny * sb, nx * sb + ny * cb]; }
        else if (kind === 3) {
          const u = x - RAM_FOOT.b, w = y - RAM_FOOT.y, s = (u * Math.cos(r0) + w * Math.sin(r0)) * l1 / l0, o = -u * Math.sin(r0) + w * Math.cos(r0), c = Math.cos(r1 - r0), e = Math.sin(r1 - r0);
          x = RAM_FOOT.b + s * Math.cos(r1) - o * Math.sin(r1); y = RAM_FOOT.y + s * Math.sin(r1) + o * Math.cos(r1); [nx, ny] = [nx * c - ny * e, nx * e + ny * c];
        }
        A[j] = x * cy - z * sy; A[j + 1] = y; A[j + 2] = x * sy + z * cy; B[j] = nx * cy - nz * sy; B[j + 1] = ny; B[j + 2] = nx * sy + nz * cy;
      }
      pos.needsUpdate = nor.needsUpdate = true;
      body.position.set(at.x, at.z, at.y); body.rotation.y = -at.heading;

      // El cable baja recto desde la punta; el gancho se queda a `HANG_M` del coche y las eslingas lo cogen por las cuatro esquinas.
      const out = fx + (length - TIP_IN) * Math.cos(pitch), high = at.z + fy + (length - TIP_IN) * Math.sin(pitch), world = at.heading + yaw, tip = a.set(at.x + out * Math.cos(world), high, at.y + out * Math.sin(world)), rest = tip.y - 3;
      const over = car ? new THREE.Vector3(car.x, car.z + HANG_M, car.y) : null, hook = b.set(tip.x, rest, tip.z); if (over) hook.lerp(over, pose.drop);
      rod(0, tip, hook, 0.07); rig.setMatrixAt(1, m.compose(hook.clone(), q.identity(), new THREE.Vector3(0.34, 0.6, 0.34)));
      for (let i = 0; i < 4; i++) {
        if (!car || !pose.hooked) { rig.setMatrixAt(2 + i, none); continue; }
        const u = i < 2 ? 1.5 : -1.3, v = i % 2 ? 0.55 : -0.55, c = Math.cos(car.angle), s = Math.sin(car.angle); rod(2 + i, hook, d.clone().set(car.x + u * c - v * s, car.z + 0.55, car.y + u * s + v * c), 0.045);
      }
      rig.setMatrixAt(6, none); rig.instanceMatrix.needsUpdate = true;
    },
    dispose() { group.removeFromParent(); g.dispose(); rig.geometry.dispose(); (rig.material as THREE.Material).dispose(); rig.dispose(); },
  };
}
