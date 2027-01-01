// GP5 — Previa de la carrera en la parrilla (Sprint 20). Contrato aprobado por el usuario el 17/12/2026 («Sí, empieza»),
// con la maqueta docs/design/gp-maquetas/gp5-previa.html, sus indicaciones del 11/12/2026 y las cuatro decisiones
// recomendadas: la gente realista en un paquete aparte que se baja la primera vez y se guarda para jugar sin conexión;
// la entrevista con tu primer piloto y el comentarista que alterna, en texto y sin voz; sale en la carrera profesional y
// la libre, no en el multijugador; sin 3D, la cuenta atrás y los datos sobre el dibujo del circuito, unos 10 s.
// Cambios aprobados por el usuario el 17/12/2026 («Sí, apruébalos»), tras rehacer la previa con sus fotos y los estudios
// de personajes: la entrevista va según la clasificación (tu piloto si tu mejor coche sale entre los tres primeros; si
// no, tu ingeniero de pista), con rótulo de la tele; el canoso sustituye al calvo; cada archivo hasta 540 KB, 10.000
// triángulos y 1024 px, y el paquete hasta 4,4 MB; el micro lo lleva quien entrevista (no está entre las cosas de la
// parrilla); desde la pole, hasta 1.300 m a la curva 1 (México da 1.227 m).
//  1. Guion y cuenta atrás: 15, 5, 3 y 1 min y 15 s en unos 30 s (5 y 1 min y 15 s en unos 15 s en la sprint); cada paso
//     con su plano y su texto; «Saltar» siempre; carrera profesional y libre, no multijugador ni al reanudar; «No volver
//     a verla» en Ajustes la quita.
//  2. Datos de la parrilla: aire, pista y lluvia iguales que la salida de la carrera; metros hasta la curva 1 desde el
//     hueco de cada piloto (entre 100 y 1.300 m en los 23 circuitos, más lejos cuanto más atrás); lado limpio o sucio con
//     la regla del plan.
//  3. Parrilla viva: mecánicos, mantas y generador en cada coche que se ve; paraguas solo con sol fuerte o lluvia;
//     invitados y público solo donde pasa la cámara; a los 15 s no queda nadie en la parrilla salvo los pilotos, ya
//     sentados; tu piloto se sienta a los 3 min; la entrevista, según la clasificación y con rótulo.
//  4. Peso y archivos: personas, mono del piloto y máquinas en .glb aparte, que se bajan la primera vez y no cuentan en
//     la instalación, con límite de tamaño, triángulos y texturas, la atribución de Rocketbox (MIT) en el archivo y solo
//     nombres de parodia; sin el paquete, la previa sale sin invitados.
//  5. Nada más cambia: la huella del motor (la de NB1.3), la previa se carga aparte, se libera al acabar y el
//     rendimiento de la carrera no cambia.
//  6. Capturas de escritorio y móvil en docs/design/gp5-capturas/ y vecinos en el catálogo.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const text = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ');
const memory = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };

/** Lo que hay dentro de un .glb: JSON, triángulos, lado mayor de sus texturas y extras del archivo. */
async function glbInfo(file) {
  const b = readFileSync(file), len = b.readUInt32LE(12), json = JSON.parse(b.slice(20, 20 + len).toString());
  const bin = b.slice(20 + len + 8);
  let tris = 0;
  for (const mesh of json.meshes ?? []) for (const p of mesh.primitives) tris += (p.indices != null ? json.accessors[p.indices].count : json.accessors[p.attributes.POSITION].count) / 3;
  let texture = 0;
  const sharp = (await import('sharp')).default;
  for (const img of json.images ?? []) {
    if (img.bufferView == null) continue;
    const v = json.bufferViews[img.bufferView];
    const meta = await sharp(bin.slice(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength)).metadata().catch(() => null);
    texture = Math.max(texture, meta?.width ?? 0, meta?.height ?? 0);
  }
  return { json, tris: Math.round(tris), texture, kb: statSync(file).size / 1024, clips: (json.animations ?? []).map(a => a.name) };
}

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const exists = ['src/simulation/PreRace.ts', 'src/scene3d/preRaceLayout.ts', 'src/settings/preRace.ts'].every(existsSync);
  const P = exists ? await load('/src/simulation/PreRace.ts') : null;
  const L = exists ? await load('/src/scene3d/preRaceLayout.ts') : null;
  const S = exists ? await load('/src/settings/preRace.ts') : null;
  const missing = () => assert(false, 'GP5: existen src/simulation/PreRace.ts (guion y datos), src/scene3d/preRaceLayout.ts (parrilla viva y cámara) y src/settings/preRace.ts (ajuste)', 'faltan');
  const { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts');
  const { OFFICIAL_CIRCUITS } = await load('/src/data/circuits.ts');
  const circuits = Object.keys(OFFICIAL_CIRCUITS);

  /** Los huecos de la parrilla de una carrera recién creada, con el equipo del primero como el tuyo. */
  const slotsOf = sim => {
    const own = sim.cars.find(c => c.currentPosition === 7)?.team.id ?? sim.cars[0].team.id;
    return sim.cars.map(c => ({ carId: c.id, teamId: c.team.id, grid: c.currentPosition, own: c.team.id === own, x: c.worldX, y: c.worldY, z: 0, heading: c.worldAngle }));
  };

  await test('GP5.1: guion, cuenta atrás, «Saltar» y cuándo sale', async () => {
    if (!P) return missing();
    const gp = P.preRaceScript('gp'), sprint = P.preRaceScript('sprint'), flat = P.preRaceScript('gp', true);
    const ids = s => s.steps.map(x => x.id).join(',');
    assert(ids(gp) === '15min,5min,3min,1min,15s' && gp.duration >= 25 && gp.duration <= 35 && ids(sprint) === '5min,1min,15s' && sprint.duration >= 12 && sprint.duration <= 18,
      'GP5: cuenta atrás real (15, 5, 3 y 1 min y 15 s) en unos 30 s; la sprint, 5 y 1 min y 15 s en unos 15 s', JSON.stringify({ gp: [ids(gp), gp.duration], sprint: [ids(sprint), sprint.duration] }));
    const shots = new Set(gp.steps.map(s => s.shot));
    const last = gp.steps[gp.steps.length - 1];
    const ok = gp.steps.every(s => s.caption && s.label && s.end > s.start) && shots.size === gp.steps.length && last.urgent && /Despejad la parrilla/.test(last.banner ?? '') && /mantas y generadores/.test(last.caption);
    assert(ok, 'GP5: cada paso con su plano y su texto; a los 15 s, en rojo, «Fuera mantas y generadores» y «Despejad la parrilla»', JSON.stringify(gp.steps.map(s => [s.id, s.shot, s.caption])));
    const clock = t => P.formatClock(P.clockAt(gp, t).clockSec);
    assert(clock(0) === '15:00' && clock(gp.steps[1].start + 0.01) === '5:00' && clock(gp.duration) === '0:00' && P.clockAt(gp, gp.steps[1].start + 2.5).clockSec < 300,
      'GP5: el reloj corre desde la cifra de cada paso y llega a 0:00 al acabar', JSON.stringify([clock(0), clock(gp.steps[1].start + 0.01), clock(gp.duration)]));
    assert(flat.flat && flat.duration >= 8 && flat.duration <= 12 && ids(flat) === ids(gp), 'GP5: sin 3D, la misma cuenta atrás en unos 10 s', String(flat.duration));
    const shown = ['career', 'free', 'multiplayer'].map(mode => P.preRaceShown({ mode, resumed: false, hidden: false }));
    assert(shown.join() === 'true,true,false' && !P.preRaceShown({ mode: 'career', resumed: true, hidden: false }) && !P.preRaceShown({ mode: 'free', resumed: false, hidden: true }),
      'GP5: sale en la carrera profesional y la libre; no en el multijugador, ni al reanudar, ni con «No volver a verla»', shown.join());
    const store = memory();
    const first = S.readPreRaceOn(store); S.writePreRaceOn(store, false);
    const settings = src('src/components/SettingsScreen.tsx');
    assert(first && !S.readPreRaceOn(store) && /Previa de la carrera/.test(settings) && /No volver a verla/.test(settings.slice(settings.indexOf('Previa de la carrera'))),
      'GP5: en Ajustes, «Previa de la carrera»: antes de cada salida o «No volver a verla» (se recuerda)');
    // La pantalla: «En directo · Parrilla», los pasos, el reloj y «Saltar» desde el primer momento.
    const screenFile = 'src/components/PreRaceScreen.tsx';
    if (!existsSync(screenFile)) return assert(false, 'GP5: existe la pantalla de la previa (src/components/PreRaceScreen.tsx)', 'falta');
    const { default: PreRaceScreen } = await load('/src/components/PreRaceScreen.tsx');
    const { createPreRaceRun } = await load('/src/scene3d/preRaceRun.ts');
    const facts = { airC: 24, trackC: 41, rainPct: 10, turn1M: 540, cars: [{ code: 'ARR', name: 'Nico Arranz', grid: 6, side: 'sucio', turn1M: 540, color: '#00665e' }, { code: 'MOR', name: 'Leo Moreno', grid: 11, side: 'limpio', turn1M: 580, color: '#00665e' }] };
    const html = text(renderToStaticMarkup(createElement(PreRaceScreen, { run: createPreRaceRun(gp, 9, 1, false), facts, interview: P.interviewLines({ driverName: 'Nico Arranz', grid: 6, facts }), onDone: () => {} })));
    assert(/En directo/.test(html) && /Saltar/.test(html) && /15:00/.test(html) && ['15 min', '5 min', '3 min', '1 min', '15 s'].every(l => html.includes(l)),
      'GP5: la pantalla enseña «En directo · Parrilla», los pasos, el reloj y «Saltar» desde el primer momento', html.slice(0, 300));
    const app = src('src/App.tsx');
    assert(/lazy\(\(\) => import\('\.\/components\/PreRaceScreen'\)\)/.test(app) && /preRaceShown\(/.test(app) && /readPreRaceOn\(/.test(app),
      'GP5: el juego abre la previa (cargada aparte) tras el plan de carrera, solo cuando toca');
  });

  await test('GP5.2: datos de la parrilla iguales que la salida de la carrera', async () => {
    if (!P) return missing();
    const bad = [], far = [];
    let checked = 0;
    for (const id of circuits) {
      const sim = new RaceSimulation(id);
      const track = sim.activeTrack, lapM = track.lapLengthMeters;
      const turn1T = P.firstCornerT(track.corners);
      if (turn1T == null) { bad.push(`${id}: sin curva 1`); continue; }
      const cars = sim.cars.map(c => ({ code: c.driver.code, name: c.driver.lastName, grid: c.currentPosition, progress: c.progress, color: c.team.color, own: true }));
      const facts = P.gridFacts({ weather: sim.weather, rainChance: sim.getForecast().rain15, lapLengthM: lapM, turn1T, cars });
      const pole = facts.cars[0], back = facts.cars[facts.cars.length - 1];
      if (facts.airC !== Math.round(sim.weather.airTempCelsius) || facts.trackC !== Math.round(sim.weather.trackTempCelsius) || facts.rainPct !== Math.round(sim.getForecast().rain15 * 100)) bad.push(`${id}: clima`);
      if (!(pole.turn1M >= 100 && pole.turn1M <= 1300)) far.push(`${id}: ${pole.turn1M} m`);
      const rising = facts.cars.every((c, i) => i === 0 || c.turn1M > facts.cars[i - 1].turn1M);
      if (!rising || Math.abs((back.turn1M - pole.turn1M) - (back.grid - pole.grid) * 8) > 3) bad.push(`${id}: ${pole.turn1M}→${back.turn1M} m`);
      if (!facts.cars.every(c => c.side === (c.grid % 2 ? 'limpio' : 'sucio'))) bad.push(`${id}: lado`);
      checked++;
    }
    assert(checked === circuits.length && bad.length === 0, 'GP5: aire, pista y lluvia son los de la salida; los metros a la curva 1 crecen 8 m por puesto; lado limpio en los impares, como el plan', bad.slice(0, 5).join(' · ') || `${checked} circuitos`);
    assert(far.length === 0, 'GP5: desde la pole hay entre 100 y 1.300 m hasta la curva 1 en todos los circuitos', far.join(' · '));
  });

  await test('GP5.3: parrilla viva, solo donde pasa la cámara, y despejada a los 15 s', async () => {
    if (!L) return missing();
    const sim = new RaceSimulation('barcelona'), slots = slotsOf(sim);
    const gp = P.preRaceScript('gp');
    const lane = sim.activeTrack.pitLanePoints ?? [];
    const layout = L.preRaceLayout({ script: gp, slots, pitSide: 1, pitLane: lane, umbrellas: true, commentator: P.commentatorFor(9), seed: 3 });
    const inView = new Set(layout.inView);
    const of = (kind, id) => layout.props.filter(p => p.kind === kind && p.carId === id).length;
    const crew = id => layout.actors.filter(a => a.kind === 'mecanico' && a.carId === id).length;
    const short = [...inView].filter(id => crew(id) < 3 || of('manta', id) !== 4 || of('generador', id) !== 1 || of('paraguas', id) !== 1);
    assert(inView.size >= 6 && inView.size < slots.length && short.length === 0, 'GP5: cada coche que se ve lleva sus mecánicos, las cuatro mantas, el generador y (con sol o lluvia) el paraguas; los que no se ven, no', JSON.stringify({ inView: inView.size, coches: slots.length, short }));
    const dry = L.preRaceLayout({ script: gp, slots, pitSide: 1, pitLane: lane, umbrellas: false, commentator: 'rubia', seed: 3 });
    assert(!dry.props.some(p => p.kind === 'paraguas'), 'GP5: sin sol fuerte ni lluvia no hay paraguas');
    const near = layout.actors.filter(a => a.kind === 'invitado').every(a => slots.some(s => inView.has(s.carId) && Math.hypot(a.beats[0].x - s.x, a.beats[0].y - s.y) < 12));
    const guests = layout.actors.filter(a => a.kind === 'invitado').length;
    const seats = Array.from({ length: 400 }, (_, i) => ({ x: (i % 40) * 25 - 500, y: Math.floor(i / 40) * 25 - 125 }));
    const picked = L.seatsNear(seats, layout.focus, 80, 30);
    const inRange = picked.every(s => layout.focus.some(f => Math.hypot(s.x - f.x, s.y - f.y) <= 80));
    assert(guests >= 6 && near && picked.length <= 30 && inRange && layout.focus.length === gp.steps.length, 'GP5: invitados entre los coches que se ven y público solo cerca de lo que mira la cámara', JSON.stringify({ guests, near, picked: picked.length }));
    const end = gp.duration - 0.05;
    const left = layout.actors.filter(a => a.kind !== 'equipo' && L.actorAt(a, end).visible).map(a => a.id);
    const props = layout.props.filter(p => ['manta', 'generador', 'paraguas'].includes(p.kind) && p.to > end);
    assert(left.length === 0 && props.length === 0, 'GP5: a los 15 s se van mecánicos, invitados, mantas, generadores y paraguas; los pilotos ya están sentados', JSON.stringify({ left: left.slice(0, 5), props: props.length }));
    const s3 = gp.steps.find(s => s.id === '3min');
    const seated = layout.actors.filter(a => a.kind === 'piloto' && a.model === 'piloto' && slots.find(s => s.carId === a.carId)?.own);
    assert(seated.length > 0 && seated.every(a => a.seatAt >= s3.start && a.seatAt < s3.end), 'GP5: tu piloto se sienta en el coche a los 3 min', JSON.stringify({ seatAt: seated.map(a => a.seatAt), paso: [s3.start, s3.end] }));
    // [17/12/2026] La entrevista va según la clasificación: con tu mejor coche entre los tres primeros, a tu piloto (con el
    // chaleco); si no, a tu ingeniero de pista. Lleva el rótulo de la tele.
    const talk = grids => {
      const own = slots.map(s => ({ ...s, own: grids.includes(s.grid) })), car = own.find(s => s.grid === Math.min(...grids))?.carId;
      const lay = L.preRaceLayout({ script: gp, slots: own, pitSide: 1, pitLane: lane, umbrellas: false, commentator: 'canoso', seed: 3 });
      const subject = lay.actors.find(a => a.carId === car && a.beats[0].clip === 'entrevista');
      return { who: lay.interview?.who, kind: subject?.kind, model: subject?.model, host: lay.actors.find(a => a.kind === 'comentarista')?.beats[0].clip };
    };
    const top = talk([2, 9]), back = talk([6, 11]);
    const byGrid = top.who === 'piloto' && top.kind === 'piloto' && top.model === 'piloto-chaleco' && top.host === 'entrevista-piloto'
      && back.who === 'ingeniero' && back.kind === 'ingeniero' && back.host === 'entrevista-ingeniero' && P.intervieweeFor(3) === 'piloto' && P.intervieweeFor(4) === 'ingeniero';
    const capDriver = P.interviewCaption('piloto', 'Nico Arranz', 6), capEngineer = P.interviewCaption('ingeniero', 'Nico Arranz', 6);
    const { default: PreRaceScreen } = await load('/src/components/PreRaceScreen.tsx');
    const { createPreRaceRun } = await load('/src/scene3d/preRaceRun.ts');
    const screenFacts = { airC: 24, trackC: 41, rainPct: 10, turn1M: 540, cars: [{ code: 'ARR', name: 'Nico Arranz', grid: 6, side: 'sucio', turn1M: 540, color: '#00665e' }] };
    const onScreen = text(renderToStaticMarkup(createElement(PreRaceScreen, { run: createPreRaceRun(gp, 9, 1, false), facts: screenFacts, interview: [], caption: capEngineer, onDone: () => {} })));
    const app = src('src/App.tsx');
    const captioned = /N\. ARRANZ/.test(capDriver.name) && /Piloto/.test(capDriver.role) && /Ingeniero de pista/.test(capEngineer.name) && /Coche 6/.test(capEngineer.role)
      && /Ingeniero de pista/.test(onScreen) && /intervieweeFor\(/.test(app) && /interviewCaption\(/.test(app);
    assert(byGrid && captioned, 'GP5: la entrevista va según la clasificación (tu piloto entre los tres primeros; si no, tu ingeniero de pista) y lleva el rótulo de la tele',
      JSON.stringify({ top, back, capDriver, capEngineer, rotulo: /Ingeniero de pista/.test(onScreen) }));
    const host = layout.actors.find(a => a.kind === 'comentarista');
    const sprint = L.preRaceLayout({ script: P.preRaceScript('sprint'), slots, pitSide: 1, umbrellas: false, commentator: 'canoso', seed: 3 });
    assert(host?.mic && host.model === 'canoso' && P.commentatorFor(9) === 'canoso' && P.commentatorFor(10) === 'rubia' && !sprint.actors.some(a => a.kind === 'comentarista'),
      'GP5: la entrevista, con micro, la hace el comentarista de la ronda (canoso en las impares, rubia en las pares); en la sprint no hay entrevista', String(host?.model));
    const lines = P.interviewLines({ driverName: 'Nico Arranz', grid: 6, facts: { rainPct: 60, trackC: 30, turn1M: 540 } });
    assert(lines.length >= 4 && lines[0].who === 'comentarista' && /6\.º/.test(lines[0].text) && lines.some(l => /60 %/.test(l.text)), 'GP5: lo que se dice sale de los datos de la carrera (puesto, lado, lluvia)', JSON.stringify(lines.slice(0, 3)));
    const views = gp.steps.map(s => [L.preRaceCamera(gp, slots, 1, s.start + 0.1, true), L.preRaceCamera(gp, slots, 1, s.end - 0.1, true), L.preRaceCamera(gp, slots, 1, s.end - 0.1)]);
    const finite = views.flat().every(v => [v.position.x, v.position.y, v.position.z, v.target.x, v.target.y, v.fov].every(Number.isFinite));
    const still = views.every(([a, b]) => a.position.x === b.position.x && a.position.z === b.position.z);
    const moves = views.some(([a, , c]) => Math.hypot(a.position.x - c.position.x, a.position.y - c.position.y, a.position.z - c.position.z) > 0.3);
    assert(finite && still && moves, 'GP5: un plano de televisión por paso, que se mueve despacio y va quieto con «reducir movimiento»');
  });

  await test('GP5.4: peso y archivos de la previa', async () => {
    if (!L) return missing();
    const people = L.PRE_RACE_PEOPLE.map(n => `public/previa/${n}.glb`);
    const files = [...people, 'public/previa/parrilla.glb'];
    const absent = files.filter(f => !existsSync(f));
    if (absent.length) return assert(false, 'GP5: las personas, el mono del piloto y las máquinas están en public/previa/', absent.join(', '));
    const info = await Promise.all(files.map(glbInfo));
    const heavy = info.map((x, i) => [files[i], Math.round(x.kb), x.tris, x.texture]).filter(([, kb, tris, tex]) => kb > 540 || tris > 10000 || tex > 1024);
    const total = info.reduce((s, x) => s + x.kb, 0);
    assert(heavy.length === 0 && total <= 4400, 'GP5: cada archivo hasta 540 KB, 10.000 triángulos y texturas de 1024 px; todo el paquete hasta 4,4 MB',`${Math.round(total)} KB · ${JSON.stringify(heavy)}`);
    const credited = info.slice(0, people.length).every(x => /Rocketbox/.test(JSON.stringify(x.json.asset?.extras ?? {})) && /MIT/.test(JSON.stringify(x.json.asset?.extras ?? {})));
    const clips = info.slice(0, people.length).every(x => x.clips.includes('quieto') && x.clips.includes('andar'));
    assert(credited && clips, 'GP5: cada persona lleva en el archivo la atribución de Rocketbox (MIT) y sus animaciones (quieto, andar…)');
    const parts = JSON.stringify(info[info.length - 1].json.nodes?.map(n => n.name) ?? []);
    assert(['manta', 'generador', 'paraguas', 'cartel', 'cordon', 'refrigeracion', 'carro', 'soporte-ruedas', 'pantalla'].every(k => parts.includes(k)), 'GP5: mantas, generador, paraguas, cartel, cordón, refrigeración y las máquinas de los boxes, modelados en Blender (el micro lo lleva quien entrevista)', parts.slice(0, 200));
    const offline = src('scripts/vite-offline.mjs');
    assert(/f\.startsWith\('previa\/'\)/.test(offline), 'GP5: el paquete de la previa se baja la primera vez y no cuenta en la instalación (lista «lazy»)');
    const loaded = new Set(['mecanico']);
    const sim = new RaceSimulation('monza'), slots = slotsOf(sim);
    const lay = L.preRaceLayout({ script: P.preRaceScript('gp'), slots, pitSide: -1, umbrellas: true, commentator: 'rubia', seed: 1 });
    const rest = L.availableActors(lay.actors, loaded);
    assert(rest.length > 0 && rest.every(a => a.model === 'mecanico') && !rest.some(a => a.kind === 'invitado'), 'GP5: sin el paquete, la previa sale con los mecánicos, sin invitados ni entrevista');
    const catalog = src('tests/catalog.mjs');
    assert(/"id": "parody-names"/.test(catalog) && !/rocketbox|Rocketbox/.test(src('src/scene3d/preRaceLayout.ts').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')), 'GP5: nombres de parodia (parody-names sigue en la batería)');
  });

  await test('GP5.5: el motor no cambia y la previa se carga aparte y se libera', async () => {
    // [GP6, autorizado por el usuario el 18/12/2026 («Sí, empieza»)] La salida, la vuelta de formación y el rival vigilado cambian el motor: huella nueva (antes d1e3aa09…).
    const files = ['src/simulation/RaceSimulation.ts', 'src/simulation/RejoinModel.ts', 'src/simulation/TireModel.ts', 'src/simulation/Setup.ts', 'src/simulation/WeatherModel.ts', 'src/simulation/TrackTemperature.ts', 'src/simulation/WeatherForecast.ts', ...readdirSync('src/simulation/race').filter(f => f.endsWith('.ts')).sort().map(f => `src/simulation/race/${f}`)];
    const hash = createHash('sha256');
    for (const f of files) hash.update(src(f));
    // [DC1, 01/01/2027] Huella nueva, con el visto bueno del usuario: la grúa retira el coche y el Safety Car se va con ella.
    // [DC5, 01/01/2027] Y otra, con el visto bueno del usuario («Sí, apruébalas»): los errores de pilotaje pasan a las curvas y se puede elegir cuántos hay (antes 2ce4e374…).
    assert(hash.digest('hex') === '8bfe53c6a704aebaccc6ed6eaf11adc7b0cc12179793a4e278f62ca8ca7371c6', 'GP5: el motor de carrera, el clima y la temperatura de pista no cambian (huella de NB1.3)', `${files.length} archivos`);
    const canvas = existsSync('src/components/RaceCanvas.tsx') ? src('src/components/RaceCanvas.tsx') : '';
    const layer = existsSync('src/scene3d/preRaceLayer.ts') ? src('src/scene3d/preRaceLayer.ts') : '';
    assert(/import\('\.\.\/scene3d\/preRaceLayer'\)/.test(canvas) && !/^import [^;]*preRaceLayer'/m.test(canvas), 'GP5: la parrilla viva se carga aparte, solo cuando sale la previa');
    assert(/dispose\(\)/.test(layer) && /\.dispose\(\)/.test(canvas.slice(canvas.indexOf('preRace'))), 'GP5: al acabar o saltar, la parrilla viva se libera');
    const catalog = src('tests/catalog.mjs');
    assert(['budget-pf8', 'render-light-pf2', 'quality-pf4'].every(id => catalog.includes(`"id": "${id}"`)), 'GP5: el paquete principal (PF8) y el rendimiento de la carrera (PF2, PF4) siguen vigilados');
  });

  await test('GP5.6: capturas de escritorio y móvil, y vecinos en la batería', async () => {
    const dir = 'docs/design/gp5-capturas';
    const need = ['15min', '5min', '3min', '1min', '15s', 'sprint', 'sin3d'].map(n => `${n}-escritorio.png`).concat(['15min', '5min', '15s', 'sin3d'].map(n => `${n}-movil.png`), ['index.html']);
    const have = existsSync(dir) ? readdirSync(dir) : [];
    const absent = need.filter(f => !have.includes(f));
    assert(absent.length === 0, 'GP5: capturas del juego en escritorio y móvil (cada paso, la sprint y sin 3D), con su página', absent.join(', '));
    const catalog = src('tests/catalog.mjs');
    const ids = ['weekend-gp1', 'presentation-gp2', 'practice-gp3', 'plan-gp4', 'scenes-md20', 'pit-crew-3d-ca7', 'ambience-vs2', 'clouds-nb1'];
    assert(ids.every(id => catalog.includes(`"id": "${id}"`)), 'GP5: GP1 a GP4, MD20, CA7, VS2 y NB1 siguen en la batería', ids.filter(id => !catalog.includes(`"id": "${id}"`)).join(', '));
  });
}
