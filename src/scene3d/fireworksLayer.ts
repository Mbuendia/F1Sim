/**
 * [AV6] Los fuegos artificiales de las carreras nocturnas sobre el circuito 3D (maqueta docs/design/av6-fuegos/index.html,
 * aprobada el 22/12/2026): una malla fija y una sola llamada de dibujo. En cada fotograma solo se mandan los datos de los
 * lanzamientos vivos; la trayectoria de cada chispa (frenada por el aire y cayendo) y su estela las calcula la tarjeta
 * gráfica. Cuándo los hay y su toma, en src/simulation/FireworksRun.ts; qué se lanza, en fireworkShow.ts. La monta la capa
 * del muro (wallLayer.ts) con import() solo en los circuitos nocturnos, y su sonido se carga aparte si puede sonar.
 */
import * as THREE from 'three';
import type { EngineHost } from '../audio/EngineSound';
import type { FireworksSound } from '../audio/fireworksSound';
import type { TrackDefinition } from '../data/barcelonaTrack';
import type { RosterEntry } from '../engine/raceCars';
import { carLivery } from '../data/liveries';
import type { QualityLevel } from '../settings/quality';
import { FireworksRun, SKY_SHOT, type SkyFrame } from '../simulation/FireworksRun';
import type { CameraView } from './cameras';
import { LOOK, alive, fireworkShow, fireworkSites, skyLight, skyShot, slotsFor, type Launch, type Show } from './fireworkShow';
import type { WallSite } from './pitWall';
import type { RaceScene3D } from './RaceScene3D';

/** Chispas de cada lanzamiento, tramos de cada estela, humo, resplandor y brillo. */
export interface FireworksQuality { stars: number; bends: number; smoke: boolean; halo: number; gain: number }
export const FIREWORKS_QUALITY: Record<QualityLevel, FireworksQuality> = {
  alto: { stars: 120, bends: 7, smoke: true, halo: 1.4, gain: 1.6 },
  medio: { stars: 72, bends: 5, smoke: true, halo: 1, gain: 1 },
  bajo: { stars: 40, bends: 4, smoke: false, halo: 1, gain: 1 },
};

const VERTEX = /* glsl */ `
  attribute float slot;
  uniform vec4 uA[SLOTS]; uniform vec4 uB[SLOTS]; uniform vec4 uC[SLOTS]; uniform vec4 uD[SLOTS]; uniform vec4 uE[SLOTS]; uniform vec4 uF[SLOTS]; uniform vec4 uG[SLOTS]; uniform vec3 uH[SLOTS];
  uniform vec2 uView; uniform vec3 uWind; uniform float uStars;
  varying vec3 vCol; varying vec2 vUv; varying float vSmoke; varying float vSeed;
  float h(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
  vec3 fly(vec3 o, vec3 dir, float v, float k, float g, float t) {
    float e = (1.0 - exp(-k * t)) / k;
    return o + dir * v * e - vec3(0.0, g / k * (t - e), 0.0) + uWind * t * t * 0.4;
  }
  void main() {
    int s = int(slot + 0.5);
    vec4 A = uA[s], B = uB[s], C = uC[s], D = uD[s], E = uE[s], F = uF[s], G = uG[s]; vec3 H = uH[s];
    float age = A.w, star = position.x, along = max(0.0, position.y), side = position.z, seed = G.z;
    float tip = step(position.y, -0.5); // el remate de cada trazo, por delante de la cabeza: ahí la pinta redonda el otro programa
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vCol = vec3(0.0); vUv = vec2(along, side); vSmoke = 0.0; vSeed = seed;
    bool climbing = E.x < 0.5 && age < 0.0; if (age < 0.0 && !climbing) return;
    if (star < 0.0) {
      // Humo iluminado y el fogonazo del centro.
      if (climbing) return;
      float k = age / B.w, lit = exp(-age * age * 60.0) * 1.6 + (1.0 - smoothstep(0.35, 1.15, k)) * 0.42;
      float r = E.x < 0.5 ? D.x / D.y * (1.0 - exp(-D.y * age)) * 0.95 + 9.0 : 0.0; if (r <= 0.0 || lit <= 0.004) return;
      vec4 c = modelViewMatrix * vec4(A.xyz - vec3(0.0, D.z / D.y * max(0.0, age - 0.6) * 0.6, 0.0) + uWind * age, 1.0);
      c.xy += vec2(along * 2.0 - 1.0, side) * r; vUv = vec2(along * 2.0 - 1.0, side); vSmoke = 1.0;
      vCol = mix(C.rgb, B.rgb, 0.7) * lit * H.x * 1.3; gl_Position = projectionMatrix * c; return;
    }
    float n = D.w, arm = mod(star, n), strands = clamp(floor(uStars / n), 1.0, H.y);
    if (climbing ? star >= 4.0 : star >= n * strands) return;
    if (!climbing) { age -= H.z * arm; if (age < 0.0) return; }
    float r1 = h(star + seed * 7.0), r2 = h(star * 1.37 + seed * 3.1 + 11.0), r3 = h(star * 2.11 + seed * 5.3 + 29.0), r4 = h(star * 0.73 + seed * 1.9 + 53.0);
    vec3 o = A.xyz, dir, p, p2, tint; float a;
    if (climbing) {
      // La carcasa sube desde el suelo, frenándose, con un hilo de chispas detrás.
      float q = min(1.0, -age / E.y + along * 0.24); vec3 sway = vec3(r2 - 0.5, 0.0, r3 - 0.5) * along * 2.4;
      vec3 path = vec3(F.x, E.z, F.y); p = o - path * pow(q, 1.6) + sway; p2 = p + normalize(path);
      tint = vec3(1.0, 0.55, 0.22); a = 0.3 * exp(-2.6 * along) * step(0.3, h(floor(age * 24.0) + star * 5.1 + along * 40.0));
    } else {
      if (E.x < 0.5) { float y = 1.0 - (2.0 * arm + 1.0) / n, q = sqrt(max(0.0, 1.0 - y * y)), b = arm * 2.399963 + seed; dir = vec3(cos(b) * q, y, sin(b) * q); }
      else { float f = n > 1.5 ? arm / (n - 1.0) - 0.5 : 0.0, b = E.y + f * E.z; dir = vec3(F.x * sin(b), cos(b), F.y * sin(b)); o += vec3(F.z, 0.0, F.w) * (arm - (n - 1.0) * 0.5); }
      dir = normalize(dir + (vec3(r2, r3, r4) - 0.5) * 2.0 * G.x);
      float v = D.x * (1.0 - G.y * r1), life = B.w * (0.84 + 0.16 * r3), trail = C.w * (0.7 + 0.3 * r2);
      float head = min(age, life), tail = clamp(age - trail, 0.0, head); if (tail >= head) return;
      float t = mix(head, tail, along), shed = (age - t) / trail;
      p = fly(o, dir, v, D.y, D.z, t); p2 = fly(o, dir, v, D.y, D.z, t + 0.03);
      // Lo que brilla: fogonazo al encenderse, color vivo y apagado; la estela, según lo que hace que salió cada chispa.
      float k = head / life, on = (1.0 - smoothstep(0.62, 1.0, k)) * (1.0 + 1.6 * exp(-age * 14.0));
      float spark = mix(1.0, step(0.42, h(floor(t * 26.0) + star * 3.7)) * 1.6, clamp(G.w * smoothstep(0.35, 0.9, k) + along * 0.55, 0.0, 0.95));
      a = (along < 0.001 ? 1.0 : 0.62) * exp(-2.6 * shed) * mix(on, 0.6 * (1.0 - smoothstep(0.62, 1.08, age / life)), along) * spark * H.x;
      tint = mix(mix(B.rgb, C.rgb, smoothstep(0.45, 0.85, k)), vec3(1.0), exp(-shed * 9.0) * (0.1 + 0.6 * exp(-age * 6.0)));
      // Recién abierta, con todas las chispas juntas, su luz se suma y sería una bola lisa; y el blanco llena los tres colores.
      a *= mix(0.12, 1.0, smoothstep(0.0, 0.55, age)) * mix(1.0, 0.55, min(tint.r, min(tint.g, tint.b)));
    }
    vec4 c = projectionMatrix * modelViewMatrix * vec4(p, 1.0), c2 = projectionMatrix * modelViewMatrix * vec4(p2, 1.0);
    if (c.w < 1.0 || c2.w < 1.0) return;
    vec2 wide = vec2(uView.x / uView.y, 1.0), d = (c2.xy / c2.w - c.xy / c.w) * wide; float l = length(d); d = l > 1e-6 ? d / l : vec2(0.0, 1.0);
    // Ancho de verdad del trazo, con un mínimo en píxeles para que de lejos no se rompa.
    float real = E.w * projectionMatrix[1][1] / c.w * 2.2, w = max(real, 3.4 / uView.y);
    vCol = tint * a * mix(0.62, 1.0, clamp(real / w, 0.0, 1.0)) * 2.8; vUv = vec2(tip, side);
    c.xy += (d * tip + vec2(-d.y, d.x) * side) / wide * w * c.w; gl_Position = c;
  }`;
const FRAGMENT = /* glsl */ `
  uniform float uHalo; uniform float uGain;
  varying vec3 vCol; varying vec2 vUv; varying float vSmoke; varying float vSeed;
  float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + 1.0), f.x), f.y); }
  void main() {
    vec3 col; float cover;
    if (vSmoke > 0.5) {
      float r = length(vUv); if (r > 1.0) discard;
      float s = n2(vUv * 2.3 + vSeed) * 0.6 + n2(vUv * 5.1 - vSeed) * 0.4;
      col = vCol * smoothstep(1.0, 0.05, r) * (0.35 + 1.1 * s) * 0.17; cover = min(0.5, max(col.r, max(col.g, col.b)) * 1.2);
    } else { float d = dot(vUv, vUv); col = vCol * (exp(-d * 16.0) + uHalo * 0.13 * exp(-d * 3.0) * (1.0 - smoothstep(0.64, 1.0, d))); cover = min(1.0, max(col.r, max(col.g, col.b)) * 1.6); }
    gl_FragColor = vec4(col * uGain, cover);
    #include <colorspace_fragment>
  }`;

/** Los trazos y el humo de `slots` lanzamientos: lo único que se rehace al cambiar de calidad. */
function strokes({ stars, bends, smoke }: FireworksQuality, slots: number): THREE.BufferGeometry {
  const pos: number[] = [], slot: number[] = [], index: number[] = [];
  const strip = (i: number) => index.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
  for (let s = 0; s < slots; s++) {
    if (smoke) { strip(slot.length); pos.push(-1, 0, -1, -1, 0, 1, -1, 1, -1, -1, 1, 1); slot.push(s, s, s, s); }
    for (let k = 0; k < stars; k++) for (let j = 0; j <= bends; j++) { const along = j ? (j - 1) / (bends - 1) : -1; if (j < bends) strip(slot.length); pos.push(k, along, -1, k, along, 1); slot.push(s, s); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('slot', new THREE.Float32BufferAttribute(slot, 1)); g.setIndex(index);
  return g;
}

/** La malla de los fuegos, con sitio para `slots` a la vez. No depende del guion: se monta (y se compila) al cargar el circuito, no con la bandera a cuadros. */
export function createFireworks(q: FireworksQuality, slots: number, wind = { x: 1.6, y: 0.7 }) {
  const vec = () => ({ value: Array.from({ length: slots }, () => new THREE.Vector4()) });
  const u = { uA: vec(), uB: vec(), uC: vec(), uD: vec(), uE: vec(), uF: vec(), uG: vec(), uH: { value: Array.from({ length: slots }, () => new THREE.Vector3()) }, uView: { value: new THREE.Vector2(1, 1) }, uWind: { value: new THREE.Vector3(wind.x, 0, wind.y) }, uStars: { value: q.stars }, uHalo: { value: q.halo }, uGain: { value: q.gain } };
  const material = new THREE.ShaderMaterial({ defines: { SLOTS: slots }, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, fog: false });
  const mesh = new THREE.Mesh(strokes(q, slots), material); mesh.name = 'fuegos'; mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.userData.noLampLight = true;
  const hide = (i: number) => { u.uA.value[i].w = -99; u.uE.value[i].x = 1; };
  for (let i = 0; i < slots; i++) hide(i);
  let small = q.stars / FIREWORKS_QUALITY.alto.stars;
  const set = (i: number, l: Launch, age: number) => {
    const L = LOOK[l.kind], ball = !l.plane, aside = l.plane ?? l.drift, [r, gr, b] = l.color;
    // Con menos chispas, las esferas llevan menos puntas (las palmeras y los cometas, las mismas con menos chispas).
    const arms = l.arms ?? (L.arms > 40 ? Math.round(L.arms * small) : L.arms);
    u.uA.value[i].set(l.at.x, l.at.z, l.at.y, age); u.uB.value[i].set(r, gr, b, l.life); u.uC.value[i].set(l.tip[0], l.tip[1], l.tip[2], L.trail);
    u.uD.value[i].set(l.size * L.drag / (1 - Math.exp(-L.drag * l.life)), L.drag, L.fall, arms);
    u.uE.value[i].set(ball ? 0 : 1, (ball ? l.rise : l.lean) ?? 1, (ball ? l.climb : l.spread) ?? 0, L.width * (small < 1 ? 1.25 : 1));
    u.uF.value[i].set(aside?.x ?? 0, aside?.y ?? 0, l.step?.x ?? 0, l.step?.y ?? 0); u.uG.value[i].set(L.jitter, L.loose, l.seed, L.twinkle);
    // El blanco y el oro brillan más que el rojo con la misma luz: se compensa para que ninguno se queme.
    u.uH.value[i].set(L.gain * (1 - 0.4 * (0.21 * r + 0.72 * gr + 0.07 * b)), L.strands, l.delay ?? 0);
  };
  return {
    mesh,
    /** Lo que se ve en el segundo `t`, en un lienzo de `view` píxeles. */
    update(show: Show, t: number, view: { width: number; height: number }) {
      const now = alive(show, t).slice(-slots);
      for (let i = 0; i < slots; i++) if (i < now.length) set(i, now[i], t - now[i].t); else hide(i);
      u.uView.value.set(view.width, view.height); mesh.visible = now.length > 0;
    },
    /** Otro nivel de calidad con el mismo material: con otro, la carrera se pararía mientras la tarjeta gráfica compila su programa. */
    quality(next: FireworksQuality) {
      mesh.geometry.dispose(); mesh.geometry = strokes(next, slots); small = next.stars / FIREWORKS_QUALITY.alto.stars;
      u.uStars.value = next.stars; u.uHalo.value = next.halo; u.uGain.value = next.gain;
    },
    dispose() { mesh.removeFromParent(); mesh.geometry.dispose(); material.dispose(); },
  };
}

/** Mientras no se sabe si habrá toma, el guion sigue hasta aquí sin traca (s). */
const PENDING = 84;
/** Al saber que no la hay, el guion se rehace: lo que se ve ya está decidido hasta tantos segundos después (lo que tarda en subir una carcasa). */
const DECIDED = 1.5;
/** «Reducir movimiento»: la foto fija es la de este segundo de la toma, lo mejor de la salva. */
const STILL = 3.2;
/** La luz de los fuegos llega a la recta si la cámara está cerca de la meta (m): entera hasta la mitad y nada a esta distancia. */
const GLOW_M = 700;

/** Lo que mira en cada fotograma, además de los coches. */
export interface SkyStep extends SkyFrame {
  paused: boolean;
  /** Última vuelta, o ya ha acabado alguien: toca ir preparando los sonidos. */
  ending: boolean;
  /** Es la última carrera de la temporada. */
  finale: boolean;
  /** Quien va a ganar, con las sanciones puestas. */
  winner: RosterEntry | undefined;
  /** La cámara del fotograma anterior y la forma de la pantalla. */
  eye: CameraView | null; aspect: number;
}
export interface Fireworks {
  /** Un fotograma: la cámara de la toma (null: no hay) y si la ventana del podio tiene que esperar. */
  frame(f: SkyStep): { view: CameraView | null; hold: boolean };
  skip(): void;
  dispose(): void;
}

export function mountFireworks(o: { scene: RaceScene3D; track: TrackDefinition; circuitId: string; site: WallSite; heightAt: (x: number, y: number) => number; teamId: string | null; still: boolean; small: boolean; audio: EngineHost | null }): Fireworks {
  const { scene, track, circuitId, site, still, small, audio } = o, run = new FireworksRun(o.teamId), ground = o.heightAt(site.x, site.y), art = createFireworks(FIREWORKS_QUALITY[scene.level], slotsFor(small));
  const sites = fireworkSites(track, circuitId, site, o.heightAt, scene.stands());
  let level = scene.level, warm = 4, show: Show | null = null, stage = '', finale = false, team = { primary: '#ffffff', secondary: '#ffffff' };
  let make: typeof import('../audio/fireworksSound') | null = null, asked = false, dead = false, sound: FireworksSound | null = null, heard: unknown = null;
  scene.addPreRace(art.mesh);

  /** El sonido: se carga y se genera al final de la carrera, y solo si puede sonar. */
  const listen = (f: SkyStep, when: number | null, eye: CameraView | null) => {
    if (!audio?.ready || still || f.paused || f.speed > SKY_SHOT.maxSpeed || !f.ending) { sound?.stop(); return; }
    if (!asked) { asked = true; import('../audio/fireworksSound').then(m => { make = m; }).catch(error => console.warn('Fuegos sin sonido', error)); }
    if (!make || dead) return;
    const ctx = audio.soundContext() as unknown as AudioContext | null; if (!ctx) return;
    if (ctx !== heard) { heard = ctx; sound = make.createFireworksSound(ctx, ctx.destination); }
    if (!show || when === null || !eye || when > show.seconds + make.LAST_BANG) { sound?.prepare(); return; }
    const a = Math.atan2(eye.target.y - eye.position.y, eye.target.x - eye.position.x);
    sound?.frame(show, when, { position: eye.position, right: { x: -Math.sin(a), y: Math.cos(a), z: 0 } }, audio.level);
  };

  return {
    frame(f) {
      run.step(f);
      const t = run.sec, next = run.shotAt !== null ? 'toma' : run.settled ? 'sin toma' : 'espera';
      if (t === null) {
        show = null;
        if (scene.level !== level) { level = scene.level; art.quality(FIREWORKS_QUALITY[level]); warm = 4; }
      } else if (!show || next !== stage) {
        // Los colores se fijan al cruzar el ganador; al empezar la toma se miran otra vez, por si una sanción lo ha cambiado.
        if (!show) finale = f.finale;
        if (f.winner && (!show || next === 'toma')) team = carLivery(f.winner.team);
        stage = next; show = fireworkShow({ circuitId, sites, team, finale, small, shotAt: run.shotAt, until: next === 'espera' ? PENDING : next === 'toma' ? 0 : t + DECIDED });
      }
      const view = run.shot === null ? null : skyShot(site, track.trackWidthMeters, ground, still ? SKY_SHOT.seconds / 2 : run.shot, f.aspect), eye = view ?? f.eye;
      const now = still ? (view && run.shotAt !== null ? run.shotAt + STILL : null) : t, when = show && now !== null && now < show.seconds ? now : null;
      if (show && when !== null) art.update(show, when, scene.renderer.domElement); else art.mesh.visible = warm-- > 0; // recién montada, unos fotogramas a la vista: así se compila ya
      scene.fireGlow = null;
      if (show && when !== null && eye) {
        const [r, g, b] = skyLight(show, when), top = Math.max(r, g, b), far = Math.hypot(eye.position.x - site.x, eye.position.y - site.y, eye.position.z - ground);
        const amount = top * Math.max(0, Math.min(1, 2 * (1 - far / GLOW_M)));
        if (amount > 0.004) scene.fireGlow = { r: r / top, g: g / top, b: b / top, amount };
      }
      listen(f, t, eye); // con el cielo ya apagado llegan todavía los últimos golpes
      return { view, hold: run.hold };
    },
    skip() { run.skip(); },
    dispose() { dead = true; sound?.stop(); art.dispose(); scene.fireGlow = null; },
  };
}
