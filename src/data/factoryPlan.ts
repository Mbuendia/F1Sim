// [PW6, 11/12/2026] El plano isométrico de la fábrica: dónde está cada edificio y qué tamaño tiene en cada nivel. Lo usan
// el dibujo de VectorCraft (scratch/pw6vc/componer.mjs, que pinta las imágenes de public/estetica/sede/) y el plano de la
// sede (FacilitiesPanel), para que etiquetas, zonas para tocar, grúa y contorno de la obra caigan donde está el dibujo.
import type { FacilityId } from '../simulation/Facilities';

/**
 * El plano en unidades del dibujo: cada imagen de estetica/sede/ (suelo y edificios) lo cubre entero. El suelo de la
 * fábrica es un cuadrado de `ground` de lado, con su origen (la esquina del fondo) en (ox, oy).
 */
export const PLAN = { width: 1100, height: 800, ox: 550, oy: 170, ground: 600, edge: 16 } as const;

/** Del suelo de la fábrica (x, y; z es la altura) al dibujo. */
export function iso(x: number, y: number, z = 0): [number, number] {
  return [PLAN.ox + (x - y) * 0.866, PLAN.oy + (x + y) * 0.5 - z];
}

/** Caja de un edificio sobre el suelo: esquina del fondo (x, y), ancho, fondo y alto. */
export interface Box { x: number; y: number; w: number; d: number; h: number }

const SIZE: Record<FacilityId, (level: number) => Box> = {
  tunel: l => ({ x: 30, y: 56, w: 130 + 20 * l, d: 60 + 6 * l, h: 30 + 9 * l }),
  simulador: l => ({ x: 376, y: 66, w: 80 + 12 * l, d: 80 + 12 * l, h: 30 + 10 * l }),
  produccion: l => ({ x: 30, y: 340, w: 150 + 20 * l, d: 100 + 8 * l, h: 26 + 7 * l }),
  banco: l => ({ x: 360, y: 350, w: 90 + 16 * l, d: 80 + 12 * l, h: 28 + 9 * l }),
};

/** Caja del edificio de esa instalación a ese nivel (1 a 5). */
export function buildingBox(id: FacilityId, level: number): Box {
  return SIZE[id](Math.min(5, Math.max(1, Math.round(level))));
}

/** Orden de pintado, del fondo hacia delante. */
export const DRAW_ORDER: FacilityId[] = ['tunel', 'produccion', 'simulador', 'banco'];

/** Lo que sobresale del tejado (túnel, cúpula, dientes, chimeneas): la etiqueta sale por encima. */
const ROOF: Record<FacilityId, (b: Box) => number> = {
  tunel: () => 18,
  simulador: b => b.w * 0.36,
  produccion: () => 20,
  banco: () => 48,
};

/** Punto del dibujo donde se apoya la etiqueta del edificio (encima de lo más alto). */
export function labelAnchor(id: FacilityId, level: number): [number, number] {
  const b = buildingBox(id, level);
  return iso(b.x + b.w / 2, b.y + b.d / 2, b.h + ROOF[id](b));
}

/** Silueta de la caja (con lo que sobresale del tejado), para tocar el edificio y para el contorno del tamaño siguiente. */
export function silhouette(b: Box, roof = 0): [number, number][] {
  const { x, y, w, d } = b, h = b.h + roof;
  return [iso(x, y, h), iso(x + w, y, h), iso(x + w, y, 0), iso(x + w, y + d, 0), iso(x, y + d, 0), iso(x, y + d, h)];
}

/** Silueta para tocar un edificio: la caja con lo que sobresale del tejado. */
export function hitArea(id: FacilityId, level: number): [number, number][] {
  const b = buildingBox(id, level);
  return silhouette(b, ROOF[id](b));
}

/** Círculo en el suelo (el anillo del edificio elegido). */
export function groundCircle(cx: number, cy: number, r: number, steps = 48): [number, number][] {
  return Array.from({ length: steps }, (_, i) => { const t = (i / steps) * Math.PI * 2; return iso(cx + r * Math.cos(t), cy + r * Math.sin(t)); });
}

/** Pie de la grúa de una obra: delante del edificio, hacia su derecha. */
export function craneFoot(id: FacilityId, level: number): [number, number] {
  const b = buildingBox(id, level);
  return iso(b.x + b.w * 0.72, b.y + b.d + 34, 0);
}

/** La imagen de la grúa (estetica/sede/grua.webp): su tamaño en unidades del plano y el pie del mástil dentro de ella. */
export const CRANE = { width: 190, height: 300, footX: 62, footY: 288 } as const;

/** Puntos para un atributo `points` de SVG. */
export const svgPoints = (points: [number, number][]) => points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
