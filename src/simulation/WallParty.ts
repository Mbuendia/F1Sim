/**
 * [AV5] La celebración del equipo en el muro (maqueta docs/design/av5-muro/index.html, aprobada el 22/12/2026): cuándo la
 * hay y de qué nivel, el guion de sus cuatro tomas y cuánta gente sale. Sin three.js: solo cuentas. Lo usan la capa 3D del
 * muro (wallLayer.ts) y su rótulo (WallPartyScreen), que se cargan aparte.
 */
import { GP_OBJECTIVE, gpObjectiveMet, type GpObjective } from './Board';

export type PartyLevel = 'victoria' | 'podio' | 'objetivo';

/** Cuándo pasa cada cosa (s desde que tu coche cruza la meta) y dónde corta la cámara. */
export const PARTY_TIMES = { from: -2.4, wall: 0.45, flag: 3.0, close: 4.7, end: 7.8 } as const;
export const PARTY_SHOTS = ['La llegada', 'El muro', 'La bandera a cuadros', 'El equipo de cerca'] as const;
export const partyShot = (t: number): 0 | 1 | 2 | 3 => (t < PARTY_TIMES.wall ? 0 : t < PARTY_TIMES.flag ? 1 : t < PARTY_TIMES.close ? 2 : 3);
/** A más velocidad de carrera que esta no hay corte de cámara: la carrera pasaría sin verse. */
export const PARTY_MAX_SPEED = 2;
/** Lo que se queda el equipo en el muro después de la última toma, antes de volver a trabajar (s). */
const PARTY_LINGER = 14;

/** Huecos de la valla con gente asomada (dos en cada uno) y gente detrás, junto a la valla. */
const CREW: Record<PartyLevel, { gaps: number; behind: number }> = { victoria: { gaps: 5, behind: 14 }, podio: { gaps: 4, behind: 10 }, objetivo: { gaps: 3, behind: 6 } };
export const PARTY_TITLE: Record<PartyLevel, string> = { victoria: 'Victoria', podio: 'Podio', objetivo: 'Objetivo cumplido' };
/** En el móvil, la mitad de gente. */
export function partyCrew(level: PartyLevel, small: boolean): { gaps: number; behind: number } {
  const c = CREW[level];
  return small ? { gaps: Math.min(3, c.gaps - 1), behind: Math.ceil(c.behind / 2) - 1 } : c;
}

/** Clasificación prevista (carId y puesto; null: fuera de ella), con las sanciones puestas y los descalificados. */
export type Arrival = readonly (readonly [number, number | null])[];
export interface PartyCar { id: number; teamId: string; status: string; trackT: number; speedKmh: number; /** Vueltas completadas. */ lap: number }
export interface PartyFrame {
  /** Segundos reales desde el fotograma anterior y hora de la carrera. */
  dt: number; timeSec: number;
  /** Velocidad de la carrera (×1, ×2, ×4 u ×8), en pausa y si ya ha terminado. */
  speed: number; paused: boolean; finished: boolean;
  totalLaps: number; lapM: number;
  /** Hay escena 3D (sin ella, ni corte ni espera). */
  view3d: boolean;
  arrival: Arrival | null;
  cars: readonly PartyCar[];
}

/**
 * Qué se celebra cuando cruza la meta `carId`: victoria, podio o el objetivo de la junta. Los coches del equipo que aún no
 * han llegado (`crossed`) no cuentan para el objetivo. Si la junta solo pide terminar con los dos coches, la fiesta llega
 * al puntuar: si no, saldría en casi todas las carreras.
 */
export function partyLevel(input: { carId: number; teamId: string; arrival: Arrival; crossed: ReadonlySet<number>; teamOf: ReadonlyMap<number, string>; objective: GpObjective | null }): PartyLevel | null {
  const { carId, teamId, arrival, crossed, teamOf, objective } = input;
  const place = arrival.find(([id]) => id === carId)?.[1] ?? null;
  if (place === null) return null;
  if (place === 1) return 'victoria';
  if (place <= GP_OBJECTIVE.PODIUM) return 'podio';
  if (!objective) return null;
  if (objective.kind === 'terminar-dos') return place <= GP_OBJECTIVE.POINTS_PLACES ? 'objetivo' : null;
  const rows = arrival.map(([id, position]) => ({ teamId: teamOf.get(id) ?? '', position: teamOf.get(id) === teamId && !crossed.has(id) ? null : position }));
  return gpObjectiveMet(objective, teamId, rows) ? 'objetivo' : null;
}

/** Cerca de la línea (en vueltas): un coche que acaba lejos de ella no la ha cruzado (la carrera se ha suspendido). */
const NEAR_LINE = 0.03;

/**
 * La celebración de una carrera, fotograma a fotograma: ve llegar tu coche, decide el nivel, lleva el reloj de las tomas y
 * dice si hay corte de cámara (`cut`) y si la ventana del podio tiene que esperar (`hold`). Una vez por carrera.
 */
export class WallPartyRun {
  objective: GpObjective | null = null;
  level: PartyLevel | null = null;
  /** Lo que se va a celebrar si todo sigue así (en la última vuelta): da tiempo a que el equipo salga al muro. */
  expected: PartyLevel | null = null;
  carId: number | null = null;
  /** Segundos desde que tu coche cruza la meta (negativo: está llegando). */
  t = -Infinity;
  cut = false;
  hold = false;
  private done = false;
  private skipped = false;
  private seen = new Map<number, { status: string; timeSec: number }>();
  private crossed = new Set<number>();
  private lastTime = -Infinity;
  constructor(private readonly input: { teamId: string | null; still: boolean }) {}

  private reset(): void {
    this.level = null; this.carId = null; this.t = -Infinity; this.expected = null; this.cut = this.hold = this.done = this.skipped = false;
    this.seen.clear(); this.crossed.clear();
  }

  /** «Saltar»: la cámara vuelve a la que hubiera y el podio deja de esperar; el equipo sigue en el muro. */
  skip(): void { this.skipped = true; this.cut = this.hold = false; }

  step(f: PartyFrame): void {
    if (f.timeSec < this.lastTime - 5) this.reset(); // otra carrera
    this.lastTime = f.timeSec;
    const { teamId } = this.input;
    if (!teamId) return;
    const own = f.cars.filter(c => c.teamId === teamId), someone = f.cars.some(c => c.status === 'finished');
    const allowed = f.view3d && f.speed <= PARTY_MAX_SPEED && !this.skipped;
    const teamOf = new Map(f.cars.map(c => [c.id, c.teamId]));
    const arrival = f.arrival ?? [];
    const levelFor = (car: PartyCar) => partyLevel({ carId: car.id, teamId, arrival, crossed: new Set([...this.crossed, car.id]), teamOf, objective: this.objective });

    // El reloj de la celebración que está en marcha.
    const running = this.level !== null && this.t >= 0;
    if (running && !f.paused) this.t += f.dt;

    // Los coches del equipo que cruzan la línea ahora.
    for (const car of own) {
      const before = this.seen.get(car.id);
      this.seen.set(car.id, { status: car.status, timeSec: f.timeSec });
      if (car.status !== 'finished' || this.crossed.has(car.id)) continue;
      this.crossed.add(car.id);
      const near = Math.min(car.trackT, 1 - car.trackT) < NEAR_LINE;
      // Sin haberlo visto llegar (se reanuda una carrera ya acabada, o la pestaña estaba escondida) no hay celebración.
      const watched = before !== undefined && before.status !== 'finished' && f.timeSec - before.timeSec < 3 * Math.max(1, f.speed);
      if (this.done) continue;
      const level = near && watched ? levelFor(car) : null;
      if (level) { this.level = level; this.carId = car.id; this.t = 0; this.done = true; this.cut = allowed; } else if (this.carId === car.id) this.cancel();
    }

    // Antes de cruzar: la toma de la llegada, y el podio que espera desde que se sabe que va a haber fiesta.
    this.expected = null;
    if (!this.done) {
      const next = own.filter(c => c.status === 'running' && (someone || c.lap + 1 >= f.totalLaps)).sort((a, b) => b.trackT - a.trackT);
      for (const car of next) {
        const level = levelFor(car);
        if (!level) continue;
        this.expected = level;
        const eta = car.speedKmh > 20 ? ((1 - car.trackT) * f.lapM) / (car.speedKmh / 3.6) / Math.max(1, f.speed) : Infinity;
        if (eta <= -PARTY_TIMES.from) {
          this.level = level; this.carId = car.id; this.t = Math.max(this.t, -eta);
          this.cut = allowed && !this.input.still;
        } else if (this.carId === car.id && eta > 5) this.cancel();
        break;
      }
      if (!this.expected && this.level) this.cancel();
    }

    if (this.t >= PARTY_TIMES.end || !allowed) this.cut = false;
    this.hold = allowed && (this.cut || this.expected !== null);
    if (this.t > PARTY_TIMES.end + PARTY_LINGER) this.level = null;
  }

  private cancel(): void { this.level = null; this.carId = null; this.t = -Infinity; this.cut = false; }
}
