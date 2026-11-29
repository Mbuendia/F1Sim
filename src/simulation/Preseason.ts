/**
 * [MD16, 29/11/2026] Pretemporada del Desafío (alcance aprobado, «Sí, adelante»). Al empezar cada temporada, tras la
 * presentación, el jugador reparte 6 días de test entre fiabilidad, rendimiento, neumáticos y correlación del túnel.
 * Cada área sale mejor o peor según el azar de la partida y nunca se enseña cuánto; solo cuenta en los 4 primeros
 * Grandes Premios:
 *  · fiabilidad: el coche se rompe menos;
 *  · rendimiento: algo más de ritmo;
 *  · neumáticos: en los libres, la vida estimada de cada neumático sale con menos margen;
 *  · correlación: el primer proyecto de desarrollo de la temporada tarda un Gran Premio menos.
 * Además, una tabla de tiempos de test engañosos (cada rival esconde parte de su ritmo, más los de arriba) y 3 rumores
 * del paddock, unos ciertos y otros falsos. Con la misma semilla, lo mismo. Todas las cifras son diseño del juego.
 */
import type { TeamForm } from '../data/seasons';
import type { DevelopmentProgram } from './Development';
import { mulberry32 } from './Random';

export const PRESEASON_AREAS = ['fiabilidad', 'rendimiento', 'neumaticos', 'correlacion'] as const;
export type PreseasonArea = typeof PRESEASON_AREAS[number];
export const AREA_LABEL: Record<PreseasonArea, string> = { fiabilidad: 'Fiabilidad', rendimiento: 'Rendimiento', neumaticos: 'Neumáticos', correlacion: 'Correlación del túnel' };
/** Lo que se busca en cada área, sin cifras (el efecto real no se enseña). */
export const AREA_TEXT: Record<PreseasonArea, string> = {
  fiabilidad: 'Kilómetros y más kilómetros para que nada se rompa en las primeras carreras.',
  rendimiento: 'Probar piezas y reglajes para sacar algo más de ritmo.',
  neumaticos: 'Tandas largas para conocer mejor cuánto aguanta cada neumático.',
  correlacion: 'Comparar la pista con el túnel de viento para que el primer proyecto llegue antes.',
};

export const PRESEASON = {
  /** Días de test que se reparten. */
  DAYS: 6,
  /** Grandes Premios en los que se nota la pretemporada. */
  ROUNDS: 4,
  /** Lo que da cada día (antes de la suerte del área). */
  RELIABILITY_PER_DAY: 0.002,
  PACE_PER_DAY: 0.0003,
  /** Días (con su suerte) por cada vuelta de margen que quita a la vida estimada de los neumáticos en los libres. */
  DAYS_PER_TYRE_LAP: 2,
  /** Días (con su suerte) que hacen falta para que el primer proyecto tarde un Gran Premio menos. */
  CORRELATION_DAYS: 2,
  /** Suerte de cada área: el efecto va del 50 % al 150 %. */
  LUCK_MIN: 0.5,
  LUCK_SPAN: 1,
  /** Tiempos de test: vuelta de referencia (s), segundos por unidad de fuerza y lo que esconde cada rival como mucho. */
  LAP_BASE: 92,
  SEC_PER_PERF: 60,
  HIDE_MIN: 0.15,
  HIDE_TOP: 0.45,
  NOISE: 0.12,
  RUMORS: 3,
} as const;

export type PreseasonDays = Record<PreseasonArea, number>;
export interface PreseasonState {
  /** Año de la temporada en la que se hizo. */
  year: number;
  days: PreseasonDays;
  /** El primer proyecto de la temporada ya ha usado la correlación. */
  correlationUsed?: boolean;
}
export interface PreseasonEffects { reliability: number; pace: number; tyreLaps: number; correlation: number }
export interface TestTime { teamId: string; name: string; lapSec: number }
export interface PreseasonRumor { teamId: string; text: string; /** Para los tests: si es cierto (nunca se enseña). */ true: boolean }

function seeded(seed: number): () => number {
  const rng = mulberry32(seed >>> 0);
  for (let i = 0; i < 4; i++) rng();
  return rng;
}

export const emptyDays = (): PreseasonDays => ({ fiabilidad: 0, rendimiento: 0, neumaticos: 0, correlacion: 0 });
const total = (days: PreseasonDays) => PRESEASON_AREAS.reduce((sum, area) => sum + days[area], 0);

/** ¿Es un reparto válido? 6 días enteros, ninguno negativo. */
export function validDays(days: PreseasonDays): boolean {
  return PRESEASON_AREAS.every(area => Number.isInteger(days[area]) && days[area] >= 0) && total(days) === PRESEASON.DAYS;
}

/** La pretemporada hecha de ese año (null si el reparto no vale). */
export function makePreseason(year: number, days: PreseasonDays): PreseasonState | null {
  return validDays(days) ? { year, days: { ...days } } : null;
}

/** La suerte de cada área (del 50 % al 150 %), fija para la semilla de esa pretemporada. */
export function areaLuck(seed: number): Record<PreseasonArea, number> {
  const rng = seeded(seed);
  return Object.fromEntries(PRESEASON_AREAS.map(area => [area, PRESEASON.LUCK_MIN + rng() * PRESEASON.LUCK_SPAN])) as Record<PreseasonArea, number>;
}

/** El efecto real del reparto (oculto para el jugador). */
export function preseasonEffects(state: PreseasonState, seed: number): PreseasonEffects {
  const luck = areaLuck(seed), d = state.days;
  const round = (v: number) => Math.round(v * 100000) / 100000;
  return {
    reliability: round(d.fiabilidad * PRESEASON.RELIABILITY_PER_DAY * luck.fiabilidad),
    pace: round(d.rendimiento * PRESEASON.PACE_PER_DAY * luck.rendimiento),
    tyreLaps: Math.floor(d.neumaticos * luck.neumaticos / PRESEASON.DAYS_PER_TYRE_LAP),
    correlation: d.correlacion * luck.correlacion >= PRESEASON.CORRELATION_DAYS ? 1 : 0,
  };
}

/** ¿Cuenta la pretemporada en este momento? Solo la de este año y en sus 4 primeros Grandes Premios. */
export function preseasonActive(state: PreseasonState | undefined, year: number, grandsPrixRun: number): state is PreseasonState {
  return Boolean(state && state.year === year && grandsPrixRun < PRESEASON.ROUNDS);
}

/** Lo que cuenta ahora (todo a cero fuera de los 4 primeros Grandes Premios o sin pretemporada de este año). */
export function activeEffects(state: PreseasonState | undefined, year: number, grandsPrixRun: number, seed: number): PreseasonEffects {
  return preseasonActive(state, year, grandsPrixRun) ? preseasonEffects(state, seed) : { reliability: 0, pace: 0, tyreLaps: 0, correlation: 0 };
}

/** El coche de tu equipo con el ritmo y la fiabilidad de la pretemporada (el resto, igual). */
export function withPreseason(form: TeamForm, teamId: string, effects: PreseasonEffects): TeamForm {
  const team = form[teamId];
  if (!team || (!effects.pace && !effects.reliability)) return form;
  return { ...form, [teamId]: { ...team,
    carPerformance: Math.round((team.carPerformance + effects.pace) * 10000) / 10000,
    reliability: Math.round(Math.min(0.999, team.reliability + effects.reliability) * 10000) / 10000 } };
}

/**
 * Correlación: el primer proyecto de la temporada (empezado en los 4 primeros Grandes Premios) tarda un Gran Premio
 * menos en investigarse. Devuelve el programa y si se ha usado.
 */
export function shortenFirstProject(program: DevelopmentProgram, teamId: string, effects: PreseasonEffects, used: boolean | undefined, raceIndex: number):
  { program: DevelopmentProgram; used: boolean } {
  const team = program.teams[teamId], project = team?.projects[team.projects.length - 1];
  if (used || !effects.correlation || !team || !project || project.startedRace !== raceIndex) return { program, used: Boolean(used) };
  const researchEndRace = Math.max(raceIndex + 1, project.researchEndRace - effects.correlation);
  const cut = project.researchEndRace - researchEndRace;
  if (!cut) return { program, used: false };
  const next = { ...project, researchEndRace, readyRace: project.readyRace - cut };
  return { program: { ...program, teams: { ...program.teams, [teamId]: { ...team, projects: [...team.projects.slice(0, -1), next] } } }, used: true };
}

/**
 * Tiempos de test de los 10 equipos, del más rápido al más lento. Los rivales esconden parte de su ritmo (más cuanto
 * mejor es su coche); tu equipo enseña el suyo. El orden se parece al real, pero no es el real.
 */
export function testTimes(form: TeamForm, playerTeamId: string, seed: number): TestTime[] {
  const rng = seeded(seed ^ 0x5eed);
  const ids = Object.keys(form).sort();
  const ranked = [...ids].sort((a, b) => form[b].carPerformance - form[a].carPerformance);
  const best = form[ranked[0]].carPerformance;
  return ids.map(id => {
    const place = ranked.indexOf(id), top = 1 - place / Math.max(1, ids.length - 1);
    const hide = id === playerTeamId ? 0 : rng() * (PRESEASON.HIDE_MIN + PRESEASON.HIDE_TOP * top);
    const noise = rng() * PRESEASON.NOISE;
    const lapSec = Math.round((PRESEASON.LAP_BASE + (best - form[id].carPerformance) * PRESEASON.SEC_PER_PERF + hide + noise) * 1000) / 1000;
    return { teamId: id, name: form[id].name ?? id, lapSec };
  }).sort((a, b) => a.lapSec - b.lapSec);
}

/** Cuánto esconde cada rival en la tabla de tiempos (para que los rumores sepan si son ciertos). */
function hidden(form: TeamForm, times: TestTime[]): Record<string, number> {
  const best = Math.max(...Object.values(form).map(t => t.carPerformance));
  return Object.fromEntries(times.map(t => [t.teamId, t.lapSec - PRESEASON.LAP_BASE - (best - form[t.teamId].carPerformance) * PRESEASON.SEC_PER_PERF]));
}

/** 3 rumores del paddock sobre los rivales: al menos uno cierto y uno falso. */
export function preseasonRumors(form: TeamForm, playerTeamId: string, seed: number): PreseasonRumor[] {
  const rng = seeded(seed ^ 0x7a1e);
  const times = testTimes(form, playerTeamId, seed), hide = hidden(form, times);
  const rivals = Object.keys(form).filter(id => id !== playerTeamId).sort();
  const median = (values: number[]) => { const s = [...values].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
  const hideMid = median(rivals.map(id => hide[id])), relMid = median(rivals.map(id => form[id].reliability));
  const realOrder = Object.keys(form).sort((a, b) => form[b].carPerformance - form[a].carPerformance);
  const shownOrder = times.map(t => t.teamId);
  const name = (id: string) => form[id].name ?? id;
  const pool: (PreseasonRumor & { kind: number })[] = rivals.flatMap(id => [
    { teamId: id, text: `En el paddock dicen que ${name(id)} esconde ritmo: dio sus vueltas con el depósito lleno.`, true: hide[id] > hideMid },
    { teamId: id, text: `Dicen que el coche de ${name(id)} se rompe en cuanto lo aprietan.`, true: form[id].reliability < relMid },
    { teamId: id, text: `Un mecánico de ${name(id)} jura que tienen el mejor coche de la parrilla.`, true: realOrder[0] === id },
    { teamId: id, text: `Se comenta que ${name(id)} está mejor de lo que dice la tabla de tiempos.`, true: realOrder.indexOf(id) < shownOrder.indexOf(id) },
  ].map((rumor, kind) => ({ ...rumor, kind })));
  const kinds = new Set<number>();
  const pick = (list: typeof pool, taken: Set<string>) => { const free = list.filter(r => !taken.has(r.teamId) && !kinds.has(r.kind)); return free.length ? free[Math.floor(rng() * free.length)] : undefined; };
  const taken = new Set<string>(), out: PreseasonRumor[] = [];
  for (const want of [true, false, undefined]) {
    const r = pick(want === undefined ? pool : pool.filter(x => x.true === want), taken);
    if (r) { out.push({ teamId: r.teamId, text: r.text, true: r.true }); taken.add(r.teamId); kinds.add(r.kind); }
  }
  // Barajados, para que el primero no sea siempre el cierto.
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out.slice(0, PRESEASON.RUMORS);
}

/** ¿Es legible una pretemporada guardada? */
export function isPreseasonState(data: unknown): data is PreseasonState {
  const s = data as PreseasonState | null;
  return Boolean(s && typeof s === 'object' && Number.isInteger(s.year) && s.days && typeof s.days === 'object' && validDays(s.days)
    && (s.correlationUsed === undefined || typeof s.correlationUsed === 'boolean'));
}
