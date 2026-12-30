import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { ArrowRight, Flag, Timer, Zap } from '../icons';
import { FORMAT_CHOICES } from '../simulation/Hub';
import type { WeekendFormat } from '../simulation/Hub';
import s from './GpWeekend.module.css';
import { useBackStep } from '../utils/useBackButton';

const ICON = { directo: Flag, clasificacion: Timer, sprint: Zap };

/**
 * [GP1] Antes de entrar al fin de semana se elige el formato: directo, con clasificación o sprint (solo en las rondas
 * sprint; en las demás sale desactivado, con el motivo). Cada opción lleva su color, su icono y su texto, con su horario.
 * Se elige con el ratón, el dedo o las flechas; Escape o «Volver» cierran sin cambiar nada.
 */
export function WeekendFormatDialog({ round, circuitName, value, sprintAvailable, sprintReason, onEnter, onClose }: {
  round: number;
  circuitName: string;
  value: WeekendFormat;
  sprintAvailable: boolean;
  /** Por qué no hay sprint esta ronda. */
  sprintReason?: string;
  onEnter: (format: WeekendFormat) => void;
  onClose: () => void;
}) {
  const [choice, setChoice] = useState<WeekendFormat>(value === 'sprint' && !sprintAvailable ? 'clasificacion' : value);
  const dialog = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  const enabled = FORMAT_CHOICES.filter(option => option.id !== 'sprint' || sprintAvailable).map(option => option.id);

  useEffect(() => { close.current = onClose; });
  useBackStep(true, onClose);
  // Al abrir, el foco va a la opción marcada; al cerrar, vuelve a donde estaba.
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    dialog.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
    const onKey = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') close.current(); };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); before?.focus?.(); };
  }, []);

  const onArrows = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = enabled[(enabled.indexOf(choice) + step + enabled.length) % enabled.length];
    setChoice(next);
    dialog.current?.querySelector<HTMLButtonElement>(`[data-format="${next}"]`)?.focus();
  };

  return (
    <div className={s.veil} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className={s.dialog} role="dialog" aria-modal="true" aria-labelledby="formato-titulo" tabIndex={-1} ref={dialog}>
        <span className={s.kicker}>Ronda {round} · {circuitName}</span>
        <h2 id="formato-titulo" className={s.dialogTitle}>¿Cómo corres este <em>fin de semana</em>?</h2>
        <div className={s.formats} role="radiogroup" aria-label="Formato del fin de semana" onKeyDown={onArrows}>
          {FORMAT_CHOICES.map(option => {
            const Icon = ICON[option.id];
            const off = option.id === 'sprint' && !sprintAvailable;
            const on = option.id === choice;
            return (
              <button key={option.id} type="button" role="radio" aria-checked={on} data-format={option.id} disabled={off} tabIndex={on ? 0 : -1}
                className={s.format} onClick={() => setChoice(option.id)}>
                <Icon size={26} aria-hidden="true" />
                <b>{option.label}</b>
                <span>{option.summary}</span>
                <ul>{option.schedule.map(line => <li key={line}>{line}</li>)}</ul>
                {off && sprintReason && <em>{sprintReason}</em>}
              </button>
            );
          })}
        </div>
        <div className={s.dialogFoot}>
          <span className={s.dim}>Puedes cambiarlo hasta correr la primera sesión.</span>
          <button type="button" className={s.ghost} onClick={onClose}>Volver</button>
          <button type="button" className={s.primary} onClick={() => onEnter(choice)}><ArrowRight size={18} aria-hidden="true" />Entrar al fin de semana</button>
        </div>
      </div>
    </div>
  );
}

export default WeekendFormatDialog;
