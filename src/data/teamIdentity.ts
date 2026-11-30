// [MD17, 29/11/2026] Nombre y colores de tu equipo en el Desafío. Alcance aprobado por el usuario («Sí, adelante», opción
// A): al empezar, el equipo elegido se puede renombrar (nombre largo y corto) y tomar tres colores; el paso se puede
// saltar. La identidad se guarda en la partida del Desafío y se aplica sobre la fuerza del año de tu equipo (nombre, nombre
// corto, colores y livery de partida), que es de donde el juego saca el nombre y los colores; vale todos los años.
// Siguen siendo diez equipos y los rivales no cambian. El editor completo de la livery es MD18.
import { TEAMS } from './teams';
import { seasonTeamName } from './seasonLiveries';
import type { SeasonLivery } from './seasonLiveries';
import { colorDistance, defaultPlayerLivery, playerSeasonLivery } from './playerLivery';

export interface TeamIdentity {
  /** Nombre largo (hasta 28 letras). */
  name: string;
  /** Nombre corto (hasta 12 letras): tablas, prensa y marcadores. */
  shortName: string;
  /** Color principal, secundario y de acento (#rrggbb). */
  colors: [string, string, string];
}

export const IDENTITY = {
  NAME_MAX: 28,
  SHORT_MAX: 12,
  /** Tope al leer una partida (los nombres propios del juego pueden pasar de 28). */
  SAVED_MAX: 40,
  /** Por debajo de esta distancia dos colores casi no se distinguen (la misma regla que el editor de TL5). */
  MIN_COLOR_DISTANCE: 60,
  /** Años con nombre propio de cada equipo (después de 2026 se queda el de 2026). */
  YEARS: [2023, 2024, 2025, 2026],
} as const;

/**
 * Equipos, motoristas y patrocinadores reales de la F1 reciente: un nombre que los contenga como palabras se rechaza
 * (las parodias del juego, como «Red Bulla» o «Haasta», no coinciden porque la palabra es otra).
 */
export const REAL_BRANDS = [
  'mclaren', 'red bull', 'redbull', 'ferrari', 'scuderia ferrari', 'mercedes', 'amg', 'aston martin', 'alpine', 'renault',
  'williams', 'haas', 'sauber', 'kick sauber', 'stake', 'alfa romeo', 'alphatauri', 'toro rosso', 'racing bulls', 'visa cash app',
  'rb', 'audi', 'cadillac', 'andretti', 'honda', 'ford', 'porsche', 'lotus', 'brawn', 'jordan', 'minardi', 'force india',
  'racing point', 'benetton', 'tyrrell', 'oracle', 'petronas', 'aramco', 'moneygram', 'cash app', 'bwt', 'shell', 'santander',
  'hp', 'rolex', 'pirelli', 'heineken', 'dhl', 'cognizant', 'crypto com', 'tag heuer', 'google', 'monster', 'castrol',
  'mobil', 'kingspan', 'gulf', 'bybit', 'okx', 'globant', 'tommy hilfiger', 'ineos', 'unilever', 'stake f1', 'atlassian',
];

/** Minúsculas, sin acentos y solo letras y números separados por un espacio. */
export function normalizeName(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** ¿Contiene el nombre una marca real como palabras enteras? */
export function realBrandIn(text: string): string | null {
  const words = ` ${normalizeName(text)} `;
  return REAL_BRANDS.find(brand => words.includes(` ${brand} `)) ?? null;
}

/** Nombres de los otros nueve equipos (largos de cada año y cortos), normalizados. */
function rivalNames(teamId: string): Set<string> {
  const out = new Set<string>();
  for (const id of Object.keys(TEAMS)) {
    if (id === teamId) continue;
    out.add(normalizeName(TEAMS[id].name));
    out.add(normalizeName(TEAMS[id].shortName));
    for (const year of IDENTITY.YEARS) out.add(normalizeName(seasonTeamName(id, year)));
  }
  return out;
}

const HEX = /^#[0-9a-fA-F]{6}$/;
const COLOR_NAMES = ['principal', 'secundario', 'de acento'];

/** Los nombres que ya tiene tu equipo en el juego (los largos de cada año y el corto), normalizados. */
function ownNames(teamId: string): Set<string> {
  const team = TEAMS[teamId];
  return new Set(team ? [team.name, team.shortName, ...IDENTITY.YEARS.map(year => seasonTeamName(teamId, year))].map(normalizeName) : []);
}

/**
 * Lo que falla de una identidad (vacío: vale). Los nombres se comparan sin espacios de sobra, mayúsculas ni acentos. Los
 * nombres que ya tiene tu equipo en el juego (parodias que a veces pasan del largo o llevan una palabra real) valen tal cual.
 */
export function identityProblems(identity: TeamIdentity, teamId: string): string[] {
  const out: string[] = [];
  const name = identity.name.trim(), short = identity.shortName.trim();
  const own = ownNames(teamId), ownName = own.has(normalizeName(name)), ownShort = own.has(normalizeName(short));
  if (!name) out.push('Falta el nombre largo');
  else if (name.length > IDENTITY.NAME_MAX && !ownName) out.push(`El nombre largo tiene más de ${IDENTITY.NAME_MAX} letras`);
  if (!short) out.push('Falta el nombre corto');
  else if (short.length > IDENTITY.SHORT_MAX && !ownShort) out.push(`El nombre corto tiene más de ${IDENTITY.SHORT_MAX} letras`);
  const rivals = rivalNames(teamId);
  if (name && rivals.has(normalizeName(name))) out.push('El nombre largo es el de otro equipo');
  if (short && rivals.has(normalizeName(short))) out.push('El nombre corto es el de otro equipo');
  const brand = realBrandIn(`${ownName ? '' : name} ${ownShort ? '' : short}`);
  if (brand) out.push('No se pueden usar nombres de equipos ni marcas reales');
  if (!identity.colors.every(color => HEX.test(color))) out.push('Los colores tienen que ser #rrggbb');
  else for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) {
    if (colorDistance(identity.colors[i], identity.colors[j]) < IDENTITY.MIN_COLOR_DISTANCE) out.push(`El color ${COLOR_NAMES[i]} y el ${COLOR_NAMES[j]} casi no se distinguen`);
  }
  return out;
}

/** La identidad limpia (sin espacios de sobra y colores en mayúsculas). */
export function cleanIdentity(identity: TeamIdentity): TeamIdentity {
  const tidy = (text: string) => text.trim().replace(/\s+/g, ' ');
  return { name: tidy(identity.name), shortName: tidy(identity.shortName), colors: identity.colors.map(color => color.toUpperCase()) as [string, string, string] };
}

/** La identidad de partida en el paso «Identidad»: el nombre del año, el corto y los colores del equipo. */
export function defaultIdentity(teamId: string, year: number, livery?: SeasonLivery): TeamIdentity {
  const team = TEAMS[teamId];
  const primary = (livery?.primary ?? team?.color ?? '#8A94A6').toUpperCase(), secondary = (livery?.secondary ?? team?.accentColor ?? '#1F2937').toUpperCase();
  const accent = colorDistance(primary, '#ffffff') < IDENTITY.MIN_COLOR_DISTANCE || colorDistance(secondary, '#ffffff') < IDENTITY.MIN_COLOR_DISTANCE ? '#141414' : '#FFFFFF';
  return { name: seasonTeamName(teamId, year), shortName: team?.shortName ?? teamId, colors: [primary, secondary, accent] };
}

/** ¿Es una identidad leída de una partida guardada? */
export function isTeamIdentity(data: unknown): data is TeamIdentity {
  if (!data || typeof data !== 'object') return false;
  const d = data as Record<string, unknown>;
  return typeof d.name === 'string' && d.name.trim().length > 0 && d.name.length <= IDENTITY.SAVED_MAX
    && typeof d.shortName === 'string' && d.shortName.trim().length > 0 && d.shortName.length <= IDENTITY.SAVED_MAX
    && Array.isArray(d.colors) && d.colors.length === 3 && d.colors.every(color => typeof color === 'string' && HEX.test(color));
}

/** Texto legible sobre un color: blanco o casi negro. */
export function textColorOn(color: string): string {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.6 ? '#141414' : '#ffffff';
}

/** Lo que la identidad pone en la fuerza del año de tu equipo: nombres, colores y la livery de partida con tus colores. */
export function identityLook(identity: TeamIdentity, teamId: string, year: number, sponsors: readonly string[] = []) {
  const [primary, secondary, accent] = identity.colors;
  const base = defaultPlayerLivery(primary, secondary, sponsors);
  const livery = playerSeasonLivery({ ...base, colors: [primary, secondary, accent], numberColor: textColorOn(primary) === '#ffffff' ? '#FFFFFF' : '#141414' }, teamId, year);
  return { name: identity.name, shortName: identity.shortName, color: primary, accentColor: secondary, textColor: textColorOn(primary), identity, livery };
}

/** La fuerza del año con tu identidad en tu equipo (sin identidad, tal cual). */
export function withIdentity<T extends Record<string, { livery?: SeasonLivery }>>(form: T | null, teamId: string, year: number, identity: TeamIdentity | undefined): T | null {
  if (!form || !identity || !form[teamId]) return form;
  return { ...form, [teamId]: { ...form[teamId], ...identityLook(identity, teamId, year, form[teamId].livery?.sponsors ?? []) } };
}

/** Nombre corto de un equipo con la fuerza del año (tu identidad si la hay; si no, el de siempre). */
export function shortNameOf(teamId: string, form?: Record<string, { shortName?: string }> | null): string {
  return form?.[teamId]?.shortName ?? TEAMS[teamId]?.shortName ?? teamId;
}


/** Color de acento de la interfaz con tu identidad: el primero de tus colores que se lee sobre fondo oscuro. */
export function identityAccent(identity: TeamIdentity): string {
  const light = (color: string) => { const [r, g, b] = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16) / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  return identity.colors.find(color => light(color) > 0.18) ?? '#E6E8EB';
}

/**
 * Cambia en un informe ya hecho (ronda, invierno) los textos que son el nombre original de tu equipo por los tuyos: el
 * nombre largo de cualquier año por tu nombre largo y el corto por tu corto. Solo textos enteros iguales.
 */
export function renameTeam<T>(value: T, teamId: string, identity: TeamIdentity | undefined): T {
  if (!identity || !TEAMS[teamId]) return value;
  const long = new Set<string>([TEAMS[teamId].name, ...IDENTITY.YEARS.map(year => seasonTeamName(teamId, year))]);
  const short = TEAMS[teamId].shortName;
  const walk = (v: unknown): unknown => {
    if (typeof v === 'string') return long.has(v) ? identity.name : v === short ? identity.shortName : v;
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(value) as T;
}
