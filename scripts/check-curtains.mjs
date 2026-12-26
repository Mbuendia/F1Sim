// [AV7, 25/12/2026] Mide en Chrome lo que solo se ve pintado en las cortinillas: que nada se corta ni se pisa, la letra
// más pequeña, el contraste, el tamaño de «Saltar» y los destellos. Con los circuitos, los equipos y los nombres del juego.
// Deja docs/design/av7-cortinillas/juego/medidas.json con la huella de lo que ha medido (la comprueba el test AV7.5).
// Uso: `npm run cortinillas:medir` (arranca su propio servidor; menos de un minuto). `--fotos` guarda además capturas.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = 'docs/design/av7-cortinillas/juego', PORT = 9359, PHOTOS = process.argv.includes('--fotos');
const SCREENS = [{ w: 1440, h: 900 }, { w: 1024, h: 768 }, { w: 390, h: 844 }, { w: 360, h: 640 }, { w: 844, h: 390 }];
const SOURCES = ['src/components/CurtainScreen.tsx', 'src/components/CurtainScreen.module.css', 'src/simulation/Curtains.ts'];
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Lo que corre en la página: monta cada cortinilla con datos del juego, la para en un segundo y mide sus textos. */
const PAGE = `
import '/src/index.css';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import CurtainScreen from '/src/components/CurtainScreen.tsx';
import { championCurtain, gpCurtain, winnerCurtain } from '/src/simulation/Curtains.ts';
import { OFFICIAL_CIRCUITS } from '/src/data/circuits.ts';
import { DRIVERS } from '/src/data/drivers.ts';
import { TEAMS } from '/src/data/teams.ts';
import { teamAccent } from '/src/data/teamAccents.ts';
import { teamFormFor } from '/src/data/seasons.ts';
import { buildTrackFromSvg } from '/src/utils/svgTrackParser.ts';

const form = teamFormFor(2026), circuits = Object.values(OFFICIAL_CIRCUITS), teams = Object.keys(TEAMS);
const team = id => ({ id, name: form[id].name, color: teamAccent(id) });
const drivers = Object.values(DRIVERS), longest = [...drivers].sort((a, b) => b.lastName.length - a.lastName.length).slice(0, 5);
const ofTeam = id => drivers.filter(d => d.teamId === id).slice(0, 2);
const row = (d, position, points, extra = {}) => ({ driverCode: d.code, driverName: d.firstName + ' ' + d.lastName, teamId: d.teamId, teamName: form[d.teamId].name, position, points, laps: 50, timeSec: 5000 + position * 12.345, ...extra });
/** Un campeonato en el que el piloto remonta: pierde las tres primeras y gana las demás. */
const title = (d, rounds) => ({ version: 1, races: rounds.map((c, i) => { const others = drivers.filter(x => x !== d && x.teamId !== d.teamId).slice(0, 6), order = i < 3 ? [...others, d] : [d, ...others]; return { id: String(i), circuitId: c.id, format: 'gp', rows: order.map((x, k) => row(x, k + 1, [25, 18, 15, 12, 10, 8, 6][k])) }; }) });
const cards = [];
for (const [i, circuit] of circuits.entries()) for (const id of [teams[i % 10], 'aston' + 'martin', 'sauber']) cards.push({ at: [4.4], group: 'gp', team: id, circuit: circuit.id, card: gpCurtain({ circuit, points: buildTrackFromSvg(circuit).points, round: i % 5 ? 24 : null, rounds: 24, championship: i % 5 ? title(drivers[i % 20], circuits.slice(0, 5)) : null, own: ofTeam(id).map((d, k) => ({ ...d, team: team(id), start: i % 7 === 3 && k ? null : 19 + k })) }) });
const win = (d, circuit, extra) => ({ at: [4], group: 'ganador', team: d.teamId, card: winnerCurtain({ circuit, winner: { ...d, team: team(d.teamId), start: 20 }, result: { rows: [row(d, 1, 25), row(longest.find(x => x !== d), 2, 18)] }, championship: { version: 1, races: [] }, own: true, car: { id: d.teamId, year: 2026, livery: form[d.teamId].livery }, ...extra }) });
teams.forEach((id, i) => ofTeam(id).forEach((d, k) => cards.push(win(d, circuits[(i * 2 + k) % circuits.length]))));
const wide = [...circuits].sort((a, b) => b.officialGpName.length - a.officialGpName.length);
longest.forEach((d, i) => cards.push(win(d, wide[i % 3], { winner: { ...d, team: team(d.teamId), start: null }, result: { rows: [row(d, 1, 25), row(longest[(i + 1) % 5], 2, 18, { laps: 38 })] } })));
const far = [...circuits].sort((a, b) => b.location.split(',')[0].length - a.location.split(',')[0].length);
for (const d of [...teams.map(id => ofTeam(id)[0]), ...longest]) cards.push({ at: [2.9, 7.3], group: 'campeon', team: d.teamId, card: championCurtain({ year: 2026, championship: title(d, [far[0], ...circuits.slice(0, 21), far[1]]), driver: code => drivers.find(x => x.code === code), team, place: id => OFFICIAL_CIRCUITS[id].location, playerTeam: d.teamId, car: id => ({ id, year: 2026, livery: form[id].livery }) }) });

const root = createRoot(document.getElementById('root'));
let mounted = 0;
const SECONDS = { gp: 5, ganador: 4.6, campeon: 8 };
/** leaving: desde aquí pasa la cuchilla de salida, y sus animaciones cuentan desde ese momento. */
window.pinta = (i, still = false, leaving = false) => { flushSync(() => root.render(createElement('div', { key: ++mounted, style: { position: 'fixed', inset: 0 } }, createElement(CurtainScreen, { card: cards[i].card, still, leaving, onSkip() {} })))); const host = document.querySelector('[data-cortinilla]'); window.anims = host.getAnimations({ subtree: true }); window.anims.forEach(a => a.pause()); return host; };
window.en = (t, from = 0) => { window.anims.forEach(a => { a.currentTime = (a.animationName?.includes('fuera') && a.effect.target.className.includes('gone') || a.effect.target.dataset.hoja === 'out' ? t - from : t) * 1000; }); };
window.cierra = group => SECONDS[group] + 0.04 - 0.8;
window.cuantas = () => cards.map((c, i) => ({ i, group: c.group, team: c.team, at: c.at }));
const rgb = text => { const n = (text.match(/-?[\\d.]+(e-?\\d+)?/g) ?? []).map(Number); return text.startsWith('color(') ? [n[0] * 255, n[1] * 255, n[2] * 255, n[3] ?? 1] : [n[0], n[1], n[2], n[3] ?? 1]; };
const lum = c => { const [r, g, b] = c.slice(0, 3).map(v => v / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** El fondo de un texto; lo transparente, sobre blanco (el peor caso para un texto blanco). */
const under = el => { for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c[3] > 0) return c[3] < 1 ? c.slice(0, 3).map(v => v * c[3] + 255 * (1 - c[3])) : c; } return [0, 0, 0]; };
const visible = (el, host) => { for (let e = el; e && e !== host.parentElement; e = e.parentElement) { const s = getComputedStyle(e); if (Number(s.opacity) < 0.01 || s.display === 'none') return false; } return true; };
window.mide = still => {
  const host = document.querySelector('[data-cortinilla]'), box = host.getBoundingClientRect(), walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT), found = [], bad = [];
  let font = 99, ratio = 99, count = 0;
  while (walker.nextNode()) {
    const node = walker.currentNode, el = node.parentElement, text = node.data.trim();
    if (!text || el.closest('[aria-hidden="true"], svg')) continue;
    // Lo que aún no ha entrado (la franja de constructores, por debajo) no se mira hasta que está.
    if (el.getBoundingClientRect().top >= box.bottom - 1) continue;
    if (!visible(el, host)) continue;
    count++;
    const range = document.createRange(); range.selectNodeContents(node); const r = range.getBoundingClientRect(), own = el.getBoundingClientRect(), style = getComputedStyle(el), size = parseFloat(style.fontSize);
    font = Math.min(font, size);
    const a = lum(rgb(style.color)), b = lum(under(el)), k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); if (k < ratio) ratio = k;
    if (r.left < box.left + 4 || r.right > box.right - 4 || own.top < box.top - 1 || own.bottom > box.bottom + 1) bad.push('fuera: ' + text);
    for (let e = el; e && e !== host; e = e.parentElement) if (getComputedStyle(e).overflowX === 'hidden') { const c = e.getBoundingClientRect(); if (r.left < c.left - 1 || r.right > c.right + 1) bad.push('cortado: ' + text); }
    // La letra ocupa del texto lo que mide su mayúscula: 0,72 de su tamaño, centrada en su línea.
    const mid = (r.top + r.bottom) / 2, lines = Math.max(1, Math.round(r.height / (size * 1.2))), half = lines > 1 ? r.height / 2 : size * 0.36;
    found.push({ text, block: el.closest('p, li, [class*=legend]'), button: el.tagName === 'BUTTON', l: r.left, r: r.right, t: mid - half, b: mid + half });
  }
  for (let i = 0; i < found.length; i++) for (let j = i + 1; j < found.length; j++) { const p = found[i], q = found[j]; if (!p.button && !q.button && !(p.block && p.block === q.block) && p.l < q.r - 1 && q.l < p.r - 1 && p.t < q.b - 1 && q.t < p.b - 1) bad.push('se pisan: ' + p.text + ' / ' + q.text); }
  const skip = host.querySelector('button').getBoundingClientRect(), over = r => r.width > 0 && r.right > skip.left && r.left < skip.right && r.top < skip.bottom && r.bottom > skip.top;
  // «Saltar» tampoco pisa el dibujo del circuito ni el casco.
  if ([...host.querySelectorAll('[class*=drawn], [class*=helmet] svg')].some(e => visible(e, host) && over(e.getBoundingClientRect()))) bad.push('«Saltar» pisa el dibujo');
  const images = [...host.querySelectorAll('img')];
  return { count, font, ratio, bad, skip: Math.min(skip.width, skip.height), covered: found.some(f => !f.button && f.r > skip.left && f.l < skip.right && f.t < skip.bottom && f.b > skip.top), images: images.length, still };
};
window.brillo = async data => { const image = new Image(); image.src = 'data:image/jpeg;base64,' + data; await image.decode(); const c = document.createElement('canvas'); c.width = 6; c.height = 4; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(image, 0, 0, 6, 4); const d = x.getImageData(0, 0, 6, 4).data; return Array.from({ length: 24 }, (_, i) => +lum([d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]).toFixed(3)); };
window.letras = () => { const s = document.createElement('span'); s.style.cssText = 'position:absolute;white-space:nowrap;font:italic 800 100px var(--font-titular);text-transform:uppercase;letter-spacing:-.01em'; document.body.append(s); return Object.fromEntries([..."abcdefghijklmnopqrstuvwxyzáéíóúñçöüã' -."].map(c => { s.textContent = 'n' + c + 'n'; const a = s.getBoundingClientRect().width; s.textContent = 'nn'; return [c, +((a - s.getBoundingClientRect().width) / 100).toFixed(3)]; })); };
window.circuitos = circuits.length; window.equipos = teams.length;
document.fonts.ready.then(async () => { await Promise.all([...document.fonts].map(f => f.load())); window.lista = true; });
`;
const server = await createServer({ logLevel: 'error', appType: 'custom', cacheDir: join(tmpdir(), 'f1sim-vite-cortinillas'), server: { port: 5196, host: '127.0.0.1', hmr: false }, optimizeDeps: { noDiscovery: true, include: ['react', 'react-dom', 'react-dom/client', 'react/jsx-dev-runtime', 'react/jsx-runtime'] },
  plugins: [{ name: 'av7', resolveId: id => (id === 'virtual:av7' ? '\0av7.js' : null), load: id => (id === '\0av7.js' ? PAGE : null),
    configureServer(s) { s.middlewares.use(async (req, res, next) => { if (!req.url.endsWith('/av7.html')) return next(); res.setHeader('content-type', 'text/html'); res.end(await s.transformIndexHtml('/av7.html', '<!doctype html><html lang="es"><meta charset="utf-8"><body><div id="root"></div><script type="module">import "virtual:av7";</script></body></html>')); }); } }] });
await server.listen();
const profile = mkdtempSync(join(tmpdir(), 'f1cortinillas-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--hide-scrollbars', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
let target = null;
for (let i = 0; i < 50 && !target; i++) { await sleep(200); try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find(page => page.type === 'page'); } catch { /* aún arrancando */ } }
if (!target) { chrome.kill(); await server.close(); throw new Error('Chrome no arrancó'); }
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise(resolve => socket.addEventListener('open', resolve));
let seq = 0; const waiting = new Map(), errors = [];
socket.addEventListener('message', event => { const m = JSON.parse(event.data); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description?.slice(0, 300)); waiting.get(m.id)?.(m.result ?? m.error); waiting.delete(m.id); });
const send = (method, params = {}) => new Promise(resolve => { waiting.set(++seq, resolve); socket.send(JSON.stringify({ id: seq, method, params })); });
const run = async expression => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r?.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? JSON.stringify(r)); return r.result?.value; };
const screen = ({ w, h }) => send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
/** Destellos en el peor segundo de una zona: subidas de luz de más del 10 % seguidas de una bajada (WCAG 2.3.1). */
function flashes(series, rate) { let worst = 0; for (let i = 0; i < series.length; i++) { let n = 0, low = series[i], high = series[i], up = false; for (let k = 1; k <= rate && i + k < series.length; k++) { const x = series[i + k]; if (up) { if (x > high) high = x; else if (high - x > 0.1) { up = false; low = x; } } else if (x < low) low = x; else if (x - low > 0.1) { up = true; high = x; n++; } } worst = Math.max(worst, n); } return worst; }

let code = 0;
try {
  await send('Runtime.enable'); await send('Page.enable');
  await send('Page.navigate', { url: `http://127.0.0.1:5196${server.config.base}av7.html` });
  for (let i = 0; i < 150 && !(await run('window.lista === true')); i++) await sleep(200);
  if (errors.length || !(await run('window.lista === true'))) throw new Error(`La página no arranca: ${errors.join(' | ')}`);
  if (process.argv.includes('--letras')) console.log(JSON.stringify(await run('window.letras()')));
  const list = await run('window.cuantas()'), total = { textos: 0, letraMin: 99, contrasteMin: 99, saltarMin: 99 }, bad = [];
  for (const size of SCREENS) {
    await screen(size);
    const all = await run(`(() => { const out = []; for (const c of window.cuantas()) for (const still of [false, true]) { window.pinta(c.i, still); for (const t of still ? [0] : c.at) { window.en(t); out.push({ i: c.i, t, ...window.mide(still) }); } } return out; })()`);
    for (const m of all) {
      total.textos += m.count; total.letraMin = Math.min(total.letraMin, m.font); total.contrasteMin = Math.min(total.contrasteMin, m.ratio); total.saltarMin = Math.min(total.saltarMin, m.skip);
      for (const b of [...m.bad, ...(m.covered ? ['«Saltar» tapa un texto'] : [])]) bad.push(`${size.w}×${size.h} ${list[m.i].group} ${list[m.i].team} a ${m.t} s${m.still ? ' (quieta)' : ''}: ${b}`);
    }
  }
  // Destellos: fotograma a fotograma, con el equipo de color más claro.
  const FPS = 15; let worst = 0;
  await screen({ w: 480, h: 300 });
  for (const [group, seconds] of [['gp', 5], ['ganador', 4.6], ['campeon', 8]]) {
    const one = list.find(c => c.group === group && (group === 'gp' || c.team === 'haas')), series = [];
    const close = await run(`window.pinta(${one.i}); window.cierra('${group}')`); let closing = false;
    for (let f = 0; f <= seconds * FPS; f++) { if (!closing && f / FPS >= close) { closing = true; await run(`window.pinta(${one.i}, false, true); 0`); } await run(`window.en(${f / FPS}, ${close}); 0`); const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 60 }); series.push(await run(`window.brillo(${JSON.stringify(shot.data)})`)); }
    for (let cell = 0; cell < 24; cell++) worst = Math.max(worst, flashes(series.map(s => s[cell]), FPS));
  }
  mkdirSync(OUT, { recursive: true });
  if (PHOTOS) for (const size of [SCREENS[0], SCREENS[2], SCREENS[4]]) { await screen(size); for (const [group, t] of [['gp', 3.7], ['ganador', 3.4], ['campeon', 2.6], ['campeon', 6.6]]) { const one = list.filter(c => c.group === group)[group === 'gp' ? 12 : 0]; await run(`window.pinta(${one.i}); window.en(${t}); Promise.all([...document.images].map(i => i.decode()))`); await sleep(150); const shot = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(tmpdir(), `av7-${group}-${t}-${size.w}.png`), Buffer.from(shot.data, 'base64')); } }
  const hash = createHash('sha256'); for (const f of SOURCES) hash.update(readFileSync(f, 'utf8').replace(/\r\n/g, '\n'));
  const round = n => Math.round(n * 10) / 10;
  const result = { nota: 'AV7: medido en Chrome por scripts/check-curtains.mjs (npm run cortinillas:medir). No se edita a mano.', huella: hash.digest('hex'), pantallas: SCREENS, circuitos: await run('window.circuitos'), equipos: await run('window.equipos'), cortinillas: list.length,
    textos: total.textos, cortados: bad.length, letraMin: round(total.letraMin), contrasteMin: Math.floor(total.contrasteMin * 10) / 10, saltarMin: round(total.saltarMin), destellosPorSegundo: worst };
  writeFileSync(join(OUT, 'medidas.json'), `${JSON.stringify(result, null, 2)}\n`);
  console.log(JSON.stringify({ ...result, nota: undefined, huella: undefined, pantallas: SCREENS.length }), errors.length ? `\nErrores: ${errors.join(' | ')}` : '');
  const kinds = new Map(); for (const b of bad) { const k = b.replace(/ a [\d.]+ s( \(quieta\))?/, ''); kinds.set(k, (kinds.get(k) ?? 0) + 1); }
  [...kinds].slice(0, 40).forEach(([k, n]) => console.log(`${n} × ${k}`)); if (kinds.size > 40) console.log(`… y ${kinds.size - 40} más`);
  if (bad.length) code = 1;
} catch (error) { console.error(error); code = 1; } finally {
  socket.close(); chrome.kill(); await server.close(); await sleep(400);
  try { rmSync(profile, { recursive: true, force: true }); } catch { /* Chrome aún lo suelta */ }
}
process.exit(code);
