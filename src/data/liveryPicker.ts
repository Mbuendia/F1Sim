// [PW4, 10/12/2026] El selector de color del editor de livery (maqueta pw4-color, aprobada por el usuario): el campo #hex,
// los colores usados hace poco (los 6 últimos, guardados en el dispositivo) y las muestras con los colores de tu equipo ese
// año. Sin three ni React: lo usan el editor y los tests.
import { colorDistance } from './playerLivery';
import { seasonLivery } from './seasonLiveries';

/** Cuántos colores recientes se guardan. */
export const RECENT_MAX = 6;
const RECENT_KEY = 'f1_livery_recent';

/** El color escrito en el campo #hex, como #rrggbb en minúsculas; null si no es un color (seis cifras hexadecimales). */
export function parseHex(text: string): string | null {
  const t = text.trim().replace(/^#/, '');
  return /^[0-9a-fA-F]{6}$/.test(t) ? `#${t.toLowerCase()}` : null;
}

/** Un color usado pasa el primero, sin repetir, con RECENT_MAX como mucho. */
export function pushRecent(list: readonly string[], color: string): string[] {
  const c = color.toLowerCase();
  return [c, ...list.filter(x => x.toLowerCase() !== c)].slice(0, RECENT_MAX);
}

/** Los colores de tu equipo ese año (los de su livery y sus piezas), sin dos casi iguales, más blanco y negro. */
export function teamSwatches(teamId: string, year: number): string[] {
  const livery = seasonLivery(teamId, year, 0);
  const out: string[] = [];
  for (const c of [livery.primary, livery.secondary, ...Object.values(livery.zones ?? {}), '#ffffff', '#111111']) {
    const hex = typeof c === 'string' ? parseHex(c) : null;
    if (hex && !out.some(x => colorDistance(x, hex) < 40)) out.push(hex);
  }
  return out.slice(0, RECENT_MAX);
}

/** Los colores recientes guardados en el dispositivo (ninguno si no hay almacenamiento). */
export function loadRecent(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(saved) ? saved.map(x => (typeof x === 'string' ? parseHex(x) : null)).filter((x): x is string => x !== null).slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

export function saveRecent(list: readonly string[]): void {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, RECENT_MAX))); } catch { /* sin almacenamiento: solo en esta sesión */ }
}
