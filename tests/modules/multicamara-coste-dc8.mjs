// DC8.13 — Lo que cuesta pintar un recuadro (el contrato, en multicamara-dc8.mjs), con la escena de verdad y la tarjeta gráfica simulada: no recalcula
// las sombras, y añade un 45 % de dibujos como mucho en Monza en calidad alta y un 125 % en Mónaco en móvil. Y la imagen grande sale igual.
import { readFileSync } from 'node:fs';
import { graphicsCard } from '../support/webgl.mjs';

const CASES = [['monza', 'alto', [1081, 493], 1, [320, 180], 45], ['monaco', 'medio', [402, 717], 3, [200, 125], 125]];

export default async function run({ server, assert, test }) {
  const load = p => server.ssrLoadModule(p), card = graphicsCard({ compileFrames: 0 }).install(), create = document.createElementNS;
  // Lo que un navegador da y Node no (como en previa-sin-parones.mjs).
  const image = () => { const heard = {}, img = { width: 64, height: 64, addEventListener: (t, f) => { heard[t] = f; }, removeEventListener() {}, set src(u) { queueMicrotask(() => heard.load?.call(img)); } }; return img; };
  document.createElementNS = (space, tag) => (tag === 'img' ? image() : create(space, tag));
  globalThis.self = globalThis; globalThis.createImageBitmap = async () => ({ width: 64, height: 64, close() {} }); globalThis.Path2D ??= class { addPath() {} }; globalThis.ProgressEvent ??= class { constructor(type, data) { Object.assign(this, { type }, data); } };
  const net = globalThis.fetch; globalThis.fetch = async (what, options) => { const url = typeof what === 'string' ? what : what.url, at = url.indexOf('/juego/'); return at < 0 ? net(what, options) : new Response(readFileSync('public/' + decodeURIComponent(url.slice(at + 7)))); };
  globalThis.window ??= globalThis; globalThis.cancelAnimationFrame ??= () => {};
  const { RaceScene3D } = await load('/src/scene3d/RaceScene3D.ts'), { QUALITY_PROFILES } = await load('/src/settings/quality.ts'), { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts'), { chaseView } = await load('/src/scene3d/cameras.ts'), { sunAt } = await load('/src/renderer/lighting.ts'), { fightCameras } = await load('/src/scene3d/fightCamera.ts').catch(() => ({}));

  await test('DC8.13: los dibujos', async () => {
    if (!fightCameras) return assert(false, 'DC8: existe la cámara de los recuadros (src/scene3d/fightCamera.ts)');
    for (const [id, level, [W, H], dpr, [w, h], most] of CASES) {
      globalThis.devicePixelRatio = dpr; const sim = new RaceSimulation(id); sim.setSeed(11); sim.setFixedStep(0.05); sim.autoStartTyres = true; sim.seededPreparation = true; sim.totalLaps = 6; sim.initRace(); sim.lightState = 'racing'; sim.isPaused = false; while (Math.max(...sim.cars.map(c => c.progress)) < 1.3) sim.update(0.05 / 2.2);
      const scene = RaceScene3D.create(true), profile = QUALITY_PROFILES[level], ratio = Math.min(dpr, profile.pixelRatioMax), sun = sunAt({ circuitId: id, raceTimeSec: 600, cloudCover: 0.1 }); scene.setQuality(profile); await scene.load(sim.activeTrack, id, 'http://localhost/juego/');
      const order = sim.cars.filter(c => c.status === 'running' && !c.isInPitLane).sort((a, b) => b.progress - a.progress), lead = order[0], el = document.createElement('canvas'); el.clientWidth = w; el.clientHeight = h;
      // Tres luchas por la pista: los coches más juntos, sin contar al que sigues.
      const pairs = order.slice(2).map((b, i) => [b, order[i + 1]]).sort((x, y) => (x[1].progress - x[0].progress) - (y[1].progress - y[0].progress)).slice(0, 3), view = chaseView({ x: lead.worldX, y: lead.worldY, heading: lead.worldAngle, t: lead.trackT, z: scene.carHeight(lead) });
      const frame = t => { card.nextFrame(); scene.render({ cars: sim.cars, safetyCar: null, view, sun, shadowRadius: 90, raceTimeSec: 600 + t, followedCarId: lead.id, focusCarId: lead.id, cloudCover: 0.1 }, W, H, ratio); }, real = () => card.frame.draws.filter(d => !d.corner), inShadow = d => d.key.startsWith(`lienzo ${profile.shadowMapSize}×${profile.shadowMapSize} `);
      for (let i = 0; i < 30; i++) { frame(i / 60); await new Promise(r => setTimeout(r, 2)); }
      const inset = ([a, b]) => scene.inset({ cars: sim.cars, wrecks: undefined, safetyCar: null, view: fightCameras(sim.activeTrack, id)().view(a, b, w / h, 0, 0.02), timeSec: 600, shadows: false }, el), more = []; let shade = 0;
      frame(1); frame(1); const before = real().map(d => d.key).sort().join('\n');
      for (const pair of pairs) { frame(1); inset(pair); frame(1); const base = real().length, kept = real().filter(inShadow).length; inset(pair); more.push(100 * (real().length - base) / base); shade += real().filter(inShadow).length - kept; }
      assert(shade === 0, `DC8: en ${id}, un recuadro no recalcula las sombras`, String(shade)); assert(more.length === 3 && Math.max(...more) <= most && Math.min(...more) > 5, `DC8: en ${id} (${level}), añade un ${most} % de dibujos como mucho`, more.map(x => `${x.toFixed(0)} %`).join(', '));
      frame(1); const after = real().map(d => d.key).sort().join('\n'); assert(before === after && scene.renderer.shadowMap.autoUpdate === true, `DC8: y la imagen grande de ${id} se pinta igual que antes`); scene.insetOff(); scene.destroy();
    }
  });
}
