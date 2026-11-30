/**
 * [MD1, 26/11/2026] Modo Desafío: la partida empieza siempre en 2023 con el equipo elegido y sigue sin fin (después de
 * 2026, con el calendario de 2026 y el coche que evoluciona). Usa el motor de la carrera profesional, pero con su propia
 * semilla de texto (de ella sale todo lo que se sortea entre carreras) y con su guardado aparte: en el navegador solo hay
 * una partida activa; la del otro modo se aparca entera en su clave hasta que se vuelve a él.
 */
import { newCareer } from './Career';
import type { CareerData, SaveGame, SaveSelection, StorageLike } from './SaveGame';
import { importSave } from './SaveGame';
import { rosterOf } from './Contracts';
import { winterMarket } from './Management';
import { balanceOf, FINANCE, roundForecast } from './Finance';
import { addToFeed, makePosts } from './Rebufo';
import type { RebufoAccounts, RebufoFeed, RebufoVars } from './Rebufo';
import type { RebufoTrigger } from '../data/rebufo';
import { addToChronicle, writeEntry } from './Chronicle';
import type { ChronicleEntry, ChronicleItem } from './Chronicle';
import { seasonForm, seasonRounds, seasonYear, withWeatherSeed, SEASONS_STORAGE_KEY, SEASON_STATE_KEY } from './Season';
import type { CareerProgress, SeasonState } from './Season';
import { seasonTeamName, teamFormFor } from '../data/seasons';
import { TEAMS } from '../data/teams';
import { scoreFactor, startPerks, unlockById, validStart } from './Unlocks';
import type { ChallengeStart } from './Unlocks';
import { CHALLENGE_BOARD, challengeScore, isDismissed, judgeSeason, seasonGoals } from './ChallengeBoard';
import type { ChallengeOver, ChallengeSeasonRecord, SeasonGoal } from './ChallengeBoard';
import type { ManagementState } from './Management';
import type { DecisionRecord, DilemmaContext, DilemmaNames, PendingDilemma } from './Dilemmas';
import { applyEffects, dilemmaById, pickDilemma, resolveOption } from './Dilemmas';
import type { DilemmaTarget } from './Dilemmas';
import { pickEvent, perRound } from './Perks';
import type { EventSlot, PendingEvent, PerkRecord } from './Perks';
import { streamSeed } from './Random';
import { approvedChanges, bigChangeIn, FEDERATION, isPendingVote, isVoteRecord, proposeChanges, resolveVote } from './Federation';
import type { MyVote, PendingVote, VoteRecord } from './Federation';
import { afterGrandPrix, isLoopholeState, setExploit, startResearch, syncLoopholes } from './Loopholes';
import { activeEffects, isPreseasonState, makePreseason } from './Preseason';
import type { PreseasonDays, PreseasonEffects, PreseasonState } from './Preseason';
import { cleanIdentity, identityProblems, isTeamIdentity, withIdentity } from '../data/teamIdentity';
import type { TeamIdentity } from '../data/teamIdentity';
import type { LoopholeEvent, LoopholeState } from './Loopholes';
import { isPressState, pickPress, pressMoment, pressOutcome, PRESS_RULES } from './Press';
import type { PendingPress, PressContext, PressNames, PressOutcome, PressState } from './Press';
import type { PressTone } from '../data/press';
import { REBUFO_RULES } from './Rebufo';
import type { BoardState } from './Board';
import { addIssue, isNewsState, makeIssue, nextNumber } from './Newspaper';
import type { NewsInput, NewsState } from './Newspaper';
import { CHAMPIONSHIP_STORAGE_KEY } from './Championship';
import { MANAGEMENT_STORAGE_KEY } from './Management';
import { COMPONENTS_STORAGE_KEY } from './ComponentPool';
import { PROGRAM_STORAGE_KEY } from './Development';
import { DEVELOPMENT_STORAGE_KEY } from './DriverDevelopment';

export const CHALLENGE_START_YEAR = 2023;
/** Espacio de nombres de las ranuras del Desafío (las de la carrera profesional no llevan ninguno). */
export const CHALLENGE_SLOTS = 'desafio';
/** Semilla de la partida de Desafío activa; si está, la partida activa del navegador es un Desafío. */
export const CHALLENGE_KEY = 'f1_challenge';
export type GameKind = 'career' | 'desafio';

export interface ChallengeInfo {
  seed: string;
  /** [MD2] Balance de cada temporada cerrada. */
  seasons?: ChallengeSeasonRecord[];
  /** [MD2] Despedido: la partida ha acabado. */
  over?: ChallengeOver;
  /** [MD4] Ánimo de cada piloto (por id; sin anotar, 70). */
  morale?: Record<string, number>;
  /** [MD4] Decisiones tomadas entre carreras. */
  decisions?: DecisionRecord[];
  /** [MD4] Dilema por decidir antes de la ronda siguiente. */
  pending?: PendingDilemma;
  /** [MD5] Ventajas y maldiciones conseguidas. */
  perks?: PerkRecord[];
  /** [MD5] Eventos de temporada ya resueltos (año, momento, evento y carta elegida). */
  events?: { year: number; slot: EventSlot; id: string; card: string }[];
  /** [MD5] Evento de temporada por resolver. */
  event?: PendingEvent;
  /** [MD6] Rumores del mercado de cada año y, tras el invierno, si se cumplieron. */
  rumors?: Rumor[];
  /** [MD7] Rebufo: el muro de la red social, las no leídas y los seguidores. */
  feed?: RebufoFeed;
  /** [MD8] Tu crónica: los hitos de la partida, en orden. */
  chronicle?: ChronicleEntry[];
  /** [MD9] Lo elegido al empezar con los desbloqueos: la ventaja inicial y los retos. */
  start?: ChallengeStart;
  /** [MD12] La votación de la federación del invierno, por resolver. */
  vote?: PendingVote;
  /** [MD12] Las votaciones resueltas: lo aprobado entra en el reglamento de su año. */
  votes?: VoteRecord[];
  /** [MD13] Los agujeros del reglamento de la temporada: lo encontrado, lo que explotas y la investigación en marcha. */
  loopholes?: LoopholeState;
  /** [MD16] La pretemporada de la temporada en curso: el reparto de los días de test. */
  preseason?: PreseasonState;
  /** [MD17] Tu nombre y tus colores, elegidos al empezar (sin ellos, el equipo original). */
  identity?: TeamIdentity;
  /** [MD19] Las ruedas de prensa: la pendiente, las contestadas y el pique con un rival por decidir. */
  press?: PressState;
  /** [MD21] El Pit Diario: la hemeroteca (las 20 últimas portadas) y las que están por ver. */
  news?: NewsState;
}

/** [MD6] Un rumor del paddock: un piloto que acaba contrato y el equipo al que lo sitúan. */
export interface Rumor { year: number; driverId: string; name: string; from: string; to: string; text: string; result?: 'cumplido' | 'humo' }

const SEED_MAX = 24;

/** Semilla escrita como se guarda: en mayúsculas, sin espacios en los extremos y con guiones en vez de espacios. */
export function normalizeSeed(text: string): string {
  return text.trim().toUpperCase().replace(/\s+/g, '-').slice(0, SEED_MAX);
}

/** ¿Vale como semilla? Letras y números en bloques separados por guiones, de 3 a 24 caracteres. */
export function isValidSeed(text: string): boolean {
  const seed = normalizeSeed(text);
  return seed.length >= 3 && /^[A-Z0-9Ñ]+(-[A-Z0-9Ñ]+)*$/.test(seed);
}

/** Número de la semilla (FNV-1a de 32 bits del texto normalizado). */
export function challengeSeedNumber(text: string): number {
  let h = 0x811c9dc5;
  for (const ch of normalizeSeed(text)) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return h >>> 0;
}

/** Semilla derivada para una cosa concreta de la partida (la temporada de un año, una carrera…). */
export function challengeSeed(text: string, key: string): number {
  return streamSeed(challengeSeedNumber(text), key);
}

const WORDS = ['PALOMA', 'BOTIJO', 'CHURRO', 'GAZPACHO', 'TORTILLA', 'ZAPATILLA', 'BOCADILLO', 'CHANCLA', 'PAELLA', 'SIESTA', 'TAPA',
  'MERIENDA', 'PIMIENTO', 'ALPARGATA', 'BOTAFUMEIRO', 'ROSCON', 'CHORIZO', 'BUFANDA', 'CASTANUELA', 'BARQUILLO', 'PERCEBE', 'MOJITO'];
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ', DIGITS = '23456789';

/** Semilla nueva con el dado: tres letras, letra y números, y una palabra (BRV-7Q2-PALOMA). */
export function randomSeed(rng: () => number = Math.random): string {
  const pick = (set: string | string[]) => set[Math.floor(rng() * set.length) % set.length];
  return `${pick(LETTERS)}${pick(LETTERS)}${pick(LETTERS)}-${pick(DIGITS)}${pick(LETTERS)}${pick(DIGITS)}-${pick(WORDS)}`;
}

/** La temporada del Desafío con su semilla de ese año (de ella salen el tiempo de cada ronda y el coche del año siguiente). */
export function challengeSeason(season: SeasonState, seed: string): SeasonState {
  return withWeatherSeed(season, challengeSeed(seed, `temporada-${seasonYear(season)}`));
}

/**
 * [MD4] Tras un Gran Premio del Desafío: si sale un dilema (semilla de esa ronda y lo que ha pasado), queda pendiente
 * hasta que se decide. Sin dilema, o con uno ya pendiente, la partida no cambia.
 */
export function queueDilemma(info: ChallengeInfo, year: number, round: number, ctx: DilemmaContext, names: DilemmaNames, driverIds: [string, string]): ChallengeInfo {
  if (info.over || info.pending) return info;
  const thisYear = (info.decisions ?? []).filter(decision => decision.year === year);
  const since = round - Math.max(0, ...thisYear.map(decision => decision.round));
  const dilemma = pickDilemma(challengeSeed(info.seed, `dilema-${year}-${round}`), ctx, thisYear.map(decision => decision.id), since);
  return dilemma ? { ...info, pending: { year, round, id: dilemma.id, names, driverIds } } : info;
}

/**
 * [MD4] Decide el dilema pendiente con esa salida: echa a suertes sus riesgos (semilla de la decisión), aplica sus
 * efectos y lo anota. El dilema sigue pendiente hasta `closeDilemma` (la pantalla enseña el resultado); decidirlo dos
 * veces no aplica nada más.
 */
export function decideDilemma(info: ChallengeInfo, optionId: string, target: Omit<DilemmaTarget, 'morale' | 'driverIds'>): { challenge: ChallengeInfo; target: DilemmaTarget | null; hit: string[] } {
  const pending = info.pending, dilemma = pending && dilemmaById(pending.id), option = dilemma?.options.find(o => o.id === optionId);
  const done = pending && (info.decisions ?? []).find(d => d.year === pending.year && d.round === pending.round && d.id === pending.id);
  if (!pending || !dilemma || !option || done) return { challenge: info, target: null, hit: done?.hit ?? [] };
  const { effects, hit } = resolveOption(option, challengeSeed(info.seed, `decision-${pending.year}-${pending.round}-${optionId}`));
  const applied = applyEffects({ ...target, morale: info.morale ?? {}, driverIds: pending.driverIds }, effects, dilemma.title.replace(/\{[A-Z]+\}/g, '').trim());
  const decisions = [...(info.decisions ?? []), { year: pending.year, round: pending.round, id: dilemma.id, option: optionId, hit }];
  return { challenge: { ...info, morale: applied.morale, decisions }, target: applied, hit };
}

/** [MD4] Cierra el dilema ya decidido. */
export function closeDilemma(info: ChallengeInfo): ChallengeInfo {
  const { pending: _pending, ...rest } = info;
  return rest;
}

/**
 * [MD5] Prepara el evento de temporada de ese año y momento (si no se ha hecho ya): la semilla elige el evento y sus
 * tres cartas, sin lo que ya tienes y sin repetir el de la otra mitad del año.
 */
export function queueSeasonEvent(info: ChallengeInfo, year: number, slot: EventSlot): ChallengeInfo {
  if (info.over || info.event || (info.events ?? []).some(e => e.year === year && e.slot === slot)) return info;
  const owned = (info.perks ?? []).map(perk => perk.id);
  const avoid = (info.events ?? []).filter(e => e.year === year).map(e => e.id);
  const picked = pickEvent(challengeSeed(info.seed, `evento-${year}-${slot}`), owned, avoid);
  return { ...info, event: { year, slot, ...picked } };
}

/** [MD5] Elige una carta del evento pendiente: sus ventajas pasan a la colección; devuelve el dinero que da en el momento. */
export function chooseEventCard(info: ChallengeInfo, index: number, since: number): { challenge: ChallengeInfo; money: number } {
  const event = info.event, card = event?.cards[index];
  if (!event || !card) return { challenge: info, money: 0 };
  const owned = new Set((info.perks ?? []).map(perk => perk.id));
  const perks = [...(info.perks ?? []), ...card.perks.filter(id => !owned.has(id)).map(id => ({ id, year: event.year, slot: event.slot, event: event.id, since }))];
  const { event: _done, ...rest } = info;
  return { challenge: { ...rest, ...(perks.length ? { perks } : {}), events: [...(info.events ?? []), { year: event.year, slot: event.slot, id: event.id, card: card.label }] }, money: card.money ?? 0 };
}

/** [MD5] Ids de tus ventajas y maldiciones. */
export function perkIds(info: ChallengeInfo | null | undefined): string[] {
  return (info?.perks ?? []).map(perk => perk.id);
}

/** [MD5] El ánimo de tus pilotos con el suelo de tus ventajas (el psicólogo) y, si se pide, lo de cada Gran Premio. */
export function withPerkMorale(info: ChallengeInfo, driverIds: string[], afterGrandPrix = false): ChallengeInfo {
  const effects = perRound(perkIds(info));
  if (!effects.floor && !(afterGrandPrix && effects.morale)) return info;
  const morale = { ...(info.morale ?? {}) };
  for (const id of driverIds) morale[id] = Math.max(effects.floor, Math.min(100, Math.max(0, (morale[id] ?? 70) + (afterGrandPrix ? effects.morale : 0))));
  return { ...info, morale };
}

const RUMOR_TEXTS = [
  'Fuentes del paddock sitúan a {P} en {E} para el año que viene.',
  '{P} fue visto cenando con el jefe de {E}. Pidió postre para dos.',
  'El agente de {P} ya tiene el número de {E} en favoritos.',
  'En {E} preguntan por la talla de mono de {P}. Por curiosidad, dicen.',
  '{P} ha dejado de seguir a su equipo en redes y ahora sigue a {E}.',
  'Un mecánico de {E} jura que han medido el asiento para {P}.',
];

/**
 * [MD6] Rumores del mercado de ese año (de 2 a 4, a mitad de temporada): pilotos que acaban contrato y un equipo al que
 * los sitúan. La mayoría salen de una previsión del mercado hecha ahora (el paddock sabe cosas) y el resto es humo: un
 * equipo con asiento libre. La semilla los elige; no se repiten.
 */
export function queueRumors(info: ChallengeInfo, year: number, management: ManagementState, form: Record<string, { carPerformance: number; name?: string }>,
  teamName: (teamId: string) => string, nextForm?: Record<string, { carPerformance: number }>, roundsLeft = 0): ChallengeInfo {
  if (info.over || (info.rumors ?? []).some(rumor => rumor.year === year)) return info;
  const season = management.finance.season, all = management.contracts.contracts;
  const rng = (() => { let x = challengeSeed(info.seed, `rumores-${year}`) || 1; return () => { x = (Math.imul(x, 1103515245) + 12345) >>> 0; return x / 4294967296; }; })();
  const roster = rosterOf(management.contracts);
  const expiring = Object.keys(all).filter(id => all[id].until <= season && roster[id]).sort();
  const order = Object.keys(form).sort((a, b) => form[b].carPerformance - form[a].carPerformance);
  const open = Object.keys(form).filter(teamId => Object.values(all).some(contract => contract.teamId === teamId && contract.until <= season));
  const count = Math.min(expiring.length, 2 + Math.floor(rng() * 3));
  // Lo que haría el mercado si cerrara hoy (con el orden del coche de este año).
  // Previsión con el orden del coche del año siguiente (el que usará el mercado), si se conoce.
  const nextOrder = nextForm ? Object.keys(nextForm).sort((a, b) => nextForm[b].carPerformance - nextForm[a].carPerformance || a.localeCompare(b)) : order;
  // Y con los equipos que, al ritmo de ahora, llegarán al invierno en el límite de deuda.
  const poor = Object.keys(form).filter(teamId => balanceOf(management.finance, teamId) + roundForecast(management.finance, teamId).net * roundsLeft <= -FINANCE.DEBT_LIMIT);
  const forecast = winterMarket(management, nextOrder, poor).contracts.contracts;
  // De quien la previsión dice que cambia de equipo se habla más.
  const moves = (id: string) => Boolean(forecast[id] && forecast[id].teamId !== all[id].teamId);
  const picked = [...expiring].map(id => ({ id, key: rng() - (moves(id) ? 1 : 0) })).sort((a, b) => a.key - b.key).slice(0, count).map(x => x.id);
  const rumors = picked.map(id => {
    const from = all[id].teamId, mine = order.indexOf(from), likely = forecast[id]?.teamId;
    const better = open.filter(teamId => teamId !== from && order.indexOf(teamId) <= mine);
    const others = Object.keys(form).filter(teamId => teamId !== from);
    const pool = better.length && rng() < 0.7 ? better : open.filter(teamId => teamId !== from).length ? open.filter(teamId => teamId !== from) : others;
    const guess = pool[Math.floor(rng() * pool.length)];
    const to = likely && likely !== from && rng() < 0.8 ? likely : guess;
    const driver = roster[id], name = `${driver.firstName} ${driver.lastName}`;
    const text = RUMOR_TEXTS[Math.floor(rng() * RUMOR_TEXTS.length)].replace('{P}', name).replace('{E}', teamName(to));
    return { year, driverId: id, name, from, to, text };
  });
  return rumors.length ? { ...info, rumors: [...(info.rumors ?? []), ...rumors] } : info;
}

/** [MD6] Tus pilotos que piden salir (ánimo por debajo de 20). */
export function wantsOutOf(info: ChallengeInfo, driverIds: string[]): string[] {
  return driverIds.filter(id => (info.morale?.[id] ?? 70) < 20);
}

/**
 * [MD7] Publica en Rebufo lo de un momento de la partida (`key`: «gp-2023-5», «decision-2023-7»…), con la semilla de ese
 * momento. Publicar dos veces el mismo momento no repite nada.
 */
export function withRebufo(info: ChallengeInfo, key: string, triggers: RebufoTrigger[], count: number, vars: RebufoVars, accounts: RebufoAccounts, mine: string[]): ChallengeInfo {
  if (info.feed?.posts.some(post => post.key === key)) return info;
  const posts = makePosts(challengeSeed(info.seed, `rebufo-${key}`), key, triggers, count, vars, accounts, mine);
  return posts.length ? { ...info, feed: addToFeed(info.feed, posts) } : info;
}

/**
 * [MD8] Apunta hitos en la crónica (cada uno con la semilla de su id); los que ya están no se repiten. Funciona también
 * con la partida acabada: el último Gran Premio antes del despido cuenta.
 */
export function withChronicle(info: ChallengeInfo, items: ChronicleItem[]): ChallengeInfo {
  const known = new Set((info.chronicle ?? []).map(e => e.id));
  const fresh = items.filter(item => !known.has(item.id));
  if (!fresh.length) return info;
  const chronicle = addToChronicle(info.chronicle, fresh.map(item => writeEntry(challengeSeed(info.seed, `cronica-${item.id}`), item)));
  return chronicle === info.chronicle ? info : { ...info, chronicle };
}

/**
 * [MD19] Tras un Gran Premio del Desafío, quizá una rueda de prensa (semilla de esa ronda y lo que ha pasado). Nunca en la
 * misma ronda que un dilema, ni con otra pendiente, ni en dos rondas seguidas; las preguntas no se repiten en la temporada.
 */
export function queuePress(info: ChallengeInfo, year: number, round: number, ctx: PressContext, names: PressNames, driverIds: [string, string], rivalId: string): ChallengeInfo {
  if (info.over || info.pending || info.press?.pending) return info;
  const thisYear = (info.press?.log ?? []).filter(record => record.year === year);
  const since = round - Math.max(0, ...thisYear.map(record => record.round));
  const picked = pickPress(challengeSeed(info.seed, `prensa-${year}-${round}`), pressMoment(ctx), thisYear.flatMap(record => record.questions), since);
  if (!picked) return info;
  const pending: PendingPress = { year, round, moment: picked.moment, questions: picked.questions, names, driverIds, rivalId };
  return { ...info, press: { log: info.press?.log ?? [], ...(info.press?.pique ? { pique: info.press.pique } : {}), pending } };
}

const clamp100 = (value: number) => Math.max(0, Math.min(100, value));

/** [MD19] Mueve la junta (con su motivo) y los seguidores de Rebufo. */
function pressMoves(info: ChallengeInfo, board: BoardState, round: number, boardDelta: number, followers: number, reason: string): { feed: ChallengeInfo['feed']; board: BoardState } {
  const base = info.feed ?? { posts: [], unread: 0, followers: REBUFO_RULES.FOLLOWERS_START };
  const feed = followers ? { ...base, followers: Math.max(PRESS_RULES.FOLLOWERS_MIN, base.followers + followers) } : info.feed;
  const moved = boardDelta ? { ...board, confidence: clamp100(board.confidence + boardDelta), history: [...board.history, { round, delta: boardDelta, reason }].slice(-30) } : board;
  return { feed, board: moved };
}

/**
 * [MD19] Contesta la rueda de prensa pendiente (una respuesta por pregunta): mueve la junta, los seguidores y el ánimo,
 * deja el pique si has picado al rival (uno solo a la vez) y la anota con su titular. Sigue pendiente hasta `closePress`
 * (la pantalla enseña el titular); contestarla dos veces, o con respuestas que no cuadran, no cambia nada.
 */
export function answerPress(info: ChallengeInfo, answers: PressTone[], board: BoardState): { challenge: ChallengeInfo; board: BoardState; outcome: PressOutcome | null } {
  const pending = info.press?.pending, outcome = pending ? pressOutcome(pending, answers) : null;
  const done = pending && (info.press?.log ?? []).some(record => record.year === pending.year && record.round === pending.round);
  if (!pending || !outcome || done) return { challenge: info, board, outcome: null };
  const moves = pressMoves(info, board, pending.round, outcome.board, outcome.followers, 'Rueda de prensa');
  const morale = { ...(info.morale ?? {}) };
  for (const [id, delta] of Object.entries(outcome.morale)) morale[id] = clamp100((morale[id] ?? 70) + delta);
  const keepPique = info.press?.pique;
  const pique = keepPique ?? (outcome.pique ? { year: pending.year, round: pending.round, rivalId: pending.rivalId, rival: pending.names.RIVAL } : undefined);
  const log = [...(info.press?.log ?? []), { year: pending.year, round: pending.round, moment: pending.moment, questions: pending.questions, answers, headline: outcome.headline }];
  const press: PressState = { log, pending, ...(pique ? { pique } : {}) };
  return { challenge: { ...info, ...(moves.feed ? { feed: moves.feed } : {}), ...(Object.keys(outcome.morale).length ? { morale } : {}), press }, board: moves.board, outcome };
}

/** [MD19] Cierra la rueda de prensa ya contestada. */
export function closePress(info: ChallengeInfo): ChallengeInfo {
  if (!info.press?.pending) return info;
  const { pending: _done, ...rest } = info.press;
  return { ...info, press: rest };
}

/**
 * [MD19] El pique se decide en el Gran Premio siguiente: tu mejor coche por delante del mejor del rival gana seguidores y
 * confianza; por detrás, se pierden. Un pique de otro año se olvida sin más.
 */
export function resolvePique(info: ChallengeInfo, year: number, round: number, mine: number | null, rival: number | null, board: BoardState): { challenge: ChallengeInfo; board: BoardState; result: { won: boolean; rival: string } | null } {
  const pique = info.press?.pique;
  if (!pique || (pique.year === year && round <= pique.round)) return { challenge: info, board, result: null };
  const { pique: _done, ...rest } = info.press!;
  if (pique.year !== year) return { challenge: { ...info, press: rest }, board, result: null };
  const won = (mine ?? 99) < (rival ?? 99);
  const fx = won ? PRESS_RULES.PIQUE_WIN : PRESS_RULES.PIQUE_LOSE;
  const moves = pressMoves(info, board, round, fx.board, fx.followers, won ? `Pique ganado a ${pique.rival}` : `Pique perdido con ${pique.rival}`);
  const log = rest.log.map(record => (record.year === pique.year && record.round === pique.round ? { ...record, pique: won ? 'ganado' as const : 'perdido' as const } : record));
  return { challenge: { ...info, ...(moves.feed ? { feed: moves.feed } : {}), press: { ...rest, log } }, board: moves.board, result: { won, rival: pique.rival } };
}

/**
 * [MD21] La portada de un momento de la partida (con la semilla de ese momento): a la hemeroteca y a la cola de las que
 * están por ver. Como mucho una por momento (`kind-año-ronda`); con la partida acabada solo la del despido.
 */
export function withNewspaper(info: ChallengeInfo, input: NewsInput): ChallengeInfo {
  if (info.over && input.kind !== 'despido') return info;
  const id = `${input.kind}-${input.year}-${input.round}`;
  if (info.news?.issues.some(issue => issue.id === id)) return info;
  return { ...info, news: addIssue(info.news, makeIssue(challengeSeed(info.seed, `periodico-${id}`), nextNumber(info.news), input)) };
}

/** [MD21] La portada ya vista sale de la cola (sigue en la hemeroteca). */
export function closeNewspaper(info: ChallengeInfo, id: string): ChallengeInfo {
  if (!info.news?.queue.includes(id)) return info;
  return { ...info, news: { ...info.news, queue: info.news.queue.filter(q => q !== id) } };
}

/** Nombre de la partida de Desafío. */
export function challengeName(seed: string): string {
  return `Desafío ${normalizeSeed(seed)}`;
}

/** [MD2] Objetivos de la directiva para la temporada en curso de ese equipo. */
export function challengeGoals(seed: string, season: SeasonState, teamId: string): SeasonGoal[] {
  const year = seasonYear(season);
  return seasonGoals(challengeSeedNumber(seed), year, teamId, seasonForm(season) ?? teamFormFor(year), seasonRounds(season));
}

/** [MD2] La junta del Desafío: su objetivo de constructores es el de la directiva y nunca cambia de equipo al jugador. */
export function challengeManagement(management: ManagementState, seed: string, season: SeasonState): ManagementState {
  const goal = challengeGoals(seed, season, management.playerTeamId)[0];
  return { ...management, marketByForm: true, board: { ...management.board, objective: goal.target, noTransfer: true } };
}

/** Partida de Desafío nueva: siempre en 2023, con ese equipo y esa semilla. */
export function newChallenge(teamId: string, seedText: string, choice?: ChallengeStart, owned: string[] = [], identityChoice?: TeamIdentity): { name: string; career: CareerData; selection: SaveSelection } {
  const seed = normalizeSeed(seedText);
  const fresh = newCareer(teamId, challengeName(seed), challengeSeed(seed, 'gestion'), CHALLENGE_START_YEAR);
  // [MD17] Tu nombre y tus colores, solo si cumplen las normas (si no, o sin elegir, el equipo original).
  const identity = validIdentity(identityChoice, teamId);
  const started = challengeSeason(fresh.career.season ?? { version: 1, skipped: [] }, seed);
  const season = identity && started.form ? { ...started, form: withIdentity(started.form, teamId, CHALLENGE_START_YEAR, identity) ?? started.form } : started;
  const info = startWith({ seed, ...(identity ? { identity } : {}) }, teamId, validStart(choice, owned));
  return { ...fresh, career: { ...fresh.career, season, management: fresh.career.management && challengeManagement(fresh.career.management, seed, season), challenge: queueSeasonEvent(info, CHALLENGE_START_YEAR, 'inicio') } };
}

/** [MD17] La identidad elegida, limpia, si cumple las normas; si no, ninguna. */
export function validIdentity(identity: TeamIdentity | undefined, teamId: string): TeamIdentity | undefined {
  if (!identity) return undefined;
  const clean = cleanIdentity(identity);
  return identityProblems(clean, teamId).length ? undefined : clean;
}

/**
 * [MD9] La partida con lo elegido al empezar (ya comprobado): sus ventajas y maldiciones desde el primer Gran Premio
 * y un hito de pretemporada por cada cosa en la crónica.
 */
function startWith(info: ChallengeInfo, teamId: string, start: ChallengeStart | undefined): ChallengeInfo {
  if (!start) return info;
  const year = CHALLENGE_START_YEAR, team = info.identity?.name ?? seasonTeamName(teamId, year) ?? TEAMS[teamId]?.name ?? 'el equipo';
  const perks = startPerks(start).map(id => ({ id, year, slot: 'inicio' as const, event: 'desbloqueo', since: 0 }));
  const items: ChronicleItem[] = [start.perk, ...(start.retos ?? [])].filter((id): id is string => Boolean(id)).map(id => ({
    id: `inicio-${id}`, kind: unlockById(id)?.kind === 'reto' ? 'reto' as const : 'desbloqueo' as const, year, round: 0, vars: { EQUIPO: team, VENTAJA: unlockById(id)?.name },
  }));
  return withChronicle({ ...info, start, ...(perks.length ? { perks } : {}) }, items);
}

/**
 * [MD2] Cierre de una temporada del Desafío: el balance con los objetivos de la temporada que se cierra (final, antes
 * de cerrarla) y la junta de la siguiente con sus objetivos nuevos. Dos temporadas falladas seguidas: despedido.
 */
export function closeChallengeSeason(info: ChallengeInfo, final: CareerProgress, next: { season: SeasonState; management?: ManagementState }): { challenge: ChallengeInfo; management?: ManagementState } {
  const management = final.management;
  if (!management) return { challenge: info, management: next.management };
  const teamId = management.playerTeamId;
  const record = judgeSeason(challengeGoals(info.seed, final.season, teamId), {
    teamId, championship: final.championship, finance: management.finance, program: final.program,
    rounds: seasonRounds(final.season), roundsDone: seasonRounds(final.season),
  }, seasonYear(final.season), management.board.confidence);
  const seasons = [...(info.seasons ?? []), record];
  // [MD9] Los retos elegidos al empezar suben la puntuación final.
  const over = isDismissed(seasons) ? { year: record.year, score: Math.round(challengeScore(seasons) * scoreFactor(info.start)), seasons: seasons.length } : undefined;
  let after = next.management && challengeManagement(next.management, info.seed, next.season);
  // Un año fallado ya cuenta: el siguiente no empieza con la confianza por los suelos.
  if (after && record.failed) after = { ...after, board: { ...after.board, confidence: Math.max(after.board.confidence, CHALLENGE_BOARD.RESET_CONFIDENCE) } };
  // [MD6] Cada rumor del año se cumplió si el piloto acaba en el equipo que decía; el ánimo solo se guarda de tus pilotos.
  const contracts = next.management?.contracts.contracts ?? {};
  const rumors = (info.rumors ?? []).map(rumor => (rumor.year === record.year && !rumor.result ? { ...rumor, result: contracts[rumor.driverId]?.teamId === rumor.to ? 'cumplido' as const : 'humo' as const } : rumor));
  const mine = new Set(Object.keys(contracts).filter(id => contracts[id].teamId === teamId));
  const morale = info.morale ? Object.fromEntries(Object.entries(info.morale).filter(([id]) => mine.has(id))) : undefined;
  const closed: ChallengeInfo = { ...info, seasons, ...(rumors.length ? { rumors } : {}), ...(morale ? { morale } : {}), ...(over ? { over } : {}) };
  // [MD5] El año siguiente empieza con su evento de temporada. [MD12] Y, desde el invierno de 2026, con su votación.
  return { challenge: over ? closed : queueVote(queueSeasonEvent(closed, seasonYear(next.season), 'inicio'), next.season, teamId), management: after };
}

/**
 * [MD12] La votación del invierno para el año de `season` (desde 2027): la semilla elige las propuestas y la postura de
 * cada equipo según la fuerza de los coches de ese año. Si ya hay una o ya se votó ese año, la partida no cambia.
 */
export function queueVote(info: ChallengeInfo, season: SeasonState, playerTeamId: string): ChallengeInfo {
  const year = seasonYear(season);
  if (info.over || year < FEDERATION.FIRST_YEAR || info.vote?.year === year || (info.votes ?? []).some(v => v.year === year)) return info;
  const form = seasonForm(season) ?? teamFormFor(year);
  return { ...info, vote: proposeChanges(challengeSeed(info.seed, `votacion-${year}`), year, approvedChanges(info.votes, year - 1), form, playerTeamId, bigChangeIn(info.votes, year - 1)) };
}

/** [MD13] Los agujeros del reglamento `rules` (el de la temporada): si ha cambiado, los de antes dejan de contar. */
export function challengeLoopholes(info: ChallengeInfo, rules: string): LoopholeState {
  return syncLoopholes(info.loopholes, rules, challengeSeed(info.seed, `agujeros-${rules}`));
}

/** [MD13] Empieza una investigación en ese Gran Premio de la partida; null si ya hay una o no queda nada por encontrar. */
export function researchLoophole(info: ChallengeInfo, rules: string, grandPrix: number): ChallengeInfo | null {
  const state = startResearch(challengeLoopholes(info, rules), grandPrix);
  return state ? { ...info, loopholes: state } : null;
}

/** [MD13] Empieza o deja de explotar un agujero encontrado. */
export function exploitLoophole(info: ChallengeInfo, rules: string, id: string, on: boolean): ChallengeInfo {
  return { ...info, loopholes: setExploit(challengeLoopholes(info, rules), id, on) };
}

/** [MD13] Tras un Gran Premio: la investigación, las copias y las protestas, con la multa y lo que cambia la junta. */
export function loopholesAfterGrandPrix(info: ChallengeInfo, rules: string, grandPrix: number): { challenge: ChallengeInfo; events: LoopholeEvent[]; fine: number; board: number } {
  if (!info.loopholes || info.loopholes.rules !== rules || info.over) return { challenge: info, events: [], fine: 0, board: 0 };
  const after = afterGrandPrix(info.loopholes, grandPrix, challengeSeed(info.seed, `agujeros-${rules}-${grandPrix}`));
  return { challenge: { ...info, loopholes: after.state }, events: after.events, fine: after.fine, board: after.board };
}

/** [MD12] Se vota lo pendiente: tus votos y a quién pagas. Devuelve la partida con el resultado y lo que has gastado. */
export function castVote(info: ChallengeInfo, mine: Record<string, MyVote>, bought: Record<string, string[]> = {}): { challenge: ChallengeInfo; record: VoteRecord | null } {
  if (!info.vote) return { challenge: info, record: null };
  const record = resolveVote(challengeSeed(info.seed, `votos-${info.vote.year}`), info.vote, mine, bought);
  const { vote: _done, ...rest } = info;
  return { challenge: { ...rest, votes: [...(info.votes ?? []), record] }, record };
}

/** ¿Es de Desafío esta partida? */
export function isChallengeSave(save: SaveGame | null | undefined): boolean {
  return Boolean(save?.career.challenge && typeof save.career.challenge.seed === 'string');
}

/** [MD2] Desafío leído de un objeto (guardado o partida): la semilla, el balance de cada temporada y si acabó. */
export function parseChallenge(data: { seed: string; seasons?: unknown; over?: unknown; morale?: unknown; decisions?: unknown; pending?: unknown; perks?: unknown; events?: unknown; event?: unknown; rumors?: unknown; feed?: unknown; chronicle?: unknown; start?: unknown; vote?: unknown; votes?: unknown; loopholes?: unknown; preseason?: unknown; identity?: unknown; press?: unknown; news?: unknown }): ChallengeInfo {
  const seasons = Array.isArray(data.seasons) ? data.seasons.filter(s => s && typeof s === 'object' && Number.isInteger((s as ChallengeSeasonRecord).year)) as ChallengeSeasonRecord[] : [];
  const over = data.over && typeof data.over === 'object' && Number.isFinite((data.over as ChallengeOver).score) ? data.over as ChallengeOver : undefined;
  const morale = data.morale && typeof data.morale === 'object' && !Array.isArray(data.morale)
    ? Object.fromEntries(Object.entries(data.morale as Record<string, unknown>).filter(([, v]) => typeof v === 'number' && v >= 0 && v <= 100)) as Record<string, number> : undefined;
  const decisions = Array.isArray(data.decisions) ? data.decisions.filter(d => d && typeof d === 'object' && typeof (d as DecisionRecord).id === 'string') as DecisionRecord[] : [];
  const pending = data.pending && typeof data.pending === 'object' && typeof (data.pending as PendingDilemma).id === 'string' ? data.pending as PendingDilemma : undefined;
  const perks = Array.isArray(data.perks) ? data.perks.filter(p => p && typeof p === 'object' && typeof (p as PerkRecord).id === 'string') as PerkRecord[] : [];
  const events = Array.isArray(data.events) ? data.events.filter(e => e && typeof e === 'object' && typeof (e as { id: string }).id === 'string') as NonNullable<ChallengeInfo['events']> : [];
  const rumors = Array.isArray(data.rumors) ? data.rumors.filter(r => r && typeof r === 'object' && typeof (r as Rumor).driverId === 'string') as Rumor[] : [];
  const feed = data.feed && typeof data.feed === 'object' && Array.isArray((data.feed as RebufoFeed).posts) && Number.isFinite((data.feed as RebufoFeed).followers) ? data.feed as RebufoFeed : undefined;
  const chronicle = Array.isArray(data.chronicle) ? data.chronicle.filter(e => e && typeof e === 'object' && typeof (e as ChronicleEntry).id === 'string' && Number.isInteger((e as ChronicleEntry).year) && typeof (e as ChronicleEntry).title === 'string') as ChronicleEntry[] : [];
  const event = data.event && typeof data.event === 'object' && Array.isArray((data.event as PendingEvent).cards) ? data.event as PendingEvent : undefined;
  // [MD9] Lo elegido al empezar: se guarda tal cual (ya se comprobó al empezar), solo con ids del catálogo.
  const rawStart = data.start && typeof data.start === 'object' ? data.start as ChallengeStart : undefined;
  const start = rawStart ? { ...(typeof rawStart.perk === 'string' && unlockById(rawStart.perk) ? { perk: rawStart.perk } : {}), ...(Array.isArray(rawStart.retos) && rawStart.retos.some(id => unlockById(id)) ? { retos: rawStart.retos.filter(id => typeof id === 'string' && unlockById(id)) } : {}) } : undefined;
  // [MD12] La votación pendiente y las resueltas, solo con cambios del catálogo.
  const vote = isPendingVote(data.vote) ? data.vote : undefined;
  const votes = Array.isArray(data.votes) ? data.votes.filter(isVoteRecord) : [];
  // [MD13] Los agujeros, solo con ideas del catálogo.
  const loopholes = isLoopholeState(data.loopholes) ? data.loopholes : undefined;
  const preseason = isPreseasonState(data.preseason) ? data.preseason : undefined;
  const identity = isTeamIdentity(data.identity) ? data.identity : undefined;
  const press = isPressState(data.press) ? data.press : undefined;
  const news = isNewsState(data.news) ? data.news : undefined;
  return { seed: normalizeSeed(data.seed), ...(identity ? { identity } : {}), ...(press ? { press } : {}), ...(news ? { news } : {}), ...(loopholes ? { loopholes } : {}), ...(preseason ? { preseason } : {}), ...(vote ? { vote } : {}), ...(votes.length ? { votes } : {}), ...(seasons.length ? { seasons } : {}), ...(over ? { over } : {}), ...(morale ? { morale } : {}), ...(decisions.length ? { decisions } : {}), ...(pending ? { pending } : {}),
    ...(perks.length ? { perks } : {}), ...(events.length ? { events } : {}), ...(event ? { event } : {}), ...(rumors.length ? { rumors } : {}), ...(feed ? { feed } : {}), ...(chronicle.length ? { chronicle } : {}),
    ...(start && (start.perk || start.retos) ? { start } : {}) };
}

/** Lee la semilla del Desafío activo guardada en el navegador (null si la partida activa es de la carrera profesional). */
export function readChallenge(storage: Pick<StorageLike, 'getItem'>): ChallengeInfo | null {
  try {
    const data = JSON.parse(storage.getItem(CHALLENGE_KEY) ?? 'null');
    return data && typeof data.seed === 'string' && isValidSeed(data.seed) ? parseChallenge(data) : null;
  } catch { return null; }
}

// ── Partida aparcada: la del modo que no está activo ──

const PARKED_PREFIX = 'f1_parked:';
/** Lo que vive fuera de la partida guardada y también se aparca: informe de la ronda, invierno y nombre. */
export const PARKED_EXTRA_KEYS = ['f1_round_report', 'f1_winter', 'f1_save_name', 'f1_career_name'] as const;

export interface ParkedGame { save: SaveGame; extras: Record<string, string> }

/** Aparca la partida activa de ese modo (y sus claves sueltas, que se borran). */
export function parkLive(storage: StorageLike, kind: GameKind, save: SaveGame): void {
  const extras: Record<string, string> = {};
  for (const key of PARKED_EXTRA_KEYS) {
    const value = storage.getItem(key);
    if (value !== null) extras[key] = value;
  }
  storage.setItem(PARKED_PREFIX + kind, JSON.stringify({ save, extras }));
  for (const key of PARKED_EXTRA_KEYS) storage.removeItem(key);
}

/** La partida aparcada de ese modo, sin tocarla (null si no hay). */
export function readParked(storage: Pick<StorageLike, 'getItem'>, kind: GameKind): ParkedGame | null {
  try {
    const data = JSON.parse(storage.getItem(PARKED_PREFIX + kind) ?? 'null');
    if (!data || typeof data !== 'object') return null;
    const outcome = importSave(JSON.stringify(data.save));
    if (!outcome.save) return null;
    const extras = Object.fromEntries(Object.entries(data.extras ?? {}).filter(([k, v]) => (PARKED_EXTRA_KEYS as readonly string[]).includes(k) && typeof v === 'string')) as Record<string, string>;
    return { save: outcome.save, extras };
  } catch { return null; }
}

/** Saca la partida aparcada de ese modo: devuelve la partida, repone sus claves sueltas y borra el aparcamiento. */
export function unparkLive(storage: StorageLike, kind: GameKind): SaveGame | null {
  const parked = readParked(storage, kind);
  if (!parked) return null;
  for (const key of PARKED_EXTRA_KEYS) {
    if (parked.extras[key] !== undefined) storage.setItem(key, parked.extras[key]); else storage.removeItem(key);
  }
  storage.removeItem(PARKED_PREFIX + kind);
  return parked.save;
}

/** Saca la partida aparcada de ese modo sin reponer nada (para guardarla en una ranura antes de empezar otra). */
export function takeParked(storage: StorageLike, kind: GameKind): SaveGame | null {
  const parked = readParked(storage, kind);
  storage.removeItem(PARKED_PREFIX + kind);
  return parked?.save ?? null;
}

/** Claves de la partida activa: se vacían al cambiar de modo, después de aparcarla, para que no quede nada de ella. */
export const LIVE_KEYS = [
  CHAMPIONSHIP_STORAGE_KEY, MANAGEMENT_STORAGE_KEY, SEASONS_STORAGE_KEY, SEASON_STATE_KEY, COMPONENTS_STORAGE_KEY, PROGRAM_STORAGE_KEY,
  DEVELOPMENT_STORAGE_KEY, 'f1_race_history', CHALLENGE_KEY, ...PARKED_EXTRA_KEYS,
];

export function clearLiveKeys(storage: StorageLike): void {
  for (const key of LIVE_KEYS) storage.removeItem(key);
}

/** [MD16] Hace la pretemporada del año con ese reparto (si no vale o ya está hecha, nada cambia). */
export function choosePreseason(challenge: ChallengeInfo, year: number, days: PreseasonDays): ChallengeInfo {
  if (challenge.preseason?.year === year) return challenge;
  const preseason = makePreseason(year, days);
  return preseason ? { ...challenge, preseason } : challenge;
}

/** [MD16] ¿Falta la pretemporada de este año? */
export function needsPreseason(challenge: ChallengeInfo | null | undefined, year: number): boolean {
  return Boolean(challenge && !challenge.over && challenge.preseason?.year !== year);
}

/** [MD16] La semilla de la pretemporada de un año. */
export const preseasonSeed = (challenge: ChallengeInfo, year: number): number => challengeSeed(challenge.seed, `pretemporada-${year}`);

/** [MD16] Lo que cuenta ahora de la pretemporada (a cero sin Desafío, sin pretemporada de este año o desde el 5.º Gran Premio). */
export function preseasonNow(challenge: ChallengeInfo | null | undefined, year: number, grandsPrixRun: number): PreseasonEffects {
  return activeEffects(challenge?.preseason, year, grandsPrixRun, challenge ? preseasonSeed(challenge, year) : 0);
}
