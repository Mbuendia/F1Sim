/**
 * [MC] Valores que comparten todos los materiales del mundo y que cambian en cada fotograma (hora, agua, viento, cielo). Mojar la
 * pista o hacerse de noche solo toca estos valores: ningún material se vuelve a preparar, y por eso no hay parones (MC6).
 */
import * as THREE from 'three';
import { noiseTexture } from './noise';
import { plainSurfaces } from './surfaceMaps';

export type Uniforms = Record<string, { value: any }>;
export const HEADLIGHTS = 14;
/** `relief`: los mapas de relieve y rugosidad de la vista (en calidad baja no se usan; `true`, los lisos). */
export function worldUniforms(relief: boolean | THREE.Texture = true): Uniforms {
  return {
    ...(relief ? { uRelieve: { value: relief === true ? plainSurfaces() : relief } } : {}),
    uNoche: { value: 0 }, uMojado: { value: 0 }, uTiempo: { value: 0 }, uRuido: { value: noiseTexture() },
    uSol: { value: new THREE.Vector3(0, 1, 0) }, uSolColor: { value: new THREE.Color() }, uCielo: { value: new THREE.Color() }, uHorizonte: { value: new THREE.Color() },
    uNubes: { value: 0 }, uDeriva: { value: new THREE.Vector2() },
    uFaros: { value: Array.from({ length: HEADLIGHTS }, () => new THREE.Vector4()) }, uFaroColor: { value: new THREE.Color('#ffffff') }, uFaroFuerza: { value: 0 },
  };
}
