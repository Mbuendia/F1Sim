// El iPhone cerraba la página al entrar en una carrera libre («falla al intentar entrar en una carrera libre», el usuario,
// 26/12/2026, con vídeo en un iPhone 17 Pro). Allí una página no puede pasar de 2 GB, contando lo de la tarjeta gráfica, y la
// carrera pasaba. Contrato aprobado por el usuario el 26/12/2026:
//  1. Al vestir un coche solo se crean los rótulos que se ven: los apagados no ocupan memoria. Los que se ven, los de siempre.
//  2. Preguntar si el equipo puede con el 3D no deja ninguna vista abierta, se pregunte las veces que se pregunte.
//  3. Toda pantalla con 3D suelta su memoria gráfica al cerrarse, y lo que solo usa la vista 2D no se carga con la 3D (salvo que falle).
//  4. Lo pintado y ya subido a la tarjeta no se guarda dos veces: se suelta la copia. Lo que se vuelve a pintar o a subir, no.
//  5. Las liveries van a la mitad solo en el móvil; en el ordenador, enteras. Y en el editor y la ficha, enteras siempre.
//  6. Si el navegador quita la tarjeta, la escena se monta de nuevo. Si el sistema cierra la página en plena carrera, en el
//     móvil la siguiente entra en calidad baja y, si pasa otra vez, en 2D; salir, recargar o cambiar de aplicación no cuenta.
import { readFileSync, readdirSync } from 'node:fs';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { graphicsCard } from '../support/webgl.mjs';

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path), root = server.config.root.replace(/\\/g, '/');
  graphicsCard().install();
  const real = globalThis.document.createElement, made = [];
  globalThis.document.createElement = tag => { const e = real(tag); if (tag === 'canvas') made.push(e); return e; };

  await test('1: un coche solo lleva los rótulos que se ven', async () => {
    const { paintZones, splitNose, dressCar } = await load('/src/renderer/modelScene.ts'), { carLivery } = await load('/src/data/liveries.ts');
    const raw = readFileSync('public/models/f1-car-lod.glb'), gltf = await new Promise((done, fail) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parse(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), '', done, fail));
    await paintZones(gltf.scene); splitNose(gltf.scene);
    const decals = () => { const l = []; gltf.scene.traverse(o => { if (o.isMesh) for (const m of [o.material].flat()) if (/^decal/.test(m.name)) l.push(m); }); return l; };
    // Con cuatro patrocinadores (los equipos de hoy) y con uno (un equipo propio que empieza).
    const today = carLivery({ id: 'ferrari' }), wrong = [], counts = [];
    for (const livery of [today, { ...today, sponsors: today.sponsors.slice(0, 1) }]) {
      // La primera vez se dibuja la livery, que comparten los dos coches del equipo: se cuenta la segunda.
      dressCar(gltf.scene, livery, 16, '#ff0000')(); for (const m of decals()) m.map = null; made.length = 0;
      const undress = dressCar(gltf.scene, livery, 44, '#ff0000'), seen = decals().filter(m => m.visible), names = new Set(seen.map(m => m.name));
      if (!livery.art || !names.has('decal_nose') || seen.some(m => !m.map?.image)) wrong.push([...names].join(', '));
      counts.push([made.length, names.size]); undress();
    }
    assert(!wrong.length, 'Memoria: los rótulos que se ven (los dorsales) siguen puestos', wrong.join(' | '));
    assert(counts.every(([drawn, seen]) => drawn <= seen), 'Memoria: los rótulos apagados no ocupan memoria', counts.map(([drawn, seen]) => `${drawn} dibujos para ${seen} a la vista`).join(' | '));
  });

  await test('2: preguntar por el 3D no deja nada abierto', async () => {
    const { supportsWebGL } = await load('/src/components/CarShowcase.tsx'); let open = 0;
    globalThis.document.createElement = tag => (tag !== 'canvas' ? real(tag) : { getContext: () => { open++; return { getExtension: name => (name === 'WEBGL_lose_context' ? { loseContext: () => { open--; } } : null) }; } });
    const answers = Array.from({ length: 10 }, () => supportsWebGL());
    assert(answers.every(Boolean) && open === 0, 'Memoria: diez preguntas, ninguna vista abierta', `quedan ${open} abiertas`);
  });

  await test('3: cada pantalla suelta lo suyo', () => {
    const files = readdirSync(`${root}/src`, { recursive: true }).map(f => f.replace(/\\/g, '/')).filter(f => /\.tsx?$/.test(f) && !f.startsWith('dev/')), text = f => readFileSync(`${root}/src/${f}`, 'utf8');
    const keep = files.filter(f => /new (THREE\.)?WebGLRenderer\(/.test(text(f)) && !/\.forceContextLoss\(\)/.test(text(f)));
    assert(!keep.length, 'Memoria: toda pantalla con 3D suelta su memoria gráfica al cerrarse', keep.join(', '));
    const effects = text('components/RaceCanvas.tsx').split('useEffect(').slice(1), of = what => effects.find(e => e.includes(what)) ?? '';
    assert([of('buildCarSprites('), of('TrackLayerGL.create(')].every(e => /if \(!flat\b[^\n]*return;/.test(e.slice(0, 300)) && /\}, \[[^\]]*\bflat\b[^\]]*\]\);/.test(e)) && (of("import('../scene3d/RaceScene3D')").match(/setFlat\(true\)/g) ?? []).length === 2,
      'Memoria: con la vista 3D no se cargan las fotos ni la pista de la 2D, y si la 3D falla sí');
  });

  // Una escena de verdad, con tres carteles: uno que se pinta una vez, uno que se repinta y dos que comparten dibujo.
  const stage = async rebuild => {
    globalThis.document.createElement = real; const card = graphicsCard().install(), THREE = await load('three'), { RaceScene3D } = await load('/src/scene3d/RaceScene3D.ts'), { lienzo } = await load('/src/scene3d/world/pieces.ts');
    const scene = RaceScene3D.create(true), root = new THREE.Group(), show = map => { root.add(new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.MeshBasicMaterial({ map }))); };
    const once = lienzo(512, 256, () => {}), live = lienzo(512, 256, () => {}), pair = lienzo(512, 256, () => {}), twin = pair.clone(); live.userData.once = false; twin.wrapS = THREE.ClampToEdgeWrapping; twin.needsUpdate = true;
    const drawn = [once, live, pair].map(t => t.image); for (const t of [once, live, pair, twin]) show(t); scene.addPreRace(root);
    // La tarjeta simulada no pide las texturas al pintar: se suben a mano, como hace la escena con las liveries.
    const upload = (...l) => { for (const t of l) scene.renderer.initTexture(t); }; upload(once, live, pair);
    let rebuilt = 0; if (rebuild) scene.onRebuild = () => { rebuilt++; };
    const paint = (n = 130) => { let draws = 0; for (let i = 0; i < n; i++) { card.nextFrame(); scene.render({ cars: [], safetyCar: null, view: { position: { x: 0, y: -12, z: 5 }, target: { x: 0, y: 0, z: 0 }, fov: 45 }, sun: { azimuth: 1, elevation: 0.8, night: false, intensity: 1 }, shadowRadius: 80, raceTimeSec: i / 60 }, 800, 450, 1); draws += card.frame.draws.length; } return draws; };
    return { card, paint, late: () => upload(twin), sizes: () => drawn.map(c => c.width), rebuilt: () => rebuilt };
  };

  await test('4 y 6: las copias de lo ya subido se sueltan, y sin tarjeta se monta de nuevo', async () => {
    const a = await stage(true); a.paint(); const first = a.sizes(); a.late(); a.paint(); const then = a.sizes();
    assert(first[0] === 0, 'Memoria: lo pintado una vez suelta su copia al estar en la tarjeta', String(first)); assert(first[1] === 512 && then[1] === 512, 'Memoria: lo que se repinta conserva su dibujo');
    assert(first[2] === 512 && then[2] === 0, 'Memoria: un dibujo compartido espera a que suban los dos', `${first[2]} y ${then[2]}`);
    a.card.screen.dispatch('webglcontextlost'); a.card.screen.dispatch('webglcontextrestored');
    assert(a.rebuilt() === 1 && a.paint(5) === 0, 'Memoria: si el navegador quita la tarjeta, pide montar la escena de nuevo y mientras no pinta', String(a.rebuilt()));
    const b = await stage(false); b.paint(); assert(b.sizes().every(w => w === 512), 'Memoria: quien no sabe montarla de nuevo no suelta nada', String(b.sizes()));
  });

  await test('5: las liveries, a la mitad solo en el móvil', async () => {
    const { liveryTextures } = await load('/src/renderer/liveryPaint.ts'), { carLivery } = await load('/src/data/liveries.ts'), { art } = carLivery({ id: 'ferrari' }), f = { x0: -2.8, x1: 2.8, xr: -1.6, xf: 1.9, top: 1, half: 1 };
    const size = own => { const t = liveryTextures('prueba', art, f, own); return [t.sideR, t.sideL, t.top].map(x => `${x.image.width}x${x.image.height}${x.userData.once ? ' suelta' : ''}`).join(' '); }, all = t => [t, t, t].join(' ');
    assert(size({ textures: new Map(), half: true }) === all('1024x256 suelta') && size({ textures: new Map(), half: false }) === all('2048x512 suelta') && size() === all('2048x512'), 'Memoria: en la carrera del móvil, a la mitad; en la del ordenador y en las fichas, enteras', size());
    assert(/liveries\.half = browserDevice\(\)\.mobile;/.test(readFileSync(`${root}/src/scene3d/RaceScene3D.ts`, 'utf8')), 'Memoria: lo decide que sea un móvil, no la calidad');
  });

  await test('6: la red de seguridad del móvil', async () => {
    const { raceGuard } = await load('/src/settings/raceGuard.ts'), box = new Map(), storage = { getItem: k => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) }; let day = 0; const page = () => raceGuard(storage, () => day * 864e5);
    const calm = [page().fallback()]; page().watch('medio'); page().rest(); calm.push(page().fallback()); page().rest(); calm.push(page().fallback());
    page().watch('medio'); const one = page().fallback(), same = page().fallback(); page().watch('bajo'); const two = page().fallback(); page().watch('bajo'); page().rest(); const kept = page().fallback(); day = 8; const later = page().fallback();
    assert(calm.every(x => x === null), 'Memoria: salir de la carrera, recargar o cambiar de aplicación no cuenta', String(calm)); assert(one === 'bajo' && same === 'bajo' && two === '2d' && kept === '2d' && later === null, 'Memoria: si el sistema cierra la página en carrera, la siguiente entra en baja y luego en 2D, y a la semana se olvida', [one, same, two, kept, later].join(' '));
    const broken = raceGuard({ getItem: () => 'x{', setItem: () => { throw new Error('lleno'); } }); broken.watch('medio'); broken.rest(); assert(broken.fallback() === null && raceGuard(null).fallback() === null, 'Memoria: sin almacenamiento, lo de siempre');
    const effect = readFileSync(`${root}/src/components/RaceCanvas.tsx`, 'utf8').split('useEffect(').find(e => e.includes("import('../scene3d/RaceScene3D')"));
    assert(/raceGuard\(phone \? /.test(effect) && /setting === 'auto' && guard\.fallback\(\)/.test(effect) && ['visibilitychange', 'pagehide'].every(e => effect.includes(`addEventListener('${e}'`) && effect.includes(`removeEventListener('${e}'`)), 'Memoria: solo en el móvil y con la calidad en automático');
  });
}
