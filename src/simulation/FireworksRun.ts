/**
 * [AV6] Cuándo hay fuegos en una carrera nocturna y su toma de cámara (maqueta docs/design/av6-fuegos/index.html, aprobada
 * el 22/12/2026). Empiezan cuando cruza la meta el ganador. La toma llega al acabar la celebración del muro o, si no la hay,
 * al cruzar tu primer coche (tras el ganador, si no te queda ninguno). Sin three.js: solo cuentas. Lo usa la capa que los
 * dibuja (fireworksLayer.ts), que se carga aparte.
 */
import type { PartyCar } from './WallParty';

/** La toma del cielo (s): cuánto dura, lo que deja ver pasar a tu coche, hasta cuándo se le espera tras el ganador y lo más tarde que puede empezar. `maxSpeed`: a más velocidad de carrera no la hay, como la celebración del muro. */
export const SKY_SHOT = { seconds: 5, beat: 0.8, limit: 75, last: 83, maxSpeed: 2 } as const;
/** Lejos de la línea (en vueltas) o casi parado (km/h), un coche que acaba no ha cruzado la meta: la carrera se ha suspendido. */
const LINE = { near: 0.03, speed: 40 };

export interface SkyFrame {
  /** Segundos reales desde el fotograma anterior (0 en pausa), hora de la carrera y su velocidad (×1, ×2, ×4 u ×8). */
  dt: number; timeSec: number; speed: number;
  sprint: boolean;
  /** La celebración del muro está en marcha o puede llegar todavía. */
  party: boolean;
  cars: readonly PartyCar[];
}

/** Los fuegos de una carrera, fotograma a fotograma: su reloj, el de la toma y si la ventana del podio tiene que esperar. */
export class FireworksRun {
  /** Segundos desde que cruza el ganador (null: no hay fuegos). */
  sec: number | null = null;
  /** Segundos de la toma (null: no está en marcha) y en cuál de los fuegos empezó. */
  shot: number | null = null;
  shotAt: number | null = null;
  /** Ya no está en el aire si habrá toma: ha empezado, ha pasado o no la va a haber. */
  settled = false;
  hold = false;
  /** Alguien ha acabado sin cruzar la meta a la vista (carrera reanudada ya acabada, o suspendida): sin fuegos. */
  private closed = false;
  private ownAt: number | null = null;
  private racing = new Map<number, number>();
  private lastTime = -Infinity;
  constructor(private readonly teamId: string | null) {}

  /** «Saltar»: ni toma ni espera; los fuegos siguen. */
  skip(): void { this.settled = true; this.shot = null; this.hold = false; }

  step(f: SkyFrame): void {
    if (f.timeSec < this.lastTime - 5) { // otra carrera
      this.sec = this.shot = this.shotAt = this.ownAt = null; this.settled = this.hold = this.closed = false; this.racing.clear();
    }
    this.lastTime = f.timeSec;
    if (f.sprint) return;
    if (this.sec !== null) { this.sec += f.dt; if (this.shot !== null) this.shot += f.dt; } else if (!this.closed) {
      const done = f.cars.filter(c => c.status === 'finished');
      const crosses = (c: PartyCar) => f.timeSec - (this.racing.get(c.id) ?? -Infinity) < 3 * Math.max(1, f.speed) && Math.min(c.trackT, 1 - c.trackT) < LINE.near && c.speedKmh > LINE.speed;
      if (done.some(crosses)) this.sec = 0; else this.closed = done.length > 0;
      for (const c of f.cars) if (c.status !== 'finished') this.racing.set(c.id, f.timeSec);
    }
    if (this.sec === null) return;

    const own = f.cars.filter(c => c.teamId === this.teamId), fits = f.speed <= SKY_SHOT.maxSpeed;
    if (this.ownAt === null && own.some(c => c.status === 'finished')) this.ownAt = this.sec;
    if (!this.settled) {
      const waiting = this.ownAt === null && own.some(c => c.status !== 'out');
      if (this.sec > (waiting ? SKY_SHOT.limit : SKY_SHOT.last)) this.settled = true;
      else if (!waiting && !f.party && this.sec >= (this.ownAt ?? 0) + SKY_SHOT.beat) { this.settled = true; if (fits) { this.shot = 0; this.shotAt = this.sec; } }
    }
    if (this.shot !== null && (this.shot >= SKY_SHOT.seconds || !fits)) this.shot = null;
    this.hold = fits && (this.shot !== null || !this.settled);
  }
}
