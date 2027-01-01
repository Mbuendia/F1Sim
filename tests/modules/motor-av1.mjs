// AV1 — Sonido del motor generado en el navegador (Sprint 21). Contrato aprobado por el usuario el 18/12/2026
// («Sí, empieza»), con la maqueta de escucha docs/design/av1-sonido/index.html y las cuatro decisiones recomendadas:
// motor completo (la voz V6 de la maqueta); suenan tres coches (el seguido y los dos más cerca de la cámara) y uno con la
// calidad gráfica baja; el volumen es el nivel de sonido de hoy; los motores suenan a ×1 y ×2 y callan a ×4 y ×8.
//  1. La voz sigue al coche: rpm/20 explosiones por segundo; al subir de marcha caen las vueltas y hay un corte de
//     encendido; con las rpm de recta del juego (12.500) no hay tartamudeo de corte.
//  2. La cámara cambia lo que se oye: a bordo es lo más fuerte, con viento que sube con la velocidad; en TV, a 300 km/h
//     el tono sube entre un 20 y un 35 % al acercarse y baja entre un 15 y un 25 % al alejarse, y el volumen baja con la
//     distancia; helicóptero y vista general suenan más bajos que persecución.
//  3. Qué coches suenan: como mucho tres (el seguido y los dos más cercanos a la cámara), uno con la calidad baja; los
//     retirados no suenan.
//  4. Ciclo de vida, con un contexto simulado: apagado no se crea el contexto ni se carga el módulo; en pausa o con la
//     página oculta calla; a ×4 y ×8 calla el motor; al salir de la carrera las voces se paran y dejan de calcular.
//  5. Nivel y coste: 10 s de tres voces en Node no saturan (pico < 1) y cada voz gasta menos del 5 % de un núcleo.
//  6. Peso y aislamiento: el motor va en su propio trozo (el paquete principal sigue con su límite de 85 KB, que mide
//     PF8 compilando); el motor de carrera no cambia; los sonidos y los tests de T4.16 siguen igual.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const sha = parts => { const h = createHash('sha256'); for (const p of parts) h.update(p); return h.digest('hex'); };
const SR = 48000;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const walk = dir => readdirSync(dir, { withFileTypes: true }).flatMap(d => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name).replace(/\\/g, '/')]));

/** Contexto de audio simulado: cuenta lo que se crea, se suspende y se cierra; cada nodo apunta sus mensajes y desconexiones. */
function fakeContext() {
  const log = { created: 0, modules: 0, voices: [], suspended: 0, resumed: 0, closed: 0, oscillators: 0 };
  const param = (value = 0) => ({ value, events: 0, setValueAtTime() { this.events++; }, setTargetAtTime() { this.events++; }, linearRampToValueAtTime() { this.events++; }, cancelScheduledValues() {} });
  const node = extra => ({ connect(target) { return target; }, disconnect() { this.disconnected = true; }, disconnected: false, ...extra });
  const context = {
    currentTime: 0, sampleRate: 8000, state: 'running', destination: node(),
    audioWorklet: { addModule: async () => { log.modules++; } },
    createGain: () => node({ gain: param(1) }),
    createBiquadFilter: () => node({ type: 'lowpass', frequency: param(350), Q: param(1), gain: param(0) }),
    createStereoPanner: () => node({ pan: param(0) }),
    createDelay: () => node({ delayTime: param(0) }),
    createDynamicsCompressor: () => node({ threshold: param(), ratio: param(), attack: param(), release: param() }),
    createBuffer: (channels, length) => ({ getChannelData: () => new Float32Array(length) }),
    createBufferSource: () => node({ buffer: null, loop: false, start() {}, stop() { this.stopped = true; } }),
    createOscillator: () => { log.oscillators++; return node({ type: 'sine', frequency: param(), start() {}, stop() {} }); },
    decodeAudioData: async () => ({}),
    suspend: async () => { log.suspended++; }, resume: async () => { log.resumed++; }, close: async () => { log.closed++; },
  };
  const createVoice = () => {
    const params = new Map(['rpm', 'carga', 'tono', 'corte'].map(name => [name, param()]));
    const voice = node({ parameters: { get: name => params.get(name) }, messages: [], port: { postMessage(m) { voice.messages.push(m); } }, params });
    log.voices.push(voice);
    return voice;
  };
  return { context, log, createVoice };
}

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const files = ['src/audio/engineVoice.worklet.js', 'src/audio/engineMix.ts', 'src/audio/EngineSound.ts', 'src/audio/engineSoundLoader.ts'];
  const exists = files.every(f => existsSync(f));
  const missing = () => assert(false, 'AV1: existen la voz (engineVoice.worklet.js), la mezcla (engineMix.ts), el sonido (EngineSound.ts) y su carga aparte (engineSoundLoader.ts)', 'faltan');
  const V = exists ? await import(pathToFileURL(join(process.cwd(), 'src/audio/engineVoice.worklet.js')).href) : null;
  const M = exists ? await load('/src/audio/engineMix.ts') : null;
  const S = exists ? await load('/src/audio/EngineSound.ts') : null;
  const L = exists ? await load('/src/audio/engineSoundLoader.ts') : null;
  const cams = await load('/src/scene3d/cameras.ts');
  const { AudioEngine } = await load('/src/audio/AudioEngine.ts');

  /** Explosiones por segundo de la voz a unas vueltas fijas (cada cambio de cilindro es una explosión). */
  const firings = (rpm, sec = 2) => {
    const core = new V.EngineVoiceCore(SR, 3); core.rpm = rpm;
    const one = new Float32Array(1); let n = 0, last = core.lastSlot;
    for (let i = 0; i < sec * SR; i++) { core.render(one, rpm, 1, 1, 0); if (core.lastSlot !== last) { n++; last = core.lastSlot; } }
    return n / sec;
  };
  /** Estabilidad del nivel a fondo: nivel bajo entre nivel alto de ventanas de 10 ms (el tartamudeo del corte la hunde). */
  const steadiness = rpm => {
    const core = new V.EngineVoiceCore(SR, 5); core.rpm = rpm; core.load = 1;
    core.render(new Float32Array(SR / 2), rpm, 1, 1, 0);
    const out = new Float32Array(SR); core.render(out, rpm, 1, 1, 0);
    const w = SR / 100, rms = [];
    for (let i = 0; i + w <= out.length; i += w) { let s = 0; for (let j = i; j < i + w; j++) s += out[j] ** 2; rms.push(Math.sqrt(s / w)); }
    rms.sort((a, b) => a - b);
    return rms[10] / rms[89];
  };
  const rmsOf = a => Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length);

  await test('AV1.1: la voz sigue al coche', async () => {
    if (!exists) return missing();
    const counted = [6000, 9000, 12000].map(rpm => ({ rpm, firings: firings(rpm) }));
    assert(counted.every(c => Math.abs(c.firings - c.rpm / 20) <= 1), 'AV1: suenan rpm/20 explosiones por segundo (V6 de cuatro tiempos)', JSON.stringify(counted));
    // Subida de marcha en la voz: las vueltas caen de golpe y el encendido se corta 45 ms.
    const core = new V.EngineVoiceCore(SR, 9); core.rpm = 12000; core.load = 1;
    core.render(new Float32Array(SR * 0.3), 12000, 1, 1, 0);
    const before = new Float32Array(SR * 0.045); core.render(before, 12000, 1, 1, 0);
    const cut = new Float32Array(SR * 0.045); core.render(cut, 10000, 1, 1, 1);
    const after = new Float32Array(SR * 0.06); core.render(after, 10000, 1, 1, 0);
    assert(rmsOf(cut) < 0.5 * rmsOf(before) && rmsOf(after) > 0.8 * rmsOf(before) && Math.abs(core.rpm - 10000) < 50,
      'AV1: al subir de marcha caen las vueltas y hay un corte de encendido', JSON.stringify({ antes: +rmsOf(before).toFixed(3), corte: +rmsOf(cut).toFixed(3), despues: +rmsOf(after).toFixed(3), rpm: Math.round(core.rpm) }));
    // Y el sonido lo detecta en el juego: las vueltas caen más de 900 sin frenar; al reducir frenando, no.
    const up = M.trackThrottle({ speed: 200, accel: 6, rpm: 12000 }, 201, 10300, 1 / 60);
    const down = M.trackThrottle({ speed: 200, accel: -80, rpm: 9000 }, 198, 11000, 1 / 60);
    const braking = M.trackThrottle({ speed: 200, accel: -80, rpm: 12000 }, 198, 10500, 1 / 60);
    assert(up.upshift && up.load === 1 && !down.upshift && !braking.upshift && down.load < 0.1, 'AV1: la subida de marcha se detecta por la caída de vueltas sin frenar; al frenar, el acelerador está levantado',
      JSON.stringify({ up, down: { upshift: down.upshift, load: down.load }, braking: braking.upshift }));
    const { REV_LIMIT } = await load('/src/simulation/PowertrainModel.ts');
    const straight = steadiness(REV_LIMIT), limiter = steadiness(12800);
    assert(V.LIMITER_RPM > REV_LIMIT && straight > 0.7 && limiter < 0.3, 'AV1: con las rpm de recta del juego (12.500) no hay tartamudeo de corte; por encima, sí',
      JSON.stringify({ REV_LIMIT, LIMITER_RPM: V.LIMITER_RPM, recta: +straight.toFixed(2), corte: +limiter.toFixed(2) }));
  });

  await test('AV1.2: la cámara cambia lo que se oye', async () => {
    if (!exists) return missing();
    const car = { id: 1, x: 0, y: 0, heading: 0, speedKmh: 300, rpm: 11000, out: false };
    const pose = { x: 0, y: 0, heading: 0, t: 0 };
    const still = { x: 0, y: 0, z: 0 }, moving = { x: 300 / 3.6, y: 0, z: 0 };
    const ear = (view, mode, velocity = still, followId = 1) => ({ view, mode, velocity, followId });
    const { BARCELONA_CIRCUIT: track } = await load('/src/data/barcelonaTrack.ts');
    const onboard = M.hearCar(car, ear(cams.onboardView(pose), 'a-bordo', moving));
    const chase = M.hearCar(car, ear(cams.chaseView(pose), 'persecucion', moving));
    const heli = M.hearCar(car, ear(cams.helicopterView({ ...pose, t: 0.1 }, track), 'helicoptero', moving));
    const overview = M.hearCar(car, ear(cams.overviewView(track), 'vista', still, null));
    const tvAt = r => M.hearCar(car, ear({ position: { x: 0, y: r, z: 4 }, target: { x: 0, y: 0, z: 0 }, fov: 30 }, 'tv'));
    const tvGains = [15, 30, 60, 120, 240].map(r => tvAt(r).gain);
    assert(onboard.onboard && onboard.gain > chase.gain && onboard.gain > Math.max(...tvGains) && M.windFor('a-bordo', 300) > M.windFor('a-bordo', 150) && M.windFor('a-bordo', 150) > 0 && M.windFor('persecucion', 300) === 0,
      'AV1: a bordo es lo más fuerte, con viento que sube con la velocidad (y solo a bordo)', JSON.stringify({ aBordo: onboard.gain, persecucion: chase.gain, tvMax: Math.max(...tvGains), viento: [150, 300].map(v => +M.windFor('a-bordo', v).toFixed(3)) }));
    // TV: cámara fija junto a la pista; el coche llega desde 200 m y se va otros 200.
    const tv = { position: { x: 0, y: 10, z: 4 }, target: { x: 0, y: 0, z: 0 }, fov: 30 };
    const coming = M.hearCar({ ...car, x: -200 }, ear(tv, 'tv', still, null)), going = M.hearCar({ ...car, x: 200 }, ear(tv, 'tv', still, null));
    assert(coming.pitch >= 1.2 && coming.pitch <= 1.35 && going.pitch >= 0.75 && going.pitch <= 0.85, 'AV1: en TV, a 300 km/h el tono sube un 20-35 % al acercarse y baja un 15-25 % al alejarse (Doppler)',
      JSON.stringify({ acercandose: +coming.pitch.toFixed(3), alejandose: +going.pitch.toFixed(3) }));
    assert(tvGains.every((g, i) => i === 0 || g < tvGains[i - 1]) && tvAt(240).lowpass < tvAt(15).lowpass && Math.abs(coming.pan) > 0.5 && Math.sign(coming.pan) === -Math.sign(going.pan),
      'AV1: en TV el volumen baja y el sonido se apaga con la distancia, y el coche pasa de un lado al otro', JSON.stringify({ gains: tvGains.map(g => +g.toFixed(3)), pan: [+coming.pan.toFixed(2), +going.pan.toFixed(2)] }));
    assert(heli.gain < chase.gain && overview.gain < chase.gain && overview.gain < heli.gain && M.REVERB.vista > M.REVERB.persecucion && M.REVERB['a-bordo'] < M.REVERB.tv,
      'AV1: helicóptero y vista general suenan más bajos que persecución (y con más eco)', JSON.stringify({ persecucion: chase.gain, helicoptero: +heli.gain.toFixed(3), vista: +overview.gain.toFixed(3) }));
  });

  await test('AV1.3: qué coches suenan', async () => {
    if (!exists) return missing();
    const at = (id, x, out = false) => ({ id, x, y: 0, heading: 0, speedKmh: 200, rpm: 10000, out });
    const cars = [at(1, 900), at(2, 10, true), at(3, 30), at(4, 60), at(5, 120), at(6, 400)];
    const ear = followId => ({ view: { position: { x: 0, y: 5, z: 4 }, target: { x: 50, y: 0, z: 0 }, fov: 30 }, mode: 'tv', velocity: { x: 0, y: 0, z: 0 }, followId });
    const ids = (followId, max, sounding) => M.pickVoices(cars, ear(followId), max, sounding).map(c => c.id).join();
    assert(M.MAX_VOICES === 3 && ids(1, 3) === '1,3,4' && ids(null, 3) === '3,4,5' && ids(1, 1) === '1' && ids(2, 3) === '3,4,5',
      'AV1: como mucho tres, el seguido y los dos más cercanos a la cámara; uno con la calidad baja; los retirados no suenan (ni siquiera seguidos)', JSON.stringify({ seguido: ids(1, 3), sinSeguir: ids(null, 3), baja: ids(1, 1), retiradoSeguido: ids(2, 3) }));
    // Los que ya suenan no saltan por poco: el 5 a 120 m sigue sonando frente a uno nuevo a 110 m.
    const close = [...cars, at(7, 110)];
    const keep = M.pickVoices(close, ear(null), 3, new Set([3, 4, 5])).map(c => c.id).join();
    assert(keep === '3,4,5', 'AV1: un coche que ya sonaba no cede su voz a otro que está casi igual de cerca', keep);
    // Con el sonido: tres voces, o una con la calidad baja; los retirados no ocupan voz.
    const fake = fakeContext();
    const audio = new AudioEngine(() => { fake.log.created++; return fake.context; });
    audio.setVolume(1); audio.unlock();
    const sound = new S.EngineSound(audio, fake.createVoice);
    const view = { position: { x: 0, y: 5, z: 4 }, target: { x: 50, y: 0, z: 0 }, fov: 30 };
    const gameCars = cars.map(c => ({ id: c.id, worldX: c.x, worldY: 0, worldAngle: 0, currentSpeedKmh: 200, status: c.out ? 'out' : 'running', telemetry: { rpm: 10000 } }));
    const frame = (lowQuality, t) => sound.frame({ cars: gameCars, view, mode: 'tv', followId: 1, raceTimeSec: t, raceSpeed: 1, paused: false, lowQuality });
    frame(false, 0); await wait(5); frame(false, 0.02); frame(false, 0.04);
    const three = { voces: sound.voices, suenan: sound.sounding.join() };
    frame(true, 0.06); await wait(5); frame(true, 0.08);
    const one = { voces: sound.voices, suenan: sound.sounding.join() };
    sound.dispose();
    assert(three.voces === 3 && three.suenan.split(',').sort().join() === '1,3,4' && one.voces === 1 && one.suenan === '1' && fake.log.voices.length === 4,
      'AV1: el sonido monta tres voces (una con la calidad baja) y no da voz a los retirados', JSON.stringify({ three, one, creadas: fake.log.voices.length }));
  });

  await test('AV1.4: ciclo de vida', async () => {
    if (!exists) return missing();
    const fake = fakeContext();
    const audio = new AudioEngine(() => { fake.log.created++; return fake.context; });
    let loads = 0;
    const Testable = class extends S.EngineSound { constructor(host) { super(host, fake.createVoice); } };
    const loader = L.engineSoundLoader(audio, async () => { loads++; return { EngineSound: Testable }; });
    const view = { position: { x: -4.5, y: 0, z: 3 }, target: { x: 2, y: 0, z: 0.8 }, fov: 60 };
    const cars = [1, 2, 3, 4].map(id => ({ id, worldX: -id * 20, worldY: 0, worldAngle: 0, currentSpeedKmh: 250, status: 'running', telemetry: { rpm: 11000 } }));
    let t = 0;
    const frame = (over = {}) => loader.frame({ cars, view, mode: 'persecucion', followId: 1, raceTimeSec: (t += 1 / 60), raceSpeed: 1, paused: false, lowQuality: false, ...over });
    const frames = async (n, over) => { for (let i = 0; i < n; i++) frame(over); await wait(5); frame(over); };
    const live = () => fake.log.voices.filter(v => !v.messages.includes('fin'));
    await frames(5);
    assert(loads === 0 && fake.log.created === 0, 'AV1: con el sonido apagado (lo de partida) no se carga el módulo ni se crea el contexto de audio', JSON.stringify({ loads, contextos: fake.log.created }));
    audio.setVolume(0.5);
    await frames(5);
    assert(loads === 0 && fake.log.created === 0, 'AV1: encendido pero sin una interacción del jugador, tampoco');
    audio.unlock();
    await frames(2); await frames(2);
    assert(loads === 1 && loader.loaded && fake.log.created === 1 && fake.log.modules === 1 && live().length === 3, 'AV1: tras la interacción se carga el módulo una vez, se crea el contexto y suenan tres voces',
      JSON.stringify({ loads, contextos: fake.log.created, modulos: fake.log.modules, voces: live().length }));
    // Pausa o página oculta (la aplicación suspende el audio con las dos): calla y las voces dejan de calcular.
    audio.setPaused(true);
    await frames(3); await wait(150);
    assert(fake.log.suspended === 1 && live().length === 0 && fake.log.voices.every(v => v.disconnected), 'AV1: en pausa o con la página oculta calla y las voces dejan de calcular',
      JSON.stringify({ suspendido: fake.log.suspended, vivas: live().length }));
    audio.setPaused(false);
    await frames(2); await frames(2);
    assert(live().length === 3 && fake.log.modules === 1, 'AV1: al seguir vuelve a sonar sin volver a cargar la voz', JSON.stringify({ vivas: live().length, modulos: fake.log.modules }));
    // ×4 y ×8: callan los motores; los avisos siguen.
    await frames(3, { raceSpeed: 4 }); await wait(150);
    const atFour = live().length;
    await frames(3, { raceSpeed: 8 }); await wait(150);
    const atEight = live().length;
    const warning = audio.play('radio');
    await frames(2, { raceSpeed: 2 }); await frames(2, { raceSpeed: 2 });
    assert(atFour === 0 && atEight === 0 && warning && live().length === 3, 'AV1: a ×4 y ×8 calla el motor (los avisos siguen sonando) y a ×2 vuelve', JSON.stringify({ x4: atFour, x8: atEight, aviso: warning, x2: live().length }));
    // Salir de la carrera: la aplicación cierra el contexto y el lienzo libera el sonido.
    audio.dispose(); loader.dispose();
    await wait(150);
    frame();
    assert(live().length === 0 && fake.log.voices.every(v => v.disconnected) && fake.log.closed === 1 && !loader.loaded && fake.log.created === 1,
      'AV1: al salir de la carrera las voces se paran, el hilo de audio deja de calcularlas y no se vuelve a crear nada', JSON.stringify({ vivas: live().length, cerrado: fake.log.closed, contextos: fake.log.created }));
    // La carrera lo conecta así: la aplicación le da su motor de audio y el lienzo pasa, en cada fotograma, lo que oye la cámara.
    const canvas = src('src/components/RaceCanvas.tsx'), app = src('src/App.tsx');
    assert(/audio=\{audio\}/.test(app) && /engineSoundLoader\(audio\)/.test(canvas) && /sound\?\.dispose\(\)/.test(canvas)
      && /engineSoundRef\.current\?\.frame\(\{ cars: frame\.cars, view: shot\.view, mode: preView \? 'tv' : director\.mode, followId: followRef\.current/.test(canvas)
      && /raceSpeed: slowView\?\.speed \?\? 1, paused: Boolean\(slowView\?\.paused\), lowQuality: q\?\.profile === QUALITY_PROFILES\.bajo/.test(canvas),
      'AV1: la carrera pasa a cada fotograma la cámara 3D, los coches, la velocidad de carrera, la pausa y la calidad, y libera el sonido al salir');
  });

  await test('AV1.5: nivel y coste', async () => {
    if (!exists) return missing();
    // Tres voces 10 s con cambios de marcha cada 1,2 s, frenadas (aquí salen los petardeos) y vueltas en la recta.
    const voices = [1, 2, 3].map(seed => new V.EngineVoiceCore(SR, seed));
    const gains = [1, 0.9, 0.9];
    const block = new Float32Array(128), mix = new Float32Array(128);
    let peak = 0, voicePeak = 0;
    const start = performance.now();
    for (let b = 0; b < (10 * SR) / 128; b++) {
      const t = (b * 128) / SR;
      mix.fill(0);
      voices.forEach((voice, k) => {
        const tk = t + k * 0.4, braking = tk % 5 > 4;
        const rpm = braking ? 12000 - 4000 * ((tk % 5) - 4) : 10000 + 2500 * ((tk % 1.2) / 1.2);
        voice.render(block, rpm, braking ? 0.05 : 1, 1, (tk % 1.2) < 0.045 ? 1 : 0);
        for (let i = 0; i < 128; i++) { voicePeak = Math.max(voicePeak, Math.abs(block[i])); mix[i] += block[i] * gains[k] * S.ENGINE_LEVEL; }
      });
      for (let i = 0; i < 128; i++) peak = Math.max(peak, Math.abs(mix[i]));
    }
    const perVoice = (performance.now() - start) / (10 * 1000 * voices.length);
    assert(peak < 1 && voicePeak < 0.8, 'AV1: tres voces a fondo, con el sonido alto, no saturan (pico < 1)', JSON.stringify({ pico: +peak.toFixed(3), picoVoz: +voicePeak.toFixed(3) }));
    assert(perVoice < 0.05, 'AV1: cada voz gasta menos del 5 % de un núcleo', `${(perVoice * 100).toFixed(2)} % por voz`);
  });

  await test('AV1.6: peso y aislamiento', async () => {
    if (!exists) return missing();
    // En su propio trozo: fuera de EngineSound.ts nadie importa el sonido, la mezcla ni la voz salvo como tipos; la carga es
    // dinámica y la voz va como archivo aparte (?worker&url: se compila y se compacta sola) al hilo de audio.
    const sources = walk('src').filter(f => /\.(ts|tsx)$/.test(f) && !f.endsWith('src/audio/EngineSound.ts'));
    const staticImport = /^import\s+(?!type\b)[^;]*from\s+['"][^'"]*\/(EngineSound|engineMix|engineVoice\.worklet\.js)[^'"]*['"]/m;
    const leaks = sources.filter(f => src(f).split('\n').some(line => staticImport.test(line) && !/^import\s+\{\s*type\b[^}]*\}$/.test(line.split(' from ')[0])));
    const engineSound = src('src/audio/EngineSound.ts'), loader = src('src/audio/engineSoundLoader.ts'), voice = src('src/audio/engineVoice.worklet.js');
    assert(leaks.length === 0 && /import\('\.\/EngineSound'\)/.test(loader) && /from '\.\/engineVoice\.worklet\.js\?worker&url'/.test(engineSound) && !/^import /m.test(voice) && /registerProcessor\('motor-v6'/.test(voice),
      'AV1: el sonido de los motores va en su propio trozo (carga dinámica) y la voz, aparte y sin dependencias, en el hilo de audio', JSON.stringify(leaks));
    const budget = JSON.parse(readFileSync('docs/perf/presupuesto.json', 'utf8'));
    assert(budget.limits.mainBundleKB === 85, 'AV1: el límite del paquete principal sigue en 85 KB (PF8.2 lo mide compilando)', String(budget.limits.mainBundleKB));
    // El motor de carrera no cambia (misma huella que NB1/GP6) ni lo que manda a la pantalla.
    const race = ['src/simulation/RaceSimulation.ts', 'src/simulation/RejoinModel.ts', 'src/simulation/TireModel.ts', 'src/simulation/Setup.ts', 'src/simulation/WeatherModel.ts', 'src/simulation/TrackTemperature.ts', 'src/simulation/WeatherForecast.ts',
      ...readdirSync('src/simulation/race').filter(f => f.endsWith('.ts')).sort().map(f => `src/simulation/race/${f}`)];
    const views = ['src/engine/RaceView.ts', 'src/engine/engineCore.ts', 'src/engine/engine.worker.ts', 'src/simulation/PowertrainModel.ts'];
    // [DC1, 01/01/2027] Huella nueva, con el visto bueno del usuario: la grúa retira el coche y el Safety Car se va con ella.
    // [DC5, 01/01/2027] Y otra, con el visto bueno del usuario («Sí, apruébalas»): los errores de pilotaje pasan a las curvas y se puede elegir cuántos hay (antes 2ce4e374…).
    assert(sha(race.map(src)) === '8bfe53c6a704aebaccc6ed6eaf11adc7b0cc12179793a4e278f62ca8ca7371c6' && sha(views.map(src)) === '0fb75e76182efd4bbf2afb5dbf4366ea7bc184cb9d33080c9257772c3dc7771d',
      'AV1: el motor de carrera y sus vistas (velocidad, vueltas, freno) no cambian');
    assert(sha([src('src/audio/sounds.ts')]) === '0d4b88718c4b606620b0d8af7d3cc59c7685a4c5de89da8e3bb1dfdf5fa43bab' && sha([src('tests/modules/audio-t416.mjs')]) === 'c01c08f243a6d9cfe05ce91154aa940feb9cfd4162cc76152f63356aea0bccdb',
      'AV1: los sonidos de los avisos y los tests de T4.16 siguen igual');
  });
}
