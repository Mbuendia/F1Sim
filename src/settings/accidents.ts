/** [DC5] Cuántos accidentes quieres en la carrera: de fábrica, «Más». Se guarda en el navegador y vale para la siguiente carrera. */
import { isAccidentLevel, type AccidentLevel } from '../simulation/Accidents';

export const ACCIDENTS_KEY = 'f1sim.accidentes';
interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void }

export function readAccidentLevel(storage: StorageLike | null | undefined): AccidentLevel {
  try { const v = storage?.getItem(ACCIDENTS_KEY); return isAccidentLevel(v) ? v : 'mas'; } catch { return 'mas'; }
}
export function writeAccidentLevel(storage: StorageLike | null | undefined, level: AccidentLevel): void {
  try { storage?.setItem(ACCIDENTS_KEY, level); } catch { /* sin almacenamiento */ }
}
