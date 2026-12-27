/**
 * [AV5] Encima de la celebración en el muro: el rótulo (puesto, qué se celebra, piloto y equipo) y «Saltar», desde el
 * primer momento y también con Escape. [AV8] También encima de la toma de un accidente. Va en su propio trozo: RaceCanvas lo carga cuando hay corte de cámara.
 */
import { useEffect } from 'react';
import styles from './WallPartyScreen.module.css';
import { contrastInk } from '../data/helmets';
import { AlertTriangle, ChevronRight } from '../icons';
import type { PartyShow } from '../scene3d/wallLayer';

export default function WallPartyScreen({ show, onSkip }: { show: PartyShow; onSkip: () => void }) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); onSkip(); } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onSkip]);
  return (
    <div className={styles.screen} data-wall-party>
      {show.caption && (
        <div className={styles.caption} role="status">
          <b className={styles.place} style={{ background: show.color, color: contrastInk(show.color) }}>{show.accident ? <AlertTriangle size={24} aria-hidden="true" /> : `P${show.position}`}</b>
          <div className={styles.text}>
            <span className={styles.title}>{show.title}</span>
            <span className={styles.name}>{show.name}</span>
            <span className={styles.team}>{show.team}</span>
          </div>
        </div>
      )}
      <button type="button" className={styles.skip} data-skip onClick={onSkip}>Saltar<ChevronRight size={18} aria-hidden="true" /></button>
    </div>
  );
}
