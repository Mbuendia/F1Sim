/**
 * [MC, 25/12/2026] El acabado de la imagen en calidad alta. La escena se pinta en un lienzo de mucho rango y, antes de enseñarla, se le añade:
 *  - oclusión ambiental: lo que está pegado a otra cosa (ruedas, zócalos, esquinas, copas) se oscurece;
 *  - luz volumétrica: de día, haces de sol entre edificios y árboles (con el mapa de sombras de verdad); de noche, el cono de cada foco;
 *  - resplandor de lo que brilla de verdad (luces, pantallas, destellos del sol), que no del cielo;
 *  - el revelado ACES (develop.ts).
 * Todo a media resolución menos el último paso. En media y baja no se usa: ahí la escena va directa a la pantalla.
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { DEVELOP_GLSL } from './develop';

/** Focos cuyo cono se ve en el aire, y niveles del resplandor. */
const LAMPS = 8, LEVELS = 5;
/** Oclusión: metros a los que mira y fuerza. */
const AO_M = 3, AO_POWER = 1.2;

export interface FinishFrame {
  night: boolean; exposure: number;
  /** El sol: hacia dónde está, su color ya con su fuerza y su luz (para leer su mapa de sombras). */
  sunDir: THREE.Vector3; sunColor: THREE.Color; sun: THREE.DirectionalLight;
  /** Lo que mira la cámara y el radio (m) de la zona con sombras. */
  target: THREE.Vector3; reach: number;
  lamps: readonly THREE.SpotLight[];
  /** Cuánto brilla lo que brilla (más de noche) y desde qué luz. */
  glow: number; threshold: number;
  /** Bruma: con lluvia o de noche, los haces se ven más. */
  air: number;
}

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const COMMON = `varying vec2 vUv; uniform sampler2D uFondo; uniform vec4 uPlanos;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float metros(float z) { float n = z * 2.0 - 1.0; return 2.0 * uPlanos.x * uPlanos.y / (uPlanos.y + uPlanos.x - n * (uPlanos.y - uPlanos.x)); }`;

/** Oclusión (alfa) y luz en el aire (color), a media resolución. */
const AIR = `${COMMON}
uniform mat4 uProyInv, uMundo, uSombraM; uniform vec2 uPaso; uniform float uEscala, uDia, uAire, uAlcance; uniform vec3 uSolDir, uSolColor, uMira, uSolPant; uniform highp sampler2DShadow uSombra;
uniform vec4 uFoco[${LAMPS}], uFocoDir[${LAMPS}]; uniform vec3 uFocoColor;
vec3 lugar(vec2 uv, float z) { vec4 q = uProyInv * vec4(vec3(uv, z) * 2.0 - 1.0, 1.0); return q.xyz / q.w; }
vec3 lugar(vec2 uv) { return lugar(uv, texture2D(uFondo, uv).r); }
// Se ven los haces, no un velo: donde todo el camino está al sol, el aire casi no se nota.
float velo(float s) { return s * (1.0 - 0.72 * s); }
void main() {
  // A media resolución, el centro del punto cae justo entre dos de la imagen: medio paso más allá, o la profundidad salta de fila y salen rayas.
  vec2 aqui = vUv + 0.5 * uPaso; float z = texture2D(uFondo, aqui).r, giro = ign(gl_FragCoord.xy); vec3 P = lugar(aqui, z); bool cielo = z > 0.999999; float ao = 1.0;
  if (!cielo) {
    vec3 a = lugar(aqui + vec2(uPaso.x, 0.0)) - P, b = P - lugar(aqui - vec2(uPaso.x, 0.0)), c = lugar(aqui + vec2(0.0, uPaso.y)) - P, d = P - lugar(aqui - vec2(0.0, uPaso.y));
    vec3 N = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(d.z) ? c : d));
    float px = uEscala / -P.z, R = clamp(${AO_M.toFixed(1)}, 5.0 / px, 130.0 / px), oc = 0.0;
    for (int i = 0; i < 14; i++) { float k = (float(i) + 0.3 + 0.7 * giro) / 14.0, g = float(i) * 2.39996 + giro * 6.2832; vec3 v = lugar((floor((aqui + vec2(cos(g), sin(g)) * k * k * R * px * uPaso) / uPaso) + 0.5) * uPaso) - P; float l = dot(v, v); oc += max(0.0, dot(N, v) / sqrt(l + 1e-6) - 0.09 - 0.0006 * -P.z / max(sqrt(l), 0.05)) * max(0.0, 1.0 - l / (R * R * 1.44)); }
    ao = pow(clamp(1.0 - 3.3 * oc / 14.0, 0.0, 1.0), ${AO_POWER.toFixed(2)}); ao = mix(ao, 1.0, smoothstep(0.45, 1.0, R / 14.0));
  }
  vec3 ojo = uMundo[3].xyz, rayo = mat3(uMundo) * P; float hasta = cielo ? 1e5 : length(rayo); rayo = normalize(rayo); vec3 luz = vec3(0.0);
  if (uDia > 0.0) {
    float centro = dot(uMira - ojo, rayo), t0 = max(0.0, centro - uAlcance), t1 = min(hasta, max(centro + uAlcance, 40.0)), co = dot(rayo, uSolDir);
    if (t1 > t0) { float s = 0.0; for (int i = 0; i < 14; i++) { vec4 q = uSombraM * vec4(ojo + rayo * mix(t0, t1, (float(i) + giro) / 14.0), 1.0); q.xyz /= q.w; s += all(greaterThan(q.xyz, vec3(0.0))) && all(lessThan(q.xyz, vec3(1.0))) ? texture(uSombra, vec3(q.xy, q.z - 0.0004)) : 1.0; }
      luz += uSolColor * uDia * uAire * velo(s / 14.0) * (t1 - t0) * (0.10 * 0.51 / pow(1.49 - 1.4 * co, 1.5) + 0.002); }
    // Con el sol en el cuadro o cerca, los haces que dejan pasar los huecos de lo que lo tapa.
    if (uSolPant.z > 0.0) { vec2 paso = (uSolPant.xy - vUv) / 18.0; float s = 0.0, w = 1.0, t = 0.0; for (int i = 0; i < 18; i++) { vec2 q = vUv + paso * (float(i) + giro); if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0) s += w * step(0.999999, texture2D(uFondo, q).r); t += w; w *= 0.94; } vec2 l = (uSolPant.xy - vUv) * vec2(uPaso.y / uPaso.x, 1.0); luz += uSolColor * uDia * uSolPant.z * 0.034 * (1.0 - exp(-hasta / 260.0)) * velo(s / t) * exp(-dot(l, l) * 2.2); }
  } else for (int i = 0; i < ${LAMPS}; i++) {
    // El cono de un foco: cuatro puntos del rayo repartidos según el ángulo con que se ven desde él.
    if (uFoco[i].w <= 0.0) continue; vec3 L = uFoco[i].xyz - ojo; float tm = dot(L, rayo), h = max(0.35, sqrt(max(0.0, dot(L, L) - tm * tm))); if (h > 40.0) continue; float g0 = atan(-tm / h), g1 = atan((min(hasta, tm + 60.0) - tm) / h), s = 0.0; if (g1 <= g0) continue;
    for (int k = 0; k < 4; k++) { float t = tm + h * tan(mix(g0, g1, (float(k) + giro) / 4.0)); vec3 v = ojo + rayo * t - uFoco[i].xyz; float r = length(v); s += smoothstep(uFocoDir[i].w, mix(uFocoDir[i].w, 1.0, 0.7), dot(v / r, uFocoDir[i].xyz)) * exp(-r / 16.0); }
    // Los de lejos se apagan: en una recta larga se sumaban decenas de haces y quedaba un velo gris.
    luz += uFocoColor * uFoco[i].w * uAire * s / 4.0 * (g1 - g0) / h * exp(-max(0.0, tm - 30.0) / 38.0);
  }
  if (uDia < 0.5) luz /= 1.0 + 8.0 * max(luz.r, max(luz.g, luz.b));
  gl_FragColor = vec4(min(luz, vec3(8.0)), ao);
}`;

const BLUR = `${COMMON}
uniform sampler2D uAireT; uniform vec2 uEje;
void main() { vec2 medio = 0.5 / vec2(textureSize(uFondo, 0)); float z = metros(texture2D(uFondo, vUv + medio).r), w = 0.2; vec4 s = texture2D(uAireT, vUv) * w; for (int i = 1; i < 4; i++) for (int k = -1; k < 2; k += 2) { vec2 q = vUv + uEje * float(i * k); float p = exp(-float(i * i) * 0.14) * 0.2 * exp(-abs(metros(texture2D(uFondo, q + medio).r) - z) / (0.012 * z + 0.05)); s += texture2D(uAireT, q) * p; w += p; } gl_FragColor = s / w; }`;

const BRIGHT = `${COMMON}
uniform sampler2D uImagen; uniform vec2 uPaso; uniform float uExpo, uUmbral, uNocheR;
vec3 toma(vec2 q) { vec3 c = min(texture2D(uImagen, q).rgb * uExpo, vec3(24.0)); float l = max(c.r, max(c.g, c.b)); return c * max(0.0, l - uUmbral) / max(l, 1e-4) / (1.0 + 0.12 * l) * mix(1.0 - step(0.999999, texture2D(uFondo, q).r), 1.0, uNocheR); }
void main() { gl_FragColor = vec4(0.25 * (toma(vUv + uPaso) + toma(vUv - uPaso) + toma(vUv + uPaso * vec2(1.0, -1.0)) + toma(vUv + uPaso * vec2(-1.0, 1.0))), 1.0); }`;
const DOWN = `varying vec2 vUv; uniform sampler2D uImagen; uniform vec2 uPaso; void main() { vec4 s = texture2D(uImagen, vUv) * 0.25; for (int i = -1; i < 2; i += 2) for (int k = -1; k < 2; k += 2) s += texture2D(uImagen, vUv + uPaso * vec2(i, k) * 1.4) * 0.1875; gl_FragColor = s; }`;
const UP = `varying vec2 vUv; uniform sampler2D uImagen; uniform vec2 uPaso; uniform float uPeso; void main() { vec4 s = texture2D(uImagen, vUv) * 4.0; for (int i = -1; i < 2; i++) for (int k = -1; k < 2; k++) if (i != 0 || k != 0) s += texture2D(uImagen, vUv + uPaso * vec2(i, k)) * (i == 0 || k == 0 ? 2.0 : 1.0); gl_FragColor = vec4(s.rgb / 16.0 * uPeso, 1.0); }`;

const FINAL = `${COMMON}
uniform sampler2D uImagen, uAireT, uBrillo; uniform vec2 uPaso; uniform float uExpo, uGlow; ${DEVELOP_GLSL}
void main() {
  vec3 c = texture2D(uImagen, vUv).rgb; float zz = texture2D(uFondo, vUv).r, z = metros(zz), w = 0.0; vec4 m = vec4(0.0);
  for (int i = -1; i < 2; i += 2) for (int k = -1; k < 2; k += 2) { vec2 q = vUv + uPaso * vec2(i, k); float p = 1e-4 + exp(-abs(metros(texture2D(uFondo, q).r) - z) / (0.01 * z + 0.04)); m += texture2D(uAireT, q) * p; w += p; } m /= w;
  // La oclusión quita luz del ambiente, no del sol: lo muy iluminado se oscurece menos.
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722)) * uExpo; if (zz < 0.999999) c *= mix(m.a, 1.0, 0.4 * smoothstep(0.3, 1.2, l));
  // ACES apaga algo los colores: se les devuelve esa viveza antes de revelar.
  c = max(vec3(0.0), mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, zz < 0.999999 ? 1.17 : 1.0));
  c = revela(c + m.rgb + texture2D(uBrillo, vUv).rgb * uGlow / uExpo, uExpo);
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0031308)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  gl_FragColor = vec4(c + (ign(gl_FragCoord.xy) - 0.5) / 255.0, 1.0);
}`;

const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, more: Partial<THREE.ShaderMaterialParameters> = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...more });
const v = <T>(value: T) => ({ value });

export class Finish {
  /** Donde se pinta la escena: los programas de los materiales se preparan para él. */
  readonly target: THREE.WebGLRenderTarget;
  /** Dibujos y triángulos de la escena, sin los pasos del acabado. */
  calls = 0; triangles = 0;
  private readonly depth = v<THREE.Texture | null>(null);
  private readonly planes = v(new THREE.Vector4());
  private readonly half: THREE.WebGLRenderTarget[];
  private readonly chain: THREE.WebGLRenderTarget[];
  private readonly quad = new FullScreenQuad();
  private readonly air: THREE.ShaderMaterial; private readonly blur: THREE.ShaderMaterial; private readonly bright: THREE.ShaderMaterial;
  private readonly down: THREE.ShaderMaterial; private readonly up: THREE.ShaderMaterial; private readonly final: THREE.ShaderMaterial;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    const soft = { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false } as const;
    this.target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(2, 2, THREE.FloatType) });
    this.half = [0, 1].map(() => new THREE.WebGLRenderTarget(2, 2, soft));
    this.chain = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(2, 2, soft));
    this.depth.value = this.target.depthTexture;
    const common = { uFondo: this.depth, uPlanos: this.planes }, image = v(this.target.texture), step = () => v(new THREE.Vector2()), vec4s = () => v(Array.from({ length: LAMPS }, () => new THREE.Vector4()));
    this.air = pass(AIR, { ...common, uProyInv: v(new THREE.Matrix4()), uMundo: v(new THREE.Matrix4()), uSombraM: v(new THREE.Matrix4()), uPaso: step(), uEscala: v(1), uDia: v(0), uAire: v(0), uAlcance: v(1), uSolDir: v(new THREE.Vector3()), uSolColor: v(new THREE.Color()), uMira: v(new THREE.Vector3()), uSolPant: v(new THREE.Vector3()), uSombra: v<THREE.Texture | null>(null), uFoco: vec4s(), uFocoDir: vec4s(), uFocoColor: v(new THREE.Color()) });
    this.blur = pass(BLUR, { ...common, uAireT: v(this.half[0].texture), uEje: step() });
    this.bright = pass(BRIGHT, { ...common, uImagen: image, uPaso: step(), uExpo: v(1), uUmbral: v(1), uNocheR: v(0) });
    this.down = pass(DOWN, { uImagen: v<THREE.Texture | null>(null), uPaso: step() });
    this.up = pass(UP, { uImagen: v<THREE.Texture | null>(null), uPaso: step(), uPeso: v(1) }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    this.final = pass(FINAL, { ...common, uImagen: image, uAireT: v(this.half[0].texture), uBrillo: v(this.chain[0].texture), uPaso: step(), uExpo: v(1), uGlow: v(0) });
  }

  private to(target: THREE.WebGLRenderTarget | null, material: THREE.ShaderMaterial): void { this.quad.material = material; this.renderer.setRenderTarget(target); this.quad.render(this.renderer); }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, w: number, h: number, f: FinishFrame): void {
    const { renderer, target, half, chain } = this;
    if (target.width !== w || target.height !== h) {
      target.setSize(w, h); for (const t of half) t.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
      chain.forEach((t, i) => t.setSize(Math.max(2, w >> (i + 1)), Math.max(2, h >> (i + 1))));
    }
    renderer.setRenderTarget(target); renderer.render(scene, camera);
    this.calls = renderer.info.render.calls; this.triangles = renderer.info.render.triangles;
    const clear = renderer.autoClear; renderer.autoClear = false;
    this.planes.value.set(camera.near, camera.far, 0, 0);
    const a = this.air.uniforms, map = f.sun.castShadow ? f.sun.shadow.map?.depthTexture ?? null : null;
    a.uProyInv.value.copy(camera.projectionMatrixInverse); a.uMundo.value.copy(camera.matrixWorld); a.uPaso.value.set(1 / w, 1 / h); a.uEscala.value = h / 2 * camera.projectionMatrix.elements[5];
    a.uDia.value = !f.night && map ? 1 : 0; a.uAire.value = f.night ? 0.0024 * f.air : 0.0011 * f.air; a.uSombra.value = map; a.uSombraM.value.copy(f.sun.shadow.matrix); a.uAlcance.value = f.reach; a.uMira.value.copy(f.target);
    a.uSolDir.value.copy(f.sunDir); a.uSolColor.value.copy(f.sunColor);
    const at = f.sunDir.clone().multiplyScalar(1000).add(camera.position), facing = at.clone().sub(camera.position).dot(camera.getWorldDirection(new THREE.Vector3())) > 0; at.project(camera);
    a.uSolPant.value.set(at.x / 2 + 0.5, at.y / 2 + 0.5, facing ? Math.max(0, 1 - Math.max(0, Math.max(Math.abs(at.x), Math.abs(at.y)) - 1) / 0.8) : 0);
    for (let i = 0; i < LAMPS; i++) {
      const l = f.night ? f.lamps[i] : undefined, p = a.uFoco.value[i] as THREE.Vector4, d = a.uFocoDir.value[i] as THREE.Vector4;
      if (!l || l.intensity <= 0) { p.set(0, 0, 0, 0); continue; }
      const dir = l.target.position.clone().sub(l.position).normalize();
      // Con la cámara al lado de la farola se está dentro del haz y todo el cuadro queda gris: ese no se pinta.
      p.set(l.position.x, l.position.y, l.position.z, l.intensity * Math.min(1, Math.max(0, (l.position.distanceTo(camera.position) - 18) / 22))); d.set(dir.x, dir.y, dir.z, Math.cos(l.angle)); a.uFocoColor.value.copy(l.color);
    }
    this.to(half[0], this.air);
    const b = this.blur.uniforms;
    b.uAireT.value = half[0].texture; b.uEje.value.set(2 / w, 0); this.to(half[1], this.blur);
    b.uAireT.value = half[1].texture; b.uEje.value.set(0, 2 / h); this.to(half[0], this.blur);
    const r = this.bright.uniforms; r.uPaso.value.set(0.5 / w, 0.5 / h); r.uExpo.value = f.exposure; r.uUmbral.value = f.threshold; r.uNocheR.value = f.night ? 1 : 0; this.to(chain[0], this.bright);
    for (let i = 1; i < LEVELS; i++) { this.down.uniforms.uImagen.value = chain[i - 1].texture; this.down.uniforms.uPaso.value.set(1 / chain[i - 1].width, 1 / chain[i - 1].height); this.to(chain[i], this.down); }
    for (let i = LEVELS - 1; i > 0; i--) { this.up.uniforms.uImagen.value = chain[i].texture; this.up.uniforms.uPaso.value.set(1 / chain[i].width, 1 / chain[i].height); this.up.uniforms.uPeso.value = 0.85; this.to(chain[i - 1], this.up); }
    const z = this.final.uniforms; z.uPaso.value.set(1 / w, 1 / h); z.uExpo.value = f.exposure; z.uGlow.value = f.glow;
    this.to(null, this.final); renderer.autoClear = clear;
  }

  dispose(): void { for (const t of [this.target, ...this.half, ...this.chain]) t.dispose(); this.target.depthTexture?.dispose(); for (const m of [this.air, this.blur, this.bright, this.down, this.up, this.final]) m.dispose(); this.quad.dispose(); }
}
