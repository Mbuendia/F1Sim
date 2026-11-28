/**
 * [MD3, 27/11/2026] Simulación rápida de una carrera del Desafío, sin el motor de carrera: en milisegundos. Cada coche
 * tiene un ritmo que sale del coche de ese año (y de sus mejoras instaladas), del piloto (ritmo, y en lluvia su
 * atributo de lluvia) y del azar de la semilla; los abandonos salen de la fiabilidad del coche y de la consistencia del
 * piloto. De vez en cuando la carrera se desordena (más con lluvia). El resultado tiene la misma forma que el de una
 * carrera corrida y se liquida por el mismo camino. Las cifras son diseño del juego.
 */
import type { Driver } from '../types/f1';
import type { TeamYear } from '../data/seasons';
import type { DriverAttributes } from './DriverDevelopment';
import { mulberry32 } from './Random';
import { classify, constructorStandings, pointsTable } from './RaceResult';
import type { RaceResult, ResultEntry } from './RaceResult';

export const QUICK_SIM = {
  /** Peso del coche (normalizado de 0 a 1 en la parrilla) y del piloto (ritmo de 70 a 100, normalizado). */
  CAR: 1,
  DRIVER: 0.55,
  /** [MD4] Lo que da el ánimo del piloto entre 0 y 100 (70 es neutro), en puntos de ritmo por cada 30 de ánimo. */
  MORALE: 0.12,
  /** Lo que da cada mejora instalada. */
  UPGRADE: 0.03,
  /** Azar de la carrera en seco y en mojado, y cuánto más cuando se desordena. */
  NOISE_DRY: 0.24,
  NOISE_WET: 0.4,
  CHAOS_CHANCE_DRY: 0.12,
  CHAOS_CHANCE_WET: 0.35,
  CHAOS_FACTOR: 1.9,
  /** Probabilidad de abandono: base, por fiabilidad que falta, por consistencia que falta; más en mojado, menos en sprint. */
  DNF_BASE: 0.015,
  DNF_RELIABILITY: 2.2,
  DNF_CONSISTENCY: 0.08,
  DNF_WET: 1.6,
  DNF_SPRINT: 0.4,
  /** Segundos por vuelta que vale un punto de ritmo (para separar los tiempos). */
  GAP_PER_POINT: 0.9,
  /** Velocidad media de referencia en carrera (m/s). */
  AVERAGE_SPEED: 58,
};

export interface QuickCar { driver: Driver; attributes: DriverAttributes; team: TeamYear; upgrades: number; /** [MD4] Ánimo (sin él, neutro). */ morale?: number }

export interface QuickRaceInput {
  cars: QuickCar[];
  seed: number;
  format: 'gp' | 'sprint';
  totalLaps: number;
  lapLengthMeters: number;
  rain: boolean;
  teamName: (teamId: string) => string;
  /** [MD5] Ritmo extra (o menos) de un equipo con lluvia, por sus ventajas. */
  wetBonus?: Record<string, number>;
  /** [MD11] Puntos del reglamento del año (sin ellos, los de 2025). */
  points?: { race: number[]; sprint: number[] };
}

/** Corre la carrera en un instante: resultado final con la clasificación, los puntos y la vuelta rápida. */
export function quickRace(input: QuickRaceInput): RaceResult {
  const rng = mulberry32(input.seed >>> 0);
  const gauss = () => { const u = Math.max(1e-9, rng()), v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const W = QUICK_SIM;
  const perf = input.cars.map(car => car.team.carPerformance);
  const lo = Math.min(...perf), hi = Math.max(...perf), span = Math.max(1e-6, hi - lo);
  const chaos = rng() < (input.rain ? W.CHAOS_CHANCE_WET : W.CHAOS_CHANCE_DRY);
  const sigma = (input.rain ? W.NOISE_WET : W.NOISE_DRY) * (chaos ? W.CHAOS_FACTOR : 1);
  const lapTime = input.lapLengthMeters / W.AVERAGE_SPEED;
  const entries: ResultEntry[] = input.cars.map((car, carId) => {
    const skill = input.rain ? car.attributes.ritmo * 0.5 + car.attributes.lluvia * 0.5 : car.attributes.ritmo;
    const pace = W.CAR * (car.team.carPerformance - lo) / span + W.DRIVER * Math.max(0, Math.min(1, (skill - 70) / 30)) + W.UPGRADE * car.upgrades + W.MORALE * ((car.morale ?? 70) - 70) / 30 + (input.rain ? input.wetBonus?.[car.driver.teamId] ?? 0 : 0) + sigma * gauss();
    let dnf = W.DNF_BASE + W.DNF_RELIABILITY * Math.max(0, 1 - car.team.reliability) + W.DNF_CONSISTENCY * Math.max(0, 1 - car.attributes.consistencia / 100);
    if (input.rain) dnf *= W.DNF_WET;
    if (input.format === 'sprint') dnf *= W.DNF_SPRINT;
    const retired = rng() < dnf;
    const laps = retired ? Math.floor(rng() * input.totalLaps * 0.95) : input.totalLaps;
    return {
      carId, driverCode: car.driver.code, driverName: `${car.driver.firstName} ${car.driver.lastName}`, teamId: car.driver.teamId, teamName: input.teamName(car.driver.teamId),
      laps, timeSec: retired ? Infinity : input.totalLaps * (lapTime - pace * W.GAP_PER_POINT), penaltySec: 0, retired, dsq: false, progress: laps,
    };
  });
  const ctx = { totalLaps: input.totalLaps, suspended: false, greenLaps: input.totalLaps, format: input.format, points: input.points };
  const rows = classify(entries, ctx);
  // Vuelta rápida: uno de los cinco primeros que acaban.
  const finishers = rows.filter(row => row.status === 'clasificado' && !row.retired).slice(0, 5);
  const fast = finishers.length ? finishers[Math.floor(rng() * finishers.length)] : null;
  return {
    status: 'final', endReason: 'distancia', rows, pointsTable: pointsTable({ ...ctx, leaderLaps: input.totalLaps }),
    fastestLap: fast ? { driverName: fast.driverName, timeSec: Math.round((lapTime - 1.2) * 1000) / 1000, lap: Math.max(1, Math.floor(input.totalLaps * (0.6 + rng() * 0.35))) } : null,
    constructors: constructorStandings(rows), differences: [],
  };
}

/** Los coches de la parrilla para simular: cada piloto con sus atributos, el coche de su equipo ese año y sus mejoras. */
export function quickCars(drivers: Driver[], attributesOf: (driver: Driver) => DriverAttributes, form: Record<string, TeamYear>,
  installed: (teamId: string) => number, moraleOf?: (driver: Driver) => number | undefined): QuickCar[] {
  return drivers.filter(driver => form[driver.teamId]).map(driver => {
    const morale = moraleOf?.(driver);
    return { driver, attributes: attributesOf(driver), team: form[driver.teamId], upgrades: installed(driver.teamId), ...(morale === undefined ? {} : { morale }) };
  });
}
