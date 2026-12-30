import { useEffect, useRef } from 'react';
import { GUARD_KEY } from './leaveRace';
import { backHeld } from './backHold';

/**
 * [Móvil P2, 27/12/2026] El botón (o gesto) «atrás» del navegador dentro del juego. Hay una sola entrada propia en el
 * historial, encima de la de la página: «atrás» la gasta, el juego vuelve a la pantalla anterior y la entrada se repone.
 * En la portada no se repone: ahí «atrás» sale del juego. En carrera manda useLeaveGuard (MJ9), que pregunta.
 */
type Step = { current: () => void };
/** Lo abierto por encima de la pantalla (un aviso, una ficha, un paso, una pestaña); lo último que se abrió, al final. */
const steps: Step[] = [];

/** Al salir de una sala abierta con su enlace, la dirección sin el código: la entrada de abajo lo conserva y «atrás» lo devolvía. */
let cleanPath: string | undefined;
export function dropRoomLink(): void {
  cleanPath = location.pathname;
  history.replaceState(history.state, '', cleanPath);
}

const push = () => { try { if (!history.state?.[GUARD_KEY]) history.pushState({ ...(history.state ?? {}), [GUARD_KEY]: true }, '', cleanPath); } catch { /* sin historial */ } };

/** Mientras `active`, «atrás» llama a `onBack` antes de cambiar de pantalla. */
export function useBackStep(active: boolean, onBack: () => void): void {
  const back = useRef(onBack);
  back.current = onBack;
  useEffect(() => {
    if (!active) return;
    steps.push(back);
    return () => { const at = steps.lastIndexOf(back); if (at >= 0) steps.splice(at, 1); };
  }, [active]);
}

/** Lo pone App una vez: `onBack` cambia a la pantalla anterior, o null si no hay ninguna (la portada). */
export function useBackButton(onBack: (() => void) | null): void {
  const back = useRef(onBack);
  back.current = onBack;
  const inside = onBack !== null;
  useEffect(() => { if (inside && !backHeld()) push(); }, [inside]);
  useEffect(() => {
    const onPop = () => {
      if (backHeld()) return;
      const step = steps[steps.length - 1];
      if (!step && !back.current) { history.back(); return; }
      push();
      (step ?? { current: back.current! }).current();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
}
