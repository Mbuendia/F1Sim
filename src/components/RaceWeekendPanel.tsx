import type { CSSProperties, ReactNode } from 'react';
import { ArrowLeft, Check, CloudRain, FastForward, Play, Repeat2, SkipForward } from '../icons';
import { SESSION_DAY } from '../simulation/Hub';
import type { WeekendSession } from '../simulation/Hub';
import { SEASON_RACES } from '../simulation/Season';
import type { NextRace } from './HubHome';
import s from './GpWeekend.module.css';

const BASE = import.meta.env.BASE_URL ?? '/';
/** Nombre corto de cada sesión, para la línea en el móvil. */
const SHORT: Record<string, string> = { 'Entrenamientos libres': 'Libres', 'Clasificación sprint': 'Clas. sprint', Clasificación: 'Clasif.' };
/** [GP1] Qué se hace en cada sesión, en la tarjeta de la que toca. */
const BRIEF: Record<string, string> = {
  'Entrenamientos libres': 'Elige el programa de cada piloto: buscar el setup, tanda larga o simulación de clasificación. Son opcionales: también puedes ir directo a la clasificación.',
  // [GP3, 11/12/2026] Los libres, sesión a sesión.
  FP1: 'Primera sesión de libres: elige el programa de cada piloto (buscar el setup, tanda larga o simulación de clasificación) y el juego que gasta. Son opcionales.',
  FP2: 'Segunda sesión del viernes: sigue afinando el setup o mide otro compuesto. Al acabarla, el debrief con el plan recomendado.',
  FP3: 'Última sesión, el sábado: lo que aprendas actualiza el debrief antes de la clasificación.',
  'Clasificación sprint': 'SQ1, SQ2 y SQ3 deciden la parrilla del sprint, y el sprint va justo después. Lo que aprendiste en los libres vale para los dos.',
  Sprint: 'Una carrera corta, sin parada obligatoria, que reparte puntos a los ocho primeros.',
  Clasificación: 'Q1, Q2 y Q3 deciden la parrilla del domingo; al acabar, se sale a la carrera.',
  Carrera: 'Diriges a los dos coches desde el muro: estrategia, paradas y órdenes por radio.',
};

/**
 * [T4.3] La ronda que toca con su previsión, las sesiones del fin de semana como pasos, el piloto que se sigue en pista
 * (los dos son tuyos), lo que se prepara (`children`) y un solo botón rojo, que lleva a la sesión siguiente.
 * [GP1] Vista propia del fin de semana (maqueta GP1): cabecera con el Gran Premio, el formato y «Volver al calendario»;
 * la línea de sesiones (hecha, ahora y por venir); la tarjeta de la sesión que toca, con lo que se hace en ella; y la
 * columna (`side`: objetivo de la junta y juegos de neumáticos). Con los libres por hacer, el botón rojo es hacerlos
 * (va en `children`) y el de salir a pista queda como secundario (`launchSecondary`).
 */
export function RaceWeekendPanel({ round, sessions, drivers, followedId, onFollow, launchLabel, launchNote, onStart, onQuick, children, totalRounds = SEASON_RACES,
  gpName, svgFile, formatLabel, onBack, onChangeFormat, onPresentation, side, launchSecondary = false }: {
  round: NextRace;
  /** [TL1] Rondas de la temporada. */
  totalRounds?: number;
  sessions: WeekendSession[];
  drivers: { id: string; code: string; name: string; number: number }[];
  followedId: string;
  onFollow: (driverId: string) => void;
  launchLabel: string;
  launchNote?: string;
  onStart: () => void;
  /** [MD3] Desafío: simular la ronda en segundos en vez de correrla. */
  onQuick?: () => void;
  children?: ReactNode;
  /** [GP1] Nombre del Gran Premio y dibujo del trazado (public/circuits/minimal). */
  gpName?: string;
  svgFile?: string;
  /** [GP1] Formato elegido al entrar. */
  formatLabel?: string;
  /** [GP1] Vuelve al calendario. */
  onBack?: () => void;
  /** [GP1] Reabre el diálogo del formato (solo hasta correr la primera sesión). */
  onChangeFormat?: () => void;
  /** [GP2] Vuelve a poner la presentación del circuito. */
  onPresentation?: () => void;
  /** [GP1] Columna de la derecha. */
  side?: ReactNode;
  /** [GP1] Salir a pista es secundario: la sesión que toca son los libres. */
  launchSecondary?: boolean;
}) {
  const now = sessions.find(session => session.current);
  const day = now ? SESSION_DAY[now.name] : undefined;
  return (
    <div className={s.weekend}>
      <header className={s.top}>
        {svgFile && <img src={`${BASE}circuits/minimal/${svgFile}`} alt="" />}
        <div>
          <span className={s.kicker}>Ronda {round.round} de {totalRounds}{formatLabel ? ` · ${formatLabel}` : ''}</span>
          <h1 className={s.topTitle}>{gpName ?? round.circuitName ?? round.name}</h1>
          <span className={s.dim}>
            {gpName && round.circuitName ? `${round.circuitName} · ` : ''}{round.laps} vueltas · <CloudRain size={14} aria-hidden="true" /> Previsión: lluvia {round.rainPercent} %
          </span>
        </div>
        <span className={s.spacer} />
        {onPresentation && <button type="button" className={s.ghost} data-presentation onClick={onPresentation}><Play size={16} aria-hidden="true" /><span className={s.long}>Ver la presentación</span><span className={s.short}>Presentación</span></button>}
        {onChangeFormat && <button type="button" className={s.ghost} onClick={onChangeFormat}><Repeat2 size={16} aria-hidden="true" /><span className={s.long}>Cambiar el formato</span><span className={s.short}>Formato</span></button>}
        {onBack && <button type="button" className={s.ghost} onClick={onBack}><ArrowLeft size={16} aria-hidden="true" /><span className={s.long}>Volver al calendario</span><span className={s.short}>Calendario</span></button>}
      </header>
      {sessions.length > 0 && (
        <ol className={s.timeline} aria-label="Sesiones del fin de semana" style={{ '--n': sessions.length } as CSSProperties}>
          {sessions.map((session, i) => {
            const state = session.done ? 'hecha' : session.current ? 'ahora' : 'pendiente';
            return (
              <li key={session.name} data-state={state} aria-current={session.current ? 'step' : undefined}>
                <span className={s.day}>{(SESSION_DAY[session.name] ?? '').slice(0, 3)}</span>
                <span className={s.mark}>{session.done ? <Check size={16} aria-label="hecha" /> : i + 1}</span>
                <b><span className={SHORT[session.name] ? s.long : undefined}>{session.name}</span>{SHORT[session.name] && <span className={s.short}>{SHORT[session.name]}</span>}</b>
                <small>{session.done ? 'Hecha' : session.current ? 'Ahora' : ' '}</small>
              </li>
            );
          })}
        </ol>
      )}
      <div className={side ? s.grid : undefined}>
        <article className={s.now}>
          <span className={s.kicker}>Ahora{day ? ` · ${day}` : ''}</span>
          <h2 className={s.nowTitle} data-now>{now?.name ?? launchLabel}</h2>
          {now && BRIEF[now.name] && <p>{BRIEF[now.name]}</p>}
          {children}
          {!launchSecondary && drivers.length > 0 && (
            <div className={s.follow}>
              <span><b className={s.h2}>Piloto que sigues en pista</b><span className={s.dim}>Diriges a los dos desde el muro; este es el que enfoca la cámara al empezar.</span></span>
              <div className={s.pick} role="group" aria-label="Piloto que sigues en pista">
                {drivers.map(driver => (
                  <button key={driver.id} type="button" onClick={() => onFollow(driver.id)} aria-pressed={followedId === driver.id} title={`${driver.name} #${driver.number}`}>{driver.code}</button>
                ))}
              </div>
            </div>
          )}
          <div className={s.foot}>
            <span className={s.dim}>{launchNote ?? (launchSecondary ? 'Los libres son opcionales: puedes saltarlos.' : 'Un solo paso cada vez: el botón rojo es siempre la sesión siguiente.')}</span>
            {onQuick && <button type="button" className={s.ghost} data-quick onClick={onQuick} title="El resultado sale al momento del coche, los pilotos, la fiabilidad y el azar de la semilla, y cuenta como una carrera corrida"><FastForward size={16} aria-hidden="true" />Simular en segundos</button>}
            {launchSecondary
              ? <button type="button" className={s.ghost} onClick={onStart}><SkipForward size={16} aria-hidden="true" />{launchLabel}</button>
              : <button type="button" className={s.primary} data-primary onClick={onStart}><Play size={16} fill="#fff" aria-hidden="true" />{launchLabel}</button>}
          </div>
        </article>
        {side}
      </div>
    </div>
  );
}

export default RaceWeekendPanel;
