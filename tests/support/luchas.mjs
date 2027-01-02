// DC8 — Lo que comparten los módulos de la multicámara (el contrato, en luchas-dc8 y multicamara-dc8): una carrera de mentira, con cada coche
// donde se diga, y carreras de verdad con semilla fija.
import { existsSync } from 'node:fs';

/** Segundos de carrera por segundo real. */
export const PACE = { 1: 2.2, 2: 5, 4: 10, 8: 20 };
export const FIGHT_FILES = ['src/simulation/Fights.ts', 'src/scene3d/fightBoxes.ts', 'src/scene3d/fightCamera.ts', 'src/scene3d/fightLayer.ts', 'src/components/FightScreens.tsx'];
export const ready = () => FIGHT_FILES.every(f => existsSync(f));
/** Una línea a trozos: `line([[0, 14], [2, 5]])(1)` es 9,5. */
export const line = P => t => { if (t <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (t <= P[i][0]) return P[i - 1][1] + (P[i][1] - P[i - 1][1]) * (t - P[i - 1][0]) / (P[i][0] - P[i - 1][0]); return P.at(-1)[1]; };
/** Un adelantamiento entero, en segundos de reloj: ataca a los 2 s, se pone al lado, pasa a los 4,2 y se va. */
export const PASS = { gap: line([[0, 14], [2, 13], [3, 8], [3.6, 5], [4.2, 0], [5, -7], [7, -25]]), lat: line([[2, 0], [3, 2.4], [5, 2.4], [6, 0]]), attack: t => t >= 2 && t < 4.2 };

export async function openFights(server) {
  const load = p => server.ssrLoadModule(p), { fastView } = await load('/src/engine/RaceView.ts'), { OFFICIAL_CIRCUITS } = await load('/src/data/circuits.ts'), { buildTrackFromSvg } = await load('/src/utils/svgTrackParser.ts'), { firstCornerT } = await load('/src/simulation/PreRace.ts');
  const { FightWatch } = ready() ? await load('/src/simulation/Fights.ts') : {}, tracks = new Map(), trackOf = id => tracks.get(id) ?? tracks.set(id, buildTrackFromSvg(OFFICIAL_CIRCUITS[id])).get(id);

  /** Un coche en el metro `m` de carrera y a `lat` metros del eje, como lo da el motor. */
  const carAt = (track, { id, m, lat = 0, kmh = 250, status = 'running', pit = false, blue = false }) => {
    const progress = m / track.lapLengthMeters, P = track.points, k = ((progress % 1) + 1) % 1 * P.length, i = Math.floor(k), a = P[i % P.length], b = P[(i + 1) % P.length], u = k - i, n = a.angle + Math.PI / 2;
    return { id, progress, trackT: ((progress % 1) + 1) % 1, worldX: a.x + (b.x - a.x) * u + Math.cos(n) * lat, worldY: a.y + (b.y - a.y) * u + Math.sin(n) * lat, worldAngle: a.angle, currentSpeedKmh: kmh, status, isInPitLane: pit, isBlueFlagged: blue, drsActive: false, telemetry: { brake: 0, rpm: 11000 } };
  };
  const slowOf = more => ({ light: 'racing', flag: 'green', sectorFlags: ['green', 'green', 'green'], finished: false, paused: false, speed: 1, ...more });
  const viewOf = (cars, time, attacks = []) => ({ ...fastView({ cars, raceTimeSec: time, safetyCar: { progress: 0, isInPitLane: false, mode: 'idle', isDeployed: false } }), ...(attacks.length ? { a: attacks.flat() } : {}) });

  /**
   * Una carrera de mentira: `cars(t, ahead)` y `attacks(t)` dicen dónde va y a quién ataca cada uno a los `t` segundos de reloj; `ahead`, los metros
   * que ha corrido el grupo. Devuelve, fotograma a fotograma, qué recuadros hay, y la vida de cada uno.
   */
  const play = ({ circuit = 'monza', speed = 1, seconds = 12, fps = 60, rate = 60, max = 3, own = [], followed = null, from = 3.3, kmh = 250, cars, attacks = () => [], slow = {}, busy = () => false }) => {
    const track = trackOf(circuit), watch = new FightWatch(track), log = [], lives = new Map(), at = (v, t) => (typeof v === 'function' ? v(t) : v); let time = 500, metres = from * track.lapLengthMeters, view = null, sent = -Infinity;
    for (let k = 0; k <= seconds * fps; k++) {
      const t = k / fps, news = slowOf({ speed: at(speed, t), ...at(slow, t) }), run = news.paused ? 0 : PACE[news.speed] / fps; time += run; metres += run * kmh / 3.6;
      if (!view || (t - sent >= 1 / rate - 1e-9 && !news.paused)) { sent = t; view = viewOf(cars(t, metres).map(c => carAt(track, { kmh, ...c })), time, attacks(t)); }
      const fights = watch.step({ fast: view, slow: news, dt: 1 / fps, max: at(max, t), own: new Set(own), followed: at(followed, t), busy: busy(t) }).map(f => ({ ...f }));
      for (const f of fights) { const l = lives.get(f.id) ?? lives.set(f.id, { id: f.id, from: t, cars: [f.attacker, f.target], states: [] }).get(f.id); l.to = t; if (l.states.at(-1) !== f.state) l.states.push(f.state); }
      log.push({ t, fights });
    }
    return { log, lives: [...lives.values()], most: Math.max(...log.map(x => x.fights.length)), at: t => log.find(x => x.t >= t - 1e-9) };
  };
  /** Dos coches: el 1 ataca al 2 según `how`. `base`: por dónde va el 2. */
  const duel = (how = PASS, ids = [1, 2], base = 0) => ({ cars: (t, m) => [{ id: ids[1], m: m + base }, { id: ids[0], m: m + base - how.gap(t), lat: how.lat?.(t) ?? 0 }], attacks: t => (how.attack(t) ? [ids] : []) });
  /** Varias luchas a la vez. */
  const group = duels => ({ cars: (t, m) => duels.flatMap(d => d.cars(t, m)), attacks: t => duels.flatMap(d => d.attacks(t)) });

  /**
   * Una carrera de verdad, corrida por el motor: llama a `each` cada décima de carrera con lo que se manda a la pantalla. Apunta los cambios de
   * puesto en pista (`swaps`): cuándo, quién pasa a quién, en verde y desde la vuelta 2.
   */
  const real = async ({ circuit, laps, seed, until = Infinity }, each) => {
    const { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts'), { EngineHost } = await load('/src/engine/EngineHost.ts');
    const sim = new RaceSimulation(circuit); sim.setSeed(seed); sim.setFixedStep(0.05); sim.autoStartTyres = true; sim.seededPreparation = true; sim.accidentsFor = () => 'mas'; sim.totalLaps = laps; sim.initRace(); sim.lightState = 'racing'; sim.isPaused = false;
    const host = new EngineHost(sim), swaps = []; let next = 0, order = null;
    for (let n = 0; n < 2e5 && !sim.isFinished && sim.raceTimeSec < until; n++) {
      sim.update(0.05 / PACE[1]); const t = sim.raceTimeSec; if (t < next) continue; next = t + 0.0999;
      const now = new Map(sim.cars.filter(c => c.status === 'running' && !c.isInPitLane && !c.pitStop.isPitting).map(c => [c.id, c.progress])), lap = sim.activeTrack.lapLengthMeters;
      if (order) for (const [a, pa] of now) for (const [b, pb] of now) { const qa = order.get(a), qb = order.get(b); if (qa === undefined || qb === undefined || !(qa < qb && pa > pb)) continue; const A = sim.cars.find(c => c.id === a), B = sim.cars.find(c => c.id === b); if (pb > 1 && sim.raceFlagState === 'green' && !A.isBlueFlagged && !B.isBlueFlagged && !A.offTrack && !B.offTrack) swaps.push({ t, up: a, down: b }); }
      order = now; each({ t, host, sim, lap, fast: host.fastView(), slow: slowOf({ flag: sim.raceFlagState, sectorFlags: sim.sectorFlags ?? ['green', 'green', 'green'], finished: sim.isFinished }) });
    }
    return { swaps, sim };
  };
  return { load, trackOf, carAt, slowOf, viewOf, play, duel, group, real, firstCornerT, FightWatch };
}
