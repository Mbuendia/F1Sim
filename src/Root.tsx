import { lazy, startTransition, Suspense, useEffect, useState, type ComponentType } from 'react';
import { LandingPage } from './components/LandingPage';
import { codeFromLink } from './net/roomCode';
import { markLoad } from './perf/loadMarks';
import { LoadingScreen } from './components/LoadingScreen';
import { useBootProgress } from './utils/bootProgress';

/**
 * [PF8, LCP] Arranque ligero: lo primero que se pinta es la portada, que solo necesita React y su propio código; el
 * juego entero (App, el motor, las pantallas) se carga aparte y se precarga con la primera señal de que se va a jugar,
 * así que al pulsar «Jugar» normalmente ya está. Con un enlace de sala se entra directo al juego, como antes.
 * Antes la portada esperaba a bajar y ejecutar todo el juego: LCP de 5 s en un móvil con 4G lenta.
 */
const App = lazy(() => import('./App'));
// [OF3] Aviso de versión nueva, en todas las pantallas (también la portada); se carga aparte, tras el primer pintado.
const UpdateNotice = lazy(() => import('./components/UpdateNotice'));
const notice = <Suspense fallback={null}><UpdateNotice /></Suspense>;

/** Con un enlace de sala (?sala=…) no se enseña la portada; tampoco al recargar con el juego abierto en esta pestaña. */
export function startsInGame(href: string, reopened = false): boolean {
  return reopened || codeFromLink(href) !== null;
}
const OPEN = 'f1sim.abierto';
function wasOpen(): boolean { try { return sessionStorage.getItem(OPEN) !== null; } catch { return false; } }

/**
 * Precarga del juego con la primera señal de que se va a jugar (mover el puntero, tocar o pulsar una tecla). Al medir,
 * precargarlo en cuanto el navegador quedaba libre metía más de un segundo de trabajo en un móvil justo después del primer
 * pintado (TBT de 586 ms a 1,6 s); así ese trabajo solo llega cuando alguien está delante.
 */
const INTENT = ['pointermove', 'pointerdown', 'touchstart', 'keydown'] as const;
function onFirstIntent(fn: () => void): () => void {
  let done = false;
  const fire = () => { if (done) return; done = true; off(); fn(); };
  const off = () => { for (const type of INTENT) window.removeEventListener(type, fire); };
  for (const type of INTENT) window.addEventListener(type, fire, { passive: true, once: true });
  return off;
}

/** [PF10] Mientras baja el juego: la pantalla de carga con los archivos que van llegando. */
function BootLoading() {
  return <LoadingScreen {...useBootProgress()} />;
}

export default function Root() {
  const [inGame, setInGame] = useState(() => typeof location !== 'undefined' && startsInGame(location.href, wasOpen()));
  // [Móvil P0] Desde el primer toque, el botón dice «Cargando»; la portada sigue hasta que el juego está listo.
  const [busy, setBusy] = useState(false);
  // Ya bajado, se monta sin la espera de `lazy`, y como transición: la portada no se quita hasta que el juego está pintado.
  const [Game, setGame] = useState<ComponentType<{ startAt: 'menu' }>>(() => App);
  const { items, phase } = useBootProgress(busy && !inGame);
  // [PF1] Marca de carga: la primera pantalla del juego está lista.
  useEffect(() => { markLoad('menu'); }, []);
  // Con un respiro: abrir el juego ocupa el móvil un momento y el botón tiene que haber cambiado antes.
  useEffect(() => onFirstIntent(() => { setTimeout(() => { void import('./App'); }, 250); }), []);
  useEffect(() => { if (inGame) try { sessionStorage.setItem(OPEN, '1'); } catch { /* sin almacén: al recargar, la portada */ } }, [inGame]);
  const open = async () => {
    setBusy(true);
    await new Promise(done => setTimeout(done, 80));
    // Si falla la descarga, lo dice la pantalla del juego, como siempre.
    await import('./App').then(m => setGame(() => m.default), () => {});
  };
  if (!inGame) return <><LandingPage onEnter={() => startTransition(() => setInGame(true))} prepare={open} busy={busy} loading={busy ? { label: phase, loaded: items.filter(i => i.done).length, total: items.length } : null} />{notice}</>;
  return (
    <Suspense fallback={<BootLoading />}>
      <Game startAt="menu" />
      {notice}
    </Suspense>
  );
}
