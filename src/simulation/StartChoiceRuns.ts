/**
 * [GP6, 18/12/2026] Mide con el motor lo que cuentan las decisiones de la previa: una salida con la parrilla completa
 * (vuelta de formación, semáforo y primera vuelta) con nuestro coche en un puesto, una salida y una forma de calentar.
 * Lo usan el test decisiones-gp6 y la calibración (scratch). No lo carga el juego.
 */
import { RaceSimulation } from './RaceSimulation';
import { firstCornerT } from './PreRace';
import type { StartMode, WarmMode } from './StartDecisions';
import type { CarState } from '../types/f1';

export interface ChoiceRun {
  /** Puestos ganados al acabar la primera vuelta (negativo: perdidos). */
  gainLap1: number;
  contact: string | null;
  /** Segundos desde que se apaga el semáforo hasta pasar la curva 1. */
  turn1Sec: number | null;
  /** Desgaste del neumático al acabar la primera vuelta y al acabar la carrera medida (puntos de salud perdidos). */
  wearLap1: number;
  wearEnd: number;
  /** Temperatura media de los neumáticos y de los frenos al apagarse el semáforo. */
  gridTyreC: number;
  gridBrakeC: number;
  /** Tiempos de las vueltas 2 a `laps` (s). */
  lapTimes: number[];
}

const STEP = 0.05;

/** Prepara la carrera hasta la parrilla con la elección de nuestro coche; devuelve la simulación y el coche. */
export function gridWith(circuitId: string, slot: number, mode: StartMode, warm: WarmMode, seed: number, alone = false): { sim: RaceSimulation; car: CarState } | null {
  const sim = new RaceSimulation(circuitId);
  sim.setSeed(seed);
  sim.setFixedStep(STEP);
  sim.lightsRandomDelay = 1.2;
  sim.cars.forEach(c => { c.raceDayLuckFactor = 0; });
  const car = [...sim.cars].sort((a, b) => a.currentPosition - b.currentPosition)[slot - 1];
  if (!car) return null;
  sim.setStartChoice(car.id, { mode, warm });
  if (alone) sim.cars = [car];
  sim.startRaceSequence();
  for (let i = 0; i < 20000 && sim.lightState !== 'grid-ready'; i++) sim.update(0.5);
  return sim.lightState === 'grid-ready' ? { sim, car } : null;
}

/** Da la salida (sin esperar al reloj real del semáforo) y corre hasta que el coche acaba `laps` vueltas. */
export function runChoice(circuitId: string, slot: number, mode: StartMode, warm: WarmMode, seed: number, opts: { alone?: boolean; laps?: number } = {}): ChoiceRun | null {
  const ready = gridWith(circuitId, slot, mode, warm, seed, opts.alone);
  if (!ready) return null;
  const { sim, car } = ready;
  const gridTyreC = car.tires.tempCelsius, gridBrakeC = car.brakeTempCelsius;
  sim.confirmRaceStart();
  for (let i = 0; i < 4000 && sim.lightState !== 'racing'; i++) {
    sim.update(STEP);
    if (sim.lightState === 'lights-out') sim.lightState = 'racing';
  }
  const t1 = firstCornerT(sim.activeTrack.corners ?? []) ?? 0.1;
  const startSec = sim.raceTimeSec, health0 = car.tires.health, laps = opts.laps ?? 1;
  let turn1Sec: number | null = null, gainLap1 = 0, wearLap1 = 0;
  const lapTimes: number[] = [];
  let lapsSeen = 0;
  for (let i = 0; i < 200000 && car.progress < laps; i++) {
    const before = car.progress;
    sim.update(STEP);
    if (turn1Sec === null && before < t1 && car.progress >= t1) turn1Sec = sim.raceTimeSec - startSec;
    if (before < 1 && car.progress >= 1) { gainLap1 = slot - car.currentPosition; wearLap1 = health0 - car.tires.health; }
    if (car.currentLap > lapsSeen) { if (lapsSeen >= 1 && car.lastLapTime) lapTimes.push(car.lastLapTime); lapsSeen = car.currentLap; }
    if (car.status !== 'running') break;
  }
  return { gainLap1, contact: car.launch?.contact ?? null, turn1Sec, wearLap1, wearEnd: health0 - car.tires.health, gridTyreC, gridBrakeC, lapTimes };
}

/** Lo que se mide para la tabla (scripts/build-start-choices.mjs → src/data/startChoices.json): circuitos variados
 *  (rápidos, lentos, curva 1 cerca y lejos), cuatro puestos de salida y cinco semillas. */
export const CHOICE_CIRCUITS = ['barcelona', 'monza', 'suzuka', 'bahrain', 'interlagos', 'silverstone', 'spa', 'melbourne'] as const;
export const CHOICE_SLOTS = [4, 8, 12, 16] as const;
export const CHOICE_SEEDS = [11, 23, 37, 53, 71] as const;
const MODES: StartMode[] = ['prudente', 'normal', 'agresiva'];

/** Un caso: circuito, puesto, semilla y, por salida, puestos ganados en la vuelta 1 y si tocó (1) o no (0) (el riesgo se
 *  mide aparte, con toda la parrilla: measureContactCase). */
export type ChoiceCase = [string, number, number, number, number, number, number, number, number];

export function measureChoiceCase(circuitId: string, slot: number, seed: number): ChoiceCase | null {
  const runs = MODES.map(mode => runChoice(circuitId, slot, mode, 'punto', seed));
  if (runs.some(r => !r)) return null;
  return [circuitId, slot, seed, ...runs.map(r => r!.gainLap1), ...runs.map(r => (r!.contact ? 1 : 0))] as ChoiceCase;
}

/** Media de puestos ganados en la vuelta 1, por salida. */
export function summarizeChoices(cases: readonly ChoiceCase[]) {
  const n = Math.max(1, cases.length);
  const at = (i: number) => cases.reduce((a, c) => a + (c[i] as number), 0) / n;
  const round = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
  return {
    n: cases.length,
    gain: { prudente: round(at(3)), normal: round(at(4)), agresiva: round(at(5)) },
  };
}

/** Toques en la curva 1 con toda la parrilla en la misma salida: [circuito, semilla, salidas y toques de prudente,
 *  normal y agresiva]. Cuenta cada coche que llega a la curva 1 (veinte salidas por carrera). */
export type ContactCase = [string, number, number, number, number, number, number, number];

export function measureContactCase(circuitId: string, seed: number): ContactCase {
  const out: number[] = [];
  for (const mode of MODES) {
    const sim = new RaceSimulation(circuitId);
    sim.setSeed(seed);
    sim.setFixedStep(STEP);
    sim.lightsRandomDelay = 1.2;
    sim.cars.forEach(c => { c.raceDayLuckFactor = 0; sim.setStartChoice(c.id, { mode, warm: 'punto' }); });
    sim.startRaceSequence();
    for (let i = 0; i < 20000 && sim.lightState !== 'grid-ready'; i++) sim.update(0.5);
    sim.confirmRaceStart();
    for (let i = 0; i < 4000 && sim.lightState !== 'racing'; i++) { sim.update(STEP); if (sim.lightState === 'lights-out') sim.lightState = 'racing'; }
    const racers = sim.cars.filter(c => c.launch);
    for (let i = 0; i < 2000 && racers.some(c => !c.launch!.turn1Done && c.status === 'running'); i++) sim.update(STEP);
    const starts = racers.filter(c => c.launch!.turn1Done);
    out.push(starts.length, starts.filter(c => c.launch!.contact).length);
  }
  return [circuitId, seed, ...out] as ContactCase;
}

/** Parte de salidas con toque, por salida, sumando todas las carreras. */
export function contactRates(cases: readonly ContactCase[]) {
  const rate = (i: number) => { const s = cases.reduce((a, c) => a + (c[i] as number), 0); return s ? Math.round(cases.reduce((a, c) => a + (c[i + 1] as number), 0) / s * 1000) / 1000 : 0; };
  return { prudente: rate(2), normal: rate(4), agresiva: rate(6) };
}
