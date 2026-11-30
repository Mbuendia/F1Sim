/**
 * [MD13, 28/11/2026] Agujeros del reglamento en el Desafío (alcance aprobado, «Sí, adelante»). Cada reglamento (el del
 * año o el votado, MD11 y MD12) esconde dos o tres agujeros del catálogo (`src/data/loopholes.ts`), elegidos con la
 * semilla de la partida y ese reglamento. Investigar cuesta dinero y dos Grandes Premios y encuentra uno o nada. Explotar
 * uno da su ritmo a tu coche; tras cada Gran Premio los rivales pueden copiarlo (tu ventaja se queda en la mitad) o
 * protestar, y la federación lo declara legal, lo prohíbe o te sanciona (multa y junta). Con el reglamento siguiente se
 * acaba todo. La carrera profesional no tiene agujeros.
 */
import { LOOPHOLES, loopholeById } from '../data/loopholes';
import type { TeamForm } from '../data/seasons';
import { mulberry32 } from './Random';

export const LOOPHOLE = {
  /** Lo que cuesta investigar (miles de euros: 1.000 = 1 M). */
  COST: 1000,
  /** Grandes Premios que dura una investigación. */
  ROUNDS: 2,
  /** Probabilidad de encontrar algo al acabar la investigación. */
  FIND_CHANCE: 0.7,
  /** Probabilidad de que los rivales copien tu agujero tras cada Gran Premio. */
  COPY_CHANCE: 0.12,
  /** Lo que sube la probabilidad de protesta por cada Gran Premio que ya lo has usado. */
  RISK_PER_ROUND: 0.04,
  /** Reparto del veredicto de la federación: legal por debajo de LEGAL, prohibido por debajo de BAN, si no, sanción. */
  LEGAL: 0.4,
  BAN: 0.75,
  /** La sanción: multa (miles de euros) y confianza de la junta. */
  FINE: 2000,
  BOARD: -10,
} as const;

export type LoopholeStatus = 'encontrado' | 'explotando' | 'legal' | 'prohibido' | 'sancionado';
export interface FoundLoophole { id: string; status: LoopholeStatus; /** Grandes Premios que lo has explotado. */ rounds: number; copied?: boolean }
export interface LoopholeState {
  /** Reglamento al que pertenecen (id del perfil de reglas de la temporada). */
  rules: string;
  hidden: string[];
  found: FoundLoophole[];
  /** Investigación en marcha: Gran Premio de la partida en que empezó. */
  research?: { since: number };
}
export type LoopholeEventKind = 'encontrado' | 'nada' | 'copiado' | 'legal' | 'prohibido' | 'sancionado';
export interface LoopholeEvent { kind: LoopholeEventKind; id?: string }

function seeded(seed: number): () => number {
  const rng = mulberry32(seed >>> 0);
  for (let i = 0; i < 4; i++) rng();
  return rng;
}

/** Los agujeros de un reglamento: dos o tres del catálogo, según la semilla. */
export function seasonLoopholes(seed: number): string[] {
  const rng = seeded(seed);
  const count = rng() < 0.5 ? 2 : 3;
  return LOOPHOLES.map(l => ({ id: l.id, key: rng() })).sort((a, b) => a.key - b.key).slice(0, count).map(x => x.id);
}

/** El estado de los agujeros para ese reglamento: si ha cambiado, los de antes dejan de contar. */
export function syncLoopholes(state: LoopholeState | undefined, rules: string, seed: number): LoopholeState {
  return state?.rules === rules ? state : { rules, hidden: seasonLoopholes(seed), found: [] };
}

/** ¿Queda algo por encontrar y no hay otra investigación en marcha? */
export function canResearch(state: LoopholeState): boolean {
  return !state.research && state.hidden.some(id => !state.found.some(f => f.id === id));
}

/** Empieza una investigación en ese Gran Premio de la partida (null si no se puede). */
export function startResearch(state: LoopholeState, grandPrix: number): LoopholeState | null {
  return canResearch(state) ? { ...state, research: { since: grandPrix } } : null;
}

/** Empieza o deja de explotar un agujero encontrado (lo legal ya no se toca; lo prohibido, tampoco). */
export function setExploit(state: LoopholeState, id: string, on: boolean): LoopholeState {
  return { ...state, found: state.found.map(f => (f.id === id && (f.status === 'encontrado' || f.status === 'explotando') ? { ...f, status: on ? 'explotando' : 'encontrado' } : f)) };
}

/** ¿Da ritmo ahora? Los que explotas y los que la federación declaró legales. */
const active = (f: FoundLoophole) => f.status === 'explotando' || f.status === 'legal';

/**
 * Tras un Gran Premio: si la investigación ha durado lo suyo, encuentra un agujero o nada; cada agujero que explotas
 * suma una ronda, puede copiarse y, si aún no es legal, recibir una protesta con su veredicto. Devuelve lo que ha pasado,
 * la multa y lo que cambia la junta.
 */
export function afterGrandPrix(state: LoopholeState, grandPrix: number, seed: number): { state: LoopholeState; events: LoopholeEvent[]; fine: number; board: number } {
  const rng = seeded(seed);
  const events: LoopholeEvent[] = [];
  let { found, research } = state, fine = 0, board = 0;
  if (research && grandPrix - research.since >= LOOPHOLE.ROUNDS) {
    const left = state.hidden.filter(id => !found.some(f => f.id === id));
    if (left.length && rng() < LOOPHOLE.FIND_CHANCE) {
      const id = left[Math.floor(rng() * left.length) % left.length];
      found = [...found, { id, status: 'encontrado', rounds: 0 }];
      events.push({ kind: 'encontrado', id });
    } else events.push({ kind: 'nada' });
    research = undefined;
  }
  found = found.map(f => {
    if (!active(f)) return f;
    let next: FoundLoophole = { ...f, rounds: f.rounds + 1 };
    if (!next.copied && rng() < LOOPHOLE.COPY_CHANCE) { next = { ...next, copied: true }; events.push({ kind: 'copiado', id: f.id }); }
    const risk = (loopholeById(f.id)?.risk ?? 0) + LOOPHOLE.RISK_PER_ROUND * f.rounds;
    if (f.status === 'explotando' && rng() < risk) {
      const verdict = rng();
      const status: LoopholeStatus = verdict < LOOPHOLE.LEGAL ? 'legal' : verdict < LOOPHOLE.BAN ? 'prohibido' : 'sancionado';
      if (status === 'sancionado') { fine += LOOPHOLE.FINE; board += LOOPHOLE.BOARD; }
      events.push({ kind: status, id: f.id });
      next = { ...next, status };
    }
    return next;
  });
  const { research: _old, ...rest } = state;
  return { state: { ...rest, found, ...(research ? { research } : {}) }, events, fine, board };
}

/** Ritmo que dan tus agujeros con ese reglamento (la mitad si te los han copiado). */
export function loopholePace(state: LoopholeState | undefined, rules: string): number {
  if (!state || state.rules !== rules) return 0;
  return Math.round(state.found.filter(active).reduce((sum, f) => sum + (loopholeById(f.id)?.pace ?? 0) * (f.copied ? 0.5 : 1), 0) * 100000) / 100000;
}

/** La fuerza con el ritmo extra de tu coche. */
export function withPace(form: TeamForm, teamId: string, pace: number): TeamForm {
  const team = form[teamId];
  if (!team || !pace) return form;
  return { ...form, [teamId]: { ...team, carPerformance: Math.round((team.carPerformance + pace) * 10000) / 10000 } };
}

/** ¿Es legible un estado guardado? Solo con agujeros del catálogo. */
export function isLoopholeState(data: unknown): data is LoopholeState {
  const s = data as LoopholeState;
  return Boolean(s && typeof s === 'object' && typeof s.rules === 'string' && Array.isArray(s.hidden) && s.hidden.every(id => loopholeById(id))
    && Array.isArray(s.found) && s.found.every(f => f && loopholeById(f.id) && typeof f.status === 'string' && Number.isInteger(f.rounds))
    && (s.research === undefined || Number.isInteger(s.research.since)));
}
