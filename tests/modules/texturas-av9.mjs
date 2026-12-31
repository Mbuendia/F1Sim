// AV9 — Texturas del suelo, los boxes y el podio. Contrato aprobado por el usuario el 27/12/2026 («Sí, adelante»), sobre la muestra y las
// medidas de docs/design/av9-texturas/propuesta.md. Aquí van los puntos 1, 2, 3, 6, 7 y 8; el 4, el 5 y el tono de cada circuito (7), que
// levantan los 23 circuitos, en texturas-circuitos-av9.mjs.
//  1. Las texturas. Son once y las calcula el juego, sin imágenes nuevas en public/. Encajan al repetirse, sin costura: el salto en el
//     borde no pasa del doble del salto normal entre puntos vecinos. Salen siempre iguales.
//  2. Tamaño y memoria. 512 puntos de lado en calidad alta, 256 en media y ninguna en baja. Como mucho, 16 MB en alta y 4,2 en media. Hay
//     una sola copia, que se comparte entre circuitos, y la del programa se suelta después de subirla a la tarjeta.
//  3. No paran la pantalla. Se calculan fuera del hilo del juego. Si el navegador no puede, se hacen a trozos de 50 ms como mucho. La
//     carrera empieza con ellas puestas.
//  6. Lluvia, noche y calidad. Mojar la pista o hacerse de noche no prepara materiales nuevos, tampoco en garajes y cajones. Bajar la
//     calidad en plena carrera no vuelve a calcular las texturas. Al cerrar la carrera o el podio no queda nada suelto en memoria.
//  7. Lo demás no cambia. Los coches, las liveries y los pianos usan los mismos materiales que hoy. El motor de carrera no se toca.
//  8. Peso. El paquete principal sigue en 85 KB como mucho y los modelos en 3.686 KB (budget-pf8 lo mide compilando). El código nuevo no
//     pasa de 12 KB comprimidos ni trae librerías. El mundo sigue dentro de sus límites de dibujo (mundo-mc1, MC7).
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import * as THREE from 'three';
import { browser, fakeWorkers } from '../support/texturas.mjs';

const NAMES = ['asfalto', 'hierba', 'grava', 'arena', 'hormigon', 'chapa', 'goma', 'tierra', 'resina', 'tela', 'lagrima'];
const DIR = 'src/scene3d/world', FILES = ['surfaceRecipes', 'surfaceBake', 'surfaceBake.worker', 'surfaceMaps', 'surfaceDress', 'groundDetail', 'roadMarks'];
/** Los programas de coches y ruedas, y el del suelo en calidad baja, el 27/12/2026 antes de este cambio. */
const CARS = { zona_1: '0dfd12219f5336f8', carbon: '0dfd12219f5336f8', rim: '0dfd12219f5336f8', soft_tyre: '93b7e7821e45ba77' }, LOW = 'b3d80ffdfbe57985bf6e4c7c162b7fdbcd83cba7a1fa27d8de529bd4a4f00aea';
const sha = t => createHash('sha256').update(t).digest('hex');

export default async function run({ server, assert, test }) {
  const load = p => server.ssrLoadModule(p), exists = FILES.every(f => existsSync(`${DIR}/${f}.ts`)), missing = () => assert(false, `AV9: existen los archivos de las texturas en ${DIR}`, FILES.filter(f => !existsSync(`${DIR}/${f}.ts`)).join(', '));
  const card = browser(), { finish } = await load('/src/utils/breath.ts'), { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts');
  const R = exists ? await load(`/${DIR}/surfaceRecipes.ts`) : null, B = exists ? await load(`/${DIR}/surfaceBake.ts`) : null, M = exists ? await load(`/${DIR}/surfaceMaps.ts`) : null;
  const memo = {}, whole = side => (memo[side] ??= finish(R.bakeSteps(side))), bake = m => (m.only ? finish(R.bakeSteps(m.side, m.only)) : whole(m.side).slice());

  await test('AV9.1: las once texturas', () => {
    if (!exists) return missing();
    assert(JSON.stringify(Object.keys(R.LAYER)) === JSON.stringify(NAMES) && NAMES.every((n, k) => R.LAYER[n] === k) && R.TILE_M.length === 11, 'AV9: son once', Object.keys(R.LAYER).join(', '));
    const seams = [];
    for (const side of [256, 512]) { const d = whole(side); NAMES.forEach((name, k) => { const h = (i, j) => d[((k * side + j) * side + i) * 4 + 3]; let edge = 0, inner = 0; for (let j = 0; j < side; j++) { edge += Math.abs(h(side - 1, j) - h(0, j)) + Math.abs(h(j, side - 1) - h(j, 0)); for (let i = 0; i < side - 1; i++) inner += (Math.abs(h(i, j) - h(i + 1, j)) + Math.abs(h(j, i) - h(j, i + 1))) / (side - 1); } if (!(inner > 0) || edge / inner > 2) seams.push(`${name} ${side}: ${(edge / inner).toFixed(2)}`); }); }
    assert(!seams.length, 'AV9: encajan al repetirse, sin costura', seams.join(' · '));
    assert(sha(finish(R.bakeSteps(256))) === sha(whole(256)), 'AV9: salen siempre iguales');
    const code = FILES.map(f => readFileSync(`${DIR}/${f}.ts`, 'utf8')).join('\n');
    assert(!/TextureLoader|ImageLoader|\bfetch\(|\.(png|jpe?g|webp|avif|ktx2?|basis)\b/.test(code) && !readdirSync('public', { recursive: true }).some(f => /\.(png|jpe?g|webp|avif|ktx2?)$/i.test(f) && /asfalto|hierba|hormigon|textura|material-?maker/i.test(f)), 'AV9: las calcula el juego: no hay imágenes nuevas que descargar');
  });

  await test('AV9.2: tamaño y memoria', async () => {
    if (!exists) return missing();
    assert(B.SURFACE_SIDE.alto === 512 && B.SURFACE_SIDE.medio === 256 && B.SURFACE_SIDE.bajo === 0, 'AV9: 512 puntos de lado en alta, 256 en media y ninguna en baja', JSON.stringify(B.SURFACE_SIDE));
    const log = fakeWorkers(bake), renderer = new THREE.WebGLRenderer({ canvas: document.createElement('canvas') }), heavy = [];
    for (const [side, most] of [[512, 16], [256, 4.2]]) { const s = new M.Surfaces(renderer); await s.want(side); const { width, height, depth } = s.texture.image, mb = width * height * depth * 4 * 4 / 3 / 1e6; if (width !== side || height !== side || depth !== 11 || mb > most || !s.texture.generateMipmaps) heavy.push(`${side}: ${width}×${height}×${depth}, ${mb.toFixed(1)} MB`); s.dispose(); }
    assert(!heavy.length, 'AV9: 16 MB como mucho en alta y 4,2 en media', heavy.join(' · '));
    const s = new M.Surfaces(renderer), before = log.asked.length; await s.want(512); const first = s.texture; await s.want(512); await s.want(256);
    assert(s.texture === first && log.asked.length === before + 1, 'AV9: una sola copia, que se comparte entre circuitos', `${log.asked.length - before} veces`);
    const full = s.texture.image.data?.length ?? 0; s.release();
    assert(full === 512 * 512 * 4 * 11 && !s.texture.image.data?.length && s.texture.image.width === 512, 'AV9: la copia del programa se suelta después de subirla a la tarjeta', `${full} → ${s.texture.image.data?.length ?? 0}`);
    s.dispose(); renderer.dispose();
  });

  await test('AV9.3: no paran la pantalla', async () => {
    if (!exists) return missing();
    const log = fakeWorkers(bake), t = performance.now(), job = B.bakeSurfaces(256), asked = performance.now() - t, data = await job.done;
    assert(log.made === 1 && log.stopped === 1 && asked < 5 && sha(data) === sha(whole(256)), 'AV9: se calculan en otro hilo, que se cierra al acabar', `${log.made} hilos, ${log.stopped} cerrados`);
    const worker = readFileSync(`${DIR}/surfaceBake.worker.ts`, 'utf8'), bakeSrc = readFileSync(`${DIR}/surfaceBake.ts`, 'utf8');
    assert(/bakeSteps/.test(worker) && /new Worker\(new URL\('\.\/surfaceBake\.worker\.ts', import\.meta\.url\)/.test(bakeSrc) && !/from 'three'/.test(worker + bakeSrc + readFileSync(`${DIR}/surfaceRecipes.ts`, 'utf8')), 'AV9: el hilo lleva solo las cuentas, sin three.js');
    // Sin hilos (o si el hilo falla), a trozos: se mide lo que pasa entre respiro y respiro.
    for (const [name, prepare] of [['sin hilos', () => { delete globalThis.Worker; }], ['si el hilo falla', () => { fakeWorkers(bake, { fail: true }); }]]) {
      prepare(); let from = performance.now(), slowest = 0, rests = 0; const real = globalThis.scheduler;
      globalThis.scheduler = { yield: async () => { slowest = Math.max(slowest, performance.now() - from); rests++; await new Promise(r => setTimeout(r, 0)); from = performance.now(); } };
      const slow = await B.bakeSurfaces(256).done; slowest = Math.max(slowest, performance.now() - from); if (real) globalThis.scheduler = real; else delete globalThis.scheduler;
      assert(sha(slow) === sha(whole(256)) && rests > 5 && slowest <= 50, `AV9: ${name}, se hacen a trozos de 50 ms como mucho`, `${rests} respiros, el trozo más largo ${slowest.toFixed(0)} ms`);
    }
  });

  /** Que acaben los programas que se estén preparando: la tarjeta simulada avanza por fotogramas y three.js mira cada 10 ms. */
  const quietCard = async () => { for (let i = 0; i < 30; i++) { card.nextFrame(); await new Promise(ok => setTimeout(ok, 12)); } };
  const race = async (level, id = 'monza') => {
    const { RaceScene3D } = await load('/src/scene3d/RaceScene3D.ts'), { QUALITY_PROFILES } = await load('/src/settings/quality.ts'), track = new RaceSimulation(id).activeTrack, scene = RaceScene3D.create(true), quiet = console.error; scene.onRebuild = () => {};
    scene.setQuality(QUALITY_PROFILES[level]); console.error = () => {}; try { await scene.load(track, id, `/${level}/`); } finally { console.error = quiet; }
    const p = track.points[0], paint = async (n, until = () => false) => { for (let i = 0; i < n && !until(); i++) { if (i % 20 === 19) await new Promise(ok => setTimeout(ok, 0)); card.nextFrame(); scene.render({ cars: [], safetyCar: null, view: { position: { x: p.x, y: p.y - 12, z: 5 }, target: { x: p.x, y: p.y, z: 0 }, fov: 45 }, sun: { mode: 'sol', dx: 0.6, dy: 0.8, length: 1, alpha: 0.35 }, shadowRadius: 80, raceTimeSec: i / 60 }, 800, 450, 1); } };
    const ground = []; scene.world.traverse(o => { if (o.isMesh) for (const m of [o.material].flat()) if (m.userData.mundoSuelo0) ground.push(m); });
    const program = m => { const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader }; m.onBeforeCompile(sh, scene.renderer); return sh; };
    return { scene, track, paint, ground, program, QUALITY_PROFILES };
  };

  await test('AV9.3, 6 y 2: la carrera, de la carga al cierre', async () => {
    if (!exists) return missing();
    const log = fakeWorkers(bake), r = await race('alto'), map = r.ground.length ? r.program(r.ground[0]).uniforms.uRelieve?.value : null;
    assert(r.ground.length > 0 && map?.image.width === 512 && map.image.depth === 11 && log.made === 1, 'AV9: la carrera empieza con las texturas puestas', `${r.ground.length} suelos, ${map?.image.width} puntos, ${log.made} hilos`);
    r.scene.renderer.initTexture(map); await r.paint(130);
    assert(!map.image.data?.length, 'AV9: en carrera, el programa no guarda otra copia');
    r.scene.setQuality(r.QUALITY_PROFILES.medio); await r.paint(6000, () => r.scene.level === 'medio'); await r.paint(60);
    assert(r.scene.level === 'medio' && log.made === 1 && r.program(r.ground[0]).uniforms.uRelieve.value === map && map.image.width === 512, 'AV9: bajar la calidad en plena carrera no vuelve a calcularlas', `${r.scene.level}, ${log.made} hilos`);
    const own = r.program(r.ground[0]).uniforms, gone = new Set(), watched = { relieve: map, marcas: own.uMarcas?.value, linea: own.uLinea?.value, dist: own.uDist?.value }; for (const [k, t] of Object.entries(watched)) t?.addEventListener('dispose', () => gone.add(k)); await quietCard(); r.scene.destroy();
    assert(gone.has('relieve') && gone.has('marcas') && log.stopped === log.made, 'AV9: al cerrar la carrera se sueltan las texturas y el hilo', [...gone].join(', '));
    const low = fakeWorkers(bake), b = await race('bajo'), sh = b.program(b.ground[0]);
    assert(b.ground.length > 0 && low.made === 0 && !sh.uniforms.uRelieve && !sh.uniforms.uMarcas, 'AV9: en calidad baja no se calcula ninguna'); await quietCard(); b.scene.destroy();
    // Cerrada a medias: el hilo se para y nadie espera.
    const cut = fakeWorkers(bake), s = new M.Surfaces({ initTexture() {} }), wait = s.want(256); s.dispose(); const over = await Promise.race([wait.then(() => true), new Promise(ok => setTimeout(() => ok(false), 500))]);
    assert(over && cut.stopped === 1, 'AV9: si se sale a medias, el hilo se para y nadie espera');
  });

  await test('AV9.6: lluvia y noche', async () => {
    if (!exists) return missing();
    const { buildWorld } = await load(`/${DIR}/build.ts`), bad = [];
    for (const id of ['monza', 'marina-bay']) {
      const w = buildWorld({ id, level: 'alto', track: new RaceSimulation(id).activeTrack }), mats = new Set(), fitted = { garajes: 0, cajones: 0 };
      w.group.traverse(o => { for (const m of [o.material].flat()) if (m) { mats.add(m); if (/^taller/.test(m.customProgramCacheKey())) fitted.garajes++; if (/cajones/.test(o.name) || /cajones/.test(o.parent?.name ?? '')) if (/^cajon-av9/.test(m.customProgramCacheKey())) fitted.cajones++; } });
      const look = () => [...mats].map(m => `${m.uuid}|${m.version}|${m.customProgramCacheKey()}|${JSON.stringify(m.defines ?? {})}|${m.transparent}|${m.side}`).join('\n'); w.setWet(0); w.world.light(false); const dry = look();
      if (!fitted.garajes || !fitted.cajones) bad.push(`${id}: ${JSON.stringify(fitted)}`); w.setWet(1); if (look() !== dry) bad.push(`${id}: con lluvia`); w.world.light(true); if (look() !== dry) bad.push(`${id}: de noche`); w.dispose();
    }
    assert(!bad.length, 'AV9: ni la lluvia ni la noche preparan materiales nuevos, tampoco en garajes y cajones', bad.join(' · '));
  });

  await test('AV9.6 y 4: el podio', async () => {
    if (!exists) return missing();
    const log = fakeWorkers(bake), { createPodiumScene } = await load('/src/scene3d/podiumScene.ts'), { podiumQuality } = await load('/src/simulation/Podium.ts'), stage = new THREE.Group();
    globalThis.window ??= globalThis; globalThis.requestAnimationFrame ??= () => 0; globalThis.cancelAnimationFrame ??= () => {};
    const parts = ['escenario', 'escalon', 'tapa', 'metal', 'marco', 'franja', 'oro', 'plata', 'bronce', 'peana', 'cristal']; for (const n of parts) stage.add(Object.assign(new THREE.Mesh(new THREE.BoxGeometry(), Object.assign(new THREE.MeshStandardMaterial(), { name: n })), { name: `pieza-${n}` })); stage.add(Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial()), { name: 'cartel' }));
    const canvas = Object.assign(document.createElement('canvas'), { clientWidth: 800, clientHeight: 450 }), meshes = [...stage.children];
    const scene = await createPodiumScene(canvas, { base: '/', lineup: [], gpName: 'GP', circuitName: 'Monza', quality: { ...podiumQuality({ small: true, reduce: false }) }, load: async u => ({ scene: /podio|stage|escenario/i.test(u) && !/piloto|driver/i.test(u) ? stage : new THREE.Group(), animations: [] }) });
    const maps = new Map(meshes.map(o => { const m = [o.material].flat()[0], sh = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; m.onBeforeCompile(sh, null); return [m.name || o.name, sh.uniforms.uRelieve?.value]; }));
    const bare = [...parts.slice(0, 10), 'cartel'].filter(n => !maps.get(n)), map = maps.get('escenario'); let freed = 0; map?.addEventListener('dispose', () => freed++);
    assert(!bare.length && !maps.get('cristal') && map.image.width === 256 && log.made === 1, 'AV9: el podio usa sus texturas (chapa, metal y lona) y se abre con ellas puestas', bare.join(', ')); scene.dispose();
    assert(freed === 1 && log.stopped === log.made, 'AV9: al cerrar el podio no queda nada suelto en memoria', `${freed}`);
  });

  await test('AV9.7: lo demás no cambia', async () => {
    const { WorldLook } = await load(`/${DIR}/worldLook.ts`), { worldUniforms } = await load(`/${DIR}/uniforms.ts`), { circuitCharacter } = await load(`/${DIR}/character.ts`), G = await load(`/${DIR}/groundShader.ts`);
    const look = new WorldLook({ world: new THREE.Group() }, new RaceSimulation('monza').activeTrack, circuitCharacter('monza'), worldUniforms()), root = new THREE.Group(), other = [];
    for (const n of Object.keys(CARS)) root.add(new THREE.Mesh(new THREE.BoxGeometry(), Object.assign(new THREE.MeshStandardMaterial(), { name: n }))); look.dress(root);
    for (const { material: m } of root.children) { const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; m.onBeforeCompile(s, {}); if (sha(s.vertexShader + s.fragmentShader).slice(0, 16) !== CARS[m.name]) other.push(m.name); }
    assert(!other.length, 'AV9: los coches y las liveries se pintan con los mismos programas que antes', other.join(', '));
    const low = r => G.U + (r ? G.RELIEF_HEAD : '') + '#include <color_fragment>\n#include <normal_fragment_maps>\n#include <roughnessmap_fragment>\n#include <opaque_fragment>'.replace('#include <color_fragment>', (G.groundColor?.(r) ?? G.COLOR).replace('//RELIEVE', G.RELIEF)).replace('#include <normal_fragment_maps>', G.NORMAL).replace('#include <roughnessmap_fragment>', G.ROUGH).replace('#include <opaque_fragment>', G.SHINE);
    assert(sha(low(false)) === LOW, 'AV9: en calidad baja, el suelo se dibuja con el mismo programa que antes', sha(low(false)).slice(0, 8));
    if (!exists) return missing();
    const paint = t => /\/\/ Pintura y pianos[\s\S]*?\n {2}\}/.exec(t)?.[0]; assert(paint(low(true)) && paint(low(true)) === paint(low(false)), 'AV9: los pianos, como hasta ahora');
    const engine = readdirSync('src/simulation', { recursive: true }).filter(f => /\.ts$/.test(f) && new RegExp(`/(${FILES.join('|')})['"]`).test(readFileSync(`src/simulation/${f}`, 'utf8')));
    assert(!engine.length, 'AV9: el motor de carrera no sabe nada de las texturas', engine.join(', '));
  });

  await test('AV9.8: peso', async () => {
    if (!exists) return missing();
    const { build } = await import('vite'), root = process.cwd().replace(/\\/g, '/'), own = new Set(FILES), name = i => i.split(/[\\/]/).pop().replace(/\.ts(\?.*)?$/, '');
    const outs = await Promise.all(['surfaceDress', 'groundDetail', 'roadMarks', 'surfaceBake.worker'].map(entry => build({ configFile: false, logLevel: 'error', publicDir: false, build: { write: false, target: 'es2022', modulePreload: false, rollupOptions: { input: `${root}/${DIR}/${entry}.ts`, preserveEntrySignatures: 'strict', external: i => !own.has(name(i)) } } })));
    const kb = outs.flat().flatMap(o => o.output).filter(o => o.type === 'chunk' || /worker/.test(o.fileName)).reduce((a, o) => a + gzipSync(o.code ?? o.source).length, 0) / 1024;
    assert(kb > 2 && kb <= 12, 'AV9: el código nuevo pesa 12 KB comprimidos como mucho', kb.toFixed(1));
    const sources = readdirSync('src', { recursive: true }).map(f => f.replace(/\\/g, '/')).filter(f => /\.tsx?$/.test(f) && !f.startsWith('scene3d/')), leaks = sources.filter(f => new RegExp(`from\\s+['"][^'"]*/(${FILES.join('|')})['"]`).test(readFileSync(`src/${f}`, 'utf8')));
    const { limits } = JSON.parse(readFileSync('docs/perf/presupuesto.json', 'utf8')), pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    assert(!leaks.length && limits.mainBundleKB === 85 && limits.modelsKB === 3686, 'AV9: van con la escena 3D; el paquete principal sigue en 85 KB y los modelos en 3.686 (budget-pf8 lo mide compilando)', leaks.join(', '));
    assert(Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).length === 23, 'AV9: sin librerías nuevas', String(Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).length));
  });
}
