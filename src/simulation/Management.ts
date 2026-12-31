// [Sprint 4] Gestión del equipo entre carreras: lo que el director decide fuera de la pista. Reúne en un solo estado,
// que va con la carrera profesional y se guarda con ella, las piezas de cada tarea (T4.1: dinero; T4.4: instalaciones; T4.6: equipo de boxes; T4.9: patrocinio; T4.10: junta; T4.7: contratos de pilotos; T4.8: reserva y cantera; T4.11: edades).
// Todo son funciones puras: la temporada (Season.ts) las llama al anotar una carrera, un salto de ronda o el cierre.
import { cleanPrincipal } from '../utils/principal';
import { isPlayerLivery, upgradeLivery, withSponsors, type PlayerLivery } from '../data/playerLivery';
import { TEAMS } from '../data/teams';
import { cleanHelmets, type HelmetConfig } from '../data/helmets';
import { advanceStaff, closeStaffSeason, isStaff, roundStaffSalaries, startStaff } from './Staff';
import type { StaffState } from './Staff';
import { atDebtLimit, balanceOf, charge, closeFinanceSeason, credit, FINANCE, interestOn, isFinance, settleRound, startFinance } from './Finance';
import { closeBoard, isBoard, settleBoard, startBoard } from './Board';
import type { BoardState, GpObjective } from './Board';
import type { FinanceState, RoundFormat } from './Finance';
import { advanceFacilities, isFacilities, maintenanceOf, startFacilities } from './Facilities';
import type { FacilitiesState } from './Facilities';
import { advancePitCrews, isPitCrews, resetCrewSeason, startPitCrews } from './PitCrew';
import type { PitCrewState } from './PitCrew';
import { carSponsors, isSponsors, renewSponsors, roundSponsorship, startSponsors } from './Sponsors';
import type { ResultLine, SponsorsState } from './Sponsors';
import { driverValue, isContracts, resolveMarket, rosterOf, roundSalaries, startContracts } from './Contracts';
import type { Contract, ContractsState } from './Contracts';
import { mulberry32, streamSeed } from './Random';
import { advanceAcademy, entrantsOf, isAcademy, reserveSalary, startAcademy, winterAcademy } from './Academy';
import type { AcademyState } from './Academy';
import { advanceAges, agesFor, isAges, retirementsOf, startAges } from './Aging';
import type { Ages } from './Aging';

export interface ManagementState {
  version: 1;
  /** Equipo que dirige el jugador. */
  playerTeamId: string;
  /** [Móvil P2] Tu nombre como jefe de equipo (ausente en las partidas anteriores). */
  principal?: string;
  /** Semilla de la partida para lo que la gestión sortea (ofertas, mercado…). */
  seed: number;
  finance: FinanceState;
  /** [T4.4] Instalaciones de la fábrica de cada equipo. */
  facilities: FacilitiesState;
  /** [T4.6] Equipo de boxes de cada equipo. */
  pitCrews: PitCrewState;
  /** [T4.9] Contratos y ofertas de patrocinio de cada equipo. */
  sponsors: SponsorsState;
  /** [T4.10] Junta del equipo del jugador: objetivo de la temporada y confianza. */
  board: BoardState;
  /** [T4.7] Contratos de los pilotos de toda la parrilla: de ellos sale la alineación de cada temporada. */
  contracts: ContractsState;
  /** [T4.8] Cantera: jóvenes, reserva de cada equipo y sustituciones decididas para la próxima ronda. */
  academy: AcademyState;
  /** [T4.11] Edad de cada piloto de la parrilla en la temporada en curso. */
  ages: Ages;
  /** [T4.5] Personal técnico fichado y mercado de la temporada (ausente en las partidas anteriores). */
  staff?: StaffState;
  /** [TL5] Tu librea (ausente en las partidas anteriores o si no la has hecho: la de tu equipo). */
  livery?: PlayerLivery;
  /** [PW7] Los cascos que has cambiado, por piloto (los demás llevan el de por defecto). */
  helmets?: Record<string, HelmetConfig>;
  /** [MD6] Desafío: el mercado mira el coche de cada año y cada invierno puede haber un fichaje sonado. */
  marketByForm?: boolean;
  /** [MD6] Tus pilotos que piden salir (ánimo por debajo de 20): dejan el equipo en el invierno. */
  wantsOut?: string[];
  /** [MD6] Fichaje sonado del último invierno. */
  lastBombazo?: { driverId: string; name: string; from: string; to: string; season: number };
}

export const MANAGEMENT_STORAGE_KEY = 'f1_management';

/** Gestión de una partida nueva (o de una partida anterior que no la tenía): saldos iniciales. */
export function startManagement(playerTeamId: string, season = 1, seed = 0, year?: number): ManagementState {
  const teamId = TEAMS[playerTeamId] ? playerTeamId : Object.keys(TEAMS)[0];
  return {
    version: 1, playerTeamId: teamId, seed,
    finance: startFinance(Object.keys(TEAMS), season), facilities: startFacilities(), pitCrews: startPitCrews(), sponsors: startSponsors(season, seed),
    board: startBoard(teamId), contracts: startContracts(season, seed, year), academy: startAcademy(seed), ages: startAges(year),
    staff: startStaff(season, seed),
  };
}

/**
 * Comprueba una gestión ya convertida a objeto. Las piezas que añadió una tarea posterior pueden faltar (se guardó
 * antes de que existieran), pero si están tienen que ser legibles.
 */
export function isManagement(data: unknown): boolean {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  const state = data as Record<string, unknown>;
  return state.version === 1 && typeof state.playerTeamId === 'string' && Boolean(TEAMS[state.playerTeamId]) && isFinance(state.finance)
    && (state.seed === undefined || Number.isInteger(state.seed))
    && (state.facilities === undefined || isFacilities(state.facilities)) && (state.pitCrews === undefined || isPitCrews(state.pitCrews))
    && (state.sponsors === undefined || isSponsors(state.sponsors)) && (state.board === undefined || isBoard(state.board))
    && (state.contracts === undefined || isContracts(state.contracts)) && (state.academy === undefined || isAcademy(state.academy))
    && (state.ages === undefined || isAges(state.ages));
}


const withoutLivery = <T extends { livery?: unknown; helmets?: unknown }>(state: T): Omit<T, 'livery' | 'helmets'> => { const { livery: _drop, helmets: _helmets, principal: _principal, ...rest } = state as T & { principal?: unknown }; void _principal; void _drop; void _helmets; return rest as unknown as Omit<T, 'livery' | 'helmets'>; };

/** La gestión de un objeto guardado, con sus piezas ausentes en su estado inicial; null si no es legible. */
/**
 * [PW5, 10/12/2026] Tu livery con los patrocinadores firmados en su sitio: se colocan solos, el que más paga en el pontón y
 * en las placas del alerón, el segundo en la tapa motor y el tercero en el morro. La app lo aplica al guardar y al cargar,
 * así lo guardado antes en los huecos deja de mandar.
 */
export function withPlacedSponsors(state: ManagementState): ManagementState {
  return state.livery ? { ...state, livery: withSponsors(state.livery, carSponsors(state.sponsors, state.playerTeamId)) } : state;
}

export function readManagement(data: unknown): ManagementState | null {
  if (!isManagement(data)) return null;
  const state = data as Partial<ManagementState> & Pick<ManagementState, 'version' | 'playerTeamId' | 'finance'>;
  const seed = state.seed ?? 0;
  const contracts = state.contracts ?? startContracts(state.finance.season, seed);
  return {
    ...withoutLivery(state), seed, facilities: state.facilities ?? startFacilities(), pitCrews: state.pitCrews ?? startPitCrews(),
    sponsors: state.sponsors ?? startSponsors(state.finance.season, seed), board: state.board ?? startBoard(state.playerTeamId),
    contracts, academy: state.academy ?? startAcademy(seed), ages: state.ages ?? agesFor(contracts),
    staff: isStaff(state.staff) ? state.staff : startStaff(state.finance.season, seed),
    ...(cleanPrincipal(state.principal) ? { principal: cleanPrincipal(state.principal) } : {}),
    // [TL5] Una librea que no se entiende se descarta (el coche vuelve a la de su equipo).
    // [PW3] Y una con «Geométrico» o «Fibra» se pone al día (Panal; liso con «Carbono visto»).
    ...(isPlayerLivery(state.livery) ? { livery: upgradeLivery(state.livery) } : {}),
    // [PW7] Un casco guardado que no se entiende se descarta: ese piloto vuelve al de por defecto.
    ...(Object.keys(cleanHelmets(state.helmets)).length ? { helmets: cleanHelmets(state.helmets) } : {}),
  };
}

/** [PW7] Guarda el casco de un piloto; con null vuelve al de por defecto («Original»). */
export function withHelmet(state: ManagementState, driverId: string, config: HelmetConfig | null): ManagementState {
  const { [driverId]: _old, ...rest } = state.helmets ?? {};
  void _old;
  return { ...state, helmets: config ? { ...rest, [driverId]: config } : rest };
}

/** Lee la gestión guardada; si falta o no es legible, empieza con los saldos iniciales y ese equipo. */
export function parseManagement(text: string | null, fallbackTeamId: string, season = 1, seed = 0): ManagementState {
  try {
    const state = readManagement(text ? JSON.parse(text) : null);
    if (state) return state;
  } catch { /* guardado ilegible */ }
  return startManagement(fallbackTeamId, season, seed);
}

/** Lo que se liquida en una ronda: los puntos de cada equipo y, [T4.2], los daños de sus coches. */
export interface RoundSettlement {
  round: number;
  format: RoundFormat;
  points: Record<string, number>;
  damages?: { teamId: string; amount: number; label: string }[];
  /** [T4.6] Paradas de la carrera, con su tiempo de servicio, para la estadística de cada equipo de boxes. */
  stops?: { teamId: string; serviceSec: number }[];
  /** [T4.9] Resultado oficial de la carrera, para los objetivos de patrocinio. Sin él no hay patrocinio que pagar. */
  result?: ResultLine[];
  /** [GP1] Objetivo que la junta fijó para este Gran Premio; sin él, la junta solo mira el resultado (lo de siempre). */
  objective?: GpObjective;
}

/**
 * Liquida una ronda (Gran Premio, sprint o ronda saltada): una sola vez por ronda y formato. Si ya estaba liquidada no
 * cambia nada, tampoco los daños.
 */
/**
 * [PW6, 11/12/2026] Lo que mueve una ronda normal del equipo del jugador sin contar puntos ni primas: el ingreso fijo, el
 * patrocinio fijo, la operación, los intereses, el mantenimiento y los sueldos (pilotos, reserva y personal técnico).
 * Es la previsión de la sede antes de jugar la primera ronda.
 */
export function fixedRoundNet(state: ManagementState): number {
  const teamId = state.playerTeamId;
  const sponsorship = (state.sponsors.teams[teamId]?.deals ?? []).reduce((sum, deal) => sum + deal.perRound, 0);
  return FINANCE.ROUND_INCOME + sponsorship - FINANCE.OPERATION_COST - interestOn(balanceOf(state.finance, teamId)) - maintenanceOf(state.facilities, teamId)
    - roundSalaries(state.contracts, teamId) - reserveSalary(state.academy, teamId) - roundStaffSalaries(state.staff, teamId);
}

export function settleManagementRound(state: ManagementState, round: RoundSettlement): ManagementState {
  let finance = settleRound(state.finance, { round: round.round, format: round.format, points: round.points, detailed: [state.playerTeamId] });
  if (finance === state.finance) return state;
  for (const damage of round.damages ?? []) finance = charge(finance, damage.teamId, { round: round.round, kind: 'danos', label: damage.label, amount: damage.amount });
  // [T4.9] Con el resultado oficial de un Gran Premio llega el patrocinio: el fijo de los contratos y las primas ganadas.
  if (round.format === 'gp' && round.result) {
    for (const teamId of Object.keys(state.sponsors.teams)) {
      const income = roundSponsorship(state.sponsors, teamId, round.result);
      finance = credit(finance, teamId, { round: round.round, kind: 'patrocinio', label: `Patrocinio (${income.contracts} ${income.contracts === 1 ? 'contrato' : 'contratos'})`, amount: income.fixed });
      for (const bonus of income.bonuses) finance = credit(finance, teamId, { round: round.round, kind: 'prima', label: bonus.label, amount: bonus.amount });
    }
  }
  // [T4.10] La junta juzga la ronda del equipo del jugador (con la deuda que tenía al empezarla).
  const board = settleBoard(state.board, { round: round.round, format: round.format, teamId: state.playerTeamId, rows: round.result, atDebtLimit: atDebtLimit(state.finance, state.playerTeamId), objective: round.objective });
  // [T4.4] En un Gran Premio o una ronda saltada se paga el mantenimiento de las instalaciones y avanza la obra.
  if (round.format === 'sprint') return { ...state, finance, board };
  for (const teamId of Object.keys(state.facilities.teams)) {
    finance = charge(finance, teamId, { round: round.round, kind: 'mantenimiento', label: 'Mantenimiento de las instalaciones', amount: maintenanceOf(state.facilities, teamId) });
  }
  // [T4.7] Y los sueldos de los dos pilotos de cada equipo.
  for (const teamId of Object.keys(state.facilities.teams)) {
    finance = charge(finance, teamId, { round: round.round, kind: 'sueldos', label: 'Sueldos de los pilotos', amount: roundSalaries(state.contracts, teamId) });
    // [T4.8] Y el del reserva.
    finance = charge(finance, teamId, { round: round.round, kind: 'cantera', label: 'Sueldo del piloto reserva', amount: reserveSalary(state.academy, teamId) });
    // [T4.5] Y el del personal técnico fichado (el de la casa va en la operación).
    finance = charge(finance, teamId, { round: round.round, kind: 'sueldos', label: 'Sueldos del personal técnico', amount: roundStaffSalaries(state.staff, teamId) });
  }
  // [T4.6] Pasa la semana del equipo de boxes (fatiga y entrenamiento) y se anotan sus paradas.
  // [T4.8] Tras un Gran Premio los reservas mejoran y las sustituciones se acaban; una ronda saltada no cuenta.
  const academy = round.format === 'gp' ? advanceAcademy(state.academy) : state.academy;
  return {
    ...state, finance, board, academy, facilities: advanceFacilities(state.facilities), pitCrews: advancePitCrews(state.pitCrews, round.stops),
    // [T4.5] Se incorporan los fichajes cuya fecha ha llegado.
    ...(state.staff ? { staff: advanceStaff(state.staff, round.round) } : {}),
  };
}

/** Cierra la temporada con la clasificación final de constructores (del primero al último). */
export function closeManagementSeason(state: ManagementState, constructorsOrder: string[], extra: { teamOrder?: string[] } = {}): ManagementState {
  // [T4.10] Balance de la junta: prima o recorte y, con la confianza a cero, destitución y paso a otro equipo.
  const place = constructorsOrder.indexOf(state.playerTeamId);
  const verdict = closeBoard(state.board, state.playerTeamId, place >= 0 ? place + 1 : 10, state.finance.season);
  let finance = closeFinanceSeason(state.finance, constructorsOrder);
  const { contracts, signedBombazo } = winterMarket(state, extra.teamOrder);
  const movement = { round: 0, kind: 'junta' as const, amount: Math.abs(verdict.money) };
  if (verdict.money > 0) finance = credit(finance, state.playerTeamId, { ...movement, label: 'Prima de la junta: objetivo cumplido' });
  if (verdict.money < 0) finance = charge(finance, state.playerTeamId, { ...movement, label: 'Recorte de la junta: objetivo no cumplido' });
  return {
    ...state, playerTeamId: verdict.teamId, board: verdict.board, finance, pitCrews: resetCrewSeason(state.pitCrews),
    // [T4.5] Vencen los contratos del personal y llega el mercado de la temporada nueva.
    ...(state.staff ? { staff: closeStaffSeason(state.staff, state.seed) } : {}),
    // [T4.9] Vencen los contratos de patrocinio que llegaban hasta esta temporada y llegan ofertas nuevas.
    sponsors: renewSponsors(state.sponsors, state.finance.season, state.seed),
    contracts, academy: winterAcademy(state.academy, contracts, state.finance.season, state.seed), ages: advanceAges(state.ages, contracts, state.academy),
    ...(state.marketByForm ? { wantsOut: [], lastBombazo: signedBombazo } : {}),
  };
}

/**
 * Mercado de invierno de la gestión (T4.7, T4.8, T4.11 y, en el Desafío, MD6): la alineación de la temporada siguiente y
 * el fichaje sonado si lo hubo. [MD6] Los rumores lo usan a mitad de temporada como previsión.
 */
export function winterMarket(state: ManagementState, teamOrder?: string[], poorTeams?: string[]): { contracts: ContractsState; signedBombazo?: ManagementState['lastBombazo'] } {
  // [T4.7] Mercado de invierno: los equipos en el límite de deuda solo pueden pagar sueldos bajos. [T4.8] Entran los
  // jóvenes que han firmado un asiento y los reservas rivales que ya están listos; después se repone la cantera.
  const poor = poorTeams ?? Object.keys(TEAMS).filter(teamId => atDebtLimit(state.finance, teamId));
  // [T4.11] Los veteranos que se retiran dejan su asiento; si faltan pilotos, sube quien más nivel tenga en la cantera.
  const entrants = entrantsOf(state.academy, state.contracts, state.playerTeamId);
  const fillers = Object.values(state.academy.juniors).map(junior => ({ ...junior.driver, teamId: '' })).sort((a, b) => b.talentRating - a.talentRating || a.id.localeCompare(b.id));
  // [MD6] Desafío: un fichaje sonado (una estrella rival que cambia pagando su cláusula), el orden del coche de cada año y
  // la salida de tus pilotos que la pidieron.
  // [MD6] En el Desafío, a partir de 41 años se retiran sí o sí (con contrato o sin él), para que la parrilla se renueve.
  const retiring = [...new Set([...retirementsOf(state.ages, state.contracts, state.finance.season, state.seed),
    ...(state.marketByForm ? Object.keys(state.contracts.contracts).filter(id => (state.ages[id] ?? 0) >= CHALLENGE_RETIRE_AGE) : [])])];
  const bombazo = state.marketByForm ? pickBombazo(state, retiring) : null;
  const market = bombazo ? { ...state.contracts, agreed: { ...state.contracts.agreed, [bombazo.driverId]: bombazo.contract } } : state.contracts;
  const resolved = resolveMarket(market, state.finance.season, state.seed, poor, entrants,
    { retiring, fillers, ...(state.marketByForm ? { teamOrder: teamOrder, leaving: (state.wantsOut ?? []).filter(id => state.contracts.contracts[id]?.teamId === state.playerTeamId) } : {}) });
  // [MD6] En el Desafío, ningún dorsal repetido: el que llega con uno ocupado recibe uno libre.
  const contracts = state.marketByForm ? uniqueNumbers(resolved) : resolved;
  const signedBombazo = bombazo && contracts.contracts[bombazo.driverId]?.teamId === bombazo.contract.teamId
    ? { driverId: bombazo.driverId, name: bombazo.name, from: bombazo.from, to: bombazo.contract.teamId, season: state.finance.season } : undefined;
  return { contracts, ...(signedBombazo ? { signedBombazo } : {}) };
}

/** [MD6] Edad a la que un piloto se retira seguro en el Desafío. */
export const CHALLENGE_RETIRE_AGE = 41;

/** [MD6] Da un dorsal libre a los pilotos que llegan (extra) con uno que ya lleva otro de la parrilla. */
export function uniqueNumbers(contracts: ContractsState): ContractsState {
  const roster = rosterOf(contracts), ids = Object.keys(contracts.contracts).sort((a, b) => Number(Boolean(contracts.extra?.[a])) - Number(Boolean(contracts.extra?.[b])) || a.localeCompare(b));
  const used = new Set<number>(), extra = { ...(contracts.extra ?? {}) };
  for (const id of ids) {
    let number = roster[id]?.number ?? 0;
    if (used.has(number) && extra[id]) { number = 2; while (used.has(number) || number === 17) number++; extra[id] = { ...extra[id], number }; }
    used.add(number);
  }
  return Object.keys(extra).length ? { ...contracts, extra } : contracts;
}

/**
 * [MD6] Fichaje sonado del invierno (la mitad de los inviernos, con la semilla): el piloto más valorado de un rival con
 * contrato en vigor ficha por otro rival que tiene un asiento libre, pagando su cláusula. Nunca un piloto tuyo ni hacia tu
 * equipo, ni quien se retira o ya tiene acuerdo.
 */
export function pickBombazo(state: ManagementState, retiring: string[] = []): { driverId: string; name: string; from: string; contract: Contract } | null {
  const season = state.finance.season, all = state.contracts.contracts;
  const rng = mulberry32(streamSeed(state.seed, `bombazo-${season}`));
  if (rng() >= 0.5) return null;
  const stars = Object.keys(all).filter(id => all[id].teamId !== state.playerTeamId && all[id].until > season && !state.contracts.agreed[id] && !retiring.includes(id))
    .sort((a, b) => driverValue(b, state.contracts) - driverValue(a, state.contracts) || a.localeCompare(b)).slice(0, 4);
  const star = stars[Math.floor(rng() * stars.length)];
  if (!star) return null;
  const open = Object.keys(TEAMS).filter(teamId => teamId !== state.playerTeamId && teamId !== all[star].teamId
    && Object.values(all).some(contract => contract.teamId === teamId && contract.until <= season)).sort();
  const to = open[Math.floor(rng() * open.length)];
  if (!to) return null;
  const driver = rosterOf(state.contracts)[star];
  return { driverId: star, name: driver ? `${driver.firstName} ${driver.lastName}` : star, from: all[star].teamId, contract: { teamId: to, salary: Math.round(all[star].salary * 1.3), until: season + 3 } };
}
