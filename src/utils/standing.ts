/** Puesto en constructores para calcular el túnel de viento cuando aún no hay clasificación: el de en medio (túnel al 100 %). */
export const UNRANKED_POSITION = 7;

/** El puesto en constructores, dicho igual en todas las pantallas: «P7» o, sin ninguna carrera corrida, «Sin carreras». */
export function standingText(position: number | null): string {
  return position === null ? 'Sin carreras' : `P${position}`;
}
