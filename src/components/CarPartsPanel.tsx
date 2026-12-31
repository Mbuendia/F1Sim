import React from 'react';
import s from './CarWorkshop.module.css';
import { PROJECTS, legacyOf } from '../simulation/Development';
import type { DevelopmentProgram } from '../simulation/Development';
import { MAX_UPGRADE_LEVEL, UPGRADE_PROJECTS, upgradeLevels } from '../simulation/upgradeParts';
import { raceNumberAt } from '../simulation/Season';
import { PART_FOR_PROJECT, PART_LABEL } from '../scene3d/partVisuals';

interface CarPartsPanelProps {
  program: DevelopmentProgram;
  teamId: string;
  drivers: { id: string; code: string }[];
  /** Índice de la próxima carrera. */
  raceIndex: number;
  /** Rondas de la temporada en curso y las que se corren, en orden (sin las saltadas). */
  totalRounds?: number;
  raceRounds?: readonly number[];
  /** Tocar una pieza la resalta en el coche 3D. */
  onShow?: (key: string) => void;
  /** Pieza (proyecto) que se enseña ahora en el coche. */
  focused?: string;
}

const pieceName = (key: string) => (PART_FOR_PROJECT[key] ?? []).map(part => PART_LABEL[part]).join(' y ');

/**
 * [PW8] Piezas: lo que lleva cada coche. Cada pieza a la vista con su nivel (0 a 3, las veces que se ha montado su mejora
 * esta temporada, upgradeLevels), las mejoras montadas y desde qué carrera, y lo heredado del coche anterior.
 */
export const CarPartsPanel: React.FC<CarPartsPanelProps> = ({ program, teamId, drivers, raceIndex, totalRounds, raceRounds, onShow, focused }) => {
  const installed = program.teams[teamId]?.installed ?? [];
  const legacy = legacyOf(program, teamId);
  const code = (id: string) => drivers.find(d => d.id === id)?.code ?? id;
  return (
    <section className={s.parts} aria-label="Piezas del coche">
      <div className={s.cars}>
        {drivers.map(driver => {
          const levels = upgradeLevels(program, teamId, driver.id, raceIndex);
          const tyres = installed.filter(i => i.key === 'neumaticos' && (i.firstDriverId === driver.id ? raceIndex >= i.fromRace : raceIndex >= i.fromRace + 1)).length;
          return (
            <article key={driver.id} className={s.carCard} data-car={driver.id}>
              <h3 className={s.subhead}>Coche de {driver.code}</h3>
              <ul className={s.pieces}>
                {UPGRADE_PROJECTS.map(key => (
                  <li key={key} data-piece={key} data-level={levels[key]} className={focused === key ? s.on : undefined}>
                    {onShow
                      ? <button type="button" className={s.pieceName} aria-pressed={focused === key} onClick={() => onShow(key)} title="Verla en el coche">{pieceName(key)}</button>
                      : <span className={s.pieceName}>{pieceName(key)}</span>}
                    <span className={s.pips} aria-label={`Nivel ${levels[key]} de ${MAX_UPGRADE_LEVEL}`}>
                      {Array.from({ length: MAX_UPGRADE_LEVEL }, (_, k) => <i key={k} className={k < levels[key] ? s.pipOn : undefined} />)}
                    </span>
                    <small>{levels[key] > 0 ? `${PROJECTS[key].label} · nivel ${levels[key]}` : 'De base'}</small>
                  </li>
                ))}
                <li data-piece="neumaticos" data-level={tyres}>
                  <span className={s.pieceName}>Neumáticos</span>
                  <small>{tyres > 0 ? `${PROJECTS.neumaticos.label} · montada ${tyres === 1 ? 'una vez' : `${tyres} veces`}` : 'Sin pieza a la vista: de base'}</small>
                </li>
              </ul>
            </article>
          );
        })}
      </div>
      <div className={s.history}>
        <h3 className={s.subhead}>Montado esta temporada</h3>
        {installed.length === 0
          ? <p className={s.empty}>Aún no has montado ninguna mejora: cuando un proyecto esté listo, elige en qué coche va primero.</p>
          : (
            <ul data-mounted>
              {installed.map((item, i) => (
                <li key={`${item.key}-${i}`}>{PROJECTS[item.key]?.label ?? item.key}: primero en {code(item.firstDriverId)} desde la carrera {raceNumberAt(item.fromRace, totalRounds, raceRounds)}; en el otro coche, desde la siguiente</li>
              ))}
            </ul>
          )}
        {legacy.length > 0 && (
          <>
            <h3 className={s.subhead}>Heredado del coche anterior</h3>
            <ul data-legacy>
              {legacy.map(item => <li key={item.key}>{PROJECTS[item.key]?.label ?? item.key} ({Math.round(item.share * 100)} % de su efecto)</li>)}
            </ul>
          </>
        )}
      </div>
    </section>
  );
};
