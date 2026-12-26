/**
 * [AV7] Los coches en grande de las cortinillas (1.400 px), de perfil: el mismo retrato de siempre (carPortraits3d.ts) con
 * más tamaño. Los de serie, de 2023 a 2026 y los de la carrera libre, van ya hechos en public/retratos-grandes/ (los hace
 * scripts/build-large-cars.mjs, `npm run retratos:grandes`). Uno con otra livery (la tuya, o la de un año posterior) lo
 * hace el juego al entrar en la carrera, cuando no estorba. De perfil no se ve el dorsal, así que vale uno por equipo.
 * Va en el trozo de las cortinillas; three solo se pide si hay que hacer alguno.
 */
import index from '../data/carLarge.json';
import type { CurtainCar } from '../simulation/Curtains';
import { portraitFingerprint } from './carPortraitFiles';

export const LARGE_FOLDER = 'retratos-grandes/';
export const LARGE_WIDTH = 1400;
export const LARGE_QUALITY = 0.82;
const CARS: Record<string, { archivo: string; huella: string; bytes: number }> = index.coches;
const made = new Map<string, string>();

export const largeCarFingerprint = (car: CurtainCar) => portraitFingerprint({ ...car, number: 0 });

/** El que viene hecho, o undefined si ese coche lleva otra livery. */
export function premadeLargeCar(car: CurtainCar, base: string): string | undefined {
  const entry = CARS[`${car.id}-${car.year ?? 'libre'}`];
  return entry?.huella === largeCarFingerprint(car) ? `${base}${LARGE_FOLDER}${entry.archivo}` : undefined;
}

/** La imagen de ese coche, si ya está: la que viene hecha o la que se ha hecho en esta partida. */
export function largeCar(car: CurtainCar | undefined, base: string): string | undefined {
  return car && (premadeLargeCar(car, base) ?? made.get(largeCarFingerprint(car)));
}

/**
 * Hace en un hueco libre los que no vienen hechos, todos en la misma tanda: lo caro es cargar el coche (unos 2 s); vestirlo
 * para cada equipo, una décima. Se guardan mientras el juego está abierto. Si falla, esa cortinilla sale sin coche.
 */
export async function prepareLargeCars(cars: CurtainCar[], base: string, cancelled: () => boolean = () => false): Promise<void> {
  const left = cars.map(car => ({ car, huella: largeCarFingerprint(car) })).filter(({ car, huella }) => !premadeLargeCar(car, base) && !made.has(huella));
  if (!left.length) return;
  await new Promise<void>(resolve => { if (typeof requestIdleCallback === 'function') requestIdleCallback(() => resolve(), { timeout: 4000 }); else setTimeout(resolve, 200); });
  if (cancelled()) return;
  const { buildCarPortraits, carPortrait } = await import('./carPortraits3d'), keyOf = (huella: string) => `grande-${huella}`;
  try {
    await buildCarPortraits(left.map(({ car, huella }) => ({ ...car, livery: car.livery as never, number: 0, key: keyOf(huella) })), base, { format: 'image/webp', quality: LARGE_QUALITY, premade: false, width: LARGE_WIDTH });
  } catch (error) { console.warn('Cortinilla sin coche:', error); }
  for (const { car, huella } of left) {
    const image = carPortrait(car.id, keyOf(huella));
    if (image) made.set(huella, image);
  }
}
