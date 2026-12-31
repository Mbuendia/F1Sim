/** [AV9] Encarga las texturas de las superficies a otro hilo, para que la pantalla no se pare. Si no puede ser, se hacen aquí a trozos. */
import type { QualityLevel } from '../../settings/quality';
import { slowly } from '../../utils/breath';
import { bakeSteps, type Layer } from './surfaceRecipes';

/** Puntos de lado en cada calidad. En la baja no se usan. */
export const SURFACE_SIDE: Record<QualityLevel, number> = { alto: 512, medio: 256, bajo: 0 };
export interface Baking { /** Los puntos, o null si se ha parado antes de acabar. */ done: Promise<Uint8Array | null>; stop(): void }

export function bakeSurfaces(side: number, only?: readonly Layer[]): Baking {
  let worker: Worker | null = null, stopped = false, finish: (data: Uint8Array | null) => void = () => undefined;
  const close = () => { worker?.terminate(); worker = null; };
  const here = async () => { const work = bakeSteps(side, only); return slowly((function* () { for (;;) { if (stopped) return null; const step = work.next(); if (step.done) return step.value; yield; } })()); };
  const done = new Promise<Uint8Array | null>(resolve => {
    finish = resolve;
    const alone = () => { close(); if (!stopped) here().then(resolve, () => resolve(null)); };
    if (typeof Worker === 'undefined') { alone(); return; }
    try {
      worker = new Worker(new URL('./surfaceBake.worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (event: MessageEvent<Uint8Array>) => { close(); resolve(event.data); };
      worker.onerror = event => { event.preventDefault(); alone(); };
      worker.postMessage({ side, only });
    } catch { alone(); }
  });
  return { done, stop: () => { stopped = true; close(); finish(null); } };
}
