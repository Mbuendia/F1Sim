/** [Móvil P2, 27/12/2026] Tu nombre como jefe de equipo: se pide al crear la carrera y sale en la gestión, el muro y el informe. */
export const PRINCIPAL_MAX = 24;

/** Qué falla en el nombre escrito, o null si vale. */
export function nameProblem(name: string): string | null {
  return name.trim() ? null : 'Escribe tu nombre para empezar';
}

/** El nombre guardado con la partida, limpio; undefined si no hay (las partidas de antes no lo tienen). */
export function cleanPrincipal(value: unknown): string | undefined {
  const name = typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, PRINCIPAL_MAX) : '';
  return name || undefined;
}

/** Nombre de la partida: el tuyo y tu equipo. Si ya hay una guardada que se llama igual, lleva un número: no se pisa. */
export function saveNameFor(principal: string, team: string, taken: string[]): string {
  const base = `${cleanPrincipal(principal) ?? 'Mi carrera'} · ${team}`, used = new Set(taken.map(name => name.trim().toLowerCase()));
  let name = base;
  for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} ${n}`;
  return name;
}
