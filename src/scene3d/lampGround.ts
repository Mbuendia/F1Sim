/**
 * [LU5/LU6, 09/12/2026] Luz de las farolas sobre el suelo, continua y sin huecos, como en los circuitos de noche de verdad
 * (revisión del usuario: «en una carrera de fórmula uno de noche no puede haber espacios sin iluminar»).
 *
 * Un mapa visto desde arriba, con una celda cada 2 m (más grande en un circuito enorme), de la luz que llega al suelo:
 * una luz de fondo continua en la pista y en el pit lane, que se apaga pasados 2 m del borde, y encima un charco bajo
 * cada farola. Así no hay huecos a oscuras en el asfalto, pero se nota de dónde viene la luz: en la pista, un ritmo de
 * charcos (el punto más oscuro sigue teniendo más de la mitad de la luz típica), y fuera, en escapatorias, pianos y
 * gradas, solo la luz de cada farola, como unos focos de verdad (revisión del usuario: «demasiado iluminado, parece que
 * es de día en la carretera, dale un toque más de focos»). De noche, los materiales del
 * circuito (suelo, muros, kit y escenario) suman esa luz a su color con `litByLamps`, en el color de la farola, como una luz
 * de verdad: el asfalto se ve gris, los pianos rojos y blancos y las líneas blancas, sin manchas sueltas. Lo que mira
 * arriba la recibe entera y lo que está de pie, algo menos; por encima de las cabezas de las farolas se apaga.
 * Sin lienzo: vale también en las pruebas.
 */
import * as THREE from 'three';
import type { TrackDefinition } from '../data/barcelonaTrack';
import { getPitLaneGeometry } from '../utils/pitLaneGeometry';
import { lampHead, lampPool, type LampPlace, type LampStyle } from './lampSpecs';

/** Mapa de luz del suelo: `data`, una celda por byte, por filas desde la esquina (x0, y0), en metros del juego; `top`, alto
 *  de las cabezas sobre el suelo. La luz se guarda a la mitad, para que quepan el fondo y los charcos que se juntan. */
export interface GroundLight { data: Uint8Array; width: number; height: number; x0: number; y0: number; cell: number; top: number }

const SCALE = 0.5;
/** Luz de fondo de la pista y del pit lane, metros que llega pasado el borde del asfalto y metros en los que se apaga. */
const BASE = 0.5, FULL = 2, FADE = 10;
/** Charco bajo cada farola, sobre el fondo, y lo que se abre (sigma, en metros): recogido, para que se note cada foco. */
const BUMP = 0.8;
const SIGMA: Record<LampStyle, number> = { urbana: 4, torre: 5 };
/** Lado del mapa, como mucho, en celdas (una textura de 2048 vale en cualquier tarjeta). */
const MAX_CELLS = 2048;
/** Ancho de la zona de los cajones, al lado del carril rápido del pit lane (SERVICE_WIDTH de pitLaneGeometry). */
const PIT_SERVICE = 7;
/** Fuerza de la luz sobre el suelo de noche: la torre, de focos deportivos, un poco más que la urbana. El centro de un
 *  charco queda como la luz continua de antes y los huecos entre farolas, a una cuarta parte: de noche. */
export const GROUND_STRENGTH: Readonly<Record<LampStyle, number>> = { urbana: 1.4, torre: 1.6 };
/** Lo más que suma, en brillo: las líneas y los pianos blancos se quedan muy claros pero por debajo del umbral del
 *  resplandor de calidad alta (0,82), sin brillar como un neón; lo oscuro (el asfalto) casi no se toca. */
const LAMP_MAX = '0.55';

const smooth = (t: number): number => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };

export function buildGroundLight(track: TrackDefinition, lamps: LampPlace[], style: LampStyle): GroundLight {
  const lines: { pts: { x: number; y: number }[]; half: number; closed: boolean }[] = [{ pts: track.points, half: (track.trackWidthMeters || 12) / 2, closed: true }];
  try {
    const pit = getPitLaneGeometry(track);
    if (pit.fastLane.length > 1) lines.push({ pts: pit.fastLane, half: pit.fastLaneWidth / 2 + PIT_SERVICE, closed: false });
  } catch { /* circuito sin pit lane */ }
  const sigma = SIGMA[style], pools = lamps.map(lampPool);
  // La caja de todo lo que puede tener luz, con 2 celdas vacías alrededor: el borde del mapa se queda a oscuras.
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const grow = (x: number, y: number, r: number) => { minX = Math.min(minX, x - r); minY = Math.min(minY, y - r); maxX = Math.max(maxX, x + r); maxY = Math.max(maxY, y + r); };
  for (const l of lines) for (const p of l.pts) grow(p.x, p.y, l.half + FULL + FADE);
  for (const c of pools) grow(c.x, c.y, 3 * sigma);
  const cell = Math.max(2, Math.max(maxX - minX, maxY - minY) / (MAX_CELLS - 4));
  const width = Math.ceil((maxX - minX) / cell) + 4, height = Math.ceil((maxY - minY) / cell) + 4;
  const x0 = minX - 2 * cell, y0 = minY - 2 * cell;
  const base = new Float32Array(width * height), bump = new Float32Array(width * height);
  /** Recorre las celdas a menos de `r` metros de (x, y) con su distancia al cuadrado. */
  const around = (x: number, y: number, r: number, visit: (k: number, d2: number) => void) => {
    const i0 = Math.max(0, Math.floor((x - r - x0) / cell)), i1 = Math.min(width - 1, Math.ceil((x + r - x0) / cell));
    const j0 = Math.max(0, Math.floor((y - r - y0) / cell)), j1 = Math.min(height - 1, Math.ceil((y + r - y0) / cell));
    const r2 = r * r;
    for (let j = j0; j <= j1; j++) {
      const dy = y0 + (j + 0.5) * cell - y;
      for (let i = i0; i <= i1; i++) {
        const dx = x0 + (i + 0.5) * cell - x, d2 = dx * dx + dy * dy;
        if (d2 < r2) visit(j * width + i, d2);
      }
    }
  };
  // Luz de la pista y del pit lane: un disco por cada punto de su eje, con los puntos a menos de una celda.
  for (const l of lines) {
    const full = l.half + FULL, disc = (x: number, y: number) => around(x, y, full + FADE, (k, d2) => {
      if (base[k] >= BASE) return;
      const d = Math.sqrt(d2), v = BASE * (d <= full ? 1 : 1 - smooth((d - full) / FADE));
      if (v > base[k]) base[k] = v;
    });
    const n = l.pts.length, segments = l.closed ? n : n - 1;
    for (let s = 0; s < segments; s++) {
      const a = l.pts[s], b = l.pts[(s + 1) % n], steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / cell));
      for (let t = 0; t < steps; t++) disc(a.x + (b.x - a.x) * t / steps, a.y + (b.y - a.y) * t / steps);
    }
    if (!l.closed) disc(l.pts[n - 1].x, l.pts[n - 1].y);
  }
  // Un charco bajo cada farola, donde apunta su luz.
  for (const c of pools) around(c.x, c.y, 3 * sigma, (k, d2) => { bump[k] += BUMP * Math.exp(-d2 / (2 * sigma * sigma)); });
  const data = new Uint8Array(width * height);
  for (let k = 0; k < data.length; k++) data[k] = Math.min(255, Math.round((base[k] + Math.min(bump[k], 2 * BUMP)) * SCALE * 255));
  return { data, width, height, x0, y0, cell, top: lampHead({ x: 0, y: 0, heading: 0, side: 1, lamp: style }).z };
}

/** Luz del suelo en (x, y), interpolada entre las celdas: el fondo de la pista es 0,5 y cada charco suma; 0, ninguna. */
export function groundLightAt(g: GroundLight, x: number, y: number): number {
  const fx = (x - g.x0) / g.cell - 0.5, fy = (y - g.y0) / g.cell - 0.5;
  const i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j;
  const at = (a: number, b: number) => (a < 0 || b < 0 || a >= g.width || b >= g.height ? 0 : g.data[b * g.width + a]);
  return ((at(i, j) * (1 - tx) + at(i + 1, j) * tx) * (1 - ty) + (at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx) * ty) / 255 / SCALE;
}

/** El mapa como textura de un canal, sin mipmaps (la luz cambia despacio: no hace falta). */
export function groundTexture(g: GroundLight): THREE.DataTexture {
  const t = new THREE.DataTexture(g.data, g.width, g.height, THREE.RedFormat, THREE.UnsignedByteType);
  t.unpackAlignment = 1;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
  t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}

const DARK = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat, THREE.UnsignedByteType);
DARK.needsUpdate = true;

/** Lo que leen todos los materiales con la luz de las farolas: el mapa del circuito, su caja (x0, y0, 1/ancho, 1/alto, en
 *  metros), el color y la fuerza de la luz (0 de día) y el alto de las cabezas. Uno para toda la escena. */
export const GROUND_LIGHT = {
  lampMap: { value: DARK as THREE.Texture },
  lampBox: { value: new THREE.Vector4(0, 0, 1, 1) },
  lampColor: { value: new THREE.Color('#ffffff') },
  lampStrength: { value: 0 },
  lampTop: { value: 12 },
};

/** Vuelve a dejar la escena sin luz de farolas (al quitar las de un circuito). */
export function clearGroundLight(): void {
  GROUND_LIGHT.lampMap.value = DARK;
  GROUND_LIGHT.lampStrength.value = 0;
}

const VERTEX = `
  vec4 lampP = vec4(transformed, 1.0);
  #ifdef USE_BATCHING
    lampP = batchingMatrix * lampP;
  #endif
  #ifdef USE_INSTANCING
    lampP = instanceMatrix * lampP;
  #endif
  vLampW = (modelMatrix * lampP).xyz;`;
const FRAGMENT_HEAD = 'uniform sampler2D lampMap;\nuniform vec4 lampBox;\nuniform vec3 lampColor;\nuniform float lampStrength;\nuniform float lampTop;\nvarying vec3 vLampW;\n';
const FRAGMENT = `
  if (lampStrength > 0.0) {
    float lampE = texture2D(lampMap, (vLampW.xz - lampBox.xy) * lampBox.zw).r;
    float lampUp = clamp(dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)), 0.0, 1.0);
    float lampH = 1.0 - smoothstep(lampTop * 0.5, lampTop + 3.0, vLampW.y);
    float lampK = lampStrength * lampE * lampH * (0.45 + 0.55 * lampUp);
    float lampL = dot(diffuseColor.rgb * lampColor, vec3(0.2126, 0.7152, 0.0722)) * lampK;
    float lampKnee = lampL > 1e-4 ? ${LAMP_MAX} * (1.0 - exp(-lampL / ${LAMP_MAX})) / lampL : 1.0;
    totalEmissiveRadiance += diffuseColor.rgb * lampColor * lampK * lampKnee;
  }`;
const KINDS = new Set(['MeshStandardMaterial', 'MeshPhysicalMaterial', 'MeshLambertMaterial', 'MeshPhongMaterial']);

/** Hace que un material sume de noche la luz de las farolas a su color (estándar, físico, Lambert o Phong; los demás no
 *  cambian y devuelve null). Una vez por material, aunque se llame más veces; respeta el parche que ya tuviera. */
export function litByLamps<T extends THREE.Material>(material: T): T | null {
  if (!KINDS.has(material.type)) return null;
  if (material.userData.lampLit) return material;
  material.userData.lampLit = true;
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey === THREE.Material.prototype.customProgramCacheKey ? () => before.toString() : material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer);
    Object.assign(shader.uniforms, GROUND_LIGHT);
    shader.vertexShader = 'varying vec3 vLampW;\n' + shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>' + VERTEX);
    shader.fragmentShader = FRAGMENT_HEAD + shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + FRAGMENT);
  };
  material.customProgramCacheKey = () => key() + '|lamp';
  material.needsUpdate = true;
  return material;
}
