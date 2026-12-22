// MD20 — Escenas 3D de los eventos (Sprint 17). Contrato aprobado por el usuario el 30/11/2026 («Sí, adelante», opción A):
//  1. Cada tipo de evento, la rueda de prensa, la votación y la silly season tienen su escena 3D, y ninguna pantalla del
//     Desafío queda sin escena o sin imagen con capas.
//  2. Cada escena en su .glb, que se baja la primera vez y no cuenta en la instalación (dentro de 11.310 KB; [AV3, autorizado por el usuario el 18/12/2026 («Sí, a 11.310 KB»)] antes, 9.843; [AV2, autorizado por el usuario el 18/12/2026 («Si» a subirlo a 9.843 KB)] antes, 9.645; [AV1, autorizado por el usuario el 18/12/2026 («Sí, a 9.645 KB»)] antes, 9.640; [GP6, autorizado por el usuario el 18/12/2026 («Sí a todo»)] antes, 9.622; [GP5, autorizado por el usuario el 17/12/2026 («Sí, apruébalos»)] antes, 9.604; [NB1, autorizado por el usuario el 17/12/2026 («Sí, a 9.604 KB»)] antes, 9.596; [GP4, autorizado por el usuario el 17/12/2026 («sube el limite de instalaccion»)] antes, 9.582; [GP3, autorizado por el usuario el 12/12/2026 («Sí, a 9.582 KB»)] antes, 9.566; [GP2, autorizado por el usuario el 11/12/2026 («Sí, a 9.566 KB»)] antes, 9.551; [GP1, autorizado por el usuario el 11/12/2026 («Sí, a 9.551 KB»)] antes, 9.540; [PW7, autorizado por el usuario el 11/12/2026 («Sí, a 9.540 KB»)] antes, 9.520; [PW6, autorizado por el usuario el 11/12/2026 («Sí, a 9.520 KB»)] antes, 9.510; [PW5, autorizado por el usuario el 10/12/2026 («Sí, a 9.510 KB»)] antes, 9.500; [PW2, autorizado por el usuario el 10/12/2026 («Sí, a 9.500 KB»)] antes, 9.160; [LU7, autorizado por el usuario el 09/12/2026 («Sí, a 9.160 KB»)] antes, 9.150), con tope de
//     tamaño y triángulos y solo nombres de parodia.
//  3. Cada escena tiene su recorrido de cámara, que acaba siempre en el mismo encuadre; con «reducir movimiento» sale quieta.
//  4. Con calidad baja o sin 3D sale la imagen con capas, con el mismo encuadre y el texto legible.
//  5. Al salir se libera el 3D, el rendimiento de la carrera no cambia y TL6, MD4, MD5, MD12 y MD19 siguen pasando.
//  6. En el juego, capturas de escritorio y móvil en docs/md20/, también del respaldo, con su explicación.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

/** Lee el JSON de un .glb. */
function glbJson(file) {
  const b = readFileSync(file);
  const len = b.readUInt32LE(12);
  return { json: JSON.parse(b.subarray(20, 20 + len).toString('utf8')), size: b.length };
}

export default async function run({ server, assert, test }) {
  const S = await server.ssrLoadModule('/src/data/challengeScenes.ts');
  const perks = src('src/data/perks.ts');
  const { realBrandIn } = await server.ssrLoadModule('/src/data/teamIdentity.ts');
  const { TEAMS } = await server.ssrLoadModule('/src/data/teams.ts');
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const ids = Object.keys(S.CHALLENGE_SCENES);
  const realtime = ids.filter(id => S.CHALLENGE_SCENES[id].realtime);

  await test('MD20.1: cada pantalla tiene su escena', () => {
    // Los tipos de evento de MD5 (scene: '...') tienen todos su escena 3D.
    const eventScenes = [...new Set([...perks.matchAll(/scene: '([a-z]+)'/g)].map(m => m[1]))];
    const events = eventScenes.length >= 4 && eventScenes.every(t => S.SCREEN_SCENES.evento[t] && S.CHALLENGE_SCENES[S.SCREEN_SCENES.evento[t]].realtime);
    const big = ['prensa', 'federacion', 'sillySeason'].every(k => S.CHALLENGE_SCENES[S.SCREEN_SCENES[k]].realtime);
    const fiveLive = same(realtime.sort(), ['juntas', 'pista', 'prensa', 'tunel', 'voto']);
    // Las pantallas del Desafío con fondo, y los pasos del invierno, llevan la escena.
    const screens = { ChallengeEventScreen: 'SCREEN_SCENES.evento', ChallengePressScreen: '"prensa"', ChallengeDecisionScreen: '"garaje"', ChallengeCollectionScreen: '"vitrina"',
      ChallengeEndScreen: '"despido"', ChallengeStartScreen: '"juntas"', PreseasonScreen: '"pista"', ChallengeFederation: '"voto"', ChallengeSillySeason: '"pista"' };
    const placed = Object.entries(screens).filter(([f, scene]) => { const code = src(`src/components/${f}.tsx`); return !(code.includes('<ChallengeScene scene=') && code.includes(scene.replace(/"/g, '"'))); }).map(([f]) => f);
    // Ningún fondo del Desafío se queda solo con su imagen plana.
    const flat = readdirSync('src/components').filter(f => /\.tsx$/.test(f)).filter(f => { const c = src(`src/components/${f}`); return /desafio\/[a-z]+\.webp/.test(c) && /className=\{[^}]*stage[^}]*\} aria-hidden="true" \/>/.test(c); });
    const files = ids.every(id => existsSync(`public/${S.layerFiles(id).fondo}`) && existsSync(`public/${S.layerFiles(id).frente}`)) && realtime.every(id => existsSync(`public/${S.sceneFile(id)}`));
    assert(events && big && fiveLive && !placed.length && !flat.length && files, 'MD20: cada tipo de evento, la rueda de prensa, la votación y la silly season tienen su escena 3D, y todas las pantallas del Desafío llevan su escena o sus capas',
      JSON.stringify({ eventScenes, events, big, realtime, placed, flat, files }));
  });

  await test('MD20.2: los modelos', () => {
    const stats = realtime.map(id => {
      const { json, size } = glbJson(`public/${S.sceneFile(id)}`);
      const tris = json.meshes.reduce((sum, m) => sum + m.primitives.reduce((t, p) => t + (p.indices !== undefined ? json.accessors[p.indices].count / 3 : json.accessors[p.attributes.POSITION].count / 3), 0), 0);
      // Los ids internos de los equipos (voto_mclaren, md_eq_ferrari…) no se ven: solo cuenta lo que se lee.
      const internal = new RegExp(`(${Object.keys(TEAMS).join('|')})`, 'g');
      const names = [...(json.nodes ?? []), ...(json.materials ?? []), ...(json.meshes ?? [])].map(n => (n.name ?? '').replace(internal, '')).join(' ');
      return { id, kb: Math.round(size / 1024), tris: Math.round(tris), camera: (json.cameras ?? []).length === 1, meshopt: (json.extensionsUsed ?? []).includes('EXT_meshopt_compression'), names };
    });
    const capped = stats.every(st => st.kb <= 300 && st.tris <= 40000 && st.camera && st.meshopt);
    const layers = ids.flatMap(id => Object.values(S.layerFiles(id))).map(f => ({ f, kb: Math.round(statSync(`public/${f}`).size / 1024) }));
    const light = layers.every(l => l.kb <= 120);
    // Todo en desafio/: se baja la primera vez que hace falta (no entra en la instalación).
    const offline = src('scripts/vite-offline.mjs');
    const lazy = /f\.startsWith\('desafio\/'\)/.test(offline) && ids.every(id => S.sceneFile(id).startsWith('desafio/') && S.layerFiles(id).fondo.startsWith('desafio/'));
    const budget = JSON.parse(src('docs/perf/presupuesto.json')).limits.offlineCoreKB === 11375; // [AV5, autorizado por el usuario el 22/12/2026 («Sí, a 11.375 KB»)] antes, 11.348; [AV4, autorizado por el usuario el 19/12/2026 («Sí, súbelos»)] antes, 11.310; [AV3, autorizado por el usuario el 18/12/2026 («Sí, a 11.310 KB»)] antes, 9.843; [AV2, autorizado por el usuario el 18/12/2026 («Si» a subirlo a 9.843 KB)] antes, 9.645; [AV1, autorizado por el usuario el 18/12/2026 («Sí, a 9.645 KB»)] antes, 9.640; [GP6, autorizado por el usuario el 18/12/2026 («Sí a todo»)] antes, 9.622; [GP5, autorizado por el usuario el 17/12/2026 («Sí, apruébalos»)] antes, 9.604; [NB1, autorizado por el usuario el 17/12/2026 («Sí, a 9.604 KB»)] antes, 9.596; [GP4, autorizado por el usuario el 17/12/2026 («sube el limite de instalaccion»)] antes, 9.582; [GP3, autorizado por el usuario el 12/12/2026 («Sí, a 9.582 KB»)] antes, 9.566; [GP2, autorizado por el usuario el 11/12/2026 («Sí, a 9.566 KB»)] antes, 9.551; [GP1, autorizado por el usuario el 11/12/2026 («Sí, a 9.551 KB»)] antes, 9.540; [PW7, autorizado por el usuario el 11/12/2026 («Sí, a 9.540 KB»)] antes, 9.520; [PW6, autorizado por el usuario el 11/12/2026 («Sí, a 9.520 KB»)] antes, 9.510; [PW5, autorizado por el usuario el 10/12/2026 («Sí, a 9.510 KB»)] antes, 9.500; [PW2, autorizado por el usuario el 10/12/2026 («Sí, a 9.500 KB»)] antes, 9.160; [LU7, autorizado por el usuario el 09/12/2026 («Sí, a 9.160 KB»)] antes, 9.150
    // Solo nombres de parodia (los carteles de la sala de prensa, la pantalla de la federación…).
    const script = src('scripts/blender/md-maquetas.py') + src('scripts/blender/md20-escenas.py');
    const texts = [...script.matchAll(/'([A-ZÁÉÍÓÚÑ0-9 ·.]{6,})'/g)].map(m => m[1]);
    const parody = stats.every(st => !realBrandIn(st.names)) && texts.every(t => !realBrandIn(t)) && !/\b(Ferrari|Mercedes|Red Bull|McLaren|Pirelli|Shell|Rolex)\b/.test(stats.map(s => s.names).join(' '));
    assert(capped && light && lazy && budget && parody, 'MD20: cada escena 3D va en su .glb comprimido (300 KB y 40.000 triángulos como mucho, con su cámara) y sus capas en webp (120 KB como mucho), todo en desafio/, que se baja la primera vez y no cuenta en la instalación; solo nombres de parodia',
      JSON.stringify({ stats: stats.map(({ names, ...rest }) => rest), layers, lazy, budget, parody }));
  });

  await test('MD20.3: el recorrido de la cámara', () => {
    const final = { position: [3.6, 2.3, 6.6], target: [0.2, 1.8, -5] };
    const runs = realtime.map(id => {
      const intro = S.CHALLENGE_SCENES[id].intro;
      const at = t => S.introCamera(t, final, intro);
      const d = t => Math.hypot(...at(t).position.map((v, i) => v - final.position[i]));
      const path = [0, 1, 2, 3, 4].map(d);
      return { id, starts: d(0) > 0.5, closer: path.every((v, i) => i === 0 || v < path[i - 1]), ends: same(at(S.INTRO_SECONDS), final) && same(at(60), final), target: same(at(0).target, final.target) };
    });
    const paths = runs.every(r => r.starts && r.closer && r.ends && r.target) && new Set(realtime.map(id => JSON.stringify(S.CHALLENGE_SCENES[id].intro))).size === realtime.length;
    const three = src('src/renderer/challengeScene3d.ts'), comp = src('src/components/ChallengeScene.tsx'), css = src('src/components/ChallengeScene.module.css');
    // Con «reducir movimiento»: la cámara va directa al final, las capas no se mueven y no hay corte animado.
    const reduced = /const t = options\.reduced \? INTRO_SECONDS :/.test(three) && /reduced: reducedMotion\(\)/.test(comp) && /if \(!root \|\| reducedMotion\(\)\) return;/.test(comp)
      && /@media \(prefers-reduced-motion: reduce\) \{[\s\S]*\.scene \{ animation: none; \}/.test(css);
    // La cámara final es la de Blender (la misma de las capas).
    const blender = /gltf\.cameras\[0\]/.test(three);
    assert(paths && reduced && blender, 'MD20: cada escena entra con su recorrido de cámara, que se acerca y acaba siempre en el encuadre de Blender; con «reducir movimiento» sale quieta en ese encuadre',
      JSON.stringify({ runs, reduced, blender }));
  });

  await test('MD20.4: el respaldo con capas', async () => {
    const { ChallengeScene, sceneMode } = await server.ssrLoadModule('/src/components/ChallengeScene.tsx');
    const modes = sceneMode('prensa', true, 'alto') === '3d' && sceneMode('prensa', true, 'medio') === '3d' && sceneMode('prensa', true, 'bajo') === 'capas'
      && sceneMode('voto', false, 'alto') === 'capas' && sceneMode('garaje', true, 'alto') === 'capas';
    // Sin 3D (como en el servidor), las dos capas de la escena.
    const html = renderToStaticMarkup(createElement(ChallengeScene, { scene: 'tunel' }));
    const layered = /data-mode="capas"/.test(html) && html.includes('desafio/capas/tunel-fondo.webp') && html.includes('desafio/capas/tunel-frente.webp') && !/<canvas/.test(html);
    // Mismo encuadre: las capas se renderizan con la cámara de la escena antes de pasarla al juego, que la exporta tal cual.
    const script = src('scripts/blender/md20-escenas.py');
    const framing = /out\.update\(render_layers\(sc, sid, near\)\)\n    if glb and realtime:\n        to_realtime\(sc\)/.test(script) && /export_cameras=True/.test(script);
    // El texto, legible: el degradado oscuro de cada pantalla sigue por encima de la escena.
    const css = ['ChallengePerks', 'ChallengePressScreen', 'ChallengeDecisionScreen'].every(f => /\.stage::after \{ content: '';[^}]*linear-gradient/.test(src(`src/components/${f}.module.css`)));
    const banners = ['ChallengeFederation', 'ChallengeSillySeason'].every(f => /\.banner::after \{[^}]*linear-gradient/.test(src(`src/components/${f}.module.css`)));
    assert(modes && layered && framing && css && banners, 'MD20: con la calidad baja o sin 3D sale la imagen con dos capas de Blender, con el mismo encuadre que la escena 3D y el degradado que deja el texto legible',
      JSON.stringify({ modes, layered, framing, css, banners }));
  });

  await test('MD20.5: se libera y no toca la carrera', () => {
    const three = src('src/renderer/challengeScene3d.ts'), comp = src('src/components/ChallengeScene.tsx');
    const freed = ['cancelAnimationFrame(frame)', 'observer?.disconnect()', 'geometry?.dispose()', 'composer?.dispose()', 'renderer.dispose()', 'renderer.forceContextLoss()', 'renderer.domElement.remove()'].every(x => three.includes(x))
      && /return \(\) => \{ cancelled = true; dispose\?\.\(\); \};/.test(comp);
    // Se dibuja solo durante la entrada: después, solo al cambiar de tamaño.
    const idle = /if \(t >= INTRO_SECONDS\) return;/.test(three);
    // La carrera ni la importa.
    const race = ['src/components/RaceCanvas.tsx', 'src/scene3d/RaceScene3D.ts', 'src/simulation/RaceSimulation.ts'].every(f => !/challengeScene|ChallengeScene/.test(src(f)));
    const catalog = src('tests/catalog.mjs');
    const neighbours = ['season-presentation-tl6', 'dilemmas-md4', 'perks-md5', 'votes-md12', 'press-md19', 'scenes-md20'].every(id => catalog.includes(`"id": "${id}"`));
    assert(freed && idle && race && neighbours, 'MD20: al salir de la escena se libera todo (también el contexto 3D), solo se dibuja durante la entrada, la carrera no la usa y TL6, MD4, MD5, MD12 y MD19 siguen en la suite',
      JSON.stringify({ freed, idle, race, neighbours }));
  });

  await test('MD20.6: capturas y explicación', () => {
    const shots = ['evento-escritorio.png', 'prensa-escritorio.png', 'votacion-escritorio.png', 'silly-escritorio.png', 'evento-movil.png', 'respaldo-escritorio.png', 'respaldo-movil.png'].map(f => `docs/md20/${f}`);
    const shotsOk = shots.every(f => existsSync(f) && statSync(f).size > 20000);
    const doc = existsSync('docs/md20-escenas-3d.md') && /Probado en el juego/.test(src('docs/md20-escenas-3d.md'));
    assert(shotsOk && doc, 'MD20: capturas en escritorio y móvil, también del respaldo con capas (docs/md20/), con su explicación',
      JSON.stringify({ doc, shots: shots.map(f => [f, existsSync(f)]) }));
  });
}
