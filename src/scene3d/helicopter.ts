/**
 * [DC7, 01/01/2027] El vuelo del helicóptero. El piloto conoce el circuito: su línea es la del coche promediada unos segundos antes y después
 * (ataja las curvas, llega antes a las frenadas y se queda atrás en las rectas). A su alrededor cambia de lado según un plan de la vuelta hecho
 * de antemano, que evita los edificios (`heliPlan.json`, de `scripts/build-helicopter.mjs`). El operador encuadra con algo de retraso y la
 * imagen vibra un poco. Sin azar: el mismo coche, el mismo vuelo. Contrato: docs/design/dc7-helicoptero/propuesta.md.
 */
import type { TrackDefinition } from '../data/barcelonaTrack';
import { TV_ROLL_LAPS, nearestPace, type CameraView, type CarPose } from './cameras';
import { TV_BASE_PACE, lapSpeeds } from './tvPlan';
import heliPlan from './heliPlan.json';

interface Spot { x: number; y: number }
/** Cómo se vuela: segundos de carrera que se promedian, distancia y altura a ×1 (m), ángulo de la cámara, cuánto se balancea con el coche parado y desde qué lado (rad). */
export interface FlightStyle { sigma: number; out: number; up: number; fov: number; sway: number; side(level: number, phase: number): number }

/** Cuánto sube y se aleja a ×1, ×2, ×4 y ×8: entre uno y otro se mezclan los dos planes vecinos. */
export const HELI_LEVELS = [1, 1.75, 2.8, 4];
/** Lados desde los que elige el plan, y cada cuántos segundos de carrera. */
export const HELI_TURN = 24, HELI_STEP_SEC = 0.5;
/** Ajustes de la cámara «Helicóptero» y los circuitos que piden otros. */
export const HELI_STYLE = { sigma: 3, out: 46, up: 66, fov: 42, sway: 0.33 };
export const HELI_STYLE_BY: Record<string, { sigma?: number; out?: number; up?: number }> = { monaco: { sigma: 2, out: 42 }, monza: { out: 54, up: 58 } };
const TV_STYLE = { sigma: 2, out: 60, up: 74, fov: 34, sway: 0.33 };
/** Lo deprisa que corrige el piloto (1/s de carrera) y el operador (1/s de quien mira). */
const PILOT = 0.5, OPERATOR = 1.6;
/** Vibración, en partes de media imagen. */
const SHAKE = 0.0011;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Curva suave por cuatro valores seguidos (B-spline cúbica). */
const blend = (a: number, b: number, c: number, d: number, u: number) => ((1 - u) ** 3 * a + (3 * u ** 3 - 6 * u * u + 4) * b + (-3 * u ** 3 + 3 * u * u + 3 * u + 1) * c + u ** 3 * d) / 6;
const mod = (i: number, n: number) => ((i % n) + n) % n;

/** La vuelta tipo contada en segundos de carrera, y la línea del piloto. */
export class HeliCourse {
  /** Lo que dura la vuelta tipo (s de carrera). */
  readonly lapSec: number;
  private readonly road: ReturnType<typeof lapSpeeds>;
  private readonly when: number[] = [0];
  private readonly path: Spot[] = [];
  private readonly lines = new Map<number, Spot[]>();

  constructor(private readonly track: TrackDefinition) {
    const road = this.road = lapSpeeds(track, 10), N = road.length, d = track.lapLengthMeters / N;
    for (let i = 0; i < N; i++) this.when.push(this.when[i] + d / road[i].v);
    this.lapSec = this.when[N];
    for (let j = 0, i = 0, M = Math.ceil(this.lapSec * 4); j < M; j++) {
      const t = j * this.lapSec / M; while (this.when[i + 1] <= t) i++;
      const u = (t - this.when[i]) / (this.when[i + 1] - this.when[i]), a = road[i], b = road[(i + 1) % N]; this.path.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
    }
  }

  /** Segundo de la vuelta tipo en el que el coche pasa por la fracción `t`, y su velocidad allí (m/s). */
  phase(t: number): number { const q = mod(t, 1) * this.road.length, i = Math.min(this.road.length - 1, Math.floor(q)); return this.when[i] + (this.when[i + 1] - this.when[i]) * (q - i); }
  speed(t: number): number { return this.road[Math.min(this.road.length - 1, Math.floor(mod(t, 1) * this.road.length))].v; }
  /** La vuelta entera en metros. */
  get meters(): number { return this.track.lapLengthMeters; }
  /** En qué fracción de la vuelta está de verdad: `t`, o el punto más cercano si no cuadra con su sitio (al colocarse en la parrilla `t` no cambia). */
  fraction(car: CarPose): number {
    const P = this.track.points, n = P.length, far = (i: number) => Math.hypot(P[mod(i, n)].x - car.x, P[mod(i, n)].y - car.y), here = Math.round(mod(car.t, 1) * n); let best = here, gap = far(here);
    if (gap > 25) for (let i = here - Math.round(n * 0.15); i <= here + n * 0.15; i++) { const d = far(i); if (d < gap) { gap = d; best = i; } }
    if (best === here) return mod(car.t, 1);
    // Entre dos puntos del trazado, para que avance seguido y no a saltos.
    const a = P[mod(best - 1, n)], b = P[mod(best + 1, n)], l = (b.x - a.x) ** 2 + (b.y - a.y) ** 2 || 1, u = ((car.x - a.x) * (b.x - a.x) + (car.y - a.y) * (b.y - a.y)) / l;
    return mod(best - 1 + 2 * Math.min(1, Math.max(0, u)), n) / n;
  }
  /** Por dónde va el coche en ese segundo de la vuelta. */
  carAt(phase: number): Spot { const M = this.path.length, q = mod(phase, this.lapSec) / this.lapSec * M, i = Math.floor(q), a = this.path[i % M], b = this.path[(i + 1) % M]; return { x: a.x + (b.x - a.x) * (q - i), y: a.y + (b.y - a.y) * (q - i) }; }

  /** Por dónde va el piloto en ese segundo, promediando `sigma` segundos. */
  lineAt(phase: number, sigma: number): Spot {
    const key = Math.round(sigma * 2) / 2, M = this.path.length; let L = this.lines.get(key);
    if (!L) {
      const s = key * M / this.lapSec, R = Math.ceil(3 * s), w = Array.from({ length: 2 * R + 1 }, (_, i) => Math.exp(-(((i - R) / s) ** 2) / 2)), sum = w.reduce((a, b) => a + b, 0);
      L = this.path.map((_, j) => { let x = 0, y = 0; for (let i = -R; i <= R; i++) { const p = this.path[mod(j + i, M)]; x += p.x * w[i + R]; y += p.y * w[i + R]; } return { x: x / sum, y: y / sum }; }); this.lines.set(key, L);
    }
    const q = mod(phase, this.lapSec) / this.lapSec * M, i = Math.floor(q), u = q - i, [a, b, c, d] = [-1, 0, 1, 2].map(o => L[mod(i + o, M)]);
    return { x: blend(a.x, b.x, c.x, d.x, u), y: blend(a.y, b.y, c.y, d.y, u) };
  }
}

/** El plan de lados de una velocidad: letras («a» a «x», una cada medio segundo) hechas giro suave y cerrado de vuelta a vuelta. */
export function heliSides(letters: string, lapSec: number): (phase: number) => number {
  const n = letters.length, th = Array.from(letters, c => (c.charCodeAt(0) - 97) * 2 * Math.PI / HELI_TURN);
  for (let i = 1; i < n; i++) th[i] = th[i - 1] + wrap(th[i] - th[i - 1]);
  const round = Math.round((th[n - 1] + wrap(th[0] - th[n - 1]) - th[0]) / 2 / Math.PI) * 2 * Math.PI; let soft = th;
  const at = (i: number) => soft[mod(i, n)] + Math.floor(i / n) * round;
  for (let r = 0; r < 10; r++) soft = soft.map((_, i) => (at(i - 1) + 2 * at(i) + at(i + 1)) / 4);
  return phase => { const q = mod(phase, lapSec) / lapSec * n, i = Math.floor(q); return blend(at(i - 1), at(i), at(i + 1), at(i + 2), q - i); };
}

/** Un helicóptero en el aire. `still`: con «reducir movimiento», sin vibración ni balanceo. */
export class HelicopterFlight {
  still = false;
  private pace = TV_BASE_PACE;
  /** Segundos de quien mira que lleva en el aire. */
  private real = 0;
  private s: { id: number; at: Spot & { z: number }; vz: number; /** El segundo de la vuelta del piloto, el del coche y su ritmo. */ f: number; goal: number; rate: number; was: number; idle: number; swing: number;
    prev: { x: number; y: number; z: number }; aim: { x: number; y: number; z: number }; drift: { x: number; y: number; z: number } } | null = null;
  private last: CameraView | null = null;

  constructor(private readonly course: HeliCourse, private readonly ground: (x: number, y: number) => number, public style: FlightStyle) {}

  /** El vuelo de un circuito, o `null` si no tiene plan. */
  static over(circuitId: string, course: HeliCourse, ground: (x: number, y: number) => number): HelicopterFlight | null {
    const plan = (heliPlan as Record<string, string[]>)[circuitId]; if (!plan) return null;
    const sides = plan.map(l => heliSides(l, course.lapSec));
    return new HelicopterFlight(course, ground, { ...HELI_STYLE, ...HELI_STYLE_BY[circuitId], side: (level, phase) => sides[level](phase) });
  }

  /** El de un plano de la televisión: el mismo vuelo, desde un lado fijo. */
  static shot(course: HeliCourse, ground: (x: number, y: number) => number): HelicopterFlight { return new HelicopterFlight(course, ground, { ...TV_STYLE, side: () => 0 }); }

  /** Otro plano (corte): empieza ya colocado, con el coche en el centro. */
  restart(): void { this.s = null; }

  /** `ran`: lo que ha corrido el reloj de la carrera (s); en la vuelta de formación y tras la meta está parado y manda lo que avanza el coche. */
  view(car: CarPose, id: number, speedMs: number, ran: number, dt: number, lens = 1): CameraView {
    if (this.s && this.last && !(dt > 0)) return this.last;
    const { style, course } = this, lap = course.lapSec, now = { x: car.x, y: car.y, z: (car.z ?? 0) + 0.8 }, t = course.fraction(car), ph = course.phase(t), moved = this.s ? Math.hypot(now.x - this.s.prev.x, now.y - this.s.prev.y) : 0;
    // Un corte: de golpe muy lejos (otro piloto, una carrera que salta) o una imagen parada mucho rato.
    if (this.s && (dt > 1 || moved > 150 + 130 * Math.max(ran > 0 ? ran : 0, this.pace * dt))) this.s = null;
    // Con el reloj parado, el ritmo lo dice lo que avanza el coche (como en la tele); si se para, baja poco a poco.
    const wanted = ran > 0 && dt > 0 ? ran / dt : this.s?.id === id ? nearestPace(Math.max(0.1, moved / dt / (course.meters * TV_ROLL_LAPS))) : this.pace;
    this.pace = this.s ? this.pace + (wanted - this.pace) * (1 - Math.exp(-dt * (ran > 0 ? 3 : 0.7))) : wanted; this.real += dt;
    const dr = dt > 0 ? (ran > 0 ? ran : this.pace * dt) : 0, k = Math.min(4, Math.max(1, Math.pow(this.pace / TV_BASE_PACE, 0.68)));
    const low = Math.min(2, HELI_LEVELS.findIndex((_, i) => k <= (HELI_LEVELS[i + 1] ?? Infinity))), mix = Math.min(1, Math.max(0, (k - HELI_LEVELS[low]) / (HELI_LEVELS[low + 1] - HELI_LEVELS[low])));
    const s = this.s ??= { id, at: { x: 0, y: 0, z: NaN }, vz: 0, f: ph, goal: ph, rate: speedMs / course.speed(t), was: ph, idle: 0, swing: 0, prev: now, aim: { ...now }, drift: { x: 0, y: 0, z: 0 } };
    let step = ph - s.was; step -= Math.round(step / lap) * lap; s.was = ph;
    // Otro piloto que va cerca: vuela hasta él.
    if (s.id !== id) { s.id = id; s.goal += step; step = 0; s.prev = now; }
    // Si su sitio en la vuelta salta sin que el coche se haya movido tanto (al colocarse en la parrilla), no es velocidad.
    const most = dr > 0 ? 1.5 * moved / course.speed(t) / dr : 0, pull = dr > 0 ? Math.max(-most, Math.min(most, step / dr)) : 0, from = s.goal; s.goal += step;
    // Con el coche parado se queda en el aire, balanceándose despacio a su alrededor.
    s.idle += ((this.still || pull > 0.15 ? 0 : 1) - s.idle) * (1 - Math.exp(-dt / 2)); s.swing += s.idle * dt * 0.22;
    const sway = this.still ? 0 : style.sway * s.idle * Math.sin(s.swing), breathe = this.still ? 1 : 1 + 0.06 * Math.sin(this.real * 0.23), lift = this.still ? 1 : 1 + 0.07 * Math.sin(this.real * 0.31 + 1);
    const n = Math.max(1, Math.ceil(dr / 0.05)), h = dr / n;
    for (let i = 1; i <= n; i++) {
      s.rate += (PILOT * PILOT * (from + step * i / n - s.f) + 2 * PILOT * (pull - s.rate)) * h; s.f += s.rate * h;
      const mid = { x: 0, y: 0 }; s.at.x = s.at.y = 0;
      for (const [level, w] of [[low, 1 - mix], [low + 1, mix]]) {
        if (w < 1e-6) continue;
        const grow = HELI_LEVELS[level], l = course.lineAt(s.f, style.sigma * Math.sqrt(grow)), th = style.side(level, s.f) + sway, out = style.out * grow * breathe;
        mid.x += l.x * w; mid.y += l.y * w; s.at.x += (l.x + Math.cos(th) * out) * w; s.at.y += (l.y + Math.sin(th) * out) * w;
      }
      const z = Math.max(this.ground(mid.x, mid.y), this.ground(s.at.x, s.at.y) - 10) + style.up * k * lift;
      if (Number.isNaN(s.at.z)) s.at.z = z;
      s.vz += Math.max(-3, Math.min(3, 0.25 * (z - s.at.z) - s.vz)) * h; s.at.z += s.vz * h;
    }
    // El operador: sabe a qué velocidad va el coche, con un poco de retraso, y corrige más deprisa cuanto más se le va del centro.
    const half = Math.hypot(s.at.x - now.x, s.at.y - now.y, s.at.z - now.z) * Math.tan(style.fov / lens * Math.PI / 360);
    if (dt > 0) {
      const learn = 1 - Math.exp(-dt / 0.3); for (const q of ['x', 'y', 'z'] as const) { s.drift[q] += ((now[q] - s.prev[q]) / dt - s.drift[q]) * learn; }
      const away = Math.hypot(now.x - s.aim.x, now.y - s.aim.y) / half, fix = 1 - Math.exp(-dt * (OPERATOR + 22 * (away / 0.55) ** 3));
      for (const q of ['x', 'y', 'z'] as const) { s.aim[q] += s.drift[q] * dt; s.aim[q] += (now[q] - s.aim[q]) * fix; }
    }
    s.prev = now;
    const r = this.real * 2 * Math.PI, size = this.still ? 0 : half * SHAKE, yaw = Math.atan2(s.aim.y - s.at.y, s.aim.x - s.at.x);
    const across = size * (Math.sin(r * 5.3) + 0.7 * Math.sin(r * 8.9 + 1) + 0.5 * Math.sin(r * 12.7 + 2)), along = size * (Math.sin(r * 6.1 + 3) + 0.7 * Math.sin(r * 9.7) + 0.5 * Math.sin(r * 11.3 + 5));
    return this.last = { position: { ...s.at }, target: { x: s.aim.x - Math.sin(yaw) * across, y: s.aim.y + Math.cos(yaw) * across, z: s.aim.z + along }, fov: style.fov };
  }
}
