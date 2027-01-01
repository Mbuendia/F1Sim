// DC6 — Repetición en una ventana (Sprint 22, tanda 2). Contrato aprobado por el usuario el 01/01/2027 («Sí, apruébalas»), con la
// maqueta docs/design/directo-tanda2/index.html.
//  1. Cuándo sale. Accidente, salida, trompo y avería de un rival, con cualquier cámara 3D y a ×1, ×2 y ×4. La carrera no se pausa y
//     la cámara no cambia. De una en una: la segunda espera, y si pasan 20 s ya no sale. No sale a ×8, al simular, en la celebración ni
//     en el podio.
//  2. Es una repetición. Empieza 2 s o más antes del incidente, con cada coche donde estaba, y dura 8 s como mucho. El coche está en
//     el plano todo el rato, y en el golpe no hay nada delante. Mismo accidente, misma repetición.
//  3. La ventana. Abajo a la derecha, con «Repetición», el piloto y qué le ha pasado. En 320 × 640, 402 × 874, 874 × 402 y 1440 × 900 no
//     tapa el minimapa ni ningún botón, y nada la tapa a ella: mientras está, el aviso de abandono va dentro y el cartel del Safety Car
//     se recoge arriba. Se cierra con un botón de 44 px o con Escape.
//  4. Tu coche. La carrera se pausa sola y la repetición ocupa la pista. «Seguir la carrera» se ve siempre, y «Ver otra vez» la repite.
//     En la pausa, el muro acepta órdenes de tu otro coche, y del tuyo si sigue en carrera. Al seguir, vuelve la velocidad que llevabas;
//     si ya estaba en pausa, sigue en pausa. En una sala con invitados no se pausa: solo la ventana.
//  5. El ajuste y los demás casos. «Repeticiones: Sí / No» sustituye a «Toma de los accidentes» y respeta lo que tuvieras elegido. Con
//     «No» no hay ventana ni pausa. Con «reducir movimiento» sale una imagen fija. En la vista 2D todo sigue como hoy. Los invitados de
//     una sala ven la de accidentes y averías; los trompos no, porque ese aviso no viaja.
//  6. Fluidez. Abrir la ventana no para la imagen más de 50 ms. En ordenador la carrera mantiene el 90 % de sus fotogramas. En móvil la
//     ventana se pinta como mucho un fotograma de cada dos, y si el juego va justo se frena ella antes que la carrera. Con repetición o
//     sin ella, el resultado de la carrera es el mismo.
//  7. Peso y memoria. En su propio trozo, 12 KB comprimidos como mucho y sin librerías nuevas. Al cerrarla no queda nada suelto. Menos
//     de 1.500 MB en el iPhone simulado con la ventana abierta.
// El punto 2 está en repeticion-planos-dc6.mjs (y -2-, -3-). Que el resultado no cambia lo mira choques-av8.mjs (AV8.1), que corre la
// misma carrera con la capa y sin ella. Las medidas en el navegador, en docs/directo-tanda2.md.
import { gzipSync } from 'node:zlib';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { src, walk, openCrashes } from '../support/choques.mjs';

export default async function run({ server, assert, test }) {
  const { load, race, CRASH, close } = await openCrashes({ server, assert, bits: 8 }), MOTOR = '🔥 FALLO MOTOR V6', E = [{ id: 3, at: 3, ...CRASH }], bend = { circuit: 'interlagos', at: 0.09 };
  const { default: ReplayScreen } = await load('/src/components/ReplayScreen.tsx'), { menuPause } = await load('/src/utils/menuPause.ts'), app = src('src/App.tsx'), canvas = src('src/components/RaceCanvas.tsx'), measured = src('docs/directo-tanda2.md');
  const seen = r => r.log.filter(x => x.inset), first = r => r.log.find(x => x.replay), long = r => r.log.filter(x => x.replay).length / 30;

  await test('DC6.1: cuándo sale', async () => {
    const all = { accidente: [{ events: E }, 'Accidente contra muro'], avería: [{ events: [{ id: 3, at: 3, reason: MOTOR }] }, 'Fallo motor V6'], trompo: [{ ...bend, events: [{ id: 3, at: 3, kind: 'trompo', sec: 9 }] }, 'Trompo'], salida: [{ ...bend, events: [{ id: 3, at: 3, kind: 'salida', sec: 9 }] }, 'Salida de pista'] }, bad = [];
    for (const [name, [o, cause]] of Object.entries(all)) { const r = await race({ seconds: 15, ...o }), x = first(r); if (r.played.length !== 1 || x?.replay.carId !== r.id(3) || x.replay.cause !== cause || x.replay.own || long(r) > 8.1 || long(r) < 5) bad.push(`${name}: ${r.played.length}, ${x?.replay.cause}, ${long(r).toFixed(1)} s`); if (r.log.some(y => y.view || y.run > 0.1 && y.time === r.log[r.log.indexOf(y) - 1]?.time)) bad.push(`${name}: cambia la cámara o para la carrera`); }
    assert(!bad.length, 'DC6: el accidente, la salida, el trompo y la avería de un rival tienen su ventana, sin parar la carrera ni cambiar la cámara', bad.join(' · '));
    const speeds = []; for (const speed of [1, 2, 4, 8]) { const r = await race({ events: E, seconds: 14, speed }); speeds.push(r.played.length); } assert(speeds.join() === '1,1,1,0', 'DC6: sale a ×1, ×2 y ×4, y no a ×8', speeds.join());
    const pair = await race({ events: [...E, { id: 9, at: 4, reason: MOTOR }], seconds: 24 }), spans = pair.played.map(s => [pair.log.find(x => x.replay === s).run, pair.log.findLast(x => x.replay === s).run]);
    assert(pair.played.length === 2 && spans[1][0] > spans[0][1] && pair.played[1].carId === pair.id(9), 'DC6: de una en una: la segunda espera a que acabe la primera', JSON.stringify(spans));
    const crowd = await race({ events: [3, 5, 7, 9, 11].map((id, i) => ({ id, at: 3 + i * 0.4, reason: MOTOR })), seconds: 40 }), late = crowd.played.length; assert(late >= 2 && late < 5 && crowd.log.at(-1).replay === null && !crowd.log.at(-1).hold, 'DC6: la que lleva 20 s esperando ya no sale', String(late));
    const none = {}; for (const [name, o] of [['al simular, en la celebración o con la carrera acabada', { busy: true }], ['un toque', { ...bend, gap: 7, events: [{ id: 3, at: 3, kind: 'toque', sec: 6 }] }]]) { const r = await race({ events: E, seconds: 10, ...o }); none[name] = r.played.length + r.cuts.filter(Boolean).length; } const wall = src('src/scene3d/wallLayer.ts');
    assert(Object.values(none).every(n => n === 0) && /busy: base\.view !== null \|\| run\.hold \|\| Boolean\(slow\.finished\) \|\| Boolean\(link\?\.quiet\)/.test(wall) && /quiet: autoRace !== null/.test(app), 'DC6: no sale al simular, en la celebración ni en el podio, y tampoco por un toque', JSON.stringify(none));
  });

  await test('DC6.3: la ventana', async () => {
    const r = await race({ events: E, seconds: 9 }), show = first(r).replay, html = renderToStaticMarkup(createElement(ReplayScreen, { show, onClose() {}, onAgain() {} })), css = src('src/components/ReplayScreen.module.css'), screen = src('src/components/ReplayScreen.tsx'), who = r.order[2].driver;
    assert(html.includes('Repetición') && html.includes(who.code) && html.includes('Accidente contra muro') && /<canvas/.test(html), 'DC6: dice «Repetición», el piloto y qué le ha pasado', html.replace(/<[^>]+>/g, ' '));
    assert(/data-replay-close/.test(html) && /\.close \{[^}]*width: var\(--toque\); height: var\(--toque\)/.test(css) && /key === 'Escape'/.test(screen), 'DC6: se cierra con un botón de 44 px o con Escape');
    const shut = await race({ events: E, seconds: 9, closeAt: 6 }); assert(shut.played.length === 1 && shut.log.filter(x => x.run > 6.05).every(x => !x.replay && !x.inset && !x.hold), 'DC6: al cerrarla no vuelve');
    // El aviso de abandono espera desde que llega la noticia y, al abrirse la ventana, se cierra: ya lo cuenta ella.
    const known = r.log.findIndex(x => x.run >= 3.04), opens = r.log.findIndex(x => x.replay); assert(r.log.slice(known, opens + 30).every(x => x.hold) && /\{!partyCut && <DnfNotificationModal/.test(app) && /ownLuckEvent && activeLuckEvent && !partyCut && \(/.test(app) && /dnf_\$\{next\.carId\}_`\)\) dismissDnf\(\)/.test(app), 'DC6: el aviso de abandono va dentro de la ventana, y el dado espera');
    assert(/data-repeticion=\{replay/.test(app) && /\[data-repeticion\]/.test(src('src/components/RaceFlagsHUD.module.css')), 'DC6: el cartel del Safety Car se recoge arriba mientras hay repetición');
    const rows = ['320 × 640', '402 × 874', '874 × 402', '1440 × 900'].filter(s => !new RegExp(`\\| ${s} \\| sí \\| sí \\|`).test(measured)); assert(!rows.length, 'DC6: medida en el juego a cuatro tamaños: no tapa el minimapa ni ningún botón, y nada la tapa (docs/directo-tanda2.md)', rows.join(', '));
  });

  await test('DC6.4: tu coche', async () => {
    const O = { own: true, events: [{ id: 1, at: 3, ...CRASH }] }, r = await race({ ...O, seconds: 22, againAt: 15, closeAt: 20 }), on = r.log.filter(x => x.replay), stops = on[0]?.run;
    assert(r.played.length === 1 && on[0].replay.own && stops - 3 > 1.5 && stops - 3 < 3.5 && on.slice(1).every(x => x.view && x.time === on[1].time) && !r.insets.length && r.links.filter(Boolean).every(l => l.own), 'DC6: tu accidente se ve entero, y a los pocos segundos la carrera se para y la repetición ocupa la pista', JSON.stringify([stops, on.length]));
    const at = run => r.log.find(x => x.run >= run); assert(at(14).k === 1 && at(14).replay && at(15.1).k < 0.1 && at(19).k > 0.4, 'DC6: al acabar se queda en la última imagen, y «Ver otra vez» la repite', JSON.stringify([at(14).k, at(15.1).k, at(19).k]));
    const after = r.log.filter(x => x.run > 20.1); assert(after.every(x => !x.replay && !x.view) && after.at(-1).time > after[0].time && r.links.at(-1) === null, 'DC6: «Seguir la carrera» la quita y la carrera sigue');
    for (const [name, o] of [['una avería', { events: [{ id: 2, at: 3, reason: MOTOR }] }], ['un trompo del que sigues', { ...bend, events: [{ id: 2, at: 3, kind: 'trompo', sec: 9 }] }], ['una salida', { ...bend, events: [{ id: 2, at: 3, kind: 'salida', sec: 9 }] }]]) { const x = await race({ own: true, seconds: 8, ...o }); assert(x.played.length === 1 && x.played[0].own, `DC6: también con ${name}`); }
    const both = await race({ own: true, events: [{ id: 9, at: 2.5, reason: MOTOR }, { id: 1, at: 6, ...CRASH }], seconds: 11 }); assert(both.played.length === 2 && both.played[1].own && !both.log.at(-1).inset, 'DC6: la de tu coche no espera a la de un rival');
    const html = renderToStaticMarkup(createElement(ReplayScreen, { show: on[0].replay, onClose() {}, onAgain() {} })), css = src('src/components/ReplayScreen.module.css');
    assert(/Seguir la carrera/.test(html) && /Ver otra vez/.test(html) && /\.screen \{[^}]*pointer-events: none/.test(css) && /\.buttons button \{[^}]*min-height: 52px/.test(css), 'DC6: «Seguir la carrera» y «Ver otra vez» están siempre a la vista y no tapan el muro');
    // La pausa es la misma que la de los menús: respeta la que ya hubiera, y con invitados no hay.
    const opened = menuPause({ open: true, paused: false, held: false, guests: false }), already = menuPause({ open: true, paused: true, held: false, guests: false });
    assert(opened.pause === true && menuPause({ open: false, paused: true, held: opened.held, guests: false }).pause === false && already.pause === undefined && menuPause({ open: false, paused: true, held: already.held, guests: false }).pause === undefined && /raceMenuOpen \|\| leaveAsk \|\| Boolean\(replay\?\.own\)/.test(app), 'DC6: al seguir, la carrera sigue como iba; si ya estaba en pausa, sigue en pausa');
    const guests = await race({ ...O, own: false, seconds: 10 }); assert(guests.played.length === 1 && !guests.played[0].own && seen(guests).length > 50 && !guests.log.some(x => x.view) && /own: sharedRef\.current\?\.players\.some\(p => p\.uid !== sharedRef\.current\?\.hostUid\) \? \[\]/.test(app), 'DC6: en una sala con invitados no se para: solo la ventana');
  });

  await test('DC6.5: el ajuste y los demás casos', async () => {
    const settings = src('src/components/SettingsScreen.tsx'), { CRASH_SHOTS_KEY } = await load('/src/settings/crashShots.ts'); assert(/label="Repeticiones"/.test(settings) && !/Toma de los accidentes/.test(settings) && CRASH_SHOTS_KEY === 'f1sim.toma-accidentes', 'DC6: «Repeticiones: Sí / No» sustituye a «Toma de los accidentes» y respeta lo elegido');
    const off = await race({ events: E, seconds: 9, setting: 'no' }), mine = await race({ own: true, events: [{ id: 1, at: 3, ...CRASH }], seconds: 9, setting: 'no' }); assert([off, mine].every(r => !r.played.length && !r.cuts.some(Boolean) && !r.links.some(Boolean)), 'DC6: con «No» no hay ventana ni pausa');
    const still = await race({ events: E, seconds: 14, still: true }), views = new Set(seen(still).map(x => JSON.stringify([x.inset.view, x.inset.timeSec]))); assert(still.played.length === 1 && still.played[0].still && views.size === 1 && !seen(still).some((x, i, all) => i && x.run - all[i - 1].run < 0.4), 'DC6: con «reducir movimiento» sale una imagen fija', String(views.size));
    const importers = walk('src').filter(f => /\.tsx?$/.test(f) && /import\('[^']*\/replayLayer'\)/.test(src(f))); assert(importers.join() === 'src/scene3d/wallLayer.ts', 'DC6: en la vista 2D todo sigue como hoy', importers.join());
    const far = []; for (const o of [{ events: E }, { events: [{ id: 3, at: 3, reason: MOTOR }] }, { ...bend, events: [{ id: 3, at: 3, kind: 'trompo', sec: 9 }] }]) far.push((await race({ seconds: 9, shared: true, ...o })).played.length); assert(far.join() === '1,1,0', 'DC6: un invitado ve la de accidentes y averías, y la de un trompo no', far.join());
  });

  await test('DC6.6: fluidez', async () => {
    const plain = await race({ events: E, seconds: 13 }), slots = r => { const on = r.log.filter(x => x.replay), i = on.map(x => Boolean(x.inset)); return i.filter(Boolean).length / i.length; };
    assert(plain.slowest < 50 && slots(plain) > 0.95, 'DC6: preparar y abrir la ventana no para la imagen más de 50 ms', `${plain.slowest.toFixed(1)} ms, ${slots(plain).toFixed(2)}`);
    const real = globalThis.window; globalThis.window = { matchMedia: () => ({ matches: true }) }; let phone; try { phone = await race({ events: E, seconds: 13 }); } finally { if (real === undefined) delete globalThis.window; else globalThis.window = real; }
    const on = phone.log.map(x => Boolean(x.inset)); assert(slots(phone) <= 0.5 && slots(phone) > 0.4 && !on.some((v, i) => v && on[i + 1]), 'DC6: en el móvil la ventana se pinta como mucho un fotograma de cada dos', slots(phone).toFixed(2));
    const tight = await race({ events: E, seconds: 13, drag: 1.5 }); assert(slots(tight) < 0.45, 'DC6: si el juego va justo, se frena la ventana antes que la carrera', slots(tight).toFixed(2));
    assert(/wallRef\.current\?\.yielding/.test(canvas), 'DC6: mientras la ventana aún puede frenarse, no se baja la calidad de la carrera');
    const fps = /Fotogramas de la carrera con la ventana abierta, en ordenador: \*\*(\d+) %\*\*/.exec(measured), gasp = /Parón más largo al abrir la ventana: \*\*([\d,]+) ms\*\*/.exec(measured); assert(fps && Number(fps[1]) >= 90 && gasp && Number(gasp[1].replace(',', '.')) <= 50, 'DC6: medido en el juego: la carrera mantiene el 90 % de sus fotogramas y abrirla no la para más de 50 ms (docs/directo-tanda2.md)', JSON.stringify([fps?.[1], gasp?.[1]]));
  });

  await test('DC6.7: peso y memoria', async () => {
    const own = ['src/simulation/Replay.ts', 'src/scene3d/replayCamera.ts', 'src/scene3d/replayLayer.ts', 'src/components/ReplayScreen.tsx'], names = new Set(own.map(f => f.split('/').pop().replace(/\.tsx?$/, ''))), { build } = await import('vite'), root = process.cwd().replace(/\\/g, '/');
    const outs = await Promise.all(['src/scene3d/replayLayer.ts', 'src/components/ReplayScreen.tsx'].map(entry => build({ configFile: false, logLevel: 'error', publicDir: false, esbuild: { jsx: 'automatic' }, build: { write: false, target: 'es2022', modulePreload: false, rollupOptions: { input: `${root}/${entry}`, preserveEntrySignatures: 'strict', external: i => !names.has(i.split(/[\\/]/).pop().replace(/\.tsx?$/, '')) && !/\.css$/.test(i) } } }))), kb = outs.flat().flatMap(o => o.output).filter(o => o.type === 'chunk').reduce((a, o) => a + gzipSync(o.code).length, 0) / 1024;
    const leaks = walk('src').filter(f => /\.tsx?$/.test(f) && !own.includes(f)).filter(f => src(f).split('\n').some(l => /^import (?!type)/.test(l) && [...names].some(n => new RegExp(`/${n}['"]`).test(l)))); assert(kb > 2 && kb <= 12 && !leaks.length, 'DC6: en su propio trozo, 12 KB comprimidos como mucho', `${kb.toFixed(1)} KB ${leaks.join()}`);
    const r = await race({ events: E, seconds: 14 }), left = () => r.stage.children.filter(o => /^(choque|repeticion)-/.test(o.name)).map(o => o.name); const during = r.added.some(o => o.name === 'repeticion-polvo'), closed = left().includes('repeticion-polvo'); r.layer.dispose(); assert(during && !closed && !left().length && r.freed.size === r.made.size, 'DC6: al cerrarla no queda nada suelto', `${r.freed.size} de ${r.made.size}, ${left().join()}`);
    const again = await race({ events: E, seconds: 30, clearAt: 2 }), gone = again.log.at(-1); assert(!gone.pieces.length && !gone.wing, 'DC6: los trozos que esperaban a la repetición también se recogen');
    const mem = /Memoria en el iPhone simulado, con la ventana de la repetición abierta: \*\*([\d.]+) MB\*\*/.exec(measured); assert(mem && Number(mem[1].replace('.', '')) < 1500, 'DC6: menos de 1.500 MB en el iPhone simulado con la ventana abierta (docs/directo-tanda2.md)', mem?.[1] ?? 'sin medir');
  });
  close();
}
