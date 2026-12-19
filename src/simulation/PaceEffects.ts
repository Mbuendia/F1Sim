/**
 * [GP4, 12/12/2026] Lo que gana o pierde cada ritmo de salida, medido con el propio motor: el coche solo en pista con un
 * medio nuevo, unas vueltas en cada ritmo (atacar, normal y cuidar). De cada una se apunta el tiempo medio por vuelta y
 * lo que gasta el neumático por vuelta; atacar y cuidar se comparan con el ritmo normal: segundos por vuelta y vueltas de
 * vida del medio (su vida medida en el circuito, ES1, por lo que gasta el normal frente a lo que gasta ese ritmo). Se
 * mide al construir el juego (scripts/build-pace-effects.mjs → src/data/paceEffects.json); un test vuelve a medir un
 * circuito para avisar si el motor cambia. El plan lo dice en el selector del ritmo; su tiempo va al ritmo normal.
 */
import data from '../data/paceEffects.json';
import { TYRE_CURVES } from '../data/tyreCurves';
import { RaceSimulation } from './RaceSimulation';
import { TireModel } from './TireModel';
import type { CarState } from '../types/f1';

export type PlanPaceMode = 'push' | 'balanced' | 'save';
/** Segundos por vuelta y vueltas de vida frente al ritmo normal; `tyreC`, temperatura media del medio en las vueltas medidas. */
export interface PaceEffect { secPerLap: number; lifeLaps: number; tyreC?: number }
export type CircuitPaceEffects = Record<'push' | 'save', PaceEffect>;

/**
 * Cómo se mide: vueltas que cuentan para el desgaste (tras la primera) y, para el ritmo, PACE_LAPS vueltas desde la
 * PACE_FROM. [GP4, 17/12/2026] El ritmo se toma con la batería ya estable: los dos coches salen con ella llena, el que
 * ataca la vacía en la 1.ª vuelta y el normal en la 2.ª y la 3.ª, así que en esas vueltas el normal aún despliega más y
 * la comparación no dice lo que gana el ritmo (en Interlagos salía +0,01 s; estable, −0,18 s). Antes de la caída del
 * neumático: con atacar, el medio dura 13 vueltas como poco (Spa). Paso del motor, semilla y puesto del coche.
 */
export const PACE_MEASURE = { LAPS: 10, PACE_FROM: 5, PACE_LAPS: 3, STEP: 0.05, SEED: 11, SLOT: 10 } as const;

export const PACE_EFFECTS = (data as { circuits: Record<string, CircuitPaceEffects> }).circuits;

interface PaceRun { lapSec: number; healthPerLap: number; tyreC: number }

/**
 * [GP4, 17/12/2026] Por encima de esta temperatura el medio pierde agarre (TireModel.TEMP_WINDOW). En un asfalto muy
 * caliente, atacar lo lleva por encima y puede ir más lento que el ritmo normal (Hungaroring): el texto lo dice. El
 * usuario aceptó lo que mide el motor («Acepta el motor»).
 */
export const PACE_HOT_C = TireModel.TEMP_WINDOW.medium.max;

/** Si atacar hace ir más lento porque el neumático se pasa de temperatura. */
export const pushOverheats = (e: PaceEffect | null | undefined): boolean => Boolean(e && e.secPerLap >= 0 && (e.tyreC ?? 0) > PACE_HOT_C);

/** Corre el coche solo con un medio nuevo en un ritmo: su vuelta media en las vueltas PACE_FROM a PACE_FROM + PACE_LAPS − 1 y lo que gasta por vuelta en las 2 a LAPS + 1. */
function runPace(circuitId: string, mode: PlanPaceMode): PaceRun | null {
  const { STEP, SEED, SLOT, LAPS, PACE_FROM, PACE_LAPS } = PACE_MEASURE;
  const sim = new RaceSimulation(circuitId);
  sim.setSeed(SEED);
  sim.setFixedStep(STEP);
  sim.lightsRandomDelay = 1.2;
  sim.cars.forEach(c => { c.raceDayLuckFactor = 0; });
  sim.startRaceSequence();
  for (let i = 0; i < 40000 && sim.lightState !== 'grid-ready'; i++) sim.update(STEP);
  if (sim.lightState !== 'grid-ready') return null;
  const car: CarState | undefined = [...sim.cars].sort((a, b) => a.currentPosition - b.currentPosition)[SLOT - 1];
  if (!car) return null;
  car.tires = TireModel.createFreshTire('medium');
  const hold = () => {
    car.pitStop.playerControlled = true;
    car.pitStop.plannedStops = [];
    car.pitStop.scheduledLap = 0;
    car.wallDelegated = false;
    car.paceMode = mode;
    car.paceByPlayer = true;
  };
  hold();
  sim.cars = [car];
  sim.confirmRaceStart();
  let startHealth: number | null = null;
  let tempSum = 0, tempN = 0;
  const limit = (LAPS + 3) * 400 / STEP;
  for (let i = 0; i < limit; i++) {
    sim.update(STEP);
    // Tras apagarse el semáforo el juego pasa a «carrera» con reloj real (armLightsOut, 600 ms); aquí, al momento.
    if ((sim.lightState as string) === 'lights-out') sim.lightState = 'racing';
    hold();
    if (startHealth === null && car.currentLap >= 2) startHealth = car.tires.health;
    if (car.currentLap >= PACE_FROM && car.currentLap < PACE_FROM + PACE_LAPS) { tempSum += car.tires.tempCelsius; tempN++; }
    if (car.currentLap > LAPS + 1) break;
    if (car.status !== 'running') return null;
  }
  if (car.currentLap <= LAPS + 1 || startHealth === null) return null;
  const laps = (car.lapHistory ?? []).slice(1, LAPS + 1);
  if (laps.length < LAPS) return null;
  const early = laps.slice(PACE_FROM - 2, PACE_FROM - 2 + PACE_LAPS);
  return { lapSec: early.reduce((a, l) => a + l.lapTime, 0) / early.length, healthPerLap: (startHealth - car.tires.health) / LAPS, tyreC: tempN ? tempSum / tempN : 0 };
}

/** Atacar y cuidar frente al ritmo normal en un circuito: segundos por vuelta y vueltas de vida del medio. */
export function measurePaceEffects(circuitId: string): CircuitPaceEffects {
  const life = TYRE_CURVES[circuitId]?.compounds.medium.cliffLap ?? 25;
  const base = runPace(circuitId, 'balanced');
  const out = {} as CircuitPaceEffects;
  for (const mode of ['push', 'save'] as const) {
    const run = runPace(circuitId, mode);
    if (!base || !run || run.healthPerLap <= 0) { out[mode] = { secPerLap: 0, lifeLaps: 0 }; continue; }
    out[mode] = {
      secPerLap: Math.round((run.lapSec - base.lapSec) * 100) / 100,
      lifeLaps: Math.round((life * base.healthPerLap / run.healthPerLap - life) * 10) / 10,
      tyreC: Math.round(run.tyreC),
    };
  }
  return out;
}

/** Lo que gana o pierde un ritmo en un circuito (sin medida, nada). */
export function paceEffect(circuitId: string | undefined, pace: PlanPaceMode): PaceEffect | null {
  if (pace === 'balanced' || !circuitId) return null;
  return PACE_EFFECTS[circuitId]?.[pace] ?? null;
}

const fmt = (v: number) => v.toFixed(1).replace('.', ',');
const lapsText = (n: number) => `${n} ${n === 1 ? 'vuelta' : 'vueltas'}`;

/** El texto del selector del ritmo: lo que gana o pierde por vuelta y en vida del neumático. */
export function paceEffectText(circuitId: string | undefined, pace: PlanPaceMode): string {
  if (pace === 'balanced') return 'El ritmo de referencia del plan.';
  const e = paceEffect(circuitId, pace);
  if (!e) return pace === 'push' ? 'Más rápido por vuelta, pero el neumático dura menos.' : 'Más lento por vuelta, pero el neumático dura más.';
  const life = Math.round(Math.abs(e.lifeLaps));
  const lead = Math.abs(e.secPerLap) < 0.05 ? 'Casi el mismo tiempo por vuelta' : `${fmt(Math.abs(e.secPerLap))} s más ${e.secPerLap < 0 ? 'rápido' : 'lento'} por vuelta`;
  const more = e.lifeLaps < 0 ? 'menos' : 'más';
  // [GP4, 17/12/2026] Si atacar va más lento porque el neumático se pasa de temperatura, se dice la causa.
  if (pace === 'push' && pushOverheats(e)) return `${lead}: aquí el neumático se pasa de temperatura y dura unas ${lapsText(life)} ${more}.`;
  return `${lead}; el neumático dura unas ${lapsText(life)} ${more}.`;
}
