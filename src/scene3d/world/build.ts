/** [MC] Las mallas del mundo de un circuito, listas para la escena. Mojarlo solo cambia un valor compartido: nada se vuelve a preparar. */
import * as THREE from 'three';
import { construct, constructSteps, type World } from './construct';
import { hasWorld } from './data';
import { dispose, type WorldPlan } from './plan';
import { worldUniforms, type Uniforms } from './uniforms';

export interface BuiltWorld { group: THREE.Group; world: World | null; uniforms: Uniforms; setWet(wet: number): void; dispose(): void }

type What = Pick<WorldPlan, 'id' | 'level' | 'track'>;
export const buildWorld = (plan: What, uniforms: Uniforms = worldUniforms()): BuiltWorld => built(hasWorld(plan.id) ? construct(plan.track, plan.id, plan.level, uniforms) : null, uniforms);

/** Uno detrás de otro: el terreno de Mónaco guarda datos comunes mientras se monta. */
let turn: Promise<unknown> = Promise.resolve();
/** Igual, sin parar la pantalla: suelta el hilo entre trozo y trozo. `stop` lo deja a medias (se ha salido de la carrera). */
export function buildWorldSlowly(plan: What, uniforms: Uniforms, stop: () => boolean): Promise<BuiltWorld | null> {
  const job = turn.then(async () => {
    const work = constructSteps(plan.track, plan.id, plan.level, uniforms);
    for (;;) {
      await new Promise(resolve => setTimeout(resolve, 0));
      if (stop()) return null;
      const until = performance.now() + 30;
      let step = work.next(); while (!step.done && performance.now() < until) step = work.next();
      if (step.done) return built(step.value, uniforms);
    }
  });
  turn = job.catch(() => undefined);
  return job;
}
function built(world: World | null, uniforms: Uniforms): BuiltWorld {
  const group = world?.group ?? new THREE.Group();
  return { group, world, uniforms, setWet: wet => { uniforms.uMojado.value = Math.min(1, Math.max(0, wet)); }, dispose: () => { group.removeFromParent(); dispose(group); } };
}
