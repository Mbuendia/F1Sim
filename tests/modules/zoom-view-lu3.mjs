// LU3 — Ampliar y alejar funcionan en la vista puesta (Sprint 18). Diagnóstico (09/12/2026): en 3D, Acercar y Alejar de la
// barra solo cambiaban el zoom de las cenitales (en el resto no hacían nada) y la rueda pasaba a la cámara Libre. Decisiones
// del usuario ese día: la rueda igual que los botones, sin pasar a Libre; en las cámaras que van con el coche se puede alejar
// un poco por debajo de la salida. Contrato aprobado el 09/12/2026 («Sí, apruébalo»):
//  1. En 3D, en cada una de las 8 cámaras, Acercar y Alejar de la barra acercan y alejan la vista puesta y la cámara no cambia.
//  2. La rueda del ratón hace lo mismo y no pasa a Libre en ninguna cámara.
//  3. En las cámaras que van con el coche, Alejar desde la salida abre el objetivo hasta un tope (también con el pellizco).
//  4. Pulsar muchas veces no pasa de los topes de cada cámara; en 2D los botones siguen igual (protección).
import { readFileSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const MODES = ['vista', 'cenital', 'cenital-giro', 'persecucion', 'tv', 'helicoptero', 'a-bordo', 'libre'];

export default async function run({ server, assert, test }) {
  const D = await server.ssrLoadModule('/src/scene3d/director3d.ts');
  const G = await server.ssrLoadModule('/src/utils/touchGestures.ts');
  const { Camera } = await server.ssrLoadModule('/src/renderer/Camera.ts');
  const { CameraDirector3D, VISTA_ZOOM_MIN, VISTA_ZOOM_MAX, LENS_MAX } = D;
  const track = { points: [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 600 }], bounds: { minX: 0, maxX: 1000, minY: 0, maxY: 600 }, lapLengthMeters: 3000, trackWidthMeters: 12 };
  const canvas = src('src/components/RaceCanvas.tsx');
  const app = src('src/App.tsx');

  /** La cámara compartida con la barra y el director 3D, enlazados como en RaceCanvas. */
  const rig = mode => {
    const camera = new Camera();
    camera.view3d = true;
    const director = new CameraDirector3D(track, 'x', camera);
    camera.zoom3dHandler = factor => director.touchZoom(factor, null);
    director.mode = mode;
    return { camera, director };
  };
  /** Cuánto se acerca la vista puesta: más alto, más cerca. */
  const closeness = d => d.mode === 'vista' ? d.touchAdjust.zoom : d.mode.startsWith('cenital') ? d.zoom : d.mode === 'libre' ? 1 / d.orbit.distance : d.touchAdjust.lens;

  await test('LU3.1: Acercar y Alejar de la barra cambian la vista puesta en las 8 cámaras, sin cambiarla', () => {
    const bad = [];
    for (const mode of MODES) {
      const { camera, director } = rig(mode);
      const c0 = closeness(director);
      camera.zoomBy(1.25);
      const c1 = closeness(director);
      camera.zoomBy(1 / 1.25); camera.zoomBy(1 / 1.25);
      const c2 = closeness(director);
      if (!(c1 > c0 && c2 < c1) || director.mode !== mode || camera.mode3d !== mode) bad.push({ mode, c0, c1, c2, now: director.mode });
    }
    const buttons = app.includes('onClick={() => camera.zoomBy(1 / 1.25)}') && app.includes('onClick={() => camera.zoomBy(1.25)}');
    const wired = /camera\.zoom3dHandler = [^\n]*director\.touchZoom\(/.test(canvas);
    assert(bad.length === 0 && buttons && wired, 'LU3: en 3D los botones de la barra acercan y alejan la cámara puesta (las 8) y la cámara sigue siendo la misma',
      JSON.stringify({ bad: bad.slice(0, 4), buttons, wired }));
  });

  await test('LU3.2: la rueda acerca y aleja la cámara puesta y no pasa a Libre', () => {
    const i = canvas.indexOf('const handleWheel'), j = canvas.indexOf('const handleDoubleClick', i);
    const wheel = i >= 0 && j > i ? canvas.slice(i, j) : '';
    const ok = wheel.includes('director.touchZoom(') && !wheel.includes('toFree') && !/orbit\.distance/.test(wheel) && wheel.includes('camera.zoomBy(factor)');
    assert(ok, 'LU3: en 3D la rueda usa el mismo zoom que los botones y el pellizco (touchZoom) y no llama a toFree en ninguna cámara',
      wheel.slice(0, 600));
  });

  await test('LU3.3: en las cámaras que van con el coche, Alejar desde la salida abre el objetivo hasta un tope', () => {
    const bad = [];
    const min = D.LENS_MIN;
    for (const mode of ['persecucion', 'tv', 'helicoptero', 'a-bordo']) {
      const { camera, director } = rig(mode);
      camera.zoomBy(1 / 1.25);
      const once = director.touchAdjust.lens;
      for (let k = 0; k < 50; k++) director.touchZoom(1 / 1.25, null); // el pellizco, igual
      const floor = director.touchAdjust.lens;
      if (!(once < 1 && floor === min)) bad.push({ mode, once, floor });
    }
    assert(typeof min === 'number' && min < 1 && min >= 0.5 && bad.length === 0,
      'LU3: alejar desde la salida abre el objetivo por debajo de 1 hasta LENS_MIN (entre 0,5 y 1), con los botones y con el pellizco',
      JSON.stringify({ min, bad }));
  });

  await test('LU3.4: muchas pulsaciones no pasan de los topes; en 2D los botones siguen igual', () => {
    const bad = [];
    const tops = {
      vista: [VISTA_ZOOM_MAX, VISTA_ZOOM_MIN], cenital: [6, 0.3], 'cenital-giro': [6, 0.3],
      libre: [1 / G.ORBIT_MIN, 1 / G.ORBIT_MAX],
    };
    for (const mode of MODES) {
      const [hi, lo] = tops[mode] ?? [LENS_MAX, D.LENS_MIN];
      const { camera, director } = rig(mode);
      for (let k = 0; k < 200; k++) camera.zoomBy(1.25);
      const up = closeness(director);
      for (let k = 0; k < 400; k++) camera.zoomBy(1 / 1.25);
      const down = closeness(director);
      if (Math.abs(up - hi) > 1e-9 || Math.abs(down - lo) > 1e-9 || director.mode !== mode) bad.push({ mode, up, hi, down, lo });
    }
    const flat = new Camera();
    flat.currentMode = 'free';
    const z0 = flat.targetZoom;
    flat.zoomBy(1.25);
    const flatOk = Math.abs(flat.targetZoom - z0 * 1.25) < 1e-9 && !flat.view3d;
    assert(bad.length === 0 && flatOk, 'LU3: en cada cámara el zoom se queda en sus topes, y en 2D los botones cambian el zoom como antes',
      JSON.stringify({ bad: bad.slice(0, 4), flatOk }));
  });
}
