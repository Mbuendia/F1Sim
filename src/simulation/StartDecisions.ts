// [GP6, 18/12/2026] Decisiones de la previa que cuentan en la carrera (contrato aprobado por el usuario el 18/12/2026,
// «Sí, empieza»): la salida (prudente, normal o agresiva), cómo se calienta en la vuelta de formación (suave, en su punto
// o fuerte) y el rival a vigilar. Funciones puras que el motor usa en la vuelta de formación, al apagarse el semáforo, en
// la primera vuelta y en la estrategia. Peso «notable pero no decisivo»: de media 1 o 2 puestos en la primera vuelta,
// sin cambiar el ritmo del resto de la carrera. Los números son calibración del juego, medida con el motor
// (tests/modules/decisiones-gp6.mjs).
import { TireModel } from './TireModel';
import type { TireCompound } from '../types/f1';

export type StartMode = 'prudente' | 'normal' | 'agresiva';
export type WarmMode = 'suave' | 'punto' | 'fuerte';
export const START_MODES: readonly StartMode[] = ['prudente', 'normal', 'agresiva'];
export const WARM_MODES: readonly WarmMode[] = ['suave', 'punto', 'fuerte'];

export interface StartChoice {
  mode: StartMode;
  warm: WarmMode;
  /** Rival al que vigila el ingeniero (id del coche) o null. */
  watchCarId: number | null;
  /** Lo que lleva el motor: si el rival vigilado estaba en boxes en el paso anterior y hasta qué vuelta se cubre su parada. */
  rivalInPit?: boolean;
  coverUntilLap?: number;
}
export const DEFAULT_START: StartChoice = { mode: 'normal', warm: 'punto', watchCarId: null };

/** Lo que pasa en el arranque de cada coche. */
export interface LaunchState {
  mode: StartMode;
  /** Hora de carrera en que se apagó el semáforo. */
  fromSec: number;
  /** Segundos desde que se apaga el semáforo hasta que el coche se mueve. */
  reactSec: number;
  /** Tracción del arranque (× aceleración) hasta lanzarse a LAUNCH_KMH. */
  traction: number;
  /** Ya va lanzado: la tracción del arranque deja de contar. */
  launched: boolean;
  /** Ya pasó la curva 1 en la primera vuelta (con o sin toque). */
  turn1Done: boolean;
  /** Si tocó en la curva 1: «roce», «escapatoria» o «trompo». */
  contact: ContactKind | null;
  /** Temperatura media de sus neumáticos al apagarse el semáforo (para el riesgo y el resumen). */
  tyreC: number;
  /** Tiempo que aún tiene que perder por un roce en la curva 1 (s). */
  lossLeftSec?: number;
}
export type ContactKind = 'roce' | 'escapatoria' | 'trompo';

export interface EngineerRadio { kind: 'salida' | 'vigilado'; text: string; lap: number; timeSec: number }

export const START = {
  /** Reacción media al apagarse el semáforo (s) según la salida, y lo que varía de un arranque a otro. */
  REACT_SEC: { prudente: 0.30, normal: 0.25, agresiva: 0.21 } as Record<StartMode, number>,
  REACT_SPREAD_SEC: 0.06,
  /** Hasta esta velocidad cuenta la tracción del arranque. */
  LAUNCH_KMH: 140,
  /** Hasta la curva 1 de la primera vuelta pasa al de delante quien llega a esta velocidad de más (km/h). */
  RUN_CLOSING_KMH: 2,
  /** Cuánta ventaja de ritmo necesita para atacar en la primera vuelta (× la normal): la agresiva se tira, la
   *  prudente espera. */
  ATTACK: { prudente: 1.8, normal: 1, agresiva: 0.45 } as Record<StartMode, number>,
  /** Probabilidad de toque al llegar a la curva 1 con coches al lado (a menos de CONTACT_TRAFFIC_M). */
  CONTACT: { prudente: 0.015, normal: 0.05, agresiva: 0.12 } as Record<StartMode, number>,
  /** Con neumáticos por debajo de su banda, la agresiva tiene más riesgo (y la normal, la mitad). */
  CONTACT_COLD: 0.08,
  CONTACT_TRAFFIC_M: 18,
  /** Lo que se pierde en un roce (s); una parte de los toques acaba en la escapatoria (4–8 s) y unos pocos en trompo. */
  CONTACT_LOSS_SEC: [1.5, 4] as const,
  RUNWIDE_SHARE: 0.2,
  /** Tras un roce rueda a esta fracción de su velocidad hasta perder su tiempo. */
  ROCE_SPEED_FACTOR: 0.7,
  SPIN_SHARE: 0.05,
  /** Con «fuerte» los neumáticos se pasan en la vuelta de formación: más desgaste (×) hasta la primera parada. */
  HOT_STINT_WEAR: 1.04,
  /** Vuelta de formación: lo que tarda la goma y el freno en acercarse a su objetivo (1/s). */
  WARM_RATE: 0.035,
  /** Frenos en la parrilla según cómo se calienta (°C), frente a la banda buena para la primera frenada (BRAKE_BAND).
   *  Suave queda además por debajo de la ventana del motor (350–1.000 °C): la primera frenada frena algo menos. */
  BRAKE_C: { suave: 320, punto: 520, fuerte: 760 } as Record<WarmMode, number>,
  BRAKE_BAND: { min: 400, max: 700 },
} as const;

/** Banda buena de cada compuesto (°C), la del modelo de neumáticos. */
export const tyreBand = (compound: TireCompound) => TireModel.TEMP_WINDOW[compound] ?? TireModel.TEMP_WINDOW.medium;

/** Temperatura de los neumáticos en la parrilla según cómo se calienta: suave, por debajo de la banda; en su punto, dentro;
 *  fuerte, por encima. */
export function warmTyreTarget(compound: TireCompound, warm: WarmMode): number {
  const { min, max } = tyreBand(compound);
  return warm === 'suave' ? min - 14 : warm === 'fuerte' ? max + 5 : min + 6;
}
/** Cada rueda: las delanteras algo más calientes que las traseras (se calienta frenando), como en la maqueta. */
export const WHEEL_OFFSET_C = { FL: 2, FR: 3, RL: -3, RR: -2 } as const;

/** Lo que tracciona el arranque con las traseras a esa temperatura: frías patinan; en la banda, bien; por encima, pegan. */
export function launchTraction(compound: TireCompound, rearC: number): number {
  const { min, max } = tyreBand(compound);
  if (rearC < min) return Math.max(0.88, 1 - (min - rearC) * 0.006);
  if (rearC > max) return 1.03;
  return 1 + ((rearC - min) / Math.max(1, max - min)) * 0.03;
}

/** El arranque de un coche: reacción según la salida (con su dispersión) y tracción según sus traseras. */
export function launchFor(mode: StartMode, compound: TireCompound, rearC: number, tyreC: number, roll: number, fromSec = 0): LaunchState {
  const reactSec = Math.max(0.08, START.REACT_SEC[mode] + (roll * 2 - 1) * START.REACT_SPREAD_SEC);
  return { mode, fromSec, reactSec, traction: launchTraction(compound, rearC), launched: false, turn1Done: false, contact: null, tyreC };
}

/** Probabilidad de toque en la curva 1 si llega con coches al lado. */
export function contactChance(mode: StartMode, compound: TireCompound, tyreC: number): number {
  const cold = tyreC < tyreBand(compound).min;
  const extra = !cold ? 0 : mode === 'agresiva' ? START.CONTACT_COLD : mode === 'normal' ? START.CONTACT_COLD / 2 : 0;
  return START.CONTACT[mode] + extra;
}

/** Qué pasa en un toque (dos tiradas: la clase y lo que se pierde en un roce). */
export function contactOutcome(roll: number, lossRoll: number): { kind: ContactKind; lossSec: number } {
  const [low, high] = START.CONTACT_LOSS_SEC;
  if (roll < START.SPIN_SHARE) return { kind: 'trompo', lossSec: 0 };
  if (roll < START.SPIN_SHARE + START.RUNWIDE_SHARE) return { kind: 'escapatoria', lossSec: 0 };
  return { kind: 'roce', lossSec: low + lossRoll * (high - low) };
}

/** Cuánta ventaja necesita para atacar: la de siempre salvo en la primera vuelta (progreso por debajo de 1), según la
 *  salida. */
export function attackFactor(launch: LaunchState | undefined, progress: number): number {
  return launch && progress < 1 ? START.ATTACK[launch.mode] : 1;
}

/** La salida de un rival: los pilotos con más oficio y los que salen con blando atacan más; los de delante protegen su
 *  puesto. Con dos tiradas de la semilla. */
export function rivalStartMode(input: { raceCraft: number; grid: number; fieldSize: number; compound: TireCompound }, roll: number): StartMode {
  const craft = Math.max(0, Math.min(1, (input.raceCraft - 0.78) / 0.21));
  const midPack = input.grid >= 5 && input.grid <= Math.max(5, input.fieldSize - 4);
  const aggressive = Math.min(0.6, 0.12 + craft * 0.25 + (input.compound === 'soft' ? 0.12 : 0) + (midPack ? 0.08 : 0));
  const prudent = Math.min(0.5, 0.1 + (input.grid <= 3 ? 0.25 : 0) + (input.compound === 'hard' ? 0.1 : 0));
  if (roll < aggressive) return 'agresiva';
  if (roll < aggressive + prudent) return 'prudente';
  return 'normal';
}

/** Lo que el ingeniero recuerda por radio al apagarse el semáforo. */
export function startRadioText(mode: StartMode, firstName: string): string {
  return mode === 'agresiva' ? `${firstName}, salida agresiva: ataca en la curva 1, pero sin tocar a nadie.`
    : mode === 'prudente' ? `${firstName}, salida prudente: limpio en la curva 1, la carrera es larga.`
    : `${firstName}, salida normal: aprovecha los huecos que salgan.`;
}

/** Lo que dice el ingeniero cuando para el rival vigilado. */
export function watchedPitText(code: string, gapSec: number | null, behind: boolean): string {
  const gap = gapSec === null ? '' : ` a ${gapSec.toFixed(1).replace('.', ',')} s`;
  return behind ? `${code} entra en boxes${gap} por detrás: cubrimos su parada.` : `${code} entra en boxes${gap} por delante: atentos a su salida.`;
}
