import React, { lazy, Suspense, useRef, useEffect, useMemo, useState } from 'react';
import { isDoubleTap, isTap, pinchFactor, TAP_MAX_PX, touchDistance, touchMid, type Pt } from '../utils/touchGestures';
import { drawSelectionMarker, markerLabel } from '../renderer/selectionMarker';
import styles from './RaceCanvas.module.css';
import { Camera } from '../renderer/Camera';
import { TrackRenderer } from '../renderer/TrackRenderer';
import { CarRenderer } from '../renderer/CarRenderer';
import { renderLeftMinimap } from '../renderer/MinimapRenderer';
import { WeatherRenderer, skyCover } from '../renderer/WeatherRenderer';
import type { WeatherLayers } from '../renderer/WeatherRenderer';
import { SpraySystem } from '../renderer/SprayParticles';
import { OFFICIAL_CIRCUITS } from '../data/circuits';
import { supportsWebGL } from './CarShowcase';
import type { TrackLayerGL } from '../renderer/TrackLayerGL';
import { frameCost, recordStage } from '../renderer/frameCost';
import { markLoad } from '../perf/loadMarks';
import { buildCarDraws, buildSafetyCarDraw } from '../renderer/carDraws';
import { bridgePaintOrder, bridgeSide, overpassFor } from '../renderer/overpass';
import { renderBridge } from '../renderer/BridgeRenderer';
import { sunAt } from '../renderer/lighting';
import type { RaceScene3D } from '../scene3d/RaceScene3D';
import type { PreRaceRun } from '../scene3d/preRaceRun';
import type { PartyLink, PartyShow, WallLayer } from '../scene3d/wallLayer';
import type { ReplayShow } from '../scene3d/replayLayer';
import type { FightShow } from '../scene3d/fightLayer';
import { calculateCarWorldPosition, GRID_LATERAL_OFFSET } from '../utils/carPosition';
import { LoadingScreen } from './LoadingScreen';
import { SLOW_LOADING_MS, type LoadItem } from '../utils/loadingProgress';
import { CameraDirector3D, drawLabels3D } from '../scene3d/director3d';
import { cameraOnSelect, type CameraMode3D } from '../scene3d/cameras';
import { WEATHER_TESTS } from '../data/weatherScenarios';
import { browserSettingsStorage, readRaceView } from '../settings/graphics';
import { raceGuard } from '../settings/raceGuard';
import { QUALITY_PROFILES, browserDevice, createQualityGovernor, effectiveQuality, readQuality, type QualityProfile } from '../settings/quality';
import { createCloudWatcher, effectiveClouds, readClouds } from '../settings/clouds';
import type { TrackDefinition } from '../data/barcelonaTrack';
import type { CarState, RejoinEstimate, SafetyCarState, TrackWeatherState } from '../types/f1';
import { raceStore } from '../state/raceStore';
import { carViews } from '../engine/raceCars';
import type { RosterEntry } from '../engine/raceCars';
import { ViewInterpolator } from '../engine/ViewInterpolator';
import { BoxPull } from '../scene3d/boxPull';
import { CarSpread } from '../scene3d/carSpread';
import { HeadingEase } from '../scene3d/headingEase';
import { FrameLift } from '../scene3d/freeFrame';
import { engineSoundLoader, type EngineSoundLoader } from '../audio/engineSoundLoader';
import type { EngineHost } from '../audio/EngineSound';

if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as { __frameCost: typeof frameCost }).__frameCost = frameCost;
import { CloudSun, Compass, Info, RotateCw } from '../icons';

interface RaceCanvasProps {
  /** [N3] Geometría del circuito (fija durante la carrera) y lista de salida; el resto llega en las vistas del motor. */
  track: TrackDefinition;
  circuitId: string;
  roster: RosterEntry[];
  camera: Camera;
  selectedCarId: number | null;
  onSelectCar: (carId: number | null) => void;
  /** [G9] Carrera libre: enseña el botón que cambia el tiempo para probar lluvia y spray. */
  weatherTest?: boolean;
  /** [G9][N3] Pide al motor el tiempo de prueba elegido. */
  onWeatherTest?: (index: number) => void;
  /** Vista 3D (22/10/2026): modo de cámara con el que empieza. */
  initialCameraMode?: CameraMode3D;
  /** [UX16] Equipo del jugador: sus coches se resaltan cuando de lejos se ven como puntos. */
  playerTeamId?: string | null;
  /** [GP5] La previa en la parrilla: mientras dura, la parrilla viva y la cámara de televisión (sin etiquetas). */
  preRace?: PreRaceRun | null;
  /** [AV1] Motor de audio: los motores suenan con lo que oye la cámara 3D (se cargan aparte, solo si puede sonar). */
  audio?: EngineHost | null;
  /** [AV5] La celebración del equipo en el muro: el objetivo de la junta y a quién avisar para que el podio espere. */
  party?: PartyLink | null;
}

/** [GP5] La parrilla viva de la previa: va en su propio trozo de código y se pide solo cuando sale la previa. */
const WallPartyScreen = lazy(() => import('./WallPartyScreen'));
const ReplayScreen = lazy(() => import('./ReplayScreen'));
const FightScreens = lazy(() => import('./FightScreens'));
type PreRaceStarted = Awaited<ReturnType<typeof import('../scene3d/preRaceLayer')['startPreRace']>>;

/** [N3] Lo que pinta un fotograma, montado con las vistas: coches con su pose interpolada, Safety Car y tiempo. */
interface PaintScene {
  cars: CarState[];
  safetyCar: SafetyCarState;
  raceTimeSec: number;
  weather: TrackWeatherState | undefined;
  layers: WeatherLayers | null;
  rain: number[];
  cloudCover: number;
  depthAt: (t: number) => number;
}

const segmentAt = (values: readonly number[], t: number) => values.length ? values[Math.floor((((t % 1) + 1) % 1) * values.length) % values.length] ?? 0 : 0;

export const RaceCanvas: React.FC<RaceCanvasProps> = ({
  track,
  circuitId,
  roster,
  camera,
  selectedCarId,
  onSelectCar,
  weatherTest = false,
  onWeatherTest,
  initialCameraMode,
  playerTeamId = null,
  preRace = null,
  audio = null,
  party = null,
}) => {
  // [AV5] La capa del muro (se carga aparte, con el circuito ya puesto) y su rótulo mientras dura el corte de cámara.
  const partyRef = useRef(party);
  partyRef.current = party;
  const rosterRef = useRef(roster);
  rosterRef.current = roster;
  const wallRef = useRef<WallLayer | null>(null);
  const [partyShow, setPartyShow] = useState<PartyShow | null>(null);
  const [replay, setReplay] = useState<ReplayShow | null>(null);
  /** [DC8] Las luchas que hay en los recuadros; `null`, con otra cámara. */
  const [fights, setFights] = useState<FightShow | null>(null);
  // [GP5] La previa en curso (la lee cada fotograma) y su parrilla viva cuando ya está montada.
  const preRaceRef = useRef<PreRaceRun | null>(preRace);
  preRaceRef.current = preRace;
  const preLayerRef = useRef<{ run: PreRaceRun; layer: PreRaceStarted | null; preparing: boolean } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const trackLayerRef = useRef<TrackLayerGL | null>(null);
  const layerLostRef = useRef(false);
  const [canvasFallback, setCanvasFallback] = useState(false);
  // [G9] Tiempo de prueba elegido (-1: el de la carrera).
  const [weatherTestIndex, setWeatherTestIndex] = useState(-1);
  const nextWeatherTest = () => {
    const next = (weatherTestIndex + 1) % WEATHER_TESTS.length;
    onWeatherTest?.(next);
    setWeatherTestIndex(next);
  };
  // [T3.4] Partículas de spray de esta vista.
  const spray = useRef(new SpraySystem());
  // [N3] Coches del último fotograma pintado (para elegir uno con el ratón).
  const paintedRef = useRef<CarState[]>([]);
  const isDraggingRef = useRef(false);
  const dragButtonRef = useRef<number>(0);
  const dragStartPosRef = useRef({ x: 0, y: 0 });
  const totalDragDistanceRef = useRef(0);
  const [currentRotationDeg, setCurrentRotationDeg] = useState(0);

  // ── Vista 3D (22/10/2026): pintor three.js con escenario, sombras y seis modos de cámara. Sin WebGL (o con `?2d`)
  // se queda la vista cenital de siempre.
  const scene3dRef = useRef<RaceScene3D | null>(null);
  // [GP5] El circuito ya cargado (gradas incluidas): hasta entonces no se monta la parrilla de la previa, que pone al
  // público sobre los escalones de las gradas.
  const scene3dLoadedRef = useRef(false);
  // [PF4] Calidad en uso, vigilante de fotogramas y cuenta del segundo en curso.
  const qualityRef = useRef<{ profile: QualityProfile; governor: ReturnType<typeof createQualityGovernor>; frames: number; windowStart: number } | null>(null);
  const [view3d, setView3d] = useState(false);
  // [NB1] Vigilante de las nubes (las pasa a «sencillas» si la carrera va a tirones) y su aviso.
  const cloudsRef = useRef<ReturnType<typeof createCloudWatcher> | null>(null);
  const [cloudNotice, setCloudNotice] = useState(false);
  useEffect(() => {
    if (!cloudNotice) return;
    const timer = setTimeout(() => setCloudNotice(false), 8000);
    return () => clearTimeout(timer);
  }, [cloudNotice]);
  // Aviso si el decorado del circuito no ha llegado: una vez por escena, cuando la carrera ya está a la vista.
  const [worldMissing, setWorldMissing] = useState(false);
  const worldToldRef = useRef<object | null>(null);
  useEffect(() => {
    if (!worldMissing) return;
    const timer = setTimeout(() => setWorldMissing(false), 8000);
    return () => clearTimeout(timer);
  }, [worldMissing]);
  // [NB1] Semilla del cielo de la carrera: la misma con el mismo circuito y la misma parrilla.
  const cloudSeed = useMemo(() => {
    let h = 2166136261;
    for (const ch of `${circuitId}|${roster.map(entry => entry.id).join(',')}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return h >>> 0;
  }, [circuitId, roster]);
  const cloudSeedRef = useRef(cloudSeed);
  cloudSeedRef.current = cloudSeed;
  // [PF10] Pantalla de carga al entrar en carrera (motor 3D, escenario, kit y coches); se va con un fundido al estar todo.
  const [loading3d, setLoading3d] = useState<{ items: LoadItem[]; leaving: boolean; slow: boolean } | null>(null);
  // El modo de la cámara 3D vive en `camera` (la compartida con la barra de arriba, cuyo botón lo cambia).
  const director = useMemo(() => {
    const d = new CameraDirector3D(track, circuitId, camera);
    d.mode = initialCameraMode ?? 'vista';
    return d;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [track, circuitId, camera]);
  // [LU3, 09/12/2026] Acercar y Alejar de la barra acercan y alejan la cámara puesta (como el pellizco), sin cambiarla.
  useEffect(() => {
    camera.zoom3dHandler = (factor: number) => director.touchZoom(factor, null);
    const handler = camera.zoom3dHandler;
    return () => { if (camera.zoom3dHandler === handler) camera.zoom3dHandler = null; };
  }, [camera, director]);
  const setMode3d = (mode: CameraMode3D) => {
    if (mode === 'libre') director.toFree(); else director.mode = mode;
  };
  useEffect(() => {
    // En desarrollo, las capturas de revisión colocan la cámara desde fuera.
    if (!import.meta.env.DEV) return;
    const w = window as unknown as { __camera3d?: unknown; __sphere3d?: unknown };
    w.__camera3d = { director, setMode: setMode3d };
    // [LU7] La esfera de Las Vegas: forzar una animación y saber dónde está (y a quién mira).
    w.__sphere3d = { force: (scene: Parameters<RaceScene3D['forceSphere']>[0]) => scene3dRef.current?.forceSphere(scene), at: () => scene3dRef.current?.sphereAt() ?? null };
    return () => { delete w.__camera3d; delete w.__sphere3d; };
  });
  // [DC3, 01/01/2027] Elegir a un piloto lleva la cámara a él, venga de la torre, del muro o de la pista (antes hacía falta «Seguir», MJ6).
  const followId = selectedCarId;
  const followRef = useRef<number | null>(null);
  followRef.current = followId;
  // [AV1] Sonido de los motores de esta carrera; al salir se paran las voces.
  const engineSoundRef = useRef<EngineSoundLoader | null>(null);
  useEffect(() => {
    const sound = audio ? engineSoundLoader(audio) : null;
    engineSoundRef.current = sound;
    return () => { sound?.dispose(); engineSoundRef.current = null; };
  }, [audio]);
  const chosenRef = useRef<{ director: CameraDirector3D; id: number | null } | null>(null);
  useEffect(() => {
    const was = chosenRef.current;
    if (was && was.director === director && was.id === selectedCarId) return;
    chosenRef.current = { director, id: selectedCarId };
    // Quien abre la pista con una cámara concreta (los bancos de pruebas) la conserva.
    if (!was && initialCameraMode) return;
    director.mode = cameraOnSelect(director.mode, selectedCarId);
  }, [selectedCarId, director, initialCameraMode]);
  // Las fotos de los coches y la pista en WebGL son de la vista 2D: con la 3D no se cargan (salvo que falle).
  const [flat, setFlat] = useState(() => { const params = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : ''); return !supportsWebGL() || params.has('2d') || params.has('canvas') || readRaceView(browserSettingsStorage()) === '2d' || (browserDevice().mobile && readQuality(browserSettingsStorage()) === 'auto' && raceGuard(browserSettingsStorage()).fallback() === '2d'); });
  /** Veces que la escena 3D se ha montado de nuevo porque el navegador le quitó la tarjeta gráfica. */
  const [rebuilt, setRebuilt] = useState(0);
  const reducedMotion = useMemo(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true, []);
  const selectedEntry = selectedCarId === null ? null : roster.find(entry => entry.id === selectedCarId) ?? null;
  useEffect(() => {
    // [UX2] La vista 2D también se elige en Ajustes (se guarda en el dispositivo).
    if (flat) return;
    let cancelled = false;
    let created: RaceScene3D | null = null;
    // [PF4] Nivel de calidad: el de Ajustes o, en automático, el del dispositivo; el vigilante lo baja si caen los fps.
    const setting = readQuality(browserSettingsStorage());
    const phone = browserDevice().mobile, guard = raceGuard(phone ? browserSettingsStorage() : null);
    const level = setting === 'auto' && guard.fallback() ? 'bajo' : effectiveQuality(setting, browserDevice());
    const watch = () => (document.hidden || !created ? guard.rest() : guard.watch(level)), leave = () => guard.rest();
    qualityRef.current = { profile: QUALITY_PROFILES[level], governor: createQualityGovernor({ start: level, auto: setting === 'auto' }), frames: 0, windowStart: performance.now() };
    // [NB1] Nubes: las de Ajustes o, sin elegir, las del dispositivo (que bajan solas si hace falta).
    const cloudSetting = readClouds(browserSettingsStorage());
    cloudsRef.current = createCloudWatcher({ auto: cloudSetting === 'auto' });
    const items: LoadItem[] = [
      { id: 'motor3d', label: 'Motor 3D', done: false }, { id: 'escenario', label: 'Escenario del circuito', done: false },
      { id: 'kit', label: 'Kit del circuito', done: false }, { id: 'coche', label: 'Coche', done: false }, { id: 'coche-ligero', label: 'Coche ligero', done: false },
    ];
    const mark = (id: string) => { if (cancelled) return; const i = items.find(x => x.id === id); if (i) i.done = true; setLoading3d(prev => (prev ? { ...prev, items: items.map(x => ({ ...x })) } : prev)); };
    setLoading3d({ items: items.map(x => ({ ...x })), leaving: false, slow: false });
    const slowTimer = setTimeout(() => setLoading3d(prev => (prev ? { ...prev, slow: true } : prev)), SLOW_LOADING_MS);
    const finish = () => { clearTimeout(slowTimer); if (cancelled) return; setLoading3d(prev => (prev ? { ...prev, leaving: true } : prev)); setTimeout(() => { if (!cancelled) setLoading3d(null); }, 450); };
    import('../scene3d/RaceScene3D')
      .then(async module => {
        mark('motor3d');
        created = module.RaceScene3D.create(QUALITY_PROFILES[level].antialias);
        if (!created || cancelled) { created?.destroy(); created = null; if (!cancelled) setFlat(true); return; }
        created.setQuality(QUALITY_PROFILES[level]);
        created.onRebuild = () => { if (!cancelled) setRebuilt(n => n + 1); };
        created.setClouds(effectiveClouds(cloudSetting, browserDevice()));
        watch(); document.addEventListener('visibilitychange', watch); window.addEventListener('pagehide', leave);
        scene3dRef.current = created;
        scene3dLoadedRef.current = false;
        camera.view3d = true;
        setView3d(true);
        created.veilWorld();
        await created.load(track, circuitId, import.meta.env.BASE_URL, mark);
        if (cancelled) return;
        await created.unveil();
        if (cancelled) return;
        scene3dLoadedRef.current = true;
        const scene = created;
        import('../scene3d/wallLayer').then(m => {
          if (!cancelled) wallRef.current = m.mountWall({ scene, track, circuitId, roster: () => rosterRef.current, base: import.meta.env.BASE_URL, teamId: playerTeamId, still: reducedMotion, shadows: level === 'alto', audio, link: () => partyRef.current, onShow: setPartyShow, onReplay: setReplay, onFights: setFights });
        }).catch(error => console.warn('Sin el muro de la meta', error));
      })
      .catch(error => { console.error('Vista 3D no disponible', error); scene3dRef.current = null; setView3d(false); if (!cancelled) setFlat(true); })
      .finally(finish);
    return () => {
      cancelled = true; leave(); document.removeEventListener('visibilitychange', watch); window.removeEventListener('pagehide', leave);
      clearTimeout(slowTimer); setLoading3d(null); scene3dRef.current = null; scene3dLoadedRef.current = false; camera.view3d = false; setView3d(false);
      // [GP5] La parrilla viva se libera antes que la escena.
      preLayerRef.current?.layer?.dispose(); preLayerRef.current = null;
      wallRef.current?.dispose(); wallRef.current = null;
      created?.destroy();
    };
  }, [track, circuitId, camera, rebuilt]);

  // La cámara 2D también va con el elegido.
  useEffect(() => {
    if (followId !== null) {
      camera.followCar(followId);
    } else {
      camera.resetToFullTrack(track);
    }
  }, [followId, camera, track]);

  // [R56] Imágenes de los modelos 3D vistos desde arriba para los coches de pista. Se generan aparte al entrar en
  // carrera; hasta que están (o si no hay WebGL o falla la carga) la pista sigue con su dibujo vectorial.
  useEffect(() => {
    if (!flat || !supportsWebGL() || !roster.length) return;
    let cancelled = false;
    import('../renderer/carSprites3d')
      .then(sprites => sprites.buildCarSprites(roster as unknown as CarState[], import.meta.env.BASE_URL, () => cancelled))
      .catch(() => { /* sin imágenes: dibujo vectorial */ });
    return () => { cancelled = true; };
  }, [roster, flat]);

  // [G8] Pista en WebGL: se carga al entrar en carrera. Sin WebGL (o si falla) la pinta el Canvas, con un aviso.
  useEffect(() => {
    if (!flat) return;
    // Con `?canvas` en la dirección se fuerza el respaldo, para probarlo en un navegador que sí tiene WebGL.
    if (!supportsWebGL() || new URLSearchParams(window.location.search).has('canvas')) { setCanvasFallback(true); return; }
    let cancelled = false;
    let layer: TrackLayerGL | null = null;
    import('../renderer/TrackLayerGL')
      .then(module => module.TrackLayerGL.create())
      .then(created => {
        if (cancelled) { created?.destroy(); return; }
        if (!created) { setCanvasFallback(true); return; }
        layer = created; trackLayerRef.current = created; setCanvasFallback(false);
      })
      .catch(() => { if (!cancelled) setCanvasFallback(true); });
    return () => { cancelled = true; trackLayerRef.current = null; layer?.destroy(); };
  }, [flat]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    // [R56] La imagen del Safety Car se pide la primera vez que sale a pista.
    let safetyCarImageRequested = !supportsWebGL();

    let animationFrameId: number;
    let lastTime = performance.now();
    // Momento (reloj de verdad) en que se vio la bandera a cuadros: los fuegos artificiales de Abu Dabi cuentan desde ahí.
    let finishedAt: number | null = null;

    const handleResize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const dpr = window.devicePixelRatio || 1;
      const rect = parent.getBoundingClientRect();

      canvas.width = rect.width * dpr;
      canvas.height = rect.height * dpr;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;

      ctx.resetTransform();
      ctx.scale(dpr, dpr);
      camera.resize(rect.width, rect.height, track);
      // Cambiar el tamaño vacía el lienzo: se repinta en el acto para que no parpadee (pasa cada vez que el muro de
      // abajo cambia de alto, por ejemplo al llegar una propuesta).
      repaint?.();
    };
    let repaint: (() => void) | null = null;

    const resizeObserver = new ResizeObserver(() => {
      handleResize();
    });

    if (canvas.parentElement) {
      resizeObserver.observe(canvas.parentElement);
    }

    handleResize();
    if (followRef.current === null) {
      camera.resetToFullTrack(track);
    }
    window.addEventListener('resize', handleResize);

    // [N3] La pose sale de las vistas rápidas que manda el motor: se interpola entre ellas al ritmo de la pantalla.
    const interpolator = new ViewInterpolator();
    // [RV1] El morro gira según avanza el coche; el rumbo del motor cambia de golpe al elegir otra línea.
    const headings = new HeadingEase();
    // [TF1] Con los paneles de la vuelta de formación encima, el encuadre sube y el coche queda a la vista.
    const frameLift = new FrameLift();
    // [RV2] Los que el motor lleva uno dentro de otro, cada uno en su sitio.
    const spread = new CarSpread();
    // [RV2] El que para, dentro de su cajón y no en mitad del carril.
    const boxes = new BoxPull();
    let seenFastAt = -1;
    /** Fotograma montado con lo último del almacén. */
    const scene = (now: number): PaintScene => {
      const state = raceStore.getState();
      if (state.fast && state.fastAt !== seenFastAt) {
        if (state.prevFast && seenFastAt < state.prevFastAt) interpolator.push(state.prevFast, state.prevFastAt);
        interpolator.push(state.fast, state.fastAt);
        seenFastAt = state.fastAt;
      }
      const painted = interpolator.frame(now);
      const base = carViews({ roster, fast: state.fast, slow: state.slow, teams: state.teams, drsChangedAt: state.drsChangedAt, circuitId });
      const poses = new Map(painted.cars.map(car => [car.id, car]));
      const cars = base.map(car => {
        const pose = poses.get(car.id);
        return pose ? Object.assign(car, { worldX: pose.worldX, worldY: pose.worldY, worldAngle: headings.angle({ ...pose, isInPitLane: pose.inPit }, track), progress: pose.progress, trackT: pose.trackT }) : car;
      });
      boxes.place(cars, track, painted.raceTimeSec, spread);
      spread.place(cars, track, painted.raceTimeSec);
      const slow = state.slow;
      const sc = painted.safetyCar;
      const safetyCar = {
        isDeployed: sc?.isDeployed ?? false, mode: sc?.mode ?? 'idle', progress: sc?.progress ?? 0, trackT: (((sc?.progress ?? 0) % 1) + 1) % 1,
        isInPitLane: sc?.isInPitLane ?? false, currentSpeedKmh: 0, lapCount: slow?.safetyCar.lapCount ?? 0, targetLaps: slow?.safetyCar.targetLaps ?? 0,
        triggerReason: slow?.safetyCar.reason ?? '', deployedAtRaceTime: 0,
      } as SafetyCarState;
      const sceneData = slow?.weatherScene;
      const water = sceneData?.water ?? [], waterOff = sceneData?.waterOff ?? [], rain = sceneData?.rain ?? [];
      const wet = rain.some(r => r > 0) || water.some(w => w > 0) || waterOff.some(w => w > 0);
      return {
        cars, safetyCar, raceTimeSec: painted.raceTimeSec || slow?.t || 0,
        weather: slow?.weatherState as TrackWeatherState | undefined,
        layers: wet ? { rain, water, waterOff } : null, rain, cloudCover: sceneData?.cloudCover ?? 0,
        depthAt: (t: number) => segmentAt(water, t),
      };
    };
    // Un fallo al pintar un fotograma no debe dejar la pista parada (y en negro al redimensionar): se anota una vez
    // y se sigue con el siguiente.
    let frameErrorLogged = false;
    const loop = (currentTime: number) => {
      try {
        paintFrame(currentTime);
      } catch (error) {
        if (!frameErrorLogged) { frameErrorLogged = true; console.error('Fallo al pintar un fotograma de la carrera', error); }
        ctx.restore();
      }
      animationFrameId = requestAnimationFrame(loop);
    };
    const paintFrame = (currentTime: number, advance = true) => {
      const dtRaw = advance ? Math.min((currentTime - lastTime) / 1000, 0.1) : 0;
      if (advance) lastTime = currentTime;

      const frameStart = performance.now();
      // [N3] El motor corre aparte (Worker): aquí solo se monta el fotograma con las vistas que han llegado.
      const frame = scene(currentTime);
      paintedRef.current = frame.cars;
      const simulated = performance.now();
      camera.update(frame.cars, dtRaw, track);

      ctx.save();
      const dpr = window.devicePixelRatio || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Fondo oscuro
      ctx.fillStyle = '#14181f';
      ctx.fillRect(0, 0, camera.screenWidth, camera.screenHeight);

      // ── Vista 3D: pista, escenario y coches en three.js; encima, etiquetas, nubes, gotas y minimapa. ──
      const scene3d = scene3dRef.current;
      if (scene3d) {
        const w = camera.screenWidth, h = camera.screenHeight;
        const sun3 = sunAt({ circuitId, raceTimeSec: frame.raceTimeSec, cloudCover: frame.cloudCover });
        // [GP5] La previa: al empezar se monta la parrilla viva (aparte, con import dinámico) y al acabar o saltar se libera.
        const run = preRaceRef.current;
        if (run) { run.loading = !scene3dLoadedRef.current; run.preparing = preLayerRef.current?.preparing === true; }
        let held = preLayerRef.current;
        if (held && (held.run !== run || held.run.done || held.run.script.flat)) { held.layer?.dispose(); held.run.has3d = false; held.run.project = null; preLayerRef.current = held = null; }
        if (run && !run.done && !run.script.flat && !held && frame.cars.length && scene3dLoadedRef.current) {
          const state: { run: PreRaceRun; layer: PreRaceStarted | null; preparing: boolean } = { run, layer: null, preparing: true };
          preLayerRef.current = held = state;
          const strongSun = sun3.mode === 'sol' && sun3.length < 1.3 && frame.cloudCover < 0.45;
          import('../scene3d/preRaceLayer')
            .then(mod => mod.enterPreRace(scene3d, () => mod.startPreRace({ run, cars: frame.cars, heightOf: car => scene3d.carHeight(car), playerTeamId, pitLane: track.pitLanePoints, umbrellas: strongSun || frame.rain.some(r => r > 0.05), seats: scene3d.crowdSeats(), surfaceAt: points => scene3d.standSurface(points), base: import.meta.env.BASE_URL,
              // [GP5] En la previa, cada coche en su cajón pintado (uno a cada lado); el motor no cambia.
              gridPose: (car, lateralOffset) => calculateCarWorldPosition({ progress: car.progress, lateralOffset, isInPitLane: false }, track), gridLateral: GRID_LATERAL_OFFSET }), () => preLayerRef.current !== state || run.done || Boolean(run.script.flat) || scene3dRef.current !== scene3d))
            .then(layer => {
              if (!layer) return;
              state.layer = layer;
              run.has3d = true;
            })
            .catch(error => console.warn('Previa sin la parrilla en 3D', error))
            .finally(() => { state.preparing = false; });
        }
        const preLayer = run && held?.layer ? held.layer : null;
        const preView = preLayer && run ? preLayer.view(run.t, run.still) : null;
        if (preLayer && run && preView) {
          preLayer.update(run.t, dtRaw, preView);
          run.project = p => scene3d.project(p.x, p.y, p.z, w, h);
          run.anchors = preLayer.anchors(run.t);
        }
        // [AV6] La meta es de quien la cruza primero: ahí empiezan los fuegos, su nombre en la esfera y la ovación.
        const finished = Boolean(raceStore.getState().slow?.finished) || frame.cars.some(car => car.status === 'finished');
        let scar: typeof frame.safetyCar | null = frame.safetyCar;
        // [AV5] Los coches que ya han acabado siguen de largo y, si tu equipo lo celebra, la cámara se va al muro.
        const wall = wallRef.current?.frame({ cars: frame.cars, dt: dtRaw, raceTimeSec: frame.raceTimeSec, aspect: w / h, safetyCar: frame.safetyCar,
          chased: !preView && (director.shown === 'persecucion' || director.shown === 'a-bordo' || director.shown === 'tv') ? followRef.current : null,
          fights: { on: !preView && director.mode === 'multicamara', followed: director.focusCar(frame.cars, followRef.current)?.id ?? null, size: [w, h] } });
        if (wall) { frame.cars = wall.cars; if (wall.safetyCar !== undefined) scar = wall.safetyCar; }
        const cut = preView ? null : wall?.view, clean = !preLayer && !cut;
        // [DC7] El helicóptero, sin vibración ni balanceo con «reducir movimiento» o en calidad baja.
        director.still = reducedMotion || qualityRef.current?.profile === QUALITY_PROFILES.bajo;
        // [PF12] En pausa la cámara tampoco se mueve (la de persecución seguía acercándose y el coche parecía ir hacia atrás).
        const usual = preView ? { view: preView, shadowRadius: 45 } : director.view(frame.cars, followRef.current, frame.raceTimeSec, dtRaw, w / h, car => scene3d.carHeight(car), Boolean(raceStore.getState().slow?.paused));
        const shot = cut ? { view: cut, shadowRadius: 40 } : wall?.rescue ? { view: wall.rescue.view, shadowRadius: 40 } : usual;
        if (wallRef.current) wallRef.current.eye = shot.view;
        if (finished && finishedAt === null) finishedAt = performance.now();
        if (!finished) finishedAt = null;
        const fireworksSec = finishedAt === null ? null : (performance.now() - finishedAt) / 1000;
        // [PF4] Fotogramas de cada segundo para el vigilante de calidad; si baja el nivel, la escena lo aplica.
        // [MC] Los segundos de carga no cuentan: no dicen nada de cómo irá la carrera.
        const q = qualityRef.current;
        if (q && (!scene3dLoadedRef.current || wallRef.current?.yielding)) { q.frames = 0; q.windowStart = performance.now(); }
        else if (q) {
          q.frames++;
          const now = performance.now();
          if (now - q.windowStart >= 1000) {
            const fps = (q.frames * 1000) / (now - q.windowStart);
            const next = q.governor.second(fps, scene3d.settling);
            q.frames = 0; q.windowStart = now;
            if (next) { q.profile = QUALITY_PROFILES[next]; scene3d.setQuality(q.profile); }
            // [NB1] Si caen los fotogramas o baja la calidad, las nubes pasan a «sencillas» (una vez y con aviso).
            if (cloudsRef.current?.second(fps, Boolean(next))) { scene3d.setClouds('sencillas'); setCloudNotice(true); }
          }
        }
        const pixelRatioMax = q?.profile.pixelRatioMax ?? 1.5;
        // [AV1] Lo que oye la cámara: en la previa, como la televisión; a ×4 y ×8, en pausa o con la calidad baja, lo decide el sonido.
        const slowView = raceStore.getState().slow;
        // La escena se monta detrás del plan de carrera, de su carga y de la previa: el aviso espera a que se vea la pista.
        if (scene3d.worldMissing && scene3dLoadedRef.current && worldToldRef.current !== scene3d && !run && slowView && slowView.light !== 'idle' && ctx.canvas.checkVisibility?.({ visibilityProperty: true }) !== false) {
          worldToldRef.current = scene3d; setWorldMissing(true);
        }
        engineSoundRef.current?.frame({ cars: frame.cars, view: shot.view, mode: preView ? 'tv' : director.mode, followId: followRef.current, raceTimeSec: frame.raceTimeSec,
          raceSpeed: slowView?.speed ?? 1, paused: Boolean(slowView?.paused), lowQuality: q?.profile === QUALITY_PROFILES.bajo,
          // [AV2] El ambiente: gradas, lluvia por tramo, agua, semáforo, meta y las paradas de tus coches.
          scene: { stands: scene3d.stands(), rain: frame.rain, depthAt: frame.depthAt, points: track.points, lights: slowView?.light ?? '', finished, team: playerTeamId, base: import.meta.env.BASE_URL },
          // [AV5] La celebración se oye desde su cámara, también si ibas a bordo.
          ...(cut ? { mode: 'tv' as const } : null) });
        const image = scene3d.render({ cars: preLayer ? preLayer.placeCars(frame.cars) : frame.cars, safetyCar: scar, raceTimeSec: frame.raceTimeSec, view: shot.view, sun: sun3, shadowRadius: shot.shadowRadius, lift: (cut ? null : wall?.rescue)?.lift ?? frameLift.next(canvas, dtRaw, reducedMotion), tvShot: Boolean(cut), fireworksSec, flag: raceStore.getState().slow?.flag ?? null, playerTeamId, followedCarId: selectedCarId,
          // [VS2] Nubosidad para el cielo y agua para el asfalto mojado y la estela de los coches.
          cloudCover: frame.cloudCover, wet: frame.layers ? { rainMmH: frame.layers.rain, waterMm: frame.layers.water, depthAt: frame.depthAt } : null,
          // [NB1] El viento del clima mueve las nubes; la semilla da el cielo de esta carrera.
          wind: frame.weather ? { speedKmh: frame.weather.windSpeedKmh, direction: frame.weather.windDirection } : null, cloudSeed: cloudSeedRef.current,
          // [PF2.7] Con las cámaras pegadas al coche, él y los cercanos van con el modelo completo.
          wallLamps: cut ? wallRef.current?.lamps : null, wrecks: wall?.wrecks,
          focusCarId: cut ? wall!.carId : director.shown === 'persecucion' || director.shown === 'a-bordo' ? followRef.current : null }, w, h, Math.min(dpr, pixelRatioMax));
        ctx.drawImage(image, 0, 0, w, h);
        wallRef.current?.after();
        const eye = shot.view.position;
        // [MJ6, 19/11/2026] Las etiquetas de los demás; el seleccionado lleva el marcador (encima de todo, más abajo).
        if (clean) drawLabels3D(ctx, frame.cars.filter(car => car.id !== selectedCarId), null, director.mode === 'vista', car => {
          const z = scene3d.carHeight(car) + 1.8;
          const p = scene3d.project(car.worldX, car.worldY, z, w, h);
          return { ...p, distance: Math.hypot(car.worldX - eye.x, car.worldY - eye.y, z - eye.z) / director.labelReach };
        }, w, h, cut ? null : director.tvCarId);
        const rendered = performance.now();
        WeatherRenderer.renderClouds(ctx, camera, skyCover(frame.cloudCover, frame.rain));
        if (frame.layers) WeatherRenderer.renderDrops(ctx, track, camera, frame.rain, frame.raceTimeSec);
        // [MJ6, 19/11/2026] El marcador del seleccionado (en 3D, sobre el coche o sobre su punto de lejos).
        const marked = selectedCarId === null || !clean ? null : frame.cars.find(car => car.id === selectedCarId);
        if (marked) {
          const p = scene3d.project(marked.worldX, marked.worldY, scene3d.carHeight(marked) + 1.6, w, h);
          if (p.visible && p.x > -40 && p.x < w + 40 && p.y > 0 && p.y < h + 40) drawSelectionMarker(ctx, p.x, p.y, markerLabel(marked), performance.now() / 1000, reducedMotion);
        }
        if (camera.followingCarId !== null && clean) {
          const followed = camera.followingCarId;
          const ownCar = Object.values(raceStore.getState().teams).flatMap(team => team.cars).find(car => car.id === followed);
          renderLeftMinimap(ctx, { activeTrack: track, cars: frame.cars }, camera, (ownCar?.rejoin as RejoinEstimate | null | undefined) ?? null, frame.layers);
        }
        ctx.restore();
        const frameEnd = performance.now();
        frameCost.simScale = 1; frameCost.gpu = true;
        // [PF1] En la vista 3D, pista, escenario y coches van juntos en la fase '3d'.
        recordStage('simulacion', simulated - frameStart); recordStage('pista', 0); recordStage('clima', 0);
        recordStage('coches', 0); recordStage('3d', rendered - simulated); recordStage('resto', frameEnd - rendered); recordStage('total', frameEnd - frameStart);
        frameCost.frames++;
        markLoad('firstFrame');
        return;
      }

      // [G8] Pista fija desde la GPU; si el contexto WebGL se pierde, se vuelve al Canvas.
      let gpu = false;
      const trackLayer = trackLayerRef.current;
      // Con el contexto WebGL retirado por el navegador se pinta con el Canvas hasta que vuelva.
      const layerLost = trackLayer !== null && !trackLayer.available;
      if (layerLost !== layerLostRef.current) { layerLostRef.current = layerLost; setCanvasFallback(layerLost); }
      if (trackLayer && !layerLost) {
        try {
          const view = trackLayer.render(track, circuitId, camera, dpr, (frame.weather?.waterPercentage || 0) > 10);
          ctx.drawImage(view, 0, 0, camera.screenWidth, camera.screenHeight);
          gpu = true;
        } catch {
          trackLayerRef.current = null;
          setCanvasFallback(true);
        }
      }
      TrackRenderer.renderTrack(ctx, track, camera, dpr, frame.weather as TrackWeatherState, circuitId, gpu);
      // [R04] Puntos de detección y tramos de activación del DRS.
      TrackRenderer.renderDrsMarkers(ctx, track, camera);
      // Sol de la carrera (21/10/2026): dirección y largo de las sombras según la hora y las nubes.
      const sun = sunAt({ circuitId, raceTimeSec: frame.raceTimeSec, cloudCover: frame.cloudCover });
      TrackRenderer.renderBarrierShadows(ctx, track, camera, circuitId, sun);
      const trackDone = performance.now();

      // [R44] Pista mojada por tramo, radar de lluvia y spray (antes de los coches y sus etiquetas).
      const weatherView = frame.layers;
      WeatherRenderer.render(ctx, track, camera, weatherView, frame.raceTimeSec);
      // [T3.4] Spray con partículas: se emite con el tiempo de carrera y se pinta antes que los coches.
      spray.current.update(frame.cars, frame.depthAt, frame.raceTimeSec);
      if (!gpu) spray.current.render(ctx, camera, frame.raceTimeSec);
      const weatherDone = performance.now();

      if (frame.safetyCar?.isDeployed && !safetyCarImageRequested) {
        safetyCarImageRequested = true;
        import('../renderer/carSprites3d')
          .then(sprites => sprites.buildSafetyCarSprite(import.meta.env.BASE_URL))
          .catch(() => { /* sin imagen: dibujo anterior del Safety Car */ });
      }

      const circuitSpec = OFFICIAL_CIRCUITS[circuitId];
      const trackWidthCarsCapacity = circuitSpec?.trackWidthCars ?? 3;
      const carEffects = { depthAt: frame.depthAt, timeSec: frame.raceTimeSec, sun };
      // Puente (21/10/2026): primero los coches de abajo (y todos los demás), luego el tablero, luego los de arriba.
      const overpass = overpassFor(circuitId);
      const layers = bridgePaintOrder(frame.cars, overpass);
      const safetyCarOver = overpass !== null && frame.safetyCar != null
        && bridgeSide(overpass, ((frame.safetyCar.progress % 1) + 1) % 1, Boolean(frame.safetyCar.isInPitLane)) === 'over';
      // [G9] Spray, coches y Safety Car desde la GPU, compuestos sobre la pista y el agua; el Canvas pone encima humo,
      // etiquetas y rótulos, y pinta entero cualquier coche que todavía no tenga su imagen.
      const paintCars = (cars: CarState[], withSafetyCar: boolean, withSpray: boolean) => {
        let onGpu: { cars: ReadonlySet<number>; safetyCar: boolean } | undefined;
        if (gpu && trackLayerRef.current && (cars.length > 0 || withSafetyCar || withSpray)) {
          try {
            const draws = buildCarDraws(cars, camera, selectedCarId, track, trackWidthCarsCapacity, carEffects);
            const safetyCarDraw = withSafetyCar ? buildSafetyCarDraw(frame.safetyCar, track, camera, performance.now()) : null;
            const view = trackLayerRef.current.renderCars(camera, dpr, draws, safetyCarDraw, withSpray ? spray.current : null, frame.raceTimeSec, sun);
            ctx.drawImage(view, 0, 0, camera.screenWidth, camera.screenHeight);
            onGpu = { cars: new Set(draws.map(draw => draw.id)), safetyCar: safetyCarDraw !== null };
          } catch {
            trackLayerRef.current = null;
            setCanvasFallback(true);
          }
        }
        return onGpu;
      };
      if (!overpass) {
        CarRenderer.renderCars(ctx, frame.cars, camera, selectedCarId, track, trackWidthCarsCapacity, frame.safetyCar, carEffects, paintCars(frame.cars, true, true));
      } else {
        const below = paintCars(layers.below, !safetyCarOver, true);
        CarRenderer.renderCars(ctx, layers.below, camera, selectedCarId, track, trackWidthCarsCapacity, safetyCarOver ? null : frame.safetyCar, carEffects, below, { labelCars: [] });
        renderBridge(ctx, track, camera, overpass, sun, (frame.weather?.waterPercentage || 0) > 10);
        const above = paintCars(layers.above, safetyCarOver, false);
        // Las etiquetas de todos, encima del puente.
        CarRenderer.renderCars(ctx, layers.above, camera, selectedCarId, track, trackWidthCarsCapacity, safetyCarOver ? frame.safetyCar : null, carEffects, above, { labelCars: frame.cars });
      }
      const carsDone = performance.now();

      // [R53] Gotas en pantalla según la lluvia de la zona visible (por encima de pista y coches).
      // [G9] El cielo se cubre también donde llueve: con lluvia en el radar no puede verse despejado.
      WeatherRenderer.renderClouds(ctx, camera, skyCover(frame.cloudCover, frame.rain));
      if (weatherView) WeatherRenderer.renderDrops(ctx, track, camera, frame.rain, frame.raceTimeSec);
      // [MJ6, 19/11/2026] El marcador del seleccionado (en 2D), por encima de coches y etiquetas.
      const marked2d = selectedCarId === null ? null : frame.cars.find(car => car.id === selectedCarId);
      if (marked2d) {
        const p = camera.worldToScreen(marked2d.worldX, marked2d.worldY);
        drawSelectionMarker(ctx, p.x, p.y - Math.max(10, 14 * camera.zoom), markerLabel(marked2d), performance.now() / 1000, reducedMotion);
      }

      // ── MINIMAPA A LA IZQUIERDA DEL TODO (visible al seguir un coche) ──
      if (camera.followingCarId !== null) {
        // [N3] Reincorporación estimada: solo de los coches propios (la trae la vista del equipo).
        const followed = camera.followingCarId;
        const ownCar = Object.values(raceStore.getState().teams).flatMap(team => team.cars).find(car => car.id === followed);
        renderLeftMinimap(ctx, { activeTrack: track, cars: frame.cars }, camera, (ownCar?.rejoin as RejoinEstimate | null | undefined) ?? null, weatherView);
      }

      ctx.restore();
      // [G8][G9] Coste de cada fase del fotograma.
      const frameEnd = performance.now();
      frameCost.simScale = 1;
      frameCost.gpu = gpu;
      recordStage('simulacion', simulated - frameStart); recordStage('pista', trackDone - simulated); recordStage('clima', weatherDone - trackDone);
      recordStage('coches', carsDone - weatherDone); recordStage('3d', 0); recordStage('resto', frameEnd - carsDone); recordStage('total', frameEnd - frameStart);
      frameCost.frames++;
      markLoad('firstFrame');
    };

    repaint = () => { try { paintFrame(performance.now(), false); } catch { ctx.restore(); } };
    animationFrameId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(animationFrameId);
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
    };
  }, [track, roster, camera, circuitId, selectedCarId, director, playerTeamId]);

  // ── MANEJADORES DE RATÓN: ROTACIÓN 360°, PAN Y ZOOM ──
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    isDraggingRef.current = true;
    dragButtonRef.current = e.button;
    dragStartPosRef.current = { x: e.clientX, y: e.clientY };
    totalDragDistanceRef.current = 0;
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDraggingRef.current) return;

    const dx = e.clientX - dragStartPosRef.current.x;
    const dy = e.clientY - dragStartPosRef.current.y;
    totalDragDistanceRef.current += Math.hypot(dx, dy);
    dragStartPosRef.current = { x: e.clientX, y: e.clientY };

    if (scene3dRef.current) {
      // 3D: arrastrar pasa al modo libre; izquierdo gira alrededor, derecho desplaza.
      if (director.mode !== 'libre') director.toFree();
      const o = director.orbit;
      if (dragButtonRef.current === 0) {
        o.azimuth -= dx * 0.008;
        o.elevation = Math.max(0.12, Math.min(1.5, o.elevation + dy * 0.006));
      } else {
        const fx = -Math.cos(o.azimuth), fy = -Math.sin(o.azimuth), k = o.distance * 0.0016;
        o.x += (fy * dx + fx * dy) * k;
        o.y += (-fx * dx + fy * dy) * k;
      }
      return;
    }
    if (dragButtonRef.current === 0) {
      // Click izquierdo: Rotar 360° la pista
      camera.rotateBy(dx * 0.008);
      setCurrentRotationDeg(Math.round(((camera.targetRotation * 180) / Math.PI) % 360));
    } else if (dragButtonRef.current === 1 || dragButtonRef.current === 2) {
      // Click central o derecho: Desplazar la pista (Pan)
      camera.panBy(dx, dy);
    }
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;

    // Si fue un click rápido casi sin arrastrar (< 6px), seleccionar monoplaza
    if (totalDragDistanceRef.current < 6 && e.button === 0) selectAt(e.clientX, e.clientY);
  };

  // [MJ7, 19/11/2026] Seleccionar el coche bajo un punto de la pantalla (clic o toque); fuera de los coches quita la selección.
  const selectAt = (clientX: number, clientY: number) => {
    {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const rect = canvas.getBoundingClientRect();
      const clickX = clientX - rect.left;
      const clickY = clientY - rect.top;

      const scene3d = scene3dRef.current;
      let clickedCarId: number | null;
      if (scene3d) {
        // 3D: el coche más cercano al clic en pantalla (a menos de 28 px).
        let best: number | null = null, bestD = 28;
        for (const car of paintedRef.current) {
          const p = scene3d.project(car.worldX, car.worldY, scene3d.carHeight(car) + 0.6, rect.width, rect.height);
          const d = Math.hypot(p.x - clickX, p.y - clickY);
          if (p.visible && d < bestD) { bestD = d; best = car.id; }
        }
        clickedCarId = best;
      } else {
        clickedCarId = CarRenderer.pickCarAtScreen(paintedRef.current, camera, clickX, clickY);
      }

      // [MJ6, 19/11/2026] Tocar un coche lo selecciona (sin mover la cámara); tocar fuera quita la selección.
      if (clickedCarId !== null) onSelectCar(clickedCarId);
      else if (selectedCarId !== null) onSelectCar(null);
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 0.87;
    const scene3d = scene3dRef.current, canvas = canvasRef.current;
    if (scene3d) {
      // [LU3, 09/12/2026] La rueda acerca o aleja la cámara puesta, hacia el punto bajo el ratón, sin pasar a la libre.
      const rect = canvas?.getBoundingClientRect();
      director.touchZoom(factor, rect ? scene3d.groundAt(e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height) : null);
      return;
    }
    camera.zoomBy(factor);
  };

  const handleDoubleClick = () => {
    if (scene3dRef.current) { setMode3d('vista'); director.resetTouch(); }
    camera.resetToFullTrack(track);
    setCurrentRotationDeg(0);
    onSelectCar(null);
  };

  // [MJ7, 19/11/2026] Gestos en el móvil: un dedo mueve la pista, dos dedos acercan y alejan (centrado entre ellos) y la mueven, un
  // toque corto selecciona y un doble toque vuelve a la pista entera.
  const touchRef = useRef<{ mode: 'none' | 'pan' | 'pinch'; last: Pt; dist: number; start: Pt; startT: number; moved: number }>(
    { mode: 'none', last: { x: 0, y: 0 }, dist: 0, start: { x: 0, y: 0 }, startT: 0, moved: 0 });
  const lastTapRef = useRef<{ t: number; x: number; y: number } | null>(null);
  const pointOf = (t: React.Touch): Pt => ({ x: t.clientX, y: t.clientY });

  const panView = (from: Pt, to: Pt) => {
    const scene3d = scene3dRef.current, canvas = canvasRef.current;
    if (scene3d && canvas) {
      // 3D: la cámara puesta se mueve lo que se ha movido el punto del suelo bajo el dedo (sin pasar a la libre).
      const rect = canvas.getBoundingClientRect();
      const a = scene3d.groundAt(from.x - rect.left, from.y - rect.top, rect.width, rect.height);
      const b = scene3d.groundAt(to.x - rect.left, to.y - rect.top, rect.width, rect.height);
      if (a && b) director.touchPan(b.x - a.x, b.y - a.y);
      return;
    }
    camera.panBy(to.x - from.x, to.y - from.y);
  };

  const pinchView = (factor: number, mid: Pt) => {
    const canvas = canvasRef.current;
    if (!canvas || factor === 1) return;
    const rect = canvas.getBoundingClientRect();
    const sx = mid.x - rect.left, sy = mid.y - rect.top;
    const scene3d = scene3dRef.current;
    if (scene3d) {
      // La cámara puesta se acerca o se aleja (hacia el punto bajo los dedos), sin pasar a la libre.
      director.touchZoom(factor, scene3d.groundAt(sx, sy, rect.width, rect.height));
      return;
    }
    camera.zoomAt(factor, sx, sy);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const s = touchRef.current;
    if (e.touches.length >= 2) {
      const a = pointOf(e.touches[0]), b = pointOf(e.touches[1]);
      s.mode = 'pinch'; s.dist = touchDistance(a, b); s.last = touchMid(a, b); s.moved = Infinity;
    } else if (e.touches.length === 1) {
      const p = pointOf(e.touches[0]);
      s.mode = 'pan'; s.last = p; s.start = p; s.startT = performance.now(); s.moved = 0;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    const s = touchRef.current;
    if (s.mode === 'pinch' && e.touches.length >= 2) {
      const a = pointOf(e.touches[0]), b = pointOf(e.touches[1]);
      const dist = touchDistance(a, b), mid = touchMid(a, b);
      pinchView(pinchFactor(s.dist, dist), mid);
      // Mover los dos dedos juntos también desplaza (salvo siguiendo a un coche en 2D, que se queda en el centro).
      if (scene3dRef.current || camera.followingCarId === null) panView(s.last, mid);
      s.dist = dist; s.last = mid;
    } else if (s.mode === 'pan' && e.touches.length === 1) {
      const p = pointOf(e.touches[0]);
      s.moved = Math.max(s.moved, Math.hypot(p.x - s.start.x, p.y - s.start.y));
      if (s.moved >= TAP_MAX_PX) panView(s.last, p);
      s.last = p;
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLCanvasElement>) => {
    // Sin los clics de ratón que el navegador simula tras un toque: el toque ya se trata aquí.
    e.preventDefault();
    const s = touchRef.current;
    if (e.touches.length === 1 && s.mode === 'pinch') {
      // Al levantar un dedo del pellizco, el otro sigue moviendo la pista.
      const p = pointOf(e.touches[0]);
      s.mode = 'pan'; s.last = p; s.start = p; s.startT = performance.now(); s.moved = TAP_MAX_PX;
      return;
    }
    if (e.touches.length > 0) return;
    const wasTap = s.mode === 'pan' && isTap(s.moved, performance.now() - s.startT);
    s.mode = 'none';
    if (!wasTap) return;
    const tap = { t: performance.now(), x: s.start.x, y: s.start.y };
    if (isDoubleTap(lastTapRef.current, tap)) { lastTapRef.current = null; handleDoubleClick(); return; }
    lastTapRef.current = tap;
    selectAt(tap.x, tap.y);
  };

  return (
    <div className={styles.canvasWrapper}>
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onWheel={handleWheel}
        onDoubleClick={handleDoubleClick}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={() => { touchRef.current.mode = 'none'; }}
        onContextMenu={(e) => e.preventDefault()}
      />

      {partyShow && <Suspense fallback={null}><WallPartyScreen show={partyShow} onSkip={() => wallRef.current?.skip()} /></Suspense>}
      {replay && <Suspense fallback={null}><ReplayScreen key={replay.id} show={replay} onClose={() => wallRef.current?.closeReplay()} onAgain={() => wallRef.current?.againReplay()} /></Suspense>}
      {fights && <Suspense fallback={null}><FightScreens show={fights} onPick={onSelectCar} /></Suspense>}

      {loading3d && <LoadingScreen phase={loading3d.items[0].done ? 'Cargando coches y escenario' : 'Preparando el circuito'} items={loading3d.items} slow={loading3d.slow} leaving={loading3d.leaving} />}

      {cloudNotice && (
        <div className={styles.cloudNotice} role="status" data-cloud-notice>
          <Info size={16} aria-hidden="true" />Las nubes han bajado a «sencillas» para que la carrera siga fluida. Puedes cambiarlo en Ajustes.
        </div>
      )}

      {worldMissing && (
        <div className={`${styles.cloudNotice} ${styles.worldNotice}`} role="status" data-world-notice>
          <Info size={16} aria-hidden="true" />El decorado de este circuito no ha llegado. La carrera sigue sin él; vuelve a entrar para intentarlo de nuevo.
        </div>
      )}

      {weatherTest && (
        <button type="button" onClick={nextWeatherTest} title="Cambia el tiempo de esta carrera libre para probar la lluvia y el spray"
          className={styles.weatherTest} data-weather-test data-default={weatherTestIndex < 0 ? 'true' : undefined}>
          <CloudSun size={18} aria-hidden="true" />
          <span className={styles.weatherTestText}><span className={styles.weatherTestLead}>Probar tiempo: </span>{weatherTestIndex < 0 ? 'el de la carrera' : WEATHER_TESTS[weatherTestIndex].label}</span>
        </button>
      )}

      {canvasFallback && (
        <div role="status" style={{ position: 'absolute', left: 12, bottom: 12, maxWidth: 420, padding: '6px 10px', borderRadius: 6,
          background: 'rgba(20, 24, 31, 0.9)', border: '1px solid rgba(234, 179, 8, 0.6)', color: '#eab308', font: "600 13px 'Barlow Condensed', sans-serif", pointerEvents: 'none' }}>
          Pista en modo de respaldo (Canvas). Para verla con toda su calidad, activa la aceleración por hardware (WebGL) del navegador.
        </div>
      )}

      {/* En 3D los modos de cámara se cambian con el botón de la barra de arriba. */}
      {!view3d && (
        /* ── BRÚJULA & INDICADOR DE ROTACIÓN 360° ── */
        <div className={styles.orbitBadge} onClick={handleDoubleClick} title="Haz doble click para resetear vista">
          <Compass size={13} style={{ transform: `rotate(${-currentRotationDeg}deg)`, transition: 'transform 0.1s' }} />
          <span>{currentRotationDeg}° {currentRotationDeg !== 0 ? '(Click para reset)' : 'NORTE'}</span>
        </div>
      )}

      {/* [MJ6, 19/11/2026] El piloto seleccionado, y quitar la selección (la cámara ya va con él, DC3). */}
      {selectedEntry && !partyShow && !replay?.own && (
        <div className={styles.selection} data-selection>
          <span className={styles.selectionName} style={{ borderLeftColor: selectedEntry.team.color }}>{selectedEntry.driver.code}</span>
          <button type="button" className={styles.selectionClose} aria-label="Quitar la selección" onClick={() => onSelectCar(null)}>×</button>
        </div>
      )}

      {/* ── HINT DE CONTROLES DE CÁMARA & PISTA ── (no en la previa: la cámara es la de la tele) */}
      {!preRace && !partyShow && !replay && <div className={styles.cameraHint}>
        <strong>Arrastrar:</strong> girar · <strong>Botón derecho:</strong> mover · <strong>Rueda:</strong> zoom · <strong>Doble clic:</strong> {view3d ? 'vista general' : 'restablecer'}
      </div>}
    </div>
  );
};
