// La parrilla previa entra sin parar la página. Contrato aprobado por el usuario el 26/12/2026 («Si»), tras ver que, con el
// circuito ya sin parones (carga-sin-parones), quedaba otro de unos 2,5 s al entrar en la parrilla:
//  1. La gente, los coches y las cosas de la parrilla entran sin que ningún fotograma espere a la tarjeta gráfica: salen cuando
//     lo tiene todo listo. Y si se salta la previa mientras se prepara, no llegan a salir.
//  2. El público de las gradas sale en los mismos sitios que antes de este cambio, número a número.
// Con los archivos del juego (el circuito, sus modelos y el paquete de la previa) y la tarjeta gráfica simulada.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { graphicsCard } from '../support/webgl.mjs';

/** Las figuras de la grada el 26/12/2026, antes de este cambio: cuántas y la huella de su sitio, su giro y su color. */
const CROWD = { monaco: '5802 b49ba805d91e97c2', 'yas-marina': '6716 7ad876eb02a55615' };
const SUN = { monaco: { mode: 'sol', dx: 0.6, dy: 0.8, length: 1, alpha: 0.35 }, 'yas-marina': { mode: 'focos', dx: 0.6, dy: 0.8, length: 0.25, alpha: 0.25 } };

/** Lo que un navegador da y Node no: bajar los archivos de public/ y leer imágenes (sin sus colores, que aquí no cuentan). */
function browser() {
  const was = { fetch: globalThis.fetch, createImageBitmap: globalThis.createImageBitmap, self: globalThis.self, setTimeout: globalThis.setTimeout, ProgressEvent: globalThis.ProgressEvent, Path2D: globalThis.Path2D }, create = document.createElementNS;
  const image = () => { const heard = {}, img = { width: 64, height: 64, addEventListener: (type, f) => { heard[type] = f; }, removeEventListener() {}, set src(url) { queueMicrotask(() => heard.load?.call(img)); } }; return img; };
  document.createElementNS = (space, tag) => (tag === 'img' ? image() : create(space, tag));
  globalThis.self = globalThis; globalThis.createImageBitmap = async () => ({ width: 64, height: 64, close() {} });
  globalThis.Path2D ??= class { addPath() {} };
  globalThis.ProgressEvent ??= class { constructor(type, data) { Object.assign(this, { type }, data); } };
  globalThis.fetch = async (what, options) => { const url = typeof what === 'string' ? what : what.url, at = url.indexOf('/juego/'); return at < 0 ? was.fetch(what, options) : new Response(readFileSync('public/' + decodeURIComponent(url.slice(at + 7)))); };
  // El paquete de la previa se espera 1,1 s; en una batería de pruebas a la vez, el disco puede tardar más.
  globalThis.setTimeout = (f, ms, ...rest) => (ms === 1100 ? was.setTimeout(f, 60000).unref() : was.setTimeout(f, ms, ...rest));
  return () => Object.assign(globalThis, was);
}

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const { RaceScene3D } = await load('/src/scene3d/RaceScene3D.ts'), { QUALITY_PROFILES } = await load('/src/settings/quality.ts'), { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts');
  const previa = await load('/src/scene3d/preRaceLayer.ts'), { preRaceScript } = await load('/src/simulation/PreRace.ts'), { calculateCarWorldPosition, GRID_LATERAL_OFFSET } = await load('/src/utils/carPosition.ts');
  /** Como entra en el juego (RaceCanvas). Antes de este cambio, se añadía a la escena nada más estar montada. */
  const enter = previa.enterPreRace ?? (async (scene, start, gone) => { const layer = await start(); if (gone()) { layer.dispose(); return null; } scene.addPreRace(layer.group); return layer; });

  for (const [id, want] of Object.entries(CROWD)) await test(`Parrilla previa en ${id}`, async () => {
    const card = graphicsCard().install(), restore = browser(), pause = () => new Promise(resolve => setImmediate(resolve));
    try {
      const sim = new RaceSimulation(id), track = sim.activeTrack, cars = sim.cars, scene = RaceScene3D.create(true), frames = [], base = 'http://prueba.test/juego/';
      const paint = (view, list = cars) => { card.nextFrame(); scene.render({ cars: list, safetyCar: null, view, sun: SUN[id], shadowRadius: 45, raceTimeSec: 0 }, 800, 450, 1); frames.push({ waits: card.frame.waits, drawn: card.frame.draws.filter(d => !d.corner).length }); return frames.at(-1); };
      const p = cars[0], z = scene.carHeight(p), wide = { position: { x: p.worldX - 40, y: p.worldY - 40, z: z + 12 }, target: { x: p.worldX, y: p.worldY, z }, fov: 45 };
      // El circuito, cargado como en la carrera (carga-sin-parones lo vigila).
      scene.setQuality(QUALITY_PROFILES.alto); scene.veilWorld(); await scene.load(track, id, base);
      let shown = false; void scene.unveil().then(() => { shown = true; }); while (!shown) { paint(wide); await pause(); }
      for (let i = 0; i < 3; i++) paint(wide);
      const before = frames.at(-1).drawn; frames.length = 0;
      let seen = 0; // las piezas de la parrilla que se han pintado en la escena (ellas o su sombra), sin contar las pruebas de la esquina
      const watch = layer => layer.group.traverse(o => { if (o.isMesh) { o.onBeforeRender = (renderer, where) => { if (where === scene.scene) seen++; }; o.onBeforeShadow = () => { seen++; }; } });
      const start = async () => { const layer = await previa.startPreRace({ run: { script: preRaceScript('gp'), round: 1, seed: 7 }, cars, heightOf: car => scene.carHeight(car), playerTeamId: cars[0].team.id, pitLane: track.pitLanePoints, umbrellas: true, seats: scene.crowdSeats(), surfaceAt: points => scene.standSurface(points), base, gridPose: (car, lateralOffset) => calculateCarWorldPosition({ progress: car.progress, lateralOffset, isInPitLane: false }, track), gridLateral: GRID_LATERAL_OFFSET }); watch(layer); return layer; };
      /** La parrilla entra mientras la carrera se sigue pintando. */
      const go = async gone => { let layer; void enter(scene, start, gone).then(l => { layer = l; }); while (layer === undefined) { paint(wide); await pause(); } return layer; };

      const layer = await go(() => false), early = seen; let most = 0;
      for (const t of [0, 0.05, 0.1, 6, 18]) { const view = layer.view(t, false); layer.update(t, 0.05, view); most = Math.max(most, paint(view, layer.placeCars(cars)).drawn); }
      const waits = frames.flatMap(f => f.waits);
      assert(!waits.length && !early && seen > 0 && layer.people > 40 && most > before, `Previa: en ${track.name}, la parrilla entra sin que ningún fotograma espere a la tarjeta gráfica`, `${waits.length} esperas en ${frames.length} fotogramas, ${early} piezas pintadas antes de tiempo, ${layer.people} personas, ${before} dibujos antes y ${most} después`);
      const hash = createHash('sha256'); let figures = 0;
      layer.group.traverse(o => { if (!o.isInstancedMesh || o.count < 200) return; figures = o.count; hash.update(new Uint8Array(o.instanceMatrix.array.buffer)).update(new Uint8Array(o.instanceColor.array.buffer)); });
      const got = `${figures} ${hash.digest('hex').slice(0, 16)}`;
      assert(got === want, `Previa: en ${track.name}, el público de las gradas sale en los mismos sitios, número a número`, got);
      layer.dispose(); if (id !== 'yas-marina') return;
      paint(wide); seen = 0; const from = frames.length; let steps = 0; const skipped = await go(() => ++steps > 1); paint(wide);
      assert(skipped === null && steps > 1 && !seen, 'Previa: si se salta mientras se prepara, la parrilla no llega a salir', `${seen} piezas pintadas en ${frames.length - from} fotogramas`);
    } finally { restore(); }
  });
}
