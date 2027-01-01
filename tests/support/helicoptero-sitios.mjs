// DC7 — Los edificios y el helicóptero: lo que comprueban helicoptero-sitios-dc7 y helicoptero-sitios-2-dc7, medio calendario cada uno
// (montar el mundo de los 23 circuitos no cabe en el tiempo de un módulo).
//  9. Ni los atraviesa ni los roza: siempre 5 m o más por encima de lo que tiene debajo, a ×1, a ×8 y alrededor de un coche parado.
// 10. Y no le tapan el coche: a ×1, el 7 % de la vuelta como mucho en cada circuito; a ×8, el 15 %. Los túneles no cuentan.
import { openFlight, obstacles, mean, alarm, FPS } from './helicoptero.mjs';

export async function checkPlaces({ server, assert, test }, half) {
  const { load, ids, trackOf, groundOf, fly } = await openFlight(server), { worldPlan } = await load('/src/scene3d/world/plan.ts'), { roadTunnelFor } = await load('/src/scene3d/roadTunnel.ts');
  const mine = ids.filter((_, i) => i % 2 === half), crash = [], hidden = [], all = { 1: [], 8: [] };
  await test('DC7.9 y DC7.10: los edificios', () => {
    for (const id of mine) {
      const world = obstacles(worldPlan(trackOf(id), id, 'alto').solids, groundOf(id)), T = roadTunnelFor(id);
      for (const speed of [1, 8]) {
        const f = fly(id, { speed }).slice(FPS / 2), step = speed === 1 ? 4 : 1; let seen = 0, hid = 0, room = Infinity, where = 0;
        for (let i = 0; i < f.length; i += step) { const q = f[i], e = q.view.position, r = e.z - world.top(e.x, e.y); if (r < room) { room = r; where = q.t; } if (T && q.t > T.from && q.t < T.to) continue; seen++; if (world.hides(e, q.p)) hid++; }
        const share = 100 * hid / Math.max(1, seen); all[speed].push(share);
        if (room < 5) crash.push(`${id} ×${speed}: ${room.toFixed(0)} m en ${where.toFixed(2)}`);
        if (share > (speed === 1 ? 7 : 15)) hidden.push(`${id} ×${speed}: ${share.toFixed(0)} %`);
      }
      // Un coche averiado en seis sitios de la vuelta: 25 s dando vueltas a su alrededor.
      for (let n = 0; n < 6; n++) { const f = fly(id, { from: trackOf(id).lapLengthMeters * (n + 0.5) / 6, seconds: 28, pace: t => Math.max(0, 1 - t / 2) }), room = Math.min(...f.filter((_, i) => i % 6 === 0).map(q => q.view.position.z - world.top(q.view.position.x, q.view.position.y))); if (room < 5) crash.push(`${id}, coche parado en ${((n + 0.5) / 6).toFixed(2)}: ${room.toFixed(0)} m`); }
    }
    assert(mine.length >= 11, 'DC7.9: medio calendario', String(mine.length));
    assert(!crash.length, 'DC7.9: siempre 5 m o más por encima de lo que tiene debajo', alarm(crash));
    assert(!hidden.length, 'DC7.10: el coche, tapado el 7 % de la vuelta como mucho a ×1 y el 15 % a ×8', alarm(hidden));
    assert(mean(all[1]) <= 3 && mean(all[8]) <= 5, 'DC7.10: y de media entre los circuitos, el 3 % y el 5 %', `${mean(all[1]).toFixed(1)} % y ${mean(all[8]).toFixed(1)} %`);
  });
}
