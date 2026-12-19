/**
 * [GP5] El paquete de la previa (personas y cosas de la parrilla, unos 4 MB que no van en la instalación): se pide al
 * abrir el plan de carrera, para que al dar a «A la parrilla» ya esté guardado (lo guarda el service worker como los
 * demás archivos «lazy»). Sin three.js, para que no pese en el paquete principal.
 */
import { PRE_RACE_PEOPLE } from './preRaceLayout';

export const PRE_RACE_FILES = [...PRE_RACE_PEOPLE, 'parrilla'].map(name => `previa/${name}.glb`);

let asked = false;

export function prefetchPreRacePack(base: string): void {
  if (asked || typeof fetch === 'undefined') return;
  asked = true;
  const root = base.endsWith('/') ? base : `${base}/`;
  for (const file of PRE_RACE_FILES) fetch(`${root}${file}`).catch(() => { asked = false; });
}
