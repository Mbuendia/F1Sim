// MD26 — Safety Car con la frecuencia real (Sprint 17). Contrato aprobado por el usuario el 03/12/2026 («Sí, adelante con A»):
//  1. Los 23 circuitos tienen su ritmo de neutralizaciones sacado de safetyCarOdds.ts, y a más Safety Car real, más ritmo
//     de Safety Car.
//  2. Un modelo rápido de incidentes y respuestas (5.000 carreras por circuito) da el % de Safety Car y de VSC a menos de
//     8 puntos del real en los 23.
//  3. Un banco de 12 carreras completas por circuito (docs/md26-banco.json, scripts/sc-bench.mjs) da un error medio de 20
//     puntos como mucho en Safety Car y en VSC, y más Safety Car en los circuitos con 67 % o más que en los de 33 % o menos.
//  4. Ya no se usa `incident.id % 5` y puede haber VSC antes de las 5 últimas vueltas.
//  5. La misma semilla da los mismos incidentes.
//  6. docs/md26-safety-car.md con la tabla real frente a la simulada.
import { readFileSync, existsSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

export default async function run({ server, assert, test }) {
  const R = await server.ssrLoadModule('/src/simulation/IncidentRates.ts');
  const { SAFETY_CAR_ODDS } = await server.ssrLoadModule('/src/data/safetyCarOdds.ts');
  const { OFFICIAL_CIRCUITS } = await server.ssrLoadModule('/src/data/circuits.ts');
  const { mulberry32 } = await server.ssrLoadModule('/src/simulation/Random.ts');
  const { SafetyCarModel } = await server.ssrLoadModule('/src/simulation/SafetyCarModel.ts');
  const ids = Object.keys(OFFICIAL_CIRCUITS);
  const cap = p => Math.min(R.MAX_ODDS_PERCENT, p);

  await test('MD26.1: cada circuito tiene su ritmo de Safety Car y VSC', () => {
    const bad = ids.filter(id => {
      const r = R.neutralizationRates(id), o = SAFETY_CAR_ODDS[id];
      return !o || !(r.scPerRace > 0) || !(r.vscPerRace >= 0) || (o.vsc > 0) !== r.hasVsc || !(r.scShare > 0 && r.scShare <= 1);
    });
    const sorted = [...ids].sort((a, b) => SAFETY_CAR_ODDS[a].sc - SAFETY_CAR_ODDS[b].sc);
    const notMonotone = sorted.slice(1).filter((id, i) => R.neutralizationRates(id).scPerRace < R.neutralizationRates(sorted[i]).scPerRace);
    const distinct = new Set(ids.map(id => R.neutralizationRates(id).scPerRace.toFixed(3))).size;
    assert(bad.length === 0 && notMonotone.length === 0 && distinct > 5,
      'MD26: los 23 circuitos tienen su ritmo de Safety Car y de VSC sacado de safetyCarOdds.ts, y a más Safety Car real, más ritmo',
      JSON.stringify({ bad, notMonotone, distinct }));
  });

  await test('MD26.2: el modelo rápido da la frecuencia real (±8 puntos)', () => {
    const bad = [];
    for (const id of ids) {
      const m = R.simulateNeutralizations(id, 5000, mulberry32(26));
      const o = SAFETY_CAR_ODDS[id];
      if (Math.abs(m.sc - cap(o.sc)) >= 8 || Math.abs(m.vsc - cap(o.vsc)) >= 8) bad.push(`${id}: SC ${m.sc.toFixed(0)} % (real ${o.sc}), VSC ${m.vsc.toFixed(0)} % (real ${o.vsc})`);
    }
    assert(bad.length === 0, 'MD26: con 5.000 carreras del modelo de incidentes, el % de Safety Car y de VSC queda a menos de 8 puntos del real en los 23 circuitos', bad.join('; '));
  });

  await test('MD26.3: en carreras completas la frecuencia se parece a la real', () => {
    const file = 'docs/md26-banco.json';
    const data = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { circuits: {} };
    const rows = ids.map(id => ({ id, ...data.circuits[id] })).filter(r => r.races >= 12);
    const mean = xs => xs.reduce((a, x) => a + x, 0) / Math.max(1, xs.length);
    const errSc = mean(rows.map(r => Math.abs(r.scPercent - cap(SAFETY_CAR_ODDS[r.id].sc))));
    const errVsc = mean(rows.map(r => Math.abs(r.vscPercent - cap(SAFETY_CAR_ODDS[r.id].vsc))));
    const high = mean(rows.filter(r => SAFETY_CAR_ODDS[r.id].sc >= 67).map(r => r.scPercent));
    const low = mean(rows.filter(r => SAFETY_CAR_ODDS[r.id].sc <= 33).map(r => r.scPercent));
    assert(rows.length === ids.length && errSc <= 20 && errVsc <= 20 && high > low,
      'MD26: en el banco de 12 carreras por circuito el error medio es de 20 puntos como mucho en Safety Car y en VSC, y hay más Safety Car donde la F1 tiene más',
      JSON.stringify({ circuitos: rows.length, errSc: errSc.toFixed(1), errVsc: errVsc.toFixed(1), alto: high.toFixed(0), bajo: low.toFixed(0) }));
  });

  await test('MD26.4: Dirección de Carrera elige SC o VSC por el circuito, no por el id', () => {
    const code = src('src/simulation/SafetyCarModel.ts');
    const incident = { id: 2, type: 'dnf', trackT: 0.5, sector: 2, isCleared: false };
    const pick = (roll, lap = 10, circuit = { scShare: 0.5, hasVsc: true }) => SafetyCarModel.evaluateResponse(incident, [incident], lap, 60, false, circuit, roll);
    const ok = !/id\s*%\s*5/.test(code) && pick(0.9) === 'vsc' && pick(0.1) === 'sc' && pick(0.1, 57) === 'vsc'
      && pick(0.9, 57, { scShare: 1, hasVsc: false }) === 'sc';
    assert(ok, 'MD26: sin la regla fija del id; con la tirada sale SC o VSC en la proporción del circuito, también antes de las 5 últimas vueltas',
      JSON.stringify({ idRule: /id\s*%\s*5/.test(code), alto: pick(0.9), bajo: pick(0.1), final: pick(0.1, 57), spa: pick(0.9, 57, { scShare: 1, hasVsc: false }) }));
  });

  await test('MD26.5: la misma semilla da los mismos incidentes', () => {
    return (async () => {
      const { RaceSimulation } = await server.ssrLoadModule('/src/simulation/RaceSimulation.ts');
      const runLaps = (seed, laps) => {
        const sim = new RaceSimulation('jeddah');
        sim.seededPreparation = true; sim.setSeed(seed); sim.setCircuit('jeddah'); sim.setFixedStep(0.05);
        sim.lightsRandomDelay = 1.2; sim.autoStartTyres = true; sim.setPlayerCars([]);
        sim.startRaceSequence();
        for (let i = 0; i < 40000 && sim.lightState !== 'grid-ready'; i++) sim.update(0.05);
        sim.confirmRaceStart();
        for (let i = 0; i < 200000 && (sim.lastLeaderLap ?? 0) <= laps; i++) {
          sim.update(0.05);
          if (sim.lightState === 'lights-out') sim.lightState = 'racing';
        }
        return JSON.stringify({ incidents: sim.incidents.map(x => [x.carId, x.type, x.trackT.toFixed(4)]), out: sim.cars.filter(c => c.status === 'out').map(c => c.id), flag: sim.raceFlagState, sc: sim.safetyCar.isDeployed });
      };
      // En Yeda, con la semilla 1001, hay un accidente contra el muro y Safety Car en las 12 primeras vueltas.
      const a = runLaps(1001, 12), b = runLaps(1001, 12);
      assert(a === b && JSON.parse(a).incidents.length > 0, 'MD26: con la misma semilla, los mismos errores de pilotaje, abandonos y neutralizaciones', `${a} | ${b}`);
    })();
  });

  await test('MD26.6: documento con la frecuencia real frente a la simulada', () => {
    const file = 'docs/md26-safety-car.md';
    const doc = existsSync(file) ? src(file) : '';
    const missing = ids.filter(id => !doc.includes(`| ${OFFICIAL_CIRCUITS[id].name}`) && !doc.includes(`| ${id}`));
    assert(doc.length > 0 && missing.length === 0 && /safetyCarOdds/.test(doc) && /sc-bench/.test(doc),
      'MD26: docs/md26-safety-car.md explica el cálculo y tiene la tabla real frente a la simulada de los 23 circuitos', JSON.stringify({ existe: doc.length > 0, missing }));
  });
}
