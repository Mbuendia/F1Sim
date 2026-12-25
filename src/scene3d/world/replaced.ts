/**
 * [MC] Lo que el mundo de un circuito dibuja a su manera y la escena ya no tiene que poner: modelos del escenario y piezas del kit.
 * Lo demás (focos, farolas, carteles, pianos, torre de posiciones…) sigue siendo del juego.
 */
import type { SceneItem } from '../scenery';
import type { KitPlacement } from '../kitPlacement';

const MODELS = new Set(['building', 'palm', 'tree', 'pine', 'casino', 'billboard', 'grua', 'muro-piedra', 'yacht', 'yacht-large', 'start-gantry', 'pasarela', 'motorhome', 'grandstand', 'paddock', 'vip-lounge',
  'marina-bay-sands', 'noria', 'esplanade-domo', 'torre-doncella', 'flame-towers', 'casa-gobierno', 'museo-alfombra', 'city-wall', 'mezquita-rahma', 'fuente', 'torre-eiffel', 'fuentes-lago', 'hotel-lago', 'monorrail', 'dune',
  'palacio-deportes', 'torre-cota', 'biosfera', 'casino-montreal', 'ala-silverstone', 'shanghai-ala', 'shanghai-ala-torre', 'torre-sakhir', 'torre-control', 'yas-hotel-a', 'yas-hotel-b', 'podio-monza', 'peralte-tramo', 'noria-suzuka', 'estadio-miami']);
/** El puente del óvalo de Monza y la pasarela pegada a él: el peralte entero pasa por encima. */
const PLACES = new Set(['puente-way-34404729', 'puente-way-51791412', 'puente-way-39361952', 'puente-way-39361975', 'puente-way-39362012',
  // La propia pista de Suzuka al cruzarse consigo misma: el mapa la trae como puente y salía otro, con farolas, bajo el de verdad.
  'puente-way-175231434']);
const PIECES = new Set(['grada_comun', 'grada_roja', 'grada_pequena', 'valla_alta', 'bloque_hormigon', 'muro_neumaticos', 'guardarrail', 'edificio_boxes', 'arbol_a', 'arbol_b', 'arbol_c']);
/** Gradas del juego que un circuito cubre con su propio techo: las filas y el público son los mismos, sin el techo de serie. */
export const restyled = (it: { id?: string }): boolean => /^(tribuna-eau-rouge|grada-osm-18339452[24]-|tribuna-principal-hun|tribuna-salida|tribuna-estiria|tribuna-principal-lusail|grada-principal-bhr|grada-primera-curva|grada-b-\d|grada-university)/.test(it.id ?? '');
/** La misma grada con el modelo de filas a la vista; en Suzuka, además, los tramos de la recta van seguidos y son más altos. */
export const restyle = <T extends { id?: string; model?: unknown; length: number; height: number }>(it: T): T => { const v2 = /^grada-osm-18339452([24])-/.exec(it.id ?? ''); return { ...it, model: 'grandstand', ...(v2 ? { length: v2[1] === '2' ? 30.9 : 28.6, height: 11.5 } : {}) }; };
export const swept = (it: { id?: string }): boolean => PLACES.has(it.id ?? '');
export const keptItems = <T extends Pick<SceneItem, 'model'>>(items: readonly T[]): T[] => items.filter(it => !MODELS.has(it.model as string) && !swept(it as { id?: string }) && !restyled(it as { id?: string }));
export const keptKit = (kit: KitPlacement): KitPlacement => ({ ...kit, pieces: kit.pieces.filter(p => !PIECES.has(p.piece)) });

/** Lo que se pondría delante de una cámara de televisión: el poste de una farola a menos de 34 m (su luz se queda) o el puesto de
 *  comisarios a menos de 28. */
export const TV_POST_M = 34;
export const TV_SHELTER_M = 28;
/** Las torres de focos son gruesas: tampoco se dibujan las que quedan entre la cámara y la pista a menos de estos metros. */
export const TV_MAST_M = 85;
/** Si un poste que mira a la pista (`facing`, rad) está entre ella y una de las cámaras. */
export const inFrontOfTv = (p: { x: number; y: number }, facing: number, cameras: readonly { x: number; y: number }[]): boolean => cameras.some(c => {
  const dx = p.x - c.x, dy = p.y - c.y; return Math.hypot(dx, dy) < TV_MAST_M && dx * Math.cos(facing) + dy * Math.sin(facing) > 0;
});
/** Parte del ancho de la imagen, alrededor del coche, que se deja sin mástiles lejanos: con el zoom, uno a 150 m se ve tan grande como uno cercano. */
const TV_CLEAR = 0.32;
/** Los que se cruzan en lo que enseña una cámara: entre ella y los tramos de su guion (`sight`, metros de la vuelta). */
export const crossesTv = (track: { points: readonly { x: number; y: number }[]; lapLengthMeters: number }, cameras: readonly { x: number; y: number }[], sight: readonly (readonly number[])[]): ((camera: number, p: { x: number; y: number }) => boolean) => {
  const P = track.points, n = P.length, lap = track.lapLengthMeters, lines = cameras.map((c, i) => { const see = sight[i] ?? [], out: [number, number, number][] = []; for (let k = 0; k + 1 < see.length; k += 2) for (let m = see[k]; m <= see[k + 1]; m += 12) { const q = P[((Math.round(m / lap * n) % n) + n) % n], L = Math.hypot(q.x - c.x, q.y - c.y); if (L > 8) out.push([(q.x - c.x) / L, (q.y - c.y) / L, L]); } return out; });
  return (i, p) => { const dx = p.x - cameras[i].x, dy = p.y - cameras[i].y, D = Math.hypot(dx, dy); return lines[i].some(([ux, uy, L]) => { const a = dx * ux + dy * uy, frame = Math.min(0.73, 32 / L); return a > 0 && a < L - 4 && Math.abs(dx * uy - dy * ux) < Math.max(1.5, a * frame * (D < TV_MAST_M ? 0.9 : TV_CLEAR)); }); };
};
export const clearOfTv = <T extends { x: number; y: number }>(pieces: readonly T[], cameras: readonly { x: number; y: number }[], metres: number, which: (p: T) => boolean = () => true): T[] =>
  pieces.filter(p => !which(p) || cameras.every(c => Math.hypot(c.x - p.x, c.y - p.y) > metres));
