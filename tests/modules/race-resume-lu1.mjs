// LU1 — La carrera no se reinicia (Sprint 18). Contrato aprobado por el usuario el 09/12/2026 («Sí, apruébalo»):
//  1. Salir con «GPs» en mitad de una carrera libre o de temporada la deja en pausa; el inicio ofrece «Volver a la carrera»
//     y al pulsarlo sigue en la misma vuelta y con el mismo tiempo.
//  2. Abrir y cerrar el menú de carrera no cambia la vuelta ni el tiempo ni apaga el motor.
//  3. Si se recarga la página en mitad de una carrera, también libre, se recupera desde un guardado automático y el inicio
//     ofrece «Volver a la carrera».
//  4. Si el 3D pierde el contexto gráfico, la escena se rehace sola y la carrera sigue en la misma vuelta.
// La suite no tiene DOM ni WebGL: el motor y el guardado se prueban de verdad (enlace local, como N3) y el cableado de la
// pantalla, en el código fuente y con el componente pintado en el servidor.
import { readFileSync, existsSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { raceFactory, advance } from '../support/race.mjs';

const src = path => new URL(`../../src/${path}`, import.meta.url);
const read = path => (existsSync(src(path)) ? readFileSync(src(path), 'utf8') : '');

/** Cuerpo de `const nombre = useCallback(...)` hasta su lista de dependencias. */
function callback(source, name) {
  const at = source.indexOf(`const ${name} = useCallback(`);
  if (at < 0) return '';
  const end = source.indexOf('}, [', at);
  return end < 0 ? '' : source.slice(at, end);
}
/** Cuerpo del efecto que contiene `marker`, desde su `useEffect(` hasta el cierre con su lista de dependencias. */
function effectWith(source, marker) {
  const at = source.indexOf(marker);
  if (at < 0) return '';
  const start = source.lastIndexOf('useEffect(', at);
  const end = source.indexOf('}, [', at);
  return start < 0 || end < 0 ? '' : source.slice(start, source.indexOf(']', end) + 1);
}
function memoryStorage() {
  const map = new Map();
  return { getItem: k => (map.has(k) ? map.get(k) : null), setItem: (k, v) => { map.set(k, String(v)); }, removeItem: k => { map.delete(k); }, map };
}

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const { LocalLink } = await load('/src/engine/LocalLink.ts');
  const { RaceSession, rosterOf } = await load('/src/engine/RaceSession.ts');
  const { createRaceStore } = await load('/src/state/raceStore.ts');
  const { createLinkStore } = await load('/src/state/linkStore.ts');
  const { createSnapshot, restoreSnapshot } = await load('/src/simulation/Snapshot.ts');
  const { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts');
  const make = await raceFactory(server);
  const frac = x => ((x % 1) + 1) % 1;
  const CONFIG = { fixedStepSec: 0.02, autoStartTyres: true, seededPreparation: true, autoTeamOrders: true, upgradeTradeoffs: {}, luckVariantEnabled: false };
  const seededRace = (cars = 6) => {
    const sim = make('monza', cars);
    sim.cars.forEach((c, i) => { c.progress = 2.2 - i * 0.01; c.trackT = frac(c.progress); });
    sim.setSeed(7); sim.setFixedStep(0.02);
    return sim;
  };
  const session = async snapshot => {
    const link = new LocalLink();
    const s = new RaceSession({ link, store: createRaceStore(), linkStore: createLinkStore() });
    const started = s.start({ snapshot, config: CONFIG, teams: [], roster: rosterOf(seededRace()) });
    link.flush();
    return { s, link, started: await started };
  };
  const ticks = (link, n) => { for (let i = 0; i < n; i++) { link.tick(1 / 60); link.flush(); } };
  const app = read('App.tsx');

  await test('LU1.1: salir con «GPs» deja la carrera en pausa y «Volver a la carrera» sigue en la misma vuelta y tiempo', async () => {
    // El motor de verdad: corre, se pausa al salir, se guarda en la copia y se apaga; al volver arranca de esa copia.
    const copy = seededRace();
    const first = await session(createSnapshot(copy));
    ticks(first.link, 1200);
    const paused = first.s.order({ kind: 'pause', paused: true }); first.link.flush(); await paused;
    const saved = first.s.save(); first.link.flush();
    const restored = restoreSnapshot(copy, await saved);
    first.s.stop();
    const left = { t: copy.raceTimeSec, lap: copy.leaderLap, paused: copy.isPaused };
    const again = await session(createSnapshot(copy));
    const back = { t: again.link.host.sim.raceTimeSec, lap: again.link.host.sim.leaderLap, paused: again.link.host.sim.isPaused };
    ticks(again.link, 60);
    const stillPaused = again.link.host.sim.raceTimeSec === back.t;
    const go = again.s.order({ kind: 'speed', value: 1 }); again.link.flush(); await go;
    ticks(again.link, 120);
    const engine = restored.ok && left.t > 10 && left.paused && back.t === left.t && back.lap === left.lap && back.paused && stillPaused
      && again.link.host.sim.raceTimeSec > left.t;

    // La pantalla: al salir se pausa y se queda la carrera; el inicio enseña el aviso con «Volver a la carrera».
    const leave = callback(app, 'handleLeaveRace');
    const resume = callback(app, 'handleResumeRace');
    const lineup = effectWith(app, 'simulation.setLineup(lineupOf(');
    const wired = /kind: 'pause', paused: true/.test(leave) && /setRaceSuspended\(true\)/.test(leave) && /syncFromEngine/.test(leave)
      && /setCurrentView\('race'\)/.test(resume) && /setSpeed\(0\)/.test(resume) && !/handleStartRaceFromHome|setCircuit|setLineup/.test(resume)
      && /raceSuspended/.test(lineup.split('\n').slice(0, 3).join('\n'))
      && (app.match(/<ResumeRaceBanner\b/g) ?? []).length >= 3;
    let banner = '';
    try {
      const { ResumeRaceBanner } = await load('/src/components/ResumeRaceBanner.tsx');
      banner = renderToStaticMarkup(createElement(ResumeRaceBanner, { circuitName: 'Autodromo Nazionale Monza', lap: 12, totalLaps: 53, onResume: () => {} }));
    } catch { banner = ''; }
    const shown = /Volver a la carrera/.test(banner) && /Monza/.test(banner) && /12/.test(banner) && /53/.test(banner) && /<button/.test(banner);
    assert(engine && wired && shown, 'LU1: salir con «GPs» deja la carrera en pausa; el inicio ofrece «Volver a la carrera» y al pulsarlo sigue en la misma vuelta y con el mismo tiempo',
      JSON.stringify({ engine, left, back, stillPaused, wired, leave: leave.length, resume: resume.length, shown }));
  });

  await test('LU1.2: abrir y cerrar el menú de carrera no toca la carrera ni el motor', () => {
    const menu = read('components/RaceMenu.tsx');
    // El menú solo abre y cierra su panel: no navega, no rearranca el motor ni cambia la pantalla.
    const quiet = menu.length > 0 && !/setCurrentView|restartEngine|onLeave|requestLeaveRace|location\.(reload|href)/.test(menu);
    // El motor solo se apaga al salir de la pantalla de carrera, al rearrancarla o con la simulación del Gran Premio.
    const engineEffect = effectWith(app, 'const link = typeof Worker');
    const deps = (engineEffect.match(/\}, \[([^\]]*)\]$/) ?? [])[1] ?? '';
    const onlyLifecycle = deps.split(',').map(x => x.trim()).sort().join(',') === 'autoRace,currentView,engineEpoch';
    // Lo que se cambia desde el menú (suerte, sonido, radio, guardar) no rearranca el motor.
    const handlers = ['handleToggleLuckVariant', 'handleSaveGame'].map(n => callback(app, n));
    const noRestart = handlers.every(h => h.length > 0 && !/restartEngine|setCurrentView/.test(h));
    const menuProps = (app.match(/<RaceMenu[\s\S]*?\/>/) ?? [''])[0];
    const noNav = menuProps.length > 0 && !/requestLeaveRace|handleLeaveRace|setCurrentView/.test(menuProps);
    assert(quiet && onlyLifecycle && noRestart && noNav, 'LU1: abrir y cerrar el menú de carrera no cambia la vuelta ni el tiempo ni apaga el motor',
      JSON.stringify({ quiet, deps, onlyLifecycle, noRestart, noNav }));
  });

  await test('LU1.3: tras recargar la página, la carrera (también libre) se recupera de un guardado automático', async () => {
    let mod = null;
    try { mod = await load('/src/simulation/RaceResume.ts'); } catch { mod = null; }
    let roundTrip = false, rejects = false, summary = null;
    if (mod) {
      const sim = seededRace(); advance(sim, 40);
      const storage = memoryStorage();
      const selection = { driverId: sim.cars[0].driver.id, circuitId: 'monza', raceFormat: 'directo', weatherScenarioId: 'seco', luckVariant: false, setups: {} };
      const ok = mod.saveFreeRace(storage, { race: createSnapshot(sim), selection, savedAt: '2026-12-09T10:00:00.000Z' });
      const loaded = mod.loadFreeRace(storage);
      const fresh = new RaceSimulation('barcelona');
      const restored = loaded ? restoreSnapshot(fresh, loaded.race) : { ok: false };
      summary = loaded ? mod.resumeSummary(loaded.race) : null;
      roundTrip = ok && Boolean(loaded) && restored.ok && fresh.circuitId === 'monza' && fresh.raceTimeSec === sim.raceTimeSec
        && loaded.selection.driverId === selection.driverId && summary?.circuitId === 'monza' && summary.lap === sim.leaderLap && summary.totalLaps === sim.totalLaps;
      mod.clearFreeRace(storage);
      const cleared = mod.loadFreeRace(storage) === null;
      storage.setItem(mod.FREE_RACE_KEY, '{roto'); const broken = mod.loadFreeRace(storage) === null;
      storage.setItem(mod.FREE_RACE_KEY, JSON.stringify({ version: 99, race: {}, selection })); const future = mod.loadFreeRace(storage) === null;
      rejects = cleared && broken && future;
    }
    // La pantalla: la carrera libre se guarda sola (cada poco, al ocultar o cerrar la página y al salir) y al arrancar se
    // ofrece volver; se borra al acabarla o al empezar otra. La de temporada usa su autoguardado, que ya llevaba la carrera.
    const saves = /saveFreeRace\(/.test(app) && /pagehide/.test(app) && (app.match(/clearFreeRace\(/g) ?? []).length >= 2 && /loadFreeRace\(/.test(app);
    const careerResume = /autoSlot\?\.raceInProgress/.test(app);
    assert(Boolean(mod) && roundTrip && rejects && saves && careerResume, 'LU1: si se recarga la página en mitad de una carrera, también libre, se recupera desde un guardado automático y el inicio ofrece «Volver a la carrera»',
      JSON.stringify({ module: Boolean(mod), roundTrip, rejects, summary, saves, careerResume }));
  });

  await test('LU1.4: si el 3D pierde el contexto gráfico, la escena se rehace y la carrera sigue', () => {
    const scene = read('scene3d/RaceScene3D.ts');
    const lost = /addEventListener\('webglcontextlost',[^\n]*preventDefault\(\)/.test(scene);
    const restored = /addEventListener\('webglcontextrestored'/.test(scene);
    // Mientras no hay contexto no se pinta (ni se rompe el bucle); al volver se rehacen sombras y materiales.
    const renderBody = scene.slice(scene.indexOf('  render(frame: Frame3D'), scene.indexOf('  render(frame: Frame3D') + 600);
    const skips = /this\.contextLost/.test(renderBody);
    const rebuild = /private restoreContext\(\)/.test(scene) && /needsUpdate = true/.test(scene.slice(scene.indexOf('private restoreContext()'), scene.indexOf('private restoreContext()') + 800));
    // La carrera no depende del lienzo: perder el 3D no toca el motor ni la pantalla de carrera.
    const canvas = read('components/RaceCanvas.tsx');
    const apart = !/webglcontext[\s\S]{0,200}(restartEngine|setCurrentView|sendOrder)/.test(canvas);
    assert(lost && restored && skips && rebuild && apart, 'LU1: si el 3D pierde el contexto gráfico, la escena se rehace sola y la carrera sigue en la misma vuelta',
      JSON.stringify({ lost, restored, skips, rebuild, apart }));
  });
}
