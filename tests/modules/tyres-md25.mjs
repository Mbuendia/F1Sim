// MD25 — Neumáticos más realistas (Sprint 17). Contrato aprobado por el usuario el 03/12/2026 («Sí, adelante con B»):
//  1. En los 23 circuitos, con las curvas de ES1, el blando saca al medio entre 0,25 y 0,7 s en su mejor vuelta, y el
//     medio al duro igual.
//  2. La óptima del optimizador de ES3 tiene 1 o 2 paradas en al menos 21 de los 23 circuitos, y solo puede tener 3 un
//     circuito con estrés «Extrema» o uno cuya mejor de 2 paradas quede a menos de 2 s (cambio autorizado el 03/12/2026).
//  3. Al menos 3 circuitos salen a 1 parada y al menos 3 a 2.
//  4. A igual ritmo, un juego de medios dura más en un circuito «Baja» que en uno «Alta», y en uno «Media» dura lo
//     mismo que antes.
//  5. tyreCurves.json coincide con lo que mide el motor (se vuelve a medir un circuito con otro estrés que «Media»).
//  6. No todos los circuitos tienen estrés «Media», y la ficha enseña el valor que usa el motor.
import { readFileSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

export default async function run({ server, assert, test }) {
  const data = JSON.parse(readFileSync('src/data/tyreCurves.json', 'utf8'));
  const { OFFICIAL_CIRCUITS } = await server.ssrLoadModule('/src/data/circuits.ts');
  const O = await server.ssrLoadModule('/src/simulation/StrategyOptimizer.ts');
  const T = await server.ssrLoadModule('/src/simulation/TyreCurves.ts');
  const ids = Object.keys(OFFICIAL_CIRCUITS);

  await test('MD25.1: la diferencia de ritmo entre compuestos es la real', () => {
    const bad = [];
    for (const id of ids) {
      const { soft, medium, hard } = data.circuits[id].compounds;
      const sm = medium.bestLapSec - soft.bestLapSec, mh = hard.bestLapSec - medium.bestLapSec;
      if (!(sm >= 0.25 && sm <= 0.7 && mh >= 0.25 && mh <= 0.7)) bad.push(`${id}: blando-medio ${sm.toFixed(2)} s, medio-duro ${mh.toFixed(2)} s`);
    }
    assert(bad.length === 0, 'MD25: en los 23 circuitos el blando saca al medio y el medio al duro entre 0,25 y 0,7 s', bad.join('; '));
  });

  const results = Object.fromEntries(ids.map(id => [id, O.optimizeStrategy({ circuitId: id, totalLaps: OFFICIAL_CIRCUITS[id].totalLaps })]));
  const stops = Object.fromEntries(ids.map(id => [id, (results[id].strategies.find(s => s.optimal) ?? results[id].strategies[0]).stops]));

  // [MD25.2, cambiado con autorización del usuario el 03/12/2026 («B, cambia el test»)] Un circuito que no sea «Extrema»
  // puede quedar a 3 paradas si la mejor de 2 está a menos de 2 s (en Hungría, como en la F1 real, salen 2 o 3).
  await test('MD25.2: la óptima es de una o dos paradas', () => {
    const fewer = ids.filter(id => stops[id] === 1 || stops[id] === 2).length;
    const three = ids.filter(id => stops[id] >= 3);
    const close = id => (results[id].strategies.find(s => s.stops === 2)?.deltaSec ?? Infinity) < 2;
    const allowed = three.every(id => OFFICIAL_CIRCUITS[id].tireStressLevel === 'Extrema' || close(id));
    assert(fewer >= 21 && allowed, 'MD25: 1 o 2 paradas en al menos 21 de los 23 circuitos; 3 solo con estrés «Extrema» o con la de 2 a menos de 2 s',
      JSON.stringify({ stops, three: three.map(id => [id, results[id].strategies.find(s => s.stops === 2)?.deltaSec]) }));
  });

  await test('MD25.3: hay circuitos a una parada y a dos', () => {
    const one = ids.filter(id => stops[id] === 1).length, two = ids.filter(id => stops[id] === 2).length;
    assert(one >= 3 && two >= 3, 'MD25: al menos 3 circuitos a 1 parada y al menos 3 a 2', JSON.stringify({ one, two, stops }));
  });

  /** Vuelta de la caída del medio en Bahréin con el estrés que se le ponga al circuito. */
  const mediumLife = level => {
    const circuit = OFFICIAL_CIRCUITS.bahrain, before = circuit.tireStressLevel;
    circuit.tireStressLevel = level;
    try { return T.fitCurve(T.measureStint('bahrain', 'medium', 40, 5)).cliffLap; } finally { circuit.tireStressLevel = before; }
  };

  await test('MD25.4: el estrés del circuito cambia lo que dura el neumático', () => {
    const low = mediumLife('Baja'), mid = mediumLife('Media'), high = mediumLife('Alta');
    // Antes de MD25 el medio caía en Bahréin en la vuelta 21 (curvas de ES1, todos los circuitos con «Media»).
    assert(low > mid && mid > high && Math.abs(mid - 21) <= 1, 'MD25: el medio dura más con estrés «Baja» que con «Alta», y con «Media» lo mismo que antes (vuelta 21)',
      JSON.stringify({ low, mid, high }));
  });

  await test('MD25.5: las curvas guardadas son las del motor con el estrés de cada circuito', () => {
    const id = ids.find(c => OFFICIAL_CIRCUITS[c].tireStressLevel === 'Alta');
    const fresh = T.fitCurve(T.measureStint(id, 'medium', 60, 5));
    const saved = data.circuits[id].compounds.medium;
    assert(Math.abs(fresh.cliffLap - saved.cliffLap) <= 1 && Math.abs(fresh.bestLapSec - saved.bestLapSec) <= 0.05,
      'MD25: el medio medido ahora en un circuito «Alta» coincide con la curva guardada', JSON.stringify({ id, fresh, saved }));
  });

  await test('MD25.6: cada circuito tiene su estrés y la ficha enseña el que usa el motor', () => {
    const levels = new Set(ids.map(id => OFFICIAL_CIRCUITS[id].tireStressLevel));
    const engine = src('src/simulation/race/carStep.ts').includes('tireStressLevel');
    const sheet = src('src/components/CircuitSheet.tsx').includes("['Estrés de neumáticos', c.tireStressLevel]");
    assert(levels.size >= 3 && engine && sheet, 'MD25: hay al menos tres niveles de estrés, el motor lo usa y la ficha lo enseña', JSON.stringify({ levels: [...levels], engine, sheet }));
  });
}
