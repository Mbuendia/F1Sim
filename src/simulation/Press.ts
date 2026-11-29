/**
 * [MD19, 29/11/2026] Ruedas de prensa del Desafío. Tras algunos Grandes Premios (una victoria, un podio, la mitad de la
 * temporada, un fin de semana desastroso o, con menos suerte, cualquier otro) la prensa te espera en la sala: de 2 a 3
 * preguntas del banco (`src/data/press.ts`), sin repetir en la temporada. Cada respuesta mueve la confianza de la junta,
 * los seguidores de Rebufo (la afición) y, si defiendes a un piloto, su ánimo; si picas al rival, queda un pique que se
 * decide en el Gran Premio siguiente. La semilla lo elige todo. No toca el rendimiento: solo lo que el ánimo ya hacía.
 */
import { PRESS_QUESTIONS, PRESS_TONES, questionById } from '../data/press';
import type { PressMoment, PressQuestion, PressTone } from '../data/press';
import { mulberry32 } from './Random';

export const PRESS_RULES = {
  /** Probabilidad de rueda de prensa según el momento, a partir de la segunda ronda sin ninguna. */
  CHANCE: { victoria: 0.6, podio: 0.5, mitad: 0.9, desastre: 0.5, rutina: 0.35 } as Record<PressMoment, number>,
  /** Lo que sube por cada ronda de más sin rueda de prensa. */
  STEP: 0.15,
  /** Nunca en dos rondas seguidas. */
  MIN_GAP: 2,
  QUESTIONS_MIN: 2,
  QUESTIONS_MAX: 3,
  /** Lo que mueve cada respuesta: junta (puntos de confianza), seguidores y ánimo del piloto defendido. */
  DIPLOMATICA: { board: 2, followers: 500 },
  PICANTE_DEFIENDE: { board: -2, followers: 3000, morale: 6 },
  PICANTE_PIQUE: { board: 0, followers: 3000 },
  GUASA: { board: -3, followers: 6000 },
  /** El pique, en el Gran Premio siguiente: por delante del rival o por detrás. */
  PIQUE_WIN: { board: 4, followers: 4000 },
  PIQUE_LOSE: { board: -4, followers: -3000 },
  FOLLOWERS_MIN: 1000,
};

export interface PressNames { EQUIPO: string; PILOTO: string; COMPANERO: string; RIVAL: string; CIRCUITO: string; PUESTO: string | number }
/** Rueda de prensa por contestar: `driverIds` es [PILOTO, COMPANERO]. */
export interface PendingPress { year: number; round: number; moment: PressMoment; questions: string[]; names: PressNames; driverIds: [string, string]; rivalId: string }
export interface PressRecord { year: number; round: number; moment: PressMoment; questions: string[]; answers: PressTone[]; headline: string; pique?: 'ganado' | 'perdido' }
export interface PressPique { year: number; round: number; rivalId: string; rival: string }
export interface PressState { pending?: PendingPress; log: PressRecord[]; pique?: PressPique }

/** Lo que ha pasado en el Gran Premio, para saber si hay prensa y de qué. */
export interface PressContext { results: { position: number | null; points: number }[]; done: number; rounds: number }

/** Lo que deja una rueda de prensa contestada. */
export interface PressOutcome { board: number; followers: number; morale: Record<string, number>; pique: boolean; headline: string }

function seeded(seed: number): () => number {
  const rng = mulberry32(seed >>> 0);
  for (let i = 0; i < 4; i++) rng();
  return rng;
}

/** El momento del Gran Premio: victoria, podio, mitad de temporada, desastre (ningún punto) o rutina. */
export function pressMoment(ctx: PressContext): PressMoment {
  const best = Math.min(99, ...ctx.results.map(r => r.position ?? 99));
  if (best === 1) return 'victoria';
  if (best <= 3) return 'podio';
  if (ctx.rounds > 0 && ctx.done === Math.floor(ctx.rounds / 2)) return 'mitad';
  if (ctx.results.length >= 2 && ctx.results.every(r => r.points === 0)) return 'desastre';
  return 'rutina';
}

/**
 * Rueda de prensa tras ese Gran Premio (o null): con la semilla de esa ronda, nunca dos rondas seguidas y más probable
 * cuanto más tiempo sin ninguna. De 2 a 3 preguntas sin repetir en la temporada, empezando por las del momento.
 */
export function pickPress(seed: number, moment: PressMoment, used: string[], roundsSince: number): { moment: PressMoment; questions: string[] } | null {
  if (roundsSince < PRESS_RULES.MIN_GAP) return null;
  const rng = seeded(seed);
  if (rng() >= PRESS_RULES.CHANCE[moment] + PRESS_RULES.STEP * (roundsSince - PRESS_RULES.MIN_GAP)) return null;
  const count = PRESS_RULES.QUESTIONS_MIN + Math.floor(rng() * (PRESS_RULES.QUESTIONS_MAX - PRESS_RULES.QUESTIONS_MIN + 1));
  const shuffle = (list: PressQuestion[]) => list.map(question => ({ question, k: rng() })).sort((a, b) => a.k - b.k).map(x => x.question);
  const own = moment === 'rutina' ? [] : shuffle(PRESS_QUESTIONS.filter(question => question.when === moment && !used.includes(question.id)));
  const general = shuffle(PRESS_QUESTIONS.filter(question => question.when === 'siempre' && !used.includes(question.id)));
  const lead = own.slice(0, count === 3 ? 2 : 1);
  const picked = [...lead, ...general].slice(0, count);
  return picked.length >= PRESS_RULES.QUESTIONS_MIN ? { moment, questions: picked.map(question => question.id) } : null;
}

/** Pone los nombres en un texto del banco. */
export function fillPress(text: string, names: PressNames): string {
  return text.replace(/\{(EQUIPO|PILOTO|COMPANERO|RIVAL|CIRCUITO|PUESTO)\}/g, (_all, key: keyof PressNames) => String(names[key]));
}

/** Lo que mueve una respuesta (sin el ánimo de quién). */
export function toneEffect(question: PressQuestion, tone: PressTone): { board: number; followers: number; morale: number; pique: boolean } {
  if (tone === 'diplomatica') return { ...PRESS_RULES.DIPLOMATICA, morale: 0, pique: false };
  if (tone === 'guasa') return { ...PRESS_RULES.GUASA, morale: 0, pique: false };
  return question.spicy === 'RIVAL' ? { ...PRESS_RULES.PICANTE_PIQUE, morale: 0, pique: true } : { ...PRESS_RULES.PICANTE_DEFIENDE, pique: false };
}

/** Lo que deja la rueda de prensa con esas respuestas (una por pregunta); null si no cuadran. El titular es la frase más sonada. */
export function pressOutcome(pending: PendingPress, answers: PressTone[]): PressOutcome | null {
  if (answers.length !== pending.questions.length || answers.some(tone => !PRESS_TONES.includes(tone))) return null;
  const out: PressOutcome = { board: 0, followers: 0, morale: {}, pique: false, headline: '' };
  let loudest = -1;
  pending.questions.forEach((id, i) => {
    const question = questionById(id);
    if (!question) return;
    const fx = toneEffect(question, answers[i]);
    out.board += fx.board;
    out.followers += fx.followers;
    out.pique = out.pique || fx.pique;
    if (fx.morale) {
      const driverId = pending.driverIds[question.spicy === 'COMPANERO' ? 1 : 0];
      out.morale[driverId] = (out.morale[driverId] ?? 0) + fx.morale;
    }
    if (fx.followers > loudest) { loudest = fx.followers; out.headline = fillPress(question.answers[answers[i]], pending.names).replace(/\.$/, ''); }
  });
  return out;
}

/** Etiquetas de una respuesta para la pantalla: a quién contenta (▲) y a quién no (▼), y el pique. */
export function toneTags(question: PressQuestion, tone: PressTone, names: PressNames): { text: string; tone: 'up' | 'down' | 'risk' }[] {
  const fx = toneEffect(question, tone);
  const tags: { text: string; tone: 'up' | 'down' | 'risk' }[] = [];
  if (fx.board) tags.push({ text: `Directiva ${fx.board > 0 ? '▲' : '▼'}`, tone: fx.board > 0 ? 'up' : 'down' });
  tags.push({ text: `Afición ${fx.followers >= 5000 ? '▲▲' : '▲'}`, tone: 'up' });
  if (fx.morale) tags.push({ text: `${question.spicy === 'COMPANERO' ? names.COMPANERO : names.PILOTO} ▲`, tone: 'up' });
  if (fx.pique) tags.push({ text: `Pique con ${names.RIVAL}`, tone: 'risk' });
  return tags;
}

/** ¿Es un estado de prensa válido (al leer una partida)? Solo preguntas del banco. */
export function isPressState(value: unknown): value is PressState {
  if (!value || typeof value !== 'object') return false;
  const state = value as PressState;
  const known = (ids: unknown) => Array.isArray(ids) && ids.every(id => typeof id === 'string' && questionById(id));
  if (!Array.isArray(state.log) || !state.log.every(r => r && Number.isInteger(r.year) && Number.isInteger(r.round) && known(r.questions)
    && Array.isArray(r.answers) && r.answers.length === r.questions.length && r.answers.every(t => PRESS_TONES.includes(t)) && typeof r.headline === 'string')) return false;
  const p = state.pending;
  if (p !== undefined && !(p && Number.isInteger(p.year) && Number.isInteger(p.round) && known(p.questions) && p.names && typeof p.names.EQUIPO === 'string'
    && Array.isArray(p.driverIds) && p.driverIds.length === 2 && typeof p.rivalId === 'string')) return false;
  const k = state.pique;
  return k === undefined || Boolean(k && Number.isInteger(k.year) && Number.isInteger(k.round) && typeof k.rivalId === 'string' && typeof k.rival === 'string');
}
