// Fallos del móvil, Prioridad 0 (el usuario, 26/12/2026: recorrido completo en vertical, a unos 402 px). Contrato propuesto:
//  1. «Jugar» responde al primer toque (cargando y desactivado); el avance es el real, de 0 a 100, sin nombres de archivos; si
//     el juego ya está guardado en el dispositivo dice «Abriendo el juego», no «Bajando»; al recargar se va directo al menú.
//  2. En la presentación en vertical el coche se ve entero y grande desde el primer segundo; mientras carga, o sin 3D, una imagen.
//  3. El aviso de carrera en pausa se puede cerrar y en el móvil no flota sobre los botones.
//  4. En el móvil, las tablas de clasificación y de resultados esconden lo secundario y dejan ver los tiempos.
//  5. El plan de salida llega siempre a la meta, en todos los circuitos; con un plan que no llega se avisa junto al botón de
//     salir y no se predice puesto.
//  6. Con un menú de carrera abierto la carrera se para y al cerrarlo sigue (si no estaba ya en pausa, ni hay invitados); cambiar
//     la velocidad en pausa no reanuda.
//  7. En la vuelta de formación el panel va debajo del mapa, no encima.
//  8. Salir de una sala lleva al menú principal.
//  9. Mientras una sesión de libres está en pista, es la de «Ahora» en todas partes; «Hecha» al acabar.
// 10. «Proteger datos» siempre contesta; «Versión» y la «Radio del muro» no parecen botones.
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as THREE from 'three';
import { raceFactory } from '../support/race.mjs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const html = (component, props) => renderToStaticMarkup(createElement(component, props));
const text = s => s.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
/** Lo que un archivo de estilos dice solo para el móvil. */
const phone = f => [...src(f).matchAll(/@media \(max-width: 7\d\dpx\) \{([\s\S]*?)\n\}/g)].map(m => m[1]).join('\n');

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);

  await test('1: «Jugar» responde y la barra dice la verdad', async () => {
    const { LandingPage } = await load('/src/components/LandingPage.tsx'), B = await load('/src/utils/bootProgress.ts'), { loadingProgress } = await load('/src/utils/loadingProgress.ts'), { startsInGame } = await load('/src/Root.tsx');
    const busy = html(LandingPage, { onEnter() {}, busy: true }), button = busy.match(/<button[^>]*enterButton[\s\S]*?<\/button>/)?.[0] ?? '';
    assert(/disabled/.test(button) && /aria-busy="true"/.test(button) && /Cargando/.test(text(button)), 'Móvil 1: al tocar «Jugar», el botón pasa a «Cargando» y no se puede volver a tocar', text(button));
    const want = Array.from({ length: 8 }, (_, i) => `https://x/assets/Trash${i}-Ab12Cd34.js`), got = (n, bytes) => want.slice(0, n).map(url => ({ url, bytes, cached: bytes === 0 }));
    const at = n => loadingProgress(B.bootItems?.(want, got(n, 0)) ?? []).percent, labels = (B.bootItems?.(want, got(3, 900)) ?? []).map(i => i.label).join(' ');
    assert(at(0) === 0 && at(4) === 50 && at(8) === 100, 'Móvil 1: el avance es la parte que ya ha llegado', [0, 4, 8].map(at).join(', '));
    assert(labels.length > 0 && !/Trash|\.js|assets/.test(labels), 'Móvil 1: sin nombres de archivos', labels || 'sin textos');
    assert(B.bootPhase?.(got(4, 0)) === 'Abriendo el juego' && B.bootPhase?.(got(4, 900)) === 'Bajando el juego', 'Móvil 1: «Abriendo» si ya estaba guardado, «Bajando» si no');
    assert(startsInGame('https://x/', true) === true && startsInGame('https://x/', false) === false && startsInGame('https://x/') === false, 'Móvil 1: al recargar con el juego abierto se va al menú, no a la portada');
  });

  await test('2: el coche se ve en vertical', async () => {
    const S = await load('/src/components/SeasonPresentation.tsx');
    const wrong = [];
    for (const aspect of [0.8, 1.08, 1.4]) for (let t = 0; t <= 20; t += 0.5) {
      const shot = S.presentationShot?.(t, aspect); if (!shot) { wrong.push('sin encuadre para vertical'); break; }
      const camera = new THREE.PerspectiveCamera(shot.fov, aspect, 0.1, 80); camera.position.set(...shot.position); camera.lookAt(...shot.target); camera.updateMatrixWorld();
      const x = [], y = [], turn = new THREE.Matrix4().makeRotationY(shot.spin);
      for (const l of [-2.75, 2.75]) for (const w of [-1, 1]) for (const h of [0, 1]) { const p = new THREE.Vector3(l, h, w).applyMatrix4(turn); p.y += shot.lift; p.project(camera); x.push(p.x); y.push(p.y); }
      const inside = Math.max(...x.map(Math.abs), ...y.map(Math.abs)) <= 1, size = (Math.max(...x) - Math.min(...x)) / 2;
      const side = Math.abs(Math.sin(shot.spin + Math.atan2(shot.position[2], shot.position[0]))) > 0.9;
      if (!inside || (side && size < 0.6)) wrong.push(`${aspect} s${t}: ${inside ? `ocupa ${Math.round(size * 100)} %` : 'se sale'}`);
    }
    assert(!wrong.length, 'Móvil 2: en vertical el coche cabe entero y, de lado, ocupa al menos el 60 % del ancho', wrong.slice(0, 4).join(' | '));
    const card = { teamId: 'ferrari', name: 'Equipo', player: true, drivers: [{ name: 'Uno', number: 16 }], livery: { primary: '#c00', secondary: '#fff' }, engine: 'V6', expected: 1, delta: null };
    const page = html(S.default, { presentation: { year: 2026, previousYear: null, cards: [card] }, onDone() {}, playerOnly: true });
    assert(/<img[^>]*data-coche-reserva/.test(page), 'Móvil 2: mientras el 3D carga, o si no puede, hay una imagen del coche');
  });

  await test('3: el aviso de carrera en pausa no tapa nada', async () => {
    const { ResumeRaceBanner } = await load('/src/components/ResumeRaceBanner.tsx');
    const banner = html(ResumeRaceBanner, { circuitName: 'Bahrain', lap: 3, totalLaps: 57, onResume() {}, onClose() {} });
    assert(/<button[^>]*aria-label="Cerrar el aviso"/.test(banner) && /Volver a la carrera/.test(banner), 'Móvil 3: el aviso se puede cerrar');
    assert(/\.banner \{[^}]*position: (static|relative)/.test(phone('src/components/ResumeRaceBanner.module.css')), 'Móvil 3: en el móvil ocupa su sitio en la página, no flota encima');
  });

  await test('4: los tiempos de las tablas se leen', () => {
    const bad = ['QualifyingResults', 'ResultsTable'].filter(name => !/<td data-col="equipo"/.test(src(`src/components/${name}.tsx`)) || !/\[data-col='equipo'\][^{]*\{[^}]*display: none/.test(phone(`src/components/${name}.module.css`))
      || !/\.scroll \{[^}]*overflow(-x)?: auto/.test(src(`src/components/${name}.module.css`)));
    assert(!bad.length, 'Móvil 4: en el móvil la columna del equipo se esconde (queda su color) y lo que no quepa se desplaza', bad.join(', '));
  });

  await test('5: el plan de salida llega a la meta', async () => {
    const O = await load('/src/simulation/StrategyOptimizer.ts'), P = await load('/src/utils/racePlan.ts'), { OFFICIAL_CIRCUITS } = await load('/src/data/circuits.ts'), { startPlan } = await load('/src/simulation/PlanChart.ts');
    const inventory = { sets: ['soft', 'soft', 'soft', 'medium', 'medium', 'medium', 'hard', 'hard'].map((compound, i) => ({ id: `${compound}${i}`, compound, state: 'nuevo', laps: 0, tires: null })) };
    const circuits = Object.entries(OFFICIAL_CIRCUITS).map(([id, c]) => ({ id, laps: c.totalLaps })), bad = [];
    for (const { id, laps } of circuits) for (const compound of ['soft', 'medium', 'hard']) {
      const plan = startPlan ? startPlan(compound, { circuitId: id, totalLaps: laps, inventory, gridPosition: 9 }) : P.defaultPlan(compound, laps), e = O.evaluatePlan({ circuitId: id, totalLaps: laps, inventory, gridPosition: 9, compound: plan.compound, stops: plan.stops });
      if (!e || e.overCliff || e.missingSets || !Number.isFinite(e.totalSec) || plan.compound !== compound) bad.push(`${id} ${compound}`);
    }
    assert(!bad.length, 'Móvil 5: en todos los circuitos, con cualquier neumático de salida, el plan inicial llega', `${bad.length} de ${circuits.length * 3} no llegan: ${bad.slice(0, 5).join(', ')}`);
    const { RacePlanScreen } = await load('/src/components/RacePlanScreen.tsx');
    const car = { id: 1, code: 'VER', name: 'Uno', number: 1, color: '#00f', compound: 'medium', grid: 9, inventory, suggested: { compound: 'medium', stops: [{ lap: 50, compound: 'hard' }] } };
    const field = Array.from({ length: 20 }, (_, i) => ({ code: i === 8 ? 'VER' : `R${i}`, grid: i + 1, paceOffsetSec: 0 })), page = html(RacePlanScreen, { cars: [car], totalLaps: 57, role: 'solo', onConfirm() {}, circuitId: 'bahrain', field });
    const warn = page.match(/<[a-z]+[^>]*data-plan-aviso[\s\S]*?<\/[a-z]+>/)?.[0] ?? '';
    assert(/VER/.test(text(warn)) && /no llega/i.test(text(warn)) && /data-plan-go/.test(page) && !/<button[^>]*disabled[^>]*data-plan-go/.test(page), 'Móvil 5: con un plan que no llega, aviso junto al botón de salir, que sigue activo', text(warn) || 'sin aviso');
    assert(!/P\d+ · (aire limpio|tráfico)/.test(text(page)), 'Móvil 5: un plan que no llega no predice puesto', text(page).match(/P\d+ · [a-z ]{4,14}/)?.[0]);
  });

  await test('6: la pausa se respeta', async () => {
    const { menuPause } = await load('/src/utils/menuPause.ts').catch(() => ({})), { EngineHost } = await load('/src/engine/EngineHost.ts');
    const ask = s => JSON.stringify(menuPause?.(s) ?? null);
    assert(ask({ open: true, paused: false, held: false, guests: false }) === '{"held":true,"pause":true}' && ask({ open: false, paused: true, held: true, guests: false }) === '{"held":false,"pause":false}', 'Móvil 6: abrir un menú para la carrera y cerrarlo la sigue');
    assert(ask({ open: true, paused: true, held: false, guests: false }) === '{"held":false}' && ask({ open: false, paused: true, held: false, guests: false }) === '{"held":false}' && ask({ open: true, paused: false, held: false, guests: true }) === '{"held":false}',
      'Móvil 6: si ya estaba en pausa sigue en pausa, y con invitados el menú no para la carrera de nadie');
    const sim = (await raceFactory(server))('barcelona', 6), host = new EngineHost(sim, { teams: [sim.cars[0].team.id] });
    sim.isPaused = true; host.handle({ type: 'order', seq: 1, order: { kind: 'speed', value: 4, keepPaused: true } });
    const kept = sim.isPaused && sim.speedMultiplier === 4; host.handle({ type: 'order', seq: 2, order: { kind: 'speed', value: 2 } });
    assert(kept && !sim.isPaused && sim.speedMultiplier === 2, 'Móvil 6: en pausa, el botón de velocidad la cambia sin reanudar; la orden de siempre sigue reanudando', `sigue en pausa ${kept}, ×${sim.speedMultiplier}`);
  });

  await test('7: el mapa se ve en la vuelta de formación', () => {
    assert(/\.panel \{[^}]*position: (static|relative)/.test(phone('src/components/FormationPanel.module.css')), 'Móvil 7: en el móvil el panel de formación va debajo del mapa, no encima');
  });

  await test('8: de la sala, al menú', async () => {
    const { afterLeaving } = await load('/src/utils/leaveRace.ts');
    assert(afterLeaving?.({ shared: true }) === 'menu' && afterLeaving?.({ shared: false }) === 'home' && /afterLeaving\(/.test(src('src/App.tsx')), 'Móvil 8: al salir de una sala se vuelve al menú principal; en solitario, al inicio de la partida');
  });

  await test('9: la sesión en pista es la de «Ahora»', async () => {
    const H = await load('/src/simulation/Hub.ts');
    const line = view => H.weekendSessions('clasificacion', false, false, H.practiceShown?.({ done: 1, total: 3 }, view) ?? { done: 1, total: 3 }).slice(0, 3).map(s => (s.done ? 'hecha' : s.current ? 'ahora' : '—')).join(' ');
    assert(line({ session: 1, atEnd: false }) === 'ahora — —', 'Móvil 9: con la FP1 en pista, «Ahora» es la FP1', line({ session: 1, atEnd: false }));
    assert(line({ session: 1, atEnd: true }) === 'hecha ahora —' && line(null) === 'hecha ahora —', 'Móvil 9: al acabar, «Hecha», y toca la FP2');
  });

  await test('10: ningún botón mudo', async () => {
    const { StorageSettings } = await load('/src/components/StorageSettings.tsx'), status = { state: 'normal', usageBytes: 1e7, quotaBytes: 1e10 };
    const said = text(html(StorageSettings, { status, hint: null, onProtect() {}, denied: true })), before = text(html(StorageSettings, { status, hint: null, onProtect() {} }));
    assert(/no (lo )?(ha )?(permit|dej|acept)/i.test(said) && said.length > before.length, 'Móvil 10: si el navegador no deja proteger los datos, se dice y se explica qué hacer', said.slice(0, 160));
    const css = f => src(f).match(f.includes('Landing') ? /\.heroCard \{[^}]*\}/ : /\.versionButton \{[^}]*\}/)?.[0] ?? '';
    assert([css('src/components/LandingPage.module.css'), css('src/components/Screens.module.css')].every(rule => rule && !/border: 1px|background: var\(--panel/.test(rule)), 'Móvil 10: «Radio del muro» y «Versión» no tienen aspecto de botón');
  });
}
