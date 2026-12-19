// [AV3, 18/12/2026] Reproductor de la música, en su propio trozo de código (lo carga music.ts con import()). Tiene su
// contexto de audio solo mientras hay música: con volumen 0 lo cierra en el acto; sin pantalla con música (en carrera)
// funde a cero en 1,5 s y luego lo cierra. Cada pista se pide una sola vez (se guarda el archivo) y se decodifica en cada
// contexto. Al cambiar de pantalla, fundido cruzado de 1,5 s; con la página oculta, el contexto se suspende.
import type { MusicScene, MusicState } from './music';
import { MUSIC_DIR, MUSIC_TRACKS } from './musicTracks';

export const MUSIC_FADE_SEC = 1.5;

interface ParamLike {
  value: number;
  setValueAtTime(value: number, time: number): void;
  linearRampToValueAtTime(value: number, time: number): void;
  setTargetAtTime(value: number, time: number, constant: number): void;
  cancelScheduledValues(time: number): void;
}
interface GainLike { gain: ParamLike; connect(target: unknown): unknown; disconnect(): void }
interface SourceLike {
  buffer: unknown; loop: boolean; loopStart: number; loopEnd: number;
  connect(target: unknown): unknown; disconnect(): void; start(when?: number, offset?: number): void; stop(when?: number): void;
}
/** Lo que el reproductor usa de la Web Audio API (así se puede probar con un contexto simulado). */
export interface MusicContextLike {
  currentTime: number;
  state: string;
  destination: unknown;
  createGain(): GainLike;
  createBufferSource(): SourceLike;
  decodeAudioData(data: ArrayBuffer): Promise<unknown>;
  suspend(): Promise<void>;
  resume(): Promise<void>;
  close(): Promise<void>;
}

interface Voice { scene: MusicScene; source: SourceLike; gain: GainLike }

const browserContext = (): MusicContextLike | null => {
  const Ctor = typeof window !== 'undefined' ? (window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext) : undefined;
  return Ctor ? (new Ctor() as unknown as MusicContextLike) : null;
};

export class MusicPlayer {
  private context: MusicContextLike | null = null;
  private master: GainLike | null = null;
  private voice: Voice | null = null;
  private pending: MusicScene | null = null;
  private state: MusicState = { scene: null, volume: 0, hidden: false };
  private closeTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly files = new Map<MusicScene, Promise<ArrayBuffer | null>>();
  private decoded = new Map<MusicScene, Promise<unknown | null>>();

  constructor(
    private readonly base: string,
    private readonly createContext: () => MusicContextLike | null = browserContext,
    private readonly load: (url: string) => Promise<ArrayBuffer> = url => fetch(url).then(response => response.arrayBuffer()),
  ) {}

  update(next: MusicState) {
    this.state = { ...next };
    if (next.volume <= 0) { this.close(); return; }
    if (next.scene === null) { this.fadeOutAndClose(); return; }
    if (next.hidden && !this.context) return;
    const context = this.context ?? this.open();
    if (!context || !this.master) return;
    this.cancelClose();
    if (next.hidden && context.state === 'running') void context.suspend();
    else if (!next.hidden && context.state === 'suspended') void context.resume();
    this.master.gain.setTargetAtTime(next.volume, context.currentTime, 0.05);
    if (this.voice?.scene !== next.scene && this.pending !== next.scene) void this.play(context, next.scene);
  }

  /** Para y cierra todo (al salir del juego). */
  dispose() { this.close(); }

  private open(): MusicContextLike | null {
    const context = this.createContext();
    if (!context) return null;
    const master = context.createGain();
    master.gain.value = this.state.volume;
    master.connect(context.destination);
    this.context = context; this.master = master; this.decoded = new Map();
    return context;
  }

  private file(scene: MusicScene): Promise<ArrayBuffer | null> {
    let file = this.files.get(scene);
    if (!file) {
      file = this.load(`${this.base}${MUSIC_DIR}${MUSIC_TRACKS[scene].file}`).catch(() => null);
      this.files.set(scene, file);
    }
    return file;
  }

  private buffer(context: MusicContextLike, scene: MusicScene): Promise<unknown | null> {
    let buffer = this.decoded.get(scene);
    if (!buffer) {
      // decodeAudioData se queda con el ArrayBuffer: se le da una copia para poder decodificarlo en otro contexto.
      buffer = this.file(scene).then(data => (data ? context.decodeAudioData(data.slice(0)) : null)).catch(() => null);
      this.decoded.set(scene, buffer);
    }
    return buffer;
  }

  private async play(context: MusicContextLike, scene: MusicScene) {
    this.pending = scene;
    const buffer = await this.buffer(context, scene);
    if (this.context !== context || this.pending !== scene || this.state.scene !== scene || !this.master) return;
    this.pending = null;
    if (!buffer) return;
    const { loop } = MUSIC_TRACKS[scene];
    const now = context.currentTime;
    this.fadeOut(now);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(1, now + MUSIC_FADE_SEC);
    gain.connect(this.master);
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = loop.start;
    source.loopEnd = loop.end;
    source.connect(gain);
    source.start(now, loop.start);
    this.voice = { scene, source, gain };
  }

  /** La pista que suena se funde a cero en 1,5 s y se para. */
  private fadeOut(now: number) {
    const voice = this.voice;
    if (!voice) return;
    this.voice = null;
    const level = voice.gain.gain.value;
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setValueAtTime(level, now);
    voice.gain.gain.linearRampToValueAtTime(0, now + MUSIC_FADE_SEC);
    voice.source.stop(now + MUSIC_FADE_SEC + 0.05);
  }

  private fadeOutAndClose() {
    this.pending = null;
    const context = this.context;
    if (!context || this.closeTimer) return;
    this.fadeOut(context.currentTime);
    this.closeTimer = setTimeout(() => { this.closeTimer = null; this.close(); }, MUSIC_FADE_SEC * 1000 + 100);
  }

  private cancelClose() {
    if (this.closeTimer) { clearTimeout(this.closeTimer); this.closeTimer = null; }
  }

  private close() {
    this.cancelClose();
    this.pending = null;
    const context = this.context;
    if (this.voice) { try { this.voice.source.stop(); } catch { /* ya parada */ } this.voice = null; }
    this.context = null; this.master = null; this.decoded = new Map();
    if (context) void context.close();
  }
}
