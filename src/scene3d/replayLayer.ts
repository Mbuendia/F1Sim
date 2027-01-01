/**
 * [DC6] La repetición: lo que se acaba de salir, chocar o averiar, desde la orilla de la pista y a velocidad de verdad. Si es de un rival,
 * en una ventana abajo a la derecha y la carrera sigue; si es tuyo, la aplicación para la carrera y la repetición ocupa la pista. No hay otra
 * escena: se vuelven a poner los coches donde estaban, se pinta y se devuelven a su sitio. La monta la capa del muro en su propio trozo.
 */
import type { TrackDefinition } from '../data/barcelonaTrack';
import type { RosterEntry } from '../engine/raceCars';
import { carLivery } from '../data/liveries';
import { sunAt } from '../renderer/lighting';
import { browserSettingsStorage } from '../settings/graphics';
import { readCrashShotsOn } from '../settings/crashShots';
import type { CrashEvent } from '../simulation/CrashRun';
import { causeOf, RaceTape, REPLAY, ReplayQueue, type ReplayCall } from '../simulation/Replay';
import type { CarState, SafetyCarState } from '../types/f1';
import type { CameraView } from './cameras';
import type { CraneLayer } from './craneLayer';
import type { CrashKit, CrashLayer, CrashReel, WreckPose } from './crashLayer';
import type { Pose } from './crashPath';
import type { CrashSite } from './crashSite';
import type { RaceScene3D } from './RaceScene3D';
import { between, createOperator, standSteps, type Opening } from './replayCamera';
import type { SmokeLayer } from './smokeLayer';
import * as THREE from 'three';

/** Lo que enseña la pantalla. `run.k`: por dónde va (0–1); `canvas`: dónde se pinta la ventana. */
export interface ReplayShow { id: number; carId: number; own: boolean; still: boolean; code: string; name: string; color: string; cause: string; run: { k: number }; canvas: HTMLCanvasElement | null }
/** La escena como estaba. */
export interface ReplayPast { cars: CarState[]; wrecks: ReadonlyMap<number, WreckPose>; view: CameraView; carId: number; safetyCar: SafetyCarState | null; timeSec: number }
export interface ReplayFrame {
  /** Los coches, sin los accidentes dibujados. */ cars: CarState[]; safetyCar: SafetyCarState | null; begun: readonly CrashEvent[]; /** Segundos de reloj, también en pausa. */ dt: number; timeSec: number; speed: number; paused: boolean;
  /** No toca: la celebración, los fuegos, el final o la simulación. */ busy: boolean; clouds: number; wet: number; aspect: number; /** El coche premiado con el dado. */ luckyId: number | null; /** Los coches que paran la carrera. */ own: readonly number[];
  crash: CrashLayer; cranes: CraneLayer | null; smoke: SmokeLayer | null;
}
export interface ReplayLayer {
  /** Un fotograma. Devuelve la escena entera de entonces si la repetición ocupa la pista. */ frame(f: ReplayFrame): ReplayPast | null;
  /** Después de pintar la carrera: la ventana, si toca. */ after(): void;
  /** Ha llegado la noticia de un abandono. */ notice(carId: number): void;
  /** Hay repetición o está a punto: los avisos esperan. */ readonly hold: boolean; /** La ventana aún puede pintarse menos veces. */ readonly yielding: boolean; readonly show: ReplayShow | null;
  close(): void; again(): void; dispose(): void;
}

const LEVELS = { alto: [4000, 1], medio: [1600, 0.5], bajo: [0, 0] } as const, MAX_GAP = 8, /** Lo que dura la imagen fija (s), y lo que se espera la noticia de un abandono a que empiece. */ STILL_SEC = 5, NEWS_SEC = 0.6, WARM_SEC = 2;
interface Ready { call: ReplayCall; reel: CrashReel | null; site: CrashSite; from: number; to: number; /** Cuándo pasa lo importante (s). */ hit: number; work: Generator<void, Stand> }
/** Dónde está el operador, y hasta qué segundo se ve desde detrás del coche porque a él algo se lo tapa. */
interface Stand { eye: { x: number; y: number; z: number }; cut: number }
interface Playing extends Ready { show: ReplayShow; r: number; lasted: number; /** La carrera ya se ha parado para verla. */ halted: boolean; shoot: (r: number, aspect: number) => CameraView; /** El polvo ya levantado: hasta qué segundo. */ sim: number; last: Pose | null; rest: number; hits: number; rng: () => number }

export function mountReplays(o: { scene: RaceScene3D; track: TrackDefinition; circuitId: string; roster: () => readonly RosterEntry[]; still: boolean; small: boolean; onShow(show: ReplayShow | null): void }): ReplayLayer {
  const tape = new RaceTape(), queue = new ReplayQueue(), rolling = new Set<number>(), tint = new THREE.Color(), least = o.small ? 2 : 1;
  let ready: Ready | null = null, now: Playing | null = null, dust: ReturnType<CrashKit['createDust']> | null = null, time: number | null = null, soon = 0, last: ReplayFrame | null = null, ids = 0, open = false, turn = 0, due = false, gap: number = least, calm = 1 / 60, pace = 1 / 60, judged = 0, warm: boolean | null = null, waited = 0;

  /** Las piezas de los choques, que ya están cargadas con ellos. */
  const kit = (): CrashKit => last!.crash.kit;
  const reelFor = (c: ReplayCall) => (c.kind === 'averia' ? null : last?.crash.reel(c.carId) ?? null);
  /** El coche de la repetición a los `r` segundos de lo que le pasó. */
  const poseOf = (p: Ready, r: number): Pose => {
    const plan = p.reel?.plan; if (plan && r >= 0) return kit().poseAt(plan, Math.min(r, plan.duration));
    const c = tape.of(p.call.carId, p.call.at + r)!; return { x: c.worldX, y: c.worldY, a: c.worldAngle, v: c.currentSpeedKmh / 3.6, floor: p.site.floorAt(c.worldX, c.worldY) };
  };
  /** Si ya se puede preparar: con todo calculado, y grabado lo que falta por ver. */
  const prepare = (c: ReplayCall): Ready | 'espera' | null => {
    const reel = reelFor(c), f = last!, at = (c.at = reel?.at ?? c.at), site = reel?.site ?? f.crash.sites()?.at(tape.of(c.carId, at)?.trackT ?? 0) ?? null, plan = reel?.plan ?? null, taped = tape.end - at;
    if (c.kind !== 'averia' && !reel) return null; if (tape.start > at - 2) return null;
    if (!site || (reel && !reel.ready) || taped < 1 || ((c.own || !plan) && taped < REPLAY.after && !f.paused)) return 'espera';
    const from = Math.max(-REPLAY.before, tape.start - at), to = plan ? Math.min(REPLAY.after, Math.max(3.5, plan.duration + 1.2)) : Math.min(REPLAY.after, taped), base = { call: c, reel, site, from, to }, first = plan?.hits.find(h => !h.scrape);
    const hit = plan ? first?.t ?? plan.duration : Math.min(to, c.kind === 'trompo' ? 1.2 : c.kind === 'salida' ? 1.8 : 2), p = (r: number) => poseOf(base as Ready, r);
    return { ...base, hit, work: (function* () {
      const eye = yield* standSteps(o.track, site, { hit: first ?? p(hit), end: p(to), looks: [p(-1.6), p(-0.8), p(0), p(hit / 2), p((hit + to) / 2)], path: Array.from({ length: 24 }, (_, i) => p((i * to) / 23)) }); let cut = from;
      for (let r = from; r < hit - 0.4; r += 0.2) { if (between(site, eye, p(r)) === 2) cut = r + 0.2; yield; }
      return { eye, cut: cut - from < 0.5 ? from : cut };
    })() };
  };
  /** Cuando el coche ya casi está parado, el operador abre el plano hasta los trozos que han quedado cerca. */
  const opening = (p: Ready, eye: { x: number; y: number }): Opening | null => {
    const plan = p.reel?.plan; if (!plan) return null;
    const car = plan.car, end = car[car.length - 1], a = Math.atan2(end.y - eye.y, end.x - eye.x); let low = -2.5, high = 2.5;
    for (const d of p.reel!.bits) { const n = d.pos.length, x = d.pos[n - 3], y = d.pos[n - 1], u = -(x - end.x) * Math.sin(a) + (y - end.y) * Math.cos(a); if (Math.hypot(x - end.x, y - end.y) < 17) { low = Math.min(low, u); high = Math.max(high, u); } }
    if (high - low > 17) { if (high > -low) high = low + 17; else low = high - 17; }
    const mid = (low + high) / 2, slow = car.findIndex(q => q.v < 7); return { x: end.x - Math.sin(a) * mid, y: end.y + Math.cos(a) * mid, wide: Math.max(11, high - low + 4), at: (slow < 0 ? car.length : slow) * kit().STEP };
  };
  /** Desde detrás del coche: al entrar en un trompo no gira con él. */
  const behind = (p: Ready, r: number): CameraView => { const q = poseOf(p, r), a = p.reel && r > 0 ? poseOf(p, 0).a : q.a, x = q.x - Math.cos(a) * 9, y = q.y - Math.sin(a) * 9; return { position: { x, y, z: Math.max(p.site.heightAt(x, y), p.site.heightAt(q.x, q.y)) + 2.7 }, target: { x: q.x, y: q.y, z: p.site.heightAt(q.x, q.y) + 0.9 }, fov: 44 }; };
  const rewind = (p: Playing) => { p.r = o.still ? Math.min(p.to, p.hit + 0.35) : p.from; p.sim = p.from; p.last = null; p.rest = p.hits = p.lasted = 0; p.rng = kit().dice(p.call.carId * 131 + Math.round(p.call.at * 7)); p.show.run.k = 0; dust?.clear(); };
  const start = (p: Ready, { eye, cut }: Stand) => {
    const { call } = p, follow = createOperator(eye, p.site, Math.max(p.from, cut - 0.3), r => poseOf(p, r), opening(p, eye)), who = o.roster().find(e => e.id === call.carId), car = tape.of(call.carId, call.at)!; gap = least; turn = judged = 0; pace = calm;
    const show: ReplayShow = { id: ++ids, carId: call.carId, own: call.own, still: o.still, code: who?.driver.code ?? '', name: who ? `${who.driver.firstName} ${who.driver.lastName}` : '', color: carLivery(car.team).primary, cause: causeOf(call.kind, call.reason), run: { k: 0 }, canvas: null };
    const [room, much] = LEVELS[o.scene.level]; if (room && !o.still) { dust = kit().createDust(o.small ? room / 2 : room, o.small ? much / 2 : much); dust.points.name = 'repeticion-polvo'; dust.points.visible = false; o.scene.addPreRace(dust.points, true); }
    now = { ...p, show, r: 0, lasted: 0, halted: false, sim: 0, last: null, rest: 0, hits: 0, rng: () => 0, shoot: (r, aspect) => (r < cut ? behind(p, r) : follow(r, aspect)) }; rewind(now); o.onShow(show);
  };
  const leave = () => { if (!open) return; open = false; last?.crash.now(); last?.cranes?.veil(false); last?.smoke?.seek(null); if (dust) dust.points.visible = false; };
  const stop = () => { leave(); if (now) { now.reel?.hold(false); now = null; dust?.dispose(); dust = null; o.scene.insetOff?.(); o.onShow(null); } due = false; };
  const drop = (c: ReplayCall) => reelFor(c)?.hold(false);
  const clear = () => { stop(); ready?.reel?.hold(false); ready = null; queue.clear().forEach(drop); soon = 0; };

  /** El polvo, las chispas y los trocitos, desde donde se quedaron hasta ahora. */
  const stir = (p: Playing) => {
    if (!dust) return; const f = last!, plan = p.reel?.plan ?? null, quiet = p.call.kind === 'averia';
    while (p.sim + kit().STEP <= p.r) {
      p.sim += kit().STEP; dust.frame(p.sim - p.from, 1); const q = poseOf(p, p.sim);
      if (plan) for (; p.hits < plan.hits.length && plan.hits[p.hits].t <= p.sim; p.hits++) { const h = plan.hits[p.hits], a = kit().poseAt(plan, h.t), b = kit().poseAt(plan, h.t - kit().STEP); dust.burst(h, { x: (a.x - b.x) / kit().STEP, y: (a.y - b.y) / kit().STEP }, tint.set(p.show.color), p.rng); }
      if (p.last && p.sim > 0 && !quiet) p.rest = dust.trail(p.last, q, kit().STEP, p.site, p.rng, f.wet, plan?.way === 'recto' && !p.hits, p.rest); p.last = q;
    }
    const sun = sunAt({ circuitId: o.circuitId, raceTimeSec: f.timeSec, cloudCover: f.clouds }); dust.frame(p.sim - p.from, sun.mode === 'focos' ? 0.34 : 0.62 + 0.38 * (1 - f.clouds));
  };
  const enter = (p: Playing, aspect: number): ReplayPast => {
    const t = p.call.at + p.r, then = tape.at(t); stir(p); open = true; const { cars, wrecks } = last!.crash.past(t, then.cars); last!.cranes?.veil(true); last!.smoke?.seek(t); if (dust) dust.points.visible = true;
    return { cars, wrecks, view: p.shoot(p.r, aspect), carId: p.call.carId, safetyCar: then.safetyCar, timeSec: t };
  };

  const layer: ReplayLayer = {
    get hold() { return now !== null || ready !== null || queue.list.length > 0 || soon > 0; }, get yielding() { return now !== null && !now.show.own && gap < MAX_GAP; }, get show() { return now?.show ?? null; },
    notice(carId) { if (rolling.has(carId)) soon = NEWS_SEC; },
    frame(f) {
      const before = time ?? f.timeSec, jump = f.timeSec < before - 0.5 || f.timeSec > before + 60; last = f; time = f.timeSec; soon = Math.max(0, soon - f.dt); due = false;
      const may = !f.busy && f.speed <= REPLAY.maxSpeed && readCrashShotsOn(browserSettingsStorage()); if (jump) { rolling.clear(); tape.clear(); } if (jump || !may) clear();
      if (now && !now.show.own && f.luckyId !== null && f.cars.some(c => c.id === f.luckyId && c.isInPitLane)) stop();

      // De lejos los coches son puntos: la tarjeta gráfica se prepara poco a poco para verlos de cerca, y se repasa antes de cada repetición. De golpe, parones de medio segundo.
      if (may && !warm && !now) warm = o.scene.warmUp(warm === null); waited += f.dt;
      const call = (carId: number, kind: ReplayCall['kind'], at: number, reason = '') => { warm = null; waited = 0; queue.call({ carId, kind, at, reason, own: f.own.includes(carId) }); if (now?.call.carId !== carId) last!.crash.reel(carId)?.hold(true); };
      if (may) for (const e of f.begun) if (!e.late && e.kind !== 'toque') call(e.carId, e.kind, before, f.cars.find(c => c.id === e.carId)?.dnfReason);
      for (const c of f.cars) {
        if (c.status === 'running') { if (c.isInPitLane) rolling.delete(c.id); else rolling.add(c.id); } else if (rolling.delete(c.id) && may && c.status === 'out' && !c.isInPitLane && !kit().isCrash(c.dnfReason)) call(c.id, 'averia', before, c.dnfReason);
      }
      if (!f.paused) tape.push(f.timeSec, f.cars, f.safetyCar, [...queue.list, ...(ready ? [ready.call] : []), ...(now ? [now.call] : [])].map(c => c.at));
      if (!now?.show.own) queue.step(f.dt).forEach(drop);

      // La siguiente: la tuya, aunque haya una ventana abierta; si no, cuando acabe la que hay.
      if (!ready && (!now || (!now.show.own && queue.list.some(c => c.own)))) { let found: Ready | null = null, none = false; const c = queue.next(x => { const p = prepare(x); if (p === 'espera') return false; if (p) found = p; else none = true; return true; }); if (c && none) drop(c); ready = found; }
      if (ready && (warm || now || waited > WARM_SEC)) { const until = performance.now() + 3; let r = ready.work.next(); while (!r.done && performance.now() < until) r = ready.work.next(); if (r.done) { const p = ready; ready = null; stop(); start(p, r.value); } }

      // Cuánto tarda la carrera en pintarse, para no estorbarla.
      if (!now) { calm += (f.dt - calm) * 0.04; return null; }
      pace += (f.dt - pace) * 0.08; now.lasted += f.dt; if (!o.still) now.r = Math.min(now.to, now.r + Math.min(f.dt, 0.1)); const k = o.still ? now.lasted / STILL_SEC : (now.r - now.from) / (now.to - now.from); now.show.run.k = Math.min(1, k);
      // Si alguien pone la carrera en marcha desde la barra, ya no hay nada que ver.
      if (now.show.own && now.halted && !f.paused) { stop(); return null; } now.halted ||= f.paused;
      if (now.show.own) return enter(now, f.aspect);
      if (k >= 1) { stop(); return null; }
      if ((judged += f.dt) > 0.5) { judged = 0; if (pace > calm * 1.1 + 0.0005 && gap < MAX_GAP) gap++; }
      due = ++turn % (o.still ? 30 : gap) === (o.still ? 1 : 0); return null;
    },
    after() {
      if (!due || !now?.show.canvas) return; due = false; const c = now.show.canvas, past = enter(now, c.clientWidth && c.clientHeight ? c.clientWidth / c.clientHeight : 16 / 9); o.scene.inset(past, c); leave();
    },
    close: stop, again() { if (now) rewind(now); }, dispose() { clear(); },
  };
  return layer;
}
