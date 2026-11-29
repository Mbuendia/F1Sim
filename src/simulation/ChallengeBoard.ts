/**
 * [MD2, 27/11/2026] La directiva del Desafío. Al empezar cada temporada fija tres objetivos según el coche de tu equipo
 * ese año: uno obligatorio de constructores y dos sacados de la semilla (gasto, puntuar en N carreras, acabar por
 * delante de un rival, mejoras instaladas), uno obligatorio y otro deseable. La temporada cuenta como fallada si se
 * falla un obligatorio o si la confianza de la junta (T4.10) acaba a cero; dos falladas seguidas son el despido y la
 * partida acaba con su puntuación. La carrera profesional no usa nada de esto.
 */
import { TEAMS } from '../data/teams';
import type { TeamForm } from '../data/seasons';
import { teamFormFor } from '../data/seasons';
import { constructorsChampionship } from './Championship';
import type { ChampionshipState } from './Championship';
import type { DevelopmentProgram } from './Development';
import { FINANCE, startBalance } from './Finance';
import type { FinanceState } from './Finance';
import { streamSeed } from './Random';

export type GoalKind = 'constructores' | 'gasto' | 'puntuar' | 'rival' | 'mejoras';
export interface SeasonGoal {
  kind: GoalKind;
  /** Puesto (constructores), miles (gasto), carreras (puntuar) o mejoras. En «rival», el puesto del rival en la parrilla. */
  target: number;
  rival?: string;
  required: boolean;
}
export type GoalStatus = 'en-camino' | 'en-riesgo' | 'cumplido' | 'fallado';
export interface GoalProgress { goal: SeasonGoal; status: GoalStatus; label: string; detail: string; value: string }

/** Lo que se mira para saber cómo va cada objetivo: el estado de la temporada en curso. */
export interface GoalEvidence {
  teamId: string;
  championship: ChampionshipState;
  finance: FinanceState;
  program: DevelopmentProgram;
  /** Grandes Premios del calendario y los ya disputados o saltados. */
  rounds: number;
  roundsDone: number;
}

/** Balance de una temporada cerrada del Desafío. */
export interface ChallengeSeasonRecord {
  year: number; teamId: string; position: number; points: number; wins: number; podiums: number;
  goals: { kind: GoalKind; required: boolean; met: boolean }[];
  /** La confianza de la junta acabó a cero. */
  noConfidence: boolean;
  failed: boolean;
}
export interface ChallengeOver { year: number; score: number; seasons: number; /** [MD9] Lo que esta partida desbloqueó para las siguientes. */ unlocked?: string[] }

export const CHALLENGE_BOARD = {
  /** Temporadas falladas seguidas que llevan al despido. */
  STRIKES: 2,
  /** Confianza mínima con la que empieza el año siguiente a uno fallado (en el Desafío no se cambia de equipo). */
  RESET_CONFIDENCE: 30,
  SCORE: { SEASON: 5000, POINT: 10, WIN: 1000, PODIUM: 250, GOAL: 1500 },
};

/** Equipos de ese año del coche más rápido al más lento. */
export function gridOrder(form: TeamForm): string[] {
  return Object.keys(TEAMS).sort((a, b) => (form[b]?.carPerformance ?? 0) - (form[a]?.carPerformance ?? 0) || a.localeCompare(b));
}

/** Puesto del coche del equipo en la parrilla de ese año (1 el más rápido). */
export function carRank(teamId: string, form: TeamForm): number {
  const index = gridOrder(form).indexOf(teamId);
  return index >= 0 ? index + 1 : 10;
}

const EXTRA_KINDS: GoalKind[] = ['gasto', 'puntuar', 'rival', 'mejoras'];
/** [MD15] Desde este puesto del coche en la parrilla (los 3 peores), solo es obligatorio el objetivo de constructores. */
export const BOTTOM_LENIENT = 8;

/** Objetivos de la temporada: el de constructores y dos más, según el coche de ese año y la semilla. */
export function seasonGoals(seedNumber: number, year: number, teamId: string, form: TeamForm = teamFormFor(year), rounds = 24): SeasonGoal[] {
  const rank = carRank(teamId, form), order = gridOrder(form);
  let x = streamSeed(seedNumber, `directiva-${year}-${teamId}`) || 1;
  const next = () => { x = (Math.imul(x, 1103515245) + 12345) >>> 0; return x / 4294967296; };
  const kinds = [...EXTRA_KINDS];
  const first = kinds.splice(Math.floor(next() * kinds.length), 1)[0];
  const second = kinds[Math.floor(next() * kinds.length)];
  const requiredFirst = next() < 0.5;
  const build = (kind: GoalKind, required: boolean): SeasonGoal => {
    if (kind === 'gasto') {
      // Los gastos fijos de la temporada y un margen del dinero con el que empieza el equipo.
      const cap = rounds * FINANCE.OPERATION_COST + Math.round(startBalance(teamId) * 0.6 / 1000) * 1000;
      return { kind, target: cap, required };
    }
    if (kind === 'puntuar') return { kind, target: Math.max(2, Math.round(rounds * (11 - rank) / 12)), required };
    if (kind === 'rival') {
      // El de un puesto por encima; el más rápido, el segundo.
      const rival = rank > 1 ? order[rank - 2] : order[1];
      return { kind, target: carRank(rival, form), rival, required };
    }
    return { kind, target: rank <= 5 ? 3 : 2, required };
  };
  // [MD15] Equilibrio oculto: con un coche de los 3 peores, la junta solo exige el puesto en constructores.
  const lenient = rank >= BOTTOM_LENIENT;
  return [{ kind: 'constructores', target: rank, required: true }, build(first, requiredFirst && !lenient), build(second, !requiredFirst && !lenient)];
}

const ordinal = (n: number) => `${n}.º`;
const millions = (thousands: number) => `${(thousands / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })} M`;

/** Puesto del equipo en constructores (10 si aún no ha corrido). */
export function constructorsPlace(championship: ChampionshipState, teamId: string): number {
  const index = constructorsChampionship(championship).findIndex(team => team.teamId === teamId);
  return index >= 0 ? index + 1 : 10;
}

const teamPointsOf = (championship: ChampionshipState, teamId: string) =>
  championship.races.reduce((sum, race) => sum + race.rows.filter(row => row.teamId === teamId).reduce((s, row) => s + row.points, 0), 0);

/** Lo gastado por el equipo esta temporada (miles); el saldo que llega del año anterior no es gasto. */
export function seasonSpend(finance: FinanceState, teamId: string): number {
  return (finance.accounts[teamId] ?? []).filter(entry => entry.season === finance.season && entry.amount < 0 && entry.kind !== 'arrastre' && entry.kind !== 'inicial').reduce((sum, entry) => sum - entry.amount, 0);
}

/** Grandes Premios en los que el equipo ha sumado puntos. */
export function scoringRaces(championship: ChampionshipState, teamId: string): number {
  return championship.races.filter(race => race.format === 'gp' && race.rows.some(row => row.teamId === teamId && row.points > 0)).length;
}

/** Texto de un objetivo: lo que pide y su detalle (obligatorio o deseable). */
export function goalText(goal: SeasonGoal): { label: string; detail: string } {
  const tag = goal.required ? 'Obligatorio' : 'Deseable';
  if (goal.kind === 'constructores') return { label: `Acabar ${ordinal(goal.target)} o mejor en constructores`, detail: `${tag} · tu coche es el ${ordinal(goal.target)} de la parrilla` };
  if (goal.kind === 'gasto') return { label: `No pasar de ${millions(goal.target)} de gasto`, detail: `${tag} · lo que paga el equipo en la temporada` };
  if (goal.kind === 'puntuar') return { label: `Puntuar en ${goal.target} carreras`, detail: `${tag} · con cualquier piloto` };
  if (goal.kind === 'rival') return { label: `Acabar por delante de ${TEAMS[goal.rival ?? '']?.name ?? goal.rival}`, detail: `${tag} · en constructores` };
  return { label: `Instalar ${goal.target} mejoras en el coche`, detail: `${tag} · del programa de desarrollo` };
}

/** Cómo va un objetivo. Con la temporada terminada, solo cumplido o fallado. */
export function goalProgress(goal: SeasonGoal, evidence: GoalEvidence): GoalProgress {
  const { teamId, championship, finance, program, rounds, roundsDone } = evidence;
  const done = roundsDone >= rounds, share = rounds ? Math.min(1, roundsDone / rounds) : 1;
  const end = (ok: boolean): GoalStatus => (ok ? 'cumplido' : 'fallado');
  const text = goalText(goal);
  if (goal.kind === 'constructores') {
    const place = constructorsPlace(championship, teamId);
    const status = done ? end(place <= goal.target) : place <= goal.target ? 'en-camino' : 'en-riesgo';
    return { goal, status, ...text, value: roundsDone ? `Vas ${ordinal(place)}` : 'Sin empezar' };
  }
  if (goal.kind === 'gasto') {
    const spent = seasonSpend(finance, teamId), projected = share > 0 ? spent / share : 0;
    const status = spent > goal.target ? 'fallado' : done ? 'cumplido' : projected > goal.target ? 'en-riesgo' : 'en-camino';
    return { goal, status, ...text, value: `Llevas ${millions(spent)}` };
  }
  if (goal.kind === 'puntuar') {
    const scored = scoringRaces(championship, teamId), left = Math.max(0, rounds - roundsDone);
    const status = scored >= goal.target ? 'cumplido' : scored + left < goal.target || done ? 'fallado' : scored >= goal.target * share ? 'en-camino' : 'en-riesgo';
    return { goal, status, ...text, value: `Llevas ${scored}` };
  }
  if (goal.kind === 'rival') {
    const rival = goal.rival ?? '', mine = teamPointsOf(championship, teamId), theirs = teamPointsOf(championship, rival);
    const ahead = constructorsPlace(championship, teamId) < constructorsPlace(championship, rival);
    const status = done ? end(ahead) : ahead ? 'en-camino' : 'en-riesgo';
    return { goal, status, ...text, value: `${mine} a ${theirs} puntos` };
  }
  const installed = program.teams[teamId]?.installed.length ?? 0;
  const status = installed >= goal.target ? 'cumplido' : done ? 'fallado' : installed >= Math.floor(goal.target * share) ? 'en-camino' : 'en-riesgo';
  return { goal, status, ...text, value: `Llevas ${installed}` };
}

/** Balance de la temporada que se cierra, con el estado final de esa temporada. */
export function judgeSeason(goals: SeasonGoal[], evidence: GoalEvidence, year: number, confidence: number): ChallengeSeasonRecord {
  const final = { ...evidence, roundsDone: evidence.rounds };
  const results = goals.map(goal => ({ kind: goal.kind, required: goal.required, met: goalProgress(goal, final).status === 'cumplido' }));
  const rows = evidence.championship.races.flatMap(race => race.rows.filter(row => row.teamId === evidence.teamId).map(row => ({ ...row, gp: race.format === 'gp' })));
  const noConfidence = confidence <= 0;
  return {
    year, teamId: evidence.teamId, position: constructorsPlace(evidence.championship, evidence.teamId),
    points: rows.reduce((sum, row) => sum + row.points, 0), wins: rows.filter(row => row.gp && row.position === 1).length,
    podiums: rows.filter(row => row.gp && row.position !== null && row.position <= 3).length,
    goals: results, noConfidence, failed: noConfidence || results.some(goal => goal.required && !goal.met),
  };
}

/** Temporadas falladas seguidas al final del historial. */
export function strikes(seasons: ChallengeSeasonRecord[]): number {
  let count = 0;
  for (let i = seasons.length - 1; i >= 0 && seasons[i].failed; i--) count++;
  return count;
}

export function isDismissed(seasons: ChallengeSeasonRecord[]): boolean {
  return strikes(seasons) >= CHALLENGE_BOARD.STRIKES;
}

/** Puntuación de la partida: temporadas, puntos, victorias, podios y objetivos cumplidos. */
export function challengeScore(seasons: ChallengeSeasonRecord[]): number {
  const S = CHALLENGE_BOARD.SCORE;
  return seasons.reduce((sum, s) => sum + S.SEASON + s.points * S.POINT + s.wins * S.WIN + s.podiums * S.PODIUM + s.goals.filter(g => g.met).length * S.GOAL, 0);
}

// ── Mejor partida ──

export const CHALLENGE_BEST_KEY = 'f1_challenge_best';
export interface ChallengeBest { score: number; seasons: number; seed: string; teamId: string; from: number; to: number }

export function readBest(storage: { getItem(key: string): string | null }): ChallengeBest | null {
  try {
    const data = JSON.parse(storage.getItem(CHALLENGE_BEST_KEY) ?? 'null');
    return data && Number.isFinite(data.score) && Number.isInteger(data.seasons) ? data as ChallengeBest : null;
  } catch { return null; }
}

/** Guarda la partida como mejor si supera a la anterior. Devuelve si lo ha sido. */
export function recordBest(storage: { getItem(key: string): string | null; setItem(key: string, value: string): void }, run: ChallengeBest): boolean {
  const best = readBest(storage);
  if (best && best.score >= run.score) return false;
  storage.setItem(CHALLENGE_BEST_KEY, JSON.stringify(run));
  return true;
}
