/**
 * Cámaras de la vista 3D (22/10/2026). Cada modo se comporta distinto:
 * - vista: el circuito entero, inclinado.
 * - cenital: desde arriba, siguiendo al coche elegido con el norte arriba (la vista de siempre).
 * - cenital-giro: desde arriba, girando con el coche para que se vea siempre en horizontal.
 * - persecucion: detrás del coche, algo elevada, girando con él.
 * - multicamara: la misma imagen que en persecución, con las luchas de los demás en recuadros (DC8, fightLayer.ts).
 * - tv: cámaras fijas junto a la pista; la realización corta a la más cercana sin planos de menos de 3 s.
 * - helicoptero: alto y adelantándose al coche por el trazado.
 * - a-bordo: a la altura del piloto, mirando adelante.
 * - libre: la mueve el jugador.
 * Suelo en (x, y) del mundo del juego (metros) y z hacia arriba.
 */
import { roadTunnelFor } from './roadTunnel';
import tvCameras from './tvCameras.json';
import tvBlind from './tvBlind.json';
import type { TrackDefinition } from '../data/barcelonaTrack';
import { axisDistance, besideTrack, frameAt } from './trackSpace';
import { HELI_SIDES, TV_BASE_PACE, TV_MIN_REAL_SEC, heliReach, planTv, tvReach, type TvShot } from './tvPlan';

export const CAMERA_MODES = ['vista', 'cenital', 'cenital-giro', 'persecucion', 'multicamara', 'tv', 'helicoptero', 'a-bordo', 'libre'] as const;
export type CameraMode3D = typeof CAMERA_MODES[number];
/** [DC8] La cámara que se ve y se oye: con la multicámara, la imagen grande es la de persecución. */
export type ShownCamera = Exclude<CameraMode3D, 'multicamara'>;

/**
 * [DC3, 01/01/2027] La cámara al elegir a un piloto (en la torre, el muro o la pista): desde la vista general o la libre, detrás de
 * él; las demás ya van con el elegido y se quedan. Al quitar la selección (`null`), las que van pegadas a un coche vuelven a la general.
 */
export function cameraOnSelect(mode: CameraMode3D, carId: number | null): CameraMode3D {
  if (carId !== null) return mode === 'vista' || mode === 'libre' ? 'persecucion' : mode;
  return mode === 'persecucion' || mode === 'multicamara' || mode === 'a-bordo' || mode === 'helicoptero' ? 'vista' : mode;
}

export const CAMERA_LABELS: Record<CameraMode3D, string> = {
  vista: 'Vista general', cenital: 'Cenital', 'cenital-giro': 'Cenital que gira', persecucion: 'Persecución', multicamara: 'Multicámara', tv: 'TV', helicoptero: 'Helicóptero', 'a-bordo': 'A bordo', libre: 'Libre',
};

export interface V3 { x: number; y: number; z: number }
/** `up`: hacia dónde queda la parte de arriba de la pantalla (solo hace falta mirando en vertical). */
export interface CameraView { position: V3; target: V3; fov: number; up?: V3 }
export interface CarPose { x: number; y: number; heading: number; t: number; speedMs?: number; z?: number; /** [CA5] Parado en su box, haciendo la parada. */ inBox?: boolean; /** [RV2] En qué lado del coche parado quedan los garajes: 1, su derecha; −1, su izquierda. */ garage?: 1 | -1 }

/** [CA8, 07/11/2026] Más cerca del coche (antes 12 m detrás y 3,5 m de alto). [19/11/2026, el usuario: «se ve el coche que le
 *  sigue»] Más cerca y más alta (antes 6,5 m y 2,2 m): mira por encima del coche de detrás aunque vaya pegado. */
export const CHASE_DISTANCE = 4.5;
export const CHASE_HEIGHT = 3;
export const ONBOARD_HEIGHT = 1.0;
export const HELICOPTER_HEIGHT = 60;
/** Duración mínima de un plano de TV (s de carrera). */
export const TV_MIN_SHOT_SEC = 3;
/** [MC] Con el coche dentro o fuera del túnel y la cámara en el otro lado, se corta antes (s de carrera). */
const TV_BLIND_CUT_SEC = 1.2;
/** [MC] Lo que cuenta de más, en tvBlind.json, una cámara que no ve el coche (la que lo ve a medias cuenta menos). */
const TV_HIDDEN_M = 400;
/** [MC] Con el coche tapado o demasiado lejos se corta aunque el plano lleve poco (s reales). */
const TV_LOST_REAL_SEC = 1.6;
/** [MC] El teleobjetivo más cerrado (grados): el coche que viene de lejos se ve venir. */
const TV_MIN_FOV = 4;
/** [MC] Segundos de carrera por segundo real a ×1, ×2, ×4 y ×8. */
const TV_PACES = [TV_BASE_PACE, 5, 10, 20];
export const nearestPace = (pace: number): number => TV_PACES.reduce((a, b) => (Math.abs(Math.log(b / pace)) < Math.abs(Math.log(a / pace)) ? b : a));
/** Vueltas por segundo de carrera a las que ruedan los coches con el reloj parado (la vuelta de formación). */
export const TV_ROLL_LAPS = 0.0078;

/** Altura de las cenitales a zoom 1 (m). */
export const CENITAL_HEIGHT = 120;

/** Desde arriba, justo encima del coche, con el norte arriba. */
export function cenitalView(car: CarPose, zoom = 1): CameraView {
  const z = (car.z ?? 0) + CENITAL_HEIGHT / Math.max(0.2, zoom);
  return { position: { x: car.x, y: car.y, z }, target: { x: car.x, y: car.y, z: car.z ?? 0 }, fov: 45, up: { x: 0, y: -1, z: 0 } };
}

/** Desde arriba girando con el coche: arriba de la pantalla, perpendicular a su marcha (el coche, en horizontal). */
export function cenitalGiroView(car: CarPose, zoom = 1): CameraView {
  const view = cenitalView(car, zoom);
  view.up = { x: Math.sin(car.heading), y: -Math.cos(car.heading), z: 0 };
  return view;
}

/** [CA5] Cámara de boxes: a un lado y algo por delante del coche parado, baja, para ver el cambio de ruedas. */
export function pitBoxView(car: CarPose): CameraView {
  const c = Math.cos(car.heading), s = Math.sin(car.heading), z = car.z ?? 0;
  // [RV2] Desde el lado del carril: con el coche en su cajón, al otro lado están los garajes.
  const side = car.garage === 1 ? -4.6 : 4.6;
  return {
    position: { x: car.x + c * 4.2 - s * side, y: car.y + s * 4.2 + c * side, z: z + 1.7 },
    target: { x: car.x, y: car.y, z: z + 0.45 },
    fov: 50,
  };
}

export function chaseView(car: CarPose): CameraView {
  const c = Math.cos(car.heading), s = Math.sin(car.heading), z = car.z ?? 0;
  return {
    position: { x: car.x - c * CHASE_DISTANCE, y: car.y - s * CHASE_DISTANCE, z: z + CHASE_HEIGHT },
    target: { x: car.x + c * 2, y: car.y + s * 2, z: z + 0.8 },
    fov: 55,
  };
}

export function onboardView(car: CarPose): CameraView {
  const c = Math.cos(car.heading), s = Math.sin(car.heading), z = car.z ?? 0;
  return {
    position: { x: car.x + c * 0.3, y: car.y + s * 0.3, z: z + ONBOARD_HEIGHT },
    target: { x: car.x + c * 40, y: car.y + s * 40, z: z + 0.6 },
    fov: 70,
  };
}

/** Desde arriba y detrás, mirando al punto del trazado unos 50 m por delante del coche. */
export function helicopterView(car: CarPose, track: TrackDefinition): CameraView {
  const ahead = frameAt(track, car.t + 50 / (track.lapLengthMeters || 5000));
  const c = Math.cos(car.heading), s = Math.sin(car.heading);
  return {
    position: { x: car.x - c * 35, y: car.y - s * 35, z: (car.z ?? 0) + HELICOPTER_HEIGHT },
    target: { x: ahead.x, y: ahead.y, z: 0 },
    fov: 45,
  };
}

/** El circuito entero, desde lo alto de un lado y algo inclinado. */
export function overviewView(track: TrackDefinition, aspect = 16 / 9): CameraView {
  // Límites del trazado (no los del dibujo, que llevan margen).
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const p of track.points) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const span = Math.max((maxX - minX) / aspect, maxY - minY);
  const height = span * 1.05;
  return { position: { x: cx, y: cy + height * 0.55, z: height }, target: { x: cx, y: cy + height * 0.05, z: 0 }, fov: 50 };
}

const tvCache = new WeakMap<TrackDefinition, V3[]>();

/** Cámaras fijas de TV repartidas por la vuelta, siempre fuera de la pista. [MC3] En los circuitos con su mundo montado son las
 *  buscadas para que ningún edificio, grada o árbol tape el coche (tvCameras.json, m sobre el suelo); en el resto, alternando lados. */
export function tvCamerasFor(track: TrackDefinition, circuitId: string): V3[] {
  const cached = tvCache.get(track);
  if (cached) return cached;
  const found = (tvCameras as unknown as Record<string, [number, number, number, number[]?][]>)[circuitId];
  if (found) { const own = found.map(([x, y, z]) => ({ x, y, z })); tvCache.set(track, own); return own; }
  const half = (track.trackWidthMeters || 12) / 2;
  const count = Math.max(8, Math.ceil((track.lapLengthMeters || 4000) / 350));
  const cams: V3[] = [];
  for (let k = 0; k < count; k++) {
    const t = (k + 0.5) / count;
    let placed: V3 | null = null;
    for (const side of k % 2 ? [-1, 1] : [1, -1]) {
      for (let dist = half + 14; dist <= half + 60 && !placed; dist += 6) {
        const p = besideTrack(track, t, side, dist);
        if (axisDistance(track, p, half + 10) >= half + 8) placed = { x: p.x, y: p.y, z: 9 };
      }
      if (placed) break;
    }
    cams.push(placed ?? (() => { const p = besideTrack(track, t, 1, half + 80); return { x: p.x, y: p.y, z: 12 }; })());
  }
  tvCache.set(track, cams);
  return cams;
}

/** [MC] Lo que enseña cada una de las buscadas: pares de metros de la vuelta (de, a) que ningún árbol debe tapar. */
export const tvSight = (circuitId: string): readonly (readonly number[])[] => ((tvCameras as unknown as Record<string, [number, number, number, number[]?][]>)[circuitId] ?? []).map(c => c[3] ?? []);

/** Realización de TV. [MC, 25/12/2026] Sigue un guion de la vuelta entera (`tvPlan.ts`): planos de unos cinco segundos de quien mira, desde la
 *  cámara que ve venir el coche, y el helicóptero donde ninguna fija aguanta. Antes saltaba a la más cercana cada segundo y medio. */
export class TvDirector {
  private readonly cams: V3[];
  /** [MC] Desde este índice, las de dentro del túnel: solo se usan con el coche bajo techo, que desde fuera no se ve. */
  private readonly firstInTunnel: number;
  private readonly inTunnel: (x: number, y: number) => boolean;
  /** [MC] Por cámara, los tramos de la vuelta (de, a, m) en los que algo le tapa el coche o le estropea el plano, medidos en píxeles, y los
   *  metros que cuenta de más por ello al elegir (tvBlind.json). */
  private readonly blind: Record<string, number[][]>;
  private readonly track: TrackDefinition;
  private readonly lap: number;
  private readonly plans = new Map<number, TvShot[]>();
  private pace = TV_BASE_PACE;
  private current = -1;
  private since = -Infinity;
  private sinceReal = -Infinity;
  /** Segundos de carrera que cuenta la realización: los del reloj o, si está parado y el coche rueda, los que le corresponden a lo que avanza. */
  private clock = 0;
  /** Los del último fotograma. */
  raceStep = 0;
  private rolling = TV_BASE_PACE;
  private lastRace = NaN;
  private lastReal = NaN;
  private lastAt: { x: number; y: number } | null = null;
  /** Hacia dónde va el coche. */
  private way = { c: 0, s: 0 };

  constructor(track: TrackDefinition, circuitId: string) {
    this.blind = (tvBlind as Record<string, Record<string, number[][]>>)[circuitId] ?? {}; this.track = track; this.lap = track.lapLengthMeters;
    const open = tvCamerasFor(track, circuitId), tunnel = roadTunnelFor(circuitId), pts = track.points, half = (track.trackWidthMeters || 12) / 2;
    // Dos, en lo alto de la pared del lado del mar (la de fuera de la curva, la que ve más lejos).
    const under = tunnel ? [0.27, 0.75].map(k => {
      const i = Math.round(tunnel.first + (tunnel.last - tunnel.first) * k), a = pts[i - 1], b = pts[i + 1], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, d = tunnel.seaSide * (half + 0.9);
      return { x: pts[i].x - (b.y - a.y) / l * d, y: pts[i].y + (b.x - a.x) / l * d, z: tunnel.clearanceM - 1.9 };
    }) : [];
    this.cams = [...open, ...under]; this.firstInTunnel = open.length; this.inTunnel = tunnel?.inside ?? (() => false);
  }

  /** Cuántas cámaras fijas hay: de ahí en adelante, los lados del helicóptero. */
  get fixed(): number { return this.cams.length; }

  private readonly blindAt = (cam: number | string, m: number): number => (this.blind[cam] ?? []).reduce((w, [a, b, cost]) => (m >= a && m <= b ? Math.max(w, cost) : w), 0);

  /** El guion al ritmo del juego (×1, ×2, ×4 y ×8 tienen cada uno el suyo). */
  private plan(): TvShot[] {
    const pace = nearestPace(this.pace);
    let plan = this.plans.get(pace);
    if (!plan) { plan = planTv({ track: this.track, cams: this.cams, firstInTunnel: this.firstInTunnel, inTunnel: this.inTunnel, blind: this.blindAt, pace }); this.plans.set(pace, plan); }
    return plan;
  }

  /** `realSec`: el reloj de quien mira (s); sin él, el de la carrera a ×1. */
  view(car: CarPose, timeSec: number, realSec = timeSec / TV_BASE_PACE): { cameraIndex: number; view: CameraView; flying: boolean } {
    // A qué ritmo corre la carrera para quien mira (se mide: la pausa y la cámara lenta no cuentan).
    // En la vuelta de formación y al seguir de largo tras la meta el reloj de carrera está parado y los coches no: el tiempo lo marca lo que avanza el coche.
    const moved = this.lastAt ? Math.hypot(car.x - this.lastAt.x, car.y - this.lastAt.y) : 0, ran = timeSec - this.lastRace, stopped = !(ran > 0);
    const dRace = this.raceStep = !stopped ? ran : moved > 150 ? 0 : moved / (this.lap * TV_ROLL_LAPS), dReal = realSec - this.lastReal; this.lastRace = timeSec; this.lastReal = realSec; this.clock += dRace;
    if (dRace > 0 && dReal > 1e-4 && dReal < 0.5) {
      const k = 1 - Math.exp(-dReal * 4), rate = Math.min(24, Math.max(TV_BASE_PACE / 2, dRace / dReal)); this.rolling = stopped ? this.rolling + (rate - this.rolling) * k : rate;
      this.pace += ((stopped ? nearestPace(this.rolling) : rate) - this.pace) * k;
    }
    const m = (((car.t % 1) + 1) % 1) * this.lap, covered = this.inTunnel(car.x, car.y), plan = this.plan();
    const shot = plan.find(s => (m >= s.from && m < s.to) || (m + this.lap >= s.from && m + this.lap < s.to)) ?? plan[0], want = shot.cam;
    // Otro coche, o el mismo que ha saltado de sitio: se elige de nuevo.
    const jump = this.lastAt !== null && Math.hypot(car.x - this.lastAt.x, car.y - this.lastAt.y) > 150; if (this.lastAt && !jump) { const x = car.x - this.lastAt.x, y = car.y - this.lastAt.y, l = Math.hypot(x, y); if (l > 0.02) this.way = { c: x / l, s: y / l }; } this.lastAt = { x: car.x, y: car.y };
    const cur = this.current, heli = cur >= this.fixed;
    // La de antes ya no sirve: dentro y fuera del túnel no se ven, algo tapa el coche o se ha quedado lejos.
    const lost = cur >= 0 && (heli ? covered : (cur >= this.firstInTunnel) !== covered || this.blindAt(cur, m) >= TV_HIDDEN_M || Math.hypot(this.cams[cur].x - car.x, this.cams[cur].y - car.y) > tvReach(car.x - this.cams[cur].x, car.y - this.cams[cur].y, this.way.c, this.way.s));
    if (cur < 0 || jump || (want !== cur && this.clock - this.since >= TV_MIN_SHOT_SEC && (lost ? realSec - this.sinceReal >= TV_LOST_REAL_SEC : realSec - this.sinceReal >= TV_MIN_REAL_SEC - 0.4))
      || (cur >= 0 && lost && want !== cur && (cur >= this.firstInTunnel && cur < this.fixed) !== covered && this.clock - this.since >= TV_BLIND_CUT_SEC)) {
      this.current = want; this.since = this.clock; this.sinceReal = realSec;
    }
    const target = { x: car.x, y: car.y, z: (car.z ?? 0) + 0.6 };
    if (this.current >= this.fixed) {
      const [a, b] = HELI_SIDES[this.current - this.fixed], { out, up } = heliReach(this.pace);
      return { cameraIndex: this.current, flying: true, view: { position: { x: car.x + a * out, y: car.y + b * out, z: (car.z ?? 0) + up }, target, fov: 34 } };
    }
    const cam = this.cams[this.current], d = Math.hypot(cam.x - car.x, cam.y - car.y);
    // Teleobjetivo: cuanto más lejos el coche, más cerrado el plano.
    const fov = Math.max(TV_MIN_FOV, Math.min(45, 2 * Math.atan(18 / Math.max(1, d)) * 180 / Math.PI));
    return { cameraIndex: this.current, flying: false, view: { position: { ...cam }, target, fov } };
  }
}
