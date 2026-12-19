/**
 * [LU5, 09/12/2026] Medidas de las farolas de noche (metros y grados): las mismas que el modelo de Blender
 * (scripts/blender/lu5-farolas.py, SPECS; lo comprueba night-lamps-lu5). Farola urbana de brazo curvo en Las Vegas,
 * Singapur y Yeda; torre de focos en Baréin, Lusail y Yas Marina (decisión del usuario en el grill del Sprint 18).
 * Sin three.js: lo usa también kitPlacement, que las coloca.
 */
export type LampStyle = 'urbana' | 'torre';

export const LAMP_SPECS = {
  urbana: { poleHeight: 10, poleBaseRadius: 0.14, poleTopRadius: 0.08, plinth: 0.55, armReach: 2.6, armRise: 0.7,
    headLength: 0.8, headWidth: 0.34, headThickness: 0.12, setback: 1.2, poolRadius: 9, glow: 1.4 },
  /** tiltDeg: los focos, desde la vertical hacia la pista (0 = hacia abajo). */
  torre: { mastHeight: 18, mastBaseRadius: 0.34, mastTopRadius: 0.18, plinth: 1.2, headWidth: 3.2, rows: 2, cols: 4,
    lampWidth: 0.62, lampHeight: 0.5, lampDepth: 0.22, tiltDeg: 35, setback: 4, poolRadius: 12, glow: 0.9 },
  /** [LU6] Metros entre una farola y la siguiente del mismo lado. */
  spacing: 30,
} as const;

/** [LU6] Estilo de farola de cada circuito de noche (el resto no tiene). */
export const NIGHT_LAMP_STYLE: Readonly<Record<string, LampStyle>> = {
  'las-vegas': 'urbana', 'marina-bay': 'urbana', jeddah: 'urbana', bahrain: 'torre', lusail: 'torre', 'yas-marina': 'torre',
};

/** Una farola colocada: el poste en (x, y), `heading` el de la pista en ese punto, `side` el lado de la pista en que está,
 *  `reach` los metros del eje de la pista al poste y `along` los metros que su luz se adelanta (o se atrasa, si es
 *  negativo) a lo largo de la pista. */
export interface LampPlace { x: number; y: number; z?: number; heading: number; side: 1 | -1; lamp?: LampStyle; reach?: number; along?: number }

/** [LU5] Color de la luz de cada farola (el de las luces de verdad y el de la luz sobre el suelo): la urbana, cálida; la
 *  torre, blanca, como los focos de un circuito de noche. */
export const LAMP_COLOR: Readonly<Record<LampStyle, string>> = { urbana: '#ffe8c8', torre: '#f2f6ff' };

/** Hacia dónde mira la farola (el brazo o los focos): hacia la pista, en ángulo del juego. */
export const lampFacing = (p: LampPlace): number => p.heading - p.side * Math.PI / 2;

const U = LAMP_SPECS.urbana, T = LAMP_SPECS.torre;
/** Cabeza encendida en el modelo: metros hacia la pista desde el poste y altura (la placa LED de la urbana, el centro del
 *  cabezal de la torre). */
export const HEAD_OFFSET: Record<LampStyle, { out: number; up: number }> = {
  urbana: { out: U.armReach + U.headLength / 2 - 0.05, up: U.poleHeight + U.armRise - 0.02 - U.headThickness / 2 - 0.02 },
  torre: { out: 0.6, up: T.mastHeight + 0.35 },
};

/** La cabeza de una farola en el juego: (x, y) y altura. De ahí salen su brillo y la luz de verdad. */
export function lampHead(p: LampPlace): { x: number; y: number; z: number } {
  const o = HEAD_OFFSET[p.lamp ?? 'urbana'], a = lampFacing(p);
  return { x: p.x + Math.cos(a) * o.out, y: p.y + Math.sin(a) * o.out, z: (p.z ?? 0) + o.up };
}

/** Las luces de verdad de la escena (las ocho más cercanas se encienden de noche): una por farola, en su cabeza y
 *  apuntando a su charco de luz. */
export const lampLights = (pieces: LampPlace[]): LampLight[] => pieces.map(p => ({ ...lampHead(p), aim: lampPool(p) }));
export interface LampLight { x: number; y: number; z: number; aim: { x: number; y: number; z: number } }

/** Charco de luz en el suelo: la urbana alumbra bajo la cabeza y un poco hacia la pista; la torre, la mitad de enfrente
 *  de la pista (3 m pasado el eje), como los focos que cruzan su luz, adelantado o atrasado lo que diga `along`. */
export function lampPool(p: LampPlace): { x: number; y: number; z: number; r: number } {
  const style = p.lamp ?? 'urbana', a = lampFacing(p);
  const out = style === 'urbana' ? Math.min(HEAD_OFFSET.urbana.out + 1.5, p.reach ?? Infinity) : (p.reach ?? T.mastHeight * Math.tan(T.tiltDeg * Math.PI / 180) + HEAD_OFFSET.torre.out) + 3;
  const along = p.along ?? 0;
  return { x: p.x + Math.cos(a) * out + Math.cos(p.heading) * along, y: p.y + Math.sin(a) * out + Math.sin(p.heading) * along, z: p.z ?? 0, r: LAMP_SPECS[style].poolRadius };
}
