// AV8 — El punto 3 del contrato de choques-av8.mjs, en los 23 circuitos (aparte, por lo que tardan).
// Va en tres partes, cada una con un tercio de los circuitos: esta, que además mira el coche de verdad, choques-trozos-2-av8 y choques-trozos-3-av8.
import { createHash } from 'node:crypto';
import { crosses, openCrashes } from '../support/choques.mjs';

export async function checkDebris({ server, assert, test }, group) {
  const { load, exists, missing, carHeightAt, finish, P, alarm, world, race, shownCar, CRASH, crashes, close } = await openCrashes({ server, assert, group });

  await test('AV8.3: los trozos', async () => {
    if (!exists) return missing();
    const { SIDE_M } = await load('/src/renderer/BridgeRenderer.ts'), under = [], wall = [], far = [], restless = [], born = []; let total = 0;
    for (const { id, t, plan } of crashes()) {
      const { ground, sites } = world(id), site = sites.at(t), tag = `${id} ${t.toFixed(3)}`, bridge = id === 'suzuka' && t === 0.84; total += plan.debris.length;
      plan.debris.forEach((d, k) => {
        const n = d.pos.length / 3, first = Math.min(n - 1, Math.ceil(d.born / plan.step)), at = i => ({ x: d.pos[i * 3], z: d.pos[i * 3 + 1], y: d.pos[i * 3 + 2] }), p0 = at(first), hit = plan.hits[d.hit];
        if (site.near(p0.x, p0.y, 2).some(b => { const x = p0.x - b.ax, y = p0.y - b.ay, l = (x * (b.bx - b.ax) + y * (b.by - b.ay)) / b.length, d = x * b.nx + y * b.ny; return l > 0 && l < b.length && d < -0.02 && d > -1; }) || Math.hypot(p0.x - hit.x, p0.y - hit.y) > (d.kind === 'ala' ? 4.5 : 2.5)) born.push(tag);
        let prev = p0; for (let i = first + 1; i < n; i += 2) { const p = at(i); if (p.z < site.heightAt(p.x, p.y) - 0.04) { under.push(`${tag} #${k}`); break; } if (site.near(p.x, p.y, 4).some(b => p.z < site.heightAt(p.x, p.y) + b.height - 0.3 && crosses(prev, p, [{ x: b.ax, y: b.ay }, { x: b.bx, y: b.by }]) && (prev.x - b.ax) * b.nx + (prev.y - b.ay) * b.ny > 0)) { wall.push(`${tag} #${k}`); break; } prev = p; }
        const end = at(n - 1), before = at(n - 13); if (Math.hypot(end.x - before.x, end.y - before.y, end.z - before.z) > 0.03) restless.push(`${tag} #${k}`); if (Math.hypot(end.x - p0.x, end.y - p0.y) > 60) far.push(`${tag} #${k}`);
        if (Math.abs((bridge && Math.abs(site.axis(end.x, end.y).side) < site.half + SIDE_M + 0.4 ? carHeightAt(id, world(id).track, { trackT: site.axis(end.x, end.y).t }) : ground(end.x, end.y)) - site.heightAt(end.x, end.y)) > 0.5) under.push(`${tag} #${k}`);
      });
    }
    // Más de 3.000 trozos en los 277 accidentes de los 23 circuitos.
    assert(total > crashes().length * 3000 / 277 && !born.length, 'AV8: los trozos salen del golpe y del lado de la pista', `${total} trozos · ${born.length}: ${alarm(born)}`);
    assert(!under.length && !wall.length, 'AV8: no atraviesan el suelo ni las barreras', `${under.length} y ${wall.length}: ${alarm([...under, ...wall])}`);
    assert(!restless.length && !far.length, 'AV8: acaban quietos y a menos de 60 m del golpe', `${restless.length} y ${far.length}: ${alarm([...restless, ...far])}`);
    const [one] = crashes(), again = finish(P.planCrashSteps(one.start, world(one.id).sites, world(one.id).track, 48)), key = p => createHash('sha256').update(JSON.stringify([p.car, p.hits, p.wingAt, p.debris.map(d => [d.kind, d.half, [...d.pos], [...d.rot]])])).digest('hex');
    assert(key(one.plan) === key(again), 'AV8: el mismo accidente da la misma imagen');
    if (group) return;
    // El coche de verdad: el alerón que vuela es el suyo y la rueda doblada sigue en su sitio.
    const { root, hubs, was, show } = await shownCar();
    const area = o => { let n = 0; o.traverseVisible(m => { if (m.isMesh && m.geometry.index) n += m.geometry.index.count / 3; }); return n; }, full = area(root);
    const r = await race({ circuit: 'baku', at: 0.7, events: [{ id: 3, at: 0.5, ...CRASH }], seconds: 8,
      watch: (pose, find) => { show(pose); const wing = find(); return { tris: area(root), wing: wing && area(wing), shift: Math.max(...hubs.map((h, i) => h.position.distanceTo(was[i][0]))), turn: Math.max(...hubs.map((h, i) => h.quaternion.angleTo(was[i][1]))) }; } }), seen = r.log.map(x => x.noted);
    const mesh = r.added.find(o => o.name === 'choque-ala'), wingTris = seen.at(-1).wing ?? 0, lost = full - seen.at(-1).tris;
    assert(hubs.length === 4 && lost > 200 && lost < full * 0.25 && seen.every(x => (x.wing !== null) === (x.tris < full)) && Math.abs(wingTris - lost) <= 2, 'AV8: el alerón que se suelta es el del coche, y al soltarse deja de verse en él', JSON.stringify([full, seen.at(-1).tris, wingTris]));
    const paint = new Set(); root.traverse(o => { if (o.isMesh) for (const m of [o.material].flat()) paint.add(m); }); let foreign = 0; mesh?.traverse(o => { if (o.isMesh) for (const m of [o.material].flat()) if (!paint.has(m)) foreign++; });
    assert(foreign === 0, 'AV8: y lleva la misma pintura', String(foreign));
    assert(seen.at(-1).turn > 0.2 && seen.every(x => x.shift < 0.4), 'AV8: la rueda golpeada se dobla y no se separa del coche', JSON.stringify([+seen.at(-1).turn.toFixed(2), +Math.max(...seen.map(x => x.shift)).toFixed(2)]));
  });
  close();
}
export default context => checkDebris(context, 0);
