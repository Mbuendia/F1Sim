// MD28 — Iconos propios en SVG con VectorCraft (Sprint 17). Contrato aprobado por el usuario el 04/12/2026
// («Sí, adelante con A»):
//  1. Cada icono que se usa existe en src/icons, al acabar no queda ningún import de lucide-react y docs/md28-iconos.md lista
//     cada icono y dónde sale.
//  2. Todos con viewBox 0 0 24 24, currentColor, puntas y esquinas redondeadas, trazo de 2 por defecto y dibujo dentro del
//     margen.
//  3. Aceptan size, strokeWidth, className, color y aria-*, y sin nombre accesible quedan ocultos a los lectores de pantalla.
//  4. Salen de los archivos de VectorCraft con scripts/build-icons.mjs, lo generado coincide con el script y ningún dibujo es
//     igual al de lucide.
//  5. Sin pasar el límite de instalación de 11.375 KB ([AV5, autorizado por el usuario el 22/12/2026 («Sí, a 11.375 KB»)] antes, 11.348; [AV4, autorizado por el usuario el 19/12/2026 («Sí, súbelos»)] antes, 11.310; [AV3, autorizado por el usuario el 18/12/2026 («Sí, a 11.310 KB»)] antes, 9.843; [AV2, autorizado por el usuario el 18/12/2026 («Si» a subirlo a 9.843 KB)] antes, 9.645; [AV1, autorizado por el usuario el 18/12/2026 («Sí, a 9.645 KB»)] antes, 9.640; [GP6, autorizado por el usuario el 18/12/2026 («Sí a todo»)] antes, 9.622; [GP5, autorizado por el usuario el 17/12/2026 («Sí, apruébalos»)] antes, 9.604; [NB1, autorizado por el usuario el 17/12/2026 («Sí, a 9.604 KB»)] antes, 9.596; [GP4, autorizado por el usuario el 17/12/2026 («sube el limite de instalaccion»)] antes, 9.582; [GP3, autorizado por el usuario el 12/12/2026 («Sí, a 9.582 KB»)] antes, 9.566; [GP2, autorizado por el usuario el 11/12/2026 («Sí, a 9.566 KB»)] antes, 9.551; [GP1, autorizado por el usuario el 11/12/2026 («Sí, a 9.551 KB»)] antes, 9.540; [PW7, autorizado por el usuario el 11/12/2026 («Sí, a 9.540 KB»)] antes, 9.520; [PW6, autorizado por el usuario el 11/12/2026 («Sí, a 9.520 KB»)] antes, 9.510; [PW5, autorizado por el usuario el 10/12/2026 («Sí, a 9.510 KB»)] antes, 9.500; [PW2, autorizado por el usuario el 10/12/2026 («Sí, a 9.500 KB»)] antes, 9.160; [LU7, autorizado por el usuario el 09/12/2026 («Sí, a 9.160 KB»)] antes, 9.150).
//  6. Hoja con todos a 14, 16, 18 y 20 px en claro y oscuro (docs/md28-hoja.png).
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, readdirSync, existsSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { gzipSync } from 'node:zlib';
import { spawnSync } from 'node:child_process';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const SVG_DIR = 'design/icons/svg';

function sourceFiles(dir = 'src', out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name).replace(/\\/g, '/');
    if (e.isDirectory()) { if (e.name !== 'graphify-out') sourceFiles(p, out); } else if (/\.(tsx?|jsx?)$/.test(e.name)) out.push(p);
  }
  return out;
}

/** Puntos de anclaje absolutos de una forma SVG (los extremos de cada tramo), redondeados a 0,1. */
function anchors(shape) {
  const pts = [];
  const num = s => (s.match(/-?\d*\.?\d+(?:e-?\d+)?/gi) || []).map(Number);
  if (shape.tag === 'line') pts.push([+shape.x1, +shape.y1], [+shape.x2, +shape.y2]);
  else if (shape.tag === 'polyline' || shape.tag === 'polygon') { const n = num(shape.points); for (let i = 0; i + 1 < n.length; i += 2) pts.push([n[i], n[i + 1]]); }
  else if (shape.tag === 'circle') { const [cx, cy, r] = [+shape.cx, +shape.cy, +shape.r]; pts.push([cx - r, cy], [cx + r, cy], [cx, cy - r], [cx, cy + r]); }
  else if (shape.tag === 'ellipse') { const [cx, cy, rx, ry] = [+shape.cx, +shape.cy, +shape.rx, +shape.ry]; pts.push([cx - rx, cy], [cx + rx, cy], [cx, cy - ry], [cx, cy + ry]); }
  else if (shape.tag === 'rect') { const [x, y, w, h] = [+shape.x || 0, +shape.y || 0, +shape.width, +shape.height]; pts.push([x, y], [x + w, y], [x + w, y + h], [x, y + h]); }
  else if (shape.tag === 'path') {
    let x = 0, y = 0, sx = 0, sy = 0;
    const sizes = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
    for (const [, cmd, args] of shape.d.matchAll(/([MLHVCSQTAZmlhvcsqtaz])([^MLHVCSQTAZmlhvcsqtaz]*)/g)) {
      const up = cmd.toUpperCase(), rel = cmd !== up, n = num(args), k = sizes[up];
      if (up === 'Z') { x = sx; y = sy; pts.push([x, y]); continue; }
      for (let i = 0; i + k <= n.length; i += k) {
        const a = n.slice(i, i + k);
        if (up === 'H') x = rel ? x + a[0] : a[0];
        else if (up === 'V') y = rel ? y + a[0] : a[0];
        else { const ex = a[k - 2], ey = a[k - 1]; x = rel ? x + ex : ex; y = rel ? y + ey : ey; }
        if (up === 'M' && i === 0) { sx = x; sy = y; }
        pts.push([x, y]);
      }
    }
  }
  return pts.map(([a, b]) => `${Math.round(a * 10) / 10},${Math.round(b * 10) / 10}`);
}

const shapesOf = svg => [...svg.matchAll(/<(path|line|polyline|polygon|circle|ellipse|rect)\b([^>]*?)\/?>/g)]
  .map(([, tag, attrs]) => { const o = { tag }; for (const [, k, v] of attrs.matchAll(/([\w-]+)="([^"]*)"/g)) o[k] = v; return o; });
const signature = shapes => [...new Set(shapes.flatMap(anchors))].sort().join(' ');

export default async function run({ server, assert, test }) {
  const files = sourceFiles();
  const lib = await server.ssrLoadModule('/src/icons/index.ts');
  const used = new Map();
  for (const f of files) {
    if (f.startsWith('src/icons/')) continue;
    for (const m of src(f).matchAll(/import\s*\{([^}]*)\}\s*from\s*['"]((?:\.\.?\/)+icons)['"]/g))
      for (const part of m[1].split(',').map(x => x.trim()).filter(Boolean)) {
        const name = part.split(/\s+as\s+/)[0];
        if (!used.has(name)) used.set(name, []);
        used.get(name).push(f);
      }
  }

  await test('MD28.1: cada icono existe y no queda lucide-react', () => {
    const missing = [...used.keys()].filter(n => typeof lib[n] !== 'object' && typeof lib[n] !== 'function');
    const lucide = files.filter(f => /from\s*['"]lucide-react['"]/.test(src(f)));
    const pkg = JSON.parse(src('package.json'));
    const inPkg = Boolean(pkg.dependencies?.['lucide-react'] || pkg.devDependencies?.['lucide-react']);
    const doc = existsSync('docs/md28-iconos.md') ? src('docs/md28-iconos.md') : '';
    const undocumented = [...used].filter(([n, fs]) => {
      const row = doc.split('\n').find(l => l.startsWith(`| ${n} |`)) ?? '';
      return !row || fs.some(f => !row.includes(f.replace(/^src\//, '')));
    }).map(([n]) => n);
    assert(used.size >= 100 && missing.length === 0 && lucide.length === 0 && !inPkg && undocumented.length === 0,
      'MD28: cada icono que se usa existe en src/icons, no queda ningún import de lucide-react y docs/md28-iconos.md lista cada icono y dónde sale',
      JSON.stringify({ usados: used.size, faltan: missing, lucide: lucide.slice(0, 5), enPackage: inPkg, sinDocumentar: undocumented.slice(0, 8) }));
  });

  const names = readdirSync(SVG_DIR).filter(f => /^icon-\w+\.svg$/.test(f)).map(f => f.slice(5, -4)).sort();

  await test('MD28.2: rejilla de 24, currentColor, trazo redondeado de 2 y dentro del margen', () => {
    const bad = [];
    for (const n of names) {
      const html = renderToStaticMarkup(createElement(lib[n]));
      const root = html.match(/^<svg[^>]*>/)?.[0] ?? '';
      const ok = /viewBox="0 0 24 24"/.test(root) && /stroke="currentColor"/.test(root) && /stroke-width="2"/.test(root)
        && /stroke-linecap="round"/.test(root) && /stroke-linejoin="round"/.test(root) && /fill="none"/.test(root);
      const shapes = shapesOf(html.replace(/^<svg[^>]*>/, ''));
      const painted = shapes.some(s => s.fill || s.stroke || s['stroke-width']);
      const out = shapes.flatMap(anchors).filter(p => p.split(',').map(Number).some(v => v < 1 || v > 23));
      if (!ok || painted || shapes.length === 0 || out.length) bad.push({ n, ok, painted, fuera: out.slice(0, 3) });
    }
    assert(names.length === lib.ICON_NAMES.length && bad.length === 0,
      'MD28: todos con viewBox 0 0 24 24, currentColor, puntas y esquinas redondeadas, trazo de 2 por defecto y el dibujo a 1 px del borde como mínimo',
      JSON.stringify({ iconos: names.length, generados: lib.ICON_NAMES.length, mal: bad.slice(0, 6) }));
  });

  await test('MD28.3: props y accesibilidad', () => {
    const I = lib.Flag;
    const hidden = renderToStaticMarkup(createElement(I, { size: 14, strokeWidth: 1.5, className: 'mio', color: '#ff0000' }));
    const named = renderToStaticMarkup(createElement(I, { 'aria-label': 'Bandera', size: '1.2em' }));
    const filled = renderToStaticMarkup(createElement(lib.Play, { fill: 'currentColor' }));
    const ok = /width="14"/.test(hidden) && /height="14"/.test(hidden) && /stroke-width="1.5"/.test(hidden) && /class="[^"]*\bmio\b/.test(hidden)
      && /stroke="#ff0000"/.test(hidden) && /aria-hidden="true"/.test(hidden)
      && /aria-label="Bandera"/.test(named) && !/aria-hidden/.test(named) && /role="img"/.test(named) && /width="1.2em"/.test(named)
      && /fill="currentColor"/.test(filled);
    assert(ok, 'MD28: aceptan size, strokeWidth, className, color, fill y aria-*; sin nombre accesible quedan ocultos a los lectores de pantalla',
      JSON.stringify({ hidden: hidden.slice(0, 260), named: named.slice(0, 200) }));
  });

  await test('MD28.4: salen de VectorCraft con el script y no repiten lucide', () => {
    const vc = existsSync('design/icons/iconos.vectorcraft') && statSync('design/icons/iconos.vectorcraft').size > 10000;
    const exported = names.every(n => /<title>/.test(src(`${SVG_DIR}/icon-${n}.svg`)));
    const check = spawnSync(process.execPath, ['scripts/build-icons.mjs', '--check'], { encoding: 'utf8' });
    const ref = JSON.parse(src('tests/fixtures/md28-lucide-0.475.json')).iconos;
    const covered = [...used.keys()].every(n => ref[n]);
    const same = names.filter(n => ref[n] && signature(shapesOf(src(`${SVG_DIR}/icon-${n}.svg`))) === signature(ref[n]));
    assert(vc && exported && check.status === 0 && covered && same.length === 0,
      'MD28: los iconos salen de design/icons/iconos.vectorcraft (un SVG por artboard), src/icons coincide con scripts/build-icons.mjs y ningún dibujo es igual al de lucide',
      JSON.stringify({ vectorcraft: vc, exportados: exported, script: (check.stdout || check.stderr).trim(), referencia: covered, iguales: same }));
  });

  await test('MD28.5: dentro del límite de instalación', async () => {
    const budget = JSON.parse(src('docs/perf/presupuesto.json'));
    const limit = budget.limits?.offlineCoreKB;
    const outDir = mkdtempSync(join(tmpdir(), 'md28-dist-'));
    const env = process.env.NODE_ENV, basePath = process.env.BASE_PATH;
    let kb = null;
    try {
      const { build } = await import('vite');
      process.env.NODE_ENV = 'production';
      delete process.env.BASE_PATH;
      await build({ root: process.cwd(), mode: 'production', logLevel: 'silent', build: { outDir, emptyOutDir: true, reportCompressedSize: false } });
      const m = /\/\*OF1-MANIFEST\*\/([\s\S]*?)\/\*OF1-MANIFEST\*\//.exec(readFileSync(join(outDir, 'sw.js'), 'utf8'));
      const manifest = JSON.parse(m[1]);
      kb = Math.round(manifest.core.reduce((s, u) => s + gzipSync(readFileSync(join(outDir, u.slice(manifest.base.length)))).length, 0) / 1024);
    } finally {
      process.env.NODE_ENV = env;
      if (basePath !== undefined) process.env.BASE_PATH = basePath;
      rmSync(outDir, { recursive: true, force: true });
    }
    // [AV4, autorizado por el usuario el 19/12/2026 («Sí, súbelos»)] AV4 (el podio 3D) sube el límite de 11.310 a 11.348 KB (notaAV4 en presupuesto.json).
    // [AV5, autorizado por el usuario el 22/12/2026 («Sí, a 11.375 KB»)] AV5 (la celebración en el muro) sube el límite de 11.348 a 11.375 KB (notaAV5 en presupuesto.json).
    // [AV3, autorizado por el usuario el 18/12/2026 («Sí, a 11.310 KB»)] AV3 (la música del juego, hecha con ACE-Step 1.5) sube el límite de 9.843 a 11.310 KB, con su nota (notaAV3); [AV2, autorizado por el usuario el 18/12/2026 («Si» a subirlo a 9.843 KB)] AV2 (público, boxes y lluvia con grabaciones libres) sube el límite de 9.645 a 9.843 KB, con su nota (notaAV2); [AV1, autorizado por el usuario el 18/12/2026 («Sí, a 9.645 KB»)] AV1 (el sonido de los motores) sube el límite de 9.640 a 9.645 KB, con su nota (notaAV1); [GP6, autorizado por el usuario el 18/12/2026 («Sí a todo»)] GP6 (las decisiones de la previa) sube el límite de 9.622 a 9.640 KB, con su nota (notaGP6); [GP5, autorizado por el usuario el 17/12/2026 («Sí, apruébalos»)] GP5 (la previa de la carrera en la parrilla) sube el límite de 9.604 a 9.622 KB, con su nota (notaGP5); [NB1, autorizado por el usuario el 17/12/2026 («Sí, a 9.604 KB»)] NB1 (las nubes volumétricas del cielo) sube el límite de 9.596 a 9.604 KB, con su nota (notaNB1); [GP4, autorizado por el usuario el 17/12/2026 («sube el limite de instalaccion»)] GP4 (el plan de carrera rediseñado) sube el límite de 9.582 a 9.596 KB, con su nota (notaGP4); [GP3, autorizado por el usuario el 12/12/2026 («Sí, a 9.582 KB»)] GP3 (los libres sesión a sesión) sube el límite de 9.566 a 9.582 KB, con su nota (notaGP3); [GP2, autorizado por el usuario el 11/12/2026 («Sí, a 9.566 KB»)] GP2 sube el límite de 9.551 a 9.566 KB (notaGP2 en presupuesto.json).
    // [GP1, autorizado por el usuario el 11/12/2026 («Sí, a 9.551 KB»)] GP1 sube el límite de 9.540 a 9.551 KB (notaGP1 en presupuesto.json).
    // [PW7, autorizado por el usuario el 11/12/2026 («Sí, a 9.540 KB»)] PW7 sube el límite de 9.520 a 9.540 KB (notaPW7 en presupuesto.json).
    // [PW6, autorizado por el usuario el 11/12/2026 («Sí, a 9.520 KB»)] PW6 sube el límite de 9.510 a 9.520 KB (notaPW6 en presupuesto.json).
    // [PW5, autorizado por el usuario el 10/12/2026 («Sí, a 9.510 KB»)] PW5 sube el límite de 9.500 a 9.510 KB (notaPW5 en presupuesto.json).
    // [PW2, autorizado por el usuario el 10/12/2026 («Sí, a 9.500 KB»)] el Sprint 19 sube el límite de 9.160 a 9.500 KB (notaPW2 en presupuesto.json).
    // [LU7, autorizado por el usuario el 09/12/2026 («Sí, a 9.160 KB»)] el Sprint 18 sube el límite de 9.150 a 9.160 KB (notaLU7 en presupuesto.json).
    assert(limit === 11375 && kb !== null && kb <= limit, 'MD28: lo que baja el juego al instalarse sigue dentro de 11.375 KB', `${kb} KB (límite ${limit} KB)`);
  });

  await test('MD28.6: hoja de muestra', () => {
    const sheet = 'docs/md28-hoja.png';
    const ok = existsSync(sheet) && statSync(sheet).size > 100000;
    const script = existsSync('scripts/icon-sheet.mjs') && /14, 16, 18/.test(src('scripts/icon-sheet.mjs')) && /claro/.test(src('scripts/icon-sheet.mjs')) && /oscuro/.test(src('scripts/icon-sheet.mjs'));
    assert(ok && script, 'MD28: docs/md28-hoja.png con todos los iconos a 14, 16, 18 y 20 px en claro y oscuro',
      JSON.stringify({ existe: ok, script }));
  });
}
