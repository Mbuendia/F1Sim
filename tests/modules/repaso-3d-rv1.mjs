// RV1 — Repaso del 3D, primera tanda. Contrato aprobado por el usuario el 23/12/2026 («Aplica los arreglos»), después de ver
// docs/revision-3d/primera-tanda.html; sale de la revisión docs/revision-3d/revision-3d.html.
//  1. Sombra: el coche que se ve completo da sombra, con su modelo ligero y sin que ese modelo se vea, en calidad alta y
//     media; también en lo alto de los circuitos con cuestas, la vuelta entera.
//  2. Morro: de un fotograma al siguiente ningún coche gira más de 5° aparte de lo que gira la pista, un coche parado no
//     gira, y en 30 m apunta adonde dice el motor, que no cambia.
//  3. Público: en cada modelo de grada, el 95 % o más de la gente está en un escalón y nadie flota; también en los circuitos
//     con cuestas (añadido al aplicarlo: la primera versión solo lo miraba en llano); el estadio de México, con 5.000 personas
//     o más y sin árboles dentro.
//  4. Suelo: en su módulo, repaso-3d-suelo-rv1.
//  5. Torres de luz: ninguna dentro de la zona de trabajo de los boxes, en las tres calidades; al otro lado de la
//     recta siguen (lo comprueba LU6).
//  6. Previa: la cámara nunca está dentro del pórtico ni a menos de 1 m, en los 23 circuitos y salgas donde salgas.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { graphicsCard } from '../support/webgl.mjs';

const NIGHTS = ['bahrain', 'jeddah', 'marina-bay', 'las-vegas', 'lusail', 'yas-marina'];
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), DEG = 180 / Math.PI;

/** Un .glb sin sus imágenes: fuera del navegador no hay con qué abrirlas. */
function bareGlb(file) {
  const b = readFileSync(file), len = b.readUInt32LE(12), json = JSON.parse(b.slice(20, 20 + len).toString()), rest = b.slice(20 + len);
  delete json.images; delete json.textures; delete json.samplers;
  for (const k of ['extensionsUsed', 'extensionsRequired']) json[k] = json[k]?.filter(e => e !== 'EXT_texture_webp');
  json.materials = json.materials?.map(m => ({ name: m.name }));
  let out = Buffer.from(JSON.stringify(json)); while (out.length % 4) out = Buffer.concat([out, Buffer.from(' ')]);
  const head = Buffer.alloc(20); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + out.length + rest.length, 8); head.writeUInt32LE(out.length, 12); head.write('JSON', 16);
  const all = Buffer.concat([head, out, rest]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.length);
}
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
/** Las mallas de un modelo, estirado a las medidas con las que se coloca (largo, fondo, alto) y apoyado en el suelo. */
async function modelMeshes(file, dims) {
  const { scene } = await new Promise((ok, no) => loader.parse(bareGlb(file), '', ok, no));
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene), size = box.getSize(new THREE.Vector3()), k = dims ? [dims[0] / size.x, dims[2] / size.y, dims[1] / size.z] : [1, 1, 1], root = new THREE.Group();
  root.add(scene); root.scale.set(...k); root.position.y = -box.min.y * k[1]; root.updateMatrixWorld(true);
  const meshes = []; root.traverse(o => { if (o.isMesh) { for (const m of [o.material].flat()) m.side = THREE.DoubleSide; meshes.push(o); } });
  return meshes;
}
/** Alturas de lo que mira hacia arriba en un punto del modelo, de arriba abajo. */
function topsAt(meshes, x, z) {
  const ray = new THREE.Raycaster(new THREE.Vector3(x, 200, z), new THREE.Vector3(0, -1, 0)), n = new THREE.Vector3();
  return ray.intersectObjects(meshes, false).filter(h => n.copy(h.face.normal).transformDirection(h.object.matrixWorld).y > 0.7).map(h => h.point.y);
}

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts'), { OFFICIAL_CIRCUITS } = await load('/src/data/circuits.ts'), { calculateCarWorldPosition } = await load('/src/utils/carPosition.ts');
  const { RaceScene3D } = await load('/src/scene3d/RaceScene3D.ts'), { QUALITY_PROFILES } = await load('/src/settings/quality.ts'), { reliefFor } = await load('/src/scene3d/relief.ts');
  const { kitPlacementFor, drawnScenery } = await load('/src/scene3d/kitPlacement.ts'), { CIRCUIT_KIT } = await load('/src/scene3d/circuitKit.ts'), scenery = await load('/src/scene3d/scenery.ts');
  const { sunAt } = await load('/src/renderer/lighting.ts'), { getPitLaneGeometry } = await load('/src/utils/pitLaneGeometry.ts');
  const ids = Object.keys(OFFICIAL_CIRCUITS);
  // Colocar el kit de un circuito lleva un par de segundos: cada uno, una sola vez para todas las pruebas.
  const kits = new Map(), kitOf = (id, quality = 'alto') => { const k = `${id} ${quality}`; return kits.get(k) ?? kits.set(k, id === 'monaco' ? null : kitPlacementFor(trackOf(id), id, { quality })).get(k); };
  const sims = new Map(), simOf = id => sims.get(id) ?? sims.set(id, new RaceSimulation(id)).get(id), trackOf = id => simOf(id).activeTrack;
  assert(ids.length === 23, 'RV1: se comprueban los 23 circuitos', String(ids.length));

  await test('RV1.1: la sombra de los coches', async () => {
    const sun = sunAt({ circuitId: 'barcelona', raceTimeSec: 1200, cloudCover: 0.1 }), car = simOf('barcelona').cars[0], mate = simOf('barcelona').cars.find(c => c !== car && c.team.id === car.team.id), seen = {};
    const model = geometry => { const root = new THREE.Group(); root.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial()), new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false }))); return { scene: root }; };
    for (const level of ['alto', 'medio', 'bajo']) {
      const card = graphicsCard({ compileFrames: 0 }).install(), scene = RaceScene3D.create(true);
      scene.setQuality(QUALITY_PROFILES[level]);
      scene.carModel = model(new THREE.SphereGeometry(1, 16, 12)); scene.lodModel = model(new THREE.BoxGeometry(5, 1, 2));
      const view = { position: { x: car.worldX - 8, y: car.worldY - 6, z: 3 }, target: { x: car.worldX, y: car.worldY, z: 0.5 }, fov: 45 };
      for (let i = 0; i < 3; i++) { card.nextFrame(); scene.render({ cars: [car], safetyCar: null, view, sun, shadowRadius: 80, raceTimeSec: i / 60, focusCarId: car.id }, 1280, 720, 1); }
      const slot = scene.cars.get(car.id), size = QUALITY_PROFILES[level].shadowMapSize, inShadow = card.frame.draws.filter(d => d.key.startsWith(`lienzo ${size}×${size} `)).map(d => d.key.split(' ').at(-1));
      const lit = new THREE.Layers(), shown = []; slot.lod?.traverse(o => { if (o.isMesh && slot.lod.visible) for (const m of [o.material].flat()) shown.push(!o.layers.test(lit) || (m.colorWrite === false && m.depthWrite === false)); });
      seen[level] = { completo: Boolean(slot.full?.visible), sombra: size > 0 && inShadow.some(k => k.startsWith('36×')), invisible: shown.every(Boolean) };
      // El compañero de equipo, a 100 m del coche seguido (más cerca llevaría el completo), y luego el primero, que ya no es el seguido, también lejos: el ligero vuelve a verse como era.
      const away = { ...mate, worldX: car.worldX + 80, worldY: car.worldY + 60 }, drawn = id => { const root = scene.cars.get(id)?.lod; let ok = Boolean(root?.visible); root?.traverse(o => { if (o.isMesh) for (const m of [o.material].flat()) if (!o.layers.test(lit) || !m.colorWrite || m.depthWrite !== !m.transparent) ok = false; }); return ok; };
      const paint = (cars, focusCarId) => { for (let i = 0; i < 3; i++) { card.nextFrame(); scene.render({ cars, safetyCar: null, view, sun, shadowRadius: 80, raceTimeSec: 1 + i / 60, focusCarId }, 1280, 720, 1); } };
      paint([car, away], car.id); seen[level].companero = drawn(mate.id); paint([{ ...car, worldX: car.worldX + 80, worldY: car.worldY + 60 }], null); seen[level].vuelve = drawn(car.id);
    }
    assert(['alto', 'medio'].every(l => seen[l].completo && seen[l].sombra), 'RV1: en calidad alta y media, el coche que se ve completo da sombra con su modelo ligero (lo que se dibuja de verdad en el mapa de sombras)', JSON.stringify(seen));
    assert(['alto', 'medio'].every(l => seen[l].invisible), 'RV1: el modelo ligero que solo da sombra no se ve encima del completo');
    assert(['alto', 'medio', 'bajo'].every(l => seen[l].companero && seen[l].vuelve), 'RV1: de lejos el modelo ligero se ve entero: el del compañero a la vez, y el del propio coche al alejarse', JSON.stringify(seen));
    const out = {};
    for (const id of ids.filter(i => reliefFor(i))) {
      const track = trackOf(id), card = graphicsCard({ compileFrames: 0 }).install(), scene = RaceScene3D.create(true); scene.setQuality(QUALITY_PROFILES.medio);
      scene.track = track; scene.circuitId = id; let bad = 0; const N = 60, p = new THREE.Vector3();
      for (let k = 0; k < N; k++) {
        const at = calculateCarWorldPosition({ progress: k / N, lateralOffset: 0, isInPitLane: false }, track), z = scene.carHeight({ trackT: k / N, worldX: at.worldX, worldY: at.worldY });
        card.nextFrame(); scene.render({ cars: [], safetyCar: null, view: { position: { x: at.worldX - 9, y: at.worldY, z: z + 3 }, target: { x: at.worldX, y: at.worldY, z: z + 0.6 }, fov: 50 }, sun, shadowRadius: 80, raceTimeSec: k }, 320, 180, 1);
        scene.sunLight.updateMatrixWorld(); scene.sunLight.target.updateMatrixWorld(); scene.sunLight.shadow.updateMatrices(scene.sunLight);
        p.set(at.worldX, z + 0.5, at.worldY).project(scene.sunLight.shadow.camera); if (Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) > 0.9) bad++;
      }
      if (bad) out[id] = `${Math.round(100 * bad / N)} %`;
    }
    assert(Object.keys(out).length === 0, 'RV1: también hay sombras en lo alto: el coche queda dentro de la zona de sombras toda la vuelta en los circuitos con cuestas', JSON.stringify(out));
  });

  await test('RV1.2: el morro no da latigazos', async () => {
    const ease = await load('/src/scene3d/headingEase.ts').catch(() => null);
    const race = (id, painter) => {
      const sim = new RaceSimulation(id), track = sim.activeTrack; sim.totalLaps = 5; sim.setSeed(5); sim.setFixedStep(1 / 60); sim.lightState = 'racing';
      const prev = new Map(), r = { snap: 0, snaps: 0, stopped: 0, off: 0, n: 0 };
      for (let k = 0; k < 60 * 45; k++) {
        sim.update(1 / 60);
        for (const c of sim.cars) {
          if (c.status !== 'running') { prev.delete(c.id); continue; }
          const road = calculateCarWorldPosition({ progress: c.progress, lateralOffset: 0, isInPitLane: c.isInPitLane }, track).worldAngle, a = painter ? painter.angle(c, track) : c.worldAngle, p = prev.get(c.id);
          prev.set(c.id, { a, road, x: c.worldX, y: c.worldY, pit: c.isInPitLane }); if (!p || p.pit !== c.isInPitLane) continue;
          const extra = Math.abs(wrap(a - p.a) - wrap(road - p.road)) * DEG, moved = Math.hypot(c.worldX - p.x, c.worldY - p.y);
          r.snap = Math.max(r.snap, extra); if (extra > 5) r.snaps++; if (moved < 0.005) r.stopped = Math.max(r.stopped, Math.abs(wrap(a - p.a)) * DEG); r.off += Math.abs(wrap(a - c.worldAngle)) * DEG; r.n++;
        }
      }
      return { ...r, off: r.off / r.n };
    };
    const rows = Object.fromEntries(['barcelona', 'yas-marina'].map(id => [id, race(id, ease ? new ease.HeadingEase() : null)]));
    const text = JSON.stringify(Object.fromEntries(Object.entries(rows).map(([id, r]) => [id, { mayor: `${r.snap.toFixed(1)}°`, latigazos: r.snaps, parado: `${r.stopped.toFixed(1)}°`, diferencia: `${r.off.toFixed(2)}°` }])));
    assert(Object.values(rows).every(r => r.n > 40000 && r.snap <= 5), 'RV1: de un fotograma al siguiente, ningún coche gira más de 5° aparte de lo que gira la pista (Barcelona y Yas Marina, 20 coches)', text);
    assert(Object.values(rows).every(r => r.stopped <= 0.05), 'RV1: un coche parado no gira en el sitio', text);
    if (!ease) assert(false, 'RV1: existe el suavizado del rumbo (src/scene3d/headingEase.ts)');
    else {
      assert(Object.values(rows).every(r => r.off <= 1.5), 'RV1: el morro sigue apuntando adonde va el coche: de media, a 1,5° o menos de lo que dice el motor', text);
      const e = new ease.HeadingEase(), track = trackOf('barcelona'), at = k => ({ id: 1, ...calculateCarWorldPosition({ progress: 0.02 + k / track.lapLengthMeters, lateralOffset: 0, isInPitLane: false }, track), progress: 0.02 + k / track.lapLengthMeters, isInPitLane: false });
      e.angle(at(0), track); let last = 0; for (let k = 1; k <= 30; k++) { const c = at(k); last = wrap(e.angle({ ...c, worldAngle: c.worldAngle + 0.2 }, track) - c.worldAngle); }
      assert(Math.abs(last - 0.2) < 0.02, 'RV1: en 30 m el coche ya apunta del todo a su nuevo rumbo', `${(last * DEG).toFixed(1)}° de ${(0.2 * DEG).toFixed(1)}°`);
    }
    const canvas = (await server.transformRequest('/src/components/RaceCanvas.tsx', { ssr: true })).code, use = canvas.search(/\.angle\(/), cameras = canvas.search(/director\w*(\.current)?\??\.view\(/);
    assert(/HeadingEase/.test(canvas) && use > 0 && cameras > 0, 'RV1: la carrera pinta los coches y sus cámaras con el rumbo suavizado');
    const probe = createHash('sha1'), t = trackOf('yas-marina');
    for (let k = 0; k < 400; k++) { const p = calculateCarWorldPosition({ progress: k / 400, lateralOffset: ((k * 7) % 21 - 10) / 10, targetLateralOffset: ((k * 11) % 21 - 10) / 10, currentSpeedKmh: 60 + (k * 13) % 260, isInPitLane: false, status: 'running' }, t); probe.update(`${p.worldX.toFixed(4)},${p.worldY.toFixed(4)},${p.worldAngle.toFixed(5)};`); }
    const enginePrint = probe.digest('hex').slice(0, 12);
    assert(enginePrint === '626394de7b4f', 'RV1: el rumbo que calcula el motor no cambia (su huella)', enginePrint);
  });

  await test('RV1.3: gente en todas las gradas', async () => {
    const { itemTransform } = await load('/src/scene3d/instancing.ts'), dims = piece => CIRCUIT_KIT.find(p => p.id === piece)?.dims, samples = new Map(), bad = {};
    // La gente que pone la escena de verdad en unas gradas de un circuito; en llano o, con `hills`, con las cuestas del circuito.
    const crowd = (id, items, kit, hills = false) => { graphicsCard({ compileFrames: 0 }).install(); const scene = RaceScene3D.create(true); scene.addAmbience(trackOf(id), hills ? id : '', items, kit, 'alto'); return scene.crowdSeatList; };
    // Una grada de verdad por cada modelo que usan los circuitos (y otra si en alguno se dibuja con media vuelta), donde está puesta y girada como se dibuja.
    for (const id of ids) for (const it of scenery.sceneryFor(trackOf(id), id).items) if (it.kind === 'grandstand') {
      const { heading } = itemTransform(it, { x: 1, y: 1, z: 1 }, trackOf(id)), key = it.model + (Math.abs(wrap(heading - it.heading)) > 1 ? ' (media vuelta)' : '');
      if (!samples.has(key)) samples.set(key, { model: it.model, file: `public/models/scenery/${it.model}.glb`, at: { ...it, heading }, seats: () => crowd(id, [it], null) });
    }
    for (const id of [...NIGHTS, 'mexico-city']) for (const p of kitOf(id)?.pieces ?? []) if (/^grada_/.test(p.piece) && !samples.has(p.piece)) { const [length, width, height] = dims(p.piece); samples.set(p.piece, { model: p.piece, file: `public/${CIRCUIT_KIT.find(k => k.id === p.piece).file}`, at: { x: p.x, y: p.y, heading: p.heading, length, width, height }, seats: () => crowd(id, [], { pieces: [p], stadium: null }) }); }
    for (const [name, { file, at, seats }] of samples) {
      const meshes = await modelMeshes(file, [at.length, at.width, at.height]), c = Math.cos(at.heading), s = Math.sin(at.heading), all = seats(), some = all.filter((_, i) => i % Math.ceil(all.length / 200) === 0); let sat = 0, air = 0; const thirds = [0, 0, 0];
      // Nadie subido al muro de atrás: las dos últimas filas no dan un salto mucho mayor que las demás.
      const levels = [...new Set(all.map(p => Math.round(p.z * 10) / 10))].sort((a, b) => a - b), rises = levels.slice(1).map((h, i) => h - levels[i]), wall = rises.slice(-2).some(h => h > Math.max(1, 3 * [...rises].sort((a, b) => a - b)[rises.length >> 1]));
      for (const p of some) {
        const dx = p.x - at.x, dy = p.y - at.y, v = dy * c - dx * s, tops = topsAt(meshes, dx * c + dy * s, v); thirds[Math.min(2, Math.max(0, Math.floor((v / at.width + 0.5) * 3)))]++;
        if (!tops.some(t => p.z - t >= 0 && p.z - t <= 1.3)) air++; else if (!tops.some(t => t > p.z && t < p.z + 0.9)) sat++;
      }
      const n = Math.max(1, some.length); if (all.length < 20 || sat / n < 0.95 || air > 0 || wall || Math.min(...thirds) / n < 0.1) bad[name] = `${Math.round(100 * sat / n)} % bien, ${air} de ${n} en el aire${wall ? ', gente subida al muro de atrás' : ''}, tercios ${thirds.map(t => Math.round(100 * t / n)).join('/')}`;
    }
    assert(new Set([...samples.values()].map(m => m.model)).size === 18 && Object.keys(bad).length === 0, 'RV1: en los 18 modelos de grada, el 95 % o más de la gente está en un escalón y sin nada que la tape, nadie flota ni está subido al muro de atrás, y hay gente delante, en medio y detrás', `${samples.size} gradas; mal ${Object.keys(bad).length}: ${JSON.stringify(bad)}`);
    // Con cuestas, una grada va entera a la altura a la que se dibuja: su gente, tan por encima de ella como en llano.
    const lost = {}, { itemBaseHeight } = await load('/src/scene3d/relief.ts');
    for (const id of ids.filter(i => reliefFor(i))) {
      const pieces = (kitOf(id)?.pieces ?? []).filter(p => /^grada_/.test(p.piece)), items = drawnScenery(kitOf(id), scenery.sceneryFor(trackOf(id), id)).filter(i => i.kind === 'grandstand'), [flat, hill] = [false, true].map(hills => crowd(id, items, { pieces: pieces.map(p => (hills ? p : { ...p, z: 0 })), stadium: null }, hills));
      const stands = [...items.map(it => ({ ...it, base: itemBaseHeight(id, it, []) })), ...pieces.map(p => { const [length, width] = dims(p.piece); return { ...p, length, width, base: p.z ?? 0 }; })];
      const on = (p, s) => { const c = Math.cos(s.heading), k = Math.sin(s.heading), dx = p.x - s.x, dy = p.y - s.y; return Math.abs(dx * c + dy * k) <= s.length / 2 && Math.abs(dy * c - dx * k) <= s.width / 2; };
      const gaps = hill.map((p, i) => Math.min(...stands.filter(s => on(p, s)).map(s => Math.abs(p.z - flat[i].z - s.base)))), bad = gaps.filter(g => !(g <= 0.05)).length;
      if (bad || hill.length < 1000 || hill.length !== flat.length) lost[id] = `${bad} de ${hill.length}, hasta ${Math.max(...gaps).toFixed(1)} m`;
    }
    assert(Object.keys(lost).length === 0, 'RV1: en los seis circuitos con cuestas la gente va a la altura de su grada, no a la del suelo de cada punto (todas las gradas)', JSON.stringify(lost));
    const kit = kitOf('mexico-city'), drawn = drawnScenery(kit, scenery.sceneryFor(trackOf('mexico-city'), 'mexico-city')), inside = p => kit.stadium.sections.some(({ outline: poly }) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if ((poly[i].y > p.y) !== (poly[j].y > p.y) && p.x < (poly[j].x - poly[i].x) * (p.y - poly[i].y) / (poly[j].y - poly[i].y) + poly[i].x) c = !c; return c; });
    const people = crowd('mexico-city', drawn, kit).filter(inside).length, trees = [...kit.pieces.filter(p => /^arbol/.test(p.piece)), ...drawn.filter(i => i.kind === 'tree')].filter(inside).length;
    assert(people >= 5000, 'RV1: el estadio de México (Foro Sol) tiene 5.000 personas o más en sus gradas', String(people));
    assert(trees === 0, 'RV1: ningún árbol atraviesa las gradas del estadio', String(trees));
  });

  await test('RV1.5: las torres de luz, fuera de los boxes', () => {
    const inside = [];
    for (const id of NIGHTS) {
      const pit = getPitLaneGeometry(trackOf(id)), area = pit.serviceArea, segs = area.map((p, i) => [p, area[(i + 1) % area.length]]);
      const dist = q => { let c = false, d = Infinity; for (const [a, b] of segs) { if ((a.y > q.y) !== (b.y > q.y) && q.x < (b.x - a.x) * (q.y - a.y) / (b.y - a.y) + a.x) c = !c; const L = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1, u = Math.max(0, Math.min(1, ((q.x - a.x) * (b.x - a.x) + (q.y - a.y) * (b.y - a.y)) / L)); d = Math.min(d, Math.hypot(q.x - a.x - u * (b.x - a.x), q.y - a.y - u * (b.y - a.y))); } return c ? -d : d; };
      const lit = quality => kitOf(id, quality).pieces.filter(p => p.piece === 'poste_luz');
      for (const quality of ['bahrain', 'lusail'].includes(id) ? ['alto', 'medio', 'bajo'] : ['alto']) { const bad = lit(quality).filter(l => dist(l) < 0.5).length; if (bad) inside.push(`${id} ${quality}: ${bad}`); }
    }
    assert(inside.length === 0, 'RV1: ninguna torre de luz dentro de la zona de trabajo de los boxes ni a menos de medio metro (los seis circuitos de noche; Lusail y Baréin, en las tres calidades)', inside.join(', '));
  });

  await test('RV1.6: la cámara de la previa, fuera del pórtico', async () => {
    const { preRaceScript } = await load('/src/simulation/PreRace.ts'), GATE = 'public/models/scenery/start-gantry.glb', L = await load('/src/scene3d/preRaceLayout.ts'), bad = {}, tri = new THREE.Triangle(), near = new THREE.Vector3();
    const { GRID_SLOT_M, GRID_LATERAL_OFFSET } = await load('/src/utils/carPosition.ts'), scripts = ['gp', 'sprint'].map(k => preRaceScript(k));
    for (const id of ids) {
      const track = trackOf(id), gate = scenery.sceneryFor(track, id).items.find(i => i.id === 'portico-salida'); if (!gate) continue;
      const meshes = await modelMeshes(GATE, [gate.length, gate.width, gate.height]), faces = [];
      for (const m of meshes) { const pos = m.geometry.attributes.position, ix = m.geometry.index, v = i => new THREE.Vector3().fromBufferAttribute(pos, ix ? ix.getX(i) : i).applyMatrix4(m.matrixWorld); for (let i = 0; i < (ix ? ix.count : pos.count); i += 3) faces.push([v(i), v(i + 1), v(i + 2)]); }
      const relief = reliefFor(id), slots = simOf(id).cars.map((c, i) => { const p = calculateCarWorldPosition({ progress: 1 - (i + 1) * GRID_SLOT_M / track.lapLengthMeters, lateralOffset: i % 2 ? -GRID_LATERAL_OFFSET : GRID_LATERAL_OFFSET, isInPitLane: false }, track); return { carId: c.id, teamId: c.team.id, grid: i + 1, x: p.worldX, y: p.worldY, z: relief ? relief.groundHeight(p.worldX, p.worldY) : 0, heading: p.worldAngle, side: i % 2 ? -1 : 1, own: false }; });
      const g0 = relief ? relief.groundHeight(gate.x, gate.y) : 0, c = Math.cos(gate.heading), s = Math.sin(gate.heading);
      for (const own of [1, 10, 20]) for (const script of scripts) for (const side of [1, -1]) for (let t = 0; t < script.duration; t += 0.1) {
        const { position: q } = L.preRaceCamera(script, slots.map(x => ({ ...x, own: x.grid === own })), side, t), dx = q.x - gate.x, dy = q.y - gate.y, p = new THREE.Vector3(dx * c + dy * s, q.z - g0, -dx * s + dy * c); if (Math.hypot(p.x, p.z) > gate.length) continue;
        let d = Infinity, inside = false; for (const [a, b, e] of faces) { tri.set(a, b, e); d = Math.min(d, tri.closestPointToPoint(p, near).distanceTo(p)); if (new THREE.Ray(p, new THREE.Vector3(0.003, 1, 0.002).normalize()).intersectTriangle(a, b, e, false, near)) inside = !inside; }
        if (inside || d < 1) bad[id] = Math.min(bad[id] ?? 9, inside ? 0 : +d.toFixed(1));
      }
    }
    assert(Object.keys(bad).length === 0, 'RV1: en ningún plano de la previa la cámara está dentro del pórtico de salida ni a menos de 1 m, en los 23 circuitos y salgas primero, décimo o último', `${Object.keys(bad).length} circuitos: ${JSON.stringify(bad)}`);
  });
}
