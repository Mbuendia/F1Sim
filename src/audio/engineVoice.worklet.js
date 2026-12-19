// [AV1, 18/12/2026] Voz de un motor V6 turbo de cuatro tiempos, generada muestra a muestra en el hilo de audio.
// Modelo: seis explosiones por ciclo (un ciclo = dos vueltas del cigüeñal, así que suenan rpm/20 por segundo), cada una
// con su fuerza propia y un poco de azar; pasan por el escape (un tubo que resuena) y por cuatro resonancias fijas; se
// saturan más cuanto más se pisa; encima, el silbido del turbo. Sin archivos: todo sale de aquí.
// Parámetros: rpm, carga (acelerador 0..1), tono (Doppler de la cámara) y corte (cambio de marcha hacia arriba).
// Es la voz de la maqueta que aprobó el usuario (docs/design/av1-sonido/). Va tal cual al navegador (EngineSound la
// carga con ?worker&url, que la compacta, en el hilo de audio) y en Node se importa para medirla (tests/modules/motor-av1.mjs).

const TAU = Math.PI * 2;

function bandpass(freq, q, sr) {
  const w0 = TAU * freq / sr, alpha = Math.sin(w0) / (2 * q), a0 = 1 + alpha;
  return { b0: alpha / a0, b2: -alpha / a0, a1: -2 * Math.cos(w0) / a0, a2: (1 - alpha) / a0, x1: 0, x2: 0, y1: 0, y2: 0 };
}

function runBiquad(f, x) {
  const y = f.b0 * x + f.b2 * f.x2 - f.a1 * f.y1 - f.a2 * f.y2;
  f.x2 = f.x1; f.x1 = x; f.y2 = f.y1; f.y1 = y;
  return y;
}

/** Fuerza relativa de cada cilindro (ningún motor es perfecto: de aquí sale el «gruñido» por debajo del tono). */
const CYLINDERS = [1, 0.8, 0.94, 0.86, 1.06, 0.9];
/** Resonancias del escape y la caja de aire: frecuencia (Hz), Q y peso. */
const FORMANTS = [[150, 1.1, 1.0], [430, 1.8, 0.9], [1150, 2.4, 0.55], [2900, 3.0, 0.3]];
/** El juego deja las vueltas en 12.500 a la velocidad punta (REV_LIMIT): el corte solo suena por encima. */
export const LIMITER_RPM = 12550;

export class EngineVoiceCore {
  constructor(sampleRate, seed = 1) {
    this.sr = sampleRate;
    this.state = (seed * 2654435761) >>> 0 || 1;
    this.phase = this.rand01();
    this.lastSlot = -1;
    this.env = 0;
    this.envDecay = Math.exp(-1 / (0.0011 * sampleRate));
    this.rpm = 4000; this.load = 0; this.boost = 0; this.cut = 0;
    this.buf = new Float32Array(4096); this.w = 0;
    this.combDelay = Math.round(0.0047 * sampleRate);
    this.formants = FORMANTS.map(([f, q, g]) => ({ ...bandpass(f, q, sampleRate), g }));
    this.turbo = 0; this.limiter = 0; this.pop = 0;
    this.dcX = 0; this.dcY = 0;
    this.kRpm = 1 - Math.exp(-1 / (0.008 * sampleRate));
    this.kLoad = 1 - Math.exp(-1 / (0.03 * sampleRate));
    this.kBoostUp = 1 - Math.exp(-1 / (0.25 * sampleRate));
    this.kBoostDown = 1 - Math.exp(-1 / (0.5 * sampleRate));
  }

  rand01() { let x = this.state; x ^= x << 13; x ^= x >>> 17; x ^= x << 5; this.state = x >>> 0; return this.state / 4294967296; }

  /** Rellena `out` con muestras; rpm, carga, tono y corte valen para todo el bloque (se suavizan dentro). */
  render(out, rpmTarget, loadTarget, pitch, cutTarget) {
    const sr = this.sr;
    for (let i = 0; i < out.length; i++) {
      this.rpm += (rpmTarget - this.rpm) * this.kRpm;
      this.load += (loadTarget - this.load) * this.kLoad;
      this.cut += (cutTarget - this.cut) * 0.01;
      const boostTarget = this.load * Math.min(1, Math.max(0, (this.rpm - 6000) / 5500));
      this.boost += (boostTarget - this.boost) * (boostTarget > this.boost ? this.kBoostUp : this.kBoostDown);
      this.limiter += 1 / sr;
      this.phase += this.rpm / 120 * pitch / sr;
      if (this.phase >= 1) this.phase -= 1;
      const slot = Math.floor(this.phase * 6);
      if (slot !== this.lastSlot) {
        this.lastSlot = slot;
        let amp = CYLINDERS[slot] * (0.18 + 0.82 * this.load) * (0.9 + 0.2 * this.rand01()) * (1 - 0.8 * this.cut);
        // Corte de revoluciones: tartamudeo de unos 14 Hz (30 ms sin encendido de cada 70 ms).
        if (this.rpm > LIMITER_RPM && this.load > 0.5 && this.limiter % 0.07 < 0.03) amp *= 0.1;
        // Petardeo al soltar el acelerador con el motor alto: alguna explosión suelta, más fuerte y con más ruido.
        if (this.load < 0.12 && this.rpm > 7000 && this.rand01() < 0.035) { amp = 1.3; this.pop = 1; }
        this.env = amp;
      }
      const noise = this.rand01() * 2 - 1;
      const excitation = this.env * (0.55 + 0.45 * noise + this.pop * 0.8 * noise);
      this.env *= this.envDecay;
      this.pop *= 0.9993;
      const echoed = excitation + 0.5 * this.buf[(this.w - this.combDelay) & 4095];
      this.buf[this.w] = echoed; this.w = (this.w + 1) & 4095;
      let s = 0;
      for (const f of this.formants) s += f.g * runBiquad(f, echoed);
      const drive = 1.4 + 2.6 * this.load;
      s = Math.tanh(s * drive * 1.6) * 0.7;
      this.turbo += (2600 + 5200 * this.boost) * pitch / sr;
      if (this.turbo >= 1) this.turbo -= 1;
      s += 0.03 * this.boost * Math.sin(TAU * this.turbo);
      // Quita la componente continua (la saturación la deja asimétrica).
      const y = s - this.dcX + 0.995 * this.dcY;
      this.dcX = s; this.dcY = y;
      out[i] = y * 0.8;
    }
  }
}

// En el hilo de audio del navegador se registra como procesador; en Node (para medir) solo se exporta la clase.
if (typeof registerProcessor === 'function') {
  registerProcessor('motor-v6', class extends AudioWorkletProcessor {
    static get parameterDescriptors() {
      return [
        { name: 'rpm', defaultValue: 4000, minValue: 0, maxValue: 16000, automationRate: 'k-rate' },
        { name: 'carga', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
        { name: 'tono', defaultValue: 1, minValue: 0.5, maxValue: 2, automationRate: 'k-rate' },
        { name: 'corte', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      ];
    }
    constructor(options) {
      super();
      this.core = new EngineVoiceCore(sampleRate, options?.processorOptions?.seed ?? 1);
      // Al parar, la página avisa y el procesador deja de existir (si no, seguiría calculando aunque nadie lo oiga).
      this.alive = true;
      this.port.onmessage = () => { this.alive = false; };
    }
    process(_inputs, outputs, p) {
      this.core.render(outputs[0][0], p.rpm[0], p.carga[0], p.tono[0], p.corte[0]);
      for (let c = 1; c < outputs[0].length; c++) outputs[0][c].set(outputs[0][0]);
      return this.alive;
    }
  });
}
