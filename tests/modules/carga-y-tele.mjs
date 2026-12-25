// Arreglos vistos en el juego publicado tras la PR #56. Contrato acordado con el usuario el 25/12/2026 («Sí, prepáralos»), con una
// comprobación por arreglo:
//  1. Carga tras publicar: el navegador pregunta siempre por la portada (firebase.json, «no-cache» en `/` y en /index.html; los archivos
//     con huella siguen guardados un año). Si aun así falta un archivo del juego, la página se recarga sola una vez, y solo una: si vuelve
//     a faltar sale «Algo ha fallado», como siempre. Un error distinto, sin conexión o sin poder apuntar el intento, no recarga nada.
//  2. Televisión: el coche que sigue la tele lleva su nombre en todos los planos, a ×1, ×2, ×4 y ×8, también en los del helicóptero, que
//     con el juego acelerado va más alto. De los demás, como hasta ahora: solo los que están cerca.
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { raceFactory } from '../support/race.mjs';

/** Segundos de carrera por segundo real a ×1, ×2, ×4 y ×8. */
const PACES = { '×1': 2.2, '×2': 5, '×4': 10, '×8': 20 };
const LAP_SEC = 85, FPS = 20;

/** Ventana falsa: apunta las recargas y guarda (o no deja guardar) el intento. */
const fakeWindow = ({ onLine = true, blocked = false } = {}) => {
  const kept = new Map(), win = { reloads: 0, navigator: { onLine }, location: { reload: () => { win.reloads++; } } };
  win.sessionStorage = {
    getItem: k => { if (blocked) throw new Error('bloqueado'); return kept.has(k) ? kept.get(k) : null; },
    setItem: (k, v) => { if (blocked) throw new Error('bloqueado'); kept.set(k, String(v)); },
  };
  return win;
};

export default async function run({ server, assert, test }) {
  await test('Carga tras publicar', async () => {
    const headers = JSON.parse(readFileSync('firebase.json', 'utf8')).hosting.headers;
    const cache = source => headers.find(rule => rule.source === source)?.headers.find(h => h.key === 'Cache-Control')?.value ?? '';
    assert(cache('/') === 'no-cache' && cache('/index.html') === 'no-cache' && /max-age=31536000, immutable/.test(cache('/assets/**')),
      'Carga: la portada se pregunta siempre y los archivos con huella siguen guardados un año', JSON.stringify([cache('/'), cache('/index.html'), cache('/assets/**')]));

    const { reloadForNewBuild } = await server.ssrLoadModule('/src/utils/staleBuild.ts');
    // Lo que dicen Chrome, Firefox y Safari (y Vite, con los estilos) cuando el archivo ya no está.
    const missing = ['Failed to fetch dynamically imported module: https://f1/assets/App-viejo.js', 'error loading dynamically imported module: https://f1/assets/App-viejo.js',
      'Importing a module script failed.', "'text/html' is not a valid JavaScript MIME type.", 'Unable to preload CSS for /assets/App-viejo.css'].map(text => new TypeError(text));
    const once = missing.filter(error => { const win = fakeWindow(); return reloadForNewBuild(error, win) === true && reloadForNewBuild(error, win) === false && win.reloads === 1; });
    assert(once.length === missing.length, 'Carga: si falta un archivo del juego se recarga una vez, y a la segunda ya no', `${once.length} de ${missing.length}`);
    const quiet = [[new Error('Cannot read properties of undefined'), {}], [missing[0], { onLine: false }], [missing[0], { blocked: true }]]
      .map(([error, how]) => { const win = fakeWindow(how); return [reloadForNewBuild(error, win), win.reloads]; });
    assert(quiet.every(([did, n]) => did === false && n === 0), 'Carga: otro error, sin conexión o sin poder apuntarlo, no recarga', JSON.stringify(quiet));

    // El paracaídas de errores, que es donde salía «Algo ha fallado».
    const { AppErrorBoundary } = await server.ssrLoadModule('/src/components/AppErrorBoundary.tsx');
    const before = Object.getOwnPropertyDescriptor(globalThis, 'window'), log = console.error, win = fakeWindow();
    const fall = () => {
      const guard = new AppErrorBoundary({ children: null });
      guard.setState = next => { guard.state = { ...guard.state, ...next }; };
      guard.setState(AppErrorBoundary.getDerivedStateFromError(missing[0]));
      guard.componentDidCatch(missing[0], { componentStack: '' });
      return renderToStaticMarkup(guard.render());
    };
    let first, second;
    try { console.error = () => {}; Object.defineProperty(globalThis, 'window', { value: win, configurable: true, writable: true }); first = fall(); second = fall(); }
    finally { console.error = log; if (before) Object.defineProperty(globalThis, 'window', before); else delete globalThis.window; }
    assert(win.reloads === 1 && !first.includes('Algo ha fallado') && second.includes('Algo ha fallado') && second.includes('Recargar'),
      'Carga: la primera vez se recarga sin enseñar el fallo; si vuelve a faltar, sale el aviso con su botón', JSON.stringify({ reloads: win.reloads, first: first.replace(/<[^>]+>/g, ' ').trim().slice(0, 80) }));
  });

  await test('Nombre en la televisión', async () => {
    const { CameraDirector3D, drawLabels3D } = await server.ssrLoadModule('/src/scene3d/director3d.ts');
    const { Camera } = await server.ssrLoadModule('/src/renderer/Camera.ts');
    const { frameAt } = await server.ssrLoadModule('/src/scene3d/trackSpace.ts');
    const make = await raceFactory(server);
    /** Los nombres que se pintan con los coches a esas distancias de la cámara. */
    const names = (cars, distances, always) => {
      const out = [], ctx = new Proxy({}, { get: (o, k) => (k === 'measureText' ? text => ({ width: text.length * 6 }) : k === 'fillText' ? text => out.push(text) : k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
      drawLabels3D(ctx, cars, null, false, car => ({ x: 100 + 200 * cars.indexOf(car), y: 200, visible: true, distance: distances[cars.indexOf(car)] }), 900, 400, always);
      return out;
    };
    const rows = [], bad = [];
    for (const id of ['monaco', 'spa', 'marina-bay']) {
      const sim = make(id, 2), track = sim.activeTrack, [lead, other] = [...sim.cars].sort((a, b) => a.currentPosition - b.currentPosition);
      const put = (car, t) => { const p = frameAt(track, t); car.trackT = ((t % 1) + 1) % 1; car.worldX = p.x; car.worldY = p.y; car.worldAngle = p.angle; };
      // Sin elegir a nadie, la tele sigue al primero; con un coche elegido, a ese.
      for (const chosen of [null, other.id]) for (const [speed, pace] of Object.entries(PACES)) {
        const camera = new Camera(); camera.view3d = true; camera.mode3d = 'tv';
        const director = new CameraDirector3D(track, id, camera), star = chosen === null ? lead : other, rest = chosen === null ? other : lead;
        let far = 0, lost = 0, extra = 0;
        for (let k = 0, n = Math.ceil(LAP_SEC / pace * FPS); k < n; k++) {
          const time = k * pace / FPS; put(star, time / LAP_SEC); put(rest, time / LAP_SEC - 0.02);
          const eye = director.view([lead, other], chosen, time, 1 / FPS, 16 / 9, () => 0).view.position, away = car => Math.hypot(car.worldX - eye.x, car.worldY - eye.y, 1.8 - eye.z);
          const seen = names([star, rest], [away(star), away(rest)], director.tvCarId);
          if (away(star) >= 140) far++;
          if (!seen.some(text => text.startsWith(star.driver.code))) lost++;
          if (away(rest) >= 140 && seen.some(text => text.startsWith(rest.driver.code))) extra++;
        }
        rows.push([id, speed, far]);
        if (lost || extra || director.tvCarId !== star.id) bad.push({ id, speed, chosen, lost, extra, tv: director.tvCarId });
      }
    }
    assert(rows.some(([, speed, far]) => speed === '×2' && far > 0) && bad.length === 0, 'Tele: el coche que sigue lleva su nombre en todos los planos, a ×1, ×2, ×4 y ×8, y los demás solo de cerca', JSON.stringify(bad.slice(0, 4)));

    const sim = make('monaco', 2), others = ['vista', 'cenital', 'persecucion', 'libre'].filter(mode => {
      const camera = new Camera(); camera.view3d = true; camera.mode3d = 'tv';
      const director = new CameraDirector3D(sim.activeTrack, 'monaco', camera); director.view(sim.cars, null, 0, 1 / FPS, 16 / 9, () => 0);
      camera.mode3d = mode; director.view(sim.cars, null, 1, 1 / FPS, 16 / 9, () => 0);
      return director.tvCarId !== null;
    });
    const canvas = readFileSync('src/components/RaceCanvas.tsx', 'utf8');
    assert(others.length === 0 && /\}, w, h, cut \? null : director\.tvCarId\);/.test(canvas), 'Tele: solo cambia la televisión, y la carrera usa ese nombre', others.join(', '));
  });
}
