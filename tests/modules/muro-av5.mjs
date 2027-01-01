// AV5 — Celebración del equipo en el muro (Sprint 21). Contrato aprobado por el usuario el 22/12/2026 («Sí, empieza
// AV5»), con la tercera maqueta (docs/design/av5-muro/index.html) y las siete decisiones recomendadas.
//  1. Trozo propio: la celebración se carga aparte y el paquete principal sigue con su límite de 85 KB.
//  2. Hay fiesta, y de su nivel, con victoria, podio u objetivo cumplido, al cruzar el coche que lo consigue, contando
//     las sanciones ya puestas y las descalificaciones, una sola vez por carrera; en los demás casos, no.
//  3. En los 23 circuitos, el muro junto a la meta es más alto que un coche, con valla, huecos y altillo (en Mónaco, en
//     la valla de la pista), fuera de la pista y del carril del pit; los mecánicos pisan la plataforma y se asoman por
//     los huecos, sin banderas, pancartas ni bengalas.
//  4. En toda la secuencia, ninguna articulación de mecánicos, comisario ni pilotos del podio pasa de los límites humanos.
//  5. Guion de cuatro tomas y vuelta a la cámara que tuvieras; «Saltar» funciona siempre; tu coche sigue de largo tras la
//     línea en vez de desaparecer; la ventana del podio espera, con un tope de tiempo.
//  6. Con «reducir movimiento», foto fija; en móvil, menos gente; con la vista 2D, sin WebGL o a ×4 y ×8, sin corte de
//     cámara; sin los personajes de la previa, los mecánicos de los boxes.
//  7. El motor de carrera no cambia (sus huellas), los créditos llevan los personajes (Rocketbox, MIT) y la instalación
//     va con su cifra medida (nota notaAV5). [22/12/2026, autorizado por el usuario («o mejor quitalo»)] la instalación ya no tiene límite; antes, «cabe en el límite nuevo».
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const src = f => (existsSync(f) ? readFileSync(f, 'utf8').replace(/\r\n/g, '\n') : '');
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(d => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name).replace(/\\/g, '/')]));
const text = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');

/** El JSON de un .glb. */
const glbJson = file => { const b = readFileSync(file); return JSON.parse(b.slice(20, 20 + b.readUInt32LE(12)).toString()); };
/** Carga un .glb fuera del navegador: el esqueleto, las mallas y las animaciones, sin sus imágenes. */
async function loadGlb(file) {
  const b = readFileSync(file), len = b.readUInt32LE(12), json = JSON.parse(b.slice(20, 20 + len).toString()), rest = b.slice(20 + len);
  delete json.images; delete json.textures; delete json.samplers;
  json.extensionsUsed = json.extensionsUsed?.filter(e => e !== 'EXT_texture_webp'); json.extensionsRequired = json.extensionsRequired?.filter(e => e !== 'EXT_texture_webp');
  json.materials = json.materials?.map(m => ({ name: m.name }));
  let out = Buffer.from(JSON.stringify(json)); while (out.length % 4) out = Buffer.concat([out, Buffer.from(' ')]);
  const head = Buffer.alloc(20); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + out.length + rest.length, 8); head.writeUInt32LE(out.length, 12); head.write('JSON', 16);
  const all = Buffer.concat([head, out, rest]);
  return new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(all.buffer.slice(all.byteOffset, all.byteOffset + all.length), '');
}

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const files = ['src/simulation/WallParty.ts', 'src/engine/finishOrder.ts', 'src/scene3d/pitWall.ts', 'src/scene3d/wallLayer.ts', 'src/scene3d/handGrip.ts', 'src/scene3d/bodyLimits.ts', 'src/components/WallPartyScreen.tsx'];
  const exists = files.every(f => existsSync(f));
  const missing = () => assert(false, 'AV5: existen el guion (WallParty.ts), la clasificación prevista (finishOrder.ts), el muro (pitWall.ts), su capa 3D (wallLayer.ts), el agarre (handGrip.ts), los límites del cuerpo (bodyLimits.ts) y el rótulo (WallPartyScreen.tsx)', files.filter(f => !existsSync(f)).join(', '));
  const W = exists ? await load('/src/simulation/WallParty.ts') : null;
  const { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts');
  const { OFFICIAL_CIRCUITS } = await load('/src/data/circuits.ts');
  const circuits = Object.keys(OFFICIAL_CIRCUITS);

  /**
   * Una llegada a la meta: 20 coches, uno cada `gap` segundos, y el equipo «yo» en los puestos `own`. `arrival` es la
   * clasificación prevista (por defecto, el orden de llegada). Devuelve lo que pasa en cada fotograma.
   */
  const finish = ({ own = [1, 5], gap = 1.5, arrival, objective = null, speed = 1, still = false, seconds = 45, skipAt = null, view3d = true, run: given, noEta = false } = {}) => {
    const run = given ?? new W.WallPartyRun({ teamId: 'yo', still }), lapM = 5000, ms = 80, dt = 1 / 30, log = [];
    run.objective = objective;
    const cars = Array.from({ length: 20 }, (_, i) => ({ id: i + 1, teamId: own.includes(i + 1) ? 'yo' : `t${Math.floor(i / 2)}`, at: 6 + i * gap }));
    const order = arrival ?? cars.map((c, i) => [c.id, i + 1]);
    for (let t = 0; t < seconds; t += dt * speed) {
      if (skipAt !== null && log.length && log.at(-1).t >= skipAt) { run.skip(); skipAt = null; }
      const frame = {
        dt, lapM, view3d, timeSec: 5000 + t, speed, paused: false, totalLaps: 50, finished: t > cars.at(-1).at, arrival: order,
        cars: cars.map(c => { const left = (c.at - t) * ms; return { id: c.id, teamId: c.teamId, status: left <= 0 ? 'finished' : 'running', trackT: left <= 0 ? 0.0001 : 1 - left / lapM, speedKmh: noEta ? 0 : ms * 3.6, lap: left <= 0 ? 50 : 49 }; }),
      };
      run.step(frame);
      log.push({ time: t, t: run.t, level: run.level, carId: run.carId, cut: run.cut, hold: run.hold, finished: frame.finished });
    }
    return { run, log, levels: [...new Set(log.map(x => x.level).filter(Boolean))], starts: log.filter((x, i) => x.level && !log[i - 1]?.level).length, cuts: log.filter((x, i) => x.cut && !log[i - 1]?.cut).length };
  };

  await test('AV5.1: la celebración va en su propio trozo', async () => {
    if (!exists) return missing();
    const sources = walk('src').filter(f => /\.(ts|tsx)$/.test(f));
    const importers = mod => sources.filter(f => src(f).split('\n').some(line => new RegExp(`^import\\s+[^;]*from\\s+['"][^'"]*/${mod}['"]`).test(line) && !/^import\s+type\b/.test(line)));
    const own = ['src/scene3d/wallLayer.ts', 'src/scene3d/wallCrew.ts', 'src/scene3d/pitWall.ts', 'src/scene3d/bodyLimits.ts', 'src/components/WallPartyScreen.tsx'];
    const leaks = [['wallLayer', []], ['wallCrew', own], ['WallPartyScreen', []], ['pitWall', own], ['WallParty', own], ['chequeredFlag', own], ['bodyLimits', []]].flatMap(([mod, ok]) => importers(mod).filter(f => !ok.includes(f)).map(f => `${f} → ${mod}`));
    const canvas = src('src/components/RaceCanvas.tsx');
    assert(leaks.length === 0 && /import\('\.\.\/scene3d\/wallLayer'\)/.test(canvas) && /lazy\(\(\) => import\('\.\/WallPartyScreen'\)\)/.test(canvas),
      'AV5: el muro, la celebración y su rótulo se cargan aparte (import dinámico desde el lienzo de la carrera)', leaks.join(', '));
    const budget = JSON.parse(readFileSync('docs/perf/presupuesto.json', 'utf8'));
    assert(budget.limits.mainBundleKB === 85, 'AV5: el límite del paquete principal sigue en 85 KB (PF8.2 lo mide compilando)', String(budget.limits.mainBundleKB));
  });

  await test('AV5.2: cuándo hay fiesta y de qué nivel', async () => {
    if (!exists) return missing();
    const at = (input) => { const r = finish(input), first = r.log.find(x => x.level && x.t >= 0); return { level: r.levels.join() || null, car: first?.carId ?? null, starts: r.starts }; };
    const shift = list => list.map((id, i) => [id, id === null ? null : i + 1]);
    const ids = Array.from({ length: 20 }, (_, i) => i + 1);
    const got = {
      victoria: at({ own: [1, 5] }), podio: at({ own: [3, 9] }), nada: at({ own: [4, 9] }), sinPuntos: at({ own: [14, 17] }),
      // 5 s de sanción al que cruza primero: gana el segundo, que es del equipo; y al revés.
      ganaPorSancion: at({ own: [2, 9], arrival: shift([2, 3, 4, 1, ...ids.slice(4)]) }), pierdePorSancion: at({ own: [1, 9], arrival: shift([2, 3, 4, 1, ...ids.slice(4)]) }),
      // El primero, descalificado: no celebra; el segundo, que es del equipo, gana al cruzar.
      descalificado: at({ own: [1, 9], arrival: [...shift(ids.slice(1)), [1, null]] }), heredaVictoria: at({ own: [2, 9], arrival: [...shift(ids.slice(1)), [1, null]] }),
      dosEnPodio: at({ own: [1, 2] }),
      unCochePuntua: at({ own: [8, 15], objective: { kind: 'puntuar-uno', text: '' } }), ninguno: at({ own: [12, 15], objective: { kind: 'puntuar-uno', text: '' } }),
      dosPuntuan: at({ own: [6, 9], objective: { kind: 'puntuar-dos', text: '' } }), soloUno: at({ own: [6, 12], objective: { kind: 'puntuar-dos', text: '' } }),
      terminarYPuntuar: at({ own: [10, 18], objective: { kind: 'terminar-dos', text: '' } }), soloTerminar: at({ own: [15, 18], objective: { kind: 'terminar-dos', text: '' } }),
      delanteDelRival: at({ own: [11, 14], objective: { kind: 'rival', text: '', rivalId: 't7' } }), detrasDelRival: at({ own: [14, 17], objective: { kind: 'rival', text: '', rivalId: 't5' } }),
    };
    const want = {
      victoria: ['victoria', 1], podio: ['podio', 3], nada: [null, null], sinPuntos: [null, null], ganaPorSancion: ['victoria', 2], pierdePorSancion: [null, null], descalificado: [null, null], heredaVictoria: ['victoria', 2], dosEnPodio: ['victoria', 1],
      unCochePuntua: ['objetivo', 8], ninguno: [null, null], dosPuntuan: ['objetivo', 9], soloUno: [null, null], terminarYPuntuar: ['objetivo', 10], soloTerminar: [null, null], delanteDelRival: ['objetivo', 11], detrasDelRival: [null, null],
    };
    const bad = Object.keys(want).filter(k => got[k].level !== want[k][0] || got[k].car !== want[k][1] || got[k].starts !== (want[k][0] ? 1 : 0));
    assert(bad.length === 0, 'AV5: fiesta de victoria, podio u objetivo al cruzar el coche que lo consigue, con sanciones y descalificados, una vez por carrera; en los demás casos, ninguna', JSON.stringify(bad.map(k => [k, got[k], want[k]])));

    // La clasificación prevista sale del motor sin tocarlo: cuenta lo que cada coche lleva pendiente al llegar a la meta.
    const { projectedFinish } = await load('/src/engine/finishOrder.ts');
    const { raceFactory } = await import('../support/race.mjs');
    const make = await raceFactory(server);
    const race = (setup = () => {}) => {
      const sim = make('barcelona', 6), L = sim.activeTrack.lapLengthMeters;
      sim.totalLaps = 10;
      sim.cars.forEach((c, i) => { const p = 9.9 - i * 130 / L; Object.assign(c, { progress: p, trackT: p % 1, currentLap: 9, currentSpeedKmh: 280, bestLapTime: 80, lastLapTime: 80 }); c.tireInventory?.usedIds.push('H1'); c.pitStop.playerControlled = true; });
      sim.setSeed(5); sim.setFixedStep(0.02); setup(sim); return sim;
    };
    const early = race(); early.totalLaps = 40;
    const cases = [race(), race(s => { s.stewards.impose(s.cars[0].id, 'time-5', 'S54', 'prueba', 1, 8, false); }), race(s => { s.stewards.impose(s.cars[1].id, 'drive-through', 'S54', 'prueba', 1, 8, false); }),
      race(s => { s.cars[0].tireInventory.usedIds = s.cars[0].tireInventory.usedIds.slice(0, 1); }), race(s => { s.cars[4].status = 'out'; })];
    const rows = cases.map(sim => {
      const before = JSON.stringify(sim.cars), view = projectedFinish(sim), untouched = JSON.stringify(sim.cars) === before;
      for (let i = 0; i < 6000 && !sim.isFinished; i++) sim.update(1 / 30);
      const real = sim.getRaceResult().rows.map(r => `${r.carId}:${r.position}`).sort().join(' ');
      return { view: (view ?? []).map(([id, p]) => `${id}:${p}`).sort().join(' '), real, untouched };
    });
    assert(projectedFinish(early) === null && rows.every(r => r.view === r.real && r.untouched), 'AV5: en la última vuelta, la clasificación prevista acierta la real (sanción de tiempo, drive-through sin cumplir, neumáticos sin cambiar, retirado) y no toca la carrera; antes, no se manda', JSON.stringify(rows.filter(r => r.view !== r.real || !r.untouched)));
    const host = src('src/engine/EngineHost.ts');
    assert(/projectedFinish\(/.test(host), 'AV5: el motor manda la clasificación prevista con la vista lenta (EngineHost)');
  });

  await test('AV5.3: el muro, la valla y el altillo en los 23 circuitos', async () => {
    if (!exists) return missing();
    const { WALL, STAND, wallSite, buildPitWall } = await load('/src/scene3d/pitWall.ts');
    const { getPitLaneGeometry, FAST_LANE_WIDTH } = await load('/src/utils/pitLaneGeometry.ts');
    const CAR_H = 0.97;
    assert(WALL.height > CAR_H && WALL.height + WALL.fence >= 3.4 && WALL.gap >= 1.2 && WALL.gap < WALL.module && STAND.floor > WALL.height + 1, 'AV5: el muro es más alto que un coche, con la valla encima (de unos 3,5 m en total), huecos para asomarse y el altillo por encima', JSON.stringify({ WALL, STAND }));
    const segDist = (p, line, closed = false) => { let best = Infinity; for (let i = 0; i + (closed ? 0 : 1) < line.length; i++) { const a = line[i], b = line[(i + 1) % line.length], dx = b.x - a.x, dy = b.y - a.y, k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1))); best = Math.min(best, Math.hypot(p.x - a.x - dx * k, p.y - a.y - dy * k)); } return best; };
    const out = [];
    for (const id of circuits) {
      const track = new RaceSimulation(id).activeTrack, site = wallSite(track, id);
      if (!site) { out.push([id, 'sin muro']); continue; }
      const wall = buildPitWall(site, () => 0), names = new Set(); wall.group.traverse(o => o.name && names.add(o.name));
      const half = track.trackWidthMeters / 2, lane = getPitLaneGeometry(track).fastLane, atLine = Math.abs(site.s);
      let inTrack = 0, inLane = 0;
      for (let u = -9; u <= 12; u += 1) { // donde celebra el equipo y donde está el altillo
        const f = site.at(u), front = { x: f.x + f.nx * WALL.half, y: f.y + f.ny * WALL.half }, back = { x: f.x - f.nx * (WALL.half + WALL.deck), y: f.y - f.ny * (WALL.half + WALL.deck) };
        if (segDist(front, track.points, true) < half) inTrack++;
        if (id !== 'monaco' && segDist(back, lane) < FAST_LANE_WIDTH / 2 - 0.001) inLane++;
      }
      const parts = ['hormigon', 'valla', 'altillo'].every(n => names.has(n));
      if (inTrack || inLane || atLine > 40 || !parts || wall.gaps < 5) out.push([id, { inTrack, inLane, s: Math.round(site.s), gaps: wall.gaps, names: [...names] }]);
    }
    assert(circuits.length === 23 && out.length === 0, 'AV5: en los 23 circuitos hay muro con valla, huecos y altillo junto a la meta, fuera de la pista y del carril del pit', JSON.stringify(out).slice(0, 900));
    const monaco = new RaceSimulation('monaco').activeTrack, onBarrier = wallSite(monaco, 'monaco');
    assert(onBarrier && onBarrier.kind === 'valla' && wallSite(new RaceSimulation('monza').activeTrack, 'monza').kind === 'muro', 'AV5: en Mónaco, en la valla de la pista; en los demás, en el muro de los boxes', onBarrier?.kind);
  });

  await test('AV5.4: articulaciones de verdad, y cada uno en su sitio', async () => {
    if (!exists) return missing();
    const { WALL, STAND } = await load('/src/scene3d/pitWall.ts');
    const { createWallCrew } = await load('/src/scene3d/wallLayer.ts');
    const { BODY_LIMITS, bodyGauge, overLimits } = await load('/src/scene3d/bodyLimits.ts');
    const [mechanic, engineer, driver, marshal] = await Promise.all(['mecanico', 'ingeniero', 'piloto', 'canoso'].map(n => loadGlb(`public/previa/${n}.glb`)));
    const track = new RaceSimulation('monza').activeTrack, bad = new Map(), places = [], things = new Set();
    let measures = 0;
    const note = (who, r, t) => { measures += Object.keys(r).length; for (const k of overLimits(r)) if (!bad.has(`${who} · ${k}`)) bad.set(`${who} · ${k}`, [t.toFixed(2), ...r[k].map(v => Math.round(v))]); };
    for (const [level, small, still] of [['victoria', false, false], ['podio', false, false], ['objetivo', false, false], ['victoria', true, false], ['victoria', false, true], [null, false, false]]) {
      const crew = createWallCrew({ track, circuitId: 'monza', heightAt: () => 0, livery: { primary: '#c00000', secondary: '#ffffff' }, small, still, models: { mechanic, engineer, driver, marshal } });
      crew.setLevel(level);
      const gauges = crew.people.map(p => bodyGauge(p, p.role === 'comisario' ? marshal.scene : null));
      const want = level ? W.partyCrew(level, small) : { gaps: 0, behind: 0 }, shown = crew.people.filter(p => p.root.visible && p.role !== 'comisario');
      if (shown.length !== want.gaps * 2 + want.behind) bad.set(`${level} ${small} gente`, [shown.length, want]);
      const p0 = track.points[0], q0 = track.points[2], a = Math.atan2(q0.y - p0.y, q0.x - p0.x);
      for (let t = -4; t < W.PARTY_TIMES.end + 1.5; t += 1 / 30) {
        // El comisario, en sus tres momentos: da la salida, espera en la baranda y agita la bandera.
        const duty = level ? 'bandera' : t < -1 ? 'salida' : t < 2.5 ? 'carrera' : 'bandera';
        crew.update({ t: level ? t : null, clock: t + 20, car: { x: p0.x + Math.cos(a) * 80 * t, y: p0.y + Math.sin(a) * 80 * t, z: 0 }, duty, waving: duty === 'bandera' && t > -1.5 });
        crew.people.forEach((p, i) => { if (p.root.visible) note(`${level ?? 'carrera'}${small ? ' móvil' : ''}${still ? ' foto' : ''} · ${p.role}`, gauges[i](), t); });
      }
      crew.group.traverse(o => { if (o.isMesh && o.visible && !o.isSkinnedMesh && o.name) things.add(o.name); });
      for (const p of crew.people) if (p.root.visible) places.push([p.role, crew.footing(p)]);
      crew.dispose();
    }
    assert(measures > 100000 && bad.size === 0, 'AV5: en toda la secuencia, tronco, cuello, cadera, rodilla, hombro, codo, antebrazo y muñeca de mecánicos y comisario quedan dentro de los límites de una persona', `${measures} medidas · ${JSON.stringify([...bad].slice(0, 6))}`);
    const wrong = places.filter(([role, f]) => (role === 'comisario' ? Math.abs(f.height - STAND.floor) > 0.06 : Math.abs(f.height - WALL.platform) > 0.12 || f.v > -WALL.half + 0.02 || f.v < -(WALL.half + WALL.deck) - 0.35) || (role === 'hueco' && (f.headV < -WALL.half + 0.1 || Math.abs(f.gapU) > WALL.gap / 2)));
    assert(places.length > 60 && wrong.length === 0, 'AV5: los mecánicos pisan la plataforma y los de los huecos se asoman por ellos, por encima del muro; el comisario, en el altillo', JSON.stringify(wrong.slice(0, 4)));
    assert([...things].every(n => /^(asta|bandera)-a-cuadros$/.test(n)), 'AV5: la única bandera es la de cuadros del comisario: ni banderas, ni pancartas, ni bengalas en el equipo', [...things].join(', '));

    // Los pilotos del podio, con el mismo agarre: la copa y la botella, sin doblar la muñeca más de lo que se puede.
    const { createPodiumDriver, posePodiumDriver } = await load('/src/scene3d/podiumPose.ts');
    const over = new Map(); let wrist = 0;
    for (const place of [1, 2, 3]) for (const still of [false, true]) {
      const d = createPodiumDriver(driver, place), gauge = bodyGauge(d, driver.scene);
      for (let t = 0; t < 16; t += 1 / 30) {
        posePodiumDriver(d, t, 1 / 30, still);
        const r = gauge(); wrist = Math.max(wrist, ...r['muñeca, de lado'].map(Math.abs));
        for (const k of overLimits(r)) if (!over.has(`${place} ${k}`)) over.set(`${place} ${k}`, [t.toFixed(2), ...r[k].map(v => Math.round(v))]);
      }
    }
    assert(over.size === 0 && wrist <= BODY_LIMITS['muñeca, de lado'][1] + 1, 'AV5: en el podio, la muñeca de la copa y de la botella (y el resto del cuerpo) tampoco pasan de los límites', `muñeca de lado ${Math.round(wrist)}° · ${JSON.stringify([...over].slice(0, 6))}`);
  });

  await test('AV5.5: el guion, «Saltar», el coche que sigue y el podio que espera', async () => {
    if (!exists) return missing();
    const r = finish({ own: [1, 5] }), shots = [];
    for (const x of r.log) if (x.cut) { const s = W.partyShot(x.t); if (shots.at(-1) !== s) shots.push(s); }
    const cut = r.log.filter(x => x.cut), long = cut.at(-1).time - cut[0].time;
    assert(shots.join() === '0,1,2,3' && W.PARTY_SHOTS.length === 4 && r.cuts === 1 && long > 8 && long < 12 && cut[0].t < -2 && !r.log.at(-1).cut, 'AV5: la llegada, el muro, la bandera a cuadros y el equipo de cerca, unos 10 s, y se acaba el corte', JSON.stringify({ shots, long, from: cut[0].t }));
    const canvas = src('src/components/RaceCanvas.tsx'), layer = src('src/scene3d/wallLayer.ts');
    // La cámara propia sigue calculándose durante el corte: al acabar, vuelve la que hubiera, donde toca.
    assert(/director\.view\(/.test(canvas) && !/director\.(mode|orbit)\s*=/.test(layer), 'AV5: la celebración no toca la cámara que tuvieras (vuelve sola al acabar)');
    for (const at of [-2, -0.5, 0.2, 3.5, 7]) { const s = finish({ own: [1, 5], skipAt: at }), after = s.log.filter(x => x.t >= at + 0.1 && x.level); if (after.some(x => x.cut || x.hold) || s.cuts !== 1) assert(false, 'AV5: «Saltar» corta en cualquier momento y no vuelve a salir', `en ${at} s`); }
    const { default: Screen } = await load('/src/components/WallPartyScreen.tsx');
    const show = { position: 1, name: 'Nico Arranz', team: 'Escudería', color: '#c00000', title: 'Victoria', caption: false }, html = c => renderToStaticMarkup(createElement(Screen, { show: { ...show, caption: c }, onSkip: () => {} }));
    assert([html(false), html(true)].every(h => /<button[^>]*>[^<]*Saltar/.test(h) && !/disabled/.test(h)) && /P1/.test(text(html(true))) && /Victoria/.test(html(true)) && /Nico Arranz/.test(html(true)) && !/Nico Arranz/.test(html(false)) && /Escape/.test(src('src/components/WallPartyScreen.tsx')),
      'AV5: «Saltar» está desde el primer momento (y con Escape); el rótulo, con el puesto, el piloto y lo que se celebra', text(html(true)));
    // En la aplicación los pilotos llegan después que el circuito: si se leen al montar, el rótulo sale sin nombre y el equipo, de gris.
    assert(/roster: \(\) => rosterRef\.current/.test(canvas) && /o\.roster\(\)\.find/.test(layer) && /:has\(\[data-wall-party\]\) \[data-race-notice\]/.test(src('src/App.module.css')), 'AV5: el nombre y los colores se leen al celebrar, no al montar, y los avisos de carrera no tapan la celebración');
    // El coche sigue de largo.
    const { createCoast } = await load('/src/scene3d/wallLayer.ts');
    const track = new RaceSimulation('monza').activeTrack, sim = new RaceSimulation('monza'), one = sim.cars[0], { calculateCarWorldPosition, isCarVisible } = await load('/src/utils/carPosition.ts');
    // La imagen va un poco por detrás del motor: a veces el coche acaba cuando en pantalla aún le faltan unos metros.
    for (const at of [50.0003, 49.998]) {
    const coast = createCoast(track), line = { ...one, progress: at, trackT: at % 1, lateralOffset: 0.3, currentSpeedKmh: 310, speed: 310, isInPitLane: false }; Object.assign(line, calculateCarWorldPosition(line, track));
    coast.step([{ ...line, status: 'running' }], 1 / 30);
    let prev = null, jump = 0, meters = 0, seen = 0, minV = Infinity;
    for (let t = 0; t < 12; t += 1 / 30) { const [c] = coast.step([{ ...line, status: 'finished' }], 1 / 30); if (isCarVisible(c)) seen++; if (prev) { const d = Math.hypot(c.worldX - prev.worldX, c.worldY - prev.worldY); jump = Math.max(jump, d); meters += d; } minV = Math.min(minV, c.currentSpeedKmh); prev = c; }
    assert(seen >= 359 && meters > 450 && meters < 1000 && jump < 3.2 && minV > 60, 'AV5: tras la línea, tu coche sigue de largo y va soltando el acelerador, sin saltos y sin desaparecer', JSON.stringify({ at, seen, meters: Math.round(meters), jump: +jump.toFixed(2), minV: Math.round(minV) }));
    }
    // La ventana del podio espera, con un tope.
    const last = finish({ own: [20, 19], arrival: [[20, 1], [19, 2], ...Array.from({ length: 18 }, (_, i) => [i + 1, i + 3])], seconds: 60 });
    const early = last.log.filter(x => x.finished), held = early.filter(x => x.hold).length / 30;
    const app = src('src/App.tsx'), cap = Number((app.match(/setPartyHold\(false\), (\d+)\)/) ?? [])[1]);
    assert(early[0].hold && held > 6 && held < 9 && !early.at(-1).hold && /isFinished && podiumCars\.length >= 3 && !partyHold/.test(app) && cap >= 10000 && cap <= 20000,
      'AV5: si tu coche es el último en llegar, la ventana del podio espera a que acabe la celebración (o la saltes), con un tope de tiempo', JSON.stringify({ held, cap }));
  });

  await test('AV5.6: movimiento reducido, móvil, 2D, ×4 y ×8, y sin los personajes', async () => {
    if (!exists) return missing();
    const still = finish({ own: [1, 5], still: true }), stillCut = still.log.filter(x => x.cut);
    assert(still.levels.join() === 'victoria' && stillCut.length > 0 && stillCut.every(x => x.t >= 0), 'AV5: con «reducir movimiento», un solo corte a la foto fija, al cruzar', JSON.stringify([stillCut[0]?.t, stillCut.at(-1)?.t]));
    const { createWallCrew } = await load('/src/scene3d/wallLayer.ts');
    const track = new RaceSimulation('monza').activeTrack, [mechanic, engineer, driver, marshal] = await Promise.all(['mecanico', 'ingeniero', 'piloto', 'canoso'].map(n => loadGlb(`public/previa/${n}.glb`)));
    const crew = createWallCrew({ track, circuitId: 'monza', heightAt: () => 0, livery: { primary: '#c00000', secondary: '#ffffff' }, small: false, still: true, models: { mechanic, engineer, driver, marshal } });
    crew.setLevel('victoria');
    const shot = t => { crew.update({ t, clock: t + 20, car: { x: 0, y: 0, z: 0 }, duty: 'bandera', waving: true }); return JSON.stringify([crew.view(t, 1.6), ...crew.people.map(p => p.bone('R Hand').getWorldPosition(p.root.position.clone()).toArray().map(v => +v.toFixed(3)))]); };
    shot(0); const a = shot(1), b = shot(6);
    assert(a === b, 'AV5: en la foto fija nadie se mueve, tampoco la cámara ni la bandera');
    crew.dispose();
    const people = small => ['victoria', 'podio', 'objetivo'].map(l => { const c = W.partyCrew(l, small); return c.gaps * 2 + c.behind; });
    assert(people(false).join() === '24,18,12' && people(true).every((n, i) => n > 0 && n <= people(false)[i] / 2 + 1), 'AV5: victoria, 24 mecánicos; podio, 18; objetivo, 12; en el móvil, la mitad', JSON.stringify([people(false), people(true)]));
    const fast = [4, 8].map(speed => finish({ own: [1, 5], speed })), flat = finish({ own: [1, 5], view3d: false }), twice = finish({ own: [1, 5], speed: 2 });
    assert([...fast, flat].every(r => r.cuts === 0 && r.log.every(x => !x.hold)) && fast.every(r => r.levels.join() === 'victoria') && twice.cuts === 1, 'AV5: a ×4 y ×8, o sin la escena 3D, sin corte de cámara y sin hacer esperar al podio; a ×1 y ×2, con él', JSON.stringify([fast.map(r => r.cuts), flat.cuts, twice.cuts]));
    const canvas = src('src/components/RaceCanvas.tsx');
    const load3d = canvas.slice(canvas.indexOf("import('../scene3d/RaceScene3D')"), canvas.indexOf('.finally(finish)'));
    assert(/wallLayer/.test(load3d), 'AV5: la capa del muro solo se monta con la escena 3D (con la vista 2D o sin WebGL, no)');
    const { fallbackCrew } = await load('/src/scene3d/wallLayer.ts');
    const { CREW_MODEL } = await load('/src/scene3d/pitCrew3d.ts');
    const boxes = await loadGlb(`public/${CREW_MODEL}`);
    const spare = fallbackCrew({ track, circuitId: 'monza', heightAt: () => 0, livery: { primary: '#c00000', secondary: '#ffffff' }, small: false, still: false, model: boxes });
    spare.setLevel('victoria'); spare.update({ t: 1, clock: 21, car: { x: 0, y: 0, z: 0 }, duty: 'bandera', waving: true });
    const mechanics = spare.people.filter(p => p.root.visible && p.role !== 'comisario').length, view = spare.view(1, 1.6);
    assert(mechanics === 24 && Number.isFinite(view.position.x) && /CREW_MODEL/.test(src('src/scene3d/wallLayer.ts')), 'AV5: si no llegan los personajes de la previa, celebran los mecánicos de los boxes, que ya están en el juego', String(mechanics));
    spare.dispose();
  });

  await test('AV5.7: el motor no cambia, créditos e instalación', async () => {
    const race = ['src/simulation/RaceSimulation.ts', 'src/simulation/RejoinModel.ts', 'src/simulation/TireModel.ts', 'src/simulation/Setup.ts', 'src/simulation/WeatherModel.ts', 'src/simulation/TrackTemperature.ts', 'src/simulation/WeatherForecast.ts',
      ...readdirSync('src/simulation/race').filter(f => f.endsWith('.ts')).sort().map(f => `src/simulation/race/${f}`)];
    const views = ['src/engine/RaceView.ts', 'src/engine/engineCore.ts', 'src/engine/engine.worker.ts', 'src/simulation/PowertrainModel.ts'];
    const sha = list => { const h = createHash('sha256'); for (const f of list) h.update(src(f)); return h.digest('hex'); };
    // [DC1, 01/01/2027] Huella nueva, con el visto bueno del usuario: la grúa retira el coche y el Safety Car se va con ella.
    // [DC5, 01/01/2027] Y otra, con el visto bueno del usuario («Sí, apruébalas»): los errores de pilotaje pasan a las curvas y se puede elegir cuántos hay (antes 2ce4e374…).
    assert(sha(race) === '8bfe53c6a704aebaccc6ed6eaf11adc7b0cc12179793a4e278f62ca8ca7371c6' && sha(views) === '0fb75e76182efd4bbf2afb5dbf4366ea7bc184cb9d33080c9257772c3dc7771d', 'AV5: el motor de carrera y sus vistas no cambian (las huellas de GP6 y AV1)');
    const people = ['mecanico', 'ingeniero', 'piloto', 'canoso'].map(n => JSON.stringify(glbJson(`public/previa/${n}.glb`).asset?.extras ?? {})), credits = src('public/models/ATTRIBUTION.md');
    const section = credits.slice(credits.indexOf('Personajes de la previa'));
    assert(people.every(x => /Rocketbox/.test(x) && /MIT/.test(x)) && credits.includes('Personajes de la previa') && /Rocketbox/.test(section) && /MIT/.test(section) && /muro/.test(section), 'AV5: los créditos llevan los personajes del muro (Microsoft Rocketbox, MIT), en sus archivos y en la lista de modelos');
    const offline = src('scripts/vite-offline.mjs'), budget = JSON.parse(readFileSync('docs/perf/presupuesto.json', 'utf8')), note = budget.offline?.notaAV5 ?? '';
    const figure = Number((note.match(/instalación medida es de ([\d.]+) KB/) || [])[1]?.replace(/\./g, ''));
    assert(/f\.startsWith\('previa\/'\)/.test(offline) && /muro/i.test(note) && figure > 11348 && budget.limits.modelsKB === 3686,
      'AV5: ningún modelo nuevo; la instalación, con la cifra medida con el muro (nota notaAV5)', JSON.stringify({ nota: note.slice(0, 120) })); // [22/12/2026, autorizado por el usuario («o mejor quitalo»)] la instalación ya no tiene límite
  });
}
