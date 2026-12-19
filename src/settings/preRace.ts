/**
 * [GP5] La previa de la carrera en la parrilla: sale antes de cada salida salvo que en Ajustes se elija no volver a
 * verla. Se guarda en el navegador, no en la partida.
 */
export const PRE_RACE_KEY = 'f1sim.previa';

interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void }

export function readPreRaceOn(storage: StorageLike | null | undefined): boolean {
  try { return storage?.getItem(PRE_RACE_KEY) !== 'no'; } catch { return true; }
}

export function writePreRaceOn(storage: StorageLike | null | undefined, on: boolean): void {
  try { storage?.setItem(PRE_RACE_KEY, on ? 'si' : 'no'); } catch { /* sin almacenamiento */ }
}
