/**
 * [AV7] Las cortinillas (entrada al Gran Premio, ganador y campeón): salen salvo que se apaguen en Ajustes. Se guarda en
 * el navegador, no en la partida.
 */
export const CURTAINS_KEY = 'f1sim.cortinillas';

interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void }

export function readCurtainsOn(storage: StorageLike | null | undefined): boolean {
  try { return storage?.getItem(CURTAINS_KEY) !== 'no'; } catch { return true; }
}

export function writeCurtainsOn(storage: StorageLike | null | undefined, on: boolean): void {
  try { storage?.setItem(CURTAINS_KEY, on ? 'si' : 'no'); } catch { /* sin almacenamiento */ }
}
