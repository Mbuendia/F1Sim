// [AV2, 18/12/2026] Los avisos nuevos, generados en el navegador (decisión del usuario: siguen sin grabación, con un sonido
// más trabajado): el semáforo y la salida como un cronómetro, la radio con banda de teléfono, las banderas y el Safety Car
// como campanas, la bandera roja como una alarma y la meta como una fanfarria. Son los de la maqueta aprobada
// (docs/design/av2-sonido/, «Ahora»), al nivel de los tonos de T4.16 (pico 0,25 con el sonido alto). Van en el trozo
// del ambiente: hasta que se carga el sonido de carrera suenan los tonos de hoy. La pistola no está aquí: con el ambiente
// suenan los golpes de verdad (AmbienceSound.ts).
import type { SoundId } from './sounds';

/** Pico de cada aviso con el sonido alto: el de los tonos de T4.16. */
export const CUE_PEAK = 0.25;

interface Param { value: number; setValueAtTime(v: number, t: number): unknown; linearRampToValueAtTime(v: number, t: number): unknown; exponentialRampToValueAtTime(v: number, t: number): unknown }
interface Node { connect(target: unknown): unknown }
/** Lo que los avisos usan de la Web Audio API (así se prueban con un contexto simulado). */
export interface CueContext {
  sampleRate: number;
  createGain(): Node & { gain: Param };
  createOscillator(): Node & { type: string; frequency: Param; start(t: number): void; stop(t: number): void };
  createBiquadFilter(): Node & { type: string; frequency: Param; Q: Param };
  createWaveShaper(): Node & { curve: Float32Array | null };
  createBuffer(channels: number, length: number, rate: number): { getChannelData(channel: number): Float32Array };
  createBufferSource(): Node & { buffer: unknown; start(t: number): void; stop(t: number): void };
}

const noises = new WeakMap<object, unknown>();
function noise(context: CueContext): unknown {
  let buffer = noises.get(context);
  if (!buffer) {
    const b = context.createBuffer(1, Math.round(context.sampleRate * 0.5), context.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noises.set(context, (buffer = b));
  }
  return buffer;
}

/** Saturación suave de la radio. */
let shaper: Float32Array | null = null;
const radioCurve = () => shaper ?? (shaper = Float32Array.from({ length: 1024 }, (_, i) => Math.tanh(2.2 * (i / 1023 * 2 - 1))));

function osc(context: CueContext, dest: unknown, type: string, frequency: number, level: number, start: number, end: number) {
  const o = context.createOscillator(), g = context.createGain();
  o.type = type;
  o.frequency.setValueAtTime(frequency, start);
  g.gain.value = level;
  o.connect(g); g.connect(dest);
  o.start(start); o.stop(end + 0.02);
}

/** Pitido de cronómetro: limpio, con su octava suave. */
function beep(context: CueContext, dest: unknown, frequency: number, when: number, dur: number, level: number) {
  const g = context.createGain();
  g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(level, when + 0.003);
  g.gain.setValueAtTime(level, when + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0005, when + dur);
  g.connect(dest);
  osc(context, g, 'sine', frequency, 1, when, when + dur);
  osc(context, g, 'sine', frequency * 2, 0.18, when, when + dur);
}

/** Golpe de campana: la nota, un parcial inarmónico y caída exponencial. */
function bell(context: CueContext, dest: unknown, frequency: number, when: number, dur: number, level: number) {
  const g = context.createGain();
  g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(level, when + 0.004); g.gain.exponentialRampToValueAtTime(0.0005, when + dur);
  g.connect(dest);
  for (const [mult, part] of [[1, 1], [2.76, 0.28], [2, 0.12]]) osc(context, g, 'sine', frequency * mult, part, when, when + dur);
}

/** Ráfaga de ruido filtrado (clic de la radio, chasquido del semáforo). */
function burst(context: CueContext, dest: unknown, when: number, dur: number, level: number, frequency: number, q: number) {
  const src = context.createBufferSource(), bp = context.createBiquadFilter(), g = context.createGain();
  src.buffer = noise(context);
  bp.type = 'bandpass'; bp.frequency.value = frequency; bp.Q.value = q;
  g.gain.setValueAtTime(level, when); g.gain.exponentialRampToValueAtTime(0.0005, when + dur);
  src.connect(bp); bp.connect(g); g.connect(dest);
  src.start(when); src.stop(when + dur + 0.02);
}

/**
 * Suena el aviso nuevo `id` en `destination` a partir de `when`, con el volumen elegido (0..1). Devuelve false si el
 * aviso no se genera aquí (la pistola).
 */
export function playCue(context: CueContext, destination: unknown, id: SoundId, when: number, volume: number): boolean {
  const L = CUE_PEAK * volume;
  switch (id) {
    case 'semaforo':
      beep(context, destination, 1000, when, 0.16, L);
      burst(context, destination, when, 0.006, 0.08 * volume, 4000, 0.8);
      return true;
    case 'salida':
      beep(context, destination, 1500, when, 0.42, L * 0.85);
      return true;
    case 'radio': {
      // Radio del equipo: banda estrecha de teléfono, un clic, el pitido y un poco de ruido de radio detrás.
      const hp = context.createBiquadFilter(), lp = context.createBiquadFilter(), sh = context.createWaveShaper(), out = context.createGain();
      hp.type = 'highpass'; hp.frequency.value = 420;
      lp.type = 'lowpass'; lp.frequency.value = 3000;
      sh.curve = radioCurve();
      out.gain.value = 0.6;
      hp.connect(lp); lp.connect(sh); sh.connect(out); out.connect(destination);
      burst(context, hp, when, 0.012, L, 2000, 0.7);
      beep(context, hp, 1420, when + 0.02, 0.09, L * 0.9);
      burst(context, hp, when + 0.11, 0.16, L * 0.28, 1800, 0.5);
      return true;
    }
    case 'bandera-amarilla':
      bell(context, destination, 1318, when, 0.55, L * 0.9);
      bell(context, destination, 1047, when + 0.24, 0.7, L * 0.9);
      return true;
    case 'safety-car':
      [784, 988, 1175].forEach((f, i) => bell(context, destination, f, when + i * 0.15, 0.5, L * 0.8));
      [1175, 988].forEach((f, i) => bell(context, destination, f, when + 0.5 + i * 0.15, 0.55, L * 0.8));
      return true;
    case 'bandera-roja':
      // Alarma: tres pulsos cuadrados que caen un poco, sin los agudos.
      for (let i = 0; i < 3; i++) {
        const s = when + i * 0.3, o = context.createOscillator(), f = context.createBiquadFilter(), g = context.createGain();
        o.type = 'square'; o.frequency.setValueAtTime(440, s); o.frequency.linearRampToValueAtTime(415, s + 0.22);
        f.type = 'lowpass'; f.frequency.value = 1700;
        g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(L * 0.5, s + 0.01); g.gain.setValueAtTime(L * 0.5, s + 0.18); g.gain.linearRampToValueAtTime(0, s + 0.22);
        o.connect(f); f.connect(g); g.connect(destination);
        o.start(s); o.stop(s + 0.24);
      }
      return true;
    case 'bandera-verde':
      bell(context, destination, 880, when, 0.45, L * 0.9);
      bell(context, destination, 1318, when + 0.14, 0.65, L * 0.9);
      return true;
    case 'meta':
      // Fanfarria corta: notas de metal (diente de sierra con el filtro que se abre) y el acorde final más largo.
      [[523, 0], [659, 0.13], [784, 0.26], [1047, 0.39]].forEach(([note, delay], i) => {
        const s = when + delay, dur = i === 3 ? 0.9 : 0.16;
        for (const f of i === 3 ? [note, note * 1.26, note * 1.5] : [note]) {
          const o = context.createOscillator(), fl = context.createBiquadFilter(), g = context.createGain();
          o.type = 'sawtooth'; o.frequency.setValueAtTime(f, s);
          fl.type = 'lowpass'; fl.Q.value = 1;
          fl.frequency.setValueAtTime(600, s); fl.frequency.linearRampToValueAtTime(3200, s + 0.06); fl.frequency.exponentialRampToValueAtTime(900, s + dur);
          g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(L * 0.5, s + 0.02); g.gain.setValueAtTime(L * 0.5, s + dur * 0.7); g.gain.linearRampToValueAtTime(0, s + dur);
          o.connect(fl); fl.connect(g); g.connect(destination);
          o.start(s); o.stop(s + dur + 0.02);
        }
      });
      return true;
    default:
      return false;
  }
}
