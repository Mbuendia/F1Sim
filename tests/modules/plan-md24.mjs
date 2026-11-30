// MD24 — Tu plan, con tu coche y con tráfico (Sprint 17). Contrato aprobado por el usuario el 30/11/2026 («Sí, adelante», opción A):
//  1. El tiempo previsto suma tu ritmo, la salida parada y la vuelta fría de cada parada; un coche más lento da más
//     tiempo, el de referencia no suma ritmo y con los mismos datos sale lo mismo.
//  2. Desde la mitad o el final de la parrilla el neumático dura menos en el plan (los factores de los rivales) y las
//     paradas llegan antes o hay más; desde delante no cambia.
//  3. En el banco de ES12 (Mónaco, Monza, Silverstone y Barcelona, tu coche solo desde P10) el tiempo previsto queda a
//     menos del 0,3 % del de la carrera simulada (hoy falla entre un 0,3 % y un 1,15 %), y desde P18 a menos del 0,5 %.
//  4. La pantalla del plan dice lo que cuenta y los planes de los rivales y la carrera libre no cambian.
//  5. El motor da lo mismo con la misma semilla, siguen pasando ES3, ES4, ES5, ES6, ES11 y ES12 y la instalación sigue
//     dentro de su límite.
//  6. Capturas del plan de antes y después en escritorio y móvil en docs/md24/ con su explicación.
import { readFileSync, existsSync, statSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

export default async function run({ server, assert, test }) {
  const P = await server.ssrLoadModule('/src/simulation/PlanCalibration.ts');
  const O = await server.ssrLoadModule('/src/simulation/StrategyOptimizer.ts');
  const SB = await server.ssrLoadModule('/src/simulation/StrategyBench.ts');
  const { PLAN_CALIBRATION } = await server.ssrLoadModule('/src/data/planCalibration.ts');
  const { OFFICIAL_CIRCUITS } = await server.ssrLoadModule('/src/data/circuits.ts');
  const { RaceSimulation } = await server.ssrLoadModule('/src/simulation/RaceSimulation.ts');
  const { RIVAL_PLAN } = await server.ssrLoadModule('/src/simulation/RivalPlans.ts');
  const { TYRE_CURVES } = await server.ssrLoadModule('/src/data/tyreCurves.ts');
  const ids = Object.keys(OFFICIAL_CIRCUITS);
  const carAt = (id, grid) => { const sim = new RaceSimulation(id); return sim.cars[grid - 1]; };
  const asPlan = st => ({ compound: st.stints[0].compound, stops: st.stopLaps.map((lap, i) => ({ lap, compound: st.stints[i + 1].compound })) });

  await test('MD24.1: tu coche en el tiempo previsto', () => {
    const id = 'silverstone', laps = OFFICIAL_CIRCUITS[id].totalLaps;
    const fast = P.planCalibration(id, P.planCarOf(carAt(id, 1), id), 10), slow = P.planCalibration(id, P.planCarOf(carAt(id, 20), id), 10);
    const order = slow.paceOffsetSec > fast.paceOffsetSec + 0.5;
    const plan = asPlan(O.optimizeStrategy({ circuitId: id, totalLaps: laps }).best);
    const base = O.evaluatePlan({ circuitId: id, totalLaps: laps, ...plan });
    const tuned = O.evaluatePlan({ circuitId: id, totalLaps: laps, ...plan, paceOffsetSec: slow.paceOffsetSec, startLossSec: slow.startLossSec, outLapSec: slow.outLapSec });
    const expected = slow.paceOffsetSec * laps + slow.startLossSec + slow.outLapSec * plan.stops.length;
    const sums = Math.abs(tuned.totalSec - base.totalSec - expected) < 0.5;
    const longer = O.evaluatePlan({ circuitId: id, totalLaps: laps, ...plan, paceOffsetSec: slow.paceOffsetSec }).totalSec > O.evaluatePlan({ circuitId: id, totalLaps: laps, ...plan, paceOffsetSec: fast.paceOffsetSec }).totalSec;
    // El coche de referencia (el que da 0 con la regla) no suma ritmo; la salida crece con cada puesto más atrás.
    const ref = PLAN_CALIBRATION[id];
    const startGrows = P.planCalibration(id, P.planCarOf(carAt(id, 1), id), 20).startLossSec > P.planCalibration(id, P.planCarOf(carAt(id, 1), id), 1).startLossSec;
    const same = JSON.stringify(P.planCalibration(id, P.planCarOf(carAt(id, 7), id), 7)) === JSON.stringify(P.planCalibration(id, P.planCarOf(carAt(id, 7), id), 7));
    const table = ids.every(c => PLAN_CALIBRATION[c] && Number.isFinite(PLAN_CALIBRATION[c].paceBase) && PLAN_CALIBRATION[c].startBase > 1 && PLAN_CALIBRATION[c].startPerPlace > 0);
    assert(order && sums && longer && startGrows && same && table && ref, 'MD24: el tiempo previsto suma tu ritmo, la salida parada y la vuelta fría de cada parada; un coche más lento da más tiempo y con los mismos datos sale lo mismo; hay base en los 23 circuitos',
      JSON.stringify({ fast, slow, sums, longer, startGrows, same, table }));
  });

  await test('MD24.2: el tráfico en el plan', () => {
    const lives = [1, 10, 20].map(g => P.planCalibration('monza', P.planCarOf(carAt('monza', 1), 'monza'), g).trafficLife);
    const factors = lives[0] === RIVAL_PLAN.TRAFFIC_LIFE.front && lives[1] === RIVAL_PLAN.TRAFFIC_LIFE.middle && lives[2] === RIVAL_PLAN.TRAFFIC_LIFE.back && lives[0] === 1;
    const front = P.trafficCurves('monza', 1) === undefined;
    // Desde atrás, con el neumático gastando más: cada compuesto aguanta menos vueltas, ninguna tanda del plan pasa de esa
    // vida, la carrera tarda más y, en la mayoría de circuitos, las paradas llegan antes o hay más (en los demás, la mejor
    // pasa a compuestos más duros: el blando cae antes).
    let earlier = 0, overLife = 0, slower = 0, shorter = 0;
    for (const id of ids) {
      const laps = OFFICIAL_CIRCUITS[id].totalLaps;
      const curves = P.trafficCurves(id, RIVAL_PLAN.TRAFFIC_LIFE.back);
      const a = O.optimizeStrategy({ circuitId: id, totalLaps: laps, gridPosition: 18 }).best;
      const b = O.optimizeStrategy({ circuitId: id, totalLaps: laps, gridPosition: 18, curves }).best;
      if (!a || !b) continue;
      if (b.stops > a.stops || (b.stops === a.stops && b.stopLaps[0] < a.stopLaps[0])) earlier++;
      if (b.stints.some(t => t.laps + t.startAge > curves[t.compound].cliffLap)) overLife++;
      if (b.totalSec > a.totalSec) slower++;
      if (['soft', 'medium', 'hard'].every(c => curves[c].cliffLap < TYRE_CURVES[id].compounds[c].cliffLap)) shorter++;
    }
    const screen = src('src/components/RacePlanScreen.tsx');
    const wired = /curves: trafficCurves\(circuitId, cal\.trafficLife\)/.test(screen);
    assert(factors && front && earlier >= 15 && overLife === 0 && slower === ids.length && shorter === ids.length && wired, 'MD24: desde la mitad o el final de la parrilla el neumático dura menos en el plan (los mismos factores que los rivales): ninguna tanda pasa de esa vida, la carrera tarda más y en la mayoría de circuitos las paradas llegan antes o hay más; desde delante, igual',
      JSON.stringify({ lives, front, earlier, overLife, slower, shorter, wired }));
  });

  await test('MD24.3: acierta más en el banco', () => {
    const rows = [];
    for (const id of ['monaco', 'monza', 'silverstone', 'barcelona']) {
      const laps = OFFICIAL_CIRCUITS[id].totalLaps;
      for (const grid of [10, 18]) {
        const cal = P.planCalibration(id, P.planCarOf(carAt(id, grid), id), grid);
        const plan = asPlan(O.optimizeStrategy({ circuitId: id, totalLaps: laps, gridPosition: grid }).best);
        const run = SB.benchRace(id, plan, { alone: true, seed: 11, grid, calibration: { paceOffsetSec: cal.paceOffsetSec, startLossSec: cal.startLossSec, outLapSec: cal.outLapSec } });
        const before = SB.benchRace(id, plan, { alone: true, seed: 11, grid });
        rows.push({ id, grid, err: +(100 * Math.abs(run.diffSec) / run.raceSec).toFixed(3), antes: +(100 * Math.abs(before.diffSec) / before.raceSec).toFixed(3) });
      }
    }
    const p10 = rows.filter(r => r.grid === 10).every(r => r.err < 0.3), p18 = rows.filter(r => r.grid === 18).every(r => r.err < 0.5);
    const better = rows.every(r => r.err < r.antes);
    assert(p10 && p18 && better, 'MD24: en el banco de ES12 el tiempo previsto con tu coche queda a menos del 0,3 % de la carrera desde P10 y del 0,5 % desde P18, mejor que sin contar tu coche',
      JSON.stringify(rows));
  });

  await test('MD24.4: la pantalla del plan dice lo que cuenta', () => {
    const cal = P.planCalibration('monza', P.planCarOf(carAt('monza', 12), 'monza'), 12);
    const text = P.calibrationText(cal);
    const says = /^Con tu coche: \+\d+,\d s por vuelta · salida \+\d+,\d s · vuelta fría [+−]\d+,\d s por parada · tráfico: el neumático dura un 10 % menos\.$/.test(text)
      && /sin tráfico que gaste más/.test(P.calibrationText({ ...cal, trafficLife: 1 }));
    const screen = src('src/components/RacePlanScreen.tsx'), app = src('src/App.tsx'), client = src('src/components/ClientRace.tsx');
    const shown = /\{cal && <p className=\{s\.dim\} data-plan-calibration>\{calibrationText\(cal\)\}<\/p>\}/.test(screen)
      && /evaluatePlan\(\{ circuitId, totalLaps, inventory: car\.inventory, gridPosition: car\.grid, compound: plan\.compound, stops: plan\.stops, \.\.\.tuned \}\)/.test(screen);
    const hostGuest = /calibration: planCalibration\(simulation\.circuitId, planCarOf\(c, simulation\.circuitId\), c\.currentPosition \|\| 1, simulation\.cars\.length\)/.test(app) && /calibration: circuitId \? planCalibration\(circuitId, planCarOf\(/.test(client);
    // Los rivales (ES11) y la carrera libre siguen como estaban.
    const rivals = /const curves = base && RIVAL_PLAN\.TRAFFIC_LIFE\[third\] < 1 \? fasterWear\(base, RIVAL_PLAN\.TRAFFIC_LIFE\[third\]\) : undefined;/.test(src('src/simulation/race/startAndResult.ts'))
      && /optimizeStrategy\(\{ circuitId: c\.id, totalLaps: c\.totalLaps \}\)/.test(src('src/freeRace/freeRace.ts'));
    assert(says && shown && hostGuest && rivals, 'MD24: la pantalla del plan dice lo que cuenta (tu ritmo, la salida, la vuelta fría y el tráfico) en el anfitrión y en el invitado; los planes de los rivales y la carrera libre no cambian',
      JSON.stringify({ text, says, shown, hostGuest, rivals }));
  });

  await test('MD24.5: el motor no cambia', async () => {
    const race = ['src/simulation/RaceSimulation.ts', 'src/simulation/race/carStep.ts', 'src/simulation/race/wall.ts', 'src/simulation/race/startAndResult.ts'].every(f => !/PlanCalibration|planCalibration/.test(src(f)));
    const auto = await server.ssrLoadModule('/src/simulation/AutoRace.ts');
    const once = () => {
      const sim = new RaceSimulation('monza');
      sim.seededPreparation = true; sim.setSeed(2424); sim.setRaceFormat('sprint'); sim.setCircuit('monza');
      let guard = 0; auto.startAutoRace(sim, []);
      while (!auto.advanceAutoRace(sim, 1e9, 2000) && guard++ < 40);
      return [...sim.cars].sort((a, b) => a.currentPosition - b.currentPosition).map(c => `${c.driver.code}:${Math.round((c.finishTimeSec ?? NaN) * 1000)}`).join();
    };
    const a = once(), b = once();
    const catalog = src('tests/catalog.mjs');
    const neighbours = ['strategy-optimizer-es3', 'sc-risk-es4', 'start-tyre-es5', 'backup-plans-es6', 'rival-plans-es11', 'strategy-bench-es12', 'plan-md24', 'offline-of1'].every(id => catalog.includes(`"id": "${id}"`));
    assert(race && a === b && !a.includes('NaN') && neighbours, 'MD24: el motor no sabe nada del plan con tu coche y da lo mismo con la misma semilla; ES3, ES4, ES5, ES6, ES11, ES12 y la instalación siguen en la suite',
      JSON.stringify({ race, same: a === b, neighbours }));
  });

  await test('MD24.6: capturas y explicación', () => {
    const shots = ['plan-antes-escritorio.png', 'plan-despues-escritorio.png', 'plan-antes-movil.png', 'plan-despues-movil.png'].map(f => `docs/md24/${f}`);
    const shotsOk = shots.every(f => existsSync(f) && statSync(f).size > 20000);
    const doc = existsSync('docs/md24-plan-con-tu-coche.md') && /Probado en el juego/.test(src('docs/md24-plan-con-tu-coche.md'));
    assert(shotsOk && doc, 'MD24: capturas del plan de antes y después en escritorio y móvil (docs/md24/), con su explicación',
      JSON.stringify({ doc, shots: shots.map(f => [f, existsSync(f)]) }));
  });
}
