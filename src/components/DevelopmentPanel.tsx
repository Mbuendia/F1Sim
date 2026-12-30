import React from 'react';
import s from './CarWorkshop.module.css';
import { Eye } from '../icons';
import { ATR_PERCENT, MAX_ACTIVE, PROJECTS, activeProjects, legacyOf, projectEffects, projectTimeline, researchRaces, statusAt } from '../simulation/Development';
import type { DevelopmentProgram, ProjectEffect } from '../simulation/Development';
import { SEASON_RACES, raceNumberAt } from '../simulation/Season';
import { formatMoney } from '../simulation/Finance';
import { UNRANKED_POSITION, standingText } from '../utils/standing';
import { PART_FOR_PROJECT, PART_LABEL } from '../scene3d/partVisuals';

interface DevelopmentPanelProps {
  program: DevelopmentProgram;
  teamId: string;
  drivers: { id: string; code: string }[];
  /** Carreras disputadas (índice de la próxima carrera). */
  raceIndex: number;
  /** Puesto en constructores, o null si aún no se ha corrido ninguna carrera. */
  constructorsPosition: number | null;
  /** Rondas de la temporada en curso (22 en 2023) y las que se corren, en orden (sin las saltadas). */
  totalRounds?: number;
  raceRounds?: readonly number[];
  onStart?: (key: string) => void;
  onInstall?: (projectId: string, driverId: string) => void;
  /** [T4.2] Coste de cada proyecto y cuánto le falta al equipo para pagarlo (0 si le llega). Sin esto, el panel de R18. */
  costs?: { costOf: (key: string) => number; shortfallOf: (key: string) => number;
    /** [T4.4] Con las instalaciones del equipo: carreras hasta tener listo el proyecto y proyectos a la vez. */
    leadTimeOf?: (key: string) => number; maxActive?: number };
  /** [PW8] «Ver en el coche»: resalta la pieza del proyecto en el coche 3D. */
  onShow?: (key: string) => void;
  /** [PW8] Proyecto que se enseña ahora en el coche. */
  focused?: string;
}

const STATUS_LABEL = { investigacion: 'En investigación', produccion: 'En fabricación', listo: 'Lista para montar', instalado: 'Montada' } as const;

const number = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 1 });
/** Zona del coche que toca el proyecto (sus piezas). */
const areaOf = (key: string) => (PART_FOR_PROJECT[key] ?? []).map(part => PART_LABEL[part]).join(' y ') || 'Coche';

/** [PW8] Antes → después de cada campo que cambia, con tu coche de hoy = 100: en verde lo que ganas y en rojo lo que pierdes. */
function Effects({ effects }: { effects: ProjectEffect[] }) {
  return (
    <dl className={s.effects}>
      {effects.map(e => (
        <div key={e.field} data-effect={e.field} className={e.gain ? s.better : s.worse}>
          <dt>{e.label}</dt>
          <dd>{`100 → ${number(e.after)}`}</dd>
        </div>
      ))}
    </dl>
  );
}

/** [R18, PW8] Desarrollo del equipo del jugador: proyectos en marcha y catálogo, en tarjetas. */
export const DevelopmentPanel: React.FC<DevelopmentPanelProps> = ({ program, teamId, drivers, raceIndex, constructorsPosition, totalRounds = SEASON_RACES, raceRounds, onStart, onInstall, costs, onShow, focused }) => {
  const active = activeProjects(program, teamId);
  const standing = constructorsPosition ?? UNRANKED_POSITION;
  const atr = ATR_PERCENT[Math.min(10, Math.max(1, standing))] ?? 100;
  const maxActive = costs?.maxActive ?? MAX_ACTIVE;
  const legacy = legacyOf(program, teamId);
  return (
    <section className={s.dev} aria-label="Desarrollo del coche">
      <p className={s.devHead}>
        <span>Carrera {raceNumberAt(raceIndex, totalRounds, raceRounds)} de {totalRounds} · túnel de viento {atr} % · constructores: {standingText(constructorsPosition)}</span>
        <b>Proyectos · {active.length} de {maxActive} a la vez</b>
      </p>
      {active.length === 0 && <p className={s.empty}>Sin proyectos en marcha: empieza uno del catálogo.</p>}
      {active.map(project => {
        const status = statusAt(project, raceIndex);
        const timeline = projectTimeline(project, raceIndex);
        const research = timeline.filter(t => t.phase === 'investigacion'), factory = timeline.filter(t => t.phase === 'fabricacion');
        return (
          <article key={project.id} className={`${s.project} ${focused === project.key ? s.on : ''}`} data-project={project.key}>
            <span className={s.area}>{areaOf(project.key)}</span>
            <h3 className={s.projectTitle}>{PROJECTS[project.key]?.label ?? project.key}</h3>
            <div className={s.cells} aria-label={`${STATUS_LABEL[status]}: ${timeline.filter(t => t.done).length} de ${timeline.length} carreras`}>
              {timeline.map(t => (
                <i key={t.race} data-cell data-phase={t.phase} data-today={t.today || undefined}
                  className={`${t.phase === 'investigacion' ? s.cellResearch : s.cellFactory} ${t.done ? s.cellDone : ''} ${t.today ? s.cellToday : ''}`} />
              ))}
            </div>
            <p className={s.legend}>
              <span className={s.legendResearch}>Investigación {research.filter(t => t.done).length} de {research.length}</span>
              <span className={s.legendFactory}>Fabricación {factory.filter(t => t.done).length} de {factory.length}</span>
              {project.delay ? <span title="La fábrica fabrica un paquete cada vez: este espera a que termine el anterior">Con retraso de {project.delay} {project.delay === 1 ? 'carrera' : 'carreras'}</span> : null}
            </p>
            <Effects effects={projectEffects(project.key)} />
            <p className={s.when}>{status === 'listo' ? 'Lista para montar: elige en qué coche va primero' : `${STATUS_LABEL[status]} · lista en la carrera ${raceNumberAt(project.readyRace, totalRounds, raceRounds)}`}</p>
            <div className={s.acts}>
              {status === 'listo' && drivers.map(d => (
                <button key={d.id} type="button" className={s.primary} onClick={() => onInstall?.(project.id, d.id)}>Montar en {d.code}</button>
              ))}
              {onShow && <button type="button" className={s.ghostButton} onClick={() => onShow?.(project.key)} aria-pressed={focused === project.key}><Eye size={16} aria-hidden="true" />Ver en el coche</button>}
            </div>
          </article>
        );
      })}
      <h3 className={s.subhead}>Catálogo · máximo {maxActive} proyectos a la vez</h3>
      <div className={s.catalog}>
        {Object.entries(PROJECTS).map(([key, spec]) => {
          const missing = costs?.shortfallOf(key) ?? 0;
          const running = active.some(p => p.key === key);
          const blocked = active.length >= maxActive || running || missing > 0;
          const lead = costs?.leadTimeOf ? costs.leadTimeOf(key) : researchRaces(key, standing) + spec.productionRaces;
          return (
            <article key={key} className={`${s.project} ${s.offer} ${focused === key ? s.on : ''}`} data-catalog={key}>
              <span className={s.area}>{running ? 'En marcha' : 'Sin empezar'} · {areaOf(key)}</span>
              <h3 className={s.projectTitle}>{spec.label}</h3>
              <p className={s.desc}>{spec.description}</p>
              <Effects effects={projectEffects(key)} />
              <dl className={s.terms}>
                <div><dt>Plazo</dt><dd>{lead} carreras</dd></div>
                {costs && <div><dt>Coste</dt><dd>{formatMoney(costs.costOf(key))}{missing > 0 && <> · <strong>Faltan {formatMoney(missing)}</strong></>}</dd></div>}
              </dl>
              <div className={s.acts}>
                <button type="button" className={s.primary} disabled={blocked} onClick={() => onStart?.(key)}>Empezar</button>
                <button type="button" className={s.ghostButton} onClick={() => onShow?.(key)} aria-pressed={focused === key}><Eye size={16} aria-hidden="true" />Ver en el coche</button>
              </div>
            </article>
          );
        })}
      </div>
      {/* [T4.11] Lo que el coche de esta temporada conserva del anterior. */}
      {legacy.length > 0 && (
        <p className={s.note}>Heredado del coche anterior: {legacy.map(item => `${PROJECTS[item.key]?.label ?? item.key} (${Math.round(item.share * 100)} % de su efecto)`).join(' · ')}</p>
      )}
    </section>
  );
};
