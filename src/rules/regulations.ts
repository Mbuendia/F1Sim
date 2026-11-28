// [MD11, 28/11/2026] El reglamento como datos: uno de parodia de la FAI por año que el motor lee de verdad (alcance
// aprobado, «Opción A»). Reúne el perfil de reglas del motor (src/rules/ruleSets.ts, con unidad y fuente en cada valor)
// y lo que no es un número: los puntos, el punto de la vuelta rápida, la clasificación y el nombre del adelantamiento.
// Antes de 2023 se usa el de 2023 y de 2027 en adelante el de 2026, hasta que lleguen las votaciones de MD12.
import { POINTS_2025, SPRINT_POINTS } from '../simulation/RaceResult';
import { QUALIFYING } from '../simulation/Qualifying';
import { DEFAULT_RULE_SET_ID } from './ruleSets';

export interface Regulation {
  year: number;
  /** Perfil de reglas del motor de ese año (`RULE_SETS`). */
  ruleSetId: string;
  /** Nombre visible: «FAI 2026». */
  label: string;
  /** Puntos de la carrera y del sprint con bandera a cuadros. */
  points: { race: number[]; sprint: number[] };
  /** La vuelta rápida da un punto a quien acaba entre los diez primeros (nunca en el sprint). */
  fastestLapPoint: boolean;
  /** Coches en cada parte de la clasificación. */
  qualifying: { q1: number; q2: number; q3: number };
  /** Cómo se llama la ayuda para adelantar: el DRS o, desde 2026, el modo adelantamiento. */
  overtakeName: 'DRS' | 'Adelantamiento';
  /** Lo que cambia respecto al año anterior, para la presentación de la temporada. */
  changes: string[];
}

// La clasificación del motor (diez equipos): Q1 con todos, pasan 15 a Q2 y 10 a Q3.
const QUALI = { q1: 20, q2: QUALIFYING.ADVANCE.Q1, q3: QUALIFYING.ADVANCE.Q2 };
const base = (year: number): Omit<Regulation, 'changes' | 'fastestLapPoint' | 'overtakeName'> => ({
  year, ruleSetId: `temporada-${year}`, label: `FAI ${year}`,
  points: { race: POINTS_2025, sprint: SPRINT_POINTS }, qualifying: QUALI,
});

export const REGULATIONS: Record<number, Regulation> = {
  2023: { ...base(2023), fastestLapPoint: true, overtakeName: 'DRS', changes: ['La vuelta rápida da un punto si acabas entre los diez primeros', 'En Mónaco basta con una parada'] },
  2024: { ...base(2024), fastestLapPoint: true, overtakeName: 'DRS', changes: ['El reglamento no cambia: la vuelta rápida sigue dando un punto'] },
  2025: { ...base(2025), fastestLapPoint: false, overtakeName: 'DRS', changes: ['La vuelta rápida ya no da punto', 'En Mónaco, dos paradas obligatorias'] },
  2026: {
    ...base(2026), fastestLapPoint: false, overtakeName: 'Adelantamiento',
    changes: ['Coche nuevo: más pequeño y con aerodinámica activa', 'Sin DRS: modo adelantamiento a menos de 1 s', 'Más energía eléctrica y sin MGU-H'],
  },
};
const YEARS = Object.keys(REGULATIONS).map(Number).sort((a, b) => a - b);

/** El reglamento de un año (antes de 2023, el de 2023; de 2027 en adelante, el de 2026). */
export function regulationFor(year: number): Regulation {
  const y = Math.min(YEARS[YEARS.length - 1], Math.max(YEARS[0], Math.floor(year)));
  return REGULATIONS[y];
}

/** El reglamento de un perfil de reglas; el perfil de siempre (carrera libre) usa el de 2025. */
export function regulationByRuleSet(ruleSetId: string): Regulation {
  return YEARS.map(y => REGULATIONS[y]).find(r => r.ruleSetId === ruleSetId) ?? REGULATIONS[2025];
}

// La interfaz de la carrera lee el reglamento de la que está en marcha (lo fija la aplicación al empezarla).
let active: Regulation = regulationByRuleSet(DEFAULT_RULE_SET_ID);
export function setActiveRegulation(regulation: Regulation): void { active = regulation; }
export function activeRegulation(): Regulation { return active; }
