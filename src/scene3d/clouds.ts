/**
 * [NB1] Nubes volumétricas del cielo (fuera de sprint; maqueta, contrato y decisiones aprobados el 17/12/2026, «Sí,
 * empieza»). Aquí, lo que no depende de three: cuánto cielo cubren en seco (tabla hecha a mano con el clima típico de cada
 * circuito, la hora de la carrera y su semilla), el viento que las mueve, las nubes de lluvia que trae el frente del clima,
 * los tres niveles del ajuste, el ruido 3D (se genera al cargar: nada que bajar) y cuánto tapan el sol. El dibujo (un paso
 * a media resolución que pinta la cúpula y las sombras en el suelo) está en cloudLayer.ts.
 * Ideas de SunshineClouds2 (MIT): ruido de Perlin y Worley en 3D, degradado de altura y absorción de Beer.
 * La nubosidad del clima (la de los frentes de lluvia: cielo gris, sol de las sombras y temperatura de la pista, VS2, VS3
 * y T3.2) no cambia: la de seco solo se dibuja.
 */
import { START_HOUR } from '../renderer/lighting';
import type { CloudLevel } from '../settings/clouds';

/**
 * Cielo típico de cada circuito el día de la carrera: cobertura de buen tiempo a la hora de más cúmulos (`base`, hacia las
 * 15 h) y lo que baja lejos de esa hora (`day`). El desierto, casi limpio; Spa y Silverstone, cubiertos a ratos; el
 * trópico, con cúmulos también de noche.
 */
export const CLOUD_CLIMATE: Record<string, { base: number; day: number }> = {
  barcelona: { base: 0.36, day: 0.1 },
  monza: { base: 0.38, day: 0.1 },
  silverstone: { base: 0.5, day: 0.08 },
  spa: { base: 0.54, day: 0.08 },
  monaco: { base: 0.32, day: 0.08 },
  spielberg: { base: 0.46, day: 0.14 },
  interlagos: { base: 0.48, day: 0.12 },
  suzuka: { base: 0.44, day: 0.1 },
  zandvoort: { base: 0.46, day: 0.08 },
  'las-vegas': { base: 0.1, day: 0.04 },
  bahrain: { base: 0.08, day: 0.04 },
  baku: { base: 0.3, day: 0.08 },
  melbourne: { base: 0.4, day: 0.1 },
  miami: { base: 0.44, day: 0.14 },
  shanghai: { base: 0.44, day: 0.08 },
  jeddah: { base: 0.1, day: 0.04 },
  'marina-bay': { base: 0.5, day: 0.1 },
  lusail: { base: 0.08, day: 0.04 },
  'yas-marina': { base: 0.1, day: 0.04 },
  hungaroring: { base: 0.38, day: 0.12 },
  'mexico-city': { base: 0.44, day: 0.14 },
  montreal: { base: 0.42, day: 0.1 },
  austin: { base: 0.36, day: 0.12 },
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Número de 0 a 1 que sale siempre igual de una semilla y un índice. */
function hash01(seed: number, k: number): number {
  let h = Math.imul((seed | 0) ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(k + 1, 0xc2b2ae35);
  h ^= h >>> 16; h = Math.imul(h, 0x7feb352d); h ^= h >>> 15; h = Math.imul(h, 0x846ca68b); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/**
 * Cobertura de buen tiempo (0 a 1) en el circuito a los `raceTimeSec` segundos de la carrera: la de su clima a esa hora
 * (más cúmulos hacia las 15 h), un poco distinta en cada carrera (la semilla) y que va y viene despacio.
 */
export function dryCloudCover(circuitId: string, raceTimeSec: number, seed: number): number {
  const c = CLOUD_CLIMATE[circuitId] ?? { base: 0.35, day: 0.1 };
  const t = Math.max(0, raceTimeSec || 0);
  const hour = (START_HOUR[circuitId] ?? 15) + t / 3600;
  const afternoon = Math.exp(-(((hour - 15) / 3.5) ** 2));
  const race = (hash01(seed, 1) - 0.5) * 0.12;
  const wave = 0.04 * Math.sin(t / 1500 + hash01(seed, 2) * Math.PI * 2);
  return clamp01(c.base - c.day * (1 - afternoon) + race + wave);
}

/** Nubes de lluvia (0 a 1) según la nubosidad del frente del clima: llegan y se van con él, sin saltos. */
export function rainCloudFactor(weatherCloudCover: number): number {
  const t = clamp01((weatherCloudCover - 0.15) / 0.7);
  return t * t * (3 - 2 * t);
}

const WIND_FROM: Record<string, number> = { N: 0, NE: 45, E: 90, SE: 135, S: 180, SO: 225, SW: 225, O: 270, W: 270, NO: 315, NW: 315 };

/**
 * Viento de la carrera (km/h y de dónde sopla: «N», «SW», «SO (Suroeste)»…) como velocidad de las nubes (m/s) en el
 * mundo del juego, donde x crece hacia el este e y hacia el sur. Las nubes van hacia donde sopla: el del norte las
 * lleva al sur.
 */
export function windVector(speedKmh: number, direction: string): { x: number; y: number } {
  const key = (direction ?? '').trim().split(/[\s(]/)[0].toUpperCase();
  const to = ((WIND_FROM[key] ?? 270) + 180) * Math.PI / 180;
  const v = Math.max(0, speedKmh || 0) / 3.6;
  return { x: v * Math.sin(to), y: -v * Math.cos(to) };
}

/** Lo que se han movido las nubes (m) con un viento constante en `seconds` segundos. */
export const cloudOffset = (wind: { x: number; y: number }, seconds: number) => ({ x: wind.x * seconds, y: wind.y * seconds });

/**
 * Niveles del ajuste «Nubes». «altas»: a media resolución (una cuarta parte de los píxeles, reconstruida a pantalla
 * completa), 48 muestras por rayo, 5 hacia el sol y sombras en el suelo de día. «bajas»: la mitad de muestras y sin
 * sombras. «sencillas»: la cúpula de antes (null).
 */
export const CLOUD_QUALITY: Record<CloudLevel, { scale: number; steps: number; lightSteps: number; shadows: boolean } | null> = {
  altas: { scale: 0.5, steps: 48, lightSteps: 5, shadows: true },
  bajas: { scale: 0.5, steps: 24, lightSteps: 3, shadows: false },
  sencillas: null,
};

/** Sombras de las nubes en el suelo: solo de día y solo en «altas». */
export const cloudShadowsOn = (level: CloudLevel, night: boolean): boolean => !night && Boolean(CLOUD_QUALITY[level]?.shadows);

/** Capa de nubes (m sobre el suelo): la de buen tiempo y cuánto baja la base y sube la cima con la lluvia. */
export const CLOUD_LAYER = { bottom: 1300, bottomRain: 700, top: 3000, topRain: 1500 };
/** Escalas del ruido (m por vuelta de la textura): forma, mapa de cobertura y detalle de los bordes. */
export const CLOUD_SCALE = { shape: 7000, map: 52000, detail: 1500 };
/** Extinción del vapor por metro (Beer) y cuánto sube con la lluvia. */
export const CLOUD_SIGMA = 0.0042;
export const CLOUD_SIGMA_RAIN = 1.6;
/** Luz del sol que queda con la nube más espesa delante. */
export const CLOUD_SUN_FLOOR = 0.25;
/** Lado de la textura de ruido 3D (64³ RGBA: 1 MB en memoria; nada que bajar). */
export const NOISE_SIZE = 64;

/** Fuerza del sol en la escena según lo que dejan pasar las nubes (1: todo; 0: nada). */
export const sunDimming = (transmittance: number): number => CLOUD_SUN_FLOOR + (1 - CLOUD_SUN_FLOOR) * clamp01(transmittance);

/** Desplazamiento del ruido de cada carrera: otra semilla, otras nubes. */
export const seedShift = (seed: number) => ({ x: hash01(seed, 3) * CLOUD_SCALE.map, y: hash01(seed, 4) * CLOUD_SCALE.shape, z: hash01(seed, 5) * CLOUD_SCALE.map });

function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ruido de valor que se repite cada `period` celdas en el cubo de lado 1. */
function valueNoise(period: number, rand: () => number) {
  const lattice = new Float32Array(period ** 3).map(() => rand());
  const wrap = (v: number) => ((v % period) + period) % period;
  const at = (x: number, y: number, z: number) => lattice[wrap(x) + wrap(y) * period + wrap(z) * period * period];
  const s = (t: number) => t * t * (3 - 2 * t);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return (u: number, v: number, w: number) => {
    const x = u * period, y = v * period, z = w * period;
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const fx = s(x - xi), fy = s(y - yi), fz = s(z - zi);
    return l(l(l(at(xi, yi, zi), at(xi + 1, yi, zi), fx), l(at(xi, yi + 1, zi), at(xi + 1, yi + 1, zi), fx), fy),
      l(l(at(xi, yi, zi + 1), at(xi + 1, yi, zi + 1), fx), l(at(xi, yi + 1, zi + 1), at(xi + 1, yi + 1, zi + 1), fx), fy), fz);
  };
}

/** Worley que se repite (1 en los puntos, 0 lejos). */
function worley(cells: number, rand: () => number) {
  const pts = new Float32Array(cells ** 3 * 3).map(() => rand());
  const wrap = (v: number) => ((v % cells) + cells) % cells;
  return (u: number, v: number, w: number) => {
    const x = u * cells, y = v * cells, z = w * cells;
    const cx = Math.floor(x), cy = Math.floor(y), cz = Math.floor(z);
    let best = 9;
    for (let dz = -1; dz <= 1; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = cx + dx, ny = cy + dy, nz = cz + dz;
      const k = (wrap(nx) + wrap(ny) * cells + wrap(nz) * cells * cells) * 3;
      const d = (nx + pts[k] - x) ** 2 + (ny + pts[k + 1] - y) ** 2 + (nz + pts[k + 2] - z) ** 2;
      if (d < best) best = d;
    }
    return Math.max(0, 1 - Math.sqrt(best));
  };
}

const noiseCache = new Map<number, Uint8Array>();
/**
 * Ruido 3D de las nubes (NOISE_SIZE³, RGBA): R, la forma (Perlin y Worley, estirada a todo el rango); G, B y A, Worley a
 * 4, 8 y 16 celdas para la erosión. Se genera una vez al cargar (unas décimas de segundo) y se guarda.
 */
export function makeCloudNoise(seed = 7): Uint8Array {
  const cached = noiseCache.get(seed);
  if (cached) return cached;
  const rand = mulberry32(seed);
  const p = [4, 8, 16, 32].map(f => valueNoise(f, rand));
  const w4 = worley(4, rand), w8 = worley(8, rand), w16 = worley(16, rand);
  const N = NOISE_SIZE, data = new Uint8Array(N ** 3 * 4), shapes = new Float32Array(N ** 3);
  for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, w = z / N;
    const perlin = 0.5 * p[0](u, v, w) + 0.25 * p[1](u, v, w) + 0.15 * p[2](u, v, w) + 0.1 * p[3](u, v, w);
    const a = w4(u, v, w), b = w8(u, v, w), c = w16(u, v, w);
    const k = x + y * N + z * N * N;
    shapes[k] = clamp01(perlin * 0.55 + (a * 0.625 + b * 0.25 + c * 0.125) * 0.6 - 0.12);
    data[k * 4 + 1] = a * 255; data[k * 4 + 2] = b * 255; data[k * 4 + 3] = c * 255;
  }
  const sorted = Float32Array.from(shapes).sort();
  const lo = sorted[Math.floor(sorted.length * 0.02)], hi = sorted[Math.floor(sorted.length * 0.98)];
  for (let k = 0; k < shapes.length; k++) data[k * 4] = clamp01((shapes[k] - lo) / (hi - lo)) * 255;
  noiseCache.set(seed, data);
  return data;
}

/** Estado de las nubes en un fotograma: coberturas, lo que las ha movido el viento (m, en x e y del juego) y la semilla. */
export interface CloudState { cover: number; rain: number; offset: { x: number; y: number }; seed: number }
type Vec3 = { x: number; y: number; z: number };

/**
 * Luz del sol (0 a 1) que llega a `pos` a través de las nubes, con la misma densidad que dibuja la cúpula (sin el
 * detalle de los bordes). `pos` y `sun` en coordenadas de three: y hacia arriba, x y z como x e y del juego.
 */
export function sunThroughClouds(noise: Uint8Array, state: CloudState, pos: Vec3, sun: Vec3): number {
  const len = Math.hypot(sun.x, sun.y, sun.z) || 1;
  const s = { x: sun.x / len, y: sun.y / len, z: sun.z / len };
  if (s.y <= 0.02 || (state.cover <= 0 && state.rain <= 0)) return 1;
  const N = NOISE_SIZE;
  const sample = (x: number, y: number, z: number, ch: number) => {
    const f = (v: number) => (((v % 1) + 1) % 1) * N;
    const fx = f(x), fy = f(y), fz = f(z);
    const x0 = Math.floor(fx), y0 = Math.floor(fy), z0 = Math.floor(fz);
    const tx = fx - x0, ty = fy - y0, tz = fz - z0;
    const at = (a: number, b: number, c: number) => noise[((a % N) + (b % N) * N + (c % N) * N * N) * 4 + ch] / 255;
    const l = (a: number, b: number, t: number) => a + (b - a) * t;
    return l(l(l(at(x0, y0, z0), at(x0 + 1, y0, z0), tx), l(at(x0, y0 + 1, z0), at(x0 + 1, y0 + 1, z0), tx), ty),
      l(l(at(x0, y0, z0 + 1), at(x0 + 1, y0, z0 + 1), tx), l(at(x0, y0 + 1, z0 + 1), at(x0 + 1, y0 + 1, z0 + 1), tx), ty), tz);
  };
  const ss = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const rain = clamp01(state.rain);
  const bottom = CLOUD_LAYER.bottom - CLOUD_LAYER.bottomRain * rain, top = CLOUD_LAYER.top + CLOUD_LAYER.topRain * rain;
  const shift = seedShift(state.seed);
  const t0 = Math.max(0, (bottom - pos.y) / s.y), t1 = (top - pos.y) / s.y;
  if (t1 <= t0) return 1;
  const n = 40, ds = (t1 - t0) / n;
  let optical = 0;
  for (let i = 0; i < n; i++) {
    const t = t0 + (i + 0.5) * ds;
    const py = pos.y + s.y * t;
    const h = (py - bottom) / (top - bottom);
    const qx = pos.x + s.x * t - state.offset.x + shift.x, qy = py + shift.y, qz = pos.z + s.z * t - state.offset.y + shift.z;
    const u = qx / CLOUD_SCALE.shape, v = qy / CLOUD_SCALE.shape, w = qz / CLOUD_SCALE.shape;
    const wfbm = sample(u, v, w, 1) * 0.625 + sample(u, v, w, 2) * 0.25 + sample(u, v, w, 3) * 0.125;
    const shape = sample(u, v, w, 0) * (0.55 + 0.45 * wfbm);
    const map = sample(qx / CLOUD_SCALE.map, 0.37, qz / CLOUD_SCALE.map, 0);
    const cover = clamp01(Math.max(state.cover, rain * 0.92) + (map - 0.5) * 0.35);
    const grad = (1 - rain) * ss(0, 0.12, h) * (1 - ss(0.5, 1, h)) + rain * ss(0, 0.06, h) * (1 - ss(0.8, 1, h));
    const lo = 1 - cover;
    optical += Math.max(0, (Math.min(Math.max(shape * grad, lo), 1) - lo) / Math.max(1 - lo, 1e-4)) * ds;
  }
  return Math.exp(-optical * CLOUD_SIGMA * (1 + CLOUD_SIGMA_RAIN * rain));
}
