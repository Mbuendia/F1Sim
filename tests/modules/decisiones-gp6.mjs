// GP6 — Decisiones de la previa que cuentan en la carrera (Sprint 20). Contrato aprobado por el usuario el 18/12/2026
// («Sí, empieza»), con la maqueta docs/design/gp-maquetas/gp6-decisiones.html y las cinco decisiones recomendadas: la
// vuelta de formación calienta a todos (los rivales «en su punto»); cada rival elige su salida con la semilla, según su
// piloto y su sitio; un toque en la curva 1 es casi siempre un roce (1,5–4 s), a veces la escapatoria (4–8 s) y rara vez
// un trompo, sin modelo de daños; sale en la carrera profesional y la libre, tras la previa, no en el multijugador; con
// un rival vigilado, el ingeniero avisa cuando para y el estratega cubre su parada una vuelta antes.
//  1. Radio del ingeniero y cuándo sale: carrera profesional y libre, no multijugador ni al reanudar; una tarjeta por
//     coche propio con texto sacado de los datos; las tres salidas con los colores e iconos del ritmo de GP4, lo que
//     ganan y lo que arriesgan; cuatro rivales alrededor; por defecto, normal y sin rival; cargada aparte.
//  2. La salida en el motor, en varios circuitos y semillas: de media la agresiva gana en la vuelta 1 entre 1 y 2
//     puestos más que la prudente, con la normal en medio; la agresiva toca en el 8–20 % de las salidas y la prudente
//     en el 3 % como mucho; desde la vuelta 2 la elección no cambia nada en el coche. La medida completa tarda unos
//     5 min: la hace scripts/build-start-choices.mjs (src/data/startChoices.json, que enseña la radio) y el test la
//     comprueba y vuelve a medir tres casos con el motor.
//  3. Vuelta de formación: en la parrilla, suave queda por debajo de la banda, en su punto dentro y fuerte por encima
//     (frenos igual); suave pierde 0,2–0,6 s hasta la curva 1; fuerte desgasta más en el primer tramo; la agresiva con
//     neumáticos fríos arriesga más; el panel enseña las cuatro ruedas, los frenos, la banda, las opciones y el resumen;
//     se cambia hasta el semáforo y no después.
//  4. Rival vigilado: radio en cuanto entra en boxes; el estratega propone cubrir una vuelta antes y un coche delegado
//     para solo; sin rival vigilado, la estrategia no cambia; en la vuelta 1 el ingeniero recuerda la salida.
//  5. El motor solo cambia en lo de GP6: la misma semilla da la misma carrera; guardar y cargar conserva las
//     decisiones; las órdenes fuera de tiempo se rechazan; el multijugador no cambia; huellas nuevas fijadas con permiso.
//  6. Capturas de escritorio y móvil (radio, vuelta de formación y semáforo) con su página; vecinos en la batería.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const text = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ');
const mean = xs => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);

/** Una parrilla de 20 coches de prueba con los dos propios en los puestos 6 y 11. */
function testField() {
  const teams = ['Kestrel', 'Volta', 'Nordia', 'Aurum', 'Halcón', 'Sierra', 'Ferro', 'Lumen', 'Orbe', 'Tauro'];
  return Array.from({ length: 20 }, (_, i) => {
    const grid = i + 1, own = grid === 6 || grid === 11;
    return {
      carId: 100 + i, code: own ? (grid === 6 ? 'ARR' : 'MOR') : `R${String(grid).padStart(2, '0')}`, name: own ? (grid === 6 ? 'Nico Arranz' : 'Leo Moreno') : `Rival ${grid}`,
      firstName: own ? (grid === 6 ? 'Nico' : 'Leo') : 'Rival', teamId: own ? 'propio' : `t${i % 10}`, teamName: own ? 'Propio' : teams[i % 10], grid,
      compound: grid % 5 === 0 ? 'soft' : grid % 3 === 0 ? 'hard' : 'medium', raceCraft: 0.8 + (i % 7) * 0.025, consistency: 0.85 + (i % 5) * 0.02,
      performance: 0.9 - i * 0.004, own, number: own ? (grid === 6 ? 7 : 22) : undefined,
    };
  });
}

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const need = ['src/simulation/StartDecisions.ts', 'src/simulation/StartRadio.ts', 'src/simulation/StartChoiceRuns.ts', 'src/components/StartRadioScreen.tsx', 'src/components/FormationPanel.tsx'];
  const absent = need.filter(f => !existsSync(f));
  if (absent.length) return assert(false, 'GP6: existen las decisiones de la salida, la radio, sus medidas y las dos pantallas', absent.join(', '));
  const D = await load('/src/simulation/StartDecisions.ts');
  const R = await load('/src/simulation/StartRadio.ts');
  const M = await load('/src/simulation/StartChoiceRuns.ts');
  const W = await load('/src/simulation/race/wall.ts');
  const { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts');
  const { EngineHost } = await load('/src/engine/EngineHost.ts');
  const snap = await load('/src/simulation/Snapshot.ts');
  let seq = 0;
  const order = (host, o, uid) => host.handle({ type: 'order', seq: ++seq, order: o }, uid).find(m => m.type === 'ack');

  await test('GP6.1: radio del ingeniero y cuándo sale', async () => {
    const shown = ['career', 'free', 'multiplayer'].map(mode => R.startRadioShown({ mode, resumed: false }));
    assert(shown.join() === 'true,true,false' && !R.startRadioShown({ mode: 'career', resumed: true }),
      'GP6: la radio sale en la carrera profesional y la libre; no en el multijugador ni al reanudar', shown.join());
    const field = testField();
    const model = R.radioModel({ field, turn1M: g => 300 + g * 8 });
    const [a, b] = model.cards;
    const textOk = model.cards.length === 2 && /Nico, sales en el puesto 6, por el lado sucio, a 348 m de la curva 1/.test(a.text) && /Leo, sales en el puesto 11, por el lado limpio, a 388 m/.test(b.text);
    assert(textOk, 'GP6: una tarjeta por coche propio, con lo que dice el ingeniero sacado de los datos (puesto, lado, metros a la curva 1)', JSON.stringify(model.cards.map(c => c.text)));
    const grids = c => c.rivals.map(r => r.grid).sort((x, y) => x - y).join(',');
    assert(grids(a) === '4,5,7,8' && grids(b) === '9,10,12,13' && model.cards.every(c => c.rivals.every(r => !r.own && r.trait.length > 8)),
      'GP6: cuatro rivales alrededor (los dos de delante y los dos de detrás, sin el compañero), cada uno con una línea de sus datos', `${grids(a)} · ${grids(b)}`);
    const { default: Screen } = await load('/src/components/StartRadioScreen.tsx');
    const html = renderToStaticMarkup(createElement(Screen, { model, onDone() {} }));
    const t = text(html);
    const card = html.slice(html.indexOf('data-radio-car="ARR"'), html.indexOf('data-radio-car="MOR"'));
    const tones = [...card.matchAll(/data-start-option="(\w+)" data-tone="(\w+)"/g)].map(m => `${m[1]}:${m[2]}`).join();
    const icons = (card.match(/<button[^>]*data-start-option[\s\S]*?<\/button>/g) ?? []).every(btn => /<svg/.test(btn));
    const { summary } = JSON.parse(src('src/data/startChoices.json'));
    const O = await load('/src/simulation/StartOptions.ts');
    const shownGain = ['prudente', 'normal', 'agresiva'].map(m => O.gainText(summary.gain[m]));
    const optionsOk = tones === 'prudente:save,normal:balanced,agresiva:push' && icons && shownGain.every(x => t.includes(x))
      && [summary.contact.prudente, summary.contact.agresiva].every(p => t.includes(`${Math.round(p * 100)} %`)) && ['Riesgo bajo', 'Riesgo medio', 'toque en la curva 1'].every(x => t.includes(x));
    const css = src('src/components/StartRadioScreen.module.css'), plan = src('src/components/RacePlanScreen.module.css');
    const colour = tone => (css.match(new RegExp(`data-tone='${tone}'\\] \\{ --c: ([^;]+);`)) ?? [])[1];
    const gp4 = p => (plan.match(new RegExp(`data-pace-option="${p}"\\] \\{ --c: ([^;]+);`)) ?? [])[1];
    const coloursOk = colour('save') === gp4('save') && colour('balanced') === gp4('balanced') && colour('push') === gp4('push');
    assert(optionsOk && coloursOk, 'GP6: las tres salidas con los colores e iconos del ritmo de GP4 (verde, azul, rojo anaranjado), lo que ganan y lo que arriesgan (medido en el motor)',
      JSON.stringify({ tones, icons, coloursOk, shownGain }));
    const defaults = (html.match(/aria-checked="true"[^>]*data-start-option="normal"/g) ?? []).length === 2 && !/aria-pressed="true"/.test(html);
    assert(defaults && /A la vuelta de formación/.test(t) && /Tu zona de la parrilla/.test(t) && /Lo que se juega/.test(t),
      'GP6: por defecto, salida normal y ningún rival; con la zona de la parrilla, lo que se juega y «A la vuelta de formación»');
    const app = src('src/App.tsx');
    const lazy = /lazy\(\(\) => import\('\.\/components\/StartRadioScreen'\)\)/.test(app) && /lazy\(\(\) => import\('\.\/components\/FormationPanel'\)\)/.test(app);
    const flow = /startRadioShown\(/.test(app) && /openStartRadio\(\)[\s\S]{0,300}kind: 'startChoice'[\s\S]{0,120}kind: 'startSequence'/.test(app);
    assert(lazy && flow, 'GP6: la radio y el panel se cargan aparte; tras la previa (o el plan) se mandan las decisiones al motor y luego la vuelta de formación', JSON.stringify({ lazy, flow }));
  });

  await test('GP6.2: la salida en el motor, en varios circuitos y semillas', async () => {
    // La medida completa (8 circuitos, 4 puestos, 5 semillas y las tres salidas: 480 salidas, unos 8 min; y el riesgo con
    // toda la parrilla en la misma salida, 800 salidas por cada una) la hace
    // scripts/build-start-choices.mjs y queda en src/data/startChoices.json, que enseña la radio; aquí se comprueba la
    // tabla y se vuelven a medir con el motor unos casos para avisar si el motor ya no da lo mismo.
    const table = JSON.parse(src('src/data/startChoices.json'));
    const sum = { ...M.summarizeChoices(table.cases), contact: M.contactRates(table.contacts), contactStarts: table.contacts.reduce((a, c) => a + c[2], 0) };
    const circuits = new Set(table.cases.map(c => c[0])), seeds = new Set(table.cases.map(c => c[2]));
    assert(table.cases.length >= 80 && circuits.size >= 6 && seeds.size >= 3 && JSON.stringify(sum) === JSON.stringify(table.summary),
      'GP6: la salida se mide con el motor en varios circuitos, puestos y semillas (la tabla y su resumen cuadran)', JSON.stringify({ n: table.cases.length, circuits: circuits.size, seeds: seeds.size }));
    const g = sum.gain, diff = g.agresiva - g.prudente;
    assert(diff >= 1 && diff <= 2 && g.normal > g.prudente && g.normal < g.agresiva,
      'GP6: de media, la agresiva gana en la vuelta 1 entre 1 y 2 puestos más que la prudente, con la normal en medio', JSON.stringify({ ...g, diff: diff.toFixed(2) }));
    const k = sum.contact;
    assert(sum.contactStarts >= 500 && k.agresiva >= 0.08 && k.agresiva <= 0.2 && k.prudente <= 0.03,
      'GP6: la agresiva toca en la curva 1 en el 8–20 % de las salidas y la prudente en el 3 % como mucho (toda la parrilla con la misma salida)', JSON.stringify({ ...k, salidas: sum.contactStarts }));
    const again = [table.cases[0], table.cases[Math.floor(table.cases.length / 2)], table.cases[table.cases.length - 1]];
    const same = again.map(c => JSON.stringify(M.measureChoiceCase(c[0], c[1], c[2])) === JSON.stringify(c));
    const risk = table.contacts[table.contacts.length - 1];
    const riskSame = JSON.stringify(M.measureContactCase(risk[0], risk[1])) === JSON.stringify(risk);
    assert(same.every(Boolean) && riskSame, 'GP6: el motor sigue dando lo que dice la tabla (si no, hay que volver a lanzar scripts/build-start-choices.mjs)',
      again.map((c, i) => `${c.slice(0, 3).join('/')}: ${same[i]}`).concat(`toques ${risk.slice(0, 2).join('/')}: ${riskSame}`).join(', '));
    const later = ['barcelona', 'monza'].map(c => {
      const runs = ['prudente', 'agresiva'].map(mode => M.runChoice(c, 10, mode, 'punto', 11, { alone: true, laps: 3 }).lapTimes);
      return runs[0].length === 2 && runs[0].every((x, i) => Math.abs(x - runs[1][i]) < 0.02);
    });
    assert(later.every(Boolean), 'GP6: desde la vuelta 2 la salida no cambia nada en el coche (mismos tiempos de vuelta, solo en pista)', later.join());
  });

  await test('GP6.3: vuelta de formación', async () => {
    const band = D.tyreBand('medium'), brake = D.START.BRAKE_BAND;
    const grid = Object.fromEntries(['suave', 'punto', 'fuerte'].map(w => {
      const g = M.gridWith('barcelona', 10, 'normal', w, 11);
      return [w, { tyre: g.car.tires.tempCelsius, brake: g.car.brakeTempCelsius, compound: g.car.tires.compound }];
    }));
    const b = D.tyreBand(grid.punto.compound);
    const tyreOk = grid.suave.tyre < b.min && grid.punto.tyre >= b.min && grid.punto.tyre <= b.max && grid.fuerte.tyre > b.max;
    const brakeOk = grid.suave.brake < brake.min && grid.punto.brake >= brake.min && grid.punto.brake <= brake.max && grid.fuerte.brake > brake.max;
    assert(tyreOk && brakeOk, 'GP6: en la parrilla, suave por debajo de la banda, en su punto dentro y fuerte por encima (neumáticos y frenos)', JSON.stringify({ band: b, brake, grid }));
    const loss = ['barcelona', 'suzuka'].map(c => {
      const [suave, punto] = ['suave', 'punto'].map(w => M.runChoice(c, 10, 'normal', w, 11, { alone: true }));
      return suave.turn1Sec - punto.turn1Sec;
    });
    assert(loss.every(x => x >= 0.2 && x <= 0.6), 'GP6: con suave se pierden entre 0,2 y 0,6 s hasta la curva 1', loss.map(x => x.toFixed(2)).join(', '));
    const [punto, fuerte] = ['punto', 'fuerte'].map(w => M.runChoice('barcelona', 10, 'normal', w, 11, { alone: true, laps: 4 }));
    assert(fuerte.wearEnd > punto.wearEnd * 1.02, 'GP6: con fuerte se desgasta más en el primer tramo', `${punto.wearEnd.toFixed(2)} → ${fuerte.wearEnd.toFixed(2)}`);
    const cold = D.contactChance('agresiva', 'medium', band.min - 10), warm = D.contactChance('agresiva', 'medium', band.min + 5);
    assert(cold > warm && D.contactChance('prudente', 'medium', band.min - 10) === D.contactChance('prudente', 'medium', band.min + 5),
      'GP6: la agresiva con neumáticos fríos arriesga más (la prudente, igual)', `${warm} → ${cold}`);
    const { default: Panel } = await load('/src/components/FormationPanel.tsx');
    const car = { carId: 1, code: 'ARR', name: 'Arranz', grid: 6, compound: 'medium', wheelsC: [89, 91, 82, 83], brakeC: 420, warm: 'punto', mode: 'agresiva', watchCode: 'KES' };
    const html = renderToStaticMarkup(createElement(Panel, { cars: [car], phase: 'formation-lap', onWarm() {}, onMode() {}, onStart() {} }));
    const t = text(html);
    const wheels = (html.match(/data-wheel=/g) ?? []).length === 4 && ['89°', '91°', '82°', '83°'].every(v => t.includes(v));
    const panelOk = wheels && /Frenos/.test(t) && /banda buena 90–115 °C/.test(t) && /banda buena 400–700 °C/.test(t)
      && ['suave', 'punto', 'fuerte'].every(w => html.includes(`data-warm-option="${w}"`)) && /llega a la parrilla con 86 °C en neumáticos y 420 °C en frenos/.test(t);
    assert(panelOk, 'GP6: el panel enseña las cuatro ruedas, los frenos, la banda buena, las tres opciones y el resumen', t.slice(0, 400));
    const sim = new RaceSimulation('barcelona');
    sim.setSeed(11); sim.setFixedStep(0.05); sim.lightsRandomDelay = 1.2;
    const host = new EngineHost(sim), id = sim.cars[3].id, other = sim.cars[5].id;
    sim.startRaceSequence();
    const before = [order(host, { kind: 'startChoice', carId: id, warm: 'fuerte' })?.ok, order(host, { kind: 'startChoice', carId: id, mode: 'agresiva' })?.ok];
    for (let i = 0; i < 20000 && sim.lightState !== 'grid-ready'; i++) sim.update(0.5);
    sim.confirmRaceStart();
    for (let i = 0; i < 4000 && sim.lightState !== 'racing'; i++) { sim.update(0.05); if (sim.lightState === 'lights-out') sim.lightState = 'racing'; }
    const after = [order(host, { kind: 'startChoice', carId: id, warm: 'suave' }), order(host, { kind: 'startChoice', carId: id, mode: 'prudente' })];
    const watch = order(host, { kind: 'startChoice', carId: id, watchCarId: other })?.ok;
    const c = sim.getCarById(id);
    assert(before.every(Boolean) && after.every(a => a?.ok === false && /semáforo/.test(a.reason)) && watch && c.startChoice.mode === 'agresiva' && c.startChoice.warm === 'fuerte' && c.startChoice.watchCarId === other,
      'GP6: la salida y cómo calentar se cambian hasta el semáforo y no después; el rival a vigilar, también en carrera', JSON.stringify({ before, after: after.map(a => a?.reason), watch }));
  });

  await test('GP6.4: rival vigilado', async () => {
    /** Carrera en marcha con un coche del jugador en el puesto 8 y su rival justo detrás. */
    const racing = delegated => {
      const ready = M.gridWith('barcelona', 8, 'normal', 'punto', 11);
      const { sim, car } = ready;
      sim.setPlayerCars([car.driver.id]);
      if (delegated) sim.setWallDelegation(car.id, true);
      sim.confirmRaceStart();
      for (let i = 0; i < 4000 && sim.lightState !== 'racing'; i++) { sim.update(0.05); if (sim.lightState === 'lights-out') sim.lightState = 'racing'; }
      for (let i = 0; i < 200000 && car.currentLap < 5; i++) sim.update(0.05);
      const rival = sim.cars.filter(c => c.currentPosition > car.currentPosition && c.status === 'running').sort((x, y) => x.currentPosition - y.currentPosition)[0];
      return { sim, car, rival };
    };
    /** El neumático, a `laps` vueltas de su parada por desgaste (con 2,5 puntos por vuelta medidos). */
    const tyreAt = (sim, car, laps) => {
      for (const k of ['health', 'healthFL', 'healthFR', 'healthRL', 'healthRR']) car.tires[k] = 25 + 2.5 * laps;
      car.strategy = { log: [], postponeStartLap: null, lastLogKey: '', lastLapWear: 2.5, lapOfFuelMark: car.currentLap, fuelAtLapStart: car.fuelKg, healthAtLapStart: car.tires.health, setAtLapStart: car.tireInventory?.mountedId ?? car.tires.compound };
      return car.strategy;
    };
    const { sim, car, rival } = racing(false);
    const radio1 = (car.engineerRadio ?? []).find(r => r.kind === 'salida');
    assert(radio1 && radio1.lap === 1 && /salida normal/.test(radio1.text), 'GP6: en la vuelta 1 el ingeniero recuerda por radio la salida elegida', JSON.stringify(car.engineerRadio));
    // Sin rival vigilado: a dos vueltas de su parada no para; a 1,4, sí (por desgaste).
    let st = tyreAt(sim, car, 2);
    const none2 = sim.stopDecision(car, st, true);
    W.watchRival(sim, car);
    st = tyreAt(sim, car, 1.4);
    const none14 = sim.stopDecision(car, st, true)?.reason;
    assert(none2 === null && none14 === 'desgaste' && !(car.engineerRadio ?? []).some(r => r.kind === 'vigilado'),
      'GP6: sin rival vigilado la estrategia no cambia (para por desgaste a la vuelta y media, como siempre)', JSON.stringify({ none2, none14 }));
    // Vigilando al de detrás: entra en boxes → radio en el acto y cubrir una vuelta antes.
    sim.setStartChoice(car.id, { watchCarId: rival.id });
    car.engineerRadio = car.engineerRadio.filter(r => r.kind !== 'vigilado');
    rival.gapToLeaderSec = car.gapToLeaderSec + 1.2;
    rival.isInPitLane = true;
    W.watchRival(sim, car);
    const radio = (car.engineerRadio ?? []).find(r => r.kind === 'vigilado');
    assert(radio && radio.text.includes(rival.driver.code) && /cubrimos su parada/.test(radio.text), 'GP6: en cuanto el rival vigilado entra en boxes, el ingeniero lo dice por radio', JSON.stringify(radio));
    st = tyreAt(sim, car, 2);
    const cover = sim.stopDecision(car, st, true);
    car.wallProposals = [];
    W.runStrategist(sim, car);
    const proposal = (car.wallProposals ?? []).find(p => p.kind === 'parada');
    assert(cover?.reason === 'cubrir' && proposal && JSON.stringify(proposal).includes(`Cubrir a ${rival.driver.code}`),
      'GP6: el estratega propone cubrir la parada del rival una vuelta antes de la que haría sin vigilarlo', JSON.stringify({ cover: cover?.reason, proposal }));
    const d = racing(true);
    d.sim.setStartChoice(d.car.id, { watchCarId: d.rival.id });
    d.rival.gapToLeaderSec = d.car.gapToLeaderSec + 1.2;
    d.rival.isInPitLane = true;
    W.watchRival(d.sim, d.car);
    tyreAt(d.sim, d.car, 2);
    W.runStrategist(d.sim, d.car);
    assert(Boolean(d.car.pitStop.activeBoxOrder), 'GP6: un coche delegado para solo a cubrir al rival vigilado', JSON.stringify(d.car.pitStop.activeBoxOrder ?? null));
  });

  await test('GP6.5: el motor solo cambia en lo de GP6', async () => {
    const a = M.runChoice('monza', 10, 'agresiva', 'suave', 23), b = M.runChoice('monza', 10, 'agresiva', 'suave', 23);
    assert(JSON.stringify(a) === JSON.stringify(b), 'GP6: con la misma semilla, la misma salida (puestos, toques y tiempos)', JSON.stringify(a));
    const { sim, car } = M.gridWith('barcelona', 6, 'agresiva', 'fuerte', 11);
    sim.setStartChoice(car.id, { watchCarId: sim.cars[0].id });
    const copy = new RaceSimulation('barcelona');
    const outcome = snap.restoreSnapshot(copy, JSON.stringify(snap.createSnapshot(sim)));
    const back = copy.getCarById(car.id)?.startChoice;
    assert(outcome.ok !== false && JSON.stringify(back) === JSON.stringify(car.startChoice), 'GP6: guardar y cargar conserva las decisiones de la previa', JSON.stringify({ outcome, back }));
    const plain = new RaceSimulation('barcelona'), host = new EngineHost(plain), first = plain.cars[0].id;
    const bad = [order(host, { kind: 'startChoice', carId: 9999, mode: 'agresiva' }), order(host, { kind: 'startChoice', carId: first, mode: 'loca' }), order(host, { kind: 'startChoice', carId: first }), order(host, { kind: 'startChoice', carId: first, watchCarId: first })];
    assert(bad.every(x => x?.ok === false), 'GP6: se rechazan las órdenes mal formadas (coche, salida, sin cambios o vigilarse a sí mismo)', JSON.stringify(bad.map(x => x?.reason)));
    const T = [...new Set(new RaceSimulation('barcelona').cars.map(c => c.team.id))];
    const shared = new RaceSimulation('barcelona');
    const room = new EngineHost(shared, { shared: { hostUid: 'host', hostTeamId: T[0] } });
    const mine = shared.cars.find(c => c.team.id === T[0]);
    const mp = order(room, { kind: 'startChoice', carId: mine.id, mode: 'agresiva' }, 'host');
    assert(mp?.ok === false && !R.startRadioShown({ mode: 'multiplayer', resumed: false }), 'GP6: en el multijugador no hay radio ni decisiones de la previa', JSON.stringify(mp));
    const pf5 = existsSync('tests/modules/race-split-pf5.mjs') ? src('tests/modules/race-split-pf5.mjs') : '';
    assert(/GP6/.test(pf5) && /autorizado por el usuario el 18\/12\/2026/.test(pf5), 'GP6: las huellas nuevas de la carrera (PF5) se fijaron con el permiso del usuario y quedan anotadas');
  });

  await test('GP6.6: capturas de escritorio y móvil, y vecinos en la batería', async () => {
    const dir = 'docs/design/gp6-capturas';
    const want = ['radio', 'formacion', 'semaforo'].flatMap(n => [`${n}-escritorio.png`, `${n}-movil.png`]).concat(['index.html']);
    const have = existsSync(dir) ? readdirSync(dir) : [];
    const missing = want.filter(f => !have.includes(f));
    assert(missing.length === 0, 'GP6: capturas del juego en escritorio y móvil (radio, vuelta de formación y semáforo), con su página', missing.join(', '));
    const catalog = src('tests/catalog.mjs');
    const ids = ['plan-gp4', 'previa-gp5', 'start-tyre-es5', 'race-split-pf5', 'plan-mj11', 'start-weather-t412'];
    assert(ids.every(id => catalog.includes(`"id": "${id}"`)), 'GP6: GP4, GP5, ES5, PF5, MJ11 y T4.12 siguen en la batería', ids.filter(id => !catalog.includes(`"id": "${id}"`)).join(', '));
  });
}
