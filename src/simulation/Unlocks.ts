/**
 * [MD9, 28/11/2026] Desbloqueos entre partidas del Desafío (`src/data/unlocks.ts`) y registro de las mejores partidas.
 * Al acabar una partida se mira lo conseguido (puntuación, temporadas, objetivos, podios, victorias y títulos) y lo nuevo
 * se guarda en el navegador para las siguientes. Al empezar se elige una ventaja inicial (o ninguna) y los retos; solo
 * vale lo desbloqueado. Los retos suben la puntuación final. Si lo guardado está roto, se lee como vacío.
 */
import { UNLOCKS } from '../data/unlocks';
import type { Unlock, UnlockCondition } from '../data/unlocks';
import type { ChallengeSeasonRecord } from './ChallengeBoard';

type Storage = { getItem(key: string): string | null; setItem(key: string, value: string): void };

/** Lo elegido al empezar la partida: una ventaja inicial (o ninguna) y los retos. */
export interface ChallengeStart { perk?: string; retos?: string[] }

export const CHALLENGE_UNLOCKS_KEY = 'f1_challenge_unlocks';
export const CHALLENGE_TOP_KEY = 'f1_challenge_top';
export const TOP_MAX = 5;

export function unlockById(id: string): Unlock | undefined { return UNLOCKS.find(unlock => unlock.id === id); }

/** Una partida acabada, lo que hace falta para mirar los desbloqueos. */
export interface FinishedGame { score: number; seasons: ChallengeSeasonRecord[] }

function meets(condition: UnlockCondition, game: FinishedGame): boolean {
  const seasons = game.seasons;
  const champion = seasons.some(season => season.position === 1);
  switch (condition.kind) {
    case 'acabar': return true;
    case 'puntos': return game.score >= condition.min;
    case 'temporadas': return seasons.length >= condition.min;
    case 'objetivos': return seasons.filter(season => !season.failed).length >= condition.years;
    case 'podio': return seasons.some(season => season.podiums > 0);
    case 'victoria': return seasons.some(season => season.wins > 0);
    case 'campeon': return champion;
    case 'oPuntos': return game.score >= condition.min || champion;
  }
}

/** Ids de lo que esa partida desbloquea (lo tuvieras ya o no), en el orden del catálogo. */
export function earnedUnlocks(game: FinishedGame): string[] {
  return UNLOCKS.filter(unlock => meets(unlock.condition, game)).map(unlock => unlock.id);
}

/** Lo desbloqueado hasta ahora (ids del catálogo, sin repetir). */
export function readUnlocks(storage: Pick<Storage, 'getItem'>): string[] {
  try {
    const data = JSON.parse(storage.getItem(CHALLENGE_UNLOCKS_KEY) ?? '[]');
    if (!Array.isArray(data)) return [];
    const ids = data.map(item => (typeof item === 'string' ? item : item && typeof item === 'object' ? (item as { id?: unknown }).id : undefined));
    return [...new Set(ids.filter((id): id is string => typeof id === 'string' && Boolean(unlockById(id))))];
  } catch { return []; }
}

/** Guarda lo que desbloquea la partida y devuelve solo lo nuevo. */
export function recordUnlocks(storage: Storage, game: FinishedGame): string[] {
  const owned = readUnlocks(storage);
  const fresh = earnedUnlocks(game).filter(id => !owned.includes(id));
  if (fresh.length) storage.setItem(CHALLENGE_UNLOCKS_KEY, JSON.stringify([...owned, ...fresh]));
  return fresh;
}

/** Lo elegido, limpio: solo lo que está desbloqueado, una ventaja como mucho y retos sin repetir. */
export function validStart(start: ChallengeStart | null | undefined, owned: string[]): ChallengeStart | undefined {
  if (!start) return undefined;
  const perk = start.perk && owned.includes(start.perk) && unlockById(start.perk)?.kind === 'ventaja' ? start.perk : undefined;
  const retos = [...new Set(start.retos ?? [])].filter(id => owned.includes(id) && unlockById(id)?.kind === 'reto');
  return perk || retos.length ? { ...(perk ? { perk } : {}), ...(retos.length ? { retos } : {}) } : undefined;
}

/** Ventajas y maldiciones con las que empiezas por lo elegido. */
export function startPerks(start: ChallengeStart | null | undefined): string[] {
  const ids = [start?.perk, ...(start?.retos ?? [])].filter((id): id is string => Boolean(id));
  return [...new Set(ids.flatMap(id => unlockById(id)?.perks ?? []))];
}

/** Por cuánto se multiplica la puntuación final con los retos elegidos (1 sin retos). */
export function scoreFactor(start: ChallengeStart | null | undefined): number {
  return 1 + (start?.retos ?? []).reduce((sum, id) => sum + (unlockById(id)?.bonus ?? 0), 0);
}

// ── Las mejores partidas ──

export interface ChallengeTopEntry { score: number; seasons: number; seed: string; teamId: string; team: string; from: number; to: number; endedAt: string; retos?: string[] }

export function readTop(storage: Pick<Storage, 'getItem'>): ChallengeTopEntry[] {
  try {
    const data = JSON.parse(storage.getItem(CHALLENGE_TOP_KEY) ?? '[]');
    return Array.isArray(data) ? data.filter(e => e && typeof e === 'object' && Number.isFinite(e.score) && Number.isInteger(e.seasons) && typeof e.seed === 'string') as ChallengeTopEntry[] : [];
  } catch { return []; }
}

/** Mete la partida en las mejores (de más a menos puntos, sin repetir, las 5 primeras). Devuelve su puesto o 0. */
export function recordTop(storage: Storage, run: ChallengeTopEntry): number {
  const key = (e: ChallengeTopEntry) => `${e.seed}|${e.teamId}|${e.score}|${e.to}`;
  const list = [...readTop(storage).filter(e => key(e) !== key(run)), run].sort((a, b) => b.score - a.score || b.seasons - a.seasons).slice(0, TOP_MAX);
  storage.setItem(CHALLENGE_TOP_KEY, JSON.stringify(list));
  return list.findIndex(e => key(e) === key(run)) + 1;
}
