/**
 * [AV8] La toma de televisión de los accidentes: sale salvo que se apague en Ajustes. El choque se dibuja igual. Se guarda en el
 * navegador, no en la partida.
 */
export const CRASH_SHOTS_KEY = 'f1sim.toma-accidentes';

interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void }

export function readCrashShotsOn(storage: StorageLike | null | undefined): boolean {
  try { return storage?.getItem(CRASH_SHOTS_KEY) !== 'no'; } catch { return true; }
}

export function writeCrashShotsOn(storage: StorageLike | null | undefined, on: boolean): void {
  try { storage?.setItem(CRASH_SHOTS_KEY, on ? 'si' : 'no'); } catch { /* sin almacenamiento */ }
}
