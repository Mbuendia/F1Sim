/**
 * [DC8] Los recuadros de la multicámara: qué pasa, quién ataca a quién y en qué puesto van. Tocar uno es elegir al que ataca, como en la
 * clasificación. Van en su propio trozo: RaceCanvas lo carga con la primera vez.
 */
import type { ReactNode } from 'react';
import styles from './FightScreens.module.css';
import type { FightDriver, FightShow } from '../scene3d/fightLayer';
import type { FightState } from '../simulation/Fights';

const STATE: Record<FightState, [text: string, icon: string]> = {
  ataca: ['Ataca', 'M1 2l6 5-6 5M8 2l6 5-6 5'], paralelo: ['En paralelo', 'M4 1v12M11 1v12'], adelanta: ['Adelanta', 'M7.5 13V3M2.5 7.5L7.5 2l5 5.5'],
};
const driver = (d: FightDriver): ReactNode => <span className={styles.driver} style={{ borderLeftColor: d.color }}><b>{d.code}</b>P{d.position}</span>;

export default function FightScreens({ show, onPick }: { show: FightShow; onPick: (carId: number) => void }) {
  return (
    <section data-luchas={Math.max(0, ...show.list.map(f => f.slot + 1))} aria-label="Luchas en la pista">
      <p className={styles.said} aria-live="polite">{show.said}</p>
      {show.list.map(f => (
        <button key={f.id} type="button" className={styles.box} data-state={f.state} data-still={f.still || undefined} style={{ left: f.box.x, top: f.box.y, width: f.box.w, height: f.box.h }}
          aria-label={`${f.attacker.name} ataca a ${f.target.name}. Seguir a ${f.attacker.name}`} onClick={() => onPick(f.attacker.id)}>
          <canvas className={styles.view} ref={el => { f.canvas = el; }} aria-hidden="true" />
          <span className={styles.chip}><svg viewBox="0 0 15 14" aria-hidden="true"><path d={STATE[f.state][1]} /></svg>{STATE[f.state][0]}</span>
          <span className={styles.foot}>{driver(f.attacker)}<i aria-hidden="true">›</i>{driver(f.target)}</span>
        </button>
      ))}
    </section>
  );
}
