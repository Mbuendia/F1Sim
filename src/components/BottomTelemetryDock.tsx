import React, { useEffect, useRef } from 'react';
import styles from './BottomTelemetryDock.module.css';
import { OwnTag } from './OwnTag';
import { CarState } from '../types/f1';
import { Zap, Gauge, Battery, ChevronUp, ChevronDown, MousePointerClick, Crown, Flag } from '../icons';
import { animate } from 'animejs';
import { FlagIcon } from './FlagIcon';
import { CompoundBadge } from './CompoundBadge';
import { CarChassisSvg } from './CarChassisSvg';
import { tireHealthColor } from '../utils/tireHealth';
import { DrsStatusBadge } from './DrsStatusBadge';

export interface BottomTelemetryDockProps {
  car: CarState | null;
  onSelectCar: (carId: number | null) => void;
  /** R31: dentro del panel de detalle, en columna. */
  compact?: boolean;
  /** [MD23] ¿Es uno de tus pilotos? Sale «Tu piloto» o «Rival» junto al nombre (sin dato, nada). */
  own?: boolean;
}

export const BottomTelemetryDock: React.FC<BottomTelemetryDockProps> = ({
  car,
  onSelectCar,
  compact = false,
  own,
}) => {
  const dockRef = useRef<HTMLDivElement>(null);
  const prevCarIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (car && car.id !== prevCarIdRef.current && dockRef.current) {
      animate(dockRef.current, {
        translateY: [10, 0],
        opacity: [0.8, 1],
        scale: [0.98, 1],
        ease: 'outElastic(1, .8)',
        duration: 500
      });
      prevCarIdRef.current = car.id;
    }
  }, [car?.id]);

  if (!car) {
    return (
      <div className={styles.dockEmpty}>
        <span className={styles.emptyHint}><MousePointerClick size={14} aria-hidden="true" /> SELECCIONA UN PILOTO EN LA TABLA O EN LA PISTA PARA VER SU TELEMETRÍA EN VIVO</span>
      </div>
    );
  }

  const { driver, team, telemetry, tires, currentPosition, aheadInfo, behindInfo } = car;
  // Sin vecino no es ni líder ni último: antes de la salida nadie los tiene todavía, y un coche retirado ya no los tiene.
  const noNeighbour = car.status === 'out' ? 'Fuera de carrera' : 'Sin huecos hasta la salida';
  // [N3] De un rival solo se ve lo que da la tele (velocidad, vueltas por minuto, compuesto y vueltas con él): su
  // desgaste, su modo de motor y su batería solo los ve su equipo.
  const known = typeof tires.health === 'number' && telemetry.batterySoc !== undefined;

  return (
    <div ref={dockRef} className={`${styles.dockContainer} ${compact ? styles.dockCompact : ''}`} data-animate="slide-in">
      {/* ── 1. COCHE DE DELANTE ── */}
      <div className={styles.relativeCarCard}>
        <div className={styles.relativeHeader}>
          <ChevronUp size={14} color="var(--info)" />
          <span>COCHE DELANTE</span>
        </div>
        {aheadInfo ? (
          <div 
            className={styles.relativeContent} 
            style={{ borderLeftColor: aheadInfo.teamColor }}
            onClick={() => onSelectCar(aheadInfo.id)}
          >
            <div className={styles.relPosBadge}>P{aheadInfo.position}</div>
            <div className={styles.relDriverInfo}>
              <div className={styles.relDriverName}>{aheadInfo.driverName}</div>
              <div className={styles.relTeamName}>{aheadInfo.teamName}</div>
            </div>
            <div className={styles.relGap}>+{aheadInfo.gapSec.toFixed(1)}s</div>
          </div>
        ) : currentPosition === 1 ? (
          <div className={styles.relativeEmptyLeader}>
            <span><Crown size={14} aria-hidden="true" /> LÍDER DE CARRERA (P1)</span>
          </div>
        ) : (
          <div className={styles.relativeEmptyLast}><span>{noNeighbour}</span></div>
        )}
      </div>

      {/* ── 2. PILOTO SELECCIONADO (CENTRO) ── */}
      <div className={styles.mainPilotCard} style={{ borderTopColor: team.color }}>
        <div className={styles.pilotIdentity}>
          <div className={styles.pilotPosBig}>P{currentPosition}</div>
          <div className={styles.pilotNameGroup}>
            <div className={styles.pilotNameTop}>
              <FlagIcon country={driver.country} emoji={driver.countryFlag} size={15} />
              <span className={styles.pilotName}>{driver.firstName} {driver.lastName}</span>
              <span className={styles.pilotNum} style={{ color: team.color }}>#{driver.number}</span>
              <button 
                className={styles.deselectBtn} 
                onClick={() => onSelectCar(null)}
                title="Deseleccionar y volver a vista general completa (ESC)"
              >
                ✕ OVERVIEW
              </button>
            </div>
            <span className={styles.pilotTeam}>{team.name}</span>
            {own !== undefined && <OwnTag own={own} code={driver.code} color={team.color} />}
          </div>
        </div>

        {/* [UX7] La velocidad, la marcha y las RPM están en el muro: es el único velocímetro de la carrera. */}
        {/* Neumáticos */}
        <div className={styles.tireCluster}>
          <div className={styles.tireTopRow}>
            <div className={styles.compoundInfo}>
              <CompoundBadge compound={tires.compound} size={20} showName
                detail={`${tires.lapsOnTire} vueltas`} />
              <span>({tires.lapsOnTire} VUELTAS)</span>
            </div>
            {known && (
            <div className={styles.tireHealthText} style={{ color: tires.health < 25 ? 'var(--accion)' : 'var(--positivo)' }}>
              {Math.round(tires.health)}% VIDA
            </div>
            )}
          </div>
          {known && (
          <div className={styles.wheelsWithChassis}>
            <CarChassisSvg
              tireHealthFL={telemetry.tireHealthFL} tireHealthFR={telemetry.tireHealthFR}
              tireHealthRL={telemetry.tireHealthRL} tireHealthRR={telemetry.tireHealthRR}
              compound={tires.compound} drsActive={telemetry.drsActive}
              teamColor={team.color} accentColor={team.accentColor} width={26} />
            <div className={styles.fourWheelsRow}>
              <span style={{ color: tireHealthColor(telemetry.tireHealthFL) }}>FL:{Math.round(telemetry.tireHealthFL)}%</span>
              <span style={{ color: tireHealthColor(telemetry.tireHealthFR) }}>FR:{Math.round(telemetry.tireHealthFR)}%</span>
              <span style={{ color: tireHealthColor(telemetry.tireHealthRL) }}>RL:{Math.round(telemetry.tireHealthRL)}%</span>
              <span style={{ color: tireHealthColor(telemetry.tireHealthRR) }}>RR:{Math.round(telemetry.tireHealthRR)}%</span>
            </div>
          </div>
          )}
        </div>

        {/* Estado / DRS / Motor */}
        <div className={styles.statusCluster}>
          <div className={styles.statItem}>
            {/* [R04] Estado del DRS con su motivo, el hueco medido en la detección y los usos. */}
            <DrsStatusBadge status={car.drsStatus} uses={car.drsUses ?? 0} />
          </div>
          {known && (<>
          <div className={styles.statItem}>
            <Gauge size={13} color="var(--info)" />
            <span>MODO: {telemetry.engineMode.toUpperCase()}</span>
          </div>
          {/* Q16: estado real del almacenamiento de energía (ES) y del despliegue MGU-K */}
          <div className={styles.statItem} data-ers-soc={Math.round(telemetry.batterySoc)} data-ers-deploying={String(telemetry.ersDeploying)}
            title={`Batería ERS: ${Math.round(telemetry.batterySoc)}% (${(telemetry.batterySoc / 25).toFixed(2)} de 4 MJ)${telemetry.ersDeploying ? ' · desplegando' : ''}`}>
            <Battery size={13} color={telemetry.batterySoc > 50 ? 'var(--positivo)' : telemetry.batterySoc > 20 ? 'var(--aviso)' : 'var(--accion)'} />
            <span>ERS</span>
            <span className={styles.ersBar}>
              <span className={styles.ersFill} style={{
                width: `${Math.max(0, Math.min(100, telemetry.batterySoc))}%`,
                backgroundColor: telemetry.batterySoc > 50 ? 'var(--positivo)' : telemetry.batterySoc > 20 ? 'var(--aviso)' : 'var(--accion)',
              }} />
            </span>
            <span>{Math.round(telemetry.batterySoc)}%</span>
            {telemetry.ersDeploying && <span className={styles.ersDeploy}>DESPLIEGUE</span>}
          </div>
          </>)}
        </div>
      </div>

      {/* ── 3. COCHE DE DETRÁS ── */}
      <div className={styles.relativeCarCard}>
        <div className={styles.relativeHeader}>
          <ChevronDown size={14} color="var(--aviso)" />
          <span>COCHE DETRÁS</span>
        </div>
        {behindInfo ? (
          <div 
            className={styles.relativeContent} 
            style={{ borderLeftColor: behindInfo.teamColor }}
            onClick={() => onSelectCar(behindInfo.id)}
          >
            <div className={styles.relPosBadge}>P{behindInfo.position}</div>
            <div className={styles.relDriverInfo}>
              <div className={styles.relDriverName}>{behindInfo.driverName}</div>
              <div className={styles.relTeamName}>{behindInfo.teamName}</div>
            </div>
            <div className={styles.relGap}>+{behindInfo.gapSec.toFixed(1)}s</div>
          </div>
        ) : aheadInfo ? (
          <div className={styles.relativeEmptyLast}>
            <span><Flag size={14} aria-hidden="true" /> ÚLTIMO COCHE EN PISTA</span>
          </div>
        ) : (
          <div className={styles.relativeEmptyLast}><span>{currentPosition === 1 ? 'Nadie detrás' : noNeighbour}</span></div>
        )}
      </div>
    </div>
  );
};
