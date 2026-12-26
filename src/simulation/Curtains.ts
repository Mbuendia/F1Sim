/**
 * [AV7] Cortinillas: cuándo sale cada una (entrada al Gran Premio, ganador y campeón) y con qué datos. Cuentas puras con
 * lo que ya sabe el juego: la parrilla, el resultado y el campeonato. No toca la carrera ni inventa nada; en una carrera
 * libre no hay ronda ni campeonato que enseñar. Las pinta components/CurtainScreen.tsx.
 */
import type { ChampionshipState } from './Championship';
import { constructorsChampionship, driverStandings } from './Championship';
import type { RaceResult } from './RaceResult';

export type CurtainKind = 'gp' | 'ganador' | 'campeon';
/** Lo que dura cada una (s) y lo que se queda quieta con «reducir movimiento». */
export const CURTAIN_SECONDS: Record<CurtainKind, number> = { gp: 5, ganador: 4.6, campeon: 8 };
export const CURTAIN_STILL_SECONDS: Record<CurtainKind, number> = { gp: 3, ganador: 3, campeon: 5 };
/** Lo que tarda la cuchilla en tapar la pantalla (s): ahí cambia lo que hay debajo, al entrar y al salir. */
export const BLADE_SECONDS = 0.36;
/** Cuándo se puede cargar lo pesado detrás (s): antes, Chrome aún está pintando las piezas y se quedarían paradas. */
export const SETTLED_SECONDS: Record<CurtainKind, number> = { gp: 2.1, ganador: 1.5, campeon: 1.6 };

export interface CurtainMoment {
  /** El ajuste «Cortinillas». */
  on: boolean;
  mode: 'career' | 'free';
  format: 'gp' | 'sprint';
  /** Multijugador. */
  shared: boolean;
  /** Carrera automática («Simular la carrera»). */
  auto: boolean;
  /** Es algo que ya había pasado al abrir la partida: la salida ya dada o la carrera ya acabada. */
  resumed: boolean;
  /** Ya ha salido en esta carrera. */
  seen: boolean;
  /** La carrera cuenta para la temporada. */
  counts?: boolean;
  /** Es la última de la temporada. */
  last?: boolean;
}

export function curtainDue(kind: CurtainKind, m: CurtainMoment): boolean {
  if (!m.on || m.shared || m.auto || m.resumed || m.seen || m.format === 'sprint') return false;
  return kind !== 'campeon' || (m.mode === 'career' && Boolean(m.counts && m.last));
}

export interface CurtainDriver { code: string; firstName: string; lastName: string; number: number }
export interface CurtainTeam { id: string; name: string; color: string }
/** El coche que sale en grande: su equipo, el año del coche (null, el de la carrera libre) y su livery. */
export interface CurtainCar { id: string; year: number | null; livery?: object }

/** Blanco o negro, el que más se lee sobre ese color: 4,5 a 1 como poco sea cual sea. */
export function inkOn(color: string): string {
  const value = /^#[0-9a-f]{6}$/i.test(color) ? [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255) : [0, 0, 0];
  const [r, g, b] = value.map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (light + 0.05) / 0.05 >= 1.05 / (light + 0.05) ? '#000000' : '#ffffff';
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** «Gran Premio d'Italia»: lo común en pequeño y el lugar en grande, en el orden en que está escrito. */
export function gpNameParts(name: string): { text: string; big: boolean }[] {
  const before = /^(Gran Premio|Grande Prêmio|Grand Prix)( de la | de | d')(.+)$/.exec(name);
  if (before) return [{ text: (before[1] + before[2]).trim(), big: false }, { text: before[3], big: true }];
  const after = /^(.+) (Grand Prix)$/.exec(name);
  return after ? [{ text: after[1], big: true }, { text: after[2], big: false }] : [{ text: name, big: true }];
}

export interface TrackOutline { width: number; height: number; path: string; finish: string }
const OUTLINE_POINTS = 260, FINISH_HALF = 38;

/** El trazado en una caja de 1.000 de lado mayor, desde la línea de meta y en el sentido de la carrera. */
export function trackOutline(points: readonly { x: number; y: number }[]): TrackOutline {
  const xs = points.map(p => p.x), ys = points.map(p => p.y), x0 = Math.min(...xs), y0 = Math.min(...ys);
  const w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, k = 1000 / Math.max(w, h, 1e-6);
  const line = Array.from({ length: OUTLINE_POINTS }, (_, i) => { const p = points[Math.floor(i / OUTLINE_POINTS * points.length)]; return [(p.x - x0) * k, (p.y - y0) * k]; });
  const [[ax, ay], [bx, by]] = line, length = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / length * FINISH_HALF, ny = (bx - ax) / length * FINISH_HALF;
  const at = (x: number, y: number) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  return { width: Math.round(w * k), height: Math.round(h * k), path: `M${line.map(([x, y]) => at(x, y)).join('L')}Z`, finish: `M${at(ax - nx, ay - ny)}L${at(ax + nx, ay + ny)}` };
}

/** Cómo llega un piloto a esta carrera en el campeonato. */
export function standingNote(championship: ChampionshipState, code: string): string {
  if (!championship.races.length) return 'Primera carrera del año';
  const table = driverStandings(championship), i = table.findIndex(row => row.driverCode === code);
  if (i < 0) return 'Aún no ha corrido este año';
  const gap = i === 0 ? table[0].points - (table[1]?.points ?? 0) : table[0].points - table[i].points;
  if (i === 0) return gap ? `Líder del campeonato, con ${gap} de ventaja` : 'Líder del campeonato, empatado';
  return gap ? `${i + 1}.º del campeonato, a ${plural(gap, 'punto', 'puntos')}` : `${i + 1}.º del campeonato, empatado`;
}

export interface GrandPrixCurtain {
  kind: 'gp';
  label: string;
  title: { text: string; big: boolean }[];
  outline: TrackOutline;
  own: { code: string; name: string; start: string; note: string; color: string; ink: string }[];
}

export function gpCurtain({ circuit, points, round, rounds, championship, own }: {
  circuit: { officialGpName: string };
  points: readonly { x: number; y: number }[];
  /** Ronda y total; null si no cuenta para la temporada. */
  round: number | null; rounds: number | null;
  championship: ChampionshipState | null;
  /** Tus pilotos, con su puesto de salida (null, desde el pit lane). */
  own: (CurtainDriver & { team: CurtainTeam; start: number | null })[];
}): GrandPrixCurtain {
  return {
    kind: 'gp', label: round && rounds ? `Ronda ${round} de ${rounds}` : 'Carrera libre',
    title: gpNameParts(circuit.officialGpName), outline: trackOutline(points),
    own: [...own].sort((a, b) => (a.start ?? 99) - (b.start ?? 99)).map(d => ({
      code: d.code, name: d.lastName, start: d.start ? `P${d.start}` : 'PIT',
      note: d.start === null ? 'Sale desde el pit lane' : championship ? standingNote(championship, d.code) : d.team.name,
      color: d.team.color, ink: inkOn(d.team.color),
    })),
  };
}

export interface WinnerCurtain {
  kind: 'ganador';
  gpName: string;
  driver: { first: string; last: string; number: number };
  team: { name: string; color: string; ink: string };
  own: boolean;
  facts: { value: string; label: string }[];
  car?: CurtainCar;
}

/** `championship`, el de antes de esta carrera: su victoria se suma aquí. Null si la carrera no cuenta. */
export function winnerCurtain({ circuit, winner, result, championship, own, car }: {
  circuit: { officialGpName: string };
  /** El primero del podio, con su puesto de salida: null desde el pit lane, undefined si no se sabe. */
  winner: CurtainDriver & { team: CurtainTeam; start: number | null | undefined };
  result: Pick<RaceResult, 'rows'> | null;
  championship: ChampionshipState | null;
  own: boolean;
  car?: CurtainCar;
}): WinnerCurtain {
  const facts: WinnerCurtain['facts'] = [];
  if (winner.start !== undefined) facts.push(winner.start === null ? { value: 'Pit lane', label: 'De donde salió' } : { value: `P${winner.start}`, label: winner.start === 1 ? 'Salía desde la pole' : 'Su puesto de salida' });
  // El tiempo de cada fila ya lleva sus sanciones.
  const first = result?.rows.find(row => row.driverCode === winner.code), second = result?.rows.find(row => row.position === 2);
  if (first?.position === 1 && second) {
    const laps = first.laps - second.laps, name = second.driverName.split(' ').slice(1).join(' ') || second.driverName;
    facts.push({ value: laps > 0 ? plural(laps, 'vuelta', 'vueltas') : `${Math.max(0, second.timeSec - first.timeSec).toFixed(3).replace('.', ',')} s`, label: `Sobre ${name}` });
  }
  if (championship) {
    const before = championship.races.filter(race => race.format === 'gp' && race.rows.some(row => row.driverCode === winner.code && row.position === 1)).length;
    facts.push({ value: `${before + 1}.ª`, label: 'Victoria del año' });
  }
  return {
    kind: 'ganador', gpName: circuit.officialGpName, driver: { first: winner.firstName, last: winner.lastName, number: winner.number },
    team: { name: winner.team.name, color: winner.team.color, ink: inkOn(winner.team.color) }, own, facts, car,
  };
}

export interface ChampionCurtain {
  kind: 'campeon';
  year: number;
  /** `helmet`, su casco si se lo han pintado en el editor. */
  driver: { first: string; last: string; number: number; code: string; id?: string; helmet?: object };
  team: { id: string; name: string; color: string; ink: string };
  own: boolean;
  points: number;
  figures: string;
  /** Ventaja en puntos sobre su mejor rival tras cada ronda (negativa: iba por detrás). */
  lead: number[];
  /** Las rondas que ganó (índices de `lead`). */
  wins: number[];
  firstPlace: string;
  lastPlace: string;
  /** La peor desventaja, si la hubo de verdad (10 puntos o más). */
  comeback: string | null;
  makers: { name: string; color: string; ink: string; car?: CurtainCar };
}

const COMEBACK = 10;
const town = (location: string) => location.split(',')[0].trim();

/** El campeón con el campeonato completo (con la última carrera ya sumada); null si no hay a quién coronar. */
export function championCurtain({ year, championship, driver, team, place, playerTeam, car }: {
  year: number;
  championship: ChampionshipState;
  driver: (code: string) => (CurtainDriver & { id?: string; helmet?: object }) | undefined;
  team: (id: string) => CurtainTeam;
  /** Lugar de un circuito («Monza, Italia»). */
  place: (circuitId: string) => string;
  playerTeam: string;
  car?: (teamId: string) => CurtainCar | undefined;
}): ChampionCurtain | null {
  const champion = driverStandings(championship)[0], makers = constructorsChampionship(championship)[0];
  if (!champion || !makers) return null;
  const code = champion.driverCode, points = new Map<string, number>();
  const lead: number[] = [], wins: number[] = [], places: string[] = [];
  let podiums = 0, teamId = '';
  championship.races.forEach((race, i) => {
    for (const row of race.rows) points.set(row.driverCode, (points.get(row.driverCode) ?? 0) + row.points);
    const mine = race.rows.find(row => row.driverCode === code), position = race.format === 'gp' ? mine?.position ?? null : null;
    if (mine) teamId = mine.teamId;
    if (position !== null && position <= 3) podiums++;
    // El sprint y el Gran Premio del mismo fin de semana son una sola ronda.
    const next = championship.races[i + 1];
    if (race.format === 'sprint' && next?.format === 'gp' && next.circuitId === race.circuitId) return;
    if (position === 1) wins.push(lead.length);
    lead.push((points.get(code) ?? 0) - Math.max(0, ...[...points].filter(([other]) => other !== code).map(([, p]) => p)));
    places.push(town(place(race.circuitId)));
  });
  const sheet = driver(code), names = champion.driverName.split(' '), own = team(teamId), other = team(makers.teamId);
  const worst = Math.min(...lead), at = lead.indexOf(worst);
  return {
    kind: 'campeon', year,
    driver: { first: sheet?.firstName ?? names[0], last: sheet?.lastName ?? names.slice(1).join(' '), number: sheet?.number ?? 0, code, id: sheet?.id, helmet: sheet?.helmet },
    team: { ...own, ink: inkOn(own.color) }, own: teamId === playerTeam, points: champion.points,
    figures: `${plural(champion.points, 'punto', 'puntos')}, ${plural(wins.length, 'victoria', 'victorias')} y ${plural(podiums, 'podio', 'podios')}`,
    lead, wins, firstPlace: places[0], lastPlace: places[places.length - 1],
    comeback: worst <= -COMEBACK ? `Llegó a ir ${-worst} por detrás, tras ${places[at]}.` : null,
    makers: { name: makers.teamName, color: other.color, ink: inkOn(other.color), car: car?.(makers.teamId) },
  };
}

export type CurtainCard = GrandPrixCurtain | WinnerCurtain | ChampionCurtain;
