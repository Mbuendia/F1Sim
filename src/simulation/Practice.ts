// [T4.13] Entrenamientos libres, resueltos sin pista (como la clasificación). Cada piloto hace un programa:
//  · buscar el setup: acota el setup más rápido a unos pocos candidatos (nunca dice cuál es);
//  · tanda larga: estima la vida de cada neumático de seco, con un margen;
//  · simulación de clasificación: sitúa su ritmo a una vuelta frente a los demás, con un margen.
// Los libres suman kilómetros a los componentes y gastan juegos de neumáticos, que llegan usados a la carrera (para
// todos). Los rivales también los hacen y afinan su setup: dejan de correr con el setup neutro (decisión de R49).
// Todas las cifras son diseño del juego. Reproducible con semilla; lo aprendido sale de vueltas de referencia del motor
// (`lapTable`), no del resultado de la carrera.
// [GP3, 11/12/2026] Los libres van sesión a sesión (FP1, FP2 y FP3; una en la sprint), cada una con el programa de cada
// piloto y un juego gastado según el programa. Buscar el setup deja montado un ajuste un punto más cerca del ideal (el
// más rápido de la tabla del motor, que nunca se enseña) y el ingeniero dice hacia dónde mover los ajustes que conoce;
// el coste de estar lejos es el del motor (no se añade nada). La tanda larga mide la vida real del compuesto elegido y
// deja los otros estimados con margen; el plan de la carrera profesional usa esas vidas. La simulación de clasificación
// cuenta con el setup que lleva cada coche, y la gráfica de ritmo estrecha los equipos espiados.
import { TYRE_CURVES, tyreLifeLaps, withTyreShapes } from '../data/tyreCurves';
import { mulberry32, streamSeed } from './Random';
import { NEUTRAL_SETUP, SETUP_RANGE, normalizeSetup } from './Setup';
import type { CarSetup } from './Setup';
import { optimizeStrategy, shapeLossSec } from './StrategyOptimizer';
import type { Strategy } from './StrategyOptimizer';
import { ALLOCATION, allocationSets } from './TireInventory';
import type { TireSet } from './TireInventory';
import { TireModel } from './TireModel';
import type { CompoundCurve } from './TyreCurves';
import type { TireCompound } from '../types/f1';
import type { SpyReport } from './Spy';

export const PRACTICE_PROGRAMS = ['setup', 'tanda-larga', 'clasificacion'] as const;
export type PracticeProgram = typeof PRACTICE_PROGRAMS[number];
export const PROGRAM_LABEL: Record<PracticeProgram, string> = { setup: 'Buscar el setup', 'tanda-larga': 'Tanda larga', clasificacion: 'Simulación de clasificación' };
export const PROGRAM_EFFECT: Record<PracticeProgram, string> = {
  setup: 'Acerca el reglaje al ideal: deja montado un ajuste mejor y el ingeniero te dice el resto.',
  'tanda-larga': 'Mide la degradación real de un compuesto con tu coche.',
  clasificacion: 'Tu puesto probable a una vuelta; el margen se estrecha en cada sesión.',
};

export type SlickCompound = 'soft' | 'medium' | 'hard';
export const SLICKS: SlickCompound[] = ['soft', 'medium', 'hard'];
const KEYS: (keyof CarSetup)[] = ['wing', 'stiffness', 'gearing'];

export const PRACTICE = {
  /** Sesiones de libres: tres en un fin de semana normal y una en uno sprint. */
  SESSIONS: { normal: 3, sprint: 1 },
  LAPS_PER_SESSION: 22,
  /** Vueltas de los rivales en la tabla de cada sesión, según su programa: las de en medio y cuánto se apartan. */
  RIVAL_LAPS: { setup: [22, 5], 'tanda-larga': [27, 5], clasificacion: [18, 4] } as Record<PracticeProgram, [number, number]>,
  /** Candidatos de setup que quedan tras 1, 2 o 3 sesiones buscándolo; el simulador (nivel 1 a 5) quita hasta dos. */
  SETUP_CANDIDATES: { 1: 7, 2: 5, 3: 4 } as Record<number, number>,
  SETUP_MIN_CANDIDATES: 2,
  /** [GP3] Margen de la vida estimada (vueltas) según las tandas largas hechas (0: sin ninguna). */
  LIFE_MARGIN_LAPS: { 0: 6, 1: 4, 2: 3, 3: 2 } as Record<number, number>,
  /** Margen del puesto estimado según las simulaciones de clasificación hechas. */
  RANK_MARGIN: { 1: 4, 2: 3, 3: 2 } as Record<number, number>,
  /** Juegos que gastan los rivales en sus libres (sus programas, en `RIVAL_PROGRAMS`), según las sesiones. */
  TYRE_USE: { 3: { soft: 1, medium: 1, hard: 1 }, 1: { soft: 0, medium: 1, hard: 0 } } as Record<number, Record<SlickCompound, number>>,
  SET_LAPS: 12,
  /** Los rivales eligen entre sus candidatos; con esta probabilidad dan con el mejor. */
  RIVAL_BEST_CHANCE: 0.5,
  /** [GP3] Juego que gasta cada programa (la tanda larga, el elegido; si no se elige, medio). */
  PROGRAM_TYRE: { setup: 'soft', clasificacion: 'soft', 'tanda-larga': 'medium' } as Record<PracticeProgram, SlickCompound>,
  /** [GP3] Programa y juego de los rivales en cada sesión. */
  RIVAL_PROGRAMS: {
    3: [['setup', 'medium'], ['tanda-larga', 'hard'], ['clasificacion', 'soft']],
    1: [['setup', 'medium']],
  } as Record<number, [PracticeProgram, SlickCompound][]>,
  /** [GP3] Cuánto se aleja la mejor vuelta de cada programa de la de referencia (s: depósito y empuje). */
  PROGRAM_PACE: { setup: 0.5, 'tanda-larga': 1.8, clasificacion: -0.8 } as Record<PracticeProgram, number>,
  /** [GP3] Diferencia de cada compuesto con el medio si el circuito no tiene curva (s). */
  COMPOUND_PACE: { soft: -0.5, medium: 0, hard: 0.4 } as Record<SlickCompound, number>,
  /** [GP3] Ruido de la mejor vuelta de cada sesión (s, a cada lado). */
  LAP_NOISE: 0.15,
  /** [GP3] Gráfica de ritmo a una vuelta: margen de los equipos no espiados (s, a cada lado) según las sesiones hechas. */
  PACE_BAND: { 0: 0.45, 1: 0.35, 2: 0.3, 3: 0.25 } as Record<number, number>,
  /** [GP3] Margen de tu equipo y de los espiados (s, a cada lado). */
  PACE_BAND_OWN: 0.03,
  PACE_BAND_SPY: { 'a-fondo': 0.03, basico: 0.1 } as Record<string, number>,
  /** [GP3] Ritmo en tanda larga: vueltas que promedia (con medio) y lo que pesa el depósito (s por vuelta). */
  LONG_RUN_LAPS: 12,
  LONG_RUN_FUEL_SEC: 1.2,
};

export interface SetupLap { setup: CarSetup; lapSec: number }
export interface PracticeDriver {
  driverId: string;
  code: string;
  teamId: string;
  /** Nivel del simulador de su equipo (1 a 5). */
  simulatorLevel: number;
  /** Vuelta de referencia del motor con cada setup posible. */
  lapTable: SetupLap[];
  /** Desgaste propio del coche respecto a la referencia (1 = el de referencia). */
  tyreWear: number;
  /** [T4.5] Vueltas o puestos de margen que quita su jefe de estrategia (negativo: los añade). */
  strategyBonus?: number;
  /** [MD16] Vueltas de margen que quitan a la vida estimada de los neumáticos los días de test de la pretemporada. */
  tyreBonus?: number;
}

export interface PracticeLearning {
  driverId: string;
  /** Programa de la última sesión hecha. */
  program: PracticeProgram;
  laps: number;
  /** Buscar el setup: el más rápido está entre estos, sin decir cuál; ordenados por carga, rigidez y cambio. */
  setupCandidates?: CarSetup[];
  /** [GP3] Sesiones buscando el setup. */
  setupSessions?: number;
  /** Tanda larga: vida de cada neumático de seco (la medida, exacta; las demás, estimadas) y margen de las estimadas. */
  tyreLife?: Record<SlickCompound, number>;
  tyreLifeMargin?: number;
  /** [GP3] Tandas largas hechas y compuestos medidos, en orden. */
  longRuns?: number;
  measured?: SlickCompound[];
  /** Simulación de clasificación: puesto estimado, su margen y distancia al mejor (s). */
  paceRank?: number;
  paceRankMargin?: number;
  paceGapSec?: number;
  /** [GP3] Simulaciones de clasificación hechas. */
  qualiSessions?: number;
}

/** [GP3] Mejor vuelta de cada coche en una sesión. */
export interface PracticeSessionTime { driverId: string; code: string; lapSec: number; laps: number; compound: SlickCompound; program: PracticeProgram }
/** [GP3] Ajuste que deja montado una sesión de setup. */
export interface SetupMove { from: CarSetup; to: CarSetup; fitFrom: number; fitTo: number }
/** [GP3] Lo medido en una tanda larga: vida y degradación por vuelta, y la que se esperaba antes. */
export interface LongRunMeasure { compound: SlickCompound; lifeLaps: number; degPerLap: number; expectedDegPerLap: number }
/** [GP3] Lo que pasó en cada sesión. */
export interface PracticeSessionLog {
  session: number;
  programs: Record<string, PracticeProgram>;
  times: PracticeSessionTime[];
  moves: Record<string, SetupMove>;
  measured: Record<string, LongRunMeasure>;
  ranks: Record<string, { rank: number; margin: number; gapSec: number }>;
}
/** [GP3] Plan aceptado en el debrief («Usar este plan»): neumático de salida y paradas. */
export interface PlanSuggestion { compound: TireCompound; stops: { lap: number; compound: TireCompound }[] }

export interface PracticeResult {
  round: number;
  seed: number;
  /** Sesiones del fin de semana (3, o 1 en la sprint). */
  sessions: number;
  learning: Record<string, PracticeLearning>;
  /** Setup con el que corre cada rival después de sus libres. */
  rivalSetups: Record<string, CarSetup>;
  /** Juegos gastados por cada piloto (todos) y kilómetros hechos por cada coche. */
  tyreUse: Record<string, Record<SlickCompound, number>>;
  km: Record<string, number>;
  /** [V9] Informes de espionaje encargados en esta ronda. */
  spy?: SpyReport[];
  /** [GP3] Circuito. */
  circuitId?: string;
  /** [GP3] Sesiones hechas (sin el dato, las de unos libres de antes: todas). */
  done?: number;
  log?: PracticeSessionLog[];
  /** [GP3] Setup de los pilotos del jugador al acabar la última sesión. */
  setups?: Record<string, CarSetup>;
  /** [GP3] Vuelta del motor de los pilotos del jugador con cada setup (en el orden de `allSetups`). */
  tables?: Record<string, number[]>;
  /** [GP3] Vuelta a una vuelta de cada coche con el setup que lleva. */
  pace?: Record<string, number>;
  /** [GP3] Plan aceptado en el debrief. */
  plan?: PlanSuggestion;
  /** [GP4] Plan de cada piloto guardado desde el debrief («Ver el plan de carrera» → «Guardar el plan»). */
  plans?: Record<string, PlanSuggestion>;
}

export interface PracticeInput {
  round: number;
  seed: number;
  sprintWeekend: boolean;
  lapLengthMeters: number;
  /** [ES1] Circuito: la vida de los neumáticos es la medida en él (sin él, la media). */
  circuitId?: string;
  drivers: PracticeDriver[];
  /** Programa de cada piloto del jugador; los demás son rivales y buscan el setup. */
  programs: Record<string, PracticeProgram>;
  /** [GP3] Compuesto de la tanda larga de cada piloto del jugador (si no, medio). */
  compounds?: Record<string, SlickCompound>;
  /**
   * [GP3] Setup que llevan los pilotos del jugador. Sin él siguen con el que dejó la sesión anterior (o el neutro), y la
   * simulación de clasificación compara a todos con su mejor setup (como en T4.13).
   */
  setups?: Record<string, CarSetup>;
}

/** Todos los setups posibles, en orden estable. */
export function allSetups(): CarSetup[] {
  const list: CarSetup[] = [];
  for (let wing = SETUP_RANGE.wing.min; wing <= SETUP_RANGE.wing.max; wing++)
    for (let stiffness = SETUP_RANGE.stiffness.min; stiffness <= SETUP_RANGE.stiffness.max; stiffness++)
      for (let gearing = SETUP_RANGE.gearing.min; gearing <= SETUP_RANGE.gearing.max; gearing++) list.push({ wing, stiffness, gearing });
  return list;
}

const sameSetup = (a: CarSetup, b: CarSetup) => a.wing === b.wing && a.stiffness === b.stiffness && a.gearing === b.gearing;
const bySetup = (a: CarSetup, b: CarSetup) => a.wing - b.wing || a.stiffness - b.stiffness || a.gearing - b.gearing;
const fastest = (table: SetupLap[]) => [...table].sort((a, b) => a.lapSec - b.lapSec || bySetup(a.setup, b.setup));
const round3 = (value: number) => Math.round(value * 1000) / 1000;
const lapWith = (table: SetupLap[], setup: CarSetup) => table.find(entry => sameSetup(entry.setup, setup))?.lapSec ?? fastest(table)[0]?.lapSec ?? Infinity;

/** Candidatos de setup de un piloto: los más rápidos de su tabla, tantos como dejen las sesiones de setup y su simulador. */
export function setupCandidates(driver: PracticeDriver, sessions: number): CarSetup[] {
  const base = PRACTICE.SETUP_CANDIDATES[Math.min(3, Math.max(1, sessions))];
  const count = Math.max(PRACTICE.SETUP_MIN_CANDIDATES, base - Math.floor((Math.max(1, Math.min(5, driver.simulatorLevel)) - 1) / 2));
  return fastest(driver.lapTable).slice(0, count).map(entry => entry.setup).sort(bySetup);
}

/** [GP3] Acierto de un setup (0 a 100 %): 100 el ideal (el más rápido de la tabla), 0 el peor, en proporción a la vuelta. */
export function setupFit(table: SetupLap[], setup: CarSetup): number {
  if (table.length === 0) return 0;
  const laps = table.map(entry => entry.lapSec), best = Math.min(...laps), worst = Math.max(...laps);
  if (worst - best < 1e-9) return 100;
  return Math.round(100 * (worst - lapWith(table, normalizeSetup(setup))) / (worst - best));
}

/** [GP3] Lo que se pierde por vuelta con un setup frente al ideal (s). */
export function setupLossSec(table: SetupLap[], setup: CarSetup): number {
  if (table.length === 0) return 0;
  return lapWith(table, normalizeSetup(setup)) - Math.min(...table.map(entry => entry.lapSec));
}

/** [GP3] Lo que deja montado una sesión de setup: un ajuste un punto, el que más gana; si ninguno gana, el mismo setup. */
export function setupStep(table: SetupLap[], setup: CarSetup): CarSetup {
  const from = normalizeSetup(setup), now = lapWith(table, from);
  let best: CarSetup = from, bestLap = now;
  for (const key of KEYS) for (const d of [-1, 1]) {
    const value = from[key] + d;
    if (value < SETUP_RANGE[key].min || value > SETUP_RANGE[key].max) continue;
    const move = { ...from, [key]: value }, lap = lapWith(table, move);
    if (lap < bestLap - 1e-9) { best = move; bestLap = lap; }
  }
  return { ...best };
}

/** [GP3] Pista del ingeniero sobre un ajuste: si lo sabe, a qué valor ir y cuánto falta. */
export interface SetupHint { key: keyof CarSetup; label: string; known: boolean; target?: number; delta?: number; text: string }

const HINT_NAME: Record<keyof CarSetup, { label: string; noun: string }> = {
  wing: { label: 'Carga', noun: 'la carga' },
  stiffness: { label: 'Rigidez', noun: 'la rigidez' },
  gearing: { label: 'Cambio', noun: 'el cambio' },
};
const points = (n: number) => (n === 1 ? 'un punto' : `${n} puntos`);

/**
 * [GP3] Lo que dice el ingeniero de cada ajuste: lo sabe si todos los candidatos que quedan coinciden en él (entonces es
 * el valor del ideal); si no, «aún no lo sabemos».
 */
export function setupHints(candidates: CarSetup[] | undefined, setup: CarSetup): SetupHint[] {
  const list = candidates ?? [], now = normalizeSetup(setup);
  return KEYS.map(key => {
    const { label, noun } = HINT_NAME[key];
    const known = list.length > 0 && list.every(c => c[key] === list[0][key]);
    if (!known) return { key, label, known, text: `${label}: aún no lo sabemos` };
    const target = list[0][key], delta = target - now[key];
    const gear = key === 'gearing' ? (delta > 0 ? ' (más corto)' : ' (más largo)') : '';
    const text = delta === 0 ? `${label}: está bien` : `${delta > 0 ? 'Sube' : 'Baja'} ${points(Math.abs(delta))} ${noun}${gear}`;
    return { key, label, known, target, delta, text };
  });
}

/** [GP3] Sesiones hechas (unos libres de antes de GP3 se dan por hechos). */
export const sessionsDone = (result: PracticeResult) => result.done ?? result.sessions;
/** [GP3] Sesiones que quedan. */
export const remainingSessions = (result: PracticeResult) => Math.max(0, result.sessions - sessionsDone(result));

/** [GP3] La tabla de un piloto del jugador, como quedó guardada. */
export function storedTable(result: PracticeResult | null | undefined, driverId: string): SetupLap[] {
  const laps = result?.tables?.[driverId];
  if (!laps) return [];
  const list = allSetups();
  return laps.map((lapSec, i) => ({ setup: list[i], lapSec }));
}

/** Pérdida de una curva a una edad del neumático (s frente a su mejor vuelta), como la cuenta el estratega (hasta la caída). */
export function curveLossAt(curve: CompoundCurve, age: number): number {
  if (curve.shape?.length) return shapeLossSec(curve, age);
  return Math.max(0, age - curve.flatLaps) * curve.degPerLap;
}

/** [GP3] Ritmo en tanda larga con medio: la vuelta a una vuelta, el depósito y lo que gasta el neumático de media. */
export function longRunPace(lapSec: number, circuitId: string | undefined, tyreWear = 1): number {
  const curves = circuitId ? TYRE_CURVES[circuitId]?.compounds : undefined;
  const medium = curves ? withTyreShapes(curves, circuitId!).medium : null;
  let loss = 0;
  if (medium) for (let age = 1; age <= PRACTICE.LONG_RUN_LAPS; age++) loss += curveLossAt(medium, age);
  return round3(lapSec + PRACTICE.LONG_RUN_FUEL_SEC + (loss / PRACTICE.LONG_RUN_LAPS) * Math.max(0.5, tyreWear));
}

const realLife = (compound: SlickCompound, circuitId: string | undefined, tyreWear: number) => tyreLifeLaps(compound, circuitId) / Math.max(0.5, tyreWear);
const compoundPace = (compound: SlickCompound, circuitId?: string) => {
  const curves = circuitId ? TYRE_CURVES[circuitId]?.compounds : undefined;
  return curves ? curves[compound].bestLapSec - curves.medium.bestLapSec : PRACTICE.COMPOUND_PACE[compound];
};

/** Vueltas que da un rival en una sesión: cada uno las suyas, alrededor de las de su programa (solo para la tabla de tiempos: el desgaste de sus piezas va por sesión, como siempre). */
function rivalLaps(seed: number, round: number, session: number, driverId: string, program: PracticeProgram): number {
  const [middle, spread] = PRACTICE.RIVAL_LAPS[program];
  return middle + Math.round((mulberry32(streamSeed(seed, `vueltas-${round}-${session}-${driverId}`))() * 2 - 1) * spread);
}

/**
 * [GP3] Una sesión de libres: la siguiente a `previous` (o la FP1). Hechas todas, devuelve `previous` tal cual. Los
 * pilotos con programa son del jugador; los demás hacen el de los rivales para esa sesión.
 */
export function runPracticeSession(input: PracticeInput, previous: PracticeResult | null): PracticeResult {
  const prev = previous && previous.round === input.round ? previous : null;
  if (prev && remainingSessions(prev) === 0) return prev;
  const sessions = prev?.sessions ?? (input.sprintWeekend ? PRACTICE.SESSIONS.sprint : PRACTICE.SESSIONS.normal);
  const session = (prev ? sessionsDone(prev) : 0) + 1;
  const seed = prev?.seed ?? input.seed, circuitId = prev?.circuitId ?? input.circuitId;
  const rivalPlan = PRACTICE.RIVAL_PROGRAMS[sessions] ?? PRACTICE.RIVAL_PROGRAMS[1];
  const [rivalProgram, rivalTyre] = rivalPlan[Math.min(rivalPlan.length, session) - 1];
  const totalKm = Math.round(session * PRACTICE.LAPS_PER_SESSION * input.lapLengthMeters / 100) / 10;
  const learning: PracticeResult['learning'] = Object.fromEntries(Object.entries(prev?.learning ?? {}).map(([id, entry]) => [id, structuredClone(entry)]));
  const rivalSetups: PracticeResult['rivalSetups'] = { ...prev?.rivalSetups };
  const tyreUse: PracticeResult['tyreUse'] = {}, setups: Record<string, CarSetup> = {}, tables: Record<string, number[]> = { ...prev?.tables };
  const log: PracticeSessionLog = { session, programs: {}, times: [], moves: {}, measured: {}, ranks: {} };
  const players = input.drivers.filter(driver => input.programs[driver.driverId]);
  const order = allSetups();
  // [ES1] Vida real de cada compuesto en el circuito de la sesión con el coche de cada piloto (la caída medida).
  const lifeOf = (compound: SlickCompound, driver: PracticeDriver) => tyreLifeLaps(compound, input.circuitId) / Math.max(0.5, driver.tyreWear);

  // Rivales: buscan el setup toda la semana y montan uno de los candidatos que les quedan.
  for (const driver of input.drivers) {
    if (input.programs[driver.driverId]) continue;
    const rng = mulberry32(streamSeed(seed, `libres-${input.round}-${session}-${driver.driverId}`));
    const candidates = setupCandidates(driver, session), best = fastest(driver.lapTable)[0]?.setup ?? { ...NEUTRAL_SETUP };
    const others = candidates.filter(candidate => !sameSetup(candidate, best));
    rivalSetups[driver.driverId] = rng() < PRACTICE.RIVAL_BEST_CHANCE || others.length === 0 ? best : others[Math.floor(rng() * others.length)];
  }

  // Pilotos del jugador: el setup que llevan y, en una sesión de setup, el ajuste que deja montado.
  for (const driver of players) {
    const id = driver.driverId, program = input.programs[id];
    const from = normalizeSetup(input.setups?.[id] ?? prev?.setups?.[id] ?? NEUTRAL_SETUP);
    tables[id] = order.map(setup => round3(lapWith(driver.lapTable, setup)));
    if (program === 'setup') {
      const to = setupStep(driver.lapTable, from);
      setups[id] = to;
      log.moves[id] = { from, to, fitFrom: setupFit(driver.lapTable, from), fitTo: setupFit(driver.lapTable, to) };
    } else setups[id] = from;
  }

  // Vuelta a una vuelta de cada coche con el setup que lleva.
  const pace = Object.fromEntries(input.drivers.map(driver => [driver.driverId,
    round3(lapWith(driver.lapTable, input.programs[driver.driverId] ? setups[driver.driverId] : rivalSetups[driver.driverId]))]));
  // La simulación de clasificación: con el setup de cada uno, o con el mejor de todos si no se dan los setups.
  const qualiLap = (driver: PracticeDriver) => (input.setups ? pace[driver.driverId] : fastest(driver.lapTable)[0]?.lapSec ?? Infinity);
  const ranking = [...input.drivers].sort((a, b) => qualiLap(a) - qualiLap(b) || a.driverId.localeCompare(b.driverId));

  for (const driver of input.drivers) {
    const id = driver.driverId, program = input.programs[id] ?? rivalProgram;
    const compound: SlickCompound = input.programs[id]
      ? (program === 'tanda-larga' ? input.compounds?.[id] ?? PRACTICE.PROGRAM_TYRE['tanda-larga'] : PRACTICE.PROGRAM_TYRE[program])
      : rivalTyre;
    const before = prev?.tyreUse[id] ?? { soft: 0, medium: 0, hard: 0 };
    tyreUse[id] = { ...before, [compound]: before[compound] + 1 };
    const noise = mulberry32(streamSeed(seed, `vuelta-${input.round}-${session}-${id}`))() * 2 - 1;
    log.times.push({ driverId: id, code: driver.code, compound, program, laps: input.programs[id] ? PRACTICE.LAPS_PER_SESSION : rivalLaps(seed, input.round, session, id, program), lapSec: round3(pace[id] + PRACTICE.PROGRAM_PACE[program] + compoundPace(compound, circuitId) + noise * PRACTICE.LAP_NOISE) });
    if (!input.programs[id]) continue;

    // Lo que aprende cada piloto del jugador, sumado a lo de las sesiones anteriores.
    log.programs[id] = program;
    const entry: PracticeLearning = learning[id] ?? { driverId: id, program, laps: 0 };
    entry.program = program;
    entry.laps += PRACTICE.LAPS_PER_SESSION;
    if (program === 'setup') {
      entry.setupSessions = (entry.setupSessions ?? 0) + 1;
      entry.setupCandidates = setupCandidates(driver, entry.setupSessions);
    } else if (program === 'tanda-larga') {
      const expected = entry.tyreLife?.[compound];
      entry.longRuns = (entry.longRuns ?? 0) + 1;
      entry.measured = [...new Set([...(entry.measured ?? []), compound])];
      const margin = Math.max(1, PRACTICE.LIFE_MARGIN_LAPS[Math.min(3, entry.longRuns)] - (driver.strategyBonus ?? 0) - (driver.tyreBonus ?? 0));
      entry.tyreLifeMargin = margin;
      // Lo medido es la vida real del coche; lo estimado se desvía de ella, siempre dentro del margen que se anuncia.
      entry.tyreLife = Object.fromEntries(SLICKS.map(c => {
        const real = lifeOf(c, driver);
        if (entry.measured!.includes(c)) return [c, Math.max(1, Math.round(real))];
        const u = mulberry32(streamSeed(seed, `vida-${input.round}-${id}-${c}`))() * 2 - 1;
        return [c, Math.max(1, Math.round(real + u * margin))];
      })) as Record<SlickCompound, number>;
      const curve = circuitId ? TYRE_CURVES[circuitId]?.compounds[compound] : undefined;
      const deg = curve ? curve.degPerLap * Math.max(0.5, driver.tyreWear) : 0, real = lifeOf(compound, driver);
      log.measured[id] = { compound, lifeLaps: entry.tyreLife[compound], degPerLap: round3(deg), expectedDegPerLap: round3(expected ? deg * real / expected : deg) };
    } else {
      entry.qualiSessions = (entry.qualiSessions ?? 0) + 1;
      const margin = Math.max(1, PRACTICE.RANK_MARGIN[Math.min(3, entry.qualiSessions)] - (driver.strategyBonus ?? 0));
      const real = ranking.findIndex(other => other.driverId === id) + 1;
      const u = mulberry32(streamSeed(seed, `ritmo-${input.round}-${session}-${id}`))() * 2 - 1;
      entry.paceRankMargin = margin;
      entry.paceRank = Math.max(1, Math.min(input.drivers.length, real + Math.round(u * margin)));
      entry.paceGapSec = Math.round((qualiLap(driver) - qualiLap(ranking[0])) * 100) / 100;
      log.ranks[id] = { rank: entry.paceRank, margin, gapSec: entry.paceGapSec };
    }
    learning[id] = entry;
  }
  log.times.sort((a, b) => a.lapSec - b.lapSec || a.driverId.localeCompare(b.driverId));

  return {
    round: input.round, seed, sessions, learning, rivalSetups, tyreUse,
    km: Object.fromEntries(input.drivers.map(driver => [driver.driverId, totalKm])),
    ...(prev?.spy ? { spy: prev.spy } : {}), ...(prev?.plan ? { plan: prev.plan } : {}), ...(prev?.plans ? { plans: prev.plans } : {}),
    ...(circuitId ? { circuitId } : {}), done: session, log: [...(prev?.log ?? []), log], setups: { ...prev?.setups, ...setups }, tables, pace,
  };
}

/** Las sesiones de libres que quedan, todas con los mismos programas (los del jugador, con lo que diga `input`). */
export function runPractice(input: PracticeInput, previous: PracticeResult | null = null): PracticeResult {
  let result = runPracticeSession(input, previous);
  while (remainingSessions(result) > 0) result = runPracticeSession(input, result);
  return result;
}

/**
 * [GP3] Vida de cada compuesto que usa el plan frente a la real (1 = la real): lo medido en una tanda larga, tal cual;
 * lo estimado, como lo enseña el ingeniero; sin tanda larga, una estimación con el margen más ancho (igual para la misma
 * partida, con `seed`).
 */
export function practiceLifeFactors(circuitId: string, practice: PracticeResult | null | undefined, driverId: string, seed: number, tyreWear = 1): Record<SlickCompound, number> {
  const learned = practice?.learning?.[driverId];
  return Object.fromEntries(SLICKS.map(c => {
    const real = realLife(c, circuitId, tyreWear);
    if (learned?.measured?.includes(c)) return [c, 1];
    if (learned?.tyreLife?.[c]) return [c, learned.tyreLife[c] / real];
    const u = mulberry32(streamSeed(seed, `vida-${circuitId}-${driverId}-${c}`))() * 2 - 1;
    return [c, Math.max(1, Math.round(real + u * PRACTICE.LIFE_MARGIN_LAPS[0])) / real];
  })) as Record<SlickCompound, number>;
}

/**
 * [GP3] Curvas con otra vida: una vida más larga estira la curva (la caída llega más tarde y degrada menos por vuelta); la
 * forma real se estira como lo hace el desgaste de cada coche en el plan (`shapeScale`, MD31).
 */
export function scaleCurves<T extends CompoundCurve>(curves: Record<SlickCompound, T>, factors: Partial<Record<SlickCompound, number>>): Record<SlickCompound, T> {
  return Object.fromEntries(SLICKS.map(c => {
    const k = curves[c], f = factors[c] ?? 1;
    if (Math.abs(f - 1) < 1e-9) return [c, k];
    const flatLaps = Math.round(k.flatLaps * f);
    return [c, { ...k, flatLaps, cliffLap: Math.max(flatLaps + 1, Math.round(k.cliffLap * f)), degPerLap: k.degPerLap / f, ...(k.shape ? { shapeScale: (k.shapeScale ?? 1) / f } : {}) }];
  })) as Record<SlickCompound, T>;
}

/** [GP3] Plan del debrief: el del estratega con las curvas de los libres, desde el puesto probable. */
export function debriefPlan(input: { circuitId: string; totalLaps: number; practice: PracticeResult | null | undefined; driverId: string; seed: number; tyreWear?: number; inventory?: Parameters<typeof optimizeStrategy>[0]['inventory'] }): { curves: Record<SlickCompound, CompoundCurve>; grid: number; factors: Record<SlickCompound, number>; best: Strategy | null } {
  const base = TYRE_CURVES[input.circuitId]?.compounds;
  const factors = practiceLifeFactors(input.circuitId, input.practice, input.driverId, input.seed, input.tyreWear ?? 1);
  const grid = input.practice?.learning?.[input.driverId]?.paceRank ?? 10;
  if (!base) return { curves: {} as Record<SlickCompound, CompoundCurve>, grid, factors, best: null };
  const curves = scaleCurves(base, factors);
  const best = optimizeStrategy({ circuitId: input.circuitId, totalLaps: input.totalLaps, curves, gridPosition: grid, ...(input.inventory ? { inventory: input.inventory } : {}) }).best;
  return { curves, grid, factors, best };
}

/** [GP3] Un informe de espionaje con el ritmo de cada piloto espiado, a una vuelta y en tanda larga, con el setup del informe. */
export function withSpyPace(report: SpyReport, tables: Record<string, SetupLap[]>, circuitId: string | undefined, wear: Record<string, number>): SpyReport {
  const ids = Object.keys(report.setups).filter(id => tables[id]?.length);
  const paceSec = Object.fromEntries(ids.map(id => [id, lapWith(tables[id], report.setups[id])]));
  return { ...report, paceSec, longRunSec: Object.fromEntries(ids.map(id => [id, longRunPace(paceSec[id], circuitId, wear[id] ?? 1)])) };
}

/** [GP3] Fila de la gráfica «Ritmo a una vuelta»: lo más probable y su margen, por equipo. */
export interface PaceRow { teamId: string; kind: 'propio' | 'a-fondo' | 'basico' | 'estimado'; centerSec: number; lowSec: number; highSec: number; longRunSec?: number }

/** [GP3] Ritmo a una vuelta de cada equipo: el tuyo y los espiados, estrechos; los demás, con el margen de las sesiones. */
export function paceChart(input: { practice: PracticeResult; reports?: SpyReport[]; teamOf: Record<string, string>; playerTeamId: string }): PaceRow[] {
  const { practice, teamOf } = input, pace = practice.pace ?? {};
  const teams = [...new Set(Object.values(teamOf))];
  const done = sessionsDone(practice);
  const rows = teams.flatMap((teamId): PaceRow[] => {
    const ids = Object.keys(teamOf).filter(id => teamOf[id] === teamId && Number.isFinite(pace[id]));
    if (ids.length === 0) return [];
    const truth = Math.min(...ids.map(id => pace[id]));
    if (teamId === input.playerTeamId) return [{ teamId, kind: 'propio', centerSec: truth, lowSec: truth - PRACTICE.PACE_BAND_OWN, highSec: truth + PRACTICE.PACE_BAND_OWN }];
    const reports = (input.reports ?? []).filter(r => r.teamId === teamId && r.round === practice.round && r.paceSec && Object.keys(r.paceSec).length > 0);
    const report = reports.find(r => r.exact) ?? reports[0];
    if (report) {
      const center = Math.min(...Object.values(report.paceSec!)), half = PRACTICE.PACE_BAND_SPY[report.level] ?? PRACTICE.PACE_BAND_SPY.basico;
      return [{ teamId, kind: report.exact ? 'a-fondo' : 'basico', centerSec: center, lowSec: center - half, highSec: center + half, longRunSec: Math.min(...Object.values(report.longRunSec ?? {})) }];
    }
    const half = PRACTICE.PACE_BAND[Math.min(3, done)];
    const u = mulberry32(streamSeed(practice.seed, `grafica-${practice.round}-${teamId}`))() * 2 - 1;
    const center = truth + u * half * 0.6;
    return [{ teamId, kind: 'estimado', centerSec: center, lowSec: center - half, highSec: center + half }];
  });
  return rows.sort((a, b) => a.centerSec - b.centerSec || a.teamId.localeCompare(b.teamId));
}

/** Juegos de cada piloto al acabar los libres: la asignación normal con los gastados ya usados. */
export function practiceTyres(circuitId: string, tyreUse: PracticeResult['tyreUse']): Record<string, TireSet[]> {
  return Object.fromEntries(Object.entries(tyreUse).map(([driverId, used]) => {
    const sets = allocationSets(circuitId, ALLOCATION);
    for (const compound of SLICKS) {
      for (const set of sets.filter(candidate => candidate.compound === compound).slice(0, used[compound] ?? 0)) {
        set.state = 'usado';
        set.laps = PRACTICE.SET_LAPS;
        set.tires = usedPracticeTyre(compound, circuitId);
      }
    }
    return [driverId, sets];
  }));
}

/** Desgaste de una tanda de libres con un neumático (diseño del juego: proporcional a su vida de referencia). */
function usedPracticeTyre(compound: TireCompound, circuitId?: string) {
  const tires = TireModel.createFreshTire(compound);
  const worn = 100 * PRACTICE.SET_LAPS / (tyreLifeLaps(compound, circuitId) * 1.6);
  const health = Math.max(40, Math.round((100 - worn) * 10) / 10);
  return { ...tires, health, healthFL: health, healthFR: health, healthRL: health, healthRR: health };
}

/** Valida el resultado guardado de unos libres; null si no sirve. */
export function readPractice(data: unknown): PracticeResult | null {
  const value = data as PracticeResult | null;
  if (!value || typeof value !== 'object' || !Number.isInteger(value.round) || !Number.isInteger(value.sessions)) return null;
  if (!value.learning || !value.rivalSetups || !value.tyreUse || !value.km) return null;
  if (value.done !== undefined && (!Number.isInteger(value.done) || value.done < 1 || value.done > value.sessions)) return null;
  // [GP4] Los planes guardados por piloto: solo los que tienen forma de plan.
  if (value.plans === undefined) return value;
  const valid = (p: PlanSuggestion | undefined) => Boolean(p && typeof p.compound === 'string' && Array.isArray(p.stops) && p.stops.every(st => Number.isInteger(st?.lap) && typeof st?.compound === 'string'));
  const plans = Object.fromEntries(Object.entries(value.plans && typeof value.plans === 'object' ? value.plans : {}).filter(([, p]) => valid(p)));
  const rest: PracticeResult = { ...value };
  delete rest.plans;
  return Object.keys(plans).length ? { ...rest, plans } : rest;
}
