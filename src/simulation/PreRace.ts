/**
 * [GP5] La previa de la carrera en la parrilla: el guion (la cuenta atrás real, con un plano de la cámara por paso),
 * cuándo sale, los datos de la parrilla y lo que se dice en la entrevista. Sin three.js ni React, para poder probarlo.
 */

export type PreRaceFormat = 'gp' | 'sprint';
export type PreRaceShot = 'entrevista' | 'parrilla' | 'piloto' | 'motores' | 'despejar';
export type PreRaceCallout = 'mantas' | 'generador' | 'invitados' | 'piloto';
export type PreRaceStepId = '15min' | '5min' | '3min' | '1min' | '15s';

export interface PreRaceStep {
  id: PreRaceStepId;
  /** Lo que pone su botón arriba («15 min»). */
  label: string;
  /** Lo que falta para la salida al empezar el paso (s). */
  clockSec: number;
  /** Cuándo empieza y acaba el paso dentro de la previa (s). */
  start: number;
  end: number;
  shot: PreRaceShot;
  /** El texto bajo el reloj. */
  caption: string;
  /** Los últimos 15 segundos: el reloj en rojo. */
  urgent: boolean;
  /** Aviso grande en el centro («Despejad la parrilla»). */
  banner: string | null;
  callouts: PreRaceCallout[];
}

export interface PreRaceScript {
  format: PreRaceFormat;
  /** Sin la escena 3D: la cuenta atrás y los datos sobre el dibujo del circuito, más corta. */
  flat: boolean;
  steps: PreRaceStep[];
  duration: number;
}

export const CALLOUT_TEXT: Record<PreRaceCallout, string> = {
  mantas: 'Mecánicos con las mantas',
  generador: 'Generador y paraguas',
  invitados: 'Invitados en la parrilla',
  piloto: 'se sienta en el coche',
};

const STEP_INFO: Record<PreRaceStepId, Omit<PreRaceStep, 'start' | 'end'>> = {
  '15min': { id: '15min', label: '15 min', clockSec: 900, shot: 'entrevista', caption: 'minutos para la salida', urgent: false, banner: null, callouts: [] },
  '5min': { id: '5min', label: '5 min', clockSec: 300, shot: 'parrilla', caption: 'minutos para la salida', urgent: false, banner: null, callouts: ['mantas', 'generador', 'invitados'] },
  '3min': { id: '3min', label: '3 min', clockSec: 180, shot: 'piloto', caption: 'minutos para la salida', urgent: false, banner: null, callouts: ['piloto'] },
  '1min': { id: '1min', label: '1 min', clockSec: 60, shot: 'motores', caption: 'minuto para la salida · motores en marcha', urgent: false, banner: null, callouts: [] },
  '15s': { id: '15s', label: '15 s', clockSec: 15, shot: 'despejar', caption: 'segundos · fuera mantas y generadores', urgent: true, banner: 'Despejad la parrilla', callouts: [] },
};

/** Los pasos de cada formato y lo que dura cada uno (s). La sprint, la mitad: unos 15 s. */
export const PRE_RACE_STEPS: Record<PreRaceFormat, readonly PreRaceStepId[]> = {
  gp: ['15min', '5min', '3min', '1min', '15s'],
  sprint: ['5min', '1min', '15s'],
};
export const PRE_RACE_SECONDS: Record<PreRaceFormat, number> = { gp: 30, sprint: 15 };
/** Sin 3D: unos 10 s en los dos formatos. */
export const PRE_RACE_FLAT_SECONDS = 10;

export function preRaceScript(format: PreRaceFormat, flat = false): PreRaceScript {
  const ids = PRE_RACE_STEPS[format];
  const duration = flat ? PRE_RACE_FLAT_SECONDS : PRE_RACE_SECONDS[format];
  const each = duration / ids.length;
  const steps = ids.map((id, i) => ({ ...STEP_INFO[id], callouts: [...STEP_INFO[id].callouts], start: i * each, end: (i + 1) * each }));
  return { format, flat, steps, duration };
}

/**
 * El paso en un momento de la previa y lo que marca el reloj: corre en tiempo real desde la cifra del paso («5:00»,
 * «4:59»…) y en el último paso baja hasta 0:00 justo al acabar la previa.
 */
export function clockAt(script: PreRaceScript, t: number): { step: PreRaceStep; index: number; clockSec: number; progress: number } {
  const time = Math.max(0, Math.min(script.duration, t));
  const index = Math.max(0, script.steps.findIndex(s => time < s.end || s === script.steps[script.steps.length - 1]));
  const step = script.steps[index];
  const last = index === script.steps.length - 1;
  const rate = last ? step.clockSec / (step.end - step.start) : 1;
  const clockSec = Math.max(0, step.clockSec - (time - step.start) * rate);
  return { step, index, clockSec, progress: script.duration ? time / script.duration : 1 };
}

/** «5:00», «0:15». */
export function formatClock(sec: number): string {
  const s = Math.max(0, Math.ceil(sec - 1e-6));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export type PreRaceMode = 'career' | 'free' | 'multiplayer';

/** Sale en la carrera profesional y en la libre; no en el multijugador (la salida va sincronizada), ni al reanudar una
 *  carrera, ni si en Ajustes se eligió no volver a verla. */
export function preRaceShown(input: { mode: PreRaceMode; resumed: boolean; hidden: boolean }): boolean {
  return input.mode !== 'multiplayer' && !input.resumed && !input.hidden;
}

// ── Datos de la parrilla ──

export type GridSide = 'limpio' | 'sucio';
/** La misma regla que el plan de carrera (GP4): los puestos impares van por la trazada, el lado limpio. */
export const gridSide = (grid: number): GridSide => (grid % 2 ? 'limpio' : 'sucio');

/** La curva 1 de la lista de curvas del juego: la de número más bajo. */
export function firstCornerT(corners: readonly { number: number; t: number }[]): number | null {
  if (!corners.length) return null;
  return corners.reduce((best, c) => (c.number < best.number ? c : best)).t;
}

/** Metros que hay desde un hueco de la parrilla (fracción de vuelta del coche) hasta la curva 1. */
export function metersToTurn1(progress: number, turn1T: number, lapLengthM: number): number {
  const ahead = (((turn1T - progress) % 1) + 1) % 1;
  return ahead * lapLengthM;
}

export interface GridCarInput { code: string; name: string; grid: number; progress: number; color: string; own: boolean; number?: number }
export interface GridFactsCar { code: string; name: string; grid: number; side: GridSide; turn1M: number; color: string; number?: number }
export interface GridFacts {
  airC: number;
  trackC: number;
  /** Probabilidad de lluvia a la hora de la salida (%). */
  rainPct: number;
  /** Desde el hueco de tu primer piloto (m). */
  turn1M: number;
  /** Tus pilotos, por puesto de salida. */
  cars: GridFactsCar[];
}

export function gridFacts(input: {
  weather: { airTempCelsius: number; trackTempCelsius: number };
  rainChance: number;
  lapLengthM: number;
  turn1T: number;
  cars: readonly GridCarInput[];
}): GridFacts {
  const own = input.cars.filter(c => c.own).sort((a, b) => a.grid - b.grid).map(c => ({
    code: c.code, name: c.name, grid: c.grid, side: gridSide(c.grid), color: c.color, ...(c.number !== undefined ? { number: c.number } : {}),
    turn1M: Math.round(metersToTurn1(c.progress, input.turn1T, input.lapLengthM)),
  }));
  return {
    airC: Math.round(input.weather.airTempCelsius),
    trackC: Math.round(input.weather.trackTempCelsius),
    rainPct: Math.round(Math.max(0, Math.min(1, input.rainChance)) * 100),
    turn1M: own[0]?.turn1M ?? 0,
    cars: own,
  };
}

// ── La entrevista ──

/** Los dos entrevistadores de la televisión, uno cada ronda: el hombre canoso y la mujer rubia (personajes Rocketbox). */
export type Commentator = 'canoso' | 'rubia';
export const commentatorFor = (round: number): Commentator => (Math.abs(Math.round(round)) % 2 ? 'canoso' : 'rubia');

/** [GP5, decisión del usuario] A quién se entrevista: a tu piloto si tu mejor coche sale entre los tres primeros; si no,
 *  al ingeniero de pista (que eres tú). */
export type Interviewee = 'piloto' | 'ingeniero';
export const intervieweeFor = (bestGrid: number): Interviewee => (bestGrid <= 3 ? 'piloto' : 'ingeniero');

/** El rótulo de la televisión bajo la entrevista: «R. VEGA · Piloto · 14» o «Ingeniero de pista · Coche 14». */
export function interviewCaption(who: Interviewee, driverName: string, number: number | undefined): { name: string; role: string } {
  const parts = driverName.trim().split(/\s+/);
  const short = parts.length > 1 ? `${parts[0][0]}. ${parts.slice(1).join(' ')}` : parts[0] ?? '';
  const num = number === undefined ? '' : ` · ${number}`;
  return who === 'piloto' ? { name: short.toUpperCase(), role: `Piloto${num}` } : { name: 'Ingeniero de pista', role: number === undefined ? 'Tu equipo' : `Coche ${number}` };
}

export interface InterviewLine { who: 'comentarista' | 'piloto' | 'ingeniero'; text: string }

/** Lo que se dicen, hecho con los datos de la carrera; sale en texto en pantalla, sin voz. Con el ingeniero, la
 *  pregunta es por el coche de tu mejor piloto y la respuesta, de estrategia. */
export function interviewLines(input: { driverName: string; grid: number; facts: Pick<GridFacts, 'rainPct' | 'trackC' | 'turn1M'>; who?: Interviewee }): InterviewLine[] {
  const { grid, facts } = input, side = gridSide(grid), who = input.who ?? 'piloto';
  const parts = input.driverName.trim().split(/\s+/);
  const first = parts[0] || input.driverName, last = parts.slice(-1)[0] || input.driverName;
  if (who === 'ingeniero') {
    const lines: InterviewLine[] = [
      { who: 'comentarista', text: `El coche de ${last} sale ${grid}.º, por el lado ${side}. ¿Qué plan tenéis?` },
      { who: 'ingeniero', text: grid <= 10 ? 'Hay ritmo para meterse arriba. La primera parada va a ser la clave.' : 'Desde atrás hay que ser listos: alargar el primer neumático y estar atentos a un coche de seguridad.' },
    ];
    if (facts.rainPct >= 40) lines.push({ who: 'comentarista', text: `Hay un ${facts.rainPct} % de lluvia. ¿Estáis preparados?` }, { who: 'ingeniero', text: 'Tenemos los intermedios listos. Si cae agua, decidiremos en la misma vuelta.' });
    else if (facts.trackC >= 45) lines.push({ who: 'comentarista', text: `La pista está a ${facts.trackC} °C. ¿Os preocupa la degradación?` }, { who: 'ingeniero', text: 'Mucho. Le pediremos que cuide las traseras en el primer tramo.' });
    else lines.push({ who: 'comentarista', text: '¿Un objetivo para hoy?' }, { who: 'ingeniero', text: 'Puntos con los dos coches. Ese es el plan.' });
    return lines;
  }
  const lines: InterviewLine[] = [
    { who: 'comentarista', text: `${first}, sales ${grid}.º, por el lado ${side}. ¿Cómo lo ves?` },
    {
      who: 'piloto',
      text: grid <= 3 ? `Buena posición. Hay ${facts.turn1M} metros hasta la curva 1: salir limpio y aguantar.`
        : grid <= 10 ? 'Hay carrera. La salida va a ser clave para ganar puestos.'
        : 'Toca remontar. Con una buena estrategia se puede.',
    },
  ];
  if (facts.rainPct >= 40) lines.push({ who: 'comentarista', text: `Hay un ${facts.rainPct} % de lluvia. ¿Preocupa?` }, { who: 'piloto', text: 'Estaremos atentos a la radio. Si llueve, el box tiene que decidir rápido.' });
  else if (facts.trackC >= 45) lines.push({ who: 'comentarista', text: `La pista está a ${facts.trackC} °C. ¿Y los neumáticos?` }, { who: 'piloto', text: 'Hay que cuidarlos en las primeras vueltas, que se calientan mucho.' });
  else lines.push({ who: 'comentarista', text: '¿Un objetivo para hoy?' }, { who: 'piloto', text: 'Sumar puntos para el equipo. A por ello.' });
  return lines;
}
