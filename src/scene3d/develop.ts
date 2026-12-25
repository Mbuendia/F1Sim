/**
 * [MC, 25/12/2026] El revelado de la imagen: el tono ACES del cine (el mismo ajuste que three.js, de Stephen Hill), que aclara sin quemar
 * los blancos ni saturar los ocres en sombra. Y su inverso: lo que ya viene con su color final (el cielo, la niebla) entra en la escena con el
 * color que, revelado, da justo el que se quería.
 */
import * as THREE from 'three';

const IN = new THREE.Matrix3().set(0.59719, 0.35458, 0.04823, 0.07600, 0.90834, 0.01566, 0.02840, 0.13383, 0.83777);
const OUT = new THREE.Matrix3().set(1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602);
const IN_BACK = IN.clone().invert(), OUT_BACK = OUT.clone().invert();
/** Lo más claro que se deshace: más arriba, el inverso se dispara. */
const TOP = 0.9;

const back = (y: number): number => {
  const v = Math.min(TOP, Math.max(0, y)), a = 1 - 0.983729 * v, b = 0.0245786 - 0.4329510 * v, c = -(0.000090537 + 0.238081 * v);
  return (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
};
/** Color de la escena (lineal) que, revelado con esa exposición, da `c` (lineal). Cambia y devuelve el mismo objeto. */
export function undevelop(c: THREE.Color, exposure: number): THREE.Color {
  const v = new THREE.Vector3(Math.min(TOP, c.r), Math.min(TOP, c.g), Math.min(TOP, c.b)).applyMatrix3(OUT_BACK);
  v.set(back(v.x), back(v.y), back(v.z)).applyMatrix3(IN_BACK).multiplyScalar(0.6 / exposure);
  return c.setRGB(Math.max(0, v.x), Math.max(0, v.y), Math.max(0, v.z));
}

const mat3 = (m: THREE.Matrix3) => `mat3(${m.elements.map(v => v.toFixed(7)).join(', ')})`;
/** Las dos cuentas para los programas de la tarjeta gráfica: `revela(c, exposicion)` y `desrevela(c, exposicion)`, en lineal. */
export const DEVELOP_GLSL = `
vec3 revela(vec3 c, float e) { vec3 v = ${mat3(IN)} * (c * e / 0.6); v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081); return clamp(${mat3(OUT)} * v, 0.0, 1.0); }
vec3 desrevela(vec3 c, float e) { vec3 y = clamp(${mat3(OUT_BACK)} * min(c, vec3(${TOP})), 0.0, ${TOP}), a = 1.0 - 0.983729 * y, b = 0.0245786 - 0.4329510 * y, k = -(0.000090537 + 0.238081 * y); return max(${mat3(IN_BACK)} * ((-b + sqrt(b * b - 4.0 * a * k)) / (2.0 * a)), 0.0) * 0.6 / e; }`;

/** Las fichas de luz de cada circuito se ajustaron con otro revelado: con este factor, ACES da la misma luz media. */
export const ACES_GAIN = 0.76;
