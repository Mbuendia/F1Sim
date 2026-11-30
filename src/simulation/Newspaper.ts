/**
 * [MD21, 30/11/2026] «El Pit Diario»: la portada del periódico del Desafío tras los momentos grandes (tu victoria, tu
 * primer podio del año, el fin de temporada, el fichaje sonado, la votación y el despido). La semilla elige el titular
 * del banco (`src/data/newspaper.ts`); las columnas salen de la partida: la frase de la última rueda de prensa, la
 * votación o el rumor del momento y lo más comentado en Rebufo; el pie, el mercado y la próxima carrera. La portada se
 * guarda como texto (la foto de tu coche se hace al verla, con tu livery). La hemeroteca guarda las 20 últimas.
 */
import { MARKET_FILLER, NEWS_BANK, NEWS_KICKER, NEWS_KINDS, PRESS_FILLER } from '../data/newspaper';
import type { NewsKind } from '../data/newspaper';
import { mulberry32 } from './Random';

export const NEWS_RULES = { ARCHIVE_MAX: 20, KIOSK_MAX: 6 };

export interface NewsVars { EQUIPO: string; PILOTO?: string; CIRCUITO?: string; PUESTO?: string | number; ANIO?: string | number; POSICION?: string | number; ESTRELLA?: string; DESTINO?: string; DECISION?: string }

export interface NewsColumn { title: string; text: string; /** La votación: votos a favor y en contra del cambio que más votos tuvo. */ votes?: { yes: number; no: number } }

export interface NewsIssue {
  id: string; number: number; year: number; round: number; kind: NewsKind;
  kicker: string; headline: string; standfirst: string;
  columns: [NewsColumn, NewsColumn, NewsColumn];
  ticker: string; next: string;
}

/** Lo que hace falta para escribir una portada (lo que ha pasado en la partida). */
export interface NewsInput {
  kind: NewsKind; year: number; round: number; vars: NewsVars;
  /** El titular de la última rueda de prensa (MD19). */
  press?: string;
  /** La última votación (MD12): lo aprobado y los votos. */
  vote?: { decision: string; yes: number; no: number };
  /** El rumor del momento o el fichaje sonado (MD6). */
  rumor?: string;
  /** Lo más comentado en Rebufo (MD7). */
  comment?: { handle: string; text: string; likes: number };
  /** La próxima carrera o la próxima temporada. */
  next: string;
}

export interface NewsState { issues: NewsIssue[]; queue: string[] }

const FALLBACK: Record<string, string> = { PILOTO: 'el piloto', CIRCUITO: 'la última carrera', ESTRELLA: 'la estrella', DESTINO: 'otro equipo', DECISION: 'todo sigue igual', EQUIPO: 'el equipo', PUESTO: '—', POSICION: '—' };

/** Rellena los huecos; sin dato, un genérico (nunca queda una llave). */
export function fillNews(text: string, vars: NewsVars): string {
  return text.replace(/\{([A-Z]+)\}/g, (_all, key: string) => {
    const value = (vars as unknown as Record<string, string | number | undefined>)[key];
    return value === undefined || value === '' ? FALLBACK[key] ?? 'algo' : String(value);
  });
}

function seeded(seed: number): () => number {
  const rng = mulberry32(seed >>> 0);
  for (let i = 0; i < 4; i++) rng();
  return rng;
}

const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })} mil` : String(n));

/** La portada de ese momento: `seed` elige el titular y los rellenos; con los mismos datos, la misma portada. */
export function makeIssue(seed: number, number: number, input: NewsInput): NewsIssue {
  const rng = seeded(seed);
  const pick = <T,>(list: readonly T[]) => list[Math.floor(rng() * list.length) % list.length];
  const vars: NewsVars = { ANIO: input.year, ...input.vars };
  const template = pick(NEWS_BANK[input.kind]);
  const press: NewsColumn = input.press
    ? { title: `«${input.press}», jura el jefe`, text: fillNews(`El jefe de {EQUIPO} lo dijo en la sala de prensa y la frase ya da la vuelta al paddock. Sus rivales, de momento, prefieren no contestar.`, vars) }
    : { title: 'La sala de prensa', text: fillNews(pick(PRESS_FILLER), vars) };
  const middle: NewsColumn = input.vote
    ? { title: 'La votación', text: `La federación vota: ${input.vote.decision}. ${input.vote.yes} a favor y ${input.vote.no} en contra.`, votes: { yes: input.vote.yes, no: input.vote.no } }
    : { title: 'Rumores del paddock', text: input.rumor ?? 'El paddock está tranquilo. Demasiado tranquilo, dicen los veteranos.' };
  const comment: NewsColumn = input.comment
    ? { title: 'Lo más comentado', text: `@${input.comment.handle}: «${input.comment.text}» · ${compact(input.comment.likes)} me gusta` }
    : { title: 'Lo más comentado', text: '@Paquita_Rebufo: «Yo esto ya lo dije en marzo.» · 1,2 mil me gusta' };
  return {
    id: `${input.kind}-${input.year}-${input.round}`, number, year: input.year, round: input.round, kind: input.kind,
    kicker: fillNews(NEWS_KICKER[input.kind], vars), headline: fillNews(template.headline, vars), standfirst: fillNews(template.standfirst, vars),
    columns: [press, middle, comment],
    ticker: input.rumor ? `Mercado: ${input.rumor}` : pick(MARKET_FILLER), next: input.next,
  };
}

/** Añade una portada (si no está ya): a la hemeroteca (las 20 últimas) y a la cola de las que están por ver. */
export function addIssue(state: NewsState | undefined, issue: NewsIssue): NewsState {
  const base = state ?? { issues: [], queue: [] };
  if (base.issues.some(old => old.id === issue.id)) return base;
  return { issues: [...base.issues, issue].slice(-NEWS_RULES.ARCHIVE_MAX), queue: [...base.queue, issue.id] };
}

/** Número de la próxima portada. */
export const nextNumber = (state: NewsState | undefined) => (state?.issues.at(-1)?.number ?? 0) + 1;

/** El quiosco: los últimos titulares (portadas, crónica y ruedas de prensa), del más nuevo al más viejo, sin repetir. */
export function kioskHeadlines(issues: NewsIssue[], chronicle: { year: number; round?: number; title: string }[], press: { year: number; round: number; headline: string }[], max = NEWS_RULES.KIOSK_MAX): { text: string; year: number; issue?: string }[] {
  const order = (year: number, round?: number) => year * 1000 + (round ?? 999);
  const items = [
    ...issues.map((issue, i) => ({ text: issue.headline, year: issue.year, key: order(issue.year, issue.round) + 0.2, i, issue: issue.id })),
    ...press.map((record, i) => ({ text: `«${record.headline}»`, year: record.year, key: order(record.year, record.round) + 0.1, i, issue: undefined })),
    ...chronicle.map((entry, i) => ({ text: entry.title, year: entry.year, key: order(entry.year, entry.round), i, issue: undefined })),
  ].sort((a, b) => b.key - a.key || b.i - a.i);
  const seen = new Set<string>();
  return items.filter(item => !seen.has(item.text) && seen.add(item.text)).slice(0, max).map(({ text, year, issue }) => ({ text, year, ...(issue ? { issue } : {}) }));
}

/** ¿Es un estado del periódico válido (al leer una partida)? */
export function isNewsState(value: unknown): value is NewsState {
  if (!value || typeof value !== 'object') return false;
  const state = value as NewsState;
  return Array.isArray(state.issues) && Array.isArray(state.queue) && state.queue.every(id => typeof id === 'string')
    && state.issues.every(issue => issue && typeof issue.id === 'string' && NEWS_KINDS.includes(issue.kind) && typeof issue.headline === 'string'
      && Array.isArray(issue.columns) && issue.columns.length === 3 && Number.isInteger(issue.year));
}
