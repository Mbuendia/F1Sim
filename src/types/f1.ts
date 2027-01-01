export type EngineMode = 'low' | 'standard' | 'push' | 'overtake';
export type AggressionLevel = 'conservative' | 'balanced' | 'aggressive' | 'maximum';
export type TireCompound = 'soft' | 'medium' | 'hard' | 'intermediate' | 'wet';

// ── Q9: ÓRDENES DE BOXES VINCULANTES ──
export type BoxOrderStatus = 'pending' | 'accepted' | 'committed' | 'consumed' | 'cancelled' | 'rejected';
export type BoxOrderIssuer = 'player' | 'ai';

export interface BoxOrder {
  id: string;
  carId: number;
  issuer: BoxOrderIssuer;
  compound: TireCompound;
  /** [TL4, 19/11/2026] Cambiar también el morro en la parada (solo se ve: no cambia el tiempo). */
  nose?: boolean;
  status: BoxOrderStatus;
  rejectionReason?: string;
  createdAt: number;         // raceTimeSec when the order was created
  consumedAt?: number;       // raceTimeSec when the order was consumed (tire change)
  commitmentProgress: number;
  entryProgress: number;
  message: string;
}

// ── SISTEMA DE BANDERAS Y SAFETY CAR ──
export type RaceFlagState = 'green' | 'yellow' | 'double-yellow' | 'vsc' | 'sc' | 'red';

export interface SafetyCarState {
  isDeployed: boolean;
  mode: 'idle' | 'deploying' | 'leading' | 'returning' | 'in';
  progress: number;
  trackT: number;
  currentSpeedKmh: number;
  lapCount: number;
  targetLaps: number;
  triggerReason: string;
  deployedAtRaceTime: number;
  isInPitLane?: boolean;       // Q14: circulando por el pit lane (salida o retirada)
  /** [R10] Fase del procedimiento (S55), registro de fases y lista de doblados autorizados a desdoblarse. */
  phase?: SafetyCarPhase;
  phaseLog?: { phase: SafetyCarPhase; time: number; message: string }[];
  unlapEligible?: number[] | null;
  /** [T3.1] Por qué dura lo que dura: vueltas que pidió cada incidente según la superficie donde quedó el coche. */
  durationLog?: { time: number; incidentId: number; surface: import('../data/scenarioTypes').RunoffSurface; laps: number; targetLaps: number; text: string }[];
}

export type SafetyCarPhase = 'despliegue' | 'recogida' | 'fila' | 'desdoblamiento' | 'retirada' | 'relanzamiento' | 'verde';

export interface TrackIncident {
  id: number;
  carId: number;
  driverCode: string;
  trackT: number;
  sector: 1 | 2 | 3;
  type: 'dnf' | 'crash' | 'major_crash' | 'spin';
  isCleared: boolean;
  clearTimer: number;
  reason: string;
  /** [R09] Sector de comisarios (independiente de los sectores cronometrados), causa y responsabilidad. */
  marshalSector?: number;
  cause?: 'mecanica' | 'accidente' | 'trompo';
  responsibility?: 'ninguna' | 'propio' | 'sin-determinar';
  /** [T3.1] Qué hay fuera de la pista en ese punto (muro, grava, hierba o asfalto). */
  surface?: import('../data/scenarioTypes').RunoffSurface;
}

export interface DnfNotification {
  id: string;
  driverName: string;
  driverCode: string;
  driverNumber: number;
  driverCountryFlag: string;
  teamName: string;
  teamColor: string;
  lap: number;
  sector: 1 | 2 | 3;
  reason: string;
  timestamp: number;
}

export interface Driver {
  id: string;
  code: string;
  firstName: string;
  lastName: string;
  number: number;
  /** [T4.11] Edad al empezar la partida (anotada de memoria; la gestión la hace avanzar cada invierno). */
  age?: number;
  country: string;
  countryFlag: string;
  teamId: string;
  palmaresScore: number;
  worldChampionships: number;
  careerWins: number;
  careerPodiums: number;
  talentRating: number;
  luckRating: number;
  tireManagement: number;
  raceCraft: number;
  consistency: number;
  /** [R45] Puntos ganados en los atributos con efecto propio (cero sin mejoras). */
  development?: { overtake: number; defence: number; wet: number; fitness: number };
}

export interface Team {
  id: string;
  name: string;
  shortName: string;
  color: string;
  accentColor: string;
  textColor: string;
  carPerformance: number;
  aerodynamics: number;
  enginePower: number;
  reliability: number;
  pitStopAverageTime: number;
  engineManufacturer: string;
  engineModel: string;
  horsepower: number;
  drivers: string[];
  /** [TL3] Librea del año en la carrera profesional (sin ella, la de liveries.ts). */
  livery?: { primary: string; secondary: string; sponsors: string[] };
}

export interface TireState {
  health: number;
  compound: TireCompound;
  lapsOnTire: number;
  wearRate: number;
  tempCelsius: number;
  isBlistered: boolean;
  healthFL?: number;
  healthFR?: number;
  healthRL?: number;
  healthRR?: number;
  /** [R06] Temperatura de cada rueda (°C). */
  tempFL?: number;
  tempFR?: number;
  tempRL?: number;
  tempRR?: number;
}

export interface TelemetryData {
  speedKmh: number;
  throttle: number;
  brake: number;
  gear: number;
  rpm: number;
  drsActive: boolean;
  drsAvailable: boolean;
  drsEligible?: boolean; // [FIX B6] Alias unificado de elegibilidad de DRS
  engineMode: EngineMode;
  aggression: AggressionLevel;
  fuelKg: number;
  fuelPerLap: number;
  batterySoc: number;
  ersDeploying: boolean;
  tireWear: number; // Porcentaje de desgaste acumulado (0% = nueva, 100% = destruida)
  tireHealth?: number; // [FIX B7] Salud restante (100% = nueva, 0% = destruida)
  tireHealthFL: number;
  tireHealthFR: number;
  tireHealthRL: number;
  tireHealthRR: number;
  currentPaceDelta: number;
}

export interface SectorTimes {
  s1: number | null;
  s2: number | null;
  s3: number | null;
  personalBestS1: number | null;
  personalBestS2: number | null;
  personalBestS3: number | null;
}

export interface DriverStatsSummary {
  pushLaps: number;
  savingLaps: number;
  /** [R04] Veces que el coche ha abierto el DRS en la carrera (recuento real). */
  drsUses: number;
  projectedLapsRemainingOnTire: number;
  willMakeToEndWithoutPit: boolean;
  optimalPitLap: number;
  overtakesMade: number;
  brakeTempCelsius: number;
  engineTempCelsius: number;
}

export interface CarTelemetryLog {
  lap: number;
  lapTime: number;
  sector1: number;
  sector2: number;
  sector3: number;
  compound: TireCompound;
  tireHealth: number;
}

export interface StintLog {
  stintNumber: number;
  compound: TireCompound;
  startLap: number;
  endLap: number;
  expectedLaps: number;
}

export interface PitStopState {
  scheduledLap: number;
  isPitting: boolean;
  pitLaneProgress: number;
  stopDuration: number;
  /** [CA5] Parada en curso, tal como la manda la vista de la carrera a la escena 3D (null fuera del cajón). */
  serviceStop?: ServiceStop | null;
  /** [CA6] Motivo y rueda atascada de la parada en curso (salen de la misma tirada que su duración). */
  stopCause?: StopCause;
  stopWheel?: number;
  currentStopTimer: number;
  totalPitStops: number;
  lastStopDuration: number | null;
  targetCompound: TireCompound;
  stints: StintLog[];
  activeBoxOrder: BoxOrder | null;   // Q9: Binding compound order
  /** [R07] Motivo del último rechazo de una orden de boxes (p. ej. sin juegos del compuesto). */
  lastOrderRejection?: string;
  /** [R13] Paso por boxes en curso: servicio, drive-through o stop-and-go; espera de sanción antes del servicio. */
  passMode?: 'service' | 'drive-through' | 'stop-go';
  penaltyHoldSec?: number;
  penaltyPlannedSec?: number;
  servingDecisionIds?: string[];
  mustServePenalty?: boolean;
  /** [R54] Coche del jugador sin delegar: ni un pinchazo ni un neumático destrozado lo meten en boxes sin su orden. */
  noForcedEntry?: boolean;
  /** [R08] Infracciones registradas en boxes (las sanciones las aplica R13). */
  infractions?: PitInfraction[];
  /** [R08] Registro de cada parada con tiempos separados. */
  stopLog?: PitStopLog[];
  /** [R08] Paradas programadas pendientes (vuelta y compuesto). [OF4] Compuesto null: lo elige el muro al llegar. */
  plannedStops?: { lap: number; compound: TireCompound | null }[];
  /** [OF4] Orden de boxes que ha salido del programa (para saber si una parada era la programada). */
  planOrderId?: string;
  /** [ES11, 26/11/2026] Plan de la IA hecho con el optimizador antes de la salida, y su estilo. */
  aiPlan?: boolean;
  planStyle?: 'optima' | 'alternativa' | 'desfase' | 'conservadora';
  /** [R08] Contadores de la parada en curso. */
  laneTimer?: number;
  releaseHoldSec?: number;
  limitStartChecked?: boolean;
  limitEndFlagged?: boolean;
  pendingLog?: Omit<PitStopLog, 'totalSec' | 'transitSec' | 'queueSec' | 'releaseHoldSec'> | null;
  playerControlled?: boolean;
  entryProgress?: number;
  /** [RV2] Solo para pintar: espera detrás de su compañero, quién espera detrás de él, y ya ha hecho su parada en este paso por boxes. */
  queued?: boolean;
  mateBehind?: number;
  served?: boolean;
  // Q11: Double stack — waiting state
  waitingForBox: boolean;            // true when queued behind teammate at the shared box
  boxWaitTimer: number;              // accumulated wait time (sim seconds) behind teammate
  // Q17: beneficio D20 de servicio pendiente (se consume en la próxima parada real dentro de su validez)
  crewBenefit?: CrewServiceBenefit | null;
  /** [T4.6] Efecto del equipo de boxes de este coche en el tiempo de servicio (ausente: el de siempre). */
  crew?: { timeFactor: number; errorFactor: number };
}

/** [R08] Infracción en el pit lane. */
export interface PitInfraction {
  type: 'exceso-velocidad';
  line: 'inicio' | 'fin';
  overKmh: number;
  lap: number;
}

/** [R08] Parada registrada: la pérdida sale de tránsito, servicio, cola y retención, no de una cifra fija. */
/** [CA5] Parada en curso: inicio (tiempo de carrera), duración, motivo, rueda atascada y compuesto que sale y que entra. */
export interface ServiceStop { start: number; duration: number; cause: StopCause; wheel?: number; from: TireCompound; to: TireCompound; /** [TL4, 19/11/2026] Se cambia el morro. */ nose?: boolean }

/** [CA6] Cómo fue el servicio: rápido, normal, lento por un error del equipo o por una rueda que se atasca. */
export type StopCause = 'rapida' | 'normal' | 'error' | 'rueda-atascada';

export interface PitStopLog {
  lap: number;
  /** [CA6] Número de la parada en la carrera (todas las de todos los coches, en orden). */
  order?: number;
  /** [CA6] Motivo del servicio y rueda atascada (0 delantera izquierda, 1 delantera derecha, 2 trasera izquierda, 3 trasera derecha). */
  cause?: StopCause;
  wheel?: number;
  /** [CA6] Media del servicio de todas las paradas de la carrera hasta esta, incluida. */
  averageSec?: number;
  /** [CA6] Efecto de los mecánicos con que se hizo la parada. */
  crew?: { timeFactor: number; errorFactor: number };
  /** [R13] Segundos de sanción cumplidos en el cajón antes del servicio. */
  penaltySec?: number;
  setId: string | null;
  compound: TireCompound;
  totalSec: number;
  transitSec: number;
  serviceSec: number;
  queueSec: number;
  releaseHoldSec: number;
}

// [Q17] Beneficio de preparación de boxes: solo acota la duración del servicio; no toca tránsito ni recursos.
export interface CrewServiceBenefit {
  eventId: string;
  label: string;
  minSec: number;
  maxSec: number;
  expiresLap: number;
  inUse?: boolean;             // aplicado al servicio de la parada en curso
}

// [Q17] Catálogo de beneficios del D20 por tramo de tirada.
export type D20BenefitKind = 'crew-ready' | 'crew-alert' | 'engineer-report' | 'restart-report' | 'none';
/** [R37] Informe de relanzamiento bajo bandera roja (solo información). */
export interface RestartReport {
  queuePos: number;
  own: { compound: TireCompound; health: number };
  ahead: { code: string; compound: TireCompound; health: number } | null;
  behind: { code: string; compound: TireCompound; health: number } | null;
  changeAdvised: boolean;
  recommended: TireCompound | null;
}
/** [R26] Qué clase de ayuda es: información, preparación del box, reducción acotada del riesgo en el servicio o ninguna. */
export type D20BenefitCategory = 'informacion' | 'preparacion' | 'riesgo' | 'ninguna';
export interface D20Benefit {
  kind: D20BenefitKind;
  category?: D20BenefitCategory;
  label: string;
  serviceMinSec?: number;
  serviceMaxSec?: number;
  validLaps?: number;
  rejoin?: RejoinEstimate;
  restart?: RestartReport;
}

export type StartLightState = 
  | 'idle'
  | 'formation-lap'
  | 'grid-parking'
  | 'grid-ready'
  | 'lights-1'
  | 'lights-2'
  | 'lights-3'
  | 'lights-4'
  | 'lights-5'
  | 'lights-out'
  | 'racing'
  | 'finished';

export interface RelativeCarInfo {
  id: number;
  driverName: string;
  driverCode: string;
  teamName: string;
  teamColor: string;
  gapSec: number;
  position: number;
}

// [Q13] Estimación de reincorporación tras parar ahora (predictor del motor), o motivo por el que no hay estimación.
export type RejoinEstimate =
  | {
      available: true;
      carId: number;
      projectedPos: number;
      bestPos: number;
      worstPos: number;
      timeLossSec: number;
      uncertaintySec: number;
      rejoinProgress: number;
      rejoinTrackT: number;
      source: string;
    }
  | { available: false; carId: number; reason: string };

export interface CarState {
  id: number;
  driver: Driver;
  team: Team;
  gridPosition: number;
  currentPosition: number;
  previousPosition: number;
  progress: number;
  trackT: number;
  // Posición/orientación compartida por dibujo, cámara, minimapa y selección.
  worldX: number;
  worldY: number;
  worldAngle: number;
  isInPitLane: boolean;
  speed: number;
  currentSpeedKmh: number;

  lateralOffset: number;
  targetLateralOffset: number;
  isOvertaking: boolean;
  isBlueFlagged: boolean;
  blueFlagLevel?: number;        // Q15: nivel de cesión 0..1 (gradual)
  blueFlagSide?: -1 | 1;         // Q15: lado hacia el que se aparta mientras cede

  hasPuncture?: boolean;
  dnfReason?: string;
  isRetiredVisible: boolean;
  retireTimer: number;
  smokeOpacity: number;

  raceDayLuckFactor: number;

  // [Q12] Pace mode ordered by player
  paceMode?: 'push' | 'balanced' | 'save';
  energy?: import('../simulation/EnergyModel').EnergyState;

  tires: TireState;
  fuelKg: number;
  engineMode: EngineMode;
  aggression: AggressionLevel;
  drsActive: boolean;
  drsEligible: boolean;
  /** [R04] Lo que se ve del DRS (estado, motivo y hueco medido), sus usos reales y cuándo cambió el flap (s de carrera). */
  drsStatus?: import('../simulation/DRSModel').DrsStatus;
  drsUses?: number;
  drsChangedAt?: number;
  /** [R24] Cambios de posición con su causa y sus totales, vueltas en cada ritmo (y tiempo de la vuelta en curso) y sanción pendiente. */
  positionLog?: import('../simulation/Wall').PositionMove[];
  moves?: import('../simulation/Wall').MoveTotals;
  paceLaps?: import('../simulation/Wall').PaceLaps;
  paceLapSec?: import('../simulation/Wall').PaceLaps;
  penaltyNote?: string | null;

  // ── MODELO TERMODINÁMICO CONTINUO ──
  brakeTempCelsius: number;    // 250°C (frío) → 1050°C (frenada extrema)
  engineTempCelsius: number;   // 85°C (frío) → 130°C (sobrecalentamiento)

  currentLap: number;
  lapStartTime: number;
  lastLapTime: number | null;
  bestLapTime: number | null;
  gapToLeaderSec: number;
  gapToCarAheadSec: number;
  carAheadId: number | null;
  /** [R02] Vueltas completas por detrás del líder (el líder ya lo ha adelantado en pista). */
  lapsBehindLeader?: number;
  /** [R02] Coche inmediatamente delante en pista (sin pit lane), sea cual sea su vuelta. */
  physicalAheadId?: number | null;
  /** [R05] Rebufo 0..1 del coche físicamente delante (solo en recta). */
  slipstreamLevel?: number;
  /** [R05] Aire sucio 0..1 en curva. */
  dirtyAirLevel?: number;
  /** [R42] Ritmo propio del coche en su último paso (lo comparan los demás para decidir un adelantamiento). */
  paceIndex?: number;
  /** [R50] Ritmo en recta (potencia) en su último paso. */
  powerIndex?: number;
  /** [R14] Masa actual (seca + combustible, kg), combustible quemado acumulado (kg) y tiempo en lift-and-coast (s). */
  massKg?: number;
  fuelBurnedKg?: number;
  coastedSec?: number;
  /** [R16] Potencia de fricción de los frenos en el último paso (MW): la frenada que no recupera el MGU-K. */
  brakeFrictionMW?: number;
  /** [R10] Doblado autorizado que está adelantando a la fila y al SC para recuperar su vuelta. */
  scUnlapping?: boolean;
  /** [R11] Referencia del VSC (progreso virtual) y delta en segundos (≥ 0 = detrás de la referencia). */
  vscRef?: number;
  vscDeltaSec?: number;
  /** [R11] Acaba de salir de boxes bajo VSC: su referencia arranca con el margen de recuperación (delta continuo). */
  vscPitExit?: boolean;
  /** [R12] Bandera roja: el coche va a la fila del carril rápido y espera (sin parada) / sale tras la reanudación. */
  redFlagHold?: boolean;
  /** [R13] Hora a la que cruzó la meta al terminar la carrera. */
  finishTimeSec?: number;
  /** [R50] Zona en la que se lanzó la maniobra de adelantamiento en curso (null: fuera de zona, por diferencia enorme). */
  attackZoneId?: number | null;
  /** [MD30] Coche al que va dirigida la maniobra en curso. */
  attackTargetId?: number | null;
  /** [R50] Defensa en curso: zona en la que el coche ha cubierto el interior y lado elegido (un movimiento por zona). */
  defence?: { zoneId: number; side: -1 | 1 };
  /** [R49] Salida desde el pit lane: espera con el semáforo en rojo / sale hacia la pista; y si empezó la carrera así. */
  pitLaneStart?: 'espera' | 'saliendo';
  startedFromPitLane?: boolean;
  /** [R19] Multiplicador del riesgo de avería por el desgaste de los componentes montados (1 = sin efecto). */
  failureFactor?: number;
  /** [R21] Hora de paso por meta al empezar cada vuelta (índice: `currentLap` tras el paso). */
  lapCrossTimes?: Record<number, number>;
  /** [R25] Estado y registro del estratega de la IA; el ritmo lo fijó el jugador. */
  strategy?: import('../simulation/Strategist').StrategyState;
  paceByPlayer?: boolean;
  /** [T3.1] Fuera de pista en una escapatoria de asfalto: tiempo que va a perder, el que lleva perdido y hacia qué lado. */
  offTrack?: { lossSec: number; lostSec: number; side: 1 | -1; /** [DC5] En un trompo, lo que le queda hasta arrancar otra vez (s). */ spinSec?: number };
  /** [GP6] Decisiones de la previa: salida, cómo calienta en la vuelta de formación y el rival que vigila. */
  startChoice?: import('../simulation/StartDecisions').StartChoice;
  /** [GP6] Arranque al apagarse el semáforo: reacción, tracción hasta lanzarse y si ya pasó la curva 1 en la vuelta 1. */
  launch?: import('../simulation/StartDecisions').LaunchState;
  /** [GP6] Lo que el ingeniero le dice por radio (la salida elegida, la parada del rival vigilado). */
  engineerRadio?: import('../simulation/StartDecisions').EngineerRadio[];
  /** [R54] Coche del jugador: propuestas pendientes del estratega, delegación, descartes (clave → vuelta) y vuelta de la última propuesta de ritmo. */
  wallProposals?: import('../simulation/Wall').WallProposal[];
  wallDelegated?: boolean;
  wallDiscarded?: Record<string, number>;
  wallPaceLap?: number;
  wallSeq?: number;
  redFlagRelease?: boolean;
  /** [R11] Infracciones de pista registradas (las sanciones las aplica R13). */
  infractions?: { type: 'delta-vsc'; value: number; lap: number; time: number }[];
  /** [R17] Perfil técnico resuelto para este evento (chasis, PU y paquete aerodinámico). */
  technical?: import('../data/teamProfiles').CarTechnical;
  /** [R07] Juegos de neumáticos del coche y clasificación reglamentaria (DSQ por incumplir S30.5m). */
  tireInventory?: import('../simulation/TireInventory').TireInventory;
  classification?: 'DSQ';
  classificationReason?: string;

  aheadInfo: RelativeCarInfo | null;
  behindInfo: RelativeCarInfo | null;

  currentSector: 1 | 2 | 3;
  sectors: SectorTimes;
  sectorStartTime: number;

  pitStop: PitStopState;
  stats: DriverStatsSummary;
  lapHistory: CarTelemetryLog[];
  telemetry: TelemetryData;
  status: 'running' | 'pit' | 'out' | 'finished';
}

export interface RaceResultHistory {
  id: string;
  dateFormatted: string;
  trackName: string;
  winnerName: string;
  winnerTeam: string;
  winnerTeamColor: string;
  p2Name: string;
  p3Name: string;
  userDriverName: string;
  userDriverPos: number;
  winnerStrategy: string;
  totalRaceTime: string;
}

// ── TELEMETRÍA AMBIENTAL & CONDICIONES DE PISTA ──
export type WeatherCondition = 'dry' | 'drizzle' | 'rain' | 'heavy_rain' | 'storm';

export interface TrackWeatherState {
  condition: WeatherCondition;
  conditionLabel: string;
  waterDepthMm: number;        // 0.0 mm (Seco) a 6.0 mm (Encharcado)
  waterPercentage: number;     // 0% a 100%
  trackTempCelsius: number;    // Temperatura de asfalto (ej. 32°C - 52°C)
  /** [VS3] Diferencia con la temperatura de referencia (°C); ausente si es cero (TrackTemperature.ts). */
  trackOffsetC?: number;
  airTempCelsius: number;      // Temperatura ambiente (ej. 20°C - 30°C)
  humidityPercentage: number;  // 35% a 95%
  gripMultiplier: number;      // 1.0 (óptimo) a 0.65 (pista mojada)
  windSpeedKmh: number;        // 5 a 45 km/h
  windDirection: string;       // N, NE, E, SE, S, SW, W, NW
  forecast5Min: string;
  forecast15Min: string;
  rainProbabilityPct: number;
  /** [T3.2] Nubosidad (0-100 %). */
  cloudCoverPct?: number;
}

// ── EVENTO TÁCTICO DADO D20 (SAFETY CAR & BANDERA ROJA) ──
export interface D20LuckEvent {
  id: string;
  triggerType: 'sc' | 'vsc' | 'red';
  rollValue: number;           // 1 al 20
  luckyCarId: number;
  luckyDriverName: string;
  luckyDriverNumber: number;
  luckyDriverFlag: string;
  luckyTeamName: string;
  luckyTeamColor: string;
  isPlayerCar: boolean;
  rewardTitle: string;
  rewardDescription: string;
  optimalCompound: TireCompound;
  benefit: D20Benefit;
  /** [R26] Identificación de la variante, causa de la tirada y alcance exacto del beneficio. */
  variant?: string;
  cause?: string;
  scope?: string;
  applied: boolean;
  timestamp: number;
}

