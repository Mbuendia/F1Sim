// AV4 — Podio 3D (Sprint 21). Contrato aprobado por el usuario el 19/12/2026 («Sí, empieza AV4»), con la maqueta
// docs/design/av4-podio/index.html y las cuatro decisiones recomendadas: un solo piloto para la previa y el podio (con
// las animaciones de la ceremonia y la gorra nueva), desenfoque de tele solo en pantallas grandes, los modelos en la
// instalación y la cabecera «F-UNO».
//  1. Trozo propio: la escena 3D se carga al abrir la ventana (import dinámico) y el paquete principal sigue con su
//     límite de 85 KB.
//  2. Los tres primeros, en su sitio (2-1-3) y con los colores de su equipo.
//  3. Guion: saludo (0 a 3,4 s), trofeos del 1.º al 3.º cada 0,9 s, champán desde 8,2 s; los botones de la ventana
//     funcionan desde el principio.
//  4. Reducir movimiento: foto fija con los trofeos, sin confeti, sin champán y sin cámara que se mueva.
//  5. Móvil: sin desenfoque y con la mitad de confeti y champán (260 y 260, 4 gotas por fotograma, frente a 520, 600 y
//     8); con la vista 2D elegida en Ajustes, el podio 2D.
//  6. Sin WebGL o si fallan los modelos: el podio de hoy, con los mismos resultados y botones.
//  7. Cabecera «F-UNO»; créditos de los modelos (los del juego y Rocketbox, MIT) en sus archivos; la instalación, en el
//     límite nuevo (nota notaAV4, aprobada por el usuario). [22/12/2026, autorizado por el usuario («o mejor quitalo»)] la instalación ya no tiene límite.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const text = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ');
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(d => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name).replace(/\\/g, '/')]));

/** Lo que hay dentro de un .glb: JSON, triángulos, nombres de sus piezas, animaciones y tamaño. */
function glbInfo(file) {
  const b = readFileSync(file), len = b.readUInt32LE(12), json = JSON.parse(b.slice(20, 20 + len).toString());
  let tris = 0;
  for (const mesh of json.meshes ?? []) for (const p of mesh.primitives) tris += (p.indices != null ? json.accessors[p.indices].count : json.accessors[p.attributes.POSITION].count) / 3;
  return { json, tris: Math.round(tris), kb: statSync(file).size / 1024, nodes: (json.nodes ?? []).map(n => n.name), clips: (json.animations ?? []).map(a => a.name) };
}

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const files = ['src/simulation/Podium.ts', 'src/components/Podium3D.tsx', 'src/scene3d/podiumScene.ts'];
  const exists = files.every(f => existsSync(f));
  const missing = () => assert(false, 'AV4: existen el guion del podio (Podium.ts), la parte 3D de la ventana (Podium3D.tsx) y la escena (podiumScene.ts)', files.filter(f => !existsSync(f)).join(', '));
  const P = exists ? await load('/src/simulation/Podium.ts') : null;
  const { PodiumModal, podiumView } = await load('/src/components/PodiumModal.tsx');
  const { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts');

  /** Los tres primeros de una carrera de Monza, con su hueco con el ganador. */
  const podiumCars = () => {
    const cars = new RaceSimulation('monza').cars.slice(0, 3);
    cars.forEach((c, i) => { c.currentPosition = i + 1; c.gapToLeaderSec = i * 2.481; });
    return cars;
  };
  const result = { status: 'provisional', endReason: null, rows: [], pointsTable: [], fastestLap: null, constructors: [], differences: [] };
  const modal = (props = {}) => renderToStaticMarkup(createElement(PodiumModal, { podiumCars: podiumCars(), result, onConfirmResult: () => {}, onRestart: () => {}, onGoHome: () => {}, homeLabel: 'VOLVER', ...props }));
  const name = c => `${c.driver.firstName} ${c.driver.lastName}`;

  await test('AV4.1: la escena 3D va en su propio trozo', async () => {
    if (!exists) return missing();
    const isTypes = line => /^import\s+type\b/.test(line);
    const sources = walk('src').filter(f => /\.(ts|tsx)$/.test(f));
    const importers = mod => sources.filter(f => src(f).split('\n').some(line => new RegExp(`^import\\s+[^;]*from\\s+['"][^'"]*/${mod}['"]`).test(line) && !isTypes(line)));
    const modal3d = importers('Podium3D'), scene = importers('podiumScene');
    const podium = src('src/components/PodiumModal.tsx');
    assert(modal3d.length === 0 && /import\('\.\/Podium3D'\)/.test(podium) && scene.every(f => f.endsWith('src/components/Podium3D.tsx')) && !/from 'three/.test(podium),
      'AV4: la parte 3D va en su propio trozo (la ventana del podio la carga con un import dinámico al abrirse) y solo ella importa la escena', JSON.stringify({ modal3d, scene }));
    const budget = JSON.parse(readFileSync('docs/perf/presupuesto.json', 'utf8'));
    assert(budget.limits.mainBundleKB === 85, 'AV4: el límite del paquete principal sigue en 85 KB (PF8.2 lo mide compilando)', String(budget.limits.mainBundleKB));
  });

  await test('AV4.2: los tres primeros, en su sitio y con los colores de su equipo', async () => {
    if (!exists) return missing();
    const cars = podiumCars(), lineup = P.podiumLineup(cars);
    const { carLivery } = await load('/src/data/liveries.ts');
    const want = [cars[1], cars[0], cars[2]];
    const right = lineup.length === 3 && lineup.map(e => e.place).join() === '2,1,3'
      && lineup.every((e, i) => e.driverName === name(want[i]) && e.teamName === want[i].team.name && e.primary === carLivery(want[i].team).primary && e.secondary === carLivery(want[i].team).secondary);
    assert(right, 'AV4: de izquierda a derecha, el 2.º, el 1.º y el 3.º, cada uno con el nombre y los colores (principal y secundario) de su equipo', JSON.stringify(lineup.map(e => [e.place, e.driverName, e.primary, e.secondary])));
    const Podium3D = (await load('/src/components/Podium3D.tsx')).default;
    const html = renderToStaticMarkup(createElement(Podium3D, { cars, gpName: "Gran Premio d'Italia", circuitName: 'Monza', onFail: () => {} }));
    const plates = [...html.matchAll(/<article[^>]*data-place="(\d)"[^>]*>([\s\S]*?)<\/article>/g)].map(m => ({ place: m[1], color: (m[0].match(/--eq:\s*([^;"]+)/) || [])[1], who: text(m[2]) }));
    assert(plates.map(p => p.place).join() === '2,1,3' && plates.every((p, i) => p.who.includes(name(want[i])) && p.color === carLivery(want[i].team).primary) && /<canvas/.test(html),
      'AV4: bajo la escena, las placas de los tres (2.º, 1.º y 3.º) con su nombre y el color de su equipo', JSON.stringify(plates));
    const stage = 'public/podio/podio.glb';
    const nodes = existsSync(stage) ? glbInfo(stage).nodes : [];
    assert(['sitio-1', 'sitio-2', 'sitio-3', 'trofeo-1', 'trofeo-2', 'trofeo-3', 'botella', 'cartel'].every(n => nodes.includes(n)),
      'AV4: el podio de Blender trae el sitio de cada uno, los tres trofeos, la botella y el cartel del Gran Premio', nodes.slice(0, 30).join(', '));
  });

  await test('AV4.3: el guion de la ceremonia y los botones desde el principio', async () => {
    if (!exists) return missing();
    const phases = [0, 3.39, 3.4, 8.19, 8.2, 30].map(t => P.podiumPhase(t));
    assert(phases.join() === 'saludo,saludo,trofeos,trofeos,champan,champan', 'AV4: saludo hasta 3,4 s, trofeos hasta 8,2 s y luego champán', phases.join());
    const at = [1, 2, 3].map(p => P.trophyAt(p));
    const beats = t => [1, 2, 3].map(p => { const b = P.podiumBeat(p, t); return `${b.clip}/${b.holds ?? '-'}`; }).join(' ');
    const script = {
      saludo: beats(1), primero: beats(3.5), segundo: beats(4.4), tercero: beats(5.3), champan: beats(9),
    };
    const ok = JSON.stringify(at.map(x => +x.toFixed(2))) === '[3.4,4.3,5.2]'
      && script.saludo === 'saludar/- saludar/- saludar/-'
      && script.primero === 'celebrar/trofeo aplaudir/- aplaudir/-'
      && script.segundo === 'celebrar/trofeo celebrar/trofeo aplaudir/-'
      && script.tercero === 'celebrar/trofeo celebrar/trofeo celebrar/trofeo'
      && script.champan === 'celebrar/botella celebrar/botella celebrar/botella';
    assert(ok, 'AV4: saludan al subir; el trofeo, del 1.º al 3.º cada 0,9 s (los demás aplauden); después, los tres con la botella', JSON.stringify({ at, script }));
    const driver = 'public/previa/piloto.glb';
    const clips = existsSync(driver) ? glbInfo(driver).clips : [];
    assert(['saludar', 'aplaudir', 'celebrar', 'quieto', 'andar'].every(c => clips.includes(c)), 'AV4: el piloto de la previa trae también las animaciones del podio (saludar, aplaudir y celebrar)', clips.join(', '));
    const html = modal({ view: '3d' });
    const buttons = [...html.matchAll(/<button[^>]*>[\s\S]*?<\/button>/g)].map(m => m[0]);
    const labels = buttons.map(text).join('|');
    assert(/Confirmar resultado/.test(labels) && /REPETIR CARRERA/.test(labels) && /VOLVER/.test(labels) && buttons.every(b => !/\sdisabled=""/.test(b)),
      'AV4: con el podio 3D, «Confirmar resultado», «Repetir carrera» y «Volver» están desde el principio, sin esperar a la ceremonia', labels);
  });

  await test('AV4.4: con «reducir movimiento», foto fija', async () => {
    if (!exists) return missing();
    const q = P.podiumQuality({ small: false, reduce: true });
    const still = [1, 2, 3].map(p => [0, 5, 20].map(t => { const b = P.podiumBeat(p, t, true); return `${b.clip}/${b.holds}`; }).join()).join(' ');
    assert(q.still === true && q.confetti === 0 && q.spray === 0 && still === Array(3).fill('celebrar/trofeo,celebrar/trofeo,celebrar/trofeo').join(' '),
      'AV4: con «reducir movimiento», los tres con su trofeo en alto, quietos, sin confeti ni champán y con la cámara fija', JSON.stringify({ q, still }));
    const ui = src('src/components/Podium3D.tsx');
    assert(/prefers-reduced-motion: reduce/.test(ui), 'AV4: la ventana mira la preferencia «reducir movimiento» del sistema');
  });

  await test('AV4.5: en el móvil, menos; con la vista 2D, el podio 2D', async () => {
    if (!exists) return missing();
    const big = P.podiumQuality({ small: false, reduce: false }), small = P.podiumQuality({ small: true, reduce: false });
    const pick = q => ({ dof: q.dof, confetti: q.confetti, spray: q.spray, perFrame: q.perFrame });
    assert(JSON.stringify(pick(big)) === '{"dof":true,"confetti":520,"spray":600,"perFrame":8}' && JSON.stringify(pick(small)) === '{"dof":false,"confetti":260,"spray":260,"perFrame":4}',
      'AV4: en pantalla grande, desenfoque de tele, 520 papelitos y 600 gotas por botella (8 por fotograma); en el móvil, sin desenfoque y la mitad (260, 260 y 4)', JSON.stringify({ big: pick(big), small: pick(small) }));
    const screens = [{ width: 390, height: 844, coarse: true }, { width: 844, height: 390, coarse: true }, { width: 1024, height: 1366, coarse: true }, { width: 1280, height: 800, coarse: false }, { width: 1920, height: 1080, coarse: false }].map(s => P.podiumSmallScreen(s));
    assert(screens.join() === 'true,true,true,false,false', 'AV4: cuenta como pantalla pequeña la de un teléfono o tableta (táctil); la de un ordenador, no', screens.join());
    const views = [['3d', true], ['2d', true], ['3d', false], ['2d', false]].map(([v, gl]) => podiumView(v, gl));
    assert(views.join() === '3d,2d,2d,2d', 'AV4: el podio 3D sale solo con la vista 3D elegida y WebGL; con la vista 2D, el podio de hoy', views.join());
  });

  await test('AV4.6: sin WebGL o sin modelos, el podio de hoy', async () => {
    const cars = podiumCars();
    const flat = modal({ view: '2d' }), deep = modal({ view: '3d' }), plain = modal();
    const today = html => /podiumStage/.test(html) && /data-car-silhouette|f1-car-silhouette/.test(html) && cars.every(c => text(html).includes(name(c)));
    const same = html => ['Confirmar resultado', 'REPETIR CARRERA', 'VOLVER'].every(l => text(html).includes(l));
    assert(today(flat) && today(plain) && !/podiumStage/.test(deep) && [flat, deep, plain].every(same),
      'AV4: con la vista 2D (o sin WebGL, como al dibujarla fuera del navegador) sale el podio de hoy; con la 3D, la escena; en los dos, la misma clasificación y botones');
    if (!exists) return missing();
    const { createPodiumScene } = await load('/src/scene3d/podiumScene.ts');
    const fail = await createPodiumScene({}, { base: '/F1Sim/', lineup: P.podiumLineup(cars), gpName: 'GP', circuitName: 'Monza', quality: P.podiumQuality({ small: false, reduce: false }),
      load: () => Promise.reject(new Error('sin conexión')) }).then(() => 'abierta', e => `falla: ${e.message}`);
    const ui = src('src/components/Podium3D.tsx'), podium = src('src/components/PodiumModal.tsx');
    assert(/^falla/.test(fail) && /onFail\(\)/.test(ui) && /onFail=\{/.test(podium), 'AV4: si no llegan los modelos (o falla la escena), la ventana vuelve al podio de hoy', fail);
  });

  await test('AV4.7: cabecera F-UNO, créditos de los modelos e instalación', async () => {
    const flat = modal({ view: '2d' }), deep = modal({ view: '3d' });
    assert([flat, deep].every(h => text(h).includes('F-UNO')) && !/FORMULA 1/i.test(src('src/components/PodiumModal.tsx')),
      'AV4: la cabecera de la ventana dice «F-UNO» (no la marca de verdad)');
    const stage = 'public/podio/podio.glb', driver = 'public/previa/piloto.glb';
    if (!existsSync(stage) || !existsSync(driver)) return assert(false, 'AV4: el podio está en public/podio/ y el piloto en public/previa/', [stage, driver].filter(f => !existsSync(f)).join(', '));
    const s = glbInfo(stage), d = glbInfo(driver);
    const sx = JSON.stringify(s.json.asset?.extras ?? {}), dx = JSON.stringify(d.json.asset?.extras ?? {});
    assert(/F1Sim/.test(sx) && /podio-av4\/podio\.py/.test(sx) && /Rocketbox/.test(dx) && /MIT/.test(dx) && /podio/i.test(dx),
      'AV4: cada modelo dice en el archivo de dónde sale: el podio, del juego (scripts/blender/podio-av4/podio.py); el piloto, de Rocketbox (MIT), también para el podio', `${sx.slice(0, 160)} · ${dx.slice(0, 200)}`);
    assert(s.tris <= 10000 && s.kb <= 150 && d.kb <= 540, 'AV4: el podio, hasta 10.000 triángulos y 150 KB; el piloto, en el límite de la previa (540 KB)', JSON.stringify({ podio: [s.tris, Math.round(s.kb)], piloto: Math.round(d.kb) }));
    const offline = src('scripts/vite-offline.mjs');
    const lazyLine = offline.split('\n').find(line => line.includes('? lazy : core')) ?? '';
    assert(lazyLine && !/'podio\//.test(lazyLine), 'AV4: el podio se guarda al instalar (no va entre lo que se guarda al usarse)');
    const budget = JSON.parse(readFileSync('docs/perf/presupuesto.json', 'utf8'));
    const note = budget.offline?.notaAV4 ?? '';
    const figure = Number((note.match(/instalación medida es de ([\d.]+) KB/) || [])[1]?.replace(/\./g, ''));
    // [22/12/2026, autorizado por el usuario («o mejor quitalo»)] la instalación ya no tiene límite.
    assert(/podio/i.test(note) && figure > 11310,
      'AV4: la instalación, con la cifra medida con el podio (nota notaAV4)', JSON.stringify({ nota: note.slice(0, 120) }));
  });
  // [26/12/2026, pedido por el usuario («arregla los fallos»)] La distancia sale del resultado oficial, no de la pista.
  await test('AV4, arreglo: la distancia del podio es la oficial, con sanciones y vueltas perdidas', async () => {
    if (!exists) return missing();
    const cars = podiumCars(), { ResultsTable } = await load('/src/components/ResultsTable.tsx'), Podium3D = (await load('/src/components/Podium3D.tsx')).default;
    // El primero en pista perdió la victoria: en vivo, los tres del podio van a más de 15 s de él.
    cars.forEach((c, i) => { c.gapToLeaderSec = [15.927, 16.587, 19.477][i]; });
    const row = (c, position, timeSec, laps = 10) => ({ carId: c.id, driverCode: c.driver.code, driverName: name(c), teamId: c.team.id, teamName: c.team.name, laps, timeSec, penaltySec: 0, retired: false, position, status: 'clasificado', points: 0 });
    const said = rows => {
      const official = { ...result, rows }, gapOf = (html, css) => [...html.matchAll(new RegExp('class="[^"]*' + css + '[^"]*">([^<]*)<', 'g'))].map(m => m[1].replace(',', '.'));
      const deep = gapOf(renderToStaticMarkup(createElement(Podium3D, { cars, result: official, gpName: 'GP', circuitName: 'Mónaco', onFail: () => {} })), '_gap_');
      return { deep: [deep[0], deep[2]], flat: gapOf(modal({ view: '2d', podiumCars: cars, result: official }), '_gapText_'),
        table: [...renderToStaticMarkup(createElement(ResultsTable, { result: official })).matchAll(/<td>(\+[^<]*)<\/td>/g)].map(m => m[1]).slice(0, 2) };
    };
    const same = said([row(cars[0], 1, 900), row(cars[1], 2, 900.66), row(cars[2], 3, 903.55)]), lapped = said([row(cars[0], 1, 900), row(cars[1], 2, 931.2), row(cars[2], 3, 905, 9)]);
    const ok = (s, want) => [s.deep, s.flat, s.table].every(list => list.join() === want);
    assert(ok(same, '+0.660 s,+3.550 s') && ok(lapped, '+31.200 s,+1 vuelta'), 'AV4: el podio en 3D, el podio en 2D y la tabla dicen la misma distancia al ganador, también con una sanción o una vuelta perdida', JSON.stringify({ same, lapped }));
    assert(/<Scene3D cars=\{podiumCars\} result=\{result\}/.test(src('src/components/PodiumModal.tsx')) && /podiumLineup\(cars\), \[cars\]/.test(src('src/components/Podium3D.tsx')), 'AV4: la ventana pasa el resultado al podio en 3D y cambiarlo no reinicia la ceremonia');
  });
}
