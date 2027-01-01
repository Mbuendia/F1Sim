/**
 * [DC1] La maniobra de la grúa que retira un coche parado, sin dibujar nada: dónde se pone y qué hace en cada segundo. Trabaja desde
 * detrás de la barrera: despliega la pluma, baja el gancho, levanta el coche por encima del muro y lo deja al otro lado.
 */
import type { TrackDefinition } from '../data/barcelonaTrack';
import { RECOVERY_STEPS } from '../simulation/Recovery';

/** Medidas del modelo (models/kit/grua.glb, m), con el chasis a lo largo y el giro de la torreta en el origen. */
export const CRANE = {
  /** Del giro al morro y a la cola del chasis, y medio ancho con los apoyos fuera. */ front: 7.1, back: 3, half: 2.7,
  /** El pie de la pluma, detrás del giro y sobre el suelo. */ footBack: 1.9, footUp: 2.9,
  /** Largo de la pluma recogida y entera. */ short: 11, long: 32.8,
};
/** Lo que alcanza el gancho desde el giro de la torreta. */
export const REACH = { min: 6, max: 26 };
/** Metros que quedan siempre entre la grúa y el borde de la pista. */
export const CLEAR_M = 1.5;
/** Hasta dónde sube el coche para pasar por encima del muro y su valla, y cuánto cuelga del gancho. */
export const LIFT_M = 7, HANG_M = 3.4;

/** Largo e inclinación de la pluma para que el gancho quede a `reach` metros y el coche pase por encima del muro, si la grúa está `rise` metros más abajo. */
export function boomFor(reach: number, rise = 0): { pitch: number; length: number } {
  const across = reach + CRANE.footBack, up = Math.max(across * 0.9, rise + LIFT_M + HANG_M + 1.5 - CRANE.footUp); return { pitch: Math.atan2(up, across), length: Math.min(CRANE.long, Math.max(13, Math.hypot(across, up) + 0.6)) };
}
const ease = (k: number) => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };
const over = (t: number, from: number, to: number) => ease((t - from) / (to - from));
const [ARRIVES, HOOKS, LIFTS, LEAVES] = RECOVERY_STEPS.map(s => s.until);

export interface CranePose {
  /** Pluma: levantada, extendida y girada hacia el coche (de 0, recogida, a 1). */ raise: number; extend: number; turn: number;
  /** Lo que ha bajado el gancho hasta el coche (0 a 1), si ya lo tiene y a cuántos metros lo ha subido. */ drop: number; hooked: boolean; lift: number;
  /** Del sitio del coche (0) al otro lado de la barrera (1). */ away: number;
  /** Balanceo del coche colgado (radianes). */ swing: number;
}
/** Lo que hace la grúa a los `sec` segundos de pararse el coche. Pasada la recogida, vuelve a recoger la pluma. */
export function cranePose(sec: number, o: { reduced?: boolean } = {}): CranePose {
  const back = over(sec, LEAVES + 1, LEAVES + 9), hung = Math.max(0, sec - HOOKS), settle = 1 - over(sec, LEAVES - 1.5, LEAVES);
  return {
    raise: over(sec, 4.5, ARRIVES) * (1 - back), extend: over(sec, 5.5, ARRIVES + 0.5) * (1 - back), turn: over(sec, 5.5, ARRIVES + 0.5) * (1 - back),
    drop: over(sec, ARRIVES - 1.2, HOOKS - 1) * (1 - over(sec, LEAVES, LEAVES + 3)), hooked: sec >= HOOKS - 0.8 && sec <= LEAVES,
    lift: LIFT_M * over(sec, HOOKS, LIFTS) - (LIFT_M - 0.1) * over(sec, LEAVES - 3.5, LEAVES),
    away: over(sec, LIFTS - 0.8, LEAVES - 1.5),
    swing: o.reduced ? 0 : 0.05 * Math.sin(hung * 1.7) * Math.min(1, hung) * settle,
  };
}

export interface CraneSpot {
  /** El giro de la torreta, hacia dónde mira el chasis y a qué distancia le queda el coche. */ x: number; y: number; heading: number; reach: number;
  /** Lo más cerca que está del eje de la pista cualquier punto de la grúa, y medio ancho de pista. */ fromLine: number; halfWidth: number;
  /** Dónde deja el coche, y los metros libres por detrás del chasis, por donde llega. */ drop: { x: number; y: number }; run: number;
}
type Pt = { x: number; y: number };
/** Metros de un punto al eje de la pista, contando cualquier parte de la vuelta que pase cerca de `c`. */
function lineNear(track: TrackDefinition, c: Pt): (p: Pt) => number {
  const P = track.points, n = P.length, near = P.flatMap((a, i) => (Math.hypot(a.x - c.x, a.y - c.y) < 75 ? [[a, P[(i + 1) % n]]] : []));
  return p => {
    let m = 60 ** 2;
    for (const [a, b] of near) { const dx = b.x - a.x, dy = b.y - a.y, u = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1))), d = (p.x - a.x - dx * u) ** 2 + (p.y - a.y - dy * u) ** 2; if (d < m) m = d; }
    return Math.sqrt(m);
  };
}
/** Los puntos del suelo que ocupa la grúa. */
export function craneFoot(x: number, y: number, heading: number): Pt[] {
  const c = Math.cos(heading), s = Math.sin(heading), out: Pt[] = [];
  for (const u of [-CRANE.back, 0, CRANE.front / 2, CRANE.front]) for (const v of [-CRANE.half, 0, CRANE.half]) out.push({ x: x + u * c - v * s, y: y + u * s + v * c });
  return out;
}

/**
 * Dónde se pone la grúa para un coche parado a la altura `t`, al lado `side` (1, a la izquierda de la marcha). `car`: dónde está
 * exactamente. `free`: si en ese punto del suelo no hay nada (un edificio, un muro, el agua). Null si no cabe en ninguna parte.
 */
export function craneSpot(track: TrackDefinition, t: number, side: 1 | -1, o: SpotOptions = {}): CraneSpot | null {
  const steps = craneSpotSteps(track, t, side, o); let r = steps.next(); while (!r.done) r = steps.next();
  return r.value;
}
export interface SpotOptions {
  car?: Pt; free?: (x: number, y: number) => boolean;
  /** Si algo parte una caja puesta ahí (un guardarraíl, un poste): `front`, `back` y `wide`, metros desde su centro. */ splits?: (p: { x: number; y: number; a: number }, front: number, back: number, wide: number) => boolean;
  /** Si entre esos dos puntos hay alguna barrera. */ walled?: (a: Pt, b: Pt) => boolean;
  /** Altura del suelo. */ height?: (x: number, y: number) => number; /** Hasta dónde llega lo que hay pintado en un punto. */ top?: (x: number, y: number) => number;
}
/** Lo que se aleja una grúa con tal de no quedar por delante de la barrera (en una escapatoria ancha puede no haber otra). */
const EXPOSED = 14, /** Desnivel que salva la pluma: grúa por debajo y por encima del coche (m). */ BELOW = 14, ABOVE = 7;
/** Lo mismo, en pasos cortos para no parar ningún fotograma. */
export function* craneSpotSteps(track: TrackDefinition, t: number, side: 1 | -1, o: SpotOptions = {}): Generator<void, CraneSpot | null> {
  const n = track.points.length, lap = track.lapLengthMeters || n, half = (track.trackWidthMeters || 12) / 2, free = o.free ?? (() => true);
  const at = (ahead: number) => track.points[((Math.round((t + ahead / lap) * n) % n) + n) % n], here = at(0);
  const car = o.car ?? { x: here.x - Math.sin(here.angle) * (half - 1) * side, y: here.y + Math.cos(here.angle) * (half - 1) * side };
  const line = lineNear(track, car), open = (x: number, y: number) => free(x, y) && line({ x, y }) >= half + CLEAR_M;
  let best: CraneSpot | null = null, least = Infinity; const ground = o.height ?? (() => 0), z0 = ground(car.x, car.y);
  /** Si la pluma, o el coche colgado, pasa por encima de todo lo pintado entre dos puntos. */
  const over = (a: Pt, b: Pt, high: (k: number) => number) => !o.top || [0.2, 0.4, 0.6, 0.8, 1].every(k => o.top!(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k) < high(k));
  for (const ahead of [0, 6, -6, 12, -12, 18, -18]) for (let d = half + CLEAR_M + CRANE.half + 0.3; d <= half + 24; d += 1.5) for (const way of [0, Math.PI]) {
    if (way && Math.round(d / 1.5) % 4 === 0) yield;
    const p = at(ahead), x = p.x - Math.sin(p.angle) * d * side, y = p.y + Math.cos(p.angle) * d * side, reach = Math.hypot(x - car.x, y - car.y); if (reach < REACH.min || reach > REACH.max) continue;
    // Cerca, enfrente y con la cola hacia el coche: así la pluma no pasa por encima de la cabina.
    let cost = Math.abs(reach - 11) + Math.abs(ahead) * 0.15 + (way ? 0.2 : 0); if (cost >= least) continue;
    if (o.walled && !o.walled(p, { x, y })) { cost += EXPOSED; if (cost >= least) continue; }
    const z = ground(x, y), rise = z0 - z; if (rise > BELOW || rise < -ABOVE) continue; cost += Math.abs(rise) * 0.4; if (cost >= least) continue;
    const boom = boomFor(reach, rise); if (boom.length > CRANE.long - 0.1 || !over({ x, y }, car, k => z + CRANE.footUp + (boom.length * Math.cos(boom.pitch) * k) * Math.tan(boom.pitch) - 0.8)) continue;
    const foot = craneFoot(x, y, p.angle + way); if (!foot.every(q => open(q.x, q.y))) continue;
    if (o.splits) { yield; if (o.splits({ x, y, a: p.angle + way }, CRANE.front + 0.2, CRANE.back + 0.2, CRANE.half + 0.2)) continue; }
    const drop = dropFor({ x, y }, car, reach, q => open(q.x, q.y) && [[2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]].every(([u, v]) => open(q.x + u, q.y + v)) && (!o.walled || cost >= EXPOSED || o.walled(p, q)) && Math.abs(ground(q.x, q.y) - z) < 3 && over(car, q, () => z0 + LIFT_M - 0.4));
    if (!drop) continue;
    const back = { x: -Math.cos(p.angle + way), y: -Math.sin(p.angle + way) }; let run = 0; while (run < 14 && craneFoot(x + back.x * (run + 2), y + back.y * (run + 2), p.angle + way).every(q => open(q.x, q.y)) && !o.splits?.({ x: x + back.x * (run + 2), y: y + back.y * (run + 2), a: p.angle + way }, CRANE.front, CRANE.back, CRANE.half)) run += 2;
    least = cost; best = { run, x, y, heading: p.angle + way, reach, halfWidth: half, fromLine: Math.min(...foot.map(line)), drop };
  }
  return best;
}
/** Dónde dejar el coche: girando la pluma lo menos posible hasta un hueco libre más allá de la barrera, sin pisar la grúa. */
function dropFor(at: Pt, car: Pt, reach: number, ok: (p: Pt) => boolean): Pt | null {
  const a = Math.atan2(car.y - at.y, car.x - at.x);
  for (const turn of [1.2, -1.2, 1.6, -1.6, 2, -2, 2.4, -2.4, 0.8, -0.8, 3.1]) {
    const r = Math.max(REACH.min + 0.5, Math.min(12, reach)), p = { x: at.x + Math.cos(a + turn) * r, y: at.y + Math.sin(a + turn) * r };
    if (ok(p)) return p;
  }
  return null;
}

type At = { x: number; y: number; z: number };
/** Cuánto del ancho y del alto puede ocupar la maniobra (en una pantalla ancha, sin llegar al minimapa ni a los avisos: `wide`), y lo que sube la imagen (parte del alto): abajo, en medio, va el cartel del
 *  Safety Car, así que todo tiene que caber por encima. */
const FILL = { x: 0.8, wide: 1.1, y: 0.47 };
export const RESCUE_LIFT = 0.22;
/**
 * El plano de la recogida cuando sigues a ese coche: pegada a su rueda, la cámara de persecución no ve la grúa. Desde el otro lado del
 * coche, con él delante y la grúa detrás, lo más cerca que quepa todo (el coche en el suelo y en alto, la cabina y la punta de la
 * pluma) y sin nada pintado por medio. `null`: no hay sitio y se queda la de siempre.
 */
export function rescueView(car: At, crane: At, o: { aspect: number; ground?(x: number, y: number): number; top?(x: number, y: number): number }): { position: At; target: At; fov: number } | null {
  const fov = 50, half = Math.tan(fov * Math.PI / 360), ty = half * FILL.y, tx = half * Math.min(o.aspect * FILL.x, FILL.wide), base = Math.atan2(car.y - crane.y, car.x - crane.x), ground = o.ground ?? (() => 0);
  const see = [{ ...car, z: car.z + 0.3 }, { ...car, z: car.z + LIFT_M + HANG_M }, { ...crane, z: crane.z + 0.5 }, { ...crane, z: crane.z + 4 }];
  const target = { x: car.x * 0.6 + crane.x * 0.4, y: car.y * 0.6 + crane.y * 0.4, z: Math.max(car.z, (car.z + crane.z) / 2) + 3.5 };
  const open = (p: At, to: At) => { for (let k = 0; k < 1; k += 0.08) { const x = p.x + (to.x - p.x) * k, y = p.y + (to.y - p.y) * k, z = p.z + (to.z - p.z) * k; if (Math.max(ground(x, y), o.top?.(x, y) ?? -Infinity) > z - 0.4) return false; } return true; };
  let best: { position: At; target: At; fov: number } | null = null, least = Infinity;
  for (const turn of [30, -30, 50, -50, 12, -12, 75, -75, 100, -100]) for (const up of [4.5, 7, 11]) {
    const a = base + turn * Math.PI / 180;
    for (let d = 9; d <= 48; d += 3) {
      const x = target.x + Math.cos(a) * d, y = target.y + Math.sin(a) * d, p = { x, y, z: Math.max(ground(x, y), car.z) + up };
      const fx = target.x - p.x, fy = target.y - p.y, fz = target.z - p.z, l = Math.hypot(fx, fy, fz), h = Math.hypot(fx, fy);
      const fits = see.every(q => { const qx = q.x - p.x, qy = q.y - p.y, qz = q.z - p.z, far = (qx * fx + qy * fy + qz * fz) / l, side = (qy * fx - qx * fy) / h, rise = (qz * h - (qx * fx + qy * fy) / h * fz) / l; return far > 2 && Math.abs(side) < far * tx && Math.abs(rise) < far * ty; });
      if (!fits) continue;
      const cost = d + up * 0.8 + Math.abs(turn) * 0.06; if (cost < least && open(p, see[0]) && open(p, see[3])) { least = cost; best = { position: p, target, fov }; } break;
    }
  }
  return best;
}
