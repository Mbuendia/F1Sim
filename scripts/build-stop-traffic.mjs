// [MD29, 04/12/2026] Lo que cuesta en tráfico cada parada de más: en cada circuito, el coche del banco (StrategyBench, P10)
// corre la mejor estrategia del optimizador con su número de paradas y la mejor con una parada más (o una menos si no la
// hay), con el coche solo (semilla 11) y con la parrilla completa (6 semillas). Lo que pierde la de más paradas en la
// parrilla frente a lo que pierde con el coche solo (mediana por semilla) es la posición que se deja en cada parada: al
// salir de boxes detrás de coches que cuesta adelantar. Escribe src/data/stopTraffic.ts (no se edita a mano) y
// docs/md29-paradas.json con las carreras. Reparte los circuitos entre varios procesos; unos 25 minutos con 6.
// Uso: node scripts/build-stop-traffic.mjs [--workers 6] [circuito...]
import { createServer } from 'vite';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const SEEDS = [11, 23, 37, 51, 61, 73];
const outJson = fileURLToPath(new URL('../docs/md29-paradas.json', import.meta.url));
const outTs = fileURLToPath(new URL('../src/data/stopTraffic.ts', import.meta.url));
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? Number(args.splice(i, 2)[1]) : def; };
const workers = opt('--workers', 6);
const worker = args[0] === '--worker';
if (worker) args.shift();
const median = xs => { const s = [...xs].sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : null; };
const round1 = v => Math.round(v * 10) / 10;

async function runCircuit(server, id) {
  const SB = await server.ssrLoadModule('/src/simulation/StrategyBench.ts');
  const O = await server.ssrLoadModule('/src/simulation/StrategyOptimizer.ts');
  const { OFFICIAL_CIRCUITS } = await server.ssrLoadModule('/src/data/circuits.ts');
  const totalLaps = OFFICIAL_CIRCUITS[id].totalLaps;
  const curves = SB.benchCurves(id, SB.benchCarTyreWear(id));
  const res = O.optimizeStrategy({ circuitId: id, totalLaps, gridPosition: SB.BENCH_GRID, curves });
  const bestOf = n => res.strategies.find(s => s.stops === n);
  const k = res.best.stops;
  const [few, more] = bestOf(k + 1) ? [res.best, bestOf(k + 1)] : [bestOf(k - 1), res.best];
  const asPlan = st => ({ compound: st.stints[0].compound, stops: st.stopLaps.map((lap, i) => ({ lap, compound: st.stints[i + 1].compound })) });
  const runs = [few, more].map(st => {
    const plan = asPlan(st);
    const alone = SB.benchRace(id, plan, { alone: true, seed: 11 });
    const field = SEEDS.map(seed => SB.benchRace(id, plan, { alone: false, seed }));
    return { text: O.strategyText(st), stops: st.stops, alone: round1(alone.raceSec), field: field.map(f => (f.finished ? round1(f.raceSec) : null)) };
  });
  const [a, b] = runs;
  const perSeed = SEEDS.map((_, i) => (a.field[i] !== null && b.field[i] !== null ? round1((b.field[i] - b.alone) - (a.field[i] - a.alone)) : null)).filter(v => v !== null);
  return { id, totalLaps, runs, perSeed, stopTrafficSec: Math.max(0, round1(median(perSeed) ?? 0)) };
}

if (worker) {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
  try {
    for (const id of args) console.log(JSON.stringify(await runCircuit(server, id)));
  } finally { await server.close(); }
} else {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
  const { OFFICIAL_CIRCUITS } = await server.ssrLoadModule('/src/data/circuits.ts');
  await server.close();
  const ids = args.length ? args : Object.keys(OFFICIAL_CIRCUITS);
  const data = existsSync(outJson) ? JSON.parse(readFileSync(outJson, 'utf8')) : { version: 1, seeds: SEEDS, circuits: {} };
  const groups = Array.from({ length: Math.min(workers, ids.length) }, (_, k) => ids.filter((_, i) => i % workers === k));
  const t0 = Date.now();
  const writeTs = () => {
    const rows = Object.keys(data.circuits).sort().map(id => `  '${id}': ${data.circuits[id].stopTrafficSec},`).join('\n');
    const ts = `/**
 * [MD29, 04/12/2026] Lo que se pierde en tráfico en cada parada (s), por circuito: al salir de boxes detrás de coches que
 * cuesta adelantar. Medido en el motor con el coche del banco desde P10, con la parrilla completa frente al coche solo
 * (scripts/build-stop-traffic.mjs; no se edita a mano). El plan lo suma a cada parada cuando corre con la parrilla.
 */
export const STOP_TRAFFIC_SEC: Record<string, number> = {
${rows}
};

/** Segundos que se pierden en tráfico en cada parada en el circuito (0 si no está medido). */
export const stopTrafficSecFor = (circuitId: string): number => STOP_TRAFFIC_SEC[circuitId] ?? 0;
`;
    writeFileSync(outTs, ts.replace(/\n/g, '\r\n'));
  };
  await Promise.all(groups.map(group => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), '--worker', ...group], { stdio: ['ignore', 'pipe', 'inherit'] });
    let buf = '';
    child.stdout.on('data', chunk => {
      buf += chunk;
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1);
        if (!line.startsWith('{')) continue;
        const { id, ...row } = JSON.parse(line);
        data.circuits[id] = row;
        data.generated = new Date().toISOString().slice(0, 10);
        writeFileSync(outJson, JSON.stringify(data, null, 1) + '\n');
        writeTs();
        console.log(`${id.padEnd(12)} ${row.runs[0].stops}→${row.runs[1].stops} paradas: ${row.stopTrafficSec} s por parada (semillas ${row.perSeed.join(', ')}) · ${((Date.now() - t0) / 60000).toFixed(0)} min`);
      }
    });
    child.on('exit', code => (code === 0 ? resolve() : reject(new Error(`proceso ${group.join(',')} salió con ${code}`))));
  })));
  console.log('Escritos src/data/stopTraffic.ts y docs/md29-paradas.json');
}
