import type { RaceFlagState } from '../types/f1';

/** Bandera de la barra de carrera: su texto y su color (clase de `App.module.css`). */
const FLAGS: Record<RaceFlagState, { label: string; className: string }> = {
  'green': { label: 'VERDE', className: 'flagGreen' },
  'yellow': { label: 'AMARILLA', className: 'flagYellow' },
  'double-yellow': { label: 'DOBLE AMARILLA', className: 'flagYellow' },
  'vsc': { label: 'VSC', className: 'flagVsc' },
  'sc': { label: 'SAFETY CAR', className: 'flagSc' },
  'red': { label: 'BANDERA ROJA', className: 'flagRed' },
};

/**
 * Lo que dice la barra: una bandera de verdad, siempre; sin ninguna, «Verde» solo con la carrera en marcha. Antes de la
 * salida el motor también la tiene en verde, y en pantalla parecía que ya se corría con los semáforos en rojo.
 */
export function raceChip(flag: RaceFlagState, light: string): { label: string; className: string } {
  if (flag !== 'green' || light === 'racing' || light === 'lights-out') return FLAGS[flag];
  const label = light === 'finished' ? 'FINAL' : light === 'formation-lap' ? 'FORMACIÓN' : light.startsWith('lights-') ? 'SEMÁFORO' : 'PARRILLA';
  return { label, className: 'flagWait' };
}
