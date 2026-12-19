// [T4.10] Junta directiva: fija un objetivo de temporada (un puesto en constructores acorde con el coche) y mide al
// director con una confianza de 0 a 100, que se mueve tras cada Gran Premio según el resultado frente a lo esperado.
// Al cerrar la temporada hay prima o recorte. Con la confianza a cero al cierre, el jugador es destituido y pasa al
// equipo siguiente de menor nivel (decisión del usuario: la partida no termina); si ya dirige el de menos nivel, la
// junta le da otra temporada. Solo se lleva la junta del equipo del jugador. Las cifras son diseño del juego.
// [GP1] Además, en cada Gran Premio la junta fija un objetivo (gpObjective), que se enseña antes del fin de semana y
// mueve la confianza al liquidar la carrera.
import { TEAMS } from '../data/teams';

export const BOARD = {
  START: 60,
  /** El resultado de una carrera no mueve la confianza más que esto, hacia arriba o hacia abajo (sin contar el objetivo del Gran Premio, GP1). */
  MAX_STEP: 4,
  SKIP_PENALTY: 2,
  /** Cada ronda con el equipo en el límite de deuda. */
  DEBT_PENALTY: 3,
  /** Al cierre: lo que sube con el objetivo cumplido, o baja por cada puesto de diferencia. */
  CLOSE_STEP: 10,
  /** Prima por cumplir el objetivo y recorte por cada puesto de diferencia (miles). */
  BONUS: 3000,
  CUT_PER_PLACE: 1000,
  /** Por debajo de esto el puesto está en riesgo y se avisa. */
  WARNING: 25,
  /** Confianza con la que sigue quien no tiene un equipo de menor nivel al que ir. */
  LAST_CHANCE: 30,
  HISTORY_MAX: 30,
};

export interface BoardMove { round: number; delta: number; reason: string }
/** Balance de una temporada cerrada. */
export interface BoardOutcome {
  season: number; objective: number; position: number; met: boolean;
  /** Prima (positiva) o recorte (negativo) que repartió la junta, en miles. */
  money: number;
  dismissed: boolean; fromTeamId?: string; toTeamId?: string;
  /** No había equipo de menor nivel: la junta da otra temporada. */
  lastChance?: boolean;
}
export interface BoardState {
  objective: number; confidence: number; history: BoardMove[]; lastOutcome?: BoardOutcome;
  /** [MD2] En el Desafío no hay paso a otro equipo: con la confianza a cero la temporada cuenta como fallada. */
  noTransfer?: boolean;
}

/** Equipos del coche más rápido al más lento. */
const levelOrder = (): string[] => Object.values(TEAMS).sort((a, b) => b.carPerformance - a.carPerformance).map(team => team.id);

/** Objetivo de un equipo: el puesto en constructores que corresponde al nivel de su coche. */
export function seasonObjective(teamId: string): number {
  const index = levelOrder().indexOf(teamId);
  return index >= 0 ? index + 1 : 10;
}

export function startBoard(teamId: string): BoardState {
  return { objective: seasonObjective(teamId), confidence: BOARD.START, history: [] };
}

/** Puesto en carrera que la junta espera del mejor coche de un equipo con ese objetivo. */
export function expectedBest(objective: number): number {
  return objective * 2 - 1;
}

/**
 * [GP1] Objetivo de cada Gran Premio: lo que la junta pide según el nivel del equipo (el puesto de su objetivo de
 * temporada) y, una de cada tres rondas más o menos, acabar por delante del rival directo (el equipo de nivel más
 * parecido). Sale siempre el mismo para la misma ronda, así que no se guarda. Cifras de diseño del juego (maqueta GP1).
 */
export const GP_OBJECTIVE = { MET: 4, MISSED: -2, RIVAL_EVERY: 3, POINTS_PLACES: 10, PODIUM: 3 };
export type GpObjectiveKind = 'podio' | 'puntuar-dos' | 'puntuar-uno' | 'terminar-dos' | 'rival';
export interface GpObjective { kind: GpObjectiveKind; text: string; rivalId?: string }

/** Objetivo de la junta según el puesto de temporada que espera: hasta ese puesto, este objetivo. */
const LEVEL_OBJECTIVE: [number, GpObjectiveKind, string][] = [
  [2, 'podio', 'Subir al podio con un coche'], [5, 'puntuar-dos', 'Puntuar con los dos coches'], [8, 'puntuar-uno', 'Puntuar con un coche'],
  [Infinity, 'terminar-dos', 'Terminar con los dos coches'],
];

/** Número estable de un texto (FNV-1a): el mismo objetivo para la misma ronda, sin azar guardado. */
function stableHash(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 16777619); }
  return hash >>> 0;
}

export function gpObjective(input: { teamId: string; objective: number; round: number; year: number }): GpObjective {
  const order = levelOrder(), index = order.indexOf(input.teamId);
  const rivalId = index > 0 ? order[index - 1] : order[1];
  if (rivalId && TEAMS[rivalId] && stableHash(`${input.teamId}:${input.year}:${input.round}`) % GP_OBJECTIVE.RIVAL_EVERY === 0) {
    return { kind: 'rival', text: `Acabar por delante de ${TEAMS[rivalId].shortName}`, rivalId };
  }
  const [, kind, text] = LEVEL_OBJECTIVE.find(([upTo]) => input.objective <= upTo) ?? LEVEL_OBJECTIVE[LEVEL_OBJECTIVE.length - 1];
  return { kind, text };
}

/** ¿Se cumplió el objetivo con el resultado? Cuentan los dos coches del equipo; un coche no clasificado no puntúa. */
export function gpObjectiveMet(objective: Pick<GpObjective, 'kind' | 'rivalId'>, teamId: string, rows: { teamId: string; position: number | null }[]): boolean {
  const places = (team: string) => rows.filter(row => row.teamId === team).map(row => row.position);
  const own = places(teamId), classified = own.filter((place): place is number => place !== null);
  const best = classified.length ? Math.min(...classified) : Infinity;
  const allClassified = own.length >= 2 && classified.length === own.length;
  switch (objective.kind) {
    case 'podio': return best <= GP_OBJECTIVE.PODIUM;
    case 'puntuar-dos': return allClassified && classified.every(place => place <= GP_OBJECTIVE.POINTS_PLACES);
    case 'puntuar-uno': return best <= GP_OBJECTIVE.POINTS_PLACES;
    case 'terminar-dos': return allClassified;
    case 'rival': {
      const theirs = places(objective.rivalId ?? '').filter((place): place is number => place !== null);
      return best < (theirs.length ? Math.min(...theirs) : Infinity);
    }
  }
}

const clamp = (value: number) => Math.min(100, Math.max(0, value));

function moved(board: BoardState, round: number, delta: number, reason: string): BoardState {
  if (delta === 0) return board;
  return { ...board, confidence: clamp(board.confidence + delta), history: [...board.history, { round, delta, reason }].slice(-BOARD.HISTORY_MAX) };
}

/**
 * Movimiento de la confianza tras una ronda. Gran Premio: el mejor coche del equipo frente al puesto esperado. Ronda
 * saltada: baja. Sprint: nada. Y, en Gran Premio o ronda saltada, baja más si el equipo está en el límite de deuda.
 * [GP1] En un Gran Premio con resultado, el objetivo que fijó la junta (`objective`) sube o baja aparte, con su motivo.
 */
export function settleBoard(board: BoardState, round: { round: number; format: 'gp' | 'sprint' | 'saltada'; teamId: string;
  rows?: { teamId: string; position: number | null }[]; atDebtLimit: boolean; objective?: GpObjective }): BoardState {
  if (round.format === 'sprint') return board;
  let next = board;
  if (round.format === 'saltada') next = moved(next, round.round, -BOARD.SKIP_PENALTY, 'Ronda saltada: el equipo no ha corrido');
  else if (round.rows) {
    const places = round.rows.filter(row => row.teamId === round.teamId && row.position !== null).map(row => row.position as number);
    const expected = expectedBest(board.objective);
    if (!places.length) next = moved(next, round.round, -BOARD.MAX_STEP, 'Muy por debajo de lo esperado: ningún coche clasificado');
    else {
      const best = Math.min(...places);
      const delta = Math.min(BOARD.MAX_STEP, Math.max(-BOARD.MAX_STEP, Math.round((expected - best) / 2)));
      next = moved(next, round.round, delta, delta > 0 ? `Por encima de lo esperado: P${best} (se esperaba P${expected})` : `Por debajo de lo esperado: P${best} (se esperaba P${expected})`);
    }
    if (round.objective) {
      const met = gpObjectiveMet(round.objective, round.teamId, round.rows);
      next = moved(next, round.round, met ? GP_OBJECTIVE.MET : GP_OBJECTIVE.MISSED, `Objetivo del Gran Premio ${met ? 'cumplido' : 'fallado'}: ${round.objective.text}`);
    }
  }
  if (round.atDebtLimit) next = moved(next, round.round, -BOARD.DEBT_PENALTY, 'El equipo está en el límite de deuda');
  return next;
}

/**
 * Balance al cerrar la temporada con el puesto final en constructores. Devuelve la junta de la temporada siguiente, el
 * dinero que reparte (prima o recorte) y, si hay destitución, el equipo al que pasa el jugador.
 */
export function closeBoard(board: BoardState, teamId: string, position: number, season: number): { board: BoardState; money: number; teamId: string } {
  const met = position <= board.objective, gap = Math.max(0, position - board.objective);
  const base = { season, objective: board.objective, position, met };
  const keep = board.noTransfer ? { noTransfer: true } : {};
  if (board.confidence <= 0) {
    const order = levelOrder(), lower = board.noTransfer ? undefined : order[order.indexOf(teamId) + 1];
    if (lower) {
      return { teamId: lower, money: 0, board: { ...startBoard(lower), lastOutcome: { ...base, money: 0, dismissed: true, fromTeamId: teamId, toTeamId: lower } } };
    }
    return { teamId, money: 0, board: { objective: board.objective, confidence: BOARD.LAST_CHANCE, history: [], lastOutcome: { ...base, money: 0, dismissed: false, lastChance: true }, ...keep } };
  }
  const money = met ? BOARD.BONUS : -BOARD.CUT_PER_PLACE * gap;
  return {
    teamId, money,
    board: {
      objective: Math.min(10, Math.max(1, Math.round((board.objective + position) / 2))),
      confidence: clamp(board.confidence + (met ? BOARD.CLOSE_STEP : -BOARD.CLOSE_STEP * gap)), history: [],
      lastOutcome: { ...base, money, dismissed: false }, ...keep,
    },
  };
}

/** Comprueba una junta ya convertida a objeto. */
export function isBoard(data: unknown): data is BoardState {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  const board = data as Record<string, unknown>;
  return Number.isInteger(board.objective) && (board.objective as number) >= 1 && (board.objective as number) <= 10
    && typeof board.confidence === 'number' && board.confidence >= 0 && board.confidence <= 100 && Array.isArray(board.history);
}
