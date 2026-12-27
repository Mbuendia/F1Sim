/**
 * [AV8] Cómo suena un choque: cuatro sonidos generados muestra a muestra (el golpe, los trozos que caen, el arrastre por el asfalto
 * y la grava), sin ningún archivo. Lo carga la capa de los choques (crashLayer.ts) con el primer accidente y solo si puede sonar.
 */
export type CrashNoise = 'golpe' | 'trozos' | 'arrastre' | 'grava';
export const CRASH_SOUNDS: readonly CrashNoise[] = ['golpe', 'trozos', 'arrastre', 'grava'];
const SECONDS: Record<CrashNoise, number> = { golpe: 1.3, trozos: 1.1, arrastre: 1.5, grava: 1.5 };
const LOOPS = { arrastre: 0.55, grava: 0.6 };
type Loop = keyof typeof LOOPS;

/** Las muestras de un sonido (−1..1). Sin Web Audio: así se prueban en Node. */
export function crashSamples(id: CrashNoise, rate: number, seed = 1): Float32Array {
  let a = seed * 7919 + id.length * 131; const rand = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const n = Math.round(SECONDS[id] * rate), out = new Float32Array(n), pole = (hz: number) => 1 - Math.exp((-2 * Math.PI * hz) / rate);
  let phase = 0, low = 0, high = 0, mid = 0, click = 0, ring = 0, ring2 = 0, pitch = 2100;
  for (let i = 0; i < n; i++) {
    const t = i / rate, x = rand() * 2 - 1;
    if (id === 'golpe') {
      // El golpe sordo que baja de tono, el crujido del carbono y la barrera que retumba.
      phase += (2 * Math.PI * (48 + 90 * Math.exp(-t / 0.04))) / rate; low += (x - low) * pole(300 + 5200 * Math.exp(-t / 0.035)); high += (x - high) * pole(1500);
      if (rand() < (160 * Math.exp(-t / 0.13)) / rate) click = 0.5 + rand() * 0.5; click *= Math.exp(-1 / (0.0016 * rate));
      ring += (2 * Math.PI * 182) / rate; ring2 += (2 * Math.PI * 297) / rate;
      out[i] = Math.sin(phase) * 0.9 * Math.exp(-t / 0.11) + low * 2.1 * Math.exp(-t / 0.09) + (x - high) * click * 1.5 + (Math.sin(ring) + Math.sin(ring2) * 0.6) * 0.1 * Math.exp(-t / 0.3);
    } else if (id === 'trozos') {
      // Placas que rebotan: toques secos y agudos, cada vez menos.
      if (rand() < (44 * Math.exp(-t / 0.4) * Math.min(1, t / 0.04)) / rate) { click = 0.3 + rand() * 0.7; pitch = 1500 + rand() * 2600; ring = 0; }
      click *= Math.exp(-1 / (0.007 * rate)); ring += (2 * Math.PI * pitch) / rate; high += (x - high) * pole(2200);
      out[i] = (Math.sin(ring) * 0.6 + (x - high) * 0.7) * click;
    } else if (id === 'arrastre') {
      // El fondo plano rascando el asfalto, con sus saltos.
      low += (x - low) * pole(3400); mid += (low - mid) * pole(420); ring += (2 * Math.PI * (510 + 60 * Math.sin(2 * Math.PI * 4 * t / SECONDS.arrastre))) / rate;
      out[i] = (low - mid) * (0.75 + 0.25 * Math.sin(2 * Math.PI * 14 * t / SECONDS.arrastre)) + Math.sin(ring) * 0.05;
    } else {
      // Piedras: un rumor con golpes sueltos.
      low += (x - low) * pole(1300); if (rand() < 420 / rate) click = rand(); click *= Math.exp(-1 / (0.002 * rate)); high += (x - high) * pole(900);
      out[i] = low * 0.55 + (x - high) * click * 0.9;
    }
  }
  // Los continuos acaban como empiezan: sin chasquido al repetirse.
  if (id in LOOPS) { const m = Math.round(0.12 * rate); for (let i = 0; i < m; i++) { const k = i / m; out[n - m + i] = out[n - m + i] * (1 - k) + out[i] * k; } }
  let peak = 0; for (const v of out) peak = Math.max(peak, Math.abs(v)); const fade = id in LOOPS ? 0 : Math.round(0.06 * rate);
  for (let i = 0; i < n; i++) out[i] = (out[i] / peak) * 0.9 * (fade ? Math.min(1, (n - 1 - i) / fade) : 1);
  return out;
}

interface P3 { x: number; y: number; z: number }
export interface CrashEar { position: P3; right: { x: number; y: number } }
export interface CrashSound {
  /** Genera un sonido por llamada; true cuando ya están todos. */
  prepare(): boolean;
  hit(at: P3, strength: number, ear: CrashEar): void;
  /** El coche que resbala: cuánto rasca el asfalto y cuánto la grava (0..1). `level`: el volumen elegido. */
  frame(at: P3 | null, drag: Record<Loop, number>, ear: CrashEar, level: number): void;
  stop(): void;
}
/** Volumen de los choques con el sonido alto, junto a los motores. */
const CRASH_LEVEL = 0.7, RATE = 24000;

export function createCrashSound(ctx: BaseAudioContext, dest: AudioNode): CrashSound {
  const bank: Partial<Record<CrashNoise, AudioBuffer>> = {}, live = new Set<AudioBufferSourceNode>(), loops: Partial<Record<Loop, { src: AudioBufferSourceNode; gain: GainNode; pan: StereoPannerNode }>> = {};
  const limit = ctx.createDynamicsCompressor(), out = ctx.createGain(); out.gain.value = 0; limit.threshold.value = -12; limit.knee.value = 8; limit.ratio.value = 10; limit.attack.value = 0.003; limit.release.value = 0.2; limit.connect(out); out.connect(dest);
  const place = (at: P3, ear: CrashEar) => { const dx = at.x - ear.position.x, dy = at.y - ear.position.y, d = Math.max(6, Math.hypot(dx, dy, at.z - ear.position.z)); return { gain: Math.min(1, (28 / d) ** 0.9), pan: Math.max(-0.9, Math.min(0.9, (dx * ear.right.x + dy * ear.right.y) / d)), cut: Math.max(900, 15000 * Math.exp(-d / 260)), delay: d / 343 }; };
  const play = (id: CrashNoise, gain: number, p: ReturnType<typeof place>, rate: number, late = 0) => {
    const b = bank[id]; if (!b) return; const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), pan = ctx.createStereoPanner();
    src.buffer = b; src.playbackRate.value = rate; f.type = 'lowpass'; f.frequency.value = p.cut; g.gain.value = gain * p.gain; pan.pan.value = p.pan; src.connect(f); f.connect(g); g.connect(pan); pan.connect(limit);
    live.add(src); src.onended = () => { live.delete(src); pan.disconnect(); }; src.start(ctx.currentTime + p.delay + late);
  };
  const quiet = (id: Loop) => { const l = loops[id]; if (!l) return; try { l.src.stop(); } catch { /* ya había acabado */ } l.pan.disconnect(); delete loops[id]; };
  return {
    prepare() {
      const id = CRASH_SOUNDS.find(x => !bank[x]); if (!id) return true;
      const rate = Math.min(RATE, ctx.sampleRate), s = crashSamples(id, rate), b = ctx.createBuffer(1, s.length, rate); b.getChannelData(0).set(s); bank[id] = b; return false;
    },
    hit(at, strength, ear) { const p = place(at, ear), k = Math.min(1, strength / 16), r = 1.15 - k * 0.3; play('golpe', 0.35 + 0.65 * k, p, r); play('trozos', 0.25 + 0.35 * k, p, r, 0.12); },
    frame(at, drag, ear, level) {
      out.gain.setTargetAtTime(level * CRASH_LEVEL, ctx.currentTime, 0.05);
      for (const id of Object.keys(LOOPS) as Loop[]) {
        const amount = at ? drag[id] : 0; if (amount < 0.02 && !loops[id] || !bank[id]) continue;
        if (amount < 0.02 || !at) { quiet(id); continue; }
        let l = loops[id];
        if (!l) { const src = ctx.createBufferSource(), gain = ctx.createGain(), pan = ctx.createStereoPanner(); src.buffer = bank[id]!; src.loop = true; gain.gain.value = 0; src.connect(gain); gain.connect(pan); pan.connect(limit); src.start(ctx.currentTime); l = loops[id] = { src, gain, pan }; }
        const p = place(at, ear); l.gain.gain.setTargetAtTime(amount * LOOPS[id] * p.gain, ctx.currentTime, 0.06); l.pan.pan.setTargetAtTime(p.pan, ctx.currentTime, 0.08); l.src.playbackRate.setTargetAtTime(0.7 + 0.5 * amount, ctx.currentTime, 0.1);
      }
    },
    stop() { live.forEach(s => { try { s.stop(); } catch { /* ya había acabado */ } }); live.clear(); for (const id of Object.keys(LOOPS) as Loop[]) quiet(id); },
  };
}
