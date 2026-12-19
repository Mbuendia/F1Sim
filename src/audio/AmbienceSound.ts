// [AV2, 18/12/2026] El ambiente de la carrera en 3D, con grabaciones libres (ambienceClips.ts): el público de las gradas
// cercanas a la cámara, con una ovación y bocinas al apagarse el semáforo y con la bandera a cuadros; la lluvia del tramo
// donde está la cámara y el agua que levantan las ruedas del coche seguido; y ocho golpes de pistola en cada parada de un
// coche del jugador. Además pone los avisos nuevos (cueSynth.ts) en el motor de audio mientras dura la carrera.
// Lo carga el sonido de los motores (EngineSound.ts) la primera vez que puede sonar, en su propio trozo de código.
// Reglas del Sprint 21 y decisiones del usuario («Sí, empieza AV2»):
//  - sigue el nivel de sonido de hoy; apagado, ni se carga ni se pide ningún clip;
//  - cada clip se pide una vez y solo cuando hace falta (la lluvia, si llueve; la pistola, si para un coche tuyo);
//  - en pausa, a ×4 y ×8 callan público y lluvia (los avisos siguen); al salir de la carrera se para todo.
import { AMBIENCE_CLIPS, AMBIENCE_DIR, type AmbienceClipId } from './ambienceClips';
import { AMBIENCE_MAX_RACE_SPEED, LOOSEN_AT, crowdAt, crowdEvents, gunHits, pointHeard, rainAt, rainGain, rainIntensity, sprayGain, tightenAt } from './ambienceMix';
import type { AmbienceEar, CrowdState, StandLike } from './ambienceMix';
import { playCue, type CueContext } from './cueSynth';
import type { CueVoice } from './AudioEngine';
import type { EngineFrame, EngineHost } from './EngineSound';

/** Lo que la carrera 3D le cuenta al ambiente en cada fotograma. */
export interface AmbienceScene {
  /** Las gradas de la escena 3D. */
  stands: readonly StandLike[];
  /** Lluvia (mm/h) por tramo de la vuelta. */
  rain: readonly number[];
  /** Agua en el asfalto (mm) en un punto de la vuelta (0..1). */
  depthAt: (trackT: number) => number;
  /** El eje del circuito, para saber en qué tramo está la cámara. */
  points: readonly { x: number; y: number }[];
  lights: string;
  finished: boolean;
  /** Equipo del jugador: sus paradas suenan. */
  team: string | null | undefined;
  /** Base de la web (los clips están en public/audio/ambiente/). */
  base: string;
}

/** Lo que el ambiente mira de cada coche (CarState lo cumple). */
interface AmbienceCar {
  id: number; worldX: number; worldY: number; currentSpeedKmh: number; status: string; trackT?: number;
  team?: { id: string };
  isInPitLane?: boolean;
  pitStop?: { isPitting?: boolean; waitingForBox?: boolean; currentStopTimer?: number; stopDuration?: number; serviceStop?: { start: number; duration: number } | null };
}
/** Una parada de un coche tuyo, en tiempo de carrera: cuándo empezó, cuánto dura y qué golpes están ya programados. */
interface GunStop { start: number; duration: number; exact: boolean; planned: Set<'afloja' | 'aprieta'> }
/** Un golpe ya programado que aún no ha sonado. */
interface PendingGun { car: number; kind: 'afloja' | 'aprieta'; source: Source; at: number }
/** Un golpe que llega tarde suena igual si no pasa de esto (s reales); si pasa, se pierde. */
const GUN_LATE_SEC = 0.35;

/** El motor de audio, con el sitio donde se ponen los avisos nuevos. */
export type AmbienceHost = EngineHost & { cues?: CueVoice | null };

/** Niveles de cada capa con el sonido alto, junto a los motores (los de la maqueta). */
const LEVEL = { bed: 0.28, ovacion: 0.38, bocina: 0.24, lluvia: 0.5, spray: 0.32, pistola: 0.75 };
/** El ambiente sigue el volumen de los motores (ENGINE_LEVEL en EngineSound.ts). */
const AMBIENCE_LEVEL = 0.5;
/** Bocinas tras la ovación: cuál (del archivo) y cuándo (s). */
const HORNS: ReadonlyArray<readonly [number, number]> = [[2, 0.2], [0, 1.3], [1, 2.6]];
/** La ovación sube el murmullo de fondo y se va apagando (s). */
const SWELL_SEC = 3.2;

// Lo que se usa de la Web Audio API (así se prueba con un contexto simulado).
interface Param { value: number; setValueAtTime(v: number, t: number): unknown; setTargetAtTime(v: number, t: number, c: number): unknown }
interface Node { connect(target: unknown): unknown; disconnect(): void }
interface Gain extends Node { gain: Param }
interface Filter extends Node { type: string; frequency: Param; Q: Param }
interface Panner extends Node { pan: Param }
interface Compressor extends Node { threshold: Param; ratio: Param; attack: Param; release: Param; knee: Param }
interface Source extends Node { buffer: unknown; loop: boolean; loopStart: number; loopEnd: number; playbackRate: Param; start(when?: number, offset?: number, duration?: number): void; stop(): void }
interface AmbienceContext {
  currentTime: number;
  sampleRate: number;
  destination: unknown;
  createGain(): Gain;
  createBiquadFilter(): Filter;
  createStereoPanner(): Panner;
  createDynamicsCompressor(): Compressor;
  createBuffer(channels: number, length: number, rate: number): { getChannelData(channel: number): Float32Array };
  createBufferSource(): Source;
  decodeAudioData(data: ArrayBuffer): Promise<unknown>;
}

interface Layer { gain: Gain; lowpass: Filter; pan: Panner; source: Source | null }
interface Rig {
  context: AmbienceContext; master: Gain; nodes: Node[]; sources: Source[];
  bed: Layer; rain: Layer; spray: Layer;
  buffers: Map<AmbienceClipId, unknown | null>;
  decoding: Set<AmbienceClipId>;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

function buildRig(context: AmbienceContext, level: number): Rig {
  const nodes: Node[] = [], sources: Source[] = [];
  const keep = <T extends Node>(node: T) => { nodes.push(node); return node; };
  // Compresor y, detrás, un limitador: lo que suena junto (grada, lluvia, pistolas) no pasa del máximo.
  const limiter = keep(context.createDynamicsCompressor());
  limiter.threshold.value = -3; limiter.knee.value = 0; limiter.ratio.value = 20; limiter.attack.value = 0.001; limiter.release.value = 0.08;
  limiter.connect(context.destination);
  const compressor = keep(context.createDynamicsCompressor());
  compressor.threshold.value = -14; compressor.ratio.value = 4; compressor.attack.value = 0.005; compressor.release.value = 0.15;
  compressor.connect(limiter);
  const master = keep(context.createGain());
  master.gain.value = level * AMBIENCE_LEVEL;
  master.connect(compressor);
  const layer = (lowpassHz: number): Layer => {
    const lowpass = keep(context.createBiquadFilter()), gain = keep(context.createGain()), pan = keep(context.createStereoPanner());
    lowpass.type = 'lowpass'; lowpass.frequency.value = lowpassHz; gain.gain.value = 0;
    lowpass.connect(gain); gain.connect(pan); pan.connect(master);
    return { gain, lowpass, pan, source: null };
  };
  const bed = layer(14000), rain = layer(16000), spray = layer(9000);
  // Agua de las ruedas: ruido con la banda del rociado (generado, no hace falta archivo).
  const noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate), data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = keep(context.createBufferSource());
  source.buffer = noise; source.loop = true;
  const band = keep(context.createBiquadFilter());
  band.type = 'bandpass'; band.frequency.value = 2600; band.Q.value = 0.55;
  source.connect(band); band.connect(spray.lowpass);
  source.start();
  sources.push(source);
  spray.source = source;
  return { context, master, nodes, sources, bed, rain, spray, buffers: new Map(), decoding: new Set() };
}

export class AmbienceSound {
  /** Clips pedidos, en orden (cada uno una vez). */
  readonly requested: AmbienceClipId[] = [];
  /** Lo que suena ahora de cada capa (0: callada). */
  layers = { crowd: 0, rain: 0, spray: 0 };
  private rig: Rig | null = null;
  private bytes = new Map<AmbienceClipId, Promise<ArrayBuffer | null>>();
  private seen: CrowdState | null = null;
  /**
   * Paradas de tus coches, en tiempo de carrera. El tiempo de la parada solo llega una vez por segundo y a ×1 la carrera va
   * 2,2 veces más rápida que el reloj (una parada dura en pantalla poco más de un segundo): el inicio se toma del motor
   * (serviceStop) o del primer fotograma con el coche parado en su box, y los golpes se programan con el ritmo medido.
   */
  private stops = new Map<number, GunStop>();
  /** Golpes programados que aún no han sonado: en pausa o a ×4 se cancelan y, al seguir, se vuelven a programar. */
  private pendingGuns: PendingGun[] = [];
  /** Segundos de carrera por segundo real, medidos con los fotogramas (null: aún sin medir). */
  private raceRate: number | null = null;
  private lastClock: { race: number; now: number } | null = null;
  private swellAt = -Infinity;
  private live = false;
  private disposed = false;
  private sent = new WeakMap<Param, number>();
  private readonly cue: CueVoice;

  constructor(private readonly host: AmbienceHost, private readonly fetchClip: (url: string) => Promise<ArrayBuffer> = url => fetch(url).then(r => {
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    return r.arrayBuffer();
  })) {
    // Los avisos nuevos; la pistola, con el ambiente sonando, son los golpes de verdad (sin el tono de hoy encima).
    this.cue = (context, id, volume) => (id === 'pistola' ? this.live : playCue(context as unknown as CueContext, context.destination, id, context.currentTime, volume));
    host.cues = this.cue;
  }

  frame(f: EngineFrame) {
    const scene = f.scene;
    if (this.disposed || !scene) return;
    const ready = this.host.ready;
    const context = ready ? (this.host.soundContext() as unknown as AmbienceContext | null) : null;
    if (this.rig && context && this.rig.context !== context) this.stop();
    if (context && !this.rig) this.rig = buildRig(context, this.host.level);
    this.live = Boolean(context) && !f.paused && f.raceSpeed <= AMBIENCE_MAX_RACE_SPEED;
    const cars = f.cars as unknown as readonly AmbienceCar[];
    const ear: AmbienceEar = { view: f.view, mode: f.mode };
    // Lo que pasa se apunta siempre, para que nada suene tarde al volver de la pausa o de ×4.
    const state = { lightState: scene.lights, finished: scene.finished };
    const cheers = crowdEvents(this.seen, state);
    this.seen = state;
    const rig = this.rig;
    if (!rig) { this.layers = { crowd: 0, rain: 0, spray: 0 }; return; }
    this.measureRate(f.raceTimeSec, rig.context.currentTime);
    const guns = this.live ? this.trackStops(cars, scene.team, f.raceTimeSec) : [];
    // Los clips que hacen falta: el público si hay gradas, la lluvia si llueve donde está la cámara, la pistola si para un coche tuyo.
    const rainMm = rainAt(scene.rain, this.cameraT(scene.points, f.view.position));
    if (scene.stands.length) for (const id of ['publico-fondo', 'publico-ovacion', 'bocinas'] as const) this.need(rig, id, scene.base);
    if (rainMm > 0) this.need(rig, 'lluvia', scene.base);
    if (cars.some(car => car.team?.id === scene.team && car.pitStop?.isPitting)) this.need(rig, 'pistola', scene.base);
    this.startLoop(rig, rig.bed, 'publico-fondo');
    this.startLoop(rig, rig.rain, 'lluvia');

    const now = rig.context.currentTime;
    const crowd = crowdAt(scene.stands, ear);
    const since = now - this.swellAt;
    const swell = since >= 0 && since < SWELL_SEC * 4 ? Math.exp(-since / SWELL_SEC) * Math.min(1, since / 0.35) : 0;
    const followed = cars.find(car => car.id === f.followId && car.status !== 'out');
    const onboard = f.mode === 'a-bordo' && followed !== undefined;
    const water = followed ? scene.depthAt(followed.trackT ?? 0) : 0;
    const sprayAt = followed ? (onboard ? { gain: 1, lowpass: 9000, pan: 0 } : pointHeard({ x: followed.worldX, y: followed.worldY, z: 0.3 }, ear)) : null;
    const targets = this.live ? {
      crowd: LEVEL.bed * crowd.gain * (1 + swell),
      rain: LEVEL.lluvia * rainGain(rainIntensity(rainMm), f.mode),
      spray: sprayAt && followed ? LEVEL.spray * sprayGain(followed.currentSpeedKmh, water) * sprayAt.gain : 0,
    } : { crowd: 0, rain: 0, spray: 0 };
    this.layers = targets;
    this.set(rig.bed.gain.gain, targets.crowd, 0.08, now);
    this.set(rig.bed.lowpass.frequency, crowd.lowpass, 0.1, now);
    this.set(rig.bed.pan.pan, crowd.pan, 0.1, now);
    this.set(rig.rain.gain.gain, targets.rain, 0.25, now);
    // A bordo la lluvia suena más brillante (las gotas en el casco); desde lejos, más apagada.
    this.set(rig.rain.lowpass.frequency, f.mode === 'a-bordo' ? 16000 : f.mode === 'tv' || f.mode === 'persecucion' || f.mode === 'libre' ? 9000 : 5000, 0.2, now);
    this.set(rig.spray.gain.gain, targets.spray, 0.06, now);
    if (sprayAt) { this.set(rig.spray.lowpass.frequency, sprayAt.lowpass, 0.06, now); this.set(rig.spray.pan.pan, sprayAt.pan, 0.06, now); }
    this.set(rig.master.gain, this.host.level * AMBIENCE_LEVEL, 0.05, now);
    this.pendingGuns = this.pendingGuns.filter(gun => gun.at > now);
    if (!this.live) { this.holdGuns(); return; }

    // Ovación con bocinas, desde las gradas cercanas.
    if (cheers.length && crowd.gain > 0.02) {
      this.swellAt = now;
      this.shot(rig, 'publico-ovacion', null, now, LEVEL.ovacion * crowd.gain, crowd.pan, crowd.lowpass);
      for (const [k, delay] of HORNS) this.shot(rig, 'bocinas', k, now + delay, LEVEL.bocina * crowd.gain, clamp(crowd.pan * 1.4, -1, 1), crowd.lowpass);
    }
    // Pistolas: cada rueda su golpe, desde el box del coche.
    for (const { car, kind, ...hit } of guns) {
      const near = f.mode === 'a-bordo' && car.id === f.followId;
      const heard = near ? { gain: 0.8, pan: 0, lowpass: 7000 } : pointHeard({ x: car.worldX, y: car.worldY, z: 0.4 }, ear);
      const item = (hit.wheel % 3) + (kind === 'aprieta' ? 3 : 0);
      const at = now + hit.wait + hit.delay;
      const source = this.shot(rig, 'pistola', item, at, LEVEL.pistola * Math.min(1, heard.gain * 1.3), clamp((hit.wheel - 1.5) * 0.25 + heard.pan * 0.5, -1, 1),
        Math.max(1800, heard.lowpass), hit.wheel === 3 ? 1.06 : 1);
      if (source) this.pendingGuns.push({ car: car.id, kind, source, at });
    }
  }

  /** Al salir de la carrera: se para todo y vuelven los avisos de hoy. */
  dispose() {
    this.disposed = true;
    if (this.host.cues === this.cue) this.host.cues = null;
    this.live = false;
    this.stop();
  }

  /** Ritmo de la carrera (s de carrera por s real), suavizado; en pausa no se mide. */
  private measureRate(race: number, now: number) {
    const last = this.lastClock;
    this.lastClock = { race, now };
    if (!last) return;
    const dNow = now - last.now, dRace = race - last.race;
    if (dNow <= 0.004 || dNow > 1 || dRace <= 0) return;
    const rate = dRace / dNow;
    this.raceRate = this.raceRate === null ? rate : this.raceRate + (rate - this.raceRate) * Math.min(1, dNow / 0.4);
  }

  /**
   * Paradas de los coches del jugador: los golpes que tocan, cada uno con lo que falta para su momento (s reales). El inicio
   * de la parada sale del motor (serviceStop.start, exacto), del primer fotograma con el coche parado en su box o, si no hay
   * otra cosa, del tiempo de la parada; los momentos de aflojar y apretar se cuentan en tiempo de carrera.
   */
  private trackStops(cars: readonly AmbienceCar[], team: string | null | undefined, race: number) {
    const out: ({ car: AmbienceCar; wait: number } & ReturnType<typeof gunHits>[number])[] = [];
    const rate = this.raceRate ?? 1;
    for (const car of cars) {
      const pit = car.pitStop;
      if (!team || car.team?.id !== team || !pit?.isPitting) { this.stops.delete(car.id); continue; }
      const service = pit.serviceStop;
      const timer = pit.currentStopTimer ?? 0;
      const stopped = car.isInPitLane === true && car.currentSpeedKmh < 1 && !pit.waitingForBox;
      const known = this.stops.get(car.id);
      const seen: Omit<GunStop, 'planned'> | null = service
        ? { start: service.start, duration: service.duration, exact: true }
        : known ? null
        : stopped ? { start: race, duration: pit.stopDuration ?? 0, exact: false }
        : timer > 0 && pit.stopDuration ? { start: race - timer, duration: pit.stopDuration, exact: false }
        : null;
      let stop = known;
      if (seen && (!stop || (seen.exact && !stop.exact))) {
        // Otra parada, o el inicio exacto del motor que corrige el visto: lo que estaba programado y no ha sonado se rehace.
        const moved = !stop || Math.abs(stop.start - seen.start) > 0.3 || Math.abs(stop.duration - seen.duration) > 0.05;
        if (stop && moved) this.cancelGuns(car.id, stop);
        stop = { ...seen, planned: stop && !moved ? stop.planned : new Set() };
        if (moved && known) for (const kind of known.planned) if (this.pendingGuns.every(gun => gun.car !== car.id || gun.kind !== kind)) stop.planned.add(kind);
        this.stops.set(car.id, stop);
      }
      if (!stop) continue;
      if (!stop.duration && pit.stopDuration) stop.duration = pit.stopDuration;
      for (const hit of gunHits(0, stop.duration || LOOSEN_AT, stop.duration || LOOSEN_AT)) {
        if (stop.planned.has(hit.kind)) continue;
        const at = stop.start + (hit.kind === 'afloja' ? LOOSEN_AT : tightenAt(stop.duration));
        const wait = (at - race) / rate;
        if (wait < -GUN_LATE_SEC) continue;
        out.push({ car, ...hit, wait: Math.min(15, Math.max(0, wait)) });
      }
      for (const hit of out) if (hit.car === car) stop.planned.add(hit.kind);
      // Lo que ya pasó sin sonar no se vuelve a mirar.
      for (const kind of ['afloja', 'aprieta'] as const) {
        const at = stop.start + (kind === 'afloja' ? LOOSEN_AT : tightenAt(stop.duration));
        if (stop.duration && (at - race) / rate < -GUN_LATE_SEC) stop.planned.add(kind);
      }
    }
    return out;
  }

  /** Cancela los golpes de un coche que aún no han sonado y los deja por programar. */
  private cancelGuns(car: number, stop: GunStop) {
    this.pendingGuns = this.pendingGuns.filter(gun => {
      if (gun.car !== car) return true;
      try { gun.source.stop(); } catch { /* ya parada */ }
      stop.planned.delete(gun.kind);
      return false;
    });
  }

  /** En pausa o a ×4: los golpes que aún no han sonado se cancelan; al seguir, se vuelven a programar los que no han pasado. */
  private holdGuns() {
    for (const gun of this.pendingGuns) {
      try { gun.source.stop(); } catch { /* ya parada */ }
      this.stops.get(gun.car)?.planned.delete(gun.kind);
    }
    this.pendingGuns = [];
  }

  /** En qué punto de la vuelta (0..1) está la cámara: el del eje más cercano. */
  private cameraT(points: readonly { x: number; y: number }[], at: { x: number; y: number }): number {
    let best = Infinity, index = 0;
    for (let i = 0; i < points.length; i += 2) {
      const d = (points[i].x - at.x) ** 2 + (points[i].y - at.y) ** 2;
      if (d < best) { best = d; index = i; }
    }
    return points.length ? index / points.length : 0;
  }

  /** Pide un clip (una sola vez en toda la carrera) y lo prepara para el contexto de ahora. */
  private need(rig: Rig, id: AmbienceClipId, base: string) {
    let bytes = this.bytes.get(id);
    if (!bytes) {
      this.requested.push(id);
      bytes = this.fetchClip(`${base}${AMBIENCE_DIR}${AMBIENCE_CLIPS[id].file}`).catch(() => null);
      this.bytes.set(id, bytes);
    }
    if (rig.buffers.has(id) || rig.decoding.has(id)) return;
    rig.decoding.add(id);
    // decodeAudioData se queda con los bytes: se le da una copia, por si hay que volver a decodificar en otro contexto.
    void bytes.then(data => (data ? rig.context.decodeAudioData(data.slice(0)) : null)).catch(() => null)
      .then(buffer => { rig.buffers.set(id, buffer); rig.decoding.delete(id); });
  }

  /** Arranca un bucle en cuanto su clip está listo (repite el tramo de dentro del archivo). */
  private startLoop(rig: Rig, layer: Layer, id: AmbienceClipId) {
    const buffer = rig.buffers.get(id);
    if (layer.source || !buffer) return;
    const clip = AMBIENCE_CLIPS[id], source = rig.context.createBufferSource();
    source.buffer = buffer; source.loop = true;
    if (clip.loop) { source.loopStart = clip.loop.start; source.loopEnd = clip.loop.end; }
    source.connect(layer.lowpass);
    source.start(rig.context.currentTime, clip.loop?.start ?? 0);
    rig.nodes.push(source); rig.sources.push(source);
    layer.source = source;
  }

  /** Un golpe suelto: la ovación entera o un trozo (sprite) de las bocinas o de la pistola. */
  private shot(rig: Rig, id: AmbienceClipId, item: number | null, when: number, level: number, pan: number, lowpassHz: number, rate = 1) {
    const buffer = rig.buffers.get(id);
    if (!buffer || level <= 0) return;
    const c = rig.context, source = c.createBufferSource(), lowpass = c.createBiquadFilter(), gain = c.createGain(), panner = c.createStereoPanner();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    lowpass.type = 'lowpass'; lowpass.frequency.value = lowpassHz;
    gain.gain.value = level; panner.pan.value = pan;
    source.connect(lowpass); lowpass.connect(gain); gain.connect(panner); panner.connect(rig.master);
    const sprite = item === null ? null : AMBIENCE_CLIPS[id].sprite?.[item % (AMBIENCE_CLIPS[id].sprite?.length ?? 1)];
    if (sprite) source.start(when, sprite.start, sprite.dur); else source.start(when, 0);
    rig.nodes.push(source, lowpass, gain, panner);
    return source;
  }

  /** Manda un valor a un parámetro con una curva suave, solo si ha cambiado de verdad. */
  private set(param: Param, value: number, tau: number, now: number) {
    const last = this.sent.get(param);
    if (last !== undefined && Math.abs(value - last) <= 0.002 * Math.max(1, Math.abs(value))) return;
    this.sent.set(param, value);
    param.setTargetAtTime(value, now, tau);
  }

  private stop() {
    const rig = this.rig;
    this.rig = null;
    if (!rig) return;
    rig.master.gain.setTargetAtTime(0, rig.context.currentTime, 0.02);
    setTimeout(() => {
      for (const source of rig.sources) try { source.stop(); } catch { /* ya parada */ }
      for (const node of rig.nodes) node.disconnect();
    }, 120);
  }
}
