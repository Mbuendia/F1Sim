/**
 * [MD24, 30/11/2026] Tu plan, con tu coche y con tráfico. El optimizador (ES3) calcula con las curvas medidas con un coche
 * de referencia y sin tráfico; ES12 midió en el motor lo que eso no cuenta. Aquí, sin correr ninguna carrera:
 *   · el ritmo de tu coche frente al de referencia (s por vuelta): base del circuito más la vuelta de referencia por una
 *     suma de tres cosas que mueven el ritmo en el motor: el agarre del chasis en ese circuito (mezcla de curvas lentas y
 *     rápidas), el piloto (talento, palmarés y regularidad, como en el motor) y la potencia del motor. Los coeficientes se
 *     ajustaron con carreras en solitario de cinco coches en cuatro circuitos (error de 0,2 s por vuelta como mucho);
 *   · la salida parada (s): la base del circuito más lo que suma cada puesto más atrás en la parrilla;
 *   · la vuelta de salida de boxes con el neumático frío (s por parada), del circuito;
 *   · el tráfico: según el tercio de la parrilla, el neumático dura lo mismo que en los planes de los rivales (ES11).
 * Las bases de cada circuito están en src/data/planCalibration.ts (scripts/build-plan-calibration.mjs).
 */
import { PLAN_CALIBRATION } from '../data/planCalibration';
import { TYRE_CURVES } from '../data/tyreCurves';
import { CHASSIS_BLEND, resolveTechnical } from '../data/teamProfiles';
import { RIVAL_PLAN, gridThird } from './RivalPlans';
import { fasterWear } from './BackupPlans';
import type { CompoundCurve } from './TyreCurves';
import type { DryCompound } from './StrategyOptimizer';

/** Coeficientes del ritmo: por la vuelta de referencia, −ln(agarre), −piloto y −potencia/650 kW. */
export const PACE_FIT = { grip: 1.1404, driver: 0.0616, power: 0.2746, powerRefKw: 650 };

export interface PlanCar {
  /** Agarre del chasis en curvas rápidas y lentas (CarTechnical) y potencia del motor térmico (kW). */
  fastCornerGrip: number; slowCornerGrip: number; iceKw: number;
  /** Del piloto, como en el motor. */
  talentRating: number; palmaresScore: number; consistency: number;
}

export interface PlanCalibration {
  paceOffsetSec: number; startLossSec: number; outLapSec: number;
  /** Lo que dura el neumático en el plan por el tráfico (1: como en las curvas). */
  trafficLife: number;
}

/** El piloto como lo pesa el motor (carStep: 0,55 talento + 0,25 palmarés + 0,20 regularidad). */
export const driverSkill = (car: Pick<PlanCar, 'talentRating' | 'palmaresScore' | 'consistency'>) => 0.55 * car.talentRating + 0.25 * car.palmaresScore + 0.2 * car.consistency;

/** Agarre medio del chasis en el circuito: la mezcla de curvas lentas y rápidas del trazado (`fastShare`, de la tabla). */
export function circuitGrip(car: Pick<PlanCar, 'fastCornerGrip' | 'slowCornerGrip'>, fastShare: number): number {
  return car.slowCornerGrip + (car.fastCornerGrip - car.slowCornerGrip) * fastShare;
}

/** Lo que el plan cuenta para tu coche en ese circuito y desde esa posición de salida (null si no hay tabla del circuito). */
export function planCalibration(circuitId: string, car: PlanCar, gridPosition: number, gridSize = 20): PlanCalibration | null {
  const base = PLAN_CALIBRATION[circuitId], lap = TYRE_CURVES[circuitId]?.compounds.medium.bestLapSec;
  if (!base || !lap) return null;
  const grip = circuitGrip(car, base.fastShare);
  const terms = -PACE_FIT.grip * Math.log(grip) - PACE_FIT.driver * driverSkill(car) - PACE_FIT.power * (car.iceKw / PACE_FIT.powerRefKw);
  if (!Number.isFinite(terms)) return null;
  const round = (v: number) => Math.round(v * 1000) / 1000;
  return {
    paceOffsetSec: round(base.paceBase + lap * terms),
    startLossSec: round(base.startBase + base.startPerPlace * (Math.max(1, gridPosition) - 1)),
    outLapSec: round(base.outLapSec),
    trafficLife: RIVAL_PLAN.TRAFFIC_LIFE[gridThird(gridPosition, gridSize)],
  };
}

/** Las curvas del circuito con el desgaste del tráfico (sin tráfico, las de siempre). */
export function trafficCurves(circuitId: string, trafficLife: number): Record<DryCompound, CompoundCurve> | undefined {
  const base = TYRE_CURVES[circuitId]?.compounds;
  return base && trafficLife < 1 ? fasterWear(base, trafficLife) : undefined;
}

/** Peso de las curvas rápidas en un punto (el mismo de chassisGripAt), para medir el de cada trazado. */
export const fastWeightAt = (speedLimitFactor: number) => {
  const w = CHASSIS_BLEND.slowWeight + (1 - CHASSIS_BLEND.slowWeight) * Math.min(1, Math.max(0, (speedLimitFactor - 0.2) / 0.6));
  return w;
};

/** Los datos de un coche de la carrera para el plan: su chasis y su motor en ese circuito y su piloto. */
export function planCarOf(car: { team: { id: string }; driver: { talentRating: number; palmaresScore: number; consistency: number }; technical?: { fastCornerGrip: number; slowCornerGrip: number; iceKw: number } | null }, circuitId: string): PlanCar {
  const tech = car.technical ?? resolveTechnical(car.team.id, circuitId);
  return { fastCornerGrip: tech.fastCornerGrip, slowCornerGrip: tech.slowCornerGrip, iceKw: tech.iceKw, talentRating: car.driver.talentRating, palmaresScore: car.driver.palmaresScore, consistency: car.driver.consistency };
}

const sec = (v: number) => v.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Lo que cuenta el plan, en una línea: «Con tu coche: +0,5 s por vuelta · salida +4,4 s · vuelta fría +1,2 s por parada · tráfico: el neumático dura un 10 % menos». */
export function calibrationText(cal: PlanCalibration): string {
  const pace = Math.abs(cal.paceOffsetSec) < 0.05 ? 'el ritmo del coche de referencia' : `${cal.paceOffsetSec > 0 ? '+' : '−'}${sec(Math.abs(cal.paceOffsetSec))} s por vuelta`;
  const traffic = cal.trafficLife < 1 ? `tráfico: el neumático dura un ${Math.round((1 - cal.trafficLife) * 100)} % menos` : 'sin tráfico que gaste más el neumático (sales delante)';
  return `Con tu coche: ${pace} · salida ${cal.startLossSec >= 0 ? '+' : '−'}${sec(Math.abs(cal.startLossSec))} s · vuelta fría ${cal.outLapSec >= 0 ? '+' : '−'}${sec(Math.abs(cal.outLapSec))} s por parada · ${traffic}.`;
}
