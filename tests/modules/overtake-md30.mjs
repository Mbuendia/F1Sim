// [MD30] Adelantamientos con la diferencia real entre neumáticos. Contrato aprobado por el usuario el 05/12/2026 («Sí,
// sigue con A»), con el punto 3 cambiado ese día a los rangos de los datos reales («Haz la opción a»):
//  1. Las remontadas del banco (R50): Barcelona ≥1, Mónaco ≤2, ninguno fuera de zona; con autorización del usuario del
//     05/12/2026 («Haz la A»), Monza ≥3 y Baréin ≥4 en vez de ≥6 (lo corre el módulo bench; aquí se comprueban los límites).
//  2. Los duelos de R50 no cambian (lo corre el módulo overtake-zones-r50, sin tocar).
//  3. En carrera completa, mediana de 4 semillas de adelantamientos en verde: Mónaco 0–5, Monza 20–45, Barcelona 25–60,
//     Baréin 30–70; Mónaco el más bajo y Monza por debajo de Barcelona y de Baréin.
//  4. Las referencias de ES12 y MD29 no empeoran (sus módulos, sin tocar).
//  5. docs/md30-adelantamientos.md con la causa, el cambio y la tabla antes/después.
import { readFileSync, existsSync } from 'node:fs';
import { countOvertakes, md30Constants, median, MD30_CIRCUITS, MD30_SEEDS } from '../../scripts/md30-overtakes.mjs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const RANGES = { monaco: [0, 5], monza: [20, 45], barcelona: [25, 60], bahrain: [30, 70] };

export default async function run({ server, assert, test }) {
  const { RaceSimulation } = await server.ssrLoadModule('/src/simulation/RaceSimulation.ts');
  const { ZONES } = await server.ssrLoadModule('/src/simulation/OvertakingZones.ts');
  const data = existsSync('docs/md30-adelantamientos.json') ? JSON.parse(readFileSync('docs/md30-adelantamientos.json', 'utf8')) : null;

  await test('MD30.1: límites de las remontadas acordados', () => {
    const bench = src('tests/modules/bench.mjs');
    const ok = bench.includes("const limits = { 'barcelona-remontada': [1, Infinity], 'monaco-remontada': [0, 2], 'monza-remontada': [3, Infinity], 'bahrain-remontada': [4, Infinity] };")
      && bench.includes("assert(fuera === 0, `R50: ${scenario.id} sin adelantamientos fuera de zona`");
    assert(ok, 'MD30: el módulo bench exige Barcelona ≥1, Monza ≥3, Baréin ≥4, Mónaco ≤2 y ninguno fuera de zona', String(ok));
  });

  await test('MD30.3: adelantamientos en carrera completa como en la F1 real', () => {
    const complete = data && MD30_CIRCUITS.every(id => data.circuits?.[id]?.green?.length === MD30_SEEDS.length)
      && JSON.stringify(data.seeds) === JSON.stringify(MD30_SEEDS);
    assert(complete, 'MD30: docs/md30-adelantamientos.json tiene los 4 circuitos con las 4 semillas', String(complete));
    if (!complete) return;
    const same = JSON.stringify(data.constants) === JSON.stringify(md30Constants(RaceSimulation, ZONES));
    assert(same, 'MD30: las medidas guardadas son de las constantes actuales del motor', JSON.stringify({ guardadas: data.constants, motor: md30Constants(RaceSimulation, ZONES) }));
    const m = Object.fromEntries(MD30_CIRCUITS.map(id => [id, median(data.circuits[id].green)]));
    const inRange = MD30_CIRCUITS.every(id => m[id] >= RANGES[id][0] && m[id] <= RANGES[id][1]);
    assert(inRange, 'MD30: medianas en rango — Mónaco 0–5, Monza 20–45, Barcelona 25–60, Baréin 30–70', JSON.stringify(m));
    const order = m.monaco < Math.min(m.monza, m.barcelona, m.bahrain) && m.monza < m.barcelona && m.monza < m.bahrain;
    assert(order, 'MD30: Mónaco el más bajo y Monza por debajo de Barcelona y de Baréin', JSON.stringify(m));
    // Una carrera vuelta a correr da lo mismo que lo guardado (las medidas no están caducadas).
    const fresh = countOvertakes(RaceSimulation, 'monaco', MD30_SEEDS[0]);
    const saved = data.circuits.monaco.races[0];
    assert(fresh.green === saved.green && fresh.outLap === saved.outLap && fresh.firstLap === saved.firstLap,
      'MD30: Mónaco con la primera semilla da lo mismo que lo guardado', JSON.stringify({ fresh, saved }));
  });

  await test('MD30: un coche no devuelve el paso con la maniobra que traía contra otro', () => {
    const step = src('src/simulation/race/carStep.ts');
    const ok = step.includes('car.attackTargetId = carAhead.id;') && /alongsideNow = car\.isOvertaking && gapToAheadM < OT\.ALONGSIDE_M && \(car\.attackTargetId == null \|\| car\.attackTargetId === carAhead\.id\)/.test(step);
    assert(ok, 'MD30: la maniobra en paralelo solo se mantiene contra el coche al que se lanzó', String(ok));
  });

  await test('MD30.5: documento con la causa, el cambio y la tabla antes/después', () => {
    const doc = existsSync('docs/md30-adelantamientos.md') ? src('docs/md30-adelantamientos.md') : '';
    const ok = /## Causa/.test(doc) && /## Cambio/.test(doc) && /## Antes y después/.test(doc) && MD30_CIRCUITS.every(id => doc.toLowerCase().includes({ monaco: 'mónaco', barcelona: 'barcelona', monza: 'monza', bahrain: 'baréin' }[id]));
    assert(ok, 'MD30: docs/md30-adelantamientos.md explica la causa, el cambio y la tabla antes/después de los 4 circuitos', String(ok));
  });
}
