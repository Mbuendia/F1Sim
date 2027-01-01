// AV3 — Música con ACE-Step 1.5 (Sprint 21). Contrato aprobado por el usuario el 18/12/2026 («Electrónica, sí a todo»),
// con la maqueta de escucha docs/design/av3-musica/index.html: estilo electrónico (después, más EDM, más rítmico y más
// rápido), AAC estéreo a 96 kbps, «Música» en Ajustes con Apagada, Baja (por defecto) y Alta, y sin música en carrera.
//  1. Pistas: cuatro (menú, previa, podio y final de temporada) en public/audio/musica/, AAC estéreo, 1.800 KB o menos en
//     total; cada una con su bucle dentro del archivo y su crédito (ACE-Step 1.5, MIT, indicación y semilla), que sale en
//     los créditos de Ajustes.
//  2. Volumen propio: se guarda aparte en f1_music_level con los niveles 0; 0,4 y 1 (Apagada, Baja y Alta; Baja por
//     defecto) y sale en Ajustes junto al del sonido.
//  3. Sin sonido no hay música: con el sonido apagado o la música en Apagada, sin una interacción previa del jugador, con
//     la página oculta o en carrera, ni se carga el reproductor, ni se crea el contexto de audio, ni se pide ninguna pista.
//  4. Cada pantalla su pista: menú (y el resto de pantallas de gestión), previa, podio y final de temporada; la carrera,
//     sin música; al cambiar de pantalla, fundido de 1,5 s; con la página oculta se calla.
//  5. Carga aparte: el reproductor va en su propio trozo de código (import dinámico) y el paquete principal sigue con su
//     límite de 85 KB.
//  6. Lo demás no cambia: el motor de carrera, sus vistas y los sonidos de hoy (sounds.ts, AudioEngine.ts y su test).
//  7. Instalación: la música va en la instalación, con su cifra medida. [22/12/2026, autorizado por el usuario («o mejor quitalo»)] la instalación ya no tiene límite; antes, «el límite sube con la cifra medida».
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const sha = parts => { const h = createHash('sha256'); for (const p of parts) h.update(p); return h.digest('hex'); };
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(d => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name).replace(/\\/g, '/')]));
const memory = (init = {}) => { const m = new Map(Object.entries(init)); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
const SCENES = ['menu', 'previa', 'podio', 'final'];
const FADE = 1.5;
const box = (bytes, type) => bytes.indexOf(Buffer.from(type, 'latin1'));

/**
 * Contextos de audio simulados (uno nuevo cada vez que se pide): cuentan lo que se crea, suspende y cierra; cada ganancia
 * apunta sus cambios con su hora; cada fuente, cómo arranca, a qué se conecta y cuándo se para.
 */
function contexts() {
  const log = { created: 0, suspended: 0, resumed: 0, closed: 0, sources: [], gains: [], all: [] };
  const create = () => {
    log.created++;
    const param = value => { const p = { value, events: [],
      setValueAtTime(v, t) { p.events.push(['set', v, t]); p.value = v; }, linearRampToValueAtTime(v, t) { p.events.push(['ramp', v, t]); p.value = v; },
      setTargetAtTime(v, t) { p.events.push(['target', v, t]); p.value = v; }, exponentialRampToValueAtTime(v, t) { p.events.push(['ramp', v, t]); p.value = v; },
      cancelScheduledValues(t) { p.events.push(['cancel', 0, t]); }, cancelAndHoldAtTime(t) { p.events.push(['cancel', 0, t]); } }; return p; };
    const context = {
      currentTime: 10, state: 'running', destination: { id: 'salida' },
      createGain: () => { const g = { context: null, gain: param(1), out: null, connect(t) { g.out = t; return t; }, disconnect() { g.out = null; } }; g.context = context; log.gains.push(g); return g; },
      createBufferSource: () => { const s = { context, buffer: null, loop: false, loopStart: 0, loopEnd: 0, out: null, started: null, stopped: null,
        connect(t) { s.out = t; return t; }, disconnect() { s.out = null; }, start(...args) { s.started = args; }, stop(t) { s.stopped = t ?? context.currentTime; } }; log.sources.push(s); return s; },
      decodeAudioData: async data => ({ url: new TextDecoder().decode(data), duration: 40 }),
      suspend: async () => { log.suspended++; context.state = 'suspended'; },
      resume: async () => { log.resumed++; context.state = 'running'; },
      close: async () => { log.closed++; context.state = 'closed'; },
    };
    log.all.push(context);
    return context;
  };
  return { log, create };
}

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const files = ['src/audio/music.ts', 'src/audio/musicTracks.ts', 'src/audio/MusicPlayer.ts'];
  const exists = files.every(f => existsSync(f));
  const missing = () => assert(false, 'AV3: existen el control de la música (music.ts), sus pistas (musicTracks.ts) y el reproductor (MusicPlayer.ts)', 'faltan');
  const U = exists ? await load('/src/audio/music.ts') : null;
  const T = exists ? await load('/src/audio/musicTracks.ts') : null;
  const P = exists ? await load('/src/audio/MusicPlayer.ts') : null;

  /** Un reproductor de prueba, cargado por el control como en el juego, con contextos y descargas simulados. */
  const rig = () => {
    const fake = contexts(), fetched = [];
    const loadFile = async url => { fetched.push(url); return new TextEncoder().encode(url).buffer; };
    const made = []; let loads = 0;
    const Testable = class extends P.MusicPlayer { constructor(base) { super(base, fake.create, loadFile); made.push(this); } };
    const music = U.musicLoader('/F1Sim/', async () => { loads++; return { MusicPlayer: Testable }; });
    return { fake, fetched, made, music, get loads() { return loads; } };
  };
  const fileOf = scene => T.MUSIC_TRACKS[scene].file;
  const asked = (fetched, scene) => fetched.filter(u => u.endsWith(`/${fileOf(scene)}`)).length;
  const playing = (fake, scene) => fake.log.sources.filter(s => s.started && s.stopped === null && s.buffer?.url?.endsWith(`/${fileOf(scene)}`));
  const master = (log, context) => log.gains.find(g => g.context === context && g.out === context.destination);
  const lastRamp = gain => [...gain.gain.events].reverse().find(e => e[0] === 'ramp');

  await test('AV3.1: cuatro pistas con su bucle y su crédito', async () => {
    if (!exists) return missing();
    const ids = Object.keys(T.MUSIC_TRACKS);
    assert(SCENES.every(id => ids.includes(id)) && ids.length === 4, 'AV3: hay cuatro pistas (menú, previa, podio y final de temporada)', ids.join(', '));
    assert(T.MUSIC_DIR === 'audio/musica/', 'AV3: las pistas están en public/audio/musica/', T.MUSIC_DIR);
    const paths = ids.map(id => `public/${T.MUSIC_DIR}${T.MUSIC_TRACKS[id].file}`);
    const absent = paths.filter(p => !existsSync(p));
    assert(absent.length === 0, 'AV3: cada pista está en public/audio/musica/', absent.join(', '));
    if (absent.length) return;
    const total = paths.reduce((sum, p) => sum + statSync(p).size, 0);
    assert(total <= 1800 * 1024, 'AV3: las cuatro pistas pesan 1.800 KB o menos en total', `${(total / 1024).toFixed(1)} KB`);
    const formats = ids.map(id => {
      const bytes = readFileSync(`public/${T.MUSIC_DIR}${T.MUSIC_TRACKS[id].file}`);
      const mp4a = box(bytes, 'mp4a'), mdhd = box(bytes, 'mdhd');
      const channels = mp4a > 0 ? bytes.readUInt16BE(mp4a + 4 + 6 + 2 + 8) : 0;
      const seconds = mdhd > 0 ? bytes.readUInt32BE(mdhd + 4 + 16) / bytes.readUInt32BE(mdhd + 4 + 12) : 0;
      return { id, ftyp: bytes.toString('latin1', 4, 8) === 'ftyp', channels, seconds: +seconds.toFixed(2), catalog: T.MUSIC_TRACKS[id].seconds };
    });
    assert(formats.every(f => f.ftyp && f.channels === 2 && Math.abs(f.seconds - f.catalog) < 0.15), 'AV3: cada pista es AAC estéreo (MP4) y dura lo que dice su ficha', JSON.stringify(formats));
    const tracks = ids.map(id => ({ id, ...T.MUSIC_TRACKS[id] }));
    const loops = tracks.every(t => t.loop && t.loop.start > 0 && t.loop.start < t.loop.end && t.loop.end <= t.seconds && t.loop.end - t.loop.start >= 10);
    assert(loops, 'AV3: cada pista repite un tramo de dentro del archivo, de 10 s o más', JSON.stringify(tracks.map(t => ({ id: t.id, loop: t.loop, seconds: t.seconds }))));
    const facts = tracks.every(t => /ACE-Step 1\.5/.test(t.model) && t.license === 'MIT' && Number.isInteger(t.seed) && typeof t.prompt === 'string' && /instrumental/i.test(t.prompt) && t.bpm > 0 && t.bars > 0);
    assert(facts, 'AV3: cada pista dice con qué se hizo (ACE-Step 1.5, licencia MIT), con su indicación (instrumental), semilla, tempo y compases', JSON.stringify(tracks.map(t => ({ id: t.id, model: t.model, license: t.license, seed: t.seed }))));
    const credits = T.musicCredits();
    assert(credits.length === 4 && tracks.every(t => credits.some(c => c.text.includes('ACE-Step 1.5') && c.text.includes('MIT') && c.text.includes(String(t.seed)) && c.text.includes(t.prompt))),
      'AV3: cada pista tiene su línea de créditos, con el modelo, la licencia, la semilla y la indicación', JSON.stringify(credits.map(c => c.label)));
    const settings = src('src/components/SettingsScreen.tsx');
    assert(/import\s*\{[^}]*\bmusicCredits\b[^}]*\}\s*from\s*'\.\.\/audio\/musicTracks'/.test(settings) && /musicCredits\(\)/.test(settings) && /Créditos de los sonidos/.test(settings),
      'AV3: los créditos de la música salen en Ajustes, con los de los sonidos');
  });

  await test('AV3.2: volumen propio de la música', async () => {
    if (!exists) return missing();
    assert(JSON.stringify(U.MUSIC_LEVELS) === '[0,0.4,1]' && JSON.stringify(U.MUSIC_LEVEL_LABEL) === '["Apagada","Baja","Alta"]' && U.MUSIC_STORAGE_KEY === 'f1_music_level',
      'AV3: la música tiene sus niveles (Apagada 0, Baja 0,4 y Alta 1) y se guarda aparte, en f1_music_level', JSON.stringify({ niveles: U.MUSIC_LEVELS, nombres: U.MUSIC_LEVEL_LABEL, clave: U.MUSIC_STORAGE_KEY }));
    const parsed = [null, '0', '1', '2', '5', '-1', 'x', '1.5'].map(v => U.parseMusicLevel(v));
    assert(JSON.stringify(parsed) === '[1,0,1,2,1,1,1,1]', 'AV3: sin elegir (o con un valor raro), la música va en Baja', JSON.stringify(parsed));
    const SettingsScreen = (await load('/src/components/SettingsScreen.tsx')).default;
    const radios = html => [...html.matchAll(/<input[^>]*name="ajustes-musica"[^>]*>/g)].map(m => ({ label: (m[0].match(/aria-label="([^"]*)"/) || [])[1], on: /\schecked=""/.test(m[0]) }));
    const fresh = renderToStaticMarkup(createElement(SettingsScreen, { onBack: () => {}, storage: memory() }));
    const stored = renderToStaticMarkup(createElement(SettingsScreen, { onBack: () => {}, storage: memory({ f1_music_level: '2' }) }));
    const fromApp = renderToStaticMarkup(createElement(SettingsScreen, { onBack: () => {}, storage: memory(), audio: { level: 2, labels: ['a', 'b', 'c'], onLevel: () => {}, credits: [], musicLevel: 0, onMusicLevel: () => {} } }));
    const r = [fresh, stored, fromApp].map(radios);
    const on = list => list.filter(x => x.on).map(x => x.label).join();
    assert(r.every(list => list.map(x => x.label).join('|') === 'Apagada|Baja|Alta') && /aria-label="Volumen de la música"/.test(fresh) && on(r[0]) === 'Baja' && on(r[1]) === 'Alta' && on(r[2]) === 'Apagada',
      'AV3: en Ajustes, «Volumen de la música» con Apagada, Baja y Alta; marca la guardada (Baja si no hay) o la que le pasa el juego', JSON.stringify(r));
    const app = src('src/App.tsx');
    assert(/localStorage\.setItem\(MUSIC_STORAGE_KEY/.test(app) && /parseMusicLevel\(localStorage\.getItem\(MUSIC_STORAGE_KEY\)\)/.test(app) && /musicLevel:\s*musicLevel/.test(app) && /onMusicLevel:\s*setMusicLevel/.test(app),
      'AV3: el juego lee y guarda el nivel de la música y se lo pasa a Ajustes');
  });

  await test('AV3.3: sin sonido no hay música', async () => {
    if (!exists) return missing();
    const r = rig();
    const nothing = () => r.loads === 0 && r.fake.log.created === 0 && r.fetched.length === 0;
    r.music.update({ scene: 'menu', volume: 0 }); await wait(5);
    const off = nothing();
    r.music.update({ scene: 'menu', volume: 0.4 }); await wait(5);
    const locked = nothing();
    r.music.update({ scene: 'menu', volume: 0 }); r.music.unlock(); await wait(5);
    const muted = nothing();
    r.music.update({ scene: null, volume: 0.4 }); await wait(5);
    const race = nothing();
    r.music.setHidden(true); r.music.update({ scene: 'menu', volume: 0.4 }); await wait(5);
    const hidden = nothing();
    assert(off && locked && muted && race && hidden,
      'AV3: con el sonido o la música apagados, sin una interacción del jugador, en carrera o con la página oculta, ni se carga el reproductor, ni se crea el contexto, ni se pide ninguna pista',
      JSON.stringify({ off, locked, muted, race, hidden, cargas: r.loads, contextos: r.fake.log.created, pedidos: r.fetched }));
    r.music.setHidden(false); await wait(10);
    const menu = playing(r.fake, 'menu');
    const ctx = r.fake.log.all[0], m = ctx && master(r.fake.log, ctx);
    assert(r.loads === 1 && r.fake.log.created === 1 && asked(r.fetched, 'menu') === 1 && r.fetched.every(u => u.startsWith(`/F1Sim/${T.MUSIC_DIR}`)) && r.fetched.length === 1,
      'AV3: al poder sonar se carga el reproductor una vez, se crea un contexto y se pide solo la pista del menú, de public/audio/musica/ con la base del juego', JSON.stringify({ cargas: r.loads, contextos: r.fake.log.created, pedidos: r.fetched }));
    const loop = T.MUSIC_TRACKS.menu.loop;
    assert(menu.length === 1 && menu[0].loop && Math.abs(menu[0].loopStart - loop.start) < 1e-6 && Math.abs(menu[0].loopEnd - loop.end) < 1e-6 && Math.abs((menu[0].started[1] ?? 0) - loop.start) < 1e-6,
      'AV3: la pista del menú suena en bucle, del principio al final de su tramo, empezando por el principio del tramo', JSON.stringify(menu.map(s => ({ loop: s.loop, a: s.loopStart, b: s.loopEnd, start: s.started }))));
    assert(m && Math.abs(m.gain.value - 0.4) < 1e-6, 'AV3: el volumen de la música es el que llega (sonido × música)', String(m?.gain.value));
    r.music.update({ scene: 'menu', volume: 1 }); await wait(5);
    assert(Math.abs(m.gain.value - 1) < 1e-6 && r.fake.log.created === 1 && playing(r.fake, 'menu').length === 1, 'AV3: al cambiar el volumen solo cambia la ganancia', String(m.gain.value));
    r.music.update({ scene: 'menu', volume: 0 }); await wait(5);
    const closed = r.fake.log.closed === 1 && playing(r.fake, 'menu').length === 0;
    r.music.update({ scene: 'menu', volume: 0.4 }); await wait(10);
    assert(closed && r.fake.log.created === 2 && asked(r.fetched, 'menu') === 1 && playing(r.fake, 'menu').length === 1,
      'AV3: al apagar la música se cierra su contexto; al encenderla otra vez se crea uno nuevo y la pista no se vuelve a pedir', JSON.stringify({ closed, contextos: r.fake.log.created, pedidos: r.fetched }));
    r.music.dispose(); await wait(5);
  });

  await test('AV3.4: cada pantalla su pista, la carrera sin música', async () => {
    if (!exists) return missing();
    const at = (view, extra = {}) => U.musicScene({ view, preRace: false, podium: false, seasonEnd: false, ...extra });
    const table = {
      landing: at('landing'), menu: at('menu'), home: at('home'), settings: at('settings'), saves: at('saves'), new: at('new'), report: at('report'), room: at('room'),
      desafio: at('desafio'), vitrina: at('vitrina'), cronica: at('cronica'), carrera: at('race'), previa: at('race', { preRace: true }), podio: at('race', { podium: true }),
      final: at('home', { seasonEnd: true }),
    };
    const expected = { landing: null, menu: 'menu', home: 'menu', settings: 'menu', saves: 'menu', new: 'menu', report: 'menu', room: 'menu', desafio: 'menu', vitrina: 'menu', cronica: 'menu',
      carrera: null, previa: 'previa', podio: 'podio', final: 'final' };
    assert(JSON.stringify(table) === JSON.stringify(expected), 'AV3: menú y pantallas de gestión con la del menú; la previa, el podio y el final de temporada con la suya; la carrera y la portada, sin música', JSON.stringify(table));
    const r = rig();
    r.music.unlock(); r.music.update({ scene: 'menu', volume: 1 }); await wait(10);
    const first = r.fake.log.all[0];
    const old = playing(r.fake, 'menu')[0];
    r.music.update({ scene: 'previa', volume: 1 }); await wait(10);
    const next = playing(r.fake, 'previa')[0];
    const fadeOut = old && lastRamp(old.out), fadeIn = next && lastRamp(next.out);
    const now = first.currentTime;
    assert(next && asked(r.fetched, 'previa') === 1 && fadeOut && fadeOut[1] === 0 && Math.abs(fadeOut[2] - (now + FADE)) < 0.06 && fadeIn && fadeIn[1] === 1 && Math.abs(fadeIn[2] - (now + FADE)) < 0.06
      && old.stopped !== null && old.stopped >= now + FADE - 1e-6 && old.stopped <= now + FADE + 0.3 && next.out !== old.out,
      'AV3: al pasar del menú a la previa, la del menú se funde a cero en 1,5 s y se para; la de la previa entra en 1,5 s', JSON.stringify({ fadeOut, fadeIn, parada: old?.stopped, ahora: now }));
    r.music.setHidden(true); await wait(5);
    const suspended = r.fake.log.suspended;
    r.music.setHidden(false); await wait(5);
    assert(suspended === 1 && r.fake.log.resumed === 1 && r.fake.log.created === 1, 'AV3: con la página oculta se calla (se suspende el contexto) y vuelve al mostrarse', JSON.stringify({ suspendidos: suspended, reanudados: r.fake.log.resumed }));
    r.music.update({ scene: null, volume: 1 }); await wait(10);
    const out = lastRamp(next.out);
    const fading = out && out[1] === 0 && Math.abs(out[2] - (now + FADE)) < 0.06 && r.fake.log.closed === 0;
    await wait(FADE * 1000 + 300);
    assert(fading && r.fake.log.closed === 1 && playing(r.fake, 'previa').length === 0,
      'AV3: al empezar la carrera la música se funde a cero en 1,5 s y luego se cierra su contexto', JSON.stringify({ fading, cerrados: r.fake.log.closed }));
    r.music.update({ scene: 'podio', volume: 1 }); await wait(10);
    const podio = playing(r.fake, 'podio');
    r.music.update({ scene: 'menu', volume: 1 }); await wait(10);
    r.music.update({ scene: 'final', volume: 1 }); await wait(10);
    assert(podio.length === 1 && r.fake.log.created === 2 && playing(r.fake, 'final').length === 1 && SCENES.every(s => asked(r.fetched, s) === 1),
      'AV3: tras la carrera, el podio suena con un contexto nuevo; menú y final de temporada después; cada pista se pide una sola vez', JSON.stringify({ contextos: r.fake.log.created, pedidos: r.fetched }));
    r.music.dispose(); await wait(10);
    assert(r.fake.log.sources.every(s => !s.started || s.stopped !== null) && r.fake.log.closed === 2, 'AV3: al cerrar el juego se para todo y se cierra el contexto', JSON.stringify({ cerrados: r.fake.log.closed }));
    const app = src('src/App.tsx');
    const wired = /musicScene\(\{\s*view:\s*currentView,\s*preRace:\s*[^,]*preRace[^,]*,\s*podium:\s*[^,]*isFinished[^,]*,\s*seasonEnd:\s*[^}]*seasonEnd[^}]*\}\)/.test(app)
      && /musicLoader\(import\.meta\.env\.BASE_URL\)/.test(app) && /music\.unlock\(\)/.test(app) && /music\.setHidden\(document\.hidden\)/.test(app)
      && /AUDIO_LEVELS\[audioLevel\]\s*\*\s*MUSIC_LEVELS\[musicLevel\]/.test(app) && /music\.dispose\(\)/.test(app);
    assert(wired, 'AV3: el juego le dice a la música la pantalla (previa, podio y final de temporada incluidos), el volumen (sonido × música), la interacción y si la página está oculta');
  });

  await test('AV3.5: la música va en su propio trozo', async () => {
    if (!exists) return missing();
    const isTypes = line => /^import\s+(type\s+)?\{\s*type\b[^}]*\}$/.test(line.split(' from ')[0]) || /^import\s+type\b/.test(line);
    const sources = walk('src').filter(f => /\.(ts|tsx)$/.test(f));
    const importers = name => sources.filter(f => src(f).split('\n').some(line => new RegExp(`^import\\s+[^;]*from\\s+['"][^'"]*/${name}['"]`).test(line) && !isTypes(line)));
    const player = importers('MusicPlayer'), tracks = importers('musicTracks');
    assert(player.length === 0 && /import\('\.\/MusicPlayer'\)/.test(src('src/audio/music.ts')) && tracks.every(f => f.endsWith('src/audio/MusicPlayer.ts') || f.endsWith('src/components/SettingsScreen.tsx')),
      'AV3: el reproductor va en su propio trozo (lo carga el control de la música con un import dinámico) y las pistas solo las importan el reproductor y Ajustes', JSON.stringify({ player, tracks }));
    const budget = JSON.parse(readFileSync('docs/perf/presupuesto.json', 'utf8'));
    assert(budget.limits.mainBundleKB === 85, 'AV3: el límite del paquete principal sigue en 85 KB (PF8.2 lo mide compilando)', String(budget.limits.mainBundleKB));
  });

  await test('AV3.6: el motor de carrera y los sonidos de hoy no cambian', async () => {
    const race = ['src/simulation/RaceSimulation.ts', 'src/simulation/RejoinModel.ts', 'src/simulation/TireModel.ts', 'src/simulation/Setup.ts', 'src/simulation/WeatherModel.ts', 'src/simulation/TrackTemperature.ts', 'src/simulation/WeatherForecast.ts',
      ...readdirSync('src/simulation/race').filter(f => f.endsWith('.ts')).sort().map(f => `src/simulation/race/${f}`)];
    const views = ['src/engine/RaceView.ts', 'src/engine/engineCore.ts', 'src/engine/engine.worker.ts', 'src/simulation/PowertrainModel.ts'];
    // [DC1, 01/01/2027] Huella nueva, con el visto bueno del usuario: la grúa retira el coche y el Safety Car se va con ella.
    // [DC5, 01/01/2027] Y otra, con el visto bueno del usuario («Sí, apruébalas»): los errores de pilotaje pasan a las curvas y se puede elegir cuántos hay (antes 2ce4e374…).
    assert(sha(race.map(src)) === '8bfe53c6a704aebaccc6ed6eaf11adc7b0cc12179793a4e278f62ca8ca7371c6' && sha(views.map(src)) === '0fb75e76182efd4bbf2afb5dbf4366ea7bc184cb9d33080c9257772c3dc7771d',
      'AV3: el motor de carrera y sus vistas no cambian');
    assert(sha([src('src/audio/sounds.ts')]) === '0d4b88718c4b606620b0d8af7d3cc59c7685a4c5de89da8e3bb1dfdf5fa43bab' && sha([src('tests/modules/audio-t416.mjs')]) === 'c01c08f243a6d9cfe05ce91154aa940feb9cfd4162cc76152f63356aea0bccdb'
      && sha([src('src/audio/AudioEngine.ts')]) === '4c21f9b495636cc5f55e044c247326e5b62a065730183d254ad8ee6c151bfd74',
      'AV3: los sonidos de hoy (sounds.ts), el motor de audio (AudioEngine.ts) y su test (T4.16) no cambian');
  });

  await test('AV3.7: la música va en la instalación, con su límite', async () => {
    if (!exists) return missing();
    const offline = src('scripts/vite-offline.mjs');
    const lazyLine = offline.split('\n').find(line => line.includes("? lazy : core")) ?? '';
    assert(lazyLine && !/audio\//.test(lazyLine), 'AV3: la música se guarda al instalar (no va entre lo que se guarda al usarse)');
    const budget = JSON.parse(readFileSync('docs/perf/presupuesto.json', 'utf8'));
    const note = budget.offline?.notaAV3 ?? ''; // como las demás notas de límite, en «offline»
    const figure = Number((note.match(/instalación medida es de ([\d.]+) KB/) || [])[1]?.replace(/\./g, ''));
    // [22/12/2026, autorizado por el usuario («o mejor quitalo»)] la instalación ya no tiene límite.
    assert(/música/i.test(note) && figure > 9843,
      'AV3: la instalación, con la cifra medida con la música (nota notaAV3)', JSON.stringify({ nota: note.slice(0, 120) }));
  });
}
