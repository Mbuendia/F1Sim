// [MD18, 29/11/2026] Editor de liveries: zonas, dibujos, acabados y piezas estéticas. Alcance aprobado por el usuario
// («El A pero usando blender para que el resultado sea más fino y profesional»): cada zona del dibujo proyectado (morro,
// pontones, tapa motor y alerones) toma un color de tus tres, un dibujo y un acabado. Sin piezas añadidas: el 29/11/2026
// el usuario las quita («No quiero que añadas nada en blender en 3D… las liverys no modifican la estructura del coche»).
// Nada cambia el rendimiento.
// Las zonas son partes del dibujo proyectado (u a lo largo del coche, 0 = eje trasero y 1 = eje delantero; y en metros
// desde el suelo; arriba, z en metros desde el eje), no trozos del modelo: así los bordes salen rectos (ver liveryArt.ts).
// Sin three: lo usan el juego y los tests.
import type { ArtShape, Pt } from './liveryArt';

export const LIVERY_ZONES = ['morro', 'pontones', 'tapa', 'alerones'] as const;
export type LiveryZone = typeof LIVERY_ZONES[number];
export const ZONE_LABEL: Record<LiveryZone, string> = { morro: 'Morro', pontones: 'Pontones', tapa: 'Tapa motor', alerones: 'Alerones' };

// [PW3, 10/12/2026] «Geométrico» pasa a Panal (de lejos se confundía con «Rayas») y «Fibra» sale: el acabado «Carbono
// visto» ya pone la fibra de verdad. Las partidas guardadas con ellos se ponen al día con upgradeZoneStyle.
export const PATTERNS = ['liso', 'rayas', 'degradado', 'panal'] as const;
export type Pattern = typeof PATTERNS[number];
export const PATTERN_LABEL: Record<Pattern, string> = { liso: 'Liso', rayas: 'Rayas', degradado: 'Degradado', panal: 'Panal' };
/** [PW3] Lo que hace cada dibujo, en una línea (su tarjeta en el editor). */
export const PATTERN_HINT: Record<Pattern, string> = { liso: 'Un solo color', rayas: 'En diagonal, hacia atrás', degradado: 'Se funde hacia atrás', panal: 'Hexágonos' };
/** [PW3] Dibujos que ya no están, de las partidas guardadas antes de PW3. */
export const LEGACY_PATTERNS = ['fibra', 'geometrico'] as const;
type LegacyPattern = typeof LEGACY_PATTERNS[number];

export const FINISHES = ['brillo', 'mate', 'cromado', 'carbono'] as const;
export type Finish = typeof FINISHES[number];
export const FINISH_LABEL: Record<Finish, string> = { brillo: 'Brillo', mate: 'Mate', cromado: 'Cromado', carbono: 'Carbono visto' };
/** [PW3] Cómo refleja la luz cada acabado, en una línea (su tarjeta en el editor, con su bola de muestra). */
export const FINISH_HINT: Record<Finish, string> = { brillo: 'Refleja los focos', mate: 'Sin reflejos', cromado: 'Como un espejo', carbono: 'La fibra, de verdad' };

/** Color de la zona: uno de tus tres (0 principal, 1 secundario, 2 acento), el que pone la plantilla o [PW4] uno propio (#rrggbb). */
export type ZoneColor = 0 | 1 | 2 | 'plantilla' | `#${string}`;
/** [PW4, 10/12/2026] ¿Es un color propio de la zona (#rrggbb), elegido con el selector? */
export const isOwnColor = (c: unknown): c is `#${string}` => typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c);
export interface ZoneStyle { color: ZoneColor; pattern: Pattern; finish: Finish }
/** Lo que una zona tiene sin tocar: la plantilla, liso y con brillo (como las liveries de TL5). */
export const DEFAULT_ZONE: ZoneStyle = { color: 'plantilla', pattern: 'liso', finish: 'brillo' };

/**
 * [PW3] Una zona guardada con un dibujo que ya no está, al día: «Geométrico» pasa a Panal y «Fibra», a liso con «Carbono
 * visto» (la fibra de verdad). Lo demás de la zona no cambia.
 */
export function upgradeZoneStyle(st: Omit<ZoneStyle, 'pattern'> & { pattern: Pattern | LegacyPattern }): ZoneStyle {
  if (st.pattern === 'geometrico') return { ...st, pattern: 'panal' };
  if (st.pattern === 'fibra') return { ...st, pattern: 'liso', finish: 'carbono' };
  return st as ZoneStyle;
}

/** Los alerones no se pintan con el dibujo proyectado (son piezas aparte): solo color y acabado. */
export const ZONE_PATTERNS: Record<LiveryZone, readonly Pattern[]> = { morro: PATTERNS, pontones: PATTERNS, tapa: PATTERNS, alerones: ['liso'] };

/**
 * Cómo refleja la luz cada acabado (valores del material PBR, ajustados con los materiales hechos en Blender):
 * rugosidad, metal y si se ve la fibra de carbono.
 */
export const FINISH_VALUES: Record<Finish, { roughness: number; metalness: number; carbon: boolean }> = {
  brillo: { roughness: 0.22, metalness: 0.05, carbon: false },
  mate: { roughness: 0.82, metalness: 0, carbon: false },
  cromado: { roughness: 0.08, metalness: 1, carbon: false },
  carbono: { roughness: 0.3, metalness: 0.1, carbon: true },
};

/** Zonas del coche en el dibujo de lado (u, y) y desde arriba (u, z; solo un lado, se refleja al otro). */
export const ZONE_REGIONS: Record<Exclude<LiveryZone, 'alerones'>, { side: Pt[][]; top: Pt[][] }> = {
  // El morro, de la cabina hacia delante (u 0,8 a la punta).
  morro: { side: [[[0.8, 0], [1.6, 0], [1.6, 1.3], [0.8, 1.3]]], top: [[[0.8, 0], [1.6, 0], [1.6, 1.2], [0.8, 1.2]]] },
  // Los pontones: de detrás de la cabina al final del pontón, por debajo de la tapa motor (y 0,56).
  pontones: { side: [[[0.2, 0], [0.8, 0], [0.8, 0.56], [0.2, 0.56]]], top: [[[0.2, 0.28], [0.8, 0.28], [0.8, 1.2], [0.2, 1.2]]] },
  // La tapa motor: por encima de los pontones hasta la toma de aire y la cola entera.
  tapa: {
    side: [[[-0.4, 0], [0.2, 0], [0.2, 0.56], [0.62, 0.56], [0.62, 1.3], [-0.4, 1.3]]],
    top: [[[-0.4, 0], [0.62, 0], [0.62, 0.28], [0.2, 0.28], [0.2, 1.2], [-0.4, 1.2]]],
  },
};

const bbox = (poly: Pt[]) => {
  const us = poly.map(p => p[0]), ys = poly.map(p => p[1]);
  return { u0: Math.min(...us), u1: Math.max(...us), y0: Math.min(...ys), y1: Math.max(...ys) };
};

/**
 * Las formas de un dibujo dentro de una zona (todavía sin recortar: el que las pinta las recorta con `clip`). `scale` es
 * la escala del alto frente al largo: en el dibujo de lado, y en metros; arriba, z en metros.
 */
export function patternShapes(pattern: Pattern, region: Pt[], color: string, base: string): ArtShape[] {
  const { u0, u1, y0, y1 } = bbox(region);
  const out: ArtShape[] = [];
  if (pattern === 'rayas') {
    // Rayas en diagonal, hacia atrás, como las de los coches de carreras de siempre.
    const w = 0.045, gap = 0.12, slope = 0.25, h = y1 - y0;
    for (let u = u0 - h * slope; u < u1; u += gap) out.push({ poly: [[u, y0], [u + w, y0], [u + w + h * slope, y1], [u + h * slope, y1]], color });
  } else if (pattern === 'degradado') {
    // Del color de la zona al de debajo, de delante hacia atrás.
    out.push({ fade: [u1, u0 + (u1 - u0) * 0.15, y0, y1], color });
  } else if (pattern === 'panal') {
    // [PW3] Panal: contornos de hexágono con la punta arriba, en rejilla, del color de la marca (como las rayas, sobre el
    // color de la zona o sobre la plantilla). En metros: la batalla mide 3,6 m (liveryArt.ts), así sale regular en el coche.
    // Celdas de 21 cm, como en la maqueta: tres filas en el pontón, que de lejos se leen como panal y no como textura.
    const r = 0.12, width = 0.024, du = (Math.sqrt(3) * r) / 3.6, dy = 1.5 * r;
    const corner = (u: number, y: number, deg: number): Pt => [u + (r * Math.cos(deg * Math.PI / 180)) / 3.6, y + r * Math.sin(deg * Math.PI / 180)];
    for (let row = 0, y = y0 - r; y < y1 + r; y += dy, row++) {
      for (let u = u0 - du + (row % 2 ? du / 2 : 0); u < u1 + du; u += du) {
        out.push({ line: [90, 30, -30, -90, -150, 150, 90].map(deg => corner(u, y, deg)), width, color });
      }
    }
  }
  return out;
}
