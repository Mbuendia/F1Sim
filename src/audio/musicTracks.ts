// [AV3, 18/12/2026] Las cuatro pistas de la música: generadas en el equipo del usuario con ACE-Step 1.5 (modelo turbo,
// licencia MIT; su ficha permite el uso comercial de lo generado), con indicaciones propias e instrumentales, y cortadas
// en bucle por compases (scratch/av3/bucles.mjs; puestas aquí con scratch/av3/instalar.mjs). AAC estéreo a 96 kbps en
// public/audio/musica/: se repite de loop.start a loop.end (0,1 s de margen a cada lado, así el arranque del códec no se
// oye). Solo datos: lo usan el reproductor (MusicPlayer.ts, en su propio trozo) y los créditos de Ajustes.
import type { MusicScene } from './music';

export interface MusicTrack {
  label: string;
  /** Archivo dentro de public/audio/musica/. */
  file: string;
  /** Duración del archivo (s). */
  seconds: number;
  /** Tramo que se repite (s). */
  loop: { start: number; end: number };
  bars: number;
  bpm: number;
  key: string;
  seed: number;
  /** Indicación con la que se generó (en inglés, sin artistas ni canciones reales). */
  prompt: string;
  model: string;
  license: 'MIT';
}

export const MUSIC_DIR = 'audio/musica/';

const MODEL = 'ACE-Step 1.5 (acestep-v15-turbo, 8 pasos)';

export const MUSIC_TRACKS: Record<MusicScene, MusicTrack> = {
  menu: {
    label: 'Menú', file: 'menu.m4a', seconds: 30.676, loop: { start: 0.1, end: 30.5761 },
    bars: 16, bpm: 126, key: 'F minor', seed: 4101, model: MODEL, license: 'MIT',
    prompt: 'instrumental EDM, progressive house, four-on-the-floor kick, rolling sidechained bass, bright plucked synth arpeggios, energetic and driving, motorsport menu, no vocals',
  },
  previa: {
    label: 'Previa', file: 'previa.m4a', seconds: 30.200, loop: { start: 0.1, end: 30.1 },
    bars: 16, bpm: 128, key: 'D minor', seed: 4102, model: MODEL, license: 'MIT',
    prompt: 'instrumental EDM build-up, driving four-on-the-floor kick, snare roll risers, pumping bass, tension and anticipation before a race start, no vocals',
  },
  podio: {
    label: 'Podio', file: 'podio.m4a', seconds: 30.200, loop: { start: 0.1, end: 30.1 },
    bars: 16, bpm: 128, key: 'C major', seed: 4103, model: MODEL, license: 'MIT',
    prompt: 'instrumental euphoric festival EDM drop, huge supersaw chords, four-on-the-floor kick, celebration, victory, no vocals',
  },
  final: {
    label: 'Final de temporada', file: 'final.m4a', seconds: 31.168, loop: { start: 0.1, end: 31.0678 },
    bars: 16, bpm: 123.98, key: 'F major', seed: 4104, model: MODEL, license: 'MIT',
    prompt: 'instrumental melodic progressive house, emotional piano chords, warm pads, steady four-on-the-floor beat, uplifting end of season, no vocals',
  },
};

/** Una línea de créditos por pista, para Ajustes. */
export function musicCredits(): { id: MusicScene; label: string; text: string }[] {
  return (Object.keys(MUSIC_TRACKS) as MusicScene[]).map(id => {
    const t = MUSIC_TRACKS[id];
    return { id, label: `Música: ${t.label}`, text: `generada con ${t.model} · ${t.license} · semilla ${t.seed} · «${t.prompt}»` };
  });
}
