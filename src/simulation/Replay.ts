/**
 * [DC6] Cuándo se vuelve a ver un accidente, una salida, un trompo o una avería, y la grabación de la que sale: dónde estaba cada coche
 * en los últimos segundos. Solo mira la carrera; la escena va en replayLayer.ts.
 */
import type { CarState, SafetyCarState } from '../types/f1';

export type ReplayKind = 'accidente' | 'salida' | 'trompo' | 'averia';
/** Segundos de carrera que se ven antes y después; lo que espera una repetición a que acabe la anterior (s de reloj) y hasta qué velocidad del juego salen. */
export const REPLAY = { before: 2.5, after: 5.5, wait: 20, maxSpeed: 4 };
export interface ReplayCall { carId: number; kind: ReplayKind; /** Segundo de carrera en el que pasó. */ at: number; /** Es tuyo y se puede parar la carrera. */ own: boolean; reason: string; /** Segundos de reloj que lleva esperando. */ age: number }

/** De una en una: la tuya va primero, y las demás por orden. */
export class ReplayQueue {
  list: ReplayCall[] = [];
  call(c: Omit<ReplayCall, 'age'>): void {
    // El mismo coche, otra vez (se sale y acaba contra el muro): cuenta lo último.
    this.list = this.list.filter(x => x.carId !== c.carId); this.list.push({ ...c, age: 0 });
  }
  /** Pasa el tiempo; devuelve las que ya no van a salir. */
  step(dt: number): ReplayCall[] { const late: ReplayCall[] = []; this.list = this.list.filter(c => { c.age += dt; if (c.age <= REPLAY.wait) return true; late.push(c); return false; }); return late; }
  next(ready: (c: ReplayCall) => boolean): ReplayCall | null { const first = this.list.find(c => c.own) ?? this.list[0]; if (!first || !ready(first)) return null; this.list.splice(this.list.indexOf(first), 1); return first; }
  clear(): ReplayCall[] { const all = this.list; this.list = []; return all; }
}

/** Qué ha pasado, para quien mira: «Accidente contra muro», «Fallo motor V6», «Trompo». */
export function causeOf(kind: ReplayKind, reason = ''): string {
  if (kind === 'salida') return 'Salida de pista'; if (kind === 'trompo') return 'Trompo';
  const plain = reason.replace(/^[^\p{L}]+/u, '').toLowerCase().replace(/mgu-k/, 'MGU-K').replace(/\bv6\b/, 'V6');
  return plain ? plain[0].toUpperCase() + plain.slice(1) : kind === 'averia' ? 'Avería' : 'Accidente';
}

/** Cada cuánto se guarda un fotograma (s de carrera). */
const EVERY = 0.09, turnTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
interface Shot { t: number; cars: CarState[]; safetyCar: SafetyCarState | null }

/** Un coche entre dos fotogramas; si entre ellos lo han recolocado, el segundo. */
function mid(p: CarState | undefined, c: CarState, k: number, span: number): CarState {
  if (!p || Math.hypot(c.worldX - p.worldX, c.worldY - p.worldY) > 110 * span + 5) return c;
  const progress = p.progress + (c.progress - p.progress) * k;
  return { ...c, worldX: p.worldX + (c.worldX - p.worldX) * k, worldY: p.worldY + (c.worldY - p.worldY) * k, worldAngle: p.worldAngle + turnTo(p.worldAngle, c.worldAngle) * k, currentSpeedKmh: p.currentSpeedKmh + (c.currentSpeedKmh - p.currentSpeedKmh) * k, progress, trackT: ((progress % 1) + 1) % 1 };
}

/** La grabación: los últimos segundos y lo que pase alrededor de cada cosa que se vaya a volver a ver. */
export class RaceTape {
  private shots: Shot[] = [];
  get end(): number { return this.shots[this.shots.length - 1]?.t ?? -Infinity; }
  get start(): number { return this.shots[0]?.t ?? Infinity; }
  get size(): number { return this.shots.length; }
  /** `keep`: los momentos que hacen falta. */
  push(t: number, cars: CarState[], safetyCar: SafetyCarState | null, keep: readonly number[]): void {
    if (t < this.end || t > this.end + 30) this.shots = [];
    if (t - this.end < EVERY) return;
    this.shots.push({ t, cars, safetyCar }); const near = (s: number, from: number, to: number) => s >= from - 0.5 && s <= to + 0.5;
    this.shots = this.shots.filter(s => near(s.t, t - REPLAY.before - 1, t) || keep.some(k => near(s.t, k - REPLAY.before, k + REPLAY.after)));
  }
  /** Cómo estaba todo en ese segundo de carrera (fuera de lo grabado, lo primero o lo último que haya). */
  at(t: number): { cars: CarState[]; safetyCar: SafetyCarState | null } {
    const s = this.shots, i = s.findIndex(x => x.t >= t), b = s[i < 0 ? s.length - 1 : i], a = i > 0 ? s[i - 1] : b; if (!b) return { cars: [], safetyCar: null }; if (a === b) return b;
    const k = (t - a.t) / (b.t - a.t);
    return { safetyCar: b.safetyCar && a.safetyCar ? { ...b.safetyCar, progress: a.safetyCar.progress + (b.safetyCar.progress - a.safetyCar.progress) * k } : b.safetyCar, cars: b.cars.map(c => mid(a.cars.find(p => p.id === c.id), c, k, b.t - a.t)) };
  }
  /** Solo un coche. */
  of(id: number, t: number): CarState | null {
    const s = this.shots, i = s.findIndex(x => x.t >= t), b = s[i < 0 ? s.length - 1 : i], a = i > 0 ? s[i - 1] : b, c = b?.cars.find(x => x.id === id); if (!c) return null;
    return a === b ? c : mid(a.cars.find(x => x.id === id), c, (t - a.t) / (b.t - a.t), b.t - a.t);
  }
  clear(): void { this.shots = []; }
}
