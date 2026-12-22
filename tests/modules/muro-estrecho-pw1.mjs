// PW1, arreglo del 22/12/2026 — Con el muro estrecho, cada control de la tarjeta de piloto recibe sus toques (el
// interruptor «Estratega» tapaba la etiqueta de estado y «Radio», y «Seguir» se metía debajo de la tarjeta de al lado).
// Una sola comprobación, acordada con el usuario el 22/12/2026 («Sí, aplícalo»). Con el muro tal como lo pinta la
// aplicación (BoxControls, las vistas del motor y todo su CSS), un nombre largo (MAG #88) y cada etiqueta de estado, en
// móviles de 320, 360, 390 y 430 px, a 1.024 px con la tabla de posiciones, de 1.024 a 1.280 px con el detalle del coche
// abierto y en la columna del invitado de una sala:
//  - la etiqueta se lee entera, y la etiqueta, «Radio», «Estratega» y cada orden reciben el toque en toda su superficie;
//  - ninguna de esas piezas se sale de su tarjeta;
//  - a cada ancho, la tarjeta mide lo mismo con cualquier etiqueta (V3: el circuito no cambia de tamaño con un aviso);
//  - a 1.024 px, abrir el detalle no agranda el muro: el circuito se quedaba en 21 px de alto (caso añadido el mismo día,
//    también con su «Sí, aplícalo»). Ahí se ve un piloto cada vez, así que se tocan también los velocímetros que lo eligen.
// Los demás tests de interfaz leen el HTML y no ven quién tapa a quién: este lo mide en el Chrome instalado, sin ventana
// (la variable CHROME cambia la ruta). Si no hay Chrome falla y lo dice: una prueba sin ejecutar no es un PASS.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { raceFactory } from '../support/race.mjs';
import { viewsFactory } from '../support/views.mjs';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
/** Ancho de la ventana y anchos del muro en ella: con posiciones, 248 px menos; con el detalle, 360 px menos. */
const CASES = [
  ...[320, 360, 390, 430].map(width => ({ page: 'own', width, walls: [width] })),
  { page: 'own', width: 1024, walls: [776, 664] },
  { page: 'own', width: 1024.8, walls: [664.8] }, // con el zoom del navegador hay anchos con decimales
  { page: 'own', width: 1280, walls: [680, 720, 760, 800, 920] },
  { page: 'guest', width: 900, walls: [334] },
];
const order = (car, status) => ({ id: 'x', carId: car.id, issuer: 'user', compound: 'hard', status, createdAt: 0, commitmentProgress: 2.9, entryProgress: 2.95, message: 'Parada en esta vuelta' });
const LABELS = {
  '': () => {},
  PROGRAMADA: car => { car.pitStop.plannedStops = [{ lap: 24, compound: 'hard' }]; },
  ACEPTADA: car => { car.pitStop.activeBoxOrder = order(car, 'accepted'); },
  CONFIRMADA: car => { car.pitStop.activeBoxOrder = order(car, 'committed'); },
  ESPERANDO: car => { Object.assign(car.pitStop, { waitingForBox: true, boxWaitTimer: 1.2 }); },
  'EN SERVICIO': car => { car.isInPitLane = true; Object.assign(car.pitStop, { isPitting: true, currentStopTimer: 1, stopDuration: 2.4 }); },
};

/** Corre dentro de la página: toca cada pieza punto a punto y devuelve los fallos y los altos de las tarjetas y del muro. */
async function measure(pages, cases) {
  const wrong = [], heights = {}, tall = {};
  let pieces = 0;
  for (const { page, width, walls } of cases) {
    const frame = document.createElement('iframe');
    frame.style.cssText = `width:${width}px;height:9000px;border:0`; // alto de sobra: solo se toca lo que está a la vista
    frame.srcdoc = pages[page];
    await new Promise(done => { frame.onload = done; document.body.append(frame); });
    const doc = frame.contentDocument;
    await Promise.all([...doc.fonts].map(font => font.load()));
    for (const wall of walls) for (const box of doc.querySelectorAll('[data-label]')) {
      box.style.width = `${wall}px`;
      box.style.width = `${2 * wall - box.querySelector('[class*="_controls"]').offsetWidth}px`; // en la sala lleva un marco
      (tall[`${width} ${wall}`] ??= []).push(box.querySelector('[class*="_controls"]').offsetHeight);
      const cards = [...box.querySelectorAll('[class*="pilotCard"]')], pickers = cards.every(card => card.offsetWidth) ? [] : [...box.querySelectorAll('[class*="speedometer"]')];
      for (const card of cards) {
        if (!card.offsetWidth) continue; // un piloto cada vez
        const where = `${page === 'own' ? 'muro' : 'invitado'} ${wall} ${box.dataset.label || 'sin etiqueta'}`;
        const { paddingLeft, paddingRight } = doc.defaultView.getComputedStyle(card), edge = card.getBoundingClientRect();
        const status = card.querySelector('[class*="pilotIdentity"] > [class*="badge"]');
        if (Boolean(status) !== Boolean(box.dataset.label)) wrong.push(`${where}: la etiqueta no es la pedida`);
        if (status && status.scrollWidth > status.clientWidth) wrong.push(`${where}: la etiqueta sale cortada`);
        for (const [name, piece] of [
          ...(status ? [['la etiqueta', status]] : []), ['«Radio»', card.querySelector('[data-radio]')], ['«Estratega»', card.querySelector('[class*="delegate"]')],
          ...pickers.map(picker => ['el velocímetro', picker]),
          ...[...card.querySelectorAll('[class*="orderRow"] :is(label, button)')].map(control => [control.matches('label') ? 'un compuesto' : `«${control.textContent}»`, control]),
        ]) {
          const { left, right, top, bottom } = piece.getBoundingClientRect(), out = Math.max(edge.left + parseFloat(paddingLeft) - left, right - edge.right + parseFloat(paddingRight));
          let points = 0, lost = 0;
          for (let x = left + 2; x < right - 1; x += 4) for (let y = top + 2; y < bottom - 1; y += 4) {
            const hit = doc.elementFromPoint(x, y);
            points++;
            // En las esquinas que recorta la forma del botón asoma el fondo de su tarjeta: ahí no manda otro control.
            if (!piece.contains(hit) && (!card.contains(hit) || hit.closest('label, button'))) lost++;
          }
          pieces++;
          if (out > 0.5 && card.contains(piece)) wrong.push(`${where}: ${name} se sale ${Math.round(out)} px`);
          if (lost || !points) wrong.push(`${where}: ${name} recibe el ${points ? Math.floor(100 * (1 - lost / points)) : 0} % de sus toques`);
        }
        (heights[`${page === 'own' ? 'muro' : 'invitado'} ${wall}`] ??= []).push(Math.round(card.offsetHeight));
      }
    }
    frame.remove();
  }
  return { pieces, wrong, heights, tall };
}

export default async function run({ server, assert, test }) {
  const make = await raceFactory(server), wallProps = await viewsFactory(server);

  await test('PW1: con el muro estrecho, cada control de la tarjeta recibe sus toques', async () => {
    const { BoxControls } = await server.ssrLoadModule('/src/components/BoxControls.tsx');
    const { default: room } = await server.ssrLoadModule('/src/components/ClientRace.module.css');
    await server.ssrLoadModule('/src/index.css');
    const walls = Object.entries(LABELS).map(([label, put]) => {
      const sim = make('barcelona', 2), [car, mate] = sim.cars;
      mate.driver.teamId = car.driver.teamId; mate.team = structuredClone(car.team);
      sim.cars.forEach((c, i) => { Object.assign(c.driver, { code: 'MAG', number: 88 }); c.currentPosition = 19 + i; put(c); });
      return [label, renderToStaticMarkup(createElement(BoxControls, wallProps(sim, car, sim.cars)))];
    });
    // El CSS ya compilado por Vite (con los nombres de clase del HTML) y las tipografías del juego, dentro de la página.
    const sheets = [];
    for (const [id, mod] of server.moduleGraph.idToModuleMap) if (id.endsWith('.css')) sheets.push(JSON.parse(/__vite__css = (".*")/.exec((await server.transformRequest(mod.url)).code)[1]));
    const css = sheets.join('\n').replace(/url\(['"]?[^'")]*?\/fonts\/([\w-]+\.woff2)['"]?\)/g, (_, file) => `url(data:font/woff2;base64,${readFileSync(`public/fonts/${file}`).toString('base64')})`);
    const page = wrap => `<!doctype html><meta charset="utf-8"><style>${css}</style>${walls.map(([label, wall]) => `<div data-label="${label}">${wrap(wall)}</div>`).join('')}`;
    const pages = { own: page(wall => wall), guest: page(wall => `<section class="${room.wall}"><div class="${room.car}">${wall}</div></section>`) };

    const dir = mkdtempSync(join(tmpdir(), 'f1sim-muro-')), file = join(dir, 'muro.html');
    let seen = { error: `No hay Chrome en ${CHROME}: no se ha medido nada` };
    if (existsSync(CHROME)) try {
      writeFileSync(file, `<!doctype html><meta charset="utf-8"><body><script>(${measure})(${JSON.stringify(pages).replace(/<\//g, '<\\/')}, ${JSON.stringify(CASES)})
        .catch(error => ({ error: String(error?.stack ?? error) })).then(result => { document.body.innerHTML = ''; document.body.dataset.result = encodeURIComponent(JSON.stringify(result)); });</script></body>`);
      const { stdout } = spawnSync(CHROME, ['--headless=new', `--user-data-dir=${join(dir, 'perfil')}`, '--no-first-run', '--virtual-time-budget=20000', '--dump-dom', `file:///${file.replace(/\\/g, '/')}`], { encoding: 'utf8', timeout: 60000, maxBuffer: 1 << 26 });
      seen = JSON.parse(decodeURIComponent(/data-result="([^"]*)"/.exec(stdout ?? '')?.[1] ?? '%7B%22error%22%3A%22Chrome%20no%20ha%20devuelto%20la%20medida%22%7D'));
    } finally { rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }

    const uneven = Object.entries(seen.heights ?? {}).filter(([, all]) => new Set(all).size > 1).map(([where, all]) => `${where}: ${[...new Set(all)].join(' y ')} px`);
    const sample = [...new Map((seen.wrong ?? []).map(w => [w.split(' ').slice(0, 2).join(' '), w])).values()].slice(0, 12).join(' | ');
    assert(!seen.error && seen.pieces > 0 && seen.wrong.length === 0 && uneven.length === 0,
      'PW1: en móviles de 320 a 430 px, a 1.024 px con posiciones, de 1.024 a 1.280 px con el detalle y en la columna del invitado, con cualquier etiqueta, la etiqueta, «Radio», «Estratega» y las órdenes reciben todos sus toques, ninguna se sale de la tarjeta y la tarjeta mide siempre lo mismo',
      seen.error ?? `${seen.pieces} piezas tocadas; ${seen.wrong.length} fallos${sample ? `, p. ej. ${sample}` : ''}${uneven.length ? `; altos distintos: ${uneven.join(' | ')}` : ''}`);
    const [table, detail] = ['1024 776', '1024 664'].map(where => Math.max(...(seen.tall?.[where] ?? [NaN])));
    assert(detail <= table, 'PW1: a 1.024 px, abrir el detalle del coche no agranda el muro, así que el circuito mide lo mismo que con la tabla de posiciones',
      seen.error ?? `con posiciones, ${table} px; con el detalle, ${detail} px`);
  });
}
