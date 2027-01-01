// DC2, DC3 y DC4 — Tu coche y el piloto elegido marcados, la cámara va con quien eliges y los botones a la vista (Sprint 22).
// Contrato propuesto el 01/01/2027, aprobado el 01/01/2027 («Sí, apruébalas») del usuario:
//  DC2.1 «Tuyo» no sale en ninguna pantalla: en su lugar, un casco pequeño con el color de tu equipo, que un lector de pantalla
//        lee «Tu piloto». En la torre lo llevan tus dos pilotos y nadie más. La telemetría sigue diciendo «Tu piloto» o «Rival».
//  DC2.2 El piloto elegido lleva un reborde rojo en la torre, en su tarjeta del muro y en su etiqueta de la pista, sea tuyo o no.
//  DC3   Elegir a un piloto en la torre, el muro o la pista lleva la cámara a él: desde la vista general o la libre, en persecución;
//        en las demás, sin cambiar de cámara. Quitar la selección devuelve la vista general. Igual para el invitado de una sala.
//  DC4   El botón del periódico está fijo abajo y se ve sin desplazarse; el resto de pantallas a pantalla completa de antes y después
//        de la carrera también tienen su botón principal a la vista.
//  En persona, antes de cerrar: Chrome a 320, 402 y 1.440 px y en apaisado, midiendo la posición de cada botón pantalla a pantalla.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const count = (html, re) => (html.match(re) ?? []).length;

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts');
  const { Leaderboard } = await load('/src/components/Leaderboard.tsx');
  const { OwnTag } = await load('/src/components/OwnTag.tsx');
  const cars = new RaceSimulation('monza').cars, mine = cars.filter(c => c.team.id === cars[4].team.id), rival = cars.find(c => c.team.id !== cars[4].team.id);
  const tower = selected => renderToStaticMarkup(createElement(Leaderboard, { cars, selectedCarId: selected, onSelectCar() {}, fastestLapDriverName: null, leaderLap: 1, ownCarIds: mine.map(c => c.id) }));

  await test('DC2.1: un casco en lugar de «Tuyo»', () => {
    const html = tower(null), tag = renderToStaticMarkup(createElement(OwnTag, { own: true, compact: true, color: '#ff8000' }));
    const helmet = /<svg/.test(tag) && /aria-label="Tu piloto"/.test(tag) && tag.includes('#ff8000') && !/>\s*Tu/.test(tag);
    const words = ['Leaderboard', 'WallPanel', 'BoxControls', 'BottomTelemetryDock', 'RightStatsPanel', 'CurtainScreen', 'ClientRace', 'OwnTag'].filter(f => />\s*Tuyo\s*<|'Tuyo'/.test(src(`src/components/${f}.tsx`)));
    const full = renderToStaticMarkup(createElement(OwnTag, { own: true, code: 'NOR' })), other = renderToStaticMarkup(createElement(OwnTag, { own: false, code: 'VER' }));
    assert(helmet && !/Tuyo/.test(html) && count(html, /aria-label="Tu piloto"/g) === 2 && words.length === 0 && /Tu piloto/.test(full) && /Rival/.test(other),
      'DC2: casco del color del equipo, con nombre para lectores de pantalla, en tus dos pilotos y sin la palabra «Tuyo»', JSON.stringify({ helmet, tags: count(html, /aria-label="Tu piloto"/g), words }));
  });

  await test('DC2.2: el elegido, con reborde rojo', async () => {
    const chosen = [mine[0], rival].map(c => tower(c.id)).every(html => count(html, /data-chosen="true"/g) === 1) && !/data-chosen="true"/.test(tower(null));
    const red = file => /\[data-chosen="true"\][^{]*\{[^}]*(outline|box-shadow|border)[^}]*var\(--accion\)/.test(src(`src/components/${file}.module.css`));
    const M = await load('/src/renderer/selectionMarker.ts'), used = [];
    const ctx = new Proxy({ measureText: () => ({ width: 50 }) }, { get: (t, k) => t[k] ?? (() => {}), set: (t, k, v) => { t[k] = v; if (k === 'strokeStyle') used.push(String(v)); return true; } });
    M.drawSelectionMarker(ctx, 100, 100, M.markerLabel(rival), 0, true);
    const wall = /data-chosen=\{/.test(src('src/components/BoxControls.tsx'));
    assert(chosen && red('Leaderboard') && red('BoxControls') && wall && used.some(c => /^#e10600$/i.test(c)),
      'DC2: uno solo, sea tuyo o rival, con reborde rojo en la torre, en el muro y en la pista', JSON.stringify({ chosen, torre: red('Leaderboard'), muro: red('BoxControls') && wall, pista: used }));
  });

  await test('DC3: la cámara va con quien eliges', async () => {
    const { cameraOnSelect } = await load('/src/scene3d/cameras.ts'), M = ['cenital', 'cenital-giro', 'persecucion', 'tv', 'helicoptero', 'a-bordo'];
    const goes = cameraOnSelect('vista', 4) === 'persecucion' && cameraOnSelect('libre', 4) === 'persecucion' && M.every(m => cameraOnSelect(m, 4) === m);
    const back = ['persecucion', 'a-bordo', 'helicoptero'].every(m => cameraOnSelect(m, null) === 'vista') && cameraOnSelect('tv', null) === 'tv' && cameraOnSelect('vista', null) === 'vista';
    const canvas = src('src/components/RaceCanvas.tsx');
    // Una sola fuente: la cámara sigue al elegido, venga de la torre, del muro o de la pista, en el anfitrión y en el invitado.
    const one = /cameraOnSelect\(director\.mode, selectedCarId\)/.test(canvas) && !/'Dejar de seguir' : 'Seguir'/.test(canvas) && canvas.includes('aria-label="Quitar la selección"');
    assert(goes && back && one, 'DC3: elegir lleva la cámara, sin perder el modo que tengas, y quitar la selección vuelve a la vista general', JSON.stringify({ goes, back, one }));
  });

  await test('DC4: el botón del periódico, fijo abajo', () => {
    const css = src('src/components/ChallengeNewspaperScreen.module.css'), rule = (css.match(/\n\.actions \{([^}]*)\}/) ?? [])[1] ?? '';
    assert(/position: (sticky|fixed)/.test(rule) && /bottom:/.test(rule) && /safe-area-inset-bottom/.test(css), 'DC4: el botón se queda abajo aunque el periódico sea más largo que la pantalla, y no lo tapa la barra del iPhone', rule.trim());
  });
}
