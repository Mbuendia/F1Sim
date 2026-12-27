/**
 * [AV8] Cuándo hay un choque, una salida o un toque que dibujar, y cuándo la televisión le dedica una toma a un accidente. Solo
 * mira la carrera: no cambia nada del motor ni sabe nada de la escena.
 */
export type CrashKind = 'accidente' | 'salida' | 'trompo' | 'toque';
/** Lo que cuenta el motor de cada uno mientras dura: número, coche, qué es, fracción de vuelta y segundos de carrera que le quedan. */
export type CrashNews = [id: number, carId: number, kind: CrashKind, trackT: number, sec: number];
export interface CrashCar { id: number; status: string; reason?: string; inPit: boolean; trackT: number }
export interface CrashEvent {
  id: number; carId: number; kind: CrashKind; trackT: number; sec: number;
  /** Ya había pasado al llegar (una partida cargada): se dibuja acabado. */
  late: boolean;
  /** Segundos de reloj y de carrera desde que empezó. */
  age: number; raced: number;
  /** El motor lo cuenta: acaba cuando deja de hacerlo. */
  told: boolean;
}

/** Un abandono por accidente, y no por avería. */
export const isCrash = (reason?: string | null): boolean => /^(💥|💦)/.test(reason ?? '');
/** Lo que siguen en la pista los trozos de un toque, y lo que espera un accidente del que solo se sabe por la bandera (s). */
const TOUCH_SEC = 6, FLAG_SEC = 8;

export class CrashWatch {
  events: CrashEvent[] = [];
  /** Accidentados que ya se han retirado. */
  readonly gone = new Set<number>();
  private readonly running = new Set<number>();
  private seen: Set<number> | null = null;
  private time: number | null = null;

  /** Este coche venía rodando y no tiene nada en marcha. */
  isRunning(id: number): boolean { return this.running.has(id) && !this.events.some(e => e.carId === id && e.kind === 'accidente'); }

  /** Un fotograma. `clear(t)`: ya no hay bandera en ese punto de la vuelta. Devuelve lo que empieza y lo que acaba. */
  step(f: { dt: number; timeSec: number; cars: readonly CrashCar[]; news?: readonly CrashNews[]; clear(t: number): boolean }): { begun: CrashEvent[]; ended: CrashEvent[] } {
    const news = f.news ?? [], begun: CrashEvent[] = [], raced = this.time === null ? 0 : f.timeSec - this.time; this.time = f.timeSec;
    // El reloj ha saltado (se ha cargado otra partida): nada de lo de antes vale.
    const jump = raced < -0.5 || raced > 60; if (jump) { this.running.clear(); this.gone.clear(); this.seen = null; }
    const first = this.seen === null, seen = (this.seen ??= new Set()), cars = new Map(f.cars.map(c => [c.id, c]));
    const ended = this.events.filter(e => {
      e.age += f.dt; e.raced += Math.max(0, raced);
      const told = news.some(n => n[0] === e.id && n[1] === e.carId), car = cars.get(e.carId); if (jump || !car) return true;
      if (e.kind !== 'accidente') return car.status !== 'running' || (!told && (e.kind !== 'toque' || e.age > TOUCH_SEC));
      e.told ||= told; if (car.status === 'running') return true;
      if (e.told ? told : !(e.age > FLAG_SEC && f.clear(e.trackT))) return false;
      this.gone.add(e.carId); return true;
    });
    this.events = this.events.filter(e => !ended.includes(e));
    const begin = (n: CrashNews, late: boolean, told: boolean) => { const e: CrashEvent = { id: n[0], carId: n[1], kind: n[2], trackT: n[3], sec: n[4], late, told, age: 0, raced: 0 }; this.events.push(e); begun.push(e); };
    for (const n of news) {
      if (n[2] === 'accidente' || seen.has(n[0])) continue; seen.add(n[0]);
      const car = cars.get(n[1]); if (!first && car?.status === 'running' && !car.inPit && this.running.has(n[1])) begin(n, false, true);
    }
    for (const c of f.cars) {
      if (c.status === 'running') { this.running.add(c.id); this.gone.delete(c.id); continue; }
      if (c.status !== 'out' || !isCrash(c.reason)) continue;
      // Ya no rueda: si no se olvida aquí, el aviso de su abandono, que puede seguir abierto, pide su toma otra vez.
      const late = !this.running.delete(c.id);
      if (c.inPit || this.gone.has(c.id) || this.events.some(e => e.carId === c.id && e.kind === 'accidente')) continue;
      const told = news.find(n => n[1] === c.id && n[2] === 'accidente');
      if (late && !told && f.clear(c.trackT)) this.gone.add(c.id); else begin(told ?? [-c.id, c.id, 'accidente', c.trackT, 0], late, Boolean(told));
    }
    return { begun, ended };
  }
}

/** La toma: lo que dura, lo que se espera a tener el choque calculado (s) y hasta qué velocidad del juego sale. */
export const CRASH_SHOT = { seconds: 5, wait: 2.5, maxSpeed: 2 };
export class CrashShot {
  /** El coche de la toma (null: no hay) y los segundos que lleva en pantalla (null: aún se está calculando). */
  carId: number | null = null;
  t: number | null = null;
  private waited = 0;

  /** Una cada vez: si ya hay una, la segunda no sale. */
  call(carId: number): void { if (this.carId === null) { this.carId = carId; this.t = null; this.waited = 0; } }
  /** `ready`: ya se sabe por dónde va el coche. `may`: se dan las condiciones para la toma. */
  step(dt: number, ready: boolean, may: boolean): void {
    if (this.carId === null) return;
    if (!may) { this.skip(); return; }
    if (this.t !== null) this.t += dt; else if (ready) this.t = 0; else this.waited += dt;
    if ((this.t ?? 0) >= CRASH_SHOT.seconds || this.waited > CRASH_SHOT.wait) this.skip();
  }
  skip(): void { this.carId = null; this.t = null; }
}
