/**
 * [RV2] Los coches en el pit lane, donde les toca. El motor lleva a todos por el centro del carril, sin guardar distancias, y los
 * para a la altura de su cajón, que está 6 m al lado: los demás los atravesaban. Al pintar, cada coche tiene su sitio: el que para se
 * aparta hacia su cajón y vuelve al carril al salir, el compañero que llega con el cajón ocupado espera detrás, por el carril van en
 * fila y nadie sale de su cajón si le viene otro. Para eso un coche puede ir unos metros por detrás de donde dice el motor (nunca por
 * delante), y los recupera poco a poco. Solo cambia dónde se pintan: el motor no lee nada de aquí.
 */
import type { TrackDefinition } from '../data/barcelonaTrack';
import type { CarState, ServiceStop } from '../types/f1';
import { PitStopModel } from '../simulation/PitStopModel';
import { calculateCarWorldPosition, worldUnitsPerMeter } from '../utils/carPosition';
import { getPitLaneGeometry } from '../utils/pitLaneGeometry';
import { pitLaneZones } from '../utils/pitLaneZones';
import { follows } from './carSpread';

/** Metros de carril en los que el coche se aparta hacia su cajón y en los que vuelve (menos donde los cajones van muy juntos). */
const IN_M = 26, OUT_M = 32;
/** De centro a centro (m): los que van en fila por el carril, y el que espera a su compañero, a más de medio metro del mecánico del gato trasero y del cajón de atrás (en Mónaco van cada 14,7 m). */
const FILE_M = 6.2, QUEUE_M = 8.2, QUEUE_BACK_M = 7.2;
/** Para salir de su cajón: arranca a START_MS y acelera a START_MS2, como en el motor. Con más retraso (s) que LATE_SEC no espera más a que pasen los del carril; al que le tapa la salida, hasta SHUT_SEC. */
const START_MS = 5.5, START_MS2 = 28, LATE_SEC = 2.5, SHUT_SEC = 5;
/** Con más retraso que este (los veinte coches parando a la vez) deja de guardar la fila: antes que perderlo de vista, que se roce. */
const LOST_SEC = 12;
/** Metros de antelación con los que se cuenta con el que se está incorporando al carril. */
const MERGE_M = 10;
/** Frenada con la que uno abre hueco con el de delante, y con la que cuenta al acercarse a él (m/s²). */
const BRAKE_MS2 = 40, NEAR_MS2 = 25;
/** Metros de carril en los que vuelve al centro el que entró abierto. */
const CENTRE_M = 22;
/** Parada más corta que se ve entera (s): la del que ha tenido que esperar a su compañero. */
const MIN_STOP_SEC = 2;

/** Cajón de un equipo: su centro, el rumbo del carril, hacia qué lado (vector) y a cuántos metros del carril está, y a qué altura de él (m). */
export interface BoxSpot { x: number; y: number; angle: number; side: { x: number; y: number }; offsetM: number; laneM: number }
type LaneCar = Pick<CarState, 'id' | 'worldX' | 'worldY' | 'worldAngle' | 'isInPitLane' | 'progress' | 'trackT' | 'team' | 'status' | 'currentSpeedKmh'> & { pitStop: CarState['pitStop'] };
interface Lane { cum: number[]; total: number; span: number; lapM: number; spots: Map<string, BoxSpot>; inM: number; outM: number; queueM: number; limitM: [number, number]; limitMs: number; lossM: number }
/** Sitio de un coche: metros de carril en los que se pinta y en los que está según el motor, a qué velocidad va, cuánto se había abierto al entrar y dónde (m), si para, y su parada: la del motor y la que se ve. */
interface Seat { p: number; s: number; v: number; wide: number; since: number; stops: boolean; arrived: number | null; real: ServiceStop | null; stop: ServiceStop | null; done: boolean }

const clamp = (u: number) => Math.max(0, Math.min(1, u));
const smooth = (u: number) => { const k = clamp(u); return k * k * (3 - 2 * k); };
/** Curva en S sin tirones de volante (y su pendiente). */
const ess = (u: number) => { const k = clamp(u); return k * k * k * (k * (6 * k - 15) + 10); };
const essSlope = (u: number) => { const k = clamp(u); return 30 * k * k * (1 - k) * (1 - k); };
const lap = (t: number) => ((t % 1) + 1) % 1;

const lanes = new WeakMap<TrackDefinition, Lane>();
function laneOf(track: TrackDefinition): Lane {
  const hit = lanes.get(track);
  if (hit) return hit;
  const pts = track.pitLanePoints, cum = [0], boxes = getPitLaneGeometry(track).boxes;
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const pitch = boxes.length > 1 ? Math.hypot(boxes[1].center.x - boxes[0].center.x, boxes[1].center.y - boxes[0].center.y) : Infinity;
  const lane: Lane = { cum, total: cum[cum.length - 1], span: lap(track.pitExitT - track.pitEntryT), lapM: track.lapLengthMeters * worldUnitsPerMeter(track), spots: new Map(), inM: Math.min(IN_M, pitch * 1.4), outM: Math.min(OUT_M, (pitch - 5.5) / 0.46), queueM: Math.min(QUEUE_M, pitch - QUEUE_BACK_M), limitM: [0, 0], limitMs: PitStopModel.speedLimit(track) / 3.6, lossM: 0 };
  const zones = pitLaneZones(track), upSec = (lane.limitMs - START_MS) / START_MS2;
  // Metros que pierde con los que van por el carril hasta que coge su velocidad.
  lane.lossM = (lane.limitMs - START_MS) * upSec - START_MS2 / 2 * upSec * upSec;
  lane.limitM = [metersAt(lane, zones.limitStart), metersAt(lane, zones.limitEnd)];
  for (const box of boxes) {
    const laneM = metersAt(lane, PitStopModel.getBoxProgress({ driver: { teamId: box.team.id } } as Pick<CarState, 'driver'>, track)), at = roadAt(lane, track, laneM);
    const dx = box.center.x - at.worldX, dy = box.center.y - at.worldY, offsetM = Math.hypot(dx, dy) || 1;
    lane.spots.set(box.team.id, { x: box.center.x, y: box.center.y, angle: box.angle, side: { x: dx / offsetM, y: dy / offsetM }, offsetM, laneM });
  }
  lanes.set(track, lane);
  return lane;
}
/** Metros de carril a una fracción del pit lane, y al revés. */
function metersAt({ cum }: Lane, fraction: number): number {
  const f = clamp(fraction) * (cum.length - 1), i = Math.min(cum.length - 2, Math.floor(f));
  return cum[i] + (cum[i + 1] - cum[i]) * (f - i);
}
function fractionAt({ cum }: Lane, meters: number): number {
  let a = 0, b = cum.length - 1;
  while (b - a > 1) { const m = (a + b) >> 1; if (cum[m] <= meters) a = m; else b = m; }
  return (a + clamp((meters - cum[a]) / (cum[b] - cum[a] || 1))) / (cum.length - 1);
}
/** Centro del carril a esos metros de la entrada; antes de ella y pasada la salida, el eje de la pista (el carril nace y muere en él). */
function roadAt(lane: Lane, track: TrackDefinition, meters: number) {
  return within(lane, meters)
    ? calculateCarWorldPosition({ progress: track.pitEntryT + fractionAt(lane, meters) * lane.span * (1 - 1e-12), isInPitLane: true, lateralOffset: 0 }, track)
    : calculateCarWorldPosition({ progress: trackT(lane, track, meters), isInPitLane: false, lateralOffset: 0 }, track);
}
const within = (lane: Lane, meters: number) => meters >= 0 && meters < lane.total;
const trackT = (lane: Lane, track: TrackDefinition, meters: number) => lap(meters < 0 ? track.pitEntryT + meters / lane.lapM : track.pitExitT + (meters - lane.total) / lane.lapM);
export const boxSpot = (track: TrackDefinition, teamId: string): BoxSpot | null => (track.pitLanePoints.length > 1 ? laneOf(track).spots.get(teamId) ?? null : null);
/** Lado del coche parado en el que quedan los garajes: 1, su derecha; −1, su izquierda. */
export const garageSide = (spot: BoxSpot): 1 | -1 => (spot.side.x * -Math.sin(spot.angle) + spot.side.y * Math.cos(spot.angle) >= 0 ? 1 : -1);

/** Quien lleva los coches de la pista: cuánto cede cada uno (m), y el traspaso del que entra en boxes (con lo que se había abierto) y del que sale. */
export interface Road { behind(id: number): number; release(id: number): { back: number; aside: number }; resume(id: number, back: number, speedMs: number): void }

export class BoxPull {
  private readonly seats = new Map<number, Seat>();
  private at = NaN;

  /**
   * Recoloca los coches del pit lane, dice quién espera a quién y cuándo se ve cada parada. `now`: segundos de carrera; `road`: lo que
   * ceden los de la pista, que cada coche se lleva al entrar y al salir.
   */
  place(cars: LaneCar[], track: TrackDefinition, now: number, road?: Road): void {
    if (track.pitLanePoints.length < 2) return;
    // Si entre este fotograma y el anterior no sigue el mismo movimiento, se coloca a todos de nuevo.
    const lane = laneOf(track), step = now - this.at, dt = Math.max(0, step), fresh = !follows(step);
    this.at = now;
    if (fresh) this.seats.clear();
    const row: { car: LaneCar; seat: Seat; s: number; spot: BoxSpot | null; ds: number; added: boolean }[] = [];
    for (const car of cars) {
      const old = this.seats.get(car.id);
      if (car.status === 'out' || (!car.isInPitLane && !old)) { this.seats.delete(car.id); continue; }
      const s = car.isInPitLane ? metersAt(lane, lap(car.progress - track.pitEntryT) / lane.span) : lane.total + lap(car.progress - track.pitExitT) * lane.lapM;
      const from = old ? null : road?.release(car.id) ?? { back: 0, aside: 0 };
      const seat = old ?? { p: s - from!.back, s, v: car.currentSpeedKmh / 3.6, wide: from!.aside, since: s - from!.back, stops: false, arrived: null, real: null, stop: null, done: false };
      if (!car.isInPitLane && s - seat.p > 400) { this.seats.delete(car.id); continue; }
      this.seats.set(car.id, seat);
      // El que cumple un paso por boxes sin parar sigue por el carril (y puede saberse cuando ya ha entrado).
      seat.stops = car.pitStop?.passMode !== 'drive-through' && (seat.stops || Boolean(car.pitStop?.isPitting));
      seat.real ??= car.pitStop?.serviceStop ?? null;
      row.push({ car, seat, s, spot: seat.stops ? lane.spots.get(car.team.id) ?? null : null, ds: Math.max(0, s - seat.s), added: !old });
    }
    // De delante atrás, según se ven.
    row.sort((a, b) => b.seat.p - a.seat.p || Number(a.car.pitStop?.waitingForBox ?? 0) - Number(b.car.pitStop?.waitingForBox ?? 0) || a.car.id - b.car.id);
    const ahead: { car: LaneCar; p: number; v: number; aside: number; turn: number; boxM: number | null; aparte: boolean }[] = [];
    // Los que pasan por la salida de boxes también cuentan: nadie sale encima de ellos.
    for (const car of cars) {
      const p = lane.total + lap(car.trackT - track.pitExitT) * lane.lapM - (road?.behind(car.id) ?? 0);
      if (!this.seats.has(car.id) && car.status !== 'out' && p > lane.total && p < lane.total + 60) ahead.push({ car, p, v: car.currentSpeedKmh / 3.6, aside: 0, turn: 0, boxM: null, aparte: false });
    }
    for (const { car, seat, s, spot, ds, added } of row) {
      const boxM = spot?.laneM ?? null, from = seat.p;
      const late = !fresh && s - from > ds + 1e-6, lagSec = (s - from) / Math.max(lane.limitMs, dt > 0 ? ds / dt : 0);
      let p = added ? from : s;
      if (late && !added) {
        // Si no se ha quedado atrás, donde dice el motor; si no, un poco más deprisa hasta alcanzarlo (y sin saltarse el limitador).
        const speed = Math.min(dt > 0 ? ds / dt : 0, from > lane.limitM[0] && from < lane.limitM[1] ? lane.limitMs : Infinity);
        p = Math.min(s, from + Math.min(Math.max(START_MS, seat.v + (seat.v < 23 ? START_MS2 : 60) * dt), Math.max(speed * 1.3, speed + 6)) * dt);
      }
      const mate = boxM === null ? undefined : ahead.find(a => a.boxM === boxM && a.p < boxM + lane.queueM + 0.5);
      if (boxM !== null && from < boxM + 0.35) {
        if (mate) {
          // Su compañero no se ha ido: detrás de él. El hueco crece poco a poco en los últimos 45 m, y no se nota.
          if (mate.p < boxM + 0.35) p = Math.min(p, s - lane.queueM * smooth(1 + (s - boxM) / 45));
          p = Math.min(p, mate.p - lane.queueM);
          car.pitStop = { ...car.pitStop, queued: true };
          mate.car.pitStop = { ...mate.car.pitStop, mateBehind: car.id };
        }
        // Se para en su cajón hasta que acaba su parada, y no sale si le viene otro coche.
        const hold = s < boxM + 0.35 ? Math.max(boxM, s) : Math.max(boxM, from);
        if (late && from < boxM - 0.05) p = Math.min(p, hold, from + (Math.sqrt(24 * (hold - from)) + 0.3) * dt);
        // Si la pantalla se había parado, la parada se ve como la lleva el motor.
        if (p >= boxM - 0.05 && !fresh) seat.arrived ??= now;
        else if (p >= boxM - 0.05 && seat.real) { seat.arrived = seat.real.start; seat.stop = seat.real; }
        this.playStop(car, seat, now);
        const busy = seat.stop !== null && !seat.done;
        if (p > hold && (busy || lagSec < this.holdUp(row, car, spot!, lane))) p = hold;
      } else {
        // Pasado su cajón, su parada está hecha, aunque no se haya visto.
        seat.done = boxM !== null;
        if (car.pitStop?.serviceStop) car.pitStop = { ...car.pitStop, serviceStop: null };
      }
      // El motor puede haberlo sacado ya de boxes: sus mecánicos siguen esperándolo.
      if (boxM !== null && (seat.done || !car.pitStop.isPitting)) car.pitStop = { ...car.pitStop, ...(seat.done ? { served: true } : { isPitting: true }) };
      // En fila: detrás del de delante mientras no se haya apartado, frenando como un coche.
      const aside = this.merging(spot, p, lane);
      if (lagSec < LOST_SEC) {
        let file = Infinity, near = Infinity;
        for (const other of ahead) {
          if (other.aparte) continue;
          const need = FILE_M * (1 - smooth((Math.abs(other.aside - aside) - this.reach(other.turn) - 0.2) / 0.9));
          if (need <= 0) continue;
          file = Math.min(file, other.p - need);
          const free = other.p - need - from - other.v * dt;
          if (free > 0) near = Math.min(near, Math.sqrt(other.v * other.v + 2 * NEAR_MS2 * free));
        }
        if (!fresh && !added && near < Infinity) p = Math.min(p, from + near * dt);
        p = Math.min(p, fresh ? file : Math.max(file, added ? from : from + (seat.v - BRAKE_MS2 * dt) * dt));
      }
      // En pausa se queda donde estaba, o vuelve atrás lo que el reloj de la pantalla.
      if (!fresh) p = dt > 0 ? Math.max(from, p) : Math.min(s, added ? from : from + seat.v * step);
      if (dt > 0 && !fresh && !added) seat.v = (p - from) / dt;
      if (s - p > 0.05) car.currentSpeedKmh = seat.v * 3.6;
      if (p >= lane.total) { road?.resume(car.id, s - p, seat.v); this.seats.delete(car.id); continue; }
      seat.p = p;
      seat.s = s;
      ahead.push({ car, p, v: seat.v, aside: this.merging(spot, p, lane), turn: this.turn(spot, p, lane), boxM, aparte: Boolean(car.pitStop?.queued) && this.aside(spot, p, lane) > 3 });
      this.paint(car, spot, s, p, lane, track);
      const wide = seat.wide * (1 - smooth((p - seat.since) / CENTRE_M));
      if (wide) { car.worldX -= Math.sin(car.worldAngle) * wide; car.worldY += Math.cos(car.worldAngle) * wide; }
    }
  }

  /** Metros que se ha apartado del carril hacia su cajón. */
  private aside(spot: BoxSpot | null, p: number, { inM, outM }: Lane): number {
    if (!spot) return 0;
    const along = p - spot.laneM;
    return spot.offsetM * ess(1 - (along < 0 ? -along / inM : along / outM));
  }

  /** Lo mismo, para guardar distancias: el que ya ha salido de su cajón cuenta donde va a estar unos metros después. */
  private merging(spot: BoxSpot | null, p: number, lane: Lane): number {
    return this.aside(spot, spot && p > spot.laneM + 0.35 ? p + MERGE_M : p, lane);
  }

  /** Lo que gira el morro (rad, hacia el cajón) al seguir la curva: hacia él al llegar y hacia el carril al salir. */
  private turn(spot: BoxSpot | null, p: number, { inM, outM }: Lane): number {
    if (!spot) return 0;
    const along = p - spot.laneM;
    return Math.atan(along < 0 ? spot.offsetM * essSlope(1 + along / inM) / inM : -spot.offsetM * essSlope(1 - along / outM) / outM);
  }

  /** Medio ancho que ocupa en el carril un coche girado (m). */
  private reach(turn: number): number {
    return 0.98 * Math.cos(turn) + 2.75 * Math.abs(Math.sin(turn));
  }

  /** Hasta cuánto retraso (s) no puede salir de su cajón: pasa alguien por el carril (o va a pasar), o delante espera un coche a que se vaya su compañero. */
  private holdUp(row: { car: LaneCar; seat: Seat; spot: BoxSpot | null }[], me: LaneCar, mine: BoxSpot, lane: Lane): number {
    let sec = 0;
    for (const { car, seat, spot } of row) {
      const gap = seat.p - mine.laneM, left = spot ? spot.laneM - seat.p : Infinity;
      if (car === me || spot === mine || gap < -FILE_M - lane.lossM - 0.5 || gap > 30) continue;
      const aside = this.aside(spot, seat.p, lane);
      if (left > 0 && gap > 0 && aside > 3) { if (this.aside(mine, seat.p - 5.5, lane) > aside - 2) sec = SHUT_SEC; }
      else if (gap < Math.max(0, FILE_M - lane.lossM) + 0.5 && (left > mine.laneM - seat.p + 1 || left < -0.35)) sec = Math.max(sec, LATE_SEC);
    }
    return sec;
  }

  /** La parada se ve desde que el coche está en su sitio; si llegó tarde, dura al menos MIN_STOP_SEC. */
  private playStop(car: LaneCar, seat: Seat, now: number): void {
    const { real } = seat;
    if (seat.arrived !== null && real && !seat.stop) {
      // Si el aviso llega tarde (en una sala, hasta un segundo), se ve entera desde que llega.
      const start = now - real.start > 0.3 && now - seat.arrived > 0.3 ? now : Math.max(real.start, seat.arrived), end = Math.max(real.start + real.duration, start + Math.min(real.duration, MIN_STOP_SEC));
      seat.stop = { ...real, start, duration: end - start };
    }
    if (seat.stop && now >= seat.stop.start + seat.stop.duration) seat.done = true;
    const shown = seat.done ? null : seat.stop;
    if ((car.pitStop.serviceStop ?? null) !== shown) car.pitStop = { ...car.pitStop, serviceStop: shown };
  }

  /** Pinta el coche en su sitio: solo cambia lo que se aparta de donde lo pone el motor. */
  private paint(car: LaneCar, spot: BoxSpot | null, s: number, p: number, lane: Lane, track: TrackDefinition): void {
    if (s - p > 1e-6) {
      const to = roadAt(lane, track, p), was = roadAt(lane, track, s), same = within(lane, p) === within(lane, s);
      car.worldX = to.worldX + (same ? car.worldX - was.worldX : 0);
      car.worldY = to.worldY + (same ? car.worldY - was.worldY : 0);
      car.worldAngle = to.worldAngle + (same ? car.worldAngle - was.worldAngle : 0);
      car.isInPitLane = true;
    }
    if (!spot) return;
    const aside = this.aside(spot, p, lane);
    if (aside <= 0) return;
    car.worldX += spot.side.x * aside;
    car.worldY += spot.side.y * aside;
    car.worldAngle += this.turn(spot, p, lane) * garageSide(spot);
  }
}
