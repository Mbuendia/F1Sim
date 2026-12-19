// [AV2, 18/12/2026] Lo que oye la cámara 3D del ambiente de carrera: el público de las gradas cercanas, la lluvia del tramo
// donde está, el agua que levantan las ruedas y los golpes de las pistolas en el box. Puro, sin Web Audio, para poder
// probarlo (tests/modules/ambiente-av2.mjs). Los números son los de la maqueta que aprobó el usuario
// (docs/design/av2-sonido/), con las gradas, la lluvia y las paradas reales del juego en vez de las de la maqueta.
import type { CameraMode3D, CameraView, V3 } from '../scene3d/cameras';

/** Velocidad de carrera más alta a la que suena el ambiente (como los motores: calla a ×4 y ×8). */
export const AMBIENCE_MAX_RACE_SPEED = 2;

/** Una grada de la escena 3D (centro, rumbo de su largo y medidas, en metros). */
export interface StandLike { x: number; y: number; heading: number; length: number; width: number; height: number }
/** La cámara que escucha. */
export interface AmbienceEar { view: CameraView; mode: CameraMode3D }
export interface CrowdHeard { gain: number; lowpass: number; pan: number }
export interface PointHeard { gain: number; lowpass: number; pan: number; distance: number }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Vector «derecha» de la cámara en el mundo del juego (la escena 3D cambia y por z). Es el de engineMix.ts: se repite
 * aquí porque la mezcla de los motores va en su propio trozo de código y nadie más la importa (AV1.6).
 */
function rightOf(view: CameraView): V3 {
  const f = [view.target.x - view.position.x, view.target.z - view.position.z, view.target.y - view.position.y];
  const u = view.up ? [view.up.x, view.up.z, view.up.y] : [0, 1, 0];
  const r = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]];
  const n = Math.hypot(r[0], r[1], r[2]) || 1;
  return { x: r[0] / n, y: r[2] / n, z: r[1] / n };
}

// ── Público ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Distancia a la que una grada se oye entera (m); más lejos baja con la distancia. */
const CROWD_NEAR_M = 35;
/** Una grada del kit (60 × 14 m) cuenta 1; las grandes, algo más, y las pequeñas, algo menos. */
const STAND_AREA = 840;

/**
 * Cuánto público oye la cámara: suman las gradas cercanas (cada una según su tamaño y su distancia), con el filtro y el
 * lado de la más fuerte. A bordo, como mucho el 45 % y apagado, como con el casco puesto.
 */
export function crowdAt(stands: readonly StandLike[], ear: AmbienceEar): CrowdHeard {
  const p = ear.view.position, right = rightOf(ear.view);
  let sum = 0, best = 0, bestR = Infinity, bestSide = 0;
  for (const st of stands) {
    const c = Math.cos(st.heading), s = Math.sin(st.heading), dx = p.x - st.x, dy = p.y - st.y;
    // Lo más cercano de la grada a la cámara (un rectángulo con su altura media).
    const u = dx * c + dy * s, v = -dx * s + dy * c;
    const cu = clamp(u, -st.length / 2, st.length / 2), cv = clamp(v, -st.width / 2, st.width / 2);
    const qx = st.x + cu * c - cv * s, qy = st.y + cu * s + cv * c, qz = st.height / 2;
    const r = Math.max(1, Math.hypot(qx - p.x, qy - p.y, qz - p.z));
    const size = clamp(Math.sqrt((st.length * st.width) / STAND_AREA), 0.5, 1.4);
    const g = size * Math.min(1, CROWD_NEAR_M / r);
    sum += g * g;
    if (g > best) { best = g; bestR = r; bestSide = ((qx - p.x) * right.x + (qy - p.y) * right.y + (qz - p.z) * right.z) / r; }
  }
  if (best === 0) return { gain: 0, lowpass: 900, pan: 0 };
  const onboard = ear.mode === 'a-bordo';
  const gain = Math.min(1.2, Math.sqrt(sum));
  return {
    gain: onboard ? gain * 0.45 : gain,
    lowpass: onboard ? 2200 : clamp(14000 * Math.exp(-bestR / 260), 900, 14000),
    pan: clamp(bestSide, -1, 1) * (onboard ? 0.2 : 0.6),
  };
}

/** Lo que el público mira de la carrera. */
export interface CrowdState { lightState: string; finished: boolean }
const LIGHTS = /^lights-\d$/;
/** Cuándo hay ovación con bocinas: al apagarse el semáforo y con la bandera a cuadros (decisión del usuario). */
export function crowdEvents(previous: CrowdState | null, next: CrowdState): ('salida' | 'meta')[] {
  if (!previous) return [];
  const out: ('salida' | 'meta')[] = [];
  if (LIGHTS.test(previous.lightState) && (next.lightState === 'lights-out' || next.lightState === 'racing')) out.push('salida');
  if (next.finished && !previous.finished) out.push('meta');
  return out;
}

// ── Lluvia y agua de las ruedas ──────────────────────────────────────────────────────────────────────────────────────

/** Lluvia (mm/h) a la que la grabación suena entera: un chaparrón. */
const DOWNPOUR_MM_H = 25;
/** Intensidad de la lluvia (0..1) según los mm/h: la llovizna se oye, el chaparrón llena. */
export function rainIntensity(mmH: number): number {
  return mmH > 0 ? Math.min(1, Math.sqrt(mmH / DOWNPOUR_MM_H)) : 0;
}
/** Lo que llueve (mm/h) en el tramo de la vuelta `trackT` (0..1). */
export function rainAt(rainBySegment: readonly number[], trackT: number): number {
  const n = rainBySegment.length;
  return n ? rainBySegment[Math.floor((((trackT % 1) + 1) % 1) * n) % n] ?? 0 : 0;
}
/** La lluvia rodea a la cámara (no se mueve con los coches): a bordo suena más (gotas en el casco y el coche). */
const RAIN_CAMERA: Record<CameraMode3D, number> = {
  'a-bordo': 1, persecucion: 0.85, tv: 0.75, libre: 0.75, helicoptero: 0.5, cenital: 0.5, 'cenital-giro': 0.5, vista: 0.5,
};
export function rainGain(intensity: number, mode: CameraMode3D): number {
  return intensity > 0 ? intensity ** 1.1 * RAIN_CAMERA[mode] : 0;
}
/** Agua que levantan las ruedas: sube con la velocidad y con el agua del asfalto (mm); en seco o parado, nada. */
export function sprayGain(speedKmh: number, waterMm: number): number {
  if (speedKmh <= 0 || waterMm <= 0) return 0;
  return Math.min(1, waterMm / 1.5) * Math.min(1.2, (speedKmh / 300) ** 1.5);
}

/** Ganancia extra de las cámaras lejanas (como en los motores: lo mezcla la televisión). */
const MAKEUP: Partial<Record<CameraMode3D, number>> = { tv: 1.8, helicoptero: 1.8, libre: 1.8, vista: 2, cenital: 2, 'cenital-giro': 2 };
/** Cómo suena desde la cámara algo que pasa en un punto (el agua de un coche, un golpe en el box). */
export function pointHeard(point: V3, ear: AmbienceEar): PointHeard {
  const p = ear.view.position, right = rightOf(ear.view);
  const dx = point.x - p.x, dy = point.y - p.y, dz = point.z - p.z;
  const r = Math.max(0.5, Math.hypot(dx, dy, dz));
  return {
    gain: Math.min(0.9, Math.min(1, (7 / r) ** 0.75) * (MAKEUP[ear.mode] ?? 1)),
    lowpass: clamp(17000 * Math.exp(-r / 160), 650, 17000),
    pan: clamp((dx * right.x + dy * right.y + dz * right.z) / r, -1, 1) * (ear.mode === 'tv' || ear.mode === 'libre' ? 0.9 : 0.35),
    distance: r,
  };
}

// ── Pistolas ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface GunHit { kind: 'afloja' | 'aprieta'; wheel: number; delay: number }
/** Los mecánicos aflojan al poco de pararse el coche y aprietan justo antes de que salga (s del tiempo de la parada). */
export const LOOSEN_AT = 0.2;
export const tightenAt = (stopDuration: number) => Math.max(0.9, stopDuration - 0.8);
/** Un golpe por rueda, casi a la vez (s después del momento de aflojar o de apretar). */
const LOOSEN_DELAYS = [0, 0.05, 0.09, 0.14];
const TIGHTEN_DELAYS = [0, 0.04, 0.1, 0.15];

/**
 * Los golpes que tocan entre dos lecturas del tiempo de la parada: cuatro al aflojar y cuatro al apretar (decisión del
 * usuario: ocho por parada). Si el tiempo vuelve atrás, es una parada nueva.
 */
export function gunHits(previousTimer: number, timer: number, stopDuration: number): GunHit[] {
  const prev = timer < previousTimer ? 0 : previousTimer;
  const crossed = (at: number) => prev < at && timer >= at;
  const hits: GunHit[] = [];
  if (crossed(LOOSEN_AT)) LOOSEN_DELAYS.forEach((delay, wheel) => hits.push({ kind: 'afloja', wheel, delay }));
  if (crossed(tightenAt(stopDuration))) TIGHTEN_DELAYS.forEach((delay, wheel) => hits.push({ kind: 'aprieta', wheel, delay }));
  return hits;
}
