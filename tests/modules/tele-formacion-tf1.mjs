// TF1 — La tele con el reloj de carrera parado (contrato propuesto el 31/12/2026). En la vuelta de formación, y al seguir de largo tras la
// meta, el reloj de carrera no corre y los coches sí: la cámara «TV» se quedaba en la primera toda la vuelta (en Monza, delante de una fachada).
//  1. Vuelta de formación, con el motor de verdad, en los 23 circuitos: a ×1 la tele cambia de plano al menos cinco veces, ningún plano pasa de
//     25 s y el coche nunca queda a más de 520 m ni fuera de la imagen; a ×8 (la vuelta dura 7 s y cada plano aguanta 4 o 5 s, como en carrera)
//     lo tiene lejos la cuarta parte del tiempo como mucho (antes, entre el 39 y el 87 %).
//  2. Tras la meta, con el coche siguiendo de largo, lo mismo: al menos cuatro cortes por vuelta, ningún plano de más de 25 s y el
//     coche a más de 520 m el 2 % del tiempo como mucho.
//  3. Con el coche quieto en la parrilla y el reloj parado, no corta.
//  4. En carrera los planos son exactamente los de antes, a las cuatro velocidades (huella tomada antes del arreglo).
//  5. Con los paneles de la vuelta de formación encima de la imagen (en ordenador tapan su centro), el encuadre sube y el coche queda en el
//     medio de la franja libre. Sin nada encima, como en el móvil y en carrera, el encuadre no se toca.
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const FPS = 60, FAR = 520, SCALE = { 1: 2.2, 2: 5, 4: 10, 8: 20 };
const RACE_SHOTS = '10677f1e408b2500cca6c354921431c53c4f4c61';

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts'), { OFFICIAL_CIRCUITS } = await load('/src/data/circuits.ts'), { reliefFor } = await load('/src/scene3d/relief.ts');
  const { CameraDirector3D } = await load('/src/scene3d/director3d.ts'), { TvDirector } = await load('/src/scene3d/cameras.ts');
  const ids = Object.keys(OFFICIAL_CIRCUITS), alarm = list => list.slice(0, 6).join(' · ');
  assert(ids.length === 23, 'TF1: se comprueban los 23 circuitos', String(ids.length));

  /** Lo que se ha visto: cortes, el plano más largo (s de quien mira), y qué parte del tiempo el coche estaba lejos o fuera de la imagen. */
  const watch = () => {
    let cuts = 0, longest = 0, shot = 0, last = null, frames = 0, far = 0, out = 0;
    return {
      add(camera, view, car) {
        if (last !== null && camera !== last) { cuts++; shot = 0; } last = camera; shot += 1 / FPS; longest = Math.max(longest, shot); frames++;
        const dx = car.x - view.position.x, dy = car.y - view.position.y; if (Math.hypot(dx, dy) > FAR) far++;
        const turn = Math.atan2(view.target.y - view.position.y, view.target.x - view.position.x) - Math.atan2(dy, dx); if (Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) > view.fov * Math.PI / 360 * 16 / 9) out++;
      },
      get seen() { return { cuts, longest, far: 100 * far / frames, out: 100 * out / frames }; },
    };
  };
  const text = (id, s) => `${id}: ${s.cuts} cortes, plano de ${s.longest.toFixed(0)} s, lejos ${s.far.toFixed(0)} %, fuera ${s.out.toFixed(0)} %`;

  await test('TF1.1: la vuelta de formación', () => {
    const slow = [], fast = [];
    for (const id of ids) for (const speed of [1, 8]) {
      const sim = new RaceSimulation(id), relief = reliefFor(id), director = new CameraDirector3D(sim.activeTrack, id, { mode3d: 'tv' }), w = watch(); sim.speedMultiplier = speed; sim.startRaceSequence();
      for (let i = 0; i < FPS * 100 && sim.lightState === 'formation-lap'; i++) {
        sim.update(1 / FPS); const car = director.focusCar(sim.cars, null), { view } = director.view(sim.cars, null, sim.raceTimeSec, 1 / FPS, 16 / 9, c => relief?.groundHeight(c.worldX, c.worldY) ?? 0);
        w.add(director.lastShot, view, { x: car.worldX, y: car.worldY });
      }
      const s = w.seen; if (speed === 1 ? s.cuts < 5 || s.longest > 25 || s.far > 0 || s.out > 0 : s.far > 25 || s.out > 0) (speed === 1 ? slow : fast).push(text(id, s));
    }
    assert(!slow.length, 'TF1.1: a ×1 la tele cambia de plano y no pierde el coche en toda la vuelta de formación', `${slow.length} circuitos: ${alarm(slow)}`);
    assert(!fast.length, 'TF1.1: a ×8 tampoco lo pierde', `${fast.length} circuitos: ${alarm(fast)}`);
  });

  /** Un coche que da la vuelta por el eje de la pista: su sitio en el metro `m`. */
  const lapOf = track => { const p = track.points, run = [0]; p.forEach((q, i) => { const o = p[(i + 1) % p.length]; run.push(run[i] + Math.hypot(o.x - q.x, o.y - q.y)); }); const total = run[p.length]; let i = 0;
    return { total, at: m => { const d = ((m % total) + total) % total; if (d < run[i]) i = 0; while (run[i + 1] <= d) i++; const a = p[i], b = p[(i + 1) % p.length], t = (d - run[i]) / (run[i + 1] - run[i] || 1); return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: 0, t: d / total }; } }; };

  await test('TF1.2 y TF1.3: tras la meta y en la parrilla', () => {
    const after = [], still = [];
    for (const id of ids) {
      const track = new RaceSimulation(id).activeTrack, lap = lapOf(track), tv = new TvDirector(track, id), w = watch(); let time = 5000, real = 100, m = lap.total - 300;
      const step = (metres, clock) => { m += metres; time += clock; real += 1 / FPS; const car = lap.at(m), { cameraIndex, view } = tv.view(car, time, real); return { car, cameraIndex, view }; };
      for (let i = 0; i < 5 * FPS; i++) step(60 * SCALE[1] / FPS, SCALE[1] / FPS);
      // El reloj se para en la meta y el coche sigue, a 50 m/s, una vuelta más.
      for (let run = 0; run < lap.total; run += 50 * SCALE[1] / FPS) { const f = step(50 * SCALE[1] / FPS, 0); w.add(f.cameraIndex, f.view, f.car); }
      const s = w.seen; if (s.cuts < 4 || s.longest > 25 || s.far > 2) after.push(text(id, s));
      const parked = new Set(); for (let i = 0; i < 60 * FPS; i++) parked.add(step(0, 0).cameraIndex); if (parked.size > 1) still.push(`${id}: ${parked.size} cámaras`);
    }
    assert(!after.length, 'TF1.2: al seguir de largo tras la meta la tele cambia de plano y no pierde el coche', `${after.length} circuitos: ${alarm(after)}`);
    assert(!still.length, 'TF1.3: con el coche quieto y el reloj parado, un minuto sin cortes', alarm(still));
  });

  await test('TF1.4: en carrera, los mismos planos', () => {
    const hash = createHash('sha1');
    for (const id of ids) for (const speed of [1, 2, 4, 8]) {
      const track = new RaceSimulation(id).activeTrack, lap = lapOf(track), tv = new TvDirector(track, id), dt = SCALE[speed] / FPS; let time = 0, real = 0;
      for (let m = 0; m < lap.total * 1.5; m += lap.total / 90 * dt) { time += dt; real += 1 / FPS; const { cameraIndex, view } = tv.view(lap.at(m), time, real); hash.update(`${cameraIndex} ${view.position.x.toFixed(2)} ${view.position.y.toFixed(2)} ${view.position.z.toFixed(2)} ${view.fov.toFixed(2)};`); }
    }
    const got = hash.digest('hex'); assert(got === RACE_SHOTS, 'TF1.4: con el reloj en marcha, los planos de siempre en los 23 circuitos y a las cuatro velocidades', got);
  });

  await test('TF1.5: el coche, donde no lo tapan los paneles', async () => {
    const { viewLift, liftCamera } = await load('/src/scene3d/freeFrame.ts'), bad = [];
    // Alto de la imagen y dónde empieza lo que la tapa (px desde arriba): medido a 1.600 × 900, y otras ventanas.
    for (const [w, h, top] of [[1230, 493, 168], [1000, 420, 120], [1700, 760, 430], [900, 600, 300]]) for (const fov of [7.5, 34, 45]) {
      const camera = new THREE.PerspectiveCamera(fov, w / h, 0.5, 5000), car = new THREE.Vector3(120, 0.6, -80); camera.position.set(-60, 14, 40); camera.lookAt(car); camera.updateMatrixWorld(); liftCamera(camera, w, h, viewLift(h, top));
      const p = car.clone().project(camera), x = (p.x + 1) / 2 * w, y = (1 - p.y) / 2 * h; if (Math.abs(y - top / 2) > 2 || Math.abs(x - w / 2) > 2) bad.push(`${w}×${h}: coche en ${x.toFixed(0)},${y.toFixed(0)} y libre hasta ${top}`);
      liftCamera(camera, w, h, viewLift(h, null)); const q = car.clone().project(camera); if (Math.abs(q.y) > 1e-3) bad.push(`${w}×${h}: sin paneles el coche no vuelve al centro`);
    }
    assert(!bad.length, 'TF1.5: el coche queda en el medio de lo que se ve, y sin paneles en el centro de siempre', alarm(bad));
    const { default: Panel } = await load('/src/components/FormationPanel.tsx'), cars = [{ carId: 1, code: 'ARR', name: 'Arranz', grid: 6, compound: 'medium', wheelsC: [89, 91, 82, 83], brakeC: 420, warm: 'punto', mode: 'normal', watchCode: null }];
    assert(/data-covers-view/.test(renderToStaticMarkup(createElement(Panel, { cars, phase: 'formation-lap', onWarm() {}, onMode() {}, onStart() {}, onSkip() {} }))), 'TF1.5: el panel de la vuelta de formación avisa de que tapa la imagen');
  });
}
