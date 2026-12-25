/**
 * [MC1] Los bosques de verdad del mapa: el robledal del parque de Monza, los abetos de las Ardenas, las colinas de Suzuka y las
 * manchas de Interlagos. Árboles enteros, con su talla y su especie, en la primera línea, y copas sencillas detrás.
 */
import type { QualityLevel } from '../../settings/quality';
import type { PlantKind } from './character';
import { NORTH, SOUTH, STRAIGHT } from './monzaOval';
import { Field, noise, type P, type Q } from './workshop';

/** Un bosque: hoja (0 mezcla, 1 frondosas, 2 coníferas), contorno y claros. */
export interface Wood { t: number; p: P[]; h?: P[][] }
export interface Tree { x: number; y: number; h: number; k: PlantKind; /** Metros al eje de la pista. */ d: number }
export const WOOD_KINDS: readonly PlantKind[] = ['roble', 'chopo', 'abeto'];

/** Lo que crece en cada sitio: parte de chopos entre las frondosas, coníferas en los bosques mezclados y talla (de menor a mayor). */
const STANDS: Record<string, { slim: number; mixed: number; size: [number, number]; fir: [number, number]; step: number; /** Caminos abiertos entre los árboles. */ open?: P[][] }> = {
  monza: { slim: 0.30, mixed: 0.02, size: [1.45, 1.95], fir: [1.5, 1.9], step: 11.5, open: [NORTH, SOUTH, STRAIGHT] },
  spa: { slim: 0.38, mixed: 0.55, size: [1.25, 1.75], fir: [1.75, 2.45], step: 10.5 },
  suzuka: { slim: 0.30, mixed: 0.22, size: [0.85, 1.25], fir: [0.85, 1.25], step: 9.5 },
  hungaroring: { slim: 0.25, mixed: 0.03, size: [0.95, 1.35], fir: [1.0, 1.4], step: 9.5 },
  silverstone: { slim: 0.30, mixed: 0.10, size: [1.10, 1.60], fir: [1.1, 1.5], step: 10.5 },
  spielberg: { slim: 0.10, mixed: 0.80, size: [1.10, 1.50], fir: [1.55, 2.25], step: 9.5 },
  shanghai: { slim: 0.60, mixed: 0.10, size: [0.80, 1.15], fir: [0.8, 1.1], step: 9 },
  interlagos: { slim: 0.45, mixed: 0, size: [0.95, 1.45], fir: [1, 1], step: 10 },
};

export function woodsOf(id: string, woods: readonly Wood[] | undefined, axis: readonly Q[], half: number, level: QualityLevel): { trees: Tree[]; inside(x: number, y: number): boolean; paint(g: CanvasRenderingContext2D): void } {
  const o = STANDS[id];
  if (!woods?.length || !o) return { trees: [], inside: () => false, paint: () => undefined };
  const all = woods.flatMap(w => w.p), xs = all.map(q => q[0]), ys = all.map(q => q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), x1 = Math.max(...xs), y1 = Math.max(...ys);
  const c = o.step * (level === 'alto' ? 1 : level === 'medio' ? 1.3 : 1.75), nx = Math.ceil((x1 - x0) / c) + 1, ny = Math.ceil((y1 - y0) / c) + 1, map = new Uint8Array(nx * ny);
  // Cada bosque, fila a fila, en una sola rejilla: donde dos se pisan no hay árboles dobles.
  const fill = (rings: P[][], v: number) => { for (let j = 0; j < ny; j++) { const y = y0 + j * c, cuts: number[] = []; for (const p of rings) for (let i = 0, k = p.length - 1; i < p.length; k = i++) if ((p[i][1] > y) !== (p[k][1] > y)) cuts.push(((p[k][0] - p[i][0]) * (y - p[i][1]) / (p[k][1] - p[i][1]) + p[i][0] - x0) / c); cuts.sort((a, b) => a - b); for (let q = 0; q + 1 < cuts.length; q += 2) for (let i = Math.max(0, Math.ceil(cuts[q])), e = Math.min(nx - 1, Math.floor(cuts[q + 1])); i <= e; i++) map[j * nx + i] = v; } };
  for (const w of woods) fill([w.p, ...(w.h ?? [])], w.t + 1);
  const far = new Field(x0 - 20, y0 - 20, x1 + 20, y1 + 20, 12); far.line([...axis, axis[0]]); far.spread();
  const lane = o.open && new Field(x0 - 20, y0 - 20, x1 + 20, y1 + 20, 6); if (lane) { for (const p of o.open!) lane.line(p.map(([x, y]) => ({ x, y }))); lane.spread(); }
  const rnd = (i: number, j: number, k: number) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); }, trees: Tree[] = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const v = map[j * nx + i];
    if (!v) continue;
    const x = x0 + (i + (rnd(i, j, 1) - 0.5) * 0.78) * c, y = y0 + (j + (rnd(i, j, 2) - 0.5) * 0.78) * c, d = far.at(x, y), r = rnd(i, j, 3);
    if (d < half + 15 || (lane && lane.at(x, y) < 12)) continue;
    // Detrás de la primera masa, menos árboles y más grandes: desde la pista solo asoman las copas.
    const keep = d < 170 ? 1 : d < 600 ? 0.62 : 0.34;
    if (rnd(i, j, 4) > keep) continue;
    const fir = v === 3 || (v === 1 && noise(x / 95 + 7, y / 95) < o.mixed), k: PlantKind = fir ? 'abeto' : rnd(i, j, 5) < o.slim ? 'chopo' : 'roble', [a, b] = fir ? o.fir : o.size;
    trees.push({ x, y, d, k, h: (a + (b - a) * r) * (0.86 + 0.28 * noise(x / 60, y / 60)) * (d < 170 ? 1 : d < 600 ? 1.12 : 1.32) * (level === 'bajo' ? 1.15 : 1) });
  }
  return {
    trees, inside: (x, y) => { const i = Math.round((x - x0) / c), j = Math.round((y - y0) / c); return i >= 0 && j >= 0 && i < nx && j < ny && map[j * nx + i] > 0; },
    paint: g => { for (const w of woods) { g.beginPath(); for (const p of [w.p, ...(w.h ?? [])]) { p.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath(); } g.fill('evenodd'); } },
  };
}
