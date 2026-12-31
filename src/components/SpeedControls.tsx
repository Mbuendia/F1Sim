import React from 'react';
import styles from './SpeedControls.module.css';
import { Pause, Play } from '../icons';
import { MAX_RACE_SPEED, RACE_SPEEDS, nextSpeed } from '../utils/raceSpeeds';

interface SpeedControlsProps {
  currentSpeed: number;
  isPaused: boolean;
  onSpeedChange: (speed: number) => void;
  /** Elegir velocidad sin tocar la pausa (si no se pasa, lo de siempre). */
  onSpeedPick?: (speed: number) => void;
  raceTimeFormatted: string;
  leaderLap: number;
  totalLaps: number;
  /** [PW1] La velocidad más alta que se puede pedir: ×8 en solitario; con invitados, ×4, porque el motor no pasa de ahí. */
  maxSpeed?: number;
}

export const SpeedControls: React.FC<SpeedControlsProps> = ({
  currentSpeed,
  isPaused,
  onSpeedChange,
  onSpeedPick = onSpeedChange,
  raceTimeFormatted,
  leaderLap,
  totalLaps,
  maxSpeed = MAX_RACE_SPEED
}) => {
  return (
    <div className={styles.container}>
      {/* Vueltas */}
      <div className={styles.lapBadge}>
        <span className={styles.lapLabel}>VUELTA</span>
        <span className={styles.lapValue}>{leaderLap} <span className={styles.lapTotal}>/ {totalLaps}</span></span>
      </div>

      {/* Selector de velocidades */}
      <div className={styles.buttonGroup} role="group" aria-label="Velocidad de la carrera">
        <button
          type="button"
          className={`${styles.btn} ${styles.pause} ${isPaused ? styles.active : ''}`}
          // [MJ2, 19/11/2026] Alterna: en pausa, sigue a la velocidad que llevaba (antes siempre pausaba y no se podía reanudar).
          onClick={() => onSpeedChange(isPaused ? currentSpeed : 0)}
          title={isPaused ? 'Reanudar simulación (Espacio)' : 'Pausar simulación (Espacio)'}
          aria-label={isPaused ? 'Reanudar (Espacio)' : 'Pausar (Espacio)'}
        >
          {isPaused ? <Play size={14} /> : <Pause size={14} />}
          <span className={styles.iconName} data-icon-name>{isPaused ? 'Seguir' : 'Pausa'}</span>
        </button>

        {/* [V2] En móvil, un solo botón que recorre las velocidades. [PW1] Solo ×1, ×2, ×4 y ×8 (con invitados, hasta ×4). */}
        <button type="button" className={`${styles.btn} ${styles.cycle} ${!isPaused ? styles.active : ''}`} title="Cambiar la velocidad"
          aria-label={`Velocidad ×${currentSpeed}; pulsar para cambiar`}
          onClick={() => onSpeedPick(nextSpeed(currentSpeed, maxSpeed))}>
          ×{currentSpeed}
        </button>
        {/* [PW1, 10/12/2026] De ×1 a ×8, con las teclas 1 a 4. Con invitados, ×8 sale desactivado: el motor no pasa de ×4. */}
        {RACE_SPEEDS.map((s, i) => {
          const on = !isPaused && currentSpeed === s;
          const locked = s > maxSpeed;
          return (
            <button
              key={s}
              type="button"
              data-speed={s}
              className={`${styles.btn} ${styles.step} ${on ? styles.active : ''}`}
              aria-pressed={on}
              disabled={locked}
              title={locked ? `Con invitados en la sala, la carrera va como mucho a ×${maxSpeed}` : `×${s} (tecla ${i + 1})`}
              onClick={() => onSpeedPick(s)}
            >
              ×{s}
            </button>
          );
        })}
      </div>

      {/* Reloj de carrera */}
      <div className={styles.timeBadge}>
        <span className={styles.timeLabel}>TIEMPO GP</span>
        <span className={styles.timeValue}>{raceTimeFormatted}</span>
      </div>

      {/* [MJ8, 19/11/2026] Sin botón de reinicio en la barra: se pulsaba sin querer. «Repetir carrera» sigue en la pantalla de resultados. */}
    </div>
  );
};
