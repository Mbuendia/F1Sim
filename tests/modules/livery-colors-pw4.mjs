// PW4 — Editor de livery: selector de color y zonas marcadas (Sprint 19). Contrato aprobado por el usuario el 10/12/2026
// («Empieza»), con la maqueta docs/design/pw-maquetas/pw4-color.html aprobada el mismo día:
//  1. El editor enseña «Qué pintas» (Principal, Secundario, Acento y Dorsal, cada una con su color y su #hex), el selector
//     react-colorful, el campo #hex y las muestras «Del equipo» y «Últimos», sin ningún type="color". El campo acepta
//     «f2b707» y «#F2B707» y rechaza lo que no es un color; un color usado pasa el primero a «Últimos», sin repetir y con 6
//     como mucho.
//  2. Una zona con color propio se pinta de ese color en el coche y se guarda y se carga con él; las partidas con
//     «Plantilla» o con 0, 1 o 2 cargan igual y un color que no vale se sigue rechazando.
//  3. Para un color y para una zona, la marca cubre lo que lleva ese color o esa zona (alerones y placas incluidos cuando
//     lo llevan), deja el resto oscurecido y dice dónde va; el visor la quita a los 1,5 s, sin animación con «reducir
//     movimiento».
// Con el permiso del usuario cambia TL5.2 (cuenta las 4 casillas de color en lugar de 4 type="color"); el resto de TL5,
// MD17 y MD18 no cambia.
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const WHITE = '#ffffff', BLACK = '#000000';

/** Formas de color (sin logotipos) de un dibujo, con las recortadas dentro, en orden. */
const colored = shapes => shapes.flatMap(s => ('clip' in s ? colored(s.shapes) : 'color' in s && !('text' in s) ? [s] : []));

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const L = await load('/src/data/playerLivery.ts');
  const Z = await load('/src/data/liveryZones.ts');
  const C = await load('/src/data/liveryPicker.ts');
  const H = await load('/src/data/liveryHighlight.ts');
  const flecha = { ...L.defaultPlayerLivery('#d7263d', '#f2b707', ['Altiro', 'Nexaro']), colors: ['#d7263d', '#f2b707', '#111111'] };

  await test('PW4.1: «Qué pintas» con el selector de la app, el campo #hex y las muestras del equipo y las últimas', async () => {
    const { default: LiveryEditor } = await load('/src/components/LiveryEditor.tsx');
    const html = renderToStaticMarkup(createElement(LiveryEditor, { teamId: 'williams', year: 2025, number: 23, sponsors: ['Altiro', 'Nexaro'], value: flecha, onSave() {}, onSkip() {} }));
    const slot = name => html.split(`data-paint="${name}"`)[1]?.split('</button>')[0] ?? '';
    const slots = [['principal', '#D7263D'], ['secundario', '#F2B707'], ['acento', '#111111'], ['dorsal', '#FFFFFF']].every(([name, hex]) => slot(name).toUpperCase().includes(hex));
    const picker = html.includes('react-colorful') && /aria-label="Color en hexadecimal"/.test(html);
    const team = C.teamSwatches('williams', 2025);
    const swatches = /data-swatches="equipo"/.test(html) && /data-swatches="ultimos"/.test(html) && team.length >= 3 && team.every(c => /^#[0-9a-f]{6}$/.test(c))
      && team.every(c => html.toLowerCase().includes(c));
    const native = /type="color"/.test(html);
    const hex = C.parseHex('f2b707') === '#f2b707' && C.parseHex('#F2B707') === '#f2b707' && C.parseHex(' #f2b707 ') === '#f2b707'
      && [ 'f2b7', 'zzzzzz', '#f2b707ff', '', 'rojo'].every(v => C.parseHex(v) === null);
    let recent = ['#111111', '#222222'];
    recent = C.pushRecent(recent, '#222222');
    const first = same(recent, ['#222222', '#111111']);
    for (const c of ['#000001', '#000002', '#000003', '#000004', '#000005', '#000006', '#000007']) recent = C.pushRecent(recent, c);
    const capped = recent.length === 6 && recent[0] === '#000007' && new Set(recent).size === 6;
    assert(slots && picker && swatches && !native && hex && first && capped,
      'PW4.1: las 4 casillas con su color y su #hex, el selector, el campo #hex y las muestras, sin type="color"; el #hex solo acepta colores y «Últimos» guarda 6 sin repetir',
      JSON.stringify({ slots, picker, swatches, native, hex, first, capped, team }));
  });

  await test('PW4.2: una zona con su propio color se pinta, se guarda y se carga con él; las partidas de antes cargan igual', async () => {
    const M = await load('/src/simulation/Management.ts');
    const own = { ...flecha, zones: { pontones: { color: '#22305a', pattern: 'liso', finish: 'brillo' }, alerones: { color: '#22305a', pattern: 'liso', finish: 'mate' } } };
    const season = L.playerSeasonLivery(own, 'williams', 2025);
    const painted = season.art.side.some(s => 'clip' in s && same(s.clip, Z.ZONE_REGIONS.pontones.side[0]) && s.shapes.some(x => 'poly' in x && x.color === '#22305a'));
    const wings = season.zones.zona_alerones === '#22305a' && season.zones.zona_placas === '#22305a';
    const saved = JSON.parse(JSON.stringify({ ...M.startManagement('williams'), livery: own }));
    const kept = same(M.readManagement(saved)?.livery?.zones, own.zones);
    const old = ['plantilla', 0, 1, 2].every(color => L.isPlayerLivery({ ...flecha, zones: { morro: { color, pattern: 'rayas', finish: 'brillo' } } }));
    const bad = [5, '#22305', 'azul', '#gggggg', null].every(color => !L.isPlayerLivery({ ...flecha, zones: { morro: { color, pattern: 'liso', finish: 'brillo' } } }));
    assert(painted && wings && kept && old && bad,
      'PW4.2: la zona con color propio sale de ese color (también alerones y placas), se guarda y se carga; «Plantilla», 0, 1 y 2 siguen valiendo y un color que no vale se rechaza',
      JSON.stringify({ painted, wings, kept, old, bad }));
  });

  await test('PW4.3: lo que cambia se marca (el resto, oscurecido) y dice dónde va; se quita a los 1,5 s', async () => {
    const year = 2025, team = 'williams';
    const season = L.playerSeasonLivery(flecha, team, year);
    const s = flecha.colors[1];
    // Un color: la máscara pinta de blanco justo lo que lleva ese color en el dibujo, y lo demás de negro.
    const mark = H.liveryHighlight(flecha, { color: 1 }, team, year);
    const art = colored(season.art.side), mask = colored(mark.mask.side);
    const coversColor = art.length === mask.length && art.every((x, i) => mask[i].color === (x.color === s ? WHITE : BLACK))
      && mark.mask.base === (season.art.base === s ? WHITE : BLACK) && mask.some(x => x.color === WHITE)
      && !mark.mask.side.some(x => 'logo' in x || 'emblem' in x || 'text' in x);
    const partsColor = ['zona_alerones', 'zona_placas', 'zona_halo'].every(p => mark.parts.includes(p) === ((p === 'zona_halo' ? season.art.halo : season.zones[p]) === s));
    // Dónde va: las partes de la plantilla con ese color, los alerones si lo llevan y las zonas pintadas de ese color.
    const uses = H.TEMPLATE_USES.flecha;
    const withZone = H.liveryHighlight({ ...flecha, zones: { pontones: { color: 1, pattern: 'liso', finish: 'brillo' } } }, { color: 1 }, team, year);
    const accent = H.liveryHighlight(flecha, { color: 2 }, team, year);
    const unused = H.liveryHighlight({ ...flecha, template: 'mitades' }, { color: 2 }, team, year);
    const whereColor = uses[1].every(w => mark.where.includes(w)) && mark.where.includes('alerones') && !mark.where.includes('pontones')
      && withZone.where.includes('pontones') && same(accent.where, uses[2]) && unused.where.length === 0 && /no se ve/.test(unused.text)
      && /^Cambias el secundario$/.test(mark.title) && mark.text === `#F2B707 · ${H.whereText(mark.where)}`;
    // Una zona: solo su región, y los alerones con sus placas.
    const zone = H.liveryHighlight(flecha, { zone: 'pontones' }, team, year);
    const coversZone = zone.mask.base === BLACK && same(zone.mask.side.map(x => x.poly), Z.ZONE_REGIONS.pontones.side) && zone.mask.side.every(x => x.color === WHITE)
      && same(zone.mask.top.map(x => x.poly), Z.ZONE_REGIONS.pontones.top) && zone.parts.length === 0 && /solo los pontones/.test(zone.text);
    const wingsZone = H.liveryHighlight(flecha, { zone: 'alerones' }, team, year);
    const coversWings = wingsZone.mask.side.length === 0 && same([...wingsZone.parts].sort(), ['zona_alerones', 'zona_placas']);
    // Las piezas que no cambian se oscurecen y vuelven a ser como eran al quitar la marca.
    const THREE = await import('three');
    const K = await load('/src/renderer/carMark.ts');
    const root = new THREE.Group();
    const mats = ['zona_alerones', 'carbon', 'neumatico'].map(name => { const m = new THREE.MeshStandardMaterial({ color: '#808080' }); m.name = name; root.add(new THREE.Mesh(new THREE.BoxGeometry(), m)); return m; });
    K.markCar(root, null, wingsZone);
    const darkened = mats[1].color.getHex() < 0x808080 && mats[2].color.getHex() < 0x808080 && mats[0].color.getHex() === 0x808080 && mats[0].emissive.getHex() !== 0;
    K.markCar(root, null, null);
    const restored = mats.every(m => m.color.getHex() === 0x808080 && m.emissive.getHex() === 0);
    // El visor la pone y la quita; el editor la quita a los 1,5 s; con «reducir movimiento», sin animación.
    const viewer = src('src/components/Car3DViewer.tsx'), editor = src('src/components/LiveryEditor.tsx'), css = src('src/components/LiveryEditor.module.css');
    const timing = H.MARK_MS === 1500 && /setTimeout\([^;]*MARK_MS\)/.test(editor) && /highlight=\{/.test(editor) && /markCar\(/.test(viewer)
      && /@media \(prefers-reduced-motion: reduce\)[^}]*\.markBar[^}]*animation: none/.test(css);
    assert(coversColor && partsColor && whereColor && coversZone && coversWings && darkened && restored && timing,
      'PW4.3: la marca cubre el color o la zona (alerones y placas incluidos), oscurece lo demás, dice dónde va y se quita a los 1,5 s',
      JSON.stringify({ coversColor, partsColor, whereColor, where: mark.where, text: mark.text, coversZone, coversWings, darkened, restored, timing }));
  });
}
