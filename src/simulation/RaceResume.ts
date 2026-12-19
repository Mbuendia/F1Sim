// [LU1] Carrera libre que sobrevive a una recarga. La carrera de temporada ya va en su autoguardado (R48); la libre no es de
// ninguna partida, así que se guarda aparte, en una sola entrada, mientras dura. Si el navegador del móvil recarga la
// pestaña para liberar memoria, el inicio ofrece «Volver a la carrera» con ella.
import type { RaceSnapshot } from './Snapshot';

export const FREE_RACE_KEY = 'f1sim.carreraLibre';
const VERSION = 1;

export interface FreeRaceSelection {
  driverId: string;
  circuitId: string;
  raceFormat: string;
  weatherScenarioId: string;
  luckVariant: boolean;
  setups: Record<string, unknown>;
}
export interface FreeRaceResume { version: typeof VERSION; savedAt: string; race: RaceSnapshot; selection: FreeRaceSelection }
type KeyStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** Guarda la carrera libre en curso. Devuelve si se pudo (sin espacio, no pasa nada: solo no se podrá recuperar). */
export function saveFreeRace(storage: KeyStore, data: Omit<FreeRaceResume, 'version'>): boolean {
  try { storage.setItem(FREE_RACE_KEY, JSON.stringify({ version: VERSION, ...data })); return true; } catch { return false; }
}

/** La carrera libre guardada, o null si no hay, está rota o es de una versión que no se lee. */
export function loadFreeRace(storage: KeyStore): FreeRaceResume | null {
  try {
    const raw = storage.getItem(FREE_RACE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as Partial<FreeRaceResume> | null;
    if (!data || data.version !== VERSION || !data.race || typeof data.race.circuitId !== 'string' || !data.selection
      || typeof data.selection.driverId !== 'string') return null;
    return data as FreeRaceResume;
  } catch { return null; }
}

export function clearFreeRace(storage: KeyStore): void {
  try { storage.removeItem(FREE_RACE_KEY); } catch { /* nada que borrar */ }
}

/** Lo que dice el aviso de «Volver a la carrera»: circuito y vuelta del líder. */
export function resumeSummary(race: Pick<RaceSnapshot, 'circuitId' | 'state'>): { circuitId: string; lap: number; totalLaps: number } {
  return { circuitId: race.circuitId, lap: race.state.flags.leaderLap, totalLaps: race.state.flags.totalLaps };
}
