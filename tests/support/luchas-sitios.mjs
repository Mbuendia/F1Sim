// DC8.8 — El encuadre de los recuadros (el contrato, en multicamara-dc8.mjs), con luchas de carreras de verdad. En cuatro módulos: correr los 23
// circuitos y montar sus edificios no cabe en el tiempo de uno.
// Los dos coches, enteros en la imagen el 98 % del tiempo o más; tapados, el 8 % como mucho en cada circuito y el 3 % de media; el más pequeño mide 50
// píxeles o más de largo la mitad del tiempo y 25 o más el 90 % (recuadro de 320 píxeles). Sin cortes dentro de una lucha. Dentro de un túnel, desde
// detrás del que ataca.
import { openFights, ready, PACE } from './luchas.mjs';
import { obstacles, onScreen, mean, pct } from './helicoptero.mjs';

export const PARTS = 4;
export async function checkFrames({ server, assert, test }, part) {
  if (!ready()) return test('DC8.8: el encuadre', () => assert(false, 'DC8: existe la cámara de los recuadros (src/scene3d/fightCamera.ts)'));
  const { load, real, trackOf, FightWatch } = await openFights(server), { OFFICIAL_CIRCUITS } = await load('/src/data/circuits.ts'), { worldPlan } = await load('/src/scene3d/world/plan.ts'), { reliefFor, carHeightAt } = await load('/src/scene3d/relief.ts'), { roadTunnelFor } = await load('/src/scene3d/roadTunnel.ts'), { fightCameras } = await load('/src/scene3d/fightCamera.ts');
  const ids = Object.keys(OFFICIAL_CIRCUITS).filter((_, i) => i % PARTS === part);
  await test('DC8.8: el encuadre', async () => {
    const lost = [], hidden = [], small = [], cuts = [], tunnel = [], shares = [], all = { n: 0, both: 0 }, sizes = [], said = [];
    for (const id of ids) {
      const track = trackOf(id), relief = reliefFor(id), ground = (x, y) => relief?.groundHeight(x, y) ?? 0, world = obstacles(worldPlan(track, id, 'alto').solids, ground), T = roadTunnelFor(id), watch = new FightWatch(track), make = fightCameras(track, id), open = new Map(); let last = null, n = 0, both = 0, seen = 0, hid = 0, fights = 0; const px = [];
      await real({ circuit: id, laps: 7, seed: 101 }, ({ t, fast, slow, sim }) => {
        const ran = last === null ? 0 : t - last, dt = ran / PACE[1]; last = t; const list = watch.step({ fast, slow, dt, max: 3, own: new Set(), followed: null, busy: false });
        for (const k of [...open.keys()]) if (!list.some(f => f.id === k)) open.delete(k);
        for (const f of list) {
          if (!open.has(f.id)) { open.set(f.id, { camera: make(), was: null }); fights++; }
          const o = open.get(f.id), cars = [f.attacker, f.target].map(i => sim.cars.find(c => c.id === i)), [A, B] = cars, racing = cars.every(c => c.status === 'running' && !c.isInPitLane), view = o.camera.view(A, B, 16 / 9, ran, dt), under = Boolean(T && cars.some(c => T.inside(c.worldX, c.worldY)));
          // A la altura a la que los dibuja el juego: también por el puente de Suzuka.
          const high = c => carHeightAt(id, track, c), boxes = cars.map(c => { const z = high(c), k = Math.cos(c.worldAngle), s = Math.sin(c.worldAngle); return [[2.7, 0.95], [2.7, -0.95], [-2.7, 0.95], [-2.7, -0.95]].flatMap(([l, w]) => [0.05, 1].map(up => onScreen(view, { x: c.worldX + k * l - s * w, y: c.worldY + s * l + k * w, z: z + up }))); });
          const whole = q => q.every(p => p.front && Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1), e = view.position;
          // Con uno de los dos ya fuera de la carrera (boxes, retirado), el recuadro acaba con el que queda.
          n++; if (racing ? boxes.every(whole) : boxes.some(whole)) both++; else if (racing && lost.length < 4) lost.push(`${id} ${t.toFixed(0)} s`);
          if (!racing) continue;
          px.push(Math.min(...boxes.map(q => Math.max((Math.max(...q.map(p => p.x)) - Math.min(...q.map(p => p.x))) * 160, (Math.max(...q.map(p => p.y)) - Math.min(...q.map(p => p.y))) * 90))));
          if (under) { const back = (e.x - A.worldX) * Math.cos(A.worldAngle) + (e.y - A.worldY) * Math.sin(A.worldAngle); if (back > -5 || Math.hypot(e.x - A.worldX, e.y - A.worldY) > 40) tunnel.push(`${id} ${back.toFixed(0)} m`); }
          else { seen++; if (cars.some(c => world.hides(e, { x: c.worldX, y: c.worldY, z: high(c) + 0.8 }))) hid++; }
          // Un corte: la cámara salta mucho más de lo que corren los coches. Al entrar y salir del túnel, sí.
          if (o.was && o.was.under === under && Math.hypot(e.x - o.was.x, e.y - o.was.y, e.z - o.was.z) > 12 + 110 * ran) cuts.push(`${id} ${t.toFixed(0)} s`); o.was = { ...e, under };
        }
      });
      all.n += n; all.both += both; sizes.push(...px); const share = 100 * hid / Math.max(1, seen); if (fights) shares.push(share); if (share > 8) hidden.push(`${id} ${share.toFixed(1)} %`); said.push(`${id} ${fights} (${share.toFixed(1)} %)`);
      if (n && 100 * both / n < 98) small.push(`${id}: enteros ${(100 * both / n).toFixed(1)} %`);
    }
    assert(all.n > 400, 'DC8: hay luchas de sobra para juzgar', said.join(', '));
    assert(all.both / all.n >= 0.98 && !small.length, 'DC8: los dos coches enteros en la imagen, el 98 % del tiempo o más', `${(100 * all.both / all.n).toFixed(1)} % · ${small.join(', ')} · ${lost.join(', ')}`);
    assert(!hidden.length && mean(shares) <= 3, 'DC8: tapados, el 8 % como mucho en cada circuito y el 3 % de media', `${hidden.join(', ')} · media ${mean(shares).toFixed(1)} % · ${said.join(', ')}`);
    assert(pct(sizes, 0.5) >= 50 && pct(sizes, 0.1) >= 25, 'DC8: el más pequeño mide 50 píxeles o más la mitad del tiempo y 25 o más el 90 %', `${pct(sizes, 0.5).toFixed(0)} y ${pct(sizes, 0.1).toFixed(0)}`);
    assert(!cuts.length, 'DC8: sin cortes dentro de una lucha', cuts.slice(0, 6).join(', ')); assert(!tunnel.length, 'DC8: dentro de un túnel, desde detrás del que ataca', tunnel.slice(0, 6).join(', '));
  });
}
