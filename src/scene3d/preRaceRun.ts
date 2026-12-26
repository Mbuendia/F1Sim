/**
 * [GP5] Lo que comparten la pantalla de la previa (el reloj, los rótulos y «Saltar») y el lienzo de la carrera (la
 * escena 3D con la parrilla viva y la cámara de televisión): un objeto que cambia en cada fotograma, sin pasar por React.
 */
import type { PreRaceCallout, PreRaceScript } from '../simulation/PreRace';
import type { Point3 } from './preRaceLayout';

export interface PreRaceRun {
  /** Segundos de la previa (los pone la pantalla de la previa). */
  t: number;
  script: PreRaceScript;
  /** Ronda: elige el comentarista. */
  round: number;
  seed: number;
  /** Con «reducir movimiento», cada plano va quieto. */
  still: boolean;
  /** Lo pone el lienzo: la escena 3D está lista y pinta la previa. */
  has3d: boolean;
  /** Lo pone el lienzo: la escena 3D todavía se está cargando y la previa la espera. */
  loading?: boolean;
  /** Lo pone el lienzo: el circuito ya está y se prepara la parrilla (enterPreRace); se la espera aparte. */
  preparing?: boolean;
  /** Lo pone el lienzo: un punto del mundo en la pantalla (en px del lienzo). */
  project: ((p: Point3) => { x: number; y: number; visible: boolean }) | null;
  /** Lo pone el lienzo: dónde apuntan los rótulos de la parrilla. */
  anchors: Partial<Record<PreRaceCallout, Point3>>;
  /** Lo pone la pantalla de la previa al acabar o saltar: el lienzo libera la parrilla viva. */
  done: boolean;
}

export function createPreRaceRun(script: PreRaceScript, round: number, seed: number, still: boolean): PreRaceRun {
  return { t: 0, script, round, seed, still, has3d: false, project: null, anchors: {}, done: false };
}
