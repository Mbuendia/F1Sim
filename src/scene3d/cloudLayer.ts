/**
 * [NB1] Dibujo de las nubes volumétricas (las reglas están en clouds.ts). Un paso aparte, a media resolución (una cuarta
 * parte de los píxeles), recorre cada rayo de la cámara por la capa de nubes (densidad del ruido 3D, luz del sol con
 * absorción, efecto «polvo» en los bordes, fase de Henyey-Greenstein, de noche la luz de la ciudad desde abajo) y guarda
 * el color de las nubes y lo que dejan ver detrás. La cúpula del cielo lo lee y lo reconstruye a pantalla completa: el
 * cielo sigue siendo un solo objeto del ambiente (VS2). En «altas» y de día, las nubes dan sombra en el suelo: un parche
 * de los materiales del escenario, encadenado al de las farolas (LU5), que mira la densidad donde el rayo al sol cruza
 * la capa.
 */
import * as THREE from 'three';
import { CLOUD_LAYER, CLOUD_QUALITY, CLOUD_SCALE, CLOUD_SIGMA, CLOUD_SIGMA_RAIN, NOISE_SIZE, cloudShadowsOn, makeCloudNoise, seedShift, sunThroughClouds, type CloudState } from './clouds';
import type { CloudLevel } from '../settings/clouds';

/** Número de JS como literal de GLSL (con su punto decimal). */
const glf = (n: number) => (Number.isInteger(n) ? n.toFixed(1) : String(n));

/** Lo que comparten el paso de las nubes y el parche de las sombras (uno por página, como la luz de las farolas). */
export const CLOUD_UNIFORMS = {
  uNoise: { value: null as THREE.Data3DTexture | null },
  uCover: { value: 0 }, uRain: { value: 0 }, uClock: { value: 0 },
  uOffset: { value: new THREE.Vector2() }, uShift: { value: new THREE.Vector3() },
  uNbSun: { value: new THREE.Vector3(0, 1, 0) }, uNbShadow: { value: 0 },
};

/** Densidad de las nubes en un punto (coordenadas de three: y hacia arriba, en metros); la misma que sunThroughClouds. */
const DENSITY_GLSL = `
uniform highp sampler3D uNoise; uniform float uCover; uniform float uRain; uniform float uClock; uniform vec2 uOffset; uniform vec3 uShift;
float nbRemap(float v, float l0, float h0, float l1, float h1) { return l1 + (clamp(v, l0, h0) - l0) * (h1 - l1) / max(h0 - l0, 1e-4); }
float nbBottom() { return ${glf(CLOUD_LAYER.bottom)} - ${glf(CLOUD_LAYER.bottomRain)} * uRain; }
float nbTop() { return ${glf(CLOUD_LAYER.top)} + ${glf(CLOUD_LAYER.topRain)} * uRain; }
float nbDensity(vec3 p, bool detail) {
  float h = (p.y - nbBottom()) / (nbTop() - nbBottom());
  if (h < 0.0 || h > 1.0) return 0.0;
  vec3 q = p - vec3(uOffset.x, 0.0, uOffset.y) + uShift;
  vec4 n = texture(uNoise, q / ${glf(CLOUD_SCALE.shape)});
  float wfbm = n.g * 0.625 + n.b * 0.25 + n.a * 0.125;
  float shape = n.r * (0.55 + 0.45 * wfbm);
  float map = texture(uNoise, vec3(q.x / ${glf(CLOUD_SCALE.map)}, 0.37, q.z / ${glf(CLOUD_SCALE.map)})).r;
  float cover = clamp(max(uCover, uRain * 0.92) + (map - 0.5) * 0.35, 0.0, 1.0);
  float grad = mix(smoothstep(0.0, 0.12, h) * (1.0 - smoothstep(0.5, 1.0, h)), smoothstep(0.0, 0.06, h) * (1.0 - smoothstep(0.8, 1.0, h)), uRain);
  float c = nbRemap(shape * grad, 1.0 - cover, 1.0, 0.0, 1.0);
  if (c <= 0.0 || !detail) return max(c, 0.0);
  vec4 d = texture(uNoise, q / ${glf(CLOUD_SCALE.detail)} + vec3(0.0, uClock * 0.0004, 0.0));
  float dfbm = d.g * 0.625 + d.b * 0.25 + d.a * 0.125;
  float erode = mix(dfbm, 1.0 - dfbm, clamp(h * 3.0, 0.0, 1.0));
  return max(nbRemap(c, erode * 0.25, 1.0, 0.0, 1.0), 0.0);
}
`;

const PASS_VERTEX = 'varying vec2 vNdc; void main() { vNdc = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const PASS_FRAGMENT = `varying vec2 vNdc;
uniform mat4 uInvProj; uniform mat4 uCamWorld; uniform vec3 uCamPos;
uniform vec3 zenith; uniform vec3 horizon; uniform float dusk; uniform float uNight; uniform vec3 uCity;
uniform float uSteps; uniform float uLightSteps; uniform float uGain;
${DENSITY_GLSL}
uniform vec3 uNbSun;
float hg(float mu, float g) { float g2 = g * g; return (1.0 - g2) / (12.566 * pow(1.0 + g2 - 2.0 * g * mu, 1.5)); }
void main() {
  vec4 v = uInvProj * vec4(vNdc, 1.0, 1.0);
  vec3 d = normalize((uCamWorld * vec4(v.xyz / v.w, 0.0)).xyz);
  vec4 res = vec4(0.0, 0.0, 0.0, 1.0);
  if (d.y > 0.015) {
    float t0 = max(0.0, (nbBottom() - uCamPos.y) / d.y), t1 = min((nbTop() - uCamPos.y) / d.y, t0 + 22000.0);
    if (t1 > t0 && t0 < 70000.0) {
      float nSteps = min(96.0, uSteps * mix(1.8, 1.0, clamp(d.y * 2.5, 0.0, 1.0)));
      float ds = (t1 - t0) / nSteps;
      // Arranque de cada rayo repartido en una rejilla de 2×2 (Bayer): la cúpula promedia esos cuatro y no queda tramado.
      vec2 cell = mod(floor(gl_FragCoord.xy), 2.0);
      float jitter = (mod(2.0 * cell.x + 3.0 * cell.y, 4.0) + 0.5) / 4.0;
      vec3 s = uNbSun;
      float mu = dot(d, s); float phase = mix(hg(mu, 0.55), hg(mu, -0.25), 0.35) * 12.566;
      vec3 sunCol = mix(vec3(1.0, 0.96, 0.88), vec3(1.0, 0.55, 0.3), dusk) * (1.5 - uRain * 1.1) * (1.0 - uNight);
      float sigma = ${glf(CLOUD_SIGMA)} * (1.0 + uRain * ${glf(CLOUD_SIGMA_RAIN)});
      float lstep = 850.0 / uLightSteps;
      vec3 dusky = mix(vec3(1.0), vec3(0.5, 0.45, 0.6), dusk * (1.0 - uNight));
      float T = 1.0; vec3 acc = vec3(0.0);
      for (int i = 0; i < 96; i++) {
        if (float(i) >= nSteps || T < 0.02) break;
        vec3 p = uCamPos + d * (t0 + (float(i) + jitter) * ds);
        float den = nbDensity(p, true);
        if (den > 0.002) {
          // La luz del sol a través de la nube (de noche no hay sol: no se recorre).
          float ls = 0.0;
          if (uNight < 0.5) for (int j = 1; j <= 5; j++) { if (float(j) > uLightSteps) break; ls += nbDensity(p + s * float(j) * lstep, false); }
          float lightT = exp(-ls * lstep * sigma);
          float powder = 1.0 - exp(-den * ds * sigma * 2.0);
          float hh = clamp((p.y - nbBottom()) / (nbTop() - nbBottom()), 0.0, 1.0);
          vec3 amb = mix(horizon * 0.75, zenith * 0.6 + vec3(0.2), hh) * (0.55 + 0.45 * hh) * (1.0 - 0.55 * uRain) * dusky;
          vec3 city = uCity * pow(1.0 - hh, 2.0) * uNight;
          vec3 c = sunCol * lightT * mix(1.0, powder * 2.0, 0.5) * phase + amb + city;
          float a = 1.0 - exp(-den * ds * sigma);
          acc += T * a * c; T *= 1.0 - a;
        }
      }
      float fade = exp(-t0 / 16000.0) * smoothstep(0.015, 0.08, d.y);
      res = vec4(acc * fade, 1.0 - fade * (1.0 - T));
    }
  }
  gl_FragColor = vec4(res.rgb * uGain, res.a);
}`;

/** Sombra de las nubes en un punto del suelo: densidad a cuatro alturas de la capa donde la cruza el rayo hacia el sol. */
const SHADOW_HEAD = `${DENSITY_GLSL}
uniform vec3 uNbSun; uniform float uNbShadow;
float nbShadow(vec3 w) {
  if (uNbShadow < 0.5 || uNbSun.y <= 0.05) return 1.0;
  float den = 0.0;
  for (int k = 0; k < 4; k++) {
    float hk = mix(nbBottom(), nbTop(), 0.12 + 0.22 * float(k));
    den += nbDensity(w + uNbSun * ((hk - w.y) / uNbSun.y), false);
  }
  return mix(1.0, exp(-den * 14.0), 0.88);
}
`;
const LIGHTS_WITH_CLOUDS = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );',
  'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= nbShadow( vLampW );');

/**
 * Hace que un material reciba la sombra de las nubes en la luz del sol. Va encadenado al de las farolas (usa su posición
 * en el mundo, vLampW): solo para materiales que ya lo llevan; una vez por material. Apagado (uNbShadow) no cuesta.
 */
export function cloudShaded<T extends THREE.Material>(material: T): T | null {
  if (!material.userData.lampLit) return null;
  if (material.userData.cloudShaded) return material;
  material.userData.cloudShaded = true;
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    if (!shader.fragmentShader.includes('#include <lights_fragment_begin>') || !shader.fragmentShader.includes('vLampW')) return;
    Object.assign(shader.uniforms, CLOUD_UNIFORMS);
    shader.fragmentShader = SHADOW_HEAD + shader.fragmentShader.replace('#include <lights_fragment_begin>', LIGHTS_WITH_CLOUDS);
  };
  material.customProgramCacheKey = () => key() + '|nube';
  material.needsUpdate = true;
  return material;
}

function noiseTexture(data: Uint8Array): THREE.Data3DTexture {
  const texture = new THREE.Data3DTexture(data, NOISE_SIZE, NOISE_SIZE, NOISE_SIZE);
  texture.format = THREE.RGBAFormat; texture.type = THREE.UnsignedByteType;
  texture.wrapS = texture.wrapT = texture.wrapR = THREE.RepeatWrapping;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.unpackAlignment = 1; texture.needsUpdate = true;
  return texture;
}

/** Luz de la ciudad que da en la panza de las nubes de noche. */
const CITY_GLOW = new THREE.Color(1.0, 0.5, 0.22).multiplyScalar(0.55);

export class CloudLayer {
  private readonly noise = makeCloudNoise();
  private readonly target: THREE.WebGLRenderTarget;
  private readonly material: THREE.ShaderMaterial;
  private readonly pass = new THREE.Scene();
  private readonly passCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  /** Sin color de coma flotante en el destino, el color se guarda a la mitad (y la cúpula lo dobla). */
  private readonly gain: number;
  private level: CloudLevel;
  private visible = false;

  constructor(renderer: THREE.WebGLRenderer, level: CloudLevel) {
    this.level = level;
    CLOUD_UNIFORMS.uNoise.value ??= noiseTexture(this.noise);
    const half = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
    this.gain = half ? 1 : 0.5;
    this.target = new THREE.WebGLRenderTarget(2, 2, {
      type: half ? THREE.HalfFloatType : THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: false,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    });
    this.material = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: {
        ...CLOUD_UNIFORMS,
        uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() }, uCamPos: { value: new THREE.Vector3() },
        zenith: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, dusk: { value: 0 }, uNight: { value: 0 },
        uCity: { value: CITY_GLOW }, uSteps: { value: 48 }, uLightSteps: { value: 5 }, uGain: { value: this.gain },
      },
      vertexShader: PASS_VERTEX, fragmentShader: PASS_FRAGMENT,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.pass.add(quad);
  }

  setLevel(level: CloudLevel): void { this.level = level; }

  /**
   * Prepara el fotograma: coberturas, viento, sol y sombras; la cúpula pasa a leer el paso de las nubes. Devuelve la luz
   * del sol que llega a `at` entre las nubes para bajar la del sol de la escena (1 de noche o con sombras en el suelo, que
   * ya la quitan donde tapan).
   */
  update(o: { state: CloudState; clock: number; night: boolean; sunDir: THREE.Vector3; sky: THREE.ShaderMaterial; width: number; height: number; at: THREE.Vector3 }): number {
    const q = CLOUD_QUALITY[this.level];
    const u = CLOUD_UNIFORMS, own = this.material.uniforms, sky = o.sky.uniforms;
    const shift = seedShift(o.state.seed);
    u.uCover.value = o.state.cover; u.uRain.value = o.state.rain; u.uClock.value = o.clock;
    u.uOffset.value.set(o.state.offset.x, o.state.offset.y); u.uShift.value.set(shift.x, shift.y, shift.z);
    u.uNbSun.value.copy(o.sunDir).normalize();
    const shadows = cloudShadowsOn(this.level, o.night);
    u.uNbShadow.value = shadows ? 1 : 0;
    this.visible = Boolean(q) && (o.state.cover > 0 || o.state.rain > 0);
    if (q) { own.uSteps.value = q.steps; own.uLightSteps.value = q.lightSteps; }
    own.zenith.value.copy(sky.zenith.value); own.horizon.value.copy(sky.horizon.value); own.dusk.value = sky.dusk.value;
    own.uNight.value = o.night ? 1 : 0;
    sky.cloudOn.value = this.visible ? 1 : 0;
    sky.cloudTex.value = this.target.texture;
    sky.cloudGain.value = 1 / this.gain;
    sky.cloudRes.value.set(o.width, o.height);
    if (q) sky.cloudTexel.value.set(1 / Math.max(1, Math.round(o.width * q.scale)), 1 / Math.max(1, Math.round(o.height * q.scale)));
    if (!this.visible || o.night || shadows) return 1;
    return sunThroughClouds(this.noise, o.state, o.at, u.uNbSun.value);
  }

  /** Pinta el paso de las nubes (antes de la escena, que lo lee en la cúpula). */
  draw(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, width: number, height: number): void {
    const q = CLOUD_QUALITY[this.level];
    if (!q || !this.visible) return;
    const tw = Math.max(1, Math.round(width * q.scale)), th = Math.max(1, Math.round(height * q.scale));
    if (this.target.width !== tw || this.target.height !== th) this.target.setSize(tw, th);
    camera.updateMatrixWorld();
    const own = this.material.uniforms;
    own.uInvProj.value.copy(camera.projectionMatrixInverse);
    own.uCamWorld.value.copy(camera.matrixWorld);
    own.uCamPos.value.copy(camera.position);
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.render(this.pass, this.passCamera);
    renderer.setRenderTarget(before);
  }

  dispose(): void {
    CLOUD_UNIFORMS.uNbShadow.value = 0;
    this.target.dispose();
    this.material.dispose();
    (this.pass.children[0] as THREE.Mesh).geometry.dispose();
  }
}
