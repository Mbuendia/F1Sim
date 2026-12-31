// AV8 — El punto 2 del contrato de choques-av8.mjs, que recorre los 23 circuitos (aparte, por lo que tarda).
// Va en tres partes, cada una con un tercio de los circuitos: esta, choques-sitios-2-av8 y choques-sitios-3-av8.
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { src, wrap, inside, crosses, edgeDist, hull, overlap, sunk as sunkIn, openCrashes } from '../support/choques.mjs';

export async function checkSites({ server, assert, test }, group) {
  const { load, exists, missing, calculateCarWorldPosition, carHeightAt, kitPlacementFor, loadCarModel, finish, P, D, ids, alarm, world, race, shownCar, CRASH, crashes, close } = await openCrashes({ server, assert, bits: 4, group });

  await test('AV8.2: se va a lo que hay de verdad, en los 23 circuitos', async () => {
    if (!exists) return missing();
    const { SIDE_M } = await load('/src/renderer/BridgeRenderer.ts'), through = [], split = [], sunk = [], fake = [], moving = [], pierced = [], floor = [];
    const measured = s => { const cx = s.points.reduce((a, p) => a + p.x, 0) / s.points.length, cy = s.points.reduce((a, p) => a + p.y, 0) / s.points.length; return { ...s, cx, cy, r: Math.max(...s.points.map(p => Math.hypot(p.x - cx, p.y - cy))) }; };
    const barriers = (painted, ground) => painted.solids.filter(s => /^(barrera|valla|neumaticos|tecpro|muralla|muro)$/.test(s.kind) && s.z0 < ground(s.points[0].x, s.points[0].y) + 1.2).map(measured);
    // Cuánto se le mete un muro al coche ya parado: uno fino, o su punta, no deja ninguna esquina del coche dentro. Lo blando sí se hunde, y sin alerón el coche es más corto.
    const pinned = (plan, walls) => { const c = plan.car.at(-1), body = plan.wingAt === null ? hull(c.x, c.y, c.a) : hull(c.x - 0.38 * Math.cos(c.a), c.y - 0.38 * Math.sin(c.a), c.a, 2.32); return Math.max(0, ...walls.filter(s => Math.hypot(s.cx - c.x, s.cy - c.y) < 4 + s.r).map(s => sunkIn(body, s.points) - (/^(neumaticos|tecpro)$/.test(s.kind) ? 0.5 : 0))); };
    for (const id of ids) {
      const { track, half, ground, sites, painted } = world(id), kit = kitPlacementFor(track, id, { quality: 'alto' }), mine = crashes().filter(c => c.id === id);
      // Lo que se pinta de verdad, apuntado por las mismas funciones que lo dibujan.
      const solids = barriers(painted, ground);
      const all = painted.solids.filter(s => s.kind !== 'planta').map(measured);
      for (const { t, start, plan } of mine) {
        const tag = `${id} ${t.toFixed(3)}`, site = sites.at(t), deck = id === 'suzuka' ? carHeightAt(id, track, { trackT: t }) : -1e9, bridge = deck > ground(start.x, start.y) + 1, near = solids.filter(s => Math.hypot(s.cx - start.x, s.cy - start.y) < 330 + s.r), solid = all.filter(s => Math.hypot(s.cx - start.x, s.cy - start.y) < 330 + s.r), cars = plan.car;
        for (let i = 1; i < cars.length; i++) { const a = cars[i - 1], b = cars[i]; if (a.x === b.x && a.y === b.y) continue; if (near.some(s => Math.hypot(s.cx - b.x, s.cy - b.y) < 4 + s.r && crosses(a, b, s.points))) { through.push(tag); break; } }
        const last = cars.at(-1), box = hull(last.x, last.y, last.a), deep = near.filter(s => Math.hypot(s.cx - last.x, s.cy - last.y) < 4 + s.r).flatMap(s => box.filter(p => inside(p.x, p.y, s.points)).map(p => edgeDist(p.x, p.y, s.points)));
        if (Math.max(0, ...deep) > 0.6) through.push(`${tag} (acaba dentro)`);
        const cut = pinned(plan, near); if (cut > 0.3) split.push(`${tag} ${cut.toFixed(2)} m`);
        if (cars.some(c => Math.abs(site.heightAt(c.x, c.y) - (bridge ? carHeightAt(id, track, { trackT: site.axis(c.x, c.y).t }) : ground(c.x, c.y))) > 0.5)) sunk.push(tag);
        // Cada golpe, contra algo pintado (o el muro de boxes, que pinta el juego); y sin golpe, parado en el suelo que se ve.
        const { getPitLaneGeometry } = await load('/src/utils/pitLaneGeometry.ts'), walls = getPitLaneGeometry(track).walls;
        for (const h of plan.hits) { const d = Math.min(...(bridge ? [Math.abs(Math.abs(site.axis(h.x, h.y).side) - half - SIDE_M)] : []), ...solid.filter(s => Math.hypot(s.cx - h.x, s.cy - h.y) < 14 + s.r).map(s => (inside(h.x, h.y, s.points) ? 0 : edgeDist(h.x, h.y, s.points))), ...walls.flatMap(w => w.slice(1).map((q, i) => edgeDist(h.x, h.y, [w[i], q])))); if (d > 0.8) { fake.push(`${tag} a ${d.toFixed(1)} m`); break; } }
        for (const c of [cars[Math.floor(cars.length / 3)], last]) { const axis = Math.min(...track.points.map(p => Math.hypot(p.x - c.x, p.y - c.y))), strip = kit.strips.find(s => inside(c.x, c.y, s.points)), edge = Math.min(9, ...kit.strips.map(s => edgeDist(c.x, c.y, s.points))); if (id !== 'monaco' && kit.strips.length && edge > 1 && Math.abs(axis - half) > 1.5) { const want = axis < half ? 'asfalto' : strip ? (strip.surface === 'grava' ? 'grava' : 'asfalto') : null; if (want && site.floorAt(c.x, c.y) !== want) floor.push(`${tag} ${site.floorAt(c.x, c.y)} por ${want}`); } }
        if (!(plan.stoppedAt < plan.duration - 0.2) || Math.hypot(last.x - cars.at(-12).x, last.y - cars.at(-12).y) > 0.02) moving.push(tag);
        // Los que pasan después, por cualquier línea: ni lo tocan, ni se salen, ni dan un salto.
        const blocked = [D.blockedBy(track, last)].filter(Boolean), L = track.lapLengthMeters;
        for (const lat of [-1, -0.5, 0, 0.5, 1]) { let prev = null; for (let m = -70; m <= 70; m += 2) {
          const progress = (blocked[0]?.t ?? t) + m / L, raw = { trackT: ((progress % 1) + 1) % 1, progress, lateralOffset: lat, isInPitLane: false, status: 'running' }, car = { ...raw, ...calculateCarWorldPosition(raw, track) }, drawn = D.dodge(track, blocked, car), axis = calculateCarWorldPosition({ ...raw, lateralOffset: 0 }, track);
          const side = -(drawn.worldX - axis.worldX) * Math.sin(axis.worldAngle) + (drawn.worldY - axis.worldY) * Math.cos(axis.worldAngle), moved = side - (-(car.worldX - axis.worldX) * Math.sin(axis.worldAngle) + (car.worldY - axis.worldY) * Math.cos(axis.worldAngle));
          if (overlap(box, hull(drawn.worldX, drawn.worldY, drawn.worldAngle)) || Math.abs(side) > half - 0.9 && Math.abs(side) > Math.abs(lat) * (half - 1.2) + 0.01 || (prev !== null && Math.abs(moved - prev) > 0.75)) { pierced.push(`${tag} línea ${lat} a ${m} m (${side.toFixed(1)} de ${half})`); m = 99; lat === 1; }
          prev = moved;
        } }
      }
    }
    // Tres de Mónaco que acababan con un muro clavado: el sitio, la línea, la velocidad y el dado.
    if (group === 1) { const { track: street, ground: floorOf, sites: corners, painted: city } = world('monaco'), kerbs = barriers(city, floorOf);
    for (const [t, lateralOffset, speed, seed] of [[0.30786, -0.481, 78.1, 643965], [0.335, -0.309, 46, 950171], [0.34167, 0.365, 53.3, 946277]]) {
      const car = calculateCarWorldPosition({ progress: t, lateralOffset, isInPitLane: false }, street), cut = pinned(finish(P.planCrashSteps({ x: car.worldX, y: car.worldY, angle: car.worldAngle, speed, t, seed, reason: CRASH.reason, others: [] }, corners, street, 0)), kerbs); if (cut > 0.3) split.push(`monaco ${t} ${cut.toFixed(2)} m`);
    } }
    // Los accidentes de cada parte, 277 entre las tres: doce por circuito y el del puente de Suzuka. Con golpe, más de 160 de cada 277.
    const n = [96, 97, 84][group];
    assert(crashes().length === n && !through.length, 'AV8: en 12 puntos de cada circuito, el coche no atraviesa ninguna barrera pintada', `${through.length}: ${alarm(through)}`);
    assert(!split.length, 'AV8: acaba sin que ningún muro, ni su punta, lo parta', `${split.length}: ${alarm(split)}`);
    assert(!sunk.length, 'AV8: va por el suelo del circuito, sin hundirse ni flotar', alarm(sunk));
    assert(!fake.length && crashes().filter(c => c.plan.hits.length).length > n * 160 / 277, 'AV8: cada golpe es contra una barrera que se ve, y hay golpe en la mayoría', `${crashes().filter(c => c.plan.hits.length).length} de ${n} · ${alarm(fake)}`);
    assert(!floor.length, 'AV8: frena en la grava, la hierba o el asfalto que hay pintados', alarm(floor));
    assert(!moving.length, 'AV8: acaba parado antes de que termine el cálculo', alarm(moving));
    assert(!pierced.length, 'AV8: acaba fuera de la trazada: los demás pasan por cualquier línea sin tocarlo, sin salirse y sin saltos', `${pierced.length}: ${alarm(pierced)}`);
  });

  close();
}
export default context => checkSites(context, 0);
