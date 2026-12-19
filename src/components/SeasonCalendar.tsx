import React, { useState } from 'react';
import type { CSSProperties } from 'react';
import { OFFICIAL_CIRCUITS } from '../data/circuits';
import { Flag, ListOrdered, Zap } from '../icons';
import type { GpObjective } from '../simulation/Board';
import { SEASON_RACES } from '../simulation/Season';
import type { RoundView } from '../simulation/Season';
import { FlagIcon } from './FlagIcon';
import s from './GpWeekend.module.css';
import { BoardObjectiveCard } from './WeekendSide';

interface SeasonCalendarProps {
  rounds: RoundView[];
  /** Número de la temporada en curso (1 la primera). */
  seasonNumber: number;
  selectedCircuitId: string;
  /** Elige en el paddock el circuito del Gran Premio que toca. */
  onSelectNext: () => void;
  /** Salta el Gran Premio que toca: no se disputa y nadie puntúa. */
  onSkip: () => void;
  /** [V8] Corre el Gran Premio que toca sin verlo, con el estratega al mando: cuenta como una ronda corrida. */
  onSimulate?: () => void;
  /** [MD3] Desafío: simular la ronda en segundos (sin el motor de carrera). */
  onQuickSimulate?: () => void;
  /** [GP1] Entra al fin de semana de la ronda que toca (antes se elige el formato). */
  onEnter?: () => void;
  /** [GP1] Objetivo que la junta fija para la ronda que toca. */
  objective?: GpObjective | null;
  /** [GP1] Previsión de lluvia de la ronda que toca (%). */
  rainPercent?: number;
}

const BASE = import.meta.env.BASE_URL ?? '/';
const place = (position: number | null) => (position === null ? '—' : `P${position}`);

/**
 * [R51] Calendario de la temporada: qué Gran Premio toca, cuáles se han disputado o saltado y cuáles quedan.
 * [GP1] Vista propia de la pestaña Fin de semana: la ficha de la próxima ronda (trazado, vueltas, km, curvas, lluvia y
 * objetivo de la junta) con «Entrar al fin de semana», y las 24 rondas en tarjetas, con dónde acabaron tus dos coches.
 */
export const SeasonCalendar: React.FC<SeasonCalendarProps> = ({ rounds, seasonNumber, selectedCircuitId, onSelectNext, onSkip, onSimulate, onQuickSimulate, onEnter, objective, rainPercent }) => {
  const [confirmingSkip, setConfirmingSkip] = useState(false);
  const next = rounds.find(round => round.status === 'siguiente');
  const nextCircuit = next && OFFICIAL_CIRCUITS[next.circuitId];
  const selected = OFFICIAL_CIRCUITS[selectedCircuitId];
  const freeRace = Boolean(next) && next?.circuitId !== selectedCircuitId;
  const total = rounds.length || SEASON_RACES;
  const resultOf = (round: RoundView) =>
    round.status === 'disputada' ? (round.mine?.length ? round.mine.map(place).join(' · ') : round.winner ? `Ganó ${round.winner.driverCode}` : 'Disputada')
      : round.status === 'saltada' ? 'Saltada'
      : round.status === 'siguiente' ? 'Ahora' : '';

  return (
    <section className={s.calendar} aria-label="Calendario de la temporada">
      {next && nextCircuit && (
        <article className={s.next} aria-label="Próxima ronda">
          <img className={s.nextTrace} src={`${BASE}circuits/minimal/${nextCircuit.svgFile}`} alt={`Trazado de ${nextCircuit.name}`} />
          <span className={s.kicker}>Temporada {seasonNumber} · Ronda {next.round} de {total}</span>
          <h2 className={s.nextTitle}>{nextCircuit.officialGpName}</h2>
          <p className={s.nextSub}>
            <FlagIcon country={nextCircuit.country} emoji={nextCircuit.countryFlag} size={15} /> {nextCircuit.name}{next.substitutes ? ` · sustituye a ${next.substitutes}` : ''}
            {next.sprint ? (next.sprintDone ? ' · Sprint disputado: falta el Gran Premio (clasificación y carrera)' : ' · Fin de semana sprint') : ''}
          </p>
          <div className={s.facts}>
            <span><b>{nextCircuit.totalLaps}</b> vueltas</span>
            <span><b>{(nextCircuit.lapLengthMeters / 1000).toFixed(3).replace('.', ',')} km</b> por vuelta</span>
            <span><b>{nextCircuit.turns}</b> curvas</span>
            {rainPercent !== undefined && <span><b>{rainPercent} %</b> lluvia</span>}
          </div>
          {objective && <BoardObjectiveCard objective={objective} gain />}
          <div className={s.actions}>
            {freeRace && <button type="button" className={s.primary} onClick={onSelectNext}>Volver al Gran Premio que toca</button>}
            {onEnter && !freeRace && !confirmingSkip && (
              <button type="button" className={s.primary} data-enter onClick={onEnter}><Flag size={18} aria-hidden="true" />Entrar al fin de semana</button>
            )}
            {onSimulate && !freeRace && !confirmingSkip && (
              <button type="button" className={s.ghost} onClick={onSimulate}
                title="La carrera se corre con el motor sin que la veas: tus dos coches los lleva el estratega y puntúa como cualquier otra">
                Simular este Gran Premio
              </button>
            )}
            {onQuickSimulate && !freeRace && !confirmingSkip && (
              <button type="button" className={s.ghost} onClick={onQuickSimulate} data-quick
                title="El resultado sale al momento del coche, los pilotos, la fiabilidad y el azar de la semilla, y cuenta como una carrera corrida">
                Simular en segundos
              </button>
            )}
            {confirmingSkip ? (
              <>
                <button type="button" className={`${s.ghost} ${s.danger}`} onClick={() => { setConfirmingSkip(false); onSkip(); }}>Sí, saltarlo</button>
                <button type="button" className={s.ghost} onClick={() => setConfirmingSkip(false)}>Cancelar</button>
              </>
            ) : (
              <button type="button" className={s.ghost} onClick={() => setConfirmingSkip(true)}>Saltar este Gran Premio</button>
            )}
          </div>
          {confirmingSkip && <p className={s.note}>Si lo saltas, este Gran Premio no se disputa: nadie puntúa y la temporada pasa a la ronda siguiente.</p>}
          {freeRace && (
            <p className={s.note}>
              Carrera libre en {selected?.name ?? selectedCircuitId}: no cuenta para la temporada (no puntúa, no gasta componentes y no cambia el desarrollo ni los atributos de los pilotos).
            </p>
          )}
        </article>
      )}
      <div>
        <p className={s.h2}><ListOrdered size={16} aria-hidden="true" />Las {total} rondas</p>
        <ol className={s.rounds}>
          {rounds.map((round, i) => {
            const circuit = OFFICIAL_CIRCUITS[round.circuitId];
            return (
              <li key={round.round} className={s.round} style={{ '--i': i } as CSSProperties} data-round={round.round} data-status={round.status} data-sprint={round.sprint ? 'true' : undefined}
                aria-current={round.status === 'siguiente' ? 'step' : undefined}>
                {circuit && <img src={`${BASE}circuits/minimal/${circuit.svgFile}`} alt="" loading="lazy" />}
                <span className={s.number}>{round.round}</span>
                {round.sprint && <span className={s.sprint}><Zap size={13} aria-hidden="true" />Sprint</span>}
                <b>{round.substitutes ?? circuit?.country ?? round.circuitId}</b>
                <small>{round.substitutes ? `en ${circuit?.name ?? round.circuitId}` : circuit?.name ?? ''}</small>
                <span className={s.result}>{resultOf(round)}</span>
                {round.status === 'disputada' && round.mine?.length && round.winner ? <span className={s.winner}>Ganó {round.winner.driverCode}</span> : null}
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
};

export default SeasonCalendar;
