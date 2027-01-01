// AV6 — Fuegos en más circuitos (Sprint 21). Contrato aprobado por el usuario el 22/12/2026 («Sí, empieza AV6»), con la
// maqueta docs/design/av6-fuegos/index.html y las siete decisiones recomendadas.
//  1. Dónde y cuándo: en los seis circuitos nocturnos y en ninguno de día, tampoco en el sprint; empiezan cuando cruza el
//     ganador, igual que su nombre en la esfera y la ovación, una vez por carrera; nada si la carrera se abre ya acabada o
//     se suspende lejos de la meta; la última de la temporada, con traca mayor.
//  2. Lejos de la gente: ninguna esfera sale a menos de 45 m de la pista ni de 60 m de una grada, revientan a 80 m de altura
//     o más y a menos de 700 m de la meta, y nada sale del muro ni del carril de boxes.
//  3. El espectáculo: el mismo guion cada vez, empieza con el color del equipo que gana (con las sanciones puestas), dura
//     menos de 90 s, nunca hay más lanzamientos que huecos de dibujo, el cielo no se queda vacío más de 2,5 s y la luz no da
//     más de tres destellos por segundo.
//  4. La toma: 5 s después de la celebración del muro, o al cruzar tu primer coche si no hay (o tras el ganador si no te
//     queda ninguno), una vez, siempre con una salva, solo a ×1 y ×2, con «Saltar»; en horizontal y en vertical se ven la
//     recta y el muro, siempre hay fuegos en el cielo y, desde el segundo 3, dos esferas o más; si tu coche llega más de 75 s
//     después del ganador no hay toma; la ventana del podio espera, con el tope de 15 s que ya tiene.
//  5. Con «reducir movimiento», una foto fija durante la toma y sin destellos; en móvil, menos esferas y mayores; con la
//     calidad baja, menos chispas y sin humo; en 2D o sin WebGL, ni fuegos ni espera.
//  6. El sonido se genera sin archivos, cada estallido llega con el retraso de su distancia (343 m/s) y más apagado cuanto más
//     lejos, sin saturar; calla en pausa, a ×4 y ×8; con el sonido apagado no se crea ningún AudioContext.
//  7. Una sola malla y una llamada de dibujo, en su propio trozo, paquete principal en 85 KB como mucho, los mismos modelos,
//     la instalación en el límite que apruebe el usuario y el motor de carrera sin cambios (sus huellas). [22/12/2026, autorizado por el usuario («o mejor quitalo»)] la instalación ya no tiene límite.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as THREE from 'three';

const src = f => (existsSync(f) ? readFileSync(f, 'utf8').replace(/\r\n/g, '\n') : '');
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(d => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name).replace(/\\/g, '/')]));
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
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
const NIGHTS = ['bahrain', 'jeddah', 'marina-bay', 'las-vegas', 'lusail', 'yas-marina'];
const DT = 1 / 30, LAPS = 50;
const luminance = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
/** Destellos en el peor segundo: subidas de luz de más del 10 % seguidas de una bajada (WCAG 2.3.1: tres como mucho). */
function flashesPerSecond(lum, rate) {
  let worst = 0;
  for (let i = 0; i + rate < lum.length; i++) {
    let n = 0, low = lum[i], high = lum[i], up = false;
    for (let k = 1; k <= rate; k++) { const x = lum[i + k]; if (up) { if (x > high) high = x; else if (high - x > 0.1) { up = false; low = x; } } else if (x < low) low = x; else if (x - low > 0.1) { up = true; high = x; n++; } }
    worst = Math.max(worst, n);
  }
  return worst;
}

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const files = ['src/simulation/FireworksRun.ts', 'src/scene3d/fireworkShow.ts', 'src/scene3d/fireworksLayer.ts', 'src/audio/fireworksSound.ts'];
  const exists = files.every(f => existsSync(f));
  const missing = () => assert(false, 'AV6: existen cuándo hay fuegos y su toma (FireworksRun.ts), el guion (fireworkShow.ts), la capa 3D (fireworksLayer.ts) y el sonido (fireworksSound.ts)', files.filter(f => !existsSync(f)).join(', '));
  const { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts'), { calculateCarWorldPosition } = await load('/src/utils/carPosition.ts');
  const { raceStore } = await load('/src/state/raceStore.ts'), { mountWall } = await load('/src/scene3d/wallLayer.ts'), { wallSite } = await load('/src/scene3d/pitWall.ts');
  const { carLivery } = await load('/src/data/liveries.ts'), { reliefFor } = await load('/src/scene3d/relief.ts'), { standsOf } = await load('/src/scene3d/ambience.ts');
  const { kitPlacementFor } = await load('/src/scene3d/kitPlacement.ts'), { CIRCUIT_KIT } = await load('/src/scene3d/circuitKit.ts'), { sceneryFor } = await load('/src/scene3d/scenery.ts');
  const F = exists ? await load('/src/scene3d/fireworkShow.ts') : null, Q = exists ? (await load('/src/scene3d/fireworksLayer.ts')).FIREWORKS_QUALITY : null;

  const worlds = new Map();
  /** Un circuito como lo monta la carrera: su pista, el muro, la altura del suelo, sus gradas y los sitios de lanzamiento. */
  const world = id => {
    if (!worlds.has(id)) {
      const sim = new RaceSimulation(id), track = sim.activeTrack, site = wallSite(track, id), relief = reliefFor(id), ground = (x, y) => relief?.groundHeight(x, y) ?? 0;
      const stands = NIGHTS.includes(id) ? standsOf(sceneryFor(track, id).items, kitPlacementFor(track, id)?.pieces ?? [], piece => CIRCUIT_KIT.find(k => k.id === piece)?.dims) : []; // solo hacen falta donde hay fuegos
      worlds.set(id, { sim, track, site, ground, stands, sites: F && NIGHTS.includes(id) ? F.fireworkSites(track, id, site, ground, stands) : null });
    }
    return worlds.get(id);
  };
  const TEAM = { primary: '#ff8000', secondary: '#47c7fc' };
  const showFor = (id, o = {}) => F.fireworkShow({ circuitId: id, sites: world(id).sites, team: TEAM, finale: false, small: false, shotAt: null, until: 0, ...o });

  // Los personajes del muro, sin sus imágenes; lo demás que se pida por la red queda apuntado.
  const asked = [], glbs = new Map(), realFetch = globalThis.fetch; let races = 0;
  globalThis.fetch = async req => {
    const url = String(req?.url ?? req), name = url.split('/').pop(), file = `public/previa/${name}`; asked.push(url);
    if (/\/sin-gente\//.test(url)) return new Promise(() => {});
    if (!existsSync(file)) throw new Error(`sin red: ${url}`);
    if (!glbs.has(name)) glbs.set(name, bareGlb(file));
    return { status: 200, ok: true, statusText: 'OK', headers: new Headers(), arrayBuffer: async () => glbs.get(name).slice(0) };
  };

  /**
   * Una llegada a la meta sobre la capa de verdad (wallLayer, la que monta la carrera) y una escena que solo apunta: 20 coches,
   * uno cada `gap` segundos de carrera, los dos del equipo «yo» en los puestos `own` y los de `out`, retirados. Devuelve lo
   * que pasa en cada fotograma. `party`: con los personajes del muro (si no, no hay celebración). `small`: en un móvil.
   */
  const race = async ({ circuit = 'bahrain', own = [1, 5], gap = 1.5, out = [], speed = 1, format = 'gp', arrival, objective = null, finale = false, still = false, level = 'alto', audio = null, party = false, small = false, seconds = 14, before = 1, skipAt = null, paused = null, opened = false, suspended = null, again = false, eye = null, drop = null } = {}) => {
    const { sim, track, stands } = world(circuit), L = track.lapLengthMeters, added = [], holds = [], cuts = [], shows = [];
    const team = sim.cars[0].team.id, mine = sim.cars.filter(c => c.team.id === team), rest = sim.cars.filter(c => c.team.id !== team).slice(0, 18);
    const order = Array.from({ length: 20 }, (_, i) => (own.includes(i + 1) ? mine[own.indexOf(i + 1)] : rest.shift()));
    const roster = order.map(c => ({ id: c.id, driver: c.driver, team: c.team })), places = arrival ?? order.map((_, i) => i + 1);
    const scene = { level, fireGlow: null, renderer: { domElement: { width: 1600, height: 900 } }, addPreRace: o => added.push(o), warmUp: () => true, stands: () => stands };
    const link = { objective, finale, onHold: h => holds.push(h), onCut: c => cuts.push(c) };
    raceStore.setState({ slow: null });
    if (small) globalThis.window = { matchMedia: query => ({ matches: query === '(max-width: 700px)' }) };
    const layer = mountWall({ scene, track, circuitId: circuit, base: `http://prueba.test/${party ? 'con' : 'sin'}-gente/${races++}/`, roster: () => roster, teamId: team, still, shadows: false, audio, link: () => link, onShow: s => shows.push(s) });
    if (small) delete globalThis.window;
    const mesh = () => added.find(o => o.name === 'fuegos') ?? null;
    for (let i = 0; i < 60 && NIGHTS.includes(circuit) && !mesh(); i++) await wait(25);
    const people = () => added.some(o => o.isGroup && o.children.length && o !== added[0]);
    if (party) for (let i = 0; i < 200 && !people(); i++) await wait(25);
    const at = order.map((_, i) => before * speed + i * gap), last = Math.max(...at.filter((_, i) => !out.includes(i + 1))), log = [];
    const frame = (t, run) => {
      const cars = order.map((c, i) => {
        const left = at[i] - t, gone = out.includes(i + 1), done = opened || (suspended !== null ? run >= suspended.at : left <= 0);
        const progress = gone ? LAPS - 0.4 : suspended ? LAPS - (suspended.near ? 0.004 : 0.4) - i * 0.0005 : LAPS - Math.max(0, left) * 80 / L + (done ? 0.0001 : 0);
        const car = { ...c, progress, trackT: ((progress % 1) + 1) % 1, currentLap: done ? LAPS : LAPS - 1, currentPosition: i + 1, currentSpeedKmh: gone || suspended ? 0 : 288, status: gone ? 'out' : done ? 'finished' : 'running', isInPitLane: false, lateralOffset: 0, targetLateralOffset: 0 };
        return Object.assign(car, calculateCarWorldPosition(car, track));
      });
      const quiet = paused ? paused(run) : false, over = opened || (suspended ? run >= suspended.at : t > last);
      raceStore.setState({ slow: { t, lap: LAPS, totalLaps: LAPS, light: 'racing', flag: 'green', paused: quiet, finished: over, speed, raceFormat: format, notices: [], arrival: order.map((c, i) => [c.id, places[i]]) } });
      const r = layer.frame({ cars, dt: DT, raceTimeSec: 5000 + t, aspect: 16 / 9 });
      layer.eye = r.view ?? eye ?? { position: { x: 1e5, y: 1e5, z: 50 }, target: { x: 1e5 + 1, y: 1e5, z: 50 }, fov: 50 };
      const m = mesh(), u = m?.material.uniforms, live = m?.visible ? u.uA.value.flatMap((a, i) => (a.w > -90 ? [{ age: a.w, color: u.uB.value[i].toArray().slice(0, 3), at: a.toArray().slice(0, 3) }] : [])) : [];
      return { run, sec: run - before, sky: Boolean(r.view) && r.carId === null, party: Boolean(r.view) && r.carId !== null, view: r.view, hold: holds.at(-1) ?? false, cut: cuts.at(-1) ?? false, over, live, glow: scene.fireGlow, show: shows.at(-1) ?? null };
    };
    for (let k = 0; k * DT < before + seconds; k++) {
      const real = k * DT; if (skipAt !== null && real - before >= skipAt) { layer.skip(); skipAt = null; }
      if (drop && real - before >= drop.at) { scene.level = drop.to; drop = null; }
      if (audio?.tick) audio.tick(DT); log.push(frame(real * speed, real)); if (k % 10 === 0) await new Promise(resolve => setImmediate(resolve)); // como en el navegador, las cargas avanzan entre fotogramas
    }
    if (again) { for (let k = 0; k * DT < 3; k++) log.push({ ...frame(-3000 + k * DT, 1000 + k * DT), second: true }); } // otra carrera: el reloj vuelve atrás
    const cross = i => (at[i - 1] - before * speed) / speed;
    layer.dispose();
    return { log, added, holds, cuts, shows, scene, order, cross, team: carLivery(mine[0].team), sky: log.filter(x => x.sky), lit: log.filter(x => x.live.length), last: last / speed - before };
  };
  /** Cuántas tomas del cielo ha habido y en qué segundo empieza y acaba la primera. */
  const shot = r => ({ times: r.log.filter((x, i) => x.sky && !r.log[i - 1]?.sky).length, from: r.sky[0]?.sec ?? null, long: r.sky.length * DT });

  await test('AV6.1: dónde y cuándo', async () => {
    if (!exists) return missing();
    const { NIGHT_RACES } = await load('/src/renderer/lighting.ts'), { OFFICIAL_CIRCUITS } = await load('/src/data/circuits.ts');
    assert([...NIGHT_RACES].sort().join() === [...NIGHTS].sort().join() && NIGHTS.every(id => world(id).sites), 'AV6: los seis circuitos nocturnos tienen sus sitios de lanzamiento');
    const nights = []; for (const id of NIGHTS) { const r = await race({ circuit: id, seconds: 2 }); nights.push([id, r.lit[0]?.sec, r.log.filter(x => x.sec < 0 && x.live.length).length]); }
    assert(nights.every(([, from, early]) => from >= 0 && from < 0.3 && early === 0), 'AV6: en los seis, los fuegos empiezan al cruzar el ganador y no antes', JSON.stringify(nights));
    const days = Object.keys(OFFICIAL_CIRCUITS).filter(id => !NIGHTS.includes(id)), lit = [];
    for (const id of days) { const r = await race({ circuit: id, seconds: 1.5 }); if (r.added.some(o => o.name === 'fuegos') || r.scene.fireGlow || r.sky.length || r.holds.includes(true)) lit.push(id); }
    assert(days.length === 17 && lit.length === 0, 'AV6: en los 17 de día, ni fuegos, ni toma, ni espera', lit.join());
    const sprint = await race({ format: 'sprint', seconds: 3 });
    assert(sprint.lit.length === 0 && sprint.sky.length === 0 && !sprint.holds.includes(true), 'AV6: en el sprint, tampoco');
    const opened = await race({ opened: true, seconds: 3 }), far = await race({ suspended: { at: 1, near: false }, seconds: 3 }), queue = await race({ suspended: { at: 1, near: true }, seconds: 3 });
    assert([opened, far, queue].every(r => r.lit.length === 0 && r.sky.length === 0 && !r.holds.at(-1)), 'AV6: nada si la carrera se abre ya acabada o se suspende (lejos de la meta, o parados en la cola de boxes)');
    const twice = await race({ own: [1, 2], seconds: 95, again: true }), after = twice.log.filter(x => !x.second), end = after.filter(x => x.live.length).at(-1).sec;
    assert(end < 90 && twice.log.filter(x => x.second && x.live.length).length === 0, 'AV6: una vez por carrera, y en la siguiente no quedan fuegos hasta que cruza su ganador', String(end));

    // El mismo momento para el nombre del ganador en la esfera (LU7) y la ovación del público (AV2), en todos los circuitos.
    const canvas = src('src/components/RaceCanvas.tsx');
    const from = canvas.indexOf('const finished = '), line = canvas.slice(from, canvas.indexOf('\n', from));
    assert(/frame\.cars\.some\(\w+ => \w+\.status === 'finished'\)/.test(line) && from < canvas.indexOf('frame.cars = wall.cars') && /fireworksSec/.test(canvas) && /team: playerTeamId/.test(canvas) && /finished, team: playerTeamId/.test(canvas),
      'AV6: la esfera y la ovación empiezan al cruzar el primer coche, no cuando acaba el último', line.trim());

    // La última de la temporada: siempre es una de estas seis y lleva la traca mayor, solo en una carrera que cuenta.
    const S = await load('/src/simulation/Season.ts'), C = await load('/src/simulation/Championship.ts'), { SEASON_YEARS, calendarFor } = await load('/src/data/calendar.ts');
    const result = { status: 'final', rows: [{ driverCode: 'ALO', driverName: 'Piloto de prueba', teamId: 'equipo', teamName: 'Equipo de prueba', position: 1, points: 25 }] };
    const season = S.emptySeason(), rounds = S.seasonRounds(season), lastOnes = SEASON_YEARS.map(y => calendarFor(y).at(-1).circuitId), done = n => S.seasonCalendar(season).slice(0, n).reduce((all, r) => C.addRace(all, `gp${r.round}`, r.circuitId, result), C.emptyChampionship());
    const finals = [0, rounds - 2, rounds - 1].map(n => S.isSeasonFinale(done(n), season));
    assert(lastOnes.every(id => NIGHTS.includes(id)) && rounds > 20 && finals.join() === 'false,false,true' && /finale: mode === 'career' && raceCounts && isSeasonFinale\(championship, season\)/.test(src('src/App.tsx')), 'AV6: la última ronda del calendario es la de la traca mayor', JSON.stringify({ lastOnes, finals }));
    const long = F.fireworkShow({ circuitId: 'yas-marina', sites: world('yas-marina').sites, team: TEAM, finale: true, small: false, shotAt: 7.8, until: 0 }), plain = showFor('yas-marina', { shotAt: 7.8 });
    const big = await race({ circuit: 'yas-marina', own: [1, 2], finale: true, seconds: 90 });
    assert(long.seconds > plain.seconds + 15 && long.launches.length > plain.launches.length * 1.3 && big.lit.at(-1).sec > plain.seconds + 15, 'AV6: con traca mayor dura más y lleva más lanzamientos', JSON.stringify([plain.seconds, long.seconds, big.lit.at(-1).sec].map(x => +x.toFixed(1))));
  });

  await test('AV6.2: lejos de la gente', async () => {
    if (!exists) return missing();
    const { getPitLaneGeometry } = await load('/src/utils/pitLaneGeometry.ts');
    const toLine = (p, line, closed) => { let best = Infinity; for (let i = 0; i + (closed ? 0 : 1) < line.length; i++) { const a = line[i], b = line[(i + 1) % line.length], dx = b.x - a.x, dy = b.y - a.y, k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1))); best = Math.min(best, Math.hypot(p.x - a.x - dx * k, p.y - a.y - dy * k)); } return best; };
    const toStand = (p, s) => { const c = Math.cos(s.heading), n = Math.sin(s.heading), dx = p.x - s.x, dy = p.y - s.y; return Math.hypot(Math.max(0, Math.abs(dx * c + dy * n) - s.length / 2), Math.max(0, Math.abs(dy * c - dx * n) - s.width / 2)); };
    const bad = []; let shells = 0, stands = 0;
    for (const id of NIGHTS) {
      const w = world(id), lane = getPitLaneGeometry(w.track).fastLane, wall = Array.from({ length: 14 }, (_, i) => w.site.at(-150 + i * 20)), finish = w.track.points[0], seen = new Set(); stands += w.stands.length;
      for (const o of [{}, { small: true }, { finale: true }, { shotAt: 30, until: 35 }]) for (const l of showFor(id, o).launches) {
        const shell = !l.plane, arms = shell ? [{ x: l.at.x - l.drift.x, y: l.at.y - l.drift.y, z: l.at.z - l.climb }] : Array.from({ length: l.arms }, (_, i) => ({ x: l.at.x + l.step.x * (i - (l.arms - 1) / 2), y: l.at.y + l.step.y * (i - (l.arms - 1) / 2), z: l.at.z }));
        for (const p of arms) {
          const key = `${shell}${Math.round(p.x)},${Math.round(p.y)}`; if (seen.has(key)) continue; seen.add(key);
          // Las esferas y los abanicos que salen del suelo, lejos de la gente; los cometas, de la azotea de los boxes o de un edificio.
          const low = shell || p.z - w.ground(p.x, p.y) < 8;
          if (low && toLine(p, w.track.points, true) - w.track.trackWidthMeters / 2 < 45) bad.push([id, l.kind, 'pista']);
          if (low && Math.min(...w.stands.map(s => toStand(p, s))) < 60) bad.push([id, l.kind, 'grada']);
          if (toLine(p, lane) < 10 || toLine(p, wall) < 10) bad.push([id, l.kind, 'muro o carril de boxes']);
        }
        if (shell) { shells++; if (l.at.z - w.ground(l.at.x, l.at.y) < 80) bad.push([id, l.kind, 'altura', l.at.z]); if (Math.hypot(l.at.x - finish.x, l.at.y - finish.y) > 700) bad.push([id, l.kind, 'lejos de la meta']); }
      }
    }
    assert(shells > 2000 && stands > 40 && bad.length === 0, 'AV6: ninguna esfera sale a menos de 45 m de la pista ni de 60 m de una grada; revientan a 80 m de altura o más y a menos de 700 m de la meta, y nada sale del muro ni del carril de boxes', JSON.stringify([...new Set(bad.map(b => JSON.stringify(b)))].slice(0, 6)));
  });

  await test('AV6.3: el espectáculo', async () => {
    if (!exists) return missing();
    // Lo que se ve en una carrera: mientras no se sabe si habrá toma, el guion sigue; al saberlo, se rehace con su salva.
    const PENDING = 84, SHOTS = [null, 0.8, 7.8, 20, 41, 46, 55, 63, 70, 74, 82.8], bad = [], room = []; let least = Infinity, most = 0;
    for (const small of [false, true]) room.push((await race({ small, seconds: 0.1, before: 0 })).added.find(o => o.name === 'fuegos').material.uniforms.uA.value.length);
    for (const id of NIGHTS) for (const small of [false, true]) for (const finale of id === 'yas-marina' ? [false, true] : [false]) for (const s0 of SHOTS) {
      const slots = room[Number(small)], before = showFor(id, { small, finale, until: PENDING }), then = s0 === null ? showFor(id, { small, finale }) : showFor(id, { small, finale, shotAt: s0, until: s0 + 5 });
      const at = t => (s0 !== null && t < s0 ? before : then), tag = [id, small ? 'móvil' : '', finale ? 'final' : '', s0], lum = []; let n = 0, gap = 0, hole = 0;
      for (let t = 0.2; t < then.seconds; t += 0.05) { const now = F.alive(at(t), t).length; n = Math.max(n, now); gap = now ? 0 : gap + 0.05; hole = Math.max(hole, gap); }
      for (let t = 0; t < then.seconds; t += 1 / 20) lum.push(luminance(F.skyLight(at(t), t)));
      const flashes = flashesPerSecond(lum, 20); least = Math.min(least, then.seconds); most = Math.max(most, then.seconds, before.seconds);
      if (then.seconds >= 90 || before.seconds >= 90) bad.push([...tag, 'dura', then.seconds, before.seconds]);
      if (n > slots) bad.push([...tag, 'a la vez', n, slots]);
      if (hole > 2.5) bad.push([...tag, 'cielo vacío', +hole.toFixed(1)]);
      if (flashes > 3) bad.push([...tag, 'destellos', flashes]);
    }
    assert(bad.length === 0 && least > 45, 'AV6: menos de 90 s, nunca más lanzamientos que huecos de dibujo, el cielo sin vacíos de más de 2,5 s y tres destellos por segundo como mucho, llegue cuando llegue la toma', JSON.stringify(bad.slice(0, 6)) + ` · dura de ${least.toFixed(0)} a ${most.toFixed(0)} s`);
    // Sin toma (a ×4, o saltada), el guion pasa de «puede haberla» a «no la hay» sin que nada del cielo cambie de golpe.
    const jumps = NIGHTS.flatMap(id => [2, 9, 30, 47, 60, 76].filter(c => JSON.stringify(F.alive(showFor(id, { until: PENDING }), c)) !== JSON.stringify(F.alive(showFor(id, { until: c + 1.5 }), c))).map(c => [id, c]));
    assert(jumps.length === 0, 'AV6: al saberse que no hay toma, los fuegos que ya están en el cielo siguen igual', JSON.stringify(jumps));
    const again = NIGHTS.filter(id => JSON.stringify(showFor(id, { shotAt: 7.8 })) !== JSON.stringify(showFor(id, { shotAt: 7.8 }))), kinds = NIGHTS.map(id => new Set(showFor(id).launches.map(l => l.color.join())).size);
    assert(again.length === 0 && kinds.every(n => n >= 4), 'AV6: el mismo guion cada vez, con los colores del equipo y los del circuito', kinds.join());

    // El color del equipo que gana: el primero que cruza, o el que hereda la victoria por una sanción.
    const near = (a, hex) => { const v = parseInt(hex.slice(1), 16), c = [v >> 16 & 255, v >> 8 & 255, v & 255], hue = ([r, g, b]) => { const m = Math.max(r, g, b), n = Math.min(r, g, b), d = m - n || 1; return ((m === r ? (g - b) / d + 6 : m === g ? (b - r) / d + 2 : (r - g) / d + 4) % 6) * 60; }, d = Math.abs(hue(a) - hue(c.map(x => (x / 255) ** 2.2))); return Math.min(d, 360 - d) < 25; };
    const won = await race({ circuit: 'jeddah', own: [1, 5], seconds: 1 }), lost = await race({ circuit: 'jeddah', own: [1, 5], arrival: [2, 1, 3, ...Array.from({ length: 17 }, (_, i) => i + 4)], seconds: 1 }), rival = carLivery(lost.order[1].team);
    assert(near(won.lit[0].live[0].color, won.team.primary) && near(lost.lit[0].live[0].color, rival.primary) && !near(lost.lit[0].live[0].color, won.team.primary), 'AV6: empiezan con el color del equipo que gana, con las sanciones ya puestas', JSON.stringify([won.lit[0].live[0].color, won.team.primary, lost.lit[0].live[0].color, rival.primary]));
  });

  await test('AV6.4: la toma, «Saltar» y el podio que espera', async () => {
    if (!exists) return missing();
    // Con victoria: la celebración del muro y, sin hueco, el cielo.
    const win = await race({ own: [1, 5], party: true, seconds: 20 }), s = shot(win), wall = win.log.filter(x => x.party);
    assert(wall.length > 200 && s.times === 1 && Math.abs(s.from - 7.8) < 0.1 && Math.abs(s.long - 5) < 0.1 && win.log.every((x, i) => !x.sky || win.log[i - 1].sky || win.log[i - 1].party), 'AV6: tras la celebración del muro, 5 s de cielo, una vez y sin hueco entre las dos', JSON.stringify(s));
    const names = win.log.filter(x => x.sky).map(x => x.show), first = win.order[0].driver;
    assert(names.every(n => n && n.caption && n.position === 1 && n.title === 'Victoria' && n.name === `${first.firstName} ${first.lastName}`) && win.log.at(-1).show === null, 'AV6: en la toma, el rótulo de quien ha ganado, y luego se quita', JSON.stringify(names[0]));
    // En el juego real la clasificación prevista llega con puestos vacíos (descalificados): si nadie está clasificado todavía, vale quien va primero.
    const nobody = await race({ own: [4, 9], arrival: Array(20).fill(null), seconds: 8 }), lead = nobody.order[0].driver, seen = nobody.log.filter(x => x.sky).map(x => x.show);
    assert(seen.length > 60 && seen.every(n => n?.name === `${lead.firstName} ${lead.lastName}` && n.team === nobody.order[0].team.name), 'AV6: sin nadie clasificado todavía, el rótulo lleva a quien ha llegado primero, nunca sale vacío', JSON.stringify([seen.length, seen[0]]));
    // Sin celebración: al cruzar tu primer coche; sin coches, tras el ganador; si solo celebra el segundo, después de su fiesta.
    const plain = await race({ own: [8, 15], seconds: 26 }), alone = await race({ own: [8, 15], out: [8, 15], seconds: 10 });
    const second = await race({ own: [6, 9], party: true, objective: { kind: 'puntuar-dos', text: '' }, seconds: 30 });
    assert(shot(plain).times === 1 && shot(plain).from >= plain.cross(8) && shot(plain).from < plain.cross(8) + 1.5 && Math.abs(shot(plain).long - 5) < 0.1, 'AV6: sin celebración, al cruzar tu primer coche', JSON.stringify([shot(plain), plain.cross(8)]));
    assert(shot(alone).times === 1 && shot(alone).from < 1.5, 'AV6: sin coches tuyos en pista, tras el ganador', JSON.stringify(shot(alone)));
    assert(shot(second).times === 1 && second.log.some(x => x.party) && Math.abs(shot(second).from - second.cross(9) - 7.8) < 0.1, 'AV6: si quien celebra es tu segundo coche, después de su celebración', JSON.stringify([shot(second), second.cross(9)]));
    const late = await race({ own: [18, 19], gap: 4.4, seconds: 88 }), lateOk = await race({ own: [18, 19], gap: 4.3, seconds: 84 });
    assert(late.cross(18) < 75 && lateOk.cross(18) < 75 && shot(late).times === 1 && shot(lateOk).times === 1, 'AV6: con tu coche a 74 s del ganador, todavía hay toma', JSON.stringify([late.cross(18), shot(late)]));
    const never = await race({ own: [18, 19], gap: 4.5, seconds: 88 });
    assert(never.cross(18) > 75 && never.sky.length === 0 && !never.log.at(-1).hold && !never.log.find(x => x.sec > 75.2).hold, 'AV6: a más de 75 s, ni toma ni espera', JSON.stringify([never.cross(18), shot(never)]));
    // La velocidad de la carrera.
    const speeds = {}; for (const speed of [2, 4, 8]) { const r = await race({ own: [4, 9], speed, seconds: 12 }); speeds[speed] = [shot(r).times, r.holds.includes(true), r.lit.length > 100]; }
    assert(JSON.stringify(speeds) === JSON.stringify({ 2: [1, true, true], 4: [0, false, true], 8: [0, false, true] }), 'AV6: a ×2 hay toma; a ×4 y ×8, fuegos sin toma y sin hacer esperar al podio', JSON.stringify(speeds));
    // «Saltar»: en la celebración se salta también el cielo; en la toma, se acaba en el acto.
    const inParty = await race({ own: [1, 5], party: true, seconds: 16, skipAt: 2 }), inShot = await race({ own: [4, 9], seconds: 12, skipAt: 6.5 });
    assert(inParty.log.some(x => x.party) && inParty.sky.length === 0 && !inParty.log.some(x => x.sec > 2.1 && (x.hold || x.view || x.show)), 'AV6: «Saltar» en la celebración se salta también la toma');
    assert(shot(inShot).times === 1 && Math.max(...inShot.sky.map(x => x.sec)) < 6.6 && !inShot.log.some(x => x.sec > 6.6 && (x.hold || x.view || x.show)) && inShot.lit.at(-1).sec > 11, 'AV6: «Saltar» en la toma la acaba; los fuegos siguen', JSON.stringify(shot(inShot)));
    // El podio: con tus coches los últimos, espera a que acabe todo y nunca más que su tope.
    const waits = []; for (const [own, party, arrival] of [[[20, 19], true, [...Array.from({ length: 18 }, (_, i) => i + 3), 2, 1]], [[20, 19], false, undefined], [[8, 15], false, undefined], [[1, 5], true, undefined]]) { const r = await race({ own, party, arrival, gap: 1, seconds: 40 }), over = r.log.filter(x => x.over); waits.push([over[0].hold, +(over.filter(x => x.hold).length * DT).toFixed(1), over.at(-1).hold, r.holds.filter((h, i) => h && !r.holds[i - 1]).length]); }
    const app = src('src/App.tsx'), cap = Number((app.match(/setPartyHold\(false\), (\d+)\)/) ?? [])[1]) / 1000;
    assert(waits[0][0] && waits[0][1] > 11 && waits[0][1] < 14 && waits[1][0] && waits[1][1] > 4 && waits[1][1] < 7 && !waits[2][0] && !waits[3][0] && waits.every(w => !w[2] && w[3] === 1 && w[1] < cap) && cap === 15, 'AV6: el podio espera a la celebración y a la toma, de una vez, y si ya han pasado no espera; tope de 15 s', JSON.stringify({ waits, cap }));
    // Los avisos que tapan la pantalla (el dado D20 y los abandonos) esperan a que acabe el corte; y la música del podio arranca entonces.
    assert(win.cuts.join() === 'true,false' && plain.cuts.join() === 'true,false' && /onCut: setPartyCut/.test(app) && /\{!partyCut && <DnfNotificationModal/.test(app) && /ownLuckEvent && activeLuckEvent && !partyCut && \(/.test(app), 'AV6: los avisos que tapan la pantalla esperan a que acabe el corte de cámara', JSON.stringify([win.cuts, plain.cuts]));
    const music = app.slice(app.indexOf('music.update({ scene: musicScene(')), deps = music.slice(music.indexOf('}, ['), music.indexOf(']);'));
    assert(/partyHold/.test(deps), 'AV6: al acabar la espera arranca también la música del podio', deps);

    // El suelo de la recta: la señal roja de la meta es del mapa 2D («¿qué se supone que es eso rojo en la meta?», 22/12/2026).
    const { buildGround } = await load('/src/scene3d/RaceScene3D.ts'), { getTrackLayers } = await load('/src/renderer/trackLayers.ts'), track = world('bahrain').track, start = track.points[0], red = new THREE.Color('#e10600'), stain = { mapa: getTrackLayers(track, 'bahrain').shapes.filter(s => s.color === '#e10600' && s.points.some(p => Math.hypot(p.x - start.x, p.y - start.y) < 20)).length, suelo: 0, pintado: 0 };
    buildGround(track, 'bahrain', [], [], false).traverse(o => { const c = o.geometry?.attributes.color, p = o.geometry?.attributes.position; for (let i = 0; i < (c?.count ?? 0); i++) if (Math.hypot(p.getX(i) - start.x, p.getZ(i) - start.y) < 20) { stain.pintado++; if (Math.hypot(c.getX(i) - red.r, c.getY(i) - red.g, c.getZ(i) - red.b) < 0.01) stain.suelo++; } });
    assert(stain.mapa === 1 && stain.pintado > 100 && stain.suelo === 0, 'AV6: la señal roja de la meta se queda en el mapa 2D; en el suelo de la recta no se pinta', JSON.stringify(stain));
    // Tus coches, ya a un kilómetro, no se marcan con su punto durante la toma: se veían a través de los boxes.
    const { planCars } = await load('/src/scene3d/carDots.ts'), dot = marks => planCars([{ id: 1, teamId: 'mclaren', color: '#ff8000', status: 'running', isRetiredVisible: false, distanceM: 1000 }], { fovDeg: 50, viewportHeightPx: 900, playerTeamId: 'mclaren', marks }, new Map())[0].dot;
    assert(dot(undefined) !== null && dot(false) === null && /marks: !frame\.tvShot/.test(src('src/scene3d/RaceScene3D.ts')) && /tvShot: Boolean\(cut\)/.test(src('src/components/RaceCanvas.tsx')), 'AV6: durante la toma no se pintan los puntos de los coches lejanos, que se verían a través de los edificios');

    // El encuadre, en pantalla ancha y en el móvil en vertical (a pantalla completa y con el marcador debajo).
    const out = [];
    for (const id of NIGHTS) for (const [name, aspect, small] of [['escritorio', 16 / 9, false], ['ventana', 4 / 3, false], ['móvil tumbado', 844 / 390, false], ['tableta', 768 / 1024, false], ['móvil', 390 / 844, true], ['móvil con barras', 390 / 664, true], ['móvil corto', 390 / 455, true]]) {
      const w = world(id), show = showFor(id, { small, shotAt: 7.8, until: 12.8 }), half = w.track.trackWidthMeters / 2, cam = new THREE.PerspectiveCamera(50, aspect, 0.3, 5000);
      const on = (x, y, z, edge = 1) => { const p = new THREE.Vector3(x, z, y).project(cam); return p.z < 1 && Math.abs(p.x) < edge && Math.abs(p.y) < edge; };
      const along = (u, v, h) => { const f = w.site.at(u); return on(f.x + f.nx * v, f.y + f.ny * v, w.ground(f.x, f.y) + h); };
      for (let t = 0; t < 5; t += 0.1) {
        const v = F.skyShot(w.site, w.track.trackWidthMeters, w.ground(w.site.x, w.site.y), t, aspect), now = 7.8 + t;
        cam.fov = v.fov; cam.position.set(v.position.x, v.position.z, v.position.y); cam.lookAt(v.target.x, v.target.z, v.target.y); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
        const wallSeen = [0, 15, 30].every(u => along(u, 0, 1.5)), road = [60, 100].every(u => along(u, w.site.toAxis, 0)), clear = v.fov < 90 && v.position.z - w.ground(v.position.x, v.position.y) > 2 && Math.abs((v.position.x - w.site.x) * w.site.nx + (v.position.y - w.site.y) * w.site.ny) > w.site.toAxis + half + 1;
        const live = F.alive(show, now).filter(l => now > l.t + 0.05 && now < l.t + l.life * 0.85), balls = live.filter(l => !l.plane && now > l.t + 0.15 && on(l.at.x, l.at.y, l.at.z, 0.98)).length, comets = live.filter(l => l.plane && on(l.at.x, l.at.y, l.at.z + l.size * 0.4)).length;
        if (!wallSeen || !road || !clear) out.push([id, name, t.toFixed(1), { wallSeen, road, clear }]); else if (balls + comets < 1 || (t >= 3 && balls < 2)) out.push([id, name, t.toFixed(1), { balls, comets }]);
      }
    }
    assert(out.length === 0, 'AV6: en la toma se ven la recta y el muro, siempre hay fuegos en el cielo y, desde el segundo 3, dos esferas o más, en los seis circuitos, en horizontal y en vertical', `${out.length} · ${JSON.stringify(out.slice(0, 6))}`);
  });

  await test('AV6.5: movimiento reducido, móvil, calidad baja y 2D', async () => {
    if (!exists) return missing();
    const still = await race({ own: [4, 9], still: true, seconds: 14 }), frozen = new Set(still.sky.slice(1).map(x => JSON.stringify([x.live, x.glow, x.view])));
    assert(shot(still).times === 1 && still.log.every(x => x.sky || (x.live.length === 0 && !x.glow)) && still.sky.every(x => x.live.length >= 6) && frozen.size === 1, 'AV6: con «reducir movimiento», una foto fija durante la toma y nada fuera de ella: ni se mueve ni cambia la luz', JSON.stringify([shot(still), frozen.size]));
    const compare = NIGHTS.map(id => { const all = [false, true].map(small => showFor(id, { small, shotAt: 7.8 }).launches.filter(l => !l.plane)); return [id, all[1].length / all[0].length, ...all.map(l => l.reduce((a, x) => a + x.size, 0) / l.length)]; });
    assert(compare.every(([, share, big, small]) => share > 0.4 && share < 0.85 && small > big * 1.15), 'AV6: en el móvil, menos esferas y mayores', JSON.stringify(compare));
    const { createFireworks } = await load('/src/scene3d/fireworksLayer.ts'), show = showFor('bahrain', { shotAt: 7.8 });
    const levels = ['alto', 'medio', 'bajo'].map(level => { const f = createFireworks(Q[level], 24); f.update(show, 11, { width: 1600, height: 900 }); const pos = f.mesh.geometry.attributes.position, smoke = Array.from({ length: pos.count }, (_, i) => pos.getX(i)).filter(x => x < 0).length; f.dispose(); return { sparks: Q[level].stars, vertices: pos.count, smoke }; });
    assert(levels[0].sparks > levels[1].sparks && levels[1].sparks > levels[2].sparks && levels[0].vertices > levels[1].vertices && levels[1].vertices > levels[2].vertices && levels[0].smoke > 0 && levels[1].smoke > 0 && levels[2].smoke === 0, 'AV6: con la calidad baja, menos chispas y sin humo', JSON.stringify(levels));
    const low = await race({ level: 'bajo', seconds: 1 }), high = await race({ level: 'alto', seconds: 1 }), count = r => r.added.find(o => o.name === 'fuegos').geometry.attributes.position.count;
    assert(count(low) < count(high), 'AV6: la capa usa el nivel de calidad que lleva la escena', JSON.stringify([count(low), count(high)]));
    // El programa de la tarjeta sale del material y sus constantes: con otros, la carrera se para mientras se compila (0,3 s).
    const dropped = await race({ level: 'alto', drop: { at: -0.5, to: 'bajo' }, seconds: 1 }), kept = dropped.added.filter(o => o.name === 'fuegos'), first = kept[0].material;
    assert(kept.every(o => o.material === first) && first.version === 0 && kept.at(-1).geometry.attributes.position.count === count(low) && dropped.lit.length > 0, 'AV6: si la calidad baja en plena carrera, los fuegos cambian de chispas sin pedir otro programa a la tarjeta gráfica', JSON.stringify([kept.length, new Set(kept.map(o => o.material)).size, first.version, kept.at(-1).geometry.attributes.position.count, count(low), dropped.lit.length]));
    // En 2D o sin WebGL no se monta la capa del muro (AV5.6), que es la única que trae los fuegos y la espera.
    const importers = walk('src').filter(f => /\.(ts|tsx)$/.test(f) && /import\('[^']*\/fireworksLayer'\)/.test(src(f)));
    assert(importers.join() === 'src/scene3d/wallLayer.ts', 'AV6: los fuegos los trae la capa del muro, que solo va con la escena 3D: en 2D o sin WebGL, ni fuegos ni espera', importers.join());
  });

  await test('AV6.6: el sonido', async () => {
    if (!exists) return missing();
    const A = await load('/src/audio/fireworksSound.ts');
    const waves = ['estallido', 'mortero', 'crepitar'].map(id => { const s = A.blastSamples(id, 24000, 1), peak = s.reduce((a, v) => Math.max(a, Math.abs(v)), 0), rms = Math.sqrt(s.reduce((a, v) => a + v * v, 0) / s.length); return { id, seconds: s.length / 24000, peak, rms, tail: Math.abs(s.at(-1)) }; });
    assert(waves.every(w => w.seconds > 1 && w.peak > 0.5 && w.peak <= 1 && w.rms > 0.01 && w.tail < 0.001), 'AV6: el estallido, el mortero y el crepitar se generan muestra a muestra, sin pasarse y acabando en silencio', JSON.stringify(waves.map(w => [w.id, +w.peak.toFixed(2), +w.rms.toFixed(3)])));
    // Una esfera a 343 m se oye un segundo después de verla; a 1.372 m, cuatro.
    const one = d => ({ seconds: 5, launches: [{ kind: 'crisantemo', t: 10, life: 2, at: { x: d, y: 0, z: 0 }, color: [1, 0, 0], tip: [1, 0, 0], size: 50, rise: 1, climb: 100, drift: { x: 0, y: 0 }, seed: 3 }] }), ear = { position: { x: 0, y: 0, z: 0 }, right: { x: 1, y: 0, z: 0 } };
    const [near, mid, far] = [171.5, 343, 1372].map(d => A.hear(one(d), 0, ear)[0]);
    assert(Math.abs(near.at - 10.5) < 1e-6 && Math.abs(mid.at - 11) < 1e-6 && Math.abs(far.at - 14) < 1e-6 && near.gain > mid.gain && mid.gain > far.gain && far.gain > 0 && near.lowpass > mid.lowpass && mid.lowpass > far.lowpass, 'AV6: cada estallido llega con el retraso de su distancia y, cuanto más lejos, más flojo y más apagado', JSON.stringify([near, mid, far].map(h => [h.at, +h.gain.toFixed(2), Math.round(h.lowpass)])));

    /** Un contexto de audio de mentira: apunta lo que se conecta y lo que suena. */
    const fake = () => {
      const param = v => ({ value: v, setValueAtTime(x) { this.value = x; }, setTargetAtTime(x) { this.value = x; }, linearRampToValueAtTime(x) { this.value = x; } }), sources = [];
      const node = (type, extra = {}) => ({ type, out: [], connect(t) { this.out.push(t); return t; }, disconnect() { this.out = []; }, ...extra });
      const ctx = { currentTime: 100, sampleRate: 48000, state: 'running', destination: node('salida'), createGain: () => node('volumen', { gain: param(1) }), createDelay: () => node('retardo', { delayTime: param(0) }), createStereoPanner: () => node('lado', { pan: param(0) }),
        createBiquadFilter: () => node('filtro', { frequency: param(350), Q: param(1) }), createDynamicsCompressor: () => node('limitador', { threshold: param(-24), knee: param(30), ratio: param(12), attack: param(0.003), release: param(0.25) }),
        createBuffer: (_, length, rate) => { const data = new Float32Array(length); return { length, sampleRate: rate, duration: length / rate, getChannelData: () => data }; },
        createBufferSource: () => { const n = node('fuente', { buffer: null, playbackRate: param(1), onended: null, start(at) { n.at = at; sources.push(n); }, stop() { n.stopped = true; } }); return n; } };
      const host = { ready: true, level: 1, calls: 0, soundContext() { host.calls++; return ctx; }, tick(dt) { ctx.currentTime += dt; } };
      return { ctx, host, sources };
    };
    /** Los nodos por los que pasa un sonido hasta la salida. */
    const chain = (n, seen = new Set()) => { for (const o of n.out) if (!seen.has(o)) { seen.add(o); chain(o, seen); } return seen; };
    const net = asked.length, on = fake(), loud = await race({ own: [4, 9], audio: on.host, seconds: 20 }), routes = on.sources.map(s => [...chain({ out: [s] })].map(n => n.type));
    assert(on.sources.length > 25 && on.sources.every(s => s.buffer?.duration > 1 && s.at >= on.ctx.currentTime - 22) && loud.lit.length > 0 && !asked.slice(net).some(u => /audio|\.(m4a|mp3|ogg|wav|webm)/.test(u)), 'AV6: con el sonido encendido suenan durante el espectáculo, sin pedir ningún archivo', String(on.sources.length));
    // Sin saturar: todo pasa por el limitador, y lo que le llega en la salva lo deja por debajo del máximo.
    const sound = fake(), player = A.createFireworksSound(sound.ctx, sound.ctx.destination), w = world('bahrain'), view = F.skyShot(w.site, w.track.trackWidthMeters, 0, 2.5, 16 / 9), show = showFor('bahrain', { shotAt: 7.8 });
    let gainOf = null; for (let t = 4; t < 16; t += DT) { sound.ctx.currentTime = 100 + t; player.frame(show, t, { position: view.position, right: { x: 1, y: 0, z: 0 } }, 1); }
    const rate = 12000, mix = new Float32Array(rate * 16), limit = [...chain(sound.sources[0])].find(n => n.type === 'limitador');
    for (const s of sound.sources) { const data = s.buffer.getChannelData(0), k = s.buffer.sampleRate / rate * s.playbackRate.value; gainOf = [...chain({ out: [s] })].filter(n => n.type === 'volumen'); const own = s.out[0].out[0].gain.value, master = gainOf.find(n => n.out.includes(limit)).gain.value; for (let i = 0; i * k < data.length; i++) { const j = Math.round((s.at - 104) * rate) + i; if (j >= 0 && j < mix.length) mix[j] += data[Math.floor(i * k)] * own * master; } }
    const peak = 20 * Math.log10(mix.reduce((a, v) => Math.max(a, Math.abs(v)), 0)), T = limit.threshold.value, R = limit.ratio.value, curve = x => (x > T ? T + (x - T) / R : x), outDb = curve(peak) - 0.6 * curve(0);
    assert(routes.every(r => r.includes('limitador')) && sound.sources.length > 20 && outDb < -1, 'AV6: en la salva, con todos los estallidos sumados, el limitador lo deja por debajo del máximo: no satura', `${sound.sources.length} golpes · entra ${peak.toFixed(1)} dB · sale ${outDb.toFixed(1)} dB`);
    // Desde la vista general (a unos 2,5 km) también llegan, siete segundos después, y los últimos cuando el cielo ya se ha apagado.
    const above = fake(), roof = { position: { x: w.site.x, y: w.site.y, z: 2500 }, target: { x: w.site.x + 1, y: w.site.y, z: 0 }, fov: 40 }, high = A.createFireworksSound(above.ctx, above.ctx.destination), first = Math.min(...show.launches.map(l => l.t));
    for (let t = 0; t < 30; t += DT) { above.ctx.currentTime = 100 + t; high.frame(show, t, { position: roof.position, right: { x: 1, y: 0, z: 0 } }, 1); }
    const heard = above.sources.map(s => s.at - 100), whole = fake(), end = await race({ own: [4, 9], audio: whole.host, seconds: 72, eye: roof }), dark = Math.max(...end.lit.map(x => x.sec)), late = whole.sources.filter(s => s.at - 101 > dark);
    assert(heard.length > 20 && Math.min(...heard) > first + 6.5 && dark < 65 && late.length > 5, 'AV6: desde la vista general también se oyen, con los segundos de retraso de esa distancia, hasta el último', JSON.stringify([heard.length, +Math.min(...heard).toFixed(1), +dark.toFixed(1), late.length]));
    // Cuándo calla.
    const quiet = {}; for (const [name, o, host] of [['×4', { speed: 4 }, {}], ['×8', { speed: 8 }, {}], ['apagado', {}, { ready: false, level: 0 }]]) { const a = fake(); Object.assign(a.host, host); await race({ own: [4, 9], audio: a.host, seconds: 10, ...o }); quiet[name] = [a.sources.length, a.host.calls]; }
    const cut = fake(), pausedRace = await race({ own: [4, 9], audio: cut.host, seconds: 12, paused: t => t > 7 && t < 9 }), at = cut.sources.map(s => s.at - 100), held = at.filter(t => t > 7.4 && t < 9), still = pausedRace.log.filter(x => x.run > 7.1 && x.run < 8.9);
    assert(quiet['×4'][0] === 0 && quiet['×8'][0] === 0 && held.length === 0 && at.some(t => t < 7) && at.some(t => t > 9.2) && cut.sources.some(s => s.stopped) && new Set(still.map(x => JSON.stringify(x.live))).size === 1, 'AV6: callan en pausa (y el cielo se para), a ×4 y ×8', JSON.stringify([quiet, held.length]));
    assert(quiet.apagado[0] === 0 && quiet.apagado[1] === 0, 'AV6: con el sonido apagado no se crea ningún AudioContext', JSON.stringify(quiet.apagado));
    const reduced = fake(); await race({ own: [4, 9], audio: reduced.host, still: true, seconds: 12 });
    assert(reduced.sources.length === 0, 'AV6: con «reducir movimiento», la foto fija no suena');
  });

  await test('AV6.7: una malla, su propio trozo, tamaños y motor', async () => {
    if (!exists) return missing();
    const r = await race({ seconds: 3 }), meshes = r.added.filter(o => { let n = 0; o.traverse(x => { if (x.name === 'fuegos') n++; }); return n; });
    assert(meshes.length === 1 && meshes[0].isMesh && meshes[0].children.length === 0 && !Array.isArray(meshes[0].material) && meshes[0].geometry.groups.length === 0, 'AV6: todo el espectáculo es una sola malla con un material: una llamada de dibujo');
    const scene = src('src/scene3d/RaceScene3D.ts'), effects = src('src/scene3d/effects.ts');
    assert(!/placeFireworks|fireworkBursts/.test(scene) && !/firework/i.test(effects), 'AV6: los fuegos antiguos de Abu Dabi ya no están');
    const sources = walk('src').filter(f => /\.(ts|tsx)$/.test(f)), importers = mod => sources.filter(f => src(f).split('\n').some(line => new RegExp(`^(import|export)\\s+[^;]*from\\s+['"][^'"]*/${mod}['"]`).test(line) && !/^import\s+type\b/.test(line)));
    const own = ['src/scene3d/fireworksLayer.ts'], leaks = [['fireworksLayer', []], ['fireworksSound', []], ['fireworkShow', [...own, 'src/audio/fireworksSound.ts']], ['FireworksRun', [...own, 'src/scene3d/fireworkShow.ts']]].flatMap(([mod, ok]) => importers(mod).filter(f => !ok.includes(f)).map(f => `${f} → ${mod}`));
    const budget = JSON.parse(readFileSync('docs/perf/presupuesto.json', 'utf8'));
    assert(leaks.length === 0 && budget.limits.mainBundleKB === 85, 'AV6: los fuegos y su sonido van en sus propios trozos y el paquete principal sigue en 85 KB (PF8.2 lo mide compilando)', leaks.join(', '));
    const race0 = ['src/simulation/RaceSimulation.ts', 'src/simulation/RejoinModel.ts', 'src/simulation/TireModel.ts', 'src/simulation/Setup.ts', 'src/simulation/WeatherModel.ts', 'src/simulation/TrackTemperature.ts', 'src/simulation/WeatherForecast.ts',
      ...readdirSync('src/simulation/race').filter(f => f.endsWith('.ts')).sort().map(f => `src/simulation/race/${f}`)];
    const views = ['src/engine/RaceView.ts', 'src/engine/engineCore.ts', 'src/engine/engine.worker.ts', 'src/simulation/PowertrainModel.ts'];
    const sha = list => { const h = createHash('sha256'); for (const f of list) h.update(src(f)); return h.digest('hex'); };
    // [DC1, 01/01/2027] Huella nueva, con el visto bueno del usuario: la grúa retira el coche y el Safety Car se va con ella.
    // [DC5, 01/01/2027] Y otra, con el visto bueno del usuario («Sí, apruébalas»): los errores de pilotaje pasan a las curvas y se puede elegir cuántos hay (antes 2ce4e374…).
    assert(sha(race0) === '8bfe53c6a704aebaccc6ed6eaf11adc7b0cc12179793a4e278f62ca8ca7371c6' && sha(views) === '0fb75e76182efd4bbf2afb5dbf4366ea7bc184cb9d33080c9257772c3dc7771d', 'AV6: el motor de carrera y sus vistas no cambian (las huellas de GP6 y AV1)');
    assert(budget.limits.modelsKB === 3686 && !('offlineCoreKB' in budget.limits), 'AV6: ningún modelo nuevo; la instalación ya no tiene límite (decisión del usuario del 22/12/2026) y OF1.3 la mide', JSON.stringify(budget.limits));
  });

  globalThis.fetch = realFetch;
}
