import React, { useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from 'react';

import { planOrders, type CarPlan } from './utils/racePlan';
import { isFirstRunDone } from './settings/firstRun';
import { browserSettingsStorage, readRaceView } from './settings/graphics';
import { markPresented, presentationKey, readPresentationOn, shouldPresent, wasPresented, writePresentationOn } from './settings/presentation';
import { readAccidentLevel } from './settings/accidents';
import { readPreRaceOn } from './settings/preRace';
import { readCurtainsOn } from './settings/curtains';
import { carLivery } from './data/liveries';
import { championCurtain, curtainDue, gpCurtain, winnerCurtain, type CurtainCar } from './simulation/Curtains';
import { curtainStage, loadCurtainScreen } from './state/curtainStage';
import { CurtainHost } from './components/CurtainHost';
import { firstCornerT, gridFacts, interviewCaption, intervieweeFor, interviewLines, preRaceScript, preRaceShown, type GridFacts, type InterviewLine } from './simulation/PreRace';
import { radioModel, startRadioShown } from './simulation/StartRadio';
import type { StartRadioChoice } from './components/StartRadioScreen';
import type { StartMode, WarmMode } from './simulation/StartDecisions';
import { prefetchPreRacePack } from './scene3d/preRacePack';
import { createPreRaceRun, type PreRaceRun } from './scene3d/preRaceRun';
import { LeaveRaceDialog } from './components/LeaveRaceDialog';
import { ResumeRaceBanner } from './components/ResumeRaceBanner';
import { saveFreeRace, loadFreeRace, clearFreeRace, resumeSummary, type FreeRaceResume } from './simulation/RaceResume';
import { afterLeaving, useLeaveGuard } from './utils/leaveRace';
import { menuPause } from './utils/menuPause';
import { MAX_RACE_SPEED, pauseSavedRace, raceKeySpeed } from './utils/raceSpeeds';
import { MULTIPLAYER_LIMITS } from './engine/limits';
import { LapCounter } from './components/LapCounter';
import { defaultPlayerLivery, withPlayerLivery, withSponsors } from './data/playerLivery';
import { identityAccent, renameTeam, shortNameOf, withIdentity } from './data/teamIdentity';
import type { TeamIdentity } from './data/teamIdentity';
import { RotateNotice } from './components/RotateNotice';
import { seasonPresentation } from './data/presentation';
import { evolveForm, teamFormFor } from './data/seasons';
import styles from './App.module.css';
import { RaceTabs, raceLayout, mobileRaceView } from './components/RaceTabs';
import { LapStrip } from './components/LapStrip';
import { FreeRaceWizard } from './components/FreeRaceWizard';
import { applyFreeLaps, firstDriverOf, freeLaps, type FreeDistance } from './freeRace/freeRace';
import { StintTimeline } from './components/StintTimeline';
import { QualifyingLive } from './components/QualifyingLive';

import { SpyPanel } from './components/SpyPanel';
import { AUDIO_LEVELS, AUDIO_LEVEL_LABEL, AUDIO_STORAGE_KEY, AudioEngine, parseAudioLevel } from './audio/AudioEngine';
import { soundCredits, soundsBetween } from './audio/sounds';
import { MUSIC_LEVELS, MUSIC_STORAGE_KEY, musicLoader, musicScene, parseMusicLevel } from './audio/music';
import type { AudioSnapshot } from './audio/sounds';
import { connectRadioAudio } from './radio/voice/runtime';
import { engineerPoint, hireStaff, staffEffects } from './simulation/Staff';
import { canSpy, runSpy, settleSpy } from './simulation/Spy';
import type { SpyLevel } from './simulation/Spy';
import { allSetups, practiceLifeFactors, practiceTyres, remainingSessions, runPracticeSession, sessionsDone, withSpyPace } from './simulation/Practice';
import type { PlanSuggestion, PracticeProgram, PracticeResult, SlickCompound } from './simulation/Practice';
import { streamSeed } from './simulation/Random';
import { advanceAutoRace, startAutoRace } from './simulation/AutoRace';

/** Paso fijo del motor en una carrera que se ve (s). */
const RACE_STEP_SEC = 0.02;
/** [V8] Milisegundos seguidos que el motor corre una carrera simulada antes de dejar respirar a la página. */
const AUTO_RACE_CHUNK_MS = 40;
const AUTO_RACE_HIDDEN_CHUNK_MS = 800;
import type { RaceTab } from './components/RaceTabs';
import { RaceSimulation } from './simulation/RaceSimulation';
// [N3] La carrera corre detrás de un enlace (Worker) y la pantalla lee sus vistas de los almacenes.
import { raceStore, useRace } from './state/raceStore';
import { roomStore } from './state/roomStore';
import { linkStore } from './state/linkStore';
import { RaceSession, rosterOf as raceRosterOf } from './engine/RaceSession';
import { LocalLink, WorkerLink } from './engine/LocalLink';
import { carViews } from './engine/raceCars';
import type { EngineOrder } from './engine/EngineHost';
import type { RaceConfig } from './engine/engineCore';
import type { FastView } from './engine/RaceView';
import type { RainForecast } from './simulation/WeatherForecast';
import type { WallProposal } from './simulation/Wall';
import { Camera } from './renderer/Camera';
import { RaceCanvas } from './components/RaceCanvas';
import { SpeedControls } from './components/SpeedControls';
import { StartLights } from './components/StartLights';
import { RaceHeader } from './components/RaceHeader';
import { Leaderboard } from './components/Leaderboard';
import { BottomTelemetryDock } from './components/BottomTelemetryDock';
// [UX1] Ajustes fuera del paquete principal.
const SettingsScreen = lazy(() => import('./components/SettingsScreen'));
// [MJ10, 20/11/2026] La primera configuración (gráficos y radio) solo se carga la primera vez.
const FirstRunScreen = lazy(() => import('./components/FirstRunScreen'));
// [TL5, TL6] El editor de tu librea y la presentación de la temporada llevan three.js: se cargan cuando hacen falta.
const LiveryEditor = lazy(() => import('./components/LiveryEditor'));
const SeasonPresentation = lazy(() => import('./components/SeasonPresentation'));
import { BoxControls } from './components/BoxControls';
import { RightStatsPanel } from './components/RightStatsPanel';
import { PodiumModal } from './components/PodiumModal';
import { HomeScreen } from './components/HomeScreen';
import { CarLoader } from './components/CarLoader';
import { LandingPage } from './components/LandingPage';
import { GameMenuScreen } from './components/GameMenuScreen';
import { RoomFlow } from './components/RoomFlow';
import type { HostStart } from './components/RoomFlow';
import { PauseStatus, SharedRaceEnd } from './components/ClientRace';
import { publishQualifying, SharedRaceHost } from './net/SharedRace';
import { returnToLobby } from './net/Lobby';
import { leaveRoom } from './net/RoomService';
import { codeFromLink } from './net/roomCode';
import { SavesScreen } from './components/SavesScreen';
import { NewCareerScreen } from './components/NewCareerScreen';
import { ChallengeStartScreen } from './components/ChallengeStartScreen';
import { choosePreseason, needsPreseason, preseasonNow, preseasonSeed } from './simulation/Challenge';
import { castVote, challengeLoopholes, exploitLoophole, loopholesAfterGrandPrix, researchLoophole, CHALLENGE_KEY, CHALLENGE_SLOTS, challengeGoals, challengeSeason, challengeSeed, clearLiveKeys, chooseEventCard, closeChallengeSeason, closeDilemma, decideDilemma, newChallenge, perkIds, queueRumors, queueSeasonEvent, wantsOutOf, withPerkMorale, withRebufo, withChronicle, parkLive, parseChallenge, queueDilemma, answerPress, closePress, queuePress, resolvePique, withNewspaper, closeNewspaper, readChallenge, readParked, takeParked, unparkLive } from './simulation/Challenge';
import { dilemmaById, fill, moraleOf } from './simulation/Dilemmas';
import { perkById, perkForm, perkRain, perRound } from './simulation/Perks';
import { ChallengeEventScreen } from './components/ChallengeEventScreen';
import { PreseasonScreen } from './components/PreseasonScreen';
import { shortenFirstProject, withPreseason } from './simulation/Preseason';
import { ChallengeCollectionScreen } from './components/ChallengeCollectionScreen';
import { ChallengeRumorsPanel, ChallengeSillySeason } from './components/ChallengeSillySeason';
import { accountOf, raceTrigger, readFeed, toggleLike } from './simulation/Rebufo';
import type { RebufoVars } from './simulation/Rebufo';
import { RebufoPhone, RebufoStrip } from './components/Rebufo';
import { ChallengeDecisionScreen, type DecisionDriver } from './components/ChallengeDecisionScreen';
import { ChallengePressScreen, type PressQuestionView } from './components/ChallengePressScreen';
import { ChallengeNewspaperScreen } from './components/ChallengeNewspaperScreen';
import { ChallengeKiosk } from './components/ChallengeKiosk';
import { OwnTag } from './components/OwnTag';
import { planCalibration, planCarOf } from './simulation/PlanCalibration';
import type { NewsInput, NewsVars } from './simulation/Newspaper';
import type { NewsKind } from './data/newspaper';
import { fillPress, toneTags } from './simulation/Press';
import { PRESS_TONES, questionById, REPORTERS } from './data/press';
import { goalProgress, readBest, recordBest, strikes } from './simulation/ChallengeBoard';
import { ChallengeBoardPanel } from './components/ChallengeBoardPanel';
import { ChallengeEndScreen } from './components/ChallengeEndScreen';
import { ChallengeChronicleScreen } from './components/ChallengeChronicle';
import type { ChronicleGame } from './components/ChallengeChronicle';
import type { ChallengeInfo, GameKind } from './simulation/Challenge';
import { GameMenu } from './components/GameMenu';
import { HubHome } from './components/HubHome';
import { RoundReportScreen } from './components/RoundReportScreen';
import { ROUND_REPORT_KEY, buildRoundReport, parseRoundReport } from './simulation/RoundReport';
// [PW7] La pantalla del invierno se baja al llegar (con el dibujo del casco, fuera del paquete principal).
const WinterScreen = lazy(() => import('./components/WinterScreen'));
import { HelmetsContext } from './components/HelmetsContext';
import { WINTER_KEY, parseWinter } from './simulation/Winter';
import type { WinterReport } from './simulation/Winter';
import { ageAttributes } from './simulation/Aging';
import type { RoundReport } from './simulation/RoundReport';
import { ATTRIBUTE_LABEL } from './simulation/DriverDevelopment';
import type { AttributeKey } from './simulation/DriverDevelopment';
// [GP1] El fin de semana (sesiones, libres y salida), el diálogo del formato y su columna (objetivo y juegos) se bajan al
// abrirlos, fuera del paquete principal.
const RaceWeekendPanel = lazy(() => import('./components/RaceWeekendPanel'));
const WeekendFormatDialog = lazy(() => import('./components/WeekendFormatDialog'));
const CircuitPresentation = lazy(() => import('./components/CircuitPresentation'));
const WeekendSide = lazy(() => import('./components/WeekendSide'));
// [GP4, 12/12/2026] El plan de carrera se carga aparte (antes de la salida y desde el debrief de los libres).
const RacePlanScreen = lazy(() => import('./components/RacePlanScreen'));
// [GP5, 17/12/2026] La previa en la parrilla (tras el plan, antes del semáforo) se carga aparte; su parrilla viva, también.
const PreRaceScreen = lazy(() => import('./components/PreRaceScreen'));
// [GP6] La radio del ingeniero y el panel de la vuelta de formación, cargados aparte.
const StartRadioScreen = lazy(() => import('./components/StartRadioScreen'));
const FormationPanel = lazy(() => import('./components/FormationPanel'));
// [GP3, 11/12/2026] Los libres sesión a sesión: sus pantallas se cargan aparte.
const PracticePanel = lazy(() => import('./components/PracticePanel'));
const PracticeSession = lazy(() => import('./components/PracticeSession'));
import managementStyles from './components/Management.module.css';
import { FORMAT_CHOICES, formatLocked, pendingDecisions, practiceShown, weekendSessions, weekendViewOpen } from './simulation/Hub';
import { gpObjective } from './simulation/Board';
import type { HubSection } from './simulation/Hub';
import { DEFAULT_ACCENT, teamAccent } from './data/teamAccents';
import { saveNameFor } from './utils/principal';
import { backTarget } from './utils/screenBack';
import { dropRoomLink, useBackButton, useBackStep } from './utils/useBackButton';
import { CAREER_NAME_KEY, DEFAULT_CAREER_NAME, careerDriver, hasStoredCareer, newCareer } from './simulation/Career';
import RaceFlagsHUD from './components/RaceFlagsHUD';
import { DnfNotificationModal } from './components/DnfNotificationModal';
import { D20LuckModal } from './components/D20LuckModal';
import { RaceMenu } from './components/RaceMenu';
import { LiveAiStatusBadge } from './components/AiStatusBadge';
import { RaceNotices, RaceNotice, RaceNoticeTone } from './components/RaceNotices';
import { OFFICIAL_CIRCUITS } from './data/circuits';
import { buildWeatherScenario, isRainScenario, type WeatherScenarioId } from './data/weatherScenarios';
import { CIRCUIT_WEATHER, browserDevStorage, freeRaceWeather, isDevMode } from './dev/devMode';
import { runQualifying, qualifyingSeed } from './simulation/Qualifying';
import { activeProjects, emptyProgram, installFirst, parseProgram, upgradesFor, PROGRAM_STORAGE_KEY } from './simulation/Development';
import type { DevelopmentProgram } from './simulation/Development';
import { raceSeasonForm, seasonCalendar, seasonForm, seasonRegulation, seasonRounds, seasonYear, withFastestLapPoint, withLegacyYear } from './simulation/Season';
import { setActiveCarYear, setPlayerCarLook, setPlayerCarUpgrades } from './renderer/carModel3d';
import { getRuleSet, DEFAULT_RULE_SET_ID } from './rules/ruleSets';
import { regulationFor, regulationByRuleSet, setActiveRegulation } from './rules/regulations';
import { bigChangeIn, compressForm, FEDERATION, votedRegulation } from './simulation/Federation';
import { afterBigChange, eraLine } from './simulation/CarYear';
import type { MyVote } from './simulation/Federation';
import { ruleChangeById } from './data/federation';
import { ChallengeFederation } from './components/ChallengeFederation';
import { ChallengeLoopholesPanel } from './components/ChallengeLoopholes';
import { LOOPHOLE, loopholePace, withPace } from './simulation/Loopholes';
import { loopholeById } from './data/loopholes';
import { upgradeLevels, UPGRADE_PROJECTS } from './simulation/upgradeParts';
import { calendarView, emptySeason, grandsPrixRun, isSeasonFinale, isSeasonRace, nextRound, parseArchive, parseSeason, racedRounds, roundWeather, settleRace, settleSkip, sprintPending, withWeatherSeed, practiceFor, withPractice, SEASONS_STORAGE_KEY, SEASON_RACES, SEASON_STATE_KEY } from './simulation/Season';
import { COMPOUND_LABEL } from './simulation/TireInventory';
import { carryTyres, isSprintVenue, podiumHomeLabel, sprintLaps, sprintWeekendTyres, weekendTyres } from './simulation/Weekend';
import { quickCars, quickRace } from './simulation/QuickSim';
import type { SeasonState, SeasonSummary, SettledCareer } from './simulation/Season';
import { SeasonEndScreen } from './components/SeasonEndScreen';
import { GridPenaltyNotice } from './components/GridPenaltyNotice';
import { addRace, constructorsChampionship, driverStandings } from './simulation/Championship';
import { raceMilestones, readHistory, recordHistory, seasonMilestones } from './simulation/Chronicle';
import { readTop, readUnlocks, recordTop, recordUnlocks } from './simulation/Unlocks';
import type { ChallengeStart } from './simulation/Unlocks';
import type { ChallengeHistoryEntry } from './simulation/Chronicle';
import { addDistance, refitUsed, applyGridPenalties, emptyComponents, ensureDriver, gridPenaltyLines, hazardFactor, markRaceStart, parseComponents, raceStartGate, COMPONENTS_STORAGE_KEY } from './simulation/ComponentPool';
import type { ComponentState, GridChange, PenaltyLine } from './simulation/ComponentPool';
import type { QualifyingResult } from './simulation/Qualifying';
import { QualifyingResults } from './components/QualifyingResults';
import qualifyingStyles from './components/QualifyingResults.module.css';
import type { RaceFormatId } from './components/RaceFormatSelect';
import { attributesOf, developAfterRace, emptyDevelopment, parseDevelopment, DEVELOPMENT_STORAGE_KEY } from './simulation/DriverDevelopment';
import type { DevelopmentState } from './simulation/DriverDevelopment';
import type { RaceResult } from './simulation/RaceResult';
import { emptyChampionship, parseChampionship, CHAMPIONSHIP_STORAGE_KEY } from './simulation/Championship';
import type { ChampionshipState } from './simulation/Championship';
import { createSnapshot, restoreSnapshot } from './simulation/Snapshot';
import { AUTOSAVE_ID, AUTOSAVE_LABEL, SaveStore, createSave, exportSave, importSave, savedManagement, savedRaceCounts, savedSeason, savedSeasonWithYear, summarize } from './simulation/SaveGame';
import { fixedRoundNet, MANAGEMENT_STORAGE_KEY, parseManagement, startManagement, withHelmet, withPlacedSponsors } from './simulation/Management';
import type { ManagementState } from './simulation/Management';
import { aiDevelopPaying, aiReplaceComponents, buyComponent, buyProject, componentCost, projectCost, projectLeadTime, projectShortfall, raceDamages, refundComponent } from './simulation/Costs';
import { aiInvestFacilities, benchHazard, gainOf, levelOf, maxProjects, simulatorBonus, startWork } from './simulation/Facilities';
import { balanceOf, canSpend, charge, credit, formatMoney, roundForecast } from './simulation/Finance';
import { aiCrewPlans, crewEffect, setCrewPlan } from './simulation/PitCrew';
import { aiSignSponsors, carSponsors, signSponsor } from './simulation/Sponsors';
import type { SaveGame, SlotSummary } from './simulation/SaveGame';
import type { SaveGameMessage } from './components/SaveGamePanel';
import { SetupPanel } from './components/SetupPanel';
import { NEUTRAL_SETUP, normalizeSetup, parcFermeCheck, pitLaneReason, withPitLaneStarts } from './simulation/Setup';
import type { CarSetup } from './simulation/Setup';
import { DRIVERS } from './data/drivers';
import { lineupOf, offerContract, pairOf, rosterOf } from './simulation/Contracts';
import { agreePromotion, reserveOf, setStandIn, signReserve, standInDrivers } from './simulation/Academy';
import type { Driver, Team } from './types/f1';
import { TEAMS } from './data/teams';
import { RaceResultHistory, StartLightState, CarState, RaceFlagState, SafetyCarState, DnfNotification, D20LuckEvent, TrackWeatherState, RejoinEstimate } from './types/f1';
import { RotateCw, ArrowLeft, Camera as CameraIcon, Maximize2, ListOrdered, PanelRight, ZoomIn, ZoomOut } from './icons';
import { WallPanel } from './components/WallPanel';
import { nextAlerts, wallAlerts } from './simulation/Wall';
import type { WallReading } from './simulation/Wall';
import { CAMERA_LABELS as CAMERA_LABELS_3D } from './scene3d/cameras';
import { cameraFor, hasMouse, nextCameraFor } from './scene3d/cameraInput';
import { UNRANKED_POSITION, standingText } from './utils/standing';
import { raceChip } from './utils/raceChip';
// [OF2] Guardar una partida pide al navegador que no borre los datos.
import { ensurePersistent } from './offline/persist';
// [OF3] El aviso de versión nueva no deja actualizar durante una carrera.
import { updateStore } from './offline/updateStore';

// R32: aviso breve al cambiar la bandera (la vuelta a verde solo se anuncia tras una neutralización).
const FLAG_NOTICES: Record<RaceFlagState, [RaceNoticeTone, string, string]> = {
  'green': ['ok', 'Verde', 'Pista libre: se puede adelantar'],
  'yellow': ['warning', 'Amarilla', 'Bandera amarilla en pista'],
  'double-yellow': ['warning', 'Amarilla', 'Doble amarilla: prepararse para parar'],
  'vsc': ['warning', 'VSC', 'Virtual Safety Car: mantener el delta'],
  'sc': ['warning', 'SC', 'Safety Car desplegado'],
  'red': ['danger', 'Roja', 'Bandera roja: carrera detenida'],
};
const NOTICE_MS = 8000;
// [R48] Autoguardado de la carrera en curso (ms reales) y semilla propia de cada carrera.
const AUTOSAVE_MS = 30000;
/** [N3] Cada cuánto se pone al día la copia de la carrera en la pestaña con la del motor (ms reales). */
const MIRROR_SYNC_MS = 5000;
const SAVE_NAME_KEY = 'f1_save_name';
/** [T4.19] En la carrera libre el paddock no enseña nada de la partida: solo piloto, circuito, formato y tiempo. */
const SETUPS_KEY = 'f1_setups';
const newRaceSeed = () => (Math.floor(Math.random() * 0x7fffffff) ^ Date.now()) >>> 0;
const TYRE_WORDS: Record<string, string> = { soft: 'blandos', medium: 'medios', hard: 'duros', intermediate: 'intermedios', wet: 'de lluvia' };
/** [R54] Pilotos que lleva el jugador: los dos del equipo del piloto elegido. */
/** [T4.7] Los dos pilotos del equipo de ese piloto, según la plantilla de la temporada. */
const playerDriverIds = (roster: Record<string, Driver>, driverId: string): string[] => {
  const teamId = (roster[driverId] ?? Object.values(roster)[0]).teamId;
  return Object.keys(roster).filter(id => roster[id].teamId === teamId);
};

// Vista 3D (22/10/2026): sus modos van en el mismo botón (las claves no coinciden con las de la vista 2D).
const CAMERA_LABELS: Record<string, string> = {
  ...CAMERA_LABELS_3D,
  overview: 'General',
  follow: 'Seguimiento',
  cinematic: 'Cinemática',
  onboard: 'A bordo',
  helicopter: 'Helicóptero',
  free: 'Libre',
};

/** [PF8, LCP] `startAt`: la portada la pinta Root antes de cargar el juego; al pulsar «Jugar», App empieza en el menú. */
/** [MD21] El pueblo del circuito para los titulares (Montmeló, Monza, Silverstone…). */
const townOf = (circuitId: string | undefined) => (circuitId ? OFFICIAL_CIRCUITS[circuitId]?.location.split(',')[0] : undefined);
/** [GP1] Objetivo que la junta fija para una ronda de la temporada: siempre el mismo para la misma ronda. */
const roundObjective = (management: ManagementState, season: SeasonState, round: number | null | undefined) =>
  (round ? gpObjective({ teamId: management.playerTeamId, objective: management.board.objective, round, year: seasonYear(season) }) : undefined);

/**
 * [MD21] Lo que una portada de El Pit Diario saca de la partida: la última rueda de prensa del año, la votación (en la
 * de la votación), el rumor del momento o el fichaje, y lo más comentado en Rebufo.
 */
function newsInput(info: ChallengeInfo, kind: NewsKind, year: number, round: number, vars: NewsVars, next: string, extra: { rumor?: string; vote?: NewsInput['vote'] } = {}): NewsInput {
  const press = [...(info.press?.log ?? [])].reverse().find(record => record.year === year)?.headline;
  const rumor = extra.rumor ?? [...(info.rumors ?? [])].reverse().find(r => r.year === year)?.text;
  const top = [...(info.feed?.posts ?? [])].slice(0, 24).filter(post => post.author !== 'equipo').sort((a, b) => b.likes - a.likes)[0];
  return { kind, year, round, vars, next, ...(press ? { press } : {}), ...(rumor ? { rumor } : {}), ...(extra.vote ? { vote: extra.vote } : {}),
    ...(top ? { comment: { handle: top.handle, text: top.text, likes: top.likes } } : {}) };
}

const reducedMotion = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

export const App: React.FC<{ startAt?: 'menu' }> = ({ startAt }) => {
  // Piloto y Circuito seleccionados
  const [selectedDriverId, setSelectedDriverId] = useState<string>('alonso');
  // [R51] El paddock abre con el circuito del Gran Premio que toca en la temporada.
  const [selectedCircuitId, setSelectedCircuitId] = useState<string>(() => {
    try {
      return nextRound(parseChampionship(localStorage.getItem(CHAMPIONSHIP_STORAGE_KEY)), parseSeason(localStorage.getItem(SEASON_STATE_KEY)))?.circuitId ?? 'barcelona';
    } catch { return 'barcelona'; }
  });

  // [R02] Paso fijo de 20 ms simulados: mismo resultado sea cual sea el FPS o la velocidad.
  // [T4.12] Con agua en la salida, cada coche elige su neumático (los del jugador reciben la propuesta en la parrilla).
  const simulation = useMemo(() => { const sim = new RaceSimulation(selectedCircuitId); sim.setFixedStep(RACE_STEP_SEC); sim.autoStartTyres = true; sim.seededPreparation = true; sim.autoTeamOrders = true; sim.accidentsFor = () => readAccidentLevel(browserSettingsStorage()); return sim; }, []);
  const camera = useMemo(() => new Camera(), []);

  // Vista actual: 'landing', 'home' o 'race'
  // [T4.19] Tras la portada va el menú de partidas; de él salen la carrera profesional y la carrera libre.
  // [N7] Un enlace de invitación (?sala=CÓDIGO) abre directamente la pantalla de unirse a esa sala.
  const [linkedRoom, setLinkedRoom] = useState<string | null>(() => (typeof location === 'undefined' ? null : codeFromLink(location.href)));
  const [firstRunDone, setFirstRunDone] = useState(() => isFirstRunDone(browserSettingsStorage()));
  const [currentView, setCurrentView] = useState<'landing' | 'menu' | 'settings' | 'saves' | 'new' | 'home' | 'race' | 'report' | 'room' | 'desafio' | 'vitrina' | 'cronica'>(() => (linkedRoom ? 'room' : startAt ?? 'landing'));
  const [roomIntent, setRoomIntent] = useState<'create' | 'join'>('join');
  // [N8] Carrera compartida del anfitrión: la sala y su transporte (desde «Empezar» hasta salir de la carrera).
  const sharedRef = useRef<HostStart | null>(null);
  const sharedHostRef = useRef<SharedRaceHost | null>(null);
  const [sharedPending, setSharedPending] = useState<HostStart | null>(null);
  /** [N9] «Otra carrera»: la sala abierta a la que vuelve el anfitrión. */
  const [resumeRoom, setResumeRoom] = useState<HostStart | null>(null);
  // [T4.20] Informe de la última ronda: se guarda hasta que se pulsa «Continuar», así que al reabrir se ve de nuevo.
  const [roundReport, setRoundReport] = useState<RoundReport | null>(() => { try { return parseRoundReport(localStorage.getItem(ROUND_REPORT_KEY)); } catch { return null; } });
  const showRoundReport = useCallback((report: RoundReport | null) => {
    setRoundReport(report);
    try { if (report) localStorage.setItem(ROUND_REPORT_KEY, JSON.stringify(report)); else localStorage.removeItem(ROUND_REPORT_KEY); } catch (e) { console.error(e); }
  }, []);
  // [T4.11] Informe del invierno: se guarda hasta que se confirma, así que al reabrir el juego se vuelve a ver.
  // [TL5] Editor de tu librea: al crear la carrera profesional o desde la pretemporada.
  const [liveryEditor, setLiveryEditor] = useState<'new' | 'winter' | null>(null);
  // [MD21] Una portada de la hemeroteca abierta desde el quiosco.
  const [newsReopen, setNewsReopen] = useState<string | null>(null);
  // [TL6] Al crear la carrera, después de tu librea, la presentación de la temporada.
  const [openingPresentation, setOpeningPresentation] = useState(false);
  // [PW5] Tras tu livery sale solo tu coche; «Ver la presentación» enseña los 10.
  const [allCars, setAllCars] = useState(false);
  const [winter, setWinter] = useState<WinterReport | null>(() => { try { return parseWinter(localStorage.getItem(WINTER_KEY)); } catch { return null; } });
  const showWinter = useCallback((report: WinterReport | null) => {
    setWinter(report);
    try { if (report) localStorage.setItem(WINTER_KEY, JSON.stringify(report)); else localStorage.removeItem(WINTER_KEY); } catch (e) { console.error(e); }
  }, []);
  /** Carrera profesional o carrera libre (que no toca ninguna partida). */
  const [mode, setMode] = useState<'career' | 'free'>('career');
  /** Hay una partida en curso en el navegador (también una anterior al menú de partidas). */
  const [careerActive, setCareerActive] = useState(() => { try { return hasStoredCareer(localStorage); } catch { return false; } });

  // [T4.14] Para avisar desde el bucle que lee el motor, definido antes que los avisos.
  const noticeRef = useRef<(tone: 'info' | 'warning' | 'danger', tag: string, text: string) => void>(() => {});
  // Coche seleccionado expresamente en pista
  const [selectedCarId, setSelectedCarId] = useState<number | null>(null);

  // Paneles: posiciones visibles; el detalle del coche se abre bajo demanda.
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(true);
  const [detailOpen, setDetailOpen] = useState(false);
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);
  // [V2] En móvil la pista ocupa la pantalla y posiciones, muro y detalle van en pestañas inferiores.
  const [raceTab, setRaceTab] = useState<RaceTab>('pista');

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Camera mode
  const [cameraMode, setCameraMode] = useState<string>('overview');

  // [R21] Campeonato acumulado (resultados finales), guardado en el navegador
  const [championship, setChampionship] = useState<ChampionshipState>(() => {
    try { return parseChampionship(localStorage.getItem(CHAMPIONSHIP_STORAGE_KEY)); } catch { return emptyChampionship(); }
  });
  const saveChampionship = useCallback((next: ChampionshipState) => {
    setChampionship(next);
    try { localStorage.setItem(CHAMPIONSHIP_STORAGE_KEY, JSON.stringify(next)); } catch (e) { console.error(e); }
  }, []);

  // [T4.1] Gestión del equipo (dinero), guardada en el navegador con la carrera profesional.
  const [management, setManagement] = useState<ManagementState>(() => {
    const teamId = (DRIVERS[selectedDriverId] ?? DRIVERS.alonso).teamId;
    try {
      return withPlacedSponsors(parseManagement(localStorage.getItem(MANAGEMENT_STORAGE_KEY), teamId, parseArchive(localStorage.getItem(SEASONS_STORAGE_KEY)).length + 1, newRaceSeed()));
    } catch { return startManagement(teamId, 1, newRaceSeed()); }
  });
  const saveManagement = useCallback((next: ManagementState) => {
    // [PW5] Tu livery lleva siempre los patrocinadores firmados en su sitio (se colocan solos por lo que pagan).
    const placed = withPlacedSponsors(next);
    setManagement(placed);
    try { localStorage.setItem(MANAGEMENT_STORAGE_KEY, JSON.stringify(placed)); } catch (e) { console.error(e); }
  }, []);
  // [T4.7] Plantilla de la temporada: cada piloto con el equipo de su contrato. La carrera libre usa la de partida.
  // [T4.8] Si un reserva sustituye a un titular en la próxima ronda, ese asiento lleva su nombre, su código y su nivel.
  const roster = useMemo(() => (mode === 'career' ? { ...rosterOf(management.contracts), ...standInDrivers(management.academy) } : DRIVERS), [mode, management.contracts, management.academy]);
  const [contractMessage, setContractMessage] = useState<string | null>(null);
  const [reserveMessage, setReserveMessage] = useState<string | null>(null);
  // [T4.19] En la carrera profesional el jugador lleva a los pilotos de su equipo: el piloto seguido es uno de ellos.
  useEffect(() => {
    if (mode === 'career') setSelectedDriverId(driverId => careerDriver(management.playerTeamId, driverId, pairOf(management.contracts, management.playerTeamId)));
  }, [mode, management.playerTeamId, management.contracts]);
  // [T4.3] El acento del equipo vale en toda la aplicación (también en carrera); en la carrera libre, el neutro.
  useEffect(() => {
    document.documentElement.style.setProperty('--equipo', mode === 'career' ? teamAccent(management.playerTeamId) : DEFAULT_ACCENT);
  }, [mode, management.playerTeamId]);
  // [R45] Atributos y enfoque de los pilotos, guardados en el navegador
  const [development, setDevelopment] = useState<DevelopmentState>(() => {
    try { return parseDevelopment(localStorage.getItem(DEVELOPMENT_STORAGE_KEY)); } catch { return emptyDevelopment(); }
  });
  const saveDevelopment = useCallback((next: DevelopmentState) => {
    setDevelopment(next);
    try { localStorage.setItem(DEVELOPMENT_STORAGE_KEY, JSON.stringify(next)); } catch (e) { console.error(e); }
  }, []);
  /** Mejora que dará la carrera terminada con el resultado actual (se guarda al volver al inicio). */
  const developmentAfter = useCallback((result: RaceResult, laps: number = simulation.totalLaps) => developAfterRace(development, Object.values(mode === 'career' ? rosterOf(management.contracts) : DRIVERS).filter(driver => roster[driver.id]?.code === driver.code), driver => {
    const row = result.rows.find(r => r.driverCode === driver.code);
    return row ? { position: row.position, status: row.status, points: row.points } : undefined;
  }, laps,
  // [T4.4] El simulador de cada equipo puede dar a sus pilotos un punto de mejora extra.
  // [T4.5] Y su ingeniero de carrera, otro (si es mejor que el de la casa).
  driver => simulatorBonus(gainOf(management.facilities, driver.teamId, 'simulador'), laps + development.races, driver.id)
    + engineerPoint(staffEffects(management.staff, driver.teamId).engineerBonus[Math.max(0, pairOf(management.contracts, driver.teamId).indexOf(driver.id)) % 2], laps + development.races, driver.id)),
  [development, simulation, management, roster, mode]);

  // [R19] Componentes de la unidad de potencia de todos los pilotos, guardados en el navegador
  const [components, setComponents] = useState<ComponentState>(() => {
    let state = emptyComponents();
    try { state = parseComponents(localStorage.getItem(COMPONENTS_STORAGE_KEY)); } catch { /* sin almacenamiento */ }
    return Object.keys(DRIVERS).reduce((s, id) => ensureDriver(s, id), state);
  });
  const saveComponents = useCallback((next: ComponentState) => {
    setComponents(next);
    try { localStorage.setItem(COMPONENTS_STORAGE_KEY, JSON.stringify(next)); } catch (e) { console.error(e); }
  }, []);
  // [T4.8] Un piloto nuevo en la parrilla estrena los componentes de su coche.
  useEffect(() => {
    const next = Object.keys(roster).reduce((s, id) => ensureDriver(s, id), components);
    if (next !== components) saveComponents(next);
  }, [roster, components, saveComponents]);
  const [gridChanges, setGridChanges] = useState<GridChange[]>([]);

  // [R18] Programa de desarrollo y temporadas archivadas, guardados en el navegador
  const [program, setProgram] = useState<DevelopmentProgram>(() => {
    try { return parseProgram(localStorage.getItem(PROGRAM_STORAGE_KEY)); } catch { return emptyProgram(); }
  });
  const saveProgram = useCallback((next: DevelopmentProgram) => {
    setProgram(next);
    try { localStorage.setItem(PROGRAM_STORAGE_KEY, JSON.stringify(next)); } catch (e) { console.error(e); }
  }, []);
  const [seasonArchive, setSeasonArchive] = useState<SeasonSummary[]>(() => {
    try { return parseArchive(localStorage.getItem(SEASONS_STORAGE_KEY)); } catch { return []; }
  });
  // [MD1] Semilla del Desafío activo: si la hay, la partida activa del navegador es un Desafío (la otra, aparcada).
  // [MD7] Móvil del director abierto.
  const [phoneOpen, setPhoneOpen] = useState(false);
  // [MD8] La crónica que se lee: la de la partida en curso (desde la sede) o las del historial (desde el menú).
  const [chronicleOf, setChronicleOf] = useState<'live' | 'historial'>('live');
  const [challenge, setChallenge] = useState<ChallengeInfo | null>(() => { try { return readChallenge(localStorage); } catch { return null; } });
  const challengeRef = useRef(challenge);
  // [MD17] Con tu identidad en el Desafío, el acento de la aplicación sale de tus colores (va después del de T4.3).
  useEffect(() => {
    if (mode === 'career' && challenge?.identity) document.documentElement.style.setProperty('--equipo', identityAccent(challenge.identity));
  }, [mode, challenge?.identity, management.playerTeamId]);
  const saveChallenge = useCallback((next: ChallengeInfo | null) => {
    challengeRef.current = next;
    setChallenge(next);
    try { if (next) localStorage.setItem(CHALLENGE_KEY, JSON.stringify(next)); else localStorage.removeItem(CHALLENGE_KEY); } catch (e) { console.error(e); }
  }, []);
  const liveKind: GameKind = challenge ? 'desafio' : 'career';
  // [R51] Rondas saltadas de la temporada, si la carrera en curso cuenta para ella, el cierre pendiente de ver y el
  // aviso de sanciones previo a la salida en GP directo.
  const [season, setSeason] = useState<SeasonState>(() => {
    // [TL1] Una temporada guardada antes de TL1 no tiene año: la partida empezó en 2026 y cada temporada cerrada suma uno.
    try { return withLegacyYear(parseSeason(localStorage.getItem(SEASON_STATE_KEY)), parseArchive(localStorage.getItem(SEASONS_STORAGE_KEY)).length); } catch { return emptySeason(); }
  });
  const saveSeason = useCallback((value: SeasonState) => {
    // [MD1] En el Desafío cada temporada lleva la semilla de su año (el tiempo de cada ronda y el coche del año siguiente).
    const next = challengeRef.current ? challengeSeason(value, challengeRef.current.seed) : value;
    setSeason(next);
    try { localStorage.setItem(SEASON_STATE_KEY, JSON.stringify(next)); } catch (e) { console.error(e); }
  }, []);
  const [raceCounts, setRaceCounts] = useState(true);
  const [seasonEnd, setSeasonEnd] = useState<SeasonSummary | null>(null);
  const [penaltyNotice, setPenaltyNotice] = useState<PenaltyLine[]>([]);
  /** Posición del equipo en constructores para calcular su túnel de viento (la de en medio si aún no hay carreras; en pantalla, `standingText`). */
  const constructorsPosition = useCallback((teamId: string) => {
    const index = constructorsChampionship(championship).findIndex(t => t.teamId === teamId || t.teamName === TEAMS[teamId]?.name);
    return index >= 0 ? Math.min(10, index + 1) : UNRANKED_POSITION;
  }, [championship]);

  // [R48] Partidas guardadas. `raceLive`: hay en el motor una carrera empezada cuyo resultado aún no se ha anotado.
  // [MD1] Cada modo tiene sus ranuras: el almacén es el del modo de la partida activa.
  const storeOf = useCallback((kind: GameKind) => {
    try { return new SaveStore(window.localStorage, kind === 'desafio' ? CHALLENGE_SLOTS : ''); } catch { return null; }
  }, []);
  const saveStore = useMemo(() => storeOf(liveKind), [storeOf, liveKind]);
  const [slots, setSlots] = useState<SlotSummary[]>(() => {
    try { return saveStore ? saveStore.list() : []; } catch { return []; }
  });
  useEffect(() => { try { setSlots(saveStore ? saveStore.list() : []); } catch { setSlots([]); } }, [saveStore]);
  const [saveName, setSaveName] = useState<string>(() => {
    try { return localStorage.getItem(SAVE_NAME_KEY) ?? ''; } catch { return ''; }
  });
  const [saveMessage, setSaveMessage] = useState<SaveGameMessage | null>(null);
  const [raceLive, setRaceLive] = useState(false);
  useEffect(() => { updateStore.getState().setInRace(raceLive || currentView === 'race'); }, [raceLive, currentView]);
  // [LU1] Carrera dejada en pausa al salir con «GPs» (libre o de temporada): la copia de la pestaña se queda como estaba y el
  // inicio ofrece «Volver a la carrera». `freeResume`: la carrera libre guardada que sobrevivió a una recarga de la página.
  const [raceSuspended, setRaceSuspended] = useState(false);
  const suspendedRef = useRef<{ mode: 'free' | 'career'; driverId: string; circuitId: string } | null>(null);
  const [freeResume, setFreeResume] = useState<FreeRaceResume | null>(() => { try { return loadFreeRace(localStorage); } catch { return null; } });
  // [T4.7] El motor forma la parrilla con la alineación de la temporada (nunca con una carrera a medias).
  useEffect(() => {
    if (raceLive || raceSuspended || currentView === 'race') return;
    if (mode === 'career') simulation.setLineup(lineupOf(management.contracts), management.contracts.extra ?? {}, standInDrivers(management.academy));
    else simulation.setLineup({});
    // [TL2] En la carrera profesional, la fuerza y el motor de cada equipo son los del año de la temporada.
    // [TL5] Con tu librea en tu equipo.
    simulation.setTeamForm(mode === 'career' ? withPlayerLivery(seasonForm(season), management.playerTeamId, seasonYear(season), management.livery) : null);
    // [MD14] Con el agarre que han ganado todos los coches desde 2026 (o perdido con un reglamento nuevo).
    if (mode === 'career' && season.era) simulation.setTeamForm(withPlayerLivery(raceSeasonForm(season), management.playerTeamId, seasonYear(season), management.livery));
    // [MD5] En el Desafío, el coche de tu equipo lleva además tus ventajas de ritmo y fiabilidad.
    const raceForm = raceSeasonForm(season), perks = perkIds(challengeRef.current);
    if (mode === 'career' && raceForm && perks.length) simulation.setTeamForm(withPlayerLivery(perkForm(raceForm, perks, management.playerTeamId), management.playerTeamId, seasonYear(season), management.livery));
    // [MD13] Y el ritmo de los agujeros del reglamento que explotas (la mitad si te los han copiado).
    const holes = mode === 'career' && raceForm ? loopholePace(challengeRef.current?.loopholes, seasonRegulation(season).ruleSetId) : 0;
    if (holes && raceForm) simulation.setTeamForm(withPlayerLivery(withPace(perkForm(raceForm, perks, management.playerTeamId), management.playerTeamId, holes), management.playerTeamId, seasonYear(season), management.livery));
    // [MD16] Y en los 4 primeros Grandes Premios, el ritmo y la fiabilidad de la pretemporada.
    const testing = mode === 'career' && raceForm ? preseasonNow(challengeRef.current, seasonYear(season), grandsPrixRun(championship)) : null;
    if (testing && raceForm && (testing.pace || testing.reliability)) simulation.setTeamForm(withPlayerLivery(withPreseason(withPace(perkForm(raceForm, perks, management.playerTeamId), management.playerTeamId, holes), management.playerTeamId, testing), management.playerTeamId, seasonYear(season), management.livery));
    // [TL7] Y el coche, el de ese año (el de 2025 en la carrera libre y el multijugador).
    setActiveCarYear(mode === 'career' ? seasonYear(season) : null);
  }, [simulation, raceLive, raceSuspended, currentView, mode, management.contracts, management.academy, management.playerTeamId, management.livery, season, challenge, championship]);
  // [TL4] Las piezas de las mejoras que lleva cada coche del jugador (solo en la carrera profesional).
  useEffect(() => {
    if (mode !== 'career') { setPlayerCarUpgrades(null); return; }
    const teamId = management.playerTeamId;
    const raceIndex = grandsPrixRun(championship);
    const drivers = Object.values(roster).filter(d => d.teamId === teamId);
    const byDriver = Object.fromEntries(drivers.map(d => [d.id, upgradeLevels(program, teamId, d.id, raceIndex)]));
    // El coche del inicio: el más evolucionado de los dos en cada pieza.
    const home = Object.fromEntries(UPGRADE_PROJECTS.map(k => [k, Math.max(0, ...Object.values(byDriver).map(l => l[k]))])) as Record<typeof UPGRADE_PROJECTS[number], number>;
    setPlayerCarUpgrades({ teamId, byDriver, home });
  }, [mode, management.playerTeamId, championship, roster, program]);
  // [Móvil P2] Y cómo va pintado, para el coche de Desarrollo, de Piezas y de las decisiones.
  useEffect(() => {
    const teamId = management.playerTeamId, year = seasonYear(season);
    const livery = mode === 'career' ? withPlayerLivery(seasonForm(season) ?? teamFormFor(year), teamId, year, management.livery)?.[teamId]?.livery : undefined;
    setPlayerCarLook(livery ? { livery: management.livery ? livery : { ...livery, sponsors: carSponsors(management.sponsors, teamId) }, number: Object.values(roster).find(d => d.teamId === teamId)?.number ?? 1 } : null);
  }, [mode, management.playerTeamId, management.livery, management.sponsors, season, roster]);
  // [T4.19] «Guardado hace X»: la partida se guarda sola con cada cambio; aquí queda cuándo fue el último.
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [clock, setClock] = useState(() => Date.now());
  const firstSave = useRef(true);
  useEffect(() => {
    if (firstSave.current) { firstSave.current = false; return; }
    setSavedAt(Date.now()); setClock(Date.now());
  }, [championship, development, components, program, season, management]);
  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 5000);
    return () => window.clearInterval(timer);
  }, []);
  const autosaveWarned = useRef(false);

  // [R49] Setup de los coches del jugador (por piloto) y el que llevaban en la clasificación (parc fermé).
  const [setups, setSetups] = useState<Record<string, CarSetup>>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SETUPS_KEY) ?? '{}');
      return saved && typeof saved === 'object' ? Object.fromEntries(Object.entries(saved).map(([id, value]) => [id, normalizeSetup(value as Partial<CarSetup>)])) : {};
    } catch { return {}; }
  });
  const saveSetups = useCallback((next: Record<string, CarSetup>) => {
    setSetups(next);
    try { localStorage.setItem(SETUPS_KEY, JSON.stringify(next)); } catch (e) { console.error(e); }
  }, []);
  const [qualifyingSetups, setQualifyingSetups] = useState<Record<string, CarSetup> | null>(null);
  /** Setups de los pilotos del equipo del jugador (los rivales corren con el de referencia). */
  // [T4.13] Programa de cada piloto en los entrenamientos libres (por defecto, buscar el setup).
  const [practicePrograms, setPracticePrograms] = useState<Record<string, PracticeProgram>>({});
  // [GP3] Compuesto de la tanda larga de cada piloto y la sesión de libres que se está viendo (el resumen en pista).
  const [practiceCompounds, setPracticeCompounds] = useState<Record<string, SlickCompound>>({});
  const [practiceView, setPracticeView] = useState<{ round: number; session: number; atEnd: boolean } | null>(null);
  const playerSetups = useMemo(() => {
    return Object.fromEntries(playerDriverIds(roster, selectedDriverId).map(id => [id, normalizeSetup(setups[id])]));
  }, [setups, selectedDriverId, roster]);

  // [R20] Formato del Gran Premio y resultado de la clasificación pendiente de mostrar
  // [R52] En una ronda sprint con el sprint por correr, el paddock propone el fin de semana sprint.
  const [raceFormat, setRaceFormat] = useState<RaceFormatId>(() => {
    try {
      return sprintPending(parseChampionship(localStorage.getItem(CHAMPIONSHIP_STORAGE_KEY)), parseSeason(localStorage.getItem(SEASON_STATE_KEY))) ? 'sprint' : 'directo';
    } catch { return 'directo'; }
  });
  // [GP1] Qué enseña la pestaña Fin de semana en la ronda que toca (el fin de semana o el calendario) y si se está
  // eligiendo el formato.
  const [weekendView, setWeekendView] = useState<{ round: number; open: boolean } | null>(null);
  // [GP2] Presentación del circuito abierta (ronda y circuito).
  const [circuitShow, setCircuitShow] = useState<{ round: number; circuitId: string } | null>(null);
  const [formatAsk, setFormatAsk] = useState(false);
  const [qualifying, setQualifying] = useState<QualifyingResult | null>(null);
  /** [N9] En una carrera compartida, la salida a pista se anuncia al acabar la clasificación (el motor arranca antes). */
  const qualifyingRef = useRef(qualifying);
  qualifyingRef.current = qualifying;
  // [V7] La clasificación recién corrida se ve primero en directo; después (o al saltarla), la tabla de siempre.
  const [qualifyingLive, setQualifyingLive] = useState(false);

  // [R44] Meteorología de la próxima carrera
  const [weatherScenarioId, setWeatherScenarioId] = useState<string>('seco');
  /** [Móvil P2] Carrera libre: el tiempo («según el circuito» o uno elegido) y cuántas vueltas. */
  const [freeWeather, setFreeWeather] = useState<string>(CIRCUIT_WEATHER);
  const [freeDistance, setFreeDistance] = useState<FreeDistance>('completa');
  // [UX3] Modo desarrollador (se enciende en Ajustes): se lee en cada render, así vale al volver de Ajustes.
  const devMode = isDevMode(browserDevStorage());

  // Historial de carreras guardadas
  const [raceHistory, setRaceHistory] = useState<RaceResultHistory[]>(() => {
    try {
      const saved = localStorage.getItem('f1_race_history');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [lightState, setLightState] = useState<StartLightState>(simulation.lightState);
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(simulation.speedMultiplier);
  const [isPaused, setIsPaused] = useState<boolean>(simulation.isPaused);
  const [leaderLap, setLeaderLap] = useState<number>(0);
  const [raceTimeSec, setRaceTimeSec] = useState<number>(0);

  const [fastestLapDriver, setFastestLapDriver] = useState<string | null>(null);
  const [isFinished, setIsFinished] = useState<boolean>(false);
  // [AV5] La ventana del podio espera a que acabe la celebración en el muro (o se salte), con un tope de 15 s.
  const [partyHold, setPartyHold] = useState(false);
  // [AV6] Con la cámara en el muro o en los fuegos, los avisos que tapan la pantalla esperan a que acabe.
  const [partyCut, setPartyCut] = useState(false);
  // [DC6] La repetición que se está viendo; la de tu coche para la carrera.
  const [replay, setReplay] = useState<{ carId: number; own: boolean } | null>(null);
  useEffect(() => {
    if (!isFinished || !partyHold) return;
    const timer = setTimeout(() => setPartyHold(false), 15000);
    return () => clearTimeout(timer);
  }, [isFinished, partyHold]);
  const [podiumCars, setPodiumCars] = useState<CarState[]>([]);
  // [AV7] Cortinillas: la entrada está puesta; la del ganador ya ha salido en esta carrera; la música del final de
  // temporada empieza con la del campeón y sigue hasta acabar el cierre.
  const [entryCurtain, setEntryCurtain] = useState(false);
  const [winnerSeen, setWinnerSeen] = useState(false);
  const [titleMusic, setTitleMusic] = useState<false | 'cortinilla' | 'cierre'>(false);
  /** Se ha visto correr (no se ha abierto ya acabada) y la ha llevado sola el estratega («Simular la carrera»). */
  const sawRunning = useRef(false), autoRan = useRef(false);
  
  const [bestS1, setBestS1] = useState<number | null>(null);
  const [bestS2, setBestS2] = useState<number | null>(null);
  const [bestS3, setBestS3] = useState<number | null>(null);

  // [T4.16] Audio: apagado por defecto; el nivel elegido se guarda en el navegador. Sin una interacción previa no suena
  // nada, se calla con la página oculta o la carrera en pausa y se libera al salir de la carrera.
  const audio = useMemo(() => new AudioEngine(undefined, undefined, import.meta.env.BASE_URL), []);
  const [audioLevel, setAudioLevel] = useState(() => { try { return parseAudioLevel(localStorage.getItem(AUDIO_STORAGE_KEY)); } catch { return 0; } });
  const audioSeen = useRef<AudioSnapshot | null>(null);
  // [IA2] La voz de los pilotos sigue el nivel de sonido y calla cuando calla el audio (pausa, página oculta, fuera de carrera).
  const radioLevel = useRef(0);
  const radioQuiet = useRef(true);
  useEffect(() => connectRadioAudio(id => { audio.play(id); }, () => (radioQuiet.current ? 0 : radioLevel.current)), [audio]);
  useEffect(() => {
    audio.setVolume(AUDIO_LEVELS[audioLevel]);
    radioLevel.current = AUDIO_LEVELS[audioLevel];
    try { localStorage.setItem(AUDIO_STORAGE_KEY, String(audioLevel)); } catch { /* sin almacenamiento */ }
  }, [audio, audioLevel]);
  // [AV3] Música de menú, previa, podio y final de temporada, con su propio volumen (Baja por defecto) por encima del
  // sonido: solo suena con el sonido encendido y tras una interacción, nunca en carrera; el reproductor se carga aparte.
  const music = useMemo(() => musicLoader(import.meta.env.BASE_URL), []);
  const [musicLevel, setMusicLevel] = useState(() => { try { return parseMusicLevel(localStorage.getItem(MUSIC_STORAGE_KEY)); } catch { return 1; } });
  useEffect(() => { try { localStorage.setItem(MUSIC_STORAGE_KEY, String(musicLevel)); } catch { /* sin almacenamiento */ } }, [musicLevel]);
  useEffect(() => {
    const unlock = () => { audio.unlock(); music.unlock(); };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => { window.removeEventListener('pointerdown', unlock); window.removeEventListener('keydown', unlock); audio.dispose(); music.dispose(); };
  }, [audio, music]);

  // Race flags & Safety Car & DNF & Luck D20 state
  const [raceFlagState, setRaceFlagState] = useState<RaceFlagState>('green');
  const [sectorFlags, setSectorFlags] = useState<[RaceFlagState, RaceFlagState, RaceFlagState]>(['green', 'green', 'green']);
  const [safetyCar, setSafetyCar] = useState<SafetyCarState | null>(null);
  const [activeDnf, setActiveDnf] = useState<DnfNotification | null>(null);
  const [activeLuckEvent, setActiveLuckEvent] = useState<D20LuckEvent | null>(null);
  const [weather, setWeather] = useState<TrackWeatherState>(simulation.weather);

  // ── [N3] El motor corre en un Worker (o, sin Worker, en la propia pestaña) y la pantalla de carrera lee sus vistas
  // del almacén. `simulation` queda como copia en la pestaña: con ella se prepara la carrera (su snapshot arranca el
  // motor) y se cierra la ronda; se pone al día con el motor cada pocos segundos, al guardar y al terminar.
  const sessionRef = useRef<RaceSession | null>(null);
  const [engineEpoch, setEngineEpoch] = useState(0);
  /** Vuelve a arrancar el motor desde la copia de la pestaña (antes de la salida, tras cambiar algo en ella). */
  const restartEngine = useCallback(() => setEngineEpoch(n => n + 1), []);
  const raceConfig = useCallback((): RaceConfig => ({
    fixedStepSec: RACE_STEP_SEC, autoStartTyres: simulation.autoStartTyres, seededPreparation: simulation.seededPreparation,
    autoTeamOrders: simulation.autoTeamOrders, luckVariantEnabled: simulation.luckVariantEnabled,
    upgradeTradeoffs: { ...(simulation as unknown as { upgradeTradeoffs: Record<string, number> }).upgradeTradeoffs },
  }), [simulation]);
  /** Manda una orden al motor de la carrera en curso; se resuelve con su acuse. */
  const sendOrder = useCallback((order: EngineOrder) => sessionRef.current?.order(order) ?? Promise.resolve({ ok: false, reason: 'Sin carrera en marcha' }), []);
  /** Pone la copia de la pestaña al día con el motor (para guardar o cerrar la ronda). */
  const syncFromEngine = useCallback(async () => {
    const session = sessionRef.current;
    if (!session) return;
    const snapshot = await session.save();
    if (snapshot && sessionRef.current === session) restoreSnapshot(simulation, snapshot);
  }, [simulation]);
  const syncFromEngineRef = useRef(syncFromEngine);
  useEffect(() => { syncFromEngineRef.current = syncFromEngine; }, [syncFromEngine]);

  // Lo que llega del motor: la vista lenta y las de los equipos al momento; la rápida, como mucho 10 veces por segundo
  // (la pista la lee aparte, a su ritmo).
  const slowView = useRace(state => state.slow);
  const teamViews = useRace(state => state.teams);
  const raceRoster = useRace(state => state.roster);
  const [fastSample, setFastSample] = useState<FastView | null>(null);
  useEffect(() => {
    let last = 0;
    return raceStore.subscribe(state => {
      const now = performance.now();
      if (state.fast && state.fast !== fastSample && now - last >= 100) { last = now; setFastSample(state.fast); }
    });
  }, []);
  const viewCars = useMemo(() => carViews({ roster: raceRoster, fast: fastSample, slow: slowView, teams: teamViews, circuitId: simulation.circuitId }), [raceRoster, fastSample, slowView, teamViews, simulation.circuitId]);
  // Hasta que llega la primera vista se enseña la copia de la pestaña (la parrilla preparada).
  const cars = viewCars.length && slowView ? viewCars : simulation.cars;
  const ownView = useCallback((carId: number) => Object.values(teamViews).flatMap(team => team.cars).find(car => car.id === carId), [teamViews]);
  const dismissedDnf = useRef<string | null>(null);
  const dismissedLuck = useRef<string | null>(null);
  const podiumIdsRef = useRef('');

  useEffect(() => {
    const slow = slowView;
    if (!slow) return;
    setLightState(slow.light as StartLightState);
    setSpeedMultiplier(slow.speed);
    setIsPaused(slow.paused);
    setLeaderLap(slow.lap);
    setRaceTimeSec(slow.t);
    if (!slow.finished) sawRunning.current = true;
    setIsFinished(slow.finished);
    // [N10] Tolerante a fotos incompletas (por el respaldo llegaban sin los campos vacíos y esto tiraba la aplicación).
    setBestS1(slow.bestSectors?.[0] ?? null);
    setBestS2(slow.bestSectors?.[1] ?? null);
    setBestS3(slow.bestSectors?.[2] ?? null);
    setCameraMode(camera.view3d ? camera.mode3d : camera.currentMode);
    setRaceFlagState(slow.flag as RaceFlagState);
    if (Array.isArray(slow.sectorFlags)) setSectorFlags(slow.sectorFlags as [RaceFlagState, RaceFlagState, RaceFlagState]);
    setSafetyCar(slow.safetyCar?.isDeployed ? {
      isDeployed: true, mode: slow.safetyCar.mode as SafetyCarState['mode'], phase: (slow.safetyCar.phase ?? undefined) as SafetyCarState['phase'],
      lapCount: slow.safetyCar.lapCount, targetLaps: slow.safetyCar.targetLaps, triggerReason: slow.safetyCar.reason,
      progress: 0, trackT: 0, currentSpeedKmh: 0, deployedAtRaceTime: 0,
    } : null);
    setActiveDnf(slow.dnf && slow.dnf.id !== dismissedDnf.current ? slow.dnf : null);
    const luck = slow.luck as D20LuckEvent | null;
    setActiveLuckEvent(luck && luck.id !== dismissedLuck.current ? luck : null);
    // [T4.14] Órdenes de equipo cumplidas (las propias y las de los rivales): cada una, un aviso.
    for (const text of raceStore.getState().takeNotices()) noticeRef.current('info', 'Órdenes', text);
    if (slow.weatherState) setWeather(slow.weatherState as TrackWeatherState);
    // [T4.16] Lo que ha cambiado desde la lectura anterior, en sonidos (solo los coches del jugador dan radio y pistola).
    const mine = Object.values(raceStore.getState().teams).flatMap(team => team.cars);
    const heard: AudioSnapshot = {
      lightState: slow.light as StartLightState, flag: slow.flag as RaceFlagState, finished: slow.finished,
      wallMessages: mine.reduce((sum, car) => sum + (car.proposals?.length ?? 0), 0),
      servicing: mine.filter(car => car.pit.isPitting && car.pit.currentStopTimer > 0 && car.pit.currentStopTimer < car.pit.stopDuration).length,
    };
    for (const sound of soundsBetween(audioSeen.current, heard)) audio.play(sound);
    audioSeen.current = heard;
    // El podio solo se repone si cambia (repintarlo cada segundo reiniciaría su animación).
    const podiumIds = slow.podiumIds ?? [];
    if (slow.finished && podiumIds.join(',') !== podiumIdsRef.current) {
      podiumIdsRef.current = podiumIds.join(',');
      const state = raceStore.getState();
      const built = carViews({ roster: state.roster, fast: state.fast, slow, teams: state.teams });
      setPodiumCars(podiumIds.map(id => built.find(car => car.id === id)).filter((car): car is CarState => Boolean(car)));
    }
    if (slow.fastestLap) setFastestLapDriver(slow.fastestLap.driverName);
  }, [slowView, camera, audio]);

  const handleSelectCar = useCallback((carId: number | null) => {
    setSelectedCarId(carId);
    // Seleccionar remarca al piloto, abre el detalle y lleva la cámara a él (DC3, RaceCanvas). En el móvil, desde los tiempos se
    // pasa a la pista para verlo; sus datos quedan en «Detalle». En el muro no se cambia de pestaña: se está dando órdenes.
    if (carId !== null) {
      setDetailOpen(true);
      setRaceTab(tab => (tab === 'tiempos' ? 'pista' : tab));
    } else {
      setDetailOpen(false);
    }
  }, []);

  // R32: herramientas de prueba (menú de carrera). Conservan su efecto anterior.
  const handleSafetyCarTest = useCallback(() => {
    // [Q14] Sale de su garaje en el pit lane, como en carrera; si ya está fuera, se retira por el pit lane.
    void sendOrder({ kind: 'devSafetyCar' });
  }, [sendOrder]);

  const handleRedFlagTest = useCallback(() => {
    // Escoger coche al azar
    const runningCars = (raceStore.getState().slow?.cars ?? []).filter(c => c.status === 'running');
    if (runningCars.length === 0) return;
    const randomCar = runningCars[Math.floor(Math.random() * runningCars.length)];
    const failureTypes = ['💥 ACCIDENTE GRAVE', '🔥 INCENDIO MOTOR', '💥 CHOQUE MÚLTIPLE'];
    // [R26] Bandera roja por el procedimiento real de R12 (sin marcar paradas a mano). [N3] Lo hace el motor.
    void sendOrder({ kind: 'devRedFlag', crashCarId: randomCar.id, reason: failureTypes[Math.floor(Math.random() * failureTypes.length)] });
  }, [sendOrder]);

  /** Cuándo siguió la carrera al cerrar un menú: el toque que lo cierra sobre «Reanudar» no la vuelve a parar. */
  const menuResumedAt = useRef(-Infinity);
  const handleSpeedChange = useCallback((speed: number) => {
    if (speed === 0 && performance.now() - menuResumedAt.current < 400) return;
    // [N3] La velocidad la cambia el motor; el botón responde al momento y la vista lenta lo confirma.
    void sendOrder(speed === 0 ? { kind: 'pause', paused: true } : { kind: 'speed', value: speed });
    if (speed === 0) setIsPaused(true);
    else { setSpeedMultiplier(speed); setIsPaused(false); }
  }, [sendOrder]);
  /** [Móvil P0] Elegir velocidad (botones y teclas 1 a 4): en pausa solo la cambia; se sigue con el botón de reanudar. */
  const handleSpeedPick = useCallback((speed: number) => {
    void sendOrder({ kind: 'speed', value: speed, keepPaused: true });
    setSpeedMultiplier(speed);
  }, [sendOrder]);

  // [Q18] Callbacks estables del modal D20; aplicar es idempotente en el motor por ID de evento.
  const handleApplyLuckReward = useCallback((eventId: string) => {
    void sendOrder({ kind: 'luckReward', eventId });
  }, [sendOrder]);
  // [R26] Variante D20: preferencia guardada en el navegador.
  const [luckVariantEnabled, setLuckVariantEnabled] = useState<boolean>(() => {
    try { return localStorage.getItem('f1_d20_variant') !== 'off'; } catch { return true; }
  });
  useEffect(() => {
    simulation.luckVariantEnabled = luckVariantEnabled;
    void sendOrder({ kind: 'luckVariant', enabled: luckVariantEnabled });
  }, [simulation, luckVariantEnabled, sendOrder]);
  const handleToggleLuckVariant = useCallback(() => {
    setLuckVariantEnabled(value => {
      try { localStorage.setItem('f1_d20_variant', value ? 'off' : 'on'); } catch (e) { console.error(e); }
      return !value;
    });
  }, []);

  const handleDismissLuckEvent = useCallback(() => {
    dismissedLuck.current = activeLuckEventRef.current?.id ?? null;
    void sendOrder({ kind: 'luckClear' });
    setActiveLuckEvent(null);
  }, [sendOrder]);

  // [MJ11, 20/11/2026] El plan de carrera se abre antes de la vuelta de formación (no al simular el Gran Premio): «A la parrilla»
  // manda el plan de cada coche al motor y da la salida.
  const [planOpen, setPlanOpen] = useState(false);
  // [GP4] El plan de carrera abierto desde el debrief de los libres, para verlo y guardarlo antes de la clasificación.
  const [planPreview, setPlanPreview] = useState(false);
  const autoStartingRef = useRef(false);

  const handleResetRace = useCallback(() => {
    // [R48] Carrera nueva, semilla nueva: reiniciar no repite la anterior.
    simulation.setSeed(newRaceSeed());
    simulation.initRace();
    clearFreeRace(localStorage);
    camera.resetToFullTrack();
    setSelectedCarId(null);
    setDetailOpen(false);
    clearNotices();
    setLightState('idle');
    setIsFinished(false);
    setWinnerSeen(false);
    // [MJ11, 20/11/2026] Antes de la salida, el plan de carrera.
    setPlanOpen(true);
    // [N3] Carrera nueva: el motor arranca otra vez desde la copia preparada.
    restartEngine();
  }, [simulation, camera, restartEngine]);

  // [R52] El sprint solo se ofrece donde lo hay: en una carrera libre de un circuito sprint o en la ronda sprint de la
  // temporada mientras su sprint no se haya corrido.
  const sprintAvailable = isSprintVenue(selectedCircuitId) && (mode === 'free' || !isSeasonRace(selectedCircuitId, championship, season) || sprintPending(championship, season));
  const effectiveFormat: RaceFormatId = raceFormat === 'sprint' && !sprintAvailable ? 'clasificacion' : raceFormat;

  const handleStartRaceFromHome = useCallback(() => {
    // [R48] Cada carrera lleva su semilla (se guarda con ella): cargarla da siempre la misma continuación.
    // [MD1] En el Desafío, la de esa ronda sale de la semilla de la partida.
    const challengeRound = challengeRef.current && mode === 'career' && isSeasonRace(selectedCircuitId, championship, season) ? nextRound(championship, season) : null;
    const raceSeed = challengeRef.current && challengeRound
      ? challengeSeed(challengeRef.current.seed, `carrera-${seasonYear(season)}-${challengeRound.round}-${effectiveFormat === 'sprint' ? 'sprint' : 'gp'}`)
      : newRaceSeed();
    simulation.setSeed(raceSeed);
    // [T4.19] Una carrera libre no es de ninguna partida: ni se autoguarda ni borra el autoguardado.
    setRaceLive(mode === 'career');
    // [LU1] Carrera nueva: la que quedó en pausa (o guardada antes de recargar) deja de ofrecerse.
    suspendedRef.current = null;
    setRaceSuspended(false);
    clearFreeRace(localStorage);
    setFreeResume(null);
    setSaveMessage(null);
    autosaveWarned.current = false;
    if (saveStore && mode === 'career') { saveStore.remove(AUTOSAVE_ID); setSlots(saveStore.list()); }
    simulation.setDriverAttributes(development.attributes);
    // [R49] Setup del jugador antes de clasificar; nadie sale desde el pit lane hasta que lo decida el parc fermé.
    const practice = mode === 'career' && isSeasonRace(selectedCircuitId, championship, season) ? practiceFor(season, nextRound(championship, season)?.round) : null;
    simulation.setCarSetups({ ...practice?.rivalSetups, ...playerSetups });
    simulation.setPitLaneStarters([]);
    // [R52] Fin de semana sprint: primero la clasificación sprint y el sprint (100 km, sin paradas obligatorias);
    // el Gran Premio de esa ronda se corre después con los neumáticos que queden.
    const format = effectiveFormat, sprintRace = format === 'sprint';
    const seasonRace = mode === 'career' && isSeasonRace(selectedCircuitId, championship, season);
    simulation.setRaceFormat(sprintRace ? 'sprint' : 'gp');
    // [MD11, 28/11/2026] El reglamento del año en la carrera profesional y el Desafío; la carrera libre, el de siempre.
    simulation.setRuleSet(getRuleSet(mode === 'career' ? regulationFor(seasonYear(season)).ruleSetId : DEFAULT_RULE_SET_ID));
    // [MD12] En el Desafío desde 2027, el reglamento que ha votado la federación para la temporada.
    if (mode === 'career' && season.rules) simulation.setRuleSet(getRuleSet(season.rules));
    setActiveRegulation(regulationByRuleSet(simulation.rules.id));
    const weekendNow = season.weekend;
    // [T4.13] Tras los libres, cada piloto llega con los juegos que gastó ya usados.
    simulation.setWeekendTyres(!sprintRace && seasonRace && weekendNow && weekendNow.round === nextRound(championship, season)?.round ? weekendNow.tyres
      : practice && !sprintRace ? practiceTyres(selectedCircuitId, practice.tyreUse) : null);
    setQualifyingSetups(format !== 'directo' ? playerSetups : null);
    simulation.setStartingGrid(null);
    simulation.setCircuit(selectedCircuitId);
    // [Móvil P2] Media carrera o un cuarto, solo en la carrera libre en solitario (el sprint ya es corto).
    if (mode === 'free' && !sharedRef.current && !sprintRace) applyFreeLaps(simulation, freeLaps(simulation.totalLaps, freeDistance));
    // [R20] Con clasificación, la parrilla sale de Q1-Q3 y se enseña antes de formar; el GP directo usa la prefijada.
    const quali = format !== 'directo' ? runQualifying(simulation.qualifyingEntrants(), qualifyingSeed(raceSeed, sprintRace ? 'sprint' : 'gp'), { format: sprintRace ? 'sprint' : 'gp' }) : null;
    if (sprintRace && quali) simulation.setWeekendTyres(sprintWeekendTyres(selectedCircuitId, practice
      ? Object.fromEntries(Object.entries(quali.tyreUse).map(([id, used]) => [id, { ...used, medium: used.medium + (practice.tyreUse[id]?.medium ?? 0), soft: used.soft + (practice.tyreUse[id]?.soft ?? 0) }]))
      : quali.tyreUse));
    // [R19] Antes de salir: la IA sustituye lo agotado, las unidades sin estrenar cuentan como usadas y sus sanciones
    // recolocan la parrilla (la de la clasificación o la prefijada).
    // [R51] Solo cuenta para la temporada la carrera del circuito que toca; una carrera libre no gasta componentes,
    // no sanciona y no mueve el desarrollo.
    const counts = seasonRace;
    setRaceCounts(counts);
    // Componentes, sanciones y desarrollo son cosa del Gran Premio: el sprint no los mueve.
    const careerRace = counts && !sprintRace;
    const playerTeam = (roster[selectedDriverId] ?? Object.values(roster)[0]).teamId;
    // [T4.2] Los rivales pagan sus componentes y sus proyectos: sin dinero dejan de montar fuera de cupo y de desarrollar.
    const ledgerRound = nextRound(championship, season)?.round ?? SEASON_RACES;
    const rivals = Object.values(roster).filter(d => d.teamId !== playerTeam).map(d => ({ id: d.id, teamId: d.teamId }));
    const replaced = careerRace ? aiReplaceComponents(management, components, rivals, ledgerRound) : { management, components };
    const prepared = replaced.components;
    const started = careerRace ? markRaceStart(prepared) : { state: components, penalties: [] };
    if (careerRace) saveComponents(started.state);
    // [T4.4] El banco de fiabilidad de cada equipo reduce el riesgo de avería por desgaste de sus componentes.
    simulation.setFailureFactors(Object.fromEntries(Object.keys(roster).map(id => [id, benchHazard(hazardFactor(started.state, id), gainOf(management.facilities, roster[id].teamId, 'banco'))])));
    // [R18] La IA desarrolla y monta sus mejoras; cada coche corre con las suyas.
    const raceIndex = grandsPrixRun(championship);
    const aiTeams = [...new Set(Object.values(roster).map(d => d.teamId))].filter(t => t !== playerTeam);
    const paying = careerRace ? aiDevelopPaying(replaced.management, program, aiTeams, raceIndex, Object.fromEntries(aiTeams.map(t => [t, constructorsPosition(t)])), raceIndex + 1,
      teamId => Object.values(roster).find(d => d.teamId === teamId)?.id ?? teamId, ledgerRound) : { management: replaced.management, program };
    const developed = paying.program;
    // [T4.4] Y amplían sus instalaciones si les queda reserva. [T4.6] Sus equipos de boxes eligen el plan de la semana.
    const invested = careerRace ? aiInvestFacilities(paying.management, aiTeams, ledgerRound) : paying.management;
    // [T4.9] Y firman la mejor oferta de patrocinio si tienen un hueco.
    const managed = careerRace ? { ...invested, pitCrews: aiCrewPlans(invested.pitCrews, aiTeams), sponsors: aiSignSponsors(invested.sponsors, aiTeams) } : invested;
    if (careerRace) { saveProgram(developed); saveManagement(managed); }
    // [T4.6] En una carrera de temporada (Gran Premio o sprint) cada coche para con el equipo de boxes de su equipo; en
    // una libre, como siempre.
    simulation.setPitCrews(counts ? Object.fromEntries(Object.entries(managed.pitCrews.teams).map(([teamId, crew]) => [teamId, crewEffect(crew)])) : {});
    simulation.setUpgradeTradeoffs(counts ? Object.fromEntries([...new Set(Object.values(roster).map(d => d.teamId))].map(teamId => [teamId, staffEffects(managed.staff, teamId).tradeoffFactor])) : {});
    simulation.setTechnicalUpgrades(Object.fromEntries(Object.values(roster).map(d => [d.id, upgradesFor(developed, d.teamId, d.id, raceIndex)])));
    const baseGrid = quali ? quali.grid.map(slot => slot.driverId) : simulation.cars.map(c => c.driver.id);
    const penalized = applyGridPenalties(baseGrid, started.penalties);
    if (quali || penalized.moved.length) simulation.setStartingGrid(penalized.order);
    setGridChanges(penalized.moved);
    // [R51] En GP directo las sanciones se avisan antes de la salida (con clasificación ya se ven en su pantalla).
    const gate = raceStartGate(Boolean(quali), penalized.moved);
    setPenaltyNotice(gate === 'aviso-sanciones'
      ? gridPenaltyLines(penalized.moved, started.penalties, id => DRIVERS[id] && { name: `${DRIVERS[id].firstName} ${DRIVERS[id].lastName}`, code: DRIVERS[id].code })
      : []);
    setQualifying(quali);
    // [N9] Carrera compartida con clasificación: todos ven la misma, que calcula el anfitrión.
    const sharedNow = sharedRef.current;
    if (quali && sharedNow) void publishQualifying(sharedNow.db, sharedNow.code, { result: quali, roster: raceRosterOf(simulation), circuitId: simulation.circuitId, weather: sharedNow.weather }).catch(() => {});
    setQualifyingLive(Boolean(quali));
    // [R44] Meteorología ajustada a la duración prevista de la carrera. [T4.12] En una carrera de temporada se sortea
    // con la probabilidad de lluvia del circuito y la semilla de la temporada (la misma ronda da siempre el mismo
    // tiempo); en carrera libre es la elegida en el paddock.
    const weatherRound = seasonRace ? nextRound(championship, season) : null;
    const seededSeason = weatherRound ? withWeatherSeed(season, challengeRef.current ? challengeSeed(challengeRef.current.seed, `temporada-${seasonYear(season)}`) : newRaceSeed()) : season;
    if (seededSeason !== season) saveSeason(seededSeason);
    // [Móvil P2] En carrera libre, el tiempo elegido o el del circuito. [UX3] En una sala solo se elige con el modo desarrollador.
    const chosenWeather = !sharedNow ? freeWeather : isDevMode(browserDevStorage()) ? weatherScenarioId : CIRCUIT_WEATHER;
    const scenarioId = weatherRound ? roundWeather(seededSeason, weatherRound, sprintRace ? 'sprint' : 'gp')
      : freeRaceWeather({ chosen: chosenWeather, rainProbabilityPercent: OFFICIAL_CIRCUITS[selectedCircuitId]?.rainProbabilityPercent ?? 0, seed: newRaceSeed() }) as WeatherScenarioId;
    simulation.setWeatherScenario(buildWeatherScenario(scenarioId, simulation.totalLaps * 90));
    camera.resetToFullTrack();
    setSelectedCarId(null);
    setDetailOpen(false);
    clearNotices();
    setIsFinished(false);
    setCurrentView('race');
    // [MJ11, 20/11/2026] En GP directo, primero el plan de carrera (al simular, la salida va sola).
    if (gate === 'directo') { if (autoRequested.current) simulation.startRaceSequence(); else setPlanOpen(true); }
    // [N3] El motor arranca con la carrera ya preparada.
    restartEngine();
  }, [restartEngine, simulation, camera, selectedCircuitId, weatherScenarioId, freeWeather, freeDistance, development, raceFormat, components, saveComponents, selectedDriverId, program, saveProgram, championship, constructorsPosition, saveStore, playerSetups, season, saveSeason, effectiveFormat, management, saveManagement, mode, roster]);

  /**
   * [T4.13] Entrenamientos libres de la ronda que toca: se resuelven sin pista con las vueltas de referencia del motor en
   * ese circuito. Suman kilómetros a los componentes de todos y dejan anotados los juegos gastados y el setup de los rivales.
   */
  /** [GP3] Los coches de los libres en ese circuito (o los de un equipo), con la vuelta del motor con cada setup posible. */
  const practiceDrivers = useCallback((circuitId: string, teamId?: string) => {
    simulation.setCircuit(circuitId);
    const raceIndex = grandsPrixRun(championship);
    simulation.setTechnicalUpgrades(Object.fromEntries(Object.values(roster).map(d => [d.id, upgradesFor(program, d.teamId, d.id, raceIndex)])));
    const options = allSetups();
    return simulation.cars.filter(car => !teamId || car.driver.teamId === teamId).map(car => ({
      driverId: car.driver.id, code: car.driver.code, teamId: car.driver.teamId, simulatorLevel: levelOf(management.facilities, car.driver.teamId, 'simulador'),
      lapTable: simulation.setupLapTable(car.driver.id, options), tyreWear: car.technical?.tyreWear ?? 1,
      strategyBonus: staffEffects(management.staff, car.driver.teamId).practiceMargin,
      // [MD16] Los días de neumáticos de la pretemporada (solo tu equipo, en los 4 primeros Grandes Premios).
      tyreBonus: car.driver.teamId === management.playerTeamId ? preseasonNow(challengeRef.current, seasonYear(season), raceIndex).tyreLaps : 0,
    }));
  }, [simulation, championship, roster, program, management, season]);

  /**
   * [GP3, 11/12/2026] La sesión de libres que toca (FP1, FP2 o FP3), con el programa de cada piloto y el setup que lleva
   * cada coche: la de setup deja montado su ajuste, y sus kilómetros y su juego se suman. Abre el resumen de la sesión.
   */
  const handleRunPractice = useCallback(() => {
    const round = nextRound(championship, season);
    // [LU1] Con una carrera en pausa, la copia de la pestaña es esa carrera: no se toca.
    if (mode !== 'career' || !round || suspendedRef.current) return;
    const previous = practiceFor(season, round.round);
    if (previous && remainingSessions(previous) === 0) return;
    const drivers = practiceDrivers(round.circuitId);
    const mine = playerDriverIds(roster, selectedDriverId);
    const next = runPracticeSession({
      round: round.round, seed: challengeRef.current ? challengeSeed(challengeRef.current.seed, `libres-${seasonYear(season)}-${round.round}`) : newRaceSeed(), sprintWeekend: isSprintVenue(round.circuitId), lapLengthMeters: simulation.activeTrack.lapLengthMeters, circuitId: round.circuitId,
      programs: Object.fromEntries(mine.map(id => [id, practicePrograms[id] ?? 'setup'])),
      compounds: practiceCompounds,
      setups: Object.fromEntries(mine.map(id => [id, normalizeSetup(setups[id])])),
      drivers,
    }, previous);
    saveSeason(withPractice(season, next));
    saveSetups({ ...setups, ...next.setups });
    const kmBefore = previous ? Object.values(previous.km)[0] ?? 0 : 0;
    saveComponents(addDistance(components, Math.max(0, (Object.values(next.km)[0] ?? 0) - kmBefore)));
    setPracticeView({ round: round.round, session: sessionsDone(next), atEnd: false });
  }, [championship, season, mode, simulation, roster, selectedDriverId, practicePrograms, practiceCompounds, setups, saveSetups, practiceDrivers, saveSeason, saveComponents, components]);
  const finishPracticeView = useCallback(() => setPracticeView(view => (view ? { ...view, atEnd: true } : view)), []);
  const closePracticeView = useCallback(() => setPracticeView(null), []);

  /** [GP3] «Usar este plan» del debrief: el plan de carrera arrancará con él. */
  const handleUsePlan = useCallback((plan: PlanSuggestion) => {
    const practice = practiceFor(season, nextRound(championship, season)?.round);
    if (practice) saveSeason(withPractice(season, { ...practice, plan }));
  }, [championship, season, saveSeason]);

  /** [GP4] «Guardar el plan» desde el debrief: el plan de cada piloto queda para la carrera de esa ronda. */
  const handleSavePlans = useCallback((plans: Record<string, PlanSuggestion>) => {
    const practice = practiceFor(season, nextRound(championship, season)?.round);
    if (practice) saveSeason(withPractice(season, { ...practice, plans: { ...practice.plans, ...plans } }));
    setPlanPreview(false);
  }, [championship, season, saveSeason]);

  /** [V9] Encarga un informe de espionaje de un equipo rival para la ronda que toca (hacen falta los libres hechos). */
  const handleSpy = useCallback((teamId: string, level: SpyLevel) => {
    const round = nextRound(championship, season)?.round;
    const practice = practiceFor(season, round);
    if (!practice || round === undefined || !canSpy(practice.spy ?? [], round, teamId)) return;
    // [GP3] El informe trae el ritmo de los espiados (a una vuelta y en tanda larga), con el setup que se ve en él.
    const circuitId = practice.circuitId ?? nextRound(championship, season)?.circuitId;
    const spied = circuitId && !suspendedRef.current ? practiceDrivers(circuitId, teamId) : [];
    const report = withSpyPace(runSpy({
      round, seed: practice.seed, teamId, level,
      setups: Object.fromEntries(Object.values(roster).filter(driver => driver.teamId === teamId).map(driver => [driver.id, practice.rivalSetups[driver.id] ?? NEUTRAL_SETUP])),
    }), Object.fromEntries(spied.map(driver => [driver.driverId, driver.lapTable])), circuitId, Object.fromEntries(spied.map(driver => [driver.driverId, driver.tyreWear])));
    const settled = settleSpy(management, report, TEAMS[teamId]?.shortName ?? teamId);
    if (!settled.ok) return;
    saveManagement(settled.management);
    saveSeason(withPractice(season, { ...practice, spy: [...(practice.spy ?? []), report] }));
  }, [championship, season, roster, management, saveManagement, saveSeason, practiceDrivers]);

  /** [R51] Visto el aviso de sanciones, empieza la carrera. */
  const handleContinueFromPenalties = useCallback(() => {
    setPenaltyNotice([]);
    // [MJ11, 20/11/2026] Tras el aviso de sanciones, el plan de carrera (al simular, la salida va sola).
    if (autoStartingRef.current) simulation.startRaceSequence(); else setPlanOpen(true);
    // [N3] Antes de la salida el motor no ha avanzado: arranca otra vez desde la copia con la salida dada.
    if (sessionRef.current) restartEngine();
  }, [simulation, restartEngine]);

  /** [MD7] Publica en Rebufo un momento de la partida (con tu equipo, tus pilotos y un rival como cuentas). */
  const postRebufo = useCallback((info: ChallengeInfo, key: string, triggers: Parameters<typeof withRebufo>[2], count: number, vars: Partial<RebufoVars>, state: { management: typeof management; season: SeasonState }) => {
    const teamId = state.management.playerTeamId;
    const form = seasonForm(state.season) ?? teamFormFor(seasonYear(state.season));
    const team = form[teamId]?.name ?? TEAMS[teamId]?.name ?? teamId;
    const roster = rosterOf(state.management.contracts), pair = pairOf(state.management.contracts, teamId).map(id => roster[id]).filter(Boolean);
    const rivalId = vars.RIVAL ? Object.keys(form).find(id => (form[id]?.name ?? TEAMS[id]?.name) === vars.RIVAL) : undefined;
    const driver = vars.PILOTO ?? pair[0]?.lastName;
    return withRebufo(info, key, triggers, count, { EQUIPO: team, PILOTO: driver, COMPANERO: pair[1]?.lastName, ANIO: seasonYear(state.season), ...vars },
      { team: accountOf(team), driver: driver ? accountOf(driver) : undefined, rival: vars.RIVAL ? accountOf(vars.RIVAL) : rivalId ? accountOf(form[rivalId]?.name ?? '') : undefined },
      [team, ...pair.map(d => d.lastName)]);
  }, []);
  /** [MD7] Tras un Gran Premio del Desafío (corrido o simulado), Rebufo habla de él. */
  const postRaceRebufo = useCallback((settled: SettledCareer, rows: { driverCode: string; driverName: string; teamId: string; teamName: string; position: number | null; points: number; retired?: boolean }[], round: number) => {
    const playing = challengeRef.current, after = settled.management;
    if (!playing || playing.over || !after) return;
    const year = seasonYear(settled.final?.season ?? settled.season);
    const roster = rosterOf(after.contracts), codes = pairOf(after.contracts, after.playerTeamId).map(id => roster[id]?.code);
    const mine = rows.filter(row => row.teamId === after.playerTeamId || codes.includes(row.driverCode));
    const best = [...mine].sort((a, b) => (a.position ?? 99) - (b.position ?? 99))[0];
    const winner = rows[0];
    const lastRace = (settled.final ?? settled).championship.races.at(-1);
    const circuit = OFFICIAL_CIRCUITS[lastRace?.circuitId ?? '']?.name;
    const state = { management: after, season: settled.final?.season ?? settled.season };
    const vars = { PILOTO: best?.driverName.split(' ').slice(-1)[0], PUESTO: best?.position ?? '—', CIRCUITO: circuit, GANADOR: winner?.driverName, RIVAL: winner?.teamName };
    let next = postRebufo(playing, `gp-${year}-${round}`, [raceTrigger(mine)], 2 + (round % 2), vars, state);
    if (winner && winner.teamId !== after.playerTeamId) next = postRebufo(next, `gp-${year}-${round}-rival`, ['rivalGana'], 1, vars, state);
    // [MD21] El Pit Diario: tu victoria, o tu primer podio del año.
    const place = best?.position ?? 99;
    const podiumBefore = (next.news?.issues ?? []).some(issue => issue.year === year && (issue.kind === 'podio' || issue.kind === 'victoria'));
    const newsKind = place === 1 ? 'victoria' as const : place <= 3 && !podiumBefore ? 'podio' as const : null;
    if (newsKind) {
      const upcoming = seasonCalendar(state.season).find(r => r.round > round);
      const teamName = seasonForm(state.season)?.[after.playerTeamId]?.name ?? TEAMS[after.playerTeamId]?.name ?? after.playerTeamId;
      next = withNewspaper(next, newsInput(next, newsKind, year, round, { EQUIPO: teamName, PILOTO: vars.PILOTO, CIRCUITO: townOf(lastRace?.circuitId), PUESTO: place },
        upcoming ? `Próxima: ${townOf(upcoming.circuitId) ?? 'la siguiente'}` : `Próxima: temporada ${year + 1}`));
    }
    if (next !== playing) saveChallenge(next);
  }, [postRebufo, saveChallenge]);

  /** [MD4] Tras un Gran Premio del Desafío que no cierra la temporada, quizá un dilema para decidir antes de la ronda siguiente. */
  const queueChallengeDilemma = useCallback((settled: SettledCareer, rows: { driverCode: string; teamId?: string; driverName?: string; position: number | null; points: number }[], round: number) => {
    const playing = challengeRef.current;
    const after = settled.management;
    if (!playing || playing.over || settled.closed || !after) return;
    const teamId = after.playerTeamId, pair = pairOf(after.contracts, teamId) as [string, string];
    const drivers = pair.map(id => rosterOf(after.contracts)[id]);
    if (pair.length < 2 || drivers.some(driver => !driver)) return;
    const form = seasonForm(settled.season) ?? teamFormFor(seasonYear(settled.season));
    const order = Object.keys(form).sort((a, b) => form[b].carPerformance - form[a].carPerformance);
    const rival = order[Math.max(0, order.indexOf(teamId) - 1)] === teamId ? order[1] : order[Math.max(0, order.indexOf(teamId) - 1)];
    const reserve = reserveOf(after.academy, teamId)?.driver;
    const ctx = {
      results: drivers.map(driver => { const row = rows.find(r => r.driverCode === driver.code); return { position: row?.position ?? null, points: row?.points ?? 0 }; }),
      balance: balanceOf(after.finance, teamId), activeProjects: activeProjects(settled.program, teamId).length, reserve: reserve ? reserve.lastName : null,
      confidence: after.board.confidence, morale: [moraleOf(playing.morale, pair[0]), moraleOf(playing.morale, pair[1])] as [number, number],
    };
    const names = { A: drivers[0].lastName, B: drivers[1].lastName, RIVAL: form[rival]?.name ?? TEAMS[rival]?.name ?? rival, RESERVA: reserve ? `${reserve.firstName} ${reserve.lastName}` : 'El reserva' };
    const year = seasonYear(settled.season);
    // [MD5] Lo que tus ventajas y maldiciones hacen en cada Gran Premio: dinero, junta y ánimo.
    const effects = perRound(perkIds(playing));
    let managed = after;
    if (effects.money) {
      const movement = { round, kind: 'ventaja' as const, label: effects.money > 0 ? 'Ventajas del equipo' : 'Maldiciones del equipo', amount: Math.abs(effects.money) };
      managed = { ...managed, finance: effects.money > 0 ? credit(managed.finance, teamId, movement) : charge(managed.finance, teamId, movement) };
    }
    if (effects.board) managed = { ...managed, board: { ...managed.board, confidence: Math.max(0, Math.min(100, managed.board.confidence + effects.board)), history: [...managed.board.history, { round, delta: effects.board, reason: effects.board > 0 ? 'Ventaja: amigo en la directiva' : 'Maldición: directiva impaciente' }].slice(-30) } };
    let next = withPerkMorale(playing, pair, true);
    // [MD6] Tus pilotos con el ánimo por debajo de 20 piden salir: se van en el invierno.
    const leaving = wantsOutOf(next, pair);
    if (JSON.stringify(leaving) !== JSON.stringify(managed.wantsOut ?? [])) managed = { ...managed, wantsOut: leaving };
    // [MD13] Los agujeros del reglamento tras el Gran Premio: la investigación, las copias y las protestas.
    const holes = loopholesAfterGrandPrix(next, seasonRegulation(settled.season).ruleSetId, grandsPrixRun(settled.championship));
    next = holes.challenge;
    if (holes.fine) managed = { ...managed, finance: charge(managed.finance, teamId, { round, kind: 'agujeros', label: 'Multa de la federación', amount: holes.fine }) };
    if (holes.board) managed = { ...managed, board: { ...managed.board, confidence: Math.max(0, Math.min(100, managed.board.confidence + holes.board)), history: [...managed.board.history, { round, delta: holes.board, reason: 'Sanción de la federación' }].slice(-30) } };
    if (holes.events.length) {
      const team = form[teamId]?.name ?? TEAMS[teamId]?.name ?? teamId, state = { management: managed, season: settled.season };
      for (const event of holes.events) {
        const hole = event.id ? loopholeById(event.id) : undefined;
        if (!hole) continue;
        const kind = event.kind === 'encontrado' ? 'agujero' as const : event.kind === 'prohibido' ? 'prohibido' as const : event.kind === 'sancionado' ? 'sancion' as const : null;
        if (kind) next = withChronicle(next, [{ id: `${kind}-${hole.id}-${year}`, kind, year, round, vars: { DECISION: hole.name, EQUIPO: team } }]);
        if (event.kind === 'legal' || event.kind === 'prohibido' || event.kind === 'sancionado') next = postRebufo(next, `protesta-${hole.id}-${year}`, ['protesta'], 2, { DECISION: hole.name, RIVAL: names.RIVAL }, state);
        if (event.kind === 'copiado') next = postRebufo(next, `copia-${hole.id}-${year}`, ['copia'], 1, { DECISION: hole.name }, state);
      }
    }
    // [MD19] El pique de la última rueda de prensa se decide en este Gran Premio: tu mejor coche contra el mejor del rival.
    if (next.press?.pique) {
      const bestOf = (id: string) => { const list = rows.filter(row => row.teamId === id).map(row => row.position ?? 99); return list.length ? Math.min(...list) : null; };
      const settledPique = resolvePique(next, year, round, bestOf(teamId), bestOf(next.press.pique.rivalId), managed.board);
      next = settledPique.challenge;
      if (settledPique.board !== managed.board) managed = { ...managed, board: settledPique.board };
      if (settledPique.result) next = postRebufo(next, `pique-${year}-${round}`, [settledPique.result.won ? 'piqueGanado' : 'piquePerdido'], 2, { RIVAL: settledPique.result.rival }, { management: managed, season: settled.season });
    }
    if (managed !== after) saveManagement(managed);
    // [MD5] A mitad de temporada, su evento.
    const done = grandsPrixRun(settled.championship) + settled.season.skipped.length;
    if (done >= Math.floor(seasonRounds(settled.season) / 2)) next = queueSeasonEvent(next, year, 'mitad');
    // [MD6] Y los rumores del mercado.
    if (done >= Math.floor(seasonRounds(settled.season) / 2)) next = queueRumors(next, year, managed, form, id => form[id]?.name ?? TEAMS[id]?.name ?? id, evolveForm(form, year + 1, settled.program, settled.season.weatherSeed ?? 1), seasonRounds(settled.season) - done);
    next = queueDilemma(next, year, round, { ...ctx, morale: [moraleOf(next.morale, pair[0]), moraleOf(next.morale, pair[1])] }, names, pair);
    // [MD19] Y quizá una rueda de prensa (nunca en la misma ronda que un dilema): tu mejor piloto del domingo es {PILOTO}.
    const byPlace = ctx.results[1].position !== null && (ctx.results[0].position === null || ctx.results[1].position < ctx.results[0].position) ? [1, 0] : [0, 1];
    const lastCircuit = settled.championship.races.at(-1)?.circuitId ?? '';
    next = queuePress(next, year, round, { results: ctx.results, done, rounds: seasonRounds(settled.season) },
      { EQUIPO: form[teamId]?.name ?? TEAMS[teamId]?.name ?? teamId, PILOTO: drivers[byPlace[0]].lastName, COMPANERO: drivers[byPlace[1]].lastName, RIVAL: names.RIVAL,
        CIRCUITO: OFFICIAL_CIRCUITS[lastCircuit]?.name ?? 'la última carrera', PUESTO: ctx.results[byPlace[0]].position ?? '—' },
      [pair[byPlace[0]], pair[byPlace[1]]], rival);
    if (next !== playing) saveChallenge(next);
  }, [saveChallenge, saveManagement, postRebufo]);

  /** [R51] Guarda la carrera profesional tras una carrera o un salto; si la temporada se ha cerrado, lo enseña. */
  const applyCareer = useCallback((settled: SettledCareer) => {
    // [MD2] En el Desafío, al cerrar la temporada, el balance de la directiva; con dos falladas seguidas, despedido.
    let closedChallenge: ReturnType<typeof closeChallengeSeason> | null = null;
    let playing = challengeRef.current;
    // [MD8] Tu crónica apunta los hitos en pista del año (también los del Gran Premio que cierra la temporada).
    if (playing && !playing.over && settled.management) {
      const done = settled.final ?? settled, teamId = settled.management.playerTeamId, calendar = seasonCalendar(done.season);
      const team = seasonForm(done.season)?.[teamId]?.name ?? TEAMS[teamId]?.name ?? teamId;
      const chronicled = withChronicle(playing, raceMilestones(done.championship.races, seasonYear(done.season), teamId,
        (race, index) => calendar.find(r => r.circuitId === race.circuitId)?.round ?? index + 1, id => OFFICIAL_CIRCUITS[id]?.name, team));
      if (chronicled !== playing) { saveChallenge(chronicled); playing = chronicled; }
    }
    if (playing && !playing.over && settled.closed && settled.final) {
      closedChallenge = closeChallengeSeason(playing, settled.final, { season: challengeSeason(settled.season, playing.seed), management: settled.management });
      // [MD7] Rebufo despide el año: el invierno, el fichaje sonado, un rumor cumplido y, si llega, el despido.
      if (closedChallenge.management && settled.final.management) {
        const year = seasonYear(settled.final.season), state = { management: settled.final.management, season: settled.final.season };
        let posted = postRebufo(closedChallenge.challenge, `invierno-${year}`, ['invierno'], 2, {}, state);
        const bombazo = closedChallenge.management.lastBombazo, nameOf = (id: string) => seasonForm(settled.final!.season)?.[id]?.name ?? TEAMS[id]?.name ?? id;
        if (bombazo) posted = postRebufo(posted, `fichaje-${year}`, ['fichaje'], 2, { ESTRELLA: bombazo.name, DESTINO: nameOf(bombazo.to), RIVAL: nameOf(bombazo.to) }, state);
        const rumor = (posted.rumors ?? []).find(r => r.year === year && r.result === 'cumplido');
        if (rumor) posted = postRebufo(posted, `rumor-${year}`, ['rumor'], 1, { ESTRELLA: rumor.name, DESTINO: nameOf(rumor.to) }, state);
        if (posted.over) posted = postRebufo(posted, `despido-${year}`, ['despido'], 3, {}, state);
        // [MD8] Y la crónica cierra el año: títulos, mejor puesto, objetivos, despido, el fichaje sonado, quien se fue y el rumor.
        const final = settled.final, teamId = final.management!.playerTeamId, seasons = posted.seasons ?? [], record = seasons[seasons.length - 1];
        if (record) {
          const contracts = closedChallenge.management.contracts.contracts, before = rosterOf(final.management!.contracts);
          const champion = driverStandings(final.championship)[0];
          const championRow = champion && final.championship.races.flatMap(race => race.rows).find(row => row.driverCode === champion.driverCode && row.teamId === teamId);
          const previous = seasons.slice(0, -1).map(s => s.position);
          posted = withChronicle(posted, seasonMilestones({
            year, team: nameOf(teamId), position: record.position, failed: record.failed, over: Boolean(posted.over), seasons: seasons.length,
            bestBefore: previous.length ? Math.min(...previous) : undefined,
            driverChampion: championRow ? championRow.driverName.split(' ').slice(-1)[0] : undefined,
            bombazo: bombazo ? { name: bombazo.name, to: nameOf(bombazo.to) } : undefined,
            rumor: rumor ? { name: rumor.name, to: nameOf(rumor.to) } : undefined,
            leavers: (final.management!.wantsOut ?? []).filter(id => contracts[id]?.teamId !== teamId && before[id])
              .map(id => ({ id, name: before[id].lastName, to: contracts[id] ? nameOf(contracts[id].teamId) : 'el paro' })),
          }));
        }
        // [MD21] El Pit Diario del invierno: el balance del año (o el despido) y el fichaje sonado.
        if (record) {
          const teamName = nameOf(settled.final.management!.playerTeamId), round = seasonRounds(settled.final.season);
          posted = withNewspaper(posted, newsInput(posted, posted.over ? 'despido' : 'temporada', year, round, { EQUIPO: teamName, POSICION: record.position, ANIO: year }, posted.over ? 'Próxima: se busca jefe' : `Próxima: temporada ${year + 1}`));
          if (bombazo && !posted.over) posted = withNewspaper(posted, newsInput(posted, 'fichaje', year, round + 1, { EQUIPO: teamName, ESTRELLA: bombazo.name, DESTINO: nameOf(bombazo.to) }, `Próxima: temporada ${year + 1}`, { rumor: `${bombazo.name} firma por ${nameOf(bombazo.to)}.` }));
        }
        closedChallenge = { ...closedChallenge, challenge: posted };
      }
      // [MD9] Al acabar la partida, lo que desbloquea para las siguientes (solo lo nuevo) queda en su final.
      const ended = closedChallenge.challenge.over;
      if (ended && !ended.unlocked) {
        try {
          const unlocked = recordUnlocks(localStorage, { score: ended.score, seasons: closedChallenge.challenge.seasons ?? [] });
          closedChallenge = { ...closedChallenge, challenge: { ...closedChallenge.challenge, over: { ...ended, unlocked } } };
        } catch (e) { console.error(e); }
      }
      saveChallenge(closedChallenge.challenge);
      const over = closedChallenge.challenge.over;
      if (over) {
        try {
          recordBest(localStorage, { score: over.score, seasons: over.seasons, seed: playing.seed, teamId: settled.final.management?.playerTeamId ?? '',
            from: closedChallenge.challenge.seasons?.[0]?.year ?? over.year, to: over.year });
          // [MD8] La partida acabada pasa al historial con su crónica.
          const teamId = settled.final.management?.playerTeamId ?? '';
          recordHistory(localStorage, { seed: playing.seed, teamId, team: seasonForm(settled.final.season)?.[teamId]?.name ?? TEAMS[teamId]?.name ?? teamId,
            from: closedChallenge.challenge.seasons?.[0]?.year ?? over.year, to: over.year, score: over.score, seasons: over.seasons,
            endedAt: new Date().toISOString(), chronicle: closedChallenge.challenge.chronicle ?? [] });
          // [MD9] Y, si le llega, a las 5 mejores partidas.
          recordTop(localStorage, { score: over.score, seasons: over.seasons, seed: playing.seed, teamId, team: seasonForm(settled.final.season)?.[teamId]?.name ?? TEAMS[teamId]?.name ?? teamId,
            from: closedChallenge.challenge.seasons?.[0]?.year ?? over.year, to: over.year, endedAt: new Date().toISOString(), ...(closedChallenge.challenge.start?.retos ? { retos: closedChallenge.challenge.start.retos } : {}) });
        } catch (e) { console.error(e); }
      }
    }
    saveChampionship(settled.championship);
    saveComponents(settled.components);
    saveProgram(settled.program);
    saveSeason(settled.season);
    const management = closedChallenge ? closedChallenge.management : settled.management;
    if (management) saveManagement(management);
    setSeasonArchive(settled.archive);
    try { localStorage.setItem(SEASONS_STORAGE_KEY, JSON.stringify(settled.archive)); } catch (e) { console.error(e); }
    // [T4.11] Con gestión, el cierre se cuenta en el invierno por pasos; sin ella, la pantalla de cierre de siempre.
    // [MD2] Despedido: no hay invierno; la partida acaba en la pantalla del despido.
    if (closedChallenge?.challenge.over) { /* fin de la partida */ }
    else if (settled.winter) showWinter(renameTeam(settled.winter, settled.winter.teamId, (closedChallenge?.challenge ?? challengeRef.current)?.identity));
    else if (settled.closed) setSeasonEnd(settled.closed);
    // La temporada elige el Gran Premio siguiente.
    const next = nextRound(settled.championship, settled.season);
    if (next) setSelectedCircuitId(next.circuitId);
    // [R52] En una ronda sprint se propone el sprint; corrido el sprint, la clasificación del Gran Premio.
    const proposeSprint = sprintPending(settled.championship, settled.season);
    setRaceFormat(current => (proposeSprint ? 'sprint' : current === 'sprint' ? 'clasificacion' : current));
  }, [saveChampionship, saveComponents, saveProgram, saveSeason, saveManagement, showWinter, saveChallenge, postRebufo]);

  const playerCodes = useMemo(() => {
    const team = (roster[selectedDriverId] ?? Object.values(roster)[0]).teamId;
    return Object.values(roster).filter(d => d.teamId === team).map(d => d.code);
  }, [selectedDriverId, roster]);

  /** [R51] Salta el Gran Premio que toca: no se disputa y nadie puntúa. */
  const handleSkipRound = useCallback(() => {
    const settled = settleSkip({ championship, components, program, season, archive: seasonArchive, management }, playerCodes);
    // [T4.11] En el invierno los pilotos cumplen un año y sus atributos siguen la curva de edad.
    if (settled.winter && settled.management) saveDevelopment(ageAttributes(development, Object.values(rosterOf(settled.management.contracts)), settled.management.ages));
    applyCareer(settled);
  }, [applyCareer, championship, components, program, season, seasonArchive, management, playerCodes, development, saveDevelopment]);

  // [GP5] La previa en la parrilla, entre el plan y el semáforo: en la carrera profesional y la libre, no en el multijugador
  // ni con «No volver a verla» (Ajustes). El plan solo se abre al empezar una carrera, nunca al reanudarla.
  const [preRace, setPreRace] = useState<{ run: PreRaceRun; facts: GridFacts; interview: InterviewLine[]; caption?: { name: string; role: string }; trackImage?: string; circuitName?: string } | null>(null);
  const preRaceDoneRef = useRef<(() => void) | null>(null);
  const finishPreRace = useCallback(() => { setPreRace(null); preRaceDoneRef.current?.(); preRaceDoneRef.current = null; }, []);
  // Al salir de la carrera durante la previa, se cierra sin dar la salida.
  useEffect(() => { if (currentView !== 'race') { setPreRace(null); preRaceDoneRef.current = null; } }, [currentView]);
  const openPreRace = useCallback((): Promise<void> | null => {
    const shown = preRaceShown({ mode: sharedRef.current ? 'multiplayer' : mode === 'career' ? 'career' : 'free', resumed: false, hidden: !readPreRaceOn(browserSettingsStorage()) });
    const track = simulation.activeTrack, turn1T = firstCornerT(track.corners);
    if (!shown || turn1T === null || !simulation.cars.some(c => playerCodes.includes(c.driver.code))) return null;
    const facts = gridFacts({ weather: simulation.weather, rainChance: simulation.getForecast().rain15, lapLengthM: track.lapLengthMeters, turn1T,
      cars: simulation.cars.map(c => ({ code: c.driver.code, name: `${c.driver.firstName} ${c.driver.lastName}`, grid: c.currentPosition, progress: c.progress, color: c.team.color, own: playerCodes.includes(c.driver.code), number: c.driver.number })) });
    const round = mode === 'career' ? nextRound(championship, season)?.round ?? 1 : 1;
    let seed = 2166136261;
    for (const ch of `${simulation.circuitId}|${round}`) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619);
    const still = typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    const run = createPreRaceRun(preRaceScript(simulation.raceFormat === 'sprint' ? 'sprint' : 'gp'), round, seed >>> 0, still);
    const circuit = OFFICIAL_CIRCUITS[simulation.circuitId];
    const first = facts.cars[0];
    // [GP5] Entre los tres primeros se entrevista a tu piloto; si no, al ingeniero de pista (tú). Solo en el Gran Premio.
    const who = intervieweeFor(first?.grid ?? 1);
    const caption = run.script.steps.some(s => s.shot === 'entrevista') ? interviewCaption(who, first?.name ?? '', first?.number) : undefined;
    return new Promise<void>(resolve => {
      preRaceDoneRef.current = resolve;
      setPreRace({ run, facts, caption, interview: interviewLines({ driverName: first?.name ?? '', grid: first?.grid ?? 1, facts, who }),
        trackImage: circuit ? `${import.meta.env.BASE_URL}circuits/minimal/${circuit.svgFile}` : undefined, circuitName: circuit?.name });
    });
  }, [simulation, playerCodes, mode, championship, season]);

  // [GP5] Con el plan de carrera abierto se pide el paquete de la previa, para que al salir a la parrilla ya esté guardado.
  useEffect(() => {
    if (planOpen && !sharedRef.current && readPreRaceOn(browserSettingsStorage())) prefetchPreRacePack(import.meta.env.BASE_URL);
  }, [planOpen]);

  // [GP6, 18/12/2026] La radio del ingeniero: tras la previa (o tras el plan, sin previa) y antes de la vuelta de
  // formación; en la carrera profesional y la libre, no en el multijugador ni al reanudar.
  const [startRadio, setStartRadio] = useState<{ model: ReturnType<typeof radioModel>; teamColor?: string } | null>(null);
  const startRadioDoneRef = useRef<((choices: StartRadioChoice[]) => void) | null>(null);
  const finishStartRadio = useCallback((choices: StartRadioChoice[]) => { setStartRadio(null); startRadioDoneRef.current?.(choices); startRadioDoneRef.current = null; }, []);
  useEffect(() => { if (currentView !== 'race') { setStartRadio(null); startRadioDoneRef.current = null; } }, [currentView]);
  const openStartRadio = useCallback((): Promise<StartRadioChoice[]> | null => {
    const shown = startRadioShown({ mode: sharedRef.current ? 'multiplayer' : mode === 'career' ? 'career' : 'free', resumed: false });
    const track = simulation.activeTrack, turn1T = firstCornerT(track.corners);
    const own = simulation.cars.filter(c => playerCodes.includes(c.driver.code));
    if (!shown || !own.length) return null;
    const grid = simulation.cars.filter(c => !c.pitLaneStart);
    const facts = turn1T === null ? null : gridFacts({ weather: simulation.weather, rainChance: 0, lapLengthM: track.lapLengthMeters, turn1T,
      cars: grid.map(c => ({ code: c.driver.code, name: c.driver.lastName, grid: c.currentPosition, progress: c.progress, color: c.team.color, own: playerCodes.includes(c.driver.code) })) });
    const model = radioModel({
      field: grid.map(c => ({ carId: c.id, code: c.driver.code, name: `${c.driver.firstName} ${c.driver.lastName}`, firstName: c.driver.firstName, number: c.driver.number,
        teamId: c.team.id, teamName: c.team.shortName || c.team.name, grid: c.currentPosition, compound: c.tires.compound, raceCraft: c.driver.raceCraft,
        consistency: c.driver.consistency, performance: c.team.carPerformance, own: playerCodes.includes(c.driver.code) })),
      turn1M: g => facts?.cars.find(c => c.grid === g)?.turn1M ?? facts?.turn1M ?? 0,
    });
    return new Promise(resolve => { startRadioDoneRef.current = resolve; setStartRadio({ model, teamColor: own[0].team.color }); });
  }, [simulation, playerCodes, mode]);

  // [AV7] Las cortinillas: en la carrera profesional y la libre; no en la sprint, el multijugador, la carrera automática ni
  // con el ajuste apagado. Se piden al turno (state/curtainStage.ts) y se pintan por encima de cualquier pantalla.
  const curtainMoment = useCallback(() => ({ on: readCurtainsOn(browserSettingsStorage()), mode, format: simulation.raceFormat, shared: Boolean(sharedRef.current), auto: autoRan.current, seen: false }), [mode, simulation]);
  const curtainTeam = useCallback((team: { id: string; name: string }) => ({ id: team.id, name: team.name,
    color: mode === 'career' && challenge?.identity && team.id === management.playerTeamId ? identityAccent(challenge.identity) : teamAccent(team.id) }), [mode, challenge, management.playerTeamId]);
  const curtainCar = useCallback((team: Team): CurtainCar => ({ id: team.id, year: mode === 'career' ? seasonYear(season) : null, livery: carLivery(team) }), [mode, season]);
  const openEntryCurtain = useCallback(() => {
    if (!curtainDue('gp', { ...curtainMoment(), resumed: false })) return null;
    const round = mode === 'career' && raceCounts ? nextRound(championship, season)?.round ?? null : null;
    return gpCurtain({ circuit: OFFICIAL_CIRCUITS[simulation.circuitId], points: simulation.activeTrack.points, round, rounds: seasonRounds(season), championship: round ? championship : null,
      own: simulation.cars.filter(c => playerCodes.includes(c.driver.code)).map(c => ({ ...c.driver, team: curtainTeam(c.team), start: c.pitLaneStart ? null : c.currentPosition })) });
  }, [curtainMoment, curtainTeam, mode, raceCounts, championship, season, simulation, playerCodes]);
  // Los coches en grande que no vienen hechos (tu livery, los años sin fin) se hacen al entrar en la carrera.
  useEffect(() => {
    if (currentView !== 'race') { sawRunning.current = false; autoRan.current = false; setWinnerSeen(false); return; }
    if (!curtainDue('ganador', { ...curtainMoment(), resumed: false }) || autoRequested.current) return;
    let left = false;
    const teams = [...new Map(simulation.cars.map(c => [c.team.id, c.team])).values()];
    loadCurtainScreen().then(m => m.prepareLargeCars(teams.map(curtainCar), import.meta.env.BASE_URL, () => left)).catch(() => { /* sin ella, la partida sigue */ });
    return () => { left = true; };
  }, [currentView, curtainMoment, curtainCar, simulation]);

  // [MJ11, 20/11/2026] «A la parrilla»: el plan de cada coche (neumático de salida, paradas, ritmo o estratega) y la salida.
  const handlePlanConfirm = useCallback(async (plans: Record<number, CarPlan>) => {
    for (const [id, plan] of Object.entries(plans)) for (const order of planOrders(Number(id), plan)) await sendOrder(order);
    // [GP5] Antes del semáforo, la previa (saltable); al acabar o saltarla, la salida.
    // [AV7] Y antes de la previa, la entrada al Gran Premio: tapa el plan y, ya con todo en su sitio, la parrilla se carga detrás.
    const previa: { end: Promise<void> | null } = { end: null };
    const closePlan = () => setPlanOpen(false), toGrid = () => { previa.end = openPreRace(); };
    const entry = openEntryCurtain();
    if (entry) {
      setEntryCurtain(true);
      await curtainStage.play(entry, { covered: closePlan, settled: toGrid }, { still: reducedMotion() });
      setEntryCurtain(false);
    } else { closePlan(); toGrid(); }
    if (previa.end) await previa.end;
    // [GP6] La radio del ingeniero: salida y rival a vigilar de cada coche, antes de la vuelta de formación.
    const radioEnd = openStartRadio();
    if (radioEnd) for (const c of await radioEnd) await sendOrder({ kind: 'startChoice', carId: c.carId, mode: c.mode, watchCarId: c.watchCarId });
    await sendOrder({ kind: 'startSequence' });
  }, [sendOrder, openEntryCurtain, openPreRace, openStartRadio]);

  const handleStartFormationLap = useCallback(() => {
    void sendOrder({ kind: lightState === 'grid-ready' ? 'confirmStart' : 'startSequence' });
  }, [sendOrder, lightState]);

  const formatRaceTime = (totalSec: number): string => {
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = Math.floor(totalSec % 60);
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // [N3] Antes de cerrar la ronda, la copia de la pestaña se pone al día con el motor: el cierre lee de ella.
  // [AV7] Al salir de la última carrera, primero el campeón: tapa la carrera y detrás se cierra la ronda.
  const championCard = useCallback(() => {
    if (simulation.podiumCars.length < 3 || !curtainDue('campeon', { ...curtainMoment(), resumed: false, counts: raceCounts, last: isSeasonFinale(championship, season) })) return null;
    const result = simulation.confirmResult();
    if (!result) return null;
    const year = seasonYear(season), form = seasonForm(season), counted = withFastestLapPoint(result, 'gp', year, seasonRegulation(season).fastestLapPoint);
    return championCurtain({
      year, championship: addRace(championship, 'cortinilla', selectedCircuitId, counted), playerTeam: management.playerTeamId,
      driver: code => { const d = simulation.cars.find(c => c.driver.code === code)?.driver ?? Object.values(rosterOf(management.contracts)).find(x => x.code === code); return d && { ...d, helmet: management.helmets?.[d.id] }; },
      team: id => curtainTeam({ id, name: form?.[id]?.name ?? TEAMS[id]?.name ?? id }), place: id => OFFICIAL_CIRCUITS[id]?.location ?? id,
      car: id => { const team = simulation.cars.find(c => c.team.id === id)?.team; return team && curtainCar(team); },
    });
  }, [simulation, curtainMoment, curtainTeam, curtainCar, raceCounts, championship, season, selectedCircuitId, management]);
  const championCardRef = useRef(championCard);
  useEffect(() => { championCardRef.current = championCard; }, [championCard]);
  const leavingRace = useRef(false);
  const handleGoHome = useCallback(() => {
    if (leavingRace.current) return;
    leavingRace.current = true;
    void syncFromEngineRef.current().then(async () => {
      const card = championCardRef.current();
      if (!card) { goHomeRef.current(); return; }
      setTitleMusic('cortinilla');
      await curtainStage.play(card, { settled: () => goHomeRef.current() }, { still: reducedMotion() });
      setTitleMusic('cierre');
    }).finally(() => { leavingRace.current = false; });
  }, []);
  useEffect(() => {
    if (titleMusic === 'cierre' && currentView !== 'race' && currentView !== 'report' && !winter && !seasonEnd) setTitleMusic(false);
  }, [titleMusic, currentView, winter, seasonEnd]);
  const goHomeNow = useCallback(() => {
    // [LU1] Carrera acabada: ya no hay ninguna que retomar.
    suspendedRef.current = null;
    setRaceSuspended(false);
    clearFreeRace(localStorage);
    setFreeResume(null);
    let report: RoundReport | null = null;
    // [T4.19] El resultado de una carrera libre no se anota en ninguna parte.
    if (mode === 'career' && simulation.podiumCars.length >= 3) {
      const winner = simulation.podiumCars[0];
      const p2 = simulation.podiumCars[1];
      const p3 = simulation.podiumCars[2];
      const userCar = simulation.cars.find(c => c.driver.id === selectedDriverId) || winner;
      const circuit = OFFICIAL_CIRCUITS[selectedCircuitId] || OFFICIAL_CIRCUITS['barcelona'];

      const stintsDesc = winner.pitStop.stints && winner.pitStop.stints.length > 0
        ? winner.pitStop.stints.map(s => `${s.compound.toUpperCase()} (L${s.startLap}-${s.endLap})`).join(' ➔ ')
        : '1 PARADA (MEDIOS ➔ DUROS)';

      const newHistoryItem: RaceResultHistory = {
        id: `gp_${Date.now()}`,
        dateFormatted: new Date().toLocaleDateString('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }),
        trackName: `${circuit.name}${simulation.raceFormat === 'sprint' ? ' · sprint' : ''}${raceCounts ? '' : ' · carrera libre'}`,
        winnerName: `${winner.driver.firstName} ${winner.driver.lastName}`,
        winnerTeam: winner.team.name,
        winnerTeamColor: winner.team.color,
        p2Name: `${p2.driver.firstName} ${p2.driver.lastName}`,
        p3Name: `${p3.driver.firstName} ${p3.driver.lastName}`,
        userDriverName: `${userCar.driver.firstName} ${userCar.driver.lastName}`,
        userDriverPos: userCar.currentPosition,
        winnerStrategy: stintsDesc,
        totalRaceTime: formatRaceTime(simulation.raceTimeSec)
      };

      // [R21] Al salir, el resultado queda confirmado. [R51] Si la carrera cuenta, suma al campeonato, mejora a los
      // pilotos (R45), gasta los componentes montados (R19) y, tras la última ronda, cierra la temporada (R18); una
      // carrera libre no cambia nada de eso.
      const finalResult = simulation.confirmResult();
      if (finalResult) {
        const developed = raceCounts && simulation.raceFormat !== 'sprint' ? developmentAfter(finalResult) : null;
        if (developed) saveDevelopment(developed);
        const settled = settleRace({ championship, components, program, season, archive: seasonArchive, management }, {
          counts: raceCounts, id: newHistoryItem.id, circuitId: selectedCircuitId, result: finalResult, format: simulation.raceFormat,
          raceKm: simulation.leaderLap * simulation.activeTrack.lapLengthMeters / 1000, playerCodes,
          tyres: simulation.raceFormat === 'sprint' ? carryTyres(simulation.cars) : undefined,
          // [T4.2] Los accidentes y salidas de pista de la carrera se facturan a su equipo.
          damages: raceDamages(simulation.incidents, simulation.cars),
          // [GP1] La junta juzga el Gran Premio con el objetivo que fijó para la ronda.
          objective: roundObjective(management, season, nextRound(championship, season)?.round),
          // [T4.6] Y sus paradas cuentan para la estadística del equipo de boxes.
          stops: simulation.cars.flatMap(car => (car.pitStop.stopLog ?? []).filter(stop => stop.totalSec > 0).map(stop => ({ teamId: car.driver.teamId, serviceSec: stop.serviceSec }))),
        });
        // [T4.11] En el invierno los pilotos cumplen un año y sus atributos siguen la curva de edad.
        if (settled.winter && settled.management) saveDevelopment(ageAttributes(developed ?? development, Object.values(rosterOf(settled.management.contracts)), settled.management.ages));
        applyCareer(settled);
        // [MD4] Tras un Gran Premio del Desafío, quizá un dilema.
        if (raceCounts && simulation.raceFormat !== 'sprint') {
          postRaceRebufo(settled, finalResult.rows, nextRound(championship, season)?.round ?? 0);
          queueChallengeDilemma(settled, finalResult.rows, nextRound(championship, season)?.round ?? 0);
        }
        // [T4.20] Informe de la ronda con la gestión de antes y de después de liquidarla.
        if (raceCounts && settled.management) {
          report = buildRoundReport({
            before: management, after: settled.management, championship: settled.closed ? addRace(championship, newHistoryItem.id, selectedCircuitId, finalResult, simulation.raceFormat) : settled.championship,
            round: nextRound(championship, season)?.round ?? SEASON_RACES, circuitName: circuit.name, teamName: shortNameOf(management.playerTeamId, seasonForm(season)), format: simulation.raceFormat, rows: finalResult.rows,
            gains: developed ? Object.values(roster).filter(driver => driver.teamId === management.playerTeamId).flatMap(driver => {
              const keys = Object.keys(developed.lastGains[driver.id] ?? {}) as AttributeKey[];
              return keys.length ? [{ code: driver.code, text: keys.map(key => `+1 ${ATTRIBUTE_LABEL[key].toLowerCase()}`).join(', ') }] : [];
            }) : [],
          });
          report = { ...report, totalRounds: seasonRounds(season) };
        }
      }

      // [R48] Resultado anotado: ya no hay carrera en curso que continuar.
      setRaceLive(false);
      if (saveStore) { saveStore.remove(AUTOSAVE_ID); setSlots(saveStore.list()); }

      const updatedHistory = [newHistoryItem, ...raceHistory].slice(0, 10);
      setRaceHistory(updatedHistory);
      try {
        localStorage.setItem('f1_race_history', JSON.stringify(updatedHistory));
      } catch (e) {
        console.error(e);
      }
    }

    if (report) showRoundReport(report);
    setCurrentView(report ? 'report' : 'home');
  }, [development, showRoundReport, simulation, selectedDriverId, selectedCircuitId, raceHistory, championship, saveDevelopment, developmentAfter, components, program, seasonArchive, saveStore, season, management, raceCounts, applyCareer, playerCodes, mode, roster, queueChallengeDilemma, postRaceRebufo]);

  /**
   * [MD3, 27/11/2026] Desafío: simula la ronda que toca en un instante (sin el motor de carrera) y la liquida por el
   * mismo camino que una carrera corrida: campeonato, dinero, junta, objetivos, componentes, pilotos e informe. En
   * una ronda sprint se simulan el sprint (si falta) y el Gran Premio.
   */
  const handleQuickSimulate = useCallback(() => {
    const playing = challengeRef.current;
    const round = nextRound(championship, season);
    const circuit = round && OFFICIAL_CIRCUITS[round.circuitId];
    if (!playing || playing.over || !round || !circuit) return;
    const year = seasonYear(season);
    // [MD5] Con tus ventajas: ritmo y fiabilidad en el coche, y la lluvia aparte.
    const form = perkForm(seasonForm(season) ?? teamFormFor(year), perkIds(playing), management.playerTeamId);
    // [MD13] Con el ritmo de los agujeros que explotas.
    const stock = quickCars(Object.values(roster), driver => attributesOf(development, driver), withPace(form, management.playerTeamId, loopholePace(playing.loopholes, seasonRegulation(season).ruleSetId)), teamId => program.teams[teamId]?.installed.length ?? 0, driver => playing.morale?.[driver.id]);
    // [MD16] Y con el ritmo y la fiabilidad de la pretemporada en los 4 primeros Grandes Premios (solo tu coche).
    const testing = preseasonNow(playing, year, grandsPrixRun(championship)), mine = management.playerTeamId;
    const cars = stock.map(car => (car.driver.teamId === mine ? { ...car, team: withPreseason({ [mine]: car.team }, mine, testing)[mine] } : car));
    const teamName = (teamId: string) => form[teamId]?.name ?? TEAMS[teamId]?.name ?? teamId;
    const run = (format: 'gp' | 'sprint') => {
      const laps = format === 'sprint' ? sprintLaps(circuit.lapLengthMeters) : circuit.totalLaps;
      const result = quickRace({ cars, seed: challengeSeed(playing.seed, `carrera-${year}-${round.round}-${format}`), format, totalLaps: laps, lapLengthMeters: circuit.lapLengthMeters,
        rain: isRainScenario(roundWeather(season, round, format)), teamName, points: seasonRegulation(season).points, wetBonus: { [management.playerTeamId]: perkRain(perkIds(playing)) } });
      return { result, laps, km: laps * circuit.lapLengthMeters / 1000 };
    };
    let career = { championship, components, program, season, archive: seasonArchive, management };
    let history = raceHistory;
    const note = (result: RaceResult, format: 'gp' | 'sprint', id: string) => {
      const [winner, p2, p3] = result.rows;
      const mine = result.rows.find(row => roster[selectedDriverId]?.code === row.driverCode) ?? winner;
      history = [{ id, dateFormatted: new Date().toLocaleDateString('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }),
        trackName: `${circuit.name}${format === 'sprint' ? ' · sprint' : ''} · simulada`, winnerName: winner.driverName, winnerTeam: winner.teamName, winnerTeamColor: TEAMS[winner.teamId]?.color ?? '#888888',
        p2Name: p2?.driverName ?? '', p3Name: p3?.driverName ?? '', userDriverName: mine.driverName, userDriverPos: mine.position ?? 20, winnerStrategy: 'Simulada', totalRaceTime: '—' }, ...history].slice(0, 10);
    };
    if (round.sprint && season.weekend?.round !== round.round) {
      const sprint = run('sprint'), id = `sim_${Date.now()}_s`;
      const settled = settleRace(career, { counts: true, id, circuitId: round.circuitId, result: sprint.result, format: 'sprint', raceKm: sprint.km, playerCodes });
      career = { championship: settled.championship, components: settled.components, program: settled.program, season: settled.season, archive: settled.archive, management: settled.management ?? management };
      note(sprint.result, 'sprint', id);
    }
    const gp = run('gp'), id = `sim_${Date.now()}`;
    const developed = developmentAfter(gp.result, gp.laps);
    saveDevelopment(developed);
    const settled = settleRace(career, { counts: true, id, circuitId: round.circuitId, result: gp.result, format: 'gp', raceKm: gp.km, playerCodes, objective: roundObjective(management, season, round.round) });
    if (settled.winter && settled.management) saveDevelopment(ageAttributes(developed, Object.values(rosterOf(settled.management.contracts)), settled.management.ages));
    applyCareer(settled);
    // [MD4] Tras el Gran Premio, quizá un dilema.
    postRaceRebufo(settled, gp.result.rows, round.round);
    queueChallengeDilemma(settled, gp.result.rows, round.round);
    note(gp.result, 'gp', id);
    setRaceHistory(history);
    try { localStorage.setItem('f1_race_history', JSON.stringify(history)); } catch (e) { console.error(e); }
    if (settled.management) {
      const report = buildRoundReport({
        before: management, after: settled.management, championship: settled.closed ? addRace(career.championship, id, round.circuitId, gp.result, 'gp') : settled.championship,
        round: round.round, circuitName: circuit.name, teamName: shortNameOf(management.playerTeamId, seasonForm(season)), format: 'gp', rows: gp.result.rows,
        gains: Object.values(roster).filter(driver => driver.teamId === management.playerTeamId).flatMap(driver => {
          const keys = Object.keys(developed.lastGains[driver.id] ?? {}) as AttributeKey[];
          return keys.length ? [{ code: driver.code, text: keys.map(key => `+1 ${ATTRIBUTE_LABEL[key].toLowerCase()}`).join(', ') }] : [];
        }),
      });
      showRoundReport({ ...report, totalRounds: seasonRounds(season) });
      setCurrentView('report');
    }
  }, [championship, season, roster, development, program, components, seasonArchive, management, raceHistory, selectedDriverId, playerCodes, developmentAfter, saveDevelopment, applyCareer, showRoundReport, queueChallengeDilemma, postRaceRebufo]);

  // [UX6] En 3D se recorren solo las cámaras del dispositivo (la libre, solo con ratón; en el móvil, cinco).
  const handleCycleCameraMode = useCallback(() => {
    if (camera.view3d) camera.mode3d = nextCameraFor(raceLayout(viewportWidth), { raton: hasMouse() }, camera.mode3d);
    else camera.cycleMode();
    setCameraMode(camera.view3d ? camera.mode3d : camera.currentMode);
  }, [camera, viewportWidth]);
  // [UX6] Si la cámara activa no existe en este dispositivo (la libre al pasar al móvil), se pasa a la primera.
  useEffect(() => {
    if (!camera.view3d) return;
    const fit = cameraFor(raceLayout(viewportWidth), { raton: hasMouse() }, camera.mode3d);
    if (fit !== camera.mode3d) { camera.mode3d = fit; setCameraMode(fit); }
  }, [camera, viewportWidth, cameraMode]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (currentView !== 'race') return;
      // [R48] Al escribir (nombre de la partida) las teclas son texto, no atajos.
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;

      if (e.key === 'Escape') {
        handleSelectCar(null);
      } else if (e.key.toLowerCase() === 'c') {
        handleCycleCameraMode();
      } else {
        // [PW1, 10/12/2026] Teclas 1 a 4: ×1, ×2, ×4 y ×8 (el 5 y el 6 ya no hacen nada). En pausa, Espacio sigue a la
        // velocidad que se llevaba (antes, siempre a ×1).
        const speed = raceKeySpeed(e.key, isPaused, speedMultiplier);
        if (speed === null) return;
        if (e.key === ' ') { e.preventDefault(); handleSpeedChange(speed); } else handleSpeedPick(speed);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentView, handleSelectCar, handleSpeedChange, handleSpeedPick, isPaused, speedMultiplier, handleCycleCameraMode]);


  const goHomeRef = useRef(goHomeNow);
  useEffect(() => { goHomeRef.current = goHomeNow; }, [goHomeNow]);
  const activeLuckEventRef = useRef(activeLuckEvent);
  useEffect(() => { activeLuckEventRef.current = activeLuckEvent; }, [activeLuckEvent]);

  const favoriteCar = cars.find(c => c.driver.id === selectedDriverId) || cars[0];
  // [Q11] Resolve both team pilots for dual-panel BoxControls
  const teamCars = useMemo(() => {
    if (!roster[selectedDriverId]) return [favoriteCar];
    return playerDriverIds(roster, selectedDriverId)
      .map(dId => cars.find(c => c.driver.id === dId))
      .filter((c): c is CarState => c !== undefined);
  }, [cars, selectedDriverId, favoriteCar, roster]);
  // [R54] El motor sabe qué coches lleva el jugador: en ellos el estratega propone y no ejecuta nada sin confirmación.
  useEffect(() => {
    simulation.setPlayerCars(playerDriverIds(roster, selectedDriverId));
  }, [simulation, selectedDriverId, roster]);
  // ── R32: avisos breves (máx. 3 a la vez, caducan solos, sin robar el foco) ──
  const [notices, setNotices] = useState<RaceNotice[]>([]);
  const noticeSeq = useRef(0);
  const lastFlag = useRef<RaceFlagState>('green');
  const lastPitLane = useRef(new Map<number, boolean>());
  const lastDnfId = useRef<string | null>(null);

  const pushNotice = useCallback((tone: RaceNoticeTone, tag: string, text: string) => {
    const id = ++noticeSeq.current;
    setNotices(list => [...list, { id, tone, tag, text }].slice(-3));
    window.setTimeout(() => setNotices(list => list.filter(n => n.id !== id)), NOTICE_MS);
  }, []);

  noticeRef.current = pushNotice;
  // [GP6] Lo que muestra el panel de la vuelta de formación (de la vista de equipo, una vez por segundo).
  const formationCars = useMemo(() => {
    if (sharedRef.current || !/^(formation-lap|grid-parking|grid-ready|lights-[1-5])$/.test(lightState)) return [];
    return teamCars.flatMap(car => {
      const view = ownView(car.id)?.start;
      if (!view) return [];
      const watch = view.watchCarId !== null ? cars.find(c => c.id === view.watchCarId)?.driver.code ?? null : null;
      return [{ carId: car.id, code: car.driver.code, name: car.driver.lastName, grid: car.currentPosition, compound: car.tires.compound,
        wheelsC: view.wheelsC, brakeC: view.brakeC, warm: view.warm as WarmMode, mode: view.mode as StartMode, watchCode: watch }];
    });
  }, [lightState, teamCars, ownView, cars]);
  // [GP6] Lo que dice el ingeniero por radio (la salida elegida, la parada del rival vigilado), como aviso.
  const radioSeen = useRef(new Set<string>());
  useEffect(() => {
    for (const car of teamCars) for (const r of ownView(car.id)?.start?.radio ?? []) {
      const key = `${car.id}|${r.kind}|${r.timeSec}`;
      if (radioSeen.current.has(key)) continue;
      radioSeen.current.add(key);
      pushNotice(r.kind === 'vigilado' ? 'warning' : 'info', `RADIO · ${car.driver.code}`, r.text);
    }
  }, [teamCars, ownView, pushNotice]);
  useEffect(() => { if (currentView !== 'race') radioSeen.current.clear(); }, [currentView]);
  // [T4.16] El audio se calla fuera de la carrera, en pausa y con la página oculta; al salir de la carrera se libera.
  useEffect(() => {
    const sync = () => {
      radioQuiet.current = document.hidden || isPaused || currentView !== 'race';
      audio.setPaused(document.hidden || isPaused || currentView !== 'race');
      music.setHidden(document.hidden);
    };
    sync();
    if (currentView !== 'race') { audio.dispose(); audioSeen.current = null; }
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [audio, music, isPaused, currentView]);
  // [AV3] La pista de cada pantalla y el volumen de la música (sonido × música).
  useEffect(() => {
    music.update({ scene: musicScene({ view: currentView, preRace: preRace !== null || entryCurtain, podium: isFinished && podiumCars.length >= 3 && !partyHold, seasonEnd: seasonEnd !== null || titleMusic !== false }),
      volume: AUDIO_LEVELS[audioLevel] * MUSIC_LEVELS[musicLevel] });
  }, [music, currentView, preRace, entryCurtain, isFinished, podiumCars, partyHold, seasonEnd, titleMusic, audioLevel, musicLevel]);

  // [AV7] El ganador: cuando ya toca el podio (tras el muro y los fuegos) y antes de que salga. El podio en 3D se monta
  // detrás cuando la cortinilla ya está quieta; el dado y los avisos de abandono también la esperan. Una carrera que se abre ya acabada no lo repite.
  const podiumReady = isFinished && podiumCars.length >= 3 && !partyHold;
  const winnerDue = podiumReady && !winnerSeen && curtainDue('ganador', { ...curtainMoment(), resumed: !sawRunning.current });
  const winnerUp = useRef(false);
  useEffect(() => {
    if (!winnerDue || winnerUp.current) return;
    winnerUp.current = true;
    void import('./components/Podium3D').catch(() => { /* el podio sale en 2D */ });
    const { driver, team, id } = podiumCars[0], start = simulation.pitLaneStarters.includes(driver.id) ? null : simulation.cars.find(c => c.id === id)?.gridPosition;
    const card = winnerCurtain({ circuit: OFFICIAL_CIRCUITS[simulation.circuitId], winner: { ...driver, team: curtainTeam(team), start }, result: slowView?.result as RaceResult | null ?? null,
      championship: mode === 'career' && raceCounts ? championship : null, own: playerCodes.includes(driver.code), car: curtainCar(team) });
    void curtainStage.play(card, { settled: () => setWinnerSeen(true) }, { still: reducedMotion() }).then(() => { winnerUp.current = false; });
  }, [winnerDue, podiumCars, simulation, slowView, mode, raceCounts, championship, playerCodes, curtainTeam, curtainCar]);

  // El golpe de suerte de un rival no interrumpe: se aplica solo y queda como aviso. La modal es para los pilotos propios.
  const ownLuckEvent = activeLuckEvent && teamCars.some(car => car.id === activeLuckEvent.luckyCarId) ? activeLuckEvent : null;
  const rivalLuckId = useRef<string | null>(null);
  useEffect(() => {
    if (!activeLuckEvent || ownLuckEvent || rivalLuckId.current === activeLuckEvent.id) return;
    rivalLuckId.current = activeLuckEvent.id;
    pushNotice('info', 'Suerte', `${activeLuckEvent.luckyDriverName} (dado ${activeLuckEvent.rollValue}): ${activeLuckEvent.rewardTitle}`);
    dismissedLuck.current = activeLuckEvent.id;
    void sendOrder({ kind: 'luckReward', eventId: activeLuckEvent.id }).then(() => sendOrder({ kind: 'luckClear' }));
    setActiveLuckEvent(null);
  }, [activeLuckEvent, ownLuckEvent, pushNotice, sendOrder]);

  const clearNotices = useCallback(() => {
    setNotices([]);
    lastFlag.current = 'green';
    lastPitLane.current.clear();
    lastDnfId.current = null;
  }, []);

  // [R24] Avisos del muro para los coches del jugador: por prioridad, como mucho tres a la vez y sin repetirse
  // mientras dure la causa.
  const wallActive = useRef(new Set<string>());
  const wallProposed = useRef(new Set<string>());
  useEffect(() => {
    if (currentView !== 'race') { wallActive.current = new Set(); wallProposed.current = new Set(); return; }
    const timer = window.setInterval(() => {
      // [N3] Lo leen de las vistas del motor: la lenta (estado de cada coche) y la del equipo (muro y propuestas).
      const state = raceStore.getState();
      const slow = state.slow;
      if (!slow || slow.finished) return;
      const racing = slow.light === 'racing';
      const running = new Set(slow.cars.filter(car => car.status === 'running').map(car => car.id));
      const ownCars = Object.values(state.teams).flatMap(team => team.cars);
      if (racing) {
        const readings = ownCars.filter(car => running.has(car.id))
          .map(car => car.reading as WallReading | null).filter((reading): reading is WallReading => reading !== null);
        const next = nextAlerts(wallAlerts(readings), wallActive.current);
        wallActive.current = next.active;
        for (const alert of next.show) pushNotice(alert.tone, 'Muro', alert.text);
      }
      // [R54] Una propuesta de parada nueva se avisa una vez; las de ritmo, que hay casi cada vuelta, solo se ven en el muro.
      for (const own of ownCars) {
        const car = { driver: { code: own.code } };
        for (const proposal of own.proposals as WallProposal[]) {
          const seen = `${proposal.id}@${proposal.timeSec}`;
          // [T4.12] La de salida llega en la parrilla, antes del semáforo; las de parada, en carrera.
          if (proposal.kind === 'ritmo' || (proposal.kind === 'parada' && !racing) || wallProposed.current.has(seen)) continue;
          wallProposed.current.add(seen);
          pushNotice('info', 'Muro', proposal.kind === 'salida'
            ? `${car.driver.code}: el estratega propone salir con ${proposal.compound ? COMPOUND_LABEL[proposal.compound] : 'otro neumático'} · ${proposal.reason}`
            : `${car.driver.code}: el estratega propone parar · ${proposal.reason}`);
        }
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [currentView, pushNotice]);

  // ── [R48] Partidas: ranuras con nombre, autoguardado y carga ──
  const refreshSlots = useCallback(() => setSlots(saveStore ? saveStore.list() : []), [saveStore]);

  const buildSave = useCallback((name: string): SaveGame => createSave({
    name,
    savedAt: new Date().toISOString(),
    career: { championship, development, components, program, archive: seasonArchive, history: raceHistory, season, management, ...(challenge ? { challenge } : {}) },
    selection: { driverId: selectedDriverId, circuitId: selectedCircuitId, raceFormat, weatherScenarioId, luckVariant: luckVariantEnabled, setups, counts: raceCounts },
    race: raceLive ? createSnapshot(simulation) : null,
  }), [setups, championship, development, components, program, seasonArchive, raceHistory, selectedDriverId, selectedCircuitId, raceFormat, weatherScenarioId, luckVariantEnabled, raceLive, simulation, season, management, raceCounts, challenge]);

  // [N3] Guardar durante la carrera pide antes el estado al motor.
  const handleSaveGame = useCallback((name: string) => { void syncFromEngineRef.current().then(() => saveGameRef.current(name)); }, []);
  const saveGameNow = useCallback((name: string) => {
    if (!saveStore) { setSaveMessage({ tone: 'error', text: 'Este navegador no permite guardar partidas' }); return; }
    const save = buildSave(name);
    const outcome = saveStore.save(save);
    refreshSlots();
    if (outcome.ok) {
      setSaveName(save.name);
      setSavedAt(Date.now()); setClock(Date.now());
      try { localStorage.setItem(SAVE_NAME_KEY, save.name); } catch (e) { console.error(e); }
      void ensurePersistent();
    }
    const text = outcome.ok ? `Partida guardada: ${save.name}` : outcome.error ?? 'No se pudo guardar la partida';
    setSaveMessage({ tone: outcome.ok ? 'ok' : 'error', text });
    if (currentView === 'race') pushNotice(outcome.ok ? 'ok' : 'danger', 'Partida', text);
  }, [saveStore, buildSave, refreshSlots, currentView, pushNotice]);
  const saveGameRef = useRef(saveGameNow);
  useEffect(() => { saveGameRef.current = saveGameNow; }, [saveGameNow]);

  /** Sustituye la partida actual por `save`. Si lleva carrera, se carga primero: si falla, no se toca nada. */
  const applySave = useCallback((save: SaveGame): string | null => {
    if (save.race) {
      const outcome = restoreSnapshot(simulation, save.race);
      if (!outcome.ok) return outcome.errors.slice(0, 3).join(' · ');
      pauseSavedRace(simulation); // [PW1] En pausa y, al seguir, como mucho a ×8 (las partidas de antes podían ir a ×16 o ×32).
    } else {
      simulation.setStartingGrid(null);
      simulation.setCircuit(OFFICIAL_CIRCUITS[save.selection.circuitId] ? save.selection.circuitId : 'barcelona');
    }
    const career = save.career, selection = save.selection;
    // [MD1] La partida dice si es de Desafío (y con qué semilla); va antes que la temporada, que la usa.
    saveChallenge(career.challenge && typeof career.challenge.seed === 'string' ? parseChallenge(career.challenge) : null);
    saveChampionship(career.championship);
    saveDevelopment(career.development);
    saveComponents(Object.keys(DRIVERS).reduce((s, id) => ensureDriver(s, id), career.components));
    saveProgram(career.program);
    saveSeason(savedSeasonWithYear(save));
    saveManagement(savedManagement(save));
    setRaceCounts(savedRaceCounts(save));
    setSeasonEnd(null);
    setPenaltyNotice([]);
    setSeasonArchive(career.archive);
    setRaceHistory(career.history);
    try {
      localStorage.setItem(SEASONS_STORAGE_KEY, JSON.stringify(career.archive));
      localStorage.setItem('f1_race_history', JSON.stringify(career.history));
      localStorage.setItem('f1_d20_variant', selection.luckVariant ? 'on' : 'off');
    } catch (e) { console.error(e); }
    setSelectedDriverId(DRIVERS[selection.driverId] ? selection.driverId : 'alonso');
    // [R54] Los guardados anteriores no dicen qué coches son del jugador.
    simulation.setPlayerCars(playerDriverIds(rosterOf(savedManagement(save).contracts), selection.driverId));
    setSelectedCircuitId(save.race?.circuitId ?? (OFFICIAL_CIRCUITS[selection.circuitId] ? selection.circuitId : 'barcelona'));
    setRaceFormat(selection.raceFormat === 'clasificacion' || selection.raceFormat === 'sprint' ? selection.raceFormat : 'directo');
    setWeatherScenarioId(selection.weatherScenarioId);
    setLuckVariantEnabled(selection.luckVariant);
    saveSetups(Object.fromEntries(Object.entries(selection.setups ?? {}).map(([id, value]) => [id, normalizeSetup(value)])));
    setQualifyingSetups(null);
    setQualifying(null);
    setGridChanges([]);
    camera.resetToFullTrack();
    setSelectedCarId(null);
    setDetailOpen(false);
    clearNotices();
    setIsFinished(simulation.isFinished);
    setPodiumCars(simulation.podiumCars);
    setLightState(simulation.lightState);
    setRaceLive(Boolean(save.race));
    suspendedRef.current = null;
    setRaceSuspended(false);
    autosaveWarned.current = false;
    setCurrentView(save.race ? 'race' : 'home');
    // [N3] La carrera cargada arranca en el motor (si ya se estaba en carrera, se sustituye).
    if (save.race) restartEngine();
    return null;
  }, [restartEngine, simulation, camera, saveChampionship, saveDevelopment, saveComponents, saveProgram, saveManagement, clearNotices, saveSetups, saveChallenge]);

  const handleLoadGame = useCallback((id: string) => {
    if (!saveStore) return;
    const loaded = saveStore.load(id);
    if (!loaded.save) { setSaveMessage({ tone: 'error', text: `No se pudo cargar la partida: ${loaded.errors.slice(0, 3).join(' · ')}` }); return; }
    const failure = applySave(loaded.save);
    if (failure) { setSaveMessage({ tone: 'error', text: `No se pudo cargar la carrera en curso: ${failure}` }); return; }
    if (id !== AUTOSAVE_ID) {
      setSaveName(loaded.save.name);
      try { localStorage.setItem(SAVE_NAME_KEY, loaded.save.name); } catch (e) { console.error(e); }
    }
    const label = id === AUTOSAVE_ID ? AUTOSAVE_LABEL : loaded.save.name;
    setSaveMessage({ tone: loaded.diagnostics.length ? 'info' : 'ok', text: [`Partida cargada: ${label}.`, ...loaded.diagnostics].join(' ') });
    if (loaded.save.race) pushNotice('info', 'Partida', `${label}: carrera cargada en pausa`);
  }, [saveStore, applySave, pushNotice]);

  const handleExportGame = useCallback((id: string) => {
    if (!saveStore) return;
    const loaded = saveStore.load(id);
    if (!loaded.save) { setSaveMessage({ tone: 'error', text: `No se pudo exportar la partida: ${loaded.errors.slice(0, 3).join(' · ')}` }); return; }
    const label = id === AUTOSAVE_ID ? AUTOSAVE_LABEL : loaded.save.name;
    const url = URL.createObjectURL(new Blob([exportSave({ ...loaded.save, name: label })], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `f1sim-${label.toLowerCase().replace(/[^a-z0-9áéíóúüñ]+/g, '-').replace(/^-|-$/g, '') || 'partida'}.json`;
    link.click();
    URL.revokeObjectURL(url);
    setSaveMessage({ tone: 'ok', text: `Partida exportada: ${link.download}` });
  }, [saveStore]);

  const handleImportGame = useCallback((text: string) => {
    if (!saveStore) return;
    const outcome = importSave(text);
    if (!outcome.save) { setSaveMessage({ tone: 'error', text: `No se pudo importar el archivo: ${outcome.errors.slice(0, 3).join(' · ')}` }); return; }
    // No pisa una ranura que ya exista con ese nombre.
    const taken = new Set(saveStore.list().map(slot => slot.id));
    const base = outcome.save.name.trim() || 'Partida importada';
    let name = base;
    for (let copy = 2; taken.has(SaveStore.slotId(name)); copy++) name = `${base.slice(0, 34)} (${copy})`;
    const stored = saveStore.save({ ...outcome.save, name });
    refreshSlots();
    setSaveMessage(stored.ok
      ? { tone: outcome.diagnostics.length ? 'info' : 'ok', text: [`Partida importada: ${name}. Pulsa «${outcome.save.race ? 'Continuar carrera' : 'Cargar'}» para usarla.`, ...outcome.diagnostics].join(' ') }
      : { tone: 'error', text: stored.error ?? 'No se pudo guardar la partida importada' });
  }, [saveStore, refreshSlots]);

  const handleDeleteGame = useCallback((id: string) => {
    if (!saveStore) return;
    saveStore.remove(id);
    refreshSlots();
    setSaveMessage({ tone: 'info', text: 'Partida borrada' });
  }, [saveStore, refreshSlots]);

  // Autoguardado: cada 30 s reales en carrera, al volver al paddock y al cerrar, recargar u ocultar la página.
  // [N3] Guarda la copia de la pestaña, que se pone al día con el motor cada pocos segundos (al cerrar no da tiempo a pedirlo).
  const autosave = useCallback(() => {
    if (!saveStore || !raceLive) return;
    const outcome = saveStore.save(buildSave(AUTOSAVE_LABEL), { auto: true });
    refreshSlots();
    if (!outcome.ok && !autosaveWarned.current) {
      autosaveWarned.current = true;
      pushNotice('warning', 'Partida', 'Autoguardado sin espacio: borra o exporta alguna partida');
    }
  }, [saveStore, raceLive, buildSave, refreshSlots, pushNotice]);
  const autosaveRef = useRef(autosave);
  useEffect(() => { autosaveRef.current = autosave; }, [autosave]);
  // [LU1] La carrera libre no es de ninguna partida: se guarda aparte, mientras dura, para recuperarla si la página se recarga
  // (el navegador del móvil lo hace para liberar memoria). Solo empezada, sin acabar y en solitario.
  const freeAutosave = useCallback(() => {
    if (mode !== 'free' || sharedRef.current || simulation.isFinished || simulation.lightState === 'idle') return;
    saveFreeRace(localStorage, {
      race: createSnapshot(simulation), savedAt: new Date().toISOString(),
      selection: { driverId: selectedDriverId, circuitId: simulation.circuitId, raceFormat, weatherScenarioId, luckVariant: luckVariantEnabled, setups },
    });
  }, [mode, simulation, selectedDriverId, raceFormat, weatherScenarioId, luckVariantEnabled, setups]);
  const freeAutosaveRef = useRef(freeAutosave);
  useEffect(() => { freeAutosaveRef.current = freeAutosave; }, [freeAutosave]);
  useEffect(() => {
    if (mode !== 'free' || (currentView !== 'race' && !raceSuspended)) return;
    const onPageHide = () => freeAutosaveRef.current();
    const onVisibility = () => { if (document.visibilityState === 'hidden') freeAutosaveRef.current(); };
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibility);
    const timer = currentView === 'race' ? window.setInterval(() => { void syncFromEngineRef.current().then(() => freeAutosaveRef.current()); }, AUTOSAVE_MS) : undefined;
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisibility);
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, [mode, currentView, raceSuspended]);
  useEffect(() => {
    if (!raceLive) return;
    const onPageHide = () => autosaveRef.current();
    const onVisibility = () => { if (document.visibilityState === 'hidden') autosaveRef.current(); };
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibility);
    const timer = currentView === 'race' ? window.setInterval(() => { void syncFromEngineRef.current().then(() => autosaveRef.current()); }, AUTOSAVE_MS) : undefined;
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisibility);
      if (timer !== undefined) window.clearInterval(timer);
    };
  }, [raceLive, currentView]);

  // ── [R49] Parc fermé: cambios de setup tras la clasificación y salida desde el pit lane ──
  const parcFermeStarts = useMemo(() => {
    if (!qualifying || !qualifyingSetups) return [];
    const starters = Object.keys(qualifyingSetups)
      .map(driverId => ({ driverId, check: parcFermeCheck(qualifyingSetups[driverId], setups[driverId]) }))
      .filter(entry => !entry.check.allowed)
      .map(entry => ({ driverId: entry.driverId, reason: pitLaneReason(entry.check) }));
    return withPitLaneStarts(simulation.cars.map(c => c.driver.id), starters).pitLane;
  }, [qualifying, qualifyingSetups, setups, simulation]);

  const handleSetupChange = useCallback((driverId: string, setup: CarSetup) => {
    saveSetups({ ...setups, [driverId]: setup });
  }, [setups, saveSetups]);

  const handleContinueFromQualifying = useCallback(() => {
    // [N3] Antes de la salida el motor no ha avanzado: los cambios de parc fermé van en la copia y el motor arranca de ella.
    simulation.setCarSetups({ ...(raceCounts ? practiceFor(season, nextRound(championship, season)?.round)?.rivalSetups : undefined), ...playerSetups });
    if (parcFermeStarts.length) simulation.setPitLaneStarters(parcFermeStarts.map(start => start.driverId));
    setQualifying(null);
    for (const start of parcFermeStarts) pushNotice('warning', 'Salida', `${DRIVERS[start.driverId]?.code ?? start.driverId} sale desde el pit lane: ${start.reason.toLowerCase()}`);
    // [MJ11, 20/11/2026] Tras la clasificación, el plan de carrera (al simular, la salida va sola).
    if (autoStartingRef.current) simulation.startRaceSequence(); else setPlanOpen(true);
    if (sessionRef.current) restartEngine();
  }, [restartEngine, simulation, playerSetups, parcFermeStarts, pushNotice, raceCounts, season, championship]);

  // [V8] Simular el Gran Premio que toca: se prepara como una carrera normal y el motor la corre sin pintarla, a
  // trozos para no bloquear la página, con el estratega al mando de los coches del jugador. Al acabar se liquida por el
  // mismo camino que una carrera vista (puntos, dinero, componentes e informe de la ronda).
  const [autoRace, setAutoRace] = useState<{ lap: number; total: number } | null>(null);
  const autoRequested = useRef(false);
  const autoLatest = useRef({ goHome: () => {}, fromQualifying: () => {}, fromPenalties: () => {}, qualifying: false, penalties: false, playerIds: [] as string[] });
  // [N3] Motor de la carrera: arranca al entrar en carrera (y al recargar o reiniciar) con el snapshot de la copia de la
  // pestaña y se para al salir. Simular el Gran Premio (V8) corre en la propia pestaña, sin motor aparte.
  useEffect(() => {
    if (currentView !== 'race' || autoRace || autoRequested.current) return;
    const link = typeof Worker !== 'undefined' ? new WorkerLink() : (() => { const local = new LocalLink(); local.run(); return local; })();
    // [N8] En una carrera compartida, la pantalla habla con el motor a través del anfitrión que la reparte.
    const shared = sharedRef.current;
    // [MJ9, 20/11/2026] Si un invitado se va de la sala (o vuelve), el anfitrión lo ve con su nombre.
    const sharedHost = shared ? new SharedRaceHost({ link, transport: shared.transport, store: raceStore, linkStore, names: shared.names,
      onPresence: (_uid, name, op) => presenceNoticeRef.current(name, op) }) : null;
    sharedHostRef.current = sharedHost;
    const session = sharedHost ? sharedHost.session : new RaceSession({ link, store: raceStore, linkStore });
    sessionRef.current = session;
    const teams = [...new Set(playerDriverIds(roster, selectedDriverId).map(id => roster[id]?.teamId).filter((id): id is string => Boolean(id)))];
    roomStore.getState().setTeams(shared ? [shared.hostTeamId] : teams);
    setFastSample(null);
    podiumIdsRef.current = '';
    void (sharedHost && shared
      ? sharedHost.start({ db: shared.db, code: shared.code, snapshot: createSnapshot(simulation), config: raceConfig(), roster: raceRosterOf(simulation),
        circuitId: simulation.circuitId, weather: shared.weather, format: shared.format, publish: !qualifyingRef.current,
        hostUid: shared.hostUid, hostTeamId: shared.hostTeamId, players: shared.players })
      : session.start({ snapshot: createSnapshot(simulation), config: raceConfig(), teams, roster: raceRosterOf(simulation) }))
      .then(outcome => { if (!outcome.ok) noticeRef.current('danger', 'Motor', `No se pudo arrancar la carrera: ${outcome.errors.slice(0, 2).join(' · ')}`); });
    const sync = window.setInterval(() => { void syncFromEngineRef.current(); }, MIRROR_SYNC_MS);
    return () => {
      window.clearInterval(sync);
      if (sessionRef.current === session) sessionRef.current = null;
      if (sharedHost) sharedHost.stop(); else session.stop();
    };
    // Solo al entrar o salir de la carrera, al rearrancarla y al empezar o acabar la simulación del Gran Premio.
  }, [currentView, engineEpoch, autoRace]);

  // [N8] «Empezar» en la sala: carrera libre con el circuito y el tiempo de la sala y el equipo del anfitrión; se arranca
  // cuando los ajustes ya están puestos (un render después).
  useEffect(() => {
    if (!sharedPending || mode !== 'free' || selectedCircuitId !== sharedPending.circuitId || weatherScenarioId !== sharedPending.weather) return;
    setSharedPending(null);
    handleStartRaceFromHome();
  }, [sharedPending, mode, selectedCircuitId, weatherScenarioId, handleStartRaceFromHome]);
  // Al salir de la carrera compartida, la sala se cierra (la siguiente carrera en la misma sala es N9).
  useEffect(() => {
    if (currentView === 'race' || currentView === 'room' || sharedPending) return;
    const shared = sharedRef.current;
    if (!shared) return;
    sharedRef.current = null;
    sharedHostRef.current = null;
    shared.transport.stop();
    void leaveRoom(shared.db, shared.code).catch(() => {});
  }, [currentView, sharedPending]);

  // [Móvil P2] «Simular hasta el final»: la carrera en curso pasa a la pestaña, el estratega la lleva a la bandera a cuadros y
  // el motor arranca otra vez con ella terminada: el resultado se ve como el de una carrera seguida entera.
  const endTimer = useRef(0);
  useEffect(() => { if (currentView !== 'race') { window.clearTimeout(endTimer.current); endTimer.current = 0; } }, [currentView]);
  const handleSimulateToEnd = useCallback(async () => {
    if (sharedRef.current || endTimer.current) return;
    endTimer.current = -1;
    await syncFromEngineRef.current();
    const speed = Math.min(8, simulation.speedMultiplier);
    autoRan.current = true;
    // Si aún no se ha salido, el plan y la radio del ingeniero se cierran: decide el estratega.
    setPlanOpen(false);
    setStartRadio(null);
    startRadioDoneRef.current = null;
    startAutoRace(simulation, simulation.cars.filter(car => autoLatest.current.playerIds.includes(car.driver.id)).map(car => car.id));
    setAutoRace({ lap: Math.min(simulation.totalLaps, simulation.leaderLap), total: simulation.totalLaps });
    const run = () => {
      const done = advanceAutoRace(simulation, document.hidden ? AUTO_RACE_HIDDEN_CHUNK_MS : AUTO_RACE_CHUNK_MS);
      setAutoRace(done ? null : { lap: Math.min(simulation.totalLaps, simulation.leaderLap), total: simulation.totalLaps });
      if (!done) { endTimer.current = window.setTimeout(run, 0); return; }
      endTimer.current = 0;
      simulation.setFixedStep(RACE_STEP_SEC);
      simulation.setSpeed(speed);
      setIsPaused(false);
    };
    endTimer.current = window.setTimeout(run, 0);
  }, [simulation]);
  const handleSkipFormation = useCallback(() => sendOrder({ kind: 'skipFormation' }), [sendOrder]);

  const handleSimulateRound = useCallback(() => {
    autoRequested.current = true;
    handleStartRaceFromHome();
  }, [handleStartRaceFromHome]);
  useEffect(() => {
    if (currentView !== 'race' || !autoRequested.current) return;
    autoRequested.current = false;
    autoRan.current = true;
    const latest = autoLatest.current;
    setQualifyingLive(false);
    autoStartingRef.current = true;
    if (latest.qualifying) latest.fromQualifying();
    else if (latest.penalties) latest.fromPenalties();
    autoStartingRef.current = false;
    startAutoRace(simulation, simulation.cars.filter(car => latest.playerIds.includes(car.driver.id)).map(car => car.id));
    setAutoRace({ lap: 0, total: simulation.totalLaps });
    let timer = 0;
    const run = () => {
      // Con la pestaña en segundo plano el navegador solo deja un turno por segundo: se aprovecha entero.
      const done = advanceAutoRace(simulation, document.hidden ? AUTO_RACE_HIDDEN_CHUNK_MS : AUTO_RACE_CHUNK_MS);
      setAutoRace({ lap: Math.min(simulation.totalLaps, simulation.leaderLap), total: simulation.totalLaps });
      if (done) { simulation.setFixedStep(RACE_STEP_SEC); setAutoRace(null); timer = window.setTimeout(() => autoLatest.current.goHome(), 0); }
      else timer = window.setTimeout(run, 0);
    };
    timer = window.setTimeout(run, 0);
    return () => window.clearTimeout(timer);
  }, [currentView, simulation]);

  // Aviso cuando el semáforo del pit lane se pone en verde para un coche del jugador.
  const lastPitStart = useRef(new Map<number, string | undefined>());
  useEffect(() => {
    if (currentView !== 'race') return;
    for (const car of teamCars) {
      const was = lastPitStart.current.get(car.id);
      lastPitStart.current.set(car.id, car.pitLaneStart);
      if (was === 'espera' && car.pitLaneStart === 'saliendo') pushNotice('ok', 'Salida', `${car.driver.code}: semáforo del pit lane en verde`);
    }
  }, [teamCars, currentView, pushNotice]);

  // [Móvil P0] Cerrar el aviso «Carrera en pausa»: no vuelve hasta que se deje otra carrera a medias o se abra el juego de nuevo.
  const [resumeHidden, setResumeHidden] = useState(false);
  // [Móvil P0] El menú de carrera (y su ventana de reiniciar) y el aviso de salir paran la carrera mientras están abiertos.
  const [raceMenuOpen, setRaceMenuOpen] = useState(false);
  const menuHeld = useRef(false);

  // [LU1] Salir en mitad de una carrera en solitario la deja en pausa: el motor se para, la copia se pone al día y se queda
  // como estaba (el inicio ofrece «Volver a la carrera»). En una sala, al salir se cierra como siempre.
  const handleLeaveRace = useCallback(() => {
    const solo = !sharedRef.current;
    menuHeld.current = false;
    setResumeHidden(false);
    void (solo ? sendOrder({ kind: 'pause', paused: true }) : Promise.resolve())
      .then(() => syncFromEngineRef.current())
      .then(() => {
        autosaveRef.current();
        if (solo && !simulation.isFinished && simulation.lightState !== 'idle') {
          simulation.setSpeed(0);
          setIsPaused(true);
          suspendedRef.current = { mode: mode === 'free' ? 'free' : 'career', driverId: selectedDriverId, circuitId: simulation.circuitId };
          setRaceSuspended(true);
          freeAutosaveRef.current();
        }
        setCurrentView(afterLeaving({ shared: !solo }));
      });
  }, [sendOrder, simulation, mode, selectedDriverId]);

  /** [LU1] «Volver a la carrera»: la misma carrera, en pausa, donde se dejó (el motor arranca de la copia de la pestaña). */
  const handleResumeRace = useCallback(() => {
    const left = suspendedRef.current;
    simulation.setSpeed(0);
    setIsPaused(true);
    if (left) { setMode(left.mode); setSelectedDriverId(left.driverId); setSelectedCircuitId(left.circuitId); }
    suspendedRef.current = null;
    setRaceSuspended(false);
    setCurrentView('race');
  }, [simulation]);

  /** [LU1] La carrera libre guardada antes de recargar la página: se carga en la copia y arranca en pausa. */
  const handleResumeSavedFree = useCallback(() => {
    const saved = loadFreeRace(localStorage);
    const outcome = saved ? restoreSnapshot(simulation, saved.race) : null;
    setFreeResume(null);
    if (!saved || !outcome?.ok) {
      clearFreeRace(localStorage);
      setSaveMessage({ tone: 'error', text: 'No se pudo recuperar la carrera libre guardada' });
      return;
    }
    pauseSavedRace(simulation); // [PW1] En pausa y, al seguir, como mucho a ×8.
    const selection = saved.selection;
    setMode('free');
    if (DRIVERS[selection.driverId]) setSelectedDriverId(selection.driverId);
    setSelectedCircuitId(saved.race.circuitId);
    setRaceFormat(selection.raceFormat === 'clasificacion' || selection.raceFormat === 'sprint' ? selection.raceFormat : 'directo');
    setWeatherScenarioId(selection.weatherScenarioId as WeatherScenarioId);
    setLuckVariantEnabled(selection.luckVariant);
    camera.resetToFullTrack();
    setSelectedCarId(null);
    setDetailOpen(false);
    clearNotices();
    setIsPaused(true);
    setIsFinished(simulation.isFinished);
    setPodiumCars(simulation.podiumCars);
    setLightState(simulation.lightState);
    setPlanOpen(false);
    suspendedRef.current = null;
    setRaceSuspended(false);
    setCurrentView('race');
    restartEngine();
  }, [simulation, camera, clearNotices, restartEngine]);

  /** Cierra el aviso de abandono: con su botón, a los 7 s o porque lo cuenta la repetición (DC6). */
  const dismissDnf = () => { dismissedDnf.current = activeDnf?.id ?? null; void sendOrder({ kind: 'dnfClear' }); setActiveDnf(null); };

  // [MJ9, 20/11/2026] Salir de una carrera en curso pide confirmación (con lo que se pierde); «atrás» del móvil y recargar o cerrar la
  // pestaña también. Con la carrera terminada se sale sin preguntar.
  const [leaveAsk, setLeaveAsk] = useState(false);
  const leaveGuarded = currentView === 'race' && !isFinished;
  useLeaveGuard(leaveGuarded, () => setLeaveAsk(true));
  // [Móvil P2] Mientras se simula no se puede salir: «atrás» no abre el aviso.
  useEffect(() => { if (!leaveGuarded || autoRace) setLeaveAsk(false); }, [leaveGuarded, leaveAsk, autoRace]);
  const covered = currentView === 'race' && (raceMenuOpen || leaveAsk || Boolean(replay?.own));
  const pausedNow = useRef(isPaused);
  pausedNow.current = isPaused;
  useEffect(() => {
    const room = sharedRef.current;
    const next = menuPause({ open: covered, paused: pausedNow.current, held: menuHeld.current, guests: Boolean(room?.players.some(p => p.uid !== room.hostUid)) });
    menuHeld.current = next.held;
    if (next.pause === undefined) return;
    if (!next.pause) menuResumedAt.current = performance.now();
    void sendOrder({ kind: 'pause', paused: next.pause });
    setIsPaused(next.pause);
  }, [covered, sendOrder]);
  // [Móvil P2] Con la carrera terminada, salir (o «atrás») es lo mismo que el botón del podio: se anota el resultado y se cierra la ronda.
  const requestLeaveRace = useCallback(() => { if (leaveGuarded) setLeaveAsk(true); else if (sharedRef.current) handleLeaveRace(); else handleGoHome(); }, [leaveGuarded, handleLeaveRace, handleGoHome]);
  const presenceNoticeRef = useRef<(name: string, op: 'dropped' | 'returned') => void>(() => {});
  presenceNoticeRef.current = (name, op) => pushNotice(op === 'dropped' ? 'warning' : 'ok', 'Sala',
    op === 'dropped' ? `${name} se ha ido de la sala: el estratega lleva sus coches` : `${name} ha vuelto a la sala y recupera sus coches`);

  useEffect(() => {
    if (currentView !== 'race' || raceFlagState === lastFlag.current) return;
    lastFlag.current = raceFlagState;
    const [tone, tag, text] = FLAG_NOTICES[raceFlagState];
    pushNotice(tone, tag, text);
  }, [raceFlagState, currentView, pushNotice]);

  useEffect(() => {
    if (currentView !== 'race') return;
    for (const car of teamCars) {
      const was = lastPitLane.current.get(car.id);
      // [N3] Entrada y salida con el mismo instante que las gomas (la vista del equipo), para no anunciar las de antes.
      const now = Boolean((ownView(car.id)?.state as { isInPitLane?: boolean } | undefined)?.isInPitLane ?? car.isInPitLane);
      if (was === now) continue;
      lastPitLane.current.set(car.id, now);
      if (was === undefined) continue;
      if (now) pushNotice('info', 'Box', `${car.driver.code} entra en boxes`);
      else pushNotice('ok', 'Box', `${car.driver.code} sale de boxes con ${TYRE_WORDS[car.tires.compound] ?? car.tires.compound}`);
    }
  }, [teamCars, currentView, pushNotice, ownView]);

  // [T3.1] Un coche del jugador se sale por una escapatoria de asfalto: pierde unos segundos y sigue.
  const lastOffTrack = useRef(new Map<number, boolean>());
  useEffect(() => {
    if (currentView !== 'race') { lastOffTrack.current.clear(); return; }
    for (const car of teamCars) {
      const now = Boolean(car.offTrack), was = lastOffTrack.current.get(car.id) ?? false;
      lastOffTrack.current.set(car.id, now);
      if (now && !was) pushNotice('warning', 'Pista', `${car.driver.code} se sale por la escapatoria: pierde unos ${Math.round(car.offTrack?.lossSec ?? 0)} s`);
    }
  }, [teamCars, currentView, pushNotice]);

  useEffect(() => {
    if (!activeDnf || activeDnf.id === lastDnfId.current) return;
    lastDnfId.current = activeDnf.id;
    pushNotice('danger', 'DNF', `${activeDnf.driverCode}: ${activeDnf.reason}`);
  }, [activeDnf, pushNotice]);

  const selectedCar = selectedCarId !== null ? cars.find(car => car.id === selectedCarId) || null : null;
  // [Q13] Reincorporación estimada del piloto objetivo (el mismo que muestra el dock). [N3] Solo de los coches propios:
  // la de un rival no se sabe.
  const rejoinTarget = (selectedCar || favoriteCar).id;
  const rejoinEstimate = (ownView(rejoinTarget)?.rejoin as RejoinEstimate | undefined)
    ?? { available: false as const, carId: rejoinTarget, reason: 'solo de tus coches' };
  const activeCircuitSpec = OFFICIAL_CIRCUITS[selectedCircuitId] || OFFICIAL_CIRCUITS['barcelona'];

  // ── [T4.19] Partida en curso, menú de partidas y menú «Partida» ──
  const namedSlots = slots.filter(slot => !slot.auto);
  const autoSlot = slots.find(slot => slot.auto);
  const careerName = saveName || DEFAULT_CAREER_NAME;
  const currentSummary = careerActive
    ? { ...summarize(buildSave(careerName), 'actual', false, 0), ...(raceLive ? {} : { raceInProgress: autoSlot?.raceInProgress ?? null }) }
    : null;
  /** Marca que hay una partida en curso con ese nombre. */
  const markCareer = (name: string) => {
    setCareerActive(true);
    setMode('career');
    setSaveName(name);
    try { localStorage.setItem(CAREER_NAME_KEY, name); localStorage.setItem(SAVE_NAME_KEY, name); } catch (e) { console.error(e); }
  };
  /** Antes de cambiar de partida, la que está en curso se guarda en su ranura: no se pierde nada sin avisar. */
  const keepCurrentCareer = () => {
    if (careerActive && saveStore) { saveStore.save(buildSave(careerName)); refreshSlots(); }
  };
  /** Pone en marcha una partida recién creada (carrera profesional o Desafío). */
  const startFresh = (fresh: { name: string; career: SaveGame['career']; selection: SaveGame['selection'] }) => {
    if (applySave(createSave({ name: fresh.name, savedAt: new Date().toISOString(), career: fresh.career, selection: fresh.selection, race: null })) === null) markCareer(fresh.name);
    // [TL5] Paso que se puede saltar: tu librea.
    setLiveryEditor('new');
  };
  // ── [MD1] Desafío: una sola partida activa; la del otro modo, aparcada entera hasta que se vuelve a él ──
  const other: GameKind = liveKind === 'career' ? 'desafio' : 'career';
  const parkedOther = useMemo(() => { try { return readParked(localStorage, other); } catch { return null; } },
    // Se vuelve a leer al volver al menú (es cuando puede haber cambiado).
    [other, currentView]);
  const parkedSummary = parkedOther ? summarize(parkedOther.save, 'aparcada', false, 0) : null;
  const careerSummary = liveKind === 'career' ? currentSummary : parkedSummary;
  const challengeSummary = liveKind === 'desafio' ? currentSummary : parkedSummary;
  // [MD2] Si la partida del Desafío ya acabó (despedido) y tu mejor partida.
  const challengeOver = Boolean(liveKind === 'desafio' ? challenge?.over : parkedOther?.save.career.challenge?.over);
  const challengeBest = useMemo(() => { try { return readBest(localStorage); } catch { return null; } }, [currentView, challenge]);
  // [MD8] Las partidas del Desafío acabadas, con su crónica.
  const challengeHistory = useMemo((): ChallengeHistoryEntry[] => { try { return readHistory(localStorage); } catch { return []; } }, [currentView, challenge]);
  // [MD9] Lo desbloqueado en partidas anteriores y las 5 mejores partidas.
  const challengeUnlocks = useMemo((): string[] => { try { return readUnlocks(localStorage); } catch { return []; } }, [currentView, challenge]);
  const challengeTop = useMemo(() => { try { return readTop(localStorage); } catch { return []; } }, [currentView, challenge]);
  // [MD2] La directiva del Desafío en el centro de gestión: los objetivos del año y cómo va cada uno.
  const directive = useMemo(() => {
    if (!challenge || challenge.over) return undefined;
    const teamId = management.playerTeamId, rounds = seasonRounds(season);
    const evidence = { teamId, championship, finance: management.finance, program, rounds, roundsDone: Math.min(rounds, grandsPrixRun(championship) + season.skipped.length) };
    const goals = challengeGoals(challenge.seed, season, teamId).map(goal => goalProgress(goal, evidence));
    return <>
      {challenge.feed && <RebufoStrip feed={challenge.feed} onOpen={() => { setPhoneOpen(true); if (challengeRef.current?.feed) saveChallenge({ ...challengeRef.current, feed: readFeed(challengeRef.current.feed) }); }} />}
      <ChallengeBoardPanel year={seasonYear(season)} goals={goals} confidence={management.board.confidence} strikes={strikes(challenge.seasons ?? [])}
        collection={{ count: (challenge.perks ?? []).length, onOpen: () => setCurrentView('vitrina') }}
        chronicle={{ count: (challenge.chronicle ?? []).length, onOpen: () => { setChronicleOf('live'); setCurrentView('cronica'); } }} />
      <ChallengeRumorsPanel rumors={(challenge.rumors ?? []).filter(rumor => rumor.year === seasonYear(season) && !rumor.result)} />
      {/* [MD21] El quiosco: los últimos titulares y la hemeroteca de El Pit Diario. */}
      <ChallengeKiosk issues={challenge.news?.issues ?? []} chronicle={challenge.chronicle ?? []} press={challenge.press?.log ?? []} onOpen={setNewsReopen} />
      {/* [MD13] Los agujeros del reglamento de la temporada. */}
      <ChallengeLoopholesPanel state={challengeLoopholes(challenge, seasonRegulation(season).ruleSetId)} label={seasonRegulation(season).label} grandPrix={grandsPrixRun(championship)}
        balance={balanceOf(management.finance, teamId)}
        onResearch={() => {
          const started = researchLoophole(challenge, seasonRegulation(season).ruleSetId, grandsPrixRun(championship));
          if (!started) return;
          saveManagement({ ...management, finance: charge(management.finance, teamId, { round: grandsPrixRun(championship), kind: 'agujeros', label: 'Investigar agujeros del reglamento', amount: LOOPHOLE.COST }) });
          saveChallenge(started);
        }}
        onExploit={(id, on) => saveChallenge(exploitLoophole(challenge, seasonRegulation(season).ruleSetId, id, on))} />
    </>;
  }, [challenge, management, season, championship, program, saveChallenge, saveManagement]);
  const careerSlots = useMemo(() => (liveKind === 'career' ? namedSlots : (storeOf('career')?.list() ?? []).filter(slot => !slot.auto)), [liveKind, namedSlots, storeOf, currentView]);
  /** Aparca la partida activa (si la hay) y vacía sus claves: el navegador queda sin partida activa. */
  const parkCurrent = () => {
    if (careerActive) parkLive(localStorage, liveKind, buildSave(careerName));
    showRoundReport(null);
    showWinter(null);
    clearLiveKeys(localStorage);
    challengeRef.current = null;
    setChallenge(null);
    setCareerActive(false);
    setRaceLive(false);
  };
  /** Pasa al otro modo: aparca la partida activa y saca la aparcada de ese modo (si la hay). Devuelve si la había. */
  const switchLive = (kind: GameKind): boolean => {
    if (kind === liveKind) return careerActive;
    parkCurrent();
    const restored = unparkLive(localStorage, kind);
    if (!restored || applySave(restored) !== null) return false;
    try {
      showRoundReport(parseRoundReport(localStorage.getItem(ROUND_REPORT_KEY)));
      showWinter(parseWinter(localStorage.getItem(WINTER_KEY)));
    } catch { /* sin almacenamiento */ }
    markCareer(restored.name);
    return true;
  };
  const handleContinueChallenge = () => {
    if (liveKind === 'desafio') { handleContinueCareer(); return; }
    if (switchLive('desafio')) { try { if (parseRoundReport(localStorage.getItem(ROUND_REPORT_KEY))) setCurrentView('report'); } catch { /* sin almacenamiento */ } }
  };
  const handleNewChallenge = (teamId: string, seed: string, choice?: ChallengeStart, identity?: TeamIdentity) => {
    // La partida que se deja se guarda en su ranura (la de Desafío anterior, en las del Desafío): no se pierde nada.
    if (liveKind === 'desafio') keepCurrentCareer();
    else {
      const previous = takeParked(localStorage, 'desafio');
      if (previous) storeOf('desafio')?.save(previous);
    }
    parkCurrent();
    const fresh = newChallenge(teamId, seed, choice, challengeUnlocks, identity);
    storeOf('desafio')?.remove(AUTOSAVE_ID);
    // Como en la carrera profesional: tu livery (se puede saltar) y la presentación de la temporada.
    startFresh(fresh);
  };
  const handleContinueCareer = () => {
    setMode('career');
    // Si la partida se dejó en mitad de una carrera, se retoma ahí (en pausa).
    if (!raceLive && autoSlot?.raceInProgress && !autoSlot.raceInProgress.finished) { handleLoadGame(AUTOSAVE_ID); return; }
    if (!raceLive) { const next = nextRound(championship, season); if (next) setSelectedCircuitId(next.circuitId); }
    // [T4.20] Si quedó un informe sin cerrar, se enseña antes de volver al centro de gestión.
    setCurrentView(raceLive ? 'race' : roundReport ? 'report' : 'home');
  };
  const handleLoadCareer = (id: string) => {
    keepCurrentCareer();
    const loaded = saveStore?.load(id);
    handleLoadGame(id);
    if (loaded?.save) markCareer(loaded.save.name);
  };
  // [TL6] Presentación de la temporada: el coche de ese año de cada equipo (el tuyo con tu librea) y lo que cambia.
  const presentation = useMemo(() => {
    if (mode !== 'career') return null;
    const year = seasonYear(season);
    const form = withPlayerLivery(seasonForm(season) ?? teamFormFor(year), management.playerTeamId, year, management.livery);
    // [MD12] En el Desafío desde 2027, el reglamento votado con lo aprobado ese año (o, sin votar todavía, la votación).
    const voted = challenge && year >= FEDERATION.FIRST_YEAR
      ? (challenge.vote?.year === year ? { label: `FAI ${year}`, changes: ['La federación vota los cambios este invierno'] } : votedRegulation(challenge.votes, year))
      : seasonRegulation(season);
    const rules = { label: voted.label, changes: voted.changes };
    // [MD14] Y cómo cambian los tiempos por vuelta frente al año anterior.
    // [MD17] El año anterior también con tu identidad: la presentación no dice que tu equipo ha cambiado de nombre.
    const previousForm = challenge?.identity && year - 1 >= 2023 ? withIdentity(teamFormFor(year - 1), management.playerTeamId, year - 1, challenge.identity) : undefined;
    const shown = seasonPresentation(year, management.playerTeamId, { form, lineup: lineupOf(management.contracts), previousForm, drivers: roster, rules }), pace = eraLine(season.era);
    return pace ? { ...shown, pace } : shown;
  }, [mode, season, management.playerTeamId, management.livery, management.contracts, roster, challenge]);
  const handleNewCareer = (teamId: string, principal: string, startYear?: number) => {
    // [MD1] Con un Desafío activo, se aparca; la carrera profesional aparcada que hubiera pasa a su ranura.
    if (liveKind === 'desafio') {
      parkCurrent();
      const previous = takeParked(localStorage, 'career');
      if (previous) storeOf('career')?.save(previous);
    } else keepCurrentCareer();
    const taken = [careerName, ...(storeOf('career')?.list() ?? []).map(slot => slot.name)];
    const fresh = newCareer(teamId, saveNameFor(principal, TEAMS[teamId]?.shortName ?? teamId, taken), newRaceSeed(), startYear, principal);
    storeOf('career')?.remove(AUTOSAVE_ID);
    showRoundReport(null);
    showWinter(null);
    startFresh(fresh);
  };
  const gameMenu = (
    <GameMenu savedAt={savedAt} now={clock} name={careerName}
      onSave={() => handleSaveGame(careerName)} onSaveAs={handleSaveGame}
      onExport={() => { handleSaveGame(careerName); handleExportGame(SaveStore.slotId(careerName)); }}
      onExit={() => { void syncFromEngineRef.current().then(() => { autosaveRef.current(); setCurrentView('menu'); }); }} />
  );

  // ── [T4.3] Centro de gestión de la carrera profesional ──
  const hubTeam = TEAMS[management.playerTeamId];
  const hubRound = nextRound(championship, season);
  const hubCircuit = hubRound ? OFFICIAL_CIRCUITS[hubRound.circuitId] : undefined;
  const hubNext = hubRound && hubCircuit
    ? { round: hubRound.round, circuitName: hubCircuit.name, laps: hubCircuit.totalLaps, rainPercent: hubCircuit.rainProbabilityPercent, sprint: Boolean(hubRound.sprint), rules: seasonRegulation(season).label }
    : null;
  const hubPending = pendingDecisions({ teamId: management.playerTeamId, management, program, components, raceIndex: grandsPrixRun(championship), round: hubRound?.round });
  const hubBadges: Partial<Record<HubSection, number>> = {};
  for (const item of hubPending) hubBadges[item.section] = (hubBadges[item.section] ?? 0) + 1;
  const teamStanding = constructorsChampionship(championship).findIndex(team => team.teamId === management.playerTeamId);
  const teamRank = teamStanding >= 0 ? teamStanding + 1 : null;
  const teamPoints = teamStanding >= 0 ? constructorsChampionship(championship)[teamStanding].points : 0;
  const hubBalance = balanceOf(management.finance, management.playerTeamId);
  const hubCrew = management.pitCrews.teams[management.playerTeamId];
  const hubWork = management.facilities.teams[management.playerTeamId]?.work;
  const sprintDone = Boolean(hubRound && season.weekend?.round === hubRound.round);
  // [GP1] El fin de semana de la ronda que toca: el formato se elige al entrar y queda fijo al correr la primera sesión
  // (los libres o el sprint). En directo no hay libres; con clasificación o sprint son la sesión que toca hasta hacerlos.
  const practiceNow = hubRound ? practiceFor(season, hubRound.round) : null;
  const weekendLocked = formatLocked(Boolean(practiceNow), sprintDone);
  const weekendOpen = weekendViewOpen(weekendView, hubRound?.round ?? null, weekendLocked);
  // [GP2] La presentación del circuito sale sola la primera vez que se entra al fin de semana de cada Gran Premio (si no ha
  // empezado y no está desactivada); desde el fin de semana se pide siempre. Lo visto se guarda en el navegador.
  const settingsStore = browserSettingsStorage();
  const presentWeekend = (round: number, circuitId: string, started: boolean, replay = false) => {
    const key = presentationKey(`${careerName}#${management.seed}`, seasonYear(season), round);
    if (!shouldPresent({ on: readPresentationOn(settingsStore), seen: wasPresented(settingsStore, key), started, replay })) return;
    markPresented(settingsStore, key);
    setCircuitShow({ round, circuitId });
  };
  const closePresentation = useCallback(() => setCircuitShow(null), []);
  const hubObjective = roundObjective(management, season, hubRound?.round) ?? null;
  const showPractice = effectiveFormat !== 'directo' || Boolean(practiceNow);
  // [GP3] Los libres son la sesión que toca mientras quede alguna (FP1, FP2, FP3; una en la sprint).
  // [Móvil P0] La que está en pista todavía no está hecha: todas las vistas leen el avance de aquí.
  const practiceProgress = showPractice && hubRound ? practiceShown({ done: practiceNow ? sessionsDone(practiceNow) : 0, total: practiceNow?.sessions ?? (isSprintVenue(hubRound.circuitId) ? 1 : 3) },
    practiceView?.round === hubRound.round ? practiceView : null) : undefined;
  const practiceLeft = practiceNow && practiceProgress ? practiceProgress.total - practiceProgress.done : null;
  const practiceCurrent = showPractice && practiceLeft !== 0 && !sprintDone;
  const teamOfDriver = Object.fromEntries(Object.values(roster).map(driver => [driver.id, driver.teamId]));
  const teamLabel = (teamId: string) => shortNameOf(teamId, seasonForm(season));
  // [GP3] Semilla de las vidas estimadas sin tanda larga: la misma en el debrief y en el plan de carrera de esa ronda.
  const planSeed = (round: number, practice: PracticeResult | null) => practice?.seed ?? streamSeed(management.seed, `plan-${seasonYear(season)}-${round}`);
  // [GP3] Los libres de la carrera que se corre (solo en la carrera profesional): el plan usa lo que dejaron.
  const raceRound = mode === 'career' ? nextRound(championship, season) : null;
  const raceRoundPractice = raceRound && raceRound.circuitId === simulation.circuitId ? practiceFor(season, raceRound.round) : null;
  const racePractice = raceRound && raceRound.circuitId === simulation.circuitId ? { practice: raceRoundPractice, seed: planSeed(raceRound.round, raceRoundPractice) } : null;
  const sprintFormat = effectiveFormat === 'sprint' || sprintDone;
  const teamDrivers = pairOf(management.contracts, management.playerTeamId).map(id => roster[id]).filter(Boolean);
  // [GP4] El coche del garaje en el plan desde el debrief: el del equipo del jugador, con su livery.
  const planTeam = simulation.cars.find(c => c.team.id === management.playerTeamId)?.team ?? hubTeam;
  /** [GP4] Cabecera del Gran Premio en el plan de carrera: la ronda, su nombre y la línea del fin de semana (en carrera, la carrera es la de ahora). */
  const planWeekendOf = (race: boolean) => {
    if (!hubNext || !hubRound) return undefined;
    const format = FORMAT_CHOICES.find(choice => choice.id === effectiveFormat)?.label;
    const sessions = weekendSessions(effectiveFormat, sprintDone, showPractice ? practiceLeft === 0 : undefined, practiceProgress);
    const at = sessions.findIndex(session => session.name === (simulation.raceFormat === 'sprint' ? 'Sprint' : 'Carrera'));
    return {
      kicker: `Ronda ${hubNext.round} de ${seasonRounds(season)}${format ? ` · ${format}` : ''}`,
      title: hubCircuit?.officialGpName ?? hubNext.circuitName,
      sessions: race ? sessions.map((session, i) => ({ ...session, done: i < at, current: i === at })) : sessions,
    };
  };
  const hub = mode === 'career' && hubTeam ? {
    teamName: shortNameOf(hubTeam.id, seasonForm(season)), principal: management.principal, accent: challenge?.identity ? identityAccent(challenge.identity) : teamAccent(hubTeam.id), seasonNumber: seasonArchive.length + 1, seasonYear: seasonYear(season), totalRounds: seasonRounds(season), round: hubRound?.round ?? null,
    kpis: [{ label: hubBalance < 0 ? 'deuda' : 'saldo', value: formatMoney(Math.abs(hubBalance)) }, { label: 'constructores', value: standingText(teamRank) }, { label: 'junta', value: String(Math.round(management.board.confidence)) }],
    badges: hubBadges,
    inicio: (go: (section: HubSection) => void) => (
      <HubHome next={hubNext} pending={hubPending} onGo={go} totalRounds={seasonRounds(season)} status={[
        { label: 'Campeonato', value: `${standingText(teamRank)}${teamRank === null ? '' : ` · ${teamPoints} pts`}`, detail: `${grandsPrixRun(championship)} Grandes Premios disputados`, section: 'finde' },
        { label: 'Finanzas', value: formatMoney(hubBalance), detail: `Próxima ronda: ${formatMoney(roundForecast(management.finance, management.playerTeamId).net, true)} sin contar puntos`, section: 'sede' },
        { label: 'Coche', value: `${activeProjects(program, management.playerTeamId).length} proyectos`, detail: hubWork ? `Obra en la sede: quedan ${hubWork.remaining} rondas` : 'Sin obras en la sede', section: 'coche' },
        { label: 'Junta', value: `${Math.round(management.board.confidence)} · objetivo ${management.board.objective}.º`, detail: `Equipo de boxes: nivel ${hubCrew?.level ?? 1}, fatiga ${Math.round(hubCrew?.fatigue ?? 0)} %`, section: 'sede' },
      ]} />
    ),
    correr: hubNext && hubRound ? (
      <Suspense fallback={null}>
        <RaceWeekendPanel round={hubNext} totalRounds={seasonRounds(season)} sessions={weekendSessions(effectiveFormat, sprintDone, showPractice ? practiceLeft === 0 : undefined, practiceProgress)}
          gpName={hubCircuit?.officialGpName} svgFile={hubCircuit?.svgFile} formatLabel={FORMAT_CHOICES.find(choice => choice.id === effectiveFormat)?.label}
          onBack={() => setWeekendView({ round: hubRound.round, open: false })} onChangeFormat={weekendLocked ? undefined : () => setFormatAsk(true)}
          onPresentation={() => presentWeekend(hubRound.round, hubRound.circuitId, weekendLocked, true)}
          drivers={teamDrivers.map(driver => ({ id: driver.id, code: driver.code, name: driver.lastName, number: driver.number }))}
          followedId={selectedDriverId} onFollow={setSelectedDriverId}
          launchLabel={practiceCurrent ? (effectiveFormat === 'sprint' ? `Ir a la clasificación sprint sin ${practiceNow ? 'más ' : ''}libres` : `Ir a la clasificación sin ${practiceNow ? 'más ' : ''}libres`)
            : effectiveFormat === 'sprint' ? 'Clasificación sprint y sprint' : effectiveFormat === 'clasificacion' ? 'Clasificación y Gran Premio' : 'Entrar a pista'}
          launchSecondary={practiceCurrent}
          onStart={handleStartRaceFromHome} onQuick={challenge && !challenge.over ? handleQuickSimulate : undefined}
          side={<WeekendSide objective={hubObjective} drivers={teamDrivers.map(driver => ({ id: driver.id, code: driver.code, tyres: weekendTyres({
            circuitId: hubRound.circuitId, sprint: sprintFormat, practice: practiceNow?.tyreUse[driver.id], carried: sprintDone ? season.weekend?.tyres?.[driver.id] : undefined,
          }) }))} />}>
          {showPractice && (practiceView && practiceNow && practiceView.round === hubRound.round ? (
            <PracticeSession session={practiceView.session} result={practiceNow} drivers={teamDrivers.map(driver => ({ id: driver.id, code: driver.code }))} teamOf={teamOfDriver} teamName={teamLabel}
              atEnd={practiceView.atEnd} onFinish={finishPracticeView} onClose={closePracticeView} />
          ) : (
            <PracticePanel drivers={teamDrivers.map(driver => ({ id: driver.id, code: driver.code }))} programs={practicePrograms} result={practiceNow}
              sprintWeekend={isSprintVenue(selectedCircuitId)} onProgram={(id, value) => setPracticePrograms(current => ({ ...current, [id]: value }))} onRun={handleRunPractice}
              primaryRun={practiceCurrent} compounds={practiceCompounds} onCompound={(id, value) => setPracticeCompounds(current => ({ ...current, [id]: value }))} onUsePlan={handleUsePlan} onOpenPlan={() => setPlanPreview(true)}
              circuitId={hubRound.circuitId} totalLaps={OFFICIAL_CIRCUITS[hubRound.circuitId]?.totalLaps} teamOf={teamOfDriver} playerTeamId={management.playerTeamId} teamName={teamLabel}
              seed={planSeed(hubRound.round, practiceNow)} setups={playerSetups} tyreWear={Object.fromEntries(simulation.cars.map(car => [car.driver.id, car.technical?.tyreWear ?? 1]))} />
          ))}
          {showPractice && (
            <SpyPanel round={hubRound.round} available={Boolean(practiceNow)} reports={practiceNow?.spy ?? []}
              teams={[...new Set(Object.values(roster).map(driver => driver.teamId))].filter(id => id !== management.playerTeamId).map(id => ({ id, name: TEAMS[id]?.shortName ?? id }))}
              canAfford={cost => canSpend(management.finance, management.playerTeamId, cost)} driverCode={id => roster[id]?.code ?? id} onSpy={handleSpy} />
          )}
          {/* [GP4] «Ver el plan de carrera» desde el debrief: el plan con la parrilla probable de los libres; se guarda para la carrera. */}
          {planPreview && practiceNow && hubCircuit && (
            <RacePlanScreen accidentLevel={readAccidentLevel(settingsStore)} role="solo" totalLaps={hubCircuit.totalLaps} circuitId={hubRound.circuitId} onConfirm={() => {}} weekend={planWeekendOf(false)}
              look={teamDrivers[0] && planTeam ? { team: planTeam, number: teamDrivers[0].number, compound: 'medium' } : undefined}
              preview={{ onSave: plans => handleSavePlans(Object.fromEntries(teamDrivers.filter((_, i) => plans[i + 1]).map((driver, i) => [driver.id, { compound: plans[i + 1].compound, stops: plans[i + 1].stops.map(st => ({ lap: st.lap, compound: st.compound })) }]))), onClose: () => setPlanPreview(false) }}
              cars={teamDrivers.map((driver, i) => ({ id: i + 1, code: driver.code, name: `${driver.firstName} ${driver.lastName}`, number: driver.number, color: planTeam?.color ?? hubTeam?.color ?? 'currentColor', compound: 'medium' as const,
                inventory: { sets: practiceTyres(hubRound.circuitId, practiceNow.tyreUse)[driver.id] ?? [] }, grid: practiceNow.learning?.[driver.id]?.paceRank,
                lifeFactors: practiceLifeFactors(hubRound.circuitId, practiceNow, driver.id, planSeed(hubRound.round, practiceNow), simulation.cars.find(c => c.driver.id === driver.id)?.technical?.tyreWear ?? 1),
                suggested: practiceNow.plans?.[driver.id] ?? practiceNow.plan ?? null, measured: practiceNow.learning?.[driver.id]?.measured ?? [] }))} />
          )}
        </RaceWeekendPanel>
      </Suspense>
    ) : <p>La temporada está completa: no quedan rondas por correr.</p>,
    weekendOpen, closeWeekend: weekendLocked || !hubRound ? undefined : () => setWeekendView({ round: hubRound.round, open: false }),
    formatDialog: formatAsk && hubRound && hubCircuit ? (
      <Suspense fallback={null}>
        <WeekendFormatDialog round={hubRound.round} circuitName={hubCircuit.name} value={effectiveFormat} sprintAvailable={sprintAvailable}
          sprintReason={`${hubCircuit.name} no tiene sprint en ${seasonYear(season)}`} onClose={() => setFormatAsk(false)}
          onEnter={format => { setRaceFormat(format); setFormatAsk(false); setWeekendView({ round: hubRound.round, open: true }); presentWeekend(hubRound.round, hubRound.circuitId, weekendLocked); }} />
      </Suspense>
    ) : null,
    presentation: circuitShow && hubRound && circuitShow.round === hubRound.round && hubCircuit ? (
      <Suspense fallback={null}>
        <CircuitPresentation round={circuitShow.round} circuitId={circuitShow.circuitId} location={hubCircuit.location} gpName={hubCircuit.officialGpName}
          view={readRaceView(settingsStore)} onClose={closePresentation}
          onNeverAgain={() => { writePresentationOn(settingsStore, false); setCircuitShow(null); }} />
      </Suspense>
    ) : null,
  } : undefined;

  // [Móvil P2] El botón «atrás» del navegador: lo abierto por encima lo cierra cada pantalla (useBackStep) y aquí se cambia de vista.
  const backView = backTarget({ view: currentView, finished: isFinished, live: chronicleOf === 'live' });
  useBackStep(phoneOpen && currentView === 'home', () => setPhoneOpen(false));
  useBackButton(backView === null ? null : () => {
    if (currentView === 'race') requestLeaveRace();
    else if (currentView === 'home' && mode === 'career') void syncFromEngineRef.current().then(() => { autosaveRef.current(); setCurrentView('menu'); });
    else {
      if (currentView === 'home') setMode('career');
      if (currentView === 'report') showRoundReport(null);
      setCurrentView(backView as typeof currentView);
    }
  });

  if (currentView === 'landing') {
    return <LandingPage onEnter={() => setCurrentView('menu')} />;
  }

  // [UX1] Ajustes desde la pantalla de juego (se carga aparte, con import()).
  if (currentView === 'settings') {
    return <Suspense fallback={null}><SettingsScreen onBack={() => setCurrentView('menu')}
      audio={{ level: audioLevel, labels: AUDIO_LEVEL_LABEL, onLevel: setAudioLevel, credits: soundCredits(), musicLevel: musicLevel, onMusicLevel: setMusicLevel }} /></Suspense>;
  }

  // [MJ10, 20/11/2026] La primera vez que se entra al juego, antes del menú: gráficos y radio (no vuelve a salir).
  if (currentView === 'menu' && !firstRunDone) {
    return <Suspense fallback={<LandingPage onEnter={() => {}} busy />}><FirstRunScreen onDone={() => setFirstRunDone(true)} /></Suspense>;
  }

  // [LU1] Aviso «Volver a la carrera»: la carrera dejada en pausa en esta visita o, si la página se recargó, la libre guardada.
  const resumeInfo = raceSuspended && suspendedRef.current
    ? { mode: suspendedRef.current.mode, circuitId: simulation.circuitId, lap: simulation.leaderLap, totalLaps: simulation.totalLaps, onResume: handleResumeRace }
    : freeResume ? { mode: 'free' as const, ...resumeSummary(freeResume.race), onResume: handleResumeSavedFree } : null;
  const resumeProps = resumeInfo && !resumeHidden && { onClose: () => setResumeHidden(true), circuitName: OFFICIAL_CIRCUITS[resumeInfo.circuitId]?.name ?? resumeInfo.circuitId, lap: resumeInfo.lap, totalLaps: resumeInfo.totalLaps, onResume: resumeInfo.onResume };

  // ── [T4.19] Menú de partidas, partidas guardadas y partida nueva ──
  if (currentView === 'menu') {
    return (
      <>
      {resumeProps && <ResumeRaceBanner {...resumeProps} />}
      <GameMenuScreen current={careerSummary} slots={careerSlots}
        onContinue={() => { if (liveKind === 'desafio') switchLive('career'); else handleContinueCareer(); }}
        onNew={() => setCurrentView('new')}
        onLoad={() => { setSaveMessage(null); if (liveKind === 'desafio') switchLive('career'); setCurrentView('saves'); }}
        challenge={challengeSummary} onChallenge={() => setCurrentView('desafio')} onChallengeContinue={handleContinueChallenge}
        challengeOver={challengeOver} challengeBest={challengeBest}
        challengeUnlocks={challengeUnlocks.length}
        challengeHistory={challengeHistory.length} onChallengeHistory={() => { setChronicleOf('historial'); setCurrentView('cronica'); }}
        onFree={() => { setMode('free'); setCurrentView('home'); }}
        onCreateRoom={() => { setRoomIntent('create'); setCurrentView('room'); }}
        onJoinRoom={() => { setRoomIntent('join'); setCurrentView('room'); }}
        onSettings={() => setCurrentView('settings')} />
      </>
    );
  }
  // [N7] Salas: crear (anfitrión) o unirse (invitado). La carrera compartida llega con N8.
  if (currentView === 'room') {
    return <RoomFlow intent={linkedRoom ? 'join' : roomIntent} initialCode={linkedRoom ?? undefined}
      onHostStart={start => {
        sharedRef.current = start;
        setMode('free');
        setSelectedCircuitId(start.circuitId);
        setWeatherScenarioId(start.weather);
        setRaceFormat('directo');
        const driver = Object.keys(DRIVERS).find(id => DRIVERS[id]?.teamId === start.hostTeamId);
        if (driver) setSelectedDriverId(driver);
        setRaceFormat(start.format);
        setResumeRoom(null);
        setSharedPending(start);
      }}
      resume={roomIntent === 'create' ? resumeRoom : null}
      onExit={() => { if (linkedRoom) { dropRoomLink(); setLinkedRoom(null); } setResumeRoom(null); setCurrentView('menu'); }} />;
  }
  if (currentView === 'saves') {
    return (
      <SavesScreen slots={namedSlots} message={saveMessage} onBack={() => setCurrentView('menu')}
        onLoad={handleLoadCareer} onExport={handleExportGame} onImport={handleImportGame} onDelete={handleDeleteGame} />
    );
  }
  // [T4.11] Tras la última ronda (y su informe), el invierno: cinco pasos antes de volver al centro de gestión.
  // [TL5] Tu librea: al crear la carrera (se puede saltar) y en la pretemporada.
  // [MD20] Tu coche para las escenas del Desafío que lo tienen (túnel y paddock): el modelo de siempre, con tu livery.
  const sceneCar = (() => {
    if (!challenge) return undefined;
    const year = seasonYear(season), teamId = management.playerTeamId;
    const livery = withPlayerLivery(seasonForm(season) ?? teamFormFor(year), teamId, year, management.livery)?.[teamId]?.livery;
    const first = rosterOf(management.contracts)[pairOf(management.contracts, teamId)[0]];
    return livery ? { livery, number: first?.number ?? 1, year } : undefined;
  })();
  // [MD21] El Pit Diario: la portada por ver (la de la votación espera a que acabe el invierno) o una de la hemeroteca.
  const queuedIssue = challenge?.news?.queue.map(id => challenge.news!.issues.find(issue => issue.id === id)).find(issue => issue && !(winter && issue.kind === 'votacion'));
  const shownIssue = newsReopen ? challenge?.news?.issues.find(issue => issue.id === newsReopen) : queuedIssue;
  if (currentView === 'home' && mode === 'career' && challenge && shownIssue) {
    const reopened = Boolean(newsReopen);
    const more = !reopened && (challenge.news?.queue.length ?? 0) > 1;
    return <ChallengeNewspaperScreen key={shownIssue.id} issue={shownIssue} car={sceneCar} doneLabel={reopened ? 'Volver a la sede' : more ? 'Siguiente portada' : 'Seguir'}
      onDone={() => { if (reopened) setNewsReopen(null); else if (challengeRef.current) saveChallenge(closeNewspaper(challengeRef.current, shownIssue.id)); }} />;
  }
  // [MD19] Rueda de prensa pendiente del Desafío: después del evento de temporada y antes del dilema.
  const pendingPress = challenge?.press?.pending && !challenge.over && !challenge.event ? challenge.press.pending : undefined;
  if (currentView === 'home' && mode === 'career' && challenge && pendingPress) {
    const press = pendingPress, pressNames = press.names;
    const pressCircuit = OFFICIAL_CIRCUITS[seasonCalendar(season).find(r => r.round === press.round)?.circuitId ?? '']?.officialGpName ?? `GP de la ronda ${press.round}`;
    const pressViews = press.questions.map(id => questionById(id)).filter(question => question !== undefined).map((question): PressQuestionView => ({
      reporter: REPORTERS[question.reporter] ?? REPORTERS[0], text: fillPress(question.text, pressNames),
      answers: PRESS_TONES.map(tone => ({ tone, text: fillPress(question.answers[tone], pressNames), tags: toneTags(question, tone, pressNames) })),
    }));
    return <ChallengePressScreen key={`prensa-${press.year}-${press.round}`} year={press.year} after={pressCircuit} moment={press.moment} team={pressNames.EQUIPO} questions={pressViews}
      onFinish={answers => {
        const hadPique = Boolean(challenge.press?.pique);
        const answered = answerPress(challenge, answers, management.board);
        const outcome = answered.outcome;
        if (!outcome) return null;
        saveManagement({ ...management, board: answered.board, wantsOut: wantsOutOf(withPerkMorale(answered.challenge, press.driverIds), press.driverIds) });
        // [MD8] La crónica apunta el titular y [MD7] Rebufo lo comenta.
        const told = withChronicle(answered.challenge, [{ id: `prensa-${press.year}-${press.round}`, kind: 'prensa', year: press.year, round: press.round,
          vars: { DECISION: outcome.headline, EQUIPO: pressNames.EQUIPO, CIRCUITO: pressNames.CIRCUITO } }]);
        saveChallenge(postRebufo(withPerkMorale(told, press.driverIds), `prensa-${press.year}-${press.round}`, ['prensa'], 2, { DECISION: outcome.headline }, { management, season }));
        return {
          headline: outcome.headline, board: outcome.board, followers: outcome.followers,
          morale: Object.entries(outcome.morale).map(([id, delta]) => ({ name: id === press.driverIds[0] ? pressNames.PILOTO : pressNames.COMPANERO, delta })),
          pique: outcome.pique && !hadPique ? pressNames.RIVAL : null,
        };
      }}
      onDone={() => { if (challengeRef.current) saveChallenge(closePress(challengeRef.current)); }} />;
  }
  // [MD4] Dilema pendiente del Desafío: se decide antes de volver al centro de gestión.
  // [MD5] El evento de temporada va antes que el dilema.
  const pendingDilemma = challenge?.pending && !challenge.over && !challenge.event ? dilemmaById(challenge.pending.id) : undefined;
  if (currentView === 'home' && mode === 'career' && challenge?.pending && pendingDilemma) {
    const pending = challenge.pending;
    const circuitName = OFFICIAL_CIRCUITS[seasonCalendar(season).find(r => r.round === pending.round)?.circuitId ?? '']?.officialGpName ?? `GP de la ronda ${pending.round}`;
    const decisionDrivers = pending.driverIds.map((id): DecisionDriver => {
      const driver = rosterOf(management.contracts)[id] ?? roster[id];
      return { name: driver ? driver.lastName : id, number: driver?.number ?? 0, color: challenge.identity ? identityAccent(challenge.identity) : teamAccent(management.playerTeamId), morale: moraleOf(challenge.morale, id) };
    }) as [DecisionDriver, DecisionDriver];
    return <ChallengeDecisionScreen key={`${pending.year}-${pending.round}`} dilemma={pendingDilemma} names={pending.names} year={pending.year} after={circuitName} drivers={decisionDrivers}
      onChoose={optionId => {
        const decided = decideDilemma(challenge, optionId, { finance: management.finance, board: management.board, program, teamId: management.playerTeamId, round: pending.round, raceIndex: grandsPrixRun(championship) });
        if (decided.target) {
          saveManagement({ ...management, finance: decided.target.finance, board: decided.target.board, wantsOut: wantsOutOf(withPerkMorale(decided.challenge, pending.driverIds), pending.driverIds) });
          saveProgram(decided.target.program);
        }
        // [MD7] Y Rebufo lo comenta.
        // [MD8] La crónica apunta la decisión, con su riesgo si salió mal.
        const option = pendingDilemma.options.find(o => o.id === optionId);
        const told = withChronicle(decided.challenge, [{ id: `decision-${pending.year}-${pending.round}`, kind: decided.hit.length ? 'riesgo' : 'decision', year: pending.year, round: pending.round,
          vars: { DECISION: fill(pendingDilemma.title, pending.names), OPCION: option ? fill(option.label, pending.names) : optionId, RIESGO: decided.hit[0] } }]);
        saveChallenge(postRebufo(withPerkMorale(told, pending.driverIds), `decision-${pending.year}-${pending.round}`, ['decision'], 2, { DECISION: fill(pendingDilemma.title, pending.names) }, { management, season }));
        return decided.hit;
      }}
      onDone={() => { if (challengeRef.current) saveChallenge(closeDilemma(challengeRef.current)); }} />;
  }
  // [MD2] Despedido: la partida del Desafío acaba aquí.
  if (currentView === 'home' && mode === 'career' && challenge?.over) {
    const newBest = challengeBest?.seed === challenge.seed && challengeBest.score === challenge.over.score;
    return <ChallengeEndScreen challenge={challenge} teamId={management.playerTeamId} newBest={newBest} onNew={() => setCurrentView('desafio')} onMenu={() => setCurrentView('menu')} />;
  }
  if (currentView === 'home' && mode === 'career' && liveryEditor) {
    const teamId = management.playerTeamId, team = { ...TEAMS[teamId], ...seasonForm(season)?.[teamId] };
    const firstDriver = Object.values(roster).find(d => d.teamId === teamId);
    const signed = carSponsors(management.sponsors, teamId);
    // [PW3] La pantalla se desplaza por sí misma: #root no deja desplazar y el editor es más alto que la ventana.
    return (
      <div className={styles.liveryScroll}><div className={styles.liveryScreen}>
        <h1>Tu livery · {team.name}</h1>
        <Suspense fallback={null}><LiveryEditor teamId={teamId} year={seasonYear(season)} number={firstDriver?.number ?? 1} sponsors={signed}
          value={management.livery ?? withSponsors(challenge?.identity ? { ...defaultPlayerLivery(challenge.identity.colors[0], challenge.identity.colors[1], signed), colors: challenge.identity.colors } : defaultPlayerLivery(team.color, team.accentColor, signed), signed)}
          skipLabel={liveryEditor === 'new' ? 'Saltar' : 'Cancelar'}
          onSkip={() => { if (liveryEditor === 'new') setOpeningPresentation(true); setLiveryEditor(null); }}
          onSave={livery => { saveManagement({ ...management, livery }); if (liveryEditor === 'new') setOpeningPresentation(true); setLiveryEditor(null); }} /></Suspense>
      </div></div>
    );
  }
  if (currentView === 'home' && mode === 'career' && openingPresentation && !winter && presentation) {
    return <div className={styles.presentationScreen}><Suspense fallback={<CarLoader inline />}><SeasonPresentation key={allCars ? 'todos' : 'tuyo'} presentation={presentation} doneLabel="Empezar la temporada"
      playerOnly={!allCars} onAll={() => setAllCars(true)} note={management.livery ? 'Tu coche, con la livery que acabas de guardar' : 'Tu coche, con la livery del equipo'}
      onDone={() => { setOpeningPresentation(false); setAllCars(false); }} /></Suspense></div>;
  }
  /**
   * [MD12] Se vota en el invierno del Desafío: lo pagado sale del saldo, lo aprobado entra en el reglamento de la
   * temporada que empieza (con el reglamento nuevo, los coches se acercan) y la crónica y Rebufo lo cuentan.
   */
  const voteFederation = (mine: Record<string, MyVote>, bought: Record<string, string[]>) => {
    if (!challenge?.vote) return;
    const { challenge: voted, record } = castVote(challenge, mine, bought);
    if (!record) return;
    const teamId = management.playerTeamId;
    const managed = record.spent ? { ...management, finance: charge(management.finance, teamId, { round: 0, kind: 'federacion', label: 'Votación de la federación', amount: record.spent }) } : management;
    let nextSeason = season;
    if (seasonYear(season) === record.year) {
      nextSeason = { ...season, rules: votedRegulation(voted.votes, record.year).ruleSetId };
      if (bigChangeIn(voted.votes, record.year) && season.form) nextSeason = { ...nextSeason, form: compressForm(season.form) };
      // [MD14] Y el reglamento nuevo frena los coches: el año no suma agarre y pierden algo.
      if (bigChangeIn(voted.votes, record.year)) nextSeason = { ...nextSeason, era: afterBigChange(season.era) };
      saveSeason(nextSeason);
    }
    if (managed !== management) saveManagement(managed);
    const approved = record.results.filter(r => r.approved).map(r => ruleChangeById(r.id)?.title ?? r.id);
    const decision = approved.length ? approved.join(' · ') : 'Todo sigue igual';
    const team = seasonForm(season)?.[teamId]?.name ?? TEAMS[teamId]?.name ?? teamId;
    const told = approved.length ? withChronicle(voted, [{ id: `reglamento-${record.year}`, kind: 'reglamento', year: record.year, round: 0, vars: { DECISION: decision, ANIO: record.year, EQUIPO: team } }]) : voted;
    const posted = postRebufo(told, `votacion-${record.year}`, ['votacion'], 2, { DECISION: decision }, { management: managed, season: nextSeason });
    // [MD21] El Pit Diario de la votación: lo aprobado y los votos del cambio que más apoyos tuvo.
    const most = [...record.results].sort((a, b) => b.yes - a.yes)[0];
    saveChallenge(withNewspaper(posted, newsInput(posted, 'votacion', record.year, 0, { EQUIPO: team, DECISION: decision, ANIO: record.year }, `Próxima: temporada ${record.year}`,
      { vote: { decision, yes: most?.yes ?? 0, no: 10 - (most?.yes ?? 0) } })));
  };
  if (currentView === 'home' && mode === 'career' && winter) {
    const winterYear = seasonYear(season), winterVote = challenge?.vote?.year === winterYear ? challenge.vote : undefined;
    const winterRecord = challenge?.votes?.find(v => v.year === winterYear);
    // [MD12] Sin votar, al empezar la temporada se vota igual: te abstienes.
    return <HelmetsContext.Provider value={management.helmets}><Suspense fallback={null}><WinterScreen report={winter} onConfirm={() => { if (winterVote) voteFederation({}, {}); showWinter(null); }} onLivery={() => setLiveryEditor('winter')}
      federation={challenge && (winterVote || winterRecord) ? <ChallengeFederation key={winterYear} vote={winterVote} record={winterRecord} balance={balanceOf(management.finance, management.playerTeamId)}
        teamName={id => seasonForm(season)?.[id]?.name ?? TEAMS[id]?.name ?? id} onVote={voteFederation} /> : undefined}
      presentation={presentation ? <Suspense fallback={null}><SeasonPresentation presentation={presentation} embedded onDone={() => {}} /></Suspense> : undefined}
      silly={challenge ? <ChallengeSillySeason report={winter} rumors={(challenge.rumors ?? []).filter(rumor => rumor.year === (winter.year ?? 0))}
        bombazo={management.lastBombazo} teamName={id => seasonForm(season)?.[id]?.name ?? TEAMS[id]?.name ?? id} car={sceneCar} /> : undefined} /></Suspense></HelmetsContext.Provider>;
  }
  if (currentView === 'report' && roundReport) {
    return <RoundReportScreen report={roundReport} principal={management.principal} onContinue={() => { showRoundReport(null); setCurrentView('home'); }} />;
  }
  if (currentView === 'new') {
    return <NewCareerScreen onBack={() => setCurrentView('menu')} onStart={handleNewCareer} />;
  }
  // [MD1] Inicio del Desafío: equipo y semilla; siempre en 2023.
  if (currentView === 'desafio') {
    return <ChallengeStartScreen onBack={() => setCurrentView('menu')} onStart={handleNewChallenge} unlocked={challengeUnlocks} />;
  }

  // [UX12] La carrera libre se elige por pasos: equipo, circuito y resumen. Al elegir equipo, la cámara seguirá al
  // primero de sus pilotos; el arranque es el mismo de siempre.
  if (currentView === 'home' && mode === 'free') {
    return (
      <>
      {resumeProps && resumeInfo?.mode === 'free' && <ResumeRaceBanner {...resumeProps} />}
      <FreeRaceWizard roster={roster} raceFormat={effectiveFormat} onSelectFormat={setRaceFormat} sprintAvailable={sprintAvailable}
        weatherScenarioId={freeWeather} onSelectWeather={setFreeWeather} distance={freeDistance} onSelectDistance={setFreeDistance}
        onSelectTeam={teamId => setSelectedDriverId(firstDriverOf(roster, teamId))}
        onSelectCircuit={circuitId => setSelectedCircuitId(circuitId)}
        onStart={handleStartRaceFromHome}
        onExit={() => { setMode('career'); setCurrentView('menu'); }}
        driverAttributes={driver => attributesOf(development, driver)} />
      </>
    );
  }

  // [MD5] Evento de temporada del Desafío: se elige una carta antes de volver al centro de gestión.
  // [MD16] Pretemporada del Desafío: tras la presentación y antes de la primera carta de evento, al empezar cada temporada.
  if (currentView === 'home' && mode === 'career' && challenge && !winter && grandsPrixRun(championship) === 0 && needsPreseason(challenge, seasonYear(season))) {
    const year = seasonYear(season);
    return <PreseasonScreen key={year} year={year} form={perkForm(seasonForm(season) ?? teamFormFor(year), perkIds(challenge), management.playerTeamId)} playerTeamId={management.playerTeamId}
      seed={preseasonSeed(challenge, year)} onDone={days => { if (challengeRef.current) saveChallenge(choosePreseason(challengeRef.current, year, days)); }} />;
  }
  if (currentView === 'home' && mode === 'career' && challenge?.event && !challenge.over) {
    const event = challenge.event;
    return <ChallengeEventScreen key={`${event.year}-${event.slot}`} event={event} owned={perkIds(challenge)} car={sceneCar}
      onChoose={index => {
        const chosen = chooseEventCard(challenge, index, grandsPrixRun(championship));
        if (chosen.money) saveManagement({ ...management, finance: credit(management.finance, management.playerTeamId, { round: 0, kind: 'ventaja', label: 'Evento de temporada', amount: chosen.money }) });
        // [MD8] Las ventajas y las maldiciones de la carta, a la crónica.
        const team = seasonForm(season)?.[management.playerTeamId]?.name ?? TEAMS[management.playerTeamId]?.name;
        const told = withChronicle(chosen.challenge, event.cards[index].perks.map(id => perkById(id)).filter(perk => perk !== undefined).map(perk => ({
          id: `ventaja-${perk.id}`, kind: perk.rarity === 'maldicion' ? 'maldicion' as const : 'ventaja' as const, year: event.year, round: event.slot === 'inicio' ? 0 : grandsPrixRun(championship), vars: { VENTAJA: perk.name, EQUIPO: team } })));
        saveChallenge(postRebufo(withPerkMorale(told, pairOf(management.contracts, management.playerTeamId)), `evento-${event.year}-${event.slot}`, ['evento'], 2, { CARTA: event.cards[index].label }, { management, season }));
      }}
      onCollection={() => setCurrentView('vitrina')} />;
  }
  // [MD8] Tu crónica: la de la partida en curso o las de las partidas anteriores.
  if (currentView === 'cronica') {
    const teamId = management.playerTeamId, liveYear = seasonYear(season);
    const games: ChronicleGame[] = chronicleOf === 'live' && challenge
      ? [{ seed: challenge.seed, team: seasonForm(season)?.[teamId]?.name ?? TEAMS[teamId]?.name ?? teamId, from: challenge.seasons?.[0]?.year ?? 2023, to: challenge.over?.year ?? liveYear, chronicle: challenge.chronicle ?? [], live: !challenge.over }]
      : challengeHistory.map(g => ({ seed: g.seed, team: g.team, from: g.from, to: g.to, score: g.score, seasons: g.seasons, chronicle: g.chronicle }));
    return <ChallengeChronicleScreen games={games} title={chronicleOf === 'live' ? 'Tu crónica' : 'Partidas anteriores'} backLabel={chronicleOf === 'live' ? 'Volver a la sede' : 'Volver al menú'}
      onBack={() => setCurrentView(chronicleOf === 'live' ? 'home' : 'menu')} top={chronicleOf === 'live' ? [] : challengeTop} />;
  }
  if (currentView === 'vitrina' && challenge) {
    return <ChallengeCollectionScreen perks={challenge.perks ?? []} racesRun={grandsPrixRun(championship)} onBack={() => setCurrentView('home')} />;
  }
  if (currentView === 'home') {
    return (
      <HelmetsContext.Provider value={management.helmets}>
      {resumeProps && resumeInfo?.mode === 'career' && <ResumeRaceBanner {...resumeProps} />}
      {/* [MD7] El móvil del director, sobre la sede. */}
      {phoneOpen && challenge?.feed && <RebufoPhone feed={challenge.feed} after={`${seasonYear(season)} · ronda ${Math.min(seasonRounds(season), grandsPrixRun(championship) + 1)} de ${seasonRounds(season)}`}
        onLike={id => { if (challengeRef.current?.feed) saveChallenge({ ...challengeRef.current, feed: toggleLike(challengeRef.current.feed, id) }); }} onClose={() => setPhoneOpen(false)} />}
      <HomeScreen
        key={mode}
        hub={hub}
        mode={mode}
        teamForm={mode === 'career' ? withPlayerLivery(seasonForm(season), management.playerTeamId, seasonYear(season), management.livery) : null}
        headerExtra={mode === 'career' ? gameMenu : <button type="button" className={styles.barBtn} onClick={() => { setMode('career'); setCurrentView('menu'); }}>← Menú</button>}
        selectedDriverId={selectedDriverId}
        selectedCircuitId={selectedCircuitId}
        // En la carrera profesional solo se sigue a un piloto del equipo y se corre la ronda que toca.
        onSelectDriver={driverId => { if (mode === 'free' || roster[driverId]?.teamId === management.playerTeamId) setSelectedDriverId(driverId); }}
        onSelectCircuit={circuitId => { if (mode === 'free') setSelectedCircuitId(circuitId); }}
        onStartRace={handleStartRaceFromHome}
        raceHistory={raceHistory}
        championship={championship}
        onResetChampionship={() => {
          saveChampionship(emptyChampionship()); saveDevelopment(emptyDevelopment());
          saveComponents(Object.keys(DRIVERS).reduce((s, id) => ensureDriver(s, id), emptyComponents()));
          saveProgram(emptyProgram());
          saveSeason(emptySeason());
          saveManagement(startManagement(management.playerTeamId, seasonArchive.length + 1, newRaceSeed()));
        }}
        season={{
          rounds: calendarView(championship, season, management.playerTeamId), seasonNumber: seasonArchive.length + 1, seasonYear: seasonYear(season), archive: seasonArchive,
          onSelectNext: () => {
            const next = nextRound(championship, season);
            if (!next) return;
            setSelectedCircuitId(next.circuitId);
            if (sprintPending(championship, season)) setRaceFormat('sprint');
          },
          // [GP1] Entrar al fin de semana: con el formato por elegir, antes se pregunta; empezado el fin de semana, se entra.
          onEnter: () => {
            const next = nextRound(championship, season);
            if (!next) return;
            setSelectedCircuitId(next.circuitId);
            if (formatLocked(Boolean(practiceFor(season, next.round)), season.weekend?.round === next.round)) { setWeekendView({ round: next.round, open: true }); presentWeekend(next.round, next.circuitId, true); }
            else {
              if (sprintPending(championship, season)) setRaceFormat('sprint');
              setFormatAsk(true);
            }
          },
          objective: roundObjective(management, season, nextRound(championship, season)?.round) ?? null,
          rainPercent: hubCircuit?.rainProbabilityPercent,
          onSkip: handleSkipRound,
          // [MD3] En el Desafío, simular es la simulación rápida; en la carrera profesional, la de V8 con el motor.
          ...(challenge && !challenge.over ? { onQuickSimulate: handleQuickSimulate } : { onSimulate: handleSimulateRound }),
        }}
        driverAttributes={driver => attributesOf(development, driver)}
        finance={{ state: management.finance, teamId: management.playerTeamId, totalRounds: seasonRounds(season), fixedPerRound: fixedRoundNet(management) }}
        board={management.board}
        directive={directive}
        // [PW7] El casco de uno de tus pilotos, guardado con la partida (null vuelve al de por defecto).
        onSaveHelmet={(driverId, config) => saveManagement(withHelmet(management, driverId, config))}
        sponsors={{
          team: management.sponsors.teams[management.playerTeamId],
          onSign: offerId => {
            const signed = signSponsor(management.sponsors, management.playerTeamId, offerId);
            if (signed.ok) saveManagement({ ...management, sponsors: signed.state });
          },
          carOf: teamId => carSponsors(management.sponsors, teamId),
          // [PW5] La vitrina del panel: tu coche (con tu livery, si la tienes) y el dorsal de tu primer piloto.
          teamId: management.playerTeamId, ownLivery: Boolean(management.livery),
          number: rosterOf(management.contracts)[pairOf(management.contracts, management.playerTeamId)[0]]?.number ?? 1,
        }}
        roster={roster}
        reserve={{
          academy: management.academy, message: reserveMessage,
          onStandIn: seatId => {
            const answer = setStandIn(management.academy, management.contracts, management.playerTeamId, seatId);
            if (answer.ok) saveManagement({ ...management, academy: answer.state });
            setReserveMessage(answer.reason);
          },
          onSignReserve: juniorId => {
            const answer = signReserve(management.academy, management.playerTeamId, juniorId);
            if (answer.ok) saveManagement({ ...management, academy: answer.state });
            setReserveMessage(answer.reason);
          },
          onPromote: () => {
            const answer = agreePromotion(management.academy, management.contracts, { season: management.finance.season, round: hubRound?.round ?? SEASON_RACES, teamId: management.playerTeamId });
            if (answer.ok) saveManagement({ ...management, contracts: answer.contracts });
            setReserveMessage(answer.reason);
          },
        }}
        contracts={{
          state: management.contracts, teamId: management.playerTeamId, season: management.finance.season, round: hubRound?.round ?? SEASON_RACES, message: contractMessage, ages: management.ages,
          onOffer: (driverId, salary, seasons) => {
            const answer = offerContract(management.contracts, { season: management.finance.season, round: hubRound?.round ?? SEASON_RACES, teamId: management.playerTeamId, driverId, salary, seasons });
            if (answer.state !== management.contracts) saveManagement({ ...management, contracts: answer.state });
            setContractMessage(`${DRIVERS[driverId]?.lastName ?? driverId}: ${answer.reason}`);
          },
        }}
        staff={management.staff ? {
          state: management.staff, teamId: management.playerTeamId, round: nextRound(championship, season)?.round ?? SEASON_RACES,
          drivers: pairOf(management.contracts, management.playerTeamId).map(id => roster[id]?.code ?? id),
          onHire: memberId => {
            const hired = hireStaff(management.staff!, management.playerTeamId, memberId, nextRound(championship, season)?.round ?? SEASON_RACES);
            if (hired.ok) saveManagement({ ...management, staff: hired.state });
          },
        } : undefined}
        pitCrew={{
          crew: management.pitCrews.teams[management.playerTeamId],
          onPlan: plan => saveManagement({ ...management, pitCrews: setCrewPlan(management.pitCrews, management.playerTeamId, plan) }),
        }}
        facilities={{
          state: management.facilities, teamId: management.playerTeamId,
          canAfford: cost => canSpend(management.finance, management.playerTeamId, cost),
          onUpgrade: facility => {
            const started = startWork(management, management.playerTeamId, facility, nextRound(championship, season)?.round ?? SEASON_RACES);
            if (started.ok) saveManagement(started.management);
          },
        }}
        components={components}
        development={{
          program, raceIndex: grandsPrixRun(championship),
          constructorsPosition: teamRank, totalRounds: seasonRounds(season), raceRounds: racedRounds(season),
          // [T4.2] El proyecto se paga al empezarlo; sin dinero no empieza.
          onStart: key => {
            const bought = buyProject(management, program, management.playerTeamId, key, grandsPrixRun(championship), constructorsPosition(management.playerTeamId), nextRound(championship, season)?.round ?? SEASON_RACES);
            if (!bought.ok) return;
            // [MD16] La correlación de la pretemporada: el primer proyecto de la temporada tarda un Gran Premio menos.
            const playing = challengeRef.current, raceIndex = grandsPrixRun(championship);
            const sooner = playing ? shortenFirstProject(bought.program, management.playerTeamId, preseasonNow(playing, seasonYear(season), raceIndex), playing.preseason?.correlationUsed, raceIndex) : null;
            saveProgram(sooner?.program ?? bought.program); saveManagement(bought.management);
            if (playing?.preseason && sooner?.used) saveChallenge({ ...playing, preseason: { ...playing.preseason, correlationUsed: true } });
          },
          costs: {
            costOf: projectCost, shortfallOf: key => projectShortfall(management, management.playerTeamId, key),
            leadTimeOf: key => projectLeadTime(management, management.playerTeamId, key, constructorsPosition(management.playerTeamId)),
            maxActive: maxProjects(management.facilities, management.playerTeamId),
          },
          onInstall: (projectId, driverId) => saveProgram(installFirst(program, projectId, driverId, grandsPrixRun(championship)).program),
        }}
        onFitComponent={(driverId, type) => {
          // [T4.2] La unidad se paga al montarla; deshacerla sin estrenar devuelve su importe.
          const bought = buyComponent(management, components, management.playerTeamId, driverId, type, nextRound(championship, season)?.round ?? SEASON_RACES);
          if (bought.ok) { saveComponents(bought.components); saveManagement(bought.management); }
        }}
        onRefitComponent={(driverId, serial) => saveComponents(refitUsed(components, driverId, serial))}
        onUndoComponent={(driverId, type) => {
          const undone = refundComponent(management, components, management.playerTeamId, driverId, type, nextRound(championship, season)?.round ?? SEASON_RACES);
          if (undone.ok) { saveComponents(undone.components); saveManagement(undone.management); }
        }}
        componentCostOf={(driverId, type) => componentCost(components, driverId, type)}
        raceFormat={effectiveFormat}
        sprintAvailable={sprintAvailable}
        rulesLabel={mode === 'career' ? seasonRegulation(season).label : undefined}
        onSelectFormat={setRaceFormat}
        weatherScenarioId={weatherScenarioId}
        onSelectWeather={devMode ? setWeatherScenarioId : undefined}
        setup={{ setups, onChange: handleSetupChange }}
        saveGames={saveStore ? {
          slots, currentName: saveName, message: saveMessage,
          onSave: handleSaveGame, onLoad: handleLoadGame, onExport: handleExportGame, onImport: handleImportGame, onDelete: handleDeleteGame,
        } : undefined}
      />
      {/* [R51] Cierre de temporada: se ve antes de empezar la siguiente (el resumen ya está archivado). */}
      {seasonEnd && (
        <div className={qualifyingStyles.overlay} style={{ position: 'fixed' }}>
          <SeasonEndScreen summary={seasonEnd} onContinue={() => setSeasonEnd(null)} />
        </div>
      )}
      </HelmetsContext.Provider>
    );
  }

  autoLatest.current = { goHome: handleGoHome, fromQualifying: handleContinueFromQualifying, fromPenalties: handleContinueFromPenalties,
    qualifying: Boolean(qualifying), penalties: penaltyNotice.length > 0, playerIds: playerDriverIds(roster, selectedDriverId) };

  // R30/R31: la vista de detalle sustituye a la clasificación en pantallas estrechas; en las anchas convive con ella.
  const isWide = viewportWidth >= 1600;
  // [PW1] Con alguien más en la sala (invitado o espectador), el motor no pasa de ×4: la barra desactiva ×8.
  const roomHasGuests = Boolean(sharedRef.current?.players.some(p => p.uid !== sharedRef.current?.hostUid));
  const detailCar = selectedCar || favoriteCar;
  const detailIsRival = !teamCars.some(c => c.id === detailCar.id);
  // [V2] Tres composiciones: móvil (pestañas), tableta (pista arriba; posiciones y muro debajo) y escritorio.
  const layout = raceLayout(viewportWidth);
  const detailReplacesPositions = detailOpen && !isWide;
  const mobileView = mobileRaceView(layout, raceTab);
  const showPositions = layout === 'movil' ? mobileView.panel === 'tiempos' : leftSidebarOpen && !detailReplacesPositions;
  const showDetail = layout === 'movil' ? mobileView.panel === 'detalle' : detailOpen;
  const showWall = layout !== 'movil' || mobileView.panel === 'muro';
  const columns: string[] = [];
  const areas: string[] = [];
  if (showPositions) { columns.push('var(--ancho-posiciones)'); areas.push('pos'); }
  if (detailReplacesPositions) { columns.push('var(--ancho-detalle)'); areas.push('detail'); }
  columns.push('minmax(0, 1fr)'); areas.push('center');
  if (detailOpen && isWide) { columns.push('var(--ancho-detalle)'); areas.push('detail'); }
  const shellLayout = layout === 'escritorio' ? { gridTemplateColumns: columns.join(' '), gridTemplateAreas: `"${areas.join(' ')}"` } : undefined;
  const shellSide = showPositions ? 'pos' : showDetail ? 'detail' : 'none';
  const chip = raceChip(raceFlagState, isFinished ? 'finished' : lightState);

  return (
    <div className={styles.appContainer}>
      {/* [MJ1] En el móvil, la carrera en vertical: si está en horizontal, aviso para girarlo (la carrera sigue). */}
      <RotateNotice inRace />
      {autoRace && (
        <div className={styles.autoRace} role="status" aria-live="polite">
          <strong>{mode === 'free' ? 'Simulando la carrera' : 'Simulando el Gran Premio'}</strong>
          <span>Vuelta {autoRace.lap} de {autoRace.total} · el estratega lleva tus dos coches</span>
          <div className={styles.autoRaceBar} role="progressbar" aria-valuemin={0} aria-valuemax={autoRace.total} aria-valuenow={autoRace.lap}>
            <span style={{ width: `${autoRace.total ? 100 * autoRace.lap / autoRace.total : 0}%` }} />
          </div>
        </div>
      )}
      {/* ── R32: BARRA DE CARRERA (estado, tiempo, velocidad, cámara y menú) ── */}
      <header className={styles.raceBar}>
        <div className={styles.barGroup}>
          <button
            className={styles.homeBtn}
            onClick={requestLeaveRace}
            title="Volver a la selección"
          >
            <ArrowLeft size={14} />
            <span>GPs</span>
            <span className={styles.iconName} data-icon-name>Salir</span>
          </button>
          <span className={`${styles.flagChip} ${styles[chip.className]}`} role="status">
            {chip.label}
          </span>
        </div>

        <SpeedControls
          currentSpeed={speedMultiplier}
          isPaused={isPaused}
          onSpeedChange={handleSpeedChange}
          onSpeedPick={handleSpeedPick}
          raceTimeFormatted={formatRaceTime(raceTimeSec)}
          leaderLap={leaderLap}
          totalLaps={simulation.totalLaps}
          maxSpeed={roomHasGuests ? MULTIPLAYER_LIMITS.guestSpeedCap : MAX_RACE_SPEED}
        />

        <div className={`${styles.barGroup} ${styles.viewTools} ${mobileView.track ? '' : styles.isHidden}`}>
          <button
            className={styles.barBtn}
            onClick={handleCycleCameraMode}
            title="Pulsar 'C' para cambiar vista de cámara"
            aria-label={`Cámara: ${CAMERA_LABELS[cameraMode] ?? cameraMode}`}
          >
            <CameraIcon size={16} aria-hidden="true" />
            <span className={styles.barLabel}>Cámara: {CAMERA_LABELS[cameraMode] ?? cameraMode}</span>
            <span className={styles.iconName} data-icon-name>Cámara</span>
          </button>
          <button className={styles.barBtn} onClick={() => camera.zoomBy(1 / 1.25)} title="Alejar (rueda del ratón)" aria-label="Alejar">
            <ZoomOut size={16} aria-hidden="true" />
            <span className={styles.iconName} data-icon-name>Alejar</span>
          </button>
          <button className={styles.barBtn} onClick={() => camera.zoomBy(1.25)} title="Acercar (rueda del ratón)" aria-label="Acercar">
            <ZoomIn size={16} aria-hidden="true" />
            <span className={styles.iconName} data-icon-name>Acercar</span>
          </button>
          <button className={styles.barBtn} onClick={() => handleSelectCar(null)} title="Encuadrar todo el circuito (Esc)" aria-label="Vista general">
            <Maximize2 size={16} aria-hidden="true" />
            <span className={styles.barLabel}>Vista general</span>
            <span className={styles.iconName} data-icon-name>Todo</span>
          </button>
        </div>
        <div className={styles.barGroup}>
          <button
            className={`${styles.barBtn} ${styles.panelToggle}`}
            aria-pressed={leftSidebarOpen}
            onClick={() => setLeftSidebarOpen(open => !open)}
            title={leftSidebarOpen ? 'Ocultar posiciones' : 'Mostrar posiciones'}
            aria-label="Posiciones"
          >
            <ListOrdered size={16} aria-hidden="true" />
            <span className={styles.barLabel}>Posiciones</span>
          </button>
          <button
            className={`${styles.barBtn} ${styles.panelToggle}`}
            aria-pressed={detailOpen}
            onClick={() => setDetailOpen(open => !open)}
            title={detailOpen ? 'Cerrar detalle del coche' : 'Abrir detalle del coche'}
            aria-label="Detalle"
          >
            <PanelRight size={16} aria-hidden="true" />
            <span className={styles.barLabel}>Detalle</span>
          </button>
          {mode === 'career' && <span className={styles.gameSlot}>{gameMenu}</span>}
          {/* [UX8] En el móvil, el estado de la IA de la radio se ve sin abrir menús: icono que se pulsa. */}
          {layout === 'movil' && <LiveAiStatusBadge compact />}
          <RaceMenu
            safetyCarDeployed={safetyCar !== null}
            onToggleSafetyCarTest={devMode ? handleSafetyCarTest : undefined}
            onRedFlagTest={devMode ? handleRedFlagTest : undefined}
            luckVariantEnabled={luckVariantEnabled}
            onToggleLuckVariant={handleToggleLuckVariant}
            onSaveGame={saveStore ? handleSaveGame : undefined}
            saveName={saveName}
            audio={{ level: audioLevel, labels: AUDIO_LEVEL_LABEL, onLevel: setAudioLevel, credits: soundCredits() }}
            radioSettings
            onRestartRace={handleResetRace}
            onSimulateToEnd={sharedRef.current || isFinished ? undefined : () => { void handleSimulateToEnd(); }}
            onOpenChange={setRaceMenuOpen}
            raceLap={{ lap: leaderLap, total: simulation.totalLaps, circuit: OFFICIAL_CIRCUITS[simulation.circuitId]?.name, elapsed: formatRaceTime(raceTimeSec),
              drivers: teamCars.map(c => ({ code: c.driver.code, position: c.currentPosition })) }}
          />
        </div>
      </header>

      {planOpen && !autoRace && (
        <Suspense fallback={null}>
        {/* [GP4] Cada coche de la parrilla con su ritmo y su salida (MD24), para el puesto al salir de la 1.ª parada. */}
        <RacePlanScreen accidentLevel={simulation.accidentLevel} role={sharedRef.current ? 'anfitrion' : 'solo'} totalLaps={simulation.totalLaps} circuitId={simulation.circuitId} onConfirm={handlePlanConfirm}
          field={simulation.cars.map(c => {
            const cal = planCalibration(simulation.circuitId, planCarOf(c, simulation.circuitId), c.currentPosition || 1, simulation.cars.length);
            return { code: c.driver.code, grid: c.currentPosition, paceOffsetSec: cal?.paceOffsetSec, startLossSec: cal?.startLossSec };
          })}
          weather={{ forecast: simulation.getRainForecast(), waterMm: simulation.weatherModel.meanDepth(), trackTempC: simulation.weather.trackTempCelsius }}
          weekend={raceRound && hubRound && raceRound.round === hubRound.round ? planWeekendOf(true) : undefined}
          look={teamCars[0] ? { team: teamCars[0].team, number: teamCars[0].driver.number, compound: teamCars[0].tires.compound } : undefined}
          cars={teamCars.map(c => ({ id: c.id, code: c.driver.code, name: `${c.driver.firstName} ${c.driver.lastName}`, number: c.driver.number, color: c.team.color, compound: c.tires.compound, inventory: c.tireInventory ?? null, grid: c.currentPosition || undefined, wetPoints: c.driver.development?.wet ?? 0,
            calibration: planCalibration(simulation.circuitId, planCarOf(c, simulation.circuitId), c.currentPosition || 1, simulation.cars.length),
            // [GP3] En la carrera profesional, el plan usa la vida de los neumáticos que dejaron los libres y arranca con el plan del debrief.
            // [GP4] Con el plan guardado de cada piloto, si lo hay; y dice qué compuestos midió la tanda larga.
            ...(racePractice ? { lifeFactors: practiceLifeFactors(simulation.circuitId, racePractice.practice, c.driver.id, racePractice.seed, c.technical?.tyreWear ?? 1), suggested: racePractice.practice?.plans?.[c.driver.id] ?? racePractice.practice?.plan ?? null,
              measured: racePractice.practice?.learning?.[c.driver.id]?.measured ?? [] } : {}) }))} />
        </Suspense>
      )}
      {leaveAsk && (
        <LeaveRaceDialog kind={sharedRef.current ? 'anfitrion' : mode === 'career' ? 'profesional' : 'libre'} saved={Boolean(saveStore)}
          onStay={() => setLeaveAsk(false)} onLeave={() => { setLeaveAsk(false); handleLeaveRace(); }} />
      )}

      <div className={styles.raceShell} style={shellLayout} data-layout={layout} data-side={shellSide} data-tab={raceTab} data-track={mobileView.track ? 'on' : 'off'}>
        {mobileView.strip && (
          <div className={styles.stripArea}>
            <LapStrip playerTeamId={favoriteCar.team.id}
              cars={cars.map(c => ({ id: c.id, code: c.driver.code, progress: c.progress, position: c.currentPosition, teamId: c.team.id, status: c.status, inPit: c.isInPitLane || c.status === 'pit', color: c.team.color }))} />
          </div>
        )}
        {/* ── 1. CLASIFICACIÓN COMPACTA ── */}
        <aside className={`${styles.positionsArea} ${showPositions ? '' : styles.isHidden}`} aria-label="Posiciones">
          <Leaderboard
            cars={cars}
            selectedCarId={selectedCarId}
            onSelectCar={handleSelectCar}
            fastestLapDriverName={fastestLapDriver}
            leaderLap={leaderLap}
            rejoin={rejoinEstimate}
            ownCarIds={teamCars.map(c => c.id)}
          />
        </aside>

        {/* ── 2. CIRCUITO LIBRE + MURO EN SU FRANJA ── */}
        <main className={styles.centerArea}>
          <div className={styles.canvasArea} data-formation={lightState === 'formation-lap' ? 'true' : undefined} data-previa={preRace ? 'true' : undefined} data-repeticion={replay ? (replay.own ? 'tuya' : 'ventana') : undefined}>
            {/* [MJ4] Las vueltas, a la vista: el mismo contador que el invitado. */}
            <LapCounter lap={leaderLap} total={simulation.totalLaps} light={lightState} finished={isFinished} />
            <RaceCanvas
              track={simulation.activeTrack}
              circuitId={simulation.circuitId}
              roster={raceRoster}
              camera={camera}
              selectedCarId={selectedCarId}
              onSelectCar={handleSelectCar}
              playerTeamId={favoriteCar.team.id}
              weatherTest={mode === 'free' && devMode}
              onWeatherTest={index => { void sendOrder({ kind: 'weatherTest', index }); }}
              preRace={preRace?.run ?? null}
              audio={audio}
              party={{ onHold: setPartyHold, onCut: setPartyCut, quiet: autoRace !== null, own: sharedRef.current?.players.some(p => p.uid !== sharedRef.current?.hostUid) ? [] : teamCars.map(c => c.id), onReplay: next => { setReplay(next); if (next?.own) setRaceTab('pista'); if (next && activeDnf?.id.startsWith(`dnf_${next.carId}_`)) dismissDnf(); }, finale: mode === 'career' && raceCounts && isSeasonFinale(championship, season), objective: (mode === 'career' && raceCounts && management && simulation.raceFormat !== 'sprint' && roundObjective(management, season, nextRound(championship, season)?.round)) || null }}
            />
            {/* [GP5] La previa en la parrilla, encima del lienzo (que pasa a pantalla completa mientras dura). */}
            {preRace && !entryCurtain && (
              <Suspense fallback={null}>
                <PreRaceScreen run={preRace.run} facts={preRace.facts} interview={preRace.interview} caption={preRace.caption} trackImage={preRace.trackImage} circuitName={preRace.circuitName} onDone={finishPreRace} />
              </Suspense>
            )}
            {/* [GP6] La radio del ingeniero, antes de la vuelta de formación. */}
            {startRadio && (
              <Suspense fallback={null}>
                <StartRadioScreen model={startRadio.model} teamColor={startRadio.teamColor} onDone={finishStartRadio} />
              </Suspense>
            )}

            {/* HUD de Banderas y Safety Car en Directo */}
            <RaceFlagsHUD
              raceFlagState={raceFlagState}
              sectorFlags={sectorFlags}
              safetyCar={safetyCar}
              onEndRace={() => { void sendOrder({ kind: 'endSuspended' }); }}
            />

            <RaceNotices notices={notices} />
            {/* [N9] Final de la carrera compartida: otra carrera en la misma sala o cerrarla. */}
            {isFinished && sharedRef.current && (
              <div style={{ position: 'fixed', left: '50%', bottom: 16, transform: 'translateX(-50%)', zIndex: 60, padding: 8, background: 'var(--panel)', border: '1px solid var(--line)', borderRadius: 12 }}>
                <SharedRaceEnd isHost onLeave={() => setCurrentView('menu')} onClose={() => setCurrentView('menu')}
                  onAnother={() => {
                    const room = sharedRef.current;
                    if (!room) return;
                    sharedRef.current = null;
                                    void returnToLobby(room.db, room.code).catch(() => {});
                    setResumeRoom(room);
                    setRoomIntent('create');
                    setCurrentView('room');
                  }} />
              </div>
            )}
            {/* [MJ2] La pausa de un invitado: el anfitrión la ve con su cuenta atrás y puede seguir. */}
            {/* En desarrollo, `window.__guestPause` finge una pausa de invitado (para las capturas de revisión). */}
            <PauseStatus pause={slowView?.guestPause ?? (import.meta.env.DEV ? (globalThis as { __guestPause?: { name: string; remainingSec: number } }).__guestPause : undefined)} canResume onResume={() => { void sendOrder({ kind: 'guestResume' }); }} />

            {/* [GP6] Panel de la vuelta de formación: temperaturas, cómo calentar y la salida, hasta que se apaga el semáforo. */}
            {formationCars.length > 0 && (
              <Suspense fallback={null}>
                <FormationPanel cars={formationCars} phase={lightState}
                  onWarm={(carId, warm: WarmMode) => { void sendOrder({ kind: 'startChoice', carId, warm }); }}
                  onMode={(carId, mode: StartMode) => { void sendOrder({ kind: 'startChoice', carId, mode }); }}
                  onStart={handleStartFormationLap} onSkip={roomHasGuests ? undefined : handleSkipFormation} />
              </Suspense>
            )}
            {lightState === 'formation-lap' && (
              <div className={styles.formationBanner}>
                <RotateCw size={16} className={styles.spinIcon} />
                <span>VUELTA DE FORMACIÓN EN CURSO</span>
                {/* [Móvil P2] En el móvil, el botón del panel queda abajo del todo: aquí está a la vista. */}
                {layout === 'movil' && !roomHasGuests && <button type="button" className={styles.skipFormation} aria-label="Saltar la vuelta de formación" onClick={() => { void handleSkipFormation(); }}>Saltar</button>}
              </div>
            )}

            <StartLights
              lightState={lightState}
              cars={cars}
              favoriteCarId={favoriteCar.id}
              onSelectFavoriteCar={(id) => {
                const c = cars.find(car => car.id === id);
                if (c) setSelectedDriverId(c.driver.id);
              }}
              onStartClick={handleStartFormationLap}
            />

            {qualifying && qualifyingLive && (
              <div className={qualifyingStyles.overlay}>
                <QualifyingLive result={qualifying} outline={simulation.activeTrack.points} playerIds={playerDriverIds(roster, selectedDriverId)} onDone={() => setQualifyingLive(false)} />
              </div>
            )}
            {qualifying && !qualifyingLive && (
              <div className={qualifyingStyles.overlay}>
                <QualifyingResults result={qualifying} gridChanges={gridChanges} pitLaneStarts={parcFermeStarts} onContinue={handleContinueFromQualifying}>
                  {qualifyingSetups && (
                    <details open={parcFermeStarts.length > 0 || undefined}>
                      <summary className={qualifyingStyles.extraTitle}>Setup en parc fermé</summary>
                      <SetupPanel drivers={Object.keys(qualifyingSetups).map(id => roster[id]).filter(Boolean)} setups={setups} parcFerme={qualifyingSetups} onChange={handleSetupChange} />
                    </details>
                  )}
                </QualifyingResults>
              </div>
            )}

            {penaltyNotice.length > 0 && !qualifying && (
              <div className={qualifyingStyles.overlay}>
                <GridPenaltyNotice lines={penaltyNotice} onContinue={handleContinueFromPenalties} />
              </div>
            )}

            {isFinished && podiumCars.length >= 3 && !partyHold && !winnerDue && (
              <PodiumModal
                podiumCars={podiumCars}
                result={(slowView?.result as RaceResult | null) ?? undefined}
                onConfirmResult={() => { void sendOrder({ kind: 'confirmResult' }); }}
                homeLabel={podiumHomeLabel(simulation.raceFormat, raceCounts)}
                gpName={OFFICIAL_CIRCUITS[simulation.circuitId]?.officialGpName}
                circuitName={OFFICIAL_CIRCUITS[simulation.circuitId]?.name}
                year={mode === 'career' ? seasonYear(season) : undefined}
                progress={!raceCounts || simulation.raceFormat === 'sprint' || !slowView?.result ? [] : (() => {
                  const after = developmentAfter(slowView.result as RaceResult);
                  return teamCars.map(c => roster[c.driver.id]).filter(Boolean).map(driver => ({
                    driver, attributes: attributesOf(after, driver), gains: after.lastGains[driver.id] ?? {}, focus: development.focus[driver.id] ?? 'equilibrado',
                  }));
                })()}
                onFocusChange={(driverId, focus) => saveDevelopment({ ...development, focus: { ...development.focus, [driverId]: focus } })}
                onRestart={handleResetRace}
                onGoHome={handleGoHome}
              />
            )}

            {!partyCut && <DnfNotificationModal
              notification={winnerDue ? null : activeDnf}
              onDismiss={dismissDnf}
            />}

            {/* ── MODAL DE SUERTE CON DADO D20 (SAFETY CAR & BANDERA ROJA) ── */}
            {!winnerDue && ownLuckEvent && activeLuckEvent && !partyCut && (
              <D20LuckModal
                key={activeLuckEvent.id}
                event={ownLuckEvent}
                onApplyReward={handleApplyLuckReward}
                onDismiss={handleDismissLuckEvent}
              />
            )}
          </div>

          <section className={`${styles.wallArea} ${showWall ? '' : styles.isHidden}`}>
            <BoxControls key={teamCars.map(c => c.id).join(':') + ':' + selectedCircuitId} car={favoriteCar} teamCars={teamCars}
              team={teamViews[favoriteCar.team.id]} race={{ lightState, isFinished, raceFlagState }} send={sendOrder} slow={slowView} focusId={selectedCarId} onSelectCar={handleSelectCar} />
            {layout === 'movil' && mode === 'career' && management.principal && <p className={styles.principal}>Jefe de equipo: {management.principal}</p>}
          </section>
        </main>

        {/* ── 3. DETALLE DEL COCHE CONSULTADO (se conserva montado para no perder pestaña ni selección) ── */}
        <aside className={`${styles.detailArea} ${showDetail ? '' : styles.isHidden}`} aria-label="Detalle del coche">
          <div className={styles.detailHeader}>
            {detailReplacesPositions ? (
              <button className={styles.barBtn} onClick={() => setDetailOpen(false)}>← Volver a posiciones</button>
            ) : (
              <span className={styles.detailTitle}>Detalle · {detailCar.driver.code} <OwnTag own={!detailIsRival} code={detailCar.driver.code} color={detailCar.team.color} /></span>
            )}
            {!detailReplacesPositions && (
              <button className={styles.barBtn} onClick={() => setDetailOpen(false)} aria-label="Cerrar detalle">✕</button>
            )}
          </div>
          {detailIsRival && (
            <div className={styles.rivalNote}>
              Solo consulta: las órdenes siguen siendo para {teamCars.map(c => c.driver.code).join(' y ')}.
            </div>
          )}
          <BottomTelemetryDock car={detailCar} onSelectCar={handleSelectCar} compact own={!detailIsRival} />
          {/* [V4] La estrategia en una línea: tandas, vuelta actual y ventana de parada. */}
          <StintTimeline stints={detailCar.pitStop.stints ?? []} currentLap={detailCar.currentLap} totalLaps={simulation.totalLaps} />
          {/* [R24] Lectura del muro del coche en detalle. */}
          <WallPanel reading={detailCar ? ((ownView(detailCar.id)?.reading as WallReading | null | undefined) ?? null) : null} ownColor={detailCar.team.color} principal={mode === 'career' ? management.principal : undefined} rival={detailIsRival ? { code: detailCar.driver.code } : null} />
          <div className={styles.detailStats}>
            <RightStatsPanel
              car={selectedCar}
              defaultCar={favoriteCar}
              totalLaps={simulation.totalLaps}
              overallBestS1={bestS1}
              overallBestS2={bestS2}
              overallBestS3={bestS3}
              weather={weather}
              circuit={activeCircuitSpec}
              ownCarIds={teamCars.map(c => c.id)}
              rainForecast={(slowView?.forecast as RainForecast | null | undefined) ?? null}
            />
          </div>
        </aside>
      </div>
      {layout === 'movil' && <RaceTabs tab={raceTab} onChange={setRaceTab} />}
    </div>
  );
};

/** [AV7] El juego con el sitio de las cortinillas por encima: así pueden tapar una pantalla y destapar la siguiente. */
const AppWithCurtains: typeof App = props => <><App {...props} /><CurtainHost /></>;
export default AppWithCurtains;
