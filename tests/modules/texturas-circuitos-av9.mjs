// AV9 — Los puntos 4, 5 y el tono (7) del contrato de texturas-av9.mjs, en los 23 circuitos (aparte, por lo que tardan).
//  4. Cada superficie, la suya. En los 23 circuitos, el asfalto, la hierba, la grava, la arena, el hormigón, los garajes y los cajones usan
//     su textura. El podio también (texturas-av9.mjs). En calidad baja, el suelo se dibuja con el mismo programa que antes.
//  5. Las frenadas. En los 23 circuitos, las marcas están donde el juego calcula que se frena o se acelera, nunca en mitad de una recta.
//     Quedan dentro de la pista, miden de 5 a 55 m de largo y de 15 a 50 cm de ancho, y son las mismas en cada carrera.
//  7. El tono de cada circuito lo sigue poniendo su ficha: de media, la textura no aclara ni oscurece más de un 15 %.
import { existsSync } from 'node:fs';
import * as THREE from 'three';
import { browser, groundPainter } from '../support/texturas.mjs';

const DIR = 'src/scene3d/world', SURFACES = { asfalto: 'asfalto', asfalto2: 'asfalto', hierba: 'hierba', grava: 'grava', arena: 'arena', cemento: 'hormigon' }, SIDE = 256;
const BASE = { asfalto: [0.02, 0.024, 0.036], hierba: [0.05, 0.1, 0.03], grava: [0.55, 0.47, 0.35], arena: [0.42, 0.33, 0.2], cemento: [0.25, 0.25, 0.24] };

export default async function run({ server, assert, test }) {
  const load = p => server.ssrLoadModule(p), exists = existsSync(`${DIR}/roadMarks.ts`), missing = () => assert(false, `AV9: existen las marcas de frenada (${DIR}/roadMarks.ts)`); browser();
  const { finish } = await load('/src/utils/breath.ts'), { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts'), { OFFICIAL_CIRCUITS } = await load('/src/data/circuits.ts'), ids = Object.keys(OFFICIAL_CIRCUITS);
  const G = await load(`/${DIR}/groundShader.ts`), T = await load(`/${DIR}/trackMaps.ts`), { WorldLook } = await load(`/${DIR}/worldLook.ts`), { worldUniforms } = await load(`/${DIR}/uniforms.ts`), { circuitCharacter } = await load(`/${DIR}/character.ts`);
  const R = exists ? await load(`/${DIR}/surfaceRecipes.ts`) : null, K = exists ? await load(`/${DIR}/roadMarks.ts`) : null, baked = R ? finish(R.bakeSteps(SIDE)) : null;
  const tracks = Object.fromEntries(ids.map(id => [id, new RaceSimulation(id).activeTrack])), alarm = l => l.slice(0, 8).join(' · ') + (l.length > 8 ? ` · y ${l.length - 8} más` : ''), looks = {};
  const lookOf = id => (looks[id] ??= new WorldLook({ world: new THREE.Group() }, tracks[id], circuitCharacter(id), worldUniforms()));
  /** La trazada en un metro cualquiera, entre punto y punto, como la lee la tarjeta. */
  const pathOf = (line, lap) => s => { const n = line.length / 4, x = s / lap * n - 0.5, i = Math.floor(x), get = k => line[(((k % n) + n) % n) * 4]; return get(i) + (get(i + 1) - get(i)) * (x - i); };
  const half = id => (tracks[id].trackWidthMeters || 12) / 2;

  await test('AV9.4: cada superficie, la suya', async () => {
    if (!exists) return missing();
    // La tabla que lleva el propio programa: de la superficie a su capa.
    const table = /capa = (k < [^,]*), f =/.exec(G.RELIEF)?.[1] ?? '', layer = new Function('k', `return ${table};`), wrong = Object.entries(SURFACES).filter(([kind, name]) => layer(G.KIND[kind]) !== R.LAYER[name]).map(([k]) => k);
    assert(ids.length === 23 && table && !wrong.length, 'AV9: asfalto, hierba, grava, arena y hormigón leen su textura', wrong.join(', '));
    const color = G.groundColor(true); assert(['goma', 'tierra'].every(n => new RegExp(`(veta|relieve)\\(${R.LAYER[n]}\\.0,`).test(color)), 'AV9: la trazada lleva la de la goma y el borde de la hierba, la de la tierra');
    const { buildWorld } = await load(`/${DIR}/build.ts`), bare = [], { SURFACE_GLSL } = await load(`/${DIR}/surfaceMaps.ts`);
    for (const id of ids) {
      const uniforms = worldUniforms(), w = buildWorld({ id, level: 'medio', track: tracks[id] }, uniforms), own = lookOf(id), mesh = Object.assign(new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshLambertMaterial()), { renderOrder: -10 }), seen = { garajes: 0, cajones: 0, suelo: 0 };
      const uses = (m, layers) => { const sh = { uniforms: {}, vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: m.isMeshStandardMaterial ? THREE.ShaderLib.standard.fragmentShader : THREE.ShaderLib.lambert.fragmentShader }; m.onBeforeCompile(sh, null); return sh.uniforms.uRelieve?.value?.isDataArrayTexture && sh.fragmentShader.includes(SURFACE_GLSL) && layers.every(n => new RegExp(`(veta|relieve)\\(${R.LAYER[n]}\\.0,`).test(sh.fragmentShader)); };
      own.ground(mesh); if (uses(mesh.material, [])) seen.suelo++;
      w.group.traverse(o => { for (const m of [o.material].flat()) { if (!m) continue; const key = m.customProgramCacheKey(); if (/^taller-dentro/.test(key) && uses(m, ['resina', 'chapa'])) seen.garajes |= 1; if (/^taller-fuera/.test(key) && uses(m, ['hormigon'])) seen.garajes |= 2; if (/cajon-av9/.test(key) && uses(m, ['asfalto'])) seen.cajones++; } });
      if (seen.garajes !== 3 || !seen.cajones || !seen.suelo) bare.push(`${id}: ${JSON.stringify(seen)}`); w.dispose();
    }
    assert(!bare.length, 'AV9: en los 23 circuitos, el suelo, los garajes y los cajones usan sus texturas', alarm(bare));
  });

  await test('AV9.5: las frenadas', () => {
    if (!exists) return missing();
    const few = [], idle = [], out = [], size = [], moved = [], total = [];
    for (const id of ids) {
      const t = tracks[id], lap = t.lapLengthMeters, h = half(id), line = T.lineData(t.points, lap, 14), n = line.length / 4, at = (s, k) => line[(((Math.floor(s / lap * n) % n) + n) % n) * 4 + k], path = pathOf(line, lap), marks = K.roadMarks(line, lap, h); total.push(marks.length);
      if (marks.length < 12 || !marks.some(m => m.kind === 'salida') || marks.filter(m => m.kind === 'frenada').length < 8) few.push(`${id}: ${marks.length}`);
      if (JSON.stringify(marks) !== JSON.stringify(K.roadMarks(line, lap, h))) moved.push(id);
      for (const m of marks) {
        const tag = `${id} m ${m.from.toFixed(0)}`; if (m.length < 5 || m.length > 55 || m.width < 0.15 || m.width > 0.5) size.push(`${tag}: ${m.length.toFixed(1)} × ${m.width.toFixed(2)}`);
        for (let i = 0; i <= 12; i++) { const s = m.from + m.length * i / 12; if (m.kind === 'frenada' ? at(s, 1) < 0.08 : at(s, 3) < 0.25) { idle.push(`${tag}: ${m.kind}`); break; } }
        for (let i = 0; i <= 12; i++) { const u = i / 12, mid = path(m.from + m.length * u) * (h - 1.1) + m.side + m.drift * u * u, wheels = m.single ? [mid + 0.8] : [mid - 0.8, mid + 0.8]; if (m.from + m.length > lap || wheels.some(x => Math.abs(x) + m.width / 2 > h)) { out.push(tag); break; } }
      }
    }
    assert(!few.length, 'AV9: todos los circuitos llevan marcas de frenada y de salida', `${alarm(few)} de ${Math.min(...total)} a ${Math.max(...total)}`);
    assert(!idle.length, 'AV9: están donde el juego calcula que se frena o se acelera, nunca en mitad de una recta', alarm(idle));
    assert(!out.length, 'AV9: quedan dentro de la pista', alarm(out));
    assert(!size.length, 'AV9: miden de 5 a 55 m de largo y de 15 a 50 cm de ancho', alarm(size));
    assert(!moved.length, 'AV9: son las mismas en cada carrera', alarm(moved));
    // Y lo que se pinta es esa lista: en el centro de cada marca el asfalto está más oscuro que sin ella.
    const pale = [];
    for (const id of ['monza', 'monaco', 'zandvoort']) {
      const t = tracks[id], lap = t.lapLengthMeters, own = lookOf(id).own, image = own.uMarcas.value.image, none = { ...own, uMarcas: { value: { image: { ...image, data: new Float32Array(image.data.length) } } } }, paint = groundPainter(G, own, baked, SIDE), clean = groundPainter(G, none, baked, SIDE), h = half(id), line = T.lineData(t.points, lap, 14), path = pathOf(line, lap);
      for (const m of K.roadMarks(line, lap, h)) { const u = 0.6, s = m.from + m.length * u, k = Math.floor(s / lap * t.points.length), p = t.points[k], lat = path(s) * (h - 1.1) + m.side + m.drift * u * u + 0.8, q = { kind: G.KIND.asfalto, s, lat, x: p.x, y: p.y, from: 20 }, sum = c => c[0] + c[1] + c[2]; if (sum(paint(true, q)) > 0.93 * sum(clean(true, q))) pale.push(`${id} m ${m.from.toFixed(0)}: ${(sum(paint(true, q)) / sum(clean(true, q))).toFixed(2)}`); }
    }
    assert(!pale.length, 'AV9: y se pintan donde dice la lista', alarm(pale));
  });

  await test('AV9.7: el tono lo pone la ficha', () => {
    if (!exists) return missing();
    const off = [], range = {};
    for (const id of ids) {
      const t = tracks[id], lap = t.lapLengthMeters, h = half(id), paint = groundPainter(G, lookOf(id).own, baked, SIDE), P = t.points, n = P.length; let seed = 7; const dice = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (const kind of ['asfalto', 'hierba', 'grava', 'arena', 'cemento']) {
        let a = 0, b = 0;
        for (let i = 0; i < 260; i++) { const k = Math.floor((i + dice()) / 260 * n) % n, p = P[k], q = P[(k + 1) % n], ang = Math.atan2(q.y - p.y, q.x - p.x), lat = kind === 'asfalto' ? (dice() * 2 - 1) * h : (dice() < 0.5 ? -1 : 1) * (h + 0.3 + 20 * dice()), at = { kind: G.KIND[kind], s: k / n * lap, lat, x: p.x - Math.sin(ang) * lat, y: p.y + Math.cos(ang) * lat, from: 4 + 40 * dice(), base: BASE[kind] }, lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; a += lum(paint(true, at)); b += lum(paint(false, at)); }
        const r = a / b; (range[kind] ??= []).push(r); if (Math.abs(r - 1) > 0.15) off.push(`${id} ${kind} ${r.toFixed(2)}`);
      }
    }
    assert(!off.length, 'AV9: de media, la textura no aclara ni oscurece más de un 15 %', `${alarm(off)} ${Object.entries(range).map(([k, l]) => `${k} ${Math.min(...l).toFixed(2)}–${Math.max(...l).toFixed(2)}`).join(', ')}`);
  });
}
