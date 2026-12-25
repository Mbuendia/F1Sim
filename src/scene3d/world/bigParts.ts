// [MC] público y gradas, edificio de boxes, túnel, yates, pórtico, pasarelas y camiones del paddock.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Tira, barras, lienzo } from './pieces';
import { dentroP } from './monaco';
import { carve, type LAYER } from './surfaceMaps';
import type { Solids } from './solids';
import type { CircuitCharacter, PitLook } from './character';
import { restyled } from './replaced';
import { awnings, front, roof, signTexture, tower, type PitShape } from './pitRoofs';
import { worldTextures } from './data';
import { STAND_STEPS, STAND_TILT } from '../standSteps';
import { roadTunnelFor } from '../roadTunnel';
import { reliefFor } from '../relief';
import { getPitLaneGeometry } from '../../utils/pitLaneGeometry';
type V3 = number[];
type U = Record<string, {
  value: any;
}>;
export const rgb = (h: string) => {
  const c = new THREE.Color(h);
  return [c.r, c.g, c.b];
};
/** Luz propia de las piezas iluminadas: `n` de noche y `d` de día (interiores). */
export function propia<T extends THREE.Material>(m: T, u: U, n: number, d = 0, layer?: keyof typeof LAYER): T {
  m.onBeforeCompile = sh => {
    sh.uniforms.uNoche = u.uNoche;
    sh.fragmentShader = 'uniform float uNoche;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.95, 0.86) * mix(${d.toFixed(3)}, ${n.toFixed(3)}, uNoche);`);
    if (layer) carve(sh, u.uRelieve, layer, 0.35);
  };
  m.customProgramCacheKey = () => `propia${n}/${d}/${u.uRelieve ? layer ?? '' : ''}`;
  return m;
}
/** Barniz: refleja el cielo según el ángulo (cascos de barco, cristales oscuros, carrocerías). */
export function barniz(p: THREE.MeshStandardMaterialParameters, u: U, f0: number, n = 0.12) {
  const m = new THREE.MeshStandardMaterial(p);
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uNoche: u.uNoche, uCielo: u.uCielo, uHorizonte: u.uHorizonte, uRuido: u.uRuido });
    sh.vertexShader = 'varying vec3 vPb;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n { vec4 q = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n q = instanceMatrix * q;\n#endif\n vPb = (modelMatrix * q).xyz; }');
    sh.fragmentShader = 'uniform float uNoche; uniform vec3 uCielo, uHorizonte; uniform sampler2D uRuido; varying vec3 vPb;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `{ vec3 V = normalize(cameraPosition - vPb), N = normalize(inverseTransformDirection(normal, viewMatrix)), R = reflect(-V, N); float F = ${f0.toFixed(3)} + ${(0.95 - f0).toFixed(3)} * pow(1.0 - max(dot(N, V), 0.0), 5.0); vec3 c = mix(uHorizonte, uCielo, pow(max(R.y, 0.0), 0.5)); c = mix(c, vec3(0.9), 0.4 * (1.0 - uNoche) * smoothstep(0.5, 0.75, texture2D(uRuido, R.xz / max(R.y, 0.15) * 0.06).g)); c = mix(uHorizonte * vec3(0.30, 0.34, 0.38), c, smoothstep(-0.06, 0.10, R.y)); outgoingLight = outgoingLight * (1.0 - F) + c * F + diffuseColor.rgb * uNoche * ${n.toFixed(3)}; }\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `barniz${f0}/${n}`;
  return m;
}
export const luzMat = (dia: number, noche: number, color = '#fff2dc') => {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
  const c = m.color.clone();
  m.userData.clave = `${dia}/${noche}/${color}`;
  // `iguales`: los materiales de las mallas en que se ha juntado (merge.ts).
  m.userData.set = (n: boolean) => {
    for (const q of [m, ...(m.userData.iguales as THREE.MeshBasicMaterial[] ?? [])])
      q.color.copy(c).multiplyScalar(n ? noche : dia);
  };
  return m;
};
/** Paredes con las piezas de fachada, a medida que se repiten (la pieza `capa` cada `esc` metros). */
export class Muro {
  p: number[] = [];
  n: number[] = [];
  u: number[] = [];
  c: number[] = [];
  l: number[] = [];
  a: number[] = [];
  t: number[] = [];
  cara(P: V3[], n: V3, capa: number, uv: number[], tam: [
    number,
    number
  ], col: V3, cristal = 0) {
    for (const k of [0, 1, 2, 0, 2, 3]) {
      this.p.push(...P[k]);
      this.n.push(...n);
      this.u.push(uv[k * 2], uv[k * 2 + 1]);
      this.c.push(...col);
      this.l.push(capa, -1, -1, P[0][1] - 3);
      this.a.push(...col);
      this.t.push(tam[0], tam[1], cristal);
    }
  }
  malla(mat: THREE.Material) {
    const g = new THREE.BufferGeometry();
    for (const [n, v, k] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['color', this.c, 3], ['aCel', this.l, 4], ['aAcento', this.a, 3], ['aTam', this.t, 3]] as [
      string,
      number[],
      number
    ][])
      g.setAttribute(n, new THREE.Float32BufferAttribute(v, k));
    return new THREE.Mesh(g, mat);
  }
}
const cubo = (T: Tira, P: (a: number, b: number, y: number) => V3, a0: number, a1: number, b0: number, b1: number, y0: number, y1: number, col: V3) => {
  const o = P(0, 0, 0);
  const A = P(1, 0, 0).map((v, i) => v - o[i]);
  const B = P(0, 1, 0).map((v, i) => v - o[i]);
  const m = (v: V3, s: number) => v.map(x => x * s);
  A[1] = B[1] = 0;
  T.quad(P(a0, b1, y0), P(a1, b1, y0), P(a1, b1, y1), P(a0, b1, y1), B, undefined, col);
  T.quad(P(a0, b0, y0), P(a1, b0, y0), P(a1, b0, y1), P(a0, b0, y1), m(B, -1), undefined, col);
  T.quad(P(a1, b0, y0), P(a1, b1, y0), P(a1, b1, y1), P(a1, b0, y1), A, undefined, col);
  T.quad(P(a0, b0, y0), P(a0, b1, y0), P(a0, b1, y1), P(a0, b0, y1), m(A, -1), undefined, col);
  T.quad(P(a0, b0, y1), P(a1, b0, y1), P(a1, b1, y1), P(a0, b1, y1), [0, 1, 0], undefined, col);
  T.quad(P(a0, b0, y0), P(a1, b0, y0), P(a1, b1, y0), P(a0, b1, y0), [0, -1, 0], undefined, col);
};
/** El público: seis personas de verdad en cuatro posturas, siempre de cara a la cámara y con la camiseta de su color. */
function publico(l: {
  x: number;
  y: number;
  z: number;
}[], u: U, camisetas: string[]) {
  if (!l.length)
    return null;
  const t = worldTextures().personas;
  const g = new THREE.PlaneGeometry(1.1, 2.2).translate(0, 1.3, 0);
  const m = new THREE.MeshLambertMaterial({ map: t, alphaTest: 0.5 });
  const im = new THREE.InstancedMesh(g, m, l.length);
  const cel = new Float32Array(l.length);
  const fase = new Float32Array(l.length);
  const tin = new Float32Array(l.length * 3);
  const M = new THREE.Matrix4();
  const C = camisetas.map(rgb);
  let s = 11;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  l.forEach((p, i) => {
    const k = 0.93 + 0.13 * r();
    im.setMatrixAt(i, M.makeScale(k, k, k).setPosition(p.x + (r() - 0.5) * 0.25, p.z - 0.86 + 0.28 * (r() < 0.3 ? 1 : 0), p.y + (r() - 0.5) * 0.25));
    cel[i] = Math.floor(r() * 6);
    fase[i] = r();
    tin.set(C[Math.floor(r() * C.length)], i * 3);
  });
  g.setAttribute('aCel', new THREE.InstancedBufferAttribute(cel, 1));
  g.setAttribute('aFase', new THREE.InstancedBufferAttribute(fase, 1));
  g.setAttribute('aTinte', new THREE.InstancedBufferAttribute(tin, 3));
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uTiempo: u.uTiempo, uNoche: u.uNoche });
    sh.vertexShader = 'attribute float aCel, aFase; attribute vec3 aTinte; uniform float uTiempo; varying vec3 vTinte; varying vec2 vCelda;\n' + sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n { float fr = aFase > 0.45 ? floor(mod(uTiempo * 1.7 + aFase * 37.0, 3.0)) : 3.0, c = aCel * 4.0 + fr; vMapUv = vec2((mod(c, 8.0) + 0.02 + 0.96 * uv.x) / 8.0, 1.0 - (floor(c / 8.0) + 1.0 - 0.99 * uv.y) / 3.0); vCelda = uv; vTinte = aTinte; }').replace('#include <beginnormal_vertex>', 'vec2 mira = normalize(cameraPosition.xz - instanceMatrix[3].xz); vec3 objectNormal = vec3(mira.x * 0.7, 0.7, mira.y * 0.7);').replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x * mira.y, position.y, -position.x * mira.x);');
    sh.fragmentShader = 'uniform float uNoche; varying vec3 vTinte; varying vec2 vCelda;\n' + sh.fragmentShader.replace('#include <alphatest_fragment>', `{ vec2 q = vMapUv * vec2(1024.0, 768.0); diffuseColor.a *= 1.0 + 0.25 * max(0.0, 0.5 * log2(max(dot(dFdx(q), dFdx(q)), dot(dFdy(q), dFdy(q))))); float y = 0.2 + 2.2 * vCelda.y, x = abs(vCelda.x - 0.5) * 1.1; vec3 c = diffuseColor.rgb; float piel = step(c.b * 1.35, c.r) * step(c.g * 1.12, c.r) * step(0.07, c.r), torso = smoothstep(0.84, 0.88, y) * (1.0 - smoothstep(1.43, 1.46, y)); float k = torso * (x < 0.13 && y < 1.33 ? 1.0 : 1.0 - piel); float lu = dot(c, vec3(0.30, 0.59, 0.11)); diffuseColor.rgb = mix(c, vTinte * (0.45 + 0.85 * sqrt(lu)), k); }\n#include <alphatest_fragment>`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.95, 0.88) * uNoche * 0.42;');
  };
  im.receiveShadow = true;
  im.frustumCulled = false;
  im.name = 'mundo-publico';
  return im;
}
function gradas(tribunas: any[], u: U, carteles: THREE.Texture[], sol: Solids) {
  const T = new Tira();
  const lona = new Tira();
  const rot = carteles.slice(0, 6).map(() => new Tira());
  const hierro: [
    V3,
    V3,
    number
  ][] = [];
  const luz = new Tira();
  const GR = rgb('#a2a5a6');
  const GO = rgb('#75797c');
  const LO = rgb('#1a222c');
  const BA = ['#1d4f9c', '#d4d6d8', '#b3202b', '#1d4f9c', '#e0a51c'].map(rgb);
  let nn = 0;
  for (const s of tribunas) {
    const st = STAND_STEPS[s.model];
    if (!st)
      continue;
    sol.box('grada', s.x, s.y, s.heading, s.length, s.width, s.z ?? 0, (s.z ?? 0) + s.height + 1.2);
    const dx = Math.cos(s.heading);
    const dy = Math.sin(s.heading);
    const nx = -dy;
    const ny = dx;
    const L = s.length;
    const W = s.width;
    const H = s.height;
    const k = STAND_TILT[s.model] ?? 0;
    const z = s.z ?? 0;
    const P = (a: number, v: number, y: number) => [s.x + dx * a + nx * v, z + y + (y > 0.6 ? k * a : 0), s.y + dy * a + ny * v];
    const F = [-nx, 0, -ny];
    const B = [nx, 0, ny];
    const v = (r: number) => -W / 2 + W * st[r][0];
    const paso = (st[st.length - 1][0] - st[0][0]) * W / (st.length - 1);
    const ult = st.length - 1;
    const vu = v(ult) + paso / 2;
    const hu = H * st[ult][1];
    const h0 = H * st[0][1];
    const v0 = v(0) - paso / 2;
    const tr = Math.max(1, Math.round(L / 6));
    for (let r = 0; r <= ult; r++) {
      const y = H * st[r][1];
      const yb = r ? H * st[r - 1][1] : y - 0.4;
      const a = v(r) - paso / 2;
      const b = r < ult ? v(r + 1) - paso / 2 : vu;
      T.quad(P(-L / 2, a, yb), P(L / 2, a, yb), P(L / 2, a, y), P(-L / 2, a, y), F, undefined, GO);
      T.quad(P(-L / 2, a, y), P(L / 2, a, y), P(L / 2, b, y), P(-L / 2, b, y), [0, 1, 0], undefined, GR);
      for (let q = 0; q < tr; q++) {
        const a0 = -L / 2 + 0.6 + q * (L - 1.2) / tr;
        const a1 = a0 + (L - 1.2) / tr - 0.9;
        const c = BA[(q * 2 + (r > ult / 2 ? 1 : 0) + nn) % BA.length];
        const s0 = b - 0.42;
        T.quad(P(a0, s0, y + 0.42), P(a1, s0, y + 0.42), P(a1, b - 0.06, y + 0.42), P(a0, b - 0.06, y + 0.42), [0, 1, 0], undefined, c);
        T.quad(P(a0, s0, y + 0.14), P(a1, s0, y + 0.14), P(a1, s0, y + 0.42), P(a0, s0, y + 0.42), F, undefined, c);
        T.quad(P(a0, b - 0.05, y + 0.42), P(a1, b - 0.05, y + 0.42), P(a1, b - 0.02, y + 0.80), P(a0, b - 0.02, y + 0.80), F, undefined, c);
      }
    }
    // Lonas laterales, trasera y antepecho, con los patrocinadores del juego.
    for (const e of [-1, 1]) {
      const a = e * L / 2;
      const n = [dx * e, 0, dy * e];
      lona.quad(P(a, v0, 0), P(a, vu, 0), P(a, vu, hu + 1), P(a, v0, h0 + 0.9), n, undefined, LO);
      hierro.push([P(a, v0, h0 + 0.95), P(a, vu, hu + 1.05), 0.04]);
    }
    lona.quad(P(-L / 2, vu, 0), P(L / 2, vu, 0), P(L / 2, vu, hu + 1.1), P(-L / 2, vu, hu + 1.1), B, undefined, LO);
    lona.quad(P(-L / 2, v0 - 0.1, 0), P(L / 2, v0 - 0.1, 0), P(L / 2, v0 - 0.1, h0 + 0.85), P(-L / 2, v0 - 0.1, h0 + 0.85), F, undefined, LO);
    hierro.push([P(-L / 2, v0 - 0.1, h0 + 0.98), P(L / 2, v0 - 0.1, h0 + 0.98), 0.045]);
    if (rot.length) {
      const R = rot[nn % rot.length];
      const hb = Math.min(1.15, h0 + 0.7);
      const nb = Math.max(1, Math.round(L / 5));
      R.quad(P(-L / 2, v0 - 0.13, h0 + 0.8 - hb), P(L / 2, v0 - 0.13, h0 + 0.8 - hb), P(L / 2, v0 - 0.13, h0 + 0.8), P(-L / 2, v0 - 0.13, h0 + 0.8), F, [nb, 0, 0, 0, 0, 1, nb, 1]);
      const nt = Math.max(1, Math.round(L / 9));
      R.quad(P(-L / 2, vu + 0.04, hu - 1.3), P(L / 2, vu + 0.04, hu - 1.3), P(L / 2, vu + 0.04, hu + 0.8), P(-L / 2, vu + 0.04, hu + 0.8), B, [0, 0, nt, 0, nt, 1, 0, 1]);
    }
    const nb = Math.max(2, Math.round(L / 5.5));
    for (let q = 0; q <= nb; q++) {
      const a = -L / 2 + q * L / nb;
      const pie = P(a, vu + 0.5, 0);
      const alto = P(a, vu + 0.5, hu + 1.2);
      hierro.push([pie, alto, 0.07], [P(a, vu + 0.5, hu * 0.5), P(a, vu, hu * 0.5), 0.04]);
      if (q < nb) {
        const c = a + L / nb;
        hierro.push([pie, P(c, vu + 0.5, hu * 0.5), 0.035], [P(c, vu + 0.5, hu * 0.5), P(a, vu + 0.5, hu + 1.0), 0.035], [P(a, vu + 0.5, hu * 0.5), P(c, vu + 0.5, hu * 0.5), 0.04]);
      }
    }
    if (s.model === 'grandstand' && restyled(s)) { /* Su techo lo pone el circuito. */ }
    else if (s.model === 'grandstand') {
      const y0 = H + 0.7;
      const y1 = H - 0.4;
      const a = v0 - 1.4;
      const b = vu + 0.8;
      const bl = rgb('#e9eae8');
      const gr = rgb('#c9cbca');
      T.quad(P(-L / 2 - 0.5, a, y0), P(L / 2 + 0.5, a, y0), P(L / 2 + 0.5, b, y1), P(-L / 2 - 0.5, b, y1), [0, 1, 0], undefined, bl);
      T.quad(P(-L / 2 - 0.5, a, y0 - 0.3), P(L / 2 + 0.5, a, y0 - 0.3), P(L / 2 + 0.5, b, y1 - 0.3), P(-L / 2 - 0.5, b, y1 - 0.3), [0, -1, 0], undefined, gr);
      T.quad(P(-L / 2 - 0.5, a, y0 - 0.3), P(L / 2 + 0.5, a, y0 - 0.3), P(L / 2 + 0.5, a, y0), P(-L / 2 - 0.5, a, y0), F, undefined, rgb('#b3202b'));
      for (let q = 0; q <= nb; q++) {
        const c = -L / 2 + q * L / nb;
        hierro.push([P(c, vu + 0.5, hu), P(c, vu + 0.5, y1), 0.09], [P(c, a + 0.4, y0 - 0.38), P(c, b, y1 - 0.38), 0.07], [P(c, vu + 0.5, hu + 1), P(c, (a + b) / 2, (y0 + y1) / 2 - 0.38), 0.05]);
        luz.quad(P(c - 0.06, a + 1, y0 - 0.5), P(c + 0.06, a + 1, y0 - 0.5), P(c + 0.06, b - 1, y1 - 0.5), P(c - 0.06, b - 1, y1 - 0.5), [0, -1, 0]);
      }
    }
    else
      for (let q = 0; q < nb; q += 2) {
        const a = -L / 2 + (q + 0.5) * L / nb;
        const y = hu + 5;
        hierro.push([P(a, vu + 0.5, 0), P(a, vu + 0.5, y), 0.07], [P(a - 0.9, vu + 0.4, y), P(a + 0.9, vu + 0.4, y), 0.05]);
        for (const e of [-0.65, 0, 0.65])
          luz.quad(P(a + e - 0.26, vu + 0.2, y - 0.2), P(a + e + 0.26, vu + 0.2, y - 0.2), P(a + e + 0.26, vu + 0.36, y + 0.22), P(a + e - 0.26, vu + 0.36, y + 0.22), F);
      }
    nn++;
  }
  const G = new THREE.Group();
  const lz = luzMat(0.9, 4);
  const st = { vertexColors: true, side: THREE.DoubleSide, roughness: 0.75 };
  G.add(new THREE.Mesh(T.geo(), propia(new THREE.MeshStandardMaterial(st), u, 0.26)), new THREE.Mesh(lona.geo(), propia(new THREE.MeshStandardMaterial({ ...st, roughness: 0.9 }), u, 0.34)), barras(hierro, '#8d959b'), new THREE.Mesh(luz.geo(), lz));
  rot.forEach((r, i) => {
    if (r.v.length)
      G.add(new THREE.Mesh(r.geo(), propia(new THREE.MeshStandardMaterial({ map: carteles[i], side: THREE.DoubleSide, roughness: 0.7 }), u, 0.5)));
  });
  return { G, luces: [lz], n: nn };
}
const EQUIPOS = ['#ff8000', '#1e41ff', '#e8002d', '#27f4d2', '#229971', '#64c4ff', '#6692ff', '#b6babd', '#0093cc', '#52e252'];
/** Boxes: garajes abiertos con su interior iluminado, planta acristalada con terraza y cubierta que vuela. */
function boxes(look: PitLook, pb: any, ground: (x: number, y: number) => number, u: U, matMuro: THREE.Material, cajas: {
  center: {
    x: number;
    y: number;
  };
  team: {
    color: string;
  };
}[], sol: Solids, garajes: Garaje[], pit: ReturnType<typeof getPitLaneGeometry>) {
  const servicio = pit.serviceArea.map(q => [q.x, q.y] as [number, number]);
  /** Metros que hay delante de un garaje hasta la zona de trabajo o el carril: ahí también va solera, no hierba. */
  const hueco = (a: V3, dx: number, dy: number) => {
    const cerca = pit.fastLane.filter(q => Math.hypot(q.x - a[0], q.y - a[2]) < 24);
    const llega = (x: number, y: number) => dentroP(servicio, x, y) || cerca.some((q, i) => {
      if (!i) return false;
      const o = cerca[i - 1], ux = q.x - o.x, uy = q.y - o.y, t = Math.max(0, Math.min(1, ((x - o.x) * ux + (y - o.y) * uy) / (ux * ux + uy * uy || 1)));
      return Math.hypot(o.x + ux * t - x, o.y + uy * t - y) < pit.fastLaneWidth / 2 - 0.05;
    });
    for (let d = 0; d < 10; d += 0.1) if (llega(a[0] + dx * d, a[2] + dy * d)) return d;
    return 0;
  };
  /** Cada garaje, del equipo que para justo delante; los que no tienen cajón cerca, en gris. */
  const suyo = (q: V3) => {
    let D = 17;
    let c = '#8a9096';
    for (const b of cajas) {
      const l = Math.hypot(b.center.x - q[0], b.center.y - q[2]);
      if (l < D) {
        D = l;
        c = b.team.color;
      }
    }
    return rgb(c);
  };
  const p = pb.points as {
    x: number;
    y: number;
  }[];
  const n = p.length;
  const half = pb.depth / 2;
  const f = pb.front;
  const H = look.heightM;
  const cara = front(look);
  const run = [0];
  const nor = p.map((_, i) => {
    const a = p[Math.max(0, i - 1)];
    const b = p[Math.min(n - 1, i + 1)];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return [-(b.y - a.y) / l * f, (b.x - a.x) / l * f];
  });
  for (let i = 1; i < n; i++)
    run.push(run[i - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y));
  const total = run[n - 1];
  const base = p.map((q, i) => ground(q.x + nor[i][0] * half, q.y + nor[i][1] * half));
  let c = 0;
  const at = (s: number, d: number, y: number) => {
    const q = Math.min(total, Math.max(0, s));
    while (c > 0 && run[c] > q)
      c--;
    while (c < n - 2 && run[c + 1] < q)
      c++;
    const t = (q - run[c]) / (run[c + 1] - run[c] || 1);
    const m = (a: number, b: number) => a + (b - a) * t;
    const ex = s - q;
    const X = m(nor[c][0], nor[c + 1][0]);
    const Y = m(nor[c][1], nor[c + 1][1]);
    return [m(p[c].x, p[c + 1].x) + X * d + Y * f * ex, m(base[c], base[c + 1]) + y, m(p[c].y, p[c + 1].y) + Y * d - X * f * ex];
  };
  const T = new Tira();
  const I = new Tira();
  const luz = new Tira();
  const led = new Tira();
  const vid = new Tira();
  const M = new Muro();
  const BL = rgb(look.wall);
  const GR = BL.map(v => v * 0.8);
  const OS = rgb(look.dark);
  const AC = rgb('#8b9197');
  const N = Math.max(1, Math.round(total / 8));
  const w = total / N;
  const forma: PitShape = { at, total, bays: N, half, height: H, floor: 5.78 };
  const fo = Math.min(9, pb.depth - 1.2);
  const D = half - fo;
  const Y1 = 4.3;
  const Y2 = 5.6;
  for (let k = 0; k < N; k++) {
    const s0 = k * w;
    const s1 = s0 + w;
    const m = (s0 + s1) / 2;
    const eq = suyo(at(m, half + 3.5, 0));
    const o = at(m, 0, 0);
    const q = at(m, 1, 0);
    const F = [q[0] - o[0], 0, q[2] - o[2]];
    const e = at(m + 0.5, 0, 0);
    const g = at(m - 0.5, 0, 0);
    const S = [e[0] - g[0], 0, e[2] - g[2]];
    const puerta = at(m, half, 0);
    garajes.push({ x: puerta[0], y: puerta[2], facing: Math.atan2(F[2], F[0]) });
    {
      const E = [at(s0, half + 0.1, 0), at(s1, half + 0.1, 0), at(s1, -half, 0), at(s0, -half, 0)];
      sol.add('boxes', E.map(v => ({ x: v[0], y: v[2] })), Math.min(...E.map(v => v[1])) - 0.5, o[1] + H);
      const V = [at(s0, half + 0.1, 0), at(s1, half + 0.1, 0), at(s1, half + 2.8, 0), at(s0, half + 2.8, 0)];
      sol.add('boxes', V.map(v => ({ x: v[0], y: v[2] })), o[1] + H - 0.5, o[1] + H);
    }
    const neg = (v: V3) => v.map(x => -x);
    const P = (a: number, b: number, y: number) => at(m + a, b, y);
    const a0 = -w / 2 + 0.45;
    const a1 = w / 2 - 0.45;
    cubo(T, P, -w / 2, a0, half - 0.7, half, 0, Y1, BL);
    cubo(T, P, a1, w / 2, half - 0.7, half, 0, Y1, BL);
    /** Delante del garaje, en cuesta, la solera sigue el terreno; dentro es llana (el terreno se baja debajo: pitFloor.ts). */
    const sube = (a: number, b: number) => { const q = P(a, b, 0); return ground(q[0], q[2]) - q[1]; };
    const cuesta = [a0, 0, a1].some(a => [half, half + 1.5, half + 3].some(b => Math.abs(sube(a, b)) > 0.01));
    const piso = (a: number, b: number) => P(a, b, cuesta ? Math.max(0.03, sube(a, b) + 0.09) : 0.03);
    const losa = (a: number, b: number, d0: number, d1: (x: number) => number, color: string) => {
      const na = cuesta ? 3 : 1, nb = cuesta ? 4 : 1;
      for (let i = 0; i < na; i++) for (let j = 0; j < nb; j++) {
        const x0 = a + (b - a) * i / na, x1 = a + (b - a) * (i + 1) / na, y = (x: number, k: number) => d0 + (d1(x) - d0) * k / nb;
        I.quad(piso(x0, y(x0, j)), piso(x1, y(x1, j)), piso(x1, y(x1, j + 1)), piso(x0, y(x0, j + 1)), [0, 1, 0], undefined, rgb(color));
      }
    };
    for (const [a, b] of [[-w / 2, 0], [0, w / 2]]) {
      const ga = hueco(P(a, half, 0), F[0], F[2]), gb = hueco(P(b, half, 0), F[0], F[2]);
      if (ga || gb) losa(a, b, half - 0.02, x => half + ga + (gb - ga) * (x - a) / (b - a) + 0.12, '#7f8286');
    }
    // Interior: suelo de resina, paredes con franja del equipo, fondo con pantallas y luces de techo.
    I.quad(P(a0, D, 0.03), P(a1, D, 0.03), P(a1, half, 0.03), P(a0, half, 0.03), [0, 1, 0], undefined, rgb('#9a9da0'));
    I.quad(P(a0, D, Y1), P(a1, D, Y1), P(a1, half - 0.7, Y1), P(a0, half - 0.7, Y1), [0, -1, 0], undefined, rgb('#3a3d41'));
    for (const [a, v] of [[a0, S], [a1, neg(S)]] as [
      number,
      V3
    ][]) {
      // Hasta el pilar: en el mismo plano que su costado, los dos se peleaban y salían dientes de sierra.
      I.quad(P(a, D, 0), P(a, half - 0.7, 0), P(a, half - 0.7, Y1), P(a, D, Y1), v, undefined, rgb('#dcdee0'));
      I.quad(P(a + (a < 0 ? 0.02 : -0.02), D, 2.2), P(a + (a < 0 ? 0.02 : -0.02), half - 0.7, 2.2), P(a + (a < 0 ? 0.02 : -0.02), half - 0.7, 2.75), P(a + (a < 0 ? 0.02 : -0.02), D, 2.75), v, undefined, eq);
    }
    I.quad(P(a0, D, 0), P(a1, D, 0), P(a1, D, Y1), P(a0, D, Y1), F, undefined, eq.map(v => v * 0.35 + 0.02));
    for (let i = -1; i <= 1; i++)
      led.quad(P(i * 1.5 - 0.6, D + 0.05, 2.3), P(i * 1.5 + 0.6, D + 0.05, 2.3), P(i * 1.5 + 0.6, D + 0.05, 3.0), P(i * 1.5 - 0.6, D + 0.05, 3.0), F, undefined, i ? [0.05, 0.16, 0.30] : [0.08, 0.26, 0.12]);
    for (const x of [-2, 0, 2])
      luz.quad(P(x - 0.09, D + 0.8, Y1 - 0.06), P(x + 0.09, D + 0.8, Y1 - 0.06), P(x + 0.09, half - 1.2, Y1 - 0.06), P(x - 0.09, half - 1.2, Y1 - 0.06), [0, -1, 0]);
    for (const [x, ww, h, col] of [[a0 + 0.8, 1.3, 1.05, eq], [a1 - 0.8, 1.3, 1.05, eq], [-0.9, 1.5, 0.95, AC], [1.0, 1.4, 0.95, OS]] as [
      number,
      number,
      number,
      V3
    ][]) {
      cubo(I, P, x - ww / 2, x + ww / 2, D + 0.15, D + 0.85, 0.12, h, col);
      cubo(I, P, x - ww / 2 - 0.02, x + ww / 2 + 0.02, D + 0.12, D + 0.9, h, h + 0.05, OS);
    }
    for (const x of [a0 + 0.55, a1 - 0.55])
      for (let j = 0; j < 2; j++)
        for (let i = 0; i < 4; i++) {
          const cy = D + 2.0 + j * 0.85;
          const y = 0.05 + i * 0.36;
          for (let z = 0; z < 10; z++) {
            const A = z * 0.6283;
            const B = A + 0.6283;
            const R = 0.36;
            const v = (an: number, yy: number) => P(x + Math.cos(an) * R, cy + Math.sin(an) * R, yy);
            const nr = v((A + B) / 2, 0);
            const o2 = P(x, cy, 0);
            I.quad(v(A, y), v(B, y), v(B, y + 0.33), v(A, y + 0.33), [nr[0] - o2[0], 0, nr[2] - o2[2]], undefined, rgb('#17181a'));
          }
        }
    // Dintel con el color del equipo y su línea de luz.
    T.quad(P(-w / 2, half, Y1), P(w / 2, half, Y1), P(w / 2, half, Y2), P(-w / 2, half, Y2), F, undefined, OS);
    T.quad(P(-w / 2 + 0.1, half + 0.03, Y1 + 0.16), P(w / 2 - 0.1, half + 0.03, Y1 + 0.16), P(w / 2 - 0.1, half + 0.03, Y2 - 0.3), P(-w / 2 + 0.1, half + 0.03, Y2 - 0.3), F, undefined, eq);
    luz.quad(P(-w / 2, half + 0.04, Y1 + 0.02), P(w / 2, half + 0.04, Y1 + 0.02), P(w / 2, half + 0.04, Y1 + 0.09), P(-w / 2, half + 0.04, Y1 + 0.09), F);
    // Terraza, barandilla de vidrio, planta de cristal y cubierta con luces por debajo.
    cubo(T, P, -w / 2, w / 2, half - 2.2, half + 1.3, Y2 - 0.12, Y2 + 0.18, BL);
    vid.quad(P(-w / 2, half + 1.22, Y2 + 0.2), P(w / 2, half + 1.22, Y2 + 0.2), P(w / 2, half + 1.22, Y2 + 1.25), P(-w / 2, half + 1.22, Y2 + 1.25), F);
    cubo(T, P, -w / 2, w / 2, half + 1.19, half + 1.25, Y2 + 1.24, Y2 + 1.31, AC);
    cubo(T, P, -w / 2 - 0.09, -w / 2 + 0.09, half + 0.9, half + 1.1, Y2, H, GR);
    const lit = (k * 7) % 5 !== 0 ? 32 : 0;
    const U0 = k * 2;
    const yv = Y2 + 0.18;
    M.cara([P(-w / 2, half - 1.6, yv), P(w / 2, half - 1.6, yv), P(w / 2, half - 1.6, H - 0.5), P(-w / 2, half - 1.6, H - 0.5)], F, cara.layer + (cara.glass ? lit : 0), [U0, 0, U0 + 2, 0, U0 + 2, 1, U0, 1], [w / 2, H - 0.5 - yv], cara.color, cara.glass);
    luz.quad(P(-0.6, half + 0.2, H - 0.53), P(0.6, half + 0.2, H - 0.53), P(0.6, half + 0.4, H - 0.53), P(-0.6, half + 0.4, H - 0.53), [0, -1, 0]);
    const pie = Math.min(0, ground(P(0, -half, 0)[0], P(0, -half, 0)[2]) - P(0, 0, 0)[1]) - 0.2;
    M.cara([P(-w / 2, -half, pie), P(w / 2, -half, pie), P(w / 2, -half, Y2), P(-w / 2, -half, Y2)], neg(F), 25, [k * 2, 0, k * 2 + 2, 0, k * 2 + 2, 2, k * 2, 2], [4, 3.6], BL.map(v => v * 0.86));
    M.cara([P(-w / 2, -half, Y2), P(w / 2, -half, Y2), P(w / 2, -half, H - 0.5), P(-w / 2, -half, H - 0.5)], neg(F), cara.layer + (cara.glass && (k * 5) % 7 > 1 ? 32 : 0), [U0, 0, U0 + 2, 0, U0 + 2, 1, U0, 1], [w / 2, H - 0.5 - Y2], cara.color, cara.glass);
    // La espalda, al paddock: marquesina, puerta de cada garaje con su color y su luz.
    if (!pb.espalda) {
      const a = -half;
      const B = neg(F);
      cubo(T, P, -w / 2, w / 2, a - 1.7, a, Y2 - 0.32, Y2 - 0.06, BL);
      cubo(T, P, -w / 2 + 0.6, -w / 2 + 3.0, a - 0.07, a, 0, 2.7, OS);
      T.quad(P(-w / 2 + 0.6, a - 0.09, 2.85), P(w / 2 - 0.6, a - 0.09, 2.85), P(w / 2 - 0.6, a - 0.09, 3.7), P(-w / 2 + 0.6, a - 0.09, 3.7), B, undefined, eq);
      cubo(T, P, 0.2, w / 2 - 0.6, a - 0.06, a, 0, 2.7, GR);
      luz.quad(P(-w / 2, a - 1.5, Y2 - 0.34), P(w / 2, a - 1.5, Y2 - 0.34), P(w / 2, a - 1.3, Y2 - 0.34), P(-w / 2, a - 1.3, Y2 - 0.34), [0, -1, 0]);
      luz.quad(P(-w / 2 + 0.6, a - 0.1, 2.76), P(w / 2 - 0.6, a - 0.1, 2.76), P(w / 2 - 0.6, a - 0.1, 2.83), P(-w / 2 + 0.6, a - 0.1, 2.83), B);
    }
    // Mónaco: la espalda da a la recta. Puerta de servicio y banda del equipo abajo, balcón y cristalera arriba.
    if (pb.espalda) {
      const a = -half;
      const B = neg(F);
      T.quad(P(-w / 2, a - 0.02, 3.05), P(w / 2, a - 0.02, 3.05), P(w / 2, a - 0.02, 4.2), P(-w / 2, a - 0.02, 4.2), B, undefined, OS);
      T.quad(P(-w / 2 + 0.12, a - 0.05, 3.2), P(w / 2 - 0.12, a - 0.05, 3.2), P(w / 2 - 0.12, a - 0.05, 4.05), P(-w / 2 + 0.12, a - 0.05, 4.05), B, undefined, eq);
      cubo(T, P, -1.25, 1.25, a - 0.06, a, 0, 2.7, GR);
      for (const s of [-1, 1])
        T.quad(P(s * 0.6 - 0.54, a - 0.08, 0.05), P(s * 0.6 + 0.54, a - 0.08, 0.05), P(s * 0.6 + 0.54, a - 0.08, 2.55), P(s * 0.6 - 0.54, a - 0.08, 2.55), B, undefined, OS);
      for (const s of [-1, 1])
        cubo(T, P, s * (w / 2 - 1.3) - 0.75, s * (w / 2 - 1.3) + 0.75, a - 0.42, a, 0.5, 1.5, AC);
      cubo(T, P, -w / 2, w / 2, a - 1.15, a, Y2 - 0.1, Y2 + 0.12, BL);
      vid.quad(P(-w / 2, a - 1.1, Y2 + 0.14), P(w / 2, a - 1.1, Y2 + 0.14), P(w / 2, a - 1.1, Y2 + 1.15), P(-w / 2, a - 1.1, Y2 + 1.15), B);
      cubo(T, P, -w / 2, w / 2, a - 1.13, a - 1.07, Y2 + 1.14, Y2 + 1.21, AC);
      cubo(T, P, -w / 2 - 0.05, -w / 2 + 0.05, a - 1.14, a - 1.04, Y2 + 0.1, Y2 + 1.2, AC);
      M.cara([P(-w / 2 + 0.3, a - 0.05, Y2 + 0.12), P(w / 2 - 0.3, a - 0.05, Y2 + 0.12), P(w / 2 - 0.3, a - 0.05, H - 0.9), P(-w / 2 + 0.3, a - 0.05, H - 0.9)], B, 16 + lit, [U0, 0, U0 + 2, 0, U0 + 2, 1, U0, 1], [w / 2, H - 1 - Y2], rgb('#d9dcde'), 1);
      cubo(T, P, -w / 2, w / 2, a - 1.5, a - 0.5, H - 0.42, H - 0.08, BL);
      luz.quad(P(-w / 2, a - 0.07, 4.24), P(w / 2, a - 0.07, 4.24), P(w / 2, a - 0.07, 4.32), P(-w / 2, a - 0.07, 4.32), B);
    }
    if (k % 3 === 0 && look.roof === 'vuelo' && !(look.tower && k > N - 3)) {
      cubo(T, P, -1.6, 1.4, -2.2, 0.4, H, H + 1.3, GR);
      cubo(T, P, 2.0, 3.1, -1.6, -0.2, H, H + 0.9, AC);
    }
  }
  for (const [s, e] of [[0, -1], [total, 1]]) {
    const a = at(s, 0, 0);
    const b = at(s + e, 0, 0);
    M.cara([at(s, -half, -0.3), at(s, half, -0.3), at(s, half, H - 0.5), at(s, -half, H - 0.5)], [b[0] - a[0], 0, b[2] - a[2]], 25, [0, 0, pb.depth / 4, 0, pb.depth / 4, 3, 0, 3], [4, 3.6], rgb('#cfd2d4'));
  }
  const cima = roof(look, forma, T, luz, led);
  awnings(look, forma, T);
  const torre = tower(look, forma, T, luz);
  if (cima > H + 0.2)
    for (let k = 0; k < N; k++) {
      const E = [at(k * w, half, 0), at((k + 1) * w, half, 0), at((k + 1) * w, -half, 0), at(k * w, -half, 0)];
      sol.add('boxes', E.map(v => ({ x: v[0], y: v[2] })), at(k * w, 0, 0)[1] + H, at(k * w, 0, 0)[1] + cima);
    }
  if (torre) {
    const E = [at(torre.s0, torre.d0, 0), at(torre.s1, torre.d0, 0), at(torre.s1, torre.d1, 0), at(torre.s0, torre.d1, 0)];
    sol.add('boxes', E.map(v => ({ x: v[0], y: v[2] })), E[0][1] + H, E[0][1] + torre.top);
  }
  const remates: THREE.Mesh[] = [];
  if (half > 4.6)
    for (const [s, e] of [[0, -1], [total, 1]]) {
      const Z = (o: number, d: number, y: number) => at(s + e * o, d, y);
      const a = at(s, 0, 0);
      const b = at(s + e, 0, 0);
      const nn = [b[0] - a[0], 0, b[2] - a[2]];
      const g0 = e < 0 ? -1 : 1;
      M.cara([Z(0.05, -g0 * 4.2, Y2 + 0.2), Z(0.05, g0 * 4.2, Y2 + 0.2), Z(0.05, g0 * 4.2, H - 0.9), Z(0.05, -g0 * 4.2, H - 0.9)], nn, 48, [0, 0, 4, 0, 4, 1, 0, 1], [4.2, 4.4], rgb('#d9dcde'), 1);
      const t = signTexture(look, e < 0);
      const q = new Tira();
      q.quad(Z(0.07, -4.4, 0.7), Z(0.07, 4.4, 0.7), Z(0.07, 4.4, 5.1), Z(0.07, -4.4, 5.1), nn, e * f < 0 ? [0, 0, 1, 0, 1, 1, 0, 1] : [1, 0, 0, 0, 0, 1, 1, 1]);
      remates.push(new THREE.Mesh(q.geo(), propia(new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.6 }), u, 0.3)));
    }
  const G = new THREE.Group();
  const st = { vertexColors: true, side: THREE.DoubleSide };
  const lz = luzMat(1.4, 1.9);
  const ld = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, color: new THREE.Color(3, 3, 3) });
  G.add(new THREE.Mesh(T.geo(), propia(new THREE.MeshStandardMaterial({ ...st, roughness: 0.55 }), u, 0.10)), new THREE.Mesh(I.geo(), propia(new THREE.MeshStandardMaterial({ ...st, roughness: 0.5 }), u, 0.30, 0.42)), new THREE.Mesh(luz.geo(), lz), new THREE.Mesh(led.geo(), ld), M.malla(matMuro), new THREE.Mesh(vid.geo(), new THREE.MeshStandardMaterial({ color: '#a9c4c9', transparent: true, opacity: 0.28, roughness: 0.08, side: THREE.DoubleSide, depthWrite: false })), ...remates);
  return { G, luces: [lz], n: N };
}
/** Túnel: paredes de panel esmaltado, techo claro y dos líneas de luz seguidas. */
function tunel(id: string, track: any, u: U) {
  const t = roadTunnelFor(id);
  if (!t)
    return null;
  const pts = track.points;
  const n = pts.length;
  const hw = (track.trackWidthMeters || 12) / 2 + 1.5;
  const C = t.clearanceM;
  const rel = reliefFor(id);
  const at = (i: number, d: number, y: number) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return [pts[i].x - (b.y - a.y) / l * d, (rel ? rel.trackHeight(i / n) : 0) + y, pts[i].y + (b.x - a.x) / l * d];
  };
  const pared = new Tira();
  const techo = new Tira();
  const luz = new Tira();
  let r = 0;
  for (let i = t.first; i < t.last; i++) {
    const j = i + 1;
    const l = Math.hypot(pts[j].x - pts[i].x, pts[j].y - pts[i].y);
    const sd = -t.seaSide;
    const o = at(i, 0, 0);
    const q = at(i, -sd, 0);
    const N = [q[0] - o[0], 0, q[2] - o[2]];
    const d = sd * (hw - 0.05);
    pared.quad(at(i, d, 0), at(j, d, 0), at(j, d, C - 0.8), at(i, d, C - 0.8), N, [r / 6, 0, (r + l) / 6, 0, (r + l) / 6, 1, r / 6, 1]);
    techo.quad(at(i, d, C - 0.8), at(j, d, C - 0.8), at(j, sd * (hw - 1.52), C - 0.04), at(i, sd * (hw - 1.52), C - 0.04), [N[0], -1, N[2]], undefined, rgb('#8d8b85'));
    techo.quad(at(i, -(hw - 1.5), C - 0.04), at(j, -(hw - 1.5), C - 0.04), at(j, hw - 1.5, C - 0.04), at(i, hw - 1.5, C - 0.04), [0, -1, 0], undefined, i % 6 < 1 ? rgb('#5d5c58') : rgb('#79776f'));
    for (const e of [-1, 1])
      luz.quad(at(i, e * (hw - 2.6) - 0.16, C - 0.1), at(j, e * (hw - 2.6) - 0.16, C - 0.1), at(j, e * (hw - 2.6) + 0.16, C - 0.1), at(i, e * (hw - 2.6) + 0.16, C - 0.1), [0, -1, 0]);
    r += l;
  }
  const mapa = lienzo(384, 256, g => {
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, '#f4efe2');
    gr.addColorStop(0.55, '#d8d2c2');
    gr.addColorStop(1, '#a9a293');
    g.fillStyle = gr;
    g.fillRect(0, 0, 384, 256);
    g.fillStyle = 'rgba(60,55,48,.55)';
    for (let x = 0; x < 384; x += 96)
      g.fillRect(x, 0, 2, 256);
    for (const y of [64, 128, 190])
      g.fillRect(0, y, 384, 2);
    g.fillStyle = '#6b665b';
    g.fillRect(0, 214, 384, 42);
    g.fillStyle = '#b3202b';
    g.fillRect(0, 208, 384, 5);
    g.fillStyle = '#138a4c';
    g.fillRect(180, 92, 26, 18);
    g.fillStyle = '#fff';
    g.fillRect(186, 97, 14, 8);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = `rgba(50,44,36,${Math.random() * 0.07})`;
      g.fillRect(Math.random() * 384, Math.random() * 200, 2 + Math.random() * 6, 30 + Math.random() * 120);
    }
  });
  const G = new THREE.Group();
  const lz = luzMat(2.6, 3.2, '#fff0cf');
  G.add(new THREE.Mesh(pared.geo(), propia(new THREE.MeshStandardMaterial({ map: mapa, roughness: 0.35, side: THREE.DoubleSide }), u, 0.55, 0.55)), new THREE.Mesh(techo.geo(), propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), u, 0.42, 0.42)), new THREE.Mesh(luz.geo(), lz));
  return { G, luces: [lz], n: t.last - t.first };
}
/** Un yate de `L` metros: casco afinado con brusca, cubierta de teca, pisos con proa redondeada y banda de cristal. */
export function yate(L: number, B: number, H: number, grande: boolean, casco: V3) {
  const K = new Tira();
  const V = new Tira();
  const BL = rgb('#f3f3f0');
  const TE = rgb('#bd9a72');
  const GR = rgb('#cfd3d6');
  const N = 26;
  const hb = (t: number) => B / 2 * Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.42) / 0.58), 2.4)), 0.72) * (0.86 + 0.14 * Math.min(1, t * 4));
  const fr = H * 0.24;
  const sh = (t: number) => fr * (0.92 + 0.62 * Math.pow(t, 2.4));
  const X = (t: number, y: number) => -L / 2 + L * t * (0.93 + 0.07 * Math.min(1, y / sh(1)));
  const an = (t: number, y: number) => {
    const k = Math.min(1, Math.max(0, y / sh(t)));
    return hb(t) * (0.80 - 0.34 * t * t + (0.20 + 0.34 * t * t) * Math.pow(k, 0.7)) + (t > 0.99 ? 0.03 : 0);
  };
  const cruz = (a: V3, b: V3, c: V3) => {
    const u = b.map((v, i) => v - a[i]);
    const w = c.map((v, i) => v - a[i]);
    return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  };
  const cara = (T: Tira, a: V3, b: V3, c: V3, d: V3, col: V3, fuera: V3) => {
    let n = cruz(a, b, c);
    if (n[0] ** 2 + n[1] ** 2 + n[2] ** 2 < 1e-9)
      n = cruz(a, c, d);
    if (n[0] * fuera[0] + n[1] * fuera[1] + n[2] * fuera[2] < 0)
      n = n.map(v => -v);
    T.quad(a, b, c, d, n, undefined, col);
  };
  for (let i = 0; i < N; i++) {
    const t0 = i / N;
    const t1 = (i + 1) / N;
    for (const s of [-1, 1]) {
      const P = (t: number, f: number) => {
        const y = -0.6 + (sh(t) + 0.6) * f;
        return [X(t, y), y, s * an(t, Math.max(0, y))];
      };
      for (const [f0, f1] of [[0, 0.3], [0.3, 0.6], [0.6, 0.82], [0.82, 1]])
        cara(K, P(t0, f0), P(t1, f0), P(t1, f1), P(t0, f1), f0 === 0 ? casco.map(v => v * 0.55) : casco, [0, 0, s]);
      if (t0 > 0.18 && t1 < 0.74 && i % (grande ? 4 : 3)) {
        const Q = (t: number, f: number) => {
          const p = P(t, f);
          p[2] += s * 0.03;
          return p;
        };
        cara(V, Q(t0 + 0.002, 0.62), Q(t1 - 0.002, 0.62), Q(t1 - 0.002, 0.76), Q(t0 + 0.002, 0.76), rgb('#11161b'), [0, 0, s]);
      }
    }
    const y0 = sh(t0) - 0.3;
    const y1 = sh(t1) - 0.3;
    K.quad([X(t0, y0), y0, -an(t0, y0) + 0.08], [X(t1, y1), y1, -an(t1, y1) + 0.08], [X(t1, y1), y1, an(t1, y1) - 0.08], [X(t0, y0), y0, an(t0, y0) - 0.08], [0, 1, 0], undefined, TE);
  }
  for (const s of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const f = (t: number) => [X(t, sh(t)), sh(t) - 0.02, s * an(t, sh(t))];
      const a = 0.93 + i * 0.0175;
      const b = a + 0.0175;
      K.quad(f(a), f(b), [X(b, sh(b)), sh(b) - 0.02, 0], [X(a, sh(a)), sh(a) - 0.02, 0], [0, 1, 0], undefined, BL);
    }
  K.quad([X(0, 0), -0.6, -an(0, 0)], [X(0, 0), -0.6, an(0, 0)], [X(0, 0), sh(0), an(0, sh(0))], [X(0, 0), sh(0), -an(0, sh(0))], [-1, 0, 0], undefined, casco);
  K.quad([-L / 2 - L * 0.05, 0.45, -B * 0.36], [-L / 2 + 0.1, 0.45, -B * 0.36], [-L / 2 + 0.1, 0.45, B * 0.36], [-L / 2 - L * 0.05, 0.45, B * 0.36], [0, 1, 0], undefined, TE);
  K.quad([-L / 2 - L * 0.05, 0.1, -B * 0.36], [-L / 2 - L * 0.05, 0.1, B * 0.36], [-L / 2 - L * 0.05, 0.45, B * 0.36], [-L / 2 - L * 0.05, 0.45, -B * 0.36], [-1, 0, 0], undefined, BL);
  let y = sh(0.35) - 0.28;
  const pisos = grande ? 3 : 2;
  const hp = (H * 0.92 - y) / (pisos + 0.55);
  for (let k = 0; k < pisos; k++) {
    const xa = L * (-0.36 + 0.055 * k);
    const xb = L * (0.235 - 0.085 * k);
    const w = B / 2 * (0.82 - 0.10 * k);
    const M = 14;
    const cont = (e: number, back = 0): V3[] => {
      const o: V3[] = [[xa - back, 0, -w - e]];
      const c = xb - w * 1.7;
      for (let i = 0; i <= M; i++) {
        const a = -Math.PI / 2 + Math.PI * i / M;
        o.push([c + (w * 1.7 + e) * Math.pow(Math.cos(a), 0.85), 0, (w + e) * Math.sin(a)]);
      }
      o.push([xa - back, 0, w + e]);
      return o;
    };
    const sub = (l: V3[], h: number, inc: number) => l.map(p => [p[0] - (p[0] > xb - w * 1.7 ? inc * (p[0] - (xb - w * 1.7)) / (w * 1.7) : 0), h, p[2]]);
    const A = cont(0);
    const anillo = (T: Tira, b0: V3[], b1: V3[], col: V3) => {
      for (let i = 0; i < b0.length; i++) {
        const j = (i + 1) % b0.length;
        const m = [(b0[i][0] + b0[j][0]) / 2 - (xa + xb) / 2, 0.2, (b0[i][2] + b0[j][2]) / 2 * 3];
        cara(T, b0[i], b0[j], b1[j], b1[i], col, m);
      }
    };
    const g0 = y + hp * 0.30;
    const g1 = y + hp * 0.84;
    const inc = hp * 0.75;
    anillo(K, sub(A, y, 0), sub(A, g0, inc * 0.3), BL);
    anillo(V, sub(A, g0, inc * 0.3), sub(A, g1, inc * 0.84), rgb('#0e1318'));
    anillo(K, sub(A, g1, inc * 0.84), sub(A, y + hp, inc), BL);
    const R = cont(0.32, L * 0.055);
    const r0 = sub(R, y + hp, inc);
    const r1 = sub(R, y + hp + 0.16, inc);
    anillo(K, r0, r1, BL);
    for (let i = 1; i + 1 < r1.length; i++) {
      K.quad(r1[0], r1[i], r1[i + 1], r1[0], [0, 1, 0], undefined, k < pisos - 1 ? GR : BL);
      K.quad(r0[0], r0[i], r0[i + 1], r0[0], [0, -1, 0], undefined, BL);
    }
    for (const s of [-1, 1])
      cubo(K, (a, b, h) => [a, h, b], xa - L * 0.045, xa - L * 0.045 + 0.12, s * w - 0.06, s * w + 0.06, y, y + hp, BL);
    y += hp + 0.16;
  }
  const x0 = -L * 0.10;
  for (const s of [-1, 1])
    cara(K, [x0 - 0.9, y, s * B * 0.20], [x0 + 0.5, y, s * B * 0.20], [x0 - 0.5, y + hp * 0.8, s * B * 0.17], [x0 - 1.2, y + hp * 0.8, s * B * 0.17], BL, [0, 0, s]);
  cubo(K, (a, b, h) => [a, h, b], x0 - 1.3, x0 - 0.4, -B * 0.19, B * 0.19, y + hp * 0.8, y + hp * 0.95, BL);
  const bola = new THREE.SphereGeometry(B * 0.07, 10, 7).toNonIndexed();
  for (const s of [-1, 1]) {
    const bp = bola.attributes.position;
    const bn = bola.attributes.normal;
    for (let i = 0; i < bp.count; i++) {
      K.v.push(bp.getX(i) + x0 - 0.8, bp.getY(i) + y + hp * 0.95 + B * 0.06, bp.getZ(i) + s * B * 0.11);
      K.n.push(bn.getX(i), bn.getY(i), bn.getZ(i));
      K.uv.push(0, 0);
      K.c.push(...BL);
    }
  }
  cubo(K, (a, b, h) => [a, h, b], x0 - 0.85, x0 - 0.77, -0.04, 0.04, y + hp * 0.95, y + hp * 1.9, GR);
  return { K: K.geo(), V: V.geo() };
}
export interface Garaje {
  x: number;
  y: number;
  facing: number;
}
export function grandes(e: {
  ficha: CircuitCharacter;
  sol: Solids;
  garajes: Garaje[];
  tribunas: any[];
  asientos: {
    x: number;
    y: number;
    z: number;
  }[];
  camisetas: string[];
  track: any;
  id: string;
  ground: (x: number, y: number) => number;
  sc: any;
  items: any[];
  u: U;
  ed: any;
  carteles: THREE.Texture[];
  nivel: number | null;
}) {
  const { sol, id, sc, items, carteles, u } = e;
  const grupo = new THREE.Group();
  const luces: THREE.MeshBasicMaterial[] = [];
  const info: Record<string, number> = {};
  grupo.name = 'mundo-grandes';
  const mete = (o: THREE.Object3D | null | undefined, n: string, sombra = true) => {
    if (!o)
      return;
    o.name = `mundo-${n}`;
    o.traverse(q => {
      const m = q as THREE.Mesh;
      if (!m.isMesh)
        return;
      const mat = m.material as THREE.Material;
      m.castShadow = sombra && !mat.transparent && (mat as any).type !== 'MeshBasicMaterial';
      m.receiveShadow = true;
    });
    grupo.add(o);
  };
  const eje = e.track.points as {
    x: number;
    y: number;
    angle: number;
  }[];
  const cerca = (x: number, y: number) => {
    let b = eje[0];
    let d = Infinity;
    for (const q of eje) {
      const k = (q.x - x) ** 2 + (q.y - y) ** 2;
      if (k < d) {
        d = k;
        b = q;
      }
    }
    return b;
  };
  const gente = publico(e.asientos, u, e.camisetas);
  if (gente) {
    grupo.add(gente);
    info.publico = gente.count;
  }
  const g = gradas(e.tribunas, u, carteles, sol);
  mete(g.G, 'gradas');
  luces.push(...g.luces);
  info.gradas = g.n;
  if (sc.pitBuilding) {
    const b = boxes(e.ficha.pit, sc.pitBuilding, e.ground, u, e.ed.materiales.matMuelle, getPitLaneGeometry(e.track).boxes as never, sol, e.garajes, getPitLaneGeometry(e.track));
    mete(b.G, 'boxes');
    luces.push(...b.luces);
    info.garajes = b.n;
  }
  const t = tunel(id, e.track, u);
  if (t) {
    mete(t.G, 'tunel', false);
    luces.push(...t.luces);
  }
  // Yates: dos cascos por tamaño, repartidos en copias.
  if (e.nivel !== null && id !== 'monaco')
    for (const [m, gr] of [['yacht', false], ['yacht-large', true]] as [
      string,
      boolean
    ][]) {
      const l = items.filter(i => i.model === m);
      [['#f1f1ee', 0], [gr ? '#1c2b3f' : '#dfe3e4', 1]].forEach(([c, k]) => {
        const mios = l.filter((_, i) => i % 3 === 2 ? k === 1 : k === 0);
        if (!mios.length)
          return;
        const y = yate(mios[0].length, mios[0].width, mios[0].height, gr, rgb(c as string));
        const M = new THREE.Object3D();
        for (const it of mios)
          sol.box('barco', it.x, it.y, it.heading, it.length, it.width, e.nivel!, e.nivel! + it.height);
        for (const [geo, mat] of [[y.K, barniz({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.35 }, u, 0.05)], [y.V, barniz({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.1 }, u, 0.16)]] as [
          THREE.BufferGeometry,
          THREE.Material
        ][]) {
          const im = new THREE.InstancedMesh(geo, mat, mios.length);
          mios.forEach((it, i) => {
            M.position.set(it.x, e.nivel! - 0.05, it.y);
            M.rotation.set(0, -it.heading, 0);
            M.scale.set(1, 1, 1);
            M.updateMatrix();
            im.setMatrixAt(i, M.matrix);
          });
          im.computeBoundingSphere();
          mete(im, `yates:${m}`);
        }
      });
      info[m] = l.length;
    }
  // Pórtico de salida y pasarelas: celosía de verdad, cruzando la pista de lado a lado.
  const media = (e.track.trackWidthMeters || 12) / 2;
  const pl = getPitLaneGeometry(e.track);
  const carrilLibre = (x: number, y: number) => pl.fastLane.every(p => Math.hypot(p.x - x, p.y - y) > pl.fastLaneWidth / 2 + 0.8) && !(pl.serviceArea.length > 2 && dentroP(pl.serviceArea.map(p => [p.x, p.y]), x, y));
  for (const it of items.filter(i => i.model === 'start-gantry' || i.model === 'pasarela')) {
    const sal = it.model === 'start-gantry';
    const q = cerca(it.x, it.y);
    // Las patas, entre la pista y el carril de boxes: si el arco del escenario llega al carril, se acorta por ese lado.
    const an = q.angle + Math.PI / 2;
    const pata = (s: number) => {
      // El arco puede venir descentrado: lo que cuenta es lo que queda hasta el eje de la pista.
      const fuera = ((it.x - q.x) * Math.cos(an) + (it.y - q.y) * Math.sin(an)) * s;
      for (let l = it.length / 2; l + fuera > media + 1.1; l -= 0.1) {
        const x = it.x + Math.cos(an) * s * l;
        const y = it.y + Math.sin(an) * s * l;
        if (carrilLibre(x, y))
          return l;
      }
      return it.length / 2;
    };
    const [l0, l1] = [pata(-1), pata(1)];
    const L = l0 + l1;
    const cx = it.x + Math.cos(an) * (l1 - l0) / 2;
    const cy = it.y + Math.sin(an) * (l1 - l0) / 2;
    const H = it.height;
    const G = new THREE.Group();
    const h: [
      V3,
      V3,
      number
    ][] = [];
    const b0 = sal ? H - 2.4 : Math.max(5.4, H - 3.0);
    const b1 = sal ? H - 0.4 : b0 + 2.8;
    const w = sal ? 0.6 : 1.3;
    const celda = (x0: number, x1: number) => {
      for (const z of [-w, w]) {
        h.push([[x0, b0, z], [x1, b0, z], 0.07], [[x0, b1, z], [x1, b1, z], 0.07], [[x0, b0, z], [x1, b1, z], 0.035], [[x0, b0, z], [x0, b1, z], 0.04]);
      }
      h.push([[x0, b0, -w], [x0, b0, w], 0.04], [[x0, b1, -w], [x0, b1, w], 0.04], [[x0, b1, -w], [x1, b1, w], 0.03]);
    };
    const nc = Math.round(L / 1.5);
    for (let i = 0; i < nc; i++)
      celda(-L / 2 + i * L / nc, -L / 2 + (i + 1) * L / nc);
    for (const s of [-1, 1]) {
      const x = s * (L / 2 - 0.1);
      const k = 0.45;
      for (const [p, z] of [[-k, -w], [k, -w], [k, w], [-k, w]])
        h.push([[x + p, -0.3, z], [x + p, b1, z], 0.07]);
      for (let y = 0; y < b0; y += 1.1)
        for (const z of [-w, w])
          h.push([[x - k, y, z], [x + k, Math.min(b0, y + 1.1), z], 0.03], [[x - k, y, z], [x + k, y, z], 0.03]);
    }
    G.add(barras(h, sal ? '#d5d8da' : '#5e666d'));
    const cart = carteles[(sal ? 1 : 3) % Math.max(1, carteles.length)];
    const nr = Math.max(1, Math.round((L - 1.2) / 5.2));
    if (cart)
      for (const s of [-1, 1]) {
        const T = new Tira();
        const a = L / 2 - 0.6;
        const z = s * (w + 0.1);
        const y0 = sal ? b0 + 0.95 : b0 + 0.15;
        const y1 = sal ? b1 - 0.05 : b0 + 1.5;
        T.quad([-a * s, y0, z], [a * s, y0, z], [a * s, y1, z], [-a * s, y1, z], [0, 0, s], [0, 0, nr, 0, nr, 1, 0, 1]);
        const m = luzMat(0.95, 0.62, '#ffffff');
        m.map = cart;
        luces.push(m);
        G.add(new THREE.Mesh(T.geo(), m));
      }
    if (sal) {
      const caja = new THREE.Mesh(new RoundedBoxGeometry(5.2, 1.05, 0.5, 2, 0.08), new THREE.MeshStandardMaterial({ color: '#0c0d0f', roughness: 0.5 }));
      caja.position.set(0, b0 + 0.42, 0);
      caja.scale.z = 3.2;
      G.add(caja);
      const R = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.17, 0.17, 0.06, 16).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 0.12, 0.08), toneMapped: false }), 20);
      const M = new THREE.Matrix4();
      let k = 0;
      for (const s of [-1, 1])
        for (let x = 0; x < 5; x++)
          for (const y of [0.2, 0.62])
            R.setMatrixAt(k++, M.makeTranslation((x - 2) * 0.95, b0 + y, s * 0.82));
      G.add(R);
    }
    else {
      const s = new THREE.Mesh(new THREE.BoxGeometry(L, 0.14, w * 2), new THREE.MeshStandardMaterial({ color: '#8e9399', roughness: 0.8 }));
      s.position.y = b0;
      const te = new THREE.Mesh(new RoundedBoxGeometry(L + 0.6, 0.16, w * 2 + 0.7, 2, 0.06), new THREE.MeshStandardMaterial({ color: '#eceded', roughness: 0.5 }));
      te.position.y = b1 + 0.1;
      const vd = new THREE.Mesh(new THREE.BoxGeometry(L - 0.4, 1.2, w * 2 + 0.06), new THREE.MeshStandardMaterial({ color: '#9fbcc4', transparent: true, opacity: 0.25, roughness: 0.08, depthWrite: false }));
      vd.position.y = b0 + 2.1;
      G.add(s, te, vd);
      const lz = luzMat(1, 4);
      luces.push(lz);
      const tb = new THREE.Mesh(new THREE.BoxGeometry(L - 1, 0.06, 0.12), lz);
      tb.position.y = b1 - 0.1;
      G.add(tb);
    }
    {
      const z = e.ground(it.x, it.y);
      for (const s of [-1, 1])
        sol.box('portico', cx + Math.cos(an) * s * (L / 2 - 0.1), cy + Math.sin(an) * s * (L / 2 - 0.1), an, 0.9, w * 2, z - 0.3, z + b1);
      sol.box('puente', cx, cy, an, L, w * 2, z + b0, z + b1 + 0.2);
    }
    G.position.set(cx, e.ground(it.x, it.y), cy);
    G.rotation.y = -an;
    mete(G, it.model);
  }
  // Camiones y casas del paddock: chapa redondeada, cristal corrido, toldo y ruedas.
  const mot = items.filter(i => i.model === 'motorhome');
  // El paddock de hoy son cajas de colores: en su sitio, dos filas de camiones de equipo.
  for (const p of items.filter(i => i.model === 'paddock')) {
    const n = Math.floor(p.length / 16.5);
    const c = Math.cos(p.heading);
    const n2 = Math.sin(p.heading);
    for (const f of [-1, 1])
      for (let i = 0; i < n; i++) {
        const a = (i - (n - 1) / 2) * 16.5;
        const b = f * p.width * 0.27;
        mot.push({ ...p, model: 'motorhome', x: p.x + c * a - n2 * b, y: p.y + n2 * a + c * b, heading: p.heading + (f < 0 ? Math.PI : 0), length: 14, width: 3.2, height: 4.1 });
      }
  }
  mot.forEach((it, j) => {
    const L = it.length;
    const B = it.width;
    const H = it.height * 1.18;
    const col = EQUIPOS[(j * 3) % 10];
    sol.box('camion', it.x, it.y, it.heading, L, B, e.ground(it.x, it.y), e.ground(it.x, it.y) + 0.75 + H);
    const G = new THREE.Group();
    const pin = barniz({ color: new THREE.Color(col).lerp(new THREE.Color('#5c6470'), 0.28), roughness: 0.35 }, u, 0.05, 0.25);
    const bl = barniz({ color: '#e9ebec', roughness: 0.4 }, u, 0.05, 0.25);
    const cr = barniz({ color: '#0d1216', roughness: 0.08 }, u, 0.14, 0.0);
    const pon = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
      const o = new THREE.Mesh(g, m);
      o.position.set(x, y, z);
      G.add(o);
    };
    pon(new RoundedBoxGeometry(L, H * 0.52, B, 3, 0.16), pin, 0, 0.75 + H * 0.26, 0);
    pon(new RoundedBoxGeometry(L * 0.97, H * 0.42, B * 0.98, 3, 0.16), bl, 0, 0.75 + H * 0.70, 0);
    pon(new THREE.BoxGeometry(L * 0.9, H * 0.24, B * 1.0), cr, 0, 0.75 + H * 0.70, 0);
    pon(new THREE.BoxGeometry(L * 0.5, H * 0.30, B * 1.012), cr, L * 0.08, 0.75 + H * 0.24, 0);
    pon(new RoundedBoxGeometry(L * 0.7, 0.08, 2.6, 1, 0.03), bl, 0, 0.75 + H * 0.5, B / 2 + 1.3);
    pon(new THREE.BoxGeometry(L * 0.96, 0.4, B * 0.8), new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.8 }), 0, 0.62, 0);
    for (const x of [-L * 0.36, -L * 0.27, L * 0.3])
      for (const z of [-1, 1])
        pon(new THREE.CylinderGeometry(0.48, 0.48, 0.32, 16).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#141517', roughness: 0.9 }), x, 0.48, z * (B / 2 - 0.12));
    G.position.set(it.x, e.ground(it.x, it.y), it.y);
    G.rotation.y = -it.heading;
    mete(G, 'camion');
  });
  info.camiones = mot.length;
  void id;
  return { grupo, info, luz(noche: boolean) {
      for (const l of luces)
        l.userData.set(noche);
    } };
}
/** Taludes de las bocas de túnel (el juego los pinta de un verde liso): sillería en ciudad y hierba con hojas en el campo. */
export function materialTalud(piedra: boolean) {
  const talud = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  const tx = lienzo(512, 512, g => {
    const R = Math.random;
    if (piedra) {
      g.fillStyle = '#8d8472';
      g.fillRect(0, 0, 512, 512);
      for (let f = 0; f < 12; f++)
        for (let c = -1; c < 7; c++) {
          const w = 82;
          const x = c * 85.33 + (f % 2) * 42.6;
          const t = 178 + R() * 44;
          g.fillStyle = `rgb(${t | 0},${(t * 0.94) | 0},${(t * 0.82) | 0})`;
          g.fillRect(x + 2, f * 42.66 + 2, w, 39);
          g.fillStyle = 'rgba(255,250,235,.25)';
          g.fillRect(x + 2, f * 42.66 + 2, w, 3);
          g.fillStyle = 'rgba(40,34,24,.28)';
          g.fillRect(x + 2, f * 42.66 + 37, w, 4);
        }
      for (let i = 0; i < 1500; i++) {
        g.fillStyle = `rgba(${R() < 0.6 ? '70,62,48' : '240,232,214'},${R() * 0.12})`;
        g.fillRect(R() * 512, R() * 512, 2 + R() * 9, 1 + R() * 5);
      }
    }
    else {
      g.fillStyle = '#26381a';
      g.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 9000; i++) {
        const x = R() * 512;
        const y = R() * 512;
        const k = R();
        g.strokeStyle = `rgb(${(38 + k * 62) | 0},${(62 + k * 74) | 0},${(24 + k * 26) | 0})`;
        g.lineWidth = 1 + R() * 2.4;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (R() - 0.5) * 11, y - 4 - R() * 12);
        g.stroke();
      }
    }
  });
  const esT = piedra ? 0.19 : 0.26;
  tx.wrapS = tx.wrapT = THREE.RepeatWrapping;
  talud.onBeforeCompile = sh => {
    sh.uniforms.uTal = { value: tx };
    sh.vertexShader = 'varying vec3 vTp, vTn;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n { mat4 mT = modelMatrix;\n#ifdef USE_INSTANCING\n mT = modelMatrix * instanceMatrix;\n#endif\n vTp = (mT * vec4(transformed, 1.0)).xyz; vTn = mat3(mT) * objectNormal; }`);
    sh.fragmentShader = 'uniform sampler2D uTal; varying vec3 vTp, vTn;\n' + sh.fragmentShader.replace('#include <color_fragment>', `{ vec3 n = abs(normalize(vTn)); n = pow(n, vec3(4.0)); n /= n.x + n.y + n.z; float k = ${esT.toFixed(3)}; diffuseColor.rgb = texture2D(uTal, vTp.zy * k).rgb * n.x + texture2D(uTal, vTp.xz * k).rgb * n.y + texture2D(uTal, vTp.xy * k).rgb * n.z; }`);
  };
  return talud;
}
