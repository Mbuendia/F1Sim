/**
 * [GP6, 18/12/2026] «Radio del ingeniero»: tras la previa y antes de la vuelta de formación, el ingeniero habla con cada
 * piloto (texto sacado de los datos), se elige la salida (prudente, normal o agresiva, con los colores e iconos del ritmo
 * de GP4) y el rival a vigilar entre los dos de delante y los dos de detrás. Maqueta: docs/design/gp-maquetas/gp6-decisiones.html.
 * Se carga aparte (lazy) desde App.
 */
import React, { useState } from 'react';
import styles from './StartRadioScreen.module.css';
import { Eye, Flag, Flame, Gauge, ListOrdered, Radio, Shield } from '../icons';
import type { radioModel } from '../simulation/StartRadio';
import { START_OPTIONS, STAKES_PLACES } from '../simulation/StartOptions';
import type { StartMode } from '../simulation/StartDecisions';

export interface StartRadioChoice { carId: number; mode: StartMode; watchCarId: number | null }
export interface StartRadioScreenProps {
  model: ReturnType<typeof radioModel>;
  teamColor?: string;
  onDone: (choices: StartRadioChoice[]) => void;
}

const ICONS = { Shield, Gauge, Flame } as const;
const WAVE = Array.from({ length: 22 }, (_, i) => 4 + Math.round(Math.abs(Math.sin(i * 1.7)) * 14));

export default function StartRadioScreen({ model, teamColor, onDone }: StartRadioScreenProps) {
  const [choices, setChoices] = useState<Record<number, StartRadioChoice>>(() =>
    Object.fromEntries(model.cards.map(c => [c.carId, { carId: c.carId, mode: 'normal' as StartMode, watchCarId: null }])));
  const set = (carId: number, patch: Partial<StartRadioChoice>) => setChoices(prev => ({ ...prev, [carId]: { ...prev[carId], ...patch } }));
  const watched = new Set(Object.values(choices).map(c => c.watchCarId).filter((id): id is number => id !== null));
  return (
    <div className={styles.screen} role="dialog" aria-modal="true" aria-labelledby="radio-title" data-start-radio style={teamColor ? ({ '--equipo': teamColor } as React.CSSProperties) : undefined}>
      <div className={styles.page}>
        <header className={styles.head}>
          <Radio size={22} aria-hidden="true" />
          <h2 id="radio-title">Radio del ingeniero</h2>
          <span className={styles.sub}>Antes de la vuelta de formación</span>
        </header>
        <div className={styles.grid}>
          {model.cards.map(card => {
            const choice = choices[card.carId];
            return (
              <article key={card.carId} className={styles.card} data-radio-car={card.code}>
                <header className={styles.cardHead}>
                  {card.number !== undefined && <span className={styles.num}>{card.number}</span>}
                  <b>{card.name}</b>
                  <span className={styles.spacer} />
                  <span className={styles.dim}>P{card.grid} · lado {card.side}</span>
                </header>
                <div className={styles.bubble} data-radio-text>
                  <Radio size={22} aria-hidden="true" />
                  <p>{card.text}</p>
                  <div className={styles.wave} aria-hidden="true">{WAVE.map((h, i) => <i key={i} style={{ '--h': h, '--d': i % 7 } as React.CSSProperties} />)}</div>
                </div>
                <p className={styles.label}>Salida <span className={styles.dim}>(media medida en la vuelta 1)</span></p>
                <div className={styles.options} role="radiogroup" aria-label={`Salida de ${card.code}`}>
                  {START_OPTIONS.map(o => {
                    const Icon = ICONS[o.icon];
                    const on = choice.mode === o.mode;
                    return (
                      <button key={o.mode} type="button" role="radio" aria-checked={on} className={styles.option} data-start-option={o.mode} data-tone={o.tone}
                        onClick={() => set(card.carId, { mode: o.mode })}>
                        <b><Icon size={18} aria-hidden="true" />{o.label}</b>
                        <span className={styles.gain} data-sign={o.gain.startsWith('−') ? 'menos' : o.gain.startsWith('+') ? 'mas' : 'igual'}>{o.gain}</span>
                        <span className={styles.risk} data-high={o.mode === 'agresiva' || undefined}>{o.risk}</span>
                        <span className={styles.riskBar} style={{ '--p': `${o.riskPct}%` } as React.CSSProperties} aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
                <p className={styles.label}>Rival a vigilar <span className={styles.dim}>(opcional)</span></p>
                <div className={styles.rivals}>
                  {card.rivals.map(r => {
                    const on = choice.watchCarId === r.carId;
                    return (
                      <button key={r.carId} type="button" aria-pressed={on} className={styles.rival} data-rival={r.code}
                        onClick={() => set(card.carId, { watchCarId: on ? null : r.carId })}>
                        <span className={styles.pos}>P{r.grid}</span>
                        <span><b>{r.code}</b><small>{r.trait}</small></span>
                        {on && <Eye size={16} aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </article>
            );
          })}
          <aside className={styles.zone}>
            <p className={styles.label}><ListOrdered size={16} aria-hidden="true" />Tu zona de la parrilla</p>
            <div className={styles.slots}>
              {model.zone.map(s => (
                <div key={s.carId} className={styles.slot} data-own={s.own || undefined} data-watched={watched.has(s.carId) || undefined}>
                  <span className={styles.pos}>P{s.grid}</span><span>{s.code}</span>
                </div>
              ))}
            </div>
            <div className={styles.stakes}>
              <span className={styles.label}>Lo que se juega</span>
              <b data-stakes>{STAKES_PLACES.toFixed(1).replace('.', ',')} puestos</b>
              <span className={styles.dim}>de media entre la salida prudente y la agresiva en la primera vuelta: notable, pero la carrera se decide después.</span>
            </div>
          </aside>
        </div>
        <footer className={styles.foot}>
          <span className={styles.dim}>El ingeniero lo recordará por radio en la primera vuelta. Puedes cambiarlo hasta que se apaguen los semáforos.</span>
          <span className={styles.spacer} />
          <button type="button" className={styles.primary} data-radio-go onClick={() => onDone(Object.values(choices))}>
            <Flag size={18} aria-hidden="true" />A la vuelta de formación
          </button>
        </footer>
      </div>
    </div>
  );
}
