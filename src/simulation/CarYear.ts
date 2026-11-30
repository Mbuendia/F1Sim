// [MD14, 28/11/2026] El coche de cada año: además de la herencia, el desarrollo, el azar y el pelotazo de TL2, todos los
// coches ganan cada año un poco de agarre (los tiempos por vuelta bajan unas décimas) hasta un techo, y un cambio grande
// de reglamento (MD12) los frena y luego lo recuperan. De 2023 a 2026 no cambia nada: es lo ya calibrado.
import type { TeamForm } from '../data/seasons';

export const ERA = {
  /** Primer año en que los coches ganan agarre respecto a 2026. */
  FROM: 2027,
  /** Agarre que ganan todos los coches cada año (unas 2,5 décimas por vuelta). */
  STEP: 0.007,
  /** Techo del agarre ganado (en torno a 1,5 s por vuelta). */
  CAP: 0.04,
  /** Lo que frena un cambio grande de reglamento frente al año anterior (en torno a 1 s por vuelta). */
  DROP: 0.028,
  /** Segundos por vuelta que vale el agarre (medido en una vuelta de Barcelona de unos 76 s; ver el test MD14.5). */
  SEC_PER_GRIP: 36,
};

/** Agarre del año frente a 2026 y cuánto cambió frente al año anterior. */
export interface Era { grip: number; change: number }

const round5 = (v: number) => Math.round(v * 100000) / 100000;

/** El agarre del año siguiente: hasta 2026 nada; desde 2027, un paso más hasta el techo. */
export function nextEra(era: Era | undefined, nextYear: number): Era | undefined {
  if (nextYear < ERA.FROM) return undefined;
  const before = era?.grip ?? 0;
  const grip = round5(Math.min(ERA.CAP, before + ERA.STEP));
  return { grip, change: round5(grip - before) };
}

/** Con un cambio grande de reglamento, el año no suma y los coches se frenan. */
export function afterBigChange(era: Era | undefined): Era {
  const before = round5((era?.grip ?? 0) - (era?.change ?? 0));
  const grip = round5(before - ERA.DROP);
  return { grip, change: round5(grip - before) };
}

/** La fuerza del año con el agarre de la época (para la carrera); sin agarre, la misma. */
export function withEra(form: TeamForm, era: Era | undefined): TeamForm {
  if (!era?.grip) return form;
  return Object.fromEntries(Object.entries(form).map(([id, team]) => [id, { ...team,
    aerodynamics: round5(team.aerodynamics + era.grip), carPerformance: round5(team.carPerformance + era.grip) }]));
}

/** Décimas por vuelta que gana (negativo) o pierde el coche frente al año anterior. */
export function lapChangeTenths(era: Era | undefined): number {
  return era?.change ? Math.round(-era.change * ERA.SEC_PER_GRIP * 10) : 0;
}

/** La línea de la presentación de la temporada; vacía si los tiempos no cambian. */
export function eraLine(era: Era | undefined): string {
  const tenths = lapChangeTenths(era);
  if (!tenths) return era && era.grip >= ERA.CAP ? 'Los coches ya no ganan más: los tiempos por vuelta se quedan como el año pasado.' : '';
  const about = (value: number) => (value === 1 ? 'una décima' : value === 10 ? 'un segundo'
    : value > 10 ? `unos ${(value / 10).toFixed(1).replace('.', ',')} segundos` : `unas ${value} décimas`);
  return tenths < 0 ? `Coches ${about(-tenths)} más rápidos por vuelta que el año pasado.`
    : `El reglamento nuevo frena los coches: ${about(tenths)} más lentos por vuelta que el año pasado.`;
}

export function isEra(data: unknown): data is Era {
  const era = data as Partial<Era> | null;
  return Boolean(era) && typeof era === 'object' && Number.isFinite(era?.grip) && Number.isFinite(era?.change);
}
