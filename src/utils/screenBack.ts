/** [Móvil P2, 27/12/2026] A dónde lleva «atrás» del navegador desde cada pantalla. */
export interface ScreenPlace {
  view: string;
  /** Pestaña de la gestión. */
  section?: string;
  /** Paso de la carrera libre. */
  free?: 'equipo' | 'circuito' | 'resumen';
  /** La carrera ya ha terminado: salir no pierde nada. */
  finished?: boolean;
  /** La crónica de la partida en curso (se abre desde la gestión, no desde el menú). */
  live?: boolean;
}

/**
 * La pantalla (`menu`, `landing`, `home`), la pestaña (`inicio`), el paso de la carrera libre (`equipo`, `circuito`) o
 * `preguntar` (en carrera, el aviso de salir). null: no hay nada antes y se sale del juego.
 */
export function backTarget({ view, section, free, finished, live }: ScreenPlace): string | null {
  if (view === 'landing') return null;
  if (view === 'menu') return 'landing';
  if (view === 'race') return finished ? 'home' : 'preguntar';
  if (view === 'home') {
    if (free) return free === 'resumen' ? 'circuito' : free === 'circuito' ? 'equipo' : 'menu';
    return section && section !== 'inicio' ? 'inicio' : 'menu';
  }
  // Las que se abren desde la gestión vuelven a ella.
  if (view === 'report' || view === 'vitrina' || (view === 'cronica' && live)) return 'home';
  return 'menu';
}
