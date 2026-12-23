/**
 * [AV6] Cómo suenan los fuegos (maqueta docs/design/av6-fuegos/index.html, aprobada el 22/12/2026): tres sonidos generados
 * muestra a muestra (el estallido, el golpe del mortero y el crepitar), sin ningún archivo, que llegan tarde y más apagados
 * cuanto más lejos revientan. Lo carga la capa de los fuegos (fireworksLayer.ts) al final de la carrera y solo si puede sonar.
 */
import type { P3, Show } from '../scene3d/fireworkShow';

export type Blast = 'estallido' | 'mortero' | 'crepitar';
/** m/s: un estallido a 250 m se oye 0,7 s después de verse. */
const SOUND_SPEED = 343;
/** Lo que dura cada sonido (s) y cuántas variantes hay. */
const BLASTS: Record<Blast, { seconds: number; takes: number }> = { estallido: { seconds: 2.6, takes: 3 }, mortero: { seconds: 1.5, takes: 3 }, crepitar: { seconds: 2.6, takes: 2 } };

/** Las muestras de un sonido (−1..1). Sin Web Audio: así se prueban en Node. */
export function blastSamples(id: Blast, rate: number, seed = 1): Float32Array {
  let a = seed * 7919; const rand = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const n = Math.round(BLASTS[id].seconds * rate), out = new Float32Array(n), pole = (hz: number) => 1 - Math.exp((-2 * Math.PI * hz) / rate);
  let phase = 0, lp = 0, low1 = 0, low2 = 0, hp = 0, mid = 0, click = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate, x = rand() * 2 - 1;
    if (id === 'estallido') {
      // El golpe grave que baja de tono, el chasquido que se apaga y el trueno que rueda detrás.
      phase += (2 * Math.PI * (36 + (74 + seed * 9) * Math.exp(-t / 0.055))) / rate;
      lp += (x - lp) * pole(260 + 3400 * Math.exp(-t / 0.05)); low1 += (x - low1) * pole(150); low2 += (low1 - low2) * pole(150);
      hp += (x - hp) * pole(900); mid += (hp - mid) * pole(260);
      out[i] = Math.sin(phase) * 0.62 * Math.exp(-t / 0.2) + lp * 2 * Math.exp(-t / 0.15) + (hp - mid) * 2.1 * Math.min(1, t / 0.02) * Math.exp(-t / 0.42) + low2 * 4.5 * Math.min(1, t / 0.05) * Math.exp(-t / 0.7);
    } else if (id === 'mortero') {
      phase += (2 * Math.PI * (44 + 52 * Math.exp(-t / 0.03))) / rate; lp += (x - lp) * pole(420); hp += (x - hp) * pole(2600);
      out[i] = Math.sin(phase) * 0.7 * Math.exp(-t / 0.07) + lp * 2.2 * Math.exp(-t / 0.07) + (x - hp) * 0.13 * Math.min(1, t / 0.12) * Math.exp(-t / 0.42);
    } else {
      // Chispas sueltas, cada vez menos.
      if (rand() < ((130 * Math.exp(-t / 0.95)) * Math.min(1, t / 0.25)) / rate) click = 0.35 + rand() * 0.65; click *= Math.exp(-1 / (0.0011 * rate)); hp += (x - hp) * pole(1700);
      out[i] = (x - hp) * click;
    }
  }
  let peak = 0; for (const v of out) peak = Math.max(peak, Math.abs(v)); const fade = Math.round(0.08 * rate);
  for (let i = 0; i < n; i++) out[i] = Math.tanh((out[i] / peak) * 1.4) / Math.tanh(1.4) * 0.9 * Math.min(1, (n - 1 - i) / fade);
  return out;
}

/** Dónde está la cámara y hacia dónde le queda la derecha. */
export interface Ear { position: P3; right: P3 }
export interface Heard { blast: Blast; /** Segundos del espectáculo en que llega al oído. */ at: number; gain: number; lowpass: number; pan: number }
/** Cómo llega un lanzamiento a la cámara: cuándo, cuánto y con qué filtro (el aire se come los agudos). */
export function hear(show: Show, i: number, ear: Ear): Heard[] {
  const l = show.launches[i], dx = l.at.x - ear.position.x, dy = l.at.y - ear.position.y, dz = l.at.z - ear.position.z, d = Math.max(20, Math.hypot(dx, dy, dz));
  const put = (blast: Blast, at: number, level: number): Heard => ({ blast, at: at + d / SOUND_SPEED, gain: level * Math.min(1, (150 / d) ** 0.85), lowpass: Math.max(700, 15000 * Math.exp(-d / 330)), pan: Math.max(-1, Math.min(1, (dx * ear.right.x + dy * ear.right.y + dz * ear.right.z) / d)) * 0.6 });
  if (l.plane) return [put('mortero', l.t, l.kind === 'abanico' ? 0.35 : 0.6)];
  const boom = put('estallido', l.t, 0.62 * (l.size / 50) ** 0.8);
  return l.kind === 'sauce' || l.kind === 'palmera' ? [boom, put('crepitar', l.t + 0.7, 0.4)] : [boom];
}

/** Volumen de los fuegos con el sonido alto, junto a los motores y al público. */
const FIREWORKS_LEVEL = 0.6;
/** Como mucho, estos golpes en cada décima de segundo: una fila de siete no son siete truenos. */
const PER_TENTH = 4;
/** Lo más tarde que llega un golpe (s): desde la vista general de un circuito largo, a varios kilómetros. */
export const LAST_BANG = 20;
/** Con esta frecuencia de muestreo bastan: el aire ya se come los agudos, y se generan sin dar tirones. */
const RATE = 24000;

export interface FireworksSound {
  /** Genera un sonido por llamada; true cuando ya están todos. */
  prepare(): boolean;
  /** Hace sonar lo que llega al oído en el segundo `t`. `level`: el volumen elegido (0..1). */
  frame(show: Show, t: number, ear: Ear, level: number): void;
  stop(): void;
}
export function createFireworksSound(ctx: BaseAudioContext, dest: AudioNode): FireworksSound {
  const bank: Record<Blast, AudioBuffer[]> = { estallido: [], mortero: [], crepitar: [] }, ids = Object.keys(BLASTS) as Blast[];
  // Todo pasa por un limitador; detrás, el volumen elegido.
  const master = ctx.createGain(), limit = ctx.createDynamicsCompressor(), out = ctx.createGain(); master.gain.value = 0.9; out.gain.value = 0;
  limit.threshold.value = -14; limit.knee.value = 8; limit.ratio.value = 10; limit.attack.value = 0.004; limit.release.value = 0.22;
  master.connect(limit); limit.connect(out); out.connect(dest);
  // El eco de las gradas y los edificios.
  const send = ctx.createGain(), echo = ctx.createDelay(1), dull = ctx.createBiquadFilter(), back = ctx.createGain(); send.gain.value = 0.3; echo.delayTime.value = 0.37; dull.type = 'lowpass'; dull.frequency.value = 900; back.gain.value = 0.36;
  send.connect(echo); echo.connect(dull); dull.connect(back); back.connect(echo); dull.connect(limit);
  let played = new Set<string>(), slots = new Map<number, number>(), last = -Infinity; const live = new Set<AudioBufferSourceNode>();
  const forget = () => { played = new Set(); slots = new Map(); };
  const prepare = () => {
    const id = ids.find(x => bank[x].length < BLASTS[x].takes); if (!id) return true;
    const rate = Math.min(RATE, ctx.sampleRate), s = blastSamples(id, rate, bank[id].length + 1), b = ctx.createBuffer(1, s.length, rate); b.getChannelData(0).set(s); bank[id].push(b);
    return false;
  };
  return {
    prepare,
    frame(show, t, ear, level) {
      out.gain.setTargetAtTime(level * FIREWORKS_LEVEL, ctx.currentTime, 0.05);
      if (t < last || t > last + 1) forget(); last = t;
      if (!prepare()) return;
      show.launches.forEach((l, i) => {
        if (l.t > t + 0.1 || l.t < t - LAST_BANG) return;
        for (const h of hear(show, i, ear)) {
          const key = `${l.t}|${l.seed}|${h.blast}`; if (played.has(key) || h.at > t + 0.12) continue; played.add(key); if (h.at < t - 0.3) continue;
          const slot = Math.floor(h.at * 10), n = slots.get(slot) ?? 0; if (n >= PER_TENTH) continue; slots.set(slot, n + 1);
          const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner(), list = bank[h.blast];
          src.buffer = list[(l.seed + i) % list.length]; src.playbackRate.value = 0.88 + (l.seed % 25) / 100; f.type = 'lowpass'; f.frequency.value = h.lowpass; g.gain.value = h.gain; p.pan.value = h.pan;
          src.connect(f); f.connect(g); g.connect(p); p.connect(master); p.connect(send); live.add(src); src.onended = () => { live.delete(src); p.disconnect(); }; src.start(ctx.currentTime + Math.max(0, h.at - t));
        }
      });
    },
    stop() { live.forEach(s => { try { s.stop(); } catch { /* ya había acabado */ } }); live.clear(); forget(); last = -Infinity; },
  };
}
