import { useEffect, useRef } from 'react';
import { useBackStep } from '../utils/useBackButton';
import styles from './LeaveRaceDialog.module.css';

/** [Móvil P2, 27/12/2026] Pregunta antes de algo que no se puede deshacer, con lo que cuesta. Escape o tocar fuera cancelan. */
export function ConfirmDialog({ title, lines, confirm, onConfirm, onCancel }: {
  title: string; lines: string[]; confirm: string; onConfirm: () => void; onCancel: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null), leave = useRef(onCancel);
  leave.current = onCancel;
  useBackStep(true, onCancel);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') leave.current(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); before?.focus?.({ preventScroll: true }); };
  }, []);
  return (
    <div className={styles.backdrop} onClick={onCancel} data-confirm-dialog>
      <div className={styles.dialog} role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-body" onClick={event => event.stopPropagation()}>
        <h2 id="confirm-title" className={styles.title}>{title}</h2>
        <div id="confirm-body">{lines.map(line => <p key={line} className={styles.body}>{line}</p>)}</div>
        <div className={styles.actions}>
          <button ref={cancelRef} type="button" className={styles.leave} onClick={onCancel} data-dialog-cancel>Cancelar</button>
          <button type="button" className={styles.stay} onClick={onConfirm}>{confirm}</button>
        </div>
      </div>
    </div>
  );
}
