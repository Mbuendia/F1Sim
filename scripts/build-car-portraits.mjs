// [PW2, 10/12/2026] Retratos de serie que van dentro del juego y silueta de la pantalla de carga.
// - Retratos: los 40 coches de serie (10 equipos, de 2023 a 2026) con el mismo 3D del juego (carPortraits3d.ts), en
//   Chrome sin ventana. Salen public/retratos/<año>-<huella>.webp y su índice, src/data/carPortraits.json.
// - Silueta: recorta y aligera la captura lateral del coche de carbono de las maquetas (docs/design/pw-maquetas/coche/).
//   Salen public/carga/silueta-lineas.webp (los contornos) y public/carga/silueta-relleno.webp (el coche).
// Uso: `npm run retratos` (arranca su propio servidor de Vite). Hay que repetirlo si cambia una livery, un dorsal o el
// coche de un año: el test PW2.1 (preloads-pw2) avisa. Sin dependencias nuevas: Chrome por el protocolo DevTools.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9353;
const QUALITY = Number(process.env.CALIDAD ?? 0.82);
// La captura del coche mide 2400 × 540 y el coche ocupa x 45-2354, y 34-475: se recorta con un margen pequeño.
const SILHOUETTE = { width: 1200, crop: [35, 24, 2330, 462], lineas: 'docs/design/pw-maquetas/coche/lineas.png', relleno: 'docs/design/pw-maquetas/coche/carbono.webp' };
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const dataUrl = (file, type) => `data:${type};base64,${readFileSync(file).toString('base64')}`;

// Servidor de Vite sin HTML (el juego no arranca) ni descubrimiento de dependencias: three se sirve tal cual.
const server = await createServer({ logLevel: 'error', appType: 'custom', server: { port: 5199, host: '127.0.0.1', hmr: false }, optimizeDeps: { noDiscovery: true, include: [] } });
await server.listen();
const origin = `http://127.0.0.1:${server.httpServer.address().port}`;
const base = server.config.base;

const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), 'f1retratos-'))}`,
  '--enable-unsafe-swiftshader', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const stop = async () => { chrome.kill(); await server.close(); };
let target = null;
for (let i = 0; i < 40 && !target; i++) {
  await sleep(250);
  try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(page => page.type === 'page'); } catch { /* aún arrancando */ }
}
if (!target) { await stop(); throw new Error('Chrome no arrancó'); }
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(resolve => socket.addEventListener('open', resolve));
let seq = 0;
const waiting = new Map();
socket.addEventListener('message', event => { const message = JSON.parse(event.data); if (message.id && waiting.has(message.id)) { waiting.get(message.id)(message); waiting.delete(message.id); } });
const send = (method, params = {}) => new Promise(resolve => { const id = ++seq; waiting.set(id, message => resolve(message.result ?? message.error)); socket.send(JSON.stringify({ id, method, params })); });

try {
  await send('Page.enable'); await send('Runtime.enable');
  // Cualquier documento del servidor sirve para importar los módulos del juego: el icono, sin arrancar el juego.
  await send('Page.navigate', { url: `${origin}${base}icons/icon-192.png` });
  await sleep(800);
  const expression = `(async () => {
    const base = ${JSON.stringify(base)};
    const [{ buildCarPortraits, carPortrait }, { PORTRAIT_YEARS, seasonPortraitJobs }, { portraitFingerprint }] = await Promise.all([
      import(base + 'src/renderer/carPortraits3d.ts'), import(base + 'src/data/seasonPortraits.ts'), import(base + 'src/renderer/carPortraitFiles.ts')]);
    const portraits = [];
    for (const year of PORTRAIT_YEARS) {
      const jobs = seasonPortraitJobs(year).map(job => ({ ...job, key: 'hecho-' + job.key }));
      await buildCarPortraits(jobs, base, { format: 'image/webp', quality: ${QUALITY}, premade: false });
      for (const job of jobs) portraits.push({ id: job.id, year, huella: portraitFingerprint(job), data: carPortrait(job.id, job.key) ?? '' });
    }
    const [sx, sy, sw, sh] = ${JSON.stringify(SILHOUETTE.crop)}, width = ${SILHOUETTE.width}, height = Math.round(width * sh / sw);
    const crop = async (src, quality) => {
      const image = new Image(); image.src = src; await image.decode();
      const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
      const context = canvas.getContext('2d'); context.imageSmoothingQuality = 'high';
      context.drawImage(image, sx, sy, sw, sh, 0, 0, width, height);
      return canvas.toDataURL('image/webp', quality);
    };
    const lineas = await crop(${JSON.stringify(dataUrl(SILHOUETTE.lineas, 'image/png'))}, 0.9);
    const relleno = await crop(${JSON.stringify(dataUrl(SILHOUETTE.relleno, 'image/webp'))}, 0.72);
    return JSON.stringify({ portraits, silhouette: { lineas, relleno, width, height } });
  })()`;
  const reply = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (reply?.exceptionDetails || !reply?.result?.value) throw new Error(`En Chrome: ${JSON.stringify(reply?.exceptionDetails?.exception?.description ?? reply).slice(0, 600)}`);
  const { portraits, silhouette } = JSON.parse(reply.result.value);
  const bytesOf = data => Buffer.from(data.slice(data.indexOf(',') + 1), 'base64');
  const bad = portraits.filter(p => !p.data.startsWith('data:image/webp'));
  if (portraits.length !== 40 || bad.length) throw new Error(`Retratos incompletos: ${portraits.length}, sin WebP: ${bad.map(p => `${p.id}-${p.year}`).join(', ')}`);

  rmSync('public/retratos', { recursive: true, force: true });
  mkdirSync('public/retratos', { recursive: true });
  const index = {};
  let total = 0;
  for (const p of [...portraits].sort((a, b) => `${a.id}-${a.year}`.localeCompare(`${b.id}-${b.year}`))) {
    const file = bytesOf(p.data), archivo = `${p.year}-${p.huella}.webp`;
    writeFileSync(join('public/retratos', archivo), file);
    index[`${p.id}-${p.year}`] = { archivo, huella: p.huella, bytes: file.length };
    total += file.length;
  }
  writeFileSync('src/data/carPortraits.json', `${JSON.stringify({ nota: 'PW2: retratos de serie hechos por scripts/build-car-portraits.mjs (npm run retratos). No se edita a mano.', calidad: QUALITY, retratos: index }, null, 2)}\n`);
  mkdirSync('public/carga', { recursive: true });
  const lineas = bytesOf(silhouette.lineas), relleno = bytesOf(silhouette.relleno);
  writeFileSync('public/carga/silueta-lineas.webp', lineas);
  writeFileSync('public/carga/silueta-relleno.webp', relleno);
  console.log(`Retratos: 40, ${Math.round(total / 1024)} KB (calidad ${QUALITY}). Silueta ${silhouette.width} × ${silhouette.height}: líneas ${Math.round(lineas.length / 1024)} KB, relleno ${Math.round(relleno.length / 1024)} KB.`);
} finally {
  socket.close();
  await stop();
}
