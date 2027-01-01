// NB1 — Nubes volumétricas en el cielo (fuera de sprint). Contrato aprobado por el usuario el 17/12/2026 («Sí, empieza»),
// con la maqueta docs/design/nb1-nubes/index.html y las tres decisiones recomendadas: «altas» a media resolución (una
// cuarta parte de los píxeles) reconstruida a pantalla completa; la cobertura de cada circuito, en una tabla hecha a mano
// según su clima típico; sombras en el suelo solo de día y solo en «altas».
//  1. Cielo en seco: función pura (circuito, hora y semilla → cobertura de 0 a 1) para todos los circuitos; misma
//     entrada, mismo resultado; cambia con la hora y poco con la semilla; el desierto, más despejado que Spa o
//     Silverstone; la nubosidad del clima sigue aparte (es la que va al cielo gris, al sol y a la pista).
//  2. Las nubes se desplazan con el viento de la carrera (dirección y velocidad del clima); las de lluvia siguen al frente
//     del clima, sin saltos.
//  3. El motor no cambia (huella de sus ficheros); que la nube tape el sol solo baja la luz de la escena.
//  4. Ajuste «Nubes: altas / bajas / sencillas»: por defecto «altas» en ordenador y «bajas» en móvil; si caen los
//     fotogramas (o baja la calidad), pasan solas a «sencillas» (la cúpula de antes) y sale un aviso una vez; cada opción
//     con su color, su icono y su texto (iconos en docs/md28-iconos.md); sombras solo de día y en «altas».
//  5. Peso: nada nuevo que bajar (el ruido se genera al cargar); las nubes van con la escena 3D (aparte del paquete
//     principal); el cielo sigue siendo un solo objeto del ambiente (VS2).
//  6. Capturas de antes y después en escritorio y móvil; VS2, VS3, T3.2, PF4, PF8, MD28, OF1 y LU siguen en la batería.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const text = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ');
const memory = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const DESERT = ['bahrain', 'jeddah', 'lusail', 'yas-marina', 'las-vegas'];

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const exists = existsSync('src/scene3d/clouds.ts') && existsSync('src/settings/clouds.ts');
  const C = exists ? await load('/src/scene3d/clouds.ts') : null;
  const S = exists ? await load('/src/settings/clouds.ts') : null;
  const { OFFICIAL_CIRCUITS } = await load('/src/data/circuits.ts');
  const circuits = Object.keys(OFFICIAL_CIRCUITS);
  const missing = () => assert(false, 'NB1: existen src/scene3d/clouds.ts (las nubes) y src/settings/clouds.ts (el ajuste)', 'faltan');

  await test('NB1.1: cielo en seco según el circuito, la hora y la semilla', async () => {
    if (!C) return missing();
    const at = (id, t, seed = 1) => C.dryCloudCover(id, t, seed);
    const bad = circuits.filter(id => !(id in C.CLOUD_CLIMATE) || ![0, 1800, 3600, 5400].every(t => at(id, t) >= 0 && at(id, t) <= 1));
    assert(bad.length === 0, 'NB1: cada circuito tiene su cielo típico en la tabla y la cobertura va de 0 a 1', JSON.stringify({ bad, circuitos: circuits.length }));
    const same = circuits.every(id => at(id, 2400, 7) === at(id, 2400, 7));
    const byHour = circuits.filter(id => !['las-vegas'].includes(id) && Math.abs(at(id, 0) - at(id, 7200)) > 0.01).length;
    const seeds = [1, 2, 3, 4, 5, 6, 7, 8].map(seed => at('barcelona', 0, seed));
    const spread = Math.max(...seeds) - Math.min(...seeds);
    assert(same && byHour >= circuits.length - 3 && spread > 0.01 && spread <= 0.25,
      'NB1: misma carrera, mismo cielo; cambia con la hora y, poco, con la semilla', JSON.stringify({ same, byHour, spread: +spread.toFixed(3) }));
    const mean = id => [0, 1800, 3600, 5400].reduce((s, t) => s + [1, 2, 3].reduce((u, seed) => u + at(id, t, seed), 0) / 3, 0) / 4;
    const desert = Math.max(...DESERT.map(mean)), wet = Math.min(mean('spa'), mean('silverstone'));
    assert(desert < wet && desert <= 0.25, 'NB1: los circuitos del desierto salen más despejados que Spa y Silverstone', `desierto hasta ${desert.toFixed(2)}, Spa/Silverstone desde ${wet.toFixed(2)}`);
    // La nubosidad del clima (la de los frentes de lluvia) sigue aparte: es la que pone gris el cielo y apaga el sol y
    // la pista (VS2, VS3, T3.2); la de seco solo se dibuja.
    const scene = src('src/scene3d/RaceScene3D.ts');
    const apart = /skyLook\(sun, frame\.cloudCover/.test(scene) && /dryCloudCover\(/.test(scene) && !/dryCloudCover|scene3d\/clouds/.test(src('src/simulation/WeatherModel.ts') + src('src/simulation/TrackTemperature.ts') + src('src/renderer/lighting.ts'));
    assert(apart, 'NB1: el cielo en seco solo se dibuja: la nubosidad del clima, el sol de las sombras y la pista no lo usan');
  });

  await test('NB1.2: viento de la carrera y nubes de lluvia', async () => {
    if (!C) return missing();
    const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
    const n = C.windVector(18, 'N'), sw = C.windVector(36, 'SO (Suroeste)'), w = C.windVector(36, 'W');
    // El viento del norte empuja las nubes hacia el sur (y hacia abajo en el mundo del juego); el del suroeste, al noreste.
    const dirs = near(n.x, 0) && near(n.y, 5) && sw.x > 0 && sw.y < 0 && near(Math.hypot(sw.x, sw.y), 10) && w.x > 0 && near(w.y, 0);
    const o1 = C.cloudOffset(n, 100), o2 = C.cloudOffset(n, 300);
    const drift = near(o1.y, 500) && near(o2.y, 1500) && near(o1.x, 0);
    assert(dirs && drift, 'NB1: las nubes se mueven con el viento: hacia donde sopla y a su velocidad', JSON.stringify({ n, sw, w, o1, o2 }));
    const canvas = src('src/components/RaceCanvas.tsx');
    assert(/windSpeedKmh/.test(canvas) && /windDirection/.test(canvas) && /wind:/.test(canvas), 'NB1: la carrera le pasa a la escena el viento del clima');
    const f = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1].map(C.rainCloudFactor);
    let jump = 0; for (let i = 0; i <= 1000; i++) jump = Math.max(jump, Math.abs(C.rainCloudFactor((i + 1) / 1000) - C.rainCloudFactor(i / 1000)));
    const ok = f[0] === 0 && f[10] >= 0.95 && f.every((v, i) => i === 0 || v >= f[i - 1]) && jump <= 0.01;
    assert(ok, 'NB1: las nubes de lluvia llegan y se van con la nubosidad del frente, sin saltos', JSON.stringify({ f: f.map(v => +v.toFixed(2)), jump: +jump.toFixed(4) }));
    const scene = src('src/scene3d/RaceScene3D.ts');
    assert(/rainCloudFactor\(frame\.cloudCover/.test(scene), 'NB1: la escena saca las nubes de lluvia de la nubosidad del clima de cada fotograma');
  });

  await test('NB1.3: el motor no cambia; la nube solo baja la luz de la escena', async () => {
    if (!C) return missing();
    // [GP6, autorizado por el usuario el 18/12/2026 («Sí, empieza»)] La salida, la vuelta de formación y el rival vigilado cambian el motor: huella nueva (antes d1e3aa09…).
    const files = ['src/simulation/RaceSimulation.ts', 'src/simulation/RejoinModel.ts', 'src/simulation/TireModel.ts', 'src/simulation/Setup.ts', 'src/simulation/WeatherModel.ts', 'src/simulation/TrackTemperature.ts', 'src/simulation/WeatherForecast.ts', ...readdirSync('src/simulation/race').filter(f => f.endsWith('.ts')).sort().map(f => `src/simulation/race/${f}`)];
    const hash = createHash('sha256');
    for (const f of files) hash.update(src(f));
    // [DC1, 01/01/2027] Huella nueva, con el visto bueno del usuario: la grúa retira el coche y el Safety Car se va con ella.
    // [DC5, 01/01/2027] Y otra, con el visto bueno del usuario («Sí, apruébalas»): los errores de pilotaje pasan a las curvas y se puede elegir cuántos hay (antes 2ce4e374…).
    assert(hash.digest('hex') === '8bfe53c6a704aebaccc6ed6eaf11adc7b0cc12179793a4e278f62ca8ca7371c6', 'NB1: el motor de carrera, el clima y la temperatura de pista no cambian', `${files.length} archivos`);
    const noise = C.makeCloudNoise();
    const sun = { x: -0.5, y: 0.7, z: 0.5 };
    const state = (cover, rain) => ({ cover, rain, offset: { x: 0, y: 0 }, seed: 3 });
    const clear = C.sunThroughClouds(noise, state(0, 0), { x: 0, y: 0, z: 0 }, sun);
    const storm = C.sunThroughClouds(noise, state(0.2, 1), { x: 0, y: 0, z: 0 }, sun);
    const some = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => C.sunThroughClouds(noise, state(0.55, 0), { x: i * 1000, y: 0, z: i * 700 }, sun));
    const ok = clear === 1 && storm < 0.3 && Math.min(...some) < 0.8 && Math.max(...some) > 0.95 && C.sunDimming(1) === 1 && Math.abs(C.sunDimming(0) - C.CLOUD_SUN_FLOOR) < 1e-9;
    assert(ok, 'NB1: con cielo limpio el sol da de lleno; con nubes de lluvia, casi nada; con cúmulos, a ratos', JSON.stringify({ clear, storm: +storm.toFixed(3), some: some.map(v => +v.toFixed(2)) }));
    const scene = src('src/scene3d/RaceScene3D.ts');
    assert(/this\.sunLight\.intensity = look\.sun \* sunDimming\(/.test(scene), 'NB1: la nube que tapa el sol solo baja la luz del sol de la escena 3D');
  });

  await test('NB1.4: ajuste «Nubes» con bajada sola', async () => {
    if (!S || !C) return missing();
    const desk = { mobile: false, deviceMemory: 16, cores: 12 }, phone = { mobile: true, deviceMemory: 8, cores: 8 };
    const defaults = S.defaultClouds(desk) === 'altas' && S.defaultClouds(phone) === 'bajas';
    const st = memory();
    const before = S.readClouds(st);
    S.writeClouds(st, 'sencillas');
    const stored = S.readClouds(st) === 'sencillas' && S.readClouds(memory({ [S.CLOUDS_KEY]: 'raro' })) === 'auto' && before === 'auto';
    const eff = S.effectiveClouds('auto', phone) === 'bajas' && S.effectiveClouds('altas', phone) === 'altas';
    assert(defaults && stored && eff, 'NB1: por defecto, «altas» en ordenador y «bajas» en móvil; lo elegido se guarda', JSON.stringify({ defaults, stored, eff }));
    const Q = C.CLOUD_QUALITY;
    const levels = Q.sencillas === null && Q.altas.scale === 0.5 && Q.altas.shadows === true && Q.bajas.shadows === false && Q.bajas.steps * 2 === Q.altas.steps
      && C.cloudShadowsOn('altas', false) && !C.cloudShadowsOn('altas', true) && !C.cloudShadowsOn('bajas', false) && !C.cloudShadowsOn('sencillas', false);
    assert(levels, 'NB1: «altas» a media resolución y con sombras de día; «bajas», la mitad de muestras y sin sombras; «sencillas», la cúpula', JSON.stringify(Q));
    // Vigilante: en automático, cinco segundos malos seguidos (tras la gracia) o que baje la calidad, y pasa a «sencillas» una vez.
    const watch = S.createCloudWatcher({ auto: true });
    const fpsDrop = [];
    for (let i = 0; i < 20; i++) fpsDrop.push(watch.second(12, false));
    const once = fpsDrop.filter(Boolean).length === 1 && watch.dropped;
    const byQuality = S.createCloudWatcher({ auto: true }).second(60, true);
    const manual = S.createCloudWatcher({ auto: false });
    const never = Array.from({ length: 20 }, () => manual.second(5, true)).every(v => !v);
    const fine = S.createCloudWatcher({ auto: true });
    const steady = Array.from({ length: 30 }, () => fine.second(60, false)).every(v => !v);
    assert(once && byQuality && never && steady, 'NB1: si caen los fotogramas o baja la calidad, las nubes pasan solas a «sencillas», una vez; elegidas a mano, no', JSON.stringify({ once, byQuality, never, steady }));
    const canvas = src('src/components/RaceCanvas.tsx');
    assert(canvas.includes('Las nubes han bajado a «sencillas» para que la carrera siga fluida. Puedes cambiarlo en Ajustes.') && /createCloudWatcher\(/.test(canvas) && /setClouds\(/.test(canvas),
      'NB1: en carrera, la bajada sola se aplica a la escena y se avisa');
    const SettingsScreen = (await load('/src/components/SettingsScreen.tsx')).default;
    const html = renderToStaticMarkup(createElement(SettingsScreen, { onBack: () => {}, storage: memory() }));
    const options = [...html.matchAll(/data-cloud-option="([a-z]+)"[^>]*>(.*?)<\/button>/g)].map(m => ({ value: m[1], svg: /<svg/.test(m[2]), label: text(m[2]).trim() }));
    const css = src('src/components/Screens.module.css');
    const look = options.length === 3 && options.every(o => o.svg) && options.map(o => o.label).join('|') === 'Altas|Bajas|Sencillas'
      && /\[data-cloud-option="altas"\][^}]*var\(--morado\)/.test(css) && /\[data-cloud-option="bajas"\][^}]*var\(--info\)/.test(css) && /\[data-cloud-option="sencillas"\][^}]*var\(--positivo\)/.test(css)
      && /role="radiogroup"[^>]*aria-label="Nubes"/.test(html) && text(html).includes('Nubes en 3D con todo el detalle');
    const icons = src('docs/md28-iconos.md');
    const listed = ['Sparkles', 'Layers', 'Battery'].every(n => new RegExp(`^\\| ${n} \\|[^\\n]*components/SettingsScreen\\.tsx`, 'm').test(icons));
    assert(look && listed, 'NB1: en Ajustes, «Nubes» con tres opciones, cada una con su color, su icono y su texto (iconos apuntados en MD28)', JSON.stringify({ options, listed }));
  });

  await test('NB1.5: peso y un solo objeto de cielo', async () => {
    if (!C) return missing();
    const noise = C.makeCloudNoise();
    const generated = noise instanceof Uint8Array && noise.length === C.NOISE_SIZE ** 3 * 4 && C.NOISE_SIZE <= 64;
    const files = ['src/scene3d/clouds.ts', 'src/scene3d/cloudLayer.ts', 'src/settings/clouds.ts'];
    const noAssets = files.every(f => existsSync(f) && !/\.(png|jpe?g|webp|ktx2|basis|bin|tga|exr)\b['"`]/.test(src(f)) && !/fetch\(|TextureLoader|new URL\(/.test(src(f)));
    assert(generated && noAssets, 'NB1: el ruido de las nubes se genera al cargar: ninguna textura ni fichero nuevo que bajar', JSON.stringify({ generated, noAssets }));
    const app = src('src/App.tsx') + src('src/main.tsx');
    const lazy = !/scene3d\/clouds|scene3d\/cloudLayer/.test(app) && /from '\.\/cloudLayer'/.test(src('src/scene3d/RaceScene3D.ts'));
    assert(lazy, 'NB1: las nubes van con la escena 3D, que se carga aparte del paquete principal');
    const amb = await load('/src/scene3d/ambience.ts');
    const scene = src('src/scene3d/RaceScene3D.ts');
    const one = amb.AMBIENCE_OBJECTS.length <= 6 && amb.AMBIENCE_OBJECTS.includes('cielo') && !/this\.scene\.add\([^)]*cloud/i.test(scene) && /createSky\(\)/.test(scene);
    assert(one, 'NB1: el cielo sigue siendo un solo objeto del ambiente (las nubes se pintan en su cúpula)', amb.AMBIENCE_OBJECTS.join(', '));
  });

  await test('NB1.6: capturas y regresiones', async () => {
    const shots = ['dia-antes-escritorio', 'dia-escritorio', 'atardecer-antes-escritorio', 'atardecer-escritorio', 'noche-antes-escritorio', 'noche-escritorio', 'lluvia-antes-escritorio', 'lluvia-escritorio', 'sombras-escritorio', 'dia-movil', 'noche-movil', 'lluvia-movil']
      .map(n => [`docs/design/nb1-capturas/${n}.png`, existsSync(`docs/design/nb1-capturas/${n}.png`)]);
    assert(shots.every(([, ok]) => ok), 'NB1: capturas de antes y después en escritorio y móvil (día, atardecer, noche, lluvia y sombras)', JSON.stringify(shots.filter(([, ok]) => !ok)));
    const catalog = src('tests/catalog.mjs');
    const kept = ['ambience-vs2', 'track-temp-vs3', 'weather-fronts-t32', 'quality-pf4', 'budget-pf8', 'icons-md28', 'offline-of1', 'night-lamps-lu5', 'night-lamps-lu6', 'sphere-lu7'];
    assert(kept.every(id => catalog.includes(`"id": "${id}"`)), 'NB1: VS2, VS3, T3.2, PF4, PF8, MD28, OF1 y LU siguen en la batería');
  });
}
