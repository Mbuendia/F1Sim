// DC8 — Multicámara de las luchas (Sprint 22): lo que se ve. Contrato aprobado por el usuario el 02/01/2027 («si») con las cinco opciones
// recomendadas: docs/design/dc8-multicamara/propuesta.md. Los puntos 1 a 6, en luchas-dc8.mjs.
//  7. La cámara. «Multicámara» está en el menú detrás de «Persecución», también en el móvil. La imagen grande y el sonido son los de «Persecución»,
//     fotograma a fotograma. Las demás cámaras no cambian.
//  8. El encuadre: en multicamara-sitios-dc8.mjs (y -2-, -3-, -4-), con luchas de carreras de verdad en los 23 circuitos.
//  9. El sitio. En 320 × 640, 402 × 874, 874 × 402 y 1440 × 900 no tapan el minimapa, el coche que sigues, ningún aviso ni ningún botón, y nada los
//     tapa a ellos. Los textos miden 12 píxeles o más. En el móvil puede tapar la esquina trasera derecha del coche que sigues, como en la maqueta,
//     pero no el piloto, el morro ni su nombre (precisado con el usuario el 02/01/2027, antes de escribir el test).
// 10. Al tocarlo, la cámara grande pasa a seguir al que ataca: con el dedo, el ratón y el teclado. La zona mide 44 píxeles o más y un lector de
//     pantalla dice quién ataca a quién, sin repetirlo en cada cambio.
// 11. Con una repetición, una cortinilla, la celebración o el podio no hay recuadros. En pausa se quedan quietos. Al cambiar de cámara desaparecen y no
//     queda nada suelto.
// 12. Con «reducir movimiento», sin animación y una foto que cambia una vez por segundo. En calidad baja sale uno como mucho, sin animación. En la
//     vista 2D todo sigue como hoy.
// 13. Lo que cuesta. Un recuadro no recalcula las sombras (los dibujos, en multicamara-coste-dc8.mjs). Nunca se pintan dos en el mismo fotograma; en
//     el móvil, como mucho uno de cada dos. Si la carrera se frena más de un 10 %, los recuadros se pintan menos veces.
// 14. Paquete principal en 85 KB como mucho (lo mira budget-pf8.mjs); lo nuevo, en su propio trozo de 10 KB comprimidos como mucho y sin librerías ni
//     modelos nuevos. Con la misma semilla, la carrera es idéntica. Una partida guardada antes se abre igual.
// La fluidez, la memoria y el sitio en el juego de verdad, medidos en un Chrome oculto: docs/multicamara.md.
import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { src, walk, wait } from '../support/choques.mjs';
import { openFights, ready, FIGHT_FILES, PACE, PASS } from '../support/luchas.mjs';

export default async function run({ server, assert, test }) {
  if (!ready()) return test('DC8.7: la multicámara', () => assert(false, 'DC8: existen el detector, el sitio, la cámara, la capa y los recuadros', FIGHT_FILES.join(', ')));
  const { load, trackOf, carAt, slowOf, viewOf, duel, group } = await openFights(server), { raceStore } = await load('/src/state/raceStore.ts'), { mountFights } = await load('/src/scene3d/fightLayer.ts'), { default: FightScreens } = await load('/src/components/FightScreens.tsx');
  const { CAMERA_MODES, CAMERA_LABELS, cameraOnSelect, chaseView } = await load('/src/scene3d/cameras.ts'), { CameraDirector3D } = await load('/src/scene3d/director3d.ts'), { fightBox, fightRoom } = await load('/src/scene3d/fightBoxes.ts'), { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts');
  const canvas = src('src/components/RaceCanvas.tsx'), wall = src('src/scene3d/wallLayer.ts'), css = src('src/components/FightScreens.module.css'), screen = src('src/components/FightScreens.tsx'), measured = src('docs/multicamara.md');
  const grid = new RaceSimulation('monza').cars.slice(0, 20), roster = grid.map(c => ({ id: c.id, driver: c.driver, team: c.team })), ID = n => grid[n - 1].id;

  /** La capa de los recuadros con una escena que solo apunta lo que le mandan pintar. `script`: coches y ataques, con los puestos 1 a 20. */
  const show = ({ script = duel(), seconds = 10, fps = 60, size = [1081, 493], still = false, level = 'alto', followed = null, speed = 1, slow = {}, busy = () => false, on = () => true, drag = null, slowMount = 0 } = {}) => {
    const track = trackOf('monza'), insets = [], shows = [], log = [], calls = { off: 0 }, scene = { level, warmUp: () => true, inset: (f, el) => insets.push({ f, el }), insetOff: () => { calls.off++; } }; let time = 500, metres = 3.3 * track.lapLengthMeters, last = null, mounted = -1;
    const layer = mountFights({ scene, track, circuitId: 'monza', roster: () => roster, teamId: null, still, onFights: s => { shows.push(s); last = s; mounted = 0; } });
    for (let t = 0, k = 0; t <= seconds; k++) {
      const dt = drag && last?.list.length ? drag / fps : 1 / fps, news = slowOf({ speed, ...(typeof slow === 'function' ? slow(t) : slow) }), run = news.paused ? 0 : PACE[speed] * dt; time += run; metres += run * 69.4;
      const raw = script.cars(t, metres).map(c => carAt(track, { kmh: 250, ...c, id: ID(c.id) })), cars = raw.map(c => ({ ...grid.find(g => g.id === c.id), ...c, currentPosition: 1 + raw.filter(o => o.progress > c.progress).length }));
      raceStore.setState({ fast: viewOf(raw, time, script.attacks(t).map(p => p.map(ID))), slow: news });
      // Como React: los lienzos aparecen un poco después de decir qué hay.
      if (last && mounted >= 0 && mounted++ >= slowMount) for (const s of last.list) s.canvas ??= { clientWidth: s.box.w, clientHeight: s.box.h, id: s.id };
      const before = insets.length; layer.frame({ on: on(t), cars, wrecks: undefined, safetyCar: null, timeSec: time, dt, size: typeof size === 'function' ? size(t) : size, followed: followed === null ? null : ID(followed), busy: busy(t) }); layer.after();
      log.push({ t, list: last?.list ?? null, n: last?.list.length ?? 0, painted: insets.length - before, on: insets.at(-1)?.el?.id, yielding: layer.yielding }); t += dt;
    }
    return { layer, insets, shows, log, calls, at: t => log.find(x => x.t >= t - 1e-9) };
  };
  const three = group([0, 1, 2].map(i => duel({ ...PASS, attack: t => t > 1 }, [i * 2 + 1, i * 2 + 2], -i * 300)));

  await test('DC8.7: la cámara', async () => {
    assert(CAMERA_MODES[CAMERA_MODES.indexOf('persecucion') + 1] === 'multicamara' && CAMERA_LABELS.multicamara === 'Multicámara', 'DC8: está en el menú detrás de «Persecución»', CAMERA_MODES.join(', '));
    assert(cameraOnSelect('multicamara', 3) === 'multicamara' && cameraOnSelect('multicamara', null) === 'vista', 'DC8: al elegir a otro piloto se queda; al quitarlo, como «Persecución»');
    // Una vuelta con frenada, parada en boxes, pausa, zoom y túnel: la misma imagen, número a número.
    const bad = [];
    for (const id of ['monza', 'monaco']) {
      const track = trackOf(id), L = track.lapLengthMeters, A = new CameraDirector3D(track, id, { mode3d: 'persecucion' }), B = new CameraDirector3D(track, id, { mode3d: 'multicamara' }); let time = 100;
      for (let k = 0; k < 60 * 30; k++) {
        const stop = k > 900 && k < 1000, paused = k > 1200 && k < 1260, m = 3 * L + k * 2.4, cars = [1, 2].map(n => ({ ...grid[n - 1], ...carAt(track, { id: n, m: m - (n - 1) * 12, lat: Math.sin(k / 40) * 2 }), currentPosition: n, pitStop: { ...grid[0].pitStop, serviceStop: stop && n === 2 ? {} : null } })); if (!paused) time += PACE[1] / 60;
        if (k === 400) for (const d of [A, B]) d.touchZoom(1.5, null); const who = k > 700 ? 2 : null, [a, b] = [A, B].map(d => JSON.stringify(d.view(cars, who, time, 1 / 60, 16 / 9, () => 0, paused))); if (a !== b) { bad.push(`${id}, fotograma ${k}`); break; }
      }
    }
    assert(!bad.length, 'DC8: la imagen grande es la de «Persecución», fotograma a fotograma', bad.join(' · '));
    const director = new CameraDirector3D(trackOf('monza'), 'monza', { mode3d: 'multicamara' }), other = CAMERA_MODES.filter(m => m !== 'multicamara').map(m => new CameraDirector3D(trackOf('monza'), 'monza', { mode3d: m }).shown); assert(director.shown === 'persecucion' && other.join() === CAMERA_MODES.filter(m => m !== 'multicamara').join(), 'DC8: para todo lo demás cuenta como «Persecución», y las otras cámaras no cambian', other.join());
    // El sonido recibe la cámara elegida y oye la de persecución: el mismo fotograma, campo a campo.
    const { EngineSound } = await load('/src/audio/EngineSound.ts'), heard = mode => { const got = []; EngineSound.prototype.frame.call({ disposed: false, ambienceFrame: f => got.push(f), host: { ready: false }, rig: null, building: null, stop() {} }, { mode, view: director.view([], null, 0, 0, 1, () => 0, false), cars: [], followId: 3, raceTimeSec: 1, raceSpeed: 1, paused: false, lowQuality: false }); return JSON.stringify(got); };
    assert(heard('multicamara') === heard('persecucion') && /"mode":"persecucion"/.test(heard('multicamara')) && heard('tv') !== heard('persecucion') && /chased:[^\n]*director\.shown === 'persecucion'/.test(canvas) && /focusCarId:[^\n]*director\.shown === 'persecucion'/.test(canvas), 'DC8: el sonido, el rescate y el detalle de los coches son los de «Persecución»');
  });

  await test('DC8.9: el sitio', () => {
    /** Dónde cae en la imagen un punto del coche que sigues, visto desde detrás. */
    const view = chaseView({ x: 0, y: 0, heading: 0, t: 0, z: 0 }), onto = (w, h) => { const c = new THREE.PerspectiveCamera(view.fov, w / h, 0.1, 100), W = p => new THREE.Vector3(p.x, p.z, p.y); c.position.copy(W(view.position)); c.lookAt(W(view.target)); c.updateMatrixWorld(); c.updateProjectionMatrix(); return (x, y, z) => { const p = new THREE.Vector3(x, z, y).project(c); return { x: (p.x + 1) / 2 * w, y: (1 - p.y) / 2 * h }; }; };
    const hull = []; for (const x of [-2.7, -1.5, 0, 1.5, 2.7]) for (const y of [-0.98, 0.98]) for (const z of [0, 0.5, 0.95]) hull.push([x, y, z]);
    const hits = (b, r) => b.x < r.x + r.w && r.x < b.x + b.w && b.y < r.y + r.h && r.y < b.y + b.h, around = P => { const X = P.map(p => p.x), Y = P.map(p => p.y); return { x: Math.min(...X), y: Math.min(...Y), w: Math.max(...X) - Math.min(...X), h: Math.max(...Y) - Math.min(...Y) }; }, bad = [], rooms = {};
    // Lo que mide la pista en cada pantalla (el ordenador, con los paneles abiertos y cerrados) y, de más, dos tabletas y una pantalla grande. En la
    // tableta de pie el coche ocupa casi todo el ancho, como en el móvil: lo mismo que en él.
    for (const [name, w, h] of [['320 × 640', 320, 482], ['402 × 874', 402, 717], ['1440 × 900', 1081, 493], ['1440 × 900 sin paneles', 1440, 493], ['tableta', 768, 560], ['tableta ancha', 1024, 420], ['1920 × 1080', 1561, 673]]) {
      const phone = w < 480 || h < 420, touch = phone || name === 'tableta', map = phone ? { x: 8, y: h - 92, w: 132, h: 84 } : { x: 20, y: h - 235, w: 180, h: 115 }, chip = phone ? { x: 8, y: h - 170, w: 100, h: 46 } : { x: 12, y: h - 58, w: 110, h: 46 }, tools = phone ? { x: w - 62, y: 8, w: 54, h: 222 } : { x: 0, y: 0, w: 210, h: 56 }, to = onto(w, h), max = (rooms[name] = fightRoom(w, h));
      const body = around(hull.map(p => to(...p))), keep = touch ? { piloto: around([[-0.4, -0.3, 0.6], [0.9, 0.3, 1]].map(p => to(...p))), morro: around([[1.4, -0.35, 0.2], [2.7, 0.35, 0.6]].map(p => to(...p))), nombre: { ...to(0, 0, 2.4), w: 0, h: 0 } } : { coche: body }; if (touch) { const n = to(0, 0, 2.4); keep.nombre = { x: n.x - 40, y: n.y - 34, w: 80, h: 34 }; }
      for (let n = 1; n <= max; n++) for (let slot = 0; slot < n; slot++) {
        const b = fightBox(w, h, slot, n); if (b.x < 0 || b.y < 0 || b.x + b.w > w || b.y + b.h > h || b.w < 44 || b.h < 44) bad.push(`${name}: el ${slot + 1} de ${n} no cabe`);
        for (const [what, r] of Object.entries({ 'el minimapa': map, 'el piloto elegido': chip, 'los botones': tools, ...keep })) if (hits(b, r)) bad.push(`${name}: el ${slot + 1} de ${n} tapa ${what}`);
        for (let o = 0; o < slot; o++) if (hits(b, fightBox(w, h, o, n))) bad.push(`${name}: dos recuadros se pisan`);
      }
    }
    assert(!bad.length, 'DC8: no tapan el minimapa, los botones ni el coche que sigues (en el móvil, ni el piloto, el morro o su nombre)', bad.slice(0, 6).join(' · '));
    assert(rooms['320 × 640'] === 1 && rooms['402 × 874'] === 1 && rooms['1440 × 900'] === 3, 'DC8: uno en el móvil y tres en ordenador', JSON.stringify(rooms));
    const [one, two, six, ph] = [fightBox(1081, 493, 0, 1), fightBox(1081, 493, 1, 2), fightBox(1081, 493, 2, 3), fightBox(402, 717, 0, 1)]; assert(one.w === 320 && one.h === 180 && two.w === 320 && Math.round(six.w) === 249 && six.h === 140 && ph.w === 200 && ph.h === 125, 'DC8: 320 × 180 con uno o dos, 248 × 140 con tres y 200 × 125 en el móvil', JSON.stringify([one, two, six, ph]));
    // Los avisos les dejan el sitio, sin esconderse.
    assert(/\[data-race-notice\]/.test(css) && /data-luchas/.test(screen) && !/data-race-notice[^}]*display: none/.test(css), 'DC8: los avisos se apartan y se siguen viendo');
    const sizes = [...css.matchAll(/font(?:-size)?:[^;]*?(?:var\(--letra-(\d)\)|(\d+)px)/g)]; assert(sizes.length >= 2 && sizes.every(m => m[1] || Number(m[2]) >= 12), 'DC8: los textos miden 12 píxeles o más');
    const rows = ['320 × 640', '402 × 874', '874 × 402', '1440 × 900'].filter(s => !new RegExp(`\\| ${s} \\| sí \\| sí \\|`).test(measured)); assert(!rows.length, 'DC8: medido en el juego a cuatro tamaños (docs/multicamara.md)', rows.join(', '));
  });

  await test('DC8.10: al tocarlo', () => {
    const r = show(), x = r.at(2.6), f = x.list[0], html = renderToStaticMarkup(createElement(FightScreens, { show: r.shows.findLast(s => s.list.length), onPick() {} })), [a, b] = [1, 2].map(n => roster[n - 1].driver), full = d => `${d.firstName} ${d.lastName}`;
    assert(/<button[^>]*type="button"/.test(html) && /<canvas/.test(html) && html.includes(a.code) && html.includes(b.code), 'DC8: cada recuadro es un botón, así que responde al dedo, al ratón y al teclado', html.slice(0, 200));
    assert(/onClick=\{\(\) => onPick\(f\.attacker\.id\)\}/.test(screen) && /onPick=\{onSelectCar\}/.test(canvas) && f.attacker.id === ID(1) && f.target.id === ID(2), 'DC8: y al pulsarlo se pasa a seguir al que ataca, como si lo eligieras en la clasificación');
    assert(/:focus-visible/.test(css) && html.includes(`aria-label="${full(a)} ataca a ${full(b)}`), 'DC8: se ve cuál está enfocado y dice quién ataca a quién');
    const said = [...new Set(r.shows.filter(s => s?.list.length).map(s => s.said))], states = new Set(r.log.flatMap(y => y.list?.map(l => l.state) ?? [])); assert(/aria-live="polite"/.test(html) && states.size === 3 && said.length === 1 && said[0] === `${full(a)} ataca a ${full(b)}`, 'DC8: el lector de pantalla lo dice una vez, no en cada cambio de texto', JSON.stringify(said));
    const words = ['ataca', 'paralelo', 'adelanta'].map(state => renderToStaticMarkup(createElement(FightScreens, { show: { said: '', list: [{ ...f, state }] }, onPick() {} }))); assert(['Ataca', 'En paralelo', 'Adelanta'].every((w, i) => words[i].includes(w) && /<svg/.test(words[i]) && words[i].includes(`data-state="${['ataca', 'paralelo', 'adelanta'][i]}"`)) && ['ataca', 'paralelo', 'adelanta'].every(s => css.includes(`[data-state='${s}']`)), 'DC8: cada estado lleva su texto, su icono y su color');
    const order = r.at(5.5).list[0]; assert(f.attacker.position === 2 && f.target.position === 1 && order.attacker.position === 1 && order.target.position === 2, 'DC8: y abajo, el puesto de cada uno, que cambia al pasar');
  });

  await test('DC8.11: con lo demás', async () => {
    const quiet = show({ busy: t => t > 3 }); assert(quiet.at(2.9).n === 1 && quiet.log.filter(x => x.t > 3.05).every(x => !x.n && !x.painted), 'DC8: con otra cosa en la pantalla no hay recuadros');
    const held = show({ slow: t => ({ paused: t > 3 && t < 6 }), script: { cars: (t, m) => duel().cars(Math.min(t, 3), m), attacks: t => duel().attacks(Math.min(t, 3)) } }), still = held.log.filter(x => x.t > 3.05 && x.t < 5.95); assert(still.every(x => x.n === 1 && !x.painted), 'DC8: en pausa se quedan quietos');
    const left = show({ on: t => t < 3 }), gone = left.shows.at(-1); assert(left.at(2.9).n === 1 && gone === null && left.calls.off >= 1 && left.log.filter(x => x.t > 3.05).every(x => !x.painted), 'DC8: al cambiar de cámara desaparecen y se suelta lo de la tarjeta gráfica');
    left.layer.dispose(); const never = show({ on: () => false }); assert(!never.shows.some(Boolean) && !never.insets.length, 'DC8: con otra cámara no hacen nada');
    // Con la capa de verdad (la del muro, que lleva las repeticiones): se carga al usarla, y con la repetición de una avería se quitan.
    const { mountWall } = await load('/src/scene3d/wallLayer.ts'), realFetch = globalThis.fetch, track = trackOf('monza'), stage = new THREE.Group(), insets = [], shows = [], replays = []; globalThis.fetch = () => new Promise(() => {});
    try {
      const scene = { level: 'alto', renderer: { domElement: { width: 1600, height: 900 } }, addPreRace: o => stage.add(o), warmUp: () => true, stands: () => [], painted: { solids: [], surfaceAt: () => 'asfalto' }, inset: f => insets.push(f), insetOff() {} }; raceStore.setState({ fast: null, slow: null });
      const layer = mountWall({ scene, track, circuitId: 'monza', base: 'http://prueba.test/', roster: () => roster, teamId: roster[0].team.id, still: false, shadows: false, audio: null, link: () => null, onShow() {}, onReplay: r => replays.push(r), onFights: s => shows.push(s) }), script = duel({ ...PASS, attack: t => t > 2 }); let time = 500, metres = 3.3 * track.lapLengthMeters;
      const step = (t, on, out) => { const raw = [...script.cars(t, metres), { id: 9, m: metres - 900 }].map(c => carAt(track, { kmh: 250, ...c, id: ID(c.id), ...(out && c.id === 9 ? { status: 'out' } : {}) })); time += PACE[1] / 60; metres += PACE[1] / 60 * 69.4; raceStore.setState({ fast: viewOf(raw, time, script.attacks(t).map(p => p.map(ID))), slow: { ...slowOf({}), lap: 3, totalLaps: 50, raceFormat: 'gp', notices: [], cars: [], weather: { waterMm: 0 }, weatherScene: { cloudCover: 0, rain: [], water: [], waterOff: [] } } });
        layer.frame({ cars: raw.map(c => ({ ...grid.find(g => g.id === c.id), ...c, currentPosition: 1, dnfReason: c.status === 'out' ? '🔥 FALLO MOTOR V6' : undefined, isRetiredVisible: true })), dt: 1 / 60, raceTimeSec: time, aspect: 2, safetyCar: null, fights: { on, followed: null, size: [1081, 493] } }); for (const s of shows.at(-1)?.list ?? []) s.canvas ??= { clientWidth: s.box.w, clientHeight: s.box.h }; layer.after(); };
      for (let i = 0; i < 60; i++) { step(0, false, false); await wait(2); } const idle = shows.length; for (let i = 0; i < 60; i++) { step(0, true, false); await wait(2); }
      for (let t = 0; t < 3; t += 1 / 60) step(t, true, false); const before = shows.at(-1)?.list.length, painted = insets.length; for (let t = 3; t < 3.4; t += 1 / 60) step(t, true, true); const during = shows.at(-1)?.list.length;
      assert(idle === 0 && before === 1 && painted > 10 && during === 0, 'DC8: con la capa del juego: se carga al usarla, y al llegar la repetición de una avería se quitan', JSON.stringify([idle, before, painted, during])); layer.dispose(); assert(shows.at(-1) === null, 'DC8: y al salir de la carrera no queda nada');
    } finally { globalThis.fetch = realFetch; }
    assert(/import\('\.\/fightLayer'\)/.test(wall) && /busy:[^\n]*replay\?\.hold/.test(wall.slice(wall.indexOf('fights?.frame'))), 'DC8: la repetición, la celebración, los fuegos y el final los apagan');
  });

  await test('DC8.12: reducir movimiento, calidad baja y vista 2D', () => {
    const photo = show({ script: three, still: true }), per = new Map(); for (const x of photo.log) if (x.painted) per.set(x.on, [...(per.get(x.on) ?? []), x.t]); const gaps = [...per.values()].flatMap(l => l.slice(1).map((t, i) => t - l[i]));
    assert(per.size === 3 && Math.min(...gaps) >= 0.95 && Math.max(...gaps) <= 1.15, 'DC8: con «reducir movimiento», una foto que cambia una vez por segundo', `${Math.min(...gaps).toFixed(2)} a ${Math.max(...gaps).toFixed(2)} s`);
    assert(photo.at(3).list.every(f => f.still) && /\[data-still\][^{]*\{[^}]*animation: none/.test(css) && /prefers-reduced-motion: reduce/.test(css), 'DC8: y el recuadro sale sin animación');
    const low = show({ script: three, level: 'bajo' }); assert(Math.max(...low.log.map(x => x.n)) === 1 && low.at(3).list[0].still, 'DC8: en calidad baja, uno como mucho y sin animación');
    const users = walk('src').filter(f => /\.tsx?$/.test(f) && /import\('[^']*\/(fightLayer|FightScreens)'\)/.test(src(f))); assert(users.sort().join() === 'src/components/RaceCanvas.tsx,src/scene3d/wallLayer.ts', 'DC8: en la vista 2D todo sigue como hoy: nada de esto se carga', users.join());
  });

  await test('DC8.13: lo que cuesta', () => {
    const r = show({ script: three }), on = r.log.filter(x => x.n === 3), turns = on.slice(30).map(x => x.on); assert(r.log.every(x => x.painted <= 1) && new Set(turns).size === 3 && on.filter(x => x.painted).length / on.length > 0.9, 'DC8: nunca dos en el mismo fotograma, y por turnos', String(new Set(turns).size));
    assert(r.insets.every(i => i.f.shadows === false), 'DC8: un recuadro no recalcula las sombras');
    const phone = show({ script: three, size: [402, 717] }), seen = phone.log.filter(x => x.n); assert(Math.max(...phone.log.map(x => x.n)) === 1 && seen.every((x, i) => !(x.painted && seen[i + 1]?.painted)) && seen.filter(x => x.painted).length / seen.length > 0.4, 'DC8: en el móvil, como mucho uno de cada dos fotogramas', (seen.filter(x => x.painted).length / seen.length).toFixed(2));
    const share = o => { const l = show({ script: three, ...o }).log.filter(x => x.n && x.t > 6); return l.filter(x => x.painted).length / l.length; }, tight = share({ drag: 1.5 }), loose = share({ drag: 1.05 }); assert(tight < 0.45 && loose > 0.9, 'DC8: si la carrera se frena más de un 10 %, se pintan menos veces; con menos, no', `${tight.toFixed(2)} y ${loose.toFixed(2)}`);
    assert(r.at(3).yielding && !r.at(1).yielding && /get yielding\(\) \{ return Boolean\(replay\?\.yielding \|\| fights\?\.yielding\); \}/.test(wall), 'DC8: mientras aún pueden frenarse, no se baja la calidad de la carrera');
    const late = show({ slowMount: 30 }); assert(late.insets.length > 10, 'DC8: si el recuadro tarda en aparecer, se pinta en cuanto está');
    const fps = /Fotogramas de la carrera con tres recuadros, en ordenador: \*\*(\d+) %\*\*/.exec(measured), phoneFps = /Con un recuadro, en móvil simulado: \*\*(\d+) %\*\*/.exec(measured), gasp = /Parón más largo al abrir un recuadro: \*\*([\d,]+) ms\*\*/.exec(measured);
    assert(Number(fps?.[1]) >= 90 && Number(phoneFps?.[1]) >= 90 && Number(gasp?.[1].replace(',', '.')) <= 50, 'DC8: medido en el juego: la carrera mantiene el 90 % de sus fotogramas y abrir un recuadro no la para más de 50 ms (docs/multicamara.md)', JSON.stringify([fps?.[1], phoneFps?.[1], gasp?.[1]]));
  });

  await test('DC8.14: peso y misma carrera', async () => {
    const names = new Set(FIGHT_FILES.map(f => f.split('/').pop().replace(/\.tsx?$/, ''))), { build } = await import('vite'), root = process.cwd().replace(/\\/g, '/'), isOwn = i => names.has(i.split(/[\\/]/).pop().replace(/\.tsx?$/, ''));
    const outs = await Promise.all(['src/scene3d/fightLayer.ts', 'src/components/FightScreens.tsx'].map(entry => build({ configFile: false, logLevel: 'error', publicDir: false, esbuild: { jsx: 'automatic' }, build: { write: false, target: 'es2022', modulePreload: false, rollupOptions: { input: `${root}/${entry}`, preserveEntrySignatures: 'strict', external: i => !isOwn(i) && !/FightScreens\.module\.css/.test(i) } } })));
    const kb = outs.flat().flatMap(o => o.output).reduce((a, o) => a + gzipSync(o.type === 'chunk' ? o.code : o.source).length, 0) / 1024, leaks = walk('src').filter(f => /\.tsx?$/.test(f) && !FIGHT_FILES.includes(f)).filter(f => src(f).split('\n').some(l => /^import (?!type)/.test(l) && [...names].some(n => new RegExp(`/${n}['"]`).test(l))));
    assert(kb > 2 && kb <= 10 && !leaks.length, 'DC8: lo nuevo, en su propio trozo de 10 KB comprimidos como mucho', `${kb.toFixed(1)} KB ${leaks.join()}`);
    const used = FIGHT_FILES.flatMap(f => [...src(f).matchAll(/from '([^'./][^']*)'/g)].map(m => m[1])).filter(l => l !== 'react'); assert(!used.length && !FIGHT_FILES.some(f => /\.glb|loadModel/.test(src(f))), 'DC8: sin librerías ni modelos nuevos', used.join());
    // La misma carrera, mirada con esta cámara o sin mirarla.
    const { EngineHost } = await load('/src/engine/EngineHost.ts'), { createSnapshot } = await load('/src/simulation/Snapshot.ts'), { FightWatch } = await load('/src/simulation/Fights.ts');
    const race = look => { const sim = new RaceSimulation('monza'); sim.setSeed(77); sim.setFixedStep(0.05); sim.autoStartTyres = true; sim.seededPreparation = true; sim.totalLaps = 3; sim.initRace(); sim.lightState = 'racing'; sim.isPaused = false; const host = new EngineHost(sim), watch = new FightWatch(sim.activeTrack); let seen = 0; for (let n = 0; n < 3000; n++) { sim.update(0.05 / PACE[1]); if (look) seen += watch.step({ fast: host.fastView(), slow: slowOf({ flag: sim.raceFlagState }), dt: 0.02, max: 3, own: new Set(), followed: null, busy: false }).length; } return { seen, end: createSnapshot(sim) }; };
    const a = race(true), b = race(false), strip = s => JSON.stringify(s, (k, v) => (/savedAt|createdAt/i.test(k) ? 0 : v)); assert(a.seen > 0 && strip(a.end) === strip(b.end), 'DC8: con la misma semilla, la carrera es idéntica', String(a.seen)); assert(!/multicamara|camera/i.test(strip(a.end)), 'DC8: y la partida guardada no lleva nada de la cámara: las de antes se abren igual');
    void readFileSync;
  });
}
