// [MD26, 03/12/2026] Banco de neutralizaciones: corre carreras completas con la parrilla entera (todos los coches con la IA,
// semillas 1000, 1001…) y cuenta en cuántas sale Safety Car, VSC y bandera roja, y cuántos abandonos hay. Reparte los
// circuitos entre varios procesos. Guarda docs/md26-banco.json. Unos 45 minutos con 6 procesos.
// Uso: node scripts/sc-bench.mjs [--races 12] [--workers 6] [circuito...]
import { createServer } from 'vite';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const STEP = 0.05;
const out = fileURLToPath(new URL('../docs/md26-banco.json', import.meta.url));
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? Number(args.splice(i, 2)[1]) : def; };
const races = opt('--races', 12), workers = opt('--workers', 6);
const worker = args[0] === '--worker';
if (worker) args.shift();

async function runCircuit(server, id) {
  const { RaceSimulation } = await server.ssrLoadModule('/src/simulation/RaceSimulation.ts');
  const row = { races, sc: 0, vsc: 0, red: 0, dnfs: 0 };
  for (let s = 0; s < races; s++) {
    const sim = new RaceSimulation(id);
    sim.seededPreparation = true; sim.setSeed(1000 + s); sim.setCircuit(id); sim.setFixedStep(STEP);
    sim.lightsRandomDelay = 1.2; sim.autoStartTyres = true; sim.setPlayerCars([]);
    sim.startRaceSequence();
    for (let i = 0; i < 40000 && sim.lightState !== 'grid-ready'; i++) sim.update(STEP);
    sim.confirmRaceStart();
    let sc = false, vsc = false, red = false;
    const limit = (sim.totalLaps + 3) * 400 / STEP;
    for (let i = 0; i < limit && !sim.isFinished; i++) {
      sim.update(STEP);
      // Tras apagarse el semáforo el juego pasa a «carrera» con reloj real (armLightsOut); aquí, al momento.
      if (sim.lightState === 'lights-out') sim.lightState = 'racing';
      sc ||= sim.safetyCar.isDeployed; vsc ||= sim.vscActive; red ||= sim.raceFlagState === 'red';
    }
    row.sc += sc ? 1 : 0; row.vsc += vsc ? 1 : 0; row.red += red ? 1 : 0;
    row.dnfs += sim.cars.filter(c => c.status === 'out').length;
  }
  return row;
}

if (worker) {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
  try {
    for (const id of args) console.log(JSON.stringify({ id, ...(await runCircuit(server, id)) }));
  } finally { await server.close(); }
} else {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
  const { OFFICIAL_CIRCUITS } = await server.ssrLoadModule('/src/data/circuits.ts');
  const { safetyCarOdds } = await server.ssrLoadModule('/src/data/safetyCarOdds.ts');
  await server.close();
  const ids = args.length ? args : Object.keys(OFFICIAL_CIRCUITS);
  const data = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : { version: 1, step: STEP, circuits: {} };
  const groups = Array.from({ length: Math.min(workers, ids.length) }, (_, k) => ids.filter((_, i) => i % workers === k));
  const t0 = Date.now();
  await Promise.all(groups.map(group => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [fileURLToPath(import.meta.url), '--worker', '--races', String(races), ...group], { stdio: ['ignore', 'pipe', 'inherit'] });
    let buf = '';
    child.stdout.on('data', chunk => {
      buf += chunk;
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1);
        if (!line.startsWith('{')) continue;
        const { id, ...row } = JSON.parse(line);
        const o = safetyCarOdds(id);
        data.circuits[id] = { ...row, scPercent: Math.round(100 * row.sc / row.races), vscPercent: Math.round(100 * row.vsc / row.races), realSc: o.sc, realVsc: o.vsc };
        data.generated = new Date().toISOString().slice(0, 10);
        writeFileSync(out, JSON.stringify(data, null, 1) + '\n');
        console.log(`${id.padEnd(12)} SC ${data.circuits[id].scPercent}% (real ${o.sc}%) · VSC ${data.circuits[id].vscPercent}% (real ${o.vsc}%) · roja ${row.red}/${row.races} · ${(row.dnfs / row.races).toFixed(1)} abandonos · ${((Date.now() - t0) / 60000).toFixed(0)} min`);
      }
    });
    child.on('exit', code => (code === 0 ? resolve() : reject(new Error(`proceso ${group.join(',')} salió con ${code}`))));
  })));
  console.log('Banco escrito en docs/md26-banco.json');
}
