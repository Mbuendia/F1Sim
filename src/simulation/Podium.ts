/**
 * [AV4] El guion del podio 3D, sin three.js: quién sube a cada escalón (el 2.º a la izquierda, el 1.º en el centro y el
 * 3.º a la derecha) con los colores de su equipo, los tres tiempos de la ceremonia (saludo, trofeos del 1.º al 3.º y
 * champán), cuánto se dibuja según la pantalla (desenfoque de tele solo en pantallas grandes; en el móvil, la mitad de
 * confeti y champán) y la foto fija de «reducir movimiento». Lo usan la ventana (Podium3D) y la escena (podiumScene).
 */
import { carLivery } from '../data/liveries';
import type { CarState } from '../types/f1';
import type { RaceResult } from './RaceResult';

/** Los archivos de la escena: el podio (va en la instalación) y el piloto, el mismo de la previa. */
export const PODIUM_FILES = { stage: 'podio/podio.glb', driver: 'previa/piloto.glb' } as const;

/** Cuándo pasa cada cosa (segundos desde que se abre la ventana). */
export const PODIUM_TIMES = { trophies: 3.4, trophyGap: 0.9, champagne: 8.2 } as const;

export type PodiumPhase = 'saludo' | 'trofeos' | 'champan';
export type PodiumPlace = 1 | 2 | 3;

export function podiumPhase(t: number): PodiumPhase {
  return t < PODIUM_TIMES.trophies ? 'saludo' : t < PODIUM_TIMES.champagne ? 'trofeos' : 'champan';
}

/** Cuándo recibe su trofeo cada uno: el 1.º primero, luego el 2.º y el 3.º. */
export function trophyAt(place: PodiumPlace): number {
  return PODIUM_TIMES.trophies + (place - 1) * PODIUM_TIMES.trophyGap;
}

export interface PodiumBeat { clip: 'saludar' | 'aplaudir' | 'celebrar'; holds: 'trofeo' | 'botella' | null }

/**
 * Qué hace cada piloto en cada momento: saluda al subir; aplaude hasta que le dan su trofeo y entonces lo levanta;
 * después, los tres con la botella. Con «reducir movimiento», la foto fija: los tres con su trofeo en alto.
 */
export function podiumBeat(place: PodiumPlace, t: number, reduce = false): PodiumBeat {
  if (reduce) return { clip: 'celebrar', holds: 'trofeo' };
  const phase = podiumPhase(t);
  if (phase === 'saludo') return { clip: 'saludar', holds: null };
  if (phase === 'champan') return { clip: 'celebrar', holds: 'botella' };
  return t >= trophyAt(place) ? { clip: 'celebrar', holds: 'trofeo' } : { clip: 'aplaudir', holds: null };
}

/** El momento de la foto fija: los tres ya tienen su trofeo. */
export const PODIUM_STILL_T = PODIUM_TIMES.trophies + 3;

export interface PodiumEntry {
  place: PodiumPlace;
  carId: number;
  driverName: string;
  country: string;
  flag: string;
  teamName: string;
  /** Los colores del mono: los de la livery del equipo. */
  primary: string;
  secondary: string;
}

/** Los tres del podio de izquierda a derecha (2.º, 1.º y 3.º), como se ven desde abajo. */
export const PODIUM_ORDER: readonly PodiumPlace[] = [2, 1, 3];

export function podiumLineup(cars: CarState[]): PodiumEntry[] {
  return PODIUM_ORDER.filter(place => cars[place - 1]).map(place => {
    const car = cars[place - 1], livery = carLivery(car.team);
    return {
      place, carId: car.id, driverName: `${car.driver.firstName} ${car.driver.lastName}`, country: car.driver.country, flag: car.driver.countryFlag,
      teamName: car.team.name, primary: livery.primary, secondary: livery.secondary,
    };
  });
}

/**
 * La distancia al ganador, la del resultado oficial (como la tabla de resultados): con las sanciones puestas y en vueltas
 * si las perdió. La distancia en vivo (gapToLeaderSec) es la del primero en pista, que puede no ser el ganador; solo se
 * usa si aún no hay resultado.
 */
export function podiumGap(car: CarState, result?: Pick<RaceResult, 'rows'>): string {
  const winner = result?.rows[0], row = result?.rows.find(r => r.carId === car.id), lost = winner && row ? winner.laps - row.laps : 0;
  if (lost > 0) return `+${lost} ${lost === 1 ? 'vuelta' : 'vueltas'}`;
  const gap = winner && row ? row.timeSec - winner.timeSec : car.gapToLeaderSec;
  return Number.isFinite(gap) ? `+${gap.toFixed(3).replace('.', ',')} s` : '—';
}

export interface PodiumQuality {
  /** Desenfoque de tele (la escena se dibuja dos veces): solo en pantallas grandes. */
  dof: boolean;
  /** Papelitos de confeti y gotas por botella; gotas que salen en cada fotograma. */
  confetti: number;
  spray: number;
  perFrame: number;
  /** Foto fija («reducir movimiento»): sin animación, sin confeti, sin champán y con la cámara quieta. */
  still: boolean;
  shadowMap: number;
  pixelRatio: number;
  antialias: boolean;
}

export function podiumQuality({ small, reduce }: { small: boolean; reduce: boolean }): PodiumQuality {
  return {
    dof: !small,
    confetti: reduce ? 0 : small ? 260 : 520,
    spray: reduce ? 0 : small ? 260 : 600,
    perFrame: small ? 4 : 8,
    still: reduce,
    shadowMap: small ? 1024 : 2048,
    pixelRatio: small ? 1.5 : 2,
    antialias: !small,
  };
}

/** Pantalla pequeña: la de un teléfono o una tableta (táctil) o una ventana estrecha; la de un ordenador, no. */
export function podiumSmallScreen({ width, height, coarse }: { width: number; height: number; coarse: boolean }): boolean {
  return coarse || Math.min(width, height) < 600;
}
