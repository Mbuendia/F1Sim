// PW3 — Editor de livery: plantillas y dibujos que se entienden (Sprint 19). Alcance y contrato aprobados por el usuario
// el 10/12/2026 («Empieza»), con la maqueta docs/design/pw-maquetas/pw3-plantillas.html aprobada el mismo día:
//  1. Una livery guardada con «Geométrico» carga con Panal y una con «Fibra», lisa con «Carbono visto»; lo demás de la
//     livery no cambia y al guardar solo quedan los cuatro dibujos (Liso, Rayas, Degradado y Panal).
//  2. Panal pinta hexágonos en rejilla (varias filas y columnas) dentro de su zona, igual cada vez: de lejos ya no se
//     confunde con «Rayas».
//  3. El editor enseña las 7 plantillas con su miniatura y su nombre, cada dibujo de la zona con su muestra y el coche con
//     esa zona pintada, y cada acabado con su bola; ni «Fibra» ni «Geométrico». Las imágenes (en estetica/, que se baja con
//     el editor) existen, con su fuente de VectorCraft guardada.
// Con el permiso del usuario cambian MD18.2 (recorre Rayas, Degradado y Panal) y MD18.5 (busca «Panal»); TL5 y el resto
// de MD18 no cambian.
import { existsSync, readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const L = await load('/src/data/playerLivery.ts');
  const Z = await load('/src/data/liveryZones.ts');
  const base = L.defaultPlayerLivery('#0055FF', '#101010', ['Altiro', 'Nexaro']);

  await test('PW3.1: las liveries guardadas con «Geométrico» o «Fibra» siguen cargando, con Panal y con «Carbono visto»', async () => {
    const M = await load('/src/simulation/Management.ts');
    const old = { ...base, zones: { morro: { color: 2, pattern: 'geometrico', finish: 'brillo' }, tapa: { color: 0, pattern: 'fibra', finish: 'mate' }, pontones: { color: 1, pattern: 'rayas', finish: 'cromado' } } };
    const saved = JSON.parse(JSON.stringify({ ...M.startManagement('williams'), livery: old }));
    const loaded = M.readManagement(saved)?.livery;
    const want = { morro: { color: 2, pattern: 'panal', finish: 'brillo' }, tapa: { color: 0, pattern: 'liso', finish: 'carbono' }, pontones: { color: 1, pattern: 'rayas', finish: 'cromado' } };
    const upgraded = Boolean(loaded) && same(loaded.zones, want);
    const rest = Boolean(loaded) && same({ ...loaded, zones: undefined }, { ...old, zones: undefined });
    const four = same(Z.PATTERNS, ['liso', 'rayas', 'degradado', 'panal']);
    // El editor parte de la livery ya puesta al día: al guardar, ninguna zona lleva un dibujo que ya no existe.
    const editor = /useState<PlayerLivery>\(\(\) => upgradeLivery\(value\)\)/.test(src('src/components/LiveryEditor.tsx'));
    assert(upgraded && rest && four && editor,
      'PW3.1: «Geométrico» carga como Panal y «Fibra» como liso con «Carbono visto»; lo demás no cambia y al guardar solo quedan los cuatro dibujos',
      JSON.stringify({ upgraded, rest, four, editor, zones: loaded?.zones }));
  });

  await test('PW3.2: Panal pinta hexágonos en rejilla dentro de su zona, igual cada vez', () => {
    const region = Z.ZONE_REGIONS.pontones.side[0];
    const shapes = Z.patternShapes('panal', region, '#F4F4F4', '#D7263D');
    // Un hexágono relleno (seis puntos) o su contorno (una línea cerrada de seis lados), como el panal de la maqueta.
    const ring = s => s.poly ?? (Array.isArray(s.line) && same(s.line[0], s.line.at(-1)) ? s.line.slice(0, -1) : null);
    const hexagons = shapes.length > 0 && shapes.every(s => ring(s)?.length === 6);
    const centers = shapes.map(s => ring(s) ?? []).map(h => [h.reduce((t, p) => t + p[0], 0) / 6, h.reduce((t, p) => t + p[1], 0) / 6]);
    const rows = new Set(centers.map(c => c[1].toFixed(3))).size, cols = new Set(centers.map(c => c[0].toFixed(3))).size;
    const again = same(shapes, Z.patternShapes('panal', region, '#F4F4F4', '#D7263D'));
    const art = L.playerSeasonLivery({ ...base, zones: { pontones: { color: 1, pattern: 'panal', finish: 'brillo' } } }, 'williams', 2025).art;
    const clip = art.side.find(s => 'clip' in s);
    const inZone = Boolean(clip) && same(clip.clip, region) && clip.shapes.filter(s => ring(s)?.length === 6).length >= 9;
    assert(hexagons && rows >= 3 && cols >= 3 && again && inZone,
      'PW3.2: Panal son hexágonos en varias filas y columnas, recortados a su zona y siempre iguales',
      JSON.stringify({ hexagons, rows, cols, again, inZone, shapes: shapes.length }));
  });

  await test('PW3.3: el editor enseña las miniaturas, las muestras con su zona y las bolas de los acabados', async () => {
    const { default: LiveryEditor } = await load('/src/components/LiveryEditor.tsx');
    const html = renderToStaticMarkup(createElement(LiveryEditor, { teamId: 'williams', year: 2025, number: 23, sponsors: ['Altiro', 'Nexaro'], value: base, onSave() {}, onSkip() {} }));
    const thumbs = L.LIVERY_TEMPLATES.every(t => html.includes(`estetica/plantillas/${t.id}.webp`) && html.includes(`>${t.name}<`));
    const cards = Z.ZONE_PATTERNS.pontones.every(p => html.includes(`estetica/dibujos/muestra-${p}.svg`) && html.includes(`estetica/dibujos/pontones-${p}.webp`) && html.includes(`>${Z.PATTERN_LABEL[p]}<`));
    const balls = Z.FINISHES.every(f => html.includes(`data-ball="${f}"`));
    const gone = !/Fibra|Geométrico/.test(html);
    const files = [
      ...L.LIVERY_TEMPLATES.map(t => `public/estetica/plantillas/${t.id}.webp`),
      ...Z.PATTERNS.map(p => `public/estetica/dibujos/muestra-${p}.svg`),
      ...Z.LIVERY_ZONES.flatMap(z => Z.ZONE_PATTERNS[z].map(p => `public/estetica/dibujos/${z}-${p}.webp`)),
      'docs/design/pw3-vectorcraft/plantillas.vectorcraft', 'docs/design/pw3-vectorcraft/dibujos.vectorcraft',
    ];
    const missing = files.filter(f => !existsSync(f));
    assert(thumbs && cards && balls && gone && missing.length === 0,
      'PW3.3: las 7 plantillas con miniatura y nombre, cada dibujo con su muestra y su zona pintada, cada acabado con su bola, sin «Fibra» ni «Geométrico»; imágenes y fuentes de VectorCraft en su sitio',
      JSON.stringify({ thumbs, cards, balls, gone, missing }));
  });
}
