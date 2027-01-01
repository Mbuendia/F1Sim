/**
 * [DC1] La grúa que retira los coches parados. Mira cuánto llevan parados (el reloj de la recogida es el del motor, Recovery.ts, y es
 * el que da la pista por limpia) y dibuja la maniobra. La monta la capa del muro (wallLayer.ts) con los choques: el coche se recoge de
 * donde ha quedado de verdad. Donde una grúa no cabe (dentro de un túnel), el coche se retira sin ella.
 */
import * as THREE from 'three';
import type { TrackDefinition } from '../data/barcelonaTrack';
import { modelUrl } from '../renderer/carModel3d';
import { loadModel } from '../renderer/modelScene';
import { RECOVERY_SEC, recoverySec } from '../simulation/Recovery';
import type { CarState } from '../types/f1';
import { getPitLaneGeometry } from '../utils/pitLaneGeometry';
import type { WreckPose } from './crashLayer';
import type { CrashSites, Wall } from './crashSite';
import { craneShape, createCrane, type CraneMesh, type CraneShape } from './craneModel';
import { RESCUE_LIFT, cranePose, craneSpotSteps, rescueView, type CraneSpot } from './cranePlan';
import type { CameraView } from './cameras';
import type { RaceScene3D } from './RaceScene3D';
import { roadTunnelFor } from './roadTunnel';

export { RESCUE_LIFT, cranePose, craneSpot, rescueView } from './cranePlan';

/** El plano de la recogida y lo que sube la imagen para dejar libre el cartel de abajo (parte del alto). */
export interface RescueShot { view: CameraView; lift: number }
export interface CraneLayer {
  /** `chased`: el coche al que sigues desde detrás, a bordo o en la tele. Mientras lo recogen, `rescue` es el plano que enseña la maniobra entera. */
  frame(f: { cars: CarState[]; wrecks: ReadonlyMap<number, WreckPose>; timeSec: number; sites: CrashSites | null; chased?: number | null; dt?: number; aspect?: number; eye?: CameraView | null }): { cars: CarState[]; wrecks: ReadonlyMap<number, WreckPose>; rescue?: RescueShot | null };
  /** [DC6] Las esconde mientras se pinta la repetición: entonces aún no habían llegado. */ veil(on: boolean): void;
  dispose(): void;
}
/** Grúas a la vez: si hay más coches parados, los demás se retiran sin ella. */
const MOST = 3, /** Lo que tarda en recoger la pluma y marcharse (s). */ PACK_SEC = 10;
/** Un coche se da por parado cuando se mueve menos que esto (m/s de carrera); pasados `LATE_SEC` segundos, la grúa ya no espera más. */
const STILL = 0.6, /** Y tiene que llevar así este rato: entre el golpe y el rebote se queda quieto un instante. */ STILL_SEC = 0.9, LATE_SEC = 6.5, /** Lo que tarda en llegar por detrás de la barrera (s). */ DRIVE_SEC = 2.5;
interface Job { carId: number; from: number; crane: CraneMesh; plan: Generator<void, CraneSpot | null> | null; spot: CraneSpot | null; side: 1 | -1; tried: boolean; /** Cuándo se vio por última vez y cuándo tuvo sitio (s de la recogida). */ seen: number; calm: number; placed: number; car: { x: number; y: number; z: number; angle: number }; last: { x: number; y: number; z: number; angle: number } | null }
/** Si el camino de `a` a `b` cruza esa barrera. */
const crosses = (a: { x: number; y: number }, b: { x: number; y: number }, w: Wall) => {
  const s = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => Math.sign((qx - px) * (ry - py) - (qy - py) * (rx - px));
  return s(a.x, a.y, b.x, b.y, w.ax, w.ay) !== s(a.x, a.y, b.x, b.y, w.bx, w.by) && s(w.ax, w.ay, w.bx, w.by, a.x, a.y) !== s(w.ax, w.ay, w.bx, w.by, b.x, b.y);
};
/** Lo que tarda la cámara en abrirse desde detrás del coche hasta el plano de la recogida (s reales); desde más lejos, corta. */
const OPEN_SEC = 1.4, CUT_M = 40;
const mix = (a: CameraView['position'], b: CameraView['position'], k: number) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k });
const turnTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

export function mountCranes(o: { scene: RaceScene3D; track: TrackDefinition; circuitId: string; base: string; still: boolean; shadows: boolean; heightAt(x: number, y: number): number }): CraneLayer {
  const { track } = o, n = track.points.length, tunnel = roadTunnelFor(o.circuitId), pool: CraneMesh[] = []; let seen: boolean[] = []; const jobs: Job[] = [];
  let shape: CraneShape | null = null, dead = false, warm = 0, lane: { x: number; y: number }[] | null = null;
  void loadModel(modelUrl(o.base, 'models/kit/grua.glb')).then(gltf => {
    if (dead) return; let mesh: THREE.Mesh | null = null; gltf.scene.updateMatrixWorld(true); gltf.scene.traverse(x => { if ((x as THREE.Mesh).isMesh) mesh ??= x as THREE.Mesh; });
    if (!mesh) return; shape = craneShape(mesh); const first = make(); first.group.visible = true; first.group.position.y = -500; warm = 4; // unos fotogramas bajo tierra: así se compila ya
  }).catch(error => console.warn('Los coches parados se retiran sin grúa', error));
  const make = () => { const c = createCrane(shape!, o.shadows); pool.push(c); o.scene.addPreRace(c.group, true); return c; };
  const rest = (j: Job) => { j.crane.group.visible = false; jobs.splice(jobs.indexOf(j), 1); };

  const begin = (car: CarState, from: number, sites: CrashSites | null) => {
    if (!shape) return;
    const crane = pool.find(c => !jobs.some(j => j.crane === c)) ?? (pool.length < MOST ? make() : null); if (!crane) return;
    const job: Job = { carId: car.id, from, crane, plan: null, spot: null, side: 1, tried: false, seen: -1, calm: 0, placed: 0, car: { x: car.worldX, y: car.worldY, z: 0, angle: car.worldAngle }, last: null }; jobs.push(job);
    crane.group.position.y = 0;
  };
  /** A qué altura de la vuelta y a qué lado ha quedado de verdad: tras un choque, a decenas de metros de donde lo lleva el motor. */
  const where = (car: CarState): { t: number; side: 1 | -1 } => {
    const k = Math.round((((car.trackT % 1) + 1) % 1) * n), far = Math.ceil(200 / ((track.lapLengthMeters || n) / n)); let best = k, least = Infinity;
    for (let i = k - far; i <= k + far; i++) { const p = track.points[((i % n) + n) % n], d = (p.x - car.worldX) ** 2 + (p.y - car.worldY) ** 2; if (d < least) { least = d; best = ((i % n) + n) % n; } }
    const p = track.points[best]; return { t: best / n, side: -(car.worldX - p.x) * Math.sin(p.angle) + (car.worldY - p.y) * Math.cos(p.angle) >= 0 ? 1 : -1 };
  };
  /** Busca su sitio: ni en el pit lane, ni en el agua, ni dentro de nada pintado. */
  const look = (job: Job, car: CarState, sites: CrashSites | null) => {
    const { t, side } = where(car); job.side = job.tried ? -side as 1 | -1 : side;
    if (tunnel?.inside(car.worldX, car.worldY)) { job.plan = null; job.tried = true; return; }
    const site = sites?.at(t) ?? null; lane ??= getPitLaneGeometry(track).fastLane; const near = lane.filter(q => Math.hypot(q.x - car.worldX, q.y - car.worldY) < 60);
    const free = (x: number, y: number) => (!site || (site.inside(x, y) === 0 && site.floorAt(x, y) !== 'agua')) && !tunnel?.inside(x, y) && near.every(q => Math.hypot(q.x - x, q.y - y) > 7);
    const walled = site ? (a: { x: number; y: number }, b: { x: number; y: number }) => site.near((a.x + b.x) / 2, (a.y + b.y) / 2, Math.hypot(b.x - a.x, b.y - a.y) / 2 + 1).some(w => crosses(a, b, w)) : undefined;
    job.plan = craneSpotSteps(track, t, job.side, { car: { x: car.worldX, y: car.worldY }, free, walled, height: o.heightAt, top: site ? (x, y) => site.topAt(x, y) : undefined, splits: site ? (p, front, back, wide) => site.splits(p, front, back, wide) : undefined });
  };

  // --- El plano de la recogida, si sigues a ese coche ---
  let shot: { job: Job; at: { x: number; y: number }; from: CameraView; to: CameraView | null; k: number; /** Al reencuadrar, la imagen ya estaba subida. */ up: boolean } | null = null;
  const watch = (f: Parameters<CraneLayer['frame']>[0]): RescueShot | null => {
    const job = jobs.find(j => j.carId === f.chased && j.spot), car = job && f.cars.find(c => c.id === job.carId);
    if (!job?.spot || !car?.isRetiredVisible || !f.eye) { shot = null; return null; }
    // Se encuadra al tener sitio la grúa y otra vez si el coche aún se ha movido.
    if (shot?.job !== job || Math.hypot(job.car.x - shot.at.x, job.car.y - shot.at.y) > 1) {
      const { spot } = job, site = f.sites?.at(where(car).t) ?? null;
      shot = { job, at: { x: job.car.x, y: job.car.y }, from: f.eye, k: 0, up: shot?.job === job && shot.k > 0.5, to: rescueView(job.car, { x: spot.x, y: spot.y, z: o.heightAt(spot.x, spot.y) }, { aspect: f.aspect ?? 16 / 9, ground: o.heightAt, top: site ? (x, y) => site.topAt(x, y) : undefined }) };
    }
    const { from, to } = shot; if (!to) return null;
    shot.k = o.still || Math.hypot(from.position.x - to.position.x, from.position.y - to.position.y) > CUT_M ? 1 : Math.min(1, shot.k + (f.dt ?? 0) / OPEN_SEC); const k = shot.k * shot.k * (3 - 2 * shot.k);
    return { view: { position: mix(from.position, to.position, k), target: mix(from.target, to.target, k), fov: from.fov + (to.fov - from.fov) * k }, lift: RESCUE_LIFT * (shot.up ? 1 : k) };
  };

  return {
    frame(f) {
      if (warm > 0 && --warm === 0 && !jobs.length) pool.forEach(c => { c.group.visible = false; });
      const cars = new Map(f.cars.map(c => [c.id, c]));
      for (const j of [...jobs]) { const c = cars.get(j.carId), sec = f.timeSec - j.from; if (!c || c.status !== 'out' || sec < 0 || sec > RECOVERY_SEC + PACK_SEC) rest(j); }
      for (const c of f.cars) if (c.status === 'out' && c.isRetiredVisible && c.retireTimer > 0 && !c.isInPitLane && !jobs.some(j => j.carId === c.id)) begin(c, f.timeSec - recoverySec(c.retireTimer), f.sites);
      if (!jobs.length) return f;
      const wrecks = new Map(f.wrecks), moved = new Map<number, CarState>();
      for (const j of jobs) {
        const car = cars.get(j.carId)!, sec = f.timeSec - j.from, pose = cranePose(sec, { reduced: o.still });
        // El sitio se busca en trozos, con el coche ya parado; si en su lado no cabe, desde el otro.
        if (!j.plan && !j.spot && !j.tried) {
          const dt = sec - j.seen, moving = j.seen < 0 || dt <= 0 || Math.hypot(car.worldX - j.car.x, car.worldY - j.car.y) / dt > STILL; j.seen = sec;
          j.car = { x: car.worldX, y: car.worldY, z: 0, angle: car.worldAngle };
          j.calm = moving ? 0 : j.calm + dt;
          if (j.calm > STILL_SEC || sec > LATE_SEC) look(j, car, f.sites);
        }
        if (j.plan) { const until = performance.now() + 2; while (j.plan && performance.now() < until) { const r = j.plan.next(); if (r.done) { j.plan = null; j.spot = r.value; j.placed = sec; if (!j.spot && !j.tried) { j.tried = true; look(j, car, f.sites); } } } }
        const { spot, crane } = j; crane.group.visible = spot !== null || warm > 0; if (!spot) continue;
        // Hasta que lo engancha, el coche está donde se haya parado.
        if (!pose.lift && sec < RECOVERY_SEC / 2 || !j.last) j.car = { x: car.worldX, y: car.worldY, z: o.heightAt(car.worldX, car.worldY), angle: car.worldAngle };
        const a0 = Math.atan2(j.car.y - spot.y, j.car.x - spot.x), r0 = Math.hypot(j.car.x - spot.x, j.car.y - spot.y), a1 = Math.atan2(spot.drop.y - spot.y, spot.drop.x - spot.x), r1 = Math.hypot(spot.drop.x - spot.x, spot.drop.y - spot.y), slew = turnTo(a0, a1) * pose.away;
        const reach = r0 + (r1 - r0) * pose.away, x = spot.x + Math.cos(a0 + slew) * reach, y = spot.y + Math.sin(a0 + slew) * reach, z0 = j.car.z + (o.heightAt(spot.drop.x, spot.drop.y) - j.car.z) * pose.away;
        const held = { x, y, z: z0 + pose.lift, angle: j.car.angle + slew }; j.last = held;
        const k = Math.max(0, 1 - (sec - j.placed) / DRIVE_SEC), away = o.still ? 0 : spot.run * k * k, cx = spot.x - Math.cos(spot.heading) * away, cy = spot.y - Math.sin(spot.heading) * away;
        crane.set(pose, { x: cx, y: cy, z: o.heightAt(cx, cy), heading: spot.heading }, { angle: a0 + slew, reach, rise: j.car.z - o.heightAt(spot.x, spot.y) }, held);
        if (pose.lift > 0 && car.isRetiredVisible) {
          moved.set(car.id, { ...car, worldX: x, worldY: y, worldAngle: held.angle });
          const before = f.wrecks.get(car.id), level = Math.min(1, pose.lift / 1.5);
          wrecks.set(car.id, (holder, full, lod) => {
            before?.(holder, full, lod); const up = pose.lift + (z0 - j.car.z);
            holder.position.set(x, holder.position.y + up, y); holder.rotation.set(holder.rotation.x * (1 - level) + pose.swing, -held.angle, holder.rotation.z * (1 - level) + pose.swing * 0.6);
          });
        }
      }
      return { cars: moved.size ? f.cars.map(c => moved.get(c.id) ?? c) : f.cars, wrecks, rescue: watch(f) };
    },
    veil(on) { if (on) { seen = pool.map(c => c.group.visible); pool.forEach(c => { c.group.visible = false; }); } else { pool.forEach((c, i) => { c.group.visible = seen[i] ?? false; }); } },
    dispose() { dead = true; jobs.length = 0; pool.forEach(c => c.dispose()); },
  };
}
