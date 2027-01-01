// DC5 — Accidentes que se ven (Sprint 22). Contrato propuesto el 01/01/2027 y aprobado ese día («Sí, apruébalas») por el usuario:
//  1. El ajuste. «Accidentes: Realistas / Más / Muchos» está en Ajustes, de fábrica en «Más», y se guarda en el navegador. Vale para la
//     siguiente carrera. Una carrera guardada conserva su nivel, y una guardada antes de este cambio sigue como «Realistas». En una sala
//     manda el del anfitrión.
//  2. Cuántos. Con 2.000 carreras del modelo rápido en los 23 circuitos y a 5, 10 y todas las vueltas: «Realistas» da lo de hoy, «Más» da
//     1 accidente y 2 sustos de media y «Muchos» 2 y 4, con un 10 % de margen. Ninguno da menos que «Realistas».
//  3. Dónde. En los 23 circuitos y en los tres niveles, al menos el 90 % pasa en una curva o en su frenada y, de media, como mucho el 25 %
//     junto a la meta (antes, el 68 %). Nunca en la primera vuelta (salvo los toques de la curva 1), en boxes ni con Safety Car, VSC o
//     bandera roja.
//  4. Cómo. En cada circuito aparecen al menos un golpe de morro y uno con la trasera por delante. En un trompo del que se sigue, el coche da
//     la vuelta entera, se para o casi, y arranca otra vez sin saltos ni atravesar nada; pierde entre 4 y 12 s, con amarilla solo en su sector.
//  5. Humo. Una avería de motor echa humo en 3D por detrás del coche desde que falla hasta que la grúa se lo lleva, cada vez menos. Una de
//     caja, eléctrica o hidráulica, poco. Sin combustible, nada. En calidad baja hay menos humo, y con «reducir movimiento» está quieto.
//     También lo ven los invitados de una sala.
//  6. La carrera aguanta. Misma semilla y mismo nivel, misma carrera. En carreras de 5 y 10 vueltas de seis circuitos, todas acaban con 14
//     coches o más en meta; de media van neutralizadas el 35 % del tiempo como mucho con «Más» y el 50 % con «Muchos». Tus coches tienen el
//     mismo riesgo que los demás. El banco de estrategia sigue sin errores de pilotaje, y el plan avisa con «Más» y «Muchos».
//  7. Peso y memoria. Paquete principal en 85 KB como mucho, los mismos modelos, y menos de 1.500 MB en el iPhone simulado, del menú al
//     podio, con un accidente y una avería con humo.
//  El punto 4 está en accidentes-formas-dc5.mjs, el 5 en humo-dc5.mjs y las carreras del 6 en accidentes-carrera-dc5.mjs (tardan más).
//  Los accidentes que provoca una avería (uno cada once Grandes Premios) pasan donde falla el coche: el punto 3 es de los errores de pilotaje.
//  En persona, antes de cerrar: un accidente en curva y una avería con humo; la memoria en el iPhone.
import { existsSync, readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const src = f => (existsSync(f) ? readFileSync(f, 'utf8').replace(/\r\n/g, '\n') : '');

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const A = await load('/src/simulation/Accidents.ts'), S = await load('/src/settings/accidents.ts'), { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts'), { createSnapshot, restoreSnapshot } = await load('/src/simulation/Snapshot.ts');
  const { OFFICIAL_CIRCUITS } = await load('/src/data/circuits.ts'), { mulberry32 } = await load('/src/simulation/Random.ts'), { neutralizationRates } = await load('/src/simulation/IncidentRates.ts'), ids = Object.keys(OFFICIAL_CIRCUITS), LEVELS = ['realistas', 'mas', 'muchos'];
  const store = (v = {}) => ({ v, getItem: k => v[k] ?? null, setItem(k, x) { v[k] = x; } });

  await test('DC5.1: el ajuste', async () => {
    const box = store(), first = S.readAccidentLevel(box); S.writeAccidentLevel(box, 'muchos'); const kept = S.readAccidentLevel(box);
    assert(first === 'mas' && kept === 'muchos' && S.readAccidentLevel(store({ [S.ACCIDENTS_KEY]: 'otra cosa' })) === 'mas' && S.readAccidentLevel(null) === 'mas', 'DC5: de fábrica, «Más», y se guarda en el navegador', `${first} ${kept}`);
    const real = Object.getOwnPropertyDescriptor(globalThis, 'localStorage'); Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: box });
    let html = ''; try { const { default: SettingsScreen } = await load('/src/components/SettingsScreen.tsx'); html = renderToStaticMarkup(createElement(SettingsScreen, { onBack() {}, onClose() {} })); } finally { if (real) Object.defineProperty(globalThis, 'localStorage', real); else delete globalThis.localStorage; }
    const group = html.slice(html.indexOf('data-setting="accidentes"')), three = group.slice(0, group.indexOf('</section>'));
    assert(/Realistas/.test(three) && />Más</.test(three) && /Muchos/.test(three) && (three.match(/<svg/g) ?? []).length >= 3 && /siguiente carrera/.test(three), 'DC5: «Accidentes» está en Ajustes con sus tres opciones, cada una con su icono, y dice cuándo vale', three.slice(0, 200));
    // La aplicación lo lee al preparar cada carrera; en plena carrera, cambiarlo no hace nada.
    const sim = new RaceSimulation('monza'); sim.accidentsFor = () => S.readAccidentLevel(box); sim.setSeed(3); sim.initRace(); const mine = sim.accidentLevel; S.writeAccidentLevel(box, 'realistas'); const mid = sim.accidentLevel; sim.initRace();
    assert(mine === 'muchos' && mid === 'muchos' && sim.accidentLevel === 'realistas' && /accidentsFor = \(\) => readAccidentLevel\(/.test(src('src/App.tsx')), 'DC5: vale para la siguiente carrera, no para la que está en marcha');
    const from = new RaceSimulation('monza'); from.accidentLevel = 'muchos'; from.pendingErrors = [{ kind: 'scare', at: 3.5, extra: true, carId: null, spot: null }]; const saved = JSON.parse(JSON.stringify(createSnapshot(from))), to = new RaceSimulation('monza'); to.accidentLevel = 'mas'; const ok = restoreSnapshot(to, saved);
    assert(ok.ok && to.accidentLevel === 'muchos' && to.pendingErrors.length === 1 && to.pendingErrors[0].at === 3.5, 'DC5: una carrera guardada conserva su nivel y lo que estaba por pasar', JSON.stringify(ok));
    const old = JSON.parse(JSON.stringify(createSnapshot(new RaceSimulation('monza')))), before = new RaceSimulation('monza'); before.accidentLevel = 'muchos'; restoreSnapshot(before, old);
    assert(!('accidents' in old.state.procedures) && !('errors' in old.state.procedures) && before.accidentLevel === 'realistas', 'DC5: una carrera guardada antes de este cambio sigue como «Realistas»');
    const { createEngine } = await load('/src/engine/engineCore.ts'), { host } = createEngine({ type: 'init', snapshot: saved, config: { fixedStepSec: 0.02 }, shared: { hostUid: 'a', hostTeamId: 'ferrari', players: [{ uid: 'b', teamId: 'mclaren' }] } });
    assert(host.sim.accidentLevel === 'muchos', 'DC5: en una sala manda el del anfitrión: viaja con su carrera');
  });

  await test('DC5.2: cuántos', () => {
    const bad = []; for (const id of ids) { const gp = OFFICIAL_CIRCUITS[id].totalLaps, rate = neutralizationRates(id, gp).crashPerRace;
      for (const laps of [5, 10, gp]) { const real = rate * laps / gp, got = Object.fromEntries(LEVELS.map(l => [l, A.simulateErrors(id, laps, l, 2000, mulberry32(laps))]));
        // El margen de «Realistas» cuenta también lo que baila una media de pocas décimas con 2.000 carreras.
        if (Math.abs(got.realistas.crash - real) > Math.max(real * 0.1, 3 * Math.sqrt(real / 2000)) || got.realistas.scare !== 0) bad.push(`${id} ${laps} realistas ${got.realistas.crash.toFixed(2)} (${real.toFixed(2)})`);
        for (const [level, crash, scare] of [['mas', 1, 2], ['muchos', 2, 4]]) { const want = Math.max(crash, real), g = got[level]; if (Math.abs(g.crash - want) > want * 0.1 || Math.abs(g.scare - scare) > scare * 0.1 || g.crash < got.realistas.crash * 0.95) bad.push(`${id} ${laps} ${level} ${g.crash.toFixed(2)} y ${g.scare.toFixed(2)}`); } } }
    assert(ids.length === 23 && bad.length === 0, 'DC5: «Realistas» da lo de hoy, «Más» 1 accidente y 2 sustos por carrera, y «Muchos» 2 y 4, en los 23 circuitos y a 5, 10 y todas las vueltas', bad.slice(0, 8).join(' | '));
    const short = ids.map(id => [A.simulateErrors(id, 5, 'mas', 2000, mulberry32(9)).some, A.simulateErrors(id, 5, 'muchos', 2000, mulberry32(9)).some]), mean = k => short.reduce((a, s) => a + s[k], 0) / short.length;
    assert(mean(0) > 0.58 && mean(1) > 0.82, 'DC5: a 5 vueltas, dos de cada tres carreras con «Más» tienen algún accidente, y casi nueve de cada diez con «Muchos»', `${mean(0).toFixed(2)} ${mean(1).toFixed(2)}`);
  });

  /** El radio de la pista en un punto (m), medido aquí aparte. */
  const radius = (track, t, m) => { const P = track.points, n = P.length, step = track.lapLengthMeters / n, at = d => P[((Math.round(t * n + d / step) % n) + n) % n].angle, d = at(m + 12) - at(m - 12); return 24 / Math.max(1e-4, Math.abs(Math.atan2(Math.sin(d), Math.cos(d)))); };
  const corner = (track, t) => radius(track, t, 0) < 195 || Array.from({ length: 16 }, (_, i) => radius(track, t, i * 6)).some(r => r < 87);
  /** Lo que avanzan en cada paso: como en el juego, menos de 2 m. */
  const STEP = 0.0003;
  /** Parrilla que da vueltas a mano, con el sorteo de verdad: dónde cae cada error. */
  const spread = (id, level, laps) => {
    const sim = new RaceSimulation(id), seen = []; sim.setSeed(11); sim.accidentLevel = level; sim.totalLaps = laps; sim.isPaused = false; sim.lightState = 'racing';
    sim.cars.forEach((c, i) => { c.progress = 1 - i * 0.03; c.currentLap = 1; });
    const note = (kind, car) => { seen.push({ kind, t: car.trackT, lap: car.currentLap, pit: car.isInPitLane, flag: sim.raceFlagState, id: car.id }); };
    sim.reportIncident = (car, type) => note(type, car); sim.runWide = (car, reason) => note(reason ?? 'salida', car);
    return { sim, seen, go: () => { sim.cars.forEach(c => { c.progress += STEP; c.trackT = ((c.progress % 1) + 1) % 1; c.currentLap = Math.max(1, Math.floor(c.progress)); c.isInPitLane = c.id % 7 === 0 && c.trackT < 0.06; }); const lap = Math.floor(Math.max(...sim.cars.map(c => c.progress))); if (lap > (sim.lastLeaderLap ?? 1)) { sim.lastLeaderLap = lap; sim.rollDriverError?.(); } } };
  };

  await test('DC5.3: dónde', async () => {
    const { rollDriverError } = await load('/src/simulation/race/neutralization.ts'), bad = [], share = []; let all = 0;
    for (const id of ids) { let near = 0, n = 0; for (const level of LEVELS) {
      let some = []; const { sim, seen, go } = spread(id, level, 16); sim.rollDriverError = () => { rollDriverError(sim); if (level === 'realistas') for (let k = 0; k < 3; k++) A.queueError(sim, k ? 'crash' : 'stop', k / 3); else for (let k = 0; k < 20; k++) A.rollExtraErrors(sim); };
      for (let i = 0; i < 15 / STEP; i++) { go(); // A ratos, la carrera va neutralizada.
        const phase = Math.floor(i / 2600) % 4; sim.raceFlagState = phase === 1 ? 'sc' : phase === 3 ? (i % 2 ? 'vsc' : 'red') : 'green'; A.stepErrors(sim); }
      some = seen.filter(e => corner(sim.activeTrack, e.t)); near += seen.filter(e => e.t > 0.9 || e.t < 0.05).length; n += seen.length;
      if (seen.length < 2 || some.length < seen.length * 0.9) bad.push(`${id} ${level}: ${some.length} de ${seen.length} en curva`);
      if (seen.some(e => e.lap < 2 || e.pit || e.flag !== 'green')) bad.push(`${id} ${level}: ${JSON.stringify(seen.find(e => e.lap < 2 || e.pit || e.flag !== 'green'))}`);
    } share.push(near / n); all += n; }
    const mean = share.reduce((a, b) => a + b, 0) / share.length;
    assert(all > 2000 && bad.length === 0, 'DC5: en los 23 circuitos y en los tres niveles, al menos el 90 % en una curva o en su frenada, y nunca en la primera vuelta, en boxes ni con la carrera neutralizada', `${all} errores; ${bad.slice(0, 6).join(' | ')}`);
    assert(mean <= 0.25, 'DC5: de media, como mucho el 25 % junto a la meta (antes, el 68 %)', (mean * 100).toFixed(0) + ' %');
  });

  await test('DC5.6: mismo riesgo para todos, y la previsión sin errores', async () => {
    const { rollDriverError } = await load('/src/simulation/race/neutralization.ts'), hits = new Map(); let n = 0;
    for (const id of ['monza', 'monaco', 'interlagos']) { const { sim, seen, go } = spread(id, 'muchos', 400); sim.setPlayerCars?.([sim.cars[4].id, sim.cars[5].id]); sim.rollDriverError = () => { for (let k = 0; k < 20; k++) A.queueError(sim, 'crash', k / 20); }; void rollDriverError; for (let i = 0; i < 60 / STEP; i++) { go(); A.stepErrors(sim); } for (const e of seen) { const k = sim.cars.findIndex(c => c.id === e.id); hits.set(k, (hits.get(k) ?? 0) + 1); n++; } }
    const mine = ((hits.get(4) ?? 0) + (hits.get(5) ?? 0)) / n;
    assert(n > 3000 && hits.size === 20 && mine > 0.08 && mine < 0.12, 'DC5: tus dos coches se llevan dos de cada veinte errores, como cualquiera', `${(mine * 100).toFixed(1)} % de ${n}`);
    assert(/sim\.driverErrors = false/.test(src('src/simulation/StrategyBench.ts')) && !/accidentLevel|accidentsFor/.test(src('src/simulation/StrategyBench.ts')), 'DC5: el banco de estrategia sigue sin errores de pilotaje');
    const plan = src('src/components/RacePlanScreen.tsx'); assert(/accidentLevel/.test(plan) && /habrá más Safety Car/.test(plan), 'DC5: el plan avisa con «Más» y «Muchos»');
  });

  await test('DC5.7: peso', () => {
    const budget = JSON.parse(src('docs/perf/presupuesto.json')), doc = src('docs/directo-tanda2.md');
    assert(budget.limits.mainBundleKB === 85 && budget.limits.modelsKB === 3686, 'DC5: el paquete principal sigue en 85 KB (PF8.2 lo mide compilando) y los modelos no cambian');
    const mb = /Memoria en el iPhone simulado, del menú al podio, con un accidente y una avería con humo: \*\*([\d.]+) MB\*\*/.exec(doc);
    assert(mb && Number(mb[1].replace('.', '')) < 1500, 'DC5: la memoria medida en el iPhone simulado queda por debajo de 1.500 MB', mb?.[1] ?? 'sin medir');
  });
}
