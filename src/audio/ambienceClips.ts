// [AV2, 18/12/2026] Las grabaciones del ambiente de carrera: público, lluvia y pistolas de boxes. Bajadas con el permiso
// del usuario («Sí, bájalas»), sin cuenta, de BigSoundBank (CC0 1.0) y de Wikimedia Commons (dominio público), y
// recortadas para el juego con scratch/av2/recortar.mjs: AAC mono en public/audio/ambiente/. Los bucles llevan 0,1 s de
// margen a cada lado (se repite de loop.start a loop.end, así el arranque del códec no se oye) y los golpes sueltos van
// juntos en un archivo (sprite: inicio y duración de cada uno). Solo datos: lo usan el ambiente (AmbienceSound.ts, en su
// propio trozo) y los créditos de Ajustes.

export type AmbienceClipId = 'lluvia' | 'publico-fondo' | 'publico-ovacion' | 'bocinas' | 'pistola';

export interface ClipSource { title: string; author: string; license: 'CC0 1.0' | 'Dominio público'; source: string }
export interface AmbienceClip {
  label: string;
  /** Archivo dentro de public/audio/ambiente/. */
  file: string;
  /** Duración del archivo (s). */
  seconds: number;
  /** Tramo que se repite (s), en los bucles. */
  loop?: { start: number; end: number };
  /** Golpes sueltos dentro del archivo (s). */
  sprite?: readonly { start: number; dur: number }[];
  sources: readonly ClipSource[];
}

export const AMBIENCE_DIR = 'audio/ambiente/';

const SARDIN = 'Joseph SARDIN (BigSoundBank.com)';
const bsb = (title: string, page: string): ClipSource => ({ title, author: SARDIN, license: 'CC0 1.0', source: `https://bigsoundbank.com/${page}.html` });

export const AMBIENCE_CLIPS: Record<AmbienceClipId, AmbienceClip> = {
  lluvia: { label: 'Lluvia', file: 'lluvia.m4a', seconds: 10.2, loop: { start: 0.1, end: 10.1 },
    sources: [bsb('Rain on concrete', 'rain-on-concrete-s1289'), bsb('Rain on puddle', 'rain-on-puddle-s1290')] },
  'publico-fondo': { label: 'Público', file: 'publico-fondo.m4a', seconds: 10.2, loop: { start: 0.1, end: 10.1 },
    sources: [{ title: 'Festival concert people crowd', author: 'stephan (PDsounds.org)', license: 'Dominio público', source: 'https://commons.wikimedia.org/wiki/File:Festival_concert_people_crowd.ogg' }] },
  'publico-ovacion': { label: 'Ovación', file: 'publico-ovacion.m4a', seconds: 8, sources: [bsb('Applause: 600 People', 'applause-600-people-s0021')] },
  bocinas: { label: 'Bocinas del público', file: 'bocinas.m4a', seconds: 2.9, sprite: [{ start: 0, dur: 0.64 }, { start: 0.72, dur: 0.67 }, { start: 1.47, dur: 1.35 }],
    sources: [bsb('Gas fog horn #1', 'gas-fog-horn-1-s1048'), bsb('Gas fog horn #2', 'gas-fog-horn-2-s1049')] },
  pistola: { label: 'Pistolas de boxes', file: 'pistola.m4a', seconds: 2.83,
    sprite: [{ start: 0, dur: 0.42 }, { start: 0.48, dur: 0.4 }, { start: 0.94, dur: 0.52 }, { start: 1.52, dur: 0.37 }, { start: 1.95, dur: 0.42 }, { start: 2.43, dur: 0.34 }],
    sources: [bsb('Impact wrench #1', 'impact-wrench-1-s0964'), bsb('Impact wrench #2', 'impact-wrench-2-s0965')] },
};

/** Una línea de créditos por grabación del ambiente, para Ajustes. */
export function ambienceCredits(): { id: AmbienceClipId; label: string; text: string }[] {
  return (Object.keys(AMBIENCE_CLIPS) as AmbienceClipId[]).map(id => {
    const clip = AMBIENCE_CLIPS[id];
    return { id, label: clip.label, text: clip.sources.map(s => `«${s.title}», ${s.author} · ${s.license} · ${s.source}`).join('; ') };
  });
}
