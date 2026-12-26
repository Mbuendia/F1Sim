let last = 0;
/** Un respiro en un trabajo largo: si han pasado `maxMs` desde el anterior, deja que la página pinte y atienda antes de seguir. */
export async function breath(maxMs = 0): Promise<void> {
  if (performance.now() - last < maxMs) return;
  const { scheduler } = globalThis as { scheduler?: { yield?: () => Promise<void> } };
  await (scheduler?.yield ? scheduler.yield() : new Promise(resolve => setTimeout(resolve, 0)));
  last = performance.now();
}

/** Un trabajo por pasos, de una vez. */
export function finish<T>(steps: Generator<void, T>): T {
  let step = steps.next(); while (!step.done) step = steps.next();
  return step.value;
}
/** El mismo trabajo, con el mismo resultado, sin parar la página. */
export async function slowly<T>(steps: Generator<void, T>, maxMs = 30): Promise<T> {
  let step = steps.next(); while (!step.done) { await breath(maxMs); step = steps.next(); }
  return step.value;
}
