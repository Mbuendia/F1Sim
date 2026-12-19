// [TL5, 19/11/2026] Tu librea: el jugador elige una plantilla, tres colores, el color del dorsal y dónde va cada uno de
// los patrocinadores (de parodia) que ha firmado su equipo. Alcance elegido por el usuario: editor por zonas, al crear la
// carrera profesional y en cada pretemporada; MD18 lo ampliará con dibujos, acabados y piezas estéticas.
// Se convierte en un dibujo (LiveryArt) que se proyecta sobre la carrocería como las libreas de los equipos: nada de
// pintar zonas sueltas del modelo (ver data/liveryArt.ts y renderer/liveryPaint.ts).
import type { ArtShape, LiveryArt, Pt } from './liveryArt';
import type { SeasonLivery } from './seasonLiveries';
import { DEFAULT_ZONE, FINISHES, FINISH_VALUES, LEGACY_PATTERNS, LIVERY_ZONES, PATTERNS, ZONE_PATTERNS, ZONE_REGIONS, isOwnColor, patternShapes, upgradeZoneStyle } from './liveryZones';
import type { LiveryZone, ZoneColor, ZoneStyle } from './liveryZones';
import type { FinishShape, LiveryFinish } from './liveryArt';

/** Huecos para patrocinadores: el costado del pontón, la tapa motor, el lateral del morro y las placas del alerón. */
export const LIVERY_SLOTS = ['ponton', 'tapa', 'morro', 'placas'] as const;
export type LiverySlot = typeof LIVERY_SLOTS[number];
export const SLOT_LABEL: Record<LiverySlot, string> = { ponton: 'Pontón', tapa: 'Tapa motor', morro: 'Morro', placas: 'Placas del alerón' };

export interface PlayerLivery {
  version: 1;
  template: string;
  /** Color principal, secundario y de acento (#rrggbb). */
  colors: [string, string, string];
  /** Color del dorsal. */
  numberColor: string;
  /** Patrocinador de cada hueco (uno de los firmados por el equipo); sin él, el hueco va vacío. */
  slots: Partial<Record<LiverySlot, string>>;
  /** [MD18] Color, dibujo y acabado de cada zona (sin anotar: la plantilla, liso y con brillo, como en TL5). */
  zones?: Partial<Record<LiveryZone, ZoneStyle>>;
}

const P = (color: string, ...pts: Pt[]): ArtShape => ({ poly: pts, color });
const L = (color: string, width: number, ...pts: Pt[]): ArtShape => ({ line: pts, width, color });
const BELOW = (color: string, front = 0.24, rear = 0.34): ArtShape => P(color, [-0.3, 0], [1.5, 0], [1.5, front * 0.7], [0.75, front], [0.3, (front + rear) / 2], [-0.3, rear]);

/** Plantillas: la idea de una librea real, sin sus marcas. Cada una recibe (principal, secundario, acento). */
interface Template { id: string; name: string; inspiredBy: string; side: (p: string, s: string, a: string) => ArtShape[]; top: (p: string, s: string, a: string) => ArtShape[]; wings: (p: string, s: string, a: string) => [string, string] }
export const LIVERY_TEMPLATES: Template[] = [
  { id: 'flecha', name: 'Flecha', inspiredBy: 'morro y cabina de otro color con un filete a lo largo (estilo de las flechas plateadas)',
    side: (p, s, a) => [BELOW(s), P(s, [0.62, 0.48], [1.5, 0.34], [1.5, 0.6], [0.62, 0.86]), L(a, 0.015, [1.32, 0.42], [0.75, 0.5], [0.25, 0.52])],
    top: (p, s) => [P(s, [0.62, 0], [1.5, 0], [1.5, 0.3], [0.62, 0.35])], wings: (p, s) => [s, s] },
  { id: 'ola', name: 'Ola', inspiredBy: 'una ola que sube del pontón a la tapa motor sobre un color oscuro (estilo papaya)',
    side: (p, s, a) => [P(p, [0.72, 0.5], [1.5, 0.33], [1.5, 0.62], [0.72, 0.82]), P(p, [0.44, 0.3], [0.34, 0.3], [0.17, 0.56], [-0.3, 0.56], [-0.3, 1.1], [0.08, 1.1], [0.27, 0.66]),
      L(a, 0.012, [0.44, 0.3], [0.75, 0.5])],
    top: p => [P(p, [0.72, 0], [1.5, 0], [1.5, 0.35], [0.72, 0.4]), P(p, [-0.3, 0], [0.15, 0], [0.15, 0.6], [-0.3, 0.6])], wings: (p, s) => [s, p] },
  { id: 'toma', name: 'Toma de aire', inspiredBy: 'color mate con la toma de aire y la punta del morro de acento y filetes finos (estilo azul mate)',
    side: (p, s, a) => [P(a, [0.36, 0.74], [0.5, 0.74], [0.5, 1.1], [0.36, 1.1]), P(a, [1.3, 0], [1.5, 0], [1.5, 0.7], [1.3, 0.7]),
      L(s, 0.012, [0.28, 0.55], [0.75, 0.55]), L(s, 0.012, [0.75, 0.5], [1.3, 0.38])],
    top: (p, s, a) => [P(a, [0.36, 0], [0.5, 0], [0.5, 0.15], [0.36, 0.15]), P(a, [1.3, 0], [1.5, 0], [1.5, 0.4], [1.3, 0.4])], wings: p => [p, p] },
  { id: 'clasica', name: 'Clásica', inspiredBy: 'un color con la parte baja oscura y un panel en diagonal en la tapa motor (estilo rojo)',
    side: (p, s, a) => [BELOW(s, 0.26, 0.4), P(a, [0.52, 1.05], [0.36, 1.05], [0.26, 0.62], [0.43, 0.62])],
    top: (p, s, a) => [P(a, [0.36, 0], [0.52, 0], [0.52, 0.22], [0.36, 0.22])], wings: (p, s) => [s, p] },
  { id: 'mitades', name: 'Mitades', inspiredBy: 'la parte delantera de un color y la trasera de otro, con un corte en diagonal (estilo verde y negro)',
    side: (p, s) => [P(p, [0.66, 0], [1.5, 0], [1.5, 1.1], [0.42, 1.1], [0.58, 0.5]), BELOW(s, 0.2, 0.3)],
    top: p => [P(p, [0.4, 0], [1.5, 0], [1.5, 0.6], [0.4, 0.6])], wings: (p, s) => [s, s] },
  { id: 'panel', name: 'Panel', inspiredBy: 'un panel grande en el pontón para el patrocinador principal y el morro de acento (estilo azul y rosa)',
    side: (p, s, a) => [BELOW(s), P(a, [0.2, 0.26], [0.64, 0.26], [0.64, 0.54], [0.2, 0.54]), P(a, [0.75, 0.32], [1.5, 0.28], [1.5, 0.62], [0.75, 0.7])],
    top: (p, s, a) => [P(a, [0.75, 0], [1.5, 0], [1.5, 0.3], [0.75, 0.35])], wings: (p, s, a) => [s, a] },
  { id: 'bloques', name: 'Bloques', inspiredBy: 'morro y bajos de un color y tapa motor y pontón de otro, con un filete (estilo blanco y negro)',
    side: (p, s, a) => [P(s, [-0.3, 0.25], [0.68, 0.25], [0.68, 1.1], [-0.3, 1.1]), BELOW(s, 0.2, 0.3), L(a, 0.012, [1.42, 0.38], [0.68, 0.5])],
    top: (p, s) => [P(s, [-0.3, 0], [0.68, 0], [0.68, 0.6], [-0.3, 0.6])], wings: (p, s, a) => [s, a] },
];

/** Librea de partida: la plantilla «Flecha» con los colores del equipo y sus patrocinadores en orden. */
export function defaultPlayerLivery(primary: string, secondary: string, sponsors: readonly string[]): PlayerLivery {
  const named = sponsors.filter(Boolean);
  return { version: 1, template: 'flecha', colors: [primary, secondary, '#ffffff'], numberColor: '#ffffff',
    slots: Object.fromEntries(LIVERY_SLOTS.map((slot, i) => [slot, named[i]]).filter(([, name]) => name)) };
}

const hex = /^#[0-9a-fA-F]{6}$/;
const rgb = (c: string) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
/** Distancia entre dos colores (0-441): por debajo de 60 se ven casi iguales. */
export function colorDistance(a: string, b: string): number {
  const [x, y] = [rgb(a), rgb(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}
/** Avisos del editor: pares de colores casi iguales. */
export function liveryWarnings(l: PlayerLivery): string[] {
  const names = ['principal', 'secundario', 'acento'];
  const out: string[] = [];
  for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) if (colorDistance(l.colors[i], l.colors[j]) < 60) out.push(`El color ${names[i]} y el ${names[j]} casi no se distinguen`);
  if (colorDistance(l.numberColor, l.colors[0]) < 60) out.push('El dorsal casi no se distingue del color principal');
  return out;
}

/** [MD18] ¿Son válidos el color, el dibujo y el acabado de cada zona anotada? */
function isZones(data: unknown): boolean {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  return Object.entries(data as Record<string, unknown>).every(([zone, v]) => {
    if (!(LIVERY_ZONES as readonly string[]).includes(zone) || !v || typeof v !== 'object') return false;
    const st = v as Record<string, unknown>;
    // [PW4] O un color propio (#rrggbb).
    return (st.color === 'plantilla' || st.color === 0 || st.color === 1 || st.color === 2 || isOwnColor(st.color))
      // [PW3] Un dibujo de antes («Fibra», «Geométrico») vale donde valía (fuera de los alerones): al cargar se pone al día.
      && ((PATTERNS as readonly unknown[]).includes(st.pattern) ? ZONE_PATTERNS[zone as LiveryZone].includes(st.pattern as never)
        : zone !== 'alerones' && (LEGACY_PATTERNS as readonly unknown[]).includes(st.pattern))
      && (FINISHES as readonly unknown[]).includes(st.finish);
  });
}
/** Comprueba una librea leída de una partida guardada. */
export function isPlayerLivery(data: unknown): data is PlayerLivery {
  if (!data || typeof data !== 'object') return false;
  const l = data as Record<string, unknown>;
  return l.version === 1 && LIVERY_TEMPLATES.some(t => t.id === l.template) && Array.isArray(l.colors) && l.colors.length === 3
    && l.colors.every(c => typeof c === 'string' && hex.test(c)) && typeof l.numberColor === 'string' && hex.test(l.numberColor)
    && !!l.slots && typeof l.slots === 'object' && Object.entries(l.slots as object).every(([k, v]) => (LIVERY_SLOTS as readonly string[]).includes(k) && typeof v === 'string')
    && (l.zones === undefined || isZones(l.zones));
}

/** Motor de cada equipo y año encima de la joroba (el mismo que llevan las libreas de los equipos). */
function engineTag(teamId: string, year: number): string {
  if (year >= 2026) {
    if (teamId === 'redbull' || teamId === 'racingbulls') return 'FORDTRAINS';
    if (teamId === 'astonmartin') return 'HONDAMENTAL';
    if (teamId === 'sauber') return 'AUDIENCIA';
    if (teamId === 'alpine') return 'TOTOCEDES';
  }
  if (teamId === 'alpine') return 'RENOL';
  if (['ferrari', 'haas', 'sauber'].includes(teamId)) return 'ERRARI';
  if (['redbull', 'racingbulls'].includes(teamId)) return 'HONDAMENTAL';
  return 'TOTOCEDES';
}

/** El dibujo de la librea del jugador, listo para proyectar (con los patrocinadores en sus huecos y el motor del año). */
/** [MD18] Lo que una zona tiene de verdad (lo no anotado, como en TL5). */
export function zoneStyle(l: PlayerLivery, zone: LiveryZone): ZoneStyle {
  // [PW3] Al día, si se guardó con un dibujo que ya no está.
  return upgradeZoneStyle({ ...DEFAULT_ZONE, ...(l.zones?.[zone] ?? {}) });
}

/** [PW3] Una livery guardada, al día: las zonas con un dibujo que ya no está pasan a los de ahora; lo demás no cambia. */
export function upgradeLivery(l: PlayerLivery): PlayerLivery {
  if (!l.zones) return l;
  const zones = Object.fromEntries(Object.entries(l.zones).map(([zone, st]) => [zone, upgradeZoneStyle(st)])) as PlayerLivery['zones'];
  return { ...l, zones };
}

/** [PW4] El color de una zona que no es la plantilla: uno de tus tres o el suyo propio. */
function zoneColorHex(l: PlayerLivery, c: Exclude<ZoneColor, 'plantilla'>): string {
  return isOwnColor(c) ? c : l.colors[c];
}
/** [PW4] Con un color propio, el dibujo de la zona va del primero de tus colores (acento, secundario, principal) que se distinga. */
function ownMark(l: PlayerLivery, own: string): string {
  return [l.colors[2], l.colors[1], l.colors[0]].find(c => colorDistance(c, own) >= 60) ?? (colorDistance(own, '#ffffff') < 220 ? '#111111' : '#ffffff');
}
/** [MD18] El dibujo de las zonas que se han tocado: su color y su dibujo, recortados a cada zona. */
function zoneShapes(l: PlayerLivery, view: 'side' | 'top'): ArtShape[] {
  const out: ArtShape[] = [];
  for (const zone of ['tapa', 'pontones', 'morro'] as const) {
    const st = zoneStyle(l, zone);
    if (st.color === 'plantilla' && st.pattern === 'liso') continue;
    const base = st.color === 'plantilla' ? l.colors[0] : zoneColorHex(l, st.color);
    const mark = st.color === 'plantilla' ? l.colors[2] : isOwnColor(st.color) ? ownMark(l, st.color) : l.colors[(st.color + 1) % 3];
    for (const region of ZONE_REGIONS[zone][view]) {
      const shapes: ArtShape[] = st.color === 'plantilla' ? [] : [{ poly: region, color: base }];
      shapes.push(...patternShapes(st.pattern, region, mark, base));
      if (shapes.length) out.push({ clip: region, shapes });
    }
  }
  return out;
}

/** [MD18] Los acabados de las zonas que no son de brillo (el brillo es el del material del modelo). */
function liveryFinish(l: PlayerLivery): LiveryFinish | undefined {
  const side: FinishShape[] = [], top: FinishShape[] = [];
  for (const zone of ['tapa', 'pontones', 'morro'] as const) {
    const st = zoneStyle(l, zone);
    if (st.finish === 'brillo') continue;
    const v = FINISH_VALUES[st.finish], value = { roughness: v.roughness, metalness: v.metalness, carbon: v.carbon ? 1 : 0 };
    for (const poly of ZONE_REGIONS[zone].side) side.push({ poly, ...value });
    for (const poly of ZONE_REGIONS[zone].top) top.push({ poly, ...value });
  }
  const w = zoneStyle(l, 'alerones');
  const wings = w.finish === 'brillo' ? undefined : { roughness: FINISH_VALUES[w.finish].roughness, metalness: FINISH_VALUES[w.finish].metalness, carbon: FINISH_VALUES[w.finish].carbon ? 1 : 0 };
  if (!side.length && !wings) return undefined;
  return { side, top, ...(wings ? { wings } : {}) };
}

export function playerLiveryArt(l: PlayerLivery, teamId: string, year: number): LiveryArt {
  const t = LIVERY_TEMPLATES.find(x => x.id === l.template) ?? LIVERY_TEMPLATES[0];
  const [p, s, a] = l.colors;
  const finish = liveryFinish(l);
  const logo = (slot: LiverySlot, u: number, y: number, w: number, h: number): ArtShape[] => (l.slots[slot] ? [{ logo: l.slots[slot]!, at: [u, y], w, h }] : []);
  return {
    base: p, halo: s,
    side: [...t.side(p, s, a), ...zoneShapes(l, 'side'), ...logo('ponton', 0.4, 0.4, 1.0, 0.2), ...logo('tapa', 0.33, 0.76, 0.85, 0.16), ...logo('morro', 1.0, 0.42, 0.42, 0.09)],
    top: [...t.top(p, s, a), ...zoneShapes(l, 'top'), { text: engineTag(teamId, year), at: [0.2, 0], w: 0.7, h: 0.09, color: colorDistance(p, '#ffffff') < 120 ? '#141414' : '#ffffff' }],
    ...(finish ? { finish } : {}),
  };
}

/**
 * [PW5, 10/12/2026] Los patrocinadores se colocan solos (ya en orden, el que más paga primero; Sponsors.carSponsors): el
 * primero en el pontón y en las placas del alerón, el segundo en la tapa motor y el tercero en el morro. Un hueco libre va
 * vacío.
 */
export function sponsorSlots(names: readonly string[]): PlayerLivery['slots'] {
  const [first, second, third] = names;
  return { ...(first ? { ponton: first, placas: first } : {}), ...(second ? { tapa: second } : {}), ...(third ? { morro: third } : {}) };
}

/** [PW5] Tu livery con los patrocinadores firmados en su sitio (lo guardado de antes en sus huecos deja de mandar). */
export const withSponsors = (l: PlayerLivery, names: readonly string[]): PlayerLivery => ({ ...l, slots: sponsorSlots(names) });

/** Clave estable de una librea (para la caché de los lienzos proyectados). */
const keyOf = (l: PlayerLivery, teamId: string, year: number) => `jugador-${teamId}-${year}-${l.template}-${l.colors.join('')}-${l.numberColor}-${LIVERY_SLOTS.map(s => l.slots[s] ?? '').join('|')}${l.zones && Object.keys(l.zones).length ? `-${JSON.stringify(l.zones)}` : ''}`;

/** La librea del jugador como librea de temporada: colores, piezas, patrocinadores y dibujo proyectado. */
export function playerSeasonLivery(l: PlayerLivery, teamId: string, year: number): SeasonLivery {
  const t = LIVERY_TEMPLATES.find(x => x.id === l.template) ?? LIVERY_TEMPLATES[0];
  const [p, s, a] = l.colors;
  const [tplAlerones, tplPlacas] = t.wings(p, s, a);
  // [MD18] Los alerones, con el color de su zona si se ha elegido.
  const wing = zoneStyle(l, 'alerones');
  const [alerones, placas] = wing.color === 'plantilla' ? [tplAlerones, tplPlacas] : [zoneColorHex(l, wing.color), zoneColorHex(l, wing.color)];
  const sponsors = LIVERY_SLOTS.map(slot => l.slots[slot] ?? '');
  return {
    primary: p, secondary: s, sponsors,
    zones: { zona_cuerpo: p, zona_punta: p, zona_tapa: p, zona_aleta: p, zona_ponton: p, zona_costado: p, zona_lateral: s, zona_alerones: alerones, zona_placas: placas, zona_halo: s },
    art: playerLiveryArt(l, teamId, year), artKey: keyOf(l, teamId, year),
    numberColor: l.numberColor,
    ...(l.slots.placas ? { decalSlots: { decal_endplate: l.slots.placas } } : {}),
  };
}

/** La fuerza y librea de cada equipo de la temporada con tu librea en tu equipo (sin librea propia, tal cual). */
export function withPlayerLivery<T extends Record<string, { livery?: SeasonLivery }>>(form: T | null, teamId: string, year: number, livery: PlayerLivery | undefined): T | null {
  if (!form || !livery || !form[teamId]) return form;
  return { ...form, [teamId]: { ...form[teamId], livery: playerSeasonLivery(livery, teamId, year) } };
}
