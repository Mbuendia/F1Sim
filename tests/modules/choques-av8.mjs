// AV8 — Choques con trozos (Sprint 21). Contrato aprobado por el usuario el 26/12/2026 («Si»), con la maqueta
// docs/design/av8-choques/index.html y las siete decisiones recomendadas de docs/design/av8-choques/propuesta.md.
//  1. La carrera no cambia. Con la misma semilla, una carrera con choques dibujados y otra sin ellos dan el mismo resultado, los
//     mismos tiempos y las mismas banderas. El cálculo no usa el azar del motor ni escribe en él. Las partidas guardadas y las
//     salas no cambian.
//  2. Se va a lo que hay de verdad. En los 23 circuitos, y en puntos de toda la vuelta, el coche choca con la barrera pintada o
//     frena en la grava, la hierba o el asfalto pintados. Nunca atraviesa una barrera ni se hunde, y acaba parado fuera de la
//     trazada: ningún coche lo atraviesa.
//  3. Los trozos. Salen del golpe y del lado de la pista, no atraviesan el suelo ni el muro, y acaban quietos a menos de 60 m. El
//     alerón que se suelta es el del coche y deja de verse en él. La rueda doblada no se separa. Mismo accidente, misma imagen.
//  4. Qué momentos. Accidente, salida y toque tienen cada uno lo suyo; una avería no suelta trozos. En la salida y el toque, el
//     coche vuelve a su sitio sin saltos.
//  5. La toma. Una vez por accidente, solo a ×1 y ×2 y con la cámara de televisión, 6 s como mucho. «Saltar» se ve desde el
//     principio, mide 44 px o más y funciona con Escape. Los avisos y el dado esperan; si el coche premiado entra en boxes, la toma
//     se corta. El muro sigue usable. Si hay dos accidentes a la vez, sale uno. No sale en la última vuelta del líder ni con el
//     ajuste apagado.
//  6. Equipos modestos, movimiento reducido y sonido. En calidad baja, menos trozos y nada de polvo. Con «reducir movimiento» no hay
//     toma: el coche aparece ya parado. En 2D todo sigue como hoy. Sin sonido no se crea audio. Al cambiar de circuito o de calidad
//     no queda nada suelto en memoria.
//  7. Peso y fluidez. En su propio trozo, sin librerías nuevas y 24 KB comprimidos como mucho. Paquete principal en 85 KB como mucho
//     y los mismos modelos. El cálculo se reparte y no para la imagen más de 50 ms. La instalación se mide y se anota.
//  8. Variedad y deformación. El tipo de accidente sale de la curva, del agua y de si es urbano; los seis aparecen y ninguno pasa de la
//     mitad. En el mismo sitio no sale siempre igual. Atrapado en la grava acaba en la grava, si la hay. La chapa se abolla solo cerca
//     del golpe y nunca la célula del piloto; los neumáticos golpeados se hunden; al acabar, coche y barrera vuelven a estar enteros.
//     Las salidas sin abandono tienen al menos tres formas.
// Ampliado el 26/12/2026 («Sí, los seis»): el test 8 y el límite del 7, de 15 a 24 KB.
// Los que recorren los 23 circuitos están aparte: el punto 2 en choques-sitios-av8.mjs, y el 3 y el 8 en choques-trozos-av8.mjs.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { src, walk, wait, FILES, wrap, openCrashes } from '../support/choques.mjs';

export default async function run({ server, assert, test }) {
  const { default: ReplayScreen } = await server.ssrLoadModule('/src/components/ReplayScreen.tsx');
  const { load, exists, missing, RaceSimulation, raceStore, mountWall, S, P, world, asked, race, shownCar, CRASH, close } = await openCrashes({ server, assert });

  await test('AV8.1: la carrera no cambia', async () => {
    if (!exists) return missing();
    const { EngineHost } = await load('/src/engine/EngineHost.ts'), painted = world('monza').painted, { createSnapshot } = await load('/src/simulation/Snapshot.ts'), sha = v => createHash('sha256').update(JSON.stringify(v)).digest('hex');
    // Lo que se provoca desde fuera tira del azar del navegador: aquí, siempre el mismo.
    const sure = (fn, seed = 9) => { const real = Math.random; Math.random = P.dice(seed); try { return fn(); } finally { Math.random = real; } }, hostOf = (seed, options) => sure(() => { const sim = new RaceSimulation('monza'); sim.setSeed(seed); return new EngineHost(sim, options); }, seed);
    // El mismo motor, con y sin nadie dibujando sus accidentes.
    const go = async draw => {
      const host = hostOf(77), sim = host.sim, slows = [], { track } = world('monza'); let layer = null, seen = 0;
      if (draw) { raceStore.setState({ slow: null }); layer = mountWall({ scene: { level: 'alto', renderer: { domElement: { width: 1600, height: 900 } }, addPreRace() {}, warmUp: () => true, stands: () => [], painted }, track, circuitId: 'monza', base: 'http://prueba.test/sin-gente/motor/', roster: () => sim.cars.map(c => ({ id: c.id, driver: c.driver, team: c.team })), teamId: sim.cars[0].team.id, still: false, shadows: false, audio: null, link: () => null, onShow() {} }); await wait(300); }
      sim.lightState = 'racing'; sim.isPaused = false; sim.cars.forEach((c, i) => { c.progress = 3.3 - i * 0.006; c.currentSpeedKmh = 250; });
      for (let k = 0; k < 60 * 40; k++) {
        if (k === 300) sure(() => sim.reportIncident(sim.cars[4], 'crash')); if (k === 900) sure(() => sim.runWide(sim.cars[7])); if (k === 1200) sure(() => sim.reportIncident(sim.cars[9], 'dnf'));
        for (const m of host.advance(1 / 60)) if (m.type === 'slow') { slows.push(m.view); if (draw) raceStore.setState({ slow: m.view }); }
        if (draw && k % 4 === 0) { const r = layer.frame({ cars: sim.cars.map(c => ({ ...c })), dt: 1 / 15, raceTimeSec: sim.raceTimeSec, aspect: 1.7, tv: true }); if (r.wrecks?.size) seen++; if (k % 40 === 0) await new Promise(resolve => setImmediate(resolve)); }
      }
      layer?.dispose(); return { sim: sha(createSnapshot(sim)), result: sha([sim.cars.map(c => [c.id, c.currentPosition, c.progress, c.lastLapTime, c.status]), sim.raceFlagState, sim.sectorFlags, sim.incidents]), slows: sha(slows), seen, host };
    };
    const plain = await go(false), drawn = await go(true);
    assert(drawn.seen > 50 && plain.sim === drawn.sim && plain.result === drawn.result && plain.slows === drawn.slows, 'AV8: con los choques dibujados o sin ellos, mismo resultado, mismos tiempos, mismas banderas y misma partida guardada', JSON.stringify([drawn.seen, plain.sim === drawn.sim, plain.result === drawn.result]));
    const own = FILES.map(src).join('\n');
    assert(!/Math\.random|from '[^']*\/Random'/.test(own) && !/from '[^']*\/RaceSimulation'/.test(own), 'AV8: el choque lleva su propio azar, con semilla: ni el del motor ni el del navegador');
    // Las huellas de GP6 y AV1, las mismas que mira AV6.7.
    // [Móvil P1, autorizado por el usuario el 27/12/2026 («Sí, actualiza y ábrela»)] La coherencia de datos cambia el motor: huella nueva (antes 89ac6626…).
    const race0 = ['src/simulation/RaceSimulation.ts', 'src/simulation/RejoinModel.ts', 'src/simulation/TireModel.ts', 'src/simulation/Setup.ts', 'src/simulation/WeatherModel.ts', 'src/simulation/TrackTemperature.ts', 'src/simulation/WeatherForecast.ts', ...readdirSync('src/simulation/race').filter(f => f.endsWith('.ts')).sort().map(f => `src/simulation/race/${f}`)];
    const views = ['src/engine/RaceView.ts', 'src/engine/engineCore.ts', 'src/engine/engine.worker.ts', 'src/simulation/PowertrainModel.ts'], print = list => { const h = createHash('sha256'); for (const f of list) h.update(src(f)); return h.digest('hex'); };
    // [DC1, 01/01/2027] Huella nueva, con el visto bueno del usuario: la grúa retira el coche y el Safety Car se va con ella.
    // [DC5, 01/01/2027] Y otra, con el visto bueno del usuario («Sí, apruébalas»): los errores de pilotaje pasan a las curvas y se puede elegir cuántos hay (antes 2ce4e374…).
    assert(print(race0) === '8bfe53c6a704aebaccc6ed6eaf11adc7b0cc12179793a4e278f62ca8ca7371c6' && print(views) === '0fb75e76182efd4bbf2afb5dbf4366ea7bc184cb9d33080c9257772c3dc7771d', 'AV8: el motor de carrera y sus vistas no cambian');
    // Lo que añade el anfitrión del motor para dibujarlos no viaja a las salas.
    const news = host => { host.sim.lightState = 'racing'; host.sim.reportIncident(host.sim.cars[3], 'crash'); return host.advance(1 / 60).filter(m => m.type === 'slow').at(-1)?.view; };
    const alone = news(hostOf(5)), room = news(hostOf(5, { shared: { hostUid: 'a', hostTeamId: 'mclaren' } }));
    assert(alone?.crashes?.length === 1 && alone.crashes[0][2] === 'accidente' && room && !('crashes' in room), 'AV8: el aviso para dibujar el accidente solo sale en la partida propia; lo que viaja a una sala es lo de siempre', JSON.stringify([alone?.crashes, Object.keys(room ?? {}).length]));
  });

  await test('AV8.4: qué momentos', async () => {
    if (!exists) return missing();
    const off = (r, i) => r.log.map(x => { const a = r.of(x, i), b = r.motor(x, i); return Math.hypot(a.worldX - b.worldX, a.worldY - b.worldY); }), jump = o => Math.max(...o.slice(1).map((v, i) => Math.abs(v - o[i]))), most = r => Math.max(...r.log.map(x => x.pieces.length));
    const car = await shownCar(), [crash, broken, wide, spin, touch] = await Promise.resolve().then(async () => [await race({ circuit: 'baku', at: 0.7, events: [{ id: 3, at: 0.5, ...CRASH }], seconds: 9, watch: car.show }), await race({ events: [{ id: 3, at: 0.5, reason: '🔥 FALLO MOTOR V6' }], seconds: 6 }), await race({ circuit: 'interlagos', at: 0.09, events: [{ id: 3, at: 0.5, kind: 'salida', sec: 11 }], seconds: 8 }), await race({ circuit: 'interlagos', at: 0.09, events: [{ id: 3, at: 0.5, kind: 'trompo', sec: 11 }], seconds: 8 }), await race({ circuit: 'interlagos', at: 0.09, gap: 7, events: [{ id: 3, at: 0.5, kind: 'toque', sec: 6 }], seconds: 6 })]);
    assert(most(crash) >= 15 && crash.log.some(x => x.wing) && crash.log.at(-1).cars.find(c => c.id === crash.id(3)).currentSpeedKmh === 0, 'AV8: en un accidente saltan placas, vuela el alerón y el coche se queda parado', String(most(crash)));
    assert(most(broken) === 0 && broken.log.every(x => !x.wing && !x.wrecks?.size && !x.view) && Math.max(...off(broken, 3)) === 0, 'AV8: una avería no suelta trozos ni mueve el coche: sigue como hoy');
    const w = off(wide, 3), s = off(spin, 3), t = off(touch, 3);
    assert(Math.max(...w) > 2.5 && most(wide) === 0 && w.at(-1) < 0.01 && w[10] < 0.01 && jump(w) < 0.8, 'AV8: en una salida de pista el coche se va por la escapatoria, sin perder trozos, y vuelve a su sitio sin saltos', JSON.stringify([Math.max(...w), w.at(-1), jump(w)].map(v => +v.toFixed(2))));
    const turned = spin.log.map(x => wrap(spin.of(x, 3).worldAngle - spin.motor(x, 3).worldAngle)); let round = 0; turned.slice(1).forEach((v, i) => { round += wrap(v - turned[i]); });
    assert(Math.abs(Math.abs(round) - 2 * Math.PI) < 0.05 && Math.abs(turned.at(-1)) < 0.02 && most(spin) > 0 && s.at(-1) < 0.01 && jump(s) < 0.8, 'AV8: en un trompo da la vuelta entera, suelta alguna placa y sigue', JSON.stringify([+round.toFixed(2), most(spin), +jump(s).toFixed(2)]));
    assert(most(touch) >= 3 && most(touch) <= 14 && !touch.log.some(x => x.wing || x.view) && Math.max(...t) < 0.6 && t.at(-1) < 0.01, 'AV8: en un toque saltan unas placas y los dos siguen', JSON.stringify([most(touch), +Math.max(...t).toFixed(2)]));
    const gone = await race({ events: [{ id: 3, at: 0.5, ...CRASH }], seconds: 14, clearAt: 9, watch: car.show }), left = gone.log.filter(x => x.run > 10), before = gone.log.filter(x => x.run > 7.5 && x.run < 9), shown = x => { const c = gone.of(x, 3); return Boolean(c && c.isRetiredVisible); };
    assert(before.every(x => shown(x) && x.pieces.length > 0) && left.every(x => !shown(x) && x.pieces.length === 0 && !x.wing), 'AV8: el coche y los trozos siguen ahí hasta que se retira la bandera de ese accidente', JSON.stringify([before.length, left.filter(shown).length]));
  });

  // [DC6, 01/01/2027] La toma a pantalla completa pasa a ser la ventana de la repetición (permiso del usuario: «Sí, apruébalas»); lo demás de la ventana, en repeticion-dc6.mjs.
  await test('AV8.5: la repetición', async () => {
    if (!exists) return missing();
    const E = [{ id: 3, at: 3, ...CRASH }], long = r => r.log.filter(x => x.replay).length / 30, one = await race({ events: E, seconds: 15 }), two = await race({ events: E, speed: 2, seconds: 15 }), pair = await race({ events: [...E, { id: 9, at: 3.4, ...CRASH }], seconds: 25 });
    assert(one.played.length === 1 && long(one) >= 3.5 && long(one) <= 8.1 && two.played.length === 1 && long(two) <= 8.1 && one.played[0].carId === one.id(3), 'AV8: la repetición sale una vez por accidente, a ×1 y a ×2, y dura 8 s como mucho', JSON.stringify([one.played.length, long(one), two.played.length, long(two)]));
    const most = r => Math.max(...r.log.map(x => x.pieces.length));
    assert(pair.played.length === 2 && most(pair) > most(one) + 3, 'AV8: con dos accidentes a la vez, sale una y después la otra, y los dos sueltan sus trozos', JSON.stringify([pair.played.length, most(one), most(pair)]));
    // Retirado el primero, su aviso puede seguir abierto: ni pide otra toma, ni le quita la suya al siguiente, ni esconde los avisos.
    const later = await race({ events: [...E, { id: 9, at: 18, ...CRASH }], clearAt: 13, notice: true, seconds: 24 }), quiet = later.log.filter(x => x.run > 13 && x.run < 17.9);
    assert(later.played.length === 2 && quiet.every(x => !x.cut && !x.replay), 'AV8: retirado el coche, su aviso no vuelve a pedir la repetición, y el siguiente accidente tiene la suya', JSON.stringify([later.played.length, quiet.filter(x => x.cut).length]));
    const none = {}; for (const [name, o] of [['×8', { speed: 8 }], ['ajuste apagado', { setting: 'no' }], ['toque', { circuit: 'interlagos', at: 0.09, gap: 7, events: [{ id: 3, at: 0.5, kind: 'toque', sec: 6 }] }]]) { const r = await race({ events: E, seconds: 5, ...o }); none[name] = [r.shots, r.cuts.filter(Boolean).length]; }
    assert(Object.values(none).every(([shots, cuts]) => shots === 0 && cuts === 0), 'AV8: no sale a ×8, con el ajuste apagado ni en un toque, y entonces los avisos no esperan', JSON.stringify(none));
    // En el plano se ve el coche, de cerca y sin nada en medio que sea la propia pista.
    const framed = one.log.filter(x => x.inset).map(x => { const c = x.inset.cars.find(q => q.id === one.id(3)), v = x.inset.view, cam = new THREE.PerspectiveCamera(v.fov, 16 / 9, 0.1, 5000); cam.position.set(v.position.x, v.position.z, v.position.y); cam.lookAt(v.target.x, v.target.z, v.target.y); cam.updateMatrixWorld(); const p = new THREE.Vector3(c.worldX, world('monza').ground(c.worldX, c.worldY) + 0.5, c.worldY).project(cam); return [p.x, p.y]; });
    assert(framed.length > 60 && framed.every(([x, y]) => Math.abs(x) < 0.7 && Math.abs(y) < 0.8), 'AV8: el coche está siempre en el plano', JSON.stringify(framed.find(([x, y]) => !(Math.abs(x) < 0.7 && Math.abs(y) < 0.8)) ?? [framed.length]));
    // Los avisos: esperan desde que se sabe del accidente (si no, se verían un instante) hasta que acaba la repetición.
    const known = one.log.findIndex(x => x.run >= 3.04), ends = one.log.findLastIndex(x => x.replay), app = src('src/App.tsx');
    assert(one.log.slice(known, ends + 1).every(x => x.cut) && one.log.slice(ends + 2).every(x => !x.cut) && /\{!partyCut && <DnfNotificationModal/.test(app) && /ownLuckEvent && activeLuckEvent && !partyCut && \(/.test(app), 'AV8: el aviso de abandono y el dado esperan desde el accidente hasta que acaba la repetición');
    const lucky = await race({ events: E, luck: 7, pitAt: 6.5, seconds: 12 }), calm = await race({ events: E, luck: 7, seconds: 12 });
    assert(lucky.played.length === 1 && lucky.log.filter(x => x.run > 6.6).every(x => !x.replay && !x.cut) && long(calm) > 3.5, 'AV8: si el coche premiado entra en boxes, la repetición se corta y sale el dado', JSON.stringify([long(lucky), long(calm)]));
    const skipped = await race({ events: E, closeAt: 6, seconds: 12 }); assert(skipped.played.length === 1 && skipped.log.filter(x => x.run >= 6.05).every(x => !x.replay && !x.cut), 'AV8: el botón de cerrar la corta', String(long(skipped)));
    // El rótulo y el botón de cerrar, desde el primer fotograma.
    const html = renderToStaticMarkup(createElement(ReplayScreen, { show: one.played[0], onClose() {}, onAgain() {} })), css = src('src/components/ReplayScreen.module.css'), screen = src('src/components/ReplayScreen.tsx'), touch = /--toque:\s*(\d+)px/.exec(walk('src').filter(f => f.endsWith('.css')).map(src).join('\n'));
    const who = one.order[2];
    assert(/data-replay-close/.test(html) && /\.close \{[^}]*width: var\(--toque\); height: var\(--toque\)/.test(css) && Number(touch?.[1]) >= 44 && /key === 'Escape'/.test(screen), 'AV8: el botón de cerrar se ve desde el principio, mide 44 px o más y funciona con Escape');
    assert(html.includes('Accidente') && html.includes(who.driver.code) && !/P0|P\d+</.test(html), 'AV8: el rótulo dice qué ha pasado y a quién', html.replace(/<[^>]+>/g, ' '));
    const settings = src('src/components/SettingsScreen.tsx'); assert(/label="Repeticiones"/.test(settings) && /writeCrashShotsOn/.test(settings), 'AV8: «Repeticiones: Sí / No» está en Ajustes');
  });

  await test('AV8.6: equipos modestos, movimiento reducido y sonido', async () => {
    if (!exists) return missing();
    const E = [{ id: 3, at: 0.5, ...CRASH }], most = r => Math.max(...r.log.map(x => x.pieces.length)), dust = r => { const p = r.named('choque-polvo'); return p ? p.geometry.userData.used ?? 0 : 0; };
    const high = await race({ events: E, seconds: 6 }), low = await race({ events: E, seconds: 6, level: 'bajo' });
    assert(most(low) > 3 && most(low) < most(high) * 0.7 && dust(high) > 100 && dust(low) === 0, 'AV8: en calidad baja, menos trozos y nada de polvo', JSON.stringify([most(high), most(low), dust(high), dust(low)]));
    const still = await race({ events: E, seconds: 6, still: true }), fixed = still.log.filter(x => x.run > 2.5), spot = x => { const c = still.of(x, 3); return [[c.worldX, c.worldY, c.worldAngle, c.currentSpeedKmh].map(v => v.toFixed(6)), x.pieces]; };
    assert(still.shots === 0 && fixed.length > 100 && new Set(fixed.map(x => JSON.stringify(spot(x)))).size === 1 && fixed[0].pieces.length > 5 && dust(still) === 0, 'AV8: con «reducir movimiento» la cámara no cambia: el coche y los trozos aparecen ya parados', JSON.stringify([still.shots, fixed[0]?.pieces.length]));
    const sources = walk('src').filter(f => /\.(ts|tsx)$/.test(f)), importers = sources.filter(f => /import\('[^']*\/crashLayer'\)/.test(src(f)));
    assert(importers.join() === 'src/scene3d/wallLayer.ts', 'AV8: la capa solo va con la escena 3D: en 2D todo sigue como hoy', importers.join());

    /** Un contexto de audio de mentira: apunta lo que suena. */
    const fake = (over = {}) => {
      const param = v => ({ value: v, setValueAtTime(x) { this.value = x; }, setTargetAtTime(x) { this.value = x; }, linearRampToValueAtTime(x) { this.value = x; }, cancelScheduledValues() {} }), sources = [], node = (extra = {}) => ({ connect: t => t, disconnect() {}, ...extra });
      const ctx = { currentTime: 100, sampleRate: 48000, state: 'running', destination: node(), createGain: () => node({ gain: param(1) }), createStereoPanner: () => node({ pan: param(0) }), createBiquadFilter: () => node({ frequency: param(350), Q: param(1) }), createDynamicsCompressor: () => node({ threshold: param(-24), knee: param(30), ratio: param(12), attack: param(0), release: param(0) }),
        createBuffer: (_, length, rate) => { const data = new Float32Array(length); return { length, sampleRate: rate, duration: length / rate, getChannelData: () => data }; }, createBufferSource: () => { const n = node({ buffer: null, loop: false, playbackRate: param(1), onended: null, start(t = 0) { n.at = t; sources.push(n); }, stop() { n.stopped = true; } }); return n; } };
      const host = { ready: true, level: 1, calls: 0, soundContext() { host.calls++; return ctx; }, tick(dt) { ctx.currentTime += dt; }, ...over }; return { host, sources };
    };
    const A = await load('/src/audio/crashSound.ts'), waves = A.CRASH_SOUNDS.map(id => { const s = A.crashSamples(id, 24000, 1), peak = s.reduce((a, v) => Math.max(a, Math.abs(v)), 0); return [id, s.length / 24000, peak]; }), net = asked.length;
    assert(waves.length >= 3 && waves.every(([, sec, peak]) => sec > 0.4 && peak > 0.3 && peak <= 1), 'AV8: el golpe, el arrastre y la grava se generan muestra a muestra, sin pasarse', JSON.stringify(waves));
    const loud = fake(), heard = await race({ events: [{ ...E[0], at: 3 }], seconds: 12, audio: loud.host }), off = fake({ ready: false, level: 0 }); await race({ events: E, seconds: 4, audio: off.host });
    assert(loud.sources.length > 0 && loud.sources.filter(s => s.loop).every(s => s.stopped) && !asked.slice(net).some(u => /\.(m4a|mp3|ogg|wav|webm)/.test(u)) && heard.played.length === 1, 'AV8: con el sonido encendido se oye, sin pedir ningún archivo, y calla al pararse el coche', String(loud.sources.length));
    assert(off.host.calls === 0 && off.sources.length === 0, 'AV8: con el sonido apagado no se crea ningún audio', String(off.host.calls));
    const frozen = await race({ events: E, seconds: 7, paused: run => run > 1.4 && run < 3.4 }), held = frozen.log.filter(x => x.run > 1.45 && x.run < 3.35).map(x => { const c = frozen.of(x, 3); return JSON.stringify([c.worldX, c.worldY, x.pieces]); }); assert(new Set(held).size === 1, 'AV8: en pausa no se mueve nada', String(new Set(held).size));

    // Nada suelto: al cerrar se libera todo lo que la capa ha creado, y si baja la calidad se va el polvo.
    const loose = []; for (const [r, name] of [[high, 'al salir'], [await race({ events: E, seconds: 4, drop: { at: 2, to: 'bajo' } }), 'tras bajar la calidad']]) {
      const left = () => r.stage.children.filter(o => /^choque-/.test(o.name)).map(o => o.name); if (name !== 'al salir' && left().includes('choque-polvo')) loose.push('queda polvo');
      r.layer.dispose(); if (r.made.size < 4 || r.freed.size !== r.made.size || left().length) loose.push(`${name}: ${r.freed.size} de ${r.made.size}, ${left().join(' y ') || 'nada'} en la escena`);
    }
    assert(!loose.length, 'AV8: al cambiar de circuito o de calidad no queda nada suelto en memoria', loose.join(' · '));
  });

  await test('AV8.7: peso y fluidez', async () => {
    if (!exists) return missing();
    const { build } = await import('vite'), root = process.cwd().replace(/\\/g, '/'), own = new Set(FILES.map(f => f.split('/').pop().replace('.ts', '')));
    const outs = await Promise.all(['src/scene3d/crashLayer.ts', 'src/audio/crashSound.ts'].map(entry => build({ configFile: false, logLevel: 'error', publicDir: false, build: { write: false, target: 'es2022', modulePreload: false, rollupOptions: { input: `${root}/${entry}`, preserveEntrySignatures: 'strict',  external: i => !own.has(i.split(/[\\/]/).pop().replace('.ts', '')) || (entry.includes('crashLayer') && /crashSound/.test(i)) } } })));
    const kb = outs.flat().flatMap(o => o.output).filter(o => o.type === 'chunk').reduce((a, o) => a + gzipSync(o.code).length, 0) / 1024;
    assert(kb > 2 && kb <= 24, 'AV8: la capa y su sonido pesan 24 KB comprimidos como mucho', kb.toFixed(1));
    const sources = walk('src').filter(f => /\.(ts|tsx)$/.test(f)), leaks = [...own].filter(m => m !== 'crashShots').flatMap(mod => sources.filter(f => !own.has(f.split('/').pop().replace('.ts', '')) && src(f).split('\n').some(line => new RegExp(`^(import|export)\\s+[^;]*from\\s+['"][^'"]*/${mod}['"]`).test(line) && !/^import\s+type\b/.test(line))).map(f => `${f} → ${mod}`));
    const budget = JSON.parse(readFileSync('docs/perf/presupuesto.json', 'utf8')), pkg = JSON.parse(readFileSync('package.json', 'utf8')), deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    assert(!leaks.length && budget.limits.mainBundleKB === 85 && budget.limits.modelsKB === 3686, 'AV8: van en su propio trozo; el paquete principal sigue en 85 KB y los modelos no cambian (PF8.2 lo mide compilando)', leaks.join(', '));
    assert(!deps.some(d => /rapier|cannon|ammo|physx|jolt|oimo/i.test(d)), 'AV8: sin librerías nuevas');
    const r = await race({ events: [{ id: 3, at: 0.5, ...CRASH }, { id: 12, at: 0.7, ...CRASH }], circuit: 'baku', at: 0.7, seconds: 6 });
    assert(r.slowest < 50, 'AV8: el cálculo se reparte y ningún fotograma se para más de 50 ms, ni con dos accidentes seguidos', r.slowest.toFixed(1));
  });

  close();
}
