/**
 * [RV2] Coches que el motor lleva uno dentro de otro. La carrera los separa en segundos y, en una curva lenta, dos décimas son tres
 * metros: menos que un coche. Al pintar, el de atrás cede hasta que cabe detrás (la fila se estira en las curvas lentas y se recoge en
 * la recta, el acordeón de siempre) y, mientras no le da tiempo, los dos se abren hacia los lados sin salirse de la pista. El que va
 * solo se pinta donde dice el motor, que no lee nada de aquí.
 */
import type { TrackDefinition } from '../data/barcelonaTrack';
import type { CarState } from '../types/f1';
import { calculateCarWorldPosition, isCarVisible, worldUnitsPerMeter } from '../utils/carPosition';

/** De centro a centro (m): uno detrás de otro, y en paralelo. Entre LINE_M y SIDE_M hacia el lado, todavía se rozan. */
const FILE_M = 5.8, SIDE_M = 2.15, LINE_M = 1.5;
/** Lo más que cede un coche y lo más que se aparta de su línea (m). */
const YIELD_M = 26, ASIDE_M = 2.4;
/** Más separados que esto a lo largo (m), dos coches no tienen que ver; y desde dónde se abre el que tiene que pasar al de delante. */
const REACH_M = 50, PASS_M = 28;
/** Margen del centro del coche al borde de la pista (m). */
const EDGE_M = 1.1;
/** Metros en los que el coche se mueve de lado (la constante de un muelle sin rebote; más, si va deprisa) y en los que gira el morro. */
const MOVE_M = 3, MOVE_SEC = 0.12, TURN_M = 6;
/** Frenada con la que uno se acerca al de delante y la mayor posible; aceleración con la que recupera el sitio y frenada al llegar a él (m/s²). */
const BRAKE_MS2 = 35, HARD_MS2 = 60, PUSH_MS2 = 25, CATCH_MS2 = 10;
/** Lo más despacio que se pinta un coche, en parte de lo que dice el motor: si no basta, se pone al lado del de delante. */
const SLOWEST = 0.45;
/** Salto (m) desde el que no es el mismo movimiento: se empieza de nuevo. */
const JUMP_M = 120;
/** Lo mismo con los segundos de carrera entre dos fotogramas. En pausa, el reloj de la pantalla vuelve unas centésimas atrás: no es un salto. */
export const follows = (step: number) => step >= -0.3 && step <= 1.5;

/** Metros de la entrada y de la salida de boxes en los que un coche del pit lane aún puede estorbar en la pista, y metros antes de la entrada en los que se frena para entrar. */
const RAMP_M = 90, ENTRY_M = 250;

type SpreadCar = Pick<CarState, 'id' | 'worldX' | 'worldY' | 'worldAngle' | 'isInPitLane' | 'trackT' | 'status' | 'isRetiredVisible' | 'currentSpeedKmh'>;
/** Lo que se aparta un coche (m, hacia su derecha), lo que cambia por metro que avanza y adónde iba. */
interface Glide { at: number; slope: number; to: number }
/** Dónde estaba según el motor, lo que cede (m, hacia atrás), a qué velocidad se pinta (m/s), lo que se aparta y lo que gira el morro por ello (rad). */
interface Shift { x: number; y: number; back: number; v: number; aside: Glide; turn: number; handed?: boolean }
/** Un coche en pista: metros de vuelta y de lado, rumbo de la pista ahí, lo que puede apartarse del eje, lo que ha avanzado, lo que cedía, si no se le mueve (el retirado y el que va por el pit lane) y si llega a la entrada de boxes (1) o ya ha entrado (2). */
interface Place { car: SpreadCar; m: number; side: number; angle: number; half: number; moved: number; was: number; fixed: boolean; entry: 0 | 1 | 2; shift: Shift }

/** Dos coches cercanos, del más adelantado al otro según se ven, y los metros entre ellos según el motor. */
interface Pair { lead: number; tail: number; gap: number }

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const smooth = (u: number) => { const k = clamp(u, 0, 1); return k * k * (3 - 2 * k); };
const lap = (t: number) => ((t % 1) + 1) % 1;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const still = (at = 0): Glide => ({ at, slope: 0, to: at });
/** Lo más deprisa que un coche se va de lado, por metro que avanza (como en el motor). */
const SLOPE = 0.35;
/** Por metros avanzados: un coche parado no se mueve de lado. Sigue sin retraso lo que cambia poco a poco y reparte los saltos. */
function glide(g: Glide, to: number, moved: number, reach: number): Glide {
  if (moved < 1e-4) return g;
  const w = 1 / reach, lead = clamp((to - g.to) / moved, -SLOPE, SLOPE), off = g.at - (to - lead * moved), push = g.slope - lead + w * off, fade = Math.exp(-w * moved);
  return { at: to + (off + push * moved) * fade, slope: lead + (push - w * (off + push * moved)) * fade, to };
}

const axisAt = (track: TrackDefinition, t: number) => calculateCarWorldPosition({ progress: t, lateralOffset: 0, isInPitLane: false }, track);
/** Metros hacia la derecha del eje a los que queda un punto a la altura `t` de la pista. */
const sideOf = (axis: { worldX: number; worldY: number; worldAngle: number }, x: number, y: number) => (y - axis.worldY) * Math.cos(axis.worldAngle) - (x - axis.worldX) * Math.sin(axis.worldAngle);
/** A qué altura de la pista queda un punto del carril de boxes, buscando desde una de sus puntas. */
function besideAt(track: TrackDefinition, x: number, y: number, t: number, lapM: number): number {
  for (let k = 0; k < 5; k++) { const axis = axisAt(track, t); t = lap(t + ((x - axis.worldX) * Math.cos(axis.worldAngle) + (y - axis.worldY) * Math.sin(axis.worldAngle)) / lapM); }
  return t;
}
/** Hacia qué lado de la pista sale el carril de boxes: 1, la derecha. */
const entrySides = new WeakMap<TrackDefinition, number>();
function entrySide(track: TrackDefinition, lapM: number): number {
  let side = entrySides.get(track);
  if (side === undefined) {
    side = 0;
    for (const p of track.pitLanePoints ?? []) { const off = sideOf(axisAt(track, besideAt(track, p.x, p.y, track.pitEntryT, lapM)), p.x, p.y); if (Math.abs(off) > 2.5) { side = Math.sign(off); break; } }
    entrySides.set(track, side);
  }
  return side;
}

export class CarSpread {
  private readonly shifts = new Map<number, Shift>();
  /** De cada dos coches que se están abriendo, a qué lado va el de id mayor. */
  private readonly sides = new Map<number, number>();
  private at = NaN;

  /** Recoloca los coches de la pista que se pisan (los del pit lane van en su fila). `now`: segundos de carrera. */
  place(cars: SpreadCar[], track: TrackDefinition, now: number): void {
    const step = now - this.at, dt = Math.max(0, step);
    this.at = now;
    if (!follows(step)) this.shifts.clear();
    const lapM = track.lapLengthMeters * worldUnitsPerMeter(track), row = this.row(cars, track, lapM, dt === 0);
    const near: Pair[] = [];
    // De delante atrás, como en una caravana: nadie va más deprisa de lo que le deja el de delante de su misma línea, y el que se ha
    // quedado atrás recupera su sitio.
    row.forEach((tail, k) => {
      const { car, shift, moved } = tail, same = moved < JUMP_M && dt > 0 && !shift.handed, own = same ? moved / dt : car.currentSpeedKmh / 3.6;
      let go = same && shift.back > 0 ? Math.min(shift.v + PUSH_MS2 * dt, own + Math.min(Math.max(own * 0.25, 6), Math.sqrt(2 * CATCH_MS2 * shift.back))) : Infinity, least = 0;
      for (let q = k - 1; q >= 0; q--) {
        const lead = row[q], ahead = lap((lead.m - lead.was - tail.m + tail.was) / lapM) * lapM;
        if (ahead > REACH_M) break;
        // Metros entre los dos según el motor (negativos: le toca pasarlo). Por dentro de la curva hay menos que por el eje.
        const gap = ahead + lead.was - tail.was - wrap(lead.angle - tail.angle) * (lead.side + tail.side) / 2, fits = smooth((Math.abs(lead.side + lead.shift.aside.at - tail.side - shift.aside.at) - LINE_M) / (SIDE_M - 0.1 - LINE_M));
        near.push({ lead: q, tail: k, gap });
        if (fits >= 1) continue;
        least = Math.max(least, lead.shift.back + FILE_M * (1 - fits) - gap);
        if (!same) continue;
        // Metros de sobra que quedarían avanzando lo mismo que él.
        const v = lead.shift.v, free = gap + moved + shift.back - lead.shift.back - FILE_M * (1 - fits) - v * dt;
        go = Math.min(go, free > 0 ? Math.sqrt(v * v + 2 * BRAKE_MS2 * free) : Math.max(v * 0.3, v + 5 * free));
      }
      if (tail.fixed) { shift.v = car.status === 'out' ? 0 : car.currentSpeedKmh / 3.6; return; }
      // (Con más retraso del que se cede, el que lo trae de boxes: solo puede ir a menos.)
      if (same) shift.back = clamp(shift.back + moved - Math.max(go, shift.v - HARD_MS2 * dt, own * SLOWEST) * dt, 0, Math.max(YIELD_M, shift.back));
      else if (moved >= JUMP_M) shift.back = Math.min(YIELD_M, least);
      // (En pausa, la que llevaba.)
      if (same || moved >= JUMP_M) shift.v = same ? Math.max(0, own - (shift.back - tail.was) / dt) : own;
      shift.handed = false;
    });
    // Los que aún se pisan se abren.
    const aside = this.open(row, near, track, lapM);
    row.forEach((p, k) => {
      const { car, shift, moved } = p;
      if (p.fixed) return;
      shift.aside = moved < JUMP_M ? glide(shift.aside, aside[k], moved, Math.max(MOVE_M, car.currentSpeedKmh / 3.6 * MOVE_SEC)) : still(aside[k]);
      shift.turn += (Math.atan(shift.aside.slope) - shift.turn) * (1 - Math.exp(-Math.min(moved, JUMP_M) / TURN_M));
      this.paint(p, track, lapM);
    });
  }

  /** Metros que cede un coche. */
  behind(id: number): number {
    return this.shifts.get(id)?.back ?? 0;
  }

  /** El que entra en boxes se los lleva, con lo que se había abierto (m, hacia su derecha): desde ahí manda su fila. */
  release(id: number): { back: number; aside: number } {
    const shift = this.shifts.get(id);
    this.shifts.delete(id);
    return { back: shift?.back ?? 0, aside: shift?.aside.at ?? 0 };
  }

  /** El que sale trae los suyos y la velocidad a la que se pinta (m/s). */
  resume(id: number, back: number, v: number): void {
    this.shifts.set(id, { x: NaN, y: NaN, back, v, aside: still(), turn: 0, handed: true });
  }

  /** Los coches de la pista, de delante atrás, y los que aún están entrando en boxes o saliendo de ellos. En pausa ninguno avanza. */
  private row(cars: SpreadCar[], track: TrackDefinition, lapM: number, paused: boolean): Place[] {
    const row = cars.filter(isCarVisible).flatMap((car): Place[] => {
      let at = lap(car.trackT), ramp: Place['entry'] = lap(track.pitEntryT - at) * lapM < ENTRY_M ? 1 : 0;
      if (car.isInPitLane) {
        // A qué altura de la pista va: desde la punta del carril que tiene más cerca.
        const [entry, exit] = [track.pitEntryT, track.pitExitT].map(t => { const end = axisAt(track, t); return Math.hypot(car.worldX - end.worldX, car.worldY - end.worldY); });
        if (Math.min(entry, exit) > RAMP_M) return [];
        ramp = entry < exit ? 2 : 0;
        at = besideAt(track, car.worldX, car.worldY, ramp ? track.pitEntryT : track.pitExitT, lapM);
      }
      const axis = axisAt(track, at), was = this.shifts.get(car.id), side = sideOf(axis, car.worldX, car.worldY);
      const width = track.points[Math.floor(at * track.points.length) % track.points.length].trackWidthMeters ?? track.trackWidthMeters ?? 12;
      const moved = was ? (was.handed || paused ? 0 : Math.hypot(car.worldX - was.x, car.worldY - was.y)) : Infinity;
      const shift: Shift = was && moved < JUMP_M ? { ...was, x: car.worldX, y: car.worldY } : { x: car.worldX, y: car.worldY, back: 0, v: 0, aside: still(), turn: 0 };
      if (car.isInPitLane) { shift.back = 0; shift.aside = still(); shift.turn = 0; }
      return [{ car, m: at * lapM, side, angle: axis.worldAngle, half: Math.max(0, width / 2 - EDGE_M), moved, was: shift.back, fixed: car.isInPitLane || car.status === 'out', entry: ramp, shift }];
    }).sort((a, b) => b.m - b.was - a.m + a.was);
    this.shifts.clear();
    for (const p of row) this.shifts.set(p.car.id, p.shift);
    // Se empieza por el que tiene más sitio delante: así un grupo que cruza la meta no se parte.
    let first = 0, most = -1;
    row.forEach((p, k) => { const next = row[(k + row.length - 1) % row.length], room = lap((next.m - next.was - p.m + p.was) / lapM); if (room > most && row.length > 1) { most = room; first = k; } });
    return [...row.slice(first), ...row.slice(0, first)];
  }

  /** Lo que se aparta cada uno para que los que aún se pisan quepan en paralelo. */
  private open(row: Place[], near: Pair[], track: TrackDefinition, lapM: number): number[] {
    const aside = row.map(() => 0), pairs = near.flatMap(({ lead, tail, gap }) => {
      const a = row[lead], b = row[tail], along = Math.abs(gap + b.shift.back - a.shift.back), need = SIDE_M * smooth(gap < -0.5 ? (PASS_M - along) / 10 : (FILE_M - 0.1 - along) / 0.7), key = Math.min(a.car.id, b.car.id) * 1000 + Math.max(a.car.id, b.car.id);
      if (need <= 0) return [];
      const flip = a.car.id > b.car.id ? 1 : -1, side = a.side - b.side, now = side + a.shift.aside.at - b.shift.aside.at;
      // El de delante, a la derecha o a la izquierda del otro: el que entra en boxes, por el lado del carril (y si uno adelanta ahí, es que
      // el otro ha frenado para entrar); si no, como vayan ya o, en la misma línea, el de atrás hacia el centro.
      const entry = a.entry === 2 && b.entry !== 2 || a.entry === 1 && b.entry === 1 && gap < -0.5 && Math.abs(now) < 0.8 ? 1 : b.entry === 2 && a.entry !== 2 ? -1 : 0;
      const sign = entry ? entry * entrySide(track, lapM) : Math.abs(now) > 0.2 ? Math.sign(now) : (this.sides.get(key) ?? 0) * flip || (b.side >= 0 ? 1 : -1);
      return [{ lead, tail, key, side, need, sign, keep: sign * flip }];
    });
    this.sides.clear();
    for (const p of pairs) this.sides.set(p.key, p.keep);
    for (let pass = 0; pairs.length && pass < 16; pass++) for (const { lead, tail, side, need, sign } of pairs) {
      const short = need - sign * (side + aside[lead] - aside[tail]), a = row[lead], b = row[tail];
      if (short <= 1e-4) continue;
      if (!a.fixed) aside[lead] = this.within(a, aside[lead] + sign * short * (b.fixed ? 1 : 0.5));
      if (!b.fixed) aside[tail] = this.within(b, aside[tail] - sign * short * (a.fixed ? 1 : 0.5));
    }
    return aside;
  }

  /** Sin salirse de la pista (el que ya va más fuera, no más). */
  private within({ side, half }: Place, aside: number): number {
    return clamp(aside, clamp(-half - side, -ASIDE_M, 0), clamp(half - side, 0, ASIDE_M));
  }

  private paint({ car, side, angle, shift }: Place, track: TrackDefinition, lapM: number): void {
    const behind = shift.back, beside = shift.aside.at;
    if (behind < 1e-3 && Math.abs(beside) < 1e-3 && Math.abs(shift.turn) < 1e-3) return;
    car.trackT = lap(car.trackT - behind / lapM);
    const at = axisAt(track, car.trackT);
    car.worldX = at.worldX - Math.sin(at.worldAngle) * (side + beside);
    car.worldY = at.worldY + Math.cos(at.worldAngle) * (side + beside);
    car.worldAngle += wrap(at.worldAngle - angle) + shift.turn;
  }
}
