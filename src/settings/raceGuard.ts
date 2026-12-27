/**
 * Red de seguridad del móvil. Si una página pide demasiada memoria, el sistema la cierra sin avisar. La carrera 3D deja una
 * marca mientras se ve; si al volver sigue ahí, es que la cerraron en plena carrera: la siguiente entra en calidad baja y, si
 * pasa otra vez, en la vista 2D. Dura una semana, y solo cuenta con la calidad en automático.
 */
export type Fallback = 'bajo' | '2d' | null;
interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void }
interface Mark { running?: string; cap?: Fallback; at: number }
export const GUARD_KEY = 'f1sim.carrera3d';
const WEEK = 7 * 864e5;

export function raceGuard(storage: StorageLike | null | undefined, now: () => number = Date.now) {
  const read = (): Mark | null => { try { const m = JSON.parse(storage?.getItem(GUARD_KEY) ?? 'null') as Mark | null; return m && now() - m.at < WEEK ? m : null; } catch { return null; } };
  const write = (m: Mark) => { try { storage?.setItem(GUARD_KEY, JSON.stringify(m)); } catch { /* sin almacenamiento */ } };
  return {
    /** Con qué hay que entrar: null, lo de siempre. */
    fallback(): Fallback {
      const m = read(); if (!m) return null;
      if (m.running) { m.cap = m.running === 'bajo' ? '2d' : 'bajo'; m.at = now(); delete m.running; write(m); }
      return m.cap ?? null;
    },
    /** La carrera 3D se está viendo. */
    watch(level: string): void { write({ cap: read()?.cap, at: now(), running: level }); },
    /** Se ha salido, o la página está en segundo plano (ahí el sistema la cierra cuando quiere y no significa nada). */
    rest(): void { const m = read(); if (m?.running) write({ cap: m.cap, at: m.at }); },
  };
}
