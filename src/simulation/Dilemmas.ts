/**
 * [MD4, 27/11/2026] Decisiones entre carreras del Desafío: tras cada Gran Premio puede salir un dilema del banco
 * (`src/data/dilemmas.ts`). Cuál sale depende de la semilla de la partida y de lo que ha pasado (cada dilema tiene su
 * condición), como mucho uno por ronda y sin repetir en la temporada. Sus efectos tocan el dinero (libro de cuentas),
 * el desarrollo (el primer proyecto en marcha), la confianza de la junta y el ánimo de cada piloto (nuevo: de 0 a 100,
 * empieza en 70; por debajo de 20 el piloto pide salir). La carrera profesional no usa nada de esto.
 */
import { DILEMMAS } from '../data/dilemmas';
import type { Dilemma, DilemmaCondition, DilemmaEffect, DilemmaOption } from '../data/dilemmas';
import type { BoardState } from './Board';
import type { DevelopmentProgram } from './Development';
import { charge, credit } from './Finance';
import type { FinanceState } from './Finance';
import { mulberry32 } from './Random';

/** Generador de la semilla, sin sus primeros números (con semillas parecidas salen casi iguales). */
function seeded(seed: number): () => number {
  const rng = mulberry32(seed >>> 0);
  for (let i = 0; i < 4; i++) rng();
  return rng;
}

export const DILEMMA_RULES = {
  /** Probabilidad de que salga un dilema tras un Gran Premio (si alguno cumple su condición): la base más lo que sube por
   *  cada ronda sin dilema, para que salga de media uno cada dos o tres rondas. */
  CHANCE_BASE: 0.05,
  CHANCE_STEP: 0.2,
  MORALE_START: 70,
  /** Por debajo de esto el piloto pide salir. */
  MORALE_OUT: 20,
  /** Por debajo de esto un piloto está de morros (condición «animoBajo»). */
  MORALE_LOW: 50,
  /** Saldo por debajo del que la directiva pide recortes (miles). */
  LOW_MONEY: 5000,
  /** Confianza por debajo de la que la directiva hace una visita. */
  LOW_BOARD: 40,
};

/** Lo que ha pasado, para saber qué dilemas pueden salir. */
export interface DilemmaContext {
  /** Puestos de tus dos pilotos en el Gran Premio (null si no acabaron clasificados) y sus puntos. */
  results: { position: number | null; points: number }[];
  balance: number;
  activeProjects: number;
  reserve: string | null;
  confidence: number;
  /** Ánimo de tus dos pilotos (A y B). */
  morale: [number, number];
}

/** Nombres que se ponen en los textos. */
export interface DilemmaNames { A: string; B: string; RIVAL: string; RESERVA: string }

export interface PendingDilemma { year: number; round: number; id: string; names: DilemmaNames; driverIds: [string, string] }
export interface DecisionRecord { year: number; round: number; id: string; option: string; /** Riesgos que salieron mal. */ hit: string[] }

export function dilemmaById(id: string): Dilemma | undefined {
  return DILEMMAS.find(dilemma => dilemma.id === id);
}

export function meets(when: DilemmaCondition, ctx: DilemmaContext): boolean {
  const scored = ctx.results.some(result => result.points > 0);
  switch (when) {
    case 'siempre': return true;
    case 'malaCarrera': return ctx.results.length === 2 && ctx.results.every(result => result.points === 0);
    case 'podio': return ctx.results.some(result => result.position !== null && result.position <= 3);
    case 'puntos': return scored;
    case 'proyecto': return ctx.activeProjects > 0;
    case 'pocoDinero': return ctx.balance < DILEMMA_RULES.LOW_MONEY;
    case 'reserva': return Boolean(ctx.reserve);
    case 'juntaBaja': return ctx.confidence < DILEMMA_RULES.LOW_BOARD;
    case 'animoBajo': return ctx.morale.some(value => value < DILEMMA_RULES.MORALE_LOW);
  }
}

/**
 * Dilema que sale tras ese Gran Premio (o null): con la semilla de esa ronda, entre los que cumplen su condición y no
 * han salido ya esa temporada; cuantas más rondas sin dilema, más probable. Los que dependen de lo que ha pasado pesan más que los de «siempre».
 */
export function pickDilemma(seed: number, ctx: DilemmaContext, usedThisSeason: string[], roundsSinceLast = 3): Dilemma | null {
  const rng = seeded(seed);
  if (rng() >= DILEMMA_RULES.CHANCE_BASE + DILEMMA_RULES.CHANCE_STEP * roundsSinceLast) return null;
  const options = DILEMMAS.filter(dilemma => !usedThisSeason.includes(dilemma.id) && meets(dilemma.when, ctx));
  if (!options.length) return null;
  const weights = options.map(dilemma => (dilemma.when === 'siempre' ? 1 : 2.5));
  let roll = rng() * weights.reduce((sum, w) => sum + w, 0);
  for (let i = 0; i < options.length; i++) { roll -= weights[i]; if (roll < 0) return options[i]; }
  return options[options.length - 1];
}

/** Pone los nombres en un texto del banco. */
export function fill(text: string, names: DilemmaNames): string {
  return text.replace(/\{(A|B|RIVAL|RESERVA)\}/g, (_, key: keyof DilemmaNames) => names[key]);
}

/** Efectos de una salida con los riesgos ya echados a suertes (con la semilla de la decisión). */
export function resolveOption(option: DilemmaOption, seed: number): { effects: DilemmaEffect[]; hit: string[] } {
  const rng = seeded(seed);
  const effects: DilemmaEffect[] = [], hit: string[] = [];
  const walk = (list: DilemmaEffect[]) => {
    for (const effect of list) {
      if (effect.kind !== 'riesgo') { effects.push(effect); continue; }
      if (rng() < effect.chance) { hit.push(effect.label); walk(effect.then); }
    }
  };
  walk(option.effects);
  return { effects, hit };
}

export interface DilemmaTarget {
  finance: FinanceState; board: BoardState; program: DevelopmentProgram; morale: Record<string, number>;
  teamId: string; driverIds: [string, string]; round: number; raceIndex: number;
}

const clamp = (value: number) => Math.max(0, Math.min(100, value));

export function moraleOf(morale: Record<string, number> | undefined, driverId: string): number {
  return morale?.[driverId] ?? DILEMMA_RULES.MORALE_START;
}

export function wantsOut(morale: number): boolean {
  return morale < DILEMMA_RULES.MORALE_OUT;
}

/** Aplica los efectos ya resueltos de una decisión. `reason` es el título del dilema, para el libro y la junta. */
export function applyEffects(target: DilemmaTarget, effects: DilemmaEffect[], reason: string): DilemmaTarget {
  let { finance, board, program, morale } = target;
  morale = { ...morale };
  for (const effect of effects) {
    if (effect.kind === 'dinero' && effect.amount !== 0) {
      const movement = { round: target.round, kind: 'decision' as const, label: `Decisión: ${reason}`, amount: Math.abs(effect.amount) };
      finance = effect.amount > 0 ? credit(finance, target.teamId, movement) : charge(finance, target.teamId, movement);
    } else if (effect.kind === 'junta' && effect.delta !== 0) {
      board = { ...board, confidence: clamp(board.confidence + effect.delta), history: [...board.history, { round: target.round, delta: effect.delta, reason: `Decisión: ${reason}` }].slice(-30) };
    } else if (effect.kind === 'animo') {
      const ids = effect.who === 'ambos' ? target.driverIds : [target.driverIds[effect.who === 'A' ? 0 : 1]];
      for (const id of ids) morale[id] = clamp(moraleOf(morale, id) + effect.delta);
    } else if (effect.kind === 'desarrollo') {
      const team = program.teams[target.teamId];
      const index = team?.projects.findIndex(project => !project.installed) ?? -1;
      if (team && index >= 0) {
        const project = team.projects[index];
        const shift = (race: number) => Math.max(target.raceIndex, race + effect.races);
        const moved = { ...project, readyRace: shift(project.readyRace), researchEndRace: Math.min(shift(project.researchEndRace), shift(project.readyRace)) };
        program = { ...program, teams: { ...program.teams, [target.teamId]: { ...team, projects: team.projects.map((p, i) => (i === index ? moved : p)) } } };
      }
    }
  }
  return { ...target, finance, board, program, morale };
}

/** Etiquetas de una salida para la pantalla: a quién contenta (▲) y a quién no (▼), el dinero y los riesgos. */
export function optionTags(option: DilemmaOption, names: DilemmaNames): { text: string; tone: 'up' | 'down' | 'even' | 'risk' }[] {
  const arrows = (n: number) => (Math.abs(n) >= 10 ? 2 : 1);
  const tags: { text: string; tone: 'up' | 'down' | 'even' | 'risk' }[] = [];
  for (const effect of option.effects) {
    if (effect.kind === 'dinero') tags.push({ text: `${effect.amount > 0 ? '+' : '−'}${(Math.abs(effect.amount) / 1000).toLocaleString('es-ES', { maximumFractionDigits: 2 })} M`, tone: effect.amount > 0 ? 'up' : 'down' });
    else if (effect.kind === 'junta') tags.push({ text: `Directiva ${(effect.delta > 0 ? '▲' : '▼').repeat(arrows(effect.delta))}`, tone: effect.delta > 0 ? 'up' : 'down' });
    else if (effect.kind === 'animo') {
      const who = effect.who === 'ambos' ? 'Pilotos' : names[effect.who];
      tags.push({ text: `${who} ${(effect.delta > 0 ? '▲' : '▼').repeat(arrows(effect.delta))}`, tone: effect.delta > 0 ? 'up' : 'down' });
    } else if (effect.kind === 'desarrollo') tags.push({ text: `Desarrollo ${effect.races < 0 ? '▲' : '▼'}`, tone: effect.races < 0 ? 'up' : 'down' });
    else tags.push({ text: effect.label, tone: 'risk' });
  }
  return tags;
}
