// [PW2, 10/12/2026] Retratos hechos. Los 40 coches de serie (10 equipos, de 2023 a 2026) van ya dentro del juego, en
// public/retratos/. Los hace scripts/build-car-portraits.mjs (npm run retratos) con el mismo 3D de carPortraits3d.ts.
// Cada uno guarda la huella de lo que lleva pintado: modelo del año, dorsal y livery.
// - Un coche que pide lo mismo usa la imagen, sin WebGL ni modelo.
// - Uno con livery propia se sigue haciendo en el momento.
// Sin three: lo usa la partida nueva desde el primer pintado.
import index from '../data/carPortraits.json';
import { liveryFor } from '../data/liveries';
import { carModelFiles } from './carModel3d';

/** Sube si cambian la luz, la cámara o el tamaño de los retratos (carPortraits3d.ts): obliga a rehacerlos. */
export const PORTRAIT_STYLE = 1;
/** Carpeta de los retratos hechos, dentro de la base del juego. */
export const PORTRAIT_FOLDER = 'retratos/';

/** Lo que pinta un retrato: equipo, dorsal, livery (sin ella, la del equipo) y año del coche. */
export interface PortraitJob { id: string; number: number; key?: string; livery?: object; year?: number | null }
type Entry = { archivo: string; huella: string; bytes: number };
const PORTRAITS: Record<string, Entry> = index.retratos;

/** JSON con las claves ordenadas: el mismo coche da siempre el mismo texto. */
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

/** FNV-1a de 32 bits en hexadecimal: corta y estable (no es para seguridad). */
function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 0x01000193) >>> 0; }
  return hash.toString(16).padStart(8, '0');
}

/** Huella de lo que lleva pintado un retrato: si cambia la livery, el dorsal, el coche del año o el estilo, cambia. */
export function portraitFingerprint(job: PortraitJob): string {
  return fnv1a(stable({ estilo: PORTRAIT_STYLE, modelo: carModelFiles(job.year).file, dorsal: job.number, livery: job.livery ?? liveryFor(job.id) }));
}

/** Imagen del retrato hecho de ese coche, o undefined si no lo hay o no pinta lo mismo (una livery propia). */
export function premadePortrait(job: PortraitJob, base: string): string | undefined {
  if (job.year == null) return undefined;
  const entry = PORTRAITS[`${job.id}-${job.year}`];
  return entry && entry.huella === portraitFingerprint(job) ? `${base}${PORTRAIT_FOLDER}${entry.archivo}` : undefined;
}

const preloaded: HTMLImageElement[] = [];
/** Carga y descodifica los 40 en memoria (van instalados): cambiar de año los pinta en el mismo instante. */
export function preloadPortraits(base: string): void {
  if (preloaded.length || typeof Image === 'undefined') return;
  for (const entry of Object.values(PORTRAITS)) {
    const image = new Image();
    image.decoding = 'async';
    image.src = `${base}${PORTRAIT_FOLDER}${entry.archivo}`;
    image.decode?.().catch(() => { /* sin imagen: esa tarjeta se queda con la silueta */ });
    preloaded.push(image);
  }
}
