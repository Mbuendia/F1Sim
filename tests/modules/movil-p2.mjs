// Fallos del móvil, Prioridad 2 (el usuario, 26/12/2026): que todo se encuentre y se entienda. Contrato propuesto el 27/12/2026, pendiente del visto bueno del usuario:
//  1. Al crear carrera se pide «Tu nombre como jefe de equipo», con etiqueta y ejemplo; vacío no deja empezar, y el nombre sale en gestión, muro y resultados.
//  2. El menú avisa de que hay más modos debajo cuando no caben.
//  3. La pantalla de elegir equipo se abre con el equipo elegido a la vista.
//  4. El editor de livery dice «Arrastra para girar».
//  5. Las filas que se desplazan lo avisan en el lado por el que siguen.
//  6. Los iconos de la carrera llevan su nombre escrito.
//  7. En Ajustes cada selector tiene su título, y la presentación, la previa y las cortinillas van juntas.
//  8. Ajustes empieza por el sonido y acaba por la radio con IA, que dice qué se descarga en el móvil; sin sonido, la música no se puede elegir.
//  9. El selector de color lleva su degradado en el juego y sus mandos no se salen.
// 10. Cada diseño de casco se ve distinto, también en blanco, y bajo el casco de Equipo no hay barra negra.
// 11. El coche de Desarrollo lleva tu livery, con la pieza resaltada.
// 12. Firmar un patrocinio y fichar piden confirmación, con lo que cuestan.
// 13. «Atrás» del navegador vuelve a la pantalla anterior; en carrera, pregunta antes de salir.
// 14. Carrera libre: tiempo, vueltas y buscador de circuitos, con tarjetas compactas.
// 15. La vuelta de formación se puede saltar y la carrera se puede simular hasta el final, sin cambiar el motor.
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const src = f => { try { return readFileSync(f, 'utf8').replace(/\r\n/g, '\n'); } catch { return ''; } };
const html = (component, props) => renderToStaticMarkup(createElement(component, props)).replace(/<!-- -->/g, '');
const plain = markup => markup.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const noop = () => {};

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path), soft = path => load(path).catch(() => ({}));
  const F = await load('/src/simulation/Finance.ts'), app = src('src/App.tsx'), livery = src('src/components/LiveryEditor.tsx'), casco = src('src/components/HelmetEditor.tsx');

  await test('1, 2 y 3: nombre, modos y equipo', async () => {
    const { NewCareerScreen } = await load('/src/components/NewCareerScreen.tsx'), { nameProblem } = await soft('/src/utils/principal.ts'), { HubHeader } = await load('/src/components/HubHeader.tsx'), M = await load('/src/simulation/Management.ts');
    const pick = html(NewCareerScreen, { onStart: noop, onBack: noop }), css = src('src/components/Screens.module.css');
    assert(/Tu nombre como jefe de equipo/.test(pick) && /placeholder="[^"]{4,}"/.test(pick) && !/\.nameRow \.label[^}]*display:\s*none/.test(css), 'Móvil P2.1: el campo dice qué es y pone un ejemplo');
    assert(typeof nameProblem?.('') === 'string' && typeof nameProblem?.('   ') === 'string' && nameProblem?.('Ana') === null && /nameProblem\(/.test(src('src/components/NewCareerScreen.tsx')), 'Móvil P2.1: vacío o en blanco, avisa y no empieza');
    const head = principal => plain(html(HubHeader, { teamName: 'Aston Papá', seasonNumber: 1, round: 1, kpis: [], section: 'inicio', onSection: noop, principal }));
    const kept = name => M.parseManagement(JSON.stringify({ ...M.startManagement('astonmartin', 1, 7), ...(name ? { principal: name } : {}) }), 'astonmartin').principal;
    assert(/Jefe de equipo: Ana/.test(head('Ana')) && !/Jefe de equipo/.test(head(undefined)) && kept('Ana') === 'Ana' && !kept(undefined), 'Móvil P2.1: sale en la gestión y se guarda; las partidas de antes siguen sin nombre');
    assert(['WallPanel', 'RoundReportScreen'].every(f => /principal/.test(src(`src/components/${f}.tsx`))), 'Móvil P2.1: también en el muro y en los resultados');
    assert(/data-more-modes/.test(src('src/components/GameMenuScreen.tsx')), 'Móvil P2.2: el menú avisa de que hay más modos debajo');
    assert(/scrollIntoView\(/.test(src('src/components/NewCareerScreen.tsx')), 'Móvil P2.3: el equipo elegido, a la vista al abrir');
  });

  await test('4, 5 y 6: pistas y nombres', async () => {
    const { scrollHint } = await soft('/src/utils/scrollHint.ts'), { SpeedControls } = await load('/src/components/SpeedControls.tsx');
    assert(/Arrastra para girar/.test(livery), 'Móvil P2.4: el editor de livery dice cómo girar el coche');
    const at = (left, view, total) => JSON.stringify(scrollHint?.({ left, view, total }));
    assert(at(0, 348, 948) === '{"left":false,"right":true}' && at(300, 348, 948) === '{"left":true,"right":true}' && at(600, 348, 948) === '{"left":true,"right":false}' && at(0, 348, 348) === '{"left":false,"right":false}'
      && /[sS]crollHint|ScrollRow/.test(livery) && /[sS]crollHint|ScrollRow/.test(src('src/components/DriverSheet.tsx')), 'Móvil P2.5: la fila avisa por el lado en que sigue, en las plantillas y en la ficha del piloto');
    const bar = plain(html(SpeedControls, { currentSpeed: 1, isPaused: false, onSpeedChange: noop, raceTimeFormatted: '00:00:00', leaderLap: 1, totalLaps: 57 })), all = ['App', 'components/RaceCanvas', 'components/RaceMenu', 'components/AiStatusBadge', 'components/SpeedControls'].map(f => src(`src/${f}.tsx`)).join('\n');
    assert(/Pausa/.test(bar) && ['Salir', 'Pausa', 'Radio', 'Menú', 'Cámara', 'Alejar', 'Acercar'].every(name => new RegExp(`data-icon-name[^<]*>[^<]*${name}`).test(all)), 'Móvil P2.6: cada icono de la carrera lleva su nombre escrito');
  });

  await test('7 y 8: Ajustes', async () => {
    const Settings = (await load('/src/components/SettingsScreen.tsx')).default, { createFakeModelStore } = await load('/src/radio/model/ModelStore.ts');
    const page = level => html(Settings, { onBack: noop, storage: null, audio: { level, labels: ['Sonido apagado', 'Sonido bajo', 'Sonido alto'], onLevel: noop, credits: [], musicLevel: 1, onMusicLevel: noop },
      radioProps: { store: createFakeModelStore({ totalBytes: 276e6, chunkBytes: 1e6 }), choice: { variant: 'q4', options: ['q4'], mobile: true }, estimate: async () => ({ quota: 1e10, usage: 0 }), initialMode: 'ia', remember: false } });
    const off = page(0), order = ['ajustes-sonido', 'ajustes-graficos', 'ajustes-presentaciones', 'ajustes-controles', 'ajustes-datos', 'ajustes-radio'].map(id => off.indexOf(`id="${id}"`));
    assert(order.every((i, k) => i >= 0 && (k === 0 || i > order[k - 1])), 'Móvil P2.8: primero sonido y gráficos; la radio con IA, al final', order.join());
    const titles = [...off.matchAll(/data-group-title[^>]*>([^<]+)</g)].map(m => m[1]), wanted = ['Volumen del sonido', 'Volumen de la música', 'Vista de la carrera', 'Calidad', 'Presentación del circuito', 'Previa de la carrera', 'Cortinillas'];
    assert(wanted.every(t => titles.includes(t)), 'Móvil P2.7: cada selector, con su título a la vista', titles.join());
    const music = markup => (markup.match(/<input[^>]*name="ajustes-musica"[^>]*>/g) ?? []);
    assert(music(off).length === 3 && music(off).every(i => /disabled/.test(i)) && music(page(1)).every(i => !/disabled/.test(i)) && /[Ee]nciende el sonido/.test(plain(off)), 'Móvil P2.8: con el sonido apagado, la música no se elige y dice por qué');
    assert(/versión ligera/i.test(plain(off)) && /276 MB/.test(plain(off)) && /solo se descarga/i.test(plain(off)), 'Móvil P2.8: en el móvil dice que solo se descarga la versión ligera, y cuánto pesa');
  });

  await test('9, 10 y 11: colores, cascos y coche', async () => {
    const { Helmet } = await load('/src/components/Helmet.tsx'), { HELMET_DESIGNS } = await load('/src/data/helmets.ts'), css = src('src/components/ColorPicker.module.css'), parts = src('src/components/PartViewer.tsx');
    assert(/saturation[^}]*linear-gradient[^}]*linear-gradient/.test(css) && /hue[^}]*linear-gradient/.test(css) && [livery, casco].every(f => /from '\.\/ColorPicker'/.test(f) && !/from 'react-colorful'/.test(f)), 'Móvil P2.9: el degradado va en el juego, y la livery y el casco usan el mismo selector');
    const drawn = HELMET_DESIGNS.map(design => html(Helmet, { teamId: 'haas', number: 31, size: 96, config: { design, base: '#FFFFFF', second: '#E6002B', detail: '#F4F4F4', number: '#111111', flag: false, stars: false, initials: false } }).replace(/data-design="[^"]*"/, ''));
    assert(new Set(drawn).size === 8 && drawn.every(d => (d.match(/#E6002B/gi) ?? []).length > 0), 'Móvil P2.10: ocho diseños, ocho dibujos, también con el casco blanco');
    assert(!/\.vitrina::after/.test(src('src/components/Helmets.module.css')), 'Móvil P2.10: sin barra negra bajo el casco');
    assert(/dressCar\(/.test(parts) && !/0x5b6472/.test(parts), 'Móvil P2.11: el coche de Desarrollo lleva tu livery');
  });

  await test('12 y 13: confirmar y volver', async () => {
    const { sponsorConfirm, reserveConfirm, staffConfirm } = await soft('/src/utils/confirmText.ts'), { ConfirmDialog } = await soft('/src/components/ConfirmDialog.tsx'), { backTarget } = await soft('/src/utils/screenBack.ts');
    const offer = (await load('/src/simulation/Sponsors.ts')).startSponsors(1, 7).teams.williams.offers[0], junior = Object.values((await load('/src/simulation/Academy.ts')).startAcademy(7).juniors)[0];
    const says = c => (c ? [c.title, ...c.lines].join(' ') : ''), signing = says(sponsorConfirm?.(offer)), hiring = says(reserveConfirm?.(junior)), staff = says(staffConfirm?.({ name: 'Ana Ruiz', salary: 800, level: 3 }, 4));
    assert(signing.includes(offer.name) && signing.includes(F.formatMoney(offer.perRound)) && new RegExp(`temporada ${offer.untilSeason}\\b`).test(signing), 'Móvil P2.12: el patrocinio dice quién, cuánto paga y hasta cuándo', signing);
    assert(hiring.includes(junior.driver.lastName) && hiring.includes(F.formatMoney(junior.salary)) && staff.includes('Ana Ruiz') && staff.includes(F.formatMoney(800)) && /ronda 4/.test(staff), 'Móvil P2.12: el fichaje dice quién y lo que cobra', hiring);
    const box = ConfirmDialog ? html(ConfirmDialog, { title: 'Firmar', lines: ['Paga 0,6 M'], confirm: 'Firmar', onConfirm: noop, onCancel: noop }) : '';
    assert(/role="alertdialog"/.test(box) && /Cancelar/.test(box) && ['SponsorsPanel', 'ReservePanel', 'StaffPanel'].every(f => /<ConfirmDialog/.test(src(`src/components/${f}.tsx`))), 'Móvil P2.12: los tres preguntan antes');
    const back = (view, more = {}) => backTarget?.({ view, ...more });
    assert(['settings', 'saves', 'new', 'desafio', 'room'].every(v => back(v) === 'menu') && back('menu') === 'landing' && back('landing') === null, 'Móvil P2.13: de cada pantalla, a la anterior');
    assert(back('home', { section: 'coche' }) === 'inicio' && back('home', { section: 'inicio' }) === 'menu' && back('home', { free: 'circuito' }) === 'equipo' && back('home', { free: 'equipo' }) === 'menu' && back('race') === 'preguntar' && back('race', { finished: true }) === 'home', 'Móvil P2.13: en gestión, a Inicio; en carrera libre, un paso; en carrera, pregunta');
    assert(/popstate/.test(app + src('src/utils/useBackButton.ts')), 'Móvil P2.13: escucha el botón del navegador');
  });

  await test('14: carrera libre', async () => {
    const free = await load('/src/freeRace/freeRace.ts'), { OFFICIAL_CIRCUITS } = await load('/src/data/circuits.ts'), dev = await load('/src/dev/devMode.ts'), { drawWeatherScenario } = await load('/src/data/weatherScenarios.ts'), { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts');
    const found = q => Object.values(OFFICIAL_CIRCUITS).filter(c => free.circuitMatches?.(c, q)).map(c => c.id);
    assert(found('').length === Object.keys(OFFICIAL_CIRCUITS).length && found('monza').join() === 'monza' && found('MÓNACO').includes('monaco') && found('españa').includes('barcelona') && found('zzz').length === 0, 'Móvil P2.14: el buscador entiende nombre y país, sin tildes ni mayúsculas', found('españa').join());
    assert(free.freeLaps?.(57, 'completa') === 57 && free.freeLaps?.(57, 'media') === 29 && free.freeLaps?.(57, 'corta') === 15, 'Móvil P2.14: carrera completa, media o corta');
    assert(dev.freeRaceWeather({ devMode: false, chosen: 'tormenta', rainProbabilityPercent: 30, seed: 5 }) === 'tormenta' && dev.freeRaceWeather({ devMode: false, chosen: 'circuito', rainProbabilityPercent: 30, seed: 5 }) === drawWeatherScenario(30, 5), 'Móvil P2.14: vale el tiempo elegido, o el que toque según el circuito');
    const sim = new RaceSimulation('bahrain'), full = sim.cars[0].fuelKg; free.applyFreeLaps?.(sim, 15);
    assert(sim.totalLaps === 15 && sim.cars[0].fuelKg < full * 0.45 && /applyFreeLaps\(/.test(app), 'Móvil P2.14: con menos vueltas, menos gasolina', `${sim.totalLaps} vueltas, ${sim.cars[0].fuelKg.toFixed(1)} de ${full.toFixed(1)} kg`);
  });

  await test('15: saltar la formación y simular hasta el final', async () => {
    const { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts'), { EngineHost } = await load('/src/engine/EngineHost.ts'), auto = await load('/src/simulation/AutoRace.ts');
    const start = () => { const sim = new RaceSimulation('bahrain'); sim.setSeed(11); sim.setFixedStep(0.05); sim.startRaceSequence(); return sim; }, seen = sim => JSON.stringify([sim.lightState, sim.cars.map(c => [c.driver.id, c.progress, c.tires, c.fuelKg])]);
    const waited = start(), skipped = start(); for (let i = 0; i < 20000 && waited.lightState !== 'grid-ready'; i++) waited.update(0.05);
    const answer = new EngineHost(skipped).handle({ type: 'order', seq: 1, order: { kind: 'skipFormation' } }).find(m => m.type === 'ack');
    assert(waited.lightState === 'grid-ready' && seen(skipped) === seen(waited), 'Móvil P2.15: saltar la vuelta de formación deja la parrilla igual que esperarla', `${skipped.lightState} ${JSON.stringify(answer ?? null).slice(0, 80)}`);
    const menu = src('src/components/RaceMenu.tsx');
    assert(/Simular hasta el final/.test(menu) && /onSimulateToEnd/.test(menu) && /onSimulateToEnd=\{[^}]*(shared|solo)/i.test(app) && typeof auto.startAutoRace === 'function', 'Móvil P2.15: el menú de carrera simula hasta el final, y no en las salas con invitados');
  });
}
