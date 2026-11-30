import type { CSSProperties } from 'react';
import s from './OwnTag.module.css';

/**
 * [MD23, 30/11/2026] De quién es el piloto que estás viendo: «Tu piloto» con una franja del color de tu equipo, o
 * «Rival» en gris. Lleva siempre el texto (no depende solo del color). `compact`: «Tuyo», para la torre y el muro.
 */
export function OwnTag({ own, code, color, compact = false }: { own: boolean; code?: string; color?: string; compact?: boolean }) {
  const label = own ? (compact ? 'Tuyo' : 'Tu piloto') : 'Rival';
  return (
    <span className={`${s.tag} ${compact ? s.compact : ''}`} data-ownership={own ? 'tuyo' : 'rival'} style={{ '--c': color ?? 'var(--line-strong)' } as CSSProperties}>
      {label}{code ? <b>{code}</b> : null}
    </span>
  );
}
