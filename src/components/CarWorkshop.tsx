import React, { Suspense, lazy, useState } from 'react';
import s from './CarWorkshop.module.css';
import type { Driver } from '../types/f1';
import { SetupPanel } from './SetupPanel';
import { DevelopmentPanel } from './DevelopmentPanel';
import { CarPartsPanel } from './CarPartsPanel';
import { ComponentsPanel } from './ComponentsPanel';
import type { CarSetup } from '../simulation/Setup';
import { PROJECTS, activeProjects, statusAt } from '../simulation/Development';
import type { DevelopmentProgram } from '../simulation/Development';
import { COMPONENT_LABEL, COMPONENT_TYPES } from '../simulation/ComponentPool';
import type { ComponentState, ComponentType } from '../simulation/ComponentPool';
import { MAX_UPGRADE_LEVEL, UPGRADE_PROJECTS, upgradeLevels } from '../simulation/upgradeParts';
import { raceNumberAt } from '../simulation/Season';
import { resolveVisual } from '../scene3d/partVisuals';

/** El visor 3D (con three) se descarga aparte y solo con una pestaña que lo enseña abierta. */
const PartViewer = lazy(() => import('./PartViewer'));

export type CarTab = 'reglaje' | 'desarrollo' | 'piezas' | 'potencia';
const TABS: [CarTab, string][] = [['reglaje', 'Reglaje'], ['desarrollo', 'Desarrollo'], ['piezas', 'Piezas'], ['potencia', 'Unidad de potencia']];

interface CarWorkshopProps {
  teamId: string;
  /** Pilotos del jugador. */
  drivers: Driver[];
  /** Color de la pieza resaltada en el coche. */
  accent?: string;
  setup?: { setups: Record<string, Partial<CarSetup> | undefined>; onChange: (driverId: string, setup: CarSetup) => void };
  development?: {
    program: DevelopmentProgram; raceIndex: number; constructorsPosition: number | null; totalRounds?: number; raceRounds?: readonly number[];
    onStart?: (key: string) => void; onInstall?: (projectId: string, driverId: string) => void;
    costs?: React.ComponentProps<typeof DevelopmentPanel>['costs'];
  };
  components?: {
    state: ComponentState;
    onFitNew?: (driverId: string, type: ComponentType) => void; onUndo?: (driverId: string, type: ComponentType) => void;
    costOf?: (driverId: string, type: ComponentType) => number; onRefit?: (driverId: string, serial: string) => void;
  };
  /** Pestaña al abrir (por defecto, Reglaje). */
  initialTab?: CarTab;
}

const isComponent = (id: string): id is ComponentType => (COMPONENT_TYPES as readonly string[]).includes(id);

/**
 * [PW8, maqueta pw8-coche] La pestaña Coche: Reglaje · Desarrollo · Piezas · Unidad de potencia. En las tres últimas, arriba,
 * el coche 3D del menú con la pieza elegida resaltada (PartViewer); solo se monta en la pestaña abierta y se libera al
 * salir de ella, así que nunca queda un visor oculto dibujando.
 */
export const CarWorkshop: React.FC<CarWorkshopProps> = ({ teamId, drivers, accent, setup, development, components, initialTab = 'reglaje' }) => {
  const [tab, setTab] = useState<CarTab>(initialTab);
  const [chosen, setChosen] = useState<string | null>(null);
  const codes = drivers.map(d => ({ id: d.id, code: d.code }));
  const active = development ? activeProjects(development.program, teamId) : [];

  // Lo que se enseña en el coche: lo elegido o, si no, lo primero de la pestaña.
  const fallback = tab === 'desarrollo' ? (active[0]?.key ?? Object.keys(PROJECTS)[0]) : tab === 'piezas' ? UPGRADE_PROJECTS[0] : 'ICE';
  const focus = chosen && (tab === 'potencia' ? isComponent(chosen) : !isComponent(chosen)) ? chosen : fallback;
  const shown = tab === 'reglaje' ? null : resolveVisual({ kind: 'pieza', id: focus });

  let title = '', detail = '';
  if (isComponent(focus)) {
    title = `Unidad de potencia · ${COMPONENT_LABEL[focus]}`;
    detail = 'Va bajo la tapa motor';
  } else if (tab === 'piezas' && development && drivers[0]) {
    const level = (upgradeLevels(development.program, teamId, drivers[0].id, development.raceIndex) as Record<string, number>)[focus] ?? 0;
    title = PROJECTS[focus]?.label ?? focus;
    detail = `Nivel ${level} de ${MAX_UPGRADE_LEVEL} en el coche de ${drivers[0].code}`;
  } else {
    const project = active.find(p => p.key === focus);
    title = PROJECTS[focus]?.label ?? focus;
    detail = project && development
      ? (statusAt(project, development.raceIndex) === 'listo' ? 'Lista para montar' : `En marcha · lista en la carrera ${raceNumberAt(project.readyRace, development.totalRounds, development.raceRounds)}`)
      : 'Sin empezar · así quedaría la pieza';
  }

  const pick = (next: CarTab) => { setTab(next); setChosen(null); };
  return (
    <div className={s.workshop}>
      <div className={s.tabs} role="tablist" aria-label="Coche">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" role="tab" data-tab={id} aria-selected={tab === id} className={s.tab} onClick={() => pick(id)}>{label}</button>
        ))}
      </div>

      <div className={`${s.body} ${tab === 'potencia' ? s.bodyStack : tab === 'reglaje' ? '' : s.bodySide}`}>
      {shown && shown.kind === 'pieza' && (
        <div className={s.viewer} data-viewer data-parts={shown.parts.join(' ')}>
          <Suspense fallback={<div className={s.viewerCanvas} aria-busy="true" />}>
            <PartViewer key={tab} className={s.viewerCanvas} highlight={shown.parts} label={`Coche en 3D con ${shown.label.toLowerCase()} resaltado`}
              accent={accent} project={isComponent(focus) ? undefined : focus} current={tab === 'piezas'} />
          </Suspense>
          <div className={s.tag}><b>{title}</b><span>{detail}</span></div>
        </div>
      )}

      <div role="tabpanel" aria-label={TABS.find(([id]) => id === tab)?.[1]}>
        {tab === 'reglaje' && setup && <SetupPanel drivers={drivers} setups={setup.setups} onChange={setup.onChange} />}
        {tab === 'desarrollo' && development && (
          <DevelopmentPanel program={development.program} teamId={teamId} drivers={codes} raceIndex={development.raceIndex} constructorsPosition={development.constructorsPosition} totalRounds={development.totalRounds} raceRounds={development.raceRounds}
            onStart={development.onStart} onInstall={development.onInstall} costs={development.costs} onShow={setChosen} focused={focus} />
        )}
        {tab === 'piezas' && development && (
          <CarPartsPanel program={development.program} teamId={teamId} drivers={codes} raceIndex={development.raceIndex} totalRounds={development.totalRounds} raceRounds={development.raceRounds} onShow={setChosen} focused={focus} />
        )}
        {tab === 'potencia' && components && (
          <ComponentsPanel state={components.state} drivers={drivers} onFitNew={components.onFitNew} onUndo={components.onUndo} costOf={components.costOf}
            onRefit={components.onRefit} onShow={setChosen} focused={focus} />
        )}
      </div>
      </div>
    </div>
  );
};

export default CarWorkshop;
