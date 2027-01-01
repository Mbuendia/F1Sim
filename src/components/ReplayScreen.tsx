/**
 * [DC6] La repetición. De un rival: una ventana abajo a la derecha que se cierra con su botón o con Escape. De tu coche: los rótulos y los
 * botones encima de la pista, que es donde se ve. Va en su propio trozo: RaceCanvas lo carga con la primera.
 */
import { useEffect, useRef } from 'react';
import styles from './ReplayScreen.module.css';
import { Play, RotateCcw, X } from '../icons';
import type { ReplayShow } from '../scene3d/replayLayer';
import { useRace } from '../state/raceStore';

export default function ReplayScreen({ show, onClose, onAgain }: { show: ReplayShow; onClose: () => void; onAgain: () => void }) {
  const { own } = show, paused = useRace(state => Boolean(state.slow?.paused)), bar = useRef<HTMLElement>(null), close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); close.current(); } };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  // La barra lleva el tiempo de la escena, que es quien manda.
  useEffect(() => {
    let id = 0; const tick = () => { if (bar.current) bar.current.style.scale = `${show.run.k} 1`; id = requestAnimationFrame(tick); }; tick();
    return () => cancelAnimationFrame(id);
  }, [show]);
  // En el móvil no cabe más que qué ha pasado: el dónde se queda fuera.
  const [what, where] = show.cause.split(/(?=: )/);
  const time = <i className={styles.time} ref={bar} aria-hidden="true" />;
  if (!own) return (
    <section className={styles.window} data-replay="ventana" aria-label="Repetición">
      <canvas className={styles.view} ref={el => { show.canvas = el; }} aria-hidden="true" />
      <span className={styles.chip}>Repetición</span>
      <button type="button" className={styles.close} data-replay-close aria-label="Cerrar la repetición" onClick={onClose}><X size={20} aria-hidden="true" /></button>
      <p className={styles.foot} role="status"><b>{show.code}</b>{what}<span>{where}</span></p>
      {time}
    </section>
  );
  return (
    <section className={styles.screen} data-replay="tuya" aria-label="Repetición de tu coche">
      <span className={styles.chip}>{paused ? 'Repetición · En pausa' : 'Repetición'}</span>
      <div className={styles.foot2}>
        <p className={styles.who} role="status" style={{ borderLeftColor: show.color }}><b>{show.name}</b><span>{show.cause}</span></p>
        <div className={styles.buttons}>
          {!show.still && <button type="button" data-replay-again onClick={onAgain}><RotateCcw size={18} aria-hidden="true" />Ver otra vez</button>}
          <button type="button" className={styles.go} data-replay-go onClick={onClose}><Play size={18} aria-hidden="true" />Seguir la carrera</button>
        </div>
      </div>
      {time}
    </section>
  );
}
