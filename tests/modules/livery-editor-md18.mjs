// MD18 — Editor de liveries (Sprint 17). Alcance aprobado por el usuario el 29/11/2026 («El A pero usando blender para que
// el resultado sea más fino y profesional» y «La 2»): el editor de TL5 para los dos modos, con el coche 3D que gira y se
// arrastra; cada zona del dibujo proyectado (morro, pontones, tapa motor y alerones) con color, dibujo y acabado; los
// materiales y el estudio hechos en Blender; las piezas estéticas hechas en Blender, que encajan sin cambiar el coche.
// Nada cambia el rendimiento. Contrato:
//  1. Cada zona guarda su color, su dibujo y su acabado; las liveries de TL5 cargan igual que se veían y una rota se descarta.
//  2. Cada uno de los cuatro dibujos queda dentro de su zona y con los mismos datos sale el mismo dibujo.
//     [PW3, autorizado por el usuario el 10/12/2026 («Empieza»)] «Geométrico» pasa a Panal (hexágonos) y «Fibra» sale de
//     los dibujos (el acabado «Carbono visto» pone la fibra de verdad): MD18.2 recorre Rayas, Degradado y Panal y MD18.5
//     busca «Panal». Una livery guardada con los nombres de antes sigue cargando (PW3.1).
//  3. Mate, brillo, cromado y carbono cambian cómo refleja la luz solo esa zona, comprobado en el coche 3D con capturas.
//  4. Con cualquier livery y pieza estética, la fuerza del coche y una carrera con la misma semilla dan exactamente lo mismo.
//  5. El editor funciona en el Desafío (al empezar y en cada pretemporada) y en la carrera profesional, el coche gira y se
//     arrastra también en el móvil, y TL5, MD17 y TL6 siguen pasando (sus módulos, en la suite).
//  6. Capturas de escritorio y móvil del editor y del coche en carrera en docs/md18/ con su explicación.
//  7. (Antes: cada pieza estética entra entera dentro del coche sin tocar el chasis y no cambia el rendimiento.)
// [Cambio de alcance y del contrato, 29/11/2026, pedido por el usuario: «No quiero que añadas nada en blender en 3D queda
// horrible y según la normativa no es modificable las liverys no modifican la estructura del coche»] Fuera las piezas
// estéticas: el caso 7 pasa a comprobar que la livery no añade ni cambia piezas del coche, y los casos 1, 4, 5 y 6 dejan
// de hablar de piezas. Lo demás no cambia.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

export default async function run({ server, assert, test }) {
  const L = await server.ssrLoadModule('/src/data/playerLivery.ts');
  const Z = await server.ssrLoadModule('/src/data/liveryZones.ts');
  const { teamFormFor } = await server.ssrLoadModule('/src/data/seasons.ts');
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const base = L.defaultPlayerLivery('#0055FF', '#101010', ['Altiro', 'Nexaro']);
  const styled = {
    ...base,
    zones: { morro: { color: 2, pattern: 'geometrico', finish: 'brillo' }, pontones: { color: 'plantilla', pattern: 'rayas', finish: 'cromado' }, tapa: { color: 0, pattern: 'liso', finish: 'carbono' }, alerones: { color: 1, pattern: 'liso', finish: 'mate' } },
  };

  await test('MD18.1: cada zona guarda su color, dibujo y acabado; las de TL5, igual', () => {
    assert(L.isPlayerLivery(styled) && L.isPlayerLivery(JSON.parse(JSON.stringify(styled))), 'MD18: una livery con zonas se guarda y se lee');
    assert(same(L.zoneStyle(styled, 'pontones'), { color: 'plantilla', pattern: 'rayas', finish: 'cromado' }) && same(L.zoneStyle(base, 'morro'), Z.DEFAULT_ZONE), 'MD18: cada zona, con lo suyo; sin anotar, como en TL5');
    const bad = [
      { ...base, zones: { morro: { color: 5, pattern: 'liso', finish: 'brillo' } } },
      { ...base, zones: { alerones: { color: 0, pattern: 'rayas', finish: 'brillo' } } },
      { ...base, zones: { tapa: { color: 0, pattern: 'liso', finish: 'oro' } } },
      { ...base, zones: { techo: { color: 0, pattern: 'liso', finish: 'brillo' } } },
    ];
    assert(bad.every(l => !L.isPlayerLivery(l)), 'MD18: una zona rota se descarta (y los alerones no llevan dibujo)');
    // Una livery de TL5 se pinta igual: sin recortes de zona, sin acabados, sin piezas y con la misma clave de siempre.
    const v1 = L.playerSeasonLivery(base, 'williams', 2025);
    const flat = JSON.stringify(v1.art);
    assert(L.isPlayerLivery(base) && !flat.includes('"clip"') && v1.art.finish === undefined && v1.parts === undefined && !v1.artKey.includes('{'), 'MD18: las liveries de TL5 cargan y se ven igual que antes');
    const cleared = L.playerSeasonLivery({ ...base, zones: {} }, 'williams', 2025);
    assert(same(cleared.art, v1.art), 'MD18: dejar todas las zonas como en la plantilla es la livery de TL5');
  });

  await test('MD18.2: cada dibujo, dentro de su zona y siempre igual', () => {
    const results = [];
    for (const zone of ['morro', 'pontones', 'tapa']) {
      for (const pattern of ['rayas', 'degradado', 'panal']) {
        const l = { ...base, zones: { [zone]: { color: 1, pattern, finish: 'brillo' } } };
        const art = L.playerSeasonLivery(l, 'williams', 2025).art;
        const clips = [...art.side, ...art.top].filter(s => 'clip' in s);
        const regions = [...Z.ZONE_REGIONS[zone].side, ...Z.ZONE_REGIONS[zone].top].map(r => JSON.stringify(r));
        const inZone = clips.length > 0 && clips.every(c => regions.includes(JSON.stringify(c.clip)) && c.shapes.length > 1);
        const again = same(art, L.playerSeasonLivery(l, 'williams', 2025).art);
        results.push(inZone && again);
      }
    }
    const paint = src('src/renderer/liveryPaint.ts');
    const clipped = /if \('clip' in s\) \{[\s\S]{0,200}ctx\.clip\(\);/.test(paint);
    assert(results.every(Boolean) && clipped, 'MD18: los dibujos van recortados a su zona (lo pinta recortado el lienzo) y salen igual cada vez', results.join(','));
    // Las zonas no se pisan: el morro, los pontones y la tapa motor se reparten el coche.
    const area = poly => Math.abs(poly.reduce((s, p, i) => { const q = poly[(i + 1) % poly.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
    assert(['morro', 'pontones', 'tapa'].every(z => Z.ZONE_REGIONS[z].side.every(p => area(p) > 0.1)), 'MD18: cada zona tiene su parte del coche');
  });

  await test('MD18.3: los acabados cambian solo su zona', () => {
    const art = L.playerSeasonLivery(styled, 'williams', 2025).art;
    const f = art.finish;
    const regions = zone => Z.ZONE_REGIONS[zone].side.map(r => JSON.stringify(r));
    const cromo = f.side.filter(s => regions('pontones').includes(JSON.stringify(s.poly)));
    const carbono = f.side.filter(s => regions('tapa').includes(JSON.stringify(s.poly)));
    const morro = f.side.filter(s => regions('morro').includes(JSON.stringify(s.poly)));
    assert(cromo.length && cromo.every(s => s.metalness === 1 && s.roughness === Z.FINISH_VALUES.cromado.roughness && s.carbon === 0), 'MD18: el cromado, metálico y pulido, en los pontones');
    assert(carbono.length && carbono.every(s => s.carbon === 1), 'MD18: el carbono a la vista en la tapa motor');
    assert(morro.length === 0 && f.wings && f.wings.roughness === Z.FINISH_VALUES.mate.roughness, 'MD18: el morro con brillo se queda como el material del modelo y los alerones, mate');
    const paint = src('src/renderer/liveryPaint.ts'), scene = src('src/renderer/modelScene.ts');
    const shader = /roughnessFactor = mix\(roughnessFactor, lvF\.r, lvF\.a\)/.test(paint) && /metalnessFactor = mix\(metalnessFactor, lvF\.g, lvF\.a\)/.test(paint) && /mix\(diffuseColor\.rgb, lvCarbonRGB, lvF\.b \* lvF\.a\)/.test(paint);
    const blender = ['public/estetica/estudio-entorno.webp', 'public/estetica/carbono-sarga.webp', 'public/estetica/estudio-fondo.webp'].every(p => existsSync(p) && statSync(p).size > 2000);
    assert(shader && /finishWings\(root, livery\.art\?\.finish\?\.wings\)/.test(scene) && blender, 'MD18: el material lee el acabado de cada zona (fuera de ellas, el del modelo) con el entorno y la sarga hechos en Blender');
    const shots = ['docs/md18/acabados-escritorio.png'].every(p => existsSync(p) && statSync(p).size > 20000);
    assert(shots, 'MD18: comprobado en el coche 3D con capturas (docs/md18/acabados-escritorio.png)');
  });

  await test('MD18.4: la livery no cambia el rendimiento', async () => {
    const form = teamFormFor(2025);
    const a = L.withPlayerLivery(form, 'williams', 2025, base), b = L.withPlayerLivery(form, 'williams', 2025, styled);
    const strip = t => { const { livery, ...rest } = t; void livery; return rest; };
    assert(Object.keys(form).every(id => same(strip(a[id]), strip(b[id])) && same(strip(a[id]), strip(form[id]))), 'MD18: la fuerza de todos los coches es la misma con cualquier livery');
    const { RaceSimulation } = await server.ssrLoadModule('/src/simulation/RaceSimulation.ts');
    const auto = await server.ssrLoadModule('/src/simulation/AutoRace.ts');
    const race = f => {
      const sim = new RaceSimulation('monza');
      sim.seededPreparation = true; sim.setSeed(1818); sim.setRaceFormat('sprint'); sim.setCircuit('monza'); sim.setTeamForm(f);
      let guard = 0; auto.startAutoRace(sim, []);
      while (!auto.advanceAutoRace(sim, 1e9, 2000) && guard++ < 40);
      return [...sim.cars].sort((x, y) => x.currentPosition - y.currentPosition).map(c => `${c.driver.code}:${c.status}:${Math.round(c.totalTime * 1000)}`).join();
    };
    const ra = race(a), rb = race(b);
    assert(ra === rb && ra.length > 20, 'MD18: una carrera con la misma semilla da exactamente lo mismo con o sin zonas');
  });

  await test('MD18.5: el editor en los dos modos, con el coche que gira y se arrastra', async () => {
    const { default: LiveryEditor } = await server.ssrLoadModule('/src/components/LiveryEditor.tsx');
    const html = renderToStaticMarkup(createElement(LiveryEditor, { teamId: 'williams', year: 2025, number: 23, sponsors: ['Altiro', 'Nexaro'], value: styled, onSave() {}, onSkip() {} }));
    const zones = ['Morro', 'Pontones', 'Tapa motor', 'Alerones'].every(z => html.includes(`>${z}</button>`));
    const options = ['Rayas', 'Degradado', 'Panal', 'Mate', 'Cromado', 'Carbono visto'].every(t => html.includes(t));
    assert(zones && options && !/Piezas estéticas/.test(html), 'MD18: el editor con las cuatro zonas y sus dibujos y acabados (sin piezas)');
    const viewer = src('src/components/Car3DViewer.tsx'), app = src('src/App.tsx');
    const spin = /if \(!dragging\) active\.rotation\.y \+= spin \* dt;/.test(viewer) && /pointermove/.test(viewer) && /touchAction = 'none'/.test(viewer) && /studio \/>/.test(src('src/components/LiveryEditor.tsx'));
    // El mismo editor en los dos modos: al empezar (carrera profesional y Desafío) y desde el invierno, que es la pretemporada de los dos.
    const modes = /mode === 'career' && liveryEditor/.test(app) && /setLiveryEditor\('new'\)/.test(app) && /onLivery=\{\(\) => setLiveryEditor\('winter'\)\}/.test(app);
    assert(spin && modes, 'MD18: el coche gira solo y se arrastra (también con el dedo) y el editor se abre al empezar y en cada pretemporada, en los dos modos');
  });

  await test('MD18.6: capturas en docs/md18/ y su explicación', () => {
    const shots = ['docs/md18/editor-escritorio.png', 'docs/md18/editor-movil.png', 'docs/md18/carrera-escritorio.png'];
    assert(shots.every(f => existsSync(f) && statSync(f).size > 20000), 'MD18: capturas del editor y del coche en carrera', shots.filter(f => !existsSync(f)).join(', '));
    const doc = existsSync('docs/md18-editor-de-liveries.md') ? src('docs/md18-editor-de-liveries.md') : '';
    assert(/Blender/.test(doc) && /acabado/i.test(doc), 'MD18: la explicación en docs/md18-editor-de-liveries.md');
  });

  await test('MD18.7: la livery no añade ni cambia piezas del coche', () => {
    // [29/11/2026, el usuario] La livery es pintura: no hay piezas añadidas que montar ni archivos de piezas.
    const v = L.playerSeasonLivery({ ...styled, parts: { halo: 'halo-carenado' } }, 'williams', 2025);
    const scene = src('src/renderer/modelScene.ts'), models = src('src/renderer/carModel3d.ts'), editor = src('src/components/LiveryEditor.tsx');
    const none = v.parts === undefined && !/estetica_|mountAesthetic|loadAestheticParts/.test(scene) && !/aestheticPartsFile/.test(models) && !/AESTHETIC_PARTS|data-part/.test(editor);
    const files = ['2023', '2024', '2025', '2026'].every(y => !existsSync(`public/estetica/f1-car-estetica-${y}.glb`)) && !existsSync('scripts/blender/md18-estetica.py');
    assert(none && files, 'MD18: ninguna pieza añadida: ni en la livery, ni en el editor, ni al vestir el coche, ni en archivos');
  });
}
