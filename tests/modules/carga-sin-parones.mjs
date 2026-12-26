// La página no se para mientras se carga la carrera (con el plan de carrera abierto había parones de hasta 5 s; pedido por el
// usuario el 26/12/2026: «arregla los fallos»). Contrato propuesto:
//  1. El circuito se carga sin que ningún fotograma espere a la tarjeta gráfica: mientras se prepara se ve el cielo y, cuando
//     la tarjeta lo tiene todo, sale entero. Al salir, y en el corte de cámara siguiente, no queda nada por compilar. De noche en
//     calidad alta y de día en media.
//  2. Nunca se queda tapado: si la tarjeta no acaba en 20 s, sale igual; si la escena se cierra a medias, nadie espera; y quien no
//     pide cargar así (la presentación del circuito) sigue como hasta ahora.
//  3. Los coches salen idénticos, número a número: se preparan antes y a trozos, dejando que la página atienda entre medias.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { graphicsCard } from '../support/webgl.mjs';

/** Los ocho coches preparados el 26/12/2026, antes de este cambio: vértices y huella de todas sus piezas. */
const CARS = {
  'models/f1-car.glb': '221905e5331a6108 580417',
  'models/f1-car-lod.glb': '5630efd81c224635 53405',
  'epoca/f1-car-2023.glb': '47e19d3cc01cd952 369259',
  'epoca/f1-car-2023-lod.glb': '855fca194256c451 40630',
  'epoca/f1-car-2024.glb': '4f38b8000918febd 582913',
  'epoca/f1-car-2024-lod.glb': '99b348ab23c96ee7 61785',
  'epoca/f1-car-2026.glb': 'c57c3cbd59ceae12 724634',
  'epoca/f1-car-2026-lod.glb': '6cb3dc175bf74180 51308',
};

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const { RaceScene3D } = await load('/src/scene3d/RaceScene3D.ts'), { QUALITY_PROFILES } = await load('/src/settings/quality.ts'), { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts');
  const sim = new RaceSimulation('yas-marina'), track = sim.activeTrack, car = sim.cars[0], pause = () => new Promise(resolve => setTimeout(resolve, 0));
  const SKY = { noche: { mode: 'focos', dx: 0.6, dy: 0.8, length: 0.25, alpha: 0.25 }, dia: { mode: 'sol', dx: 0.6, dy: 0.8, length: 1, alpha: 0.35 } };
  const can = typeof RaceScene3D.prototype.veilWorld === 'function' && typeof RaceScene3D.prototype.unveil === 'function';

  let races = 0;
  /** Una carrera que empieza: se carga y se pinta a la vez, como en el juego. `frames` guarda lo que ha pasado en cada fotograma. */
  const start = async (level, light, { veiled = true, compileFrames = 5 } = {}) => {
    const card = graphicsCard({ compileFrames }).install(), scene = RaceScene3D.create(true), frames = [], z = scene.carHeight(car), at = { x: car.worldX, y: car.worldY, z }, far = track.points.reduce((a, p) => (p.x + p.y < a.x + a.y ? p : a));
    const views = { cerca: { position: { x: at.x - 30, y: at.y - 30, z: z + 9 }, target: at, fov: 45 }, lejos: { position: { x: far.x - 60, y: far.y - 60, z: 40 }, target: { x: far.x, y: far.y, z: 0 }, fov: 45 } };
    const paint = (where = 'cerca') => { card.nextFrame(); scene.render({ cars: [car], safetyCar: null, view: views[where], sun: SKY[light], shadowRadius: 80, raceTimeSec: frames.length / 60 }, 800, 450, 1); frames.push({ waits: card.frame.waits, first: card.frame.first.length, links: card.frame.links, drawn: card.frame.draws.filter(d => !d.corner).length }); return frames.at(-1); };
    scene.setQuality(QUALITY_PROFILES[level]);
    // El cielo y el acabado de la imagen se estrenan al abrir, antes de que haya nada que cargar.
    for (let i = 0; i < 3; i++) paint(); const sky = frames.at(-1).drawn; frames.length = 0;
    if (veiled) scene.veilWorld();
    // Sin servidor no llegan los modelos. Cada carrera los pide en su ruta: three.js espera para siempre a una descarga repetida que ya falló.
    let loaded = false; const loading = scene.load(track, 'yas-marina', `/carrera-${races++}/`).then(() => { loaded = true; });
    while (!loaded) { paint(); await pause(); } await loading;
    return { scene, card, frames, paint, sky };
  };
  /** Prepara lo cargado hasta que sale (o hasta `most` fotogramas). */
  const show = async (race, most = 4000) => { let open = false; const loadedAt = race.frames.length; race.scene.unveil().then(() => { open = true; }); while (!open && race.frames.length < loadedAt + most) { race.paint(); await Promise.resolve(); } return { open, loadedAt }; };
  const told = f => `encargados ${f.links}, esperas ${f.waits.length}, estrenos ${f.first}`;

  await test('1: cargar el circuito no para la página', async () => {
    if (!can) return assert(false, 'Sin parones: la escena 3D sabe cargar el circuito sin pintarlo hasta que está preparado (veilWorld y unveil)');
    for (const [name, level, light] of [['de noche, en alta', 'alto', 'noche'], ['de día, en media', 'medio', 'dia']]) {
      const race = await start(level, light), { open } = await show(race), waits = race.frames.flatMap(f => f.waits), before = race.frames.slice(0, -1), out = race.frames.at(-1), next = race.paint(), cut = race.paint('lejos');
      assert(open && !waits.length, `Sin parones: ${name}, ningún fotograma espera a la tarjeta gráfica mientras se carga y se prepara el circuito`, `${race.frames.length} fotogramas, ${waits.length} esperas`);
      assert(before.every(f => f.drawn <= race.sky) && Math.max(out.drawn, next.drawn) > race.sky, `Sin parones: ${name}, mientras tanto se ve el cielo y después sale el circuito entero`, `${race.sky} dibujos antes, ${next.drawn} después`);
      assert([next, cut].every(f => !f.waits.length && !f.links), `Sin parones: ${name}, al salir y en el corte de cámara siguiente no queda nada por compilar`, [next, cut].map(told).join(' | '));
    }
  });

  await test('2: el circuito nunca se queda tapado', async () => {
    if (!can) return assert(false, 'Sin parones: el circuito sale aunque la tarjeta no acabe');
    const stuck = await start('medio', 'dia', { compileFrames: Infinity }), real = performance.now.bind(performance); let skip = 0;
    performance.now = () => real() + skip;
    let shown, tooSoon; try { tooSoon = (await show(stuck, 30)).open; skip = 21000; shown = (await show(stuck, 5)).open; } finally { performance.now = real; }
    const closed = await start('medio', 'dia'), waiting = closed.scene.unveil(); closed.paint(); closed.scene.destroy();
    const free = await Promise.race([waiting.then(() => true), new Promise(resolve => setTimeout(() => resolve(false), 500))]);
    const plain = await start('medio', 'dia', { veiled: false }), seen = plain.paint();
    assert(!tooSoon && shown && free, 'Sin parones: a los 20 s sale aunque falten programas, y al cerrar la escena a medias nadie se queda esperando', JSON.stringify({ tooSoon, shown, free }));
    assert(seen.drawn > plain.sky, 'Sin parones: quien no pide cargar así (la presentación del circuito) lo ve desde el primer momento', `${seen.drawn} dibujos`);
  });

  await test('3: los coches salen idénticos y se preparan a trozos', async () => {
    const { paintZones, splitNose } = await load('/src/renderer/modelScene.ts'), wrong = [], rests = [];
    for (const [file, want] of Object.entries(CARS)) {
      const raw = readFileSync('public/' + file), gltf = await new Promise((done, fail) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), '', done, fail));
      // Cuántas veces ha podido la página hacer otra cosa mientras se preparaba.
      let turns = 0, busy = true; const other = () => { if (busy) { turns++; setImmediate(other); } }; setImmediate(other);
      await paintZones(gltf.scene); busy = false; splitNose(gltf.scene);
      if (!/lod/.test(file)) rests.push(turns);
      const hash = createHash('sha256'); let vertices = 0;
      gltf.scene.traverse(o => {
        if (!o.isMesh) return;
        const { attributes, index, groups } = o.geometry; vertices += attributes.position.count;
        hash.update(o.name + [o.material].flat().map(m => m.name));
        for (const [name, a] of Object.entries(attributes)) hash.update(name + a.itemSize + a.array.constructor.name + a.normalized).update(new Uint8Array(a.array.buffer, a.array.byteOffset, a.array.byteLength));
        if (index) hash.update(new Uint8Array(Float64Array.from(index.array).buffer));
        hash.update(JSON.stringify(groups));
      });
      const got = `${hash.update(JSON.stringify(gltf.scene.userData.carFrame)).digest('hex').slice(0, 16)} ${vertices}`;
      if (got !== want) wrong.push(`${file}: ${got}`);
    }
    assert(!wrong.length, 'Sin parones: los ocho coches (2023 a 2026, de cerca y de lejos) salen idénticos, número a número', wrong.join(' | ') || Object.keys(CARS).length + ' coches');
    assert(rests.every(n => n >= 5), 'Sin parones: mientras se prepara un coche de cerca, la página puede atender a otras cosas', rests.join(', ') + ' veces');
  });
}
