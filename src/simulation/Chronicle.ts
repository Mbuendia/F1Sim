/**
 * [MD8, 27/11/2026] «Tu crónica»: la partida del Desafío apunta sus hitos en el momento en que pasan (en pista, al cerrar
 * cada año, en las decisiones, los eventos y el mercado) y los cuenta como una historia, con los textos del banco
 * (`src/data/chronicle.ts`) rellenos con los nombres de la partida. La semilla elige el texto; cada hito se apunta una
 * sola vez. De cada año se destaca el que más pesa como su titular. Al acabar, la partida pasa al historial (las 10
 * últimas) y la crónica se puede guardar como archivo de texto.
 */
import { CHRONICLE, CHRONICLE_WEIGHT } from '../data/chronicle';
import type { ChronicleKind } from '../data/chronicle';
import type { ChampionshipRace } from './Championship';
import { mulberry32 } from './Random';

export interface ChronicleEntry { id: string; year: number; round?: number; kind: ChronicleKind; title: string; text: string }

/** Un hito por apuntar: su id (que no se repite), su tipo, cuándo pasó y los nombres para sus huecos. */
export interface ChronicleItem { id: string; kind: ChronicleKind; year: number; round?: number; vars: ChronicleVars }

export interface ChronicleVars {
  EQUIPO?: string; PILOTO?: string; COMPANERO?: string; CIRCUITO?: string; PUESTO?: string | number; ANIO?: string | number;
  TEMPORADAS?: string; DECISION?: string; OPCION?: string; RIESGO?: string; VENTAJA?: string; ESTRELLA?: string; DESTINO?: string;
}

export const CHRONICLE_RULES = { MAX_HISTORY: 10 };

const FALLBACK: Record<string, string> = { PILOTO: 'el piloto', COMPANERO: 'su compañero', ESTRELLA: 'la estrella', CIRCUITO: 'la carrera', DESTINO: 'otro equipo', EQUIPO: 'el equipo', TEMPORADAS: 'unas temporadas', PUESTO: '—' };

/** Rellena los huecos de un texto; sin nombre, un genérico (nunca queda una llave). */
export function fillChronicle(text: string, vars: ChronicleVars): string {
  return text.replace(/\{([A-Z]+)\}/g, (_all, key: string) => {
    const value = (vars as Record<string, string | number | undefined>)[key];
    return value === undefined || value === '' ? FALLBACK[key] ?? 'algo' : String(value);
  });
}

function seeded(seed: number): () => number {
  const rng = mulberry32(seed >>> 0);
  for (let i = 0; i < 4; i++) rng();
  return rng;
}

/** El hito escrito: la semilla elige uno de sus textos. */
export function writeEntry(seed: number, item: ChronicleItem): ChronicleEntry {
  const templates = CHRONICLE[item.kind];
  const template = templates[Math.floor(seeded(seed)() * templates.length) % templates.length];
  const vars = { ANIO: item.year, ...item.vars };
  return { id: item.id, year: item.year, ...(item.round !== undefined ? { round: item.round } : {}), kind: item.kind, title: fillChronicle(template.title, vars), text: fillChronicle(template.text, vars) };
}

/** Orden de la historia: por año y ronda; lo del cierre del año (sin ronda) va al final de ese año. */
const order = (e: ChronicleEntry) => e.year * 1000 + (e.round ?? 999);

/** Añade hitos a la crónica: los que ya están (mismo id) no se repiten. */
export function addToChronicle(list: ChronicleEntry[] | undefined, entries: ChronicleEntry[]): ChronicleEntry[] {
  const base = list ?? [];
  const seen = new Set(base.map(e => e.id));
  const fresh = entries.filter(e => !seen.has(e.id) && seen.add(e.id));
  if (!fresh.length) return base;
  return [...base, ...fresh].map((e, i) => ({ e, i })).sort((a, b) => order(a.e) - order(b.e) || a.i - b.i).map(x => x.e);
}

/**
 * Hitos en pista de los Grandes Premios de un año: tus primeros puntos, tu primer podio y tu primera victoria (una sola
 * vez en toda la partida), el primer doble podio y el primer abandono doble de cada año.
 */
export function raceMilestones(races: ChampionshipRace[], year: number, teamId: string, roundOf: (race: ChampionshipRace, index: number) => number,
  circuitOf: (circuitId: string) => string | undefined, team: string): ChronicleItem[] {
  const items: ChronicleItem[] = [];
  const lastName = (name: string) => name.split(' ').slice(-1)[0];
  races.filter(race => race.format === 'gp').forEach((race, index) => {
    const mine = race.rows.filter(row => row.teamId === teamId);
    if (!mine.length) return;
    const sorted = [...mine].sort((a, b) => (a.position ?? 99) - (b.position ?? 99));
    const best = sorted[0], mate = sorted[1];
    const base = { year, round: roundOf(race, index) };
    const vars = { EQUIPO: team, PILOTO: lastName(best.driverName), COMPANERO: mate ? lastName(mate.driverName) : undefined, CIRCUITO: circuitOf(race.circuitId), PUESTO: best.position ?? '—' };
    if (mine.some(row => row.points > 0)) items.push({ id: 'primeros-puntos', kind: 'puntos', ...base, vars });
    if (best.position && best.position <= 3) items.push({ id: 'primer-podio', kind: 'podio', ...base, vars });
    if (best.position === 1) items.push({ id: 'primera-victoria', kind: 'victoria', ...base, vars });
    if (mine.length >= 2 && mine.every(row => row.position && row.position <= 3)) items.push({ id: `doble-podio-${year}`, kind: 'doblePodio', ...base, vars });
    if (mine.length >= 2 && mine.every(row => row.position === null)) items.push({ id: `doble-abandono-${year}`, kind: 'dobleAbandono', ...base, vars });
  });
  return items;
}

/** Lo que pasó al cerrar un año del Desafío. */
export interface SeasonFacts {
  year: number; team: string; position: number; failed: boolean; over: boolean; seasons: number;
  /** Mejor puesto de los años anteriores (sin años, nada). */
  bestBefore?: number;
  /** Tu piloto campeón del mundo, si lo hay. */
  driverChampion?: string;
  bombazo?: { name: string; to: string };
  rumor?: { name: string; to: string };
  /** Tus pilotos que pidieron salir y se han ido, con su equipo nuevo. */
  leavers?: { id: string; name: string; to: string }[];
}

/** Hitos del cierre de un año: títulos, el mejor puesto, los objetivos, el despido y el mercado. */
export function seasonMilestones(f: SeasonFacts): ChronicleItem[] {
  const base = { year: f.year };
  const vars = { EQUIPO: f.team, PUESTO: f.position, ANIO: f.year };
  const items: ChronicleItem[] = [];
  if (f.position === 1) items.push({ id: `campeon-${f.year}`, kind: 'campeon', ...base, vars });
  if (f.driverChampion) items.push({ id: `campeon-piloto-${f.year}`, kind: 'campeonPiloto', ...base, vars: { ...vars, PILOTO: f.driverChampion } });
  if (f.position > 1 && f.bestBefore !== undefined && f.position < f.bestBefore) items.push({ id: `mejor-${f.year}`, kind: 'mejorPuesto', ...base, vars });
  if (f.over) items.push({ id: `despido-${f.year}`, kind: 'despido', ...base, vars: { ...vars, TEMPORADAS: f.seasons === 1 ? 'una temporada' : `${f.seasons} temporadas` } });
  else items.push({ id: `${f.failed ? 'fallado' : 'objetivos'}-${f.year}`, kind: f.failed ? 'fallado' : 'objetivos', ...base, vars });
  if (f.bombazo) items.push({ id: `fichaje-${f.year}`, kind: 'fichaje', ...base, vars: { ...vars, ESTRELLA: f.bombazo.name, DESTINO: f.bombazo.to } });
  for (const leaver of f.leavers ?? []) items.push({ id: `se-va-${f.year}-${leaver.id}`, kind: 'seVa', ...base, vars: { ...vars, PILOTO: leaver.name, DESTINO: leaver.to } });
  if (f.rumor) items.push({ id: `rumor-${f.year}`, kind: 'rumor', ...base, vars: { ...vars, ESTRELLA: f.rumor.name, DESTINO: f.rumor.to } });
  return items;
}

/** Un año de la crónica: su titular (el hito que más pesa) y sus hitos en orden. */
export interface ChronicleYear { year: number; headline: ChronicleEntry; entries: ChronicleEntry[] }

export function chronicleByYear(list: ChronicleEntry[] | undefined): ChronicleYear[] {
  const years = new Map<number, ChronicleEntry[]>();
  for (const entry of addToChronicle([], list ?? [])) years.set(entry.year, [...(years.get(entry.year) ?? []), entry]);
  return [...years.entries()].sort((a, b) => a[0] - b[0]).map(([year, entries]) => ({
    year, entries,
    headline: entries.reduce((top, e) => (CHRONICLE_WEIGHT[e.kind] > CHRONICLE_WEIGHT[top.kind] ? e : top), entries[0]),
  }));
}

/** Una partida acabada, como queda en el historial. */
export interface ChallengeHistoryEntry {
  seed: string; teamId: string; team: string; from: number; to: number; score: number; seasons: number;
  endedAt: string; chronicle: ChronicleEntry[];
}

/** Cuándo pasó: la ronda, la pretemporada (ronda 0) o el final del año (sin ronda). */
export function roundLabel(e: ChronicleEntry): string {
  return e.round === undefined ? 'Final del año' : e.round === 0 ? 'Pretemporada' : `Ronda ${e.round}`;
}

/** La crónica como texto, para guardarla en un archivo. */
export function chronicleText(game: { seed: string; team: string; from: number; to: number; score?: number; chronicle: ChronicleEntry[] }): string {
  const span = game.from === game.to ? String(game.from) : `${game.from}–${game.to}`;
  const lines = [`TU CRÓNICA · DESAFÍO ${game.seed}`, `${game.team} · ${span}${game.score !== undefined ? ` · ${game.score.toLocaleString('es-ES')} puntos` : ''}`, ''];
  const years = chronicleByYear(game.chronicle);
  if (!years.length) lines.push('Todavía no ha pasado nada digno de contarse.');
  for (const year of years) {
    lines.push(`${year.year} · ${year.headline.title}`);
    for (const e of year.entries) lines.push(`  ${roundLabel(e)} · ${e.title}. ${e.text}`);
    lines.push('');
  }
  lines.push('F-Uno Race Manager');
  return lines.join('\n');
}

export const CHALLENGE_HISTORY_KEY = 'f1_challenge_history';

/** Las partidas acabadas, de la más reciente a la más antigua. */
export function readHistory(storage: { getItem(key: string): string | null }): ChallengeHistoryEntry[] {
  try {
    const data = JSON.parse(storage.getItem(CHALLENGE_HISTORY_KEY) ?? '[]');
    return Array.isArray(data) ? data.filter(g => g && typeof g.seed === 'string' && Number.isFinite(g.score) && Array.isArray(g.chronicle)).slice(0, CHRONICLE_RULES.MAX_HISTORY) : [];
  } catch { return []; }
}

/** Pasa una partida acabada al historial (la misma partida no entra dos veces; se guardan las 10 últimas). */
export function recordHistory(storage: { getItem(key: string): string | null; setItem(key: string, value: string): void }, game: ChallengeHistoryEntry): ChallengeHistoryEntry[] {
  const same = (g: ChallengeHistoryEntry) => g.seed === game.seed && g.to === game.to && g.score === game.score && g.teamId === game.teamId;
  const list = [game, ...readHistory(storage).filter(g => !same(g))].slice(0, CHRONICLE_RULES.MAX_HISTORY);
  storage.setItem(CHALLENGE_HISTORY_KEY, JSON.stringify(list));
  return list;
}
