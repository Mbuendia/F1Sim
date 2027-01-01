import React, { useEffect, useRef } from 'react';
import styles from './Leaderboard.module.css';
import { CarState, RejoinEstimate } from '../types/f1';
import { Timer, AlertTriangle } from '../icons';
import { animate, stagger } from 'animejs';
import { detectPositionChanges } from './positionChanges';
import { FlagIcon } from './FlagIcon';
import { CompoundBadge } from './CompoundBadge';
import { carFlags } from '../simulation/Wall';
import { activeRegulation } from '../rules/regulations';
import { OwnTag } from './OwnTag';

interface LeaderboardProps {
  cars: CarState[];
  selectedCarId: number | null;
  onSelectCar: (carId: number | null) => void;
  fastestLapDriverName: string | null;
  leaderLap: number;
  // [Q13] Estimación de reincorporación del piloto objetivo (motor), o motivo por el que no hay.
  rejoin?: RejoinEstimate | null;
  /** [MD23] Tus coches: sus filas van marcadas (un casco, franja y tinte de tu equipo) y salen en la cabecera «Tus pilotos». */
  ownCarIds?: number[];
}

export const Leaderboard: React.FC<LeaderboardProps> = ({
  cars,
  selectedCarId,
  onSelectCar,
  fastestLapDriverName,
  rejoin = null,
  ownCarIds = [],
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  // Q23: el motor solo conserva previousPosition durante el paso del adelantamiento; la torre recuerda
  // cada cambio unos segundos para que el indicador sea visible y anima su aparición.
  const lastPositions = useRef(new Map<number, number>());
  const recentChanges = useRef(new Map<number, { delta: number; at: number }>());
  const POSITION_CHANGE_MS = 4000;

  useEffect(() => {
    // [R38] Solo si ya hay filas en pantalla (sin avisos «No target found»).
    const rows = containerRef.current?.querySelectorAll(`.${styles.row}`);
    if (rows && rows.length) {
      animate(rows, {
        translateX: [-18, 0],
        opacity: [0, 1],
        delay: stagger(22),
        ease: 'outQuad',
        duration: 350
      });
    }
  }, []);

  // [R38] Los cambios se detectan antes de pintar (así la flecha sale en este mismo render) y se animan después,
  // cuando el elemento ya está en el DOM: una vez por cambio y sin avisos «No target found».
  const pendingArrows = useRef<number[]>([]);
  for (const change of detectPositionChanges(lastPositions.current, cars)) {
    recentChanges.current.set(change.carId, { delta: change.delta, at: Date.now() });
    pendingArrows.current.push(change.carId);
  }

  useEffect(() => {
    const ids = pendingArrows.current;
    pendingArrows.current = [];
    for (const id of ids) {
      const arrow = containerRef.current?.querySelector(`[data-pos-car="${id}"]`);
      if (arrow) animate(arrow, { scale: [1.8, 1], opacity: [0, 1], duration: 450, ease: 'outBack' });
    }
  });

  const positionDelta = (car: CarState): number => {
    const fromEngine = (car.previousPosition ?? car.currentPosition) - car.currentPosition;
    if (fromEngine !== 0) return fromEngine;
    const recent = recentChanges.current.get(car.id);
    return recent && Date.now() - recent.at < POSITION_CHANGE_MS ? recent.delta : 0;
  };

  const sortedCars = [...cars].sort((a, b) => a.currentPosition - b.currentPosition);
  const ownCars = sortedCars.filter(car => ownCarIds.includes(car.id));
  const leader = sortedCars.find(c => c.status !== 'out') || sortedCars[0];
  const leaderProgress = leader ? leader.progress : 0;
  const leaderFloorLap = Math.max(0, Math.floor(leaderProgress));

  // [Q13] Fila fantasma: dónde saldría el piloto objetivo si parase ahora (tras el coche P-1 de los demás).
  const rejoinCar = rejoin ? cars.find(c => c.id === rejoin.carId) : undefined;
  const rivals = rejoin ? sortedCars.filter(c => c.id !== rejoin.carId && c.status !== 'out') : [];
  const ghostAfterId = rejoin?.available && rejoin.projectedPos > 1 ? rivals[rejoin.projectedPos - 2]?.id : undefined;
  const renderRejoinGhost = () => {
    if (!rejoin?.available) return null;
    const range = rejoin.bestPos === rejoin.worstPos ? `P${rejoin.projectedPos}` : `P${rejoin.bestPos}–P${rejoin.worstPos}`;
    return (
      <div
        className={styles.rejoinGhost}
        data-rejoin-projection={rejoin.projectedPos}
        data-rejoin-estimate="true"
        data-rejoin-car={rejoin.carId}
        data-rejoin-source={rejoin.source}
        title={`Estimación si para ahora (±${rejoin.uncertaintySec.toFixed(0)} s: ${range}). Fuente: ${rejoin.source}`}
        style={{ borderLeftColor: rejoinCar?.team.color }}
      >
        <span className={styles.rejoinPos}>{`≈P${rejoin.projectedPos}`}</span>
        <span className={styles.rejoinLabel}>{`${rejoinCar?.driver.code ?? ''} TRAS BOXES`}</span>
        <span className={styles.rejoinRange}>{`${range} · −${rejoin.timeLossSec.toFixed(1)}s`}</span>
      </div>
    );
  };

  // Hueco al líder de cada fila. El motor mide cada coche en su último punto de paso común con el líder, así que dos coches
  // seguidos se miden en momentos distintos y podían salir al revés unas décimas: en la lista nunca baja de un puesto al siguiente.
  const leaderGap = new Map<number, number>();
  let widest = 0;
  for (const car of sortedCars) {
    if (car.status === 'out' || (car.lapsBehindLeader ?? 0) >= 1) continue;
    widest = Math.max(widest, car.gapToLeaderSec);
    leaderGap.set(car.id, widest);
  }

  const formatGap = (car: CarState, index: number): string => {
    if (car.status === 'out') {
      if (car.dnfReason?.includes('MOTOR')) return 'DNF MOTOR';
      if (car.dnfReason?.includes('CAMBIOS')) return 'DNF CAMBIO';
      if (car.dnfReason?.includes('MGU-K') || car.dnfReason?.includes('HÍBRIDO')) return 'DNF MGU-K';
      if (car.dnfReason?.includes('HIDRÁULICA')) return 'DNF HIDR.';
      return 'DNF';
    }
    if (car.hasPuncture) return 'PINCHAZO';
    if (index === 0) return 'LÍDER';
    if (car.pitStop.waitingForBox) return 'QUEUE';
    if (car.pitStop.isPitting) return 'PIT';

    // [R02] Doblado: el motor cuenta las vueltas completas perdidas respecto al líder.
    const lapsBehind = car.lapsBehindLeader ?? 0;
    if (lapsBehind >= 1) return lapsBehind === 1 ? '+1 VUELTA' : `+${lapsBehind} VUELTAS`;

    const gap = leaderGap.get(car.id) ?? car.gapToLeaderSec;
    if (gap >= 60) {
      const mins = Math.floor(gap / 60);
      const secs = gap % 60;
      return `+${mins}:${secs < 10 ? '0' : ''}${secs.toFixed(1)}`;
    }
    return `+${gap.toFixed(1)}s`;
  };

  return (
    <div ref={containerRef} className={styles.towerContainer}>
      <div className={styles.header}>
        <div className={styles.f1Brand}>F-UNO TIMING</div>
        <span className={styles.headerTitle}>POSICIONES</span>
        <span className={styles.gapHead}>Hueco al líder</span>
      </div>

      <div className={styles.tableList}>
        {rejoin?.available && rejoin.projectedPos === 1 && renderRejoinGhost()}
        {sortedCars.map((car, idx) => {
          const isSelected = car.id === selectedCarId;
          const isFastest = fastestLapDriverName === `${car.driver.firstName} ${car.driver.lastName}`;
          const isLeader = idx === 0 && car.status !== 'out';
          const isOut = car.status === 'out';
          const isOwn = ownCarIds.includes(car.id);
          const delta = isOut ? 0 : positionDelta(car);
          const pitStatus = isOut ? null : car.pitStop.waitingForBox ? 'queue' : (car.pitStop.isPitting || car.isInPitLane) ? 'pitting' : null;
          // [R24] La misma marca que el panel y el minimapa: DRS, boxes y sanción pendiente.
          const flags = carFlags(car);

          return (
            <React.Fragment key={car.id}>
            <div
              className={`${styles.row} ${isSelected ? styles.selected : ''} ${isLeader ? styles.leaderRow : ''} ${isOut ? styles.outRow : ''} ${isOwn ? styles.ownRow : ''}`}
              data-own={isOwn ? 'true' : undefined} data-chosen={isSelected ? 'true' : undefined}
              onClick={() => onSelectCar(isSelected ? null : car.id)}
              data-flag-drs={!isOut && flags.drs ? flags.drs : undefined} data-flag-pit={!isOut && flags.inPit ? 'true' : undefined}
              data-flag-penalty={!isOut && flags.penalty ? flags.penalty : undefined}
              style={{ borderLeftColor: isOut ? '#64748b' : car.team.color, opacity: isOut ? 0.6 : 1, '--c': car.team.color } as React.CSSProperties}
              title={isOut ? `ABANDONO: ${car.dnfReason || 'Fallo mecánico'}` : isSelected ? `Clic para deseleccionar y volver a vista general (Overview)` : `Clic para seguir a ${car.driver.firstName} ${car.driver.lastName}`}
            >
              {/* Posición */}
              <div className={styles.posCell}>
                <span className={styles.posNum}>{isOut ? 'DNF' : car.currentPosition}</span>
                {delta !== 0 && (
                  <span
                    className={`position-change ${delta > 0 ? 'pos-up' : 'pos-down'} ${styles.posChange} ${delta > 0 ? styles.posUp : styles.posDown}`}
                    data-pos-change={delta > 0 ? 'up' : 'down'}
                    data-pos-delta={delta > 0 ? `+${delta}` : `${delta}`}
                    data-pos-car={car.id}
                    title={delta > 0 ? `Gana ${delta} ${delta === 1 ? 'puesto' : 'puestos'}` : `Pierde ${-delta} ${delta === -1 ? 'puesto' : 'puestos'}`}
                  >{delta > 0 ? '▲' : '▼'}{Math.abs(delta)}</span>
                )}
              </div>

              {/* Barra color equipo */}
              <div className={styles.teamBar} style={{ backgroundColor: isOut ? '#ef4444' : car.team.color }} />

              {/* Piloto */}
              <div className={styles.driverCell}>
                <div className={styles.driverNameRow}>
                  <FlagIcon country={car.driver.country} emoji={car.driver.countryFlag} size={11} />
                  <span className={styles.driverCode}>{car.driver.code}</span>
                  <span className={styles.driverLastName}>{car.driver.lastName}</span>
                  {isOwn && <OwnTag own compact color={car.team.color} />}
                  {isFastest && !isOut && (
                    <span className={styles.fastestLapBadge} title="Vuelta rápida de carrera">
                      <Timer size={9} color="#c084fc" />
                    </span>
                  )}
                  {car.hasPuncture && (
                    <span title="Pinchazo en neumático" style={{ color: '#ef4444' }}>
                      <AlertTriangle size={10} />
                    </span>
                  )}
                </div>
              </div>

              {/* Neumáticos y Boxes */}
              <div className={styles.tireCell}>
                {!isOut && (
                  <>
                    <CompoundBadge compound={car.tires.compound} size={16}
                      detail={typeof car.tires.health === 'number'
                        ? `Salud ${Math.round(car.tires.health)}%`
                        // [N3] De un rival solo se ven el compuesto y las vueltas que lleva; su desgaste lo estima el muro.
                        : `${car.tires.lapsOnTire} vueltas`} />
                    {car.pitStop.totalPitStops > 0 && (
                      <span className={styles.pitCountBadge}>{car.pitStop.totalPitStops}P</span>
                    )}
                    {flags.drs === 'abierto' && <span className={styles.pitCountBadge} style={{ color: '#22c55e' }} title={activeRegulation().overtakeName === 'DRS' ? 'DRS abierto' : 'Adelantamiento activo'}>{activeRegulation().overtakeName === 'DRS' ? 'DRS' : 'ADEL'}</span>}
                    {flags.penalty && <span className={styles.pitCountBadge} style={{ color: '#fbbf24' }} title={`Sanción pendiente: ${flags.penalty}`}>SAN</span>}
                  </>
                )}
              </div>

              {/* Gap */}
              <div className={styles.gapCell}>
                {pitStatus ? (
                  <span className={`pit-pulse ${styles.pitPulse}`} data-pit-status={pitStatus}>
                    {pitStatus === 'queue' ? 'QUEUE' : 'PIT'}
                  </span>
                ) : (
                  <span className={`${styles.gapText} ${isLeader ? styles.leaderText : ''} ${isOut ? styles.outText : ''}`} style={{ color: isOut ? '#ef4444' : (car.hasPuncture ? '#f59e0b' : undefined) }}>
                    {formatGap(car, idx)}
                  </span>
                )}
              </div>
            </div>
            {car.id === ghostAfterId && renderRejoinGhost()}
            </React.Fragment>
          );
        })}
      </div>
      {rejoin && !rejoin.available && (
        <div
          className={styles.rejoinUnavailable}
          data-rejoin-projection="unavailable"
          data-rejoin-car={rejoin.carId}
          data-rejoin-reason={rejoin.reason}
        >
          {`Reincorporación ${rejoinCar?.driver.code ?? ''}: no disponible · ${rejoin.reason}`}
        </div>
      )}
      {/* [MD23] Tus pilotos, siempre a la vista: con su puesto; pulsando, los sigues. Va detrás de la lista en el código
          (los tiempos se leen empezando por el líder) y arriba en pantalla (order en el CSS). */}
      {ownCars.length > 0 && (
        <div className={styles.ownBar} data-own-bar>
          <span className={styles.ownBarLabel}>Tus pilotos</span>
          {ownCars.map(car => (
            <button key={car.id} type="button" className={styles.ownChip} data-own-car={car.id} aria-pressed={car.id === selectedCarId}
              style={{ '--c': car.team.color } as React.CSSProperties} onClick={() => onSelectCar(car.id)} title={`Seguir a ${car.driver.firstName} ${car.driver.lastName}`}>
              <b>{car.driver.code}</b>{car.status === 'out' ? 'DNF' : `P${car.currentPosition}`}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
