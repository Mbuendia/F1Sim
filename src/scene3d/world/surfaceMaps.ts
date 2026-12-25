/**
 * [MC, 25/12/2026] Mapas de relieve (normal map) y de rugosidad (roughness map) de las superficies del circuito: asfalto con su árido, hierba,
 * grava, arena con ondas, hormigón y chapa. Se calculan una vez, sin descargar nada, y van juntos en una sola textura por capas: rojo y verde,
 * hacia dónde mira cada punto; azul, lo áspero que es; alfa, su altura (lo hondo recibe menos luz).
 */
import * as THREE from 'three';

export const LAYER = { asfalto: 0, hierba: 1, grava: 2, arena: 3, hormigon: 4, chapa: 5 } as const;
/** Metros que mide en el mundo una repetición de cada capa. */
export const TILE_M = [0.9, 1.3, 1.5, 2.6, 2.4, 1.2] as const;
const SIZE = 256;

const H = (x: number, y: number, s: number): number => { let h = (x * 374761393 + y * 668265263 + s * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const wrap = (p: number, n: number): number => ((p % n) + n) % n;
/** Ruido suave que se repite: `cx` × `cy` casillas en toda la capa. */
function soft(x: number, y: number, cx: number, cy: number, s: number): number {
  const fx = x * cx, fy = y * cy, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  const w = (p: number, q: number) => H(wrap(p, cx), wrap(q, cy), s);
  return (w(i, j) * (1 - a) + w(i + 1, j) * a) * (1 - b) + (w(i, j + 1) * (1 - a) + w(i + 1, j + 1) * a) * b;
}
/** Piedras sueltas: altura (0 a 1) de la más cercana, redondeada, y su número. */
function stones(x: number, y: number, c: number, s: number, round: number): [number, number] {
  const i = Math.floor(x * c), j = Math.floor(y * c); let d1 = 9, d2 = 9, id = 0;
  for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
    const a = wrap(i + p, c), b = wrap(j + q, c), d = Math.hypot(i + p + H(a, b, s) - x * c, j + q + H(a, b, s + 1) - y * c);
    if (d < d1) { d2 = d1; d1 = d; id = H(a, b, s + 2); } else if (d < d2) d2 = d;
  }
  return [Math.min(1, (d2 - d1) * round) ** 0.6, id];
}
/** Altura y rugosidad de un punto de cada capa; `rise`, cuánto se nota el relieve. */
const LOOKS: { rise: number; at(x: number, y: number): [number, number] }[] = [
  { rise: 2.1, at: (x, y) => { const [a, i] = stones(x, y, 52, 3, 1.7), [b] = stones(x, y, 26, 9, 1.4), g = soft(x, y, 90, 90, 5); return [0.55 * a * (0.55 + 0.45 * i) + 0.30 * b + 0.15 * g, 0.97 - 0.22 * a * i - 0.06 * g]; } },
  { rise: 3.4, at: (x, y) => { const a = soft(x + 0.03 * soft(x, y, 7, 7, 1), y, 110, 16, 2), b = soft(x, y + 0.04 * soft(x, y, 6, 6, 4), 24, 92, 6), c = soft(x, y, 14, 14, 8); return [0.40 * a + 0.36 * b + 0.24 * c, 0.86 + 0.14 * (1 - a)]; } },
  { rise: 5.0, at: (x, y) => { const [a, i] = stones(x, y, 22, 13, 1.5), [b, k] = stones(x, y, 41, 17, 1.6); return [Math.max(a * (0.45 + 0.55 * i), 0.62 * b * (0.5 + 0.5 * k)), 0.76 + 0.2 * i]; } },
  { rise: 2.0, at: (x, y) => { const w = 0.5 + 0.5 * Math.sin((y * 9 + 0.55 * soft(x, y, 5, 5, 21) + 0.18 * soft(x, y, 13, 13, 22)) * Math.PI * 2); return [0.62 * w ** 1.4 + 0.22 * soft(x, y, 34, 34, 23) + 0.16 * H(Math.floor(x * SIZE), Math.floor(y * SIZE), 24), 0.95 - 0.10 * w]; } },
  { rise: 1.5, at: (x, y) => { const [p] = stones(x, y, 19, 31, 5), a = soft(x, y, 11, 11, 33), b = soft(x, y, 61, 61, 34), c = soft(x, y, 5, 120, 35); return [0.42 * a + 0.24 * b + 0.12 * c + 0.22 * Math.min(1, p * 1.2), 0.78 + 0.18 * b - 0.10 * a]; } },
  { rise: 0.7, at: (x, y) => { const a = soft(x, y, 8, 8, 41), b = soft(x, y, 3, 150, 42), c = soft(x, y, 44, 44, 43); return [0.55 * a + 0.20 * b + 0.25 * c, 0.34 + 0.20 * b + 0.14 * c]; } },
];

let shared: THREE.DataArrayTexture | null = null;
/** La textura de capas, calculada la primera vez (unas décimas de segundo) y compartida por todos los materiales. */
export const surfaceMaps = (): THREE.DataArrayTexture => (shared ??= bake());
function bake(): THREE.DataArrayTexture {
  const data = new Uint8Array(SIZE * SIZE * 4 * LOOKS.length), high = new Float32Array(SIZE * SIZE), rough = new Float32Array(SIZE * SIZE);
  LOOKS.forEach((look, layer) => {
    for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) { const [h, r] = look.at(i / SIZE, j / SIZE); high[j * SIZE + i] = h; rough[j * SIZE + i] = r; }
    const at = (i: number, j: number) => high[wrap(j, SIZE) * SIZE + wrap(i, SIZE)];
    for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
      const nx = (at(i - 1, j) - at(i + 1, j)) * look.rise, ny = (at(i, j - 1) - at(i, j + 1)) * look.rise, l = Math.hypot(nx, ny, 1), k = ((layer * SIZE + j) * SIZE + i) * 4;
      data[k] = 127.5 + 127.5 * nx / l; data[k + 1] = 127.5 + 127.5 * ny / l; data[k + 2] = 255 * Math.min(1, Math.max(0, rough[j * SIZE + i])); data[k + 3] = 255 * Math.min(1, Math.max(0, at(i, j)));
    }
  });
  const t = new THREE.DataArrayTexture(data, SIZE, SIZE, LOOKS.length);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

/** Para los programas: `relieve(capa, p)` lee la capa en el punto `p` (metros), en dos tamaños para que no se note la repetición: xy, la normal;
 *  z, la rugosidad; w, la altura. */
export const SURFACE_GLSL = `
uniform highp sampler2DArray uRelieve;
vec4 relieve(float capa, vec2 p) { float m[6] = float[6](${TILE_M.map(v => v.toFixed(2)).join(', ')}); float t = m[int(capa + 0.5)], g = capa < 0.5 ? 0.16 : 0.55; vec4 a = texture(uRelieve, vec3(p / t, capa)), b = texture(uRelieve, vec3(mat2(0.829, 0.559, -0.559, 0.829) * p / (t * 3.7) + 0.31, capa)); vec2 nb = mat2(0.829, -0.559, 0.559, 0.829) * (b.xy * 2.0 - 1.0); return vec4((a.xy * 2.0 - 1.0) * 0.75 + nb * g, mix(a.z, b.z, 0.35), mix(a.w, b.w, 0.35)); }`;

/** Rugosidad media de cada capa: el mapa sube o baja la del material sin cambiar la que tenía. */
const MEAN = [0.86, 0.93, 0.86, 0.90, 0.82, 0.51];
type Shader = { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string };
/** Pone a un material el relieve y la rugosidad de una capa, por su sitio en el mundo: vale para muros, techos y piezas repetidas. */
export function carve(sh: Shader, map: THREE.IUniform | undefined, layer: keyof typeof LAYER, power: number): void {
  if (!map) return;
  sh.uniforms.uRelieve = map;
  sh.vertexShader = 'varying vec3 vRelP;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
 { vec4 q = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
 q = instanceMatrix * q;
#endif
 vRelP = (modelMatrix * q).xyz; }`);
  sh.fragmentShader = `${SURFACE_GLSL}\nvarying vec3 vRelP; vec4 gRel; vec3 gRelT, gRelB;\n` + sh.fragmentShader
    .replace('#include <color_fragment>', `#include <color_fragment>
 { vec3 g = normalize(cross(dFdx(vRelP), dFdy(vRelP))); bool techo = abs(g.y) > 0.7; gRelT = techo ? vec3(1.0, 0.0, 0.0) : normalize(vec3(-g.z, 0.0, g.x) + 1e-5); gRelB = techo ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
   gRel = relieve(${LAYER[layer].toFixed(1)}, vec2(dot(vRelP, gRelT), dot(vRelP, gRelB))); diffuseColor.rgb *= 1.0 + ${(0.5 * power).toFixed(3)} * (gRel.w - 0.5); }`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor * gRel.z / ${MEAN[LAYER[layer]].toFixed(2)}, 0.04, 1.0);`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n normal = normalize(normal + (viewMatrix * vec4(gRelT * gRel.x + gRelB * gRel.y, 0.0)).xyz * ${power.toFixed(2)});`);
}
