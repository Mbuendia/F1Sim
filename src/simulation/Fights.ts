/**
 * [DC8, 02/01/2027] Cuándo hay una lucha de verdad en la pista, para los recuadros de la multicámara. Ir cerca no basta (solo el 3 % acaba en
 * adelantamiento): manda la maniobra de ataque del motor, ir en paralelo o cambiarse el puesto. Solo mira lo que llega a la pantalla, así que vale
 * también para un invitado, y no toca la carrera. Medidas y contrato: docs/design/dc8-multicamara/propuesta.md.
 */
import type { TrackDefinition } from '../data/barcelonaTrack';
import type { AttackNews } from '../engine/EngineHost';
import { decodeFast, type FastCar, type FastView } from '../engine/RaceView';
import type { CrashNews } from './CrashRun';
import { firstCornerT } from './PreRace';

export type FightState = 'ataca' | 'paralelo' | 'adelanta';
export interface Fight { id: number; /** Su sitio en la pantalla (0, el de abajo): no cambia mientras está. */ slot: number; attacker: number; target: number; state: FightState }
/** Lo que hace falta de la vista lenta. */
export interface FightNews { light: string; flag: string; sectorFlags: readonly string[]; finished: boolean; paused: boolean; speed: number; crashes?: readonly CrashNews[] }
export interface FightStep {
  fast: (FastView & AttackNews) | null; slow: FightNews | null; /** Segundos de reloj. */ dt: number; /** Cuántos recuadros caben. */ max: number;
  /** Los coches del jugador. */ own: ReadonlySet<number>; /** El que ya se ve en grande. */ followed: number | null; /** Hay otra cosa en la pantalla (una repetición, la celebración). */ busy: boolean;
}

/** Segundos de carrera de ataque para abrir; segundos de reloj que dura, de calma para cerrar y hasta poder repetir; lo que separa un tren de otro (m). */
export const FIGHT = { warmSec: 0.3, minSec: 4, calmSec: 1.5, restSec: 3, settleSec: 0.6, turnSec: 0.4, trainM: 20, nearM: 30, maxSpeed: 2 };
const RANK: Record<FightState, number> = { ataca: 1, paralelo: 2, adelanta: 3 };

/** Dos coches seguidos en la pista: `b`, detrás. */
interface Pair { key: number; b: Seen; f: Seen; state: FightState | null; /** El de atrás era el de delante. */ swapped: boolean }
interface Seen extends FastCar { /** Metros desde el eje de la pista. */ side: number; /** Corre de verdad: en pista, sin azul y con la pista en verde. */ fair: boolean; train: number }
interface Open extends Fight { key: number; real: number; quiet: number; /** Cuánto lleva pidiendo un texto más bajo. */ low: number; passed: boolean }

export class FightWatch {
  private open: Open[] = [];
  private heat = new Map<number, { at: number; sec: number }>();
  private rest = new Map<number, number>();
  /** Quién iba detrás en cada pareja. */
  private behind = new Map<number, number>();
  /** Parejas en las que ataca el coche que ya se ve en grande: su lucha no cambia de dueño hasta que el otro contraataca o se separan. */
  private mine = new Set<number>();
  private last: FastView | null = null;
  private followed: number | null = null;
  private ids = 0;
  private readonly start: number;

  constructor(private readonly track: TrackDefinition) { this.start = firstCornerT(track.corners) ?? 0; }

  /** Un fotograma. Devuelve los recuadros abiertos, del más antiguo al más nuevo. */
  step(s: FightStep): readonly Fight[] {
    const { fast, slow } = s;
    if (!fast || !slow || s.busy || slow.light !== 'racing' || slow.finished || slow.speed > FIGHT.maxSpeed) { this.clear(); return this.open; }
    if (s.followed !== this.followed) { this.followed = s.followed; this.mine.clear(); this.open = this.open.filter(w => w.attacker !== s.followed); }
    if (this.open.some(w => w.slot >= s.max)) this.open = this.open.filter(w => w.slot < s.max);
    if (slow.paused) return this.open;
    for (const [key, sec] of this.rest) if (sec > s.dt) this.rest.set(key, sec - s.dt); else this.rest.delete(key);
    for (const w of this.open) { w.real += s.dt; w.quiet += s.dt; w.low += s.dt; }
    if (fast !== this.last) this.look(fast, slow, s);
    const done = this.open.filter(w => w.real >= FIGHT.minSec && w.quiet >= FIGHT.calmSec);
    if (done.length) { for (const w of done) this.rest.set(w.key, FIGHT.restSec); this.open = this.open.filter(w => !done.includes(w)); }
    return this.open;
  }

  private clear(): void { if (this.open.length) this.open = []; this.heat.clear(); this.rest.clear(); this.behind.clear(); this.mine.clear(); this.last = null; }

  private look(fast: FastView & AttackNews, slow: FightNews, s: FightStep): void {
    let ran = this.last ? fast.t - this.last.t : 0; if (ran < 0 || ran > 60) { this.clear(); ran = 0; } this.last = fast; ran = Math.min(0.5, ran);
    const cars = this.seen(fast, slow), by = new Map(cars.map(c => [c.id, c])), pairs = this.pairs(cars, fast, s.followed), lap = this.track.lapLengthMeters;

    for (const w of this.open) {
      const A = by.get(w.attacker), B = by.get(w.target), p = pairs.get(w.key); if (!A || !B) continue;
      const lead = (A.progress - B.progress) * lap, was = w.state;
      if (!p?.state) { if (!w.passed && lead > 1) { w.passed = true; w.state = 'adelanta'; } continue; }
      w.quiet = 0;
      // El que ha perdido el puesto contraataca, o lo recupera: ahora es él quien ataca.
      if (w.passed && (lead < -1 || (p.state === 'ataca' && p.b.id === w.target)) && w.target !== s.followed) { [w.attacker, w.target] = [w.target, w.attacker]; w.passed = lead < -1; w.state = w.passed ? 'adelanta' : 'ataca'; w.low = 0; continue; }
      if (!w.passed && lead > 1) w.passed = true;
      const next: FightState = w.passed ? 'adelanta' : p.state;
      if (RANK[next] >= RANK[was]) { w.state = next; w.low = 0; } else if (w.low > FIGHT.settleSec) { w.state = next; w.low = 0; }
    }

    const wait: Pair[] = [];
    for (const p of pairs.values()) {
      if (!p.state) continue;
      const h = this.heat.get(p.key), sec = h && fast.t - h.at <= Math.max(0.35, ran * 1.5) ? h.sec + ran : 0; this.heat.set(p.key, { at: fast.t, sec });
      if ((sec >= FIGHT.warmSec || p.swapped) && !this.rest.has(p.key)) wait.push(p);
    }
    const busy = new Set(this.open.flatMap(w => [by.get(w.attacker)?.train, by.get(w.target)?.train])), mine = (p: Pair) => Number(s.own.has(p.b.id) || s.own.has(p.f.id));
    for (const p of wait.sort((a, b) => mine(b) - mine(a) || b.f.progress - a.f.progress)) {
      // En un grupo, el recuadro pasa a la pelea de al lado: la que comparte un coche, si es más que la suya o la suya se ha calmado.
      const next = this.open.find(w => w.key !== p.key && [p.b.id, p.f.id].some(id => id === w.attacker || id === w.target));
      if (next && !this.open.some(w => w.key === p.key) && (next.quiet > FIGHT.turnSec || (next.state === 'ataca' && p.state !== 'ataca'))) { Object.assign(next, this.pose(p), { quiet: 0, low: 0 }); continue; }
      if (this.open.length >= s.max) continue;
      if (busy.has(p.b.train) || busy.has(p.f.train) || this.open.some(w => w.key === p.key)) continue;
      busy.add(p.b.train).add(p.f.train); let slot = 0; while (this.open.some(w => w.slot === slot)) slot++;
      this.open = [...this.open, { id: ++this.ids, slot, ...this.pose(p), real: 0, quiet: 0, low: 0 }];
    }
  }

  /** Quién ataca a quién en una pareja: el de detrás, o el que acaba de pasar. */
  private pose(p: Pair) { const [A, B] = p.swapped ? [p.f, p.b] : [p.b, p.f]; return { key: p.key, attacker: A.id, target: B.id, state: p.state!, passed: p.swapped }; }

  /** Los que están en la pista, en orden, y cuáles cuentan. */
  private seen(fast: FastView, slow: FightNews): Seen[] {
    const { track } = this, P = track.points, n = P.length, crashed = new Set(slow.crashes?.map(c => c[1])), green = (t: number) => (slow.sectorFlags[t < track.sector1EndT ? 0 : t < track.sector2EndT ? 1 : 2] ?? 'green') === 'green';
    let train = 0, ahead: FastCar | null = null;
    return decodeFast(fast).filter(c => c.status === 'running' && !c.inPit).sort((a, b) => b.progress - a.progress).map(c => {
      const k = c.trackT * n, i = Math.floor(k) % n, a = P[i], b = P[(i + 1) % n], u = k - Math.floor(k), nx = Math.cos(a.angle + Math.PI / 2), ny = Math.sin(a.angle + Math.PI / 2), side = (c.worldX - a.x - (b.x - a.x) * u) * nx + (c.worldY - a.y - (b.y - a.y) * u) * ny;
      if (ahead && (ahead.progress - c.progress) * track.lapLengthMeters >= FIGHT.trainM) train++; ahead = c;
      const wide = Math.abs(side) > (a.trackWidthMeters ?? (track.trackWidthMeters || 12)) / 2 + 1;
      return { ...c, side, train, fair: slow.flag === 'green' && green(c.trackT) && c.progress > this.start && c.speedKmh > 40 && !wide && !c.isBlueFlagged && !crashed.has(c.id) };
    });
  }

  private pairs(cars: Seen[], fast: FastView & AttackNews, followed: number | null): Map<number, Pair> {
    const attacks = new Map<number, number>(), out = new Map<number, Pair>(), behind = new Map<number, number>();
    for (let i = 0; i + 1 < (fast.a?.length ?? 0); i += 2) attacks.set(fast.a![i], fast.a![i + 1]);
    for (let i = 1; i < cars.length; i++) {
      const f = cars[i - 1], b = cars[i], m = (f.progress - b.progress) * this.track.lapLengthMeters; if (m > FIGHT.nearM) continue;
      const key = f.id < b.id ? f.id * 1000 + b.id : b.id * 1000 + f.id, swapped = this.behind.get(key) === f.id && m < 14; behind.set(key, b.id);
      // La del coche que ya se ve en grande, solo si le atacan a él.
      const beside = m < 6.5 && Math.abs(f.side - b.side) > 1.2, hits = attacks.get(b.id) === f.id;
      if ((swapped ? f : b).id === followed) { if (swapped || beside || hits) this.mine.add(key); } else if (hits || m > FIGHT.trainM) this.mine.delete(key);
      const own = (swapped ? f : b).id === followed || this.mine.has(key), state = !f.fair || !b.fair || own ? null : swapped ? 'adelanta' : beside ? 'paralelo' : hits ? 'ataca' : null;
      out.set(key, { key, b, f, state, swapped });
    }
    this.behind = behind; return out;
  }
}
