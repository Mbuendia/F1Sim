// PW2 — Precargas y pantallas de carga (Sprint 19). Contrato aprobado por el usuario el 10/12/2026 («Empieza»), con la
// maqueta docs/design/pw-maquetas/pw2-carga.html aprobada el mismo día:
//  1. Los 40 retratos de serie (10 equipos, de 2023 a 2026) van ya hechos dentro del juego y entre todos pesan como
//     mucho 850 KB. Cada uno lleva la livery y el dorsal que ese equipo tiene hoy ese año: si alguien cambia una livery,
//     este test avisa de que hay que rehacerlos (npm run retratos). La partida nueva los pinta en el primer pintado, sin
//     WebGL ni espera, y cada año tiene los suyos.
//  2. Un coche con la livery de serie de su año usa el retrato hecho, también en otras pantallas; uno con livery propia
//     se hace en el momento, como antes.
//  3. Mientras baja el coche, el visor (estudio y paddock) enseña la silueta en líneas finas que se llena con lo bajado:
//     «Preparando tu coche 62 %» y «Modelo de 2026 · 0,8 de 1,3 MB»; sin tamaño conocido, sin porcentaje. El coche de
//     bloques ya no sale mientras carga (queda solo si el modelo falla del todo, como pide R55). El coche aparece con un
//     fundido, y sin fundido con «reducir movimiento».
//  4. Cambiar la livery repinta el coche montado sin volver a montar el visor, y lo elegido mientras carga sale puesto.
// Ningún test anterior cambia, salvo el límite de instalación: se sube con la cifra medida y el visto bueno del usuario.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const html = (C, props) => renderToStaticMarkup(createElement(C, props));

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);

  await test('PW2.1: los 40 retratos van hechos dentro del juego, al día, y la partida nueva los pinta al momento', async () => {
    const { SEASON_YEARS, DEFAULT_SEASON_YEAR } = await load('/src/data/calendar.ts');
    const { seasonPortraitJobs } = await load('/src/data/seasonPortraits.ts');
    const { premadePortrait } = await load('/src/renderer/carPortraitFiles.ts');
    const entries = Object.values(JSON.parse(src('src/data/carPortraits.json')).retratos);
    const jobs = SEASON_YEARS.flatMap(year => seasonPortraitJobs(year));
    const urls = jobs.map(job => premadePortrait(job, '/'));
    const stale = jobs.filter((_, i) => !urls[i]).map(job => `${job.id}-${job.year}`);
    const upToDate = jobs.length === 40 && stale.length === 0;
    let bytes = 0, webp = true;
    const missing = [];
    for (const entry of entries) {
      const path = `public/retratos/${entry.archivo}`;
      if (!existsSync(path)) { missing.push(entry.archivo); continue; }
      const file = readFileSync(path);
      bytes += file.length;
      if (file.toString('ascii', 0, 4) !== 'RIFF' || file.toString('ascii', 8, 12) !== 'WEBP') webp = false;
    }
    const folder = existsSync('public/retratos') ? readdirSync('public/retratos').length : 0;
    const light = entries.length === 40 && folder === 40 && missing.length === 0 && webp && bytes <= 850 * 1024;
    const perYear = SEASON_YEARS.every(year => new Set(urls.filter((url, i) => jobs[i].year === year && url?.startsWith(`/retratos/${year}-`))).size === 10);
    const { NewCareerScreen } = await load('/src/components/NewCareerScreen.tsx');
    // La base del juego cambia según dónde se sirve (/F1Sim/ o /): se mira solo la carpeta de los retratos.
    const shown = [...html(NewCareerScreen, { onStart() {}, onBack() {} }).matchAll(/<img src="[^"]*?\/retratos\/(\d{4})-[0-9a-f]+\.webp"/g)].map(m => m[1]);
    const firstPaint = shown.length === 10 && shown.every(year => year === String(DEFAULT_SEASON_YEAR));
    assert(upToDate && light && perYear && firstPaint,
      'PW2: los 40 retratos están en el juego (WebP, 850 KB como mucho entre todos), llevan la livery y el dorsal de hoy, cada año tiene los suyos y la partida nueva los pinta en el primer pintado',
      JSON.stringify({ upToDate, stale, retratos: entries.length, carpeta: folder, missing, webp, kb: Math.round(bytes / 1024), perYear, shown: shown.length, firstPaint }));
  });

  await test('PW2.2: con la livery de serie se usa el retrato hecho; con una livery propia se hace en el momento', async () => {
    const { seasonPortraitJobs } = await load('/src/data/seasonPortraits.ts');
    const { premadePortrait } = await load('/src/renderer/carPortraitFiles.ts');
    const { liveryFor } = await load('/src/data/liveries.ts');
    const portraits = await load('/src/renderer/carPortraits3d.ts');
    const [job] = seasonPortraitJobs(2024);
    // Otra pantalla (la presentación de temporada usa su propia clave): misma livery y mismo dorsal, el retrato hecho, sin WebGL.
    const other = { ...job, key: `pres-${job.id}-2024-prueba` };
    await portraits.buildCarPortraits([other], '/');
    const reused = Boolean(premadePortrait(job, '/')) && portraits.carPortrait(other.id, other.key) === premadePortrait(job, '/');
    // Otro color u otro dorsal: no hay retrato hecho, así que se hace en el momento con el 3D.
    const custom = { ...job, livery: { ...(job.livery ?? liveryFor(job.id)), primary: '#123456' } };
    const renumbered = { ...job, number: job.number + 50 };
    const ownLooks = premadePortrait(custom, '/') === undefined && premadePortrait(renumbered, '/') === undefined;
    const code = src('src/renderer/carPortraits3d.ts');
    const runtime = /premadePortrait\(/.test(code) && /toDataURL\(/.test(code);
    assert(reused && ownLooks && runtime,
      'PW2: un coche con la livery de serie usa el retrato hecho también en otras pantallas; con otro color u otro dorsal se hace en el momento',
      JSON.stringify({ reused, ownLooks, runtime }));
  });

  await test('PW2.3: mientras baja el coche, la silueta en líneas se llena con lo bajado; el coche sale con un fundido', async () => {
    const { loadingText } = await load('/src/utils/carLoading.ts');
    const known = loadingText({ loaded: 818_400, total: 1_319_896 }, 2026);
    const unknown = loadingText({ loaded: 818_400, total: null }, 2026);
    const texts = known.percent === 62 && known.detail === 'Modelo de 2026 · 0,8 de 1,3 MB' && unknown.percent === null && unknown.detail === 'Modelo de 2026 · 0,8 MB';
    const Viewer = (await load('/src/components/Car3DViewer.tsx')).default;
    const studio = html(Viewer, { teamColor: '#d7263d', accentColor: '#f4f4f4', number: 7, compound: 'medium', teamId: 'astonmartin', year: 2026, studio: true });
    const loader = /data-car-loader="cargando"/.test(studio) && /carga\/silueta-lineas\.webp/.test(studio) && /carga\/silueta-relleno\.webp/.test(studio)
      && /Preparando tu coche/.test(studio) && /Estudio · temporada 2026/.test(studio);
    const showcase = /<Suspense fallback=\{<CarLoader/.test(src('src/components/CarShowcase.tsx'));
    const code = src('src/components/Car3DViewer.tsx');
    // El coche de bloques solo se monta si falla la carga (R55 lo sigue pidiendo como alternativa).
    const blocksOnFailure = (code.match(/buildCarModelSpec\(/g) ?? []).length === 1 && /function blockCar\(/.test(code)
      && (code.match(/showBlockCar\(/g) ?? []).length === 1 && /\.catch\(\(\) => \{[^}]*showBlockCar\(/.test(code);
    const css = src('src/components/Car3DViewer.module.css');
    const fade = /\[data-car-model="modelo"\] canvas\s*\{[^}]*opacity: 1/.test(css) && /canvas\s*\{[^}]*transition: opacity/.test(css)
      && /@media \(prefers-reduced-motion: reduce\)[\s\S]*transition: none/.test(css);
    assert(texts && loader && showcase && blocksOnFailure && fade,
      'PW2: la silueta en líneas se llena con lo bajado (con porcentaje y MB; sin tamaño, sin porcentaje), también en el paddock; el coche de bloques solo si falla; el coche aparece con un fundido, sin él con «reducir movimiento»',
      JSON.stringify({ texts, known, unknown, loader, showcase, blocksOnFailure, fade }));
  });

  await test('PW2.4: cambiar la livery repinta sin volver a montar el visor; lo elegido mientras carga sale puesto', async () => {
    const { lookKeeper } = await load('/src/utils/carLoading.ts');
    const painted = [];
    const keeper = lookKeeper();
    keeper.set('A'); keeper.set('B');            // eliges mientras carga el coche
    keeper.attach(look => painted.push(look));   // llega el coche: sale con lo último elegido
    keeper.set('C');                             // cambias la livery con el coche ya puesto: se repinta
    const keeps = painted.join() === 'B,C';
    const code = src('src/components/Car3DViewer.tsx');
    const sceneOnce = /new THREE\.WebGLRenderer[\s\S]*?\}, \[year, studio\]\);/.test(code);
    const redress = /useEffect\(\(\) => \{ keeper\.set\(look\); \}, \[[^\]]*JSON\.stringify\(yearLivery\)[^\]]*\]\);/.test(code) && /keeper\.attach\(/.test(code);
    assert(keeps && sceneOnce && redress,
      'PW2: el visor se monta una vez por año y modo; cambiar la livery repinta el coche puesto y lo elegido mientras carga sale al aparecer',
      JSON.stringify({ keeps, painted, sceneOnce, redress }));
  });
}
