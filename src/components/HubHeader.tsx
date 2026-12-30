import type { ReactNode } from 'react';
import { Building2, CarFront, Flag, Home, Users } from '../icons';
import { HUB_SECTIONS, SECTION_PURPOSE } from '../simulation/Hub';
import type { HubSection } from '../simulation/Hub';
import { SEASON_RACES } from '../simulation/Season';
import m from './Management.module.css';

const ICONS: Record<HubSection, typeof Home> = { inicio: Home, coche: CarFront, equipo: Users, sede: Building2, finde: Flag };

/** Las cifras de la cabecera en cada sección: en «Sede y dinero» el saldo ya sale en la propia pantalla, así que aquí no se repite. */
export function kpisFor(section: HubSection, kpis: { label: string; value: string }[]): { label: string; value: string }[] {
  return section === 'sede' ? kpis.filter(kpi => kpi.label !== 'saldo' && kpi.label !== 'deuda') : kpis;
}

/**
 * [T4.3] Cabecera del centro de gestión: equipo, temporada y ronda, cifras de estado, lo que vaya a la derecha (el
 * menú «Partida») y las pestañas en su orden, con «Correr» la última y en rojo. `badges` es el número de pendientes
 * de cada pestaña. [UX9] Pestañas Inicio, Coche, Equipo, Sede y dinero y Fin de semana (la última, en rojo), y debajo,
 * qué se decide en la que está abierta.
 */
export function HubHeader({ teamName, seasonNumber, seasonYear, round, totalRounds = SEASON_RACES, kpis, section, onSection, badges = {}, principal, children }: {
  teamName: string;
  seasonNumber: number;
  /** [TL1] Año de la temporada (si se da, se muestra en lugar del número) y rondas que tiene. */
  seasonYear?: number;
  totalRounds?: number;
  /** Ronda que toca, o null con la temporada completa. */
  round: number | null;
  kpis: { label: string; value: string }[];
  section: HubSection;
  onSection: (section: HubSection) => void;
  badges?: Partial<Record<HubSection, number>>;
  /** [Móvil P2] Tu nombre como jefe de equipo (las partidas de antes no lo tienen). */
  principal?: string;
  children?: ReactNode;
}) {
  return (
    <header className={m.hubHeader}>
      <div className={m.hubBar}>
        <span className={m.hubTeam}>{teamName}</span>
        {principal && <span className={m.chip} data-principal>Jefe de equipo: {principal}</span>}
        <span className={m.chip}>Temporada {seasonYear ?? seasonNumber}{round ? ` · ronda ${round} de ${totalRounds}` : ' · completa'}</span>
        <span className={m.hubSpacer} />
        {kpis.map(kpi => <span key={kpi.label} className={m.kpi}><b>{kpi.value}</b><span>{kpi.label}</span></span>)}
        {children}
      </div>
      <nav className={m.hubTabs} role="tablist" aria-label="Secciones del centro de gestión">
        {HUB_SECTIONS.map(([id, label]) => {
          const Icon = ICONS[id];
          return (
            <button key={id} type="button" role="tab" className={id === 'finde' ? m.hubTabRace : undefined} aria-selected={section === id} onClick={() => onSection(id)}>
              <Icon size={16} aria-hidden="true" />{label}{badges[id] ? <span className={m.badge} title={`${badges[id]} pendiente${badges[id] === 1 ? '' : 's'}`}>{badges[id]}</span> : null}
            </button>
          );
        })}
      </nav>
      <p className={m.hubPurpose} data-section-purpose>{SECTION_PURPOSE[section]}</p>
    </header>
  );
}
