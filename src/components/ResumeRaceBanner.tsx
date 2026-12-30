// [LU1] Aviso de carrera en pausa: al salir con «GPs» en mitad de una carrera (o tras recargar la página), el inicio lo enseña
// abajo, por encima de todo, con el circuito, la vuelta y «Volver a la carrera».
import React from 'react';
import { Play, X } from '../icons';
import styles from './ResumeRaceBanner.module.css';

export const ResumeRaceBanner: React.FC<{ circuitName: string; lap: number; totalLaps: number; onResume: () => void; onClose?: () => void }> = ({ circuitName, lap, totalLaps, onResume, onClose }) => (
  <aside className={styles.banner} role="status" aria-label="Carrera en pausa">
    <span className={styles.pulse} aria-hidden="true" />
    <div className={styles.text}>
      <span className={styles.kicker}>Carrera en pausa</span>
      <span className={styles.where}>{circuitName} · vuelta {Math.max(0, lap)} de {totalLaps}</span>
    </div>
    <button type="button" className={styles.resume} onClick={onResume}>
      <Play size={16} aria-hidden="true" />Volver a la carrera
    </button>
    {onClose && <button type="button" className={styles.close} aria-label="Cerrar el aviso" onClick={onClose}><X size={18} aria-hidden="true" /></button>}
  </aside>
);
