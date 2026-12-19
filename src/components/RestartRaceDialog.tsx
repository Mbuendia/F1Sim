// [PW1, 10/12/2026] Confirmación de «Reiniciar carrera» (menú ≡): dice en qué vuelta vas y lo que se pierde. El foco
// empieza en «Cancelar», que es lo seguro; Escape o tocar fuera también cancelan, y el foco no sale de la ventana.
import React, { useEffect, useRef } from 'react';
import { RotateCcw } from '../icons';
import styles from './RestartRaceDialog.module.css';

/** Lo que cuenta la ventana: la vuelta y, si se saben, el circuito, el tiempo corrido y dónde van tus pilotos. */
export interface RestartRaceInfo {
  lap: number;
  total: number;
  circuit?: string;
  elapsed?: string;
  drivers?: { code: string; position: number }[];
}

export function RestartRaceDialog({ lap, totalLaps, circuit, elapsed, drivers = [], onCancel, onConfirm }: {
  lap: number;
  totalLaps: number;
  circuit?: string;
  elapsed?: string;
  drivers?: { code: string; position: number }[];
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  // Escape cancela aunque el foco se haya ido a la página (dentro de la ventana lo atiende onKeyDown).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCancel]);
  const onKeyDown = (event: React.KeyboardEvent) => {
    // Con la ventana abierta, las teclas no llegan a los atajos de la carrera (velocidad, pausa, cámara).
    event.stopPropagation();
    if (event.key === 'Escape') onCancel();
    if (event.key === 'Tab') {
      event.preventDefault();
      (document.activeElement === cancelRef.current ? confirmRef : cancelRef).current?.focus();
    }
  };
  const known = totalLaps > 0;
  const shown = Math.max(1, Math.min(totalLaps, lap));
  return (
    <div className={styles.backdrop} onClick={onCancel} data-restart-dialog>
      <div className={styles.dialog} role="alertdialog" aria-modal="true" aria-labelledby="restart-title" aria-describedby="restart-body"
        onClick={event => event.stopPropagation()} onKeyDown={onKeyDown}>
        <span className={styles.kicker}>Reiniciar la carrera</span>
        <h2 id="restart-title" className={styles.title}>¿Empezar de nuevo?</h2>
        <p id="restart-body" className={styles.body}>
          {known && <>Vas por la vuelta {shown} de {totalLaps}{circuit ? ` en ${circuit}` : ''}. </>}
          Si reinicias, se pierde todo lo corrido y la carrera vuelve a la parrilla.
        </p>
        {known && (
          <dl className={styles.lost}>
            <div><dt>Vuelta</dt><dd>{shown} / {totalLaps}</dd></div>
            {drivers.map(driver => <div key={driver.code}><dt>{driver.code}</dt><dd>P{driver.position}</dd></div>)}
            {elapsed && <div><dt>Corrido</dt><dd>{elapsed}</dd></div>}
          </dl>
        )}
        <div className={styles.actions}>
          <button ref={cancelRef} type="button" className={styles.cancel} autoFocus onClick={onCancel}>Cancelar</button>
          <button ref={confirmRef} type="button" className={styles.confirm} onClick={onConfirm}><RotateCcw size={18} aria-hidden="true" />Reiniciar</button>
        </div>
      </div>
    </div>
  );
}
