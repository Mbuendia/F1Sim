// Mónaco sin ciudad y plan de carrera roto (capturas del usuario, 27/12/2026). Contrato propuesto el 27/12/2026, pendiente del visto bueno del usuario:
//  1. Si falta un archivo del decorado, el servidor contesta con la portada del juego: eso no vale como ciudad ni se guarda; se vuelve a pedir.
//  1b. La copia para jugar sin red tampoco guarda la portada en lugar de un archivo y, si ya la tenía guardada, no la usa: pide el archivo.
//  2. Cada archivo del decorado se pide hasta tres veces antes de darlo por perdido, y la carrera siguiente lo intenta de nuevo.
//  3. Si al final no llega, la carrera sigue y un aviso lo dice.
//  4. Con una sola vuelta, el plan de carrera sale sin paradas; con dos o más, igual que siempre.
//  5. La pantalla del plan, con una vuelta, dice «1 vuelta» y no enseña ninguna «vuelta 0».
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const text = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms)), noop = () => {};

/** Un navegador de mentira: apunta lo que se pide y contesta lo que diga la prueba. Las imágenes fallan siempre. */
async function withNet(answer, body) {
  const asked = {}, before = { fetch: globalThis.fetch, document: globalThis.document, createImageBitmap: globalThis.createImageBitmap }, note = url => { const k = String(url).split('/').pop(); return asked[k] = (asked[k] ?? 0) + 1; };
  globalThis.fetch = async url => answer(String(url), note(url));
  globalThis.createImageBitmap = async () => { throw new Error('no es una imagen'); };
  globalThis.document = { createElementNS: () => { const on = {}; return { addEventListener: (k, f) => { on[k] = f; }, removeEventListener: noop, set src(url) { note(url); queueMicrotask(() => on.error?.(new Error('no llega'))); } }; }, createElement: () => ({ getContext: () => null }) };
  try { return await body(asked); } finally { for (const [k, v] of Object.entries(before)) if (v === undefined) delete globalThis[k]; else globalThis[k] = v; }
}
const page = () => new Response('<!doctype html><title>F-Uno</title>', { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);

  await test('1 y 2: el decorado que no llega', async () => {
    const W = await load('/src/scene3d/world/data.ts'), mark = JSON.stringify({ edificios: [], costa: [], arboles: [], calles: [], verde: [], prueba: 'llegó' });
    const got = await withNet((url, times) => (/spa\.json/.test(url) && times > 1 ? new Response(mark, { headers: { 'content-type': 'application/json' } }) : page()), async asked => {
      await W.loadWorld('spa', '/', 'bajo', [0, 0]).catch(noop); await wait(60);
      let data = null; try { data = W.worldData('spa'); } catch { /* se guardó la portada */ }
      return { asked: asked['spa.json'], data: data?.prueba ?? 'la portada del juego' };
    });
    assert(got.data === 'llegó' && got.asked === 2, 'Mundo 1: la portada no vale como ciudad: se vuelve a pedir y se queda la buena', JSON.stringify(got));
    const lost = await withNet(page, async asked => {
      const first = await W.loadWorld('monza', '/', 'bajo', [0, 0]).then(() => 'cargado', () => 'perdido'); await wait(60); const once = { ...asked };
      await W.loadWorld('monza', '/', 'bajo', [0, 0]).catch(noop); await wait(60);
      return { first, once, twice: asked['monza.json'] };
    });
    const files = ['monza.json', 'fachadas-a.webp', 'fachadas-b.webp', 'fachadas-c.webp', 'plantas.webp', 'personas.webp'];
    assert(lost.first === 'perdido' && files.every(f => lost.once[f] === 3) && lost.twice === 6, 'Mundo 2: tres intentos por archivo, y en la carrera siguiente otros tres', JSON.stringify(lost));
  });

  await test('1b: la copia sin red', async () => {
    const { createOfflineWorker } = await load('/src/offline/swCore.ts'), origin = 'https://juego.test', url = `${origin}/world/monaco.json`, stores = new Map();
    const key = r => (typeof r === 'string' ? r : r.url), store = () => { const m = new Map(); return { match: async r => m.get(key(r))?.clone(), put: async (r, res) => { m.set(key(r), res); }, delete: async r => m.delete(key(r)), keys: async () => [...m.keys()].map(u => ({ url: u })) }; };
    const caches = { open: async n => { if (!stores.has(n)) stores.set(n, store()); return stores.get(n); }, keys: async () => [...stores.keys()], delete: async n => stores.delete(n) };
    let there = false, asked = 0;
    const worker = createOfflineWorker({ manifest: { version: 'v1', base: '/', core: [], ai: [], lazy: ['/world/monaco.json'] }, caches, origin, fetch: async () => { asked++; return there ? new Response('{"ciudad":1}', { headers: { 'content-type': 'application/json' } }) : page(); } });
    const get = async () => (await worker.respond(new Request(url))).text();
    await get(); there = true; const second = await get(), third = await get(), count = asked;
    assert(second === '{"ciudad":1}' && third === second && count === 2, 'Mundo 1b: la portada no se guarda en lugar de la ciudad; la ciudad buena, sí', JSON.stringify({ second: second.slice(0, 24), veces: count }));
    for (const s of stores.values()) if (await s.match(url)) await s.put(url, page());
    const healed = await get(); assert(healed === '{"ciudad":1}', 'Mundo 1b: quien ya tuviera guardada la portada recibe la ciudad sin hacer nada', healed.slice(0, 24));
  });

  await test('3: el aviso', () => {
    const canvas = src('src/components/RaceCanvas.tsx'), scene = src('src/scene3d/RaceScene3D.ts'), notice = canvas.match(/<div[^>]*data-world-notice[^>]*>[\s\S]*?<\/div>/)?.[0] ?? '';
    assert(/role="status"/.test(notice) && /El decorado de este circuito no ha llegado/.test(notice) && /worldMissing/.test(canvas) && /catch \(error\) \{[^}]*worldMissing = true/.test(scene), 'Mundo 3: si el decorado no llega, la carrera sigue y lo dice', notice ? 'aviso' : 'sin aviso');
  });

  await test('4 y 5: el plan de una vuelta', async () => {
    const P = await load('/src/utils/racePlan.ts'), S = await load('/src/components/RacePlanScreen.tsx');
    const one = ['soft', 'medium', 'hard', 'intermediate', 'wet'].map(c => P.defaultPlan(c, 1)), counts = [0, 1, 2, 3, 4, 5].map(n => P.withStopCount(one[1], n, 1).stops.length);
    assert(one.every(p => p.stops.length === 0) && counts.every(n => n === 0), 'Plan 4: con una vuelta no hay paradas, se pidan las que se pidan', `por defecto ${JSON.stringify(one[1].stops)}; pidiendo de 0 a 5: ${counts}`);
    const rest = [2, 3, 5, 11, 15, 44, 66, 78].map(n => [n, P.defaultPlan('medium', n).stops.map(s => s.lap)]), same = JSON.stringify(rest) === '[[2,[1]],[3,[1]],[5,[2]],[11,[5]],[15,[7]],[44,[20]],[66,[30]],[78,[35]]]';
    assert(same, 'Plan 4: con dos vueltas o más, la parada sale donde siempre', JSON.stringify(rest));
    const screen = (laps, compound, role) => renderToStaticMarkup(createElement(S.RacePlanScreen, { cars: [{ id: 1, code: 'HUL', number: 27, color: '#52e252', compound, grid: 14 }], totalLaps: laps, role, onConfirm: noop, circuitId: 'monaco' }));
    const views = [['medium', 'solo'], ['intermediate', 'solo'], ['medium', 'invitado']].map(([c, r]) => screen(1, c, r)), bad = views.flatMap(v => [...(text(v).match(/\bV0\b|\d–0\b|NaN|Infinity/g) ?? []), ...(v.match(/\b1 vueltas|vuelta 0\b|vueltas \d+ a 0\b/g) ?? [])]);
    assert(bad.length === 0 && views.every(v => /\b1 vuelta\b/.test(text(v))), 'Plan 5: la pantalla dice «1 vuelta» y no enseña ninguna vuelta 0', [...new Set(bad)].join(' | ') || 'ok');
    assert(views.every(v => /<input[^>]*data-plan-stops[^>]*>/.test(v) && /disabled/.test(v.match(/<input[^>]*data-plan-stops[^>]*>/)[0])) && !/disabled/.test(screen(66, 'medium', 'solo').match(/<input[^>]*data-plan-stops[^>]*>/)[0]) && /66 vueltas/.test(text(screen(66, 'medium', 'solo'))), 'Plan 5: con una vuelta el deslizador de paradas queda apagado; en una carrera normal, como siempre');
  });
}
