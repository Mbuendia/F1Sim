/**
 * [AV8] La capa de los choques sobre el circuito 3D (maqueta docs/design/av8-choques/index.html, aprobada el 26/12/2026): el coche
 * accidentado va de verdad a la barrera o a la grava que hay pintadas, pierde el alerón y suelta trozos; el que se sale va por la
 * escapatoria y vuelve; y la televisión les dedica una toma a los accidentes. La monta la capa del muro (wallLayer.ts) en su propio
 * trozo. Solo mira la carrera: el motor no sabe nada, ni dónde ha acabado cada coche.
 */
import * as THREE from 'three';
import type { EngineHost } from '../audio/EngineSound';
import type { CrashEar, CrashSound } from '../audio/crashSound';
import type { TrackDefinition } from '../data/barcelonaTrack';
import type { RosterEntry } from '../engine/raceCars';
import { carLivery } from '../data/liveries';
import { sunAt } from '../renderer/lighting';
import { browserSettingsStorage } from '../settings/graphics';
import { readCrashShotsOn } from '../settings/crashShots';
import { CRASH_SHOT, CrashShot, CrashWatch, isCrash, type CrashEvent, type CrashNews } from '../simulation/CrashRun';
import type { CarState } from '../types/f1';
import type { CameraView } from './cameras';
import { blockedBy, dodge, type Blocked } from './crashDodge';
import { createDent, createDust, createShards, createWreck, readDebris } from './crashDraw';
import { dice, planCrashSteps, plate, poseAt, roomSteps, STEP, toss, type CrashPlan, type Debris, type Pose } from './crashPath';
import { crashSiteSteps, type CrashSite, type CrashSites, type Painted } from './crashSite';
import { bendAt, outWayOf, wander, WIDEST, type OutWay } from './crashWays';
import type { RaceScene3D } from './RaceScene3D';
import type { PartyShow } from './wallLayer';

/** Cómo queda un coche en la escena: su altura, su inclinación, sin alerón o con una rueda doblada. */
export type WreckPose = (holder: THREE.Object3D, full: THREE.Object3D | null, lod: THREE.Object3D | null) => void;
export interface CrashFrame {
  cars: CarState[]; /** Segundos de reloj (0 en pausa). */ dt: number; timeSec: number; speed: number; paused: boolean; aspect: number;
  /** La cámara de televisión, y si ya hay otro corte (la celebración o los fuegos). */
  tv: boolean; busy: boolean; lastLap: boolean; clouds: number; /** Agua en la pista, de 0 a 1. */ wet: number;
  news?: readonly CrashNews[]; luckyId: number | null; clear(t: number): boolean; eye: CameraView | null;
}
export interface CrashLayer {
  /** `cut`: hay toma, o está a punto; los avisos esperan. */
  frame(f: CrashFrame): { cars: CarState[]; view: CameraView | null; show: PartyShow | null; cut: boolean; carId: number | null; wrecks: ReadonlyMap<number, WreckPose> };
  /** Acaba de llegar una vista del motor: si trae un accidente que tendrá toma, los avisos esperan desde ya. */
  notice(news: readonly CrashNews[] | undefined, dnf: { id?: string; reason?: string } | null): boolean;
  skip(): void;
  /** [DC1] Lo que hay pintado alrededor de la pista, si ya está calculado: la grúa se pone donde cabe. */
  sites(): CrashSites | null;
  dispose(): void;
}

/** Placas de un accidente en cada calidad, y polvo: cuántas partículas caben y cuánto levanta. */
const LEVELS = { alto: { bits: 48, dust: 6000, much: 1 }, medio: { bits: 32, dust: 2600, much: 0.5 }, bajo: { bits: 14, dust: 0, much: 0 } };
const SLOTS = 176, /** Milisegundos de cálculo por fotograma. */ SLICE = 7, /** La carrera va más deprisa que el reloj (tvPlan.ts). */ PACE = 2.2;
/** Lo que tarda la amarilla en levantarse después de que el coche ya esté en su sitio (neutralization.ts). */
const FLAG_AFTER = 2;
const ease = (k: number) => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };
const turnTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** El color de la carrocería, para sus trozos. */
const paintOf = (car: CarState): string => { const livery = carLivery(car.team) as { primary: string; art?: { base?: string } }; return livery.art?.base ?? livery.primary; };
type Place = { x: number; y: number; angle: number; speed: number; t: number; side: number };
interface Live {
  e: CrashEvent; from: Place; reason: string; wet: number; /** Segundos del choque. */ T: number; work: Generator<void, unknown> | null; site: CrashSite | null; rng: () => number;
  plan: CrashPlan | null; /** Cuándo se supo por dónde va (en segundos del choque). */ since: number; bits: Debris[]; slots: number[]; settled: boolean;
  steps: number; hits: number; rest: number; last: Pose | null; wreck: ReturnType<typeof createWreck> | null; /** Preparar la chapa. */ sheet: Generator<void, void> | null; dent: ReturnType<typeof createDent> | null; wings: Debris[]; added: boolean;
  wide: { how: OutWay; side: 1 | -1; far: number; along: number; from: number; room: number[] } | null; camera: { x: number; y: number; z: number } | null; aim: { x: number; y: number; z: number } | null;
  /** La toma empieza con el coche perdiendo el control, y acaba abriendo el plano: hasta dónde. */ shown: boolean; open: { x: number; y: number; wide: number; at: number } | null;
}

export function mountCrashes(o: { scene: RaceScene3D & { painted?: (Painted & { group?: THREE.Object3D }) | null }; track: TrackDefinition; circuitId: string; roster: () => readonly RosterEntry[]; still: boolean; small: boolean; audio: EngineHost | null }): CrashLayer {
  const { scene, track, still } = o, lap = track.lapLengthMeters || track.points.length, half = (track.trackWidthMeters || 12) / 2, watch = new CrashWatch(), shot = new CrashShot(), lives: Live[] = [], last = new Map<number, Place>();
  const shards = createShards(SLOTS); scene.addPreRace(shards.mesh, true);
  const tint = new THREE.Color();
  let level = scene.level, dust: ReturnType<typeof createDust> | null = null, clock = 0, warm = 4, may = false, dead = false, sites: CrashSites | null = null, building: Generator<void, CrashSites> | null = null;
  const dusty = () => { dust?.dispose(); dust = null; const q = LEVELS[level]; if (q.dust && !still) { dust = createDust(o.small ? q.dust / 2 : q.dust, o.small ? q.much / 2 : q.much); scene.addPreRace(dust.points, true); } }; dusty();
  let make: typeof import('../audio/crashSound') | null = null, asked = false, sound: CrashSound | null = null, heard: unknown = null, ear: CrashEar | null = null;

  /** El sonido se carga con el primer accidente, y solo si puede sonar. */
  const listen = (f: CrashFrame, eye: CameraView | null) => {
    ear = null; if (!lives.length || !o.audio?.ready || still || f.paused || f.speed > CRASH_SHOT.maxSpeed || !eye) { sound?.stop(); return; }
    if (!asked) { asked = true; import('../audio/crashSound').then(m => { make = m; }).catch(error => console.warn('Choques sin sonido', error)); }
    if (!make || dead) return; const ctx = o.audio.soundContext() as unknown as AudioContext | null; if (!ctx) return;
    if (ctx !== heard) { heard = ctx; sound = make.createCrashSound(ctx, ctx.destination); } sound!.prepare();
    const a = Math.atan2(eye.target.y - eye.position.y, eye.target.x - eye.position.x); ear = { position: eye.position, right: { x: -Math.sin(a), y: Math.cos(a) } };
    const loud = lives.find(l => l.last && l.last.v > 2 && (l.plan ? l.hits > 0 || l.last.floor !== 'asfalto' : l.e.kind !== 'toque')), p = loud?.last, soft = p && p.floor !== 'asfalto';
    sound!.frame(p ? { x: p.x, y: p.y, z: loud!.site?.heightAt(p.x, p.y) ?? 0 } : null, { arrastre: p && !soft && loud!.plan ? Math.min(1, p.v / 32) : 0, grava: p && soft ? Math.min(1, p.v / 24) : 0 }, ear, o.audio.level);
  };

  /** Lo que se calcula de cada cosa, en pasos cortos. */
  function* accident(l: Live): Generator<void, void> {
    const { from, e } = l, start = e.late ? { ...from, ...spot(from.t - 70 / lap, from.side), speed: 48 } : from; l.site = sites!.at(start.t);
    const others = [...last].flatMap(([id, p]) => (id !== e.carId && Math.hypot(p.x - from.x, p.y - from.y) < 14 ? [p] : [])), bits = LEVELS[level].bits;
    yield* planCrashSteps({ x: start.x, y: start.y, angle: start.angle, speed: Math.max(16, Math.min(88, start.speed)), t: ((start.t % 1) + 1) % 1, seed: e.carId * 7919 + Math.round(e.trackT * 1e5), reason: l.reason, wet: l.wet, others }, sites!, track, o.small ? Math.min(28, bits) : bits,
      plan => { l.plan = plan; l.since = l.T; l.bits = plan.debris; l.dent = createDent(scene.painted?.group, plan.hits); });
  }
  function* outing(l: Live): Generator<void, void> {
    const { from, e } = l, s = l.site = sites!.at(from.t), { turn } = bendAt(track, from.t);
    if (e.kind !== 'toque') {
      // A dónde le da: hacia fuera de la curva si cabe, y nunca más allá de lo primero que haya.
      const along = Math.max(30, from.speed * 0.4 * (e.sec - FLAG_AFTER) * 1.15), how: OutWay = e.kind === 'trompo' ? 'culebreo' : outWayOf(track, from.t, l.wet), margin = e.kind === 'trompo' ? 3.1 : how === 'culebreo' ? 2.4 : 1.8, out = (-turn || Math.sign(from.side) || 1) as 1 | -1;
      const ways = [out, -out as 1 | -1].map(side => { const room = roomSteps(track, s, from.t, side, along * 1.3, margin); let far = Math.max(1, half + WIDEST[how] - from.side * side); room.forEach((r, k) => { const w = wander[how]((k * 5) / along)[0]; if (w > 0.05) far = Math.min(far, Math.max(0, r - Math.max(0, from.side * side)) / w); }); return { side, far, room }; });
      yield; const best = ways[0].far >= 4 || ways[0].far >= ways[1].far ? ways[0] : ways[1]; l.wide = { ...best, how, along, from: e.raced }; l.since = l.T;
    }
    // Saltan unas placas del borde del alerón, en el trompo y en el toque.
    if (e.kind === 'salida') return;
    const many = Math.max(3, Math.round((e.kind === 'toque' ? 8 : 6) * LEVELS[level].bits / 48)), c = Math.cos(from.angle), z = Math.sin(from.angle), side = l.rng() < 0.5 ? 1 : -1, nose = { x: from.x + c * 2.4 - z * 0.85 * side, y: from.y + z * 2.4 + c * 0.85 * side };
    for (let k = 0; k < many; k++) { const loose = plate(l.rng, 0, l.T, { ...nose, z: s.heightAt(nose.x, nose.y) + 0.2 }, { x: -c, y: -z }, { x: c * from.speed, y: z * from.speed }, 4.6); l.bits.push(yield* toss(loose, s)); yield; }
  }
  const spot = (t: number, side: number) => { const n = track.points.length, p = track.points[((Math.round(t * n) % n) + n) % n]; return { x: p.x - Math.sin(p.angle) * side, y: p.y + Math.cos(p.angle) * side, angle: p.angle, t }; };
  const work = () => {
    const until = performance.now() + SLICE; building ??= sites ? null : crashSiteSteps(track, o.circuitId, scene.painted ?? null);
    while (performance.now() < until) {
      if (building) { const r = building.next(); if (r.done) { sites = r.value; building = null; } if (!lives.length && performance.now() > until - SLICE + 2) return; continue; }
      // El alerón y la chapa van antes que los demás trozos: tienen que estar listos para el primer golpe.
      const w = lives.find(x => x.work && x.plan && x.plan.wingAt !== null && x.plan.debris.length < 2); if (w) { if (w.work!.next().done) w.work = null; continue; }
      const s = lives.find(x => x.sheet || (x.plan && x.wreck?.pending)); if (s) { s.sheet ??= s.wreck!.prepare(s.plan!); if (s.sheet.next().done) s.sheet = null; continue; }
      const l = lives.find(x => x.work); if (!l) return; if (l.work!.next().done) l.work = null;
    }
  };

  const begin = (e: CrashEvent, car: CarState, wet: number) => {
    const from = last.get(e.carId) ?? { x: car.worldX, y: car.worldY, angle: car.worldAngle, speed: car.currentSpeedKmh / 3.6, t: car.trackT, side: 0 };
    const reason = car.dnfReason ?? '', water = /AQUAPLANING/.test(reason) ? Math.max(0.8, wet) : wet;
    lives.push({ e, from, reason, wet: water, T: 0, work: null, site: null, rng: dice(e.carId * 31 + Math.round(e.trackT * 1e4)), plan: null, since: 0, bits: [], slots: [], settled: false, steps: 0, hits: 0, rest: 0, last: null, wreck: e.kind === 'accidente' ? createWreck() : null, sheet: null, dent: null, wings: [], added: false, wide: null, camera: null, aim: null, shown: false, open: null });
    const l = lives[lives.length - 1]; l.work = (function* () { while (!sites) yield; yield* e.kind === 'accidente' ? accident(l) : outing(l); })();
  };
  const finish = (l: Live) => { l.slots.forEach(i => { if (i >= 0) shards.drop(i); }); l.wreck?.restore(); l.dent?.restore(); lives.splice(lives.indexOf(l), 1); if (!lives.length) dust?.clear(); };

  /** El coche sigue el suelo, da botes por la grava y se queda torcido si tiene una rueda rota. */
  const settle = (l: Live, p: Pose, T: number): WreckPose => {
    const s = l.site!, plan = l.plan, broken = plan?.wheels.find(w => T >= w.t), k = broken ? Math.min(1, (T - broken.t) / 0.12) : 0;
    return (holder, full, lod) => {
      const c = Math.cos(p.a), z = Math.sin(p.a), at = (u: number, q: number) => s.heightAt(p.x + u * c - q * z, p.y + u * z + q * c), front = at(1.8, 0), back = at(-1.8, 0), left = at(0, -0.8), right = at(0, 0.8), rough = p.floor === 'asfalto' ? 0 : Math.min(1, p.v / 30) * 0.05;
      holder.position.y = (front + back) / 2 + rough * Math.abs(Math.sin(T * 31)) - (p.floor === 'grava' && plan ? 0.07 * Math.min(1, T) : 0);
      holder.rotation.set(Math.atan((left - right) / 1.6) + rough * 0.5 * Math.sin(T * 23) - (broken ? broken.side * 0.025 * k : 0), -p.a, Math.atan((front - back) / 3.6) + rough * 0.4 * Math.sin(T * 27 + 1) + (broken ? (broken.front ? -0.016 : 0.012) * k : 0), 'YZX');
      if (!l.wreck || !plan) return; l.wreck.pose(holder, [full, lod], plan, T);
      const wing = l.wreck.wing; if (wing && !l.added) { l.added = true; scene.addPreRace(wing, true); }
      if (wing) { wing.visible = l.wings.length > 1 && T >= plan.wingAt!; for (const d of l.wings) { const half = wing.children[d.wing === 1 ? 0 : 1]; readDebris(d, T, half.position, half.quaternion); } }
    };
  };

  /** Si entre dos puntos hay una barrera, que suele llevar su valla encima. */
  const fenced = (s: CrashSite, x: number, y: number, u: number, v: number) => s.near((x + u) / 2, (y + v) / 2, Math.hypot(u - x, v - y) / 2 + 1).some(w => {
    const a = (x - w.ax) * w.nx + (y - w.ay) * w.ny, b = (u - w.ax) * w.nx + (v - w.ay) * w.ny; if (a * b >= 0) return false;
    const k = a / (a - b), l = ((x + (u - x) * k - w.ax) * (w.bx - w.ax) + (y + (v - y) * k - w.ay) * (w.by - w.ay)) / w.length; return l >= 0 && l <= w.length;
  });
  /** Desde dónde se ve: enfrente del golpe, un poco más adelante, del lado de la pista y donde no haya nada en medio. */
  const stand = (l: Live) => {
    const plan = l.plan!, s = l.site!, hit = plan.hits.find(h => !h.scrape) ?? plan.car[plan.car.length - 1], end = plan.car[plan.car.length - 1], mid = s.axis((hit.x + end.x) / 2, (hit.y + end.y) / 2), away = mid.side > 0 ? -1 : 1, looks = [poseAt(plan, 0.5), hit, end]; let best = l.camera, least = Infinity;
    for (const [ahead, side] of [[16, away], [28, away], [6, away], [42, away], [-10, away], [-26, away], [60, away], [48, -away]] as const) {
      const f = spot(mid.t + ahead / lap, 0); let d = half - 0.4; while (d < half + 5.5) { const x = f.x - Math.sin(f.angle) * (d + 0.9) * side, y = f.y + Math.cos(f.angle) * (d + 0.9) * side; if (s.inside(x, y) !== 0 || fenced(s, f.x, f.y, x, y)) break; d += 0.4; }
      const x = f.x - Math.sin(f.angle) * d * side, y = f.y + Math.cos(f.angle) * d * side, z = s.heightAt(x, y) + (d < half + 3 ? 2.9 : 4.2); let bad = Math.abs(Math.hypot(end.x - x, end.y - y) - 24) / 12 + Math.abs(ahead - 16) / 40;
      for (const p of looks) { const far = Math.hypot(p.x - x, p.y - y), near = Math.max(0, far - 3) / far; if (fenced(s, x, y, x + (p.x - x) * near, y + (p.y - y) * near)) bad += p === end ? 4 : 2; const z1 = s.heightAt(p.x, p.y) + 0.8; for (let m = 1.5; m < far - 3; m += 1.5) { const k = m / far, px = x + (p.x - x) * k, py = y + (p.y - y) * k, pz = z + (z1 - z) * k; if (s.topAt(px, py) > pz || s.heightAt(px, py) > pz) { bad += p === end ? 6 : 3; break; } } }
      if (bad < least) { least = bad; best = { x, y, z }; }
    }
    return best!;
  };
  /** Cuando el coche ya casi está parado, el operador abre el plano hasta los trozos que han quedado cerca. */
  const opening = (l: Live) => {
    const car = l.plan!.car, end = car[car.length - 1], a = Math.atan2(end.y - l.camera!.y, end.x - l.camera!.x), across = (x: number, y: number) => -(x - end.x) * Math.sin(a) + (y - end.y) * Math.cos(a); let low = -2.5, high = 2.5;
    for (const d of l.bits) { const n = d.pos.length, x = d.pos[n - 3], y = d.pos[n - 1], u = across(x, y); if (Math.hypot(x - end.x, y - end.y) < 17) { low = Math.min(low, u); high = Math.max(high, u); } }
    if (high - low > 17) { if (high > -low) high = low + 17; else low = high - 17; }
    const mid = (low + high) / 2, slow = car.findIndex(q => q.v < 7); return { x: end.x - Math.sin(a) * mid, y: end.y + Math.cos(a) * mid, wide: Math.max(11, high - low + 4), at: (slow < 0 ? car.length : slow) * STEP };
  };
  const watchIt = (l: Live, p: Pose, dt: number, t: number, aspect: number): CameraView => {
    const c = (l.camera ??= stand(l)), z = l.site!.heightAt(p.x, p.y) + 0.5, a = l.aim ?? { x: p.x, y: p.y, z }, k = 1 - Math.exp(-dt * 7); l.aim = { x: a.x + (p.x - a.x) * k, y: a.y + (p.y - a.y) * k, z: a.z + (z - a.z) * k };
    // El operador sigue al coche con retraso, pero no lo pierde.
    const lag = Math.hypot(l.aim.x - p.x, l.aim.y - p.y); if (lag > 2.2) { l.aim.x = p.x + (l.aim.x - p.x) * 2.2 / lag; l.aim.y = p.y + (l.aim.y - p.y) * 2.2 / lag; }
    const d = Math.max(6, Math.hypot(l.aim.x - c.x, l.aim.y - c.y)), open = l.work ? null : (l.open ??= opening(l)), o = open ? ease((l.T - open.at) / 1.3) : 0, wide = (11 + 2 * (1 - ease(t / 0.8))) * (1 - o) + (open?.wide ?? 11) * o;
    return { position: c, target: open ? { x: l.aim.x + (open.x - l.aim.x) * o, y: l.aim.y + (open.y - l.aim.y) * o, z: l.aim.z } : l.aim, fov: Math.max(12, Math.min(58, 2 * Math.atan(wide / 2 / d / Math.min(1.78, aspect)) * 180 / Math.PI)) };
  };

  const layer: CrashLayer = {
    frame(f) {
      const { dt, cars } = f; clock += dt; if (scene.level !== level) { level = scene.level; dusty(); }
      const { begun, ended } = watch.step({ dt, timeSec: f.timeSec, news: f.news, clear: f.clear, cars: cars.map(c => ({ id: c.id, status: c.status, reason: c.dnfReason, inPit: Boolean(c.isInPitLane), trackT: c.trackT })) });
      for (const e of ended) { const l = lives.find(x => x.e === e); if (l) finish(l); }
      may = !still && f.tv && !f.busy && !f.lastLap && f.speed <= CRASH_SHOT.maxSpeed && !(f.luckyId !== null && cars.some(c => c.id === f.luckyId && c.isInPitLane)) && readCrashShotsOn(browserSettingsStorage());
      const byId = new Map(cars.map(c => [c.id, c]));
      for (const e of begun) { begin(e, byId.get(e.carId)!, f.wet); if (e.kind === 'accidente' && !e.late && may) shot.call(e.carId); }
      work();

      const drawn = new Map<number, CarState>(), wrecks = new Map<number, WreckPose>(), blocked: { b: Blocked; k: number }[] = []; let view: CameraView | null = null, show: PartyShow | null = null;
      for (const l of lives) {
        const { e } = l, car = byId.get(e.carId)!, before = l.T, frozen = still || e.late;
        // Empieza al ritmo de la carrera y en medio segundo va al del reloj, que es al que se ve bien un choque.
        const calm = Math.max(1, f.speed / 2), starts = shot.carId === car.id && e.kind === 'accidente' && shot.t === null && may && l.plan !== null && !frozen;
        // Mientras se calculaba, el choque ya corría: la toma lo cuenta desde el principio, para que se vea el golpe.
        if (starts) { l.T = 0; l.shown = true; l.hits = l.steps = 0; l.settled = false; if (lives.length === 1) dust?.clear(); } else if (l.shown) l.T += dt * calm; else l.T += dt * (calm + Math.max(0, PACE * f.speed - calm) * Math.exp(-l.T / 0.22));
        const { plan, wide } = l, T = plan && frozen ? (l.work ? -1 : plan.duration) : l.T; let p: Pose | null = null;
        if (plan && T >= 0) {
          const at = poseAt(plan, T), k = frozen || l.shown ? 1 : ease((l.T - l.since) / 0.3 + 0.05); p = { ...at, x: car.worldX + (at.x - car.worldX) * k, y: car.worldY + (at.y - car.worldY) * k, a: car.worldAngle + turnTo(car.worldAngle, at.a) * k };
          const b = blockedBy(track, p); if (b) blocked.push({ b, k: frozen || l.shown ? 1 : ease(l.T / 0.6) });
          if (!frozen) for (; l.hits < plan.hits.length && plan.hits[l.hits].t <= T; l.hits++) { const h = plan.hits[l.hits], q = poseAt(plan, h.t), r = poseAt(plan, h.t - STEP); dust?.burst(h, { x: (q.x - r.x) / STEP, y: (q.y - r.y) / STEP }, tint.set(paintOf(car)), l.rng); if (ear && !h.scrape) sound?.hit(h, h.strength, ear); }
          if (dust && !frozen) for (const to = Math.min(plan.car.length - 1, Math.floor(T / STEP)); l.steps < to; l.steps++) l.rest = dust.trail(plan.car[l.steps], plan.car[l.steps + 1], STEP, l.site!, l.rng, l.wet, plan.way === 'recto' && !l.hits, l.rest);
        } else if (l.site && !plan && e.kind !== 'accidente') {
          const u = wide ? (e.raced - wide.from) / Math.max(1, e.sec - FLAG_AFTER - wide.from) : 0, a = car.worldAngle; let side = 0, spin = 0, lean = 0;
          if (wide && !still) { const m = Math.min(1, Math.max(0, u)) * wide.along / 5, i = Math.min(wide.room.length - 2, Math.floor(m)), free = wide.room[i] + (wide.room[i + 1] - wide.room[i]) * Math.min(1, m - i), shape = wander[wide.how], of = (v: number) => wide.far * shape(v)[0]; side = Math.min(of(u), Math.max(0, free)) * wide.side; lean = Math.atan((of(u + 0.01) - of(u - 0.01)) / 0.02 / wide.along) * wide.side + (e.kind === 'trompo' ? 0 : shape(Math.min(1, u))[1]); if (e.kind === 'trompo') spin = 2 * Math.PI * ease((u - 0.06) / 0.52) * wide.side; }
          if (e.kind === 'toque' && !still) { const w = Math.exp(-3 * l.T); side = 0.3 * w * Math.sin(l.T * 11); spin = 0.05 * w * Math.sin(l.T * 15); }
          const x = car.worldX - Math.sin(a) * side, y = car.worldY + Math.cos(a) * side; p = { x, y, a: a + lean + spin, v: car.currentSpeedKmh / 3.6, floor: l.site.floorAt(x, y) };
          if (dust && l.last && dt > 0 && !still && e.kind !== 'toque') l.rest = dust.trail(l.last, p, dt, l.site, l.rng, l.wet, wide?.how === 'frenada' && u < 0.25, l.rest);
        }
        if (p) {
          l.last = p; drawn.set(car.id, { ...car, worldX: p.x, worldY: p.y, worldAngle: p.a, currentSpeedKmh: plan ? p.v * 3.6 : car.currentSpeedKmh }); wrecks.set(car.id, settle(l, p, Math.max(0, T)));
        }
        // Las placas, según se van calculando.
        for (let i = l.slots.length; i < l.bits.length; i++) { const d = l.bits[i]; if (d.kind === 'ala') { l.wings.push(d); l.slots.push(-1); } else l.slots.push(shards.take(d, paintOf(car), l.rng)); l.settled = false; }
        if (plan) l.dent?.frame(frozen ? plan.duration : T);
        if (T >= 0 && !l.settled) { let end = 0; l.bits.forEach((d, i) => { if (l.slots[i] >= 0) shards.put(l.slots[i], d, still || frozen ? 1e3 : T); end = Math.max(end, (d.pos.length / 3) * STEP); }); l.settled = !l.work && (frozen || before > end); }
        if (shot.carId === car.id && e.kind === 'accidente') {
          shot.step(dt, Boolean(plan && p), may);
          if (shot.t !== null && p && !l.camera && dt >= 0) l.camera = stand(l);
          if (shot.t !== null && p) {
            view = watchIt(l, p, dt, shot.t, f.aspect); const who = o.roster().find(r => r.id === car.id);
            show = { position: 0, accident: true, title: 'Accidente', name: who ? `${who.driver.firstName} ${who.driver.lastName}` : '', team: who?.team.name ?? '', color: carLivery(car.team).primary, caption: shot.t > 0.6 && shot.t < CRASH_SHOT.seconds - 0.2 };
          }
        }
      }
      // Se avisó de un accidente que no ha llegado a verse.
      if (shot.carId !== null && !lives.some(l => l.e.carId === shot.carId && l.e.kind === 'accidente')) shot.step(dt, false, may);

      const eye = view ?? f.eye; listen(f, eye);
      const sun = lives.length || clock < 1 ? sunAt({ circuitId: o.circuitId, raceTimeSec: f.timeSec, cloudCover: f.clouds }) : null, light = sun ? (sun.mode === 'focos' ? 0.34 : 0.62 + 0.38 * (1 - f.clouds)) : 1;
      dust?.frame(clock, light); if (warm > 0) { warm--; if (dust) dust.points.visible = true; } shards.mesh.visible = warm > 0 || shards.used > 0; // recién montadas, unos fotogramas a la vista: así se compilan ya

      for (const c of cars) if (c.status === 'running' && !c.isInPitLane) last.set(c.id, { x: c.worldX, y: c.worldY, angle: c.worldAngle, speed: c.currentSpeedKmh / 3.6, t: c.trackT, side: -(c.worldX - spot(c.trackT, 0).x) * Math.sin(c.worldAngle) + (c.worldY - spot(c.trackT, 0).y) * Math.cos(c.worldAngle) });
      if (!lives.length && !watch.gone.size) return { cars, view, show, cut: shot.carId !== null, carId: null, wrecks };
      const moved = cars.map(c => drawn.get(c.id) ?? (watch.gone.has(c.id) && c.status === 'out' ? { ...c, isRetiredVisible: false } : blocked.length && c.status !== 'out' && !c.isInPitLane ? blocked.reduce((car, { b, k }) => dodge(track, [b], car, k), c) : c));
      return { cars: moved, view, show, cut: shot.carId !== null, carId: view ? shot.carId : null, wrecks };
    },
    notice(news, dnf) {
      const told = /^dnf_(\d+)_/.exec(dnf?.id ?? ''), ids = [...(news ?? []).filter(n => n[2] === 'accidente').map(n => n[1]), ...(told && isCrash(dnf?.reason) ? [Number(told[1])] : [])];
      if (may) for (const id of ids) if (watch.isRunning(id)) shot.call(id);
      return shot.carId !== null;
    },
    skip() { shot.skip(); },
    sites: () => sites,
    dispose() { dead = true; sound?.stop(); for (const l of [...lives]) finish(l); shards.dispose(); dust?.dispose(); dust = null; },
  };
  return layer;
}
