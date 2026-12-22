// VS4, arreglo del 22/12/2026 — Los medidores de la tarjeta del muro se leen siempre (la ficha de VS4 lo dejó «sin
// resolver»). Una sola comprobación, acordada con el usuario el 22/12/2026 («Aplícalo»). Con el muro tal como lo pinta la
// aplicación (BoxControls, las vistas del motor y todo su CSS), en ventanas de 1.280, 1.440 y 1.920 px con la tabla de
// posiciones, con el detalle del coche y sin nada al lado, y en móviles de 390 y 320 px; con todas las etiquetas de estado,
// el neumático y la batería al 100 % y un margen de combustible de dos cifras:
//  - ninguna pieza de un medidor (icono, barra o cifra) ni la cuenta de paradas pisa a otra ni queda cortada;
//  - a cada ancho, la tarjeta mide lo mismo con cualquier etiqueta (V3: el circuito no cambia de tamaño con un aviso).
// Los demás tests de interfaz leen el HTML y no ven si algo se pisa: este lo mide en el Chrome instalado, sin ventana (la
// variable CHROME cambia la ruta). Si no hay Chrome falla y lo dice: una prueba sin ejecutar no es un PASS.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { raceFactory } from '../support/race.mjs';
import { viewsFactory } from '../support/views.mjs';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
/** Ancho de la ventana → anchos del muro en ella: con posiciones (248 px), con el detalle (360 px) y sin nada al lado. */
const WINDOWS = { 1280: [1032, 920, 1280], 1440: [1192, 1080, 1440], 1920: [1672, 1312, 1560, 1920], 390: [390], 320: [320] };
const order = (car, status) => ({ id: 'x', carId: car.id, issuer: 'user', compound: 'hard', status, createdAt: 0, commitmentProgress: 2.9, entryProgress: 2.95, message: 'Parada en esta vuelta' });
const LABELS = {
  '': () => {},
  PROGRAMADA: car => { car.pitStop.plannedStops = [{ lap: 24, compound: 'hard' }]; },
  ACEPTADA: car => { car.pitStop.activeBoxOrder = order(car, 'accepted'); },
  CONFIRMADA: car => { car.pitStop.activeBoxOrder = order(car, 'committed'); },
  ESPERANDO: car => { Object.assign(car.pitStop, { waitingForBox: true, boxWaitTimer: 1.2 }); },
  'EN SERVICIO': car => { car.isInPitLane = true; Object.assign(car.pitStop, { isPitting: true, currentStopTimer: 1, stopDuration: 2.4 }); },
  FIN: car => { car.status = 'finished'; },
};

/** Corre dentro de la página: mide cada tarjeta a la vista y devuelve los fallos y los altos. */
async function measure(page, windows) {
  const rect = target => { const { left, right, top, bottom } = target.getBoundingClientRect(); return { left, right, top, bottom }; };
  const inside = node => { const range = node.ownerDocument.createRange(); range.selectNode(node); return rect(range); };
  const wrong = [], heights = {};
  let cards = 0;
  for (const [width, walls] of Object.entries(windows)) {
    const frame = document.createElement('iframe');
    frame.style.cssText = `width:${width}px;height:900px;border:0`;
    frame.srcdoc = page;
    await new Promise(done => { frame.onload = done; document.body.append(frame); });
    const doc = frame.contentDocument;
    await Promise.all([...doc.fonts].map(font => font.load()));
    for (const wall of walls) for (const box of doc.querySelectorAll('[data-label]')) {
      box.style.width = `${wall}px`;
      for (const card of box.querySelectorAll('[class*="pilotCard"]')) {
        if (!card.getBoundingClientRect().width) continue; // en el móvil se ve un piloto cada vez
        const row = card.querySelector('[class*="gauges"]'), limits = rect(row), where = `${width}/${wall} ${box.dataset.label || 'sin etiqueta'}`;
        const parts = [...row.children].flatMap(gauge => {
          if (gauge.getAttribute('role') !== 'meter') return [['llave', rect(gauge.firstElementChild)], ['paradas', inside(gauge.lastChild)]];
          const name = gauge.getAttribute('aria-label').split(':')[0], [icon, bar, text] = gauge.children;
          return [[`icono de ${name}`, rect(icon.firstElementChild)], [`barra de ${name}`, rect(bar)], [`cifra de ${name}`, inside(text.firstChild)]];
        });
        parts.forEach(([name, a], i) => {
          if (a.left < limits.left - 0.5 || a.right > limits.right + 0.5) wrong.push(`${where}: ${name}, cortada`);
          for (const [other, b] of parts.slice(i + 1)) {
            if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5) wrong.push(`${where}: ${name} × ${other}`);
          }
        });
        cards++;
        (heights[`${width}/${wall}`] ??= []).push(Math.round(card.getBoundingClientRect().height));
      }
    }
    frame.remove();
  }
  return { cards, wrong, heights };
}

export default async function run({ server, assert, test }) {
  const make = await raceFactory(server), wallProps = await viewsFactory(server);

  await test('VS4: los medidores del muro se leen a cualquier ancho y con cualquier etiqueta', async () => {
    const { BoxControls } = await server.ssrLoadModule('/src/components/BoxControls.tsx');
    await server.ssrLoadModule('/src/index.css');
    const walls = Object.entries(LABELS).map(([label, put]) => {
      const sim = make('barcelona', 2), [car, mate] = sim.cars;
      mate.driver.teamId = car.driver.teamId; mate.team = structuredClone(car.team);
      sim.cars.forEach((c, i) => { c.tires.health = 100; c.currentPosition = 19 + i; put(c); });
      const props = wallProps(sim, car, sim.cars);
      for (const own of props.team.cars) { own.reading.energy.percent = 100; own.reading.fuel.reserveLaps = 10.5; }
      return `<div data-label="${label}">${renderToStaticMarkup(createElement(BoxControls, props))}</div>`;
    });
    // El CSS ya compilado por Vite (con los nombres de clase del HTML) y las tipografías del juego, dentro de la página.
    const sheets = [];
    for (const [id, mod] of server.moduleGraph.idToModuleMap) if (id.endsWith('.css')) sheets.push(JSON.parse(/__vite__css = (".*")/.exec((await server.transformRequest(mod.url)).code)[1]));
    const css = sheets.join('\n').replace(/url\(['"]?[^'")]*?\/fonts\/([\w-]+\.woff2)['"]?\)/g, (_, file) => `url(data:font/woff2;base64,${readFileSync(`public/fonts/${file}`).toString('base64')})`);
    const page = `<!doctype html><meta charset="utf-8"><style>${css}</style>${walls.join('')}`;

    const dir = mkdtempSync(join(tmpdir(), 'f1sim-medidores-')), file = join(dir, 'muro.html');
    let seen = { error: `No hay Chrome en ${CHROME}: no se ha medido nada` };
    if (existsSync(CHROME)) try {
      writeFileSync(file, `<!doctype html><meta charset="utf-8"><body><script>(${measure})(${JSON.stringify(page).replace(/<\//g, '<\\/')}, ${JSON.stringify(WINDOWS)})
        .catch(error => ({ error: String(error?.stack ?? error) })).then(result => { document.body.innerHTML = ''; document.body.dataset.result = encodeURIComponent(JSON.stringify(result)); });</script></body>`);
      const { stdout } = spawnSync(CHROME, ['--headless=new', `--user-data-dir=${join(dir, 'perfil')}`, '--no-first-run', '--virtual-time-budget=20000', '--dump-dom', `file:///${file.replace(/\\/g, '/')}`], { encoding: 'utf8', timeout: 60000, maxBuffer: 1 << 26 });
      seen = JSON.parse(decodeURIComponent(/data-result="([^"]*)"/.exec(stdout ?? '')?.[1] ?? '%7B%22error%22%3A%22Chrome%20no%20ha%20devuelto%20la%20medida%22%7D'));
    } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }

    const uneven = Object.entries(seen.heights ?? {}).filter(([, all]) => new Set(all).size > 1).map(([where, all]) => `${where}: ${[...new Set(all)].join(' y ')} px`);
    assert(!seen.error && seen.cards > 0 && seen.wrong.length === 0 && uneven.length === 0,
      'VS4: a 1.280, 1.440 y 1.920 px (con posiciones, con el detalle y sin nada) y en móviles de 390 y 320 px, con cualquier etiqueta, ningún medidor de la tarjeta pisa a otro ni se corta y la tarjeta mide siempre lo mismo',
      seen.error ?? (`${seen.cards} tarjetas medidas; ${seen.wrong.length} fallos${seen.wrong.length ? `, p. ej. ${[...new Map(seen.wrong.map(w => [w.split(' ')[0], w])).values()].slice(0, 8).join(' | ')}` : ''}${uneven.length ? `; altos distintos: ${uneven.join(' | ')}` : ''}`));
  });
}
