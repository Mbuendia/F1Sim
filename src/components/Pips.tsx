import { FACILITIES } from '../simulation/Facilities';
import m from './Management.module.css';

/**
 * Nivel de 1 a 5 como cinco marcas; `building` marca el nivel que está en obra. [PW6] Vive aparte del panel de la fábrica
 * para que ese panel se baje solo al abrir la sede (la carrera nueva, el personal y los boxes también usan las marcas).
 */
export function Pips({ level, building = false }: { level: number; building?: boolean }) {
  return (
    <span className={m.pips} role="img" aria-label={`Nivel ${level} de ${FACILITIES.MAX_LEVEL}`}>
      {Array.from({ length: FACILITIES.MAX_LEVEL }, (_, i) => <i key={i} className={i < level ? m.pipOn : building && i === level ? m.pipWork : undefined} />)}
    </span>
  );
}
