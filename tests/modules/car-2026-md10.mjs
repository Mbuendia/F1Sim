// MD10 — El coche de 2026 con su forma (Sprint 17). El 28/11/2026 el usuario elige «Comprobar y cerrar»: el coche de 2026
// ya lo dejó TL7 (modelo «F1 2026 concept», CC BY 4.0) y aquí se comprueba que sirve en el Desafío y en la carrera
// profesional. Contrato:
//  1. En 2026, 2027 y 2033 el coche, su versión lejana y las piezas de mejora son las de 2026, en la carrera profesional
//     y en el Desafío; en 2025, el de 2025.
//  2. Los diez equipos tienen su livery proyectada de 2026 y los años siguientes la usan.
//  3. Al pasar de 2025 a 2026, la presentación de la temporada, la carrera y los retratos enseñan el coche de 2026.
//  4. Capturas en docs/md10/ (presentación, carrera y retratos de 2026, en escritorio y en móvil) y su explicación.
//  5. [Añadido el 28/11/2026 con permiso del usuario] La presentación enseña el nombre, el código y el dorsal de los
//     pilotos de la partida que no están en la parrilla real (los de la cantera), no su código interno.
import { readFileSync, existsSync, statSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

export default async function run({ server, assert, test }) {
  const M = await server.ssrLoadModule('/src/renderer/carModel3d.ts');
  const { liveryArt } = await server.ssrLoadModule('/src/data/liveryArt.ts');
  const { TEAMS } = await server.ssrLoadModule('/src/data/teams.ts');
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  await test('MD10.1: el coche de 2026 desde 2026 y sin fin', () => {
    const want = { file: 'epoca/f1-car-2026.glb', lod: 'epoca/f1-car-2026-lod.glb' };
    const later = [2026, 2027, 2033, 2050].every(y => same(M.carModelFiles(y), want) && M.upgradePartsFile(y) === 'mejoras/f1-car-mejoras-2026.glb');
    const before = same(M.carModelFiles(2025), { file: M.CAR_MODEL.file, lod: M.CAR_LOD_FILE }) && M.upgradePartsFile(2025) === 'mejoras/f1-car-mejoras-2025.glb'
      && M.carModelFiles(2023).file === 'epoca/f1-car-2023.glb';
    const files = [want.file, want.lod, 'mejoras/f1-car-mejoras-2026.glb'].every(f => existsSync(`public/${f}`) && statSync(`public/${f}`).size > 50000);
    // El Desafío corre sobre el modo de la carrera profesional: el coche del año es el de la temporada en los dos.
    const app = src('src/App.tsx');
    const wired = /setActiveCarYear\(mode === 'career' \? seasonYear\(season\) : null\)/.test(app)
      && !/handleNewChallenge = [\s\S]{0,600}setMode\('free'\)/.test(app) && /const \[mode, setMode\] = useState<'career' \| 'free'>/.test(app);
    assert(later && before && files && wired, 'MD10: de 2026 en adelante (también en 2033) el coche, su versión lejana y las piezas de mejora son las de 2026, en la carrera profesional y en el Desafío; en 2025, el de 2025',
      JSON.stringify({ later, before, files, wired, y2033: M.carModelFiles(2033) }));
  });

  await test('MD10.2: las liveries de 2026 y los años siguientes', () => {
    const ids = Object.keys(TEAMS);
    const all = ids.every(id => liveryArt(id, 2026));
    const later = ids.every(id => liveryArt(id, 2031) === liveryArt(id, 2026) && liveryArt(id, 2027) === liveryArt(id, 2026));
    const own = ids.filter(id => liveryArt(id, 2026) !== liveryArt(id, 2025)).length;
    assert(ids.length === 10 && all && later && own >= 1, 'MD10: los diez equipos tienen su livery proyectada de 2026 y de 2027 en adelante usan la de 2026',
      JSON.stringify({ teams: ids.length, all, later, own }));
  });

  await test('MD10.3: presentación, carrera y retratos con el coche del año', () => {
    const pres = src('src/components/SeasonPresentation.tsx'), scene = src('src/scene3d/RaceScene3D.ts'), portraits = src('src/renderer/carPortraits3d.ts');
    const presOk = /loadCarModel\(import\.meta\.env\.BASE_URL, year\)/.test(pres) && /year, as: `\$\{c\.teamId\}-\$\{year\}`/.test(pres);
    const raceOk = /loadCarModel\(base, activeCarYear\(\)\)/.test(scene) && /loadCarModel\(base, activeCarYear\(\), true\)/.test(scene) && /loadUpgradeParts\(base, activeCarYear\(\)\)/.test(scene);
    const portraitOk = /carModelFiles\(team\.year\)/.test(portraits);
    const doc = existsSync('docs/md10-coche-2026.md') ? src('docs/md10-coche-2026.md') : '';
    const played = doc.includes('Probado en el juego') && /2026/.test(doc);
    assert(presOk && raceOk && portraitOk && played, 'MD10: la presentación de 2026, la carrera (coche cercano, lejano y mejoras) y los retratos cargan el coche del año, comprobado en una partida del Desafío que llega a 2026',
      JSON.stringify({ presOk, raceOk, portraitOk, played }));
  });

  await test('MD10.4: capturas y documentación', () => {
    const shots = ['presentacion-escritorio.png', 'presentacion-movil.png', 'carrera-escritorio.png', 'carrera-movil.png', 'retratos-escritorio.png', 'retratos-movil.png'].map(f => `docs/md10/${f}`);
    const shotsOk = shots.every(f => existsSync(f) && statSync(f).size > 20000);
    const doc = existsSync('docs/md10-coche-2026.md') ? src('docs/md10-coche-2026.md') : '';
    const docOk = doc.includes('MD10') && doc.includes('TL7') && doc.includes('CC BY 4.0');
    assert(shotsOk && docOk, 'MD10: capturas de la presentación, la carrera y los retratos de 2026 en escritorio y en móvil (docs/md10/) y su explicación',
      JSON.stringify({ shots: shots.map(f => [f, existsSync(f)]), docOk }));
  });

  await test('MD10.5: los pilotos de la cantera con su nombre en la presentación', async () => {
    const { seasonPresentation } = await server.ssrLoadModule('/src/data/presentation.ts');
    const { startAcademy } = await server.ssrLoadModule('/src/simulation/Academy.ts');
    const junior = Object.values(startAcademy('md10').juniors)[0].driver;
    const card = seasonPresentation(2026, 'haas', { lineup: { [junior.id]: 'haas' }, drivers: { [junior.id]: junior } }).cards.find(c => c.teamId === 'haas');
    const d = card?.drivers.find(x => x.id === junior.id);
    const ok = !!d && d.name === `${junior.firstName} ${junior.lastName}` && d.number === junior.number && d.code === junior.code;
    const wired = /seasonPresentation\(year, management\.playerTeamId, \{[^}]*drivers: roster/.test(src('src/App.tsx'));
    assert(ok && wired, 'MD10: en la presentación, los pilotos de la cantera salen con su nombre, su código y su dorsal',
      JSON.stringify({ d, junior: [junior.id, junior.firstName, junior.number], wired }));
  });
}
