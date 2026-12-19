import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { formatMoney } from '../simulation/Finance';
import s from './MoneyCounter.module.css';

const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
/** En el navegador, antes de pintar (para no enseñar un instante la cifra final y luego la de partida). */
const useBeforePaint = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const DURATION = 1200;

/**
 * [PW6, 11/12/2026] Un saldo que cuenta hasta su cifra, en miles: al abrir, desde `from` (si lo hay); después, desde la
 * cifra que enseñaba cada vez que cambia. `note` es lo que lo movió («−3,0 M · obra»), en verde si empieza por «+». Con
 * «reducir movimiento», la cifra final directa. Los lectores de pantalla oyen solo la final.
 */
export function MoneyCounter({ value, from, note, className }: { value: number; from?: number; note?: string; className?: string }) {
  const [shown, setShown] = useState(value);
  const shownRef = useRef(value), started = useRef(false);
  shownRef.current = shown;
  useBeforePaint(() => {
    const start = started.current ? shownRef.current : from ?? value;
    started.current = true;
    if (start === value || prefersReducedMotion()) { setShown(value); return; }
    setShown(start);
    const t0 = performance.now();
    let frame = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / DURATION), eased = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(start + (value - start) * eased));
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    // Con la pestaña oculta el navegador para los fotogramas: la cifra final llega igual.
    const done = window.setTimeout(() => setShown(value), DURATION + 150);
    return () => { cancelAnimationFrame(frame); window.clearTimeout(done); };
  }, [value]);
  return (
    <span className={`${s.counter} ${className ?? ''}`}>
      <span className={s.value} data-saldo aria-hidden="true">{formatMoney(shown)}</span>
      <span className={s.sr}>{formatMoney(value)}</span>
      {note && <span key={`${note}:${value}`} className={`${s.note} ${note.startsWith('+') ? s.up : s.down}`} data-gasto>{note}</span>}
    </span>
  );
}
