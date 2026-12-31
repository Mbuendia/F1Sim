import { useCallback, useEffect, useState } from 'react';

/** [Móvil P2, 27/12/2026] Por qué lados sigue una fila que se desplaza (unos píxeles de margen: medio píxel no cuenta). */
export function scrollHint({ left, view, total }: { left: number; view: number; total: number }): { left: boolean; right: boolean } {
  const SLACK = 4;
  return { left: left > SLACK, right: total - view - left > SLACK };
}

/**
 * Pone `data-more-left` y `data-more-right` en la fila según quede contenido por cada lado; el CSS pinta el aviso.
 * Se recalcula al desplazar y al cambiar de tamaño la fila o su contenido.
 */
export function useScrollHint(): (row: HTMLElement | null) => void {
  const [row, setRow] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!row) return;
    const paint = () => {
      const more = scrollHint({ left: row.scrollLeft, view: row.clientWidth, total: row.scrollWidth });
      row.toggleAttribute('data-more-left', more.left); row.toggleAttribute('data-more-right', more.right);
    };
    paint();
    row.addEventListener('scroll', paint, { passive: true });
    const watcher = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(paint);
    watcher?.observe(row);
    for (const child of Array.from(row.children)) watcher?.observe(child);
    return () => { row.removeEventListener('scroll', paint); watcher?.disconnect(); };
  }, [row]);
  return useCallback((next: HTMLElement | null) => setRow(next), []);
}
