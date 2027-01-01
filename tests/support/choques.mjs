// [AV8] Lo que comparten los módulos de los choques (choques-av8, y -sitios, -trozos y -variedad): los circuitos pintados, los accidentes de
// toda la vuelta y una carrera de prueba sobre la capa de verdad.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';

export const src = f => (existsSync(f) ? readFileSync(f, 'utf8').replace(/\r\n/g, '\n') : '');
export const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(d => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name).replace(/\\/g, '/')]));
export const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
/** Un .glb sin sus imágenes: fuera del navegador no hay con qué abrirlas. */
function bareGlb(file) {
  const b = readFileSync(file), len = b.readUInt32LE(12), json = JSON.parse(b.slice(20, 20 + len).toString()), rest = b.slice(20 + len);
  delete json.images; delete json.textures; delete json.samplers;
  json.extensionsUsed = json.extensionsUsed?.filter(e => e !== 'EXT_texture_webp'); json.extensionsRequired = json.extensionsRequired?.filter(e => e !== 'EXT_texture_webp');
  json.materials = json.materials?.map(m => ({ name: m.name }));
  let out = Buffer.from(JSON.stringify(json)); while (out.length % 4) out = Buffer.concat([out, Buffer.from(' ')]);
  const head = Buffer.alloc(20); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + out.length + rest.length, 8); head.writeUInt32LE(out.length, 12); head.write('JSON', 16);
  const all = Buffer.concat([head, out, rest]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.length);
}
export const FILES = ['src/simulation/CrashRun.ts', 'src/scene3d/crashSite.ts', 'src/scene3d/crashPath.ts', 'src/scene3d/crashWays.ts', 'src/scene3d/crashDodge.ts', 'src/scene3d/crashDraw.ts', 'src/scene3d/crashLayer.ts', 'src/audio/crashSound.ts', 'src/settings/crashShots.ts'];
export const DT = 1 / 30, PACE = 2.2, LAPS = 50, HALF_L = 2.7, HALF_W = 0.98;
/** En cuántas partes van los módulos que recorren los 23 circuitos y no caben enteros en el límite del lanzador. */
export const GROUPS = 3;
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const inside = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i].y > y) !== (P[j].y > y) && x < (P[j].x - P[i].x) * (y - P[i].y) / (P[j].y - P[i].y) + P[i].x) c = !c; return c; };
export const crosses = (a, b, P) => P.some((p, i) => { const q = P[(i + 1) % P.length], d = (b.x - a.x) * (q.y - p.y) - (b.y - a.y) * (q.x - p.x); if (Math.abs(d) < 1e-12) return false; const u = ((p.x - a.x) * (q.y - p.y) - (p.y - a.y) * (q.x - p.x)) / d, v = ((p.x - a.x) * (b.y - a.y) - (p.y - a.y) * (b.x - a.x)) / d; return u >= 0 && u <= 1 && v >= 0 && v <= 1; });
export const edgeDist = (x, y, P) => Math.min(...P.map((a, i) => { const b = P[(i + 1) % P.length], dx = b.x - a.x, dy = b.y - a.y, u = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a.x - dx * u, y - a.y - dy * u); }));
export const hull = (x, y, a, l = HALF_L, w = HALF_W) => [[l, w], [l, -w], [-l, -w], [-l, w]].map(([u, v]) => ({ x: x + u * Math.cos(a) - v * Math.sin(a), y: y + u * Math.sin(a) + v * Math.cos(a) }));
/** Dos cajas giradas que se pisan (ejes de separación). */
export const overlap = (A, B) => [A, B].every(P => P.every((p, i) => { const q = P[(i + 1) % P.length], nx = p.y - q.y, ny = q.x - p.x, on = R => R.map(r => r.x * nx + r.y * ny), a = on(A), b = on(B); return Math.max(...a) > Math.min(...b) && Math.max(...b) > Math.min(...a); }));
/** Cuánto se mete una caja en otra (m): lo que habría que apartarla para que no se tocaran. Vale también con un muro fino que la parte sin dejar ninguna esquina dentro. */
export const sunk = (A, B) => { let least = Infinity; for (const P of [A, B]) for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], l = Math.hypot(q.x - p.x, q.y - p.y); if (l < 1e-6) continue; const nx = (p.y - q.y) / l, ny = (q.x - p.x) / l, on = R => R.map(r => r.x * nx + r.y * ny), a = on(A), b = on(B), d = Math.min(Math.max(...a) - Math.min(...b), Math.max(...b) - Math.min(...a)); if (d <= 0) return 0; least = Math.min(least, d); } return least; };


/** `bits`: cuántos trozos lleva cada accidente de `crashes()`; el recorrido del coche es el mismo con pocos. `group` (0 a `GROUPS` − 1): solo esa parte de los circuitos; sin él, los 23. */
export async function openCrashes({ server, assert, bits = 48, group = null }) {
  const load = path => server.ssrLoadModule(path);
  const exists = FILES.every(f => existsSync(f));
  const missing = () => assert(false, 'AV8: existen cuándo hay choque y su toma (CrashRun.ts), el sitio (crashSite.ts), el cálculo (crashPath.ts), el paso de los demás (crashDodge.ts), el dibujo (crashDraw.ts), la capa (crashLayer.ts), el sonido (crashSound.ts) y el ajuste (crashShots.ts)', FILES.filter(f => !existsSync(f)).join(', '));
  const { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts'), { calculateCarWorldPosition } = await load('/src/utils/carPosition.ts'), { OFFICIAL_CIRCUITS } = await load('/src/data/circuits.ts');
  const { raceStore } = await load('/src/state/raceStore.ts'), { mountWall } = await load('/src/scene3d/wallLayer.ts'), { reliefFor, carHeightAt } = await load('/src/scene3d/relief.ts'), { kitPlacementFor } = await load('/src/scene3d/kitPlacement.ts');
  const { default: WallPartyScreen } = await load('/src/components/WallPartyScreen.tsx'), { loadCarModel } = await load('/src/renderer/modelScene.ts'), { finish } = await load('/src/utils/breath.ts'), { worldPlan } = await load('/src/scene3d/world/plan.ts');
  const S = exists ? await load('/src/scene3d/crashSite.ts') : null, P = exists ? await load('/src/scene3d/crashPath.ts') : null, D = exists ? await load('/src/scene3d/crashDodge.ts') : null;
  const ids = Object.keys(OFFICIAL_CIRCUITS).filter((_, i) => group === null || i % GROUPS === group), worlds = new Map(), alarm = list => list.slice(0, 6).join(' · ') + (list.length > 6 ? ` · y ${list.length - 6} más` : '');
  const world = id => { if (!worlds.has(id)) { const sim = new RaceSimulation(id), track = sim.activeTrack, relief = reliefFor(id); worlds.set(id, { sim, track, half: (track.trackWidthMeters || 12) / 2, ground: (x, y) => relief?.groundHeight(x, y) ?? 0, painted: worldPlan(track, id, 'bajo') }); if (exists) worlds.get(id).sites = finish(S.crashSiteSteps(track, id, worlds.get(id).painted)); } return worlds.get(id); };

  // Los modelos, sin sus imágenes; lo demás que se pida por la red queda apuntado.
  const asked = [], realFetch = globalThis.fetch, realStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  globalThis.fetch = async req => { const url = String(req?.url ?? req), file = ['public/', 'public/previa/', 'public/models/'].map(d => d + url.split('/').pop()).find(f => existsSync(f)); asked.push(url); if (/\/sin-gente\//.test(url)) return new Promise(() => {}); if (!file) throw new Error(`sin red: ${url}`); const data = bareGlb(file); return { status: 200, ok: true, statusText: 'OK', headers: new Headers(), arrayBuffer: async () => data.slice(0) }; };

  let races = 0;
  /**
   * Una carrera sobre la capa de verdad (wallLayer, la que monta RaceCanvas) y una escena que solo apunta: 20 coches en fila cada
   * `gap` metros, a ritmo de carrera (2,2 veces el reloj). `events`: qué le pasa a cada coche (`id`: su puesto) y cuándo (s de reloj).
   */
  const race = async ({ notice = false, circuit = 'monza', at = 0.3, gap = 90, events = [], seconds = 12, speed = 1, tv = true, still = false, level = 'alto', audio = null, lap = 10, setting = null, luck = null, pitAt = null, skipAt = null, drop = null, shared = false, clearAt = 11, paused = null, water = 0, group = undefined, watch = null, own = false, busy = false, closeAt = null, againAt = null, drag = 1 } = {}) => {
    const { sim, track, painted } = world(circuit), L = track.lapLengthMeters, added = [], stage = new THREE.Group(), made = new Set(), freed = new Set(), cuts = [], shows = [], replays = [], links = [], insets = [], log = [], order = sim.cars.slice(0, 20);
    // Lo que la capa pone en la escena, y lo que libera de ello.
    const put = o => { added.push(o); stage.add(o); if (/^(choque|repeticion)-/.test(o.name)) o.traverse(m => { for (const x of [m.geometry, ...[m.material ?? []].flat().filter(() => !m.userData.shared)]) if (x) { made.add(x); x.addEventListener('dispose', () => freed.add(x)); } }); };
    const roster = order.map(c => ({ id: c.id, driver: c.driver, team: c.team })), scene = { level, renderer: { domElement: { width: 1600, height: 900 } }, addPreRace: put, warmUp: () => true, stands: () => [], painted: { solids: painted.solids, surfaceAt: (x, y) => painted.surfaceAt(x, y), group }, inset: f => insets.push(f), insetOff() {} };
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: k => (setting !== null && k === 'f1sim.toma-accidentes' ? setting : null), setItem() {} } });
    raceStore.setState({ slow: null });
    const layer = mountWall({ scene, track, circuitId: circuit, base: `http://prueba.test/sin-gente/${races++}/`, roster: () => roster, teamId: order[0].team.id, still, shadows: false, audio, link: () => ({ objective: null, onHold() {}, onCut: c => cuts.push(c), own: own ? order.slice(0, 2).map(c => c.id) : [], quiet: busy, onReplay: r => links.push(r) }), onShow: s => shows.push(s), onReplay: s => { if (s) s.canvas = { clientWidth: 384, clientHeight: 216 }; replays.push(s); } });
    const m0 = at * L, state = order.map((_, i) => ({ m: m0 - i * gap, v: 70, lat: (i % 3 - 1) * 0.35 })), named = n => added.find(o => o.name === n) ?? null;
    let time = 100, slowest = 0, halted = false;
    const frame = (run, dt) => {
      const live = paused?.(run) || halted ? 0 : dt, race = live * PACE * speed; time += race;
      const cars = order.map((c, i) => {
        const s = state[i], e = events.find(x => x.id === i + 1 && run >= x.at), out = e?.reason !== undefined, wide = e && !out && e.kind !== 'toque' && run < e.at + e.sec / PACE / speed;
        if (out) { s.v = Math.max(0, s.v - 12.5 * race); s.lat += (0.85 - s.lat) * Math.min(1, race * 2); }
        s.m += s.v * (wide ? 0.4 : 1) * race; const progress = lap + s.m / L, inPit = pitAt !== null && luck === i + 1 && run >= pitAt;
        const car = { ...c, progress, trackT: ((progress % 1) + 1) % 1, currentLap: lap, currentPosition: i + 1, currentSpeedKmh: s.v * (wide ? 0.4 : 1) * 3.6, status: out ? 'out' : 'running', dnfReason: out ? e.reason : undefined, isRetiredVisible: out, isInPitLane: false, lateralOffset: s.lat, targetLateralOffset: s.lat };
        return Object.assign(car, calculateCarWorldPosition(car, track), { isInPitLane: inPit });
      });
      const active = events.filter(e => run >= e.at && run < e.at + (e.sec ? e.sec / PACE / speed : clearAt) && !/FALLO|CAJA/.test(e.reason ?? ''));
      // `notice`: el aviso del último abandono sigue en la vista, como en el juego, hasta que alguien lo cierra.
      const told = notice ? events.findLast(e => e.reason && run >= e.at) : null;
      raceStore.setState({ slow: { dnf: told ? { id: `dnf_${order[told.id - 1].id}_100`, reason: told.reason } : null, t: time, lap, totalLaps: LAPS, light: 'racing', flag: active.length ? 'yellow' : 'green', sectorFlags: [active.length ? 'yellow' : 'green', 'green', 'green'], paused: live === 0, finished: false, speed, raceFormat: 'gp', notices: [], weather: { waterMm: water * 1.5 },
        luck: luck === null || !events.some(e => run >= e.at) ? null : { id: 'd20', luckyCarId: order[luck - 1].id }, cars: [], ...(shared || !active.length ? {} : { crashes: active.map(e => [events.indexOf(e) + 1, order[e.id - 1].id, e.kind ?? 'accidente', (((m0 - (e.id - 1) * gap) / L % 1) + 1) % 1, e.sec ?? 25]) }) } });
      const t0 = performance.now(), r = layer.frame({ cars, dt, raceTimeSec: time, aspect: 16 / 9, tv, safetyCar: null }), painted0 = insets.length; layer.after(); const ms = performance.now() - t0, inset = insets.length > painted0 ? insets.at(-1) : null, showing = replays.at(-1) ?? null;
      // Como la aplicación: la repetición de tu coche para la carrera hasta que la cierras.
      halted = Boolean(showing?.own); const noted = watch?.(r.wrecks?.get(order[2].id), () => added.find(o => o.name === 'choque-ala' && o.visible) ?? null); if (run > 0) slowest = Math.max(slowest, ms);
      layer.eye = r.view ?? { position: { x: cars[0].worldX, y: cars[0].worldY, z: 40 }, target: { x: cars[0].worldX + 1, y: cars[0].worldY, z: 0 }, fov: 50 };
      const mesh = named('choque-trozos'), M = new THREE.Matrix4(), pieces = []; if (mesh) for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, M); if (Math.hypot(...M.elements.slice(0, 3)) < 1e-4) continue; const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); M.decompose(p, q, s); pieces.push({ x: p.x, y: p.z, z: p.y, i }); }
      const wing = added.find(o => o.name === 'choque-ala' && o.visible) ?? null;
      return { run, time, noted, inset, replay: showing, k: showing?.run.k ?? null, hold: cuts.at(-1) ?? false, engine: cars, cars: r.cars, view: r.view, carId: r.carId, wrecks: r.wrecks, cut: cuts.at(-1) ?? false, show: shows.at(-1) ?? null, pieces, wing: wing && { x: wing.position.x, y: wing.position.z, z: wing.position.y } };
    };
    for (let i = 0; i < 400 && !(named('choque-trozos') && i > 12); i++) { frame(-1, 0); await wait(i < 12 ? 0 : 5); }
    for (let k = 0; k * DT < seconds; k++) { const run = k * DT; if (skipAt !== null && run >= skipAt) { layer.skip(); skipAt = null; } if (closeAt !== null && run >= closeAt) { layer.closeReplay(); closeAt = null; } if (againAt !== null && run >= againAt) { layer.againReplay(); againAt = null; } if (drop && run >= drop.at) { scene.level = drop.to; drop = null; } if (audio?.tick) audio.tick(DT); log.push(frame(run, log.at(-1)?.inset ? DT * drag : DT)); if (k % 6 === 0) await new Promise(resolve => setImmediate(resolve)); }
    const id = i => order[i - 1].id, of = (x, i) => x.cars.find(c => c.id === id(i)), motor = (x, i) => x.engine.find(c => c.id === id(i));
    const played = replays.filter(Boolean); return { log, added, stage, made, freed, cuts, shows, replays, played, links, insets, scene, layer, order, id, of, motor, named, slowest, shots: log.filter((x, i) => x.view && !log[i - 1]?.view).length, long: log.filter(x => x.view).length * DT };
  };
  /** Un coche de verdad en la escena, que es lo que se abolla y pierde el alerón: cada fotograma, las ruedas en su sitio y luego lo que diga el choque. */
  const shownCar = async () => {
    const { scene } = await loadCarModel('http://prueba.test/', 2025), root = scene.clone(true), holder = new THREE.Group(); holder.add(root); root.traverse(o => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(m => m.clone()) : o.material.clone(); });
    const hubs = ['FL', 'FR', 'RL', 'RR'].map(w => root.getObjectByName(`wheel_${w}`)).filter(Boolean), was = hubs.map(h => [h.position.clone(), h.quaternion.clone()]);
    return { root, holder, hubs, was, show: pose => { hubs.forEach((h, i) => h.quaternion.copy(was[i][1])); pose?.(holder, root, null); } };
  };
  const CRASH = { reason: '💥 ACCIDENTE CONTRA MURO' };

  /** Los accidentes de los 23 circuitos: doce puntos de la vuelta (y el puente de Suzuka), lejos de los cálculos del juego hasta que se piden. */
  let bank = null;
  const crashes = () => (bank ??= ids.flatMap(id => { const { track, sites } = world(id); return Array.from({ length: id === 'suzuka' ? 13 : 12 }, (_, k) => {
    const t = k === 12 ? 0.84 : (k + 0.37) / 12, side = k % 2 ? 0.4 : -0.4, car = calculateCarWorldPosition({ progress: t, lateralOffset: side, isInPitLane: false }, track), start = { x: car.worldX, y: car.worldY, angle: car.worldAngle, speed: 48 + (k * 7) % 34, t, seed: 1000 + k, reason: CRASH.reason, others: [] };
    return { id, t, start, plan: finish(P.planCrashSteps(start, sites, track, bits)) };
  }); }));

  const close = () => { globalThis.fetch = realFetch; if (realStorage) Object.defineProperty(globalThis, 'localStorage', realStorage); else delete globalThis.localStorage; };
  return { load, exists, missing, RaceSimulation, calculateCarWorldPosition, reliefFor, carHeightAt, kitPlacementFor, WallPartyScreen, loadCarModel, raceStore, mountWall, finish, S, P, D, ids, alarm, world, asked, race, shownCar, CRASH, crashes, close };
}
