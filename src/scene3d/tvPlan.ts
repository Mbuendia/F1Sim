/**
 * [MC, 25/12/2026] El guion de la televisión: qué cámara enseña cada tramo de la vuelta. Se decide de una vez para la vuelta entera, como
 * haría un realizador, en vez de saltar siempre a la más cercana (cortaba cada segundo y medio). Un plano dura unos cinco segundos de
 * quien mira, ve venir el coche hacia el final de la recta y no barre de golpe a su paso. Donde ninguna cámara fija aguanta, sigue el
 * helicóptero; y con el juego acelerado, en el que una vuelta dura muy pocos segundos, casi todo es suyo.
 */
import type { TrackDefinition } from '../data/barcelonaTrack';

export interface TvSpot { x: number; y: number }
/** Un tramo del guion: de `from` a `to` (m, `to` puede pasar de la vuelta) con la cámara `cam`. */
export interface TvShot { from: number; to: number; cam: number }

/** Segundos de carrera por segundo real a ×1. */
export const TV_BASE_PACE = 2.2;
/** Ningún plano dura menos de esto en el reloj de quien mira. */
export const TV_MIN_REAL_SEC = 3;
/** Lo que se busca: planos de entre cuatro y siete segundos; el helicóptero, para lo que no ven las fijas. */
const GOOD_SEC = 4.2, LONG_SEC = 7, MAX_SEC = 11, HELI_COST = 2.4, CUT = 2;
/** Metros a los que una cámara fija empieza a dejar de servir, y a los que ya no se usa. */
const FAR_M = 230;
export const TV_LOST_M = 300;
/** Al final de una recta, la cámara ve venir el coche de cara desde mucho más lejos, con el teleobjetivo, sin apenas girar. */
export const TV_FRONT_M = 520;
/** Hasta dónde sirve una cámara: `x`, `y`, del coche respecto a ella; `c`, `s`, hacia dónde va el coche. */
export const tvReach = (x: number, y: number, c: number, s: number): number => (x * c + y * s < -0.95 * Math.hypot(x, y) ? TV_FRONT_M : TV_LOST_M);
/** Radianes por segundo real que puede girar una cámara sin marear. */
const PAN = 1;
const STEP = 25;

/** Desde dónde sigue el helicóptero: cuatro lados fijos, para que la imagen no gire con el coche. Alto y lejos según el ritmo. */
export const HELI_SIDES: readonly [number, number][] = [[0.71, 0.71], [-0.71, 0.71], [-0.71, -0.71], [0.71, -0.71]];
export const heliReach = (pace: number): { out: number; up: number } => { const k = Math.min(4, Math.max(1, Math.pow(pace / TV_BASE_PACE, 0.68))); return { out: 60 * k, up: 74 * k }; };

/** Velocidad aproximada (m/s) en cada paso de la vuelta: lo que dejan las curvas, frenando antes y acelerando después. */
export function lapSpeeds(track: TrackDefinition, step = STEP): { x: number; y: number; c: number; s: number; v: number }[] {
  const pts = track.points, n = pts.length, lap = track.lapLengthMeters, N = Math.max(8, Math.floor(lap / step)), at = (m: number) => pts[((Math.round(m * n / lap) % n) + n) % n];
  const out = Array.from({ length: N }, (_, i) => {
    const m = i * lap / N, a = at(m - 14), p = at(m), b = at(m + 14), h0 = Math.atan2(p.y - a.y, p.x - a.x), h1 = Math.atan2(b.y - p.y, b.x - p.x), turn = Math.abs(Math.atan2(Math.sin(h1 - h0), Math.cos(h1 - h0))) / 14, h = Math.atan2(b.y - a.y, b.x - a.x);
    return { x: p.x, y: p.y, c: Math.cos(h), s: Math.sin(h), v: Math.min(88, Math.sqrt(32 / Math.max(turn, 1e-4))) };
  });
  const d = lap / N;
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i < 2 * N; i++) { const a = out[i % N], b = out[(i + 1) % N]; b.v = Math.min(b.v, Math.sqrt(a.v * a.v + 2 * 9 * d)); }
    for (let i = 2 * N; i > 0; i--) { const a = out[i % N], b = out[(i - 1) % N]; b.v = Math.min(b.v, Math.sqrt(a.v * a.v + 2 * 34 * d)); }
  }
  return out;
}

export interface TvPlanInput {
  track: TrackDefinition; cams: readonly TvSpot[];
  /** Desde este índice, las de dentro de un túnel. */
  firstInTunnel: number; inTunnel(x: number, y: number): boolean;
  /** Metros que cuenta de más la cámara `i` en `m` (400, no ve el coche; 150, plano feo). Las del helicóptero, `h0` a `h3`. */
  blind(cam: number | string, m: number): number;
  /** Segundos de carrera por segundo real. */
  pace: number;
}

/** El guion de una vuelta. Las cámaras `cams.length` a `+3` son los cuatro lados del helicóptero. */
export function planTv(o: TvPlanInput): TvShot[] {
  const road = lapSpeeds(o.track), N = road.length, lap = o.track.lapLengthMeters, d = lap / N, fixed = o.cams.length, C = fixed + HELI_SIDES.length, sec = road.map(q => d / q.v / o.pace);
  const covered = road.map(q => o.inTunnel(q.x, q.y));
  if (sec.reduce((a, b) => a + b, 0) < 12 && !covered.some(Boolean)) return [{ from: 0, to: lap, cam: fixed }];
  // Lo que cuesta cada cámara en cada paso, ya multiplicado por lo que dura, y su suma corrida (dos vueltas).
  const sums: Float64Array[] = [];
  for (let c = 0; c < C; c++) {
    const S = new Float64Array(2 * N + 1), one = road.map((q, i) => {
      const m = i * d, heli = c >= fixed, w = o.blind(heli ? `h${c - fixed}` : c, m), hide = w >= 400 ? 14 : w > 0 ? 2.5 : 0;
      if (heli) return (covered[i] ? 14 : hide + HELI_COST) * sec[i];
      if ((c >= o.firstInTunnel) !== covered[i]) return 14 * sec[i];
      const cam = o.cams[c], x = q.x - cam.x, y = q.y - cam.y, D = Math.hypot(x, y) || 1, pan = Math.abs(q.c * y - q.s * x) * q.v * o.pace / (D * D), reach = tvReach(x, y, q.c, q.s);
      return (hide + (D > reach ? 14 : (reach > TV_LOST_M ? (D > 250 ? 1.4 + (D - 250) / 300 : 0) : Math.max(0, D - FAR_M) / 12)) + Math.max(0, pan - PAN) * 0.6 + (q.c * x + q.s * y > 40 ? 0.35 : 0)) * sec[i];
    });
    for (let i = 0; i < 2 * N; i++) S[i + 1] = S[i] + one[i % N];
    sums.push(S);
  }
  const clock = new Float64Array(2 * N + 1); for (let i = 0; i < 2 * N; i++) clock[i + 1] = clock[i] + sec[i % N];
  /** Mejor guion de `a` a `b` (pasos), por programación dinámica: cada plano cuesta lo suyo, el corte y lo que se aparte de una buena duración. */
  const solve = (a: number, b: number): TvShot[] => {
    const cost = new Float64Array((b - a + 1) * C).fill(Infinity), back = new Int32Array((b - a + 1) * C).fill(-1), top = new Int32Array((b - a + 1) * 2).fill(-1);
    for (let j = a + 1; j <= b; j++) {
      for (let i = j - 1; i >= a; i--) {
        const T = clock[j] - clock[i];
        if (T > MAX_SEC && j - i > 1) break;
        const short = T < TV_MIN_REAL_SEC ? 9 + (TV_MIN_REAL_SEC - T) * 12 : 0, off = CUT + short + Math.max(0, GOOD_SEC - T) * 1.1 + Math.max(0, T - LONG_SEC) * 0.5;
        for (let c = 0; c < C; c++) {
          // Viene de la mejor de las otras; de helicóptero a helicóptero no se corta.
          let from = -1, w = i === a ? 0 : Infinity;
          if (i > a) for (let k = 0; k < 2; k++) { const e = top[(i - a) * 2 + k]; if (e < 0 || e === c) continue; const z = cost[(i - a) * C + e] + (e >= fixed && c >= fixed ? 8 : 0); if (z < w) { w = z; from = e; } }
          const tunnel = c >= o.firstInTunnel && c < fixed, z = w + sums[c][j] - sums[c][i] + (tunnel ? 3 + Math.max(0, 1.8 - T) * 8 : off), k = (j - a) * C + c;
          if (z < cost[k]) { cost[k] = z; back[k] = i * C + (from < 0 ? c : from); }
        }
      }
      let e0 = -1, e1 = -1; const at = (j - a) * C;
      for (let c = 0; c < C; c++) if (e0 < 0 || cost[at + c] < cost[at + e0]) { e1 = e0; e0 = c; } else if (e1 < 0 || cost[at + c] < cost[at + e1]) e1 = c;
      top[(j - a) * 2] = e0; top[(j - a) * 2 + 1] = e1;
    }
    const out: TvShot[] = [];
    for (let j = b, c = top[(b - a) * 2]; j > a;) { const q = back[(j - a) * C + c], i = Math.floor(q / C); out.unshift({ from: i * d, to: j * d, cam: c }); c = q - i * C; j = i; }
    return out;
  };
  // Primero vuelta y media para ver dónde conviene cortar; luego, la vuelta justa desde uno de esos cortes, para que cierre.
  const free = solve(0, Math.floor(N * 1.5)), cutAt = free[Math.max(1, Math.floor(free.length / 2))]?.from ?? 0, a = Math.round(cutAt / d) % N;
  return solve(a, a + N);
}
