// [AV1, 18/12/2026] Lo que se oye de los motores desde la cámara 3D: qué coches suenan y, de cada uno, el tono (Doppler),
// el volumen (distancia), el filtro del aire y el lado (estéreo); además, el viento a bordo, el eco de cada cámara y el
// acelerador, que se deduce de la velocidad. Puro, sin Web Audio, para poder probarlo (tests/modules/motor-av1.mjs).
// Los números son los de la maqueta que aprobó el usuario (docs/design/av1-sonido/), con la distancia y las velocidades
// reales del juego en vez de la vuelta grabada.
import type { CameraMode3D, CameraView, V3 } from '../scene3d/cameras';

/** Velocidad del sonido (m/s). */
export const SOUND_SPEED = 343;
/** Coches que suenan como mucho: el seguido y los más cercanos a la cámara (decisión del usuario, 18/12/2026). */
export const MAX_VOICES = 3;
/** Ninguna cámara de fuera suena más que a bordo (que va a 1, con más agudos y el viento). */
const OUTSIDE_MAX_GAIN = 0.9;
/** Altura del escape sobre el suelo (m). */
const EXHAUST_Z = 0.5;
/** Ganancia extra de las cámaras lejanas: como mezcla la televisión, lo lejano se sigue oyendo. */
export const MAKEUP: Partial<Record<CameraMode3D, number>> = { tv: 1.8, helicoptero: 1.8, libre: 1.8, vista: 2, cenital: 2, 'cenital-giro': 2 };
/** Eco de cada cámara (lo que se manda al eco): casi nada a bordo, mucho desde lejos. */
export const REVERB: Record<CameraMode3D, number> = {
  'a-bordo': 0.04, persecucion: 0.1, tv: 0.32, libre: 0.32, helicoptero: 0.45, cenital: 0.45, 'cenital-giro': 0.45, vista: 0.6,
};
/** Vueltas al ralentí: sin dato del motor (en la parrilla de la previa, parado en el box) el coche no se calla. */
export const IDLE_RPM = 4000;

/** Un coche tal como lo oye la cámara (posición y rumbo del mundo del juego, velocidad y vueltas del motor). */
export interface EarCar { id: number; x: number; y: number; heading: number; speedKmh: number; rpm: number; out: boolean }
/** La cámara que escucha: su vista, su velocidad (m/s del tiempo de carrera), su modo y el coche que sigue. */
export interface Ear { view: CameraView; velocity: V3; mode: CameraMode3D; followId: number | null }
export interface Heard { pitch: number; gain: number; lowpass: number; pan: number; distance: number; onboard: boolean }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Lo mínimo que hace falta de un coche de la pantalla (CarState lo cumple). */
export interface SoundCar { id: number; worldX: number; worldY: number; worldAngle: number; currentSpeedKmh: number; status: string; telemetry?: { rpm?: number } }

export function earCar(car: SoundCar): EarCar {
  return { id: car.id, x: car.worldX, y: car.worldY, heading: car.worldAngle, speedKmh: car.currentSpeedKmh || 0, rpm: Math.max(IDLE_RPM, car.telemetry?.rpm ?? 0), out: car.status === 'out' };
}

/** Cámaras pegadas al coche seguido: él va con ellas (sin Doppler). */
const attachedTo = (car: EarCar, ear: Ear) => car.id === ear.followId && (ear.mode === 'a-bordo' || ear.mode === 'persecucion');

/** Vector «derecha» de la cámara en el mundo del juego (la escena 3D cambia y por z: ver W() en RaceScene3D). */
export function rightOf(view: CameraView): V3 {
  const f = [view.target.x - view.position.x, view.target.z - view.position.z, view.target.y - view.position.y];
  const u = view.up ? [view.up.x, view.up.z, view.up.y] : [0, 1, 0];
  const r = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]];
  const n = Math.hypot(r[0], r[1], r[2]) || 1;
  return { x: r[0] / n, y: r[2] / n, z: r[1] / n };
}

/** Cómo suena un coche desde la cámara. */
export function hearCar(car: EarCar, ear: Ear): Heard {
  if (ear.mode === 'a-bordo' && attachedTo(car, ear)) return { pitch: 1, gain: 1, lowpass: 9000, pan: 0, distance: 0, onboard: true };
  const p = ear.view.position;
  const dx = car.x - p.x, dy = car.y - p.y, dz = EXHAUST_Z - p.z;
  const r = Math.max(0.5, Math.hypot(dx, dy, dz));
  const v = car.speedKmh / 3.6;
  // Velocidad con la que se aleja de la cámara (> 0) o se acerca (< 0); la de la cámara cuenta (persecución, helicóptero).
  const vr = attachedTo(car, ear) ? 0
    : ((Math.cos(car.heading) * v - ear.velocity.x) * dx + (Math.sin(car.heading) * v - ear.velocity.y) * dy - ear.velocity.z * dz) / r;
  const right = rightOf(ear.view);
  const side = (dx * right.x + dy * right.y + dz * right.z) / r;
  return {
    pitch: clamp(SOUND_SPEED / (SOUND_SPEED + vr), 0.62, 1.6),
    // Distancia: algo más suave que la física (como mezcla la televisión), para que lo lejano se siga oyendo.
    gain: Math.min(OUTSIDE_MAX_GAIN, Math.min(1, (7 / r) ** 0.75) * (MAKEUP[ear.mode] ?? 1)),
    lowpass: clamp(17000 * Math.exp(-r / 160), 650, 17000),
    pan: clamp(side, -1, 1) * (ear.mode === 'tv' || ear.mode === 'libre' ? 0.9 : 0.35),
    distance: r, onboard: false,
  };
}

/**
 * Qué coches suenan: el seguido y los más cercanos a la cámara, sin los retirados. Los que ya sonaban cuentan un 20 %
 * más cerca, para no saltar de uno a otro cuando van a la par.
 */
export function pickVoices(cars: readonly EarCar[], ear: Ear, max: number, sounding: ReadonlySet<number> = new Set()): EarCar[] {
  const live = cars.filter(car => !car.out);
  const followed = live.find(car => car.id === ear.followId) ?? null;
  const p = ear.view.position;
  const score = (car: EarCar) => Math.hypot(car.x - p.x, car.y - p.y) * (sounding.has(car.id) ? 0.8 : 1);
  const rest = live.filter(car => car !== followed).sort((a, b) => score(a) - score(b));
  return (followed ? [followed, ...rest] : rest).slice(0, Math.max(0, max));
}

/** Viento a bordo: sube con la velocidad del coche (como en la maqueta). */
export function windFor(mode: CameraMode3D, speedKmh: number): number {
  return mode === 'a-bordo' ? 0.2 * Math.min(1.2, (speedKmh / 330) ** 2) : 0;
}

/** Lo que se recuerda de un coche entre fotogramas para deducir su acelerador. */
export interface Throttle { speed: number; accel: number; rpm: number }

/**
 * Del juego solo llegan velocidad y vueltas (el acelerador no viaja en la vista rápida y el motor no cambia): la carga
 * se deduce de cómo cambia la velocidad (km/h por segundo de carrera, suavizado). Subir de marcha es que las vueltas
 * caigan de golpe sin frenar.
 */
export function trackThrottle(prev: Throttle | undefined, speedKmh: number, rpm: number, dtSec: number): { state: Throttle; load: number; upshift: boolean } {
  const dt = Math.max(0, dtSec);
  const raw = prev && dt > 0 ? (speedKmh - prev.speed) / dt : 0;
  const accel = prev ? prev.accel + (raw - prev.accel) * (1 - Math.exp(-dt / 0.25)) : 0;
  const upshift = Boolean(prev) && prev!.rpm - rpm > 900 && accel > -3;
  let load: number;
  if (speedKmh < 5) load = rpm > 8000 ? 0.6 : 0.25; // parrilla: el motor arriba esperando el semáforo, o al ralentí
  else if (accel < -3) load = 0.05; // frenando o con el pie levantado (aquí salen los petardeos)
  else if (accel > 0.3 || rpm >= 12300) load = 1; // acelerando, o a fondo en la recta
  else load = 0.6;
  return { state: { speed: speedKmh, accel, rpm }, load, upshift };
}
