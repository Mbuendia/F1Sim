/**
 * [RV1] El morro solo cambia de rumbo avanzando, como un coche de verdad. El motor elige la línea y da su rumbo de golpe; al
 * pintar, ese cambio se reparte en los metros que avanza el coche. Lo que gira la pista se sigue tal cual, sin retraso.
 */
import type { TrackDefinition } from '../data/barcelonaTrack';
import { calculateCarWorldPosition } from '../utils/carPosition';

/** Metros en los que el coche hace dos tercios de un cambio de rumbo. */
export const EASE_M = 10;
/** Salto (m) desde el que no es el mismo movimiento (carrera nueva, recolocación): se empieza de nuevo. */
const JUMP_M = 120;

interface Pose { id: number; worldX: number; worldY: number; worldAngle: number; progress: number; isInPitLane: boolean }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class HeadingEase {
  /** De cada coche, dónde estaba, el rumbo pintado y lo que se apartaba del de su camino (`off`). */
  private readonly seen = new Map<number, { x: number; y: number; angle: number; off: number; pit: boolean }>();

  /** Rumbo con el que se pinta el coche en este fotograma. */
  angle(car: Pose, track: TrackDefinition): number {
    const road = calculateCarWorldPosition({ progress: car.progress, lateralOffset: 0, isInPitLane: car.isInPitLane }, track).worldAngle;
    const want = wrap(car.worldAngle - road), last = this.seen.get(car.id);
    let off = want;
    if (last) {
      const moved = Math.hypot(car.worldX - last.x, car.worldY - last.y);
      // Al entrar o salir del pit lane cambia el camino, no el coche: se sigue desde el rumbo que ya llevaba.
      const from = last.pit === car.isInPitLane ? last.off : wrap(last.angle - road);
      if (moved < JUMP_M) off = from + wrap(want - from) * (1 - Math.exp(-moved / EASE_M));
    }
    const angle = road + off;
    this.seen.set(car.id, { x: car.worldX, y: car.worldY, angle, off, pit: car.isInPitLane });
    return angle;
  }
}
