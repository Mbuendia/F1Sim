// [MD31] Ritmo de cada compuesto según el coche (Sprint 17). Contrato aprobado por el usuario el 06/12/2026 («Sí, sigue
// con A»); el diagnóstico cambió el enfoque a la curva real de cada compuesto («Sí, sigue con A2», mismo contrato):
//  1. MD29.3 vuelve a 3 s: en docs/es12-banco.json las 16 carreras con el coche solo quedan a 3 s o menos de la previsión.
//  2. En Mónaco, Monza, Silverstone y Barcelona, con los coches que salen P1, P5, P10, P15 y P20, la diferencia de ritmo
//     entre compuestos que prevé el plan queda a 0,1 s por vuelta o menos de la medida (docs/md31-compuestos.json,
//     scripts/md31-compounds.mjs; se vuelve a medir un coche).
//  3. El motor no cambia: la carrera y los planes de los rivales siguen con las curvas sin forma; ES12 y el resto de MD29
//     siguen en verde (sus módulos) y ES12.3 no empeora.
//  4. docs/md31-ritmo-compuestos.md con la causa, el cambio y la tabla antes/después.
import { readFileSync, existsSync } from 'node:fs';
import { loadMods, measureCar, MD31_CIRCUITS, MD31_GRIDS, MD31_SEED, MD31_LIFE_SHARE } from '../../scripts/md31-compounds.mjs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const MAX_ERROR = 0.1;

export default async function run({ server, assert, test }) {
  const mods = await loadMods(server);
  const { O, P, SB, TYRE_CURVES } = mods;
  const T = await server.ssrLoadModule('/src/simulation/TyreCurves.ts');
  const { TYRE_SHAPES } = await server.ssrLoadModule('/src/data/tyreCurves.ts');

  await test('MD31.1: el banco acierta a 3 s con el coche solo', () => {
    const md29 = src('tests/modules/strategy-md29.mjs');
    const data = existsSync('docs/es12-banco.json') ? JSON.parse(readFileSync('docs/es12-banco.json', 'utf8')) : { circuits: {} };
    const rows = ['monaco', 'monza', 'silverstone', 'barcelona'].flatMap(id => (data.circuits[id]?.strategies ?? []).map(s => ({ id, rank: s.rank, diff: s.alone.diffSec })));
    const ok = md29.includes('rows.every(r => Math.abs(r.diff) <= 3)') && rows.length === 16 && rows.every(r => Math.abs(r.diff) <= 3);
    assert(ok, 'MD31: MD29.3 vuelve a exigir 3 s y las 16 carreras del banco con el coche solo quedan a 3 s o menos de la previsión', JSON.stringify(rows));
  });

  await test('MD31.2: la diferencia entre compuestos de cada coche, a 0,1 s por vuelta', () => {
    const data = existsSync('docs/md31-compuestos.json') ? JSON.parse(readFileSync('docs/md31-compuestos.json', 'utf8')) : null;
    const rows = data ? MD31_CIRCUITS.flatMap(id => (data.circuits[id] ?? []).map(r => ({ id, ...r }))) : [];
    const complete = data && data.seed === MD31_SEED && data.lifeShare === MD31_LIFE_SHARE && MD31_CIRCUITS.every(id => JSON.stringify((data.circuits[id] ?? []).map(r => r.grid)) === JSON.stringify(MD31_GRIDS));
    const within = rows.every(r => Math.abs(r.error.soft) <= MAX_ERROR && Math.abs(r.error.hard) <= MAX_ERROR && Object.values(r.compounds).every(c => c.laps >= 5));
    const saved = rows.find(r => r.id === 'monaco' && r.grid === 10);
    const fresh = measureCar(mods, 'monaco', 10);
    const same = saved && JSON.stringify(fresh) === JSON.stringify({ grid: saved.grid, compounds: saved.compounds, driver: saved.driver, tyreWear: saved.tyreWear, error: saved.error, errorLinear: saved.errorLinear });
    assert(complete && within && same, 'MD31: con 5 coches en 4 circuitos, lo que el plan prevé del blando y del duro frente al medio queda a 0,1 s por vuelta o menos del motor, y un coche vuelto a medir da lo guardado',
      JSON.stringify({ complete, worst: rows.map(r => Math.max(Math.abs(r.error.soft), Math.abs(r.error.hard))).sort((a, b) => b - a).slice(0, 3), fresh, saved }));
  });

  await test('MD31.3: la curva real solo en el plan y el banco; la carrera no cambia', () => {
    const lapsData = JSON.parse(readFileSync('src/data/tyreCurveLaps.json', 'utf8')).circuits;
    const ids = Object.keys(TYRE_CURVES);
    const shapes = ids.length === 23 && ids.every(id => ['soft', 'medium', 'hard'].every(c => {
      const s = TYRE_SHAPES[id]?.[c];
      return s && s.length === TYRE_CURVES[id].compounds[c].cliffLap && JSON.stringify(s) === JSON.stringify(T.lapShape(lapsData[id][c], TYRE_CURVES[id].compounds[c].cliffLap));
    }));
    const plain = ids.every(id => Object.values(TYRE_CURVES[id].compounds).every(k => k.shape === undefined));
    const k = TYRE_CURVES.monaco.compounds.hard;
    const linear = O.tyreLapSec(k, k.flatLaps + 10) === k.bestLapSec + 10 * k.degPerLap;
    const bench = SB.benchCurves('monaco', 1.146).hard, plan = P.withDriverWear({}, 'monaco', 1.146).curves.hard;
    const scaled = bench.shapeScale === 1.146 && plan.shapeScale === 1.146 && bench.shape === TYRE_SHAPES.monaco.hard
      && Math.abs(O.tyreLapSec(bench, 20) - (k.bestLapSec + O.shapeLossSec({ shape: TYRE_SHAPES.monaco.hard, degPerLap: k.degPerLap }, 20 * 1.146))) < 1e-9;
    const engine = ['src/simulation/RaceSimulation.ts', 'src/simulation/race/carStep.ts', 'src/simulation/race/wall.ts', 'src/simulation/race/startAndResult.ts', 'src/simulation/PitStopModel.ts', 'src/simulation/RivalPlans.ts', 'src/simulation/Strategist.ts', 'src/simulation/BackupPlans.ts']
      .every(f => !/withTyreShapes|TYRE_SHAPES|tyreShapes|withDriverWear|benchCurves/.test(src(f)));
    assert(shapes && plain && linear && scaled && engine, 'MD31: la forma de cada curva sale de las vueltas medidas (23 circuitos, hasta la caída); la usan el plan y el banco escalada con el desgaste del coche, y la carrera y los rivales siguen con fase plana y recta',
      JSON.stringify({ shapes, plain, linear, scaled, engine }));
  });

  await test('MD31.4: documento', () => {
    const doc = existsSync('docs/md31-ritmo-compuestos.md') ? src('docs/md31-ritmo-compuestos.md') : '';
    const ok = ['## Causa', '## Cambio', '## Antes y después'].every(h => doc.includes(h)) && ['Mónaco', 'Monza', 'Silverstone', 'Barcelona'].every(c => doc.includes(c));
    assert(ok, 'MD31: docs/md31-ritmo-compuestos.md explica la causa, el cambio y la tabla de antes y después', JSON.stringify({ length: doc.length }));
  });
}
