import { useState } from 'react';
import type { CSSProperties } from 'react';
import { CircleDot, Target } from '../icons';
import { GP_OBJECTIVE } from '../simulation/Board';
import type { GpObjective } from '../simulation/Board';
import { COMPOUND_LABEL } from '../simulation/TireInventory';
import type { TyreGroup } from '../simulation/Weekend';
import { compoundStyle } from '../utils/compounds';
import { CompoundBadge } from './CompoundBadge';
import s from './GpWeekend.module.css';

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const signed = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`);
const SLICKS = new Set(['soft', 'medium', 'hard']);

/**
 * [GP1] Objetivo que la junta fija para el Gran Premio, con lo que mueve la confianza: en el calendario, lo que se gana
 * (`gain`); en el fin de semana, lo que se gana y lo que se pierde.
 */
export function BoardObjectiveCard({ objective, gain = false }: { objective: GpObjective; gain?: boolean }) {
  return (
    <div className={s.objective} data-objective={objective.kind}>
      <Target size={22} aria-hidden="true" />
      <div><b>Objetivo de la junta</b><span>{objective.text}</span></div>
      <span className={s.reward} title={`Cumplido, la confianza de la junta sube ${GP_OBJECTIVE.MET}; fallado, baja ${Math.abs(GP_OBJECTIVE.MISSED)}`}>
        {gain ? `${signed(GP_OBJECTIVE.MET)} confianza` : `${signed(GP_OBJECTIVE.MET)} / ${signed(GP_OBJECTIVE.MISSED)}`}
      </span>
    </div>
  );
}

/**
 * [GP1] Juegos de neumáticos del fin de semana de cada piloto: de cada compuesto de seco, los nuevos y los usados, con la
 * sesión que gastó cada uno; los de lluvia, en una línea.
 */
export function TyreSetsPanel({ drivers }: { drivers: { id: string; code: string; tyres: TyreGroup[] }[] }) {
  const [shown, setShown] = useState(drivers[0]?.id);
  const driver = drivers.find(candidate => candidate.id === shown) ?? drivers[0];
  if (!driver) return null;
  const wet = driver.tyres.filter(group => !SLICKS.has(group.compound));
  const wetText = wet.map(group => `${count(group.total, group.compound === 'intermediate' ? 'intermedio' : 'de lluvia extrema', group.compound === 'intermediate' ? 'intermedios' : 'de lluvia extrema')}${group.used.length ? ` (${count(group.used.length, 'usado', 'usados')})` : ''}`);
  return (
    <section className={s.panel} aria-label="Juegos de neumáticos">
      <div className={s.panelHead}>
        <p className={s.h2}><CircleDot size={16} aria-hidden="true" />Juegos de neumáticos</p>
        {drivers.length > 1 && (
          <div className={s.pick} role="group" aria-label="Juegos de qué piloto">
            {drivers.map(candidate => (
              <button key={candidate.id} type="button" aria-pressed={candidate.id === driver.id} onClick={() => setShown(candidate.id)}>{candidate.code}</button>
            ))}
          </div>
        )}
      </div>
      <div className={s.sets}>
        {driver.tyres.filter(group => SLICKS.has(group.compound)).map(group => {
          const style = compoundStyle(group.compound);
          return (
            <div key={group.compound} className={s.set} style={{ '--k': style.color } as CSSProperties}>
              <CompoundBadge compound={group.compound} size={30} />
              <div>
                <b>{COMPOUND_LABEL[group.compound]}</b>
                <small>{count(group.total - group.used.length, 'nuevo', 'nuevos')} · {count(group.used.length, 'usado', 'usados')}</small>
                <div className={s.pips}>
                  {Array.from({ length: group.total }, (_, i) => {
                    const use = group.used[i];
                    return use
                      ? <i key={i} className={s.used} role="img" aria-label={`Usado en ${use.label}`} title={`Usado en ${use.label}`}>{use.code}</i>
                      : <i key={i} role="img" aria-label="Nuevo" title="Nuevo" />;
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {wet.length > 0 && <p className={s.wet}>Lluvia: {wetText.join(' y ')}.</p>}
      <span className={s.dim}>Cada sesión gasta los suyos; los usados quedan para el resto del fin de semana.</span>
    </section>
  );
}

/** [GP1] Columna del fin de semana: el objetivo de la junta y los juegos de neumáticos. Se carga aparte. */
export function WeekendSide({ objective, drivers }: { objective: GpObjective | null; drivers: { id: string; code: string; tyres: TyreGroup[] }[] }) {
  return (
    <aside className={s.side}>
      {objective && <BoardObjectiveCard objective={objective} />}
      <TyreSetsPanel drivers={drivers} />
    </aside>
  );
}

export default WeekendSide;
