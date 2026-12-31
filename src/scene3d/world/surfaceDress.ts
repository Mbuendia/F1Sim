/** [AV9] Las texturas de las piezas: garajes, cajones de boxes, podio y monos. Cada pieza las toma por su sitio en el mundo, sin coordenadas propias. */
import * as THREE from 'three';
import { SURFACE_GLSL } from './surfaceMaps';
import { LAYER, MEAN, type Layer } from './surfaceRecipes';

type Sh = { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string };
const read = (layer: Layer, p: string, how: 'relieve' | 'veta' = 'relieve') => `${how}(${LAYER[layer]}.0, ${p})`, mean = (layer: Layer) => MEAN[LAYER[layer]].toFixed(2);
const PLACE = `#include <project_vertex>
 { vec4 q = vec4(transformed, 1.0); vec3 n = objectNormal;
#ifdef USE_INSTANCING
 q = instanceMatrix * q; n = mat3(instanceMatrix) * n;
#endif
 vTaP = (modelMatrix * q).xyz; vTaN = mat3(modelMatrix) * n; }`;
const HEAD = `${SURFACE_GLSL}
varying vec3 vTaP; varying vec3 vTaN; vec4 gTa; vec3 gTaT, gTaB; float gTaF, gTaR, gTaL;
/** Junta fina entre piezas de t metros, sin cortarse de lejos: cuando mide menos que un punto, se aclara. */
float raja(float x, float t, float w) { float d = t * (0.5 - abs(fract(x / t) - 0.5)), p = max(fwidth(x), 1e-4); return clamp((w + 0.5 * p - d) / p, 0.0, 1.0) * min(1.0, 2.0 * w / p); }
`;
/** Cómo cae la textura en cada cara: `taQ`, el punto en metros; `taC`, 1 de cerca y 0 de lejos. Cada receta pone su relieve (gTa, gTaF) y su aspereza (gTaR). */
const FACE = `vec3 taN = normalize(vTaN); if (!gl_FrontFacing) taN = -taN; bool taSuelo = abs(taN.y) > 0.7; gTaT = taSuelo ? vec3(1.0, 0.0, 0.0) : normalize(vec3(-taN.z, 0.0, taN.x) + 1e-5); gTaB = taSuelo ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
 vec2 taQ = vec2(dot(vTaP, gTaT), dot(vTaP, gTaB)); float taC = smoothstep(60.0, 12.0, length(vTaP - cameraPosition)); gTaF = 0.0; gTaR = 1.0; gTaL = 0.0;`;
/** Encadena una receta a lo que ya hiciera el material. */
function dress<T extends THREE.Material>(m: T, map: THREE.IUniform, key: string, color: string, shine = ''): T {
  const before = m.onBeforeCompile, was = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer); const sh = shader as unknown as Sh;
    sh.uniforms.uRelieve = map;
    sh.vertexShader = 'varying vec3 vTaP; varying vec3 vTaN;\n' + sh.vertexShader.replace('#include <project_vertex>', PLACE);
    sh.fragmentShader = HEAD + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n { ${FACE}\n ${color} }`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(normal + (viewMatrix * vec4(gTaT * gTa.x + gTaB * gTa.y, 0.0)).xyz * gTaF);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor * gTaR, 0.05, 1.0);')
      .replace('#include <opaque_fragment>', `${shine}#include <opaque_fragment>`);
  };
  const base = was(); m.customProgramCacheKey = () => `${key}|${base}`;
  return m;
}

/** Dentro de los garajes: suelo de resina con juntas y roces, techo y paredes de panel con sus uniones, y goma en lo oscuro. */
const INSIDE = `vec3 k = diffuseColor.rgb; float sat = max(k.r, max(k.g, k.b)) - min(k.r, min(k.g, k.b)), lum = dot(k, vec3(0.3333));
 if (taSuelo && taN.y > 0.0 && lum > 0.2 && sat < 0.06) { gTa = ${read('resina', 'taQ')}; vec4 h = ${read('hormigon', 'taQ * 0.4')}; float junta = max(raja(taQ.x + 1.5, 3.0, 0.007), raja(taQ.y + 1.5, 3.0, 0.007)); gTaF = 0.10 * taC; gTaR = gTa.z / 0.5; diffuseColor.rgb = k * vec3(0.50, 0.515, 0.535) * (0.84 + 0.32 * gTa.w) * (0.84 + 0.32 * h.w) * (1.0 - 0.45 * junta); gTaL = 1.0; }
 else if (taSuelo) { gTa = ${read('chapa', 'taQ')}; gTaF = 0.05 * taC; diffuseColor.rgb = k * (0.92 + 0.16 * gTa.w) * (1.0 - 0.35 * max(raja(taQ.x, 1.2, 0.005), raja(taQ.y, 0.6, 0.005))); }
 else if (lum > 0.045) { gTa = ${read('chapa', 'taQ * vec2(1.0, 0.8)')}; float junta = raja(taQ.x + 0.6, 1.2, 0.004), canto = raja(taQ.x + 0.588, 1.2, 0.006) * (1.0 - junta) * taC; gTaF = 0.045 * taC; gTaR = gTa.z / 0.5; diffuseColor.rgb = k * (0.93 + 0.14 * gTa.w) * (1.0 - 0.38 * junta) * (1.0 + 0.10 * canto); }
 else { gTa = ${read('goma', 'taQ')}; gTaF = 0.10; diffuseColor.rgb = k * (0.75 + 0.5 * gTa.w); }`;
/** La resina devuelve algo de la luz del techo: más cuanto más de lado se mira. */
const RESIN = ` if (gTaL > 0.0) { vec3 V = normalize(cameraPosition - vTaP); outgoingLight += vec3(0.86, 0.90, 0.95) * (0.04 + 0.60 * pow(1.0 - max(V.y, 0.0), 4.0)) * (0.55 + 0.45 * gTa.w) * (1.0 - 0.7 * smoothstep(0.35, 0.6, gTa.z)) * (0.8 + 0.10 * gTa.x); }\n`;
/** Por fuera: hormigón con chorretones y juntas. Lo pintado de color vivo se queda liso. */
const OUTSIDE = `gTa = ${read('hormigon', 'taQ')}; float ch = ${read('hormigon', 'vec2(taQ.x * 1.4, taQ.y * 0.09)')}.w, junta = max(raja(taQ.x, 2.4, 0.006), raja(taQ.y, 1.2, 0.006)), sat = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)), obra = 1.0 - smoothstep(0.25, 0.45, sat);
 gTaF = 0.22 * taC * obra; gTaR = mix(1.0, gTa.z / 0.70, obra); diffuseColor.rgb *= mix(1.0, (0.74 + 0.48 * gTa.w) * (0.82 + 0.34 * ch) * (1.0 - 0.34 * junta), obra);`;
export const garage = <T extends THREE.Material>(m: T, map: THREE.IUniform | undefined, inside: boolean): T => (!map ? m : inside ? dress(m, map, 'taller-dentro', INSIDE, RESIN) : dress(m, map, 'taller-fuera', OUTSIDE));

/** Los cajones pintados: el asfalto de verdad debajo de la pintura, y la pintura gastada por el árido. */
export const boxFloor = <T extends THREE.Material>(m: T, map: THREE.IUniform | undefined): T => (!map ? m : dress(m, map, 'cajon-av9', `gTa = ${read('asfalto', 'taQ')}; vec4 g2 = ${read('hormigon', 'taQ * 0.3')}; float pinta = smoothstep(0.18, 0.45, dot(diffuseColor.rgb, vec3(0.3333))); gTaF = 0.45 * taC;
 diffuseColor.rgb *= mix(1.0, 0.62 + 0.76 * gTa.w, taC) * (0.78 + 0.44 * g2.w) * (1.0 + 0.30 * (gTa.z - 0.88) / 0.12 * taC * (1.0 - pinta)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10), 0.55 * pinta * taC * smoothstep(0.34, 0.12, gTa.w));`));

/** Cada pieza del podio: su capa, su relieve, cuánto cambia el tono, su escala, la junta y el tono de partida. */
const PODIUM: Record<string, { layer: Layer; bump: number; tone: number; rough?: number; scale?: number; joint?: number; base?: number }> = {
  escenario: { layer: 'lagrima', bump: 0.55, tone: 0.9, rough: 0.9 }, tapa: { layer: 'lagrima', bump: 0.40, tone: 0.55, rough: 0.8, scale: 1.5, base: 0.62 }, escalon: { layer: 'chapa', bump: 0.10, tone: 0.45, joint: 0.8 },
  metal: { layer: 'chapa', bump: 0.22, tone: 0.45, scale: 2.4 }, marco: { layer: 'chapa', bump: 0.15, tone: 0.5, scale: 2 }, franja: { layer: 'chapa', bump: 0.06, tone: 0.25 }, peana: { layer: 'chapa', bump: 0.08, tone: 0.3, scale: 3 },
  oro: { layer: 'chapa', bump: 0.05, tone: 0.16, scale: 5 }, plata: { layer: 'chapa', bump: 0.05, tone: 0.16, scale: 5 }, bronce: { layer: 'chapa', bump: 0.05, tone: 0.16, scale: 5 }, cartel: { layer: 'tela', bump: 0.22, tone: 0.30, scale: 0.42 },
};
/** Las capas que usa el podio: las demás no se calculan para él. */
export const PODIUM_LAYERS: readonly Layer[] = ['lagrima', 'chapa', 'tela', 'arena'];
/** Altura media de cada capa: la textura mueve el tono alrededor de ella. */
const HIGH: Partial<Record<Layer, number>> = { lagrima: 0.18, chapa: 0.50, tela: 0.66 };
/** El podio: chapa antideslizante en el suelo, metal cepillado y lona en el cartel. */
export function podiumStage(stage: THREE.Object3D, map: THREE.IUniform): void {
  const done = new Set<THREE.Material>();
  stage.traverse(o => {
    const mesh = o as THREE.Mesh; if (!mesh.isMesh) return;
    for (const m of [mesh.material].flat() as THREE.Material[]) {
      const name = PODIUM[m.name] ? m.name : mesh.name === 'cartel' ? 'cartel' : ''; if (!name || done.has(m)) continue; done.add(m);
      const p = PODIUM[name], drawn = p.layer !== 'chapa';
      dress(m, map, `podio-${name}`, `gTa = ${read(p.layer, `taQ * ${(p.scale ?? 1).toFixed(2)}`, drawn ? 'veta' : 'relieve')}; gTaF = ${p.bump.toFixed(2)}; gTaR = mix(1.0, gTa.z / ${mean(p.layer)}, ${(p.rough ?? 1).toFixed(2)}); diffuseColor.rgb *= ${(p.base ?? 1).toFixed(2)} + ${p.tone.toFixed(2)} * (gTa.w - ${HIGH[p.layer]!.toFixed(2)});${p.joint ? ` diffuseColor.rgb *= 1.0 - 0.5 * raja(taQ.x, ${p.joint.toFixed(2)}, 0.003);` : ''}`);
      m.needsUpdate = true;
    }
  });
}
/** El mono: sarga y arrugas pequeñas, sobre el dibujo que ya lleva, y sin brillo de plástico. */
export function suit<T extends THREE.Material>(m: T, map: THREE.IUniform): T {
  const before = m.onBeforeCompile, base = m.customProgramCacheKey();
  m.onBeforeCompile = function (shader, renderer) {
    before.call(this, shader, renderer); const sh = shader as unknown as Sh;
    sh.uniforms.uRelieve = map;
    sh.fragmentShader = `${SURFACE_GLSL}\nvec4 gMo, gMa;\n` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
#ifdef USE_MAP
 gMo = ${read('tela', 'vMapUv * 1.05', 'veta')}; gMa = ${read('arena', 'vMapUv * vec2(5.2, 4.4)', 'veta')}; diffuseColor.rgb *= (0.78 + 0.34 * gMo.w) * (0.84 + 0.30 * gMa.w);
#endif`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = max(roughnessFactor, 0.82);').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
#ifdef USE_MAP
 { vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition); vec2 ux = dFdx(vMapUv), uy = dFdy(vMapUv); vec3 T = normalize(dx * uy.y - dy * ux.y + 1e-6), B = normalize(dy * ux.x - dx * uy.x + 1e-6); vec2 k = gMo.xy * 0.20 + gMa.xy * 0.34; normal = normalize(normal + T * k.x + B * k.y); }
#endif`);
  };
  m.customProgramCacheKey = () => `${base}|mono-av9`;
  return m;
}
