// DC1 — La grúa retira el coche y el Safety Car se va (Sprint 22). Contrato propuesto el 01/01/2027, aprobado el 01/01/2027 («Sí, apruébalas») del usuario:
//  1. En los 23 circuitos, un coche parado en pista lo retira la grúa entre 20 y 30 s después, y la pista no se da por limpia
//     hasta que se lo ha llevado (ni más de 2 s después). Vale para accidentes, averías y trompos calados.
//  2. El Safety Car no tiene un mínimo de vueltas en ningún circuito: se va con el coche retirado y la fila formada. En Mónaco,
//     Bakú y Barcelona, del accidente a la bandera verde, 5 vueltas como mucho (antes, 14, más de 13 y 4).
//  3. Con un segundo coche parado, el Safety Car espera a que la grúa se lleve también ese.
//  4. La grúa llega, engancha, levanta el coche y se lo lleva, en ese orden y sin saltos; el coche no se borra ni se transparenta:
//     se va colgado. Con «reducir movimiento» no se balancea. No pasa por la trazada ni toca a otros coches.
//  5. Una carrera sin coches parados da el mismo resultado que antes, y con la misma semilla sale siempre igual, también si se
//     guarda a mitad de la recogida.
//  Los puntos 2 y 3 están en grua-sc-dc1.mjs (parrilla entera: tardan más).
//  En persona, antes de cerrar: Mónaco, Bakú, Spa y uno nocturno, de cerca y con la cámara de TV; memoria en el iPhone; un invitado en una sala.
import { createHash } from 'node:crypto';
import { raceFactory, advance } from '../support/race.mjs';

/** Resultado de 60 s de carrera sin ningún incidente en 3e21741 (antes de tocar el motor). */
const QUIET = '59461d4f7ad2174d';

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const make = await raceFactory(server);
  const { OFFICIAL_CIRCUITS } = await load('/src/data/circuits.ts');
  const snap = await load('/src/simulation/Snapshot.ts');
  const ids = Object.entries(OFFICIAL_CIRCUITS).filter(([, c]) => c.totalLaps !== undefined).map(([id]) => id);

  /** Pocos coches repartidos por la vuelta; el tercero se para. */
  const small = (circuit, count = 4) => {
    const sim = make(circuit, count); sim.setSeed(7); sim.setFixedStep(0.02); sim.driverErrors = false;
    sim.cars.forEach((c, i) => Object.assign(c, { progress: 5.8 - i * 0.12, trackT: 0.8 - i * 0.12, currentLap: 5 }));
    return sim;
  };
  /** Segundos hasta que el coche ya no está y hasta que la pista queda limpia. */
  const removal = (sim, car, kind) => {
    sim.reportIncident(car, kind);
    const at = sim.raceTimeSec, incident = sim.incidents.at(-1); let gone = null, clear = null;
    for (let i = 0; i < 2500 && (gone === null || clear === null); i++) {
      sim.update(0.02);
      if (gone === null && !car.isRetiredVisible) gone = sim.raceTimeSec - at;
      if (clear === null && incident.isCleared) clear = sim.raceTimeSec - at;
    }
    return { gone, clear };
  };

  await test('DC1.1: la grúa retira el coche y entonces la pista queda limpia', () => {
    const bad = [];
    for (const id of ids) for (const kind of id === 'monaco' || id === 'spa' ? ['crash', 'dnf'] : ['crash']) {
      const sim = small(id), r = removal(sim, sim.cars[2], kind);
      if (!(r.gone >= 20 && r.gone <= 30 && r.clear !== null && r.clear >= r.gone - 0.05 && r.clear <= r.gone + 2)) bad.push(`${id} ${kind}: coche ${r.gone?.toFixed(0)} s, pista ${r.clear?.toFixed(0)} s`);
    }
    assert(ids.length === 23 && bad.length === 0, 'DC1: en los 23 circuitos el coche se va en 20-30 s y la pista queda limpia justo entonces', bad.slice(0, 6).join(' | '));
  });

  await test('DC1.4: la grúa llega, engancha, levanta y se lo lleva', async () => {
    const R = await load('/src/simulation/Recovery.ts'), C = await load('/src/scene3d/craneLayer.ts');
    const total = R.RECOVERY_SEC, at = [...Array(Math.round(total * 30) + 1)].map((_, i) => i / 30);
    const phases = [...new Set(at.map(t => R.recoveryAt(t).phase))];
    const pose = (t, reduced = false) => C.cranePose(t, { reduced });
    const step = Math.max(...at.slice(1).map((t, i) => Math.abs(pose(t).lift - pose(at[i]).lift) + Math.abs(pose(t).away - pose(at[i]).away) + Math.abs(pose(t).turn - pose(at[i]).turn)));
    const held = at.every(t => pose(t).lift === 0 || pose(t).hooked), high = Math.max(...at.map(t => pose(t).lift));
    const still = at.every(t => pose(t, true).swing === 0) && at.some(t => Math.abs(pose(t).swing) > 0.005);
    assert(total >= 20 && total <= 30 && phases.join() === 'llega,engancha,levanta,se lo lleva' && step < 0.4 && held && high >= 3 && still,
      'DC1: cuatro fases seguidas, sin saltos, el coche solo sube enganchado (3 m o más) y sin balanceo con «reducir movimiento»', JSON.stringify({ total, phases, step, held, high, still }));
    // [01/01/2027] Siguiendo a ese coche desde atrás la grúa no se veía: el plano de la recogida enseña los dos, en apaisado y en vertical.
    const THREE = await import('three'), shown = [[16 / 9, 7], [16 / 9, 24], [0.55, 7], [0.55, 24]].every(([aspect, far]) => {
      const v = C.rescueView({ x: 0, y: 0, z: 0 }, { x: 0, y: far, z: 0 }, { aspect }), cam = new THREE.PerspectiveCamera(v.fov, aspect, 0.1, 500), P = (x, y, z) => new THREE.Vector3(x, z, y);
      cam.position.copy(P(v.position.x, v.position.y, v.position.z)); cam.lookAt(P(v.target.x, v.target.y, v.target.z)); cam.updateMatrixWorld(true);
      return [P(0, 0, 0.3), P(0, 0, 9), P(0, far, 0.5), P(0, far, 4)].every(p => { const q = p.project(cam); const y = q.y + 2 * C.RESCUE_LIFT; return Math.abs(q.x) < 0.95 && y > -0.1 && y < 0.95 && q.z < 1; });
    });
    assert(shown, 'DC1: si sigues al coche parado, el plano enseña a la vez el coche y la grúa, por encima del cartel del Safety Car');
    const { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts'), bad = [];
    for (const id of ids) for (const t of [0.05, 0.3, 0.55, 0.8]) {
      const spot = C.craneSpot(new RaceSimulation(id).activeTrack, t, 1);
      if (!spot || spot.fromLine < spot.halfWidth + 1.5) bad.push(`${id} ${t}`);
    }
    assert(bad.length === 0, 'DC1: en los 23 circuitos la grúa trabaja fuera de la trazada y deja pasar a los demás', bad.slice(0, 6).join(' | '));
  });

  await test('DC1.5: misma semilla, misma carrera', () => {
    const digest = sim => createHash('sha256').update(JSON.stringify(sim.cars.map(c => [c.id, +c.progress.toFixed(6), c.status, +c.currentSpeedKmh.toFixed(3)]))).digest('hex').slice(0, 16);
    const quiet = small('spa', 8); advance(quiet, 60);
    assert(digest(quiet) === QUIET, 'DC1: sin coches parados, la carrera de siempre', digest(quiet));
    const race = () => { const sim = small('monaco', 6); sim.reportIncident(sim.cars[2], 'crash'); advance(sim, 12); return sim; };
    const a = race(), b = race(), saved = JSON.parse(JSON.stringify(snap.createSnapshot(b)));
    const c = small('monaco', 6); snap.restoreSnapshot(c, saved);
    for (const sim of [a, b, c]) advance(sim, 40);
    assert(digest(a) === digest(b) && digest(a) === digest(c) && [a, b, c].every(s => !s.cars[2].isRetiredVisible), 'DC1: repetida o guardada a mitad de la recogida, sale igual', [a, b, c].map(digest).join());
  });
}
