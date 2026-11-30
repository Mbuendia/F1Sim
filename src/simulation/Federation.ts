/**
 * [MD12, 28/11/2026] Votaciones de la federación en el Desafío (alcance aprobado, «Sí, adelante»). Desde el invierno de
 * 2026, cada invierno la federación propone dos o tres cambios para el año siguiente, sacados del catálogo
 * (`src/data/federation.ts`) con la semilla de la partida. Cada equipo vota según su puesto y su motor: sí, no o duda.
 * El jugador vota y puede pagar para convencer a los indecisos; el resto de indecisos lo decide la semilla. Con 6 votos
 * de 10 el cambio entra en el reglamento del año siguiente (MD11). De vez en cuando la propuesta es un reglamento nuevo:
 * aprobado, acorta las diferencias entre los coches ese año. La carrera profesional no vota.
 */
import { RULE_CHANGES, ruleChangeById } from '../data/federation';
import type { RuleChange } from '../data/federation';
import type { TeamForm } from '../data/seasons';
import { getRuleSet, ruleValue } from '../rules/ruleSets';
import { regulationWith } from '../rules/regulations';
import type { Regulation } from '../rules/regulations';
import { mulberry32 } from './Random';

export const FEDERATION = {
  /** Primer año con reglamento votado (se vota en el invierno de 2026). */
  FIRST_YEAR: 2027,
  /** Votos a favor que hacen falta de diez. */
  MAJORITY: 6,
  /** Probabilidad de que la federación proponga un reglamento nuevo (nunca dos años seguidos). */
  BIG_CHANCE: 0.2,
  /** Lo que cuesta convencer a un equipo indeciso (miles de euros: 1.500 = 1,5 M). */
  PRICE: 1500,
  /** A partir de qué interés un equipo tiene clara su postura. */
  FIRM: 0.35,
  /** Con el reglamento nuevo, cuánto queda de la distancia de cada coche a la media. */
  COMPRESS: 0.5,
} as const;

export type TeamVote = 'si' | 'no' | 'duda';
export type MyVote = 'si' | 'no' | 'abstencion';
export interface Proposal { id: string; votes: Record<string, TeamVote> }
/** La votación pendiente del invierno: los cambios para `year`. */
export interface PendingVote { year: number; proposals: Proposal[] }
export interface VoteResult { id: string; approved: boolean; yes: number; mine: MyVote; bought: string[] }
export interface VoteRecord { year: number; results: VoteResult[]; spent: number }

function seeded(seed: number): () => number {
  const rng = mulberry32(seed >>> 0);
  for (let i = 0; i < 4; i++) rng();
  return rng;
}

/** ¿Deja el cambio el reglamento igual que está? (No se propone lo que ya hay.) */
function changesNothing(change: RuleChange, regulation: Regulation): boolean {
  if (change.big) return false;
  const set = getRuleSet(regulation.ruleSetId);
  const rules = Object.entries(change.rules ?? {}).every(([key, value]) => ruleValue(set, key as Parameters<typeof ruleValue>[1]) === value);
  const flap = change.fastestLapPoint === undefined || change.fastestLapPoint === regulation.fastestLapPoint;
  const points = !change.racePoints || JSON.stringify(change.racePoints) === JSON.stringify(regulation.points.race);
  return rules && flap && points;
}

/** Interés de un equipo en un cambio: según su puesto (1 el primero, −1 el último) y su motor, más un poco de azar. */
function interest(change: RuleChange, front: number, engine: number, noise: number): number {
  return (change.lean.front ?? 0) * front + (change.lean.engine ?? 0) * engine + noise;
}

/**
 * Las propuestas del invierno para `year`: dos o tres cambios de casillas distintas que cambian algo del reglamento
 * actual, y a veces (nunca dos años seguidos) un reglamento nuevo. Cada equipo menos el tuyo ya tiene su postura.
 */
export function proposeChanges(seed: number, year: number, approved: string[], form: TeamForm, playerTeamId: string, bigLastYear = false): PendingVote {
  const rng = seeded(seed);
  const current = regulationWith(year - 1, approved);
  const count = rng() < 0.5 ? 2 : 3;
  const proposals: RuleChange[] = [];
  if (!bigLastYear && rng() < FEDERATION.BIG_CHANCE) proposals.push(ruleChangeById('reglamento-nuevo')!);
  const pool = RULE_CHANGES.filter(change => !change.big && !changesNothing(change, current))
    .map(change => ({ change, key: rng() })).sort((a, b) => a.key - b.key).map(x => x.change);
  for (const change of pool) {
    if (proposals.length >= count) break;
    if (!proposals.some(p => p.slot === change.slot)) proposals.push(change);
  }
  const ids = Object.keys(form);
  const ranked = [...ids].sort((a, b) => form[b].carPerformance - form[a].carPerformance);
  const powers = ids.map(id => form[id].enginePower), low = Math.min(...powers), high = Math.max(...powers);
  return {
    year,
    proposals: proposals.map(change => ({
      id: change.id,
      votes: Object.fromEntries(ids.filter(id => id !== playerTeamId).map(id => {
        const front = ids.length > 1 ? 1 - (2 * ranked.indexOf(id)) / (ids.length - 1) : 0;
        const engine = high > low ? (2 * (form[id].enginePower - low)) / (high - low) - 1 : 0;
        const score = interest(change, front, engine, (rng() * 2 - 1) * 0.5);
        return [id, score > FEDERATION.FIRM ? 'si' : score < -FEDERATION.FIRM ? 'no' : 'duda'];
      })),
    })),
  };
}

/**
 * Se vota: tu voto cuenta y los indecisos que has pagado votan como tú (solo si votas sí o no); el resto de indecisos
 * lo decide la semilla. Con 6 votos a favor, aprobado. Devuelve el resultado y lo gastado.
 */
export function resolveVote(seed: number, pending: PendingVote, mine: Record<string, MyVote>, bought: Record<string, string[]> = {}): VoteRecord {
  const rng = seeded(seed);
  let spent = 0;
  const results = pending.proposals.map(proposal => {
    const vote = mine[proposal.id] ?? 'abstencion';
    const paid = vote === 'abstencion' ? [] : (bought[proposal.id] ?? []).filter(id => proposal.votes[id] === 'duda');
    spent += paid.length * FEDERATION.PRICE;
    let yes = vote === 'si' ? 1 : 0;
    for (const [teamId, team] of Object.entries(proposal.votes)) {
      const coin = rng();
      if (team === 'si' || (team === 'duda' && (paid.includes(teamId) ? vote === 'si' : coin < 0.5))) yes++;
    }
    return { id: proposal.id, approved: yes >= FEDERATION.MAJORITY, yes, mine: vote, bought: paid };
  });
  return { year: pending.year, results, spent };
}

/** Los cambios aprobados hasta ese año, en orden. */
export function approvedChanges(votes: VoteRecord[] | undefined, upToYear: number): string[] {
  return (votes ?? []).filter(v => v.year <= upToYear).sort((a, b) => a.year - b.year)
    .flatMap(v => v.results.filter(r => r.approved).map(r => r.id));
}

/** El reglamento del Desafío de ese año con lo votado (lo que cambia ese año: lo aprobado en su votación). */
export function votedRegulation(votes: VoteRecord[] | undefined, year: number): Regulation {
  const latest = (votes ?? []).find(v => v.year === year)?.results.filter(r => r.approved).map(r => r.id) ?? [];
  return regulationWith(year, approvedChanges(votes, year), latest);
}

/** ¿Se aprobó un reglamento nuevo para ese año? */
export function bigChangeIn(votes: VoteRecord[] | undefined, year: number): boolean {
  return (votes ?? []).some(v => v.year === year && v.results.some(r => r.approved && ruleChangeById(r.id)?.big));
}

/** Reglamento nuevo: cada coche se queda a la mitad de su distancia a la media (el orden puede cambiar con el azar del año). */
export function compressForm(form: TeamForm): TeamForm {
  const ids = Object.keys(form);
  const mean = ids.reduce((sum, id) => sum + form[id].carPerformance, 0) / ids.length;
  const round4 = (v: number) => Math.round(v * 100000) / 100000;
  return Object.fromEntries(ids.map(id => {
    const carPerformance = round4(mean + (form[id].carPerformance - mean) * FEDERATION.COMPRESS);
    return [id, { ...form[id], carPerformance, aerodynamics: round4(form[id].aerodynamics + (carPerformance - form[id].carPerformance)) }];
  }));
}

/** ¿Es legible una votación guardada? */
export function isPendingVote(data: unknown): data is PendingVote {
  const v = data as PendingVote;
  return Boolean(v && typeof v === 'object' && Number.isInteger(v.year) && Array.isArray(v.proposals)
    && v.proposals.every(p => p && typeof p.id === 'string' && ruleChangeById(p.id) && p.votes && typeof p.votes === 'object'));
}
export function isVoteRecord(data: unknown): data is VoteRecord {
  const v = data as VoteRecord;
  return Boolean(v && typeof v === 'object' && Number.isInteger(v.year) && Array.isArray(v.results) && Number.isFinite(v.spent)
    && v.results.every(r => r && typeof r.id === 'string' && ruleChangeById(r.id) && typeof r.approved === 'boolean'));
}
