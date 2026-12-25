/**
 * [OF3, 25/12/2026] Publicar una versión borra los archivos de la anterior: quien tenía la portada abierta (o guardada por el
 * navegador) pide uno que ya no está y salía «Algo ha fallado». Recargar trae la portada nueva: se hace solo, una vez.
 */
const MISSING_FILE = /dynamically imported module|importing a module script failed|valid JavaScript MIME type|unable to preload CSS/i;
const KEY = 'f1sim-recarga', AGAIN_MS = 600_000;

type ReloadWindow = Pick<Window, 'sessionStorage'> & { navigator: { onLine?: boolean }; location: { reload(): void } };

/** Recarga la página si el error es de un archivo que ya no existe. Contesta si lo ha hecho; nunca dos veces seguidas. */
export function reloadForNewBuild(error: Error, win: ReloadWindow = window): boolean {
  if (!MISSING_FILE.test(error.message) || win.navigator.onLine === false) return false;
  try {
    // Sin poder apuntar el intento no se recarga: si el archivo faltara de verdad, no acabaría nunca.
    const last = win.sessionStorage.getItem(KEY);
    if (last !== null && Date.now() - Number(last) < AGAIN_MS) return false;
    win.sessionStorage.setItem(KEY, String(Date.now()));
  } catch { return false; }
  win.location.reload();
  return true;
}
