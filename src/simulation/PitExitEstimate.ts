/**
 * [GP4, 12/12/2026] Dónde sales al hacer la primera parada del plan, estimado antes de la salida: cada coche con su ritmo
 * frente al de referencia y su salida parada (los de MD24, planCalibration), sus neumáticos según su plan (las curvas del
 * circuito, ES1) y la pérdida de cada parada (ES2). Los rivales, con la mejor estrategia del optimizador desde su puesto
 * de salida (como planea el estratega, ES11); tu compañero, con su plan. Al acabar tu vuelta de parada sales detrás de
 * los coches que van por delante en tiempo de carrera; «con tráfico» si otro queda a menos de 1,5 s. Es una estimación:
 * en carrera mandan los adelantamientos, los Safety Car y lo que hagan los demás.
 */
import type { TireCompound } from '../types/f1';
import { TYRE_CURVES } from '../data/tyreCurves';
import { pitLossSecFor } from '../data/pitLoss';
import { DRY_ORDER, optimizeStrategy, tyreLapSec, type DryCompound } from './StrategyOptimizer';
import type { CompoundCurve } from './TyreCurves';

export const PIT_EXIT = { TRAFFIC_SEC: 1.5 } as const;

export interface ExitCar {
  code: string;
  grid: number;
  /** Ritmo frente al coche de referencia (s por vuelta) y lo que pierde en la salida parada (s). */
  paceOffsetSec?: number;
  startLossSec?: number;
  compound: TireCompound;
  stops: { lap: number; compound: TireCompound }[];
}
export interface PitExit { lap: number; position: number; traffic: boolean; nearestGapSec: number | null }

const dry = (c: TireCompound): DryCompound => ((DRY_ORDER as string[]).includes(c) ? c as DryCompound : 'medium');

/** Tiempo de carrera de un coche al acabar la vuelta `lap`, con sus paradas hasta esa vuelta (todas con juego nuevo). */
function raceTimeAt(car: ExitCar, lap: number, curves: Record<DryCompound, CompoundCurve>, pitLossSec: number): number {
  let sum = car.startLossSec ?? 0, age = 0, compound = dry(car.compound), next = 0;
  const stops = [...car.stops].sort((a, b) => a.lap - b.lap);
  for (let l = 1; l <= lap; l++) {
    age++;
    const t = tyreLapSec(curves[compound], age);
    sum += (Number.isFinite(t) ? t : curves[compound].bestLapSec + 5) + (car.paceOffsetSec ?? 0);
    if (stops[next]?.lap === l) { sum += pitLossSec; compound = dry(stops[next].compound); age = 0; next++; }
  }
  return sum;
}

/** Puesto con el que sales de boxes en tu primera parada y si sales con tráfico. Null sin paradas o sin curvas. */
export function pitExitEstimate(input: { circuitId: string; totalLaps: number; own: ExitCar; rivals: ExitCar[]; pitLossSec?: number; curves?: Record<DryCompound, CompoundCurve> }): PitExit | null {
  const curves = input.curves ?? TYRE_CURVES[input.circuitId]?.compounds;
  const first = [...input.own.stops].sort((a, b) => a.lap - b.lap)[0];
  if (!curves || !first) return null;
  const loss = input.pitLossSec ?? pitLossSecFor(input.circuitId, 22);
  // Tu tiempo al salir de boxes: el de tu vuelta de parada, que ya lleva la pérdida de la parada.
  const exit = raceTimeAt(input.own, first.lap, curves, loss);
  const others = input.rivals.map(car => raceTimeAt(car, first.lap, curves, loss));
  const gaps = others.map(t => Math.abs(t - exit));
  const nearest = gaps.length ? Math.min(...gaps) : null;
  return { lap: first.lap, position: 1 + others.filter(t => t < exit).length, traffic: nearest !== null && nearest < PIT_EXIT.TRAFFIC_SEC, nearestGapSec: nearest };
}

/** El texto de la casilla: «P9 · con tráfico» o «P9 · aire limpio». */
export function pitExitText(exit: PitExit): string {
  return `P${exit.position} · ${exit.traffic ? 'con tráfico' : 'aire limpio'}`;
}

const rivalPlans = new Map<string, { compound: TireCompound; stops: { lap: number; compound: TireCompound }[] }>();

/** El plan que el estratega supone para un rival: la mejor estrategia del optimizador desde su puesto de salida. */
export function rivalPlanOf(circuitId: string, totalLaps: number, grid: number): { compound: TireCompound; stops: { lap: number; compound: TireCompound }[] } {
  const key = `${circuitId}|${totalLaps}|${grid}`;
  const known = rivalPlans.get(key);
  if (known) return known;
  const best = optimizeStrategy({ circuitId, totalLaps, gridPosition: grid }).best;
  const plan = best ? { compound: best.stints[0].compound as TireCompound, stops: best.stopLaps.map((lap, i) => ({ lap, compound: best.stints[i + 1].compound as TireCompound })) } : { compound: 'medium' as TireCompound, stops: [] };
  rivalPlans.set(key, plan);
  return plan;
}
