// [AV1, 18/12/2026] Sonido de los motores en carrera, generado en el navegador (sin archivos de audio).
// Sobre el contexto de audio de T4.16 monta una voz por coche que suena (engineVoice.worklet.js, en el hilo de audio)
// con su filtro, volumen y lado; el viento a bordo; un eco barato hecho con retardos, y un compresor. Se carga aparte
// (engineSoundLoader.ts) la primera vez que puede sonar. Reglas del Sprint 21 y decisiones del usuario («Sí, empieza»):
//  - sigue el nivel de sonido de hoy (apagado, bajo, alto); apagado, ni hay contexto ni se carga este módulo;
//  - calla en pausa, con la página oculta, a ×4 y ×8 (los avisos siguen) y al salir de la carrera, y entonces las
//    voces dejan de calcular;
//  - suenan como mucho tres coches (el seguido y los dos más cercanos a la cámara); uno con la calidad gráfica baja.
import voiceUrl from './engineVoice.worklet.js?worker&url';
import type { AudioContextLike } from './AudioEngine';
import type { CameraMode3D, CameraView, ShownCamera, V3 } from '../scene3d/cameras';
import { MAX_VOICES, REVERB, earCar, hearCar, pickVoices, trackThrottle, windFor } from './engineMix';
import type { Ear, SoundCar, Throttle } from './engineMix';
import type { AmbienceScene, AmbienceSound } from './AmbienceSound';

/** Volumen de los motores con el sonido alto: los avisos y la radio tienen que oírse por encima. */
export const ENGINE_LEVEL = 0.5;
/** Velocidad de carrera más alta a la que suenan los motores (decisión del usuario: callan a ×4 y ×8). */
export const ENGINE_MAX_RACE_SPEED = 2;
/** Parte de lo mandado al eco que entra en cada peine (cuatro peines con realimentación). */
const REVERB_TRIM = 0.3;
/** Peines del eco: retardo (s) y lado. */
const COMBS: ReadonlyArray<readonly [number, number]> = [[0.0297, -0.6], [0.0371, 0.6], [0.0411, -0.6], [0.0437, 0.6]];

/** Lo que el sonido de los motores usa del motor de audio (AudioEngine lo cumple). */
export interface EngineHost { readonly ready: boolean; readonly level: number; soundContext(): AudioContextLike | null }

/** Lo que se oye: la cámara, ya sin la multicámara. */
export type HeardFrame = Omit<EngineFrame, 'mode'> & { mode: ShownCamera };
/** Un fotograma de la carrera tal como lo oye la cámara 3D. */
export interface EngineFrame {
  cars: readonly SoundCar[];
  view: CameraView;
  mode: CameraMode3D;
  followId: number | null;
  raceTimeSec: number;
  raceSpeed: number;
  paused: boolean;
  lowQuality: boolean;
  /** [AV2] Lo que oye el ambiente (gradas, lluvia, paradas); sin esto solo suenan los motores. */
  scene?: AmbienceScene;
}

// Lo que se usa de la Web Audio API (así se prueba con un contexto simulado).
interface Param { value: number; setValueAtTime(v: number, t: number): unknown; setTargetAtTime(v: number, t: number, c: number): unknown; cancelScheduledValues(t: number): unknown }
interface Node { connect(target: unknown): unknown; disconnect(): void }
interface VoiceNode extends Node { parameters: { get(name: string): Param | undefined }; port: { postMessage(message: unknown): void } }
interface Gain extends Node { gain: Param }
interface Filter extends Node { type: string; frequency: Param; Q: Param; gain: Param }
interface Panner extends Node { pan: Param }
interface Source extends Node { buffer: unknown; loop: boolean; start(): void; stop(): void }
export interface EngineContext {
  currentTime: number;
  sampleRate: number;
  destination: unknown;
  audioWorklet?: { addModule(url: string): Promise<void> };
  createGain(): Gain;
  createBiquadFilter(): Filter;
  createStereoPanner(): Panner;
  createDelay(maxSec: number): Node & { delayTime: Param };
  createDynamicsCompressor(): Node & { threshold: Param; ratio: Param; attack: Param; release: Param };
  createBuffer(channels: number, length: number, rate: number): { getChannelData(channel: number): Float32Array };
  createBufferSource(): Source;
}
export type CreateVoice = (context: EngineContext, seed: number) => VoiceNode;

const workletVoice: CreateVoice = (context, seed) => new AudioWorkletNode(context as unknown as BaseAudioContext, 'motor-v6',
  { numberOfInputs: 0, outputChannelCount: [1], processorOptions: { seed } }) as unknown as VoiceNode;

/** El módulo de la voz, una vez por contexto. */
const modules = new WeakMap<object, Promise<boolean>>();

interface Slot {
  voice: VoiceNode; rpm: Param; load: Param; pitch: Param; cut: Param;
  lowpass: Filter; shelf: Filter; gain: Gain; pan: Panner;
  carId: number | null; freeAt: number; fresh: boolean;
}
interface Rig { context: EngineContext; master: Gain; send: Gain; windGain: Gain; wind: Source; slots: Slot[]; nodes: Node[] }

function buildRig(context: EngineContext, voices: number, createVoice: CreateVoice): Rig {
  const nodes: Node[] = [];
  const keep = <T extends Node>(node: T) => { nodes.push(node); return node; };
  const compressor = keep(context.createDynamicsCompressor());
  compressor.threshold.value = -12; compressor.ratio.value = 4; compressor.attack.value = 0.005; compressor.release.value = 0.15;
  compressor.connect(context.destination);
  const master = keep(context.createGain());
  master.gain.value = 0;
  master.connect(compressor);
  // Eco barato: cuatro peines (retardo con realimentación y un filtro que lo apaga), dos a cada lado.
  const send = keep(context.createGain());
  send.gain.value = 0;
  for (const [sec, side] of COMBS) {
    const delay = keep(context.createDelay(0.1));
    delay.delayTime.value = sec;
    const damp = keep(context.createBiquadFilter());
    damp.type = 'lowpass'; damp.frequency.value = 3200;
    const feedback = keep(context.createGain());
    feedback.gain.value = 0.72;
    const out = keep(context.createStereoPanner());
    out.pan.value = side;
    send.connect(delay); delay.connect(damp); damp.connect(feedback); feedback.connect(delay); damp.connect(out); out.connect(master);
  }
  const slots = Array.from({ length: voices }, (_, k): Slot => {
    const voice = keep(createVoice(context, 7 + k * 13));
    const lowpass = keep(context.createBiquadFilter());
    lowpass.type = 'lowpass'; lowpass.Q.value = 0.5; lowpass.frequency.value = 9000;
    const shelf = keep(context.createBiquadFilter());
    shelf.type = 'highshelf'; shelf.frequency.value = 2400; shelf.gain.value = 0;
    const gain = keep(context.createGain());
    gain.gain.value = 0;
    const pan = keep(context.createStereoPanner());
    voice.connect(lowpass); lowpass.connect(shelf); shelf.connect(gain); gain.connect(pan); pan.connect(master); pan.connect(send);
    const param = (name: string) => voice.parameters.get(name) as Param;
    return { voice, rpm: param('rpm'), load: param('carga'), pitch: param('tono'), cut: param('corte'), lowpass, shelf, gain, pan, carId: null, freeAt: -1, fresh: false };
  });
  // Viento a bordo: ruido filtrado que sube con la velocidad.
  const noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const wind = keep(context.createBufferSource());
  wind.buffer = noise; wind.loop = true;
  const windFilter = keep(context.createBiquadFilter());
  windFilter.type = 'bandpass'; windFilter.frequency.value = 700; windFilter.Q.value = 0.6;
  const windGain = keep(context.createGain());
  windGain.gain.value = 0;
  wind.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
  wind.start();
  return { context, master, send, windGain, wind, slots, nodes };
}

export class EngineSound {
  private rig: Rig | null = null;
  /** Contexto cuyo módulo de voz se está cargando. */
  private building: EngineContext | null = null;
  private throttles = new Map<number, Throttle>();
  private sent = new WeakMap<Param, number>();
  private lastTime = -1;
  private lastEye: V3 | null = null;
  private lastMode: ShownCamera | null = null;
  private velocity: V3 = { x: 0, y: 0, z: 0 };
  private disposed = false;
  /** [AV2] El ambiente (público, lluvia, pistolas): se carga aparte la primera vez que puede sonar. */
  private ambience: AmbienceSound | null = null;
  private ambienceAsked = false;

  constructor(private readonly host: EngineHost, private readonly createVoice: CreateVoice = workletVoice,
    private readonly loadAmbience: () => Promise<{ AmbienceSound: typeof AmbienceSound }> = () => import('./AmbienceSound')) {}

  /** Coches que suenan ahora (para las pruebas). */
  get sounding(): number[] { return (this.rig?.slots ?? []).flatMap(slot => (slot.carId === null ? [] : [slot.carId])); }
  /** Voces montadas (0: callado). */
  get voices(): number { return this.rig?.slots.length ?? 0; }

  frame(given: EngineFrame) {
    if (this.disposed) return;
    // [DC8] La multicámara suena como la de persecución: es su imagen grande.
    const f: HeardFrame = given.mode === 'multicamara' ? { ...given, mode: 'persecucion' } : given as HeardFrame;
    this.ambienceFrame(f);
    const live = this.host.ready && !f.paused && f.raceSpeed <= ENGINE_MAX_RACE_SPEED;
    const context = live ? (this.host.soundContext() as unknown as EngineContext | null) : null;
    const voices = f.lowQuality ? 1 : MAX_VOICES;
    // Apagado, pausa, ×4 u ×8, contexto nuevo (se cerró al salir) o cambio de calidad: fuera las voces.
    if (this.rig && (this.rig.context !== context || this.rig.slots.length !== voices)) this.stop();
    if (!context) { this.building = null; return; }
    if (!this.rig) { this.start(context, voices); return; }
    this.update(this.rig, f);
  }

  /** Al salir de la carrera: las voces se paran y el hilo de audio deja de calcularlas. */
  dispose() {
    this.disposed = true;
    this.ambience?.dispose();
    this.ambience = null;
    this.stop();
  }

  /** [AV2] El ambiente va con los motores: mismo contexto, mismas reglas; si no carga, los motores siguen. */
  private ambienceFrame(f: HeardFrame) {
    if (!f.scene) return;
    if (this.ambience) { this.ambience.frame(f); return; }
    if (this.ambienceAsked || !this.host.ready) return;
    this.ambienceAsked = true;
    this.loadAmbience().then(mod => { if (!this.disposed) this.ambience = new mod.AmbienceSound(this.host); }, () => { /* sin ambiente: los motores siguen */ });
  }

  private start(context: EngineContext, voices: number) {
    if (this.building === context || !context.audioWorklet) return;
    this.building = context;
    let ready = modules.get(context);
    if (!ready) {
      ready = context.audioWorklet.addModule(voiceUrl).then(() => true, () => false);
      modules.set(context, ready);
    }
    void ready.then(ok => {
      if (this.building !== context) return;
      this.building = null;
      if (ok && !this.disposed && !this.rig) this.rig = buildRig(context, voices, this.createVoice);
    });
  }

  private stop() {
    const rig = this.rig;
    this.rig = null;
    this.building = null;
    this.throttles.clear();
    this.lastEye = null;
    if (!rig) return;
    rig.master.gain.setTargetAtTime(0, rig.context.currentTime, 0.02);
    const end = () => {
      for (const slot of rig.slots) slot.voice.port.postMessage('fin');
      try { rig.wind.stop(); } catch { /* ya parado */ }
      for (const node of rig.nodes) node.disconnect();
    };
    setTimeout(end, 120);
  }

  /** Manda un valor a un parámetro con una curva suave, solo si ha cambiado de verdad. */
  private set(param: Param, value: number, tau: number, now: number) {
    const last = this.sent.get(param);
    if (last !== undefined && Math.abs(value - last) <= 0.002 * Math.max(1, Math.abs(value))) return;
    this.sent.set(param, value);
    param.setTargetAtTime(value, now, tau);
  }

  private update(rig: Rig, f: HeardFrame) {
    const now = rig.context.currentTime;
    const dt = this.lastTime < 0 ? 0 : Math.min(0.25, Math.max(0, f.raceTimeSec - this.lastTime));
    this.lastTime = f.raceTimeSec;
    // Velocidad de la cámara (m/s de carrera). Un cambio de cámara o un salto de más de 120 m/s es un corte de plano:
    // se toma parada.
    const eye = f.view.position;
    if (this.lastEye && dt > 0) {
      const vx = (eye.x - this.lastEye.x) / dt, vy = (eye.y - this.lastEye.y) / dt, vz = (eye.z - this.lastEye.z) / dt;
      const cut = f.mode !== this.lastMode || Math.hypot(vx, vy, vz) > 120;
      const v = this.velocity;
      this.velocity = cut ? { x: 0, y: 0, z: 0 } : { x: v.x + (vx - v.x) * 0.3, y: v.y + (vy - v.y) * 0.3, z: v.z + (vz - v.z) * 0.3 };
    }
    this.lastEye = { ...eye };
    this.lastMode = f.mode;
    const ear: Ear = { view: f.view, velocity: this.velocity, mode: f.mode, followId: f.followId };
    const cars = f.cars.map(earCar);
    const chosen = pickVoices(cars, ear, rig.slots.length, new Set(this.sounding));
    // Un coche que ya sonaba sigue en su voz; los nuevos van a voces que llevan 0,15 s calladas (sin saltos de vueltas).
    for (const slot of rig.slots) {
      if (slot.carId !== null && !chosen.some(car => car.id === slot.carId)) { slot.carId = null; slot.freeAt = now; this.set(slot.gain.gain, 0, 0.04, now); }
    }
    for (const car of chosen) {
      if (rig.slots.some(slot => slot.carId === car.id)) continue;
      const slot = rig.slots.find(s => s.carId === null && now - s.freeAt >= 0.15);
      if (slot) { slot.carId = car.id; slot.fresh = true; }
    }
    for (const slot of rig.slots) {
      const car = slot.carId === null ? undefined : chosen.find(c => c.id === slot.carId);
      if (!car) continue;
      const step = trackThrottle(this.throttles.get(car.id), car.speedKmh, car.rpm, dt);
      this.throttles.set(car.id, step.state);
      const heard = hearCar(car, ear);
      // Cambio de marcha hacia arriba: las vueltas caen de golpe y hay un corte de encendido de 45 ms.
      if (slot.fresh || step.upshift) {
        slot.rpm.cancelScheduledValues(now);
        slot.rpm.setValueAtTime(car.rpm, now);
        this.sent.set(slot.rpm, car.rpm);
      } else this.set(slot.rpm, car.rpm, 0.03, now);
      if (step.upshift) { slot.cut.setValueAtTime(1, now); slot.cut.setValueAtTime(0, now + 0.045); }
      this.set(slot.load, step.load, 0.03, now);
      this.set(slot.pitch, heard.pitch, 0.05, now);
      this.set(slot.gain.gain, heard.gain, 0.05, now);
      this.set(slot.lowpass.frequency, heard.lowpass, 0.05, now);
      this.set(slot.pan.pan, heard.pan, 0.05, now);
      this.set(slot.shelf.gain, heard.onboard ? 5 : 0, 0.05, now);
      slot.fresh = false;
    }
    for (const id of this.throttles.keys()) if (!chosen.some(car => car.id === id)) this.throttles.delete(id);
    const followed = cars.find(car => car.id === f.followId);
    this.set(rig.windGain.gain, followed ? windFor(f.mode, followed.speedKmh) : 0, 0.1, now);
    this.set(rig.send.gain, REVERB[f.mode] * REVERB_TRIM, 0.1, now);
    this.set(rig.master.gain, this.host.level * ENGINE_LEVEL, 0.05, now);
  }
}
