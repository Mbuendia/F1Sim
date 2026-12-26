/**
 * [AV7] El turno de las cortinillas. El juego pide una con `play` y recibe, siempre y en este orden, `covered` (la
 * cuchilla ya tapa la pantalla: la de antes se puede ir), `settled` (todo está en su sitio: lo pesado se puede cargar
 * detrás), `reveal` (vuelve a tapar: la siguiente se puede poner) y el final. Da igual que se vea entera, que se salte o
 * que no se pueda cargar: la partida sigue igual. No espera a lo que se carga; si esa carga ocupa el equipo al ir a cerrar,
 * el cierre empieza en cuanto lo suelta y se ve entero. Lo pinta components/CurtainHost.tsx, por encima de cualquier pantalla.
 */
import { BLADE_SECONDS, CURTAIN_SECONDS, CURTAIN_STILL_SECONDS, SETTLED_SECONDS, type CurtainCard } from '../simulation/Curtains';

export interface CurtainHooks { covered?(): void; settled?(): void; reveal?(): void }
export type CurtainEnd = 'vista' | 'saltada' | 'sin cortinilla';
/** `leaving`: la cuchilla de salida ya está pasando. */
export interface CurtainView { id: number; card: CurtainCard; still: boolean; leaving: boolean }
export interface CurtainTimers { set(run: () => void, ms: number): number; clear(id: number): void }

/** Lo que se espera a que se cargue la cortinilla (ms): normalmente ya está; si no llega, se sigue sin ella. */
const LOAD_LIMIT_MS = 1200;
/** El cierre (ms): lo que tarda la cuchilla en cruzar entera (--t-pausado en el CSS) y lo que se pasa del final. */
const LEAVE_MS = 800, TAIL_MS = 40;

/** `painted`: se cumple cuando la cortinilla ya está en pantalla; los tiempos cuentan desde ahí, a la par que la cuchilla. */
export function createCurtainStage({ load, timers, painted }: { load: () => Promise<unknown>; timers: CurtainTimers; painted?: () => Promise<void> }) {
  const listeners = new Set<() => void>();
  let view: CurtainView | null = null, skipNow: (() => void) | null = null, ids = 0, queue: Promise<unknown> = Promise.resolve();
  const show = (next: CurtainView | null) => { view = next; listeners.forEach(listener => listener()); };
  const safely = (hook?: () => void) => { try { hook?.(); } catch (error) { console.error(error); } };

  const loaded = () => new Promise<boolean>(resolve => {
    const limit = timers.set(() => resolve(false), LOAD_LIMIT_MS);
    const settle = (ok: boolean) => { timers.clear(limit); resolve(ok); };
    try { load().then(() => settle(true), () => settle(false)); } catch { settle(false); }
  });

  const run = async (card: CurtainCard, hooks: CurtainHooks, still: boolean): Promise<CurtainEnd> => {
    if (!await loaded()) { safely(hooks.covered); safely(hooks.settled); safely(hooks.reveal); return 'sin cortinilla'; }
    return new Promise(resolve => {
      const total = (still ? CURTAIN_STILL_SECONDS : CURTAIN_SECONDS)[card.kind] * 1000, blade = still ? 0 : BLADE_SECONDS * 1000;
      const pending: number[] = [], steps = [hooks.covered, hooks.settled, hooks.reveal];
      const advance = (count: number) => { while (steps.length > 3 - count) safely(steps.shift()); };
      const after = (run: () => void, ms: number) => { pending.push(timers.set(run, ms)); };
      const finish = (end: CurtainEnd) => {
        if (!skipNow) return;
        skipNow = null;
        pending.forEach(id => timers.clear(id));
        advance(3);
        show(null);
        resolve(end);
      };
      skipNow = () => finish('saltada');
      const now: CurtainView = { id: ++ids, card, still, leaving: false };
      show(now);
      const start = () => {
        if (view !== now) return;
        if (still) { advance(2); after(() => finish('vista'), total); return; }
        after(() => advance(1), blade);
        after(() => advance(2), SETTLED_SECONDS[card.kind] * 1000);
        after(() => {
          show({ ...now, leaving: true });
          after(() => advance(3), blade);
          after(() => finish('vista'), LEAVE_MS);
        }, total + TAIL_MS - LEAVE_MS);
      };
      if (painted) painted().then(start, start); else start();
    });
  };

  return {
    /** Pone una cortinilla; si hay otra, espera a que acabe. */
    play(card: CurtainCard, hooks: CurtainHooks = {}, { still = false }: { still?: boolean } = {}): Promise<CurtainEnd> {
      const turn = queue.then(() => run(card, hooks, still));
      queue = turn;
      return turn;
    },
    skip(): void { skipNow?.(); },
    current: (): CurtainView | null => view,
    subscribe(listener: () => void): () => void { listeners.add(listener); return () => { listeners.delete(listener); }; },
  };
}
export type CurtainStage = ReturnType<typeof createCurtainStage>;

/**
 * El teclado mientras hay una cortinilla: Escape, Intro o Espacio la saltan y ninguna tecla llega a la pantalla de abajo.
 * Una tecla que sigue apretada no vuelve a contar hasta que se suelta, tampoco en la pantalla que viene detrás.
 */
export function createKeyGuard(stage: Pick<CurtainStage, 'current' | 'skip'>) {
  let held: string | null = null;
  const swallow = (event: KeyboardEvent) => { event.preventDefault(); event.stopImmediatePropagation(); };
  return {
    down(event: KeyboardEvent): void {
      if (held === event.key && event.repeat) { swallow(event); return; }
      if (!event.repeat) held = null;
      if (!stage.current()) return;
      const shortcut = event.ctrlKey || event.metaKey || event.altKey;
      if (event.key === 'Escape' || event.key === 'Enter' || event.key === ' ') {
        swallow(event);
        held = event.key;
        if (!event.repeat) stage.skip();
      } else if (event.key === 'Tab' && !shortcut) swallow(event);
      else event.stopImmediatePropagation();
    },
    up(event: KeyboardEvent): void {
      if (held !== event.key) return;
      held = null;
      swallow(event);
    },
  };
}

export const loadCurtainScreen = () => import('../components/CurtainScreen');
/** Dos fotogramas: en el segundo ya se ha pintado. Con la pestaña oculta no hay fotogramas, así que tampoco se espera más. */
const painted = () => new Promise<void>(resolve => {
  const limit = window.setTimeout(resolve, 400);
  requestAnimationFrame(() => requestAnimationFrame(() => { window.clearTimeout(limit); resolve(); }));
});
export const curtainStage = createCurtainStage({
  load: loadCurtainScreen,
  timers: { set: (run, ms) => window.setTimeout(run, ms), clear: id => window.clearTimeout(id) },
  painted,
});
