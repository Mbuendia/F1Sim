/**
 * [MC] Mapas de relieve (normal map) y de rugosidad (roughness map) de las superficies del circuito, los boxes y el podio, en una sola
 * textura por capas. [AV9] Las once se calculan en otro hilo (surfaceBake.ts) con las recetas de surfaceRecipes.ts, sin descargar nada.
 */
import * as THREE from 'three';
import { bakeSurfaces, type Baking } from './surfaceBake';
import { flat, LAYER, LAYERS, MEAN, TILE_M, type Layer } from './surfaceRecipes';

/** Todas las capas lisas, de un punto: lo que se ve hasta que llegan las de verdad (y en las pruebas sin navegador). */
function blank(): THREE.DataArrayTexture {
  const data = new Uint8Array(4 * LAYERS.length); LAYERS.forEach((_, k) => flat(data.subarray(k * 4, k * 4 + 4), k));
  const t = new THREE.DataArrayTexture(data, 1, 1, LAYERS.length);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
let plain: THREE.DataArrayTexture | null = null;
export const plainSurfaces = (): THREE.DataArrayTexture => (plain ??= blank());

/** Las texturas de una vista (la carrera o el podio): una sola copia para todos los circuitos que pasen por ella. */
export class Surfaces {
  readonly texture = blank();
  private side = 0;
  private job: Baking | null = null;
  private ready: Promise<void> = Promise.resolve();
  private loaded = false;
  constructor(private readonly renderer: Pick<THREE.WebGLRenderer, 'initTexture'> | null, private readonly only?: readonly Layer[]) {}

  /** Las pide de `side` puntos de lado. Se cumple cuando están listas (y en la tarjeta, si ya hay); si ya las hay así de grandes o más, son las mismas. */
  want(side: number): Promise<void> {
    if (side <= this.side) return this.ready;
    this.job?.stop();
    this.side = side;
    const job = this.job = bakeSurfaces(side, this.only);
    return (this.ready = job.done.then(data => {
      if (!data || this.job !== job) return;
      this.job = null;
      // La lisa ya puede estar en la tarjeta, con otro tamaño: se quita antes.
      this.texture.dispose();
      Object.assign(this.texture.image, { data, width: side, height: side });
      this.texture.needsUpdate = true;
      this.renderer?.initTexture(this.texture);
      this.loaded = true;
    }));
  }
  /** Suelta la copia del programa, ya subida a la tarjeta. Falso si no había nada que soltar. */
  release(): boolean {
    if (!this.loaded || !this.texture.image.data) return false;
    (this.texture.image as { data: Uint8Array | null }).data = null;
    return true;
  }
  /** La tarjeta las ha perdido y aquí ya no hay copia: se calculan otra vez. */
  again(): Promise<void> { const { side } = this; this.side = 0; this.loaded = false; return this.want(side); }
  dispose(): void { this.side = Infinity; this.job?.stop(); this.job = null; this.texture.dispose(); }
}

/** Para los programas: `relieve(capa, p)` lee la capa en el punto `p` (metros), en dos tamaños para que no se note la repetición: xy, la normal;
 *  z, la rugosidad; w, la altura. `veta(capa, p)`, en uno solo y sin girar: para lo que tiene dirección o dibujo. */
export const SURFACE_GLSL = `
uniform highp sampler2DArray uRelieve;
const float RELM[${LAYERS.length}] = float[${LAYERS.length}](${TILE_M.map(v => v.toFixed(2)).join(', ')});
vec4 veta(float capa, vec2 p) { vec4 a = texture(uRelieve, vec3(p / RELM[int(capa + 0.5)], capa)); return vec4(a.xy * 2.0 - 1.0, a.zw); }
vec4 relieve(float capa, vec2 p) { float t = RELM[int(capa + 0.5)], g = capa < 0.5 ? 0.16 : 0.55; vec4 a = texture(uRelieve, vec3(p / t, capa)), b = texture(uRelieve, vec3(mat2(0.829, 0.559, -0.559, 0.829) * p / (t * 3.7) + 0.31, capa)); vec2 nb = mat2(0.829, -0.559, 0.559, 0.829) * (b.xy * 2.0 - 1.0); return vec4((a.xy * 2.0 - 1.0) * 0.75 + nb * g, mix(a.z, b.z, 0.35), mix(a.w, b.w, 0.35)); }`;

type Shader = { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string };
/** Pone a un material el relieve y la rugosidad de una capa, por su sitio en el mundo: vale para muros, techos y piezas repetidas. */
export function carve(sh: Shader, map: THREE.IUniform | undefined, layer: Layer, power: number): void {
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
