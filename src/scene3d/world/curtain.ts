/**
 * [MC] Muro cortina para torres con forma propia (llamas de Bakú, luna del Crescent, hoteles curvos): plantas y montantes según su
 * posición, reflejo del cielo, oficinas encendidas de noche y, si lo tiene, un espectáculo de luces.
 */
import * as THREE from 'three';
import type { Uniforms } from './uniforms';

export function curtain(u: Uniforms, o: { key: string; glass: string; frame: string; floor?: number; bay?: number; lit?: number; show?: string; frames?: number }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.16, metalness: 0, side: THREE.DoubleSide }), v = (c: string) => { const q = new THREE.Color(c); return `vec3(${q.r.toFixed(4)}, ${q.g.toFixed(4)}, ${q.b.toFixed(4)})`; };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uNoche: u.uNoche, uTiempo: u.uTiempo, uRuido: u.uRuido, uCielo: u.uCielo, uHorizonte: u.uHorizonte });
    sh.vertexShader = 'varying vec3 vPc, vNc; varying vec2 vUc;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vPc = (modelMatrix * vec4(transformed, 1.0)).xyz; vNc = normalize(mat3(modelMatrix) * normal); vUc = uv;');
    sh.fragmentShader = 'uniform float uNoche, uTiempo; uniform sampler2D uRuido; uniform vec3 uCielo, uHorizonte; varying vec3 vPc, vNc; varying vec2 vUc;\nfloat hc(vec2 p) { return fract(sin(dot(p, vec2(12.9, 78.2))) * 4375.5); }\n' + sh.fragmentShader
      .replace('#include <color_fragment>', `float vid; vec3 luzC = vec3(0.0); { vec3 N = normalize(vNc), V = normalize(cameraPosition - vPc); N *= sign(dot(N, V)); vec2 q = vec2(vUc.x / ${(o.bay ?? 1.6).toFixed(2)}, vUc.y / ${(o.floor ?? 3.9).toFixed(2)}), f = fract(q), w = fwidth(q); float lejos = clamp(1.0 - 1.4 * max(w.x, w.y), 0.0, 1.0);
   float marco = max(1.0 - smoothstep(0.05, 0.05 + w.x, min(f.x, 1.0 - f.x)), 1.0 - smoothstep(0.12, 0.12 + w.y, f.y)) * lejos + 0.24 * (1.0 - lejos); marco *= ${(o.frames ?? 1).toFixed(2)}; vid = 1.0 - marco;
   vec2 c = floor(q); vec3 R = reflect(-V, normalize(N + 0.02 * vec3(hc(c) - 0.5, hc(c + 3.0) - 0.5, hc(c + 7.0) - 0.5))); float F = 0.16 + 0.84 * pow(1.0 - max(dot(N, V), 0.0), 4.0); vec3 cielo = mix(uHorizonte, uCielo, pow(clamp(R.y, 0.0, 1.0), 0.5)); cielo = mix(cielo, vec3(0.86) * (1.0 - uNoche), 0.45 * smoothstep(0.48, 0.75, texture2D(uRuido, R.xz / max(R.y, 0.14) * 0.06).g)); if (R.y < 0.0) cielo *= 0.45;
   diffuseColor.rgb = mix(${v(o.glass)} * (0.75 + 0.5 * hc(c + 11.0)), ${v(o.frame)}, marco); luzC = vid * (${v(o.glass)} * 0.4 + 0.6) * cielo * F * mix(0.95, 0.5, uNoche);
   float pr = step(1.0 - ${(o.lit ?? 0.35).toFixed(2)}, hc(floor(c * vec2(0.34, 1.0)) + 5.0)); luzC += uNoche * vid * pr * mix(vec3(1.0, 0.74, 0.44), vec3(0.85, 0.93, 1.0), step(0.6, hc(c.yy))) * (0.25 + 0.55 * hc(c + 2.0));
   ${o.show ?? ''} }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += luzC;');
  };
  m.customProgramCacheKey = () => `cortina:${o.key}`;
  return m;
}

/** Torre levantada por secciones: `ring(t)` da el contorno a la altura relativa `t`. Las UV van en metros. */
export function loft(H: number, rows: number, sides: number, ring: (t: number, a: number) => [number, number]): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  for (let j = 0; j <= rows; j++) {
    const t = j / rows; let run = 0, last: [number, number] | null = null;
    for (let i = 0; i <= sides; i++) { const p = ring(t, i / sides * Math.PI * 2), q = ring(0.4, i / sides * Math.PI * 2); if (last) run += Math.hypot(q[0] - last[0], q[1] - last[1]); last = q; pos.push(p[0], t * H, p[1]); uv.push(run, t * H); }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) { const a = j * (sides + 1) + i, b = a + 1, c = a + sides + 1, d = c + 1; index.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals();
  return g;
}
