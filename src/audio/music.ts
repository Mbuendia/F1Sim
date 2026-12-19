// [AV3, 18/12/2026] Control de la música (va en el paquete principal, así que es lo mínimo): sus niveles y dónde se
// guardan, qué pista toca en cada pantalla y la carga del reproductor, que va en su propio trozo (import()) y se pide la
// primera vez que la música puede sonar: con el sonido o la música apagados, sin una interacción previa del jugador, con
// la página oculta o en carrera, ni se carga el reproductor ni se crea el contexto de audio.
import type { MusicPlayer } from './MusicPlayer';

export type MusicScene = 'menu' | 'previa' | 'podio' | 'final';

export const MUSIC_LEVELS = [0, 0.4, 1] as const;
export const MUSIC_LEVEL_LABEL = ['Apagada', 'Baja', 'Alta'];
export const MUSIC_STORAGE_KEY = 'f1_music_level';

/** Lee el nivel guardado (índice de MUSIC_LEVELS); sin elegir, o con un valor raro, Baja. */
export function parseMusicLevel(text: string | null): number {
  const index = text === null || text === '' ? NaN : Number(text);
  return Number.isInteger(index) && index >= 0 && index < MUSIC_LEVELS.length ? index : 1;
}

/** La pista de cada pantalla: la previa, el podio y el final de temporada la suya; el resto de fuera de carrera, la del menú. */
export function musicScene({ view, preRace, podium, seasonEnd }: { view: string; preRace: boolean; podium: boolean; seasonEnd: boolean }): MusicScene | null {
  if (view === 'race') return preRace ? 'previa' : podium ? 'podio' : null;
  if (view === 'landing') return null;
  return seasonEnd ? 'final' : 'menu';
}

/** Lo que el reproductor necesita saber: la pantalla, el volumen (sonido × música) y si la página está oculta. */
export interface MusicState { scene: MusicScene | null; volume: number; hidden: boolean }

export interface MusicControl {
  update(next: { scene: MusicScene | null; volume: number }): void;
  /** El jugador ha tocado o tecleado algo: a partir de aquí el navegador deja sonar. */
  unlock(): void;
  setHidden(hidden: boolean): void;
  dispose(): void;
  readonly loaded: boolean;
}

export function musicLoader(base: string, load: () => Promise<{ MusicPlayer: typeof MusicPlayer }> = () => import('./MusicPlayer')): MusicControl {
  let player: MusicPlayer | null = null, asked = false, gone = false, unlocked = false;
  const state: MusicState = { scene: null, volume: 0, hidden: false };
  const sync = () => {
    if (gone) return;
    if (player) { player.update({ ...state }); return; }
    if (asked || !unlocked || state.volume <= 0 || state.scene === null || state.hidden) return;
    asked = true;
    load().then(mod => { if (!gone) { player = new mod.MusicPlayer(base); player.update({ ...state }); } }, () => { /* sin música: el juego sigue */ });
  };
  return {
    update(next) { state.scene = next.scene; state.volume = next.volume; sync(); },
    unlock() { if (!unlocked) { unlocked = true; sync(); } },
    setHidden(hidden) { if (state.hidden !== hidden) { state.hidden = hidden; sync(); } },
    dispose() { gone = true; player?.dispose(); player = null; },
    get loaded() { return player !== null; },
  };
}
