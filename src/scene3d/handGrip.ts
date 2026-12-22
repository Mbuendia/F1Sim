/**
 * [AV5] Brazo, muñeca y agarre con los límites de una mano de verdad. El palo no manda sobre la muñeca: se busca la postura
 * del brazo (el codo y el giro de la mano alrededor del palo) en la que la muñeca queda casi recta y el antebrazo gira lo
 * justo. Límites: una muñeca se mueve normalmente ~70–80° en flexión y extensión, ~20° hacia el pulgar y ~35° hacia el
 * meñique; agarrando con fuerza trabaja con 20–35° de extensión y 10–15° hacia el meñique, y el mango cruza la palma en
 * oblicuo. Lo usan el muro (wallLayer.ts) y el podio (podiumPose.ts).
 */
import * as THREE from 'three';

export type Side = 'L' | 'R';
/** Límites del agarre (grados), por dentro del movimiento normal de una persona. */
export const GRIP_LIMITS = { extension: 45, flexion: 30, cubital: 30, radial: 15, giro: 80 } as const;
const OBLIQUE = 17 * Math.PI / 180, G = 180 / Math.PI, V = () => new THREE.Vector3();

export interface Arm {
  lado: Side; signo: 1 | -1; sup: THREE.Object3D; ante: THREE.Object3D; mano: THREE.Object3D; dedos: THREE.Object3D[][]; abierta: THREE.Quaternion[][];
  L1: number; L2: number; rSup: THREE.Quaternion; rAnte: THREE.Quaternion; rMano: THREE.Quaternion; nudillo: number; phi: number; psi: number; listo: boolean; falta: number;
}
export const at = (o: THREE.Object3D) => V().setFromMatrixPosition(o.matrixWorld);
const rotDe = (m: THREE.Matrix4) => { const q = new THREE.Quaternion(); m.decompose(V(), q, V()); return q; };
export const worldTurn = (o: THREE.Object3D) => rotDe(o.matrixWorld);
const base = (a: THREE.Vector3, b: THREE.Vector3) => new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(a, b, V().crossVectors(a, b)));
const sin = (v: THREE.Vector3, eje: THREE.Vector3) => v.addScaledVector(eje, -v.dot(eje)).normalize();
/** Pone un giro del mundo a un hueso (con peso) y actualiza lo que cuelga de él. */
export function setWorldTurn(h: THREE.Object3D, q: THREE.Quaternion, w = 1) {
  const local = worldTurn(h.parent!).invert().multiply(q); if (w >= 1) h.quaternion.copy(local); else h.quaternion.slerp(local, w);
  h.updateMatrixWorld(true);
}
export const turnBone = (h: THREE.Object3D, eje: THREE.Vector3, a: number) => setWorldTurn(h, new THREE.Quaternion().setFromAxisAngle(eje, a).multiply(worldTurn(h)));

export function createArm(root: THREE.Object3D, hueso: (n: string) => THREE.Object3D, lado: Side): Arm {
  root.updateMatrixWorld(true);
  const sup = hueso(lado + ' UpperArm'), ante = hueso(lado + ' Forearm'), mano = hueso(lado + ' Hand'), signo = lado === 'R' ? 1 : -1;
  const dedos = [0, 1, 2, 3, 4].map(k => ['', '1', '2'].map(j => hueso(`${lado} Finger${k}${j}`)));
  // La postura de reposo sale de la malla (brazo estirado, palma abajo), no de la animación.
  let sk: THREE.Skeleton | null = null; root.traverse(x => { const m = x as THREE.SkinnedMesh; if (m.isSkinnedMesh && m.skeleton.bones.includes(mano as THREE.Bone)) sk ??= m.skeleton; });
  const reposo = (b: THREE.Object3D) => { const i = sk!.bones.indexOf(b as THREE.Bone); return i < 0 ? b.matrixWorld.clone() : sk!.boneInverses[i].clone().invert(); };
  const p = (b: THREE.Object3D) => V().setFromMatrixPosition(reposo(b)), q = (b: THREE.Object3D) => rotDe(reposo(b));
  const A = p(ante).sub(p(sup)).normalize(), a = p(mano).sub(p(ante)).normalize(), f = p(dedos[2][0]).sub(p(mano)).normalize(), s = sin(p(dedos[4][0]).sub(p(dedos[1][0])), f), t = s.clone().negate();
  const escala = V().setFromMatrixScale(mano.matrixWorld).x / V().setFromMatrixScale(reposo(mano)).x;
  return { lado, signo, sup, ante, mano, dedos, abierta: dedos.map(c => c.map(b => b.quaternion.clone())), L1: p(ante).distanceTo(p(sup)) * escala, L2: p(mano).distanceTo(p(ante)) * escala,
    rSup: q(sup).invert().multiply(base(A, sin(t.clone(), A))).invert(), rAnte: q(ante).invert().multiply(base(a, sin(t.clone(), a))).invert(), rMano: q(mano).invert().multiply(base(f, s)).invert(),
    nudillo: p(dedos[2][0]).distanceTo(p(mano)) * escala, phi: 0, psi: 0, listo: false, falta: 0 };
}
/** Ángulos de la muñeca tal como se ven (grados): flexión (− = extensión), hacia el meñique (− = hacia el pulgar), total y giro del antebrazo. */
export function wristAngles(b: Arm) {
  const a = at(b.mano).sub(at(b.ante)).normalize(), f = at(b.dedos[2][0]).sub(at(b.mano)).normalize(), s = sin(at(b.dedos[4][0]).sub(at(b.dedos[1][0])), f), n = V().crossVectors(f, s).multiplyScalar(b.signo);
  const hom = at(b.sup).sub(at(b.ante)), codo = Math.acos(Math.max(-1, Math.min(1, -hom.clone().normalize().dot(a)))) * G, pulgar = sin(s.clone().negate(), a), dobla = sin(hom, a);
  return { flexion: Math.atan2(-a.dot(n), a.dot(f)) * G, cubital: Math.atan2(-a.dot(s), a.dot(f)) * G, total: Math.acos(Math.max(-1, Math.min(1, a.dot(f)))) * G, giro: codo < 12 ? 0 : Math.atan2(V().crossVectors(dobla, pulgar).dot(a), dobla.dot(pulgar)) * G, codo };
}

interface Pose { coste: number; E: THREE.Vector3; W: THREE.Vector3; f: THREE.Vector3; s: THREE.Vector3; a: THREE.Vector3; giro: number }
export function tryPose(b: Arm, S: THREE.Vector3, C: THREE.Vector3, d: THREE.Vector3, r: number, e0: THREE.Vector3, e1: THREE.Vector3, codo: THREE.Vector3, phi: number, psi: number): Pose {
  // La mano alrededor del palo: la palma mira al palo (n) y el palo cruza la palma en oblicuo, del índice al talón de la mano.
  const n = e0.clone().multiplyScalar(Math.cos(phi)).addScaledVector(e1, Math.sin(phi)), g = V().crossVectors(n, d).multiplyScalar(b.signo);
  const f = d.clone().multiplyScalar(Math.sin(OBLIQUE)).addScaledVector(g, Math.cos(OBLIQUE)), s = d.clone().multiplyScalar(-Math.cos(OBLIQUE)).addScaledVector(g, Math.sin(OBLIQUE));
  const W = C.clone().addScaledVector(f, -(b.nudillo - 0.008)).addScaledVector(n, -(0.014 + r));
  const u = W.clone().sub(S), D0 = u.length(), D = Math.max(Math.abs(b.L1 - b.L2) + 0.03, Math.min((b.L1 + b.L2) * 0.985, D0)); u.divideScalar(D0 || 1);
  const cA = (b.L1 * b.L1 + D * D - b.L2 * b.L2) / (2 * b.L1 * D), h = b.L1 * Math.sqrt(Math.max(0, 1 - cA * cA)), p0 = sin(codo.clone(), u), p1 = V().crossVectors(u, p0);
  const E = S.clone().addScaledVector(u, b.L1 * cA).addScaledVector(p0, h * Math.cos(psi)).addScaledVector(p1, h * Math.sin(psi));
  const a = W.clone().sub(E).normalize(), flex = Math.atan2(-a.dot(n), a.dot(f)) * G, cub = Math.atan2(-a.dot(s), a.dot(f)) * G;
  const dobla = sin(S.clone().sub(E), a), pulgar = sin(s.clone().negate(), a), giro = Math.atan2(V().crossVectors(dobla, pulgar).dot(a), dobla.dot(pulgar)) * G;
  const pasa = (x: number) => x > 0 ? (x / 6) ** 2 * 6 : 0;
  const coste = ((flex + 12) / 22) ** 2 + ((cub - 6) / 13) ** 2 + (giro / 55) ** 2 + (psi / 1.1) ** 2 * 0.8 + pasa(-flex - GRIP_LIMITS.extension + 6) + pasa(flex - GRIP_LIMITS.flexion + 6) + pasa(cub - GRIP_LIMITS.cubital + 5) + pasa(-cub - GRIP_LIMITS.radial + 4) + pasa((Math.abs(giro) - GRIP_LIMITS.giro + 12) / 2) + (Math.abs(D0 - D) * 60) ** 2 + (a.dot(f) < 0 ? 200 : 0);
  return { coste, E, W, f, s, a, giro };
}
function placeArm(b: Arm, S: THREE.Vector3, p: Pose, w: number) {
  const A = p.E.clone().sub(S).normalize(), B = sin(p.W.clone().sub(p.E), A), bA = sin(S.clone().sub(p.E), p.a);
  setWorldTurn(b.sup, base(A, B).multiply(b.rSup), w);
  // El antebrazo se lleva algo más de la mitad del giro; el resto, la muñeca, como el radio alrededor del cúbito.
  setWorldTurn(b.ante, base(p.a, bA.applyAxisAngle(p.a, p.giro / G * 0.55)).multiply(b.rAnte), w);
  setWorldTurn(b.mano, base(p.f, p.s).multiply(b.rMano), w);
}
/** Agarra un palo de radio `r` por el punto `C`, con `d` hacia el lado del pulgar; `codo`: hacia dónde cae el codo. */
export function grab(b: Arm, C: THREE.Vector3, d: THREE.Vector3, r: number, codo: THREE.Vector3, w = 1, seguido = true): number {
  const S = at(b.sup), e0 = sin(Math.abs(d.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0), d), e1 = V().crossVectors(d, e0), f = (phi: number, psi: number) => tryPose(b, S, C, d, r, e0, e1, codo, phi, psi);
  let mejor: Pose | null = null;
  if (!b.listo || !seguido) for (let i = 0; i < 24; i++) for (let j = -4; j <= 4; j++) { const x = f(i * Math.PI / 12, j * 0.32); if (!mejor || x.coste < mejor.coste) { mejor = x; b.phi = i * Math.PI / 12; b.psi = j * 0.32; } }
  mejor ??= f(b.phi, b.psi); b.listo = true;
  for (let paso = 0.09; paso > 0.002; paso *= 0.5) for (let k = 0, sigue = true; sigue && k < 6; k++) {
    sigue = false;
    for (const [x, y] of [[paso, 0], [-paso, 0], [0, paso], [0, -paso]]) { const c = f(b.phi + x, Math.max(-1.5, Math.min(1.5, b.psi + y))); if (c.coste < mejor.coste - 1e-6) { mejor = c; b.phi += x; b.psi = Math.max(-1.5, Math.min(1.5, b.psi + y)); sigue = true; } }
  }
  placeArm(b, S, mejor, w); if (w > 0.35) closeHand(b, d, r);
  const D = mejor.W.distanceTo(S), M = (b.L1 + b.L2) * 0.985; b.falta = Math.max(0, D - M); return mejor.coste;
}
/** Lleva la muñeca a un punto con la mano recta (sin agarrar nada). `giro`: del antebrazo, en grados (0 = pulgar hacia el hombro). */
export function reach(b: Arm, W: THREE.Vector3, codo: THREE.Vector3, giro: number, w = 1, flexion = -8) {
  const S = at(b.sup), u = W.clone().sub(S), D = Math.max(Math.abs(b.L1 - b.L2) + 0.03, Math.min((b.L1 + b.L2) * 0.97, u.length())); u.normalize();
  const cA = (b.L1 * b.L1 + D * D - b.L2 * b.L2) / (2 * b.L1 * D), E = S.clone().addScaledVector(u, b.L1 * cA).addScaledVector(sin(codo.clone(), u), b.L1 * Math.sqrt(Math.max(0, 1 - cA * cA))), M = S.clone().addScaledVector(u, D);
  const a = M.clone().sub(E).normalize(), t = sin(S.clone().sub(E), a).applyAxisAngle(a, giro / G), s = t.negate(), f = a.clone().applyAxisAngle(s, -flexion / G * b.signo);
  placeArm(b, S, { coste: 0, E, W: M, f, s, a, giro }, w);
}
/** Cierra los dedos alrededor del palo, cada uno por donde le toca, y el pulgar por encima. */
function closeHand(b: Arm, d: THREE.Vector3, r: number) {
  b.dedos.forEach((c, i) => c.forEach((h, j) => h.quaternion.copy(b.abierta[i][j]))); b.mano.updateMatrixWorld(true);
  const f = at(b.dedos[2][0]).sub(at(b.mano)).normalize(), s = sin(at(b.dedos[4][0]).sub(at(b.dedos[1][0])), f), n = V().crossVectors(f, s).multiplyScalar(b.signo), medio = at(b.dedos[2][0]);
  const C = medio.clone().addScaledVector(f, -0.008).addScaledVector(n, 0.014 + r), R = r + 0.009, tan = Math.tan(OBLIQUE);
  const cuerda = (l: number) => 2 * Math.asin(Math.min(1, l / (2 * R))), norma = (x: number) => Math.atan2(Math.sin(x), Math.cos(x)), rueda = (q: number[], x: number) => [q[0] * Math.cos(x) - q[1] * Math.sin(x), q[0] * Math.sin(x) + q[1] * Math.cos(x)];
  const apunta = (h: THREE.Object3D, hijo: THREE.Object3D, dir: THREE.Vector3) => setWorldTurn(h, new THREE.Quaternion().setFromUnitVectors(at(hijo).sub(at(h)).normalize(), dir).multiply(worldTurn(h)));
  for (let i = 1; i <= 4; i++) {
    const [b0, b1, b2] = b.dedos[i], L1 = at(b1).distanceTo(at(b0)), L2 = at(b2).distanceTo(at(b1)), lado = at(b0).sub(medio).dot(s), c = C.clone().addScaledVector(f, -tan * lado);
    const plano = (v0: THREE.Vector3) => { const v = v0.sub(c); return [v.dot(f), v.dot(n)]; }, dir = (x: number[], y: number[]) => f.clone().multiplyScalar(y[0] - x[0]).addScaledVector(n, y[1] - x[1]).normalize();
    const k = plano(at(b0)), A = 2 * L1 * k[0], B = 2 * L1 * k[1], K = R * R - k[0] * k[0] - k[1] * k[1] - L1 * L1, M = Math.hypot(A, B); if (M < 1e-9) continue;
    const x = Math.max(-1, Math.min(1, K / M)), fi = Math.atan2(B, A), dl = Math.acos(x), th = [norma(fi + dl), norma(fi - dl)].filter(v => v > -0.2).sort((p, q) => p - q)[0]; if (th === undefined) continue;
    const j1 = [k[0] + L1 * Math.cos(th), k[1] + L1 * Math.sin(th)], j2 = rueda(j1, cuerda(L2)), j3 = rueda(j2, cuerda(L2 * 0.8)), d2 = dir(j1, j2), d3 = dir(j2, j3);
    apunta(b0, b1, dir(k, j1)); apunta(b1, b2, d2); b2.quaternion.copy(b.abierta[i][2]); b2.updateMatrixWorld(true);
    turnBone(b2, s, Math.atan2(V().crossVectors(d2, d3).dot(s), d2.dot(d3)));
  }
  const t = b.dedos[0];
  apunta(t[0], t[1], f.clone().multiplyScalar(0.55).addScaledVector(n, 0.8).addScaledVector(s, -0.1).normalize());
  apunta(t[1], t[2], s.clone().multiplyScalar(0.75).addScaledVector(n, 0.2).addScaledVector(f, 0.35).normalize());
}
/** La mano cerrada en puño: los dedos doblados y el pulgar cruzado por delante. Devuelve el giro de cada hueso. */
export function fist(b: Arm): { b: THREE.Object3D; q: THREE.Quaternion }[] {
  const antes = b.dedos.flat().map(h => ({ h, q: h.quaternion.clone() }));
  const f = at(b.dedos[2][0]).sub(at(b.mano)).normalize(), s = sin(at(b.dedos[4][0]).sub(at(b.dedos[1][0])), f), n = V().crossVectors(f, s).multiplyScalar(b.signo);
  const hacia = (h: THREE.Object3D, hijo: THREE.Object3D, d: THREE.Vector3) => setWorldTurn(h, new THREE.Quaternion().setFromUnitVectors(at(hijo).sub(at(h)).normalize(), d.normalize()).multiply(worldTurn(h)));
  for (let k = 1; k <= 4; k++) [1.3, 1.6, 1.0].forEach((a, j) => turnBone(b.dedos[k][j], s, -a * b.signo));
  const t = b.dedos[0]; hacia(t[0], t[1], f.clone().multiplyScalar(0.6).addScaledVector(n, 0.75).addScaledVector(s, 0.1)); hacia(t[1], t[2], s.clone().multiplyScalar(0.85).addScaledVector(n, 0.3).addScaledVector(f, -0.1)); turnBone(t[2], n, 0.35);
  const r = b.dedos.flat().map(h => ({ b: h, q: h.quaternion.clone() })); antes.forEach(x => x.h.quaternion.copy(x.q)); b.mano.updateMatrixWorld(true); return r;
}
