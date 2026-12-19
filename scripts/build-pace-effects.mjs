// [GP4, 12/12/2026] Mide con el motor lo que gana o pierde cada ritmo de salida (atacar y cuidar frente al normal) en
// cada circuito (ver src/simulation/PaceEffects.ts) y lo guarda en src/data/paceEffects.json. Hay que volver a lanzarlo
// si cambian el ritmo, los neumáticos o el motor: el test plan-gp4 vuelve a medir un circuito y avisa si no coincide.
// Uso: node scripts/build-pace-effects.mjs [circuito...]
import { createServer } from 'vite';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../src/data/paceEffects.json', import.meta.url));
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const F = await server.ssrLoadModule('/src/simulation/PaceEffects.ts');
  const { TYRE_CURVES } = await server.ssrLoadModule('/src/data/tyreCurves.ts');
  const only = process.argv.slice(2);
  const ids = only.length ? only : Object.keys(TYRE_CURVES);
  const data = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : { version: 1, circuits: {} };
  data.measure = { ...F.PACE_MEASURE, compound: 'medium' };
  for (const id of ids) {
    const t0 = Date.now();
    data.circuits[id] = F.measurePaceEffects(id);
    const e = data.circuits[id];
    console.log(`${id.padEnd(14)} atacar ${e.push.secPerLap} s, ${e.push.lifeLaps} v · cuidar ${e.save.secPerLap} s, ${e.save.lifeLaps} v · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
    data.generated = new Date().toISOString().slice(0, 10);
    writeFileSync(out, JSON.stringify(data) + '\n');
  }
  console.log(`Ritmos escritos en src/data/paceEffects.json (${Object.keys(data.circuits).length} circuitos)`);
} finally {
  await server.close();
}
