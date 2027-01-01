// DC5 — El punto 4 del contrato de accidentes-dc5.mjs: cómo son los accidentes y los trompos (aparte, por lo que tardan).
import { openCrashes } from '../support/choques.mjs';

/** `group`: una de las tres partes de los circuitos (accidentes-formas-2-dc5 y -3- llevan las otras). */
export async function checkShapes({ server, assert, test }, group) {
  const { load, calculateCarWorldPosition, finish, P, ids, alarm, world, close } = await openCrashes({ server, assert, bits: 4, group });
  const A = await load('/src/simulation/Accidents.ts'), { crashReason } = await load('/src/simulation/Runoff.ts');

  await test('DC5.4: de morro y de espaldas', () => {
    const bad = [], seen = {}; for (const id of ids) {
      const { sim, track, sites } = world(id), spots = A.cornerSpots(track), hard = spots.filter(t => sim.runoffSurfaceAt(t) !== 'asphalt'), from = hard.length ? hard : spots, kinds = { morro: 0, trasera: 0 };
      for (let k = 0; k < 18; k++) {
        const t = from[Math.floor((k + 0.5) * from.length / 18)], car = calculateCarWorldPosition({ progress: t, lateralOffset: k % 2 ? 0.4 : -0.4, isInPitLane: false }, track), plan = finish(P.planCrashSteps({ x: car.worldX, y: car.worldY, angle: car.worldAngle, speed: 42 + (k * 11) % 36, t, seed: 300 + k * 7, reason: crashReason(sim.runoffSurfaceAt(t)), others: [] }, sites, track, 4));
        // Con qué da primero en el golpe fuerte y cuánto iba cruzado; si no da con nada, cómo acaba.
        const hit = plan.hits.find(h => !h.scrape), at = P.crossed(plan.car, hit ? hit.t : Math.max(0.3, plan.stoppedAt - 0.3)); if (!hit || hit.front ? at < 1 : false) kinds.morro++; else if (hit ? !hit.front && at > 0.5 : at > 1.8) kinds.trasera++;
      }
      seen[id] = `${kinds.morro}/${kinds.trasera}`; if (!kinds.morro || !kinds.trasera) bad.push(`${id}: ${kinds.morro} de morro y ${kinds.trasera} con la trasera por delante`);
    }
    assert(ids.length >= 7 && !bad.length, 'DC5: en cada circuito aparecen al menos un golpe de morro y uno con la trasera por delante', alarm(bad) || Object.values(seen).join(' '));
  });

  close();
}
export default ctx => checkShapes(ctx, 0);
