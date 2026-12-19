/**
 * [NB1] Ajuste «Nubes» (17/12/2026): «altas» (nubes en 3D con todo el detalle y sus sombras en el suelo), «bajas» (más
 * ligeras, sin sombras) o «sencillas» (la cúpula de antes, la que menos gasta). Sin elegir, el del dispositivo: «altas»
 * en ordenador y «bajas» en móvil, y pasan solas a «sencillas» si la carrera va a tirones o baja la calidad (PF4). Elegidas
 * a mano, se respetan. Se guarda en el dispositivo, con los demás ajustes gráficos.
 */
import { GOVERNOR, type DeviceInfo } from './quality';

export type CloudLevel = 'altas' | 'bajas' | 'sencillas';
export type CloudSetting = 'auto' | CloudLevel;
export const CLOUDS_KEY = 'f1sim.nubes';
/** Por debajo de estos fotogramas por segundo (tras la gracia, los segundos malos seguidos del vigilante de PF4), las
 *  nubes pasan a «sencillas». */
export const CLOUD_MIN_FPS = 30;

interface StorageLike { getItem(key: string): string | null; setItem(key: string, value: string): void; removeItem?(key: string): void }

export function readClouds(storage: StorageLike | null | undefined): CloudSetting {
  try {
    const v = storage?.getItem(CLOUDS_KEY);
    return v === 'altas' || v === 'bajas' || v === 'sencillas' ? v : 'auto';
  } catch { return 'auto'; }
}

export function writeClouds(storage: StorageLike | null | undefined, value: CloudSetting): void {
  try {
    if (value === 'auto') storage?.removeItem?.(CLOUDS_KEY); else storage?.setItem(CLOUDS_KEY, value);
  } catch { /* sin almacenamiento */ }
}

/** Las de cada dispositivo: «altas» en ordenador y «bajas» en móvil. */
export const defaultClouds = (device: DeviceInfo): CloudLevel => (device.mobile ? 'bajas' : 'altas');

export const effectiveClouds = (setting: CloudSetting, device: DeviceInfo): CloudLevel => (setting === 'auto' ? defaultClouds(device) : setting);

/**
 * Vigilante de las nubes, un dato por segundo: en automático, si baja la calidad o tras la gracia hay cinco segundos
 * seguidos por debajo de CLOUD_MIN_FPS, dice una vez (true) que pasen a «sencillas». Elegidas a mano, nunca.
 */
export function createCloudWatcher({ auto }: { auto: boolean }) {
  let seconds = 0, bad = 0, dropped = false;
  return {
    get dropped() { return dropped; },
    second(fps: number, qualityDropped: boolean): boolean {
      seconds++;
      if (!auto || dropped) return false;
      if (qualityDropped) { dropped = true; return true; }
      if (seconds <= GOVERNOR.graceS) return false;
      bad = fps < CLOUD_MIN_FPS ? bad + 1 : 0;
      if (bad < GOVERNOR.badS) return false;
      dropped = true;
      return true;
    },
  };
}
