// [DC6] Lo que comparten repeticion-planos-dc6, -2 y -3: el punto 2 del contrato de repeticion-dc6.mjs, en un tercio de los circuitos cada uno.
import * as THREE from 'three';
import { openCrashes, overlap, hull } from './choques.mjs';

const KINDS = { accidente: { reason: '💥 ACCIDENTE CONTRA MURO' }, avería: { reason: '🔥 FALLO MOTOR V6' }, trompo: { kind: 'trompo', sec: 9 }, salida: { kind: 'salida', sec: 9 } };
export async function checkShots({ server, assert, test }, group) {
  const { load, race, crashes, world, P, finish, ids, alarm, close } = await openCrashes({ server, assert, bits: 3, group }), C = await load('/src/scene3d/replayCamera.ts');

  await test('DC6.2: es una repetición', async () => {
    const bad = { antes: [], larga: [], coches: [], plano: [], tapado: [], encima: [] }; let worst = 0;
    for (const [i, circuit] of ids.entries()) {
      // Cada circuito, con una cosa distinta; el accidente, en todos (abajo).
      const name = Object.keys(KINDS)[(i + group) % 4], at = 0.13 + 0.31 * (i % 3), r = await race({ circuit, at, seconds: 15, events: [{ id: 3, at: 3, ...KINDS[name] }] }), shots = r.log.filter(x => x.inset), who = `${circuit}, ${name}`, id = r.id(3), ground = world(circuit).ground, start = r.log.findLast(x => x.run < 3).time;
      if (!shots.length) { bad.antes.push(`${who}: no sale`); continue; }
      if (shots[0].inset.timeSec > start - 2) bad.antes.push(who); if (r.log.filter(x => x.replay).length / 30 > 8.05 || shots.at(-1).inset.timeSec - shots[0].inset.timeSec > 8.05) bad.larga.push(who);
      const site = world(circuit).sites.at(at); let off = 0, hidden = 0, out = 0, hits = 0, seen = 0;
      for (const x of shots) {
        const t = x.inset.timeSec, k = r.log.findIndex(y => y.time >= t), b = r.log[k], a = r.log[k - 1] ?? b, u = (t - a.time) / Math.max(1e-6, b.time - a.time), me = x.inset.cars.find(c => c.id === id), v = x.inset.view;
        // Los que no tienen que esquivar a nadie, donde estaban. En este banco todos van a 250 km/h, también en la horquilla: entre dos fotogramas grabados se come un metro.
        for (const c of x.inset.cars) { if (c.id === id || Math.hypot(c.worldX - me.worldX, c.worldY - me.worldY) < 70) continue; const p = a.engine.find(q => q.id === c.id), q = b.engine.find(z => z.id === c.id), d = Math.hypot(c.worldX - p.worldX - (q.worldX - p.worldX) * u, c.worldY - p.worldY - (q.worldY - p.worldY) * u); seen++; if (d > 1.3) off++; }
        if (C.between(site, v.position, { x: me.worldX, y: me.worldY }) === 2) hidden++;
        for (const c of x.inset.cars) if (c.id !== id && Math.hypot(c.worldX - me.worldX, c.worldY - me.worldY) < 6 && overlap(hull(c.worldX, c.worldY, c.worldAngle, 2.5, 0.8), hull(me.worldX, me.worldY, me.worldAngle, 2.5, 0.8))) hits++;
        const cam = new THREE.PerspectiveCamera(v.fov, 16 / 9, 0.1, 8000); cam.position.set(v.position.x, v.position.z, v.position.y); cam.lookAt(v.target.x, v.target.z, v.target.y); cam.updateMatrixWorld(); const p = new THREE.Vector3(me.worldX, ground(me.worldX, me.worldY) + 0.5, me.worldY).project(cam); worst = Math.max(worst, Math.abs(p.x), Math.abs(p.y)); if (Math.abs(p.x) > 0.85 || Math.abs(p.y) > 0.85 || p.z > 1) out++;
      }
      if (off > seen * 0.005) bad.coches.push(`${who}: ${off} de ${seen}`); if (out) bad.plano.push(`${who}: ${out} de ${shots.length}`); if (hidden > shots.length * 0.15) bad.tapado.push(`${who}: ${hidden} de ${shots.length}`); if (hits) bad.encima.push(`${who}: ${hits}`);
    }
    for (const c of crashes()) {
      const { track, sites } = world(c.id), site = sites.at(c.t), { plan } = c, hit = plan.hits.find(h => !h.scrape) ?? plan.car.at(-1), end = plan.car.at(-1), eye = finish(C.standSteps(track, site, { hit, end, looks: [P.poseAt(plan, 0.2), P.poseAt(plan, (hit.t ?? plan.duration) / 2), end], path: plan.car })); if (plan.car.some(p => Math.hypot(p.x - eye.x, p.y - eye.y) < 4)) bad.encima.push(`${c.id} ${c.t.toFixed(2)}: pasa por encima de la cámara`);
      if (C.between(site, eye, hit)) bad.tapado.push(`${c.id} ${c.t.toFixed(2)}`);
    }
    assert(!bad.antes.length && !bad.larga.length, 'DC6: empieza 2 s o más antes del incidente y dura 8 s como mucho', alarm([...bad.antes, ...bad.larga]));
    assert(!bad.coches.length && !bad.encima.length, 'DC6: cada coche está donde estaba, y ninguno atraviesa al accidentado', alarm([...bad.coches, ...bad.encima]));
    assert(!bad.plano.length, 'DC6: el coche está en el plano todo el rato', `${alarm(bad.plano)} (${worst.toFixed(2)})`);
    assert(!bad.tapado.length, `DC6: en el golpe no hay nada delante, en ${crashes().length} accidentes, ni en toda la repetición más de un momento`, alarm(bad.tapado));
    if (group) return; const E = { circuit: ids[1], at: 0.3, seconds: 10, events: [{ id: 3, at: 3, ...KINDS.accidente }] }, one = await race(E), two = await race(E), same = (a, b) => { const q = JSON.stringify; return a.inset.cars.every((c, i) => Math.hypot(c.worldX - b.inset.cars[i].worldX, c.worldY - b.inset.cars[i].worldY) < 1e-6) && q(a.inset.view) === q(b.inset.view); }, A = one.log.filter(x => x.inset), B = two.log.filter(x => x.inset), n = Math.min(A.length, B.length), lag = A[0].inset.timeSec === B[0].inset.timeSec;
    assert(n > 100 && lag && A.slice(0, n).every((x, i) => same(x, B[i])), 'DC6: mismo accidente, misma repetición', `${n} imágenes`);
  });
  close();
}
