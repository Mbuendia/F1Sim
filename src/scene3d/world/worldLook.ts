/**
 * [MC] La luz y los materiales de un circuito con su mundo: sol y cielo de su ficha, neblina, asfalto vivo, coches con barniz, charcos
 * con reflejo de verdad y focos en el agua de noche. La escena lo llama en cada fotograma, después de poner lo suyo.
 * Llover no prepara nada nuevo: todo son valores compartidos, y el reflejo del suelo se deja listo en segundo plano (MC6).
 */
import * as THREE from 'three';
import type { TrackDefinition } from '../../data/barcelonaTrack';
import type { QualityLevel } from '../../settings/quality';
import type { CarState } from '../../types/f1';
import { GROUND_LIGHT } from '../lampGround';
import type { LampLight } from '../lampSpecs';
import type { CircuitCharacter } from './character';
import { groundColor, KIND, kindOf, NORMAL, RELIEF, RELIEF_HEAD, ROUGH, SHINE, U, VERT, VERT_HEAD } from './groundShader';
import { marksTexture, roadMarks } from './roadMarks';
import { carve } from './surfaceMaps';
import { ACES_GAIN } from '../develop';
import { distanceMap, lineData, lineTexture, type TP } from './trackMaps';
import { HEADLIGHTS, type Uniforms } from './uniforms';

/** Lo que el aspecto necesita de la escena. Los que cambian van como función. */
export interface LookHost {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; world: THREE.Group;
  sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight;
  sky(): THREE.Mesh | null; level(): QualityLevel; /** Donde se pinta la escena (null: directa a la pantalla). */ canvas(): THREE.WebGLRenderTarget | null;
  lamps(): readonly LampLight[]; drift(): { x: number; y: number } | null; carHeight(car: CarState): number;
}
interface Wet { waterMm: ArrayLike<number>; rainMmH: ArrayLike<number> }

/** Encadena un cambio de sombreado a un material sin perder el que ya tuviera. */
function patch(m: THREE.Material, mark: string, change: (shader: THREE.WebGLProgramParametersWithUniforms) => void): void {
  if (m.userData[mark]) return;
  m.userData[mark] = true;
  const before = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = function (shader, renderer) { before.call(this, shader, renderer); change(shader); };
  m.customProgramCacheKey = () => `${key()}|${mark}`;
  m.needsUpdate = true;
}
const linear = (hex: string): THREE.Vector3 => { const c = new THREE.Color(hex); return new THREE.Vector3(c.r, c.g, c.b); };
const brightness = (v: THREE.Vector3) => 0.30 * v.x + 0.59 * v.y + 0.11 * v.z;
/** Asfalto con el que se ajustó el sombreado: el tono de cada ficha se mide contra este. */
const REFERENCE = brightness(linear('#3c3e42'));

export class WorldLook {
  private readonly own: Uniforms;
  private readonly gloss = { value: 1 };
  private readonly lampGloss = { value: 0 };
  private readonly grounds: THREE.Mesh[] = [];
  private readonly contact: THREE.InstancedMesh;
  private readonly rainLights: THREE.InstancedMesh;
  private readonly at = new THREE.Object3D();
  private readonly dressed = new WeakSet<object>();
  private readonly road: (x: number, y: number) => [number, number];
  private readonly lap: number;
  private mirror: THREE.WebGLRenderTarget | null = null;
  private readonly mirrorCamera = new THREE.PerspectiveCamera();
  private finished = new WeakSet<object>();
  private shaded = new Set<string>();
  private preparing: Generator<void, void> | null = null;
  private ready = false;
  /** El circuito y sus coches ya están puestos: el reflejo puede preparar lo suyo sin dejarse nada. */
  complete = false;

  constructor(private readonly host: LookHost, track: TrackDefinition, private readonly card: CircuitCharacter, private readonly shared: Uniforms) {
    const points = track.points as unknown as TP[], lap = this.lap = track.lapLengthMeters, half = (track.trackWidthMeters || 12) / 2, near = distanceMap(points), line = lineData(points, lap, 14);
    const tone = linear(card.asphalt.tone), lum = brightness(tone), tint = tone.clone().divideScalar(lum).lerp(new THREE.Vector3(1, 1, 1), 0.6).multiplyScalar(Math.min(1.8, Math.max(0.55, lum / REFERENCE)));
    const grass = card.ground.base !== 'losa' && card.ground.base !== 'roca';
    this.own = {
      ...shared,
      // [AV9] Las marcas de frenada y de salida de este circuito.
      ...(shared.uRelieve ? { uMarcas: { value: marksTexture(roadMarks(line, lap, half), lap) } } : {}),
      uEspejo: { value: 0 }, uGoma: { value: card.asphalt.rubber }, uMedia: { value: half }, uVuelta: { value: lap }, uSeco: { value: card.ground.dry }, uCesped: { value: card.ground.turf ?? 0 }, uLinea: { value: lineTexture(line) }, uDist: { value: near.texture }, uCaja: { value: near.box },
      uReflejo: { value: null }, uReflejoM: { value: new THREE.Matrix4() }, uPantalla: { value: new THREE.Vector2(1, 1) },
      uAsfalto: { value: tint }, uAsfMod: { value: new THREE.Vector2(card.asphalt.patches / 0.7, card.asphalt.seams / 0.9) },
      uHierbaA: { value: grass ? linear(card.ground.tones[1]) : new THREE.Vector3(0.038, 0.076, 0.020) }, uHierbaB: { value: grass ? linear(card.ground.tones[0]) : new THREE.Vector3(0.096, 0.158, 0.046) },
    };
    this.road = roadFinder(points, lap);
    this.contact = contactShadows();
    this.rainLights = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.20, 0.13), new THREE.MeshBasicMaterial({ color: new THREE.Color(5.5, 0.12, 0.06), fog: false, toneMapped: false }), 26);
    this.rainLights.frustumCulled = false; this.rainLights.count = 0; this.rainLights.name = 'luz-lluvia';
    host.world.add(this.contact, this.rainLights);
  }

  /** Los suelos del juego que hay en `root`: cada triángulo sabe qué superficie es y, en la pista, a qué metro y a qué lado está. */
  ground(root: THREE.Object3D): THREE.Material[] {
    const out: THREE.Material[] = [];
    root.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || (mesh.renderOrder > -9 && !mesh.geometry.attributes.aRoad)) return;
      const kit = /^kit-suelo:/.test(mesh.name);
      if (!mesh.geometry.attributes.aRoad) this.surfaces(mesh, kit ? (/grava/.test(mesh.name) ? KIND.grava : KIND.pintura) : undefined);
      this.grounds.push(mesh);
      for (const m of [mesh.material].flat()) { patch(m, 'mundoSuelo0', sh => { Object.assign(sh.uniforms, this.own); sh.vertexShader = VERT_HEAD + sh.vertexShader.replace('#include <project_vertex>', VERT); const map = this.shared.uRelieve; if (map) sh.uniforms.uRelieve = map; sh.fragmentShader = U + (map ? RELIEF_HEAD : '') + sh.fragmentShader.replace('#include <color_fragment>', groundColor(!!map).replace('//RELIEVE', RELIEF)).replace('#include <normal_fragment_maps>', NORMAL).replace('#include <roughnessmap_fragment>', ROUGH).replace('#include <opaque_fragment>', SHINE); }); if (!kit) out.push(m); }
    });
    return out;
  }
  private readonly veil = new THREE.Color();
  private surfaces(mesh: THREE.Mesh, force?: number): void {
    const g = mesh.geometry, pos = g.attributes.position, col = g.attributes.color, road = new Float32Array(pos.count * 3), memo = new Map<string, number>();
    let whole = force;
    // El terreno con cuestas comparte vértices: toda la malla es de lo que más hay.
    if (g.index && col && force === undefined) {
      const n: Record<number, number> = {};
      for (let i = 0; i < pos.count; i += 37) { const k = kindOf(col.getX(i), col.getY(i), col.getZ(i)); n[k] = (n[k] ?? 0) + 1; }
      whole = Number(Object.entries(n).sort((a, b) => b[1] - a[1])[0][0]);
    }
    for (let i = 0; i < pos.count; i++) {
      let k = whole ?? 0;
      if (whole === undefined && col) { const c = `${col.getX(i).toFixed(3)},${col.getY(i).toFixed(3)},${col.getZ(i).toFixed(3)}`; k = memo.get(c) ?? memo.set(c, kindOf(col.getX(i), col.getY(i), col.getZ(i))).get(c)!; }
      if (k === KIND.asfalto) { const [s, l] = this.road(pos.getX(i), pos.getZ(i)); road[i * 3] = s; road[i * 3 + 1] = l; }
      road[i * 3 + 2] = k;
    }
    // La cinta de asfalto cierra la vuelta: un triángulo no puede ir del metro 5.000 al 0.
    if (!g.index) for (let i = 0; i + 2 < pos.count; i += 3) {
      const a = [road[i * 3], road[i * 3 + 3], road[i * 3 + 6]], top = Math.max(...a);
      if (road[i * 3 + 2] === KIND.asfalto && top - Math.min(...a) > this.lap / 2) for (let k = 0; k < 3; k++) if (road[(i + k) * 3] < this.lap / 2) road[(i + k) * 3] += this.lap;
    }
    g.setAttribute('aRoad', new THREE.BufferAttribute(road, 3));
  }

  /** Lo liso y claro que sigue siendo del juego (túnel, muros, marquesinas): hormigón con manchas, chorretones y juntas. */
  concrete(root: THREE.Object3D): void {
    root.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || mesh.renderOrder < 0 || mesh.geometry.attributes.aRoad) return;
      for (const m of [mesh.material].flat() as THREE.MeshStandardMaterial[]) {
        if (m.map || m.transparent || !m.color || (m.type !== 'MeshLambertMaterial' && m.type !== 'MeshStandardMaterial')) continue;
        const h = { h: 0, s: 0, l: 0 };
        m.color.getHSL(h, THREE.SRGBColorSpace);
        if (h.s < 0.25 && h.l > 0.45 && (!m.emissive || m.emissiveIntensity === 0 || m.emissive.getHex() === 0)) patch(m, 'mundoLiso', sh => {
      sh.uniforms.uRuido = this.shared.uRuido;
      sh.vertexShader = 'varying vec3 vAspP;\nvarying vec3 vAspN;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
   { vec4 q = vec4(transformed, 1.0); vec3 n = objectNormal;
   #ifdef USE_INSTANCING
   q = instanceMatrix * q; n = mat3(instanceMatrix) * n;
   #endif
   vAspP = (modelMatrix * q).xyz; vAspN = mat3(modelMatrix) * n; }`);
      sh.fragmentShader = 'uniform sampler2D uRuido;\nvarying vec3 vAspP;\nvarying vec3 vAspN;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
   { vec3 N = abs(normalize(vAspN)); vec2 q = N.y > 0.6 ? vAspP.xz : vec2(dot(vAspP.xz, normalize(vec2(vAspN.z, -vAspN.x) + 1e-4)), vAspP.y); float d = length(vAspP - cameraPosition), man = texture2D(uRuido, q * 0.019).g, chorro = texture2D(uRuido, vec2(q.x * 0.33, q.y * 0.018)).a;
    float junta = N.y > 0.6 ? smoothstep(0.46, 0.485, abs(fract(q.x / 3.0) - 0.5)) + smoothstep(0.485, 0.497, abs(fract(q.y / 12.0) - 0.5)) : smoothstep(0.475, 0.492, abs(fract(q.x / 5.0) - 0.5)) + smoothstep(0.47, 0.49, abs(fract(q.y / 3.2) - 0.5));
    diffuseColor.rgb *= (N.y > 0.6 ? 0.52 : 0.74) * (0.74 + 0.52 * man) * (N.y > 0.6 ? 1.0 : 0.84 + 0.32 * chorro) * (1.0 - 0.32 * min(1.0, junta) * smoothstep(420.0, 60.0, d)); }`);
      carve(sh, this.shared.uRelieve, 'hormigon', 0.75);
        });
      }
    });
  }

  /** Barniz del coche: cielo, horizonte, nubes, sol y focos reflejados según el ángulo. La livery no cambia. */
  dress(root: THREE.Object3D | null): void {
    if (!root || this.dressed.has(root)) return;
    this.dressed.add(root);
    const u = this.shared, uRefl = this.gloss, uFaroRefl = this.lampGloss;
    root.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      for (const m of [mesh.material].flat() as THREE.Material[]) {
        // La goma: gris y mate, con un reflejo del cielo solo de refilón. Tan oscura, la luz cálida del suelo la dejaba marrón.
        if (/tyre$/.test(m.name)) patch(m, 'mundoGoma', sh => {
          sh.uniforms.uCielo = u.uCielo;
          sh.fragmentShader = 'uniform vec3 uCielo;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `{ float l = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722)), f = pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 3.0); outgoingLight = mix(vec3(l), outgoingLight, 0.22) * 1.06 + uCielo * f * 0.09 * smoothstep(-0.1, 0.7, inverseTransformDirection(normal, viewMatrix).y); }
#include <opaque_fragment>`);
        });
        const brillo = /^zona_/.test(m.name) ? 0.8 : m.name === 'carbon' ? 0.32 : m.name === 'rim' ? 0.45 : 0;
        if (brillo) patch(m, 'mundoCoche', sh => {
      Object.assign(sh.uniforms, { uRefl, uFaroRefl, uBrillo: { value: brillo }, uRuido: u.uRuido, uCielo: u.uCielo, uHorizonte: u.uHorizonte, uSol: u.uSol, uSolColor: u.uSolColor, uNoche: u.uNoche, uFaros: u.uFaros, uFaroColor: u.uFaroColor });
      sh.vertexShader = 'varying vec3 vAspC;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vAspC = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'uniform float uRefl, uFaroRefl, uBrillo; uniform vec4 uAspF;\n#define ASP_COCHE\nvarying vec3 vAspC;\n' + ['uniform sampler2D uRuido;', 'uniform vec3 uCielo, uHorizonte, uSol, uSolColor, uFaroColor;', 'uniform float uNoche;', 'uniform vec4 uFaros[14];'].join('\n') + '\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
   if (uRefl > 0.0) { vec3 Vw = normalize(cameraPosition - vAspC), Nw = normalize(inverseTransformDirection(normal, viewMatrix)), Rw = reflect(-Vw, Nw); float F = 0.022 + 0.52 * pow(1.0 - max(dot(Nw, Vw), 0.0), 5.0), g = uBrillo * uRefl;
    vec3 arriba = mix(uHorizonte * 1.10, uCielo, pow(max(Rw.y, 0.0), 0.45)); float nb = texture2D(uRuido, Rw.xz / max(Rw.y, 0.14) * 0.07).g; arriba = mix(arriba, vec3(dot(arriba, vec3(0.30, 0.59, 0.11))), 0.45); arriba = mix(arriba, vec3(0.90), 0.40 * smoothstep(0.50, 0.74, nb) * (1.0 - uNoche)); vec3 abajo = vec3(0.055, 0.056, 0.058) * (1.0 - 0.7 * uNoche); float perfil = 0.06 + 0.12 * texture2D(uRuido, vec2(atan(Rw.z, Rw.x) * 0.32, 0.37)).g; vec3 re = mix(abajo, mix(uHorizonte * vec3(0.13, 0.15, 0.13), arriba, smoothstep(perfil, perfil + 0.05, Rw.y)), smoothstep(-0.02, 0.02, Rw.y)), ancho = vec3(mix(0.05, 0.62, smoothstep(-0.55, 0.75, Rw.y))) * (1.0 - 0.8 * uNoche);
    float alSol = clamp(dot(reflectedLight.directDiffuse, vec3(0.333)) / max(1e-4, dot(material.diffuseColor, vec3(0.333)) * dot(uSolColor, vec3(0.333)) * max(dot(Nw, uSol), 0.05) * 0.3183), 0.0, 1.0), rs = max(dot(Rw, uSol), 0.0);
    outgoingLight = outgoingLight * (1.0 - F * g) + re * F * g + diffuseColor.rgb * ancho * metalnessFactor * 0.8 * g + uSolColor * alSol * (pow(rs, 1100.0) * 16.0 + pow(rs, 80.0) * 0.30) * (0.06 + F) * g * (1.0 - uNoche);
    if (uFaroRefl > 0.0) { vec3 br = vec3(0.0); for (int i = 0; i < 14; i++) { if (uFaros[i].w <= 0.0) continue; vec3 L2 = uFaros[i].xyz - vAspC; float dl = length(L2), c2 = max(dot(Rw, L2 / dl), 0.0); br += (pow(c2, 900.0) * 5.0 + pow(c2, 70.0) * 0.12) * uFaros[i].w * 700.0 / (dl * dl + 500.0); } outgoingLight += uFaroColor * br * (0.10 + F) * g * uFaroRefl; } }
#include <opaque_fragment>`).replace('uniform vec4 uAspF;', '');
        });
      }
    });
  }

  /** La luz del circuito, sobre la que pone la escena. */
  light(night: boolean): void {
    const { host: { sun, hemi, scene, camera, renderer }, shared: u, card: { light: c } } = this, sky = (this.host.sky()?.material as THREE.ShaderMaterial | undefined)?.uniforms;
    u.uNoche.value = night ? 1 : 0;
    u.uTiempo.value = performance.now() / 1000;
    u.uSol.value.copy(sun.position).sub(sun.target.position).normalize();
    if (sky && c.veil && !night) sky.zenith.value.lerp(this.veil.setStyle(c.sky, THREE.LinearSRGBColorSpace), c.veil);
    if (sky) { u.uCielo.value.copy(sky.zenith.value).convertSRGBToLinear(); u.uHorizonte.value.copy(sky.horizon.value).convertSRGBToLinear(); }
    const cover = sky ? sky.clouds.value as number : 0, drift = this.host.drift();
    u.uNubes.value = night ? 0 : (1 - cover) * c.clouds;
    if (drift) u.uDeriva.value.set(-drift.x * 0.00125, -drift.y * 0.00125);
    if (night) { hemi.intensity *= 1.35; hemi.color.set(c.night); hemi.groundColor.set(0x1d1e21); }
    else {
      const low = 1 - Math.min(1, Math.max(0, u.uSol.value.y) / 0.55);
      sun.intensity *= c.sunGain * (1 - 0.55 * cover) + 0.12;
      sun.color.set(c.sun).lerp(new THREE.Color(c.low), 0.7 * low);
      hemi.intensity *= c.skyGain + 0.35 * cover;
      hemi.color.set(c.sky); hemi.groundColor.set(c.bounce);
    }
    renderer.toneMappingExposure = (night ? Math.min(1.2, c.exposure) : c.exposure) * ACES_GAIN;
    u.uSolColor.value.copy(sun.color).multiplyScalar(sun.intensity);
    const fog = scene.fog as THREE.Fog | null;
    this.lampGloss.value = night ? 1 : 0;
    if (sky) sky.aNube.value = night ? 0.035 : 1;
    u.uFaroFuerza.value = 0;
    u.uFaroColor.value.copy(GROUND_LIGHT.lampColor.value);
    this.from(fog, night);
  }
  /** Lo que depende de dónde esté la cámara: la niebla y los focos que brillan en el asfalto. */
  from(fog: THREE.Fog | null, night: boolean): void {
    const { haze } = this.card.light, q = 1 - THREE.MathUtils.smoothstep(Math.max(0, this.host.camera.position.y), 250, 700);
    if (fog) { fog.near = THREE.MathUtils.lerp(fog.near, haze[0], q); fog.far = THREE.MathUtils.lerp(fog.far, haze[1], q); }
    if (night) this.nearLamps();
  }
  /** [DC6] Apaga el reflejo de la pista mojada, que es el de la cámara de la carrera, y lo devuelve (`on`). */
  mirrored(on: boolean): boolean { if (!on) { this.dimmed = this.own.uEspejo.value as number; this.own.uEspejo.value = 0; return true; } this.own.uEspejo.value = this.dimmed; return true; }
  private dimmed = 0;
  /** Los catorce focos que más se ven, para sus brillos en el asfalto mojado y en los coches. El último se apaga poco a poco: sin saltos. */
  private nearLamps(): void {
    const lamps = this.host.lamps(), u = this.shared, c = this.host.camera.position;
    if (!lamps.length) return;
    const dir = this.host.camera.getWorldDirection(new THREE.Vector3());
    const near = lamps.map(f => { const dx = f.x - c.x, dz = f.y - c.z; return { f, d: Math.hypot(dx, dz) - 0.55 * (dx * dir.x + dz * dir.z) }; }).sort((a, b) => a.d - b.d).slice(0, HEADLIGHTS + 1), top = near[near.length - 1].d;
    for (let i = 0; i < HEADLIGHTS; i++) { const q = near[i]; if (!q || i >= near.length - 1) u.uFaros.value[i].set(0, 0, 0, 0); else u.uFaros.value[i].set(q.f.x, q.f.z, q.f.y, Math.min(1, Math.max(0, (top - q.d) / (0.3 * top + 1)))); }
    u.uFaroFuerza.value = 1;
  }

  /** Lo mojado que está, la sombra de contacto de cada coche y su luz roja de lluvia. */
  ambience(cars: readonly CarState[], wet: Wet | null, night: boolean, nowMs = performance.now()): void {
    if (night) GROUND_LIGHT.lampStrength.value *= 3.4;
    let mm = 0, raining = false;
    if (wet) { for (let i = 0; i < wet.waterMm.length; i++) { mm += wet.waterMm[i] / wet.waterMm.length; raining ||= wet.rainMmH[i] > 0; } }
    this.shared.uMojado.value = Math.min(1, mm / 0.9 + (raining ? 0.25 : 0));
    this.contacts(cars, wet !== null && this.shared.uMojado.value > 0.02 && Math.floor(nowMs / 125) % 2 === 0);
  }
  /** La sombra de contacto de cada coche y, con `on`, su luz roja de lluvia. */
  contacts(cars: readonly CarState[], on = false): void {
    const place = (mesh: THREE.InstancedMesh, k: number, car: CarState, back: number, up: number) => {
      this.at.position.set(car.worldX - Math.cos(car.worldAngle) * back, this.host.carHeight(car) + up, car.worldY - Math.sin(car.worldAngle) * back);
      this.at.rotation.set(0, -car.worldAngle, 0); this.at.updateMatrix(); mesh.setMatrixAt(k, this.at.matrix);
    };
    let shadows = 0, reds = 0;
    for (const car of cars) {
      if (car.status !== 'finished' && shadows < 26) place(this.contact, shadows++, car, 0, 0.03);
      if (on && car.status === 'running' && reds < 26) place(this.rainLights, reds++, car, 2.62, 0.36);
    }
    this.contact.count = shadows; this.contact.instanceMatrix.needsUpdate = true;
    this.rainLights.count = reds; this.rainLights.instanceMatrix.needsUpdate = true;
  }

  /**
   * El reflejo de la pista mojada: la escena vista desde debajo del suelo, a media resolución, solo en calidad alta. Sus programas
   * se preparan en segundo plano desde que se carga el circuito; hasta que están, el agua refleja solo el cielo. Entra poco a poco.
   */
  reflect(): void {
    const { host, own: u } = this;
    if (host.level() !== 'alto') { u.uEspejo.value = 0; return; }
    this.prepare();
    if (this.shared.uMojado.value <= 0.02 || !this.ready) { u.uEspejo.value = Math.max(0, u.uEspejo.value - 0.05); return; }
    this.paintMirror();
    u.uEspejo.value = Math.min(1, u.uEspejo.value + 0.02);
  }
  private target(): THREE.WebGLRenderTarget {
    const size = this.host.renderer.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(2, Math.floor(size.x / 2)), h = Math.max(2, Math.floor(size.y / 2));
    if (!this.mirror) this.mirror = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType });
    else if (this.mirror.width !== w || this.mirror.height !== h) this.mirror.setSize(w, h);
    return this.mirror;
  }
  /** Encarga a la tarjeta los programas de algo que aún no se ve y espera a que los tenga: al enseñarlo no se para la imagen.
   *  `mirrored`: también los del reflejo, para lo que sale después de cargar (coches y mecánicos). */
  async compile(root: THREE.Object3D, mirrored = false): Promise<void> {
    const { renderer, scene, camera } = this.host, from = renderer.info.render.frame;
    // La luz de este circuito tiene que estar puesta: decide los programas.
    for (let i = 0; i < 40 && renderer.info.render.frame < from + 3; i++) await new Promise(resolve => setTimeout(resolve, 25));
    renderer.setRenderTarget(this.host.canvas());
    const ready: Promise<unknown>[] = [renderer.compileAsync(root, camera, scene)];
    if (mirrored && this.host.level() === 'alto') { renderer.setRenderTarget(this.target()); ready.push(renderer.compileAsync(root, camera, scene)); }
    renderer.setRenderTarget(null);
    await Promise.race([Promise.all(ready), new Promise(resolve => setTimeout(resolve, 8000))]);
    // La tarjeta no los remata hasta que se usan: se hace aquí, de uno en uno.
    for (const p of [...(renderer.info.programs ?? [])] as unknown as { isReady(): boolean; getUniforms(): unknown }[]) {
      if (this.finished.has(p) || !p.isReady()) continue;
      const t = performance.now();
      p.getUniforms();
      this.finished.add(p);
      if (performance.now() - t > 4) await new Promise(resolve => setTimeout(resolve, 0));
    }
  }
  /** Las sombras llevan sus propios programas, y solo se hacen al pintarlas: se pinta una de cada clase, de una en una, durante la carga. */
  async shades(root: THREE.Object3D): Promise<void> {
    const list: THREE.Mesh[] = [], { info } = this.host.renderer;
    root.traverseVisible(o => {
      const m = o as THREE.InstancedMesh & THREE.SkinnedMesh;
      if (!m.isMesh || !m.castShadow || !m.frustumCulled || (m.isInstancedMesh && !m.count)) return;
      const key = [m.material].flat().map(q => { const s = q as THREE.MeshStandardMaterial; return [s.side, s.shadowSide, s.map ? 1 : 0, s.alphaMap ? 1 : 0, s.alphaTest > 0]; }).join('|') + [m.isInstancedMesh, m.isSkinnedMesh, m.instanceColor ? 1 : 0].join();
      if (!this.shaded.has(key)) { this.shaded.add(key); list.push(m); }
    });
    for (const m of list) {
      const from = info.render.frame;
      m.frustumCulled = false;
      for (let i = 0; i < 40 && info.render.frame < from + 4; i++) await new Promise(resolve => setTimeout(resolve, 10));
      m.frustumCulled = true;
    }
  }
  /** Un poco por fotograma: compila lo que el reflejo va a pintar y espera a que la tarjeta lo tenga, sin parar nunca la imagen. */
  private prepare(): void {
    if (this.ready || !this.complete || this.host.renderer.info.render.frame < 30) return;
    if ((this.preparing ??= this.steps()).next().done) this.ready = true;
  }
  private *steps(): Generator<void, void> {
    const { renderer, scene, camera, world } = this.host, seen = new Set<string>(), list: THREE.Object3D[] = [];
    // Los coches van aparte (`compile`).
    const visit = (o: THREE.Object3D): void => { if (this.dressed.has(o)) return; look(o); for (const c of o.children) visit(c); };
    const look = (o: THREE.Object3D): void => { const m = (o as THREE.Mesh).material; if (!m || this.grounds.includes(o as THREE.Mesh)) return; const key = [m].flat().map(q => q.uuid).join() + ((o as THREE.InstancedMesh).isInstancedMesh ? 'i' : '') + (o.receiveShadow ? 's' : ''); if (!seen.has(key)) { seen.add(key); list.push(o); } };
    visit(world);
    const wait: { isReady(): boolean; getUniforms(): unknown }[] = [];
    let from = performance.now();
    for (const o of list) {
      const before = renderer.info.programs?.length ?? 0;
      renderer.setRenderTarget(this.target());
      renderer.compile(o, camera, scene);
      renderer.setRenderTarget(null);
      // Lo que solo sale con agua (luces rojas, estela) tampoco se ha pintado nunca en pantalla.
      if ((o as THREE.InstancedMesh).count === 0 || (o as THREE.Points).isPoints) renderer.compile(o, camera, scene);
      if ((renderer.info.programs?.length ?? 0) > before) wait.push(...(renderer.info.programs as unknown as typeof wait).slice(before));
      if (performance.now() - from > 3) { yield; from = performance.now(); }
    }
    for (const p of wait) { while (!p.isReady()) yield; const from = performance.now(); p.getUniforms(); if (performance.now() - from > 1) yield; }
  }
  private paintMirror(): void {
    const { renderer, scene, camera } = this.host, mirror = this.target(), cam = this.mirrorCamera, y0 = this.host.sun.target.position.y, sky = this.host.sky(), u = this.own;
    cam.position.set(camera.position.x, 2 * y0 - camera.position.y, camera.position.z);
    const dir = camera.getWorldDirection(new THREE.Vector3());
    cam.up.set(0, 1, 0);
    cam.lookAt(cam.position.x + dir.x, cam.position.y - dir.y, cam.position.z + dir.z);
    cam.projectionMatrix.copy(camera.projectionMatrix);
    cam.updateMatrixWorld();
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    // La cámara de abajo mira hacia arriba: en su imagen, arriba y abajo van al revés que en el reflejo.
    u.uReflejoM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // El plano cercano, sobre el suelo (Lengyel): lo de debajo no se refleja y, sin planos de recorte, los programas son los mismos.
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(y0 + 0.02)).applyMatrix4(cam.matrixWorldInverse), clip = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant), e = cam.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const hidden: THREE.Object3D[] = [];
    for (const g of this.grounds) if (g.visible) { g.visible = false; hidden.push(g); }
    const shadows = renderer.shadowMap.autoUpdate, uniforms = (sky?.material as THREE.ShaderMaterial | undefined)?.uniforms, was = uniforms?.aLineal.value;
    renderer.shadowMap.autoUpdate = false;
    if (sky) sky.position.copy(cam.position);
    if (uniforms) uniforms.aLineal.value = 1;
    renderer.setRenderTarget(mirror);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.setRenderTarget(null);
    if (uniforms) uniforms.aLineal.value = was;
    if (sky) sky.position.copy(camera.position);
    renderer.shadowMap.autoUpdate = shadows;
    for (const g of hidden) g.visible = true;
    u.uReflejo.value = mirror.texture;
  }

  /** Al cambiar de circuito: la escena vuelve a su luz de siempre. */
  dispose(): void {
    const { renderer } = this.host, sky = (this.host.sky()?.material as THREE.ShaderMaterial | undefined)?.uniforms;
    renderer.toneMappingExposure = 1;
    if (sky) sky.aNube.value = 1;
    this.mirror?.dispose(); this.mirror = null;
    this.own.uLinea.value.dispose(); this.own.uDist.value.dispose(); this.own.uMarcas?.value.dispose();
    for (const m of [this.contact, this.rainLights]) { m.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); m.dispose(); }
  }
}

/** Metro de vuelta y distancia al eje de un punto de la pista. */
function roadFinder(points: readonly TP[], lap: number): (x: number, y: number) => [number, number] {
  const cell = 24, near = new Map<number, number[]>(), key = (x: number, y: number) => (Math.floor(x / cell) + 4000) * 10000 + Math.floor(y / cell) + 4000;
  points.forEach((p, i) => { const k = key(p.x, p.y), l = near.get(k); if (l) l.push(i); else near.set(k, [i]); });
  return (x, y) => {
    let b = -1, m = Infinity;
    for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (const i of near.get(key(x + a * cell, y + c * cell)) ?? []) { const d = (points[i].x - x) ** 2 + (points[i].y - y) ** 2; if (d < m) { m = d; b = i; } }
    if (b < 0) return [0, 0];
    const p = points[b], dx = x - p.x, dy = y - p.y, c = Math.cos(p.angle), s = Math.sin(p.angle);
    return [b / points.length * lap + dx * c + dy * s, -dx * s + dy * c];
  };
}
/** Sombra difusa bajo cada coche: sin ella parecen flotar. */
function contactShadows(): THREE.InstancedMesh {
  const canvas = document.createElement('canvas');
  canvas.width = 64; canvas.height = 128;
  const g = canvas.getContext('2d')!;
  g.filter = 'blur(7px)'; g.fillStyle = '#000'; g.fillRect(14, 14, 36, 100);
  const material = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(canvas), color: 0x000000, transparent: true, depthWrite: false, opacity: 0.8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, fog: false });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.5, 6.4).rotateX(-Math.PI / 2).rotateY(Math.PI / 2), material, 26);
  mesh.renderOrder = -7; mesh.frustumCulled = false; mesh.count = 0; mesh.name = 'contacto';
  return mesh;
}
