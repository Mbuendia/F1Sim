// LU4 — La cámara libre se ve (Sprint 18). Diagnóstico (09/12/2026, reproducido en el navegador en Monza): el botón de cámara
// de la barra cambia el modo a «Libre» sin colocar la cámara libre donde estaba la anterior (eso solo lo hacía arrastrar con
// el ratón), así que se quedaba en su sitio de partida, el punto (0, 0) del mapa a 400 m: una esquina vacía, verde de día y
// negra de noche. Contrato escrito el 09/12/2026 en el modo seguido que pide el usuario («quiero que hagas lo que falta del
// sprint de una sola vez»):
//  1. Elegir «Libre» con el botón de la barra desde cualquiera de las otras 7 cámaras empieza mirando a lo mismo que la
//     anterior (el punto al que mira, a 1 m o menos) y desde una distancia razonable, nunca en la esquina del mapa.
//  2. Empezar directamente en «Libre» encuadra el circuito entero, como la vista general.
//  3. En los 23 circuitos la libre recién elegida da una vista válida (números finitos y la cámara por encima del suelo).
//  4. Protección: arrastrar con el ratón sigue empezando donde estaba la cámara y lo arrastrado antes del siguiente
//     fotograma no se pierde.
import { readFileSync } from 'node:fs';
import { raceFactory } from '../support/race.mjs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const OTHERS = ['vista', 'cenital', 'cenital-giro', 'persecucion', 'tv', 'helicoptero', 'a-bordo'];

export default async function run({ server, assert, test }) {
  const { CameraDirector3D } = await server.ssrLoadModule('/src/scene3d/director3d.ts');
  const { overviewView } = await server.ssrLoadModule('/src/scene3d/cameras.ts');
  const { cameraFloor } = await server.ssrLoadModule('/src/scene3d/relief.ts');
  const { Camera } = await server.ssrLoadModule('/src/renderer/Camera.ts');
  const { OFFICIAL_CIRCUITS } = await server.ssrLoadModule('/src/data/circuits.ts');
  const make = await raceFactory(server);
  const ASPECT = 16 / 9;
  const race = id => { const sim = make(id, 6); for (let i = 0; i < 5; i++) sim.update(0.1); return sim; };
  /** La cámara compartida con la barra y el director 3D, como en RaceCanvas. */
  const rig = (sim, id, mode) => {
    const camera = new Camera();
    camera.view3d = true;
    camera.mode3d = mode;
    return { camera, director: new CameraDirector3D(sim.activeTrack, id, camera) };
  };
  const frame = (d, sim) => d.view(sim.cars, null, sim.raceTimeSec, 1 / 60, ASPECT, () => 0, false).view;
  const frames = (d, sim, n) => { let v; for (let k = 0; k < n; k++) v = frame(d, sim); return v; };
  const flat = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const reach = v => Math.hypot(v.position.x - v.target.x, v.position.y - v.target.y, v.position.z - v.target.z);
  const finite = v => [v.position.x, v.position.y, v.position.z, v.target.x, v.target.y, v.target.z, v.fov].every(Number.isFinite);

  await test('LU4.1: «Libre» desde la barra empieza mirando a lo mismo que la cámara anterior', () => {
    const bad = [];
    for (const id of ['monza', 'las-vegas']) {
      const sim = race(id);
      for (const mode of OTHERS) {
        const { camera, director } = rig(sim, id, mode);
        const before = frames(director, sim, 30);
        camera.mode3d = 'libre';                               // lo que hace el botón de cámara de la barra (App)
        const after = frame(director, sim);
        const near = flat(after.target, before.target) <= 1;
        const sane = reach(after) >= 15 && reach(after) <= Math.max(60, reach(before) * 1.5 + 25);
        if (!near || !sane || director.mode !== 'libre') bad.push({ id, mode, miss: +flat(after.target, before.target).toFixed(1), reach: +reach(after).toFixed(1), was: +reach(before).toFixed(1) });
      }
      // Volver a elegirla más tarde empieza otra vez desde la cámara de ese momento, no desde la órbita vieja.
      const { camera, director } = rig(sim, id, 'vista');
      frames(director, sim, 5);
      camera.mode3d = 'libre'; frame(director, sim);
      director.orbit.x += 500; director.orbit.y += 300;
      camera.mode3d = 'persecucion';
      const chase = frames(director, sim, 30);
      camera.mode3d = 'libre';
      const again = frame(director, sim);
      if (flat(again.target, chase.target) > 1) bad.push({ id, mode: 'otra vez', miss: +flat(again.target, chase.target).toFixed(1) });
    }
    const viaBar = src('src/App.tsx').includes('camera.mode3d = nextCameraFor(');
    assert(bad.length === 0 && viaBar, 'LU4: con el botón de la barra, la libre empieza mirando al mismo punto que la cámara anterior (a 1 m o menos) y a una distancia razonable, en las 7 cámaras',
      JSON.stringify({ bad: bad.slice(0, 6), viaBar }));
  });

  await test('LU4.2: empezar directamente en «Libre» encuadra el circuito entero', () => {
    const bad = [];
    for (const id of ['monza', 'bahrain', 'marina-bay']) {
      const sim = race(id);
      const { director } = rig(sim, id, 'libre');
      const v = frame(director, sim);
      const over = overviewView(sim.activeTrack, ASPECT);
      if (flat(v.target, over.target) > 1 || Math.abs(reach(v) - reach(over)) > reach(over) * 0.1) bad.push({ id, miss: +flat(v.target, over.target).toFixed(1), reach: +reach(v).toFixed(0), over: +reach(over).toFixed(0) });
    }
    assert(bad.length === 0, 'LU4: sin cámara anterior, la libre mira al centro de la vista general desde su misma distancia', JSON.stringify(bad));
  });

  await test('LU4.3: en los 23 circuitos la libre recién elegida da una vista válida', () => {
    const bad = [];
    for (const id of Object.keys(OFFICIAL_CIRCUITS)) {
      const sim = race(id);
      const { camera, director } = rig(sim, id, 'vista');
      frames(director, sim, 5);
      camera.mode3d = 'libre';
      const v = frame(director, sim);
      const b = sim.activeTrack.bounds;
      const inside = v.target.x >= b.minX - 200 && v.target.x <= b.maxX + 200 && v.target.y >= b.minY - 200 && v.target.y <= b.maxY + 200;
      if (!finite(v) || v.position.z < cameraFloor(id, v.position.x, v.position.y) - 1e-6 || !inside) bad.push({ id, finite: finite(v), inside });
    }
    assert(bad.length === 0, 'LU4: en los 23 circuitos la libre da números finitos, la cámara por encima del suelo y mirando al circuito', JSON.stringify(bad.slice(0, 6)));
  });

  await test('LU4.4: arrastrar con el ratón sigue empezando donde estaba la cámara', () => {
    const sim = race('monza');
    const { director } = rig(sim, 'monza', 'vista');
    const before = frames(director, sim, 10);
    director.toFree();
    director.orbit.azimuth += 0.3;                             // el arrastre llega antes del siguiente fotograma
    const azimuth = director.orbit.azimuth;
    const after = frame(director, sim);
    const ok = director.mode === 'libre' && flat(after.target, before.target) <= 1 && Math.abs(director.orbit.azimuth - azimuth) < 1e-9;
    assert(ok, 'LU4: al arrastrar, la libre empieza en el punto al que miraba la cámara y conserva lo arrastrado',
      JSON.stringify({ mode: director.mode, miss: flat(after.target, before.target), azimuth: director.orbit.azimuth, expected: azimuth }));
  });
}
