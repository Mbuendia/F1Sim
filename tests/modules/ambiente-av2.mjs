// AV2 — Público, boxes y lluvia con grabaciones libres (Sprint 21). Contrato aprobado por el usuario el 18/12/2026
// («Sí, empieza AV2»), con la maqueta de escucha docs/design/av2-sonido/index.html y las cuatro decisiones recomendadas:
// ovación en la salida y la meta; ocho golpes de pistola por parada; lluvia con el agua que levantan las ruedas; avisos
// nuevos (semáforo, radio y banderas siguen generados en el navegador, con un sonido más trabajado).
//  1. Grabaciones: los cinco clips en public/audio/ambiente/, AAC mono, 200 KB o menos en total; cada uno con título,
//     autor, licencia (CC0 1.0 o dominio público) y origen; salen en los créditos de Ajustes; los bucles y los golpes
//     caben dentro de cada archivo.
//  2. Público: sale de las gradas de cada circuito (las del 3D); más cerca, más fuerte; lejos de todas, casi nada; a bordo
//     como mucho el 45 % y apagado (casco); ovación y bocinas al apagarse el semáforo y con la bandera a cuadros.
//  3. Lluvia: la del tramo de la cámara; en seco no suena ni se carga; llovizna < lluvia < chaparrón; a bordo más; el
//     agua de las ruedas sube con la velocidad y el agua del asfalto, y pasa con el coche.
//  4. Pistolas: al parar uno de tus coches, 4 golpes al aflojar y 4 al apretar antes de salir, según la duración de la
//     parada; cada rueda su golpe; según la distancia a la cámara; no suena encima el tono de hoy; los rivales no suenan.
//  5. Avisos: semáforo, salida, radio, banderas y meta con el sonido nuevo cuando está cargado el sonido de carrera, a un
//     nivel parecido al de hoy; antes, los de hoy (sounds.ts y los tests de T4.16 sin cambios).
//  6. Ciclo de vida, peso y aislamiento: apagado no crea contexto ni pide clips; cada clip se pide una vez, cuando hace
//     falta; en pausa y a ×4 y ×8 callan público y lluvia (los avisos siguen); al salir se para todo; el ambiente va en
//     su propio trozo y el paquete principal sigue con su límite de 85 KB; el motor de carrera no cambia.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const sha = parts => { const h = createHash('sha256'); for (const p of parts) h.update(p); return h.digest('hex'); };
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(d => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name).replace(/\\/g, '/')]));
const CLIP_IDS = ['lluvia', 'publico-fondo', 'publico-ovacion', 'bocinas', 'pistola'];

/** Busca una caja de un MP4 por su tipo de cuatro letras (la primera que aparezca). */
const box = (bytes, type) => { const t = Buffer.from(type, 'latin1'); return bytes.indexOf(t); };

/**
 * Contexto de audio simulado: cuenta lo que se crea, se suspende y se cierra; cada parámetro apunta sus valores; cada
 * fuente apunta cómo arranca (con desplazamiento: un golpe de una grabación con varios) y si se para.
 */
function fakeContext() {
  const log = { created: 0, modules: 0, voices: [], suspended: 0, resumed: 0, closed: 0, oscillators: [], sources: [], nodes: [], gains: [] };
  const param = (value = 0) => {
    const p = { value, values: [], setValueAtTime(v) { p.values.push(v); }, setTargetAtTime(v) { p.values.push(v); p.target = v; }, linearRampToValueAtTime(v) { p.values.push(v); },
      exponentialRampToValueAtTime(v) { p.values.push(v); }, cancelScheduledValues() {}, target: undefined };
    return p;
  };
  const node = extra => { const n = { connect(target) { return target; }, disconnect() { n.disconnected = true; }, disconnected: false, ...extra }; log.nodes.push(n); return n; };
  const context = {
    currentTime: 0, sampleRate: 8000, state: 'running', destination: { connect() {}, disconnect() {} },
    audioWorklet: { addModule: async () => { log.modules++; } },
    createGain: () => { const g = node({ gain: param(1) }); log.gains.push(g); return g; },
    createBiquadFilter: () => node({ type: 'lowpass', frequency: param(350), Q: param(1), gain: param(0) }),
    createStereoPanner: () => node({ pan: param(0) }),
    createDelay: () => node({ delayTime: param(0) }),
    createWaveShaper: () => node({ curve: null, oversample: 'none' }),
    createDynamicsCompressor: () => node({ threshold: param(), ratio: param(), attack: param(), release: param(), knee: param() }),
    createBuffer: (channels, length) => ({ duration: length / 8000, getChannelData: () => new Float32Array(length) }),
    createBufferSource: () => { const s = node({ buffer: null, loop: false, loopStart: 0, loopEnd: 0, playbackRate: param(1), started: null, stopped: false, start(...args) { s.started = args; }, stop() { s.stopped = true; } }); log.sources.push(s); return s; },
    createOscillator: () => { const o = node({ type: 'sine', frequency: param(), detune: param(), start() {}, stop() {} }); log.oscillators.push(o); return o; },
    decodeAudioData: async data => ({ url: new TextDecoder().decode(data), duration: 12 }),
    suspend: async () => { log.suspended++; }, resume: async () => { log.resumed++; }, close: async () => { log.closed++; },
  };
  const createVoice = () => {
    const params = new Map(['rpm', 'carga', 'tono', 'corte'].map(name => [name, param()]));
    const voice = node({ parameters: { get: name => params.get(name) }, messages: [], port: { postMessage(m) { voice.messages.push(m); } } });
    log.voices.push(voice);
    return voice;
  };
  return { context, log, createVoice };
}

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const files = ['src/audio/ambienceClips.ts', 'src/audio/ambienceMix.ts', 'src/audio/cueSynth.ts', 'src/audio/AmbienceSound.ts'];
  const exists = files.every(f => existsSync(f));
  const missing = () => assert(false, 'AV2: existen los clips (ambienceClips.ts), la mezcla (ambienceMix.ts), los avisos (cueSynth.ts) y el sonido del ambiente (AmbienceSound.ts)', 'faltan');
  const C = exists ? await load('/src/audio/ambienceClips.ts') : null;
  const M = exists ? await load('/src/audio/ambienceMix.ts') : null;
  const Q = exists ? await load('/src/audio/cueSynth.ts') : null;
  const A = exists ? await load('/src/audio/AmbienceSound.ts') : null;
  const S = await load('/src/audio/EngineSound.ts');
  const { AudioEngine } = await load('/src/audio/AudioEngine.ts');
  const { SOUND_IDS, SOUNDS } = await load('/src/audio/sounds.ts');

  const stand = { id: 'g1', x: 0, y: 0, heading: 0, length: 60, width: 14, height: 12 };
  /** Una cámara a (x, y, z) que mira hacia +x. */
  const viewAt = (x, y, z = 4) => ({ position: { x, y, z }, target: { x: x + 10, y, z: 0 }, fov: 50 });

  await test('AV2.1: grabaciones con su autor, licencia y origen', async () => {
    if (!exists) return missing();
    const ids = Object.keys(C.AMBIENCE_CLIPS);
    assert(CLIP_IDS.every(id => ids.includes(id)) && ids.length === CLIP_IDS.length, 'AV2: hay cinco clips (lluvia, público de fondo, ovación, bocinas y pistola)', ids.join(', '));
    const paths = ids.map(id => `public/${C.AMBIENCE_DIR}${C.AMBIENCE_CLIPS[id].file}`);
    const absent = paths.filter(p => !existsSync(p));
    assert(absent.length === 0, 'AV2: cada clip está en public/audio/ambiente/', absent.join(', '));
    if (absent.length) return;
    const total = paths.reduce((sum, p) => sum + statSync(p).size, 0);
    assert(total <= 200 * 1024, 'AV2: los cinco clips pesan 200 KB o menos en total', `${(total / 1024).toFixed(1)} KB`);
    // AAC mono en MP4: caja «ftyp», entrada «mp4a» con un canal, y su duración (mdhd) la que dice el catálogo.
    const formats = ids.map(id => {
      const bytes = readFileSync(`public/${C.AMBIENCE_DIR}${C.AMBIENCE_CLIPS[id].file}`);
      const mp4a = box(bytes, 'mp4a'), mdhd = box(bytes, 'mdhd');
      const channels = mp4a > 0 ? bytes.readUInt16BE(mp4a + 4 + 6 + 2 + 8) : 0;
      const seconds = mdhd > 0 ? bytes.readUInt32BE(mdhd + 4 + 16) / bytes.readUInt32BE(mdhd + 4 + 12) : 0;
      return { id, ftyp: bytes.toString('latin1', 4, 8) === 'ftyp', channels, seconds: +seconds.toFixed(2), catalog: C.AMBIENCE_CLIPS[id].seconds };
    });
    assert(formats.every(f => f.ftyp && f.channels === 1 && Math.abs(f.seconds - f.catalog) < 0.15), 'AV2: cada clip es AAC mono (MP4) y dura lo que dice su ficha', JSON.stringify(formats));
    const clips = ids.map(id => ({ id, ...C.AMBIENCE_CLIPS[id] }));
    const badSources = clips.filter(c => !c.sources?.length || !c.sources.every(s => s.title && s.author && /^(CC0 1\.0|Dominio público)$/.test(s.license) && /^https:\/\//.test(s.source)));
    assert(badSources.length === 0, 'AV2: cada clip dice de qué grabaciones sale, con título, autor, licencia (CC0 1.0 o dominio público) y origen', badSources.map(c => c.id).join(', '));
    const inside = clips.every(c => (!c.loop || (c.loop.start > 0 && c.loop.start < c.loop.end && c.loop.end <= c.seconds))
      && (!c.sprite || c.sprite.every(it => it.start >= 0 && it.dur > 0 && it.start + it.dur <= c.seconds + 1e-6)));
    assert(inside && C.AMBIENCE_CLIPS.lluvia.loop && C.AMBIENCE_CLIPS['publico-fondo'].loop && C.AMBIENCE_CLIPS.bocinas.sprite?.length >= 3 && C.AMBIENCE_CLIPS.pistola.sprite?.length >= 6,
      'AV2: la lluvia y el público de fondo repiten un tramo de dentro del archivo; las bocinas y la pistola son golpes sueltos dentro del suyo');
    const credits = C.ambienceCredits();
    const authors = [...new Set(clips.flatMap(c => c.sources.map(s => s.author)))];
    assert(credits.length === ids.length && credits.every(c => c.text.length > 10) && authors.every(a => credits.some(c => c.text.includes(a))),
      'AV2: cada clip tiene su línea de créditos, con sus autores', JSON.stringify(credits.map(c => c.label)));
    const settings = src('src/components/SettingsScreen.tsx');
    assert(/import\s*\{[^}]*\bambienceCredits\b[^}]*\}\s*from\s*'\.\.\/audio\/ambienceClips'/.test(settings) && /ambienceCredits\(\)/.test(settings) && /Créditos de los sonidos/.test(settings),
      'AV2: los créditos de las grabaciones salen en Ajustes, con los de los sonidos');
  });

  await test('AV2.2: el público sale de las gradas', async () => {
    if (!exists) return missing();
    const near = M.crowdAt([stand], { view: viewAt(0, -30), mode: 'tv' });
    const far = M.crowdAt([stand], { view: viewAt(0, -500), mode: 'tv' });
    const none = M.crowdAt([], { view: viewAt(0, -30), mode: 'tv' });
    assert(near.gain > 0.5 && far.gain < 0.1 * near.gain && none.gain === 0, 'AV2: cerca de una grada el público se oye; lejos de todas, casi nada; sin gradas, nada',
      JSON.stringify({ cerca: +near.gain.toFixed(3), lejos: +far.gain.toFixed(3), sin: none.gain }));
    const two = M.crowdAt([stand, { ...stand, id: 'g2', x: 70 }], { view: viewAt(0, -30), mode: 'tv' });
    assert(two.gain >= near.gain, 'AV2: con otra grada al lado no se oye menos', JSON.stringify({ una: +near.gain.toFixed(3), dos: +two.gain.toFixed(3) }));
    const onboard = M.crowdAt([stand], { view: viewAt(0, -30), mode: 'a-bordo' });
    assert(onboard.gain <= 0.45 * near.gain + 1e-9 && onboard.gain > 0 && onboard.lowpass <= 2500 && near.lowpass > onboard.lowpass,
      'AV2: a bordo el público suena como mucho al 45 % y apagado (con el casco puesto)', JSON.stringify({ aBordo: +onboard.gain.toFixed(3), filtro: Math.round(onboard.lowpass), tv: Math.round(near.lowpass) }));
    const left = M.crowdAt([stand], { view: viewAt(0, -30), mode: 'tv' }), right = M.crowdAt([stand], { view: viewAt(0, 30), mode: 'tv' });
    assert(Math.sign(left.pan) === -Math.sign(right.pan) && Math.abs(left.pan) > 0.1, 'AV2: el público suena del lado de la grada', JSON.stringify({ a: +left.pan.toFixed(2), b: +right.pan.toFixed(2) }));
    const ev = (a, b) => M.crowdEvents(a, b).join(',');
    const s = (lightState, finished = false) => ({ lightState, finished });
    assert(ev(null, s('lights-out')) === '' && ev(s('lights-5'), s('lights-out')) === 'salida' && ev(s('lights-5'), s('racing')) === 'salida' && ev(s('lights-3'), s('lights-4')) === ''
      && ev(s('racing'), s('racing')) === '' && ev(s('racing'), s('racing', true)) === 'meta' && ev(s('racing', true), s('racing', true)) === '',
      'AV2: la ovación con bocinas suena al apagarse el semáforo y con la bandera a cuadros, una vez');
    const scene3d = src('src/scene3d/RaceScene3D.ts'), canvas = src('src/components/RaceCanvas.tsx');
    assert(/stands\(\): readonly Stand\[\]/.test(scene3d) && /standsOf\(/.test(scene3d) && /stands: scene3d\.stands\(\)/.test(canvas),
      'AV2: las gradas son las de la escena 3D de cada circuito (las del escenario, las de OpenStreetMap y las del kit)');
  });

  await test('AV2.3: la lluvia del tramo de la cámara', async () => {
    if (!exists) return missing();
    const I = M.rainIntensity;
    assert(I(0) === 0 && I(2) > 0 && I(2) < I(8) && I(8) < I(25) && I(25) <= 1 && I(100) === 1, 'AV2: sin lluvia, nada; llovizna < lluvia < chaparrón',
      JSON.stringify([0, 2, 8, 25, 100].map(v => +I(v).toFixed(2))));
    const segs = Array.from({ length: 36 }, (_, i) => (i === 2 ? 10 : 0));
    assert(M.rainAt(segs, 2.5 / 36) === 10 && M.rainAt(segs, 10.5 / 36) === 0 && M.rainAt([], 0.3) === 0, 'AV2: llueve lo que llueve en el tramo donde está la cámara');
    const g = mode => M.rainGain(0.7, mode);
    assert(g('a-bordo') > g('persecucion') && g('persecucion') > g('tv') && g('tv') > g('helicoptero') && g('helicoptero') > 0 && M.rainGain(0, 'a-bordo') === 0 && M.rainGain(1, 'tv') > g('tv'),
      'AV2: a bordo la lluvia suena más; desde lejos, menos; más lluvia, más fuerte', JSON.stringify(['a-bordo', 'persecucion', 'tv', 'helicoptero'].map(m => +g(m).toFixed(2))));
    const sp = M.sprayGain;
    assert(sp(300, 0) === 0 && sp(300, 2) > sp(150, 2) && sp(150, 2) > 0 && sp(300, 2) > sp(300, 0.5) && sp(0, 2) === 0,
      'AV2: el agua de las ruedas sube con la velocidad y con el agua del asfalto; en seco o parado, nada', JSON.stringify([sp(300, 2), sp(150, 2), sp(300, 0.5)].map(v => +v.toFixed(2))));
    const ear = { view: viewAt(0, -12, 4), mode: 'tv' };
    const close = M.pointHeard({ x: 0, y: 0, z: 0.3 }, ear), away = M.pointHeard({ x: 300, y: 0, z: 0.3 }, ear);
    assert(close.gain > 3 * away.gain && close.lowpass > away.lowpass, 'AV2: el agua de las ruedas (y cualquier golpe) se oye según la distancia a la cámara: pasa con el coche',
      JSON.stringify({ cerca: +close.gain.toFixed(3), lejos: +away.gain.toFixed(3) }));
  });

  await test('AV2.4: ocho golpes de pistola por parada', async () => {
    if (!exists) return missing();
    const stop = dur => {
      const hits = []; let prev = 0;
      for (let t = 1 / 60; t <= dur + 0.2; t += 1 / 60) { const timer = Math.min(t, dur); hits.push(...M.gunHits(prev, timer, dur).map(h => ({ ...h, at: timer }))); prev = timer; }
      return hits;
    };
    for (const dur of [2.4, 3.1, 6]) {
      const hits = stop(dur), loose = hits.filter(h => h.kind === 'afloja'), tight = hits.filter(h => h.kind === 'aprieta');
      const wheels = list => new Set(list.map(h => h.wheel)).size;
      assert(hits.length === 8 && loose.length === 4 && tight.length === 4 && wheels(loose) === 4 && wheels(tight) === 4,
        `AV2: una parada de ${dur} s da ocho golpes: cuatro al aflojar y cuatro al apretar, uno por rueda`, JSON.stringify(hits.map(h => `${h.kind[1]}${h.wheel}@${h.at.toFixed(2)}`)));
      assert(loose.every(h => h.at <= 1) && tight.every(h => h.at >= dur - 1.2 && h.at < dur) && tight.every(h => h.delay >= 0 && h.delay < 0.3),
        `AV2: en la parada de ${dur} s se afloja al empezar y se aprieta justo antes de salir`);
    }
    assert(M.gunHits(0.5, 0.6, 2.4).length === 0 && M.gunHits(2.3, 0.05, 2.4).length === 0, 'AV2: entre medias no suena nada, y una parada nueva vuelve a empezar');
  });

  await test('AV2.5: avisos con el sonido nuevo', async () => {
    if (!exists) return missing();
    const peaks = {};
    for (const id of SOUND_IDS.filter(id => id !== 'pistola')) {
      const fake = fakeContext();
      const played = Q.playCue(fake.context, fake.context.destination, id, 0, 1);
      const env = fake.log.gains.flatMap(g => g.gain.values.filter(v => v > 0));
      peaks[id] = { played, nodes: fake.log.nodes.length, peak: +Math.max(0, ...env).toFixed(3) };
    }
    const list = Object.values(peaks);
    assert(list.every(p => p.played && p.nodes >= 3), 'AV2: semáforo, salida, radio, banderas, Safety Car y meta tienen su sonido nuevo, generado en el navegador', JSON.stringify(peaks));
    assert(list.every(p => p.peak >= 0.1 && p.peak <= 0.3), 'AV2: con el sonido alto, cada aviso nuevo llega como mucho a 0,3 (los de hoy, a 0,25) y no se queda en un susurro', JSON.stringify(peaks));
    // En el juego: antes de cargar el sonido de carrera suena el tono de hoy; con él cargado, el nuevo (la salida a 1.500 Hz, no a 880).
    const fake = fakeContext();
    const audio = new AudioEngine(() => fake.context);
    audio.setVolume(1); audio.unlock();
    audio.play('salida');
    const before = fake.log.oscillators.flatMap(o => o.frequency.values);
    assert(fake.log.oscillators.length === SOUNDS.salida.provisional.notes.length && before.includes(880), 'AV2: sin el sonido de carrera cargado, el aviso de hoy (T4.16)');
    const amb = new A.AmbienceSound(audio, async url => new TextEncoder().encode(url).buffer);
    const count = fake.log.oscillators.length;
    assert(audio.play('salida') === true, 'AV2: el aviso suena');
    const after = fake.log.oscillators.slice(count).flatMap(o => o.frequency.values);
    assert(typeof audio.cues === 'function' && after.includes(1500) && !after.includes(880), 'AV2: con el sonido de carrera cargado, el aviso nuevo', JSON.stringify(after));
    amb.dispose();
    assert(audio.cues === null, 'AV2: al salir de la carrera vuelven los avisos de hoy');
    assert(sha([src('src/audio/sounds.ts')]) === '0d4b88718c4b606620b0d8af7d3cc59c7685a4c5de89da8e3bb1dfdf5fa43bab' && sha([src('tests/modules/audio-t416.mjs')]) === 'c01c08f243a6d9cfe05ce91154aa940feb9cfd4162cc76152f63356aea0bccdb',
      'AV2: los sonidos de T4.16 (sounds.ts) y sus tests siguen igual');
  });

  await test('AV2.6: ciclo de vida, peso y aislamiento', async () => {
    if (!exists) return missing();
    const fake = fakeContext();
    const audio = new AudioEngine(() => { fake.log.created++; return fake.context; });
    const fetched = [];
    const fetchClip = async url => { fetched.push(url); return new TextEncoder().encode(url).buffer; };
    let loads = 0, made = null;
    const Testable = class extends A.AmbienceSound { constructor(host) { super(host, fetchClip); made = this; } };
    const engine = new S.EngineSound(audio, fake.createVoice, async () => { loads++; return { AmbienceSound: Testable }; });
    const points = Array.from({ length: 400 }, (_, i) => ({ x: i * 10 - 2000, y: 0 }));
    const mine = { id: 1, worldX: 0, worldY: -2, worldAngle: 0, currentSpeedKmh: 250, status: 'running', trackT: 0.5, team: { id: 'mio' }, telemetry: { rpm: 11000 }, pitStop: { isPitting: false, currentStopTimer: 0, stopDuration: 2.4 } };
    const rival = { ...mine, id: 2, worldX: -30, team: { id: 'otro' }, pitStop: { isPitting: false } };
    const scene = { stands: [stand], rain: new Array(36).fill(0), depthAt: () => 0, points, lights: 'racing', finished: false, team: 'mio', base: '/F1Sim/' };
    let t = 0;
    const frame = (over = {}, sceneOver = {}, cars = [mine, rival]) => engine.frame({ cars, view: viewAt(0, -30), mode: 'tv', followId: 1, raceTimeSec: (t += 1 / 30), raceSpeed: 1, paused: false, lowQuality: false, ...over, scene: { ...scene, ...sceneOver } });
    const frames = async (n, over, sceneOver, cars) => { for (let i = 0; i < n; i++) frame(over, sceneOver, cars); await wait(5); frame(over, sceneOver, cars); };
    const asked = id => fetched.filter(u => u.endsWith(`/${C.AMBIENCE_CLIPS[id].file}`)).length;
    await frames(5);
    assert(loads === 0 && fake.log.created === 0 && fetched.length === 0, 'AV2: con el sonido apagado no se carga el ambiente, no se crea el contexto ni se pide ningún clip',
      JSON.stringify({ loads, contextos: fake.log.created, pedidos: fetched.length }));
    audio.setVolume(1); audio.unlock();
    await frames(3); await frames(3); await frames(3);
    assert(loads === 1 && made && fake.log.created === 1 && asked('publico-fondo') === 1 && asked('lluvia') === 0 && asked('pistola') === 0,
      'AV2: tras la interacción se carga el ambiente una vez; con gradas se pide el público; en seco, la lluvia no; sin parada, la pistola tampoco', JSON.stringify(fetched));
    assert(made.layers.crowd > 0 && made.layers.rain === 0, 'AV2: cerca de la grada suena el público; en seco, la lluvia no', JSON.stringify(made.layers));
    assert(fetched.every(u => u.startsWith(`/F1Sim/${C.AMBIENCE_DIR}`)), 'AV2: los clips se piden de public/audio/ambiente/ con la base del juego', JSON.stringify(fetched));
    // Ovación con bocinas al apagarse el semáforo.
    const shots = () => fake.log.sources.filter(s => s.started && s.buffer?.url).map(s => s.buffer.url.split('/').pop());
    const startShots = shots().length;
    await frames(2, {}, { lights: 'lights-5' }); await frames(2, {}, { lights: 'lights-out' }); await frames(2, {}, { lights: 'racing' });
    const cheer = shots().slice(startShots);
    assert(cheer.filter(f => f === C.AMBIENCE_CLIPS['publico-ovacion'].file).length === 1 && cheer.some(f => f === C.AMBIENCE_CLIPS.bocinas.file),
      'AV2: al apagarse el semáforo, una ovación con bocinas', JSON.stringify(cheer));
    // Pausa y ×4 / ×8: callan público y lluvia; los avisos siguen.
    audio.setPaused(true);
    await frames(3, { paused: true });
    const paused = { ...made.layers };
    audio.setPaused(false);
    await frames(3, { raceSpeed: 4 });
    const fast = { ...made.layers };
    const oscBefore = fake.log.oscillators.length;
    const cue = audio.play('semaforo');
    assert(paused.crowd === 0 && paused.rain === 0 && fast.crowd === 0 && fast.rain === 0 && cue && fake.log.oscillators.length > oscBefore + 1,
      'AV2: en pausa y a ×4 y ×8 callan público y lluvia; los avisos siguen, con su sonido nuevo', JSON.stringify({ paused, fast, osciladores: fake.log.oscillators.length - oscBefore }));
    await frames(3, { raceSpeed: 2 });
    assert(made.layers.crowd > 0, 'AV2: a ×2 vuelve el público', JSON.stringify(made.layers));
    // Llueve en el tramo de la cámara: se pide la lluvia una vez; suena con el agua de las ruedas.
    await frames(3, {}, { rain: new Array(36).fill(12), depthAt: () => 2 }); await frames(3, {}, { rain: new Array(36).fill(12), depthAt: () => 2 });
    assert(asked('lluvia') === 1 && made.layers.rain > 0 && made.layers.spray > 0, 'AV2: con lluvia se pide su grabación una vez y suena, con el agua de las ruedas', JSON.stringify({ pedidos: asked('lluvia'), capas: made.layers }));
    // Parada de un coche del jugador: se pide la pistola y suenan ocho golpes; la del rival no suena; el tono de hoy tampoco.
    const pitting = timer => ({ ...mine, currentSpeedKmh: 0, pitStop: { isPitting: true, currentStopTimer: timer, stopDuration: 2.4 } });
    await frames(3, {}, {}, [pitting(0), rival]);
    const gunsBefore = shots().filter(f => f === C.AMBIENCE_CLIPS.pistola.file).length;
    const oscGun = fake.log.oscillators.length;
    assert(audio.play('pistola') === true && fake.log.oscillators.length === oscGun, 'AV2: en 3D, el aviso de la pistola no suena encima de los golpes (sin el tono de hoy)');
    for (let timer = 0; timer <= 2.4; timer += 1 / 30) frame({}, {}, [pitting(Math.min(timer, 2.4)), rival]);
    await wait(5);
    const guns = shots().filter(f => f === C.AMBIENCE_CLIPS.pistola.file).length - gunsBefore;
    const rivalPit = { ...rival, pitStop: { isPitting: true, currentStopTimer: 1, stopDuration: 2.4 } };
    for (let timer = 0; timer <= 2.4; timer += 1 / 30) frame({}, {}, [mine, { ...rivalPit, pitStop: { ...rivalPit.pitStop, currentStopTimer: timer } }]);
    const rivalGuns = shots().filter(f => f === C.AMBIENCE_CLIPS.pistola.file).length - gunsBefore - guns;
    assert(asked('pistola') === 1 && guns === 8 && rivalGuns === 0, 'AV2: en la parada de un coche del jugador, ocho golpes (la grabación se pide una vez); la de un rival no suena',
      JSON.stringify({ pedidos: asked('pistola'), golpes: guns, rival: rivalGuns }));
    assert(fetched.length === new Set(fetched).size, 'AV2: cada clip se pide una sola vez', JSON.stringify(fetched));
    // Al salir de la carrera se para todo.
    engine.dispose();
    await wait(200);
    const loops = fake.log.sources.filter(s => s.loop && s.started);
    assert(loops.length >= 2 && loops.every(s => s.stopped) && audio.cues === null, 'AV2: al salir de la carrera se paran el público, la lluvia y el agua, y vuelven los avisos de hoy',
      JSON.stringify({ bucles: loops.length, parados: loops.filter(s => s.stopped).length }));
    // En su propio trozo: nadie importa el ambiente, su mezcla ni sus avisos salvo como tipos, fuera de ese trozo; lo carga el
    // sonido de los motores con un import dinámico. Los créditos (datos) solo los importan Ajustes y el propio ambiente.
    const chunk = ['src/audio/AmbienceSound.ts', 'src/audio/ambienceMix.ts', 'src/audio/cueSynth.ts'];
    const staticImport = /^import\s+(?!type\b)[^;]*from\s+['"][^'"]*\/(AmbienceSound|ambienceMix|cueSynth)['"]/m;
    const isTypes = line => /^import\s+\{\s*type\b[^}]*\}$/.test(line.split(' from ')[0]);
    const sources = walk('src').filter(f => /\.(ts|tsx)$/.test(f) && !chunk.includes(f));
    const leaks = sources.filter(f => src(f).split('\n').some(line => staticImport.test(line) && !isTypes(line)));
    const clipUsers = sources.filter(f => src(f).split('\n').some(line => /^import\s+(?!type\b)[^;]*from\s+['"][^'"]*\/ambienceClips['"]/.test(line) && !isTypes(line)));
    assert(leaks.length === 0 && /import\('\.\/AmbienceSound'\)/.test(src('src/audio/EngineSound.ts')) && clipUsers.every(f => f.endsWith('src/components/SettingsScreen.tsx')),
      'AV2: el ambiente va en su propio trozo (lo carga el sonido de los motores) y sus créditos, en el de Ajustes', JSON.stringify({ leaks, clipUsers }));
    const budget = JSON.parse(readFileSync('docs/perf/presupuesto.json', 'utf8'));
    assert(budget.limits.mainBundleKB === 85, 'AV2: el límite del paquete principal sigue en 85 KB (PF8.2 lo mide compilando)', String(budget.limits.mainBundleKB));
    const race = ['src/simulation/RaceSimulation.ts', 'src/simulation/RejoinModel.ts', 'src/simulation/TireModel.ts', 'src/simulation/Setup.ts', 'src/simulation/WeatherModel.ts', 'src/simulation/TrackTemperature.ts', 'src/simulation/WeatherForecast.ts',
      ...readdirSync('src/simulation/race').filter(f => f.endsWith('.ts')).sort().map(f => `src/simulation/race/${f}`)];
    const views = ['src/engine/RaceView.ts', 'src/engine/engineCore.ts', 'src/engine/engine.worker.ts', 'src/simulation/PowertrainModel.ts'];
    // [DC1, 01/01/2027] Huella nueva, con el visto bueno del usuario: la grúa retira el coche y el Safety Car se va con ella.
    // [DC5, 01/01/2027] Y otra, con el visto bueno del usuario («Sí, apruébalas»): los errores de pilotaje pasan a las curvas y se puede elegir cuántos hay (antes 2ce4e374…).
    assert(sha(race.map(src)) === '8bfe53c6a704aebaccc6ed6eaf11adc7b0cc12179793a4e278f62ca8ca7371c6' && sha(views.map(src)) === '0fb75e76182efd4bbf2afb5dbf4366ea7bc184cb9d33080c9257772c3dc7771d',
      'AV2: el motor de carrera y sus vistas no cambian');
  });
}
