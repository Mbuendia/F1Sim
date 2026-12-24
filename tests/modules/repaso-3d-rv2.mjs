// RV2 — Repaso del 3D, segunda tanda: los coches y los mecánicos.
//  1. Paradas: cada coche hace su parada dentro de su cajón, alineado, y se ve entera; entra y sale sin saltos y nunca va por
//     delante de donde dice el motor. En boxes nadie atraviesa a nadie: si su compañero está dentro, el segundo espera detrás. Los
//     mecánicos trabajan alrededor del cajón y ningún coche los atropella. El que cumple un paso por boxes sin parar sigue por el carril.
//     Aunque la pantalla se pare en pleno relevo, o a ×8 en un equipo lento, hay un equipo de mecánicos por cajón y las paradas se ven.
//     En pausa (el mismo instante, pintado muchas veces, y el reloj de la pantalla volviendo unas centésimas atrás) nadie da un salto.
//  2. Coches en pista: el motor los separa en segundos y en las curvas lentas los lleva uno dentro de otro. Pintados no se meten uno en
//     otro: el de atrás cede sitio, o se abren hacia los lados sin salirse de la pista. El que va solo está donde dice el motor.
//  5. Pantalla negra de noche: ninguna malla de los seis circuitos nocturnos tiene una superficie sin orientación (el resplandor la
//     convertía en una imagen negra entera), y todas las del 3D pasan por el mismo sitio que lo impide.
//  (El 3, el terreno, y el 4, las gradas, van en repaso-3d-terreno-rv2: preparar los circuitos con cuestas lleva más tiempo.)
import { readdirSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { graphicsCard } from '../support/webgl.mjs';

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), DEG = 180 / Math.PI, LAP = t => ((t % 1) + 1) % 1;
/** Medio largo y medio ancho del coche (m). */
const HL = 2.75, HW = 0.98;
/** Cuánto se meten uno en otro dos coches (m): 0 si no se tocan. */
function depth(a, b) {
  const A = [Math.cos(a.worldAngle), Math.sin(a.worldAngle)], B = [Math.cos(b.worldAngle), Math.sin(b.worldAngle)], dx = b.worldX - a.worldX, dy = b.worldY - a.worldY; let best = Infinity;
  for (const [cx, cy] of [A, [-A[1], A[0]], B, [-B[1], B[0]]]) {
    const reach = q => HL * Math.abs(q[0] * cx + q[1] * cy) + HW * Math.abs(-q[1] * cx + q[0] * cy), over = reach(A) + reach(B) - Math.abs(dx * cx + dy * cy);
    if (over <= 0) return 0;
    best = Math.min(best, over);
  }
  return best;
}
/** Parejas de coches metidos uno en otro más de `least` metros. */
function overlaps(cars, least) {
  const out = [];
  for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) { if (Math.hypot(cars[i].worldX - cars[j].worldX, cars[i].worldY - cars[j].worldY) > 6) continue; const d = depth(cars[i], cars[j]); if (d > least) out.push([cars[i], cars[j], d]); }
  return out;
}
const inside = (car, x, y) => { const dx = x - car.worldX, dy = y - car.worldY, c = Math.cos(car.worldAngle), s = Math.sin(car.worldAngle); return Math.abs(dx * c + dy * s) < HL && Math.abs(-dx * s + dy * c) < HW; };

/** Hueco (m) entre la punta del morro (a 3,16 m del centro) y la espalda del mecánico que tiene delante (45 cm por detrás de sus pies). */
const room = (car, x, y) => { const dx = x - car.worldX, dy = y - car.worldY, c = Math.cos(car.worldAngle), s = Math.sin(car.worldAngle), on = dx * c + dy * s; return on > 0 && Math.abs(-dx * s + dy * c) < 1.33 ? on - 3.16 - 0.45 : Infinity; };

/** Siempre la misma carrera: la parrilla y la forma de los pilotos salen de Math.random al crearla. */
function raceOf(RaceSimulation, id, seed = 7) {
  const random = Math.random; let n = seed * 7919;
  Math.random = () => ((n = (n * 16807) % 2147483647) / 2147483647);
  try { const sim = new RaceSimulation(id); sim.totalLaps = 8; sim.setSeed(seed); sim.setFixedStep(0.02); sim.lightState = 'racing'; return sim; } finally { Math.random = random; }
}

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path), maybe = path => server.ssrLoadModule(path).catch(() => ({}));
  const { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts'), { EngineHost } = await load('/src/engine/EngineHost.ts'), { carViews } = await load('/src/engine/raceCars.ts');
  const { getPitLaneGeometry } = await load('/src/utils/pitLaneGeometry.ts'), { RaceScene3D } = await load('/src/scene3d/RaceScene3D.ts');
  const { BoxPull } = await maybe('/src/scene3d/boxPull.ts'), { CarSpread } = await maybe('/src/scene3d/carSpread.ts');
  const { calculateCarWorldPosition } = await load('/src/utils/carPosition.ts'), { HeadingEase } = await load('/src/scene3d/headingEase.ts');

  // En Mónaco los cajones van muy juntos; en Barcelona y Lusail los garajes quedan a la derecha del coche, y en Mónaco e Interlagos, a la izquierda.
  for (const id of ['barcelona', 'monaco', 'interlagos']) await test(`RV2.1: paradas en ${id}`, async () => {
    const sim = raceOf(RaceSimulation, id), track = sim.activeTrack, boxes = new Map(getPitLaneGeometry(track).boxes.map(b => [b.team.id, b]));
    // Un coche de cada equipo y los dos de los tres primeros, en la misma vuelta.
    const teams = [...new Set(sim.cars.map(c => c.team.id))], stopping = sim.cars.filter(c => sim.cars.find(o => o.team.id === c.team.id) === c || teams.indexOf(c.team.id) < 3);
    // Y uno más que entra a cumplir una sanción y no para.
    const punished = sim.cars.find(c => !stopping.includes(c));
    for (const c of [...stopping, punished]) sim.schedulePitStop(c.id, { inLaps: 1, compound: 'hard' });
    for (let k = 0; k < 9000 && !sim.cars.some(c => c.isInPitLane); k++) sim.update(0.05);
    graphicsCard().install();
    const host = new EngineHost(sim, { teams: [sim.cars[0].team.id] }), scene = RaceScene3D.create(true), place = BoxPull ? new BoxPull() : null, spread = CarSpread ? new CarSpread() : null, roster = sim.cars.map(c => ({ id: c.id, driver: c.driver, team: c.team }));
    Object.assign(scene, { track, circuitId: id, crewModel: { scene: new THREE.Group(), animations: [] } });
    const shown = new Map(), last = new Map(), crossed = new Map(), hurt = new Map(), off = [], jumps = [], early = [], away = []; let passed = 0, fast = null, slow = null, queued = 0, before = 0, tight = Infinity;
    const real = new Set(), at = new THREE.Vector3();
    // Metros de carril a los que queda un punto, y a cuántos de su centro.
    const lanePts = track.pitLanePoints, cum = [0]; for (let k = 1; k < lanePts.length; k++) cum.push(cum[k - 1] + Math.hypot(lanePts[k].x - lanePts[k - 1].x, lanePts[k].y - lanePts[k - 1].y));
    const onLane = (x, y) => { let best = { off: Infinity, m: 0 }; for (let k = 1; k < lanePts.length; k++) { const a = lanePts[k - 1], dx = lanePts[k].x - a.x, dy = lanePts[k].y - a.y, n = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / n)), off = Math.hypot(x - a.x - dx * u, y - a.y - dy * u); if (off < best.off) best = { off, m: cum[k - 1] + Math.sqrt(n) * u }; } return best; };
    for (let k = 0; k < 2600; k++) {
      if (punished.isInPitLane && punished.pitStop.isPitting) { punished.pitStop.passMode = 'drive-through'; passed++; }
      for (const m of host.advance(1 / 60)) { if (m.type === 'fast') fast = m.view; if (m.type === 'slow') slow = m.view; }
      if (!fast || !slow || fast.t === before) continue;
      const dt = fast.t - before, now = fast.t; before = now;
      for (const c of sim.cars) if (c.isInPitLane && c.pitStop.currentStopTimer > 0 && (c.pitStop.passMode ?? 'service') === 'service') real.add(c.id);
      const cars = carViews({ roster, fast, slow, teams: {}, circuitId: id }), engine = cars.map(c => ({ x: c.worldX, y: c.worldY, v: c.currentSpeedKmh / 3.6, pit: c.isInPitLane, a: c.worldAngle }));
      place?.place(cars, track, now, spread ?? undefined);
      spread?.place(cars, track, now);
      scene.raceTimeSec = now; scene.crewDt = dt;
      cars.forEach((car, i) => {
        const e = engine[i], stop = car.pitStop.serviceStop, box = boxes.get(car.team.id), was = last.get(car.id);
        scene.updateCrew(car, stop ?? null);
        last.set(car.id, { x: car.worldX, y: car.worldY, a: car.worldAngle, pit: car.isInPitLane, ea: e.a });
        if (car.pitStop.queued) queued++;
        if (stop && now >= stop.start && now < stop.start + stop.duration) {
          shown.set(car.id, (shown.get(car.id) ?? 0) + dt);
          const far = Math.hypot(car.worldX - box.center.x, car.worldY - box.center.y), turn = Math.abs(wrap(car.worldAngle - box.angle)) * DEG;
          if (far > 0.6 || turn > 3) off.push(`#${car.id} a ${far.toFixed(1)} m y ${turn.toFixed(0)}°`);
        }
        if (was?.pit && car.isInPitLane) {
          const speed = Math.hypot(car.worldX - was.x, car.worldY - was.y) / dt, spin = Math.abs(wrap(car.worldAngle - was.a)) * DEG / dt, own = Math.abs(wrap(e.a - was.ea)) * DEG / dt;
          if (speed > Math.max(e.v, 22) * 1.35 + 3) jumps.push(`#${car.id} a ${(speed * 3.6).toFixed(0)} km/h (motor, ${(e.v * 3.6).toFixed(0)})`);
          if (spin > own + 200) jumps.push(`#${car.id} gira ${spin.toFixed(0)}°/s`);
        }
        if (e.pit) {
          const here = onLane(car.worldX, car.worldY), ahead = here.m - onLane(e.x, e.y).m;
          // (Apartado hacia su cajón, en una curva del carril no se sabe a qué altura va.)
          if (car.isInPitLane && here.off < 0.5 && ahead > 1) early.push(`#${car.id} ${ahead.toFixed(1)} m`);
          if (car.id === punished.id && passed > 120 && here.off > 0.8) away.push(here.off);
        }
      });
      const lane = cars.filter(c => c.isInPitLane);
      for (const [a, b] of overlaps(cars, 0.35)) if (a.isInPitLane || b.isInPitLane) { const key = `#${a.id} y #${b.id}`; crossed.set(key, (crossed.get(key) ?? 0) + dt); }
      for (const [carId, team] of scene.crews) {
        team.group.updateMatrixWorld(true);
        for (const m of team.members) { if (!m.root.visible) continue; m.root.getWorldPosition(at); for (const car of lane) if (car.pitStop.queued && car.currentSpeedKmh < 2) tight = Math.min(tight, room(car, at.x, at.z)); for (const car of lane) if (Math.abs(car.worldX - at.x) < 4 && Math.abs(car.worldY - at.z) < 4 && inside(car, at.x, at.z)) { const key = `${m.role} (#${carId}) por #${car.id}`; hurt.set(key, (hurt.get(key) ?? 0) + dt); } }
      }
    }
    const list = map => [...map].sort((a, b) => b[1] - a[1]), brief = (map, unit = 's') => `${map.size}: ${list(map).slice(0, 4).map(([k, v]) => `${k}, ${v.toFixed(1)} ${unit}`).join('; ')}`;
    const cut = [...real].filter(c => (shown.get(c) ?? 0) < 1.5);
    assert(real.size >= 12 && off.length === 0, `RV2: en ${id}, cada parada se hace dentro de su cajón (a 60 cm o menos de su centro y alineado)`, `${real.size} paradas, ${off.length} imágenes fuera: ${off.slice(0, 3).join(', ')}`);
    assert(cut.length === 0, `RV2: en ${id}, cada parada se ve entera (1,5 s o más)`, cut.map(c => `#${c} ${(shown.get(c) ?? 0).toFixed(1)} s`).join(', '));
    assert(list(crossed).every(([, s]) => s < 0.5), `RV2: en ${id}, nadie atraviesa a nadie en boxes`, brief(crossed));
    assert(list(hurt).every(([, s]) => s < 0.1), `RV2: en ${id}, ningún coche atropella a un mecánico`, brief(hurt));
    assert(tight >= 0.4 && tight < 20, `RV2: en ${id}, el que espera a su compañero deja 40 cm o más hasta el mecánico del gato trasero`, `${tight.toFixed(2)} m`);
    assert(jumps.length === 0 && early.length === 0, `RV2: en ${id}, los coches entran en su cajón y vuelven al carril sin saltos y sin adelantarse al motor`, `${jumps.length} saltos: ${jumps.slice(0, 3).join(', ')}; ${early.length} adelantados: ${early.slice(0, 2).join(', ')}`);
    assert(queued > 0 && passed > 200 && away.length === 0, `RV2: en ${id}, el segundo coche del equipo espera detrás del primero y el que cumple una sanción sin parar sigue por el carril`, `${queued} imágenes esperando, ${passed} pasos de sanción, ${away.length} imágenes apartado`);
  });

  // La pantalla no siempre va fina: un parón justo en el relevo de la doble parada, o ×8 en un equipo lento, y entre dos imágenes pasa de todo.
  await test('RV2.1: paradas con la pantalla a tirones', async () => {
    const id = 'barcelona', sim = raceOf(RaceSimulation, id), track = sim.activeTrack, boxes = new Map(getPitLaneGeometry(track).boxes.map(b => [b.team.id, b])), teams = [...new Set(sim.cars.map(c => c.team.id))].slice(0, 3), teamOf = c => sim.cars.find(q => q.id === c).team.id;
    for (const c of sim.cars) if (teams.includes(c.team.id)) sim.schedulePitStop(c.id, { inLaps: 1, compound: 'hard' });
    for (let k = 0; k < 9000 && !sim.cars.some(c => c.isInPitLane); k++) sim.update(0.05);
    // La carrera se graba una vez y se pinta entera con cada ritmo.
    const host = new EngineHost(sim, { teams: [sim.cars[0].team.id] }), roster = sim.cars.map(c => ({ id: c.id, driver: c.driver, team: c.team })), film = [], stops = new Map(), views = shot => carViews({ roster, ...shot, teams: {}, circuitId: id }); let fast = null, slow = null;
    for (let k = 0; k < 2600 && (film.length < 200 || sim.cars.some(c => c.isInPitLane)); k++) {
      let moved = false;
      for (const m of host.advance(1 / 60)) { if (m.type === 'fast') { fast = m.view; moved = true; } if (m.type === 'slow') slow = m.view; }
      if (!moved || !slow) continue;
      const shot = structuredClone({ fast, slow }); film.push(shot);
      for (const c of views(shot)) if (c.pitStop.serviceStop) stops.set(c.id, c.pitStop.serviceStop);
    }
    // Parones (s de carrera) que empiezan un poco antes de que acabe la parada del primero de cada equipo; y una imagen cada tantos segundos.
    const first = teams.map(t => [...stops].filter(([c]) => teamOf(c) === t).map(([, stop]) => stop.start + stop.duration).sort((a, b) => a - b)[0]);
    const stall = (len, before) => t => first.some(end => t > end - before && t < end - before + len), every = step => (t, last) => t - last < step;
    // Desde cuándo está libre el cajón de cada uno: para el segundo, un segundo después de que acabe la parada de su compañero.
    const free = c => Math.max(stops.get(c).start, ...[...stops].filter(([o, stop]) => o !== c && teamOf(o) === teamOf(c) && stop.start < stops.get(c).start).map(([, stop]) => stop.start + stop.duration + 1));
    const two = [], idle = [], unseen = [], lost = [], hops = new Map(); let still = 0, once = null;
    // Una pausa cada segundo y medio de carrera: el reloj de la pantalla vuelve dos imágenes atrás, se queda ahí y sigue.
    const twice = film.flatMap(shot => [shot, shot]), paused = film.flatMap((shot, k) => (k % 40 === 39 ? [shot, shot, film[k - 1], film[k - 2], film[k - 2], film[k - 1], shot] : [shot]));
    for (const [name, skip, reel = film] of [['cada instante', () => false], ['cada instante, dos veces', () => false, twice], ['con pausas', () => false, paused], ['parón de 1,6 s', stall(1.6, 0.2)], ['parón de 2,2 s', stall(2.2, 0.2)], ['parón de 3,5 s', stall(3.5, 0.8)], ['×8 a 15 imágenes por segundo', every(1.17)], ['×8 a 10 imágenes por segundo', every(1.76)]]) {
      graphicsCard().install();
      const scene = RaceScene3D.create(true), place = BoxPull ? new BoxPull() : null, spread = CarSpread ? new CarSpread() : null, shown = [], seen = new Set(), path = new Map(), add = (list, what) => { if (!list.includes(what)) list.push(what); }; let last = -Infinity, before = null;
      Object.assign(scene, { track, circuitId: id, crewModel: { scene: new THREE.Group(), animations: [] } });
      for (const shot of reel) {
        const now = shot.fast.t, dt = Math.abs(now - last); if (skip(now, last)) continue;
        const cars = views(shot); place?.place(cars, track, now, spread ?? undefined); spread?.place(cars, track, now);
        for (const c of cars) {
          const same = reel === twice ? once.get(shot).get(c.id) : c, from = before?.get(c.id), key = `${name}, #${c.id}`;
          if (!(Math.hypot(c.worldX - same.worldX, c.worldY - same.worldY) + Math.abs(wrap(c.worldAngle - same.worldAngle)) < 0.01)) add(lost, key);
          // De una imagen a la de al lado, nadie se mueve más de lo que da su velocidad.
          const hop = from && dt < 0.2 ? Math.hypot(c.worldX - from.worldX, c.worldY - from.worldY) - Math.max(c.currentSpeedKmh, from.currentSpeedKmh) / 3.6 * 1.3 * dt : 0;
          if (hop > 0.3) hops.set(key, Math.max(hop, hops.get(key) ?? 0));
        }
        before = new Map(cars.map(c => [c.id, c])); path.set(shot, before); if (now <= last && cars.some(c => c.isInPitLane)) still++;
        scene.raceTimeSec = now; scene.crewDt = shown.length ? Math.max(0, now - last) : 0; last = now; shown.push(now);
        for (const car of cars) { if (car.pitStop.serviceStop) seen.add(car.id); scene.updateCrew(car, car.pitStop.serviceStop ?? null); }
        const crews = [...scene.crews].map(([carId, crew]) => ({ crew, car: cars.find(c => c.id === carId) }));
        for (const { crew, car } of crews) {
          const box = boxes.get(car.team.id), past = (car.worldX - box.center.x) * Math.cos(box.angle) + (car.worldY - box.center.y) * Math.sin(box.angle);
          if (crews.some(o => o.crew !== crew && o.car.team.id === car.team.id)) add(two, `${name}, ${car.team.id}`);
          if (crew.phase === 'llegando' && past > 3) add(idle, `${name}, #${car.id}`);
        }
      }
      once ??= path;
      for (const [c, stop] of stops) if (!seen.has(c) && shown.some(t => t > free(c) + 0.05 && t < stop.start + stop.duration - 0.05)) unseen.push(`${name}, #${c}`);
    }
    assert(stops.size === 6 && two.length === 0 && idle.length === 0, 'RV2: con parones de pantalla, o a ×8 en un equipo lento, en cada cajón hay un solo equipo de mecánicos y no se queda esperando a un coche que ya se ha ido', `${stops.size} paradas; dos equipos: ${two.join('; ') || 'no'}; esperando a nadie: ${idle.join('; ') || 'no'}`);
    assert(still > 200 && hops.size === 0, 'RV2: en pausa, con el reloj de la pantalla volviendo unas centésimas atrás, nadie da un salto, ni al reanudar', `${still} instantes en pausa con coches en boxes; ${[...hops].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([key, m]) => `${key}: ${m.toFixed(1)} m`).join('; ')}`);
    assert(lost.length === 0, 'RV2: pintar varias veces el mismo instante (en pausa) no mueve a nadie ni cambia lo que viene después, y con parones ningún coche se queda sin posición', lost.join('; '));
    assert(stops.size === 6 && unseen.length === 0, 'RV2: con parones de pantalla, o a ×8 en un equipo lento, se ve toda parada de la que llega alguna imagen con el cajón libre', unseen.join('; '));
  });

  // La salida y la primera vuelta: donde más juntos van. Monza (la primera variante), Mónaco (calles estrechas) y Yas Marina (curvas lentas).
  for (const id of ['monza', 'monaco', 'yas-marina']) await test(`RV2.2: coches en ${id}`, async () => {
    const sim = raceOf(RaceSimulation, id), track = sim.activeTrack, ease = new HeadingEase(), place = BoxPull ? new BoxPull() : null, spread = CarSpread ? new CarSpread() : null;
    const fused = new Map(), theirs = new Map(), last = new Map(), alone = CarSpread ? new CarSpread() : null, out = [], lost = [], jumps = [], early = []; let before = null, spent = 0, frames = 0;
    const add = (map, list, dt) => { for (const [a, b, d] of list) { const key = `#${a.id} y #${b.id}`, was = map.get(key) ?? { s: 0, m: 0 }; map.set(key, { s: was.s + dt, m: Math.max(was.m, d) }); } };
    while (Math.min(...sim.cars.filter(c => c.status !== 'out').map(c => c.progress)) < 1 && frames < 2600) {
      sim.update(0.05);
      const now = sim.raceTimeSec, dt = before === null ? 0 : now - before, cars = sim.cars.map(c => ({ ...c, pitStop: { ...c.pitStop }, worldAngle: ease.angle(c, track) })), engine = cars.map(c => ({ ...c })); before = now; frames++;
      const t0 = performance.now();
      place?.place(cars, track, now, spread ?? undefined);
      spread?.place(cars, track, now);
      spent += performance.now() - t0;
      // El primero, como si corriera solo.
      const solo = { ...engine[0] }; alone?.place([solo], track, now);
      const adrift = Math.hypot(solo.worldX - engine[0].worldX, solo.worldY - engine[0].worldY) + Math.abs(wrap(solo.worldAngle - engine[0].worldAngle));
      if (adrift > 0.01) lost.push(adrift.toFixed(2));
      const racing = cars.filter(c => c.status !== 'finished');
      add(fused, overlaps(racing, 0.3), dt); add(theirs, overlaps(engine, 0.3), dt);
      cars.forEach((car, i) => {
        const e = engine[i], was = last.get(car.id), axis = calculateCarWorldPosition({ progress: car.trackT, lateralOffset: 0, isInPitLane: false }, track);
        last.set(car.id, { x: car.worldX, y: car.worldY, a: car.worldAngle, ex: e.worldX, ey: e.worldY, ea: e.worldAngle });
        if (car.isInPitLane || car.status === 'out') return;
        const side = c => Math.abs((c.worldY - axis.worldY) * Math.cos(axis.worldAngle) - (c.worldX - axis.worldX) * Math.sin(axis.worldAngle)), half = (track.points[Math.floor(car.trackT * track.points.length) % track.points.length].trackWidthMeters ?? track.trackWidthMeters) / 2;
        if (side(car) > half - 0.95 && side(car) > side(e) + 0.3) out.push(`#${car.id} a ${side(car).toFixed(1)} m del eje`);
        const moved = Math.hypot(car.worldX - e.worldX, car.worldY - e.worldY), ahead = (car.worldX - e.worldX) * Math.cos(e.worldAngle) + (car.worldY - e.worldY) * Math.sin(e.worldAngle);
        if (moved < 12 && ahead > 1) early.push(`#${car.id} ${ahead.toFixed(1)} m`);
        if (!was || !dt) return;
        const speed = Math.hypot(car.worldX - was.x, car.worldY - was.y) / dt, own = Math.hypot(e.worldX - was.ex, e.worldY - was.ey) / dt, spin = Math.abs(wrap(car.worldAngle - was.a)) * DEG / dt, turn = Math.abs(wrap(e.worldAngle - was.ea)) * DEG / dt;
        if (speed > own * 1.3 + 8 || spin > turn + 200) jumps.push(`#${car.id} a ${(speed * 3.6).toFixed(0)} km/h (motor, ${(own * 3.6).toFixed(0)}), ${spin.toFixed(0)}°/s`);
      });
    }
    const sum = map => [...map.values()].reduce((n, e) => n + e.s, 0), worst = [...fused].sort((a, b) => b[1].s - a[1].s), say = worst.slice(0, 3).map(([k, e]) => `${k}, ${e.s.toFixed(1)} s y ${e.m.toFixed(1)} m`).join('; ');
    assert(sum(theirs) > 10 && worst.every(([, e]) => e.s < 1.5) && sum(fused) < sum(theirs) * 0.12, `RV2: en ${id}, los coches no se pintan uno dentro de otro`, `${fused.size} parejas, ${sum(fused).toFixed(1)} s (en el motor, ${theirs.size} y ${sum(theirs).toFixed(1)} s): ${say}`);
    assert(out.length === 0, `RV2: en ${id}, para dejarse sitio nadie se sale de la pista`, `${out.length}: ${out.slice(0, 3).join(', ')}`);
    assert(lost.length === 0 && early.length === 0, `RV2: en ${id}, el que va solo está donde dice el motor y nadie va por delante de él`, `${lost.length} imágenes fuera de sitio: ${lost.slice(0, 3).join(', ')}; ${early.length} adelantados: ${early.slice(0, 3).join(', ')}`);
    assert(jumps.length === 0 && spent / frames < 3, `RV2: en ${id}, se apartan sin saltos y sin que cueste tiempo de imagen`, `${jumps.length} saltos: ${jumps.slice(0, 3).join(', ')}; ${(spent / frames).toFixed(2)} ms`);
  });

  await test('RV2.5: pantalla negra de noche', async () => {
    const { RaceScene3D } = await load('/src/scene3d/RaceScene3D.ts'), bad = [];
    for (const id of ['las-vegas', 'bahrain', 'jeddah', 'marina-bay', 'lusail', 'yas-marina']) {
      graphicsCard().install();
      const scene = RaceScene3D.create(true), seen = new Set(); await scene.load(new RaceSimulation(id).activeTrack, id, `/${id}/`);
      let blind = 0; scene.scene.traverse(o => { const n = o.isMesh && o.geometry.attributes.normal, ix = o.geometry?.index; if (!n || seen.has(o.geometry)) return; seen.add(o.geometry); for (let k = 0; k < (ix ? ix.count : n.count); k++) { const i = ix ? ix.getX(k) : k; if (!(Math.abs(n.getX(i)) + Math.abs(n.getY(i)) + Math.abs(n.getZ(i)) > 0.01)) blind++; } });
      if (blind) bad.push(`${id} ${blind}`);
    }
    assert(bad.length === 0, 'RV2: en los seis circuitos nocturnos, ninguna superficie del circuito se queda sin orientación (dejaba la pantalla negra)', bad.join(', '));
    const own = []; for (const f of readdirSync('src/scene3d').filter(f => f.endsWith('.ts') && f !== 'normals.ts' && f !== 'chequeredFlag.ts')) if (readFileSync(`src/scene3d/${f}`, 'utf8').includes('computeVertexNormals(') && (await server.transformRequest(`/src/scene3d/${f}`, { ssr: true })).code.includes('computeVertexNormals(')) own.push(f);
    assert(own.length === 0, 'RV2: todas las mallas del circuito calculan su orientación en normals.ts, que no deja ninguna a cero', own.join(', '));
  });
}
