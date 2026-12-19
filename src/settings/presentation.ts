/**
 * [GP2] Cuándo sale la presentación del circuito: sola la primera vez que se entra al fin de semana de cada Gran Premio
 * (si no ha empezado) y siempre que se pida desde el fin de semana. El ajuste y lo ya visto se guardan en el navegador,
 * no en la partida.
 */
export const PRESENTATION_KEY = 'f1sim.presentacion';
export const PRESENTATION_SEEN_KEY = 'f1sim.presentacionVista';
/** Presentaciones vistas que se recuerdan (las más recientes). */
const SEEN_CAP = 60;

interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void }

export function readPresentationOn(storage: StorageLike | null | undefined): boolean {
  try { return storage?.getItem(PRESENTATION_KEY) !== 'no'; } catch { return true; }
}

export function writePresentationOn(storage: StorageLike | null | undefined, on: boolean): void {
  try { storage?.setItem(PRESENTATION_KEY, on ? 'si' : 'no'); } catch { /* sin almacenamiento */ }
}

/** Clave de una presentación: la partida, la temporada y la ronda. */
export function presentationKey(career: string, season: number, round: number): string {
  return `${career}|${season}|${round}`;
}

function readSeen(storage: StorageLike | null | undefined): string[] {
  try {
    const list: unknown = JSON.parse(storage?.getItem(PRESENTATION_SEEN_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
  } catch { return []; }
}

export function wasPresented(storage: StorageLike | null | undefined, key: string): boolean {
  return readSeen(storage).includes(key);
}

export function markPresented(storage: StorageLike | null | undefined, key: string): void {
  const list = [...readSeen(storage).filter(x => x !== key), key].slice(-SEEN_CAP);
  try { storage?.setItem(PRESENTATION_SEEN_KEY, JSON.stringify(list)); } catch { /* sin almacenamiento */ }
}

/** Sale sola si está activada, no se ha visto y el fin de semana no ha empezado; pedida desde el fin de semana, siempre. */
export function shouldPresent(state: { on: boolean; seen: boolean; started: boolean; replay?: boolean }): boolean {
  return Boolean(state.replay) || (state.on && !state.seen && !state.started);
}
