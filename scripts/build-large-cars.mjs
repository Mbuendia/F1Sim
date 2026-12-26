// [AV7, 25/12/2026] Los coches en grande de las cortinillas: los 40 de serie (10 equipos, de 2023 a 2026) y los 10 de la
// carrera libre, de perfil y a 1.400 px, con el mismo 3D de los retratos (carPortraits3d.ts), en Chrome sin ventana.
// Salen public/retratos-grandes/<año>-<huella>.webp y su índice, src/data/carLarge.json.
// Uso: `npm run retratos:grandes` (arranca su propio servidor de Vite). Hay que repetirlo si cambia una livery o el coche
// de un año: el test AV7.7 (cortinillas-av7) avisa. Sin dependencias nuevas: Chrome por el protocolo DevTools.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9357, OUT = 'public/retratos-grandes';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const server = await createServer({ logLevel: 'error', appType: 'custom', cacheDir: join(tmpdir(), 'f1sim-vite-grandes'), server: { port: 5197, host: '127.0.0.1', hmr: false }, optimizeDeps: { noDiscovery: true, include: [] } });
await server.listen();
const origin = `http://127.0.0.1:${server.httpServer.address().port}`, base = server.config.base, profile = mkdtempSync(join(tmpdir(), 'f1grandes-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--enable-unsafe-swiftshader', '--disable-renderer-backgrounding', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
let target = null;
for (let i = 0; i < 40 && !target; i++) {
  await sleep(250);
  try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(page => page.type === 'page'); } catch { /* aún arrancando */ }
}
if (!target) { chrome.kill(); await server.close(); throw new Error('Chrome no arrancó'); }
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(resolve => socket.addEventListener('open', resolve));
let seq = 0;
const waiting = new Map();
socket.addEventListener('message', event => { const message = JSON.parse(event.data); waiting.get(message.id)?.(message.result ?? message.error); waiting.delete(message.id); });
const send = (method, params = {}) => new Promise(resolve => { waiting.set(++seq, resolve); socket.send(JSON.stringify({ id: seq, method, params })); });
const evaluate = async expression => {
  const reply = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (reply?.exceptionDetails || !reply?.result) throw new Error(`En Chrome: ${JSON.stringify(reply?.exceptionDetails?.exception?.description ?? reply).slice(0, 600)}`);
  return reply.result.value;
};

try {
  await send('Runtime.enable'); await send('Page.enable');
  await send('Page.navigate', { url: `${origin}${base}icons/icon-192.png` });
  await sleep(800);
  const jobs = JSON.parse(await evaluate(`(async () => {
    const base = ${JSON.stringify(base)}, at = file => import(base + 'src/' + file);
    const [P, S, L, T, G] = await Promise.all(['renderer/carPortraits3d.ts', 'data/seasonPortraits.ts', 'data/liveries.ts', 'data/teams.ts', 'renderer/carLarge.ts'].map(at));
    const jobs = [...S.PORTRAIT_YEARS.flatMap(year => S.seasonPortraitJobs(year)).map(j => ({ id: j.id, year: j.year, livery: j.livery })), ...Object.values(T.TEAMS).map(t => ({ id: t.id, year: null, livery: L.carLivery(t) }))];
    window.hazlo = async i => { const car = jobs[i], key = 'grande-' + i; await P.buildCarPortraits([{ ...car, number: 0, key }], base, { format: 'image/webp', quality: G.LARGE_QUALITY, premade: false, width: G.LARGE_WIDTH }); return P.carPortrait(car.id, key) ?? ''; };
    return JSON.stringify(jobs.map(car => ({ name: car.id + '-' + (car.year ?? 'libre'), year: car.year ?? 'libre', huella: G.largeCarFingerprint(car) })));
  })()`));
  const made = [], started = Date.now();
  for (let i = 0; i < jobs.length; i++) {
    const data = await evaluate(`window.hazlo(${i})`);
    if (!data.startsWith('data:image/webp')) throw new Error(`Sin imagen: ${jobs[i].name}`);
    made.push({ ...jobs[i], file: Buffer.from(data.slice(data.indexOf(',') + 1), 'base64') });
  }
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const coches = {};
  for (const car of made.sort((a, b) => a.name.localeCompare(b.name))) {
    const archivo = `${car.year}-${car.huella}.webp`;
    writeFileSync(join(OUT, archivo), car.file);
    coches[car.name] = { archivo, huella: car.huella, bytes: car.file.length };
  }
  writeFileSync('src/data/carLarge.json', `${JSON.stringify({ nota: 'AV7: coches en grande hechos por scripts/build-large-cars.mjs (npm run retratos:grandes). No se edita a mano.', coches }, null, 2)}\n`);
  console.log(`Coches en grande: ${made.length}, ${Math.round(made.reduce((n, car) => n + car.file.length, 0) / 1024)} KB, ${Math.round((Date.now() - started) / made.length)} ms cada uno.`);
} finally {
  socket.close();
  chrome.kill();
  await server.close();
  await sleep(500);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome aún lo suelta */ }
}
process.exit(0);
