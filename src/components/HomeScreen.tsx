import { getRuleSet, DEFAULT_RULE_SET_ID } from '../rules/ruleSets';
import React, { useState, useEffect, useRef, useMemo, useContext, lazy, Suspense } from 'react';
import styles from './HomeScreen.module.css';
import { DRIVERS } from '../data/drivers';
// [PW7] Los pilotos con sus vitrinas, la reserva, los cascos de la parrilla y el editor del casco se bajan al abrir
// Equipo (con el dibujo del casco, fuera del paquete principal).
const DriverContractsPanel = lazy(() => import('./DriverContractsPanel'));
const ReservePanel = lazy(() => import('./ReservePanel'));
const HelmetGrid = lazy(() => import('./HelmetGrid'));
const HelmetEditor = lazy(() => import('./HelmetEditor'));
import { HelmetsContext } from './HelmetsContext';
import { helmetFor, type HelmetConfig } from '../data/helmets';
import { reserveOf, type AcademyState } from '../simulation/Academy';
import { rosterOf, type ContractsState } from '../simulation/Contracts';
import { TEAMS, STARTING_GRID_ORDER } from '../data/teams';
import { DATA_YEARS, driverSheetFor } from '../data/seasons';
import type { TeamForm } from '../data/seasons';
import { OFFICIAL_CIRCUITS, CircuitSpec } from '../data/circuits';
import { buildTrackFromSvg } from '../utils/svgTrackParser';
import { RaceResultHistory } from '../types/f1';
import { ChampionshipTable } from './ChampionshipTable';
import { SaveGamePanel } from './SaveGamePanel';
import type { CarSetup } from '../simulation/Setup';
import type { SaveGameMessage } from './SaveGamePanel';
import type { SlotSummary } from '../simulation/SaveGame';
import { WeatherScenarioSelect } from './WeatherScenarioSelect';
import { WeatherOutlook } from './WeatherOutlook';
import { PitCrewPanel } from './PitCrewPanel';
import { StaffPanel } from './StaffPanel';
import type { StaffState } from '../simulation/Staff';
// [PW5] El panel de Patrocinio se baja al abrir la sede (fuera del paquete principal).
const SponsorsPanel = lazy(() => import('./SponsorsPanel'));
// [PW6] La fábrica y el dinero de la sede, igual.
const FacilitiesPanel = lazy(() => import('./FacilitiesPanel'));
const FinancePanel = lazy(() => import('./FinancePanel'));
import { MoneyCounter } from './MoneyCounter';
import { levelOf, upgradeCost } from '../simulation/Facilities';
import { HubHeader, kpisFor } from './HubHeader';
import { BoardPanel } from './BoardPanel';
import type { BoardState } from '../simulation/Board';
import type { GpObjective } from '../simulation/Board';
import type { HubSection } from '../simulation/Hub';
import type { TeamSponsors } from '../simulation/Sponsors';
import type { CrewPlan, PitCrew } from '../simulation/PitCrew';
import type { FacilitiesState, FacilityId } from '../simulation/Facilities';
import type { FinanceState } from '../simulation/Finance';
import { balanceOf, formatMoney } from '../simulation/Finance';
import { CarShowcase } from './CarShowcase';
import { RaceFormatSelect } from './RaceFormatSelect';
// [PW8] La pestaña Coche (reglaje, desarrollo, piezas y unidad de potencia, con el coche 3D) se carga aparte.
const CarWorkshop = lazy(() => import('./CarWorkshop'));
import type { DevelopmentProgram } from '../simulation/Development';
import type { ComponentState, ComponentType } from '../simulation/ComponentPool';
import type { RaceFormatId } from './RaceFormatSelect';
import type { ChampionshipState } from '../simulation/Championship';
// [GP1] El calendario de la temporada se baja al abrir la pestaña Fin de semana (fuera del paquete principal).
const SeasonCalendar = lazy(() => import('./SeasonCalendar'));
import { SeasonHistory } from './SeasonHistory';
import { DriverAttributesCard } from './DriverAttributesCard';
import { SEASON_RACES } from '../simulation/Season';
import type { RoundView, SeasonSummary } from '../simulation/Season';
import type { DriverAttributes } from '../simulation/DriverDevelopment';
import type { Driver } from '../types/f1';
import { FlagIcon } from './FlagIcon';
import { F1WheelSvg } from './F1WheelSvg';
import { Play, MapPin, History, Sparkles, Wrench, Users, ExternalLink, Flag, CheckCircle2, Zap, RotateCw, RotateCcw, Globe, Disc, Gauge, Award, Flame, Target, Activity, TrendingUp, Compass, Layers, ShieldAlert, Trophy, Rocket, Wind, Settings, CircleDot, Medal, TrendingDown, Timer, CloudRain, AlertTriangle, CarFront, BarChart3, Shield, Ruler, RefreshCw, Siren, FlaskConical, Mountain, Building2 } from '../icons';
import { animate } from 'animejs';
import { pitLossSecFor, pitSpeedKmhFor } from '../data/pitLoss';
import { useBackStep } from '../utils/useBackButton';
import { backTarget } from '../utils/screenBack';

/** [PW6] Pestañas de la sede. */
type SedeTab = 'fabrica' | 'dinero' | 'patrocinio';
const SEDE_TABS: [SedeTab, string][] = [['fabrica', 'Fábrica'], ['dinero', 'Dinero'], ['patrocinio', 'Patrocinio']];
const SEDE_ICON: Record<SedeTab, typeof Building2> = { fabrica: Building2, dinero: TrendingUp, patrocinio: Award };


interface HomeScreenProps {
  /** [T4.19] Carrera profesional (con su menú de secciones) o carrera libre (solo piloto, circuito, formato y tiempo). */
  mode?: 'career' | 'free';
  /** [T4.19] Lo que va a la derecha de la cabecera: el menú «Partida» o la vuelta al menú de partidas. */
  headerExtra?: React.ReactNode;
  /**
   * [T4.3] Centro de gestión de la carrera profesional: cabecera con el equipo y sus cifras, pendientes por pestaña, la
   * página de Inicio (recibe cómo cambiar de pestaña) y la de Correr. Sin esto (carrera libre), el paddock de siempre.
   */
  hub?: {
    teamName: string; principal?: string; accent: string; seasonNumber: number; seasonYear?: number; totalRounds?: number; round: number | null; kpis: { label: string; value: string }[];
    badges: Partial<Record<HubSection, number>>; inicio: (go: (section: HubSection) => void) => React.ReactNode; correr: React.ReactNode;
    /** [GP1] La pestaña Fin de semana enseña el fin de semana de la ronda que toca (`correr`) en lugar del calendario. */
    weekendOpen?: boolean;
    /** [Móvil P2] Vuelve al calendario; sin él, el fin de semana no se puede cerrar (ya ha empezado). */
    closeWeekend?: () => void;
    /** [GP1] Diálogo para elegir el formato antes de entrar al fin de semana. */
    formatDialog?: React.ReactNode;
    /** [GP2] Presentación del circuito (al entrar al fin de semana o pedida desde él). */
    presentation?: React.ReactNode;
  };
  selectedDriverId: string;
  selectedCircuitId: string;
  onSelectDriver: (driverId: string) => void;
  onSelectCircuit: (circuitId: string) => void;
  onStartRace: () => void;
  raceHistory: RaceResultHistory[];
  /** [R21] Campeonato acumulado y su reinicio. */
  championship?: ChampionshipState;
  onResetChampionship?: () => void;
  /** [R44] Meteorología elegida para la carrera. */
  weatherScenarioId?: string;
  onSelectWeather?: (id: string) => void;
  /** [R18] Programa de desarrollo del equipo del jugador. */
  development?: {
    program: DevelopmentProgram; raceIndex: number; constructorsPosition: number | null; totalRounds?: number; raceRounds?: readonly number[];
    onStart: (key: string) => void; onInstall: (projectId: string, driverId: string) => void;
    /** [T4.2] Coste de cada proyecto y lo que falta para pagarlo. */
    costs?: { costOf: (key: string) => number; shortfallOf: (key: string) => number; leadTimeOf?: (key: string) => number; maxActive?: number };
  };
  /** [R19] Componentes de la unidad de potencia y montaje de unidades nuevas. */
  components?: ComponentState;
  onFitComponent?: (driverId: string, type: ComponentType) => void;
  onUndoComponent?: (driverId: string, type: ComponentType) => void;
  /** [T4.22] Volver a montar una unidad usada. */
  onRefitComponent?: (driverId: string, serial: string) => void;
  /** [T4.2] Coste de montar otra unidad nueva de un componente. */
  componentCostOf?: (driverId: string, type: ComponentType) => number;
  /** [R20] GP directo o con clasificación. */
  raceFormat?: RaceFormatId;
  onSelectFormat?: (format: RaceFormatId) => void;
  /** [R52] El circuito elegido admite el formato sprint ahora mismo. */
  sprintAvailable?: boolean;
  /** [MD11] Reglamento con el que se correrá (en la carrera profesional, el del año). */
  rulesLabel?: string;
  /** [R49] Setup de los coches del jugador. */
  setup?: { setups: Record<string, CarSetup | undefined>; onChange: (driverId: string, setup: CarSetup) => void };
  /** [R48] Partidas guardadas y sus acciones. */
  saveGames?: {
    slots: SlotSummary[]; currentName?: string; message?: SaveGameMessage | null;
    onSave: (name: string) => void; onLoad: (id: string) => void; onExport: (id: string) => void;
    onImport: (text: string) => void; onDelete: (id: string) => void;
  };
  /** [R51] Temporada: calendario, Gran Premio que toca, salto de ronda e historial de temporadas cerradas. */
  season?: { rounds: RoundView[]; seasonNumber: number; seasonYear?: number; archive: SeasonSummary[]; onSelectNext: () => void; onSkip: () => void; onSimulate?: () => void; onQuickSimulate?: () => void;
    /** [GP1] Entrar al fin de semana, el objetivo de la junta y la lluvia de la ronda que toca. */
    onEnter?: () => void; objective?: GpObjective | null; rainPercent?: number };
  /** [R51] Atributos actuales de un piloto (R45), para su ficha. */
  driverAttributes?: (driver: Driver) => DriverAttributes;
  /** [TL2] Fuerza y motor de cada equipo el año de la temporada (carrera profesional); sin ella, los de teams.ts. */
  teamForm?: TeamForm | null;
  /** [T4.1] Dinero del equipo del jugador. [PW6] Con las rondas de la temporada y lo que mueve una ronda normal (la previsión). */
  finance?: { state: FinanceState; teamId: string; totalRounds?: number; fixedPerRound?: number };
  /** [T4.4] Instalaciones de la fábrica del equipo del jugador. */
  facilities?: { state: FacilitiesState; teamId: string; canAfford: (cost: number) => boolean; onUpgrade: (facility: FacilityId) => void };
  /** [T4.10] Junta del equipo del jugador. */
  board?: BoardState;
  /** [MD2] En el Desafío, el panel de la directiva (objetivos del año): va en el inicio y en la sede, en lugar de la junta. */
  directive?: React.ReactNode;
  /** [T4.6] Equipo de boxes del equipo del jugador. */
  pitCrew?: { crew: PitCrew; onPlan: (plan: CrewPlan) => void };
  /** [T4.5] Personal técnico del equipo y mercado de la temporada. */
  staff?: { state: StaffState; teamId: string; round: number; drivers: string[]; onHire: (memberId: string) => void };
  /** [T4.7] Plantilla de la temporada (cada piloto con el equipo de su contrato); sin ella, la de partida. */
  roster?: Record<string, Driver>;
  /** [T4.7] Contratos de los pilotos del equipo del jugador y negociación de la temporada siguiente. */
  /** [T4.8] Reserva del equipo del jugador y cantera. */
  reserve?: { academy: AcademyState; message: string | null; onStandIn: (seatId: string | null) => void; onSignReserve: (juniorId: string) => void; onPromote: () => void };
  contracts?: { state: ContractsState; teamId: string; season: number; round: number; ages?: Record<string, number>; message: string | null; onOffer: (driverId: string, salary: number, seasons: number) => void };
  /** [T4.9] Patrocinio del equipo del jugador y rótulos del coche de cada equipo. */
  sponsors?: { team: TeamSponsors; onSign: (offerId: string) => void; carOf: (teamId: string) => string[]; /** [PW5] La vitrina: tu equipo, si llevas tu livery y el dorsal. */ teamId?: string; ownLivery?: boolean; number?: number };
  /** [PW7] Guarda el casco de uno de tus pilotos (null vuelve al de por defecto); sin él, los cascos no se editan. */
  onSaveHelmet?: (driverId: string, config: HelmetConfig | null) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  mode = 'career',
  headerExtra,
  hub,
  selectedDriverId,
  selectedCircuitId,
  onSelectDriver,
  onSelectCircuit,
  onStartRace,
  raceHistory,
  championship,
  onResetChampionship,
  weatherScenarioId,
  onSelectWeather,
  raceFormat,
  onSelectFormat,
  components,
  onFitComponent,
  onUndoComponent,
  onRefitComponent,
  componentCostOf,
  development,
  saveGames,
  setup,
  season,
  driverAttributes,
  teamForm = null,
  sprintAvailable,
  rulesLabel,
  finance,
  facilities,
  pitCrew,
  staff,
  roster = DRIVERS,
  contracts,
  reserve,
  sponsors,
  board,
  directive,
  onSaveHelmet
}) => {
  const nextRound = season?.rounds.find(round => round.status === 'siguiente');
  const freeRace = Boolean(nextRound) && nextRound?.circuitId !== selectedCircuitId;
  const [activeTab, setActiveTab] = useState<'drivers' | 'circuits'>('drivers');
  // Menú del paddock: una pestaña por sección y «Correr», la última, con la selección de carrera y la entrada a pista.
  const [section, setSection] = useState<HubSection>(hub ? 'inicio' : 'finde');
  // [Móvil P2] «Atrás»: del fin de semana abierto al calendario, y de cualquier pestaña a Inicio.
  useBackStep(Boolean(hub) && backTarget({ view: 'home', section }) === 'inicio', () => setSection('inicio'));
  useBackStep(section === 'finde' && Boolean(hub?.weekendOpen && hub.closeWeekend), () => hub?.closeWeekend?.());
  // [PW6] Pestaña de la sede y lo que movió el saldo de arriba (al empezar una obra).
  const [sedeTab, setSedeTab] = useState<SedeTab>('fabrica');
  /** Rondas de la temporada en curso: las de su calendario (22 en 2023). */
  const totalRounds = hub?.totalRounds ?? finance?.totalRounds ?? SEASON_RACES;
  // La nota va con el saldo que dejó la obra: si el saldo cambia por otra cosa (una ronda), deja de verse.
  const [sedeNote, setSedeNote] = useState<{ text: string; balance: number } | null>(null);
  // [PW7] El piloto cuyo casco se edita (en Equipo); al cambiar de sección se cierra el editor.
  const [editingHelmet, setEditingHelmet] = useState<string | null>(null);
  useEffect(() => { setEditingHelmet(null); }, [section]);
  const savedHelmets = useContext(HelmetsContext);
  const [driverSubTab, setDriverSubTab] = useState<'specs' | 'strategy' | 'records'>('specs');
  const [circuitSubTab, setCircuitSubTab] = useState<'overview' | 'drs' | 'telemetry'>('overview');
  const [inspectedDriverId, setInspectedDriverId] = useState<string>(selectedDriverId);
  const [inspectedCircuitId, setInspectedCircuitId] = useState<string>(selectedCircuitId);

  const centerPanelRef = useRef<HTMLDivElement | null>(null);
  const sidePanelRef = useRef<HTMLDivElement | null>(null);
  const trackPathRef = useRef<SVGPathElement | null>(null);
  const trailPathRef = useRef<SVGPathElement | null>(null);
  const runnerMarkerRef = useRef<SVGGElement | null>(null);

  useEffect(() => {
    setInspectedDriverId(selectedDriverId);
  }, [selectedDriverId]);

  useEffect(() => {
    setInspectedCircuitId(selectedCircuitId);
  }, [selectedCircuitId]);

  // [TL2] La ficha enseña el palmarés del año de la temporada (de 2023 a 2026) y el coche y el motor de ese año.
  const sheetYear = season?.seasonYear ?? DATA_YEARS[DATA_YEARS.length - 1];
  const inspectedBase = roster[inspectedDriverId] || roster[selectedDriverId] || Object.values(roster)[0];
  // Solo en una partida con datos del año (TL2): la carrera libre y las partidas antiguas enseñan la ficha de siempre.
  const yearSheet = teamForm && sheetYear <= DATA_YEARS[DATA_YEARS.length - 1] ? driverSheetFor(inspectedBase.id, sheetYear) : undefined;
  const inspectedDriver = yearSheet ? { ...inspectedBase, worldChampionships: yearSheet.worldChampionships, careerWins: yearSheet.careerWins, careerPodiums: yearSheet.careerPodiums } : inspectedBase;
  const inspectedTeam = teamForm?.[inspectedDriver.teamId] ? { ...TEAMS[inspectedDriver.teamId], ...teamForm[inspectedDriver.teamId] } : TEAMS[inspectedDriver.teamId];
  const inspectedCircuit = OFFICIAL_CIRCUITS[inspectedCircuitId] || OFFICIAL_CIRCUITS[selectedCircuitId] || OFFICIAL_CIRCUITS['barcelona'];

  const selectedDriver = roster[selectedDriverId] || Object.values(roster)[0];
  const selectedTeam = teamForm?.[selectedDriver.teamId] ? { ...TEAMS[selectedDriver.teamId], ...teamForm[selectedDriver.teamId] } : TEAMS[selectedDriver.teamId];
  const selectedCircuit = OFFICIAL_CIRCUITS[selectedCircuitId] || OFFICIAL_CIRCUITS['barcelona'];

  const trackDefinition = useMemo(() => {
    return buildTrackFromSvg(inspectedCircuit, 600);
  }, [inspectedCircuit]);

  const svgPathD = useMemo(() => {
    const pts = trackDefinition.points;
    if (pts.length === 0) return '';
    const b = trackDefinition.bounds;
    const w = b.maxX - b.minX;
    const h = b.maxY - b.minY;

    const padding = 35;
    const scale = Math.min((500 - padding * 2) / w, (500 - padding * 2) / h);
    const offX = padding + (500 - padding * 2 - w * scale) / 2;
    const offY = padding + (500 - padding * 2 - h * scale) / 2;

    const toSvgCoord = (x: number, y: number) => ({
      x: (x - b.minX) * scale + offX,
      y: (y - b.minY) * scale + offY
    });

    const p0 = toSvgCoord(pts[0].x, pts[0].y);
    let d = `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
      const p = toSvgCoord(pts[i].x, pts[i].y);
      d += ` L ${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
    }
    d += ' Z';
    return d;
  }, [trackDefinition]);

  useEffect(() => {
    if (activeTab !== 'circuits' || !svgPathD) return;

    let animFrame: number;
    const startT = performance.now();
    const duration = 4800;

    const step = (now: number) => {
      const pathEl = trackPathRef.current;
      const trailEl = trailPathRef.current;
      const markerEl = runnerMarkerRef.current;

      if (pathEl && markerEl && trailEl) {
        const totalLen = pathEl.getTotalLength();
        if (totalLen > 0) {
          const elapsed = (now - startT) % duration;
          const progress = elapsed / duration;
          const currentDist = progress * totalLen;

          const pt = pathEl.getPointAtLength(currentDist);
          const ptNext = pathEl.getPointAtLength(Math.min(totalLen, (currentDist + 3) % totalLen));
          const angle = Math.atan2(ptNext.y - pt.y, ptNext.x - pt.x) * (180 / Math.PI);

          markerEl.setAttribute('transform', `translate(${pt.x}, ${pt.y}) rotate(${angle})`);

          const trailLength = totalLen * 0.32;
          trailEl.style.strokeDasharray = `${trailLength} ${totalLen}`;
          trailEl.style.strokeDashoffset = `${-currentDist + trailLength}`;
        }
      }

      animFrame = requestAnimationFrame(step);
    };

    animFrame = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(animFrame);
    };
  }, [svgPathD, activeTab]);

  useEffect(() => {
    if (centerPanelRef.current) {
      animate(centerPanelRef.current, {
        opacity: [0.85, 1],
        translateX: [6, 0],
        ease: 'outQuad',
        duration: 200
      });
    }
  }, [inspectedDriverId, inspectedCircuitId, activeTab]);

  return (
    <div className={styles.homeContainer} style={hub ? { ['--equipo' as string]: hub.accent } : undefined}>
      {hub && (
        <HubHeader teamName={hub.teamName} principal={hub.principal} seasonNumber={hub.seasonNumber} seasonYear={hub.seasonYear} totalRounds={hub.totalRounds} round={hub.round} kpis={kpisFor(section, hub.kpis)} badges={hub.badges} section={section} onSection={setSection}>
          {headerExtra}
        </HubHeader>
      )}
      {hub && section === 'inicio' && hub.inicio(setSection)}
      {section === 'inicio' && directive}
      {/* [UX9] Fin de semana. [GP1] Abre en el calendario; al entrar, el fin de semana de la ronda que toca (sesiones, libres,
          espionaje y salida), y el formato se elige antes, en su diálogo. */}
      {hub && section === 'finde' && hub.weekendOpen && hub.correr}
      {hub && section === 'finde' && hub.formatDialog}
      {hub && section === 'finde' && hub.presentation}
      {!hub && (
      <header className={styles.header}>
        <div className={styles.brandGroup}>
          <div className={styles.f1Logo}>F-UNO</div>
          <F1WheelSvg style={{ width: '28px', height: '28px', flexShrink: 0 }} />
          <div className={styles.headerTitles}>
            <h1>F-UNO RACE MANAGER</h1>
            <p>{mode === 'free' ? 'Carrera libre · no cuenta para ninguna partida' : 'Paddock · gestiona tu equipo y entra a pista desde «Correr»'}</p>
          </div>
        </div>
        {headerExtra}
      </header>
      )}

      {section === 'finde' && !hub?.weekendOpen && raceHistory.length > 0 && (
        <section className={styles.sectionBlock}>
          <h2 className={styles.sectionHeading}>
            <History size={14} aria-hidden="true" />
            <span>Historial de carreras disputadas ({raceHistory.length})</span>
          </h2>

          <div className={styles.historyCardsList}>
            {raceHistory.map((race) => (
              <div key={race.id} className={styles.historyCard} style={{ borderLeftColor: race.winnerTeamColor }}>
                <div className={styles.historyHeaderRow}>
                  <span>{race.trackName}</span>
                  <span>{race.dateFormatted}</span>
                </div>
                <div className={styles.historyWinner}>
                  <Trophy size={14} aria-hidden="true" /> 1º {race.winnerName} ({race.winnerTeam})
                </div>
                <div className={styles.historyPodiumSub}>
                  <Award size={14} aria-hidden="true" /> {race.p2Name} · <Award size={14} aria-hidden="true" /> {race.p3Name}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {section === 'finde' && !hub?.weekendOpen && season && (
        <section className={styles.sectionBlock}>
          <Suspense fallback={null}>
            <SeasonCalendar rounds={season.rounds} seasonNumber={season.seasonYear ?? season.seasonNumber} selectedCircuitId={selectedCircuitId}
              onSelectNext={season.onSelectNext} onSkip={season.onSkip} onSimulate={season.onSimulate} onQuickSimulate={season.onQuickSimulate}
              onEnter={season.onEnter} objective={season.objective} rainPercent={season.rainPercent} />
          </Suspense>
        </section>
      )}

      {section === 'finde' && !hub?.weekendOpen && season && season.archive.length > 0 && (
        <section className={styles.sectionBlock}>
          <h2 className={styles.sectionHeading}>
            <span>Historial de temporadas ({season.archive.length})</span>
          </h2>
          <SeasonHistory archive={season.archive} />
        </section>
      )}

      {section === 'finde' && !hub?.weekendOpen && championship && championship.races.length > 0 && (
        <section className={styles.sectionBlock}>
          <h2 className={styles.sectionHeading}>
            <span>Campeonato ({championship.races.length})</span>
          </h2>
          <ChampionshipTable championship={championship} onReset={onResetChampionship} />
        </section>
      )}

      {/* [PW6] La sede con pestañas: la fábrica (plano y ficha), el dinero (con la junta al final) y el patrocinio de PW5,
          con el saldo arriba, que cuenta cuando cambia (al empezar una obra, con lo que costó). */}
      {section === 'sede' && (
        <section className={`${styles.sectionBlock} ${styles.sede}`} aria-label="Sede">
          <div className={styles.sedeBar}>
            <div className={styles.sedeTabs} role="tablist" aria-label="Sede">
              {SEDE_TABS.map(([id, label]) => {
                const Icon = SEDE_ICON[id];
                return (
                  <button key={id} type="button" role="tab" data-sede-tab={id} aria-selected={sedeTab === id} className={sedeTab === id ? styles.sedeTabOn : undefined}
                    onClick={() => setSedeTab(id)}>
                    <Icon size={18} />{label}
                  </button>
                );
              })}
            </div>
            {/* En «Dinero» el saldo es la cifra grande del panel: aquí solo en las otras dos pestañas. */}
            {finance && sedeTab !== 'dinero' && (
              <span className={styles.sedeBalance}>
                <small>Saldo</small>
                <MoneyCounter value={balanceOf(finance.state, finance.teamId)} note={sedeNote?.balance === balanceOf(finance.state, finance.teamId) ? sedeNote.text : undefined} />
              </span>
            )}
          </div>
          <div role="tabpanel" aria-label={SEDE_TABS.find(([id]) => id === sedeTab)?.[1]}>
            <Suspense fallback={<p className={styles.sedeLoading}>Cargando…</p>}>
              {sedeTab === 'fabrica' && facilities && (
                <FacilitiesPanel facilities={facilities.state} teamId={facilities.teamId} canAfford={facilities.canAfford}
                  balance={finance ? balanceOf(finance.state, finance.teamId) : 0}
                  onUpgrade={facility => {
                    const cost = upgradeCost(levelOf(facilities.state, facilities.teamId, facility) + 1);
                    if (finance) setSedeNote({ text: `−${formatMoney(cost)} · obra`, balance: balanceOf(finance.state, finance.teamId) - cost });
                    facilities.onUpgrade(facility);
                  }} />
              )}
              {sedeTab === 'dinero' && finance && (
                <FinancePanel finance={finance.state} teamId={finance.teamId} totalRounds={finance.totalRounds} fixedPerRound={finance.fixedPerRound} />
              )}
              {sedeTab === 'dinero' && (directive ?? (board && <BoardPanel board={board} />))}
              {sedeTab === 'patrocinio' && sponsors && (
            <SponsorsPanel sponsors={sponsors.team} onSign={sponsors.onSign} totalRounds={totalRounds} ownLivery={sponsors.ownLivery ?? true}
              car={sponsors.teamId && (() => {
                const own = { ...TEAMS[sponsors.teamId], ...teamForm?.[sponsors.teamId] };
                return <CarShowcase teamId={own.id} livery={own.livery} sponsors={sponsors.ownLivery ? undefined : sponsors.carOf(own.id)} teamColor={own.color} accentColor={own.accentColor}
                  number={sponsors.number ?? 1} compound="medium" label={`Tu coche con sus patrocinadores · ${own.name}`} />;
              })()} />
              )}
            </Suspense>
          </div>
        </section>
      )}

      {section === 'equipo' && contracts && (
        <section className={styles.sectionBlock}>
          <Suspense fallback={<p className={styles.sedeLoading}>Cargando…</p>}>
          {(() => {
            // [PW7] Editor del casco (maqueta pw7-cascos): ocupa Equipo hasta volver con «Equipo».
            const person = editingHelmet ? rosterOf(contracts.state)[editingHelmet] ?? (reserve ? reserveOf(reserve.academy, contracts.teamId)?.driver : undefined) : undefined;
            if (editingHelmet && person && onSaveHelmet) {
              return <HelmetEditor driverId={editingHelmet} teamId={contracts.teamId} number={person.number} name={`${person.firstName} ${person.lastName}`} year={sheetYear}
                value={helmetFor(editingHelmet, contracts.teamId, savedHelmets)} person={person} onChange={config => onSaveHelmet(editingHelmet, config)} onBack={() => setEditingHelmet(null)} />;
            }
            const onEditHelmet = onSaveHelmet ? setEditingHelmet : undefined;
            return (
              <>
                <h2 className={styles.sectionHeading}>
                  <span>Pilotos</span>
                </h2>
                <DriverContractsPanel contracts={contracts.state} teamId={contracts.teamId} season={contracts.season} round={contracts.round} onOffer={contracts.onOffer} message={contracts.message} ages={contracts.ages} onEditHelmet={onEditHelmet} />
                {reserve && (
                  <ReservePanel academy={reserve.academy} contracts={contracts.state} teamId={contracts.teamId} season={contracts.season} round={contracts.round}
                    onStandIn={reserve.onStandIn} onSignReserve={reserve.onSignReserve} onPromote={reserve.onPromote} message={reserve.message} onEditHelmet={onEditHelmet} />
                )}
                <HelmetGrid contracts={contracts.state} teamId={contracts.teamId} />
              </>
            );
          })()}
          </Suspense>
        </section>
      )}

      {section === 'equipo' && !editingHelmet && staff && (
        <section className={styles.sectionBlock}>
          <h2 className={styles.sectionHeading}>
            <span>Personal técnico</span>
          </h2>
          <StaffPanel state={staff.state} teamId={staff.teamId} round={staff.round} drivers={staff.drivers} onHire={staff.onHire} />
        </section>
      )}

      {section === 'equipo' && !editingHelmet && pitCrew && (
        <section className={styles.sectionBlock}>
          <h2 className={styles.sectionHeading}>
            <span>Equipo de boxes</span>
          </h2>
          <PitCrewPanel crew={pitCrew.crew} onPlan={pitCrew.onPlan} />
        </section>
      )}

      {/* [PW8] Coche: Reglaje · Desarrollo · Piezas · Unidad de potencia, con el coche 3D en las tres últimas. [UX9] El reglaje
          es del coche: pasa de «Correr» a la pestaña Coche. */}
      {section === 'coche' && (setup || development || components) && (
        <section className={styles.sectionBlock}>
          <h2 className={styles.sectionHeading}>
            <span>Coche · {TEAMS[selectedDriver.teamId]?.name ?? ''}</span>
          </h2>
          <Suspense fallback={<p className={styles.sedeLoading}>Cargando…</p>}>
            <CarWorkshop teamId={selectedDriver.teamId} drivers={Object.values(roster).filter(d => d.teamId === selectedDriver.teamId)}
              accent={TEAMS[selectedDriver.teamId]?.accentColor}
              setup={setup ? { setups: setup.setups, onChange: setup.onChange } : undefined}
              development={development ? { program: development.program, raceIndex: development.raceIndex, constructorsPosition: development.constructorsPosition, totalRounds: development.totalRounds, raceRounds: development.raceRounds,
                onStart: development.onStart, onInstall: development.onInstall, costs: development.costs } : undefined}
              components={components ? { state: components, onFitNew: onFitComponent, onUndo: onUndoComponent, costOf: componentCostOf, onRefit: onRefitComponent } : undefined} />
          </Suspense>
        </section>
      )}

      {/* [PW2] Con paddock, la vista antigua no se monta. Oculta con display: none seguía bajando el coche 3D de la ficha
          y dibujándolo en cada fotograma sin verse. */}
      {!hub && (
      <div className={styles.mainLayout3Col}>
        <div className={styles.leftColumn}>
          <div className={styles.tabButtonsRow}>
            <button 
              className={`${styles.tabBtn} ${activeTab === 'drivers' ? styles.tabBtnActive : ''}`}
              onClick={() => setActiveTab('drivers')}
            >
              <Sparkles size={12} />
              <span>PILOTOS ({STARTING_GRID_ORDER.length})</span>
            </button>
            <button 
              className={`${styles.tabBtn} ${activeTab === 'circuits' ? styles.tabBtnActive : ''}`}
              onClick={() => setActiveTab('circuits')}
            >
              <Flag size={12} />
              <span>CIRCUITOS ({Object.keys(OFFICIAL_CIRCUITS).length})</span>
            </button>
          </div>

          <div className={styles.scrollableListWrapper}>
            {activeTab === 'drivers' ? (
              STARTING_GRID_ORDER.map((driverId) => {
                const d = DRIVERS[driverId];
                const t = teamForm?.[d.teamId] ? { ...TEAMS[d.teamId], ...teamForm[d.teamId] } : TEAMS[d.teamId];
                const isSelected = selectedDriverId === driverId;
                const isInspected = inspectedDriverId === driverId;

                return (
                  <div
                    key={d.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        (event.currentTarget as HTMLElement).click();
                      }
                    }}
                    className={`${styles.driverListItem} ${isSelected ? styles.driverListItemSelected : ''}`}
                    style={{ borderLeftColor: t.color, background: isInspected && !isSelected ? 'rgba(255,255,255,0.09)' : undefined }}
                    onClick={() => {
                      onSelectDriver(d.id);
                      setInspectedDriverId(d.id);
                    }}
                  >
                    <div className={styles.driverListLeft}>
                      <FlagIcon country={d.country} emoji={d.countryFlag} size={14} />
                      <div>
                        <div className={styles.driverListName}>{d.firstName} {d.lastName}</div>
                        <div className={styles.driverListTeam}>{t.shortName}</div>
                      </div>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <span className={styles.driverListNum} style={{ color: t.color }}>#{d.number}</span>
                      {isSelected && <div className={styles.activeMark}>Elegido ✓</div>}
                    </div>
                  </div>
                );
              })
            ) : (
              Object.values(OFFICIAL_CIRCUITS).map((circuit) => {
                const isSelected = selectedCircuitId === circuit.id;
                const isInspected = inspectedCircuitId === circuit.id;

                return (
                  <div
                    key={circuit.id}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        (event.currentTarget as HTMLElement).click();
                      }
                    }}
                    className={`${styles.circuitListItem} ${isSelected ? styles.circuitListItemSelected : ''}`}
                    style={{ background: isInspected && !isSelected ? 'rgba(255,255,255,0.09)' : undefined }}
                    onClick={() => {
                      onSelectCircuit(circuit.id);
                      setInspectedCircuitId(circuit.id);
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <FlagIcon country={circuit.country} emoji={circuit.countryFlag} size={15} />
                      <div>
                        <div className={styles.circuitListName}>{circuit.name}</div>
                        <div className={styles.circuitListSub}>
                          {circuit.country} · {circuit.direction === 'clockwise' ? 'Horario' : 'Antihorario'}
                        </div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span className={styles.circuitLaps}>{circuit.totalLaps} v</span>
                      {isSelected && <div className={styles.activeMark}>Elegido ✓</div>}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div ref={centerPanelRef} className={styles.centerColumn}>
          {activeTab === 'drivers' ? (
            <div>
              <div className={styles.detailHeader}>
                <div>
                  <div className={styles.detailTitleBig}>
                    <FlagIcon country={inspectedDriver.country} emoji={inspectedDriver.countryFlag} size={22} />
                    <span>{inspectedDriver.firstName} {inspectedDriver.lastName}</span>
                  </div>
                  <div className={styles.detailSubtitle}>
                    {inspectedTeam.name} · Piloto Oficial F-Uno {sheetYear}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <button 
                    className={styles.selectItemConfirmBtn}
                    onClick={() => onSelectDriver(inspectedDriver.id)}
                  >
                    <CheckCircle2 size={15} />
                    <span>{selectedDriverId === inspectedDriver.id ? 'PILOTO ACTIVO' : 'SELECCIONAR'}</span>
                  </button>
                  <span style={{ fontFamily: 'Barlow Condensed', fontSize: '24px', fontWeight: 900, color: inspectedTeam.color }}>
                    #{inspectedDriver.number}
                  </span>
                </div>
              </div>

              {/* Sub-tab navigation for Drivers */}
              <div className={styles.subTabBar}>
                <button
                  className={`${styles.subTabBtn} ${driverSubTab === 'specs' ? styles.subTabBtnActive : ''}`}
                  onClick={() => setDriverSubTab('specs')}
                >
                  <Wrench size={11} />
                  <span>ATRIBUTOS & FICHA</span>
                </button>
                <button
                  className={`${styles.subTabBtn} ${driverSubTab === 'strategy' ? styles.subTabBtnActive : ''}`}
                  onClick={() => setDriverSubTab('strategy')}
                >
                  <TrendingUp size={11} />
                  <span>ESTRATEGIA & ESTILO</span>
                </button>
                <button
                  className={`${styles.subTabBtn} ${driverSubTab === 'records' ? styles.subTabBtnActive : ''}`}
                  onClick={() => setDriverSubTab('records')}
                >
                  <Activity size={11} />
                  <span>RENDIMIENTO {sheetYear}</span>
                </button>
              </div>

              {driverSubTab === 'specs' && (
                <div className={styles.detailContentGrid}>
                  {/* [R46] Monoplaza del piloto en 3D (silueta 2D sin WebGL) */}
                  <div className={styles.detailCardBox} style={{ gridColumn: '1 / -1' }}>
                    <CarShowcase teamId={inspectedTeam.id} livery={inspectedTeam.livery} sponsors={sponsors?.carOf(inspectedTeam.id)} teamColor={inspectedTeam.color} accentColor={inspectedTeam.accentColor} number={inspectedDriver.number}
                      compound="medium" label={`Monoplaza de ${inspectedTeam.name} · ${inspectedDriver.code}`} />
                  </div>
                  <div className={styles.detailCardBox}>
                    <div className={styles.detailCardTitle}>
                      <Wrench size={14} />
                      <span>FICHA TÉCNICA DEL MONOPLAZA</span>
                    </div>

                    <div className={styles.specs2ColGrid}>
                      <div className={styles.specItem}>
                        <span className={styles.specItemLabel}><Zap size={14} aria-hidden="true" /> Motor V6 Turbo Híbrido</span>
                        <span className={styles.specItemVal} style={{ color: '#ffd700' }}>{inspectedTeam.engineManufacturer}</span>
                      </div>

                      <div className={styles.specItem}>
                        <span className={styles.specItemLabel}><Gauge size={14} aria-hidden="true" /> Potencia Estimada</span>
                        <span className={styles.specItemVal} style={{ color: '#38bdf8' }}>{inspectedTeam.horsepower} CV</span>
                      </div>

                      <div className={styles.specItem} style={{ gridColumn: 'span 2' }}>
                        <span className={styles.specItemLabel}><Wrench size={14} aria-hidden="true" /> Unidad de Potencia</span>
                        <span className={styles.specItemVal} style={{ fontSize: '11px' }}>{inspectedTeam.engineModel}</span>
                      </div>

                      <div className={styles.specItem}>
                        <span className={styles.specItemLabel}><Rocket size={14} aria-hidden="true" /> Velocidad Punta Teórica</span>
                        <span className={styles.specItemVal}>{Math.round(338 + inspectedTeam.carPerformance * 16)} km/h</span>
                      </div>

                      <div className={styles.specItem}>
                        <span className={styles.specItemLabel}><Wind size={14} aria-hidden="true" /> Carga Aerodinámica</span>
                        <span className={styles.specItemVal}>{Math.round(1450 + inspectedTeam.aerodynamics * 350)} kgf</span>
                      </div>

                      <div className={styles.specItem}>
                        <span className={styles.specItemLabel}><Settings size={14} aria-hidden="true" /> Transmisión</span>
                        <span className={styles.specItemVal}>8 Vel. Seamless Shift</span>
                      </div>

                      <div className={styles.specItem}>
                        <span className={styles.specItemLabel}><CircleDot size={14} aria-hidden="true" /> Límite RPM FAI</span>
                        <span className={styles.specItemVal}>15.000 RPM</span>
                      </div>
                    </div>
                  </div>

                  <div className={styles.detailCardBox}>
                    <div className={styles.detailCardTitle}>
                      <Sparkles size={14} color="#ffd700" />
                      <span>PALMARÉS & ATRIBUTOS DE COMPETICIÓN</span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px' }}>
                      <div className={styles.specItem} style={{ textAlign: 'center', background: 'rgba(255,215,0,0.08)', borderColor: 'rgba(255,215,0,0.25)' }}>
                        <span className={styles.specItemLabel}><Trophy size={14} aria-hidden="true" /> Mundiales</span>
                        <span className={styles.specItemVal} style={{ color: '#ffd700', fontSize: '16px' }}>{inspectedDriver.worldChampionships}</span>
                      </div>
                      <div className={styles.specItem} style={{ textAlign: 'center', background: 'rgba(56,189,248,0.08)', borderColor: 'rgba(56,189,248,0.25)' }}>
                        <span className={styles.specItemLabel}><Medal size={14} aria-hidden="true" /> Victorias</span>
                        <span className={styles.specItemVal} style={{ color: '#38bdf8', fontSize: '16px' }}>{inspectedDriver.careerWins}</span>
                      </div>
                      <div className={styles.specItem} style={{ textAlign: 'center', background: 'rgba(203,213,225,0.08)', borderColor: 'rgba(203,213,225,0.25)' }}>
                        <span className={styles.specItemLabel}><Award size={14} aria-hidden="true" /> Podios</span>
                        <span className={styles.specItemVal} style={{ color: '#e2e8f0', fontSize: '16px' }}>{inspectedDriver.careerPodiums}</span>
                      </div>
                    </div>

                    <div className={styles.radarList}>
                      <div className={styles.radarRow}>
                        <div className={styles.radarLabelGroup}>
                          <Gauge size={13} color="#38bdf8" />
                          <span>Talento Puro</span>
                        </div>
                        <div className={styles.radarBarWrapper}>
                          <div className={styles.radarBarFill} style={{ width: `${inspectedDriver.talentRating * 100}%`, backgroundColor: '#38bdf8' }} />
                        </div>
                        <span className={styles.radarValueBadge}>{Math.round(inspectedDriver.talentRating * 100)}%</span>
                      </div>

                      <div className={styles.radarRow}>
                        <div className={styles.radarLabelGroup}>
                          <Target size={13} color="#22c55e" />
                          <span>Gestión Neumáticos</span>
                        </div>
                        <div className={styles.radarBarWrapper}>
                          <div className={styles.radarBarFill} style={{ width: `${inspectedDriver.tireManagement * 100}%`, backgroundColor: '#22c55e' }} />
                        </div>
                        <span className={styles.radarValueBadge}>{Math.round(inspectedDriver.tireManagement * 100)}%</span>
                      </div>

                      <div className={styles.radarRow}>
                        <div className={styles.radarLabelGroup}>
                          <Award size={13} color="#c084fc" />
                          <span>Consistencia Vuelta</span>
                        </div>
                        <div className={styles.radarBarWrapper}>
                          <div className={styles.radarBarFill} style={{ width: `${inspectedDriver.consistency * 100}%`, backgroundColor: '#c084fc' }} />
                        </div>
                        <span className={styles.radarValueBadge}>{Math.round(inspectedDriver.consistency * 100)}%</span>
                      </div>

                      <div className={styles.radarRow}>
                        <div className={styles.radarLabelGroup}>
                          <Flame size={13} color="#e10600" />
                          <span>Agresividad Batalla</span>
                        </div>
                        <div className={styles.radarBarWrapper}>
                          <div className={styles.radarBarFill} style={{ width: `${inspectedDriver.raceCraft * 100}%`, backgroundColor: '#e10600' }} />
                        </div>
                        <span className={styles.radarValueBadge}>{Math.round(inspectedDriver.raceCraft * 100)}%</span>
                      </div>

                      <div className={styles.radarRow}>
                        <div className={styles.radarLabelGroup}>
                          <Sparkles size={13} color="#ffd700" />
                          <span>Factor Suerte</span>
                        </div>
                        <div className={styles.radarBarWrapper}>
                          <div className={styles.radarBarFill} style={{ width: `${inspectedDriver.luckRating * 100}%`, backgroundColor: '#ffd700' }} />
                        </div>
                        <span className={styles.radarValueBadge}>{Math.round(inspectedDriver.luckRating * 100)}%</span>
                      </div>
                    </div>
                  </div>

                  {/* [R51] Atributos del piloto (R45) con lo que ha mejorado. */}
                  {driverAttributes && <DriverAttributesCard driver={inspectedDriver} attributes={driverAttributes(inspectedDriver)} />}
                </div>
              )}

              {driverSubTab === 'strategy' && (
                <div className={styles.detailContentGrid}>
                  <div className={styles.detailCardBox}>
                    <div className={styles.detailCardTitle}>
                      <Target size={14} color="#22c55e" />
                      <span>PERFIL DE GESTIÓN & DEGRADACIÓN</span>
                    </div>
                    <div className={styles.specs2ColGrid}>
                      <div className={styles.specItem}>
                        <span className={styles.specItemLabel}><TrendingDown size={14} aria-hidden="true" /> Desgaste Estimado</span>
                        <span className={styles.specItemVal} style={{ color: '#22c55e' }}>
                          {(1.45 - inspectedDriver.tireManagement * 0.65).toFixed(2)}% / vta
                        </span>
                      </div>
                      <div className={styles.specItem}>
                        <span className={styles.specItemLabel}><Timer size={14} aria-hidden="true" /> Ventana Overcut</span>
                        <span className={styles.specItemVal} style={{ color: '#38bdf8' }}>
                          {inspectedDriver.tireManagement > 0.85 ? 'Excelente (+4 Vtas)' : inspectedDriver.tireManagement > 0.70 ? 'Favorable (+2 Vtas)' : 'Estándar'}
                        </span>
                      </div>
                      <div className={styles.specItem} style={{ gridColumn: 'span 2' }}>
                        <span className={styles.specItemLabel}><CloudRain size={14} aria-hidden="true" /> Adaptabilidad a Lluvia & Clima Mixto</span>
                        <span className={styles.specItemVal} style={{ color: '#38bdf8' }}>
                          {Math.round(inspectedDriver.talentRating * 70 + inspectedDriver.consistency * 30)}%
                        </span>
                      </div>
                      <div className={styles.specItem}>
                        <span className={styles.specItemLabel}><Flame size={14} aria-hidden="true" /> Tasa de Éxito en Adelantamiento</span>
                        <span className={styles.specItemVal} style={{ color: '#ffd700' }}>
                          {Math.round(inspectedDriver.raceCraft * 75 + inspectedDriver.talentRating * 25)}%
                        </span>
                      </div>
                      <div className={styles.specItem}>
                        <span className={styles.specItemLabel}><AlertTriangle size={14} aria-hidden="true" /> Riesgo de Incidente</span>
                        <span className={styles.specItemVal} style={{ color: inspectedDriver.raceCraft > 0.85 ? '#ef4444' : '#22c55e' }}>
                          {Math.round(inspectedDriver.raceCraft * 30 * (1.1 - inspectedDriver.luckRating * 0.3))}%
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className={styles.detailCardBox}>
                    <div className={styles.detailCardTitle}>
                      <Compass size={14} color="#38bdf8" />
                      <span>ESTILO DE PILOTAJE EN CARRERA</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div className={styles.strategyHighlightBox}>
                        <span className={styles.strategyHighlightTitle}>FILOSOFÍA DE CARRERA</span>
                        <span className={styles.strategyHighlightVal}>
                          {inspectedDriver.raceCraft > 0.85 
                            ? 'Máxima Agresividad · Búsqueda constante de huecos y frenadas tardías' 
                            : inspectedDriver.tireManagement > 0.80 
                            ? 'Estratega Conservador · Cuidado de neumáticos y ritmo constante' 
                            : 'Piloto Equilibrado · Fuerte en ritmo de carrera y stint medio'}
                        </span>
                      </div>
                      <div className={styles.strategyHighlightBox} style={{ background: 'rgba(56,189,248,0.08)', borderColor: 'rgba(56,189,248,0.3)' }}>
                        <span className={styles.strategyHighlightTitle} style={{ color: '#38bdf8' }}>ESTRATEGIA RECOMENDADA 2026</span>
                        <span className={styles.strategyHighlightVal}>
                          {inspectedDriver.tireManagement > 0.80 ? '1 Parada Óptima (Medio ➔ Duro)' : '2 Paradas Agresivas (Blando ➔ Medio ➔ Blando)'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {driverSubTab === 'records' && (
                <div className={styles.detailContentGrid}>
                  <div className={styles.detailCardBox}>
                    <div className={styles.detailCardTitle}>
                      <Award size={14} color="#ffd700" />
                      <span>PALMARÉS HISTÓRICO FAI F-UNO</span>
                    </div>
                    <div className={styles.specs2ColGrid}>
                      <div className={styles.specItem}>
                        <span className={styles.specItemLabel}><Trophy size={14} aria-hidden="true" /> Campeonatos del Mundo</span>
                        <span className={styles.specItemVal} style={{ color: '#ffd700', fontSize: '15px' }}>{inspectedDriver.worldChampionships}</span>
                      </div>
                      <div className={styles.specItem}>
                        <span className={styles.specItemLabel}><Medal size={14} aria-hidden="true" /> Grandes Premios Ganados</span>
                        <span className={styles.specItemVal} style={{ color: '#38bdf8', fontSize: '15px' }}>{inspectedDriver.careerWins}</span>
                      </div>
                      <div className={styles.specItem}>
                        <span className={styles.specItemLabel}><Award size={14} aria-hidden="true" /> Podios Totales</span>
                        <span className={styles.specItemVal} style={{ color: '#e2e8f0', fontSize: '15px' }}>{inspectedDriver.careerPodiums}</span>
                      </div>
                      <div className={styles.specItem}>
                        <span className={styles.specItemLabel}><Zap size={14} aria-hidden="true" /> Eficiencia Q3 Calificación</span>
                        <span className={styles.specItemVal} style={{ color: '#22c55e' }}>{Math.round(inspectedDriver.talentRating * 95)}%</span>
                      </div>
                    </div>
                  </div>

                  <div className={styles.detailCardBox}>
                    <div className={styles.detailCardTitle}>
                      <Activity size={14} color="#c084fc" />
                      <span>RENDIMIENTO TEMPORADA 2026</span>
                    </div>
                    <div className={styles.specs2ColGrid}>
                      <div className={styles.specItem}>
                        <span className={styles.specItemLabel}><CarFront size={14} aria-hidden="true" /> Monoplaza 2026</span>
                        <span className={styles.specItemVal}>{inspectedTeam.name}</span>
                      </div>
                      <div className={styles.specItem}>
                        <span className={styles.specItemLabel}><Zap size={14} aria-hidden="true" /> Unidad de Potencia</span>
                        <span className={styles.specItemVal} style={{ color: '#ffd700' }}>{inspectedTeam.engineManufacturer}</span>
                      </div>
                      <div className={styles.specItem}>
                        <span className={styles.specItemLabel}><BarChart3 size={14} aria-hidden="true" /> Puntuación Rating FAI</span>
                        <span className={styles.specItemVal} style={{ color: '#38bdf8' }}>{Math.round((inspectedDriver.talentRating + inspectedDriver.consistency + inspectedDriver.tireManagement) / 3 * 100)} / 100</span>
                      </div>
                      <div className={styles.specItem}>
                        <span className={styles.specItemLabel}><Shield size={14} aria-hidden="true" /> Fiabilidad Mecánica</span>
                        <span className={styles.specItemVal} style={{ color: '#22c55e' }}>{Math.round(inspectedTeam.reliability * 100)}%</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div>
              <div className={styles.detailHeader}>
                <div>
                  <div className={styles.detailTitleBig}>
                    <FlagIcon country={inspectedCircuit.country} emoji={inspectedCircuit.countryFlag} size={22} />
                    <span>{inspectedCircuit.name}</span>
                  </div>
                  <div className={styles.detailSubtitle}>
                    {inspectedCircuit.officialGpName} · {inspectedCircuit.location}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <button 
                    className={styles.selectItemConfirmBtn}
                    onClick={() => onSelectCircuit(inspectedCircuit.id)}
                  >
                    <CheckCircle2 size={15} />
                    <span>{selectedCircuitId === inspectedCircuit.id ? 'CIRCUITO ACTIVO' : 'SELECCIONAR'}</span>
                  </button>
                  <a
                    href={inspectedCircuit.googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.mapsLinkBtn}
                    title="Ver en Google Maps"
                  >
                    <MapPin size={12} />
                    <span>MAPS</span>
                    <ExternalLink size={10} />
                  </a>
                  {inspectedCircuit.officialWebsiteUrl && (
                    <a
                      href={inspectedCircuit.officialWebsiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.mapsLinkBtn}
                      title="Sitio Web Oficial del Circuito"
                    >
                      <Globe size={12} />
                      <span>WEB</span>
                      <ExternalLink size={10} />
                    </a>
                  )}
                </div>
              </div>

              {/* Sub-tab navigation for Circuits */}
              <div className={styles.subTabBar}>
                <button
                  className={`${styles.subTabBtn} ${circuitSubTab === 'overview' ? styles.subTabBtnActive : ''}`}
                  onClick={() => setCircuitSubTab('overview')}
                >
                  <Layers size={11} />
                  <span>TRAZADO & FICHA</span>
                </button>
                <button
                  className={`${styles.subTabBtn} ${circuitSubTab === 'drs' ? styles.subTabBtnActive : ''}`}
                  onClick={() => setCircuitSubTab('drs')}
                >
                  <Zap size={11} />
                  <span>ZONAS DRS & ESTRATEGIA</span>
                </button>
                <button
                  className={`${styles.subTabBtn} ${circuitSubTab === 'telemetry' ? styles.subTabBtnActive : ''}`}
                  onClick={() => setCircuitSubTab('telemetry')}
                >
                  <Users size={11} />
                  <span>METEOROLOGÍA & ASFALTO</span>
                </button>
              </div>

              {circuitSubTab === 'overview' && (
                <div>
                  <div className={styles.svgMotionPathContainer}>
                    {svgPathD ? (
                      <svg 
                        viewBox="0 0 500 500" 
                        preserveAspectRatio="xMidYMid meet" 
                        className={styles.svgMotionCanvas}
                      >
                        <path 
                          d={svgPathD} 
                          fill="none" 
                          stroke="#0f3b4c" 
                          strokeWidth="14" 
                          opacity="0.75" 
                        />
                        <path 
                          ref={trackPathRef}
                          id="active-circuit-path" 
                          d={svgPathD} 
                          fill="none" 
                          stroke="#0891b2" 
                          strokeWidth="3.5" 
                          strokeLinecap="round" 
                          strokeLinejoin="round" 
                        />
                        <path 
                          ref={trailPathRef}
                          d={svgPathD} 
                          fill="none" 
                          stroke="#00f0ff" 
                          strokeWidth="6" 
                          strokeLinecap="round" 
                          strokeLinejoin="round" 
                          filter="drop-shadow(0 0 10px #00f0ff)"
                        />
                        <g ref={runnerMarkerRef} id="circuit-runner-marker">
                          <circle 
                            r="6.5" 
                            fill="#00f0ff" 
                            stroke="#ffffff" 
                            strokeWidth="2" 
                            filter="drop-shadow(0 0 8px #00f0ff)"
                          />
                          <circle 
                            r="2.5" 
                            fill="#ffffff" 
                          />
                        </g>
                      </svg>
                    ) : (
                      <div style={{ color: '#64748b', fontStyle: 'italic', fontSize: '12px' }}>
                        Cargando trazado oficial del circuito...
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center', justifyContent: 'space-between', margin: '4px 0 8px' }}>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <span style={{ fontSize: '10px', background: 'rgba(56,189,248,0.12)', color: '#38bdf8', padding: '3px 8px', borderRadius: '4px', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 700 }}>
                        {inspectedCircuit.direction === 'clockwise' ? <RotateCw size={11} /> : <RotateCcw size={11} />}
                        <span>{inspectedCircuit.direction === 'clockwise' ? 'Sentido Horario' : 'Sentido Antihorario'}</span>
                      </span>
                      <span style={{ fontSize: '10px', background: 'rgba(34,197,94,0.12)', color: '#22c55e', padding: '3px 8px', borderRadius: '4px', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 700 }}>
                        <Zap size={11} />
                        <span>{inspectedCircuit.drsZones} Zonas DRS</span>
                      </span>
                      <span style={{ fontSize: '10px', background: 'rgba(234,179,8,0.12)', color: '#eab308', padding: '3px 8px', borderRadius: '4px', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 700 }}>
                        <Disc size={11} />
                        <span>Abrasión: {inspectedCircuit.asphaltAbrasion || 'Alta'}</span>
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: '4px' }}>
                      <a href={inspectedCircuit.racingCircuitsUrl} target="_blank" rel="noopener noreferrer" className={styles.mapsLinkBtn} title="RacingCircuits.info">
                        <span>RacingCircuits</span>
                        <ExternalLink size={9} />
                      </a>
                      <a href={inspectedCircuit.statsF1Url} target="_blank" rel="noopener noreferrer" className={styles.mapsLinkBtn} title="StatsF1.com">
                        <span>StatsF1</span>
                        <ExternalLink size={9} />
                      </a>
                    </div>
                  </div>

                  <div className={styles.detailContentGrid}>
                    <div className={styles.detailCardBox}>
                      <div className={styles.detailCardTitle}>
                        <Flag size={14} color="#e10600" />
                        <span>FICHA TÉCNICA DE LA PISTA</span>
                      </div>
                      <div className={styles.specs2ColGrid}>
                        <div className={styles.specItem}>
                          <span className={styles.specItemLabel}><Ruler size={14} aria-hidden="true" /> Longitud Oficial</span>
                          <span className={styles.specItemVal}>{inspectedCircuit.lapLengthMeters} m</span>
                        </div>
                        <div className={styles.specItem}>
                          <span className={styles.specItemLabel}><RefreshCw size={14} aria-hidden="true" /> Vueltas de Carrera</span>
                          <span className={styles.specItemVal}>{inspectedCircuit.totalLaps} Vtas</span>
                        </div>
                        <div className={styles.specItem}>
                          <span className={styles.specItemLabel}><Zap size={14} aria-hidden="true" /> Curvas Totales</span>
                          <span className={styles.specItemVal}>{inspectedCircuit.turns} Curvas</span>
                        </div>
                        <div className={styles.specItem}>
                          <span className={styles.specItemLabel}><CarFront size={14} aria-hidden="true" /> Capacidad Paralelo</span>
                          <span className={styles.specItemVal} style={{ color: inspectedCircuit.trackWidthCars === 2 ? '#eab308' : '#22c55e' }}>
                            {inspectedCircuit.trackWidthCars === 2 ? '2 Coches (Urbano)' : '3 Coches (Permanente)'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className={styles.detailCardBox}>
                      <div className={styles.detailCardTitle}>
                        <Compass size={14} color="#38bdf8" />
                        <span>RÉCORD & ESTRUCTURA DEL GP</span>
                      </div>
                      <div className={styles.specs2ColGrid}>
                        <div className={styles.specItem}>
                          <span className={styles.specItemLabel}><Timer size={14} aria-hidden="true" /> Pérdida en Pit Lane</span>
                          <span className={styles.specItemVal} style={{ color: '#ffd700' }}>{pitLossSecFor(inspectedCircuit.id, inspectedCircuit.pitLaneTimeLossSec || 22.5)}s</span>
                        </div>
                        <div className={styles.specItem}>
                          <span className={styles.specItemLabel}><Flag size={14} aria-hidden="true" /> Distancia Total</span>
                          <span className={styles.specItemVal}>{((inspectedCircuit.lapLengthMeters * inspectedCircuit.totalLaps) / 1000).toFixed(1)} km</span>
                        </div>
                        <div className={styles.specItem}>
                          <span className={styles.specItemLabel}><Siren size={14} aria-hidden="true" /> Probabilidad SC</span>
                          <span className={styles.specItemVal} style={{ color: '#f97316' }}>{inspectedCircuit.safetyCarProbabilityPercent}% · VSC {inspectedCircuit.virtualSafetyCarProbabilityPercent}%</span>
                        </div>
                        <div className={styles.specItem}>
                          <span className={styles.specItemLabel}><Users size={14} aria-hidden="true" /> Espectadores</span>
                          <span className={styles.specItemVal}>{inspectedCircuit.spectators ? inspectedCircuit.spectators.toLocaleString('es-ES') : '140.000'}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {circuitSubTab === 'drs' && (
                <div className={styles.detailContentGrid}>
                  <div className={styles.detailCardBox}>
                    <div className={styles.detailCardTitle}>
                      <Zap size={14} color="#00ff66" />
                      <span>DESGLOSE ZONAS DRS ACTIVAS ({inspectedCircuit.drsZoneSpecs?.length || inspectedCircuit.drsZones})</span>
                    </div>
                    <div className={styles.drsListGrid}>
                      {inspectedCircuit.drsZoneSpecs && inspectedCircuit.drsZoneSpecs.length > 0 ? (
                        inspectedCircuit.drsZoneSpecs.map((zone) => (
                          <div key={zone.id} className={styles.drsCardItem}>
                            <div className={styles.drsZoneName}>
                              <span><Zap size={14} aria-hidden="true" /> Zona {zone.id}: {zone.name}</span>
                            </div>
                            <span className={styles.drsZoneRange}>
                              {Math.round(zone.startT * 100)}% ➔ {Math.round(zone.endT * 100)}% de vuelta
                            </span>
                          </div>
                        ))
                      ) : (
                        <div style={{ color: '#94a3b8', fontStyle: 'italic', fontSize: '11px', padding: '8px' }}>
                          {inspectedCircuit.drsZones} Zonas de DRS activas autorizadas por la FAI.
                        </div>
                      )}
                    </div>
                  </div>

                  <div className={styles.detailCardBox}>
                    <div className={styles.detailCardTitle}>
                      <TrendingUp size={14} color="#ffd700" />
                      <span>ESTRATEGIA RECOMENDADA DE PIT STOPS</span>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      <div className={styles.strategyHighlightBox}>
                        <span className={styles.strategyHighlightTitle}>ESTRATEGIA ÓPTIMA (PIRELLI)</span>
                        <span className={styles.strategyHighlightVal}>
                          {inspectedCircuit.asphaltAbrasion === 'Muy Alta' || inspectedCircuit.asphaltAbrasion === 'Alta'
                            ? '2 PARADAS (Blando ➔ Medio ➔ Duro)'
                            : '1 PARADA (Medio ➔ Duro)'}
                        </span>
                      </div>
                      <div className={styles.strategyHighlightBox} style={{ background: 'rgba(56,189,248,0.08)', borderColor: 'rgba(56,189,248,0.3)' }}>
                        <span className={styles.strategyHighlightTitle} style={{ color: '#38bdf8' }}>PÉRDIDA ESTIMADA EN PIT LANE</span>
                        <span className={styles.strategyHighlightVal}>
                          <Timer size={14} aria-hidden="true" /> ~{pitLossSecFor(inspectedCircuit.id, inspectedCircuit.pitLaneTimeLossSec || 22.5)} segundos totales (Límite: {pitSpeedKmhFor(inspectedCircuit.id)} km/h)
                        </span>
                      </div>
                      <div className={styles.strategyHighlightBox} style={{ background: 'rgba(34,197,94,0.08)', borderColor: 'rgba(34,197,94,0.3)' }}>
                        <span className={styles.strategyHighlightTitle} style={{ color: '#22c55e' }}>FACILIDAD DE ADELANTAMIENTO</span>
                        <span className={styles.strategyHighlightVal}>
                          {inspectedCircuit.drsZones >= 3 ? 'ALTA (Múltiples zonas DRS y rectas anchas)' : inspectedCircuit.trackWidthCars === 2 ? 'MUY BAJA (Circuito urbano estrecho)' : 'MEDIA (Dependiente del ritmo de carrera)'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {circuitSubTab === 'telemetry' && (
                <div className={styles.detailContentGrid}>
                  <div className={styles.detailCardBox}>
                    <div className={styles.detailCardTitle}>
                      <Users size={14} />
                      <span>METEOROLOGÍA & ASFALTO (PIRELLI / STATSF1)</span>
                    </div>

                    <div className={styles.specs2ColGrid}>
                      <div className={styles.specItem}>
                        <span className={styles.specItemLabel}><Disc size={14} aria-hidden="true" /> Abrasión del Asfalto</span>
                        <span className={styles.specItemVal} style={{ color: '#ffd700' }}>{inspectedCircuit.asphaltAbrasion || 'Alta'}</span>
                      </div>

                      <div className={styles.specItem}>
                        <span className={styles.specItemLabel}><FlaskConical size={14} aria-hidden="true" /> Estrés Neumáticos</span>
                        <span className={styles.specItemVal} style={{ color: '#38bdf8' }}>{inspectedCircuit.tireStressLevel || 'Alta'}</span>
                      </div>

                      <div className={styles.specItem}>
                        <span className={styles.specItemLabel}><CloudRain size={14} aria-hidden="true" /> Prob. Lluvia</span>
                        <span className={styles.specItemVal} style={{ color: inspectedCircuit.rainProbabilityPercent > 30 ? '#38bdf8' : '#22c55e' }}>
                          {inspectedCircuit.rainProbabilityPercent}%
                        </span>
                      </div>

                      <div className={styles.specItem}>
                        <span className={styles.specItemLabel}><Wind size={14} aria-hidden="true" /> Viento</span>
                        <span className={styles.specItemVal}>{inspectedCircuit.windSpeedKmh} km/h ({inspectedCircuit.windDirection})</span>
                      </div>

                      <div className={styles.specItem}>
                        <span className={styles.specItemLabel}><Siren size={14} aria-hidden="true" /> Prob. Safety Car</span>
                        <span className={styles.specItemVal} style={{ color: '#f97316' }}>{inspectedCircuit.safetyCarProbabilityPercent}% · VSC {inspectedCircuit.virtualSafetyCarProbabilityPercent}%</span>
                      </div>

                      <div className={styles.specItem}>
                        <span className={styles.specItemLabel}><Mountain size={14} aria-hidden="true" /> Desnivel / Elevación</span>
                        <span className={styles.specItemVal}>{inspectedCircuit.elevationChangeMeters || 30} metros</span>
                      </div>
                    </div>
                  </div>

                  <div className={styles.detailCardBox}>
                    <div className={styles.detailCardTitle}>
                      <Globe size={14} color="#38bdf8" />
                      <span>ENLACES OFICIALES & COORDENADAS</span>
                    </div>
                    <div className={styles.specs2ColGrid}>
                      <div className={styles.specItem} style={{ gridColumn: 'span 2' }}>
                        <span className={styles.specItemLabel}><MapPin size={14} aria-hidden="true" /> Ubicación</span>
                        <span className={styles.specItemVal}>{inspectedCircuit.location}, {inspectedCircuit.country}</span>
                      </div>
                      <div className={styles.specItem}>
                        <span className={styles.specItemLabel}><Globe size={14} aria-hidden="true" /> Latitud</span>
                        <span className={styles.specItemVal}>{inspectedCircuit.latitude || 0}</span>
                      </div>
                      <div className={styles.specItem}>
                        <span className={styles.specItemLabel}><Globe size={14} aria-hidden="true" /> Longitud</span>
                        <span className={styles.specItemVal}>{inspectedCircuit.longitude || 0}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div ref={sidePanelRef} className={styles.rightSidePanel}>
          <div>
            <div className={styles.sidePanelTitle}>
              <Zap size={13} color="#ffd700" />
              <span>SELECCIÓN ACTIVA DE CARRERA</span>
            </div>

            <div className={styles.sideSummaryCards}>
              <div className={styles.selectedSummaryCard} style={{ borderLeft: `4px solid ${selectedTeam.color}` }}>
                <span className={styles.summaryCardBadge} style={{ color: selectedTeam.color }}>PILOTO SELECCIONADO</span>
                <div className={styles.summaryCardMain}>
                  <FlagIcon country={selectedDriver.country} emoji={selectedDriver.countryFlag} size={16} />
                  <span>{selectedDriver.firstName} {selectedDriver.lastName}</span>
                  <span style={{ color: selectedTeam.color, marginLeft: 'auto', fontFamily: 'Barlow Condensed' }}>#{selectedDriver.number}</span>
                </div>
                <div className={styles.summaryCardSub}>{selectedTeam.name}</div>
                <div className={styles.summaryCardExtra}>
                  <Zap size={14} aria-hidden="true" /> {selectedTeam.engineManufacturer} ({selectedTeam.horsepower} CV)
                </div>
              </div>

              <div className={styles.selectedSummaryCard} style={{ borderLeft: '4px solid #e10600' }}>
                <span className={styles.summaryCardBadge} style={{ color: '#e10600' }}>CIRCUITO SELECCIONADO</span>
                <div className={styles.summaryCardMain}>
                  <FlagIcon country={selectedCircuit.country} emoji={selectedCircuit.countryFlag} size={16} />
                  <span>{selectedCircuit.name}</span>
                </div>
                <div className={styles.summaryCardSub}>{selectedCircuit.officialGpName} · {selectedCircuit.country}</div>
                <div className={styles.summaryCardExtra} style={{ color: '#ffd700', background: 'rgba(255,215,0,0.1)' }}>
                  <Flag size={14} aria-hidden="true" /> {selectedCircuit.totalLaps} Vueltas · {selectedCircuit.direction === 'clockwise' ? 'Horario' : 'Antihorario'}
                </div>
                <div className={styles.summaryTrack}>
                  <img 
                    src={`${import.meta.env.BASE_URL}circuits/minimal/${selectedCircuit.svgFile}`} 
                    alt={selectedCircuit.name} 
                    style={{ maxHeight: '100%', maxWidth: '100%' }} 
                  />
                </div>
              </div>
            </div>
          </div>

          {/* R01: perfil de reglas con el que se correrá */}
          <div className={styles.rulesProfile} title={getRuleSet(DEFAULT_RULE_SET_ID).id}>
            Reglas: <strong>{rulesLabel ?? getRuleSet(DEFAULT_RULE_SET_ID).label}</strong>
          </div>

          {onSelectFormat && (
            <RaceFormatSelect className={styles.rulesProfile} value={raceFormat ?? 'directo'} onChange={onSelectFormat} sprintAvailable={sprintAvailable} />
          )}
          {/* [T4.12] En la carrera de temporada el tiempo se sortea: se enseña la previsión. [UX3] En carrera libre se
              elige solo con el modo desarrollador; sin él también se sortea y se enseña la previsión. */}
          {(nextRound && !freeRace) || !onSelectWeather ? (
            <WeatherOutlook className={styles.rulesProfile} rainProbabilityPercent={selectedCircuit.rainProbabilityPercent} />
          ) : onSelectWeather && (
            <WeatherScenarioSelect className={styles.rulesProfile} value={weatherScenarioId ?? 'seco'} onChange={onSelectWeather} />
          )}

          <button className={styles.launchBigButton} onClick={onStartRace}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Play size={18} fill="#ffffff" aria-hidden="true" />
              <span>ENTRAR A PISTA</span>
            </div>
            <span className={styles.launchSub}>{mode === 'free' ? 'Carrera libre: no cuenta para ninguna partida' : freeRace ? 'Carrera libre: no cuenta para la temporada'
              : nextRound ? `${raceFormat === 'sprint' ? 'Clasificación sprint y sprint' : nextRound.sprintDone ? 'Clasificación y Gran Premio' : 'Empezar el Gran Premio'} · ronda ${nextRound.round} de ${totalRounds}`
              : 'Empezar el Gran Premio'}</span>
          </button>
        </div>
      </div>
      )}
    </div>
  );
};
