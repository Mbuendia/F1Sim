// PF4 — Calidad automática según el dispositivo (Sprint 8). Contrato escrito el 29/10/2026 en el modo sin permisos que
// pide el usuario ese día (opción recomendada en cada decisión).
//  1. Tres niveles (alto, medio y bajo) que fijan la resolución máxima, las sombras, el suavizado de bordes y desde qué
//     tamaño se pinta el coche completo; cada nivel gasta menos que el anterior. Alto es lo de hoy.
//  2. El nivel lo elige el dispositivo: escritorio con memoria y procesador sobrados, alto; escritorio justo o móvil,
//     medio; móvil justo, bajo. Sin datos de memoria, alto en escritorio y medio en móvil.
//  3. Se puede ajustar en Ajustes → Gráficos: Automática (por defecto), Alta, Media o Baja; se guarda en el dispositivo.
//  4. En automático baja solo si los fotogramas caen: de alto a medio con 5 s seguidos por debajo de 45 fps y de medio a
//     bajo con 5 s por debajo de 28; tras empezar o tras un cambio, 5 s de gracia; nunca sube solo (no oscila). Con un
//     nivel elegido a mano no cambia.
//  5. La carrera 3D lo aplica: resolución, sombras y corte del coche completo, y vigila los fotogramas.
// Bajar de nivel en plena carrera no para la pantalla (contrato aprobado por el usuario el 22/12/2026):
//  6. El nivel nuevo se prepara en segundo plano mientras se sigue pintando con el anterior. Ningún fotograma espera a la
//     tarjeta gráfica, nunca se compilan más de dos programas a la vez y, cuando entra el nivel (y en el corte de cámara
//     siguiente), no queda nada por compilar. De noche, de alto a medio; de día, de medio a bajo.
//  7. Queda bien puesto: sombras, resplandor de la noche, luz del hotel de Yas Marina y desde qué tamaño se pinta el coche
//     completo, como si la carrera hubiera empezado en ese nivel. Al empezar se pone al momento; si llega otra bajada a
//     medias, manda la última; si el navegador quita el contexto gráfico a medias, vuelve pintando con el nivel nuevo.
//     (Añadido al hacerlo: si a medias desaparece algo que se estaba preparando, el nivel entra igual.)
//  8. Mientras se prepara, el vigilante no cuenta segundos: no baja dos veces seguidas y los 5 s de gracia empiezan cuando
//     el nivel ya está puesto.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { graphicsCard } from '../support/webgl.mjs';

export default async function run({ server, assert, test }) {
  const load = p => server.ssrLoadModule(p);
  const qP = load('/src/settings/quality.ts'); qP.catch(() => {});
  const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };

  await test('PF4.1: tres niveles', async () => {
    const q = await qP;
    const { alto, medio, bajo } = q.QUALITY_PROFILES;
    assert(alto.pixelRatioMax === 1.5 && alto.shadowMapSize === 2048 && alto.antialias === true && alto.fullCarPx === 150, 'PF4: alto es lo de hoy (resolución ×1,5, sombras 2048, suavizado, coche completo desde 150 px)', JSON.stringify(alto));
    assert(alto.pixelRatioMax >= medio.pixelRatioMax && medio.pixelRatioMax >= bajo.pixelRatioMax && bajo.pixelRatioMax === 1, 'PF4: la resolución baja con el nivel (bajo, ×1)');
    assert(alto.shadowMapSize > medio.shadowMapSize && medio.shadowMapSize > 0 && bajo.shadowMapSize === 0, 'PF4: sombras 2048, menos en medio y ninguna en bajo');
    assert(alto.fullCarPx < medio.fullCarPx && bajo.fullCarPx === Infinity, 'PF4: el coche completo sale menos en medio y nunca en bajo');
    assert(bajo.antialias === false, 'PF4: sin suavizado de bordes en bajo');
  });

  await test('PF4.2: el dispositivo elige', async () => {
    const q = await qP;
    assert(q.recommendedQuality({ mobile: false, deviceMemory: 16, cores: 12 }) === 'alto', 'PF4: escritorio sobrado, alto');
    assert(q.recommendedQuality({ mobile: false, deviceMemory: 4, cores: 8 }) === 'medio' && q.recommendedQuality({ mobile: false, deviceMemory: 8, cores: 4 }) === 'medio', 'PF4: escritorio justo (4 GB o 4 núcleos), medio');
    assert(q.recommendedQuality({ mobile: true, deviceMemory: 8, cores: 8 }) === 'medio', 'PF4: móvil, medio');
    assert(q.recommendedQuality({ mobile: true, deviceMemory: 3, cores: 8 }) === 'bajo' && q.recommendedQuality({ mobile: true, deviceMemory: 8, cores: 4 }) === 'bajo', 'PF4: móvil justo, bajo');
    assert(q.recommendedQuality({ mobile: false, deviceMemory: undefined, cores: undefined }) === 'alto' && q.recommendedQuality({ mobile: true, deviceMemory: undefined, cores: undefined }) === 'medio', 'PF4: sin datos, alto en escritorio y medio en móvil');
  });

  await test('PF4.3: Ajustes', async () => {
    const q = await qP;
    const s = memory();
    assert(q.readQuality(s) === 'auto', 'PF4: automática por defecto');
    q.writeQuality(s, 'bajo');
    assert(q.readQuality(s) === 'bajo' && s.getItem(q.QUALITY_KEY) === 'bajo', 'PF4: se guarda en el dispositivo');
    s.setItem(q.QUALITY_KEY, 'ultra');
    assert(q.readQuality(s) === 'auto', 'PF4: un valor raro vuelve a automática');
    assert(q.effectiveQuality('auto', { mobile: true, deviceMemory: 2, cores: 4 }) === 'bajo' && q.effectiveQuality('alto', { mobile: true, deviceMemory: 2, cores: 4 }) === 'alto', 'PF4: en automática decide el dispositivo; a mano, lo elegido');
    const SettingsScreen = (await load('/src/components/SettingsScreen.tsx')).default;
    const html = renderToStaticMarkup(createElement(SettingsScreen, { onBack: () => {}, storage: memory() }));
    assert(/name="ajustes-calidad"/.test(html) && ['Automática', 'Alta', 'Media', 'Baja'].every(l => html.includes(l)), 'PF4: Ajustes → Gráficos tiene la calidad (Automática, Alta, Media, Baja)');
  });

  await test('PF4.4: baja sola si caen los fotogramas', async () => {
    const q = await qP;
    const g = q.createQualityGovernor({ start: 'alto', auto: true });
    const feed = (fps, n) => { let last = null; for (let i = 0; i < n; i++) last = g.second(fps) ?? last; return last; };
    assert(feed(20, 5) === null && g.level === 'alto', 'PF4: los 5 primeros segundos son de gracia');
    assert(feed(40, 4) === null && g.level === 'alto', 'PF4: 4 s malos no bastan');
    assert(feed(60, 1) === null && feed(40, 4) === null && g.level === 'alto', 'PF4: un segundo bueno corta la racha');
    assert(feed(40, 1) === 'medio' && g.level === 'medio', 'PF4: 5 s seguidos por debajo de 45 fps pasan a medio');
    assert(feed(20, 5) === null && g.level === 'medio', 'PF4: tras el cambio, 5 s de gracia otra vez');
    assert(feed(30, 10) === null && g.level === 'medio', 'PF4: en medio, 30 fps aguantan (el corte es 28)');
    assert(feed(25, 5) === 'bajo' && g.level === 'bajo', 'PF4: 5 s por debajo de 28 fps pasan a bajo');
    assert(feed(60, 60) === null && g.level === 'bajo', 'PF4: nunca sube solo');
    const manual = q.createQualityGovernor({ start: 'alto', auto: false });
    let changed = null; for (let i = 0; i < 30; i++) changed = manual.second(10) ?? changed;
    assert(changed === null && manual.level === 'alto', 'PF4: con un nivel elegido a mano no cambia');
  });

  await test('PF4.5: la carrera 3D lo aplica', async () => {
    const d = await load('/src/scene3d/carDots.ts');
    assert(d.carLevel(200, 25, undefined, 250) === 'ligero' && d.carLevel(260, 20, undefined, 250) === 'completo' && d.carLevel(5000, 2, undefined, Infinity) === 'ligero', 'PF4: el corte del coche completo depende del nivel');
    const scene = readFileSync('src/scene3d/RaceScene3D.ts', 'utf8');
    const canvas = readFileSync('src/components/RaceCanvas.tsx', 'utf8');
    assert(/setQuality\(/.test(scene) && /shadowMapSize/.test(scene), 'PF4: la escena 3D cambia sombras y corte con setQuality');
    assert(/createQualityGovernor\(/.test(canvas) && /pixelRatioMax/.test(canvas), 'PF4: la carrera vigila los fotogramas y limita la resolución según el nivel');
  });

  // --- Bajar de nivel en plena carrera: la escena 3D de verdad, pintada en una tarjeta gráfica simulada que tarda en compilar ---
  const SKY = { noche: { mode: 'focos', dx: 0.6, dy: 0.8, length: 0.25, alpha: 0.25 }, dia: { mode: 'sol', dx: 0.6, dy: 0.8, length: 1, alpha: 0.35 } };
  const simP = load('/src/simulation/RaceSimulation.ts').then(m => { const sim = new m.RaceSimulation('yas-marina'); return { track: sim.activeTrack, car: sim.cars[0] }; }); simP.catch(() => {});

  /** Un poco de todo lo que lleva el circuito: con y sin luces, transparente de doble cara, con varios materiales, lejos, escondido y que solo da sombra. */
  const props = (at, far) => {
    const root = new THREE.Group(), box = new THREE.BoxGeometry(2, 2, 2), add = (name, material, x, y = at.y + 4, z = at.z + 1) => { const m = new THREE.Mesh(box, material); m.name = name; m.position.set(x, z, y); m.castShadow = m.receiveShadow = true; root.add(m); return m; };
    add('pared', new THREE.MeshStandardMaterial(), at.x);
    add('visera', new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.5, side: THREE.DoubleSide, flatShading: true }), at.x + 3);
    add('letrero', new THREE.MeshBasicMaterial(), at.x - 3);
    add('caja', [new THREE.MeshLambertMaterial(), new THREE.MeshPhongMaterial(), new THREE.MeshLambertMaterial({ flatShading: true }), new THREE.MeshPhongMaterial({ flatShading: true }), new THREE.MeshPhysicalMaterial(), new THREE.MeshToonMaterial()], at.x + 6);
    add('lejano', new THREE.MeshPhysicalMaterial({ sheen: 1 }), far.x, far.y, 1);
    const shade = add('solo sombra', new THREE.MeshPhysicalMaterial({ iridescence: 1 }), at.x - 9), hidden = add('escondido', new THREE.MeshPhysicalMaterial({ clearcoat: 1 }), at.x - 6);
    shade.layers.set(1);
    return { root, hidden, shade };
  };

  /** Una carrera que se está pintando: `paint` pinta un fotograma y `drop` baja de nivel y pinta hasta que entra. */
  const onTrack = async (level, { circuitId = null, light = 'noche', carPx = 178 } = {}) => {
    const { RaceScene3D } = await load('/src/scene3d/RaceScene3D.ts'), { QUALITY_PROFILES } = await qP, { track, car } = await simP;
    const card = graphicsCard({ compileFrames: 5 }).install(), scene = RaceScene3D.create(true);
    scene.setQuality(QUALITY_PROFILES[level]);
    // Sin servidor no llegan los modelos. Cada nivel los pide en su ruta: three.js espera para siempre a una descarga repetida que ya falló.
    if (circuitId) await scene.load(track, circuitId, `/${level}/`);
    // `far`, un punto del circuito a espaldas de la cámara de cerca: lo que hay allí no se ve hasta el corte.
    const at = { x: car.worldX, y: car.worldY, z: scene.carHeight(car) }, far = track.points.reduce((a, p) => (p.x + p.y < a.x + a.y ? p : a)), { root, hidden, shade } = props(at, far), lamp = { x: at.x, y: at.y + 12, z: 10, aim: at, intensity: 400 };
    scene.addPreRace(root);
    // La cámara, a la distancia a la que el coche mide `carPx` píxeles de largo (lienzo de 450 de alto, 45° de campo).
    const d = 5.4 * 450 / (2 * Math.tan(Math.PI / 8) * carPx) / Math.sqrt(2.09), views = {
      cerca: { position: { x: at.x - d, y: at.y - d, z: at.z + 0.3 * d }, target: at, fov: 45 },
      lejos: { position: { x: far.x - 60, y: far.y - 60, z: 40 }, target: { x: far.x, y: far.y, z: 0 }, fov: 45 },
    };
    let n = 0;
    const race = {
      card, scene, root, hidden, shade,
      paint(where = 'cerca') {
        card.nextFrame();
        scene.render({ cars: [car], safetyCar: null, view: views[where], sun: SKY[light], shadowRadius: 80, raceTimeSec: n++ / 60, wallLamps: circuitId ? null : Array(8).fill(lamp) }, 800, 450, 1);
        return { ...card.frame, picture: card.picture(), settling: scene.settling };
      },
      /** Lo que se ve de cada ajuste, según lo que ha pintado la tarjeta. */
      look() {
        const draws = card.frame.draws.filter(x => !x.corner), shadow = draws.map(x => /^lienzo (\d+)×\1 /.exec(x.key)?.[1]).find(Boolean);
        return { sombras: Number(shadow ?? 0), resplandor: draws.some(x => x.key.startsWith('lienzo 800×450')), hotel: draws.some(x => /pointLights\[ [1-9]/.test(x.program.source)), coche: scene.carLevels.get(car.id) };
      },
      set: next => scene.setQuality(QUALITY_PROFILES[next]),
      drop(next, midway = () => {}, when = 3) {
        const before = race.paint(), frames = []; card.mostAtOnce = 0; race.set(next);
        do { if (frames.length === when) midway(); frames.push(race.paint()); } while (frames.at(-1).picture === before.picture && frames.length < 3000);
        return { before, frames, entry: frames.at(-1), entered: frames.at(-1).picture !== before.picture, mostAtOnce: card.mostAtOnce, look: race.look() };
      },
    };
    return race;
  };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), nothingLeft = f => !f.links && !f.waits.length && !f.first.length;
  const told = f => JSON.stringify({ encargados: f.links, esperas: f.waits.length, estrenos: f.first.length });

  // Yas Marina entera, con su hotel y sus farolas: una carrera de noche que baja de alto a medio y otra de día, de medio a bajo.
  const yasP = (async () => {
    const out = {};
    for (const [light, from, next] of [['noche', 'alto', 'medio'], ['dia', 'medio', 'bajo']]) {
      const race = await onTrack(from, { circuitId: 'yas-marina', light });
      race.paint('lejos'); race.paint('cerca'); race.hidden.visible = false; race.paint('cerca');
      const start = race.look();
      // A mitad de la preparación llega algo que aún no se ve (gente del box, una pieza que acaba de cargar).
      const late = new THREE.Mesh(new THREE.SphereGeometry(1), new THREE.MeshPhysicalMaterial({ clearcoat: 1, sheen: 1, flatShading: true })); late.visible = false; late.position.copy(race.hidden.position);
      const change = race.drop(next, () => race.scene.addPreRace(late));
      race.hidden.visible = late.visible = true; race.shade.layers.set(0);
      out[light] = { ...change, start, shown: race.paint('cerca'), cut: race.paint('lejos') };
    }
    return out;
  })(); yasP.catch(() => {});

  await test('PF4.6: el nivel nuevo entra sin parar la carrera', async () => {
    const yas = await yasP;
    for (const [name, c] of [['de noche, de alto a medio', yas.noche], ['de día, de medio a bajo', yas.dia]]) {
      assert(c.entered && c.frames.slice(0, -1).every(f => f.picture === c.before.picture), `PF4: ${name}: se sigue pintando con el nivel anterior hasta que entra el nuevo`, `${c.frames.length} fotogramas`);
      const waits = c.frames.flatMap(f => f.waits);
      assert(!waits.length, `PF4: ${name}: ningún fotograma espera a la tarjeta gráfica`, `${waits.length} esperas; en el peor, ${Math.max(...c.frames.map(f => f.waits.length))}`);
      assert(c.mostAtOnce >= 1 && c.mostAtOnce <= 2, `PF4: ${name}: como mucho dos programas compilándose a la vez`, String(c.mostAtOnce));
      assert(c.frames.every(f => f.first.length <= 1), `PF4: ${name}: cada programa nuevo se estrena en su propio fotograma`, `hasta ${Math.max(...c.frames.map(f => f.first.length))} en uno`);
      assert(nothingLeft(c.entry), `PF4: ${name}: al entrar el nivel no queda nada por compilar`, told(c.entry));
      assert(nothingLeft(c.shown), `PF4: ${name}: tampoco lo que estaba escondido o llegó a medias`, told(c.shown));
      assert(nothingLeft(c.cut), `PF4: ${name}: ni en el corte de cámara siguiente`, told(c.cut));
    }
  });

  await test('PF4.7: el nivel queda bien puesto', async () => {
    const yas = await yasP;
    const want = { alto: { sombras: 2048, resplandor: true, hotel: true, coche: 'completo' }, medioNoche: { sombras: 0, resplandor: false, hotel: false, coche: 'ligero' }, medioDia: { sombras: 1024, resplandor: false, hotel: false, coche: 'ligero' }, bajo: { sombras: 0, resplandor: false, hotel: false, coche: 'ligero' } };
    assert(same(yas.noche.start, want.alto) && same(yas.noche.look, want.medioNoche), 'PF4: de noche en Yas Marina, medio se queda sin sombras, sin resplandor, sin la luz del hotel y con el coche ligero a esa distancia', JSON.stringify([yas.noche.start, yas.noche.look]));
    assert(same(yas.dia.start, want.medioDia) && same(yas.dia.look, want.bajo), 'PF4: de día, medio lleva sombras de 1024 y bajo ninguna', JSON.stringify([yas.dia.start, yas.dia.look]));

    const started = {};
    for (const level of ['medio', 'bajo']) {
      const race = await onTrack(level, { carPx: 300 }), first = race.paint();
      for (let i = 0; i < 20; i++) race.paint();
      started[level] = { picture: first.picture, look: race.look() };
      assert(first.picture === race.paint().picture && !first.settling, `PF4: al empezar en ${level}, el nivel está puesto desde el primer fotograma`);
    }
    const ready = async () => { const race = await onTrack('alto', { carPx: 300 }); for (let i = 0; i < 3; i++) race.paint(); return race; };
    const dropped = (await ready()).drop('medio');
    assert(dropped.entry.picture === started.medio.picture && same(dropped.look, started.medio.look), 'PF4: tras bajar a medio se pinta lo mismo que empezando en medio', JSON.stringify(dropped.look));

    const twice = await ready(), last = twice.drop('medio', () => twice.set('bajo'));
    for (let i = 0; i < 200; i++) twice.paint();
    assert(last.entry.picture === started.bajo.picture && same(twice.look(), started.bajo.look) && started.bajo.look.coche !== started.medio.look.coche, 'PF4: si llega otra bajada a medias, manda la última', JSON.stringify(twice.look()));
    assert(last.frames.every(f => !f.waits.length), 'PF4: con dos bajadas seguidas, tampoco espera ningún fotograma');

    const gone = await ready(), after = [gone.drop('medio', () => { gone.root.removeFromParent(); for (const m of gone.root.children) for (const material of [m.material].flat()) material.dispose(); }, 25).entry];
    while (after.at(-1).settling && after.length < 3000) after.push(gone.paint());
    assert(!after.at(-1).settling && same(gone.look(), started.medio.look) && after.every(f => !f.waits.length), 'PF4: si a medias desaparece algo que se estaba preparando, el nivel entra igual', `${after.length} fotogramas`);

    const lost = await ready();
    lost.set('medio'); for (let i = 0; i < 3; i++) lost.paint();
    lost.card.screen.dispatch('webglcontextlost');
    const dark = lost.paint();
    lost.card.screen.dispatch('webglcontextrestored');
    const back = lost.paint();
    assert(!dark.draws.length && back.picture === started.medio.picture && !back.settling, 'PF4: si el navegador quita el contexto gráfico a medias, vuelve pintando con el nivel nuevo', JSON.stringify(lost.look()));
  });

  await test('PF4.8: el vigilante espera a que el nivel esté puesto', async () => {
    const q = await qP, yas = await yasP;
    const g = q.createQualityGovernor({ start: 'alto', auto: true }), feed = (fps, n, settling) => { let last = null; for (let i = 0; i < n; i++) last = g.second(fps, settling) ?? last; return last; };
    assert(feed(20, 10) === 'medio', 'PF4: baja de alto a medio');
    assert(feed(5, 30, true) === null && g.level === 'medio', 'PF4: mientras el nivel se prepara no cuenta segundos malos');
    assert(feed(5, 5, false) === null && g.level === 'medio', 'PF4: los 5 s de gracia empiezan con el nivel ya puesto');
    assert(feed(5, 5, false) === 'bajo', 'PF4: y después vuelve a vigilar');
    for (const c of [yas.noche, yas.dia]) assert(c.frames.slice(0, -1).every(f => f.settling === true) && c.entry.settling === false && c.before.settling === false, 'PF4: la escena avisa de que hay un nivel preparándose, hasta que entra');
    assert(/governor\.second\(fps, scene3d\.settling\)/.test(readFileSync('src/components/RaceCanvas.tsx', 'utf8')), 'PF4: la carrera se lo dice al vigilante');
  });
  delete globalThis.document;
}
