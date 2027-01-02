/**
 * [DC8] La cámara de un recuadro: el helicóptero de DC7, que ya conoce la vuelta y esquiva los edificios, con el objetivo cerrado sobre los dos
 * coches. Dentro de un túnel, desde detrás del que ataca. Es el único cambio de plano.
 */
import type { TrackDefinition } from '../data/barcelonaTrack';
import type { CarState } from '../types/f1';
import type { CameraView } from './cameras';
import { HeliCourse, HelicopterFlight } from './helicopter';
import { cameraCeiling, carHeightAt, reliefFor } from './relief';
import { roadTunnelFor } from './roadTunnel';

export type FightCar = Pick<CarState, 'id' | 'worldX' | 'worldY' | 'worldAngle' | 'trackT' | 'currentSpeedKmh' | 'status' | 'isInPitLane'>;
export interface FightCamera { /** `ran`: segundos de carrera desde el fotograma anterior; `dt`: de reloj. */ view(a: FightCar, b: FightCar, aspect: number, ran: number, dt: number): CameraView }

/** Lo que se ve de ancho como poco (m), a cuánto deja de ser una pareja, hasta dónde llegan los coches (partes de media imagen), y el ángulo más abierto en el aire y en el túnel. */
const WIDE_M = 15, FAR_M = 90, FILL = 0.86, MAX_TAN = Math.tan((40 * Math.PI) / 180), TUNNEL = { back: 7.5, up: 3.2, ahead: 5, tan: Math.tan((48 * Math.PI) / 360), max: Math.tan((84 * Math.PI) / 360) };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
interface V { x: number; y: number; z: number }

/** Lo que hay que abrir el objetivo (tangente de medio ángulo) para que quepan los coches, mirando de `eye` a `aim`. */
function open(eye: V, aim: V, cars: (V & { a: number })[], aspect: number): number {
  const fx = aim.x - eye.x, fy = aim.y - eye.y, fz = aim.z - eye.z, flat = Math.hypot(fx, fy) || 1e-6, far = Math.hypot(flat, fz); let most = 0;
  for (const c of cars) for (const l of [3, -3]) {
    const x = c.x + Math.cos(c.a) * l - eye.x, y = c.y + Math.sin(c.a) * l - eye.y, z = c.z - eye.z, d = Math.max(0.5, (x * fx + y * fy + z * fz) / far);
    most = Math.max(most, (Math.abs(x * fy - y * fx) / flat + 0.6) / d / aspect, (Math.abs(z * flat - ((x * fx + y * fy) * fz) / flat) / far + 0.8) / d);
  }
  return most / FILL;
}

/** Las cámaras de un circuito: la vuelta se estudia una vez y cada recuadro lleva su vuelo. */
export function fightCameras(track: TrackDefinition, circuitId: string): () => FightCamera {
  const course = new HeliCourse(track), relief = reliefFor(circuitId), ground = (x: number, y: number) => relief?.groundHeight(x, y) ?? 0, tunnel = roadTunnelFor(circuitId);
  return () => {
    const flight = HelicopterFlight.over(circuitId, course, ground) ?? HelicopterFlight.shot(course, ground); flight.still = true;
    /** Cuánto mira a `b` (0–1), lo que le falta a la mirada para llegar a la pareja nueva, y el zoom. */
    let pair = '', share = 0.5, late: V = { x: 0, y: 0, z: 0 }, was: V | null = null, tan = 0, turning = 0, inside = false;
    return {
      view(a, b, aspect, ran, dt) {
        const on = (c: FightCar) => c.status === 'running' && !c.isInPitLane, apart = Math.hypot(a.worldX - b.worldX, a.worldY - b.worldY) > FAR_M;
        // Si uno se va (boxes, avería, mucha distancia), la mirada pasa al que sigue.
        const want = !on(b) || (apart && on(a)) ? 0 : !on(a) ? 1 : 0.5, same = [a.id, b.id].sort().join(), fresh = !was, A = { x: a.worldX, y: a.worldY, z: carHeightAt(circuitId, track, a), a: a.worldAngle }, B = { x: b.worldX, y: b.worldY, z: carHeightAt(circuitId, track, b), a: b.worldAngle };
        share = fresh || pair !== same ? want : share + (want - share) * (1 - Math.exp(-dt * 4)); if (Math.abs(share - want) < 0.01) share = want;
        const mix = (p: number, q: number) => p + (q - p) * share, mid = { x: mix(A.x, B.x), y: mix(A.y, B.y), z: mix(A.z, B.z) + 0.6 };
        // Otra pareja en el mismo recuadro: la mirada va hasta ella sin corte.
        if (was && pair !== same) { const go = (ran * a.currentSpeedKmh) / 3.6; late = { x: was.x + Math.cos(a.worldAngle) * go - mid.x, y: was.y + Math.sin(a.worldAngle) * go - mid.y, z: was.z - mid.z }; turning = 0.8; } pair = same;
        const fade = Math.exp(-dt * 5); late.x *= fade; late.y *= fade; late.z *= fade; turning = Math.max(0, turning - dt);
        const aim = { x: mid.x + late.x, y: mid.y + late.y, z: mid.z + late.z }, pose = { x: mid.x, y: mid.y, z: mid.z - 0.6, heading: a.worldAngle, t: (((a.trackT + wrap((b.trackT - a.trackT) * 2 * Math.PI) / 2 / Math.PI * share) % 1) + 1) % 1 };
        const eye = flight.view(pose, 1, a.currentSpeedKmh / 3.6, ran, dt).position, seen = [...(share < 0.98 && want < 1 ? [A] : []), ...(share > 0.02 && want > 0 ? [B] : [])].map(c => ({ ...c, z: c.z + 0.6 }));
        was = aim;
        const under = Boolean(tunnel && [a, b].some(c => tunnel.inside(c.worldX, c.worldY))), cut = under !== inside; inside = under;
        if (under) {
          const cos = Math.cos(a.worldAngle), sin = Math.sin(a.worldAngle), back = TUNNEL.back + Math.min(25, Math.max(0, seen.length > 1 ? -((B.x - A.x) * cos + (B.y - A.y) * sin) : 0)), x = A.x - cos * back, y = A.y - sin * back, look = TUNNEL.ahead + TUNNEL.back - back;
          const from = { x, y, z: Math.min(A.z + TUNNEL.up, cameraCeiling(circuitId, x, y)) }, to = { x: A.x + cos * look, y: A.y + sin * look, z: A.z + 0.6 }, k = Math.min(TUNNEL.max, Math.max(TUNNEL.tan, open(from, to, seen, aspect)));
          tan = 0; return { position: from, target: to, fov: (Math.atan(k) * 360) / Math.PI };
        }
        const least = WIDE_M / 2 / aspect / Math.hypot(aim.x - eye.x, aim.y - eye.y, aim.z - eye.z), goal = Math.min(MAX_TAN, Math.max(least, open(eye, aim, seen, aspect)));
        // Se abre al momento para que nadie se salga, y se cierra despacio. Al ir a otra pareja, también se abre con suavidad.
        tan = !tan || cut ? goal : goal > tan ? (turning ? tan + (goal - tan) * (1 - Math.exp(-dt * 8)) : goal) : tan + (goal - tan) * (1 - Math.exp(-dt * 2));
        return { position: { ...eye }, target: aim, fov: (Math.atan(tan) * 360) / Math.PI };
      },
    };
  };
}
