import type { CSSProperties } from 'react';
import s from './OwnTag.module.css';

/**
 * [MD23, 30/11/2026] De quién es el piloto que estás viendo: «Tu piloto» con una franja del color de tu equipo, o
 * «Rival» en gris. Lleva siempre el texto (no depende solo del color).
 * [DC2, 01/01/2027] `compact`, para la torre y el muro: un casco del color de tu equipo, sin palabras (lo dice al lector de pantalla).
 */
export function OwnTag({ own, code, color, compact = false }: { own: boolean; code?: string; color?: string; compact?: boolean }) {
  const label = own ? 'Tu piloto' : 'Rival', tint = { '--c': color ?? 'var(--line-strong)' } as CSSProperties;
  if (own && compact) return (
    <span className={s.helmet} data-ownership="tuyo" title={label} style={tint}>
      <svg viewBox="0 0 24 24" role="img" aria-label={label}>
        <path className={s.shell} d="M2.6 13.6C2.6 7.6 7 3.6 12.7 3.6c4.7 0 7.9 2.7 8.7 6.9h-8.3a2.3 2.3 0 0 0-2.3 2.3v1.3c0 1 .7 1.9 1.7 2.2l8.3 2.1c-.3 1.3-1.2 2-2.5 2H7c-2.9 0-4.4-2.6-4.4-6.8Z" />
        <path className={s.visor} d="M13.3 12h8.3c.2 1.5.1 3-.2 4.5l-8.2-2.1a.8.8 0 0 1-.6-.8v-.9c0-.4.3-.7.7-.7Z" />
      </svg>
    </span>
  );
  return (
    <span className={s.tag} data-ownership={own ? 'tuyo' : 'rival'} style={tint}>
      {label}{code ? <b>{code}</b> : null}
    </span>
  );
}
