// LU7 — La esfera de Las Vegas como cartel 360 (Sprint 18). Viene de la revisión de LU5 y LU6 (09/12/2026): «estaría
// genial que [...] según lo que pase en esa carrera en concreto aparezcan esas animaciones en la esfera y que no sea solo
// una esfera de un color luminoso. plantéalo como un cartel 360». Interrogatorio: momentos «Ganador» y «Safety Car y
// banderas»; modo seguido. Contrato escrito el 09/12/2026 en modo seguido:
//  1. Solo en Las Vegas, la parte luminosa de la esfera pasa a ser la pantalla, sin llamadas de dibujo nuevas.
//  2. Bucle de al menos 4 animaciones propias (ojos, luna, medusas y anuncios), de 10 a 40 s cada una, con los
//     patrocinadores inventados del juego y ninguna marca real.
//  3. Los ojos miran hacia el líder y lo siguen cuando se mueve.
//  4. Al acabar la carrera, fuegos artificiales con el ganador: su código, su número y los colores de su equipo.
//  5. Safety Car y VSC en amarillo y bandera roja en rojo mientras duran, por encima del bucle y del ganador; al acabar
//     vuelve el bucle.
//  6. Sin subir texturas en cada fotograma, con el reloj de verdad, y una captura de cada animación en docs/lu7/.
import { readFileSync, existsSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const pngWidth = f => { if (!existsSync(f)) return 0; const b = readFileSync(f); return b.subarray(1, 4).toString() === 'PNG' ? b.readUInt32BE(16) : 0; };
const LOOP = ['ojos', 'luna', 'medusas', 'anuncios'];
// Marcas de verdad que no pueden salir (las del cartel real y las que parodian los patrocinadores del juego).
const REAL = ['f1', 'formula 1', 'fórmula 1', 'formula one', 'amex', 'american express', 't-mobile', 'sphere', 'msg sphere', 'pirelli',
  'heineken', 'rolex', 'dhl', 'aramco', 'lenovo', 'crypto.com', 'etihad', 'emirates', 'salesforce', 'aws', 'qatar airways',
  'louis vuitton', 'tag heuer', 'paramount+', 'santander', 'mastercard', 'allianz', 'monster', 'shell', 'gulf', 'visa', 'castrol',
  'uber', 'bose', 'tommy hilfiger'];
const car = (id, pos, x, y, code, number, color, accent) => ({ id, currentPosition: pos, worldX: x, worldY: y, trackT: 0, driver: { code, number, name: code }, team: { color, accentColor: accent, name: 'Equipo' } });

export default async function run({ server, assert, test }) {
  if (!existsSync('src/scene3d/sphereScreen.ts')) {
    assert(false, 'LU7: existe src/scene3d/sphereScreen.ts (la pantalla de la esfera de Las Vegas)', 'falta');
    return;
  }
  const THREE = await server.ssrLoadModule('three');
  const { SphereScreen, sphereProgram, SPHERE_LOOP, SPHERE_SPONSORS, SPHERE_COLORS, WINNER_SECONDS } = await server.ssrLoadModule('/src/scene3d/sphereScreen.ts');
  const { SPONSORS } = await server.ssrLoadModule('/src/scene3d/sponsors.ts');
  const { sceneryFor } = await server.ssrLoadModule('/src/scene3d/scenery.ts');
  const { OFFICIAL_CIRCUITS } = await server.ssrLoadModule('/src/data/circuits.ts');
  const { RaceSimulation } = await server.ssrLoadModule('/src/simulation/RaceSimulation.ts');
  const W = (x, y, z) => new THREE.Vector3(x, z, y);
  const hex = c => '#' + c.getHexString();

  await test('LU7.1: solo en Las Vegas, la parte luminosa de la esfera es la pantalla, sin llamadas de dibujo nuevas', () => {
    const withSphere = [];
    for (const id of Object.keys(OFFICIAL_CIRCUITS)) {
      const items = sceneryFor(new RaceSimulation(id).activeTrack, id).items;
      if (items.some(it => it.model === 'esfera')) withSphere.push(id);
    }
    const scene = src('src/scene3d/RaceScene3D.ts');
    // La pantalla sustituye al material «led» de la misma malla (no añade mallas) y la escena la anima en cada fotograma.
    const swap = /it\.model === 'esfera' && named\.name === 'led'/.test(scene) && /new SphereScreen\(/.test(scene);
    const animated = /sphereScreen\?\.update\(/.test(scene);
    const screen = new SphereScreen();
    const isShader = screen.material?.isShaderMaterial === true && screen.material.name !== 'led';
    assert(withSphere.join() === 'las-vegas' && swap && animated && isShader,
      'LU7: la esfera solo está en Las Vegas y su parte luminosa pasa a ser una pantalla animada (el mismo objeto con otro material, sin llamadas de dibujo nuevas)',
      JSON.stringify({ withSphere, swap, animated, isShader }));
    screen.dispose();
  });

  await test('LU7.2: bucle de al menos 4 animaciones propias, de 10 a 40 s cada una, sin marcas reales', () => {
    const runs = [];
    let current = null, since = 0;
    for (let t = 0; t <= 900; t += 0.5) {
      const scene = sphereProgram({}, t).scene;
      if (scene !== current) { if (current !== null) runs.push({ scene: current, seconds: t - since }); current = scene; since = t; }
    }
    const inner = runs.slice(1); // la primera puede empezar a medias
    const seen = new Set(runs.map(r => r.scene));
    const durationsOk = inner.length >= 6 && inner.every(r => r.seconds >= 10 && r.seconds <= 40);
    const loopOk = LOOP.every(s => seen.has(s)) && [...seen].every(s => LOOP.includes(s)) && SPHERE_LOOP.length >= 4;
    const sponsorsOk = SPHERE_SPONSORS.length >= 4 && SPHERE_SPONSORS.every(s => SPONSORS.includes(s));
    const texts = [...SPHERE_SPONSORS, ...Object.values(SPHERE_COLORS).map(c => c.text ?? '')].map(s => String(s).toLowerCase().trim());
    const brands = texts.filter(s => REAL.includes(s));
    assert(durationsOk && loopOk && sponsorsOk && brands.length === 0,
      'LU7: sin nada que enseñar, la esfera pasa en bucle por ojos, luna, medusas y anuncios (de 10 a 40 s cada una), con los patrocinadores inventados del juego y ninguna marca real',
      JSON.stringify({ runs: runs.slice(0, 8), seen: [...seen], sponsorsOk, brands }));
  });

  await test('LU7.3: los ojos miran hacia el líder y lo siguen', () => {
    const screen = new SphereScreen();
    const sphere = new THREE.Object3D();
    sphere.position.copy(W(500, -300, 0));
    sphere.rotation.y = 0.7;
    sphere.updateMatrixWorld(true);
    const inv = sphere.matrixWorld.clone().invert();
    const expected = (x, y) => { const v = W(x, y, 0).applyMatrix4(inv); return Math.atan2(v.z, v.x); };
    const diff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) * 180 / Math.PI;
    const t0 = SPHERE_LOOP.findIndex(l => l.scene === 'ojos') >= 0 ? SPHERE_LOOP.slice(0, SPHERE_LOOP.findIndex(l => l.scene === 'ojos')).reduce((s, l) => s + l.seconds, 0) + 1 : 1;
    const errors = [];
    for (const [x, y] of [[900, -300], [500, 200], [100, -650]]) {
      screen.update({ cars: [car(1, 2, 0, 0, 'AAA', 1, '#ff0000', '#000000'), car(2, 1, x, y, 'LID', 7, '#00ff00', '#ffffff')], safetyCar: null, flag: 'green', fireworksSec: null }, t0, true, sphere);
      errors.push(+diff(screen.faceAzimuth(), expected(x, y)).toFixed(1));
    }
    assert(screen.scene === 'ojos' && errors.every(e => e <= 5),
      'LU7: en la animación de los ojos, la cara mira hacia el coche que va primero y lo sigue cuando se mueve (5° de error como mucho)',
      JSON.stringify({ scene: screen.scene, errors }));
    screen.dispose();
  });

  await test('LU7.4: al acabar, fuegos artificiales con el ganador, su número y los colores de su equipo', () => {
    const screen = new SphereScreen();
    const cars = [car(1, 2, 0, 0, 'SEG', 16, '#dc0000', '#ffeb00'), car(2, 1, 10, 0, 'NOR', 4, '#ff8000', '#47c7fc')];
    screen.update({ cars, safetyCar: null, flag: 'green', fireworksSec: 2 }, 50, true, null);
    const during = { scene: screen.scene, text: screen.winnerText, a: hex(screen.material.uniforms.uColA.value), b: hex(screen.material.uniforms.uColB.value) };
    screen.update({ cars, safetyCar: null, flag: 'green', fireworksSec: WINNER_SECONDS + 5 }, 50 + WINNER_SECONDS + 5, true, null);
    const after = screen.scene;
    assert(during.scene === 'ganador' && /NOR/.test(during.text) && /\b4\b/.test(during.text) && during.a === '#ff8000' && during.b === '#47c7fc' && WINNER_SECONDS >= 60 && LOOP.includes(after),
      'LU7: al cruzar la meta, la esfera enseña fuegos artificiales con el código y el número del ganador y los colores de su equipo durante un minuto o más, y luego vuelve el bucle',
      JSON.stringify({ during, after, WINNER_SECONDS }));
    screen.dispose();
  });

  await test('LU7.5: Safety Car y VSC en amarillo, bandera roja en rojo, por encima de todo; al acabar, vuelve el bucle', () => {
    const at = state => sphereProgram(state, 30).scene;
    const cases = {
      sc: at({ flag: 'sc' }), scCar: at({ safetyCarDeployed: true }), vsc: at({ flag: 'vsc' }), roja: at({ flag: 'red' }),
      rojaSobreSc: at({ flag: 'red', safetyCarDeployed: true }), scSobreGanador: at({ flag: 'sc', finishedSec: 3, winner: { code: 'NOR', number: 4, color: '#ff8000', accent: '#47c7fc' } }),
      verde: at({ flag: 'green' }), amarilla: at({ flag: 'yellow' }),
    };
    const colors = { sc: SPHERE_COLORS['safety-car']?.color, vsc: SPHERE_COLORS.vsc?.color, roja: SPHERE_COLORS['bandera-roja']?.color };
    const yellow = c => { const v = new THREE.Color(c); return v.r > 0.8 && v.g > 0.6 && v.b < 0.3; };
    const red = c => { const v = new THREE.Color(c); return v.r > 0.6 && v.g < 0.2 && v.b < 0.2; };
    const ok = cases.sc === 'safety-car' && cases.scCar === 'safety-car' && cases.vsc === 'vsc' && cases.roja === 'bandera-roja' && cases.rojaSobreSc === 'bandera-roja'
      && cases.scSobreGanador === 'safety-car' && LOOP.includes(cases.verde) && LOOP.includes(cases.amarilla)
      && yellow(colors.sc) && yellow(colors.vsc) && red(colors.roja);
    // En la pantalla: el color del fondo es el de la bandera mientras dura.
    const screen = new SphereScreen();
    screen.update({ cars: [], safetyCar: { isDeployed: false }, flag: 'red', fireworksSec: null }, 30, true, null);
    const onScreen = screen.scene === 'bandera-roja' && hex(screen.material.uniforms.uColA.value) === '#' + new THREE.Color(colors.roja).getHexString();
    screen.update({ cars: [], safetyCar: { isDeployed: false }, flag: 'green', fireworksSec: null }, 31, true, null);
    const back = LOOP.includes(screen.scene);
    assert(ok && onScreen && back,
      'LU7: con Safety Car o VSC la esfera se pone amarilla y con bandera roja, roja, mientras duran y por encima del bucle y del ganador; al acabar vuelve el bucle',
      JSON.stringify({ cases, colors, onScreen, back }));
    screen.dispose();
  });

  await test('LU7.6: sin subir texturas en cada fotograma, con el reloj de verdad, y una captura de cada animación', () => {
    const screen = new SphereScreen();
    const frame = { cars: [car(1, 1, 0, 0, 'NOR', 4, '#ff8000', '#47c7fc')], safetyCar: null, flag: 'green', fireworksSec: null };
    screen.update(frame, 10, true, null);
    const versions = () => Object.values(screen.material.uniforms).filter(u => u.value?.isTexture).map(u => u.value.version).join();
    const before = versions();
    for (let k = 1; k <= 30; k++) screen.update(frame, 10 + k / 30, true, null);
    const noUploads = versions() === before;
    const clock = screen.material.uniforms.uTime.value === 11;
    const scene = src('src/scene3d/RaceScene3D.ts');
    const realClock = /sphereScreen\?\.update\([^;]*performance\.now\(\)/.test(scene);
    const shots = [...LOOP, 'ganador', 'safety-car', 'vsc', 'bandera-roja'].map(s => [s, pngWidth(`docs/lu7/${s}.png`)]);
    const missing = shots.filter(([, w]) => w < 1200).map(([s]) => s);
    assert(noUploads && clock && realClock && missing.length === 0,
      'LU7: la animación se dibuja en la tarjeta gráfica sin subir texturas en cada fotograma, va con el reloj de verdad (suave a cualquier velocidad de carrera) y hay una captura de cada animación en docs/lu7/',
      JSON.stringify({ noUploads, clock, realClock, missing }));
    screen.dispose();
  });
}
