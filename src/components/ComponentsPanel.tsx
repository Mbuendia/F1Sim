import React, { useState } from 'react';
import s from './CarWorkshop.module.css';
import { AlertTriangle } from '../icons';
import type { Driver } from '../types/f1';
import { ALLOCATION, COMPONENT_LABEL, COMPONENT_TYPES, NOMINAL_RACES, dossierOf, fittedUnit, penaltyForNext, unitsUsed, wearFactor } from '../simulation/ComponentPool';
import type { ComponentState, ComponentType } from '../simulation/ComponentPool';
import { formatMoney } from '../simulation/Finance';

interface ComponentsPanelProps {
  state: ComponentState;
  drivers: Driver[];
  onFitNew?: (driverId: string, type: ComponentType) => void;
  onUndo?: (driverId: string, type: ComponentType) => void;
  /** [T4.2] Coste de montar ahora otra unidad nueva. Sin esto, el panel de R19. */
  costOf?: (driverId: string, type: ComponentType) => number;
  /** [T4.22] Volver a montar una unidad usada del pool. */
  onRefit?: (driverId: string, serial: string) => void;
  /** [PW8] Tocar un componente lo enseña en el coche 3D. */
  onShow?: (type: ComponentType) => void;
  /** [PW8] Componente que se enseña ahora en el coche. */
  focused?: string;
}

/** [PW8] Color del desgaste: verde hasta el 60 % de su vida, amarillo hasta el final y rojo pasada (riesgo de avería). */
const wearTone = (pct: number, risky: boolean) => (risky ? s.wearRisk : pct > 60 ? s.wearWarn : s.wearOk);

/**
 * [R19, PW8] Unidad de potencia del piloto elegido: una tarjeta por componente con su desgaste (carreras frente a su vida),
 * el cupo en casillas, lo que cuesta uno nuevo (sanción incluida) y montarlo; debajo, el dossier de todas sus unidades.
 */
export const ComponentsPanel: React.FC<ComponentsPanelProps> = ({ state, drivers, onFitNew, onUndo, costOf, onRefit, onShow, focused }) => {
  const [chosen, setChosen] = useState(drivers[0]?.id);
  const driver = drivers.find(d => d.id === chosen) ?? drivers[0];
  if (!driver) return null;
  return (
    <section className={s.pu} aria-label="Componentes de la unidad de potencia">
      <div className={s.puHead}>
        <h3 className={s.subhead}>Unidad de potencia</h3>
        {drivers.length > 1 ? (
          <div className={s.seg} role="group" aria-label="Piloto">
            {drivers.map(d => <button key={d.id} type="button" aria-pressed={d.id === driver.id} onClick={() => setChosen(d.id)}>{d.firstName} {d.lastName}</button>)}
          </div>
        ) : <b className={s.puDriver}>{driver.firstName} {driver.lastName}</b>}
        {onShow && <span className={s.hint}>Toca uno para verlo en el coche</span>}
      </div>
      <div className={s.comps}>
        {COMPONENT_TYPES.map(type => {
          const unit = fittedUnit(state, driver.id, type);
          const penalty = penaltyForNext(state, driver.id, type);
          const used = unitsUsed(state, driver.id, type);
          const unused = unit !== undefined && unit.firstUsedRace === null && unit.ordinal > 1;
          const risky = unit !== undefined && wearFactor(unit) > 1;
          const wear = unit ? Math.round((unit.races / NOMINAL_RACES[type]) * 100) : 0;
          return (
            <article key={type} className={`${s.comp} ${risky ? s.compRisk : ''} ${focused === type ? s.on : ''}`} data-component={type} data-risk={risky || undefined}>
              {onShow
                ? <button type="button" className={s.compName} aria-pressed={focused === type} onClick={() => onShow(type)} title="Verlo en el coche">{COMPONENT_LABEL[type]}</button>
                : <b className={s.compName}>{COMPONENT_LABEL[type]}</b>}
              <div className={`${s.wear} ${wearTone(wear, risky)}`} data-wear={wear}>
                <i style={{ '--p': `${Math.min(100, wear)}%` } as React.CSSProperties} />
                <span>{wear} %</span>
              </div>
              <div className={s.quota} aria-hidden="true">
                {Array.from({ length: ALLOCATION[type] }, (_, k) => <i key={k} data-slot data-used={k < used || undefined} />)}
              </div>
              <small>{used}/{ALLOCATION[type]} usadas · {unit ? `nº ${unit.ordinal}, ${unit.races}/${NOMINAL_RACES[type]} carreras` : '—'}</small>
              <small className={penalty > 0 ? s.penalty : undefined}>
                {risky && <><AlertTriangle size={14} aria-hidden="true" /> Riesgo de avería · </>}
                {penalty > 0 ? `Uno nuevo: +${penalty} puestos de sanción` : 'Uno nuevo: sin sanción'}
              </small>
              {unused
                ? <button type="button" className={s.ghostButton} onClick={() => onUndo?.(driver.id, type)}>Deshacer (sin estrenar){costOf ? ': devuelve su importe' : ''}</button>
                : (
                  <button type="button" className={s.ghostButton} onClick={() => onFitNew?.(driver.id, type)}
                    title={penalty > 0 ? `Supera el cupo: +${penalty} puestos de sanción en la próxima parrilla` : 'Dentro del cupo: sin sanción'}>
                    {/* El precio no se parte: en móvil baja entero a la segunda línea. */}
                    <span>Montar nuevo{costOf && <> · <span className={s.price}>{formatMoney(costOf(driver.id, type))}</span></>}</span>
                  </button>
                )}
            </article>
          );
        })}
      </div>
      {/* [T4.22] Dossier: todas las unidades del piloto, con sus carreras y kilómetros, y volver a montar una usada. */}
      <details className={s.dossier}>
        <summary>Dossier de la unidad de potencia de {driver.code}</summary>
        <ul>
          {dossierOf(state, driver.id).map(unit => {
            const risky = wearFactor(unit) > 1;
            return (
              <li key={unit.serial} data-unit={unit.serial} className={risky ? s.penalty : undefined}>
                <span><b>{COMPONENT_LABEL[unit.type]}</b> nº {unit.ordinal} · {unit.races}/{NOMINAL_RACES[unit.type]} carreras · {Math.round(unit.km)} km
                  {' · '}{unit.fitted ? 'montada' : unit.firstUsedRace === null ? 'sin estrenar' : 'en el pool'}{risky ? ' · riesgo de avería' : ''}</span>
                {!unit.fitted && unit.firstUsedRace !== null && onRefit && (
                  <button type="button" className={s.ghostButton} onClick={() => onRefit(driver.id, unit.serial)} title="No gasta cupo ni sanciona: esta unidad ya se estrenó">Volver a montar</button>
                )}
              </li>
            );
          })}
        </ul>
      </details>
    </section>
  );
};
