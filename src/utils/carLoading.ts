// [PW2, 10/12/2026] Pantalla de carga del coche. Sin three ni React: lo usan el visor 3D y la silueta de carga (CarLoader).
// - Los textos de lo que lleva bajado el modelo.
// - Lo elegido mientras carga, que el coche lleva puesto al aparecer.

/** Lo que lleva bajado el modelo: bytes y tamaño total (null si el servidor no lo dice). */
export interface LoadProgress { loaded: number; total: number | null }

/** Las dos imágenes de la silueta de carga (public/carga, sacadas de la captura lateral del coche de carbono). */
export const LOADER_LINES = 'carga/silueta-lineas.webp';
export const LOADER_FILL = 'carga/silueta-relleno.webp';
const preloaded: HTMLImageElement[] = [];

/**
 * La pantalla de temporada baja ya la silueta.
 * Así la carga del estudio, que viene justo detrás, sale entera también la primera vez y con poca conexión.
 */
export function preloadLoaderImages(base: string): void {
  if (preloaded.length || typeof Image === 'undefined') return;
  for (const file of [LOADER_LINES, LOADER_FILL]) { const image = new Image(); image.src = base + file; preloaded.push(image); }
}

const MB = 1024 * 1024;
const mb = (bytes: number) => (bytes / MB).toFixed(1).replace('.', ',');

/**
 * Porcentaje (null sin tamaño conocido), fracción con la que se llena la silueta (null: la raya la recorre sin llenarla)
 * y la línea de detalle del estudio: «Modelo de 2026 · 0,8 de 1,3 MB».
 */
export function loadingText(progress: LoadProgress | null, year?: number | null): { percent: number | null; fraction: number | null; detail: string } {
  const model = year ? `Modelo de ${year}` : 'Modelo';
  if (!progress) return { percent: null, fraction: null, detail: model };
  const { loaded, total } = progress;
  if (!total || total <= 0) return { percent: null, fraction: null, detail: `${model} · ${mb(loaded)} MB` };
  const fraction = Math.min(1, Math.max(0, loaded / total));
  return { percent: Math.round(fraction * 100), fraction, detail: `${model} · ${mb(Math.min(loaded, total))} de ${mb(total)} MB` };
}

/**
 * Lo elegido, siempre al día.
 * - `attach`: el coche llega y se pinta en ese momento con lo último elegido.
 * - `set`: cada cambio repinta el coche ya puesto.
 * - `detach`: el coche se va.
 */
export function lookKeeper<T>() {
  let look: T | undefined;
  let chosen = false;
  let dress: ((look: T) => void) | null = null;
  return {
    set(next: T) { look = next; chosen = true; dress?.(next); },
    attach(paint: (look: T) => void) { dress = paint; if (chosen) paint(look as T); },
    detach() { dress = null; },
  };
}
