/**
 * [AV8] La capa de los choques sobre el circuito 3D (maqueta docs/design/av8-choques/index.html, aprobada el 26/12/2026): el coche
 * accidentado va de verdad a la barrera o a la grava que hay pintadas, pierde el alerón y suelta trozos; el que se sale va por la
 * escapatoria y vuelve. La monta la capa del muro (wallLayer.ts) en su propio trozo. [DC6] La repetición (replayLayer.ts) le pide
 * todo como estaba unos segundos antes. Solo mira la carrera: el motor no sabe nada, ni dónde ha acabado cada coche.
 */
import * as THREE from 'three';
import type { EngineHost } from '../audio/EngineSound';
import type { CrashEar, CrashSound } from '../audio/crashSound';
import type { TrackDefinition } from '../data/barcelonaTrack';
import { carLivery } from '../data/liveries';
import { sunAt } from '../renderer/lighting';
import { CrashWatch, isCrash, type CrashEvent, type CrashNews } from '../simulation/CrashRun';
import type { CarState } from '../types/f1';
import type { CameraView } from './cameras';
import { blockedBy, dodge, type Blocked } from './crashDodge';
import { createDent, createDust, createShards, createWreck, readDebris } from './crashDraw';
import { dice, planCrashSteps, plate, poseAt, roomSteps, STEP, toss, type CrashPlan, type Debris, type Pose } from './crashPath';
import { crashSiteSteps, type CrashSite, type CrashSites, type Painted } from './crashSite';
import { SPIN_DECEL } from '../simulation/Runoff';
import { bendAt, outWayOf, spinAt, wander, WIDEST, type OutWay } from './crashWays';
import type { RaceScene3D } from './RaceScene3D';

/** Cómo queda un coche en la escena: su altura, su inclinación, sin alerón o con una rueda doblada. */
export type WreckPose = (holder: THREE.Object3D, full: THREE.Object3D | null, lod: THREE.Object3D | null) => void;
export interface CrashFrame {
  cars: CarState[]; /** Segundos de reloj (0 en pausa). */ dt: number; timeSec: number; speed: number; paused: boolean;
  clouds: number; /** Agua en la pista, de 0 a 1. */ wet: number; news?: readonly CrashNews[]; clear(t: number): boolean; eye: CameraView | null;
}
/** [DC6] Algo que está pasando, para volver a verlo: desde qué segundo de carrera, por dónde va el accidente (null en los demás) y sus trozos. */
export interface CrashReel { readonly e: CrashEvent; readonly at: number; readonly plan: CrashPlan | null; readonly site: CrashSite | null; readonly bits: readonly Debris[]; /** Ya está todo calculado. */ readonly ready: boolean; /** Que no se recoja todavía. */ hold(on: boolean): void }
/** Las piezas que también usa la repetición: van con los choques, que se cargan antes. */
const KIT = { createDust, dice, poseAt, isCrash, STEP };
export type CrashKit = typeof KIT;
export interface CrashLayer {
  readonly kit: CrashKit;
  /** `plain`: los coches como van, con los trompos y las salidas pero sin los accidentes; `begun`: lo que acaba de empezar. */
  frame(f: CrashFrame): { cars: CarState[]; wrecks: ReadonlyMap<number, WreckPose>; plain: CarState[]; begun: readonly CrashEvent[] };
  /** Este coche venía rodando y no tiene un accidente en marcha. */
  isRunning(carId: number): boolean;
  reel(carId: number): CrashReel | null;
  /** [DC6] Pone trozos, chapa y barreras como estaban en ese segundo de carrera, y dice cómo iba cada coche. */
  past(timeSec: number, cars: readonly CarState[]): { cars: CarState[]; wrecks: ReadonlyMap<number, WreckPose> };
  /** Lo devuelve todo a como está ahora. */
  now(): void;
  /** [DC1] Lo que hay pintado alrededor de la pista, si ya está calculado: la grúa se pone donde cabe. */
  sites(): CrashSites | null;
  dispose(): void;
}

/** Placas de un accidente en cada calidad, y polvo: cuántas partículas caben y cuánto levanta. */
const LEVELS = { alto: { bits: 48, dust: 6000, much: 1 }, medio: { bits: 32, dust: 2600, much: 0.5 }, bajo: { bits: 14, dust: 0, much: 0 } };
const SLOTS = 176, /** Con la carrera más deprisa que esto, los choques no se oyen. */ LOUD = 2, /** Milisegundos de cálculo por fotograma. */ SLICE = 7, /** La carrera va más deprisa que el reloj (tvPlan.ts). */ PACE = 2.2;
/** Lo que tarda la amarilla en levantarse después de que el coche ya esté en su sitio (neutralization.ts). */
const FLAG_AFTER = 2;
const ease = (k: number) => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };
const turnTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** El color de la carrocería, para sus trozos. */
const paintOf = (car: CarState): string => { const livery = carLivery(car.team) as { primary: string; art?: { base?: string } }; return livery.art?.base ?? livery.primary; };
type Place = { x: number; y: number; angle: number; speed: number; t: number; side: number; /** Segundo de carrera. */ at: number };
interface Live {
  e: CrashEvent; from: Place; reason: string; wet: number; /** Segundos del choque. */ T: number; work: Generator<void, unknown> | null; site: CrashSite | null; rng: () => number;
  plan: CrashPlan | null; /** Cuándo se supo por dónde va (en segundos del choque). */ since: number; bits: Debris[]; slots: number[]; settled: boolean;
  /** Hacia qué lado lo aparta el motor (en un trompo), y si el motor ya no lo cuenta pero aún no ha vuelto a su sitio. */ lean: number; over: boolean; steps: number; hits: number; rest: number; last: Pose | null; wreck: ReturnType<typeof createWreck> | null; /** Preparar la chapa. */ sheet: Generator<void, void> | null; dent: ReturnType<typeof createDent> | null; wings: Debris[]; added: boolean;
  wide: { how: OutWay; side: 1 | -1; far: number; along: number; from: number; room: number[]; /** En un trompo: cuándo se para y cuándo arranca (s), lo apartado que iba, los segundos que lleva y los metros desde que arrancó. */ stop: number; go: number; was: number; t: number; moved: number; /** A qué distancia del eje iba, hacia ese lado (m). */ was0: number } | null;
  /** [DC6] El segundo del choque que se está viendo, y si la repetición aún lo necesita. */ live: number; held: boolean; reel: CrashReel | null;
}

export function mountCrashes(o: { scene: RaceScene3D & { painted?: (Painted & { group?: THREE.Object3D }) | null }; track: TrackDefinition; circuitId: string; still: boolean; small: boolean; audio: EngineHost | null }): CrashLayer {
  const { scene, track, still } = o, lap = track.lapLengthMeters || track.points.length, half = (track.trackWidthMeters || 12) / 2, watch = new CrashWatch(), lives: Live[] = [], /** Ya retirados, pero aún por repetir. */ kept: Live[] = [], last = new Map<number, Place>();
  const shards = createShards(SLOTS); scene.addPreRace(shards.mesh, true);
  const tint = new THREE.Color();
  let level = scene.level, dust: ReturnType<typeof createDust> | null = null, clock = 0, warm = 4, dead = false, sites: CrashSites | null = null, building: Generator<void, CrashSites> | null = null;
  const dusty = () => { dust?.dispose(); dust = null; const q = LEVELS[level]; if (q.dust && !still) { dust = createDust(o.small ? q.dust / 2 : q.dust, o.small ? q.much / 2 : q.much); scene.addPreRace(dust.points, true); } }; dusty();
  let make: typeof import('../audio/crashSound') | null = null, asked = false, sound: CrashSound | null = null, heard: unknown = null, ear: CrashEar | null = null, time: number | null = null;

  /** El sonido se carga con el primer accidente, y solo si puede sonar. */
  const listen = (f: CrashFrame, eye: CameraView | null) => {
    ear = null; if (!lives.length || !o.audio?.ready || still || f.paused || f.speed > LOUD || !eye) { sound?.stop(); return; }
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
      // En un trompo, lo que resbala hasta pararse.
      const spins = e.kind === 'trompo', v = Math.max(12, (last.get(e.carId) ?? from).speed), stop = v / SPIN_DECEL, along = spins ? v * stop / 2 + 20 : Math.max(30, from.speed * 0.4 * (e.sec - FLAG_AFTER) * 1.15), how: OutWay = e.kind === 'trompo' ? 'culebreo' : outWayOf(track, from.t, l.wet), margin = e.kind === 'trompo' ? 3.1 : how === 'culebreo' ? 2.4 : 1.8, out = (-turn || Math.sign(from.side) || 1) as 1 | -1;
      const ways = [out, -out as 1 | -1].map(side => { const room = roomSteps(track, s, from.t, side, along * 1.3, margin); let far = Math.max(1, half + WIDEST[how] - from.side * side); room.forEach((r, k) => { const w = wander[how]((k * 5) / along)[0]; if (spins ? k * 5 > along / 3 : w > 0.05) far = Math.min(far, Math.max(0, r - Math.max(0, from.side * side)) / (spins ? 1 : w)); }); return { side, far, room }; });
      yield; const best = spins ? ways[l.lean === ways[1].side ? 1 : 0] : ways[0].far >= 4 || ways[0].far >= ways[1].far ? ways[0] : ways[1]; l.wide = { ...best, how, along, from: e.raced, stop, go: Math.max(stop, e.sec - FLAG_AFTER - e.raced), was: 0, t: 0, moved: 0, was0: from.side * best.side }; l.since = l.T;
    }
    // Saltan unas placas del borde del alerón, en el trompo y en el toque.
    if (e.kind === 'salida') return;
    const many = Math.max(3, Math.round((e.kind === 'toque' ? 8 : 6) * LEVELS[level].bits / 48)), c = Math.cos(from.angle), z = Math.sin(from.angle), side = l.rng() < 0.5 ? 1 : -1, nose = { x: from.x + c * 2.4 - z * 0.85 * side, y: from.y + z * 2.4 + c * 0.85 * side };
    for (let k = 0; k < many; k++) { const loose = plate(l.rng, 0, l.T, { ...nose, z: s.heightAt(nose.x, nose.y) + 0.2 }, { x: -c, y: -z }, { x: c * from.speed, y: z * from.speed }, 4.6); l.bits.push(yield* toss(loose, s)); yield; }
  }
  const spot = (t: number, side: number) => { const n = track.points.length, p = track.points[((Math.round(t * n) % n) + n) % n]; return { x: p.x - Math.sin(p.angle) * side, y: p.y + Math.cos(p.angle) * side, angle: p.angle, t }; };
  /** El eje de la pista en ese punto, entre punto y punto. */
  const axis = (t: number) => { const P = track.points, n = P.length, e = (((t % 1) + 1) % 1) * n, i = Math.floor(e) % n, k = e - Math.floor(e), p = P[i], q = P[(i + 1) % n]; return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k, angle: p.angle + turnTo(p.angle, q.angle) * k }; };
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
    const from = last.get(e.carId) ?? { x: car.worldX, y: car.worldY, angle: car.worldAngle, speed: car.currentSpeedKmh / 3.6, t: car.trackT, side: 0, at: time ?? 0 };
    const reason = car.dnfReason ?? '', water = /AQUAPLANING/.test(reason) ? Math.max(0.8, wet) : wet;
    lives.push({ e, from, reason, wet: water, lean: Math.sign(car.targetLateralOffset ?? 0), over: false, T: 0, work: null, site: null, rng: dice(e.carId * 31 + Math.round(e.trackT * 1e4)), plan: null, since: 0, bits: [], slots: [], settled: false, steps: 0, hits: 0, rest: 0, last: null, wreck: e.kind === 'accidente' ? createWreck() : null, sheet: null, dent: null, wings: [], added: false, wide: null, live: 0, held: false, reel: null });
    const l = lives[lives.length - 1]; l.work = (function* () { while (!sites) yield; yield* e.kind === 'accidente' ? accident(l) : outing(l); })();
  };
  /** Sus trozos y la barrera, como están en el segundo `T`. */
  const put = (l: Live, T: number) => { l.slots.forEach((i, k) => { if (i >= 0) shards.put(i, l.bits[k], T); }); if (l.plan) l.dent?.frame(T); if (l.wreck?.wing) l.wreck.wing.visible = T >= (l.plan?.wingAt ?? Infinity); };
  const release = (l: Live) => { l.slots.forEach(i => { if (i >= 0) shards.drop(i); }); l.wreck?.restore(); l.dent?.restore(); if (kept.includes(l)) kept.splice(kept.indexOf(l), 1); };
  const finish = (l: Live) => { lives.splice(lives.indexOf(l), 1); if (l.held) { kept.push(l); put(l, -1); } else release(l); if (!lives.length) dust?.clear(); };
  const reelOf = (l: Live): CrashReel => (l.reel ??= { e: l.e, at: l.from.at, get plan() { return l.plan; }, get site() { return l.site; }, get bits() { return l.bits; }, get ready() { return !l.work && !l.sheet && !l.wreck?.pending && l.site !== null && (l.e.kind !== 'accidente' || l.plan !== null); }, hold(on) { l.held = on; if (!on && kept.includes(l)) release(l); } });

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

  const layer: CrashLayer = {
    frame(f) {
      const { dt, cars } = f, raced = time === null ? 0 : f.timeSec - time, done: Live[] = []; time = f.timeSec; clock += dt; if (scene.level !== level) { level = scene.level; dusty(); }
      const { begun, ended } = watch.step({ dt, timeSec: f.timeSec, news: f.news, clear: f.clear, cars: cars.map(c => ({ id: c.id, status: c.status, reason: c.dnfReason, inPit: Boolean(c.isInPitLane), trackT: c.trackT })) });
      for (const e of ended) { const l = lives.find(x => x.e === e), car = cars.find(c => c.id === e.carId); if (l?.wide && e.kind === 'trompo' && car?.status === 'running' && !car.isInPitLane && raced >= 0 && raced < 5 && Math.abs(l.wide.was) > 0.03) l.over = true; else if (l) finish(l); }
      const byId = new Map(cars.map(c => [c.id, c]));
      for (const e of begun) begin(e, byId.get(e.carId)!, f.wet);
      work();

      const drawn = new Map<number, CarState>(), loose = new Map<number, CarState>(), wrecks = new Map<number, WreckPose>(), blocked: { b: Blocked; k: number }[] = [];
      for (const l of lives) {
        const { e } = l, car = byId.get(e.carId)!, before = l.T, frozen = still || e.late;
        // Empieza al ritmo de la carrera y en medio segundo va al del reloj, que es al que se ve bien un choque.
        const calm = Math.max(1, f.speed / 2); l.T += dt * (calm + Math.max(0, PACE * f.speed - calm) * Math.exp(-l.T / 0.22));
        const { plan, wide } = l, T = plan && frozen ? (l.work ? -1 : plan.duration) : l.T; let p: Pose | null = null; l.live = plan && frozen && T >= 0 ? 1e3 : T;
        if (plan && T >= 0) {
          const at = poseAt(plan, T), k = frozen ? 1 : ease((l.T - l.since) / 0.3 + 0.05); p = { ...at, x: car.worldX + (at.x - car.worldX) * k, y: car.worldY + (at.y - car.worldY) * k, a: car.worldAngle + turnTo(car.worldAngle, at.a) * k };
          const b = blockedBy(track, p); if (b) blocked.push({ b, k: frozen ? 1 : ease(l.T / 0.6) });
          if (!frozen) for (; l.hits < plan.hits.length && plan.hits[l.hits].t <= T; l.hits++) { const h = plan.hits[l.hits], q = poseAt(plan, h.t), r = poseAt(plan, h.t - STEP); dust?.burst(h, { x: (q.x - r.x) / STEP, y: (q.y - r.y) / STEP }, tint.set(paintOf(car)), l.rng); if (ear && !h.scrape) sound?.hit(h, h.strength, ear); }
          if (dust && !frozen) for (const to = Math.min(plan.car.length - 1, Math.floor(T / STEP)); l.steps < to; l.steps++) l.rest = dust.trail(plan.car[l.steps], plan.car[l.steps + 1], STEP, l.site!, l.rng, l.wet, plan.way === 'recto' && !l.hits, l.rest);
        } else if (l.site && !plan && e.kind !== 'accidente') {
          const u = wide ? (e.raced - wide.from) / Math.max(1, e.sec - FLAG_AFTER - wide.from) : 0; let a = car.worldAngle, yaw = a, side = 0, spin = 0, lean = 0;
          if (wide && !still && e.kind === 'trompo') {
            // Gira mientras resbala y nunca más cerca de un muro que medio coche, tampoco con lo que ya lo aparta el motor.
            const t = (wide.t += raced), go = t > wide.go, v = car.currentSpeedKmh / 3.6; if (go) wide.moved += v * raced; const s = spinAt(t, wide.stop, wide.moved), m = Math.min(wide.room.length - 1.01, (s.run * (wide.along - 20) + wide.moved) / 5), i = Math.floor(m), c = axis(car.trackT), own = ((car.worldY - c.y) * Math.cos(c.angle) - (car.worldX - c.x) * Math.sin(c.angle)) * wide.side, free = wide.room[i] + (wide.room[i + 1] - wide.room[i]) * (m - i);
            side = (Math.min(wide.far + wide.was0, free) - own) * s.aside * wide.side; yaw = c.angle + turnTo(c.angle, a) * (1 - s.aside); a = c.angle; spin = 2 * Math.PI * s.turn * wide.side;
            if (raced > 0 && go) lean = Math.atan2(side - wide.was, Math.max(2, v) * raced); wide.was = side; if (l.over && Math.abs(side) < 0.03) done.push(l);
          } else if (wide && !still) { const m = Math.min(1, Math.max(0, u)) * wide.along / 5, i = Math.min(wide.room.length - 2, Math.floor(m)), free = wide.room[i] + (wide.room[i + 1] - wide.room[i]) * Math.min(1, m - i), shape = wander[wide.how], of = (v: number) => wide.far * shape(v)[0]; side = Math.min(of(u), Math.max(0, free)) * wide.side; lean = Math.atan((of(u + 0.01) - of(u - 0.01)) / 0.02 / wide.along) * wide.side + shape(Math.min(1, u))[1]; }
          if (e.kind === 'toque' && !still) { const w = Math.exp(-3 * l.T); side = 0.3 * w * Math.sin(l.T * 11); spin = 0.05 * w * Math.sin(l.T * 15); }
          const x = car.worldX - Math.sin(a) * side, y = car.worldY + Math.cos(a) * side; p = { x, y, a: yaw + lean + spin, v: car.currentSpeedKmh / 3.6, floor: l.site.floorAt(x, y) };
          if (wide && e.kind === 'trompo' && !still) { const b = blockedBy(track, p); if (b) blocked.push({ b, k: ease(wide.t / 0.8) * Math.min(1, Math.abs(wide.was)) }); }
          if (dust && l.last && dt > 0 && !still && e.kind !== 'toque') l.rest = dust.trail(l.last, p, dt, l.site, l.rng, l.wet, wide?.how === 'frenada' && u < 0.25, l.rest);
        }
        if (p) {
          l.last = p; drawn.set(car.id, { ...car, worldX: p.x, worldY: p.y, worldAngle: p.a, currentSpeedKmh: plan ? p.v * 3.6 : car.currentSpeedKmh }); if (!plan) loose.set(car.id, drawn.get(car.id)!); wrecks.set(car.id, settle(l, p, Math.max(0, T)));
        }
        // Las placas, según se van calculando.
        for (let i = l.slots.length; i < l.bits.length; i++) { const d = l.bits[i]; if (d.kind === 'ala') { l.wings.push(d); l.slots.push(-1); } else l.slots.push(shards.take(d, paintOf(car), l.rng)); l.settled = false; }
        if (plan) l.dent?.frame(frozen ? plan.duration : T);
        if (T >= 0 && !l.settled) { let end = 0; l.bits.forEach((d, i) => { if (l.slots[i] >= 0) shards.put(l.slots[i], d, still || frozen ? 1e3 : T); end = Math.max(end, (d.pos.length / 3) * STEP); }); l.settled = !l.work && (frozen || before > end); }
      }
      done.forEach(finish);

      listen(f, f.eye);
      const sun = lives.length || clock < 1 ? sunAt({ circuitId: o.circuitId, raceTimeSec: f.timeSec, cloudCover: f.clouds }) : null, light = sun ? (sun.mode === 'focos' ? 0.34 : 0.62 + 0.38 * (1 - f.clouds)) : 1;
      dust?.frame(clock, light); if (warm > 0) { warm--; if (dust) dust.points.visible = true; } shards.mesh.visible = warm > 0 || shards.used > 0; // recién montadas, unos fotogramas a la vista: así se compilan ya

      for (const c of cars) if (c.status === 'running' && !c.isInPitLane) last.set(c.id, { x: c.worldX, y: c.worldY, angle: c.worldAngle, speed: c.currentSpeedKmh / 3.6, t: c.trackT, at: f.timeSec, side: -(c.worldX - spot(c.trackT, 0).x) * Math.sin(c.worldAngle) + (c.worldY - spot(c.trackT, 0).y) * Math.cos(c.worldAngle) });
      const plain = loose.size ? cars.map(c => loose.get(c.id) ?? c) : cars; if (!lives.length && !watch.gone.size) return { cars, wrecks, plain, begun };
      const moved = cars.map(c => drawn.get(c.id) ?? (watch.gone.has(c.id) && c.status === 'out' ? { ...c, isRetiredVisible: false } : blocked.length && c.status !== 'out' && !c.isInPitLane ? blocked.reduce((car, { b, k }) => dodge(track, [b], car, k), c) : c));
      return { cars: moved, wrecks, plain, begun };
    },
    isRunning: id => watch.isRunning(id),
    reel(carId) { const l = [...lives].reverse().find(x => x.e.carId === carId && !x.e.late); return l ? reelOf(l) : null; },
    past(timeSec, cars) {
      const byId = new Map(cars.map(c => [c.id, c])), drawn = new Map<number, CarState>(), wrecks = new Map<number, WreckPose>(), blocked: { b: Blocked; k: number }[] = [];
      for (const l of [...kept, ...lives]) {
        const { e, plan, site } = l, T = e.late ? l.live : timeSec - l.from.at, car = byId.get(e.carId); put(l, T); if (!car || !site) continue;
        if (!plan) { if (T >= 0 && e.kind !== 'accidente') wrecks.set(car.id, settle(l, { x: car.worldX, y: car.worldY, a: car.worldAngle, v: car.currentSpeedKmh / 3.6, floor: site.floorAt(car.worldX, car.worldY) }, T)); continue; }
        // Antes del golpe iba entero.
        if (T < 0) { wrecks.set(car.id, (holder, full, lod) => l.wreck?.pose(holder, [full, lod], plan, T)); continue; }
        const p = poseAt(plan, Math.min(T, plan.duration)), b = blockedBy(track, p); if (b) blocked.push({ b, k: ease(T / 0.6) });
        drawn.set(car.id, { ...car, status: 'out', isRetiredVisible: true, worldX: p.x, worldY: p.y, worldAngle: p.a, currentSpeedKmh: p.v * 3.6 }); wrecks.set(car.id, settle(l, p, T));
      }
      if (dust) dust.points.visible = false;
      return { wrecks, cars: cars.map(c => drawn.get(c.id) ?? (blocked.length && c.status !== 'out' && !c.isInPitLane ? blocked.reduce((car, { b, k }) => dodge(track, [b], car, k), c) : c)) };
    },
    now() { for (const l of kept) put(l, -1); for (const l of lives) { put(l, l.live); l.settled = false; } },
    kit: KIT, sites: () => sites,
    dispose() { dead = true; sound?.stop(); for (const l of [...lives, ...kept]) release(l); lives.length = 0; shards.dispose(); dust?.dispose(); dust = null; },
  };
  return layer;
}
