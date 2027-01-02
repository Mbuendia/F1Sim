/**
 * Pintor 3D de la carrera (22/10/2026): pista, interior, agua, muros, puente de Suzuka, escenario de cada circuito y
 * los monoplazas con su librea, con la luz y las sombras del sol de la carrera. Se carga bajo demanda (three.js).
 * El mundo del juego (x, y en metros; y hacia abajo = sur; z hacia arriba) va a three como (x, z, y).
 */
import * as THREE from 'three';
import { syncCompound } from './compoundMount';
import { pitStopPose, pitStopTimeline, type PitPose, type PitTimeline } from './pitStopAnimation';
import { CREW_MODEL, CREW_RETURN_SEC, PIT_CREW_ROLES, crewPhase, crewPose, dressCrew, type CrewPhase, type CrewRole } from './pitCrew3d';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { TrackDefinition } from '../data/barcelonaTrack';
import type { CarState, SafetyCarState } from '../types/f1';
import type { Sun } from '../renderer/lighting';
import { getTrackLayers, ASPHALT_DRY, type TrackShape } from '../renderer/trackLayers';
import { getScenario } from '../data/scenarioRegistry';
import { buildScenarioGeometry } from '../utils/scenarioGeometry';
import { getPitLaneGeometry } from '../utils/pitLaneGeometry';
import { overpassFor, bridgeSide } from '../renderer/overpass';
import { bridgeRoadHeight, DECK_HALF_M, DECK_HEIGHT_M, RAMP_M, SIDE_M } from '../renderer/BridgeRenderer';
import { CAR_MODEL, SAFETY_CAR_MODEL, activeCarYear, modelUrl, playerCarUpgrades } from '../renderer/carModel3d';
import type { LiveryStore } from '../renderer/liveryPaint';
import { disposeModel, dressCar, dressSafetyCar, loadCarModel, loadModel, loadUpgradeParts, mountUpgrades } from '../renderer/modelScene';
import { carLivery } from '../data/liveries';
import { compoundStyle } from '../utils/compounds';
import { calculateCarWorldPosition, isCarVisible } from '../utils/carPosition';
import { KIT_CIRCUIT, runoffZones3d, sceneryFor, type PitBuilding, type SceneBarrier, type SceneItem } from './scenery';
import { portalItems } from './osmCrossings';
import { drawnScenery, kitGroups, kitPlacementFor, prepareKit, realBuildingsClearOfKit, type KitPlacement } from './kitPlacement';
import { buildRealBuildings } from './realBuildings';
import { CIRCUIT_KIT } from './circuitKit';
import { buildKit, KIT_STRIP_COLORS } from './kitMeshes';
import { RUNOFF_LOOK, runoffColor } from './runoff';
import { KERB_WIDTH } from '../utils/scenarioGeometry';
import { SPONSOR_COLORS, type Sponsor } from './sponsors';
import { yasHotelColor } from './effects';
import { nearestFloodlights, nightLook, sunLightVector } from './sunLight';
import { NightLights } from './nightLights';
import { LAMP_COLOR, NIGHT_LAMP_STYLE, lampLights, type LampLight, type LampStyle, lampFacing } from './lampSpecs';
import { litByLamps } from './lampGround';
import { CloudLayer, cloudShaded } from './cloudLayer';
import { CLOUD_QUALITY, cloudOffset, dryCloudCover, rainCloudFactor, sunDimming, windVector } from './clouds';
import type { CloudLevel } from '../settings/clouds';
import { SphereScreen, type SphereScene } from './sphereScreen';
import { SPARKS as SPARK_TRAIL, SPRAY, crowdSeats, skyLook, sparking, stadiumSeats, standsOf, trailPoints, wetFilm, type Stand } from './ambience';
import { createCrowd, createSky, createTrail, createWetFilm, finishTrail, setPointLook, updateSky, writeTrail } from './ambienceMeshes';
import { sprayLevel } from '../renderer/WeatherRenderer';
import { TEAMS } from '../data/teams';
import { tvCamerasFor, tvSight, type CameraView } from './cameras';
import { perfStats } from '../dev/perfStats';
import { planCars, shadowSource, type CarLevel } from './carDots';
import { itemTransform, planInstances } from './instancing';
import { QUALITY_PROFILES, bloomEnabled, browserDevice, finishEnabled, type QualityLevel, type QualityProfile } from '../settings/quality';
import { canopyPanels, canopyTint, panelColor } from './yasCanopy';
import { Finish } from './finish';
import { undevelop } from './develop';
import { SOFT_RADIUS } from './softShadows';
import { groundLook } from './groundLook';
import { boxSpot, garageSide } from './boxPull';
import { solidNormals } from './normals';
import { terrainSteps } from './terrainMesh';
import { carHeightAt, itemBaseHeight, reliefFor, WALL_SLOPE } from './relief';
import { pitTunnelFor, type PitTunnel } from './pitTunnel';
import { roadTunnelFor, type RoadTunnel } from './roadTunnel';
import { prepareLook, type Look } from './qualityChange';
import { Veil } from './veil';
import { standSurfaceSteps } from './standSurface';
import { breath, finish, slowly } from '../utils/breath';
import { sponsorTexture } from './sponsorArt';
import { buildWorldSlowly, type BuiltWorld } from './world/build';
import { circuitCharacter } from './world/character';
import { dropWorldCopies, hasWorld, loadWorld } from './world/data';
import { TV_POST_M, TV_SHELTER_M, clearOfTv, crossesTv, inFrontOfTv, keptItems, keptKit } from './world/replaced';
import { apron, pitFloor } from './world/pitFloor';
import { liftCamera } from './freeFrame';
import { SURFACE_SIDE } from './world/surfaceBake';
import { Surfaces } from './world/surfaceMaps';
import { worldUniforms } from './world/uniforms';
import { WorldLook } from './world/worldLook';

const W = (x: number, y: number, z = 0) => new THREE.Vector3(x, z, y);
/** [LU5] De noche, la luz de las farolas se suma al color de lo que hay en el circuito (suelo, muros, kit, escenario y
 *  coches), continua por toda la pista; no a las pantallas ni a las propias farolas, que dan luz. */
function lampLit<T extends THREE.Object3D>(root: T): T {
  root.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.noLampLight) return;
    // [NB1] Y la sombra de las nubes en la luz del sol (encadenada a la de las farolas; apagada no cuesta).
    for (const mat of ([] as THREE.Material[]).concat(mesh.material)) if (mat.name !== 'led' && mat.name !== 'lamp' && !mat.userData.noLampLight && litByLamps(mat)) cloudShaded(mat);
  });
  return root;
}
/** [LU5] Luz de verdad de cada estilo de farola (y la de las torres del escenario, como antes). La luz que llena la pista
 *  es la del suelo (lampGround.ts), con su fondo y sus charcos; estas, en las farolas más cercanas a la cámara, marcan
 *  cada charco con su borde de foco y dan los brillos en los coches, que pasan de un charco a otro (revisión del usuario:
 *  «dale un toque más de focos»). */
const LAMP_LIGHT: Record<LampStyle | 'escenario', { color: string; intensity: number; distance: number; angle: number; penumbra: number }> = {
  urbana: { color: LAMP_COLOR.urbana, intensity: 140, distance: 55, angle: 0.75, penumbra: 0.4 },
  torre: { color: LAMP_COLOR.torre, intensity: 950, distance: 120, angle: 0.65, penumbra: 0.35 },
  escenario: { color: '#fff6e0', intensity: 450, distance: 140, angle: 1.2, penumbra: 0.5 },
};
/** [UX16] Puntos a la vez como mucho (uno por coche). */
const MAX_DOTS = 40;
/** Exposición de los circuitos que aún no tienen su propia ficha de luz. */
const PLAIN_EXPOSURE = 1.1;
const RING_CODE = { ninguno: 0, blanco: 1, seguido: 2 } as const;

/**
 * [UX16] Puntos de los coches lejanos: un único objeto para todos, de tamaño fijo en píxeles, redondos, del color del
 * equipo y con borde blanco (los del jugador) o amarillo (el seguido); siempre por encima de la pista.
 */
function createCarDots(): THREE.Points {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(MAX_DOTS * 3), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(MAX_DOTS * 3), 3));
  g.setAttribute('size', new THREE.Float32BufferAttribute(new Float32Array(MAX_DOTS), 1));
  g.setAttribute('ring', new THREE.Float32BufferAttribute(new Float32Array(MAX_DOTS), 1));
  g.setDrawRange(0, 0);
  const m = new THREE.ShaderMaterial({
    vertexShader: `attribute float size; attribute float ring; attribute vec3 color; varying vec3 vColor; varying float vRing;
      void main() { vColor = color; vRing = ring; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = size; }`,
    fragmentShader: `varying vec3 vColor; varying float vRing;
      void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float r = length(p); if (r > 1.0) discard;
        vec3 c = vColor; if (vRing > 0.5 && r > 0.6) c = vRing > 1.5 ? vec3(1.0, 0.82, 0.1) : vec3(1.0);
        else if (r > 0.82) c *= 0.55; gl_FragColor = vec4(c, 1.0); }`,
    depthTest: false, depthWrite: false, transparent: false,
  });
  const points = new THREE.Points(g, m);
  points.frustumCulled = false;
  points.renderOrder = 10;
  return points;
}

export interface WallLamp { x: number; y: number; z: number; aim: { x: number; y: number; z: number }; intensity: number }

export interface Frame3D {
  cars: CarState[];
  safetyCar: SafetyCarState | null;
  view: CameraView;
  sun: Sun;
  /** Radio (m) que deben cubrir las sombras alrededor de lo que mira la cámara. */
  shadowRadius: number;
  /** [AV5] Focos del muro durante la celebración: de noche ocupan el sitio de las farolas más lejanas (no suman luces). */
  wallLamps?: readonly WallLamp[] | null;
  /** [AV6] La cámara está en la celebración del muro o en los fuegos: los coches lejanos no se marcan con puntos. */
  tvShot?: boolean;
  /** [AV8] Los coches que han chocado o se han salido: cómo queda cada uno, encima de lo de siempre. */
  wrecks?: ReadonlyMap<number, (holder: THREE.Object3D, full: THREE.Object3D | null, lod: THREE.Object3D | null) => void> | null;
  /** Segundos desde que cruza el ganador (null: la carrera sigue); para su nombre en la esfera de Las Vegas. */
  fireworksSec?: number | null;
  /** [LU7] Bandera de la carrera ('green', 'yellow', 'double-yellow', 'vsc', 'sc' o 'red'), para la esfera de Las Vegas. */
  flag?: string | null;
  /** [UX16] Equipo del jugador y coche seguido, para resaltar sus puntos de lejos. */
  playerTeamId?: string | null;
  followedCarId?: number | null;
  /** [PF2.7] Coche en foco (persecución o a bordo): él y los cercanos, con el modelo completo. */
  focusCarId?: number | null;
  /** [CA5] Tiempo de carrera del fotograma, para animar las paradas en boxes. */
  raceTimeSec?: number;
  /** [VS2] Nubosidad (0 a 1), para el cielo. */
  cloudCover?: number;
  /** [VS2] Lluvia (mm/h) y agua en pista (mm) por tramo, y el agua que pisa un coche; null en seco. */
  wet?: { rainMmH: readonly number[]; waterMm: readonly number[]; depthAt: (trackT: number) => number } | null;
  /** [NB1] Viento de la carrera (km/h y de dónde sopla), que mueve las nubes, y semilla del cielo de la carrera. */
  wind?: { speedKmh: number; direction: string } | null;
  cloudSeed?: number;
  /** [TF1] Lo que sube el encuadre (parte del alto) mientras los paneles tapan la imagen por abajo. */
  lift?: number;
}

/** [VS2] Ropa del público: los colores de los equipos y unos cuantos neutros. */
const CROWD_COLORS = [...Object.values(TEAMS).map(team => team.color), '#f2f2f2', '#d8d8d8', '#2b2f36', '#c9302c', '#e8c547', '#3a6ea5'];
const SPRAY_COLOR = { r: 0.55, g: 0.6, b: 0.66 }, SPARK_COLOR = { r: 1, g: 0.62, b: 0.18 };

/** [CA5] Lo que sube el gato el coche (m) y lo que se separa del coche una rueda al sacarla (m). */
const PIT_LIFT_M = 0.07;
const PIT_WHEEL_OUT_M = 0.75;

/**
 * [CA5] Pone un coche 3D en la postura de su parada: cada rueda hacia fuera según lo que va de la parada y su banda con
 * el compuesto de la rueda que se ve. Sin parada, las ruedas vuelven a su sitio y la banda la vuelve a pintar syncCompound.
 */
function applyPitPose(root: THREE.Object3D, pose: PitPose | null): void {
  const data = root.userData as { pitWheels?: { node: THREE.Object3D | undefined; base: THREE.Vector3; bands: THREE.MeshLambertMaterial[] }[]; pitActive?: boolean; compound?: string };
  if (!pose && !data.pitActive) return;
  data.pitWheels ??= CAR_MODEL.wheels.map(name => {
    const node = root.getObjectByName(name);
    const bands: THREE.MeshLambertMaterial[] = [];
    node?.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) if (m.name === CAR_MODEL.materials.band) bands.push(m as THREE.MeshLambertMaterial);
    });
    return { node, base: node ? node.position.clone() : new THREE.Vector3(), bands };
  });
  data.pitWheels.forEach((w, k) => {
    if (!w.node) return;
    const p = pose?.wheels[k];
    w.node.position.copy(w.base);
    w.node.visible = !(p && p.off > 0.97);
    if (!p) return;
    w.node.position.z += (Math.sign(w.base.z) || 1) * p.off * PIT_WHEEL_OUT_M;
    for (const m of w.bands) m.color.set(compoundStyle(p.compound).color);
  });
  data.pitActive = Boolean(pose);
  if (!pose) data.compound = undefined;
}

/**
 * [TL4, 19/11/2026, el usuario: «que haya movimiento en las ruedas y que se vea que el coche está corriendo»] Hace rodar
 * las ruedas según lo que avanza el coche y orienta las delanteras según lo que gira (la curvatura de su trazada). Vale
 * para los cuatro coches y para la versión ligera: todos tienen las ruedas como piezas con el centro en el eje.
 */
export function rollWheels(root: THREE.Object3D, distanceM: number, headingDelta: number): void {
  const data = root.userData as { roll?: { node: THREE.Object3D; base: THREE.Quaternion; radius: number; front: boolean }[]; rollAngle?: number; steer?: number };
  data.roll ??= CAR_MODEL.wheels.flatMap(name => {
    const node = root.getObjectByName(name);
    if (!node) return [];
    return [{ node, base: node.quaternion.clone(), radius: Math.max(0.2, node.position.y), front: name.endsWith('FL') || name.endsWith('FR') }];
  });
  if (!data.roll.length) return;
  const radius = data.roll[0].radius;
  data.rollAngle = ((data.rollAngle ?? 0) - distanceM / radius) % (Math.PI * 2);
  // Curvatura de la trazada → ángulo de dirección (batalla de 3,6 m), suavizado y con tope de 20°.
  const target = distanceM > 0.05 ? Math.max(-0.35, Math.min(0.35, Math.atan(3.6 * headingDelta / distanceM))) : (data.steer ?? 0);
  data.steer = (data.steer ?? 0) + (target - (data.steer ?? 0)) * 0.3;
  const spin = new THREE.Quaternion(), steer = new THREE.Quaternion(), zAxis = new THREE.Vector3(0, 0, 1), yAxis = new THREE.Vector3(0, 1, 0);
  for (const w of data.roll) {
    spin.setFromAxisAngle(zAxis, data.rollAngle);
    steer.setFromAxisAngle(yAxis, w.front ? data.steer : 0);
    w.node.quaternion.copy(steer).multiply(spin).multiply(w.base);
  }
}

/**
 * [TL4, 19/11/2026] Cambio de morro en la parada (si la orden lo pide): el morro viejo sale hacia delante, desaparece y
 * entra el nuevo; al acabar vuelve a su sitio. Solo se ve: el tiempo de la parada no cambia.
 */
export function applyNosePose(root: THREE.Object3D, stop: { start: number; duration: number; nose?: boolean } | null, raceTimeSec: number): void {
  const data = root.userData as { nose?: { node: THREE.Object3D; base: THREE.Vector3 }[]; noseActive?: boolean };
  if (!stop?.nose && !data.noseActive) return;
  if (!data.nose) { data.nose = []; root.traverse(o => { if (o.userData.morro) data.nose!.push({ node: o, base: o.position.clone() }); }); }
  const f = stop?.nose ? Math.min(1, Math.max(0, (raceTimeSec - stop.start) / Math.max(0.1, stop.duration))) : 1;
  // 0-35 %: sale 1,2 m hacia delante; 35-55 %: fuera; 55-90 %: entra el nuevo; después, en su sitio.
  const out = f < 0.35 ? f / 0.35 : f < 0.55 ? 1 : f < 0.9 ? 1 - (f - 0.55) / 0.35 : 0;
  for (const n of data.nose) {
    n.node.position.copy(n.base);
    n.node.position.x += out * 1.2;
    n.node.visible = !(f >= 0.35 && f < 0.55);
  }
  data.noseActive = Boolean(stop?.nose) && f < 1;
}

/** [CA7] El equipo de mecánicos de un coche: su grupo en el box y cada mecánico con sus animaciones. */
interface CrewMember { role: CrewRole; root: THREE.Object3D; mixer: THREE.AnimationMixer; actions: Map<string, THREE.AnimationAction>; clip: string; wheel: THREE.Group; band: THREE.MeshLambertMaterial; /** [RV2] Dónde estaba al pasar de un coche a su compañero. */ again?: { x: number; z: number } }
interface CrewTeam { teamId: string; phase: CrewPhase; since: number; group: THREE.Group; members: CrewMember[]; garageSide: number; timeline: PitTimeline | null; from: string; to: string; /** [RV2] Desde cuándo tienen el paso libre (null, un coche lo tapa). */ gone: number | null }
/** [RV2] Un coche deja libre el paso a sus mecánicos cuando está a más de estos metros del cajón. */
const CREW_CLEAR_M = 6;

interface CarSlot { full: THREE.Object3D | null; lod: THREE.Object3D | null; proxy: THREE.Mesh; release: (() => void) | null; key: string; upgraded?: boolean }

export class RaceScene3D {
  readonly renderer: THREE.WebGLRenderer;
  /** [CA5] Tiempo de carrera del último fotograma. */
  private raceTimeSec = 0;
  /** [CA7] Mecánicos: el modelo (se carga la primera vez que hace falta) y el equipo de cada coche que entra, para o sale. */
  private crewModel: GLTF | null = null;
  private crewLoading = false;
  private crewDt = 0;
  private readonly crews = new Map<number, CrewTeam>();
  private crewWheel: { tyre: THREE.CylinderGeometry; band: THREE.TorusGeometry; rubber: THREE.MeshLambertMaterial } | null = null;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.3, 30000);
  private readonly sunLight = new THREE.DirectionalLight(0xffffff, 2.2);
  private readonly hemi = new THREE.HemisphereLight(0xcfe3ff, 0x40503a, 1.1);
  private readonly world = new THREE.Group();
  private readonly cars = new Map<number, CarSlot>();
  private carModel: GLTF | null = null;
  private lodModel: GLTF | null = null;
  /** [TL4] Piezas de las mejoras del coche del año (solo se cargan si el jugador tiene alguna montada). */
  private upgradeParts: THREE.Object3D | null = null;
  /** Materiales que se animan: luces del hotel de Abu Dabi y cabezales de las torres de luz. */
  private ledMaterials: THREE.MeshStandardMaterial[] = [];
  private lampMaterials: THREE.MeshStandardMaterial[] = [];
  /** [VS2] Ambiente: cielo, película de agua, estela, chispas y público (una llamada de dibujo cada uno). */
  private sky: THREE.Mesh | null = null;
  /** [NB1] Nubes volumétricas (null en «sencillas»: la cúpula de antes), su nivel y lo que las ha movido el viento. */
  private clouds: CloudLayer | null = null;
  private cloudLevel: CloudLevel = 'sencillas';
  private cloudDrift: { x: number; y: number } | null = null;
  private cloudDriftAt = 0;
  private wetFilmMesh: THREE.Mesh | null = null;
  private sprayFx: THREE.Points | null = null;
  private sparkFx: THREE.Points | null = null;
  private crowd: THREE.Points | null = null;
  /** [GP5] Los asientos del público (m, con su altura) y su color: la previa pone figuras donde pasa la cámara. */
  private crowdSeatList: { x: number; y: number; z: number; color: string }[] = [];
  private standList: Stand[] = [];
  /** [UX16] Puntos de los coches lejanos y el nivel de cada coche en el fotograma anterior (para el margen). */
  private dots: THREE.Points | null = null;
  private readonly carLevels = new Map<number, CarLevel>();
  /** Cabezas de las farolas del circuito (o de sus torres de luz) y las luces de verdad que se encienden en las ocho más
   *  cercanas (de noche). [LU5] Con las farolas nuevas, la luz sale de la cabeza de cada una. */
  private floodlights: LampLight[] = [];
  private lampStyle: LampStyle | null = null;
  /** [CK3] Grupos de dibujo del kit en el circuito cargado (para el contador de rendimiento). */
  kitDrawGroups = 0;
  private readonly lampLights: THREE.SpotLight[] = [];
  /** [CR5] Paneles de LED de la cubierta del hotel de Yas Marina y la luz que echan sobre la pista y los coches. */
  private canopy: THREE.InstancedMesh | null = null;
  private canopyLight: THREE.PointLight | null = null;
  private canopyAt = -1;
  private canopyCenter = { x: 0, y: 0 };
  /** [CR5] Resplandor de las luces de noche (solo en calidad alta): se crea la primera vez que hace falta. */
  /** [MC] El acabado de la imagen (calidad alta), y si se usa en este fotograma. */
  private finish: Finish | null = null;
  private finishOn = false;
  private canvasFor(level: QualityLevel): THREE.WebGLRenderTarget | null { return finishEnabled(level) ? (this.finish ??= new Finish(this.renderer)).target : null; }
  /** [MC] El mundo del circuito (su ciudad, sus boxes, sus sitios) y su luz, en los que ya lo tienen (world/). */
  private built: BuiltWorld | null = null;
  /** El mundo de este circuito no se ha podido montar (sus archivos no han llegado): la carrera sigue y lo avisa. */
  worldMissing = false;
  private look: WorldLook | null = null;
  private carBusy = false;
  private carsReady = new WeakMap<THREE.Object3D, string>();
  private carTurn = 0;
  private carIdle = 0;
  /** [LU5] Farolas de noche (urbana o torre de focos), en 4 llamadas de dibujo. */
  private nightLights: NightLights | null = null;
  /** [LU7] Pantalla de la esfera de Las Vegas (solo allí) y la malla que la lleva (su marco, para mirar al líder). */
  private sphereScreen: SphereScreen | null = null;
  private sphereMesh: THREE.Mesh | null = null;
  private sphereForced: SphereScene | null = null;
  private safetyModel: GLTF | null = null;
  private safetyRoot: THREE.Object3D | null = null;
  private track: TrackDefinition | null = null;
  private circuitId = '';
  private lap = 5000;
  private disposed = false;
  private loadingSafety = false;
  /** [LU1] El navegador ha quitado el contexto gráfico (en el móvil, para liberar memoria): no se pinta hasta que vuelva. */
  private contextLost = false;
  /** Se han soltado copias de lo que ya está en la tarjeta: si el navegador la quita, la escena se monta de nuevo entera. */
  private slim = false;
  /** Cómo montarla de nuevo; sin esto no se suelta nada. */
  onRebuild: (() => void) | null = null;
  private swept = { textures: 0, frames: 0 };
  /** [AV9] Las texturas del suelo y los boxes: se calculan una vez y sirven para todos los circuitos de esta escena. */
  private surfaces: Surfaces | null = null;
  private readonly liveries: LiveryStore = { textures: new Map(), half: false };

  private constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.sunLight.shadow.radius = SOFT_RADIUS;
    renderer.setClearColor(0x14181f, 1);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.4;
    this.scene.add(this.sunLight, this.sunLight.target, this.hemi, this.world);
    // [LU1] Sin preventDefault el navegador no devuelve nunca el contexto. Al volver, three.js vuelve a subir geometrías y
    // texturas; aquí se rehacen las sombras, los materiales y el posproceso. La carrera no depende del lienzo: sigue igual.
    const canvas = renderer.domElement;
    canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); this.contextLost = true; });
    canvas.addEventListener('webglcontextrestored', () => { if (this.disposed) return; if (this.slim && this.onRebuild) this.onRebuild(); else this.restoreContext(); });
  }

  /** [LU1] Rehace lo que vivía en la tarjeta gráfica y no se recupera solo: mapa de sombras, programas y posproceso. */
  private restoreContext(): void {
    this.contextLost = false;
    this.sunLight.shadow.map?.dispose();
    this.sunLight.shadow.map = null;
    this.finish?.dispose();
    this.finish = null;
    // [PF4] Si se estaba preparando otro nivel, entra ya: los programas se rehacen todos en cualquier caso.
    if (this.change) this.applyQuality(this.change.profile);
    this.change = null;
    // [NB1] El paso de las nubes se rehace con su nivel.
    if (this.clouds) { this.clouds.dispose(); this.clouds = new CloudLayer(this.renderer, this.cloudLevel); }
    this.scene.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) m.needsUpdate = true;
    });
  }

  /** [NB1] Nubes «altas», «bajas» o «sencillas» (la cúpula de antes). El vigilante de la carrera puede bajarlas. */
  setClouds(level: CloudLevel): void {
    this.cloudLevel = level;
    if (!CLOUD_QUALITY[level]) { this.clouds?.dispose(); this.clouds = null; return; }
    if (this.clouds) this.clouds.setLevel(level); else this.clouds = new CloudLayer(this.renderer, level);
  }

  /**
   * [NB1] Nubes del fotograma: las de buen tiempo (clima del circuito, hora y semilla), las de lluvia (las del frente del
   * clima) y lo que las mueve el viento, sumado fotograma a fotograma para que no salten si cambia. Devuelve la luz del
   * sol que dejan pasar en lo que mira la cámara.
   */
  private updateClouds(frame: Frame3D, night: boolean, sunDir: THREE.Vector3, width: number, height: number): number {
    const t = frame.raceTimeSec ?? 0;
    const wind = windVector(frame.wind?.speedKmh ?? 10, frame.wind?.direction ?? 'O');
    if (!this.cloudDrift) this.cloudDrift = cloudOffset(wind, t);
    else {
      const dt = Math.max(0, t - this.cloudDriftAt);
      this.cloudDrift.x += wind.x * dt; this.cloudDrift.y += wind.y * dt;
    }
    this.cloudDriftAt = t;
    const sky = this.sky?.material as THREE.ShaderMaterial | undefined;
    if (!sky) return 1;
    if (!this.clouds) { sky.uniforms.cloudOn.value = 0; return 1; }
    const seed = frame.cloudSeed ?? 0;
    const state = { cover: dryCloudCover(this.circuitId, t, seed), rain: rainCloudFactor(frame.cloudCover ?? 0), offset: this.cloudDrift, seed };
    return this.clouds.update({ state, clock: t, night, sunDir, sky, width, height, at: W(frame.view.target.x, frame.view.target.y, 0) });
  }

  /** [PF4] Nivel de calidad en uso: sombras y corte del coche completo. */
  private quality: QualityProfile = QUALITY_PROFILES.alto;
  get level(): QualityLevel { return (Object.entries(QUALITY_PROFILES).find(([, profile]) => profile === this.quality)?.[0] ?? 'alto') as QualityLevel; }

  /** [AV6] La luz de los fuegos sobre el circuito (la pone su capa): tiñe la del cielo, sin añadir ninguna luz. */
  fireGlow: { r: number; g: number; b: number; amount: number } | null = null;

  /** [PF4] El nivel pedido en plena carrera, mientras se prepara: hasta que entra, se pinta con el anterior. */
  private change: { profile: QualityProfile; lit?: string; steps?: Generator } | null = null;

  /** [PF4] Hay un nivel de calidad preparándose. */
  get settling(): boolean {
    return this.change !== null;
  }

  /**
   * [PF4] Cambia la calidad. Antes del primer fotograma, al momento; en plena carrera, cuando la tarjeta gráfica tiene listos
   * los programas del nivel nuevo (sin eso, la pantalla se paraba de 1 a 5 s). Si se pide otro a medias, manda el último.
   */
  setQuality(profile: QualityProfile): void {
    this.change = this.renderer.info.render.frame > 0 && profile !== this.quality ? { profile } : null;
    if (!this.change) this.applyQuality(profile);
  }

  /** Las luces que enciende render() en un nivel (PF4.6 comprueba que son las mismas), sus sombras y su lienzo. */
  private lookOf(profile: QualityProfile, night: boolean): Look {
    const level = (Object.entries(QUALITY_PROFILES).find(([, prof]) => prof === profile)?.[0] ?? 'alto') as QualityLevel;
    const sun = new THREE.DirectionalLight(), shadows = profile.shadowMapSize > 0;
    sun.castShadow = shadows && !(night && level !== 'alto');
    const lights = [sun, new THREE.HemisphereLight(), ...this.lampLights.map(() => new THREE.SpotLight()), ...(this.canopyLight && level === 'alto' ? [new THREE.PointLight()] : [])];
    return { lights, shadows, target: this.canvasFor(level) };
  }

  /** Lo cargado que aún no se enseña porque la tarjeta no tiene sus programas (veil.ts). */
  private veil: Veil | null = null;
  /** Desde ahora y hasta `unveil()`, el circuito se carga sin pintarse, y repartido para no parar la página. */
  veilWorld(): void { this.veil ??= new Veil(this.renderer, this.scene, this.camera); this.veil.cover(this.world, true); }
  /** Prepara lo cargado, un poco por fotograma, y lo enseña cuando la tarjeta lo tiene todo. */
  unveil(): Promise<void> { return this.ready(this.world); }
  /** Se cumple cuando la tarjeta tiene ya lo de algo añadido con calma (o a los 20 s). */
  ready(root: THREE.Object3D): Promise<void> { return this.veil?.release(root) ?? Promise.resolve(); }
  /** Un respiro entre dos pasos de la carga, si se carga sin parar la página. Falso si entretanto se ha cerrado o cambiado de circuito. */
  private async breathe(track: TrackDefinition): Promise<boolean> { if (this.veil?.covers(this.world)) await breath(); return !this.disposed && this.track === track; }

  /** [PF4] Un paso de la preparación del nivel pedido; al terminar, el nivel entra en este mismo fotograma. */
  private prepareQuality(night: boolean): void {
    const change = this.change;
    if (!change) return;
    // Si a medias anochece o se encienden más farolas, se empieza otra vez.
    const lit = `${night} ${this.lampLights.length}`;
    if (!change.steps || change.lit !== lit) {
      // Las luces que enciende render() en ese nivel (PF4.6 comprueba que son las mismas).
      change.lit = lit;
      change.steps = prepareLook(this.renderer, this.scene, this.camera, this.lookOf(change.profile, night));
    }
    if (!change.steps.next().done) return;
    this.applyQuality(change.profile);
    this.change = null;
  }

  /** [PF4] Tamaño y tipo del mapa de sombras (o sin sombras) y desde qué tamaño se pinta el coche completo. */
  private applyQuality(profile: QualityProfile): void {
    const before = this.quality;
    this.quality = profile;
    const shadows = profile.shadowMapSize > 0;
    if (before.shadowMapSize === profile.shadowMapSize && before.softShadows === profile.softShadows && this.renderer.shadowMap.enabled === shadows) return;
    this.renderer.shadowMap.enabled = shadows;
    this.sunLight.shadow.radius = profile.softShadows ? SOFT_RADIUS : 1;
    this.sunLight.castShadow = shadows;
    if (shadows) this.sunLight.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
    this.sunLight.shadow.map?.dispose();
    this.sunLight.shadow.map = null;
  }

  /** Devuelve null si el navegador no da WebGL. [PF4] El suavizado de bordes solo se elige al crear el lienzo. */
  static create(antialias = true): RaceScene3D | null {
    try {
      const renderer = new THREE.WebGLRenderer({ antialias, alpha: false, powerPreference: 'high-performance' });
      return new RaceScene3D(renderer);
    } catch {
      return null;
    }
  }

  /** Monta el circuito: el suelo al momento; escenario y coches en cuanto cargan sus modelos. [PF10] `onProgress` avisa
   * de cada pieza que termina: escenario, kit, coche y coche ligero. */
  async load(track: TrackDefinition, circuitId: string, base: string, onProgress?: (id: 'escenario' | 'kit' | 'coche' | 'coche-ligero') => void): Promise<void> {
    this.track = track; this.circuitId = circuitId; this.lap = track.lapLengthMeters || 5000;
    this.worldMissing = false;
    this.look?.dispose(); this.look = null;
    this.built?.dispose(); this.built = null;
    this.world.clear();
    this.warming = null;
    this.sphereScreen?.dispose();
    this.sphereScreen = null; this.sphereMesh = null;
    if (!(await this.breathe(track))) return;
    const scenery = sceneryFor(track, circuitId);
    if (!(await this.breathe(track))) return;
    // [CK3] Kit común de piezas de circuito (menos Mónaco): models/kit/, colocado por kitPlacementFor; un grupo de dibujo
    // por pieza (kitGroups). En calidad baja, sin árboles, grúas ni farolas.
    const level = this.level;
    if (this.veil && KIT_CIRCUIT(circuitId)) await prepareKit(track, circuitId, level);
    const kit: KitPlacement | null = KIT_CIRCUIT(circuitId) ? kitPlacementFor(track, circuitId, { quality: level }) : null;
    if (!(await this.breathe(track))) return;
    this.kitDrawGroups = kit ? kitGroups(kit).length : 0;
    const lamps = kit ? kit.pieces.filter(p => p.piece === 'poste_luz') : [];
    this.lampStyle = lamps.length ? NIGHT_LAMP_STYLE[circuitId] ?? 'urbana' : null;
    this.floodlights = kit ? lampLights(lamps) : scenery.items.filter(it => it.kind === 'floodlight').map(it => ({ x: it.x, y: it.y, z: it.height - 2, aim: { x: it.x, y: it.y, z: 0 } }));
    const floor = groundSteps(track, circuitId, scenery.infield, scenery.water, scenery.street, kit, scenery.escapes ?? [], drawnScenery(kit, scenery), hasWorld(circuitId) && !ownBoxes(circuitId) ? scenery.pitBuilding : null);
    const ground = lampLit(this.veil ? await slowly(floor) : finish(floor));
    this.world.add(ground);
    if (!(await this.breathe(track))) return;
    // [MC] En los circuitos con su mundo, casas, barreras, gradas, público y edificio de boxes los pone él (y el resto, el juego).
    const own = hasWorld(circuitId), shown = drawnScenery(kit, scenery), items3d = own ? keptItems(shown) : shown, kit3d = kit && own ? keptKit(kit) : kit;
    // Ni postes de farola ni puestos de comisarios pegados a las cámaras de televisión.
    const tv = own ? tvCamerasFor(track, circuitId) : [], posts = clearOfTv(lamps, tv, TV_POST_M).filter(p => this.lampStyle !== 'torre' || !inFrontOfTv(p, lampFacing(p), tv));
    if (kit3d && own) kit3d.pieces = clearOfTv(kit3d.pieces, tv, TV_SHELTER_M, p => p.piece === 'refugio_comisarios');
    if (!own) this.world.add(lampLit(buildWalls(track, circuitId, scenery.barriers)));
    this.addAmbience(track, circuitId, shown, kit, level);
    if (scenery.pitBuilding && !own) this.world.add(lampLit(buildPitBuildingMesh(scenery.pitBuilding, circuitId)));
    this.nightLights?.dispose();
    this.nightLights = posts.length ? new NightLights(posts, this.lampStyle ?? 'urbana', track, lamps) : null;
    if (this.nightLights) this.world.add(this.nightLights.group);
    if (this.nightLights && own && this.lampStyle === 'torre') { const across = crossesTv(track, tv, tvSight(circuitId)); this.nightLights.shots = tv.map((c, i) => ({ x: c.x, y: c.y, hide: posts.flatMap((p, k) => (across(i, p) ? [k] : [])) })); }
    const o = overpassFor(circuitId);
    if (o) this.world.add(lampLit(buildElevatedRoad(track, o, circuitId)));
    // [CR2] Yas Marina: la salida de boxes pasa por un túnel bajo la pista.
    const pitTunnel = pitTunnelFor(circuitId);
    if (pitTunnel) this.world.add(lampLit(buildPitTunnel(pitTunnel)));
    // [CR4] Mónaco: el túnel bajo el hotel, del Portier a la nueva chicane.
    const roadTunnel = roadTunnelFor(circuitId);
    if (roadTunnel) this.world.add(lampLit(buildRoadTunnel(roadTunnel, track, circuitId, base)));
    if (scenery.boards?.length) this.world.add(lampLit(buildDistanceBoards(scenery.boards, circuitId)));
    // [CR6] Edificios reales de OpenStreetMap (scenery.realBuildings): una sola malla, apoyada en el suelo.
    if (scenery.realBuildings?.length && !own) {
      const relief = reliefFor(circuitId);
      // Menos los que tapan las gradas de la recta y la torre del kit (están donde estaban las gradas reales).
      const mesh = buildRealBuildings(realBuildingsClearOfKit(kit, scenery.realBuildings), scenery.buildingStyle ?? 'norteamericano', (x, y) => (relief ? relief.groundHeight(x, y) : 0), W);
      // En calidad media o baja (móvil) no proyectan sombra: un pase menos en el mapa de sombras.
      if (mesh) { if (level !== 'alto') mesh.castShadow = false; this.world.add(lampLit(mesh)); }
    }
    // [CR5] Yas Marina: los paneles de LED de la cubierta del hotel, uno por rombo, y su luz sobre la pista.
    if (this.canopyLight) { this.scene.remove(this.canopyLight); this.canopyLight = null; }
    this.canopy = null;
    const canopyItem = scenery.items.find(it => it.id === 'yas-hotel-cubierta');
    if (canopyItem) {
      this.canopyCenter = { x: canopyItem.x, y: canopyItem.y };
      this.canopy = buildCanopyPanels();
      this.world.add(this.canopy);
      this.canopyLight = new THREE.PointLight('#ffffff', 0, 90, 1.6);
      this.scene.add(this.canopyLight);
      this.canopyAt = -1;
    }
    if (!(await this.breathe(track))) return;
    if (own) await this.addWorld(track, circuitId, base, level, ground);
    if (this.disposed) return;
    const [items, kitGroup, car, lod] = await Promise.all([
      buildScenery([...items3d, ...(own ? [] : portalItems(scenery.portals ?? []))], track, base, circuitId, scenery.water, level !== 'alto').catch(error => { console.error('Escenario 3D', error); return null; }).finally(() => onProgress?.('escenario')),
      (kit3d ? buildKit(kit3d, base).catch(error => { console.error('Kit de circuito', error); return null; }) : Promise.resolve(null)).finally(() => onProgress?.('kit')),
      // [TL7] El coche del año de la temporada (el de 2025 en la carrera libre y el multijugador).
      loadCarModel(base, activeCarYear()).catch(() => null).finally(() => onProgress?.('coche')),
      loadCarModel(base, activeCarYear(), true).catch(() => null).finally(() => onProgress?.('coche-ligero')),
    ]);
    if (this.disposed) { if (items) disposeModel(items); if (kitGroup) disposeModel(kitGroup); return; }
    if (kitGroup) this.world.add(lampLit(kitGroup));
    if (items) (this.look as WorldLook | null)?.concrete(items);
    // [CR3] Grava y asfalto pintado de verde de las escapatorias del kit, con el material de su pieza de Montreal (encima
    // del color liso, que se queda debajo por si la textura no llega).
    if (kit) buildKitSurfaces(kit, base, circuitId).then(g => { if (g && !this.disposed && this.track === track) { this.world.add(lampLit(g)); this.look?.ground(g); } }).catch(() => undefined);
    if (items) {
      this.world.add(lampLit(items));
      const seen = new Set<THREE.Material>();
      items.traverse(o => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (seen.has(mat)) return;
        seen.add(mat);
        if (mat.name === 'led') this.ledMaterials.push(mat);
        if (mat.name === 'lamp') this.lampMaterials.push(mat);
      });
      // [LU7] La esfera de Las Vegas: su pantalla mira desde el centro de la malla que la lleva.
      const screen = (items.userData.sphereScreen as SphereScreen | null | undefined) ?? null;
      if (screen) {
        const found: THREE.Mesh[] = [];
        items.traverse(o => { const mesh = o as THREE.Mesh; if (mesh.isMesh && mesh.material === screen.material) found.push(mesh); });
        const mesh = found[0] ?? null;
        if (mesh) { mesh.geometry.computeBoundingBox(); mesh.geometry.boundingBox?.getCenter(screen.material.uniforms.uCenter.value); }
        this.sphereMesh = mesh;
        screen.forced = this.sphereForced;
        this.sphereScreen = screen;
      }
    }
    this.carModel = car;
    this.lodModel = lod;
    // [TL4] Los coches del jugador llevan las piezas de sus mejoras: se bajan aparte y se montan cuando llegan.
    const upgrades = playerCarUpgrades();
    this.upgradeParts = null;
    if (upgrades) {
      loadUpgradeParts(base, activeCarYear()).then(parts => {
        if (this.disposed || !parts) return;
        this.upgradeParts = parts;
        for (const slot of this.cars.values()) slot.upgraded = false;
      });
    }
  }

  /** [MC] Monta el mundo del circuito y su luz. Si sus datos no llegan, se queda lo que ya hay y la carrera sigue. */
  private async addWorld(track: TrackDefinition, circuitId: string, base: string, level: QualityLevel, ground: THREE.Object3D): Promise<void> {
    try {
      // [AV9] Las texturas se calculan en otro hilo mientras se monta el circuito, y se espera a tenerlas antes de enseñarlo.
      if (level !== 'bajo') this.surfaces ??= new Surfaces(this.renderer);
      const textures = level === 'bajo' ? null : this.surfaces?.want(SURFACE_SIDE[level]);
      await loadWorld(circuitId, base, level);
      if (this.disposed || this.track !== track) return;
      const uniforms = worldUniforms(level !== 'bajo' && this.surfaces ? this.surfaces.texture : false);
      if (!(await this.breathe(track))) return;
      const look = this.look = new WorldLook({
        renderer: this.renderer, scene: this.scene, camera: this.camera, world: this.world, sun: this.sunLight, hemi: this.hemi,
        sky: () => this.sky, level: () => this.level, canvas: () => this.canvasFor(this.level), lamps: () => this.floodlights, drift: () => this.cloudDrift, carHeight: car => this.carHeight(car),
      }, track, circuitCharacter(circuitId), uniforms);
      const floors = look.ground(ground), crossing = this.world.getObjectByName('cruce-pista');
      if (crossing) floors.push(...look.ground(crossing));
      for (const o of this.world.children) if (o !== ground) look.concrete(o);
      const gone = () => this.disposed || this.track !== track, built = await buildWorldSlowly({ id: circuitId, level, track }, uniforms, gone);
      await textures;
      if (!built || gone()) { built?.dispose(); return; }
      this.built = built;
      for (const m of floors) built.world?.ground(m);
      // Se añade sin verse, se preparan sus programas y se enseña pieza a pieza.
      const parts = [...built.group.children];
      for (const p of parts) p.visible = false;
      // De noche, los focos también dan en los cajones pintados.
      built.group.traverse(o => { if (o.name.startsWith('mundo-tapiz:cajones')) lampLit(o); });
      this.world.add(built.group);
      if (!this.veil) await look.compile(built.group);
      for (const p of parts) { if (gone()) return; p.visible = true; await new Promise(resolve => setTimeout(resolve, 20)); }
      // La gente y las gradas son las suyas: las usan el sonido del público y las figuras de la previa.
      this.standList = built.world?.stands ?? this.standList;
      if (!this.crewModel && !this.crewLoading) this.loadCrew();
      this.loadSafety();
      this.crowdSeatList = (built.world?.seats ?? []).map(s => ({ x: s.x, y: s.y, z: s.z, color: s.color ?? '#d8d8d4' }));
    } catch (error) { console.error('Mundo del circuito', error); this.worldMissing = true; }
  }

  render(frame: Frame3D, width: number, height: number, pixelRatio: number): HTMLCanvasElement {
    const w = Math.max(2, Math.round(width * pixelRatio)), h = Math.max(2, Math.round(height * pixelRatio));
    const canvas = this.renderer.domElement;
    // [LU1] Sin contexto no se pinta (el lienzo se queda con el último fotograma) y el bucle sigue sin romperse.
    if (this.contextLost) return canvas;
    if (canvas.width !== w || canvas.height !== h) this.renderer.setSize(w, h, false);

    const { view, sun } = frame; this.last = frame;
    this.crewDt = Math.min(0.1, Math.max(0, (frame.raceTimeSec ?? this.raceTimeSec) - this.raceTimeSec));
    this.raceTimeSec = frame.raceTimeSec ?? this.raceTimeSec;
    this.nightLights?.onAir(view.position.x, view.position.y);
    const reach = this.aimCamera(view, width / height);
    liftCamera(this.camera, width, height, frame.lift ?? 0);

    // Cielo, luz y sombras del sol (o de los focos de noche).
    const night = sun.mode === 'focos';
    const look = nightLook(sun);
    // [VS2] El cielo es una cúpula con degradado; el fondo y la niebla toman el color de su horizonte.
    const skyNow = skyLook(sun, frame.cloudCover ?? 0);
    const sky = new THREE.Color(skyNow.horizon.r, skyNow.horizon.g, skyNow.horizon.b);
    this.scene.background = sky;
    // [DC6] Siempre la misma: con una nueva por fotograma, three revisaba todos los materiales de la escena cada vez.
    const fog = (this.scene.fog ??= new THREE.Fog(sky)) as THREE.Fog; fog.color.copy(sky); fog.near = reach * 0.35; fog.far = reach * 0.95;
    const v = sunLightVector(sun);
    if (!this.sky) { this.sky = createSky(); this.scene.add(this.sky); }
    updateSky(this.sky, skyNow, new THREE.Vector3(v.x, v.z, v.y), this.camera, frame.raceTimeSec ?? 0);
    // [NB1] Nubes volumétricas en la cúpula; la que tapa el sol solo baja su luz en la escena (el motor no cambia).
    const sunThrough = this.updateClouds(frame, night, new THREE.Vector3(v.x, v.z, v.y), w, h);
    // [RV1] A la altura del suelo que se mira: con el centro a cota cero, lo alto de Spa se salía de la zona de sombras.
    const target = W(view.target.x, view.target.y, reliefFor(this.circuitId)?.groundHeight(view.target.x, view.target.y) ?? 0);
    const r = frame.shadowRadius;
    this.sunLight.target.position.copy(target);
    this.sunLight.position.copy(target).add(new THREE.Vector3(v.x, v.z, v.y).multiplyScalar(r * 2 + 200));
    this.sunLight.intensity = look.sun * sunDimming(sunThrough);
    this.sunLight.color.set(night ? '#dfe8ff' : '#fff4e0');
    const glow = this.fireGlow;
    this.hemi.intensity = look.hemi + 0.5 * (glow?.amount ?? 0);
    this.hemi.color.set(0xcfe3ff);
    if (glow) this.hemi.color.lerp(new THREE.Color(glow.r, glow.g, glow.b), 0.6 * glow.amount);
    this.hemi.groundColor.set(night ? '#101418' : '#40503a');
    if (look.floodlights) this.lightLamps(view, frame.wallLamps); else for (const light of this.lampLights) light.intensity = 0;
    this.prepareQuality(night);
    if (this.look) { this.look.light(night); this.built?.world?.light(night); this.built?.world?.frame(this.camera.position); }
    // [MC] El revelado ACES, en todos los circuitos. El cielo, el fondo y la niebla ya traen su color final: entran en la escena deshaciéndolo.
    this.finishOn = finishEnabled(this.level);
    if (!this.look) this.renderer.toneMappingExposure = PLAIN_EXPOSURE;
    const exposure = this.renderer.toneMappingExposure, dome = (this.sky.material as THREE.ShaderMaterial).uniforms;
    dome.aLineal.value = this.finishOn ? 1 : 0; dome.aExposicion.value = exposure;
    undevelop(sky.convertSRGBToLinear(), exposure); this.scene.fog.color.copy(sky);
    this.shadowReach(r);

    // Luces del hotel (de rojo a azul, con el reloj de verdad para que vaya suave a cualquier velocidad de carrera) y
    // cabezales de las torres de luz, encendidos de noche.
    if (this.ledMaterials.length) {
      const c = yasHotelColor(performance.now() / 1000);
      // Color base apagado y la luz en la emisión: así se ve el tono (rojo, morado o azul) y no un blanco quemado.
      for (const m of this.ledMaterials) { m.color.setRGB(c.r * 0.2, c.g * 0.2, c.b * 0.2); m.emissive.setRGB(c.r, c.g, c.b); m.emissiveIntensity = night ? 0.95 : 0.45; }
    }
    for (const m of this.lampMaterials) m.emissiveIntensity = night ? 2.5 : 0;
    this.nightLights?.setNight(night);
    this.nightLights?.setViewport(h);
    this.sphereScreen?.update(frame, performance.now() / 1000, night, this.sphereMesh);
    this.placeAmbience(frame, night);
    this.look?.ambience(frame.cars, frame.wet ?? null, night);

    this.placeCars(frame.cars, { fovDeg: view.fov, viewportHeightPx: height, pixelRatio: Math.min(pixelRatio, 2), playerTeamId: frame.playerTeamId ?? null, followedCarId: frame.followedCarId ?? null, focusCarId: frame.focusCarId ?? null, marks: !frame.tvShot }, frame.wrecks);
    this.placeSafetyCar(frame.safetyCar);
    if (this.look) { for (const slot of this.cars.values()) { this.look.dress(slot.full); this.look.dress(slot.lod); } this.look.reflect(); void this.warmCars(); }
    // [PF1] Con el contador abierto, la gráfica se cronometra alrededor del pintado.
    // [CR5] Cubierta del hotel: cada panel con su color (diez veces por segundo basta: las secuencias son lentas) y su luz
    // sobre la pista y los coches que pasan por debajo (canopyTint en el punto que mira la cámara).
    // En calidad media o baja (móvil) la luz no se enciende (cuesta en todos los materiales) y, lejos del hotel, los paneles
    // se repintan cinco veces por segundo.
    const level = this.level;
    if (this.canopy) {
      const s = performance.now() / 1000;
      const near = Math.hypot(view.target.x - this.canopyCenter.x, view.target.y - this.canopyCenter.y) < 700;
      if (Math.abs(s - this.canopyAt) >= (near ? 0.1 : 0.2)) {
        this.canopyAt = s;
        const k = night ? 1 : 0.55, col = new THREE.Color();
        for (let i = 0; i < this.canopy.count; i++) { const c = panelColor(i, s); this.canopy.setColorAt(i, col.setRGB(c.r * k, c.g * k, c.b * k)); }
        if (this.canopy.instanceColor) this.canopy.instanceColor.needsUpdate = true;
      }
      if (this.canopyLight) this.canopyLight.visible = level === 'alto';
      if (this.canopyLight?.visible) {
        const tint = canopyTint(view.target.x, view.target.y, s);
        this.canopyLight.color.setRGB(tint.r, tint.g, tint.b);
        this.canopyLight.intensity = tint.intensity * (night ? 900 : 250);
        this.canopyLight.position.copy(W(view.target.x, view.target.y, 30));
      }
    }
    // [CR6] De noche, en calidad media (móvil), el sol no echa sombra: a un cuarto de fuerza apenas se ve y se ahorra la
    // pasada de sombras entera (Marina Bay con sus iconos y 190 palmeras). Al cambiar, three recompila una vez.
    if (this.renderer.shadowMap.enabled) {
      const sunShadow = !(night && level !== 'alto');
      if (this.sunLight.castShadow !== sunShadow) this.sunLight.castShadow = sunShadow;
    }
    const uncover = this.veil?.frame(() => this.lookOf(this.quality, night), `${night} ${this.lampLights.length}`);
    perfStats.gpuTimer?.begin();
    this.clouds?.draw(this.renderer, this.camera, w, h);
    // [MC] En calidad alta, con su acabado: oclusión, luz en el aire, resplandor y revelado. [CR5] El resplandor fuerte, solo de noche.
    if (this.finishOn && this.canvasFor(level) && this.finish) {
      const glow = bloomEnabled(level, night);
      this.finish.render(this.scene, this.camera, w, h, {
        night, exposure, sun: this.sunLight, sunDir: new THREE.Vector3(v.x, v.z, v.y).normalize(), sunColor: this.sunLight.color.clone().multiplyScalar(this.sunLight.intensity),
        target, reach: r * 1.3, lamps: this.lampLights, glow: glow ? 0.3 : 0.16, threshold: glow ? 1 : 1.25, air: frame.wet ? 1.7 : 1,
      });
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    perfStats.gpuTimer?.end();
    uncover?.();
    // [UX16] Para el contador de rendimiento (UX3). [PF1] Y la memoria de la gráfica y su contexto.
    const drawn = this.finishOn && this.finish ? this.finish : this.renderer.info.render;
    perfStats.drawCalls = drawn.calls; perfStats.triangles = drawn.triangles;
    perfStats.geometries = this.renderer.info.memory.geometries; perfStats.textures = this.renderer.info.memory.textures;
    perfStats.gl = this.renderer.getContext();
    // Cuando ha subido algo nuevo a la tarjeta, y como mucho una vez por segundo.
    if (this.onRebuild && ++this.swept.frames > 60 && perfStats.textures !== this.swept.textures) { this.swept = { textures: perfStats.textures, frames: 0 }; this.sweeping ??= this.dropCopies(); }
    if (this.sweeping?.next().done) this.sweeping = null;
    return canvas;
  }

  /** El último fotograma: la ventana de la repetición se pinta con su misma luz. */
  private last: Frame3D | null = null;
  /** [DC6] El acabado de la ventana, con su propio lienzo intermedio: cambiar el tamaño del grande en cada fotograma pararía la imagen. */
  private insetFinish: Finish | null = null;

  /** Coloca la cámara; devuelve hasta dónde llega la niebla. */
  private aimCamera(view: CameraView, aspect: number): number {
    const { camera } = this; camera.fov = view.fov; camera.aspect = aspect;
    camera.position.copy(W(view.position.x, view.position.y, view.position.z));
    if (view.up) camera.up.set(view.up.x, view.up.z, view.up.y); else camera.up.set(0, 1, 0);
    camera.lookAt(W(view.target.x, view.target.y, view.target.z));
    const height = Math.max(10, view.position.z), reach = Math.max(3000, height * 40);
    camera.near = Math.max(0.2, height / 400);
    // [MC] Con su mundo, el horizonte (mar, sierras, rascacielos) está más allá de lo que se pintaba antes.
    camera.far = this.look ? Math.max(reach, 9000) : reach;
    camera.updateProjectionMatrix();
    return reach;
  }
  /**
   * De noche se encienden luces de verdad en las ocho farolas (o torres) más cercanas a lo que mira la cámara, en su cabeza. [LU5] Focos
   * hacia su charco de luz (una luz puntual pegada a la cabeza quemaba la propia farola y el resplandor de calidad alta la volvía una bola
   * blanca) y más fuerza cuanto más alta la cabeza: la urbana a 10,6 m, la torre a 18,4 m (la vieja, a 4 m y 450).
   */
  private lightLamps(view: CameraView, wallLamps?: readonly WallLamp[] | null): void {
    const lit = [...(wallLamps ?? []), ...nearestFloodlights(this.floodlights, view.target.x, view.target.y, 8)].slice(0, 8);
    const lamp = LAMP_LIGHT[this.lampStyle ?? 'escenario'];
    while (this.lampLights.length < lit.length) {
      const light = new THREE.SpotLight(lamp.color, 0, lamp.distance, lamp.angle, lamp.penumbra, 2);
      this.lampLights.push(light);
      this.scene.add(light, light.target);
    }
    this.lampLights.forEach((light, i) => {
      const f = lit[i];
      light.intensity = f ? (f as Partial<WallLamp>).intensity ?? lamp.intensity : 0;
      light.color.set(lamp.color);
      light.distance = lamp.distance; light.angle = lamp.angle; light.penumbra = lamp.penumbra;
      if (f) { light.position.copy(W(f.x, f.y, f.z)); light.target.position.copy(W(f.aim.x, f.aim.y, f.aim.z)); }
    });
  }
  private shadowReach(r: number): void {
    const sc = this.sunLight.shadow.camera;
    sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 1; sc.far = r * 4 + 600;
    sc.updateProjectionMatrix();
  }

  /**
   * [DC6] Después de `render`: la misma escena con los coches donde estaban y desde otra cámara, en un lienzo pequeño. La luz, el cielo y los
   * materiales son los del fotograma que se acaba de pintar; el siguiente vuelve a colocarlo todo. `scale`: píxeles por píxel de la página.
   * [DC8] `shadows: false`: las sombras se quedan como estaban en la carrera (calcularlas otra vez es lo que más cuesta); los coches conservan la de debajo.
   */
  inset(f: Pick<Frame3D, 'cars' | 'wrecks' | 'safetyCar' | 'view'> & { timeSec: number; shadows?: boolean }, out: HTMLCanvasElement): void {
    const { renderer, last, camera, scene } = this, dom = renderer.domElement, ctx = out.getContext('2d');
    if (!last || !ctx || this.contextLost || this.change || !out.clientWidth || !out.clientHeight) return;
    const scale = Math.min(this.quality.pixelRatioMax, window.devicePixelRatio || 1), w = Math.min(dom.width, Math.round(out.clientWidth * scale)), h = Math.min(dom.height, Math.round(out.clientHeight * scale)), R = 45, flat = f.shadows === false, { shadowMap } = renderer, shade = shadowMap.autoUpdate;
    if (out.width !== w || out.height !== h) { out.width = w; out.height = h; }
    const night = last.sun.mode === 'focos', { view } = f, reach = this.aimCamera(view, w / h), fog = scene.fog as THREE.Fog; liftCamera(camera, w, h, 0); camera.updateMatrixWorld();
    fog.near = reach * 0.35; fog.far = reach * 0.95; this.look?.from(fog, night);
    const sky = this.sky!.material as THREE.ShaderMaterial, cloudy = sky.uniforms.cloudOn.value as number; sky.uniforms.cloudOn.value = 0; this.sky!.position.copy(camera.position); this.sky!.scale.setScalar(camera.far * 0.9);
    const v = sunLightVector(last.sun), target = W(view.target.x, view.target.y, reliefFor(this.circuitId)?.groundHeight(view.target.x, view.target.y) ?? 0);
    if (flat) shadowMap.autoUpdate = false; else { this.sunLight.target.position.copy(target); this.sunLight.position.copy(target).add(new THREE.Vector3(v.x, v.z, v.y).multiplyScalar(R * 2 + 200)); this.shadowReach(R); }
    if (night) this.lightLamps(view);
    this.built?.world?.frame(camera.position); this.nightLights?.setViewport(h); if (this.crowd) setPointLook(this.crowd, h / (2 * Math.tan((camera.fov * Math.PI) / 360)), night ? 0.4 : 1);
    const trails = [this.sprayFx, this.sparkFx].filter(fx => fx?.visible); for (const fx of trails) fx!.visible = false;
    this.placeCars(f.cars, { fovDeg: view.fov, viewportHeightPx: h / scale, pixelRatio: scale, playerTeamId: null, followedCarId: null, focusCarId: null, marks: false }, f.wrecks, true);
    this.placeSafetyCar(f.safetyCar); this.look?.contacts(f.cars);
    renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h); renderer.setScissorTest(true);
    const mirror = this.look?.mirrored(false);
    if (this.finishOn) {
      const glow = bloomEnabled(this.level, night);
      (this.insetFinish ??= new Finish(renderer)).render(scene, camera, w, h, {
        night, exposure: renderer.toneMappingExposure, sun: this.sunLight, sunDir: new THREE.Vector3(v.x, v.z, v.y).normalize(), sunColor: this.sunLight.color.clone().multiplyScalar(this.sunLight.intensity),
        target, reach: R * 1.3, lamps: this.lampLights, glow: glow ? 0.3 : 0.16, threshold: glow ? 1 : 1.25, air: last.wet ? 1.7 : 1,
      });
    } else renderer.render(scene, camera);
    shadowMap.autoUpdate = shade; renderer.setScissorTest(false); renderer.setViewport(0, 0, dom.width, dom.height);
    ctx.drawImage(dom, 0, dom.height - h, w, h, 0, 0, w, h);
    if (mirror) this.look!.mirrored(true); sky.uniforms.cloudOn.value = cloudy; this.nightLights?.setViewport(dom.height);
    for (const fx of trails) fx!.visible = true;
  }
  /** La ventana se ha cerrado. */
  insetOff(): void { this.insetFinish?.dispose(); this.insetFinish = null; }

  /** Punto de pantalla (en píxeles CSS) de un punto del mundo; `visible` si queda delante de la cámara. */
  project(x: number, y: number, z: number, width: number, height: number): { x: number; y: number; visible: boolean } {
    const p = W(x, y, z).project(this.camera);
    return { x: (p.x + 1) / 2 * width, y: (1 - p.y) / 2 * height, visible: p.z > -1 && p.z < 1 };
  }

  /** [AV2] Las gradas del circuito (las del escenario, las de OpenStreetMap y las del kit), para el sonido del público. */
  stands(): readonly Stand[] {
    return this.standList;
  }

  /** [AV8] Lo que hay pintado fuera de la pista (barreras, grava, hierba), para los choques; null hasta que está. */
  get painted() {
    return this.built?.world ?? null;
  }

  /** [GP5] Los asientos del público, para las figuras de la previa. */
  crowdSeats(): readonly { x: number; y: number; z: number; color: string }[] {
    return this.crowdSeatList;
  }

  /** [GP5] La altura de la grada encima de cada punto, para las figuras del público de la previa (standSurface.ts), sin parar la página. */
  standSurface(points: readonly { x: number; y: number; z: number }[]): Promise<(number | null)[]> {
    return slowly(standSurfaceSteps(this.world, points));
  }

  /** [GP5] Mete en el circuito la parrilla viva de la previa (con la luz de las farolas de noche); la quita su dispose(). */
  addPreRace(root: THREE.Object3D, calm = false): void {
    this.world.add(lampLit(root));
    if (calm && this.veil && !this.veil.covers(this.world)) this.veil.cover(root);
  }

  /**
   * [AV5] Prepara la tarjeta gráfica, un poco por llamada, antes de un corte de cámara a un sitio que aún no se ha visto de
   * cerca: de golpe era un tirón de más de medio segundo. Con `restart`, desde el principio (hay algo nuevo). Devuelve true
   * cuando ya no queda nada.
   */
  warmUp(restart = false): boolean {
    if (restart) this.warming = null;
    return (this.warming ??= this.warmSteps()).next().done === true;
  }
  private warming: Generator<void, void> | null = null;
  private *warmSteps(): Generator<void, void> {
    const { renderer } = this;
    for (const root of this.world.children.slice()) {
      if (!root.parent) continue;
      // En calidad alta la escena se pinta en un lienzo intermedio, que pide sus propios materiales.
      renderer.setRenderTarget(this.canvasFor(this.level));
      renderer.compile(root, this.camera, this.scene);
      renderer.setRenderTarget(null);
      // [DC6] Ya están revisados: sin apuntarlo, three los vuelve a revisar la primera vez que se pintan, y con los veinte coches son 800.
      root.traverse(o => { const { material } = o as THREE.Mesh; for (const m of Array.isArray(material) ? material : material ? [material] : []) { const p = renderer.properties.get(m) as { currentProgram?: unknown; __version?: number }; if (p.currentProgram) p.__version ??= m.version; } });
      yield;
    }
    // [AV6] La primera vez que se usa un programa hay que esperar a la tarjeta: se estrenan según están listos.
    const programs = () => (renderer.info.programs ?? []) as unknown as { isReady(): boolean; getUniforms(): unknown }[];
    for (let i = 0; i < programs().length; yield) for (const from = performance.now(); i < programs().length && performance.now() - from < 3 && programs()[i].isReady(); i++) programs()[i].getUniforms();
    // [AV6] Las liveries y la ropa de la gente, de una en una: desde la vista general los coches son puntos y al verlos de cerca
    // subían todas juntas (unos 100 MB).
    const skins = new Set<THREE.Texture>();
    yield* this.textures((v, person, own) => { if (own ? person && v.version > 0 && (v.image as { width?: number } | null)?.width : (v as THREE.CanvasTexture).isCanvasTexture) skins.add(v); });
    for (const skin of skins) {
      if ((renderer.properties.get(skin) as { __version?: number }).__version === skin.version) continue;
      renderer.initTexture(skin); if (this.onRebuild) this.dropCopy(skin); yield; yield; yield;
    }
  }

  /**
   * Lo pintado en un lienzo y ya subido a la tarjeta no hace falta dos veces. En el iPhone una página no puede pasar de 2 GB,
   * contando también lo de la tarjeta, y al entrar en carrera se pasaba: el sistema la cerraba.
   */
  private *dropCopies(): Generator<void, void> {
    const all = new Set<THREE.Texture>(); yield* this.textures(v => all.add(v));
    // Dos texturas pueden compartir lienzo (una copia con otra repetición): se suelta cuando están las dos.
    const waiting = new Set([...all].filter(t => !this.uploaded(t)).map(t => t.source));
    for (const t of all) if (!waiting.has(t.source)) this.dropCopy(t);
    if (dropWorldCopies(t => this.uploaded(t))) this.slim = true;
    if (this.surfaces?.release()) this.slim = true;
  }
  private sweeping: Generator<void, void> | null = null;
  /** [DC6] Todas las texturas de la escena, un poco por fotograma: repasarla entera de una vez paraba la imagen 50 ms. `own`: la lleva el material, no su programa. */
  private *textures(visit: (t: THREE.Texture, person: boolean, own: boolean) => void): Generator<void, void> {
    const done = new Set<THREE.Material>(), todo: THREE.Object3D[] = [this.world]; let from = performance.now();
    for (let o = todo.pop(); o; o = todo.pop()) {
      const { material } = o as THREE.Mesh, person = (o as THREE.SkinnedMesh).isSkinnedMesh === true; for (const c of o.children) todo.push(c);
      for (const m of Array.isArray(material) ? material : material ? [material] : []) {
        if (done.has(m)) continue; done.add(m);
        for (const v of Object.values(m)) if (v?.isTexture) visit(v, person, true);
        for (const u of Object.values((this.renderer.properties.get(m) as { uniforms?: Record<string, THREE.IUniform> }).uniforms ?? {})) if (u.value?.isTexture) visit(u.value, person, false);
      }
      if (performance.now() - from > 2) { yield; from = performance.now(); }
    }
  }
  private uploaded(t: THREE.Texture): boolean { return t.version > 0 && (this.renderer.properties.get(t) as { __version?: number }).__version === t.version; }
  private dropCopy(t: THREE.Texture): void {
    const c = t.image as HTMLCanvasElement | undefined;
    if (!t.userData.once || !c?.getContext || !c.width || !this.uploaded(t)) return;
    t.image = { width: c.width, height: c.height }; c.width = c.height = 0;
    this.slim = true;
  }

  /** Punto del suelo bajo un punto de pantalla (o null si apunta al cielo). */
  groundAt(sx: number, sy: number, width: number, height: number): { x: number; y: number } | null {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(sx / width * 2 - 1, 1 - sy / height * 2), this.camera);
    const hit = new THREE.Vector3();
    return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit) ? { x: hit.x, y: hit.z } : null;
  }

  /** Altura del coche (m): la del relieve (CK5) y, en Suzuka, el puente para los que van por la carretera de arriba. */
  /** [CA7] Pone, mueve y quita los mecánicos del box de un coche según su parada. */
  private updateCrew(car: CarState, stop: CarState['pitStop']['serviceStop'] | null): void {
    let prev = this.crews.get(car.id) ?? null, phase = crewPhase(car, prev?.phase ?? null);
    // [RV2] Hecha la parada, nadie vuelve a salir por ese coche; y si cumple una sanción o abandona, nadie lo toca.
    if (phase === 'llegando' && car.pitStop.served) phase = prev ? 'saliendo' : null;
    if (phase === 'llegando' && (car.status === 'out' || (car.pitStop.passMode ?? 'service') !== 'service')) phase = null;
    // [RV2] Doble parada: los mismos mecánicos hacen los dos coches. Mientras el segundo espera no sale nadie por él y, al irse el
    // primero, lo esperan en sus puestos.
    const mate = car.pitStop?.mateBehind;
    if (prev && phase === 'saliendo' && mate !== undefined && !this.crews.has(mate)) { this.relayCrew(car.id, prev, mate); return; }
    if (!prev && phase) {
      if (car.pitStop.queued) return;
      // En cada cajón hay un solo equipo. Si la pantalla se paró en pleno relevo, siguen con el primero: pasan a este en cuanto acaban.
      const other = [...this.crews].find(([, crew]) => crew.teamId === car.team.id);
      if (other && other[1].phase !== 'saliendo') return;
      if (other) prev = this.relayCrew(...other, car.id);
    }
    if (phase === 'saliendo' && prev?.phase === 'saliendo' && prev.gone !== null && this.raceTimeSec - prev.gone > CREW_RETURN_SEC) phase = null;
    if (!phase) {
      if (prev) { this.world.remove(prev.group); prev.members.forEach(m => m.mixer.stopAllAction()); this.crews.delete(car.id); }
      return;
    }
    if (!this.crewModel) {
      if (!this.crewLoading) {
        this.loadCrew();
      }
      return;
    }
    const team = prev ?? this.createCrew(car, phase);
    if (!team) return;
    if (team.phase !== phase) { team.phase = phase; team.since = this.raceTimeSec; }
    // [RV2] ¿Sigue ahí el coche que tapa el paso? El suyo al acabar la parada o, si esperan al segundo, el primero.
    const near = phase === 'saliendo' ? car.isInPitLane && Math.hypot(car.worldX - team.group.position.x, car.worldY - team.group.position.z) < CREW_CLEAR_M : Boolean(car.pitStop?.queued);
    team.gone = near ? null : team.gone ?? this.raceTimeSec;
    if (phase === 'llegando') { team.from = car.tires.compound; team.to = car.pitStop.targetCompound ?? car.tires.compound; }
    if (stop) { team.timeline = pitStopTimeline(stop); team.from = stop.from; team.to = stop.to; team.since = stop.start; }
    const t = this.raceTimeSec - team.since;
    for (const m of team.members) {
      const pose = crewPose(m.role, { phase, t, timeline: team.timeline, from: team.from, to: team.to, garageSide: team.garageSide, gone: team.gone === null ? null : this.raceTimeSec - team.gone, again: m.again });
      m.root.visible = pose.visible;
      m.root.position.set(pose.x, 0, pose.z);
      m.root.rotation.y = Math.atan2(-pose.fz, pose.fx);
      if (pose.clip !== m.clip) {
        const next = m.actions.get(pose.clip), last = m.actions.get(m.clip);
        if (next) { next.reset().play(); if (last) next.crossFadeFrom(last, 0.15, false); }
        m.clip = pose.clip;
      }
      m.wheel.visible = Boolean(pose.carrying);
      if (pose.carrying) m.band.color.set(compoundStyle(pose.carrying.compound).color);
      m.mixer.update(this.crewDt);
    }
  }

  /** [MC] El coche de cerca y el ligero, con la luz de su circuito, no se pintan hasta la salida: sus programas se preparan antes, coche a coche,
   *  mientras se carga, y otra vez cuando llegan sus pegatinas. Sin esto, la imagen se paraba 1–2 s justo al ponerse en marcha. */
  private async warmCars(): Promise<void> {
    if (this.carBusy || !this.built || !this.look) return;
    const roots = [...this.cars.values()].flatMap(slot => [slot.full, slot.lod]), next = roots[this.carTurn++ % Math.max(1, roots.length)];
    if (!next) { this.carIdle = 0; return; }
    let parts = '';
    next.traverse(o => { const mesh = o as THREE.Mesh; if (mesh.isMesh) parts += [mesh.material].flat().map(q => ((q as THREE.MeshStandardMaterial).map ? 'm' : '-')).join('') + (mesh.geometry.attributes.normal ? 'n' : '') + (mesh.receiveShadow ? 's' : ''); });
    if (this.carsReady.get(next) === parts) { if (++this.carIdle > roots.length && !this.look.complete) { this.look.complete = true; void this.look.shades(this.world); } return; }
    this.carIdle = 0;
    this.carBusy = true;
    this.carsReady.set(next, parts);
    await this.look.compile(next, true).catch(() => undefined);
    this.carBusy = false;
  }

  private loadCrew(): void {
    this.crewLoading = true;
    loadModel(modelUrl(import.meta.env.BASE_URL, CREW_MODEL)).then(async g => { await this.warmCrew(g); this.crewModel = g; }).catch(() => { this.crewLoading = false; });
  }

  /** [MC] En los circuitos con su mundo los focos dan en los mecánicos, y eso pide un programa más: se prepara con uno de muestra
   *  al cargar el circuito. Hacerlo al entrar el primer coche en boxes paraba la imagen hasta 0,8 s. */
  private async warmCrew(model: GLTF): Promise<void> {
    if (!this.built || !this.look) return;
    const sample = cloneSkinned(model.scene);
    sample.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(x => x.clone()) : mesh.material.clone();
      mesh.castShadow = true;
    });
    sample.add(new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.018, 6, 24), new THREE.MeshLambertMaterial({ color: '#ffd400' })));
    await this.look.compile(lampLit(sample), true).catch(() => undefined);
    // Y su sombra, que solo se prepara al pintarse: unos fotogramas bajo tierra.
    sample.position.y = -80;
    this.world.add(sample);
    await this.look?.shades(sample);
    this.world.remove(sample);
  }

  /** [RV2] Los mecánicos de un coche pasan al de su compañero, cada uno desde donde esté. */
  private relayCrew(from: number, crew: CrewTeam, to: number): CrewTeam {
    this.crews.delete(from);
    this.crews.set(to, crew);
    for (const m of crew.members) m.again = { x: m.root.position.x, z: m.root.position.z };
    return Object.assign(crew, { phase: 'llegando' as const, since: this.raceTimeSec, gone: null });
  }

  /** [CA7] Crea el equipo en el box del coche: 16 mecánicos con los colores del equipo, mirando como el coche parado. */
  private createCrew(car: CarState, phase: CrewPhase): CrewTeam | null {
    const track = this.track, model = this.crewModel;
    if (!track || !model) return null;
    // [RV2] En su cajón, que es donde para el coche; el garaje, al otro lado del carril.
    const spot = boxSpot(track, car.team.id);
    if (!spot) return null;
    const group = new THREE.Group();
    group.position.copy(W(spot.x, spot.y, this.carHeight({ trackT: 0, worldX: spot.x, worldY: spot.y, isInPitLane: true })));
    group.rotation.set(0, -spot.angle, 0, 'YZX');
    const side = garageSide(spot);
    this.crewWheel ??= { tyre: new THREE.CylinderGeometry(0.34, 0.34, 0.32, 18), band: new THREE.TorusGeometry(0.3, 0.018, 6, 24), rubber: new THREE.MeshLambertMaterial({ color: '#141414' }) };
    const livery = carLivery(car.team);
    const members: CrewMember[] = PIT_CREW_ROLES.map(role => {
      const root = cloneSkinned(model.scene);
      root.traverse(o => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map(x => x.clone()) : mesh.material.clone();
        mesh.castShadow = true; mesh.frustumCulled = false;
      });
      dressCrew(root, livery);
      const mixer = new THREE.AnimationMixer(root);
      const actions = new Map(model.animations.map(clip => {
        const a = mixer.clipAction(clip);
        if (clip.name === 'quitar_rueda' || clip.name === 'poner_rueda') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
        return [clip.name, a] as const;
      }));
      const wheel = new THREE.Group();
      const band = new THREE.MeshLambertMaterial({ color: '#ffd400' });
      const tyre = new THREE.Mesh(this.crewWheel!.tyre, this.crewWheel!.rubber); tyre.rotation.x = Math.PI / 2;
      const ring = new THREE.Mesh(this.crewWheel!.band, band); ring.position.z = 0.165;
      wheel.add(tyre, ring); wheel.position.set(0.42, 0.95, 0); wheel.visible = false;
      root.add(wheel);
      group.add(root);
      return { role, root, mixer, actions, clip: '', wheel, band };
    });
    // [MC] En los circuitos con su mundo, los focos del pit lane también dan en los mecánicos.
    if (this.built) lampLit(group);
    this.world.add(group);
    const team: CrewTeam = { teamId: car.team.id, phase, since: this.raceTimeSec, group, members, garageSide: side, gone: null, timeline: null, from: car.tires.compound, to: car.pitStop.targetCompound ?? car.tires.compound };
    this.crews.set(car.id, team);
    return team;
  }

  carHeight(car: { trackT: number; isInPitLane?: boolean; worldX?: number; worldY?: number }): number {
    return this.track ? carHeightAt(this.circuitId, this.track, car) : 0;
  }

  /** [CK5] Cabeceo del coche en las cuestas (rad): la pendiente de la pista en su punto. */
  private pitchAt(car: { trackT: number; isInPitLane?: boolean; worldX?: number; worldY?: number; worldAngle?: number }): number {
    if (car.isInPitLane) {
      // [CR2] En las rampas del túnel del pit lane (Yas Marina), la pendiente del carril en la dirección del coche.
      const tunnel = pitTunnelFor(this.circuitId);
      if (!tunnel || car.worldX === undefined || car.worldY === undefined || car.worldAngle === undefined) return 0;
      const dx = Math.cos(car.worldAngle) * 3, dy = Math.sin(car.worldAngle) * 3;
      return Math.atan((tunnel.laneHeightAt(car.worldX + dx, car.worldY + dy) - tunnel.laneHeightAt(car.worldX - dx, car.worldY - dy)) / 6);
    }
    const r = reliefFor(this.circuitId);
    if (!r) return 0;
    const d = 4 / this.lap;
    return Math.atan((r.trackHeight(car.trackT + d) - r.trackHeight(car.trackT - d)) / 8);
  }

  private placeCars(cars: CarState[], view: { fovDeg: number; viewportHeightPx: number; pixelRatio: number; playerTeamId: string | null; followedCarId: number | null; focusCarId: number | null; marks: boolean }, wrecks?: Frame3D['wrecks'], /** [DC6] Los de la repetición: no tocan lo que se recuerda de los de ahora. */ past = false): void {
    const seen = new Set<number>();
    const cam = this.camera.position;
    // [UX16] Nivel de cada coche por lo que mide en pantalla: completo, ligero o punto (con margen para no parpadear).
    const visibleCars = cars.filter(car => isCarVisible(car));
    const posOf = (car: CarState) => W(car.worldX, car.worldY, this.carHeight(car));
    const plans = new Map(planCars(visibleCars.map(car => ({
      id: car.id, teamId: car.team.id, color: car.team.color, status: car.status, isRetiredVisible: car.isRetiredVisible, distanceM: cam.distanceTo(posOf(car)), x: car.worldX, y: car.worldY,
    })), { ...view, fullCarPx: this.quality.fullCarPx, focusRadiusM: this.quality.focusRadiusM }, past ? new Map() : this.carLevels).map(p => [p.id, p]));
    if (!this.dots) { this.dots = createCarDots(); this.world.add(this.dots); }
    const dotPos = this.dots.geometry.getAttribute('position') as THREE.BufferAttribute;
    const dotColor = this.dots.geometry.getAttribute('color') as THREE.BufferAttribute;
    const dotSize = this.dots.geometry.getAttribute('size') as THREE.BufferAttribute;
    const dotRing = this.dots.geometry.getAttribute('ring') as THREE.BufferAttribute;
    const tint = new THREE.Color();
    let dotCount = 0;
    for (const car of visibleCars) {
      seen.add(car.id);
      const plan = plans.get(car.id);
      if (plan?.dot && dotCount < MAX_DOTS) {
        const p = posOf(car);
        dotPos.setXYZ(dotCount, p.x, p.y + 1.5, p.z);
        tint.set(plan.dot.color);
        dotColor.setXYZ(dotCount, tint.r, tint.g, tint.b);
        dotSize.setX(dotCount, plan.dot.sizePx * view.pixelRatio);
        dotRing.setX(dotCount, RING_CODE[plan.dot.ring]);
        dotCount++;
      }
      let slot = this.cars.get(car.id);
      if (!slot) {
        const proxy = new THREE.Mesh(new THREE.BoxGeometry(5.4, 1.0, 1.9), new THREE.MeshLambertMaterial({ color: car.team.color }));
        proxy.castShadow = true;
        proxy.position.y = 0.5;
        const holder = new THREE.Group();
        holder.add(proxy);
        this.world.add(holder);
        slot = { full: null, lod: null, proxy, release: null, key: `${car.team.id}-${car.driver.number}` };
        (slot as CarSlot & { holder: THREE.Group }).holder = holder;
        this.cars.set(car.id, slot);
      }
      const holder = (slot as CarSlot & { holder: THREE.Group }).holder;
      if (!slot.full && this.carModel) {
        this.liveries.half = browserDevice().mobile;
        const root = this.carModel.scene.clone(true);
        root.traverse(o => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.material = Array.isArray(mesh.material) ? mesh.material.map(m => m.clone()) : mesh.material.clone();
          mesh.castShadow = true; mesh.receiveShadow = true;
        });
        slot.release = dressCar(root, carLivery(car.team), car.driver.number, compoundStyle(car.tires.compound).color, this.liveries);
        slot.full = lampLit(root);
        holder.add(root);
      }
      if (!slot.lod && this.lodModel) {
        const root = this.lodModel.scene.clone(true);
        root.traverse(o => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.material = Array.isArray(mesh.material) ? mesh.material.map(m => m.clone()) : mesh.material.clone();
          mesh.castShadow = true;
        });
        dressCar(root, carLivery(car.team), car.driver.number, compoundStyle(car.tires.compound).color, this.liveries);
        slot.lod = lampLit(root);
        holder.add(root);
      }
      // [TL4] Piezas de las mejoras en los coches del jugador (en el completo; de lejos no se distinguen).
      if (slot.full && !slot.upgraded && this.upgradeParts) {
        const upgrades = playerCarUpgrades();
        if (upgrades && car.team.id === upgrades.teamId) lampLit(mountUpgrades(slot.full, this.upgradeParts, upgrades.byDriver[car.driver.id], carLivery(car.team)) ?? slot.full);
        slot.upgraded = true;
      }
      // [CA4] Cada coche monta el compuesto que lleva: cambia al salir de boxes.
      if (slot.full) syncCompound(slot.full, car.tires.compound);
      if (slot.lod) syncCompound(slot.lod, car.tires.compound);
      // [CA5] Cambio de ruedas: levanta el coche y mueve sus ruedas; la posición sigue siendo la del motor.
      const stop = car.pitStop?.serviceStop ?? null;
      const pitPose = stop ? pitStopPose(pitStopTimeline(stop), this.raceTimeSec - stop.start, stop.from, stop.to) : null;
      if (slot.full) applyPitPose(slot.full, pitPose);
      if (slot.lod) applyPitPose(slot.lod, pitPose);
      if (slot.full) applyNosePose(slot.full, stop, this.raceTimeSec);
      if (slot.lod) applyNosePose(slot.lod, stop, this.raceTimeSec);
      // [TL4] Ruedas que ruedan y delanteras que giran (parado en el box, quietas).
      const angles = holder.userData as { lastAngle?: number; pastAngle?: number }, key = past ? 'pastAngle' : 'lastAngle', last = angles[key] ?? car.worldAngle;
      const turn = Math.atan2(Math.sin(last - car.worldAngle), Math.cos(last - car.worldAngle));
      angles[key] = car.worldAngle;
      const advance = pitPose ? 0 : Math.max(0, car.currentSpeedKmh) / 3.6 * this.crewDt;
      if (slot.full && slot.full.visible) rollWheels(slot.full, advance, turn);
      if (slot.lod && slot.lod.visible) rollWheels(slot.lod, advance, turn);
      // [CA7] Los mecánicos de su box: salen al entrar el coche en el pit lane, hacen la parada y vuelven al garaje.
      if (!past) this.updateCrew(car, stop);
      const z = this.carHeight(car);
      holder.position.copy(W(car.worldX, car.worldY, z));
      if (pitPose) holder.position.y += pitPose.jack * PIT_LIFT_M;
      holder.rotation.set(0, -car.worldAngle, this.pitchAt(car), 'YZX');
      wrecks?.get(car.id)?.(holder, slot.full, slot.lod);
      // En desarrollo, `window.__forceLod = true` enseña el coche ligero de cerca (para revisarlo).
      const forceLod = import.meta.env.DEV && (globalThis as { __forceLod?: boolean }).__forceLod === true;
      const planned = plan?.level ?? 'completo';
      const level = forceLod && planned === 'completo' ? 'ligero' : planned;
      // De cerca, el modelo completo; a media distancia, el ligero; de lejos, nada (va su punto). La caja, solo mientras
      // cargan los modelos. [UX16] Los modelos solo se esconden: al acercarse vuelven sin cargarse otra vez.
      // [PF2] La sombra sale del ligero: con el completo a la vista, el ligero solo da sombra y no se ve.
      const shadowFromLod = shadowSource(level) === 'ligero' && slot.lod !== null;
      if (slot.full) {
        slot.full.visible = level === 'completo' || !slot.lod;
        setCastShadow(slot.full, !shadowFromLod);
      }
      if (slot.lod) {
        const showLod = level === 'ligero' || !slot.full;
        slot.lod.visible = level === 'ligero' || !slot.full || (level === 'completo' && shadowFromLod);
        setShadowOnly(slot.lod, !showLod);
      }
      slot.proxy.visible = !slot.full && !slot.lod;
      holder.visible = level !== 'punto';
    }
    this.dots.geometry.setDrawRange(0, dotCount);
    for (const a of [dotPos, dotColor, dotSize, dotRing]) a.needsUpdate = true;
    for (const [id, slot] of this.cars) if (!seen.has(id)) (slot as CarSlot & { holder: THREE.Group }).holder.visible = false;
    for (const id of [...this.carLevels.keys()]) if (!seen.has(id)) this.carLevels.delete(id);
  }

  /** Fuegos artificiales: un único conjunto de puntos que se rellena con las explosiones vivas. */
  /** [VS2] Lo que se monta con el circuito: la película de agua sobre el eje, las dos nubes de puntos y el público. */
  private addAmbience(track: TrackDefinition, circuitId: string, items: readonly SceneItem[], kit: KitPlacement | null, level: QualityLevel): void {
    const relief = reliefFor(circuitId), n = track.points.length;
    this.wetFilmMesh = createWetFilm(track.points, track.trackWidthMeters || 12, i => this.carHeight({ trackT: i / n }));
    this.sprayFx = createTrail('estela', 26 * SPRAY.count, 1.5, 70);
    this.sparkFx = createTrail('chispas', 26 * SPARK_TRAIL.count, 0.24, 9);
    const stands = standsOf(items, kit?.pieces ?? [], piece => CIRCUIT_KIT.find(p => p.id === piece)?.dims, track);
    // [RV1] Una grada va entera a una altura (las del kit ya traen la suya); su gente, con ella y no con el suelo de cada punto.
    if (relief) for (const stand of stands) stand.z ??= itemBaseHeight(circuitId, { kind: 'grandstand', x: stand.x, y: stand.y }, []);
    this.standList = stands;
    const density = level === 'bajo' ? 0.5 : 1;
    const seats = [...stands.flatMap(stand => crowdSeats(stand, track.points, CROWD_COLORS.length, density)), ...stadiumSeats(kit?.stadium ?? null, CROWD_COLORS.length, density)];
    this.crowd = createCrowd(seats, CROWD_COLORS);
    this.crowdSeatList = seats.map(s => ({ x: s.x, y: s.y, z: s.up, color: CROWD_COLORS[s.color % CROWD_COLORS.length] }));
    this.world.add(this.wetFilmMesh, this.sprayFx, this.sparkFx);
    if (this.crowd && !hasWorld(circuitId)) this.world.add(this.crowd);
  }

  /** [VS2] En cada fotograma: lo mojado que está el asfalto y lo que dejan los coches (agua en mojado; chispas en seco y
   *  a fondo). En calidad baja no hay partículas. */
  private placeAmbience(frame: Frame3D, night: boolean): void {
    const wet = frame.wet ?? null, t = frame.raceTimeSec ?? 0;
    // Tamaño de los puntos: píxeles que mide un metro a un metro de la cámara.
    const pxPerM = this.renderer.domElement.height / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    if (this.crowd) setPointLook(this.crowd, pxPerM, night ? 0.4 : 1);
    if (this.sprayFx) setPointLook(this.sprayFx, pxPerM, 0.22);
    if (this.sparkFx) setPointLook(this.sparkFx, pxPerM, 1);
    if (this.wetFilmMesh) {
      const opacity = wet ? wetFilm(wet.waterMm, wet.rainMmH) : 0;
      this.wetFilmMesh.visible = opacity > 0.01 && !this.look; // [MC] con su mundo, el agua la pinta el propio asfalto
      (this.wetFilmMesh.material as THREE.MeshBasicMaterial).opacity = opacity;
    }
    if (!this.sprayFx || !this.sparkFx) return;
    let spray = 0, sparks = 0;
    if (this.quality !== QUALITY_PROFILES.bajo) for (const car of frame.cars) {
      if (car.status !== 'running' || car.isInPitLane) continue;
      const pose = { id: car.id, x: car.worldX, y: car.worldY, z: this.carHeight(car), angle: car.worldAngle };
      const level = wet ? sprayLevel(car.currentSpeedKmh, wet.depthAt(car.trackT)) : 0;
      if (level > 0) spray = writeTrail(this.sprayFx, spray, trailPoints(pose, t, SPRAY, level), SPRAY_COLOR);
      else if (sparking(car.id, car.currentSpeedKmh, t)) sparks = writeTrail(this.sparkFx, sparks, trailPoints(pose, t, SPARK_TRAIL), SPARK_COLOR);
    }
    finishTrail(this.sprayFx, spray);
    finishTrail(this.sparkFx, sparks);
  }

  private placeSafetyCar(sc: SafetyCarState | null): void {
    const out = !sc || !sc.isDeployed || sc.mode === 'idle' || sc.mode === 'in' || !this.track;
    if (out) { if (this.safetyRoot) this.safetyRoot.visible = false; return; }
    if (!this.safetyModel) { this.loadSafety(); return; }
    const pos = calculateCarWorldPosition({ progress: sc.progress, isInPitLane: Boolean(sc.isInPitLane), lateralOffset: 0 }, this.track!);
    const root = this.safetyRoot!;
    root.visible = true;
    const scPose = { trackT: ((sc.progress % 1) + 1) % 1, isInPitLane: Boolean(sc.isInPitLane), worldX: pos.worldX, worldY: pos.worldY, worldAngle: pos.worldAngle };
    root.position.copy(W(pos.worldX, pos.worldY, this.carHeight(scPose)));
    root.rotation.set(0, -pos.worldAngle, this.pitchAt(scPose), 'YZX');
  }

  /** [MC] En los circuitos con su mundo se carga con el circuito y sale con sus programas hechos: prepararlos al salir paraba la imagen 0,9 s. */
  private loadSafety(): void {
    if (this.safetyRoot) this.world.add(this.safetyRoot);
    if (this.loadingSafety || this.safetyModel) return;
    this.loadingSafety = true;
    loadModel(modelUrl(import.meta.env.BASE_URL, SAFETY_CAR_MODEL.file)).then(async g => {
      if (this.disposed) return;
      dressSafetyCar(g.scene);
      g.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) m.castShadow = true; });
      await this.look?.compile(g.scene, true).catch(() => undefined);
      if (this.disposed) { disposeModel(g.scene); return; }
      g.scene.visible = false;
      this.safetyModel = g;
      this.safetyRoot = g.scene;
      this.world.add(g.scene);
    }).catch(() => { /* sin Safety Car en 3D */ });
  }

  /** [LU7] Para las capturas de revisión: fuerza una animación de la esfera (null, la de la carrera). */
  forceSphere(scene: SphereScene | null): void {
    this.sphereForced = scene;
    if (this.sphereScreen) this.sphereScreen.forced = scene;
  }

  /** [LU7] Dónde está la esfera (metros del juego) y el líder al que mira; null fuera de Las Vegas. */
  sphereAt(): { x: number; y: number; leader: { x: number; y: number } | null } | null {
    if (!this.sphereMesh || !this.sphereScreen) return null;
    const p = new THREE.Vector3().setFromMatrixPosition(this.sphereMesh.matrixWorld);
    return { x: p.x, y: p.z, leader: this.sphereScreen.leaderAt };
  }

  destroy(): void {
    this.disposed = true;
    this.veil?.clear();
    this.look?.dispose(); this.look = null;
    this.surfaces?.dispose(); this.surfaces = null;
    this.finish?.dispose(); this.finish = null;
    this.nightLights?.dispose();
    this.nightLights = null;
    this.sphereScreen?.dispose();
    this.clouds?.dispose();
    this.clouds = null;
    for (const slot of this.cars.values()) { slot.release?.(); if (slot.full) disposeModel(slot.full); }
    if (this.carModel) disposeModel(this.carModel.scene);
    if (this.lodModel) disposeModel(this.lodModel.scene);
    if (this.safetyModel) disposeModel(this.safetyModel.scene);
    if (this.dots) { this.dots.geometry.dispose(); (this.dots.material as THREE.Material).dispose(); }
    this.world.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (Array.isArray(m.material) ? m.material : [m.material]).forEach(x => x.dispose()); } });
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

// ───────────────────────────── Suelo ─────────────────────────────

/** Acumula triángulos con color, en el orden en que se pintan (sin profundidad: el último tapa al anterior). */
class FlatBuilder {
  readonly positions: number[] = [];
  readonly colors: number[] = [];
  /** [CK5] Altura del suelo: si la hay, todo se pega a él (un poco por encima); `level`, para el agua (horizontal). */
  ground: ((x: number, y: number) => number) | null = null;
  level: number | null = null;
  private tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: THREE.Color) {
    if (this.ground && this.level === null) { this.drape(a, b, c, color, 0); return; }
    for (const p of [a, b, c]) { this.positions.push(p.x, this.level ?? p.y, p.z); this.colors.push(color.r, color.g, color.b); }
  }
  /** [RV2] Alturas ya preguntadas (al centímetro): los triángulos vecinos y las capas que van encima comparten puntos. */
  private readonly known = new Map<number, number>();
  private at(x: number, y: number) {
    const key = Math.round(x * 100) * 4194304 + Math.round(y * 100);
    let z = this.known.get(key);
    if (z === undefined) { z = this.ground!(x, y); this.known.set(key, z); }
    return z;
  }
  /** [RV2] Lo que mide un lado que todavía hay que partir (0 si ya se ciñe): más de 10 m, o más de 3 si a la mitad el suelo se le
   * separa 25 cm. Depende solo del lado, así que los dos triángulos que lo comparten lo parten igual. */
  private loose(a: THREE.Vector3, b: THREE.Vector3) {
    const long = Math.hypot(a.x - b.x, a.z - b.z);
    if (long > 10 || long < 3) return long > 10 ? long : 0;
    return Math.abs(this.at((a.x + b.x) / 2, (a.z + b.z) / 2) - (this.at(a.x, a.z) + this.at(b.x, b.z)) / 2) > 0.25 ? long : 0;
  }
  private drape(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, color: THREE.Color, depth: number) {
    const ab = this.loose(a, b), bc = this.loose(b, c), ca = this.loose(c, a), m = Math.max(ab, bc, ca);
    if (m > 0 && depth < 12) {
      if (m === ab) { const k = a.clone().lerp(b, 0.5); this.drape(a, k, c, color, depth + 1); this.drape(k, b, c, color, depth + 1); }
      else if (m === bc) { const k = b.clone().lerp(c, 0.5); this.drape(a, b, k, color, depth + 1); this.drape(a, k, c, color, depth + 1); }
      else { const k = c.clone().lerp(a, 0.5); this.drape(a, b, k, color, depth + 1); this.drape(k, b, c, color, depth + 1); }
      return;
    }
    for (const p of [a, b, c]) { this.positions.push(p.x, this.at(p.x, p.z) + p.y + 0.15, p.z); this.colors.push(color.r, color.g, color.b); }
  }
  fill(points: { x: number; y: number }[], color: THREE.Color, z = 0) {
    if (points.length < 3) return;
    const contour = points.map(p => new THREE.Vector2(p.x, p.y));
    if (THREE.ShapeUtils.isClockWise(contour)) contour.reverse();
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(contour, [])) {
      this.tri(W(contour[a].x, contour[a].y, z), W(contour[b].x, contour[b].y, z), W(contour[c].x, contour[c].y, z), color);
    }
  }
  ribbon(points: { x: number; y: number }[], width: number, color: THREE.Color, closed = false, z = 0) {
    const n = points.length;
    if (n < 2) return;
    const side = points.map((p, i) => {
      const a = points[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const nx = -(b.y - a.y) / len * width / 2, ny = (b.x - a.x) / len * width / 2;
      return [W(p.x + nx, p.y + ny, z), W(p.x - nx, p.y - ny, z)];
    });
    const last = closed ? n : n - 1;
    for (let i = 0; i < last; i++) {
      const [l0, r0] = side[i], [l1, r1] = side[(i + 1) % n];
      this.tri(l0, r0, r1, color); this.tri(l0, r1, l1, color);
    }
  }
  mesh(material: THREE.Material): THREE.Mesh {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    solidNormals(g);
    return new THREE.Mesh(g, material);
  }
}

const col = (hex: string, alpha = 1, under = ASPHALT_DRY) => alpha >= 1 ? new THREE.Color(hex) : new THREE.Color(under).lerp(new THREE.Color(hex), alpha);

/** [PF2] Cambia si las piezas de un coche dan sombra (solo recorre el modelo cuando cambia). */
const castState = new WeakMap<THREE.Object3D, boolean>();
function setCastShadow(root: THREE.Object3D, cast: boolean): void {
  if (castState.get(root) === cast) return;
  castState.set(root, cast);
  root.traverse(o => { if ((o as THREE.Mesh).isMesh) o.castShadow = cast; });
}

/**
 * [RV1] Un modelo que solo da sombra: no pinta ni color ni profundidad, así que no se ve, pero entra en el mapa de sombras.
 * Antes iba en una capa que solo veía la cámara de la sombra; three.js mira la capa con la cámara de la escena, y el coche
 * de cerca se quedaba sin sombra. Cada coche tiene sus materiales, y vuelven a pintar como antes al verse otra vez.
 */
const shadowOnlyState = new WeakMap<THREE.Object3D, boolean>();
function setShadowOnly(root: THREE.Object3D, only: boolean): void {
  if ((shadowOnlyState.get(root) ?? false) === only) return;
  shadowOnlyState.set(root, only);
  root.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of [mesh.material].flat()) {
      const own = (m.userData.write ??= { color: m.colorWrite, depth: m.depthWrite }) as { color: boolean; depth: boolean };
      m.colorWrite = !only && own.color;
      m.depthWrite = !only && own.depth;
    }
  });
}

/** [RV2] Lo que se apoya en el suelo con toda su planta: en cuesta, con zócalo donde el suelo no le llega. */
/** [MC] Mónaco: los cajones van al lado del puerto y los pinta su mundo; los del plano 2D no se pintan debajo. */
const ownBoxes = (circuitId: string) => hasWorld(circuitId) && circuitCharacter(circuitId).pit.harbour === true;
const STANDING = new Set<SceneItem['kind']>(['grandstand', 'building', 'paddock', 'vip', 'landmark', 'wall']);
export const buildGround = (...o: Parameters<typeof groundSteps>): THREE.Object3D => finish(groundSteps(...o));
/** El mismo suelo, por pasos. */
export function* groundSteps(track: TrackDefinition, circuitId: string, infield: { x: number; y: number }[][], water: { x: number; y: number }[][], street: boolean, kit: KitPlacement | null = null, escapes: { points: { x: number; y: number }[] }[] = [], items: SceneItem[] = [], pits: Parameters<typeof pitFloor>[0] = null): Generator<void, THREE.Object3D> {
  yield;
  const b = track.bounds, pad = 3000;
  const flat = new FlatBuilder();
  const layers = getTrackLayers(track, circuitId);
  const { outside, infield: inside } = groundLook(circuitId, street);
  // [CK5] Con relieve, el terreno es una malla con alturas (y su color de dentro y fuera); lo demás se pega encima.
  const relief = reliefFor(circuitId);
  if (relief) flat.ground = relief.groundHeight;
  else {
    flat.fill([{ x: b.minX - pad, y: b.minY - pad }, { x: b.maxX + pad, y: b.minY - pad }, { x: b.maxX + pad, y: b.maxY + pad }, { x: b.minX - pad, y: b.maxY + pad }], col(outside));
    for (const poly of infield) flat.fill(poly, col(inside));
  }
  // [CR2] El carril de superficie y sus líneas no se pintan sobre la zanja del túnel ni en su tramo tapado.
  const tunnel = pitTunnelFor(circuitId), pitGeo = getPitLaneGeometry(track);
  const tunnelShapes = new Set<unknown>(tunnel ? [pitGeo.fastLane, ...pitGeo.fastLaneEdges, ...pitGeo.walls] : []);
  const boxPaint = new Set<unknown>(ownBoxes(circuitId) ? [...pitGeo.boxes.map(q => q.corners), ...pitGeo.walls] : []);
  const shapes: TrackShape[] = layers.shapes;
  // El agua va encima de las bandas anchas de terreno de la pista y debajo de escapatorias, pianos y asfalto.
  const bands = shapes.findIndex(s => !(s.kind === 'stroke' && s.width >= layers.trackWidthM + 10));
  // Escapatorias (23/10/2026): las del escenario 2D se cambian por las de las referencias (grava, asfalto, mixtas o
  // pintadas) y la banda de grava de toda la vuelta desaparece: la grava solo va en las curvas.
  const scenario = getScenario(circuitId);
  const runoffFills = buildScenarioGeometry(track, scenario).runoffPolygons.length, wet: [number, number] = [0, 0];
  shapes.forEach((s, i) => {
    if (i === bands) {
      wet[0] = flat.positions.length;
      for (const poly of water) { if (relief) flat.level = relief.waterLevel(poly) + 0.05; flat.fill(poly, col('#2b6f9e')); flat.level = null; }
      wet[1] = flat.positions.length;
      // [CR4] Escapatorias de asfalto (Mónaco), debajo de la pista y sus pianos.
      for (const e of escapes) flat.fill(e.points, col('#33373f'));
      // [CK3] Con kit, las escapatorias son las suyas (asfalto y luego grava; asfalto pintado en el estadio).
      if (kit) for (const strip of kit.strips) flat.fill(strip.points, col(strip.surface === 'azul' && hasWorld(circuitId) ? '#33496b' : KIT_STRIP_COLORS[strip.surface])); // [MC] El azul vivo parecía agua.
      else paintRunoffs(flat, track, circuitId, runoffZones3d(track, circuitId));
    }
    if (bands >= 0 && i >= bands && i < bands + runoffFills) return;
    if (boxPaint.size && 'points' in s && boxPaint.has(s.points)) return;
    // [RV1] Las bandas anchas del plano 2D (la de grava de toda la vuelta y la oscura, de unos 50 m) no van en la vista 3D: el
    // suelo llega igual hasta la pista. La oscura dejaba una franja casi negra en 13 circuitos; en Mónaco ya se quitaba (CR4).
    if (s.kind === 'stroke' && s.width >= layers.trackWidthM + 10) return;
    if (s.kind === 'fill') { if (!s.mapOnly) flat.fill(s.points, col(s.color, s.alpha ?? 1)); }
    else if (tunnel && tunnelShapes.has(s.points)) for (const run of uncoveredRuns(s.points, tunnel)) flat.ribbon(run, Math.max(s.width, s.hairline ? 0.2 : 0), col(s.color, s.alpha ?? 1));
    else flat.ribbon(s.points, Math.max(s.width, s.hairline ? 0.2 : 0), col(s.color, s.alpha ?? 1), s.closed);
  });
  const o = overpassFor(circuitId);
  if (o) {
    // Bajo el tablero solo debe verse la carretera de abajo: la huella de la de arriba se tapa con el terreno y se
    // repinta encima el tramo de abajo con sus líneas.
    const deck = deckSpan(track, o.upperT);
    const outer = layers.trackWidthM / 2 + SIDE_M + 0.6;
    const edge = (d: number) => deck.map(p => ({ x: p.x + Math.cos(p.angle + Math.PI / 2) * d, y: p.y + Math.sin(p.angle + Math.PI / 2) * d }));
    flat.fill([...edge(-outer), ...edge(outer).reverse()], col(outside));
    const lower = deckSpan(track, o.lowerT, DECK_HALF_M + 15);
    flat.ribbon(lower, layers.trackWidthM, col(ASPHALT_DRY));
    for (const sd of [-1, 1]) {
      const line = lower.map(p => ({ x: p.x + Math.cos(p.angle + Math.PI / 2) * sd * (layers.trackWidthM / 2 - 0.2), y: p.y + Math.sin(p.angle + Math.PI / 2) * sd * (layers.trackWidthM / 2 - 0.2) }));
      flat.ribbon(line, 0.25, col('#ffffff', 0.75));
    }
  }
  yield;
  if (relief) {
    // El terreno escribe profundidad (tapa lo que queda detrás de una loma); la pista y las pinturas, encima, sin escribirla.
    const group = new THREE.Group();
    // [CR4] Mónaco: piedra clara de ciudad en vez de la ladera oscura (revisión del usuario, 04/11/2026); su suelo, en groundLook.ts.
    const monaco = circuitId === 'monaco';
    const terrain = yield* terrainSteps({ track, relief, painted: pits ? flat.positions.concat(pitFloor(pits, relief.groundHeight, apron(pitGeo, track))) : flat.positions, lakes: wet, infield, harbour: monaco ? water : [], standing: items.filter(it => STANDING.has(it.kind)).map(it => ({ x: it.x, y: it.y, heading: it.heading, length: it.length, width: it.width, z: itemBaseHeight(circuitId, it, water) - (it.sunk ?? 0), dig: it.kind === 'grandstand' })), wallSlope: WALL_SLOPE, colors: { outside, inside, wall: monaco ? '#b3a993' : street ? '#8b8a85' : '#7a7062', plinth: monaco ? '#b3a993' : '#a19d93', glow: monaco ? '#3a362f' : undefined } });
    terrain.renderOrder = -11;
    const decals = flat.mesh(new THREE.MeshLambertMaterial({ vertexColors: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
    decals.renderOrder = -10;
    decals.receiveShadow = true;
    group.add(terrain, decals);
    return group;
  }
  const mesh = flat.mesh(new THREE.MeshLambertMaterial({ vertexColors: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
  mesh.renderOrder = -10;
  mesh.receiveShadow = true;
  return mesh;
}

/** [CR3] Franjas de suelo del kit con el material de su pieza del modelo de Montreal: la grava y el asfalto pintado de
 *  verde del estadio. La textura se repite cada 5 m. */
async function buildKitSurfaces(kit: KitPlacement, base: string, circuitId: string): Promise<THREE.Group | null> {
  const group = new THREE.Group();
  group.name = 'kit-suelos';
  const relief = reliefFor(circuitId);
  for (const [surface, piece] of [['grava', 'grava'], ['verde', 'escapatoria']] as const) {
    const strips = kit.strips.filter(st => st.surface === surface && st.points.length >= 3);
    const def = CIRCUIT_KIT.find(p => p.id === piece);
    if (!strips.length || !def) continue;
    const gltf = await loadModel(modelUrl(base, def.file)).catch(() => null);
    let source: THREE.MeshStandardMaterial | null = null;
    gltf?.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && !source) source = m.material as THREE.MeshStandardMaterial; });
    if (!source) continue;
    const flat = new FlatBuilder(), pos = flat.positions, uv: number[] = [];
    if (relief) flat.ground = relief.groundHeight;
    for (const st of strips) flat.fill(st.points, new THREE.Color(), 0.03);
    for (let k = 0; k < pos.length; k += 3) uv.push(pos[k] / 5, pos[k + 2] / 5);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    solidNormals(geometry);
    const material = (source as THREE.MeshStandardMaterial).clone();
    material.side = THREE.DoubleSide; material.depthWrite = false;
    material.polygonOffset = true; material.polygonOffsetFactor = -3; material.polygonOffsetUnits = -6;
    if (!relief) material.depthTest = false;
    const mesh = new THREE.Mesh(geometry, material);
    mesh.renderOrder = -9; mesh.receiveShadow = true; mesh.name = `kit-suelo:${piece}`;
    group.add(mesh);
  }
  return group.children.length ? group : null;
}

/** Muros, guardarraíles y muro del pit como paredes de verdad (proyectan sombra). */
/** Puntos del eje a ±`halfM` metros de la fracción `t` (por defecto, el tablero del puente). */
function deckSpan(track: TrackDefinition, t: number, halfM = DECK_HALF_M) {
  const pts = track.points, n = pts.length, spacing = (track.lapLengthMeters || n) / n;
  const center = Math.round(t * n), half = Math.round(halfM / spacing);
  return Array.from({ length: 2 * half + 1 }, (_, k) => pts[((center - half + k) % n + n) % n]);
}

/** [CR4] Carteles de metros que faltan para la curva (Mónaco): blancos con la cifra en negro, pegados a la cara de la
 * pared de la derecha (paralelos a ella, mirando a la pista), por encima del guardarraíl. Una llamada de dibujo por cartel (son cuatro). */
function buildDistanceBoards(boards: { x: number; y: number; heading: number; label: string }[], circuitId: string): THREE.Group {
  const relief = reliefFor(circuitId), group = new THREE.Group();
  group.name = 'carteles-metros';
  for (const b of boards) {
    const canvas = document.createElement('canvas');
    canvas.width = 192; canvas.height = 128;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#f4f4f0'; ctx.fillRect(0, 0, 192, 128);
    ctx.strokeStyle = '#1b1b1b'; ctx.lineWidth = 8; ctx.strokeRect(4, 4, 184, 120);
    ctx.fillStyle = '#111'; ctx.font = "800 84px 'Barlow Condensed', 'Arial Black', sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(b.label, 96, 68, 172);
    const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.2), new THREE.MeshLambertMaterial({ map: tex }));
    mesh.position.copy(W(b.x, b.y, (relief ? relief.groundHeight(b.x, b.y) : 0) + 2.1));
    mesh.rotation.y = Math.atan2(Math.sin(b.heading), -Math.cos(b.heading));
    group.add(mesh);
  }
  return group;
}

/** Barrera TecPro: bloques de 1,2 m de alto con el panel del patrocinador por las dos caras. */
function buildTecpro(b: SceneBarrier): THREE.Mesh {
  const h = 1.2, thick = b.width || 1.2, panel = 6;
  const pos: number[] = [], uv: number[] = [];
  let run = 0;
  for (let i = 0; i + 1 < b.points.length; i++) {
    const a = b.points[i], c = b.points[i + 1], len = Math.hypot(c.x - a.x, c.y - a.y);
    if (len < 1e-3) continue;
    const nx = -(c.y - a.y) / len * thick / 2, ny = (c.x - a.x) / len * thick / 2;
    const u0 = run / panel, u1 = (run + len) / panel;
    run += len;
    for (const sd of [1, -1]) {
      const p0 = W(a.x + nx * sd, a.y + ny * sd, 0), p1 = W(c.x + nx * sd, c.y + ny * sd, 0);
      const q0 = p0.clone().setY(h), q1 = p1.clone().setY(h);
      // Por la otra cara el panel se lee al revés si no se invierte el sentido de la textura.
      const a0 = sd > 0 ? u0 : -u0, a1 = sd > 0 ? u1 : -u1;
      for (const [p, u, v] of [[p0, a0, 0], [p1, a1, 0], [q1, a1, 1], [p0, a0, 0], [q1, a1, 1], [q0, a0, 1]] as const) { pos.push(p.x, p.y, p.z); uv.push(u, v); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  solidNormals(g);
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: sponsorTexture(b.sponsor ?? 'Pirulí'), side: THREE.DoubleSide }));
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}

function buildWalls(track: TrackDefinition, circuitId: string, barriers: SceneBarrier[]): THREE.Group {
  const pit = getPitLaneGeometry(track);
  const relief = reliefFor(circuitId);
  const positions: number[] = [], colors: number[] = [];
  // Bajo el tablero de un puente, los muros de la carretera de arriba no van a ras de suelo (ya los lleva el puente).
  const o = overpassFor(circuitId);
  const deck = o ? deckSpan(track, o.upperT, DECK_HALF_M + 4) : [];
  const reach = (track.trackWidthMeters || 12) / 2 + SIDE_M + 3;
  const underDeck = (a: { x: number; y: number }, b: { x: number; y: number }, len: number) => {
    if (!deck.length) return false;
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    for (const p of deck) {
      if (Math.hypot(p.x - mx, p.y - my) > reach) continue;
      const along = Math.abs(((b.x - a.x) * Math.cos(p.angle) + (b.y - a.y) * Math.sin(p.angle)) / len);
      if (along > 0.8) return true;
    }
    return false;
  };
  const wall = (pts: { x: number; y: number }[], h: number, thick: number, color: string) => {
    const c = new THREE.Color(color);
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = pts[i], b = pts[i + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 1e-3 || underDeck(a, b, len)) continue;
      const nx = -(b.y - a.y) / len * thick / 2, ny = (b.x - a.x) / len * thick / 2;
      const gz = (x: number, y: number) => (relief ? relief.groundHeight(x, y) : 0);
      const q = [W(a.x + nx, a.y + ny, gz(a.x + nx, a.y + ny)), W(b.x + nx, b.y + ny, gz(b.x + nx, b.y + ny)), W(b.x - nx, b.y - ny, gz(b.x - nx, b.y - ny)), W(a.x - nx, a.y - ny, gz(a.x - nx, a.y - ny))];
      const up = q.map(p => p.clone().setY(p.y + h));
      const quads = [[q[0], q[1], up[1], up[0]], [q[2], q[3], up[3], up[2]], [up[0], up[1], up[2], up[3]]];
      for (const [p0, p1, p2, p3] of quads) for (const p of [p0, p1, p2, p0, p2, p3]) { positions.push(p.x, p.y, p.z); colors.push(c.r, c.g, c.b); }
    }
  };
  for (const barrier of barriers) if (barrier.kind !== 'tecpro') wall(barrier.points, barrier.kind === 'armco' ? 0.8 : 1.1, Math.max(0.4, barrier.width), barrier.color);
  const tunnel = pitTunnelFor(circuitId);
  for (const w of pit.walls) for (const run of tunnel ? uncoveredRuns(w, tunnel) : [w]) wall(run, 1.0, pit.wallWidth, '#aeb9c8');
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  solidNormals(g);
  const mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  mesh.castShadow = true; mesh.receiveShadow = true;
  const group = new THREE.Group();
  group.add(mesh);
  for (const b of barriers) if (b.kind === 'tecpro') group.add(buildTecpro(b));
  return group;
}

/**
 * [CR4] Túnel de la pista (Mónaco): muros, bóveda achaflanada y losa sobre la pista, con la ladera encima a los dos
 * lados, un dintel y unas aletas en cada boca y una línea de luces en el techo. La losa da sombra y tapa los coches
 * desde arriba. Dos llamadas de dibujo: la estructura y las luces.
 */
function buildRoadTunnel(t: RoadTunnel, track: TrackDefinition, circuitId: string, base = ''): THREE.Group {
  const group = new THREE.Group();
  const relief = reliefFor(circuitId), pts = track.points, n = pts.length, half = (track.trackWidthMeters || 12) / 2;
  const hw = half + 1.5, C = t.clearanceM, SLAB = 0.8, MOUND = 13;
  const h = (i: number) => (relief ? relief.trackHeight(i / n) : 0);
  const normal = (i: number) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: -(b.y - a.y) / l, y: (b.x - a.x) / l }; };
  const off = (i: number, d: number) => { const nn = normal(i); return { x: pts[i].x + nn.x * d, y: pts[i].y + nn.y * d }; };
  const at = (i: number, d: number, z: number) => { const p = off(i, d); return W(p.x, p.y, z); };
  const ground = (i: number, d: number) => { const p = off(i, d); return relief ? relief.groundHeight(p.x, p.y) : 0; };
  const pos: number[] = [], colors: number[] = [];
  const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, color: string) => {
    const cc = new THREE.Color(color);
    for (const p of [a, b, c, a, c, d]) { pos.push(p.x, p.y, p.z); colors.push(cc.r, cc.g, cc.b); }
  };
  for (let i = t.first; i < t.last; i++) {
    const j = i + 1, hi = h(i), hj = h(j);
    for (const sd of [-1, 1]) {
      // [CR4] Del lado del mar no hay muro ni ladera: van los arcos (arches), por los que se ve el exterior.
      if (sd === t.seaSide) continue;
      // Muro, chaflán de la bóveda y, por fuera, la ladera que baja de la losa al suelo.
      quad(at(i, sd * hw, hi), at(j, sd * hw, hj), at(j, sd * hw, hj + C - 0.8), at(i, sd * hw, hi + C - 0.8), '#4a4d52');
      quad(at(i, sd * hw, hi + C - 0.8), at(j, sd * hw, hj + C - 0.8), at(j, sd * (hw - 1.5), hj + C), at(i, sd * (hw - 1.5), hi + C), '#3e4146');
      quad(at(i, sd * (hw + 1), hi + C + SLAB), at(j, sd * (hw + 1), hj + C + SLAB), at(j, sd * (hw + 1 + MOUND), ground(j, sd * (hw + 1 + MOUND))), at(i, sd * (hw + 1 + MOUND), ground(i, sd * (hw + 1 + MOUND))), '#5d6066');
    }
    // Techo por dentro y losa por fuera.
    quad(at(i, -(hw - 1.5), hi + C), at(j, -(hw - 1.5), hj + C), at(j, hw - 1.5, hj + C), at(i, hw - 1.5, hi + C), '#2f3236');
    quad(at(i, -(hw + 1), hi + C + SLAB), at(j, -(hw + 1), hj + C + SLAB), at(j, hw + 1, hj + C + SLAB), at(i, hw + 1, hi + C + SLAB), '#6a6d72');
  }
  // Bocas: dintel sobre la entrada y aletas de hormigón que cierran la ladera.
  for (const i of [t.first, t.last]) {
    const hi = h(i);
    quad(at(i, -(hw + 1), hi + C - 0.8), at(i, hw + 1, hi + C - 0.8), at(i, hw + 1, hi + C + SLAB), at(i, -(hw + 1), hi + C + SLAB), '#8d8a83');
    for (const sd of [-1, 1]) if (sd !== t.seaSide) quad(at(i, sd * hw, hi), at(i, sd * hw, hi + C + SLAB), at(i, sd * (hw + 1 + MOUND), ground(i, sd * (hw + 1 + MOUND)) + 0.2), at(i, sd * (hw + 1 + MOUND), ground(i, sd * (hw + 1 + MOUND))), '#7d7a73');
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  solidNormals(g);
  const structure = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  structure.castShadow = true; structure.receiveShadow = true;
  // Luces del techo: una cada 20 m, en el centro.
  const lights: number[] = [];
  for (let k = 0; k < t.lights; k++) {
    const i = Math.round(t.first + (t.last - t.first) * (k + 0.5) / t.lights), hi = h(i) + C - 0.05;
    const nn = normal(i), tx = -nn.y, ty = nn.x, c = pts[i];
    const corner = (u: number, v: number) => W(c.x + tx * u + nn.x * v, c.y + ty * u + nn.y * v, hi);
    for (const p of [corner(-0.8, -0.25), corner(0.8, -0.25), corner(0.8, 0.25), corner(-0.8, -0.25), corner(0.8, 0.25), corner(-0.8, 0.25)]) lights.push(p.x, p.y, p.z);
  }
  const lg = new THREE.BufferGeometry();
  lg.setAttribute('position', new THREE.Float32BufferAttribute(lights, 3));
  const lamps = new THREE.Mesh(lg, new THREE.MeshBasicMaterial({ color: '#fff3c4', side: THREE.DoubleSide }));
  group.add(structure, lamps);
  // [CR4] Arcos al mar: un módulo de 20 m (models/kit/arcada_tunel.glb, hecho en Blender) por cada uno de `arches`, en el
  // muro del lado del mar, apoyado en la pista y siguiendo su dirección. Una malla instanciada: una llamada de dibujo.
  loadModel(modelUrl(base, 'models/kit/arcada_tunel.glb')).then(gltf => {
    gltf.scene.updateMatrixWorld(true);
    gltf.scene.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const inst = new THREE.InstancedMesh(mesh.geometry, mesh.material as THREE.Material, t.arches.length);
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
      t.arches.forEach((arch, k) => {
        const a = pts[Math.max(0, arch.i - 3)], b = pts[Math.min(n - 1, arch.i + 3)], heading = Math.atan2(b.y - a.y, b.x - a.x);
        const p = off(arch.i, t.seaSide * (hw + 0.6));
        q.setFromAxisAngle(up, -heading);
        inst.setMatrixAt(k, m.compose(W(p.x, p.y, h(arch.i)), q, one).multiply(mesh.matrixWorld));
      });
      inst.instanceMatrix.needsUpdate = true; inst.computeBoundingSphere();
      inst.castShadow = true; inst.receiveShadow = true; inst.name = 'tunel:arcos';
      group.add(inst);
    });
  }).catch(() => { /* sin la pieza: el lado del mar queda abierto */ });
  return group;
}

/** [CR2] Tramos de una línea del pit lane que quedan fuera de la zanja y del tramo tapado (covered) del túnel. */
function uncoveredRuns(points: { x: number; y: number }[], tunnel: PitTunnel): { x: number; y: number }[][] {
  const runs: { x: number; y: number }[][] = [];
  let run: { x: number; y: number }[] = [];
  for (const p of points) {
    if (tunnel.inSpan(p)) { if (run.length > 1) runs.push(run); run = []; }
    else run.push(p);
  }
  if (run.length > 1) runs.push(run);
  return runs;
}

/**
 * [CR2] Túnel del pit lane (Yas Marina): zanja con suelo de asfalto y muros de hormigón en las rampas, techo y bocas en
 * el tramo tapado. Un tapón invisible a ras de suelo (solo profundidad) a los lados y sobre el tramo tapado esconde lo
 * que queda bajo tierra: la pista se sigue viendo encima y los coches del túnel desaparecen bajo ella.
 */
/**
 * [CR5] Paneles de LED de la cubierta del hotel de Yas Marina: un rombo por celda de la malla (canopyPanels), todos en
 * una sola llamada de dibujo; el color de cada uno lo pone `render` con panelColor. Sin luz propia del material (se
 * ven encendidos) y por las dos caras (se miran desde abajo, desde la pista).
 */
function buildCanopyPanels(): THREE.InstancedMesh {
  const panels = canopyPanels();
  const geo = new THREE.PlaneGeometry(1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide, toneMapped: false, transparent: true, opacity: 0.92 });
  const mesh = new THREE.InstancedMesh(geo, mat, panels.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  panels.forEach((p, i) => {
    q.setFromAxisAngle(up, -p.heading);
    m.compose(W(p.x, p.y, p.z - 0.05), q, new THREE.Vector3(p.size, 1, p.size));
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, new THREE.Color('#3050ff'));
  });
  mesh.name = 'cubierta-led';
  mesh.frustumCulled = false;
  return mesh;
}

function buildPitTunnel(t: PitTunnel): THREE.Group {
  const group = new THREE.Group();
  const [first, last] = t.span, [c0, c1] = t.covered, hw = t.laneWidth / 2 + 1, lane = t.lane;
  const normal = (k: number) => { const a = lane[Math.max(0, k - 1)], b = lane[Math.min(lane.length - 1, k + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: -(b.y - a.y) / l, y: (b.x - a.x) / l }; };
  const at = (k: number, d: number, z: number) => { const nn = normal(k); return W(lane[k].x + nn.x * d, lane[k].y + nn.y * d, z); };
  const pos: number[] = [], colors: number[] = [];
  const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, color: string) => {
    const cc = new THREE.Color(color);
    for (const p of [a, b, c, a, c, d]) { pos.push(p.x, p.y, p.z); colors.push(cc.r, cc.g, cc.b); }
  };
  const lo = Math.max(0, first - 1), hi = Math.min(lane.length - 1, last + 1), h = (k: number) => t.laneHeights[k];
  for (let k = lo; k < hi; k++) {
    // Suelo del carril con sus bordes blancos.
    quad(at(k, -hw, h(k) + 0.02), at(k + 1, -hw, h(k + 1) + 0.02), at(k + 1, hw, h(k + 1) + 0.02), at(k, hw, h(k) + 0.02), ASPHALT_DRY);
    for (const sd of [-1, 1]) {
      const e = sd * (t.laneWidth / 2 - 0.2);
      quad(at(k, e - 0.1, h(k) + 0.04), at(k + 1, e - 0.1, h(k + 1) + 0.04), at(k + 1, e + 0.1, h(k + 1) + 0.04), at(k, e + 0.1, h(k) + 0.04), '#d9dde5');
      // Muros de la zanja con pretil; el pretil baja con la rampa hasta el suelo (si no, al final de la rampa el carril
      // parece una plataforma levantada). Bajo la losa, solo hasta el techo: la pista va encima.
      const covered = k >= c0 - 2 && k < c1 + 2;
      const top = (kk: number) => (covered ? -0.6 : Math.min(0.9, Math.max(0, -h(kk) * 0.4)));
      if (top(k) - h(k) > 0.05 || top(k + 1) - h(k + 1) > 0.05) quad(at(k, sd * hw, h(k)), at(k + 1, sd * hw, h(k + 1)), at(k + 1, sd * hw, top(k + 1)), at(k, sd * hw, top(k)), '#a9adb3');
    }
    // Techo del tramo tapado (la losa que lleva la pista).
    if (k >= c0 - 2 && k < c1 + 2) quad(at(k, -hw, -0.6), at(k + 1, -hw, -0.6), at(k + 1, hw, -0.6), at(k, hw, -0.6), '#3a3e45');
  }
  // Bocas: el dintel de hormigón sobre la entrada y la salida del tramo tapado.
  for (const k of [Math.max(0, c0 - 2), Math.min(lane.length - 1, c1 + 2)]) quad(at(k, -hw - 1.5, -0.6), at(k, hw + 1.5, -0.6), at(k, hw + 1.5, 0.9), at(k, -hw - 1.5, 0.9), '#8f949b');
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  solidNormals(g);
  const trench = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  trench.receiveShadow = true;
  // Tapón invisible: a los lados de la zanja (40 m) y sobre el tramo tapado, justo bajo el suelo.
  const plug: number[] = [];
  const push = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => { for (const p of [a, b, c, a, c, d]) plug.push(p.x, p.y, p.z); };
  // Cada banda llega hasta 40 m, pero se para antes de la otra rampa: el carril da la vuelta y la rampa de subida corre
  // al lado de la de bajada, y el tapón de una no puede tapar la zanja de la otra.
  const open = (q: THREE.Vector3, k: number) => { for (let j = lo; j <= hi; j++) if (Math.abs(j - k) > 12 && Math.hypot(lane[j].x - q.x, lane[j].y - q.z) < hw + 0.5) return false; return true; };
  const reach = (k: number, sd: number) => { let d = hw; while (d < hw + 40 && open(at(k, sd * (d + 1), 0), k)) d += 1; return d; };
  const bands = Array.from({ length: hi - lo + 1 }, (_, i) => ({ [-1]: reach(lo + i, -1), [1]: reach(lo + i, 1) }) as Record<number, number>);
  for (let k = lo; k < hi; k++) {
    for (const sd of [-1, 1]) { const d0 = bands[k - lo][sd], d1 = bands[k + 1 - lo][sd]; if (d0 > hw + 0.5 && d1 > hw + 0.5) push(at(k, sd * hw, -0.05), at(k + 1, sd * hw, -0.05), at(k + 1, sd * d1, -0.05), at(k, sd * d0, -0.05)); }
    if (k >= c0 - 2 && k < c1 + 2) push(at(k, -hw, -0.05), at(k + 1, -hw, -0.05), at(k + 1, hw, -0.05), at(k, hw, -0.05));
  }
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute(plug, 3));
  const occluder = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }));
  occluder.renderOrder = -9;
  group.add(occluder, trench);
  return group;
}

/** Suzuka: la carretera de arriba como rampa maciza, tablero sobre la de abajo, pretiles y pilas. */
function buildElevatedRoad(track: TrackDefinition, o: { upperT: number }, circuitId: string): THREE.Group {
  const relief = reliefFor(circuitId);
  const group = new THREE.Group();
  const pts = track.points, n = pts.length, lap = track.lapLengthMeters || n;
  const spacing = lap / n, width = track.trackWidthMeters || 12;
  const center = Math.round(o.upperT * n), half = Math.round(DECK_HALF_M / spacing), ramp = Math.round(RAMP_M / spacing);
  const span: { x: number; y: number; angle: number; h: number; deck: boolean; g: number; m: number }[] = [];
  for (let k = -half - ramp; k <= half + ramp; k++) {
    const p = pts[((center + k) % n + n) % n];
    const d = Math.abs(k) - half;
    const idx = ((center + k) % n + n) % n;
    span.push({ x: p.x, y: p.y, angle: p.angle, h: d <= 0 ? DECK_HEIGHT_M : DECK_HEIGHT_M * Math.max(0, 1 - d / ramp), deck: d <= 0, g: relief ? relief.trackHeight(idx / n) : 0, m: idx * spacing });
  }
  const outer = width / 2 + SIDE_M;
  const add = (positions: number[], color: string, opts: { cast?: boolean; double?: boolean } = {}): THREE.Mesh => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    solidNormals(g);
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
    m.castShadow = opts.cast ?? true; m.receiveShadow = true;
    group.add(m);
    return m;
  };
  const at = (s: typeof span[number], d: number, z: number) => W(s.x + Math.cos(s.angle + Math.PI / 2) * d, s.y + Math.sin(s.angle + Math.PI / 2) * d, z + s.g);
  const quad = (out: number[], a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => { for (const p of [a, b, c, a, c, d]) out.push(p.x, p.y, p.z); };
  const road: number[] = [], sides: number[] = [], lines: number[] = [], rails: number[] = [], where: number[] = [];
  // Todo mira hacia arriba: del revés, la calzada quedaba dentro de su propia sombra (negra y a rayas).
  for (let i = 0; i + 1 < span.length; i++) {
    const s0 = span[i], s1 = span[i + 1];
    const z0 = s0.h + 0.02, z1 = s1.h + 0.02;
    quad(road, at(s0, width / 2, z0), at(s1, width / 2, z1), at(s1, -width / 2, z1), at(s0, -width / 2, z0));
    for (const [s, d] of [[s0, 1], [s1, 1], [s1, -1], [s0, 1], [s1, -1], [s0, -1]] as const) where.push(s.m, d * width / 2, 1);
    quad(sides, at(s0, -width / 2, z0), at(s1, -width / 2, z1), at(s1, -outer, z1), at(s0, -outer, z0));
    quad(sides, at(s0, outer, z0), at(s1, outer, z1), at(s1, width / 2, z1), at(s0, width / 2, z0));
    for (const sd of [-1, 1]) {
      const e = sd * (width / 2 - 0.25);
      quad(lines, at(s0, e + 0.12, z0 + 0.01), at(s1, e + 0.12, z1 + 0.01), at(s1, e - 0.12, z1 + 0.01), at(s0, e - 0.12, z0 + 0.01));
      // Pretil (pared de 1 m) y, en las rampas, el muro hasta el suelo; bajo el tablero, solo el canto de 1 m.
      const foot = (s: typeof span[number]) => { const p = at(s, sd * outer, 0); return relief ? Math.min(0, relief.groundHeight(p.x, p.z) - s.g) - 0.3 : 0; };
      const base0 = s0.deck && s1.deck ? s0.h - 1 : foot(s0), base1 = s0.deck && s1.deck ? s1.h - 1 : foot(s1);
      quad(rails, at(s0, sd * outer, base0), at(s1, sd * outer, base1), at(s1, sd * outer, z1 + 1), at(s0, sd * outer, z0 + 1));
    }
  }
  // Bajo el tablero: losa inferior.
  const deck = span.filter(s => s.deck);
  for (let i = 0; i + 1 < deck.length; i++) quad(sides, at(deck[i], -outer, deck[i].h - 1), at(deck[i + 1], -outer, deck[i + 1].h - 1), at(deck[i + 1], outer, deck[i + 1].h - 1), at(deck[i], outer, deck[i].h - 1));
  // [MC] Con su mundo es el mismo asfalto que el resto de la vuelta: cada vértice sabe su metro y su lado (abajo pasa otra pista).
  const top = add(road, '#ffffff'), tone = new THREE.Color(ASPHALT_DRY);
  top.name = 'cruce-pista'; (top.material as THREE.MeshLambertMaterial).vertexColors = true;
  top.geometry.setAttribute('color', new THREE.Float32BufferAttribute(road.map((_, i) => [tone.r, tone.g, tone.b][i % 3]), 3));
  top.geometry.setAttribute('aRoad', new THREE.Float32BufferAttribute(where, 3));
  add(sides, '#6b717c', { double: true });
  add(lines, '#e8e8e8', { cast: false });
  add(rails, '#9aa1ab', { double: true });
  return group;
}

// ───────────────────────────── Escenario ─────────────────────────────

/**
 * [PF2] Escenario con instancias: lo repetido va en InstancedMesh, un grupo por modelo, variante y trozo de unos 250 m
 * (`planInstances`), con la misma posición, tamaño y giro que tenía cada objeto suelto (`itemTransform`); lo único
 * sigue siendo una copia del modelo. Así el escenario pasa de una llamada de dibujo por pieza de cada objeto a una por
 * pieza de cada grupo, y three descarta los trozos que no se ven.
 */

/** [CR6] `cheap` (calidad media y baja): los árboles y palmeras no echan sombra (en Marina Bay ya son 190, los de OpenStreetMap). */
async function buildScenery(items: SceneItem[], track: TrackDefinition, base: string, circuitId: string, water: { x: number; y: number }[][] = [], cheap = false): Promise<THREE.Group> {
  const relief = reliefFor(circuitId);
  const group = new THREE.Group();
  const models = [...new Set(items.map(it => it.model))];
  const loaded = new Map<string, { scene: THREE.Object3D; size: THREE.Vector3 }>();
  await Promise.all(models.map(async m => {
    try {
      const gltf = await loadModel(modelUrl(base, `models/scenery/${m}.glb`));
      gltf.scene.updateMatrixWorld(true);
      const size = new THREE.Box3().setFromObject(gltf.scene).getSize(new THREE.Vector3());
      loaded.set(m, { scene: gltf.scene, size });
    } catch { /* sin ese modelo: se salta */ }
  }));
  const tinted = new Map<string, THREE.Material>();
  let sphere: SphereScreen | null = null;
  /** Material de una pieza para la variante del objeto (panel con su patrocinador o pieza teñida). */
  const materialFor = (it: SceneItem, mat: THREE.Material): THREE.Material => {
    const named = mat as THREE.MeshStandardMaterial;
    // [LU7] La parte luminosa de la esfera de Las Vegas es una pantalla de 360° (el mismo objeto, otro material).
    if (it.model === 'esfera' && named.name === 'led') {
      sphere ??= new SphereScreen();
      return sphere.material;
    }
    if (it.sponsor && named.name === 'panel') {
      const key = `panel|${it.sponsor}`;
      if (!tinted.has(key)) tinted.set(key, new THREE.MeshLambertMaterial({ map: sponsorTexture(it.sponsor) }));
      return tinted.get(key)!;
    }
    if (it.tint && named.name === 'tint') {
      const key = `${it.model}|${it.tint}`;
      if (!tinted.has(key)) { const m = named.clone(); m.color.set(it.tint); tinted.set(key, m); }
      return tinted.get(key)!;
    }
    return mat;
  };
  const matrixOf = (it: SceneItem, size: THREE.Vector3) => {
    const t = itemTransform(it, size, track);
    return new THREE.Matrix4().compose(W(t.x, t.y, (relief ? itemBaseHeight(circuitId, { kind: it.kind, x: t.x, y: t.y }, water) : 0) - (it.sunk ?? 0)), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -t.heading), new THREE.Vector3(t.sx, t.sy, t.sz));
  };
  const plan = planInstances(items);
  for (const it of plan.singles) {
    const model = loaded.get(it.model);
    if (!model) continue;
    const root = model.scene.clone(true);
    root.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = !(cheap && it.kind === 'tree'); mesh.receiveShadow = true;
      // [LU7] La base de un modelo hundido (la Esfera) queda bajo tierra: fuera, que el suelo no la tapa.
      if (it.sunk && (mesh.material as THREE.Material).name === 'base') mesh.visible = false;
      mesh.material = materialFor(it, mesh.material as THREE.Material);
    });
    root.matrixAutoUpdate = false;
    root.matrix.copy(matrixOf(it, model.size));
    group.add(root);
  }
  for (const g of plan.groups) {
    const model = loaded.get(g.model);
    if (!model) continue;
    const placed = g.items.map(it => matrixOf(it, model.size));
    model.scene.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      // La pieza dentro del modelo (los glb del escenario tienen un solo nodo, pero por si acaso).
      const local = mesh.matrixWorld;
      const instanced = new THREE.InstancedMesh(mesh.geometry, materialFor(g.items[0], mesh.material as THREE.Material), placed.length);
      const m = new THREE.Matrix4();
      placed.forEach((at, i) => instanced.setMatrixAt(i, m.multiplyMatrices(at, local)));
      instanced.instanceMatrix.needsUpdate = true;
      instanced.computeBoundingSphere();
      instanced.castShadow = !(cheap && g.items[0].kind === 'tree'); instanced.receiveShadow = true;
      group.add(instanced);
    });
  }
  group.userData.sphereScreen = sphere;
  return group;
}

// ───────────────────────────── Escapatorias, boxes y focos (23/10/2026) ─────────────────────────────

/** Escapatorias de cada zona del escenario con su superficie real: tiras del borde del piano al final de la zona. */
function paintRunoffs(flat: FlatBuilder, track: TrackDefinition, circuitId: string,
  zones: { startT: number; endT: number; side: string; widthMultiplier: number }[]) {
  if (RUNOFF_LOOK[circuitId]?.kind === 'ninguna') return;
  const pts = track.points, n = pts.length, lap = track.lapLengthMeters || n * 2, half = (track.trackWidthMeters || 12) / 2;
  const inner = half + KERB_WIDTH;
  for (const zone of zones) {
    const span = ((zone.endT - zone.startT) + 1) % 1 || 1;
    const steps = Math.max(2, Math.round(span * lap / 3));
    const outer = half + 18 * zone.widthMultiplier;
    const sides = zone.side === 'both' ? [1, -1] : [zone.side === 'left' ? 1 : -1];
    for (const side of sides) {
      const edge = (k: number, d: number) => {
        const p = pts[Math.floor((((zone.startT + span * k / steps) % 1) + 1) % 1 * n) % n];
        return { x: p.x + Math.cos(p.angle + Math.PI / 2) * d * side, y: p.y + Math.sin(p.angle + Math.PI / 2) * d * side };
      };
      for (let k = 0; k < steps; k++) {
        const color = runoffColor(circuitId, (k + 0.5) / steps, Math.floor(k * 3 / 6));
        if (!color) continue;
        flat.fill([edge(k, inner), edge(k + 1, inner), edge(k + 1, outer), edge(k, outer)], col(color));
      }
    }
  }
}

let garageTexture: THREE.CanvasTexture | null = null;
/** Portones de los garajes con la franja de color de cada equipo; diez garajes por cada repetición. */
function garageTextureOf(): THREE.CanvasTexture {
  if (garageTexture) return garageTexture;
  const team = ['#ff8000', '#1e41ff', '#e8002d', '#27f4d2', '#229971', '#64c4ff', '#6692ff', '#b6babd', '#0093cc', '#52e252'];
  const canvas = document.createElement('canvas');
  canvas.width = 1280; canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#e4e7eb'; ctx.fillRect(0, 0, 1280, 96);
  for (let k = 0; k < 10; k++) {
    const x = k * 128;
    ctx.fillStyle = '#2a2e35'; ctx.fillRect(x + 12, 22, 104, 74);
    ctx.fillStyle = 'rgba(255,255,255,0.08)'; for (let y = 30; y < 96; y += 8) ctx.fillRect(x + 12, y, 104, 1);
    ctx.fillStyle = team[k]; ctx.fillRect(x + 12, 8, 104, 10);
  }
  garageTexture = new THREE.CanvasTexture(canvas);
  garageTexture.wrapS = THREE.RepeatWrapping;
  garageTexture.colorSpace = THREE.SRGBColorSpace;
  return garageTexture;
}

/** Edificio de boxes continuo: garajes abajo, planta acristalada encima, cubierta que vuela hacia el carril. */
function buildPitBuildingMesh(pb: PitBuilding, circuitId: string): THREE.Group {
  const group = new THREE.Group();
  const pts = pb.points, n = pts.length, half = pb.depth / 2, f = pb.front;
  const relief = reliefFor(circuitId), ground = (p: { x: number; y: number }) => (relief ? relief.groundHeight(p.x, p.y) : 0);
  const normals = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: -(b.y - a.y) / l, y: (b.x - a.x) / l };
  });
  // [RV2] Los garajes van a la altura del suelo que tienen delante (antes, a la del centro del edificio: en cuesta quedaban hundidos); el
  // muro de atrás y los testeros bajan hasta el suelo.
  const under = (i: number, d: number) => ground({ x: pts[i].x + normals[i].x * d * f, y: pts[i].y + normals[i].y * d * f });
  const base = pts.map((_, i) => under(i, half)), foot = pts.map((_, i) => Math.min(0, under(i, -half) - base[i], under(i, 0) - base[i]) - 0.2);
  const off = (i: number, d: number, z: number) => W(pts[i].x + normals[i].x * d * f, pts[i].y + normals[i].y * d * f, z + base[i]);
  const run: number[] = [0];
  for (let i = 1; i < n; i++) run.push(run[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const make = (build: (pos: number[], uv: number[]) => void, material: THREE.Material) => {
    const pos: number[] = [], uv: number[] = [];
    build(pos, uv);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (uv.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    solidNormals(g);
    const mesh = new THREE.Mesh(g, material);
    mesh.castShadow = true; mesh.receiveShadow = true;
    group.add(mesh);
  };
  const quad = (pos: number[], uv: number[], a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, u0 = 0, u1 = 0, v0 = 0, v1 = 0) => {
    for (const [p, u, v] of [[a, u0, v0], [b, u1, v0], [c, u1, v1], [a, u0, v0], [c, u1, v1], [d, u0, v1]] as const) { pos.push(p.x, p.y, p.z); uv.push(u, v); }
  };
  const GARAGE = 6, H = pb.height, REPEAT = 80;
  // Frente de los garajes (con textura).
  make((pos, uv) => { for (let i = 0; i + 1 < n; i++) quad(pos, uv, off(i, half, 0), off(i + 1, half, 0), off(i + 1, half, GARAGE), off(i, half, GARAGE), run[i] / REPEAT, run[i + 1] / REPEAT, 0, 1); },
    new THREE.MeshLambertMaterial({ map: garageTextureOf(), side: THREE.DoubleSide }));
  // Planta alta acristalada (un poco retranqueada).
  make((pos, uv) => { for (let i = 0; i + 1 < n; i++) quad(pos, uv, off(i, half - 1, GARAGE), off(i + 1, half - 1, GARAGE), off(i + 1, half - 1, H - 0.6), off(i, half - 1, H - 0.6)); },
    new THREE.MeshLambertMaterial({ color: '#2f455c', side: THREE.DoubleSide }));
  // Muro trasero, losa entre plantas, cubierta que vuela y testeros.
  make((pos, uv) => {
    for (let i = 0; i + 1 < n; i++) {
      quad(pos, uv, off(i, -half, foot[i]), off(i + 1, -half, foot[i + 1]), off(i + 1, -half, H), off(i, -half, H));
      quad(pos, uv, off(i, -half, H), off(i + 1, -half, H), off(i + 1, half + 2.5, H), off(i, half + 2.5, H));
      quad(pos, uv, off(i, half - 1, GARAGE), off(i + 1, half - 1, GARAGE), off(i + 1, half, GARAGE), off(i, half, GARAGE));
    }
    for (const i of [0, n - 1]) quad(pos, uv, off(i, -half, foot[i]), off(i, half, foot[i]), off(i, half, H), off(i, -half, H));
  }, new THREE.MeshLambertMaterial({ color: '#e4e7eb', side: THREE.DoubleSide }));
  return group;
}
