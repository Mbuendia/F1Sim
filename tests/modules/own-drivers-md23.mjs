// MD23 — Tus pilotos, bien marcados (Sprint 17). Contrato aprobado por el usuario el 30/11/2026 («Sí, adelante», opción A):
//  [DC2, aprobado el 01/01/2027: «No quiero que ponga tuyo»] En los marcadores, el casco de tu equipo en lugar de «Tuyo».
//  1. En la torre tus dos pilotos marcados (franja, tinte y casco) y ningún otro, en la carrera profesional, la libre y
//     el multijugador (cada uno los suyos), en el anfitrión y en el invitado.
//  2. La cabecera «Tus pilotos» con los dos y su posición, que se actualiza y selecciona al pulsar.
//  3. La telemetría, el panel de velocidad y datos y el muro dicen «Tu piloto» o «Rival», igual en el anfitrión y en el invitado.
//  4. Se entiende sin depender del color, con buen contraste y sin desplazamiento horizontal en el móvil.
//  5. La carrera no cambia y siguen pasando los tests de la torre, el muro y el invitado.
//  6. En el juego, capturas de escritorio y móvil del anfitrión y del invitado en docs/md23/ con su explicación.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, existsSync, statSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const count = (html, re) => (html.match(re) ?? []).length;

export default async function run({ server, assert, test }) {
  const { RaceSimulation } = await server.ssrLoadModule('/src/simulation/RaceSimulation.ts');
  const { Leaderboard } = await server.ssrLoadModule('/src/components/Leaderboard.tsx');
  const { BottomTelemetryDock } = await server.ssrLoadModule('/src/components/BottomTelemetryDock.tsx');
  const { RightStatsPanel } = await server.ssrLoadModule('/src/components/RightStatsPanel.tsx');
  const { WallPanel } = await server.ssrLoadModule('/src/components/WallPanel.tsx');
  const { OwnTag } = await server.ssrLoadModule('/src/components/OwnTag.tsx');
  const sim = new RaceSimulation('monza');
  const cars = sim.cars;
  const mineTeam = cars[4].team.id;
  const mine = cars.filter(c => c.team.id === mineTeam);
  const rival = cars.find(c => c.team.id !== mineTeam);
  const tower = (ids, list = cars, selected = null) => renderToStaticMarkup(createElement(Leaderboard, { cars: list, selectedCarId: selected, onSelectCar() {}, fastestLapDriverName: null, leaderLap: 1, ownCarIds: ids }));

  await test('MD23.1: tus pilotos en la torre', () => {
    const html = tower(mine.map(c => c.id));
    const rows = html.split('data-own="true"').length - 1;
    const tagged = count(html, /data-ownership="tuyo"/g);
    const onlyMine = mine.every(c => new RegExp(`data-own="true"[^>]*>[\\s\\S]{0,1600}?${c.driver.code}`).test(html));
    const none = !/data-own="true"/.test(tower([])) && !/data-own-bar/.test(tower([]));
    // Anfitrión (profesional, libre y anfitrión del multijugador): tus coches son los del muro (teamCars). Invitado: los de su equipo; el espectador, ninguno.
    const app = src('src/App.tsx'), client = src('src/components/ClientRace.tsx');
    const wired = /rejoin=\{rejoinEstimate\}\n            ownCarIds=\{teamCars\.map\(c => c\.id\)\}/.test(app)
      && /leaderLap=\{slow\?\.lap \?\? 0\} ownCarIds=\{own\.map\(car => car\.id\)\}/.test(client)
      && /const own = player && myTeamId \? cars\.filter\(car => car\.team\.id === myTeamId\) : \[\];/.test(client);
    const css = src('src/components/Leaderboard.module.css');
    // La franja y el tinte, con el color de tu equipo aclarado (se ve con cualquier equipo sobre el fondo oscuro).
    const look = /\.ownRow \{ --cb: color-mix\(in srgb, var\(--c\) 60%, var\(--text\)\); border-left-width: 6px !important; border-left-color: var\(--cb\) !important; background: color-mix\(in srgb, var\(--cb\) 14%, var\(--panel\)\); \}/.test(css);
    assert(rows === 2 && tagged === 2 && onlyMine && none && wired && look, 'MD23: en la torre tus dos pilotos salen marcados (franja ancha, tinte de tu equipo y casco) y ningún otro; en el anfitrión con los coches de tu muro y en el invitado con los de tu equipo',
      JSON.stringify({ rows, tagged, onlyMine, none, wired, look }));
  });

  await test('MD23.2: la cabecera «Tus pilotos»', () => {
    const ids = mine.map(c => c.id);
    const before = tower(ids);
    const bar = before.slice(before.indexOf('data-own-bar'));
    const chips = count(bar, /data-own-car=/g) === 2 && mine.every(c => bar.includes(`<b>${c.driver.code}</b>P${c.currentPosition}`)) && /Tus pilotos/.test(bar);
    // Cambia el orden: la cabecera dice el puesto nuevo.
    const moved = cars.map(c => ({ ...c, currentPosition: c.id === mine[0].id ? 1 : c.currentPosition + (c.currentPosition < mine[0].currentPosition ? 1 : 0) }));
    const after = tower(ids, moved);
    const updates = after.slice(after.indexOf('data-own-bar')).includes(`<b>${mine[0].driver.code}</b>P1`);
    const selects = /onClick=\{\(\) => onSelectCar\(car\.id\)\}/.test(src('src/components/Leaderboard.tsx')) && /aria-pressed="true"/.test(tower(ids, cars, mine[1].id));
    // Los tiempos se leen empezando por el líder (la cabecera va detrás en el código y arriba en pantalla).
    const order = before.indexOf('data-own-bar') > before.indexOf(cars.slice().sort((a, b) => a.currentPosition - b.currentPosition)[0].driver.code)
      && /\.ownBar \{ order: -1;/.test(src('src/components/Leaderboard.module.css'));
    assert(chips && updates && selects && order, 'MD23: la cabecera «Tus pilotos» enseña tus dos pilotos con su puesto, se actualiza cuando cambia el orden y al pulsar uno lo selecciona',
      JSON.stringify({ chips, updates, selects, order }));
  });

  await test('MD23.3: «Tu piloto» o «Rival» en los paneles', () => {
    const dock = own => renderToStaticMarkup(createElement(BottomTelemetryDock, { car: own ? mine[0] : rival, onSelectCar() {}, compact: true, own }));
    const stats = car => renderToStaticMarkup(createElement(RightStatsPanel, { car, defaultCar: car, totalLaps: 53, overallBestS1: null, overallBestS2: null, overallBestS3: null, ownCarIds: mine.map(c => c.id) }));
    const wallRival = renderToStaticMarkup(createElement(WallPanel, { reading: null, rival: { code: rival.driver.code } }));
    const panels = /data-ownership="tuyo"[^>]*>Tu piloto<b>/.test(dock(true)) && /data-ownership="rival"[^>]*>Rival<b>/.test(dock(false))
      && /data-own-line[\s\S]{0,200}data-ownership="tuyo"/.test(stats(mine[0])) && /data-own-line[\s\S]{0,200}data-ownership="rival"/.test(stats(rival))
      && /data-wall-rival/.test(wallRival) && /data-ownership="rival"/.test(wallRival) && renderToStaticMarkup(createElement(WallPanel, { reading: null })) === '';
    const app = src('src/App.tsx'), client = src('src/components/ClientRace.tsx'), wall = src('src/components/WallPanel.tsx'), box = src('src/components/BoxControls.tsx');
    const host = /<OwnTag own=\{!detailIsRival\} code=\{detailCar\.driver\.code\}/.test(app) && /compact own=\{!detailIsRival\} \/>/.test(app)
      && /rival=\{detailIsRival \? \{ code: detailCar\.driver\.code \} : null\}/.test(app) && /ownCarIds=\{teamCars\.map\(c => c\.id\)\}\n/.test(app);
    const guest = /\{player && <OwnTag own=\{detailOwn\} code=\{detail\.driver\.code\}/.test(client) && /compact own \/>/.test(client)
      && /\{player && <WallPanel reading=\{null\} rival=\{\{ code: detail\.driver\.code \}\} \/>\}/.test(client) && /initialTab="track_weather" ownCarIds=\{own\.map\(car => car\.id\)\}/.test(client);
    const wallOwn = /<OwnTag own compact color=\{ownColor\} \/>/.test(wall) && /<OwnTag own compact color=\{p\.team\.color\} \/>/.test(box);
    assert(panels && host && guest && wallOwn, 'MD23: la telemetría, el panel de velocidad y datos, el muro y las órdenes dicen «Tu piloto» o «Rival», en el anfitrión y en el invitado',
      JSON.stringify({ panels, host, guest, wallOwn }));
  });

  await test('MD23.4: se entiende sin color y se lee bien', () => {
    const tag = own => renderToStaticMarkup(createElement(OwnTag, { own, code: 'VER', color: '#ffffff' }));
    const text = /Tu piloto<b>VER<\/b>/.test(tag(true)) && /Rival<b>VER<\/b>/.test(tag(false)) && /<svg[^>]*role="img"[^>]*aria-label="Tu piloto"/.test(renderToStaticMarkup(createElement(OwnTag, { own: true, compact: true })));
    // El texto va en claro sobre el fondo del panel (no sobre el color del equipo): contraste con las variables del sistema.
    const tokens = Object.fromEntries([...src('src/index.css').matchAll(/(--[a-z0-9-]+)\s*:\s*(#[0-9a-f]{6});/gi)].map(m => [m[1], m[2]]));
    const lum = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const contrast = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
    const own = contrast(tokens['--text'], tokens['--panel-2']), rivalC = contrast(tokens['--text-3'], tokens['--panel']);
    const css = src('src/components/OwnTag.module.css');
    const panelBg = /\.tag \{[^}]*background: var\(--panel-2\); color: var\(--text\);/.test(css) && /\.tag\[data-ownership='rival'\] \{[^}]*color: var\(--text-3\)/.test(css);
    // En el móvil: la cabecera se parte en líneas y sus botones miden lo que un dedo.
    const lb = src('src/components/Leaderboard.module.css');
    const mobile = /\.ownBar \{[^}]*flex-wrap: wrap;/.test(lb) && /@media \(pointer: coarse\) \{ \.ownChip \{ min-height: var\(--toque\); \} \}/.test(lb);
    assert(text && own >= 4.5 && rivalC >= 4.5 && panelBg && mobile, 'MD23: la marca lleva siempre texto («Tu piloto» o «Rival») o, en los marcadores, el dibujo del casco con su nombre para el lector de pantalla, se lee con buen contraste y en el móvil la cabecera se parte y sus botones miden lo que un dedo',
      JSON.stringify({ text, own: +own.toFixed(2), rival: +rivalC.toFixed(2), panelBg, mobile }));
  });

  await test('MD23.5: la carrera no cambia', () => {
    const race = ['src/simulation/RaceSimulation.ts', 'src/engine/EngineHost.ts', 'src/engine/RaceSession.ts'].filter(f => existsSync(f)).every(f => !/OwnTag|ownCarIds/.test(src(f)));
    const catalog = src('tests/catalog.mjs');
    const neighbours = ['client-race-n8', 'guest-info-mj3', 'own-drivers-md23'].every(id => catalog.includes(`"id": "${id}"`));
    // La línea del muro del invitado sigue tal cual la pide MJ3.
    const mj3 = src('src/components/ClientRace.tsx').includes('<WallPanel reading={reading} />');
    assert(race && neighbours && mj3, 'MD23: solo cambian los paneles (la carrera no sabe nada de esto) y siguen en la suite los tests de la torre, el muro y el invitado',
      JSON.stringify({ race, neighbours, mj3 }));
  });

  await test('MD23.6: capturas y explicación', () => {
    const shots = ['anfitrion-escritorio.png', 'anfitrion-movil.png', 'invitado-escritorio.png', 'invitado-movil.png'].map(f => `docs/md23/${f}`);
    const shotsOk = shots.every(f => existsSync(f) && statSync(f).size > 20000);
    const doc = existsSync('docs/md23-tus-pilotos.md') && /Probado en el juego/.test(src('docs/md23-tus-pilotos.md'));
    assert(shotsOk && doc, 'MD23: capturas de escritorio y móvil del anfitrión y del invitado (docs/md23/), con su explicación',
      JSON.stringify({ doc, shots: shots.map(f => [f, existsSync(f)]) }));
  });
}
