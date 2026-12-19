// [PW7, 11/12/2026] Los cascos de los pilotos: cada uno con su diseño (uno de 8, dibujados en VectorCraft, sin copiar
// ningún casco real), el color de su equipo de base, el acento del equipo de segundo y el detalle y el dorsal en el color
// que contraste. Los de tus pilotos se cambian en Equipo › Editar casco y se guardan en la gestión (`helmets`).
import { TEAMS } from './teams';

export const HELMET_DESIGNS = ['franjas', 'estrellas', 'llamas', 'chevron', 'rayo', 'cuadros', 'corona', 'degradado'] as const;
export type HelmetDesign = typeof HELMET_DESIGNS[number];

export const DESIGN_NAMES: Record<HelmetDesign, string> = {
  franjas: 'Franjas', estrellas: 'Estrellas', llamas: 'Llamas', chevron: 'Chevron',
  rayo: 'Rayo', cuadros: 'Cuadros', corona: 'Corona', degradado: 'Degradado',
};

export type HelmetSlot = 'base' | 'second' | 'detail' | 'number';
export const HELMET_SLOTS: readonly (readonly [HelmetSlot, string])[] = [['base', 'Base'], ['second', 'Segundo'], ['detail', 'Detalle'], ['number', 'Dorsal']];

export type HelmetAdorno = 'flag' | 'stars' | 'initials';
export const HELMET_ADORNOS: readonly (readonly [HelmetAdorno, string])[] = [['flag', 'Bandera'], ['stars', 'Estrellas'], ['initials', 'Iniciales']];

export interface HelmetConfig {
  design: HelmetDesign;
  base: string;
  second: string;
  detail: string;
  number: string;
  flag: boolean;
  stars: boolean;
  initials: boolean;
}

/**
 * El diseño de cada piloto. Lo repartió una vez `scratch/pw7/disenos.mjs`: los 8 por igual y nunca el mismo entre dos
 * compañeros de equipo en la parrilla de partida ni en las de 2023 a 2026. Un piloto que no está aquí (un joven de la
 * cantera) saca el suyo de su identificador.
 */
const DESIGN_OF: Record<string, HelmetDesign> = {
  verstappen: 'chevron', lawson: 'estrellas', norris: 'corona', piastri: 'degradado', hamilton: 'cuadros', leclerc: 'rayo',
  russell: 'franjas', antonelli: 'llamas', alonso: 'chevron', stroll: 'rayo', gasly: 'estrellas', doohan: 'franjas',
  sainz: 'llamas', albon: 'cuadros', tsunoda: 'corona', hadjar: 'degradado', hulkenberg: 'rayo', bortoleto: 'chevron',
  ocon: 'corona', bearman: 'estrellas', perez: 'cuadros', bottas: 'llamas', zhou: 'degradado', magnussen: 'franjas',
  sargeant: 'rayo', devries: 'cuadros', ricciardo: 'estrellas', colapinto: 'franjas', lindblad: 'llamas',
};

const LIGHT = '#F4F4F4';
const DARK = '#111111';
const HEX = /^#[0-9a-fA-F]{6}$/;

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

/** Blanco roto o casi negro, el que más se lee sobre ese color. */
export function contrastInk(color: string): string {
  return HEX.test(color) && contrast(color, DARK) > contrast(color, LIGHT) ? DARK : LIGHT;
}

const hash = (text: string) => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

export function designOf(driverId: string): HelmetDesign {
  return DESIGN_OF[driverId] ?? HELMET_DESIGNS[hash(driverId) % HELMET_DESIGNS.length];
}

/** El casco de un piloto si nadie lo ha cambiado: su diseño en los colores de su equipo, sin adornos. */
export function defaultHelmet(driverId: string, teamId: string): HelmetConfig {
  const team = TEAMS[teamId];
  const base = team?.color && HEX.test(team.color) ? team.color : '#8A8A8A';
  const second = team?.accentColor && HEX.test(team.accentColor) ? team.accentColor : contrastInk(base);
  return { design: designOf(driverId), base, second, detail: contrastInk(second), number: contrastInk(base), flag: false, stars: false, initials: false };
}

export function isHelmetConfig(data: unknown): data is HelmetConfig {
  if (!data || typeof data !== 'object') return false;
  const c = data as Record<string, unknown>;
  return (HELMET_DESIGNS as readonly unknown[]).includes(c.design)
    && (['base', 'second', 'detail', 'number'] as const).every(k => typeof c[k] === 'string' && HEX.test(c[k] as string))
    && (['flag', 'stars', 'initials'] as const).every(k => typeof c[k] === 'boolean');
}

/** El casco que lleva: el guardado si es tuyo y se entiende; si no, el de por defecto. */
export function helmetFor(driverId: string, teamId: string, saved?: Record<string, HelmetConfig>): HelmetConfig {
  const own = saved?.[driverId];
  return isHelmetConfig(own) ? own : defaultHelmet(driverId, teamId);
}

/** Los cascos guardados que se entienden (los demás se descartan y vuelven al de por defecto). */
export function cleanHelmets(data: unknown): Record<string, HelmetConfig> {
  if (!data || typeof data !== 'object') return {};
  return Object.fromEntries(Object.entries(data as Record<string, unknown>).filter(([, c]) => isHelmetConfig(c))) as Record<string, HelmetConfig>;
}

export const withDesign = (config: HelmetConfig, design: HelmetDesign): HelmetConfig => ({ ...config, design });
export const withColor = (config: HelmetConfig, slot: HelmetSlot, color: string): HelmetConfig => ({ ...config, [slot]: color });
export const withAdorno = (config: HelmetConfig, adorno: HelmetAdorno): HelmetConfig => ({ ...config, [adorno]: !config[adorno] });

export function initialsOf(firstName = '', lastName = ''): string {
  return `${firstName.trim()[0] ?? ''}${lastName.trim()[0] ?? ''}`.toUpperCase();
}

/** El código de país de una bandera emoji («🇪🇸» → «es»); null si no es una bandera de dos letras. */
export function flagIso(emoji?: string): string | null {
  const points = [...(emoji ?? '')].map(c => c.codePointAt(0) ?? 0);
  if (points.length !== 2 || points.some(p => p < 0x1f1e6 || p > 0x1f1ff)) return null;
  return points.map(p => String.fromCharCode(p - 0x1f1e6 + 97)).join('');
}
