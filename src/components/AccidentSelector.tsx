/** [DC5] El ajuste «Accidentes»: tres opciones a la vista, cada una con su color, su icono y lo que pasa con ella. Se maneja como un grupo de radio. */
import type { ComponentType, CSSProperties } from 'react';
import { AlertTriangle, Flag, Flame } from '../icons';
import type { AccidentLevel } from '../simulation/Accidents';
import s from './AccidentSelector.module.css';

const OPTIONS: { value: AccidentLevel; label: string; color: string; Icon: ComponentType<{ size?: number; 'aria-hidden'?: boolean | 'true' }>; text: string }[] = [
  { value: 'realistas', label: 'Realistas', color: 'var(--info)', Icon: Flag, text: 'Los de verdad en cada circuito. En una carrera corta, casi ninguno.' },
  { value: 'mas', label: 'Más', color: 'var(--aviso)', Icon: AlertTriangle, text: '1 accidente y 2 sustos por carrera, de media.' },
  { value: 'muchos', label: 'Muchos', color: 'var(--accion)', Icon: Flame, text: '2 accidentes y 4 sustos por carrera, de media.' },
];

export function AccidentSelector({ value, onChange }: { value: AccidentLevel; onChange: (level: AccidentLevel) => void }) {
  return (
    <fieldset className={s.box} data-setting="accidentes">
      <legend>Accidentes</legend>
      <div className={s.three}>
        {OPTIONS.map(o => (
          <label key={o.value} className={s.option} data-active={o.value === value || undefined} style={{ '--c': o.color } as CSSProperties}>
            <input type="radio" name="ajustes-nivel-accidentes" value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} aria-describedby={`accidentes-${o.value}`} />
            <o.Icon size={22} aria-hidden="true" /><b>{o.label}</b><span id={`accidentes-${o.value}`}>{o.text}</span>
          </label>
        ))}
      </div>
      <p>Vale desde la siguiente carrera, tenga 5 vueltas o todas. En una sala manda el del anfitrión. Un susto es un trompo o una salida de pista de los que el coche sigue.</p>
    </fieldset>
  );
}
