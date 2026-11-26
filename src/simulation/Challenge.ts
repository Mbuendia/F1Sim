/**
 * [MD1, 26/11/2026] Modo Desafío: la partida empieza siempre en 2023 con el equipo elegido y sigue sin fin (después de
 * 2026, con el calendario de 2026 y el coche que evoluciona). Usa el motor de la carrera profesional, pero con su propia
 * semilla de texto (de ella sale todo lo que se sortea entre carreras) y con su guardado aparte: en el navegador solo hay
 * una partida activa; la del otro modo se aparca entera en su clave hasta que se vuelve a él.
 */
import { newCareer } from './Career';
import type { CareerData, SaveGame, SaveSelection, StorageLike } from './SaveGame';
import { importSave } from './SaveGame';
import { seasonYear, withWeatherSeed, SEASONS_STORAGE_KEY, SEASON_STATE_KEY } from './Season';
import type { SeasonState } from './Season';
import { streamSeed } from './Random';
import { CHAMPIONSHIP_STORAGE_KEY } from './Championship';
import { MANAGEMENT_STORAGE_KEY } from './Management';
import { COMPONENTS_STORAGE_KEY } from './ComponentPool';
import { PROGRAM_STORAGE_KEY } from './Development';
import { DEVELOPMENT_STORAGE_KEY } from './DriverDevelopment';

export const CHALLENGE_START_YEAR = 2023;
/** Espacio de nombres de las ranuras del Desafío (las de la carrera profesional no llevan ninguno). */
export const CHALLENGE_SLOTS = 'desafio';
/** Semilla de la partida de Desafío activa; si está, la partida activa del navegador es un Desafío. */
export const CHALLENGE_KEY = 'f1_challenge';
export type GameKind = 'career' | 'desafio';

export interface ChallengeInfo { seed: string }

const SEED_MAX = 24;

/** Semilla escrita como se guarda: en mayúsculas, sin espacios en los extremos y con guiones en vez de espacios. */
export function normalizeSeed(text: string): string {
  return text.trim().toUpperCase().replace(/\s+/g, '-').slice(0, SEED_MAX);
}

/** ¿Vale como semilla? Letras y números en bloques separados por guiones, de 3 a 24 caracteres. */
export function isValidSeed(text: string): boolean {
  const seed = normalizeSeed(text);
  return seed.length >= 3 && /^[A-Z0-9Ñ]+(-[A-Z0-9Ñ]+)*$/.test(seed);
}

/** Número de la semilla (FNV-1a de 32 bits del texto normalizado). */
export function challengeSeedNumber(text: string): number {
  let h = 0x811c9dc5;
  for (const ch of normalizeSeed(text)) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return h >>> 0;
}

/** Semilla derivada para una cosa concreta de la partida (la temporada de un año, una carrera…). */
export function challengeSeed(text: string, key: string): number {
  return streamSeed(challengeSeedNumber(text), key);
}

const WORDS = ['PALOMA', 'BOTIJO', 'CHURRO', 'GAZPACHO', 'TORTILLA', 'ZAPATILLA', 'BOCADILLO', 'CHANCLA', 'PAELLA', 'SIESTA', 'TAPA',
  'MERIENDA', 'PIMIENTO', 'ALPARGATA', 'BOTAFUMEIRO', 'ROSCON', 'CHORIZO', 'BUFANDA', 'CASTANUELA', 'BARQUILLO', 'PERCEBE', 'MOJITO'];
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ', DIGITS = '23456789';

/** Semilla nueva con el dado: tres letras, letra y números, y una palabra (BRV-7Q2-PALOMA). */
export function randomSeed(rng: () => number = Math.random): string {
  const pick = (set: string | string[]) => set[Math.floor(rng() * set.length) % set.length];
  return `${pick(LETTERS)}${pick(LETTERS)}${pick(LETTERS)}-${pick(DIGITS)}${pick(LETTERS)}${pick(DIGITS)}-${pick(WORDS)}`;
}

/** La temporada del Desafío con su semilla de ese año (de ella salen el tiempo de cada ronda y el coche del año siguiente). */
export function challengeSeason(season: SeasonState, seed: string): SeasonState {
  return withWeatherSeed(season, challengeSeed(seed, `temporada-${seasonYear(season)}`));
}

/** Nombre de la partida de Desafío. */
export function challengeName(seed: string): string {
  return `Desafío ${normalizeSeed(seed)}`;
}

/** Partida de Desafío nueva: siempre en 2023, con ese equipo y esa semilla. */
export function newChallenge(teamId: string, seedText: string): { name: string; career: CareerData; selection: SaveSelection } {
  const seed = normalizeSeed(seedText);
  const fresh = newCareer(teamId, challengeName(seed), challengeSeed(seed, 'gestion'), CHALLENGE_START_YEAR);
  return { ...fresh, career: { ...fresh.career, season: challengeSeason(fresh.career.season ?? { version: 1, skipped: [] }, seed), challenge: { seed } } };
}

/** ¿Es de Desafío esta partida? */
export function isChallengeSave(save: SaveGame | null | undefined): boolean {
  return Boolean(save?.career.challenge && typeof save.career.challenge.seed === 'string');
}

/** Lee la semilla del Desafío activo guardada en el navegador (null si la partida activa es de la carrera profesional). */
export function readChallenge(storage: Pick<StorageLike, 'getItem'>): ChallengeInfo | null {
  try {
    const data = JSON.parse(storage.getItem(CHALLENGE_KEY) ?? 'null');
    return data && typeof data.seed === 'string' && isValidSeed(data.seed) ? { seed: normalizeSeed(data.seed) } : null;
  } catch { return null; }
}

// ── Partida aparcada: la del modo que no está activo ──

const PARKED_PREFIX = 'f1_parked:';
/** Lo que vive fuera de la partida guardada y también se aparca: informe de la ronda, invierno y nombre. */
export const PARKED_EXTRA_KEYS = ['f1_round_report', 'f1_winter', 'f1_save_name', 'f1_career_name'] as const;

export interface ParkedGame { save: SaveGame; extras: Record<string, string> }

/** Aparca la partida activa de ese modo (y sus claves sueltas, que se borran). */
export function parkLive(storage: StorageLike, kind: GameKind, save: SaveGame): void {
  const extras: Record<string, string> = {};
  for (const key of PARKED_EXTRA_KEYS) {
    const value = storage.getItem(key);
    if (value !== null) extras[key] = value;
  }
  storage.setItem(PARKED_PREFIX + kind, JSON.stringify({ save, extras }));
  for (const key of PARKED_EXTRA_KEYS) storage.removeItem(key);
}

/** La partida aparcada de ese modo, sin tocarla (null si no hay). */
export function readParked(storage: Pick<StorageLike, 'getItem'>, kind: GameKind): ParkedGame | null {
  try {
    const data = JSON.parse(storage.getItem(PARKED_PREFIX + kind) ?? 'null');
    if (!data || typeof data !== 'object') return null;
    const outcome = importSave(JSON.stringify(data.save));
    if (!outcome.save) return null;
    const extras = Object.fromEntries(Object.entries(data.extras ?? {}).filter(([k, v]) => (PARKED_EXTRA_KEYS as readonly string[]).includes(k) && typeof v === 'string')) as Record<string, string>;
    return { save: outcome.save, extras };
  } catch { return null; }
}

/** Saca la partida aparcada de ese modo: devuelve la partida, repone sus claves sueltas y borra el aparcamiento. */
export function unparkLive(storage: StorageLike, kind: GameKind): SaveGame | null {
  const parked = readParked(storage, kind);
  if (!parked) return null;
  for (const key of PARKED_EXTRA_KEYS) {
    if (parked.extras[key] !== undefined) storage.setItem(key, parked.extras[key]); else storage.removeItem(key);
  }
  storage.removeItem(PARKED_PREFIX + kind);
  return parked.save;
}

/** Saca la partida aparcada de ese modo sin reponer nada (para guardarla en una ranura antes de empezar otra). */
export function takeParked(storage: StorageLike, kind: GameKind): SaveGame | null {
  const parked = readParked(storage, kind);
  storage.removeItem(PARKED_PREFIX + kind);
  return parked?.save ?? null;
}

/** Claves de la partida activa: se vacían al cambiar de modo, después de aparcarla, para que no quede nada de ella. */
export const LIVE_KEYS = [
  CHAMPIONSHIP_STORAGE_KEY, MANAGEMENT_STORAGE_KEY, SEASONS_STORAGE_KEY, SEASON_STATE_KEY, COMPONENTS_STORAGE_KEY, PROGRAM_STORAGE_KEY,
  DEVELOPMENT_STORAGE_KEY, 'f1_race_history', CHALLENGE_KEY, ...PARKED_EXTRA_KEYS,
];

export function clearLiveKeys(storage: StorageLike): void {
  for (const key of LIVE_KEYS) storage.removeItem(key);
}
