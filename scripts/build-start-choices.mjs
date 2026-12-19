// [GP6, 18/12/2026] Mide con el motor lo que gana y arriesga cada salida (prudente, normal, agresiva) en la primera
// vuelta, en varios circuitos, puestos y semillas, y el riesgo de toque con toda la parrilla en la misma salida (ver
// src/simulation/StartChoiceRuns.ts), y lo guarda en
// src/data/startChoices.json: la radio del ingeniero enseña esas medias. Hay que volver a lanzarlo si cambia la salida,
// los toques o el tráfico: el test decisiones-gp6 vuelve a medir unos casos y avisa si no coinciden.
// Uso: node scripts/build-start-choices.mjs
import { createServer } from 'vite';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../src/data/startChoices.json', import.meta.url));
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const M = await server.ssrLoadModule('/src/simulation/StartChoiceRuns.ts');
  const cases = [];
  for (const c of M.CHOICE_CIRCUITS) {
    const t0 = Date.now();
    for (const slot of M.CHOICE_SLOTS) for (const seed of M.CHOICE_SEEDS) {
      const one = M.measureChoiceCase(c, slot, seed);
      if (one) cases.push(one);
    }
    console.log(`${c.padEnd(12)} ${cases.length} casos · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
  // El riesgo de toque, con toda la parrilla en la misma salida (veinte salidas por carrera).
  const contacts = [];
  for (const c of M.CHOICE_CIRCUITS) for (const seed of M.CHOICE_SEEDS) contacts.push(M.measureContactCase(c, seed));
  const summary = { ...M.summarizeChoices(cases), contact: M.contactRates(contacts), contactStarts: contacts.reduce((a, c) => a + c[2], 0) };
  writeFileSync(out, JSON.stringify({ version: 1, generated: new Date().toISOString().slice(0, 10), summary, cases, contacts }) + '\n');
  console.log('Resumen', JSON.stringify(summary), '→ src/data/startChoices.json');
} finally {
  await server.close();
}
