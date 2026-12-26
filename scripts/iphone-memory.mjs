// [26/12/2026] Cuenta la memoria que un iPhone apuntaría al juego, del menú al podio, y avisa si se acerca al límite.
// iOS cierra una página web que pase de unos 2.048 MB, tenga el móvil la memoria que tenga, y ahí entran también los
// dibujos de la tarjeta gráfica y los lienzos. En el ordenador no hay ese límite: por eso no se ve sin contarlo.
// Uso: `npm run iphone:memoria` (compila una copia con carreras de 3 vueltas y la juega entera; unos 3 minutos).
//   `npm run iphone:memoria -- vegas` otro circuito · `-- --dist carpeta` una copia ya compilada · `-- --fotos carpeta`
// Es una cuenta, no una medida del móvil: la memoria propia del navegador no está. La confirma un iPhone de verdad.
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, preview } from 'vite';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
/** Límite del aviso (MB): deja sitio a lo que gasta el navegador antes de los 2.048 de iOS. */
const LIMIT = 1500, PORT = 5391, MB = 1048576;
const args = process.argv.slice(2), option = name => { const i = args.indexOf(name); return i < 0 ? null : args.splice(i, 2)[1]; };
const dist = option('--dist'), photos = option('--fotos'), circuit = args[0] ?? 'monaco';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Lo que corre en la página antes que el juego: apunta cada textura, malla y lienzo que se crea y se suelta. */
const counter = () => {
  // Bytes por píxel de los formatos que no son de 4.
  const BPP = { 33321: 1, 33323: 2, 34842: 8, 34836: 16, 33189: 2, 36013: 8, 6403: 1, 33325: 2, 33328: 8, 34843: 8, 34837: 16, 36756: 1 }, bpp = f => BPP[f] ?? 4;
  const contexts = [], canvases = [];
  const watch = (gl, canvas) => {
    const c = { gl, canvas: new WeakRef(canvas), textures: new Map(), buffers: new Map(), targets: new Map(), samples: gl.getContextAttributes()?.antialias ? 4 : 1 }; contexts.push(c);
    const after = (name, note) => { const own = gl[name]; if (own) gl[name] = (...a) => { const r = own.apply(gl, a); try { note(a); } catch { /* solo es la cuenta */ } return r; }; };
    let unit = 0, target = null; const bound = {}, buffer = {}, now = t => bound[`${unit}:${t >= 34069 && t <= 34074 ? 34067 : t}`];
    const put = (t, level, bytes) => { if (!t) return; const levels = c.textures.get(t) ?? {}; levels[level] = bytes; c.textures.set(t, levels); };
    const size = a => (a.length > 6 ? [a[3], a[4]] : [a.at(-1)?.naturalWidth || a.at(-1)?.width || 0, a.at(-1)?.naturalHeight || a.at(-1)?.height || 0]);
    after('activeTexture', a => { unit = a[0]; }); after('bindTexture', a => { bound[`${unit}:${a[0]}`] = a[1]; });
    after('texImage2D', a => { const [w, h] = size(a); put(now(a[0]), `${a[0]}/${a[1]}`, w * h * bpp(a[2])); });
    after('texStorage2D', a => { let bytes = 0, w = a[3], h = a[4]; for (let i = 0; i < a[1]; i++) { bytes += w * h * bpp(a[2]); w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); } put(now(a[0]), 'todo', bytes * (a[0] === 34067 ? 6 : 1)); });
    after('texImage3D', a => put(now(a[0]), a[1], a[3] * a[4] * a[5] * bpp(a[2])));
    after('texStorage3D', a => put(now(a[0]), 'todo', a[3] * a[4] * a[5] * bpp(a[2]) * 1.33));
    after('compressedTexImage2D', a => put(now(a[0]), `${a[0]}/${a[1]}`, a[6]?.byteLength ?? 0));
    after('generateMipmap', a => { const levels = c.textures.get(now(a[0])); if (levels && !levels.todo && !levels.menores) levels.menores = Object.values(levels).reduce((s, b) => s + b, 0) / 3; });
    after('deleteTexture', a => c.textures.delete(a[0]));
    after('bindBuffer', a => { buffer[a[0]] = a[1]; }); after('bindVertexArray', () => { buffer[34963] = null; });
    after('bufferData', a => { if (buffer[a[0]]) c.buffers.set(buffer[a[0]], typeof a[1] === 'number' ? a[1] : a[4] ? a[4] * a[1].BYTES_PER_ELEMENT : a[1]?.byteLength ?? 0); });
    after('deleteBuffer', a => c.buffers.delete(a[0]));
    after('bindRenderbuffer', a => { target = a[1]; }); after('deleteRenderbuffer', a => c.targets.delete(a[0]));
    after('renderbufferStorage', a => { if (target) c.targets.set(target, a[2] * a[3] * bpp(a[1])); });
    after('renderbufferStorageMultisample', a => { if (target) c.targets.set(target, a[1] * a[3] * a[4] * bpp(a[2])); });
  };
  for (const Kind of [HTMLCanvasElement, window.OffscreenCanvas].filter(Boolean)) {
    const own = Kind.prototype.getContext, seen = new WeakSet();
    Kind.prototype.getContext = function (type, ...rest) {
      const r = own.call(this, type, ...rest); if (!r || seen.has(this)) return r; seen.add(this);
      if (/webgl/.test(type)) watch(r, this); else canvases.push(new WeakRef(this)); return r;
    };
  }
  const sum = (list, f) => list.reduce((s, x) => s + f(x), 0), frame = c => { const v = c.canvas.deref(); return v ? v.width * v.height * 4 * (2 + c.samples * 2) : 0; };
  window.iphoneCount = () => {
    const live = contexts.filter(c => !c.gl.isContextLost());
    return {
      texturas: sum(live, c => sum([...c.textures.values()], l => sum(Object.values(l), b => b))),
      // Safari guarda además una copia de cada malla.
      mallas: 2 * sum(live, c => sum([...c.buffers.values()], b => b)),
      auxiliares: sum(live, c => sum([...c.targets.values()], b => b) + frame(c)),
      lienzos: sum(canvases.map(w => w.deref()).filter(Boolean), c => c.width * c.height * 4),
      imagenes: sum([...document.images].filter(i => !/\.svg/.test(i.src)), i => i.naturalWidth * i.naturalHeight * 4),
    };
  };
};

const temp = mkdtempSync(join(tmpdir(), 'f1sim-iphone-')), out = dist ?? join(temp, 'dist');
if (!dist) {
  console.log('Compilando una copia con carreras de 3 vueltas…');
  await build({ logLevel: 'error', build: { outDir: out, emptyOutDir: true }, plugins: [{ name: 'carrera-corta', enforce: 'pre', transform: (code, id) => (/src[\\/]data[\\/]circuits\.ts$/.test(id) ? code.replace(/totalLaps: \d+/g, 'totalLaps: 3') : undefined) }] });
}
const server = await preview({ logLevel: 'error', build: { outDir: out }, preview: { port: PORT, host: '127.0.0.1', strictPort: true } });
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT + 4000}`, `--user-data-dir=${join(temp, 'perfil')}`, '--no-first-run', '--mute-audio', '--disable-renderer-backgrounding', 'about:blank'], { stdio: 'ignore' });
let failed = true;
try {
  let page; for (let i = 0; i < 50 && !page; i++) { await sleep(200); try { page = (await (await fetch(`http://127.0.0.1:${PORT + 4000}/json`)).json()).find(p => p.type === 'page'); } catch { /* arrancando */ } }
  const socket = new WebSocket(page.webSocketDebuggerUrl), waiting = new Map(), errors = []; let seq = 0; await new Promise(r => socket.addEventListener('open', r));
  socket.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); waiting.get(m.id)?.(m.result ?? m.error); waiting.delete(m.id); });
  const send = (method, params = {}) => new Promise(r => { waiting.set(++seq, r); socket.send(JSON.stringify({ id: seq, method, params })); });
  const js = async code => (await send('Runtime.evaluate', { expression: `(() => { ${code} })()`, returnByValue: true }))?.result?.value;
  // Un iPhone 17 Pro en vertical.
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 402, height: 700, deviceScaleFactor: 3, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 }); await send('Emulation.setHardwareConcurrencyOverride', { hardwareConcurrency: 6 });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${counter})(); localStorage.setItem('f1sim.primeraConfiguracion', '1');` });
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/F1Sim/` });

  let step = 'menú', going = true; const rows = [];
  const counting = (async () => { while (going) { const [heap, c] = await Promise.all([send('Runtime.getHeapUsage'), js('return window.iphoneCount?.()')]); if (heap?.usedSize && c) { const parts = { código: heap.usedSize, datos: heap.backingStorageSize ?? 0, ...c }; rows.push({ step, parts, total: Object.values(parts).reduce((s, b) => s + b, 0) }); } await sleep(150); } })();
  const press = text => js(`const b = [...document.querySelectorAll('button, [role=tab], a')].find(x => x.getClientRects().length && !x.disabled && (x.textContent + ' ' + (x.getAttribute('aria-label') ?? '')).toLowerCase().includes(${JSON.stringify(text.toLowerCase())})); b?.click(); return Boolean(b);`);
  const click = async (text, wait = 700) => { step = text; for (let i = 0; i < 60; i++) { if (await press(text)) { await sleep(wait); return; } await sleep(300); } throw new Error(`No aparece «${text}»`); };
  const until = async (cond, max) => { for (const t = Date.now(); Date.now() - t < max; await sleep(250)) if (await js(`return Boolean(${cond})`)) return true; return false; };

  await click('Jugar', 1200); await click('Carrera libre'); await click('Elegir circuito', 900); await click('Totocedes', 400); await click('Siguiente'); await click(circuit, 400); await click('Siguiente'); await click('Entrar a pista', 7000);
  step = 'parrilla'; await js(`document.querySelector('[data-plan-go]')?.click()`); await sleep(20000);
  for (let i = 0; i < 60 && !(await js(`return Boolean(document.querySelector('[data-radio-go]'))`)); i++) { await press('Saltar'); await sleep(300); }
  await js(`document.querySelector('[data-radio-go]')?.click()`); step = 'carrera';
  // A la velocidad más alta que haya, hasta que sale el ganador.
  const fast = setInterval(() => js(`const b = [...document.querySelectorAll('button')].filter(x => /^×\\d$/.test(x.textContent.trim())).at(-1); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); document.querySelector('[data-formation-go]:not(:disabled)')?.click();`), 400);
  const won = await until(`document.querySelector('[data-cortinilla]')`, 240000); clearInterval(fast); if (!won) throw new Error('La carrera no ha llegado al final');
  step = 'podio'; await sleep(15000); const podium = await js(`return /Confirmar resultado/i.test(document.body.innerText)`);
  if (photos) { mkdirSync(photos, { recursive: true }); const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 }); writeFileSync(join(photos, `iphone-${circuit}.jpg`), Buffer.from(shot.data, 'base64')); }
  going = false; await counting; socket.close();

  const n = b => String(Math.round(b / MB)).padStart(6), names = Object.keys(rows[0].parts); console.log(`${'MB en cada paso'.padEnd(18)} total ${names.map(k => k.slice(0, 10).padStart(11)).join('')}`);
  for (const s of new Set(rows.map(r => r.step))) { const top = rows.filter(r => r.step === s).sort((a, b) => b.total - a.total)[0]; console.log(s.padEnd(18), n(top.total), names.map(k => n(top.parts[k]).padStart(11)).join('')); }
  const peak = Math.round(Math.max(...rows.map(r => r.total)) / MB); failed = peak > LIMIT || !podium || errors.length > 0;
  console.log(`\n${circuit}: ${peak} MB en el peor momento (aviso a partir de ${LIMIT}; iOS cierra la página hacia 2.048) → ${peak > LIMIT ? 'DEMASIADO: el iPhone la puede cerrar' : 'cabe'}${podium ? '' : ' · NO HA SALIDO EL PODIO'}${errors.length ? `\nErrores: ${errors.slice(0, 3).join(' · ').slice(0, 600)}` : ''}`);
} catch (error) { console.error(String(error)); } finally {
  chrome.kill(); await server.close(); await sleep(500); try { rmSync(temp, { recursive: true, force: true }); } catch { /* Chrome aún lo suelta */ }
}
process.exit(failed ? 1 : 0);
