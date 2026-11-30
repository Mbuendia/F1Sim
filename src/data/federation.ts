/**
 * [MD12, 28/11/2026] La federación de parodia del Desafío y su catálogo de cambios de reglamento. Cada cambio toca solo
 * lo que el motor ya lee del reglamento (MD11): la energía, el modo adelantamiento, Mónaco, la vuelta rápida y los
 * puntos; el «reglamento nuevo» acorta las diferencias entre los coches el año siguiente. Los cambios de la misma casilla
 * se sustituyen: el último aprobado manda. Solo nombres de parodia.
 */
import type { RuleKey } from '../rules/ruleSets';

/** Casilla del reglamento que toca cada cambio: dos cambios de la misma casilla no conviven. */
export type ChangeSlot = 'mguk' | 'energia' | 'adelantamiento' | 'monaco' | 'vueltaRapida' | 'puntos' | 'reglamento';

export interface RuleChange {
  id: string;
  slot: ChangeSlot;
  /** Lo que se vota, en pocas palabras: sale en la votación, en la presentación, en la crónica y en Rebufo. */
  title: string;
  /** La explicación de la federación. */
  text: string;
  /** Valores del motor que cambia (con la unidad del perfil de reglas). */
  rules?: Partial<Record<RuleKey, number>>;
  fastestLapPoint?: boolean;
  racePoints?: number[];
  /** El cambio grande: reglamento nuevo, se acortan las diferencias entre coches. */
  big?: boolean;
  /**
   * A quién conviene: `front` > 0 a los de delante y < 0 a los de atrás; `engine` > 0 a los de motor fuerte. De −1,5 a
   * 1,5; cada equipo vota según su puesto y su motor.
   */
  lean: { front?: number; engine?: number };
}

export const FEDERATION_PRESIDENT = { name: 'Don Fermín Banderín', role: 'presidente de la FAI' };

const POINTS_10 = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
const POINTS_12 = [25, 18, 15, 12, 10, 8, 6, 5, 4, 3, 2, 1];

export const RULE_CHANGES: RuleChange[] = [
  { id: 'mguk-400', slot: 'mguk', title: 'MGU-K de 400 kW', text: 'Más potencia eléctrica. Los motoristas aplauden; los contables, no tanto.', rules: { mgukMaxPowerKw: 400 }, lean: { engine: 1 } },
  { id: 'mguk-300', slot: 'mguk', title: 'MGU-K de 300 kW', text: 'Menos potencia eléctrica para que la batería llegue viva a la tercera vuelta.', rules: { mgukMaxPowerKw: 300 }, lean: { engine: -1 } },
  { id: 'mguk-350', slot: 'mguk', title: 'MGU-K de nuevo a 350 kW', text: 'Vuelta a la potencia eléctrica de 2026: ni para ti ni para mí.', rules: { mgukMaxPowerKw: 350 }, lean: {} },
  { id: 'energia-mas', slot: 'energia', title: '9,5 MJ de energía por vuelta', text: 'Se recupera y se despliega más energía en cada vuelta. Más ataque, menos ahorro.', rules: { esRecoverMaxMjPerLap: 9.5, esDeployMaxMjPerLap: 9.5 }, lean: { engine: 0.6 } },
  { id: 'energia-menos', slot: 'energia', title: '7,5 MJ de energía por vuelta', text: 'Menos energía por vuelta: gana quien mejor la administra.', rules: { esRecoverMaxMjPerLap: 7.5, esDeployMaxMjPerLap: 7.5 }, lean: { engine: -0.6 } },
  { id: 'energia-85', slot: 'energia', title: 'Energía de nuevo a 8,5 MJ', text: 'La energía por vuelta vuelve a la de 2026.', rules: { esRecoverMaxMjPerLap: 8.5, esDeployMaxMjPerLap: 8.5 }, lean: {} },
  { id: 'adelantamiento-08', slot: 'adelantamiento', title: 'Adelantamiento a menos de 0,8 s', text: 'Hay que acercarse más para usar el modo adelantamiento. Los de delante respiran.', rules: { drsGapSec: 0.8 }, lean: { front: 0.8 } },
  { id: 'adelantamiento-12', slot: 'adelantamiento', title: 'Adelantamiento a menos de 1,2 s', text: 'El modo adelantamiento se gana desde más lejos. Más espectáculo, dice la tele.', rules: { drsGapSec: 1.2 }, lean: { front: -0.8 } },
  { id: 'adelantamiento-10', slot: 'adelantamiento', title: 'Adelantamiento de nuevo a 1 s', text: 'El modo adelantamiento vuelve a ganarse a menos de 1 s.', rules: { drsGapSec: 1 }, lean: {} },
  { id: 'monaco-una', slot: 'monaco', title: 'Mónaco con una parada', text: 'Se acaban las dos paradas obligatorias de Mónaco. Procesión garantizada.', rules: { monacoSetsRequired: 0 }, lean: { front: 0.3 } },
  { id: 'monaco-dos', slot: 'monaco', title: 'Mónaco con dos paradas', text: 'Vuelven las dos paradas obligatorias en Mónaco: tres juegos por coche.', rules: { monacoSetsRequired: 3 }, lean: { front: -0.3 } },
  { id: 'vuelta-rapida-punto', slot: 'vueltaRapida', title: 'Punto por la vuelta rápida', text: 'Vuelve el punto para quien marque la vuelta rápida y acabe entre los diez primeros.', fastestLapPoint: true, lean: { front: 0.6 } },
  { id: 'vuelta-rapida-sin', slot: 'vueltaRapida', title: 'La vuelta rápida sin punto', text: 'La vuelta rápida deja de dar punto. Adiós a las paradas de última vuelta.', fastestLapPoint: false, lean: { front: -0.6 } },
  { id: 'puntos-12', slot: 'puntos', title: 'Puntos hasta el 12.º', text: 'Puntúan los doce primeros. Los de atrás ya pueden celebrar algo.', racePoints: POINTS_12, lean: { front: -1 } },
  { id: 'puntos-10', slot: 'puntos', title: 'Puntos solo hasta el 10.º', text: 'Vuelven los puntos de siempre: solo los diez primeros.', racePoints: POINTS_10, lean: { front: 1 } },
  { id: 'reglamento-nuevo', slot: 'reglamento', title: 'Reglamento nuevo', text: 'Coches nuevos desde cero el año que viene. Las diferencias entre equipos se acortan y el orden puede cambiar.', big: true, lean: { front: -1.5 } },
];

export function ruleChangeById(id: string): RuleChange | undefined {
  return RULE_CHANGES.find(change => change.id === id);
}
