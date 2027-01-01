// DC5 — El punto 4 del contrato de accidentes-dc5.mjs: un trompo del que se sigue, con el motor y el dibujo de verdad (aparte, por lo que tarda).
import { hull, openCrashes, sunk, wait, wrap } from '../support/choques.mjs';

export default async function run({ server, assert, test }) {
  const { load, RaceSimulation, calculateCarWorldPosition, raceStore, mountWall, alarm, world, close } = await openCrashes({ server, assert, bits: 4 }), A = await load('/src/simulation/Accidents.ts'), { EngineHost } = await load('/src/engine/EngineHost.ts');

  /** El motor de verdad y la capa que dibuja, con la parrilla entera; el coche 5 hace un trompo en `at`. Sin trompo, lo mismo para comparar. */
  const spin = async (id, at, seed, spins) => {
    const { track, painted, sites } = world(id), host = new EngineHost((() => { const s = new RaceSimulation(id); s.setSeed(seed); s.setFixedStep(0.02); s.driverErrors = false; return s; })()), sim = host.sim, L = track.lapLengthMeters, log = [], flags = new Set(); raceStore.setState({ slow: null });
    sim.lightState = 'racing'; sim.isPaused = false; const car = sim.cars[4]; sim.cars.forEach((c, i) => { const p = 3 + at - 0.04 - (i - 4) * 55 / L; Object.assign(c, { progress: p, trackT: ((p % 1) + 1) % 1, currentLap: 3, currentSpeedKmh: 180 }); c.pitStop.scheduledLap = 0; });
    const layer = spins ? mountWall({ scene: { level: 'alto', renderer: { domElement: { width: 1600, height: 900 } }, addPreRace() {}, warmUp: () => true, stands: () => [], painted }, track, circuitId: id, base: 'http://prueba.test/sin-gente/trompo/', roster: () => sim.cars.map(c => ({ id: c.id, driver: c.driver, team: c.team })), teamId: sim.cars[0].team.id, still: false, shadows: false, audio: null, link: () => null, onShow() {} }) : null; if (layer) await wait(150);
    let t0 = null, time = null; const draw = dt => layer.frame({ cars: sim.cars.map(c => Object.assign({ ...c }, calculateCarWorldPosition(c, track))), dt, raceTimeSec: sim.raceTimeSec, aspect: 1.7, tv: false });
    if (layer) for (let i = 0; i < 60; i++) { draw(0); await wait(2); }
    for (let k = 0; k < 60 * 22 && time === null; k++) {
      if (t0 === null && car.progress >= 3 + at) { t0 = sim.raceTimeSec; if (spins) sim.runWide(car, '🔄 TROMPO'); }
      for (const m of host.advance(1 / 60)) if (m.type === 'slow' && spins) { raceStore.setState({ slow: m.view }); if (t0 !== null && sim.raceTimeSec - t0 < 4) flags.add(m.view.sectorFlags.join(' ')); }
      if (layer) { const r = draw(1 / 60), me = r.cars.find(c => c.id === car.id), own = calculateCarWorldPosition(car, track); if (t0 !== null) log.push({ t: sim.raceTimeSec - t0, x: me.worldX, y: me.worldY, a: me.worldAngle, own: own.worldAngle, off: Math.hypot(me.worldX - own.worldX, me.worldY - own.worldY), v: car.currentSpeedKmh, others: r.cars.filter(c => c.id !== car.id && c.status === 'running' && Math.hypot(c.worldX - me.worldX, c.worldY - me.worldY) < 12) }); if (k % 20 === 0) await new Promise(resolve => setImmediate(resolve)); }
      if (t0 !== null && car.progress >= 3 + at + 0.22) time = sim.raceTimeSec - t0;
    }
    layer?.dispose(); return { log, time, flags: [...flags], site: sites };
  };

  await test('DC5.4: un trompo del que se sigue', async () => {
    // El paso de cada fotograma: por fuera de la curva se recorre más que por el eje.
    const bad = [], lost = [];
    for (const [id, at, seed] of [['monza', 0.29, 3], ['monaco', 0.11, 4], ['spa', 0.55, 5], ['jeddah', 0.42, 6]]) {
      const spot = A.cornerSpots(world(id).track).reduce((a, t) => (Math.abs(t - at) < Math.abs(a - at) ? t : a)), { log, time, flags, site } = await spin(id, spot, seed, true), plain = await spin(id, spot, seed, false), s = site.at(spot), say = text => bad.push(`${id}: ${text}`); let round = 0, still = 0;
      log.slice(1).forEach((p, i) => { const q = log[i]; round += wrap(p.a - q.a) - wrap(p.own - q.own); if (p.v < 3) still += p.t - q.t; const step = Math.hypot(p.x - q.x, p.y - q.y), most = Math.max(p.v, q.v) / 3.6 * (p.t - q.t) * 1.6 + 0.35; if (step > most) say(`salto de ${step.toFixed(2)} m a los ${p.t.toFixed(1)} s`); });
      const through = log.filter(p => hull(p.x, p.y, p.a).some(c => s.inside(c.x, c.y, true) > 0.25)).length, hits = Math.max(0, ...log.filter(p => p.t < 1.5 || p.off > 0.02).flatMap(p => p.others.map(o => sunk(hull(p.x, p.y, p.a), hull(o.worldX, o.worldY, o.worldAngle))))), loss = time - plain.time; lost.push(loss);
      if (Math.abs(Math.abs(round) - 2 * Math.PI) > 0.1) say(`gira ${round.toFixed(2)} rad`); if (Math.min(...log.map(p => p.v)) > 5) say('no llega a pararse'); if (log.at(-1).off > 0.05) say(`acaba a ${log.at(-1).off.toFixed(2)} m de su sitio`);
      if (through) say(`${through} fotogramas dentro de un muro`); if (hits > 0.3) say(`se mete ${hits.toFixed(2)} m en otro coche`); if (!(loss >= 4 && loss <= 12)) say(`pierde ${loss.toFixed(1)} s`); if (still > 6) say(`${still.toFixed(1)} s parado`);
      const yellow = flags.filter(f => f.includes('yellow')); if (!yellow.length || yellow.some(f => f.split('yellow').length !== 2)) say(`banderas ${flags.join(' | ')}`);
    }
    assert(!bad.length, 'DC5: en un trompo, el coche da la vuelta entera, se para, y arranca sin saltos, sin atravesar nada y con amarilla solo en su sector', alarm(bad) || lost.map(v => v.toFixed(1) + ' s').join(', '));
  });
  close();
}
