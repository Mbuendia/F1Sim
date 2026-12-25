/**
 * [MC] Piezas que comparten varios circuitos: sierras con su perfil de verdad, ciudades en el horizonte, banderas al viento, coches
 * aparcados, viaductos y mallas de rombos. Cada circuito las usa con lo suyo.
 */
import * as THREE from 'three';
import { barniz, propia, rgb } from './bigParts';
import { ridge } from './coast';
import { cocheAparcado } from './monacoPlaces';
import type { Site } from './sites';
import { clearance } from './sites';
import type { Uniforms } from './uniforms';
import { dice, grained, lienzo, noise, screen, Tira, within, type P, type Workshop } from './workshop';

type V3 = [number, number, number];
export interface Spot { x: number; y: number; z: number; r: number; s?: number; c?: string }

/** La cámara a pie de pista ve hasta 9.000 m: lo del horizonte se trae a 7.400, encogido lo mismo, y se ve igual de grande. */
const nearer = (r: number): number => Math.min(1, 7400 / r);

/** Una sierra con su silueta real: `shape` da el ángulo (rad, desde el centro) y la altura; `snow`, desde qué altura hay nieve. */
export function massif(u: Uniforms, o0: { cx: number; cy: number; r: number; shape: [number, number][]; rough: number; seed: number; tone: string; haze: number; snow?: number; lights?: number; jag?: number; /** Cumbres más anchas (1 = como siempre). */ broad?: number }): THREE.Mesh {
  const k0 = nearer(o0.r), o = { ...o0, r: o0.r * k0, shape: o0.shape.map(([a, h]) => [a, h * k0] as [number, number]), rough: o0.rough * k0, jag: o0.jag && o0.jag * k0, snow: o0.snow && o0.snow * k0 }, from = o.shape[0][0], to = o.shape[o.shape.length - 1][0], mesh = ridge(u, { cx: o.cx, cy: o.cy, r: o.r, from, to, low: 0, high: 1, seed: o.seed, tone: o.tone, haze: o.haze, lights: o.lights });
  const f0 = 1 / (o.broad ?? 1), N = Math.ceil((to - from) * 420 * Math.max(0.5, Math.min(1, f0 * 1.2))), pos: number[] = [], uv: number[] = [], col: number[] = [], index: number[] = [], rows = [0, 0.22, 0.45, 0.68, 0.86, 1];
  const top = (a: number) => { let i = 0; while (i + 2 < o.shape.length && o.shape[i + 1][0] < a) i++; const [a0, h0] = o.shape[i], [a1, h1] = o.shape[i + 1], t = Math.min(1, Math.max(0, (a - a0) / (a1 - a0))), k = o.jag ? t : t * t * (3 - 2 * t); return h0 + (h1 - h0) * k; };
  for (let i = 0; i <= N; i++) {
    const a = from + (to - from) * i / N, h = top(a), n = noise(a * 60 * f0 + o.seed, 2.3) * 0.6 + noise(a * 170 * f0, o.seed) * 0.4, H = Math.max(0, h + (n - 0.5) * o.rough * Math.min(1, h / 40) + (o.jag ? o.jag * Math.max(0, noise(a * 105 * f0, o.seed + 3) - 0.35) * Math.min(1, h / 60) : 0));
    rows.forEach((f, j) => {
      const R = o.r * (1 + 0.05 * f), y = j ? H * f : -8, cold = o.snow ? THREE.MathUtils.smoothstep(y + (noise(a * 210 * f0, f * 5 + o.seed) - 0.5) * o.snow * 0.34, o.snow * 0.94, o.snow * (o.broad ? 1.16 : 1.06)) * (o.broad ? 0.6 : 1) : 0, g = (o.broad ? 0.9 : 0.80) + (o.broad ? 0.2 : 0.36) * noise(a * 95 * f0 + f * 2.2, f * 3 + o.seed);
      pos.push(o.cx + Math.cos(a) * R, y, o.cy + Math.sin(a) * R); uv.push(a * 40, y); col.push(g + cold * 4.6, g + cold * 3.9, g + cold * 3.3);
    });
    if (i < N) for (let j = 0; j + 1 < rows.length; j++) { const p = i * rows.length + j, q = p + rows.length; index.push(p, q, p + 1, p + 1, q, q + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(index); g.computeVertexNormals();
  mesh.geometry.dispose(); mesh.geometry = g; const m = mesh.material as THREE.MeshBasicMaterial, key = m.customProgramCacheKey(); m.vertexColors = true; m.customProgramCacheKey = () => `${key}macizo`;
  return mesh;
}

/** Una silueta lejana con su forma y en su sitio (una torre inclinada, una antena): figuras planas [u, alto] que miran al circuito. */
export function farShape(u: Uniforms, o: { x: number; y: number; to: [number, number]; shapes: [number, number][][]; tone: string; haze: number; lit?: number }): THREE.Mesh {
  const a = Math.atan2(o.y - o.to[1], o.x - o.to[0]), c = -Math.sin(a), s = Math.cos(a), pos: number[] = [], uv: number[] = [];
  for (const p of o.shapes) for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(p.map(q => new THREE.Vector2(...q)), [])) for (const n of [i, j, k]) { pos.push(o.x + p[n][0] * c, p[n][1], o.y + p[n][0] * s); uv.push(p[n][0] + 500, p[n][1]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const m = new THREE.MeshBasicMaterial({ color: o.tone, fog: false, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, { uNoche: u.uNoche, uHorizonte: u.uHorizonte, uSolColor: u.uSolColor }); sh.vertexShader = 'varying vec2 vUc;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vUc = uv;'); sh.fragmentShader = 'uniform float uNoche; uniform vec3 uHorizonte, uSolColor; varying vec2 vUc;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>\n vec2 qf = vUc / vec2(5.0, 4.6); float vf = step(0.2, fract(qf.x)) * step(0.3, fract(qf.y)) * step(0.4, fract(sin(dot(floor(qf), vec2(12.9, 78.2))) * 4375.5)); diffuseColor.rgb = mix(diffuseColor.rgb * mix(0.3 * uSolColor + 0.3, vec3(0.05, 0.06, 0.08), uNoche), uHorizonte * mix(1.0, 0.75, uNoche), ${o.haze.toFixed(2)}) + uNoche * ${(o.lit ?? 0).toFixed(2)} * vf * vec3(0.75, 0.92, 1.0);`); };
  m.customProgramCacheKey = () => `silueta${o.haze}/${o.lit ?? 0}`; const mesh = new THREE.Mesh(g, m); mesh.name = 'mundo-silueta'; mesh.renderOrder = -11.6; return mesh;
}

/** El centro de una ciudad en el horizonte: torres con sus plantas que se funden con la bruma. `list`: ángulo, ancho y alto (m). */
export function farCity(u: Uniforms, o0: { cx: number; cy: number; r: number; list: [number, number, number][]; tone: string; haze: number; /** Bruma al pie, que sube estos metros. */ mist?: number }): THREE.Mesh {
  const T = new Tira(), k0 = nearer(o0.r), o = { ...o0, r: o0.r * k0, list: o0.list.map(([a, w, h]) => [a, w * k0, h * k0] as [number, number, number]) };
  for (const [a, w, h] of o.list) { const x = o.cx + Math.cos(a) * o.r, y = o.cy + Math.sin(a) * o.r, c = -Math.sin(a) * w / 2, s = Math.cos(a) * w / 2, g = 0.75 + 0.5 * Math.abs(Math.sin(a * 913)); T.quad([x - c, -4, y - s], [x + c, -4, y + s], [x + c, h, y + s], [x - c, h, y - s], [-Math.cos(a), 0, -Math.sin(a)], [0, 0, w, 0, w, h, 0, h], [g, g, g]); }
  const m = new THREE.MeshBasicMaterial({ color: o.tone, vertexColors: true, fog: false, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uNoche: u.uNoche, uHorizonte: u.uHorizonte, uSolColor: u.uSolColor });
    sh.vertexShader = 'varying vec2 vUc;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vUc = uv;');
    sh.fragmentShader = 'uniform float uNoche; uniform vec3 uHorizonte, uSolColor; varying vec2 vUc;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
 { vec2 q = vUc / vec2(9.0, 8.0), c = floor(q), f = fract(q); float r = fract(sin(dot(c, vec2(12.9, 78.2))) * 4375.5), v = step(0.22, f.x) * step(0.3, f.y); vec3 luz = diffuseColor.rgb * mix(0.35 * uSolColor + 0.3, vec3(0.05, 0.06, 0.08), uNoche) * (1.0 - 0.18 * v);
   diffuseColor.rgb = mix(luz, uHorizonte * mix(1.0, 0.75, uNoche), ${o.mist ? `clamp(${o.haze.toFixed(2)} + 0.6 * exp(-max(vUc.y, 0.0) / ${o.mist.toFixed(1)}), 0.0, 1.0)` : o.haze.toFixed(2)}) + uNoche * v * step(0.55, r) * vec3(1.0, 0.80, 0.55) * 0.7; }`);
  };
  m.customProgramCacheKey = () => `horizonte${o.haze}/${o.mist ?? 0}`;
  const mesh = new THREE.Mesh(T.geo(), m); mesh.name = 'mundo-horizonte'; mesh.renderOrder = -11.7;
  return mesh;
}

/** Banderas que ondean en su mástil. `art` pinta la tela. */
export function flags(w: Workshop, name: string, list: Spot[], size: [number, number], height: number, art: (g: CanvasRenderingContext2D, W: number, H: number) => void): void {
  if (!list.length) return;
  const [L, A] = size, g = new THREE.PlaneGeometry(L, A, 12, 3).translate(L / 2 + 0.06, height - A / 2 - 0.15, 0), m = new THREE.MeshLambertMaterial({ map: lienzo(384, Math.round(384 * A / L), q => art(q, 384, Math.round(384 * A / L))), side: THREE.DoubleSide }), u = w.u;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uTiempo: u.uTiempo, uNoche: u.uNoche });
    sh.vertexShader = 'uniform float uTiempo; varying float vOnda;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
 { float k = position.x / ${L.toFixed(2)}, f = uTiempo * 4.2 - k * 7.5;
#ifdef USE_INSTANCING
 f += instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.21;
#endif
 vOnda = cos(f) * k; transformed.z += sin(f) * k * ${(L * 0.085).toFixed(3)}; transformed.y -= k * k * ${(A * 0.16).toFixed(3)}; }`);
    sh.fragmentShader = 'uniform float uNoche; varying float vOnda;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= 0.86 + 0.24 * vOnda;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * uNoche * 0.45;');
  };
  m.customProgramCacheKey = () => `bandera${L}/${A}`;
  w.copies(g, m, list, `bandera-${name}`);
  w.copies(new THREE.CylinderGeometry(0.05 + height * 0.002, 0.07 + height * 0.006, height, 8).translate(0, height / 2, 0), new THREE.MeshStandardMaterial({ color: '#dfe3e6', roughness: 0.4, metalness: 0.4 }), list, `mastil-${name}`);
  for (const q of list) w.sol.round('mastil', q.x, q.y, 0.15, q.z, q.z + height);
}

/** Sitios libres junto a la pista cada `every` metros entre `from` y `to` (m de vuelta), a `off` metros del borde. */
export function beside(s: Site, lap: number, from: number, to: number, every: number, off: number, side: 1 | -1, room = 2, tall = 6): Spot[] {
  const near = clearance(s), pts = s.axis as { x: number; y: number }[], n = pts.length, out: Spot[] = [];
  for (let m = from; m <= to; m += every) {
    const i = Math.round(m / lap * n), a = pts[((i - 2) % n + n) % n], b = pts[(i + 2) % n], p = pts[((i % n) + n) % n], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, x = p.x - (b.y - a.y) / l * (s.half + off) * side, y = p.y + (b.x - a.x) / l * (s.half + off) * side;
    if (near(x, y) < s.half + off * 0.8 || s.ed.ocupado(x, y, room) || s.covers(x, y, room, 0, tall) || s.sc.water.some(v => within(v.map(q => [q.x, q.y] as P), x, y))) continue;
    out.push({ x, y, z: s.ground(x, y), r: Math.atan2(b.y - a.y, b.x - a.x) });
  }
  return out;
}

/** Aparcamientos llenos en día de carrera: filas de coches dentro de cada parcela, donde no haya nada. */
export function parking(w: Workshop, s: Site, lots: { x: number; y: number; r: number; l: number; w: number }[], tones: string[], full = 0.86): Spot[] {
  const near = clearance(s), r = dice(77), out: Spot[] = [];
  const share = s.level === 'alto' ? 1 : s.level === 'medio' ? 0.6 : 0.3, wet = (x: number, y: number) => s.sc.water.some(v => within(v.map(q => [q.x, q.y] as P), x, y));
  for (const q of lots) {
    const c = Math.cos(q.r), t = Math.sin(q.r);
    for (let v = -q.w / 2 + 3, row = 0; v < q.w / 2 - 2; v += row++ % 2 ? 11.4 : 5.4) for (let u = -q.l / 2 + 2; u < q.l / 2 - 1; u += 2.75) {
      if (r() > full * share) continue;
      const x = q.x + u * c - v * t, y = q.y + u * t + v * c;
      if (near(x, y) < s.half + 24 || s.ed.ocupado(x, y, 3) || wet(x, y) || s.covers(x, y, 2.6, 0, 1.7)) continue;
      const z = s.ground(x, y); if (Math.abs(s.ground(x + 3, y) - z) > 0.5 || Math.abs(s.ground(x, y + 3) - z) > 0.5) continue;
      out.push({ x, y, z: z + 0.05, r: q.r + Math.PI / 2 + (r() < 0.5 ? Math.PI : 0) + (r() - 0.5) * 0.05, c: tones[Math.floor(r() * tones.length)] });
    }
  }
  // Por manzanas, para que lo que no se ve no se dibuje.
  const zones = new Map<string, Spot[]>(); for (const q of out) { const k = `${near(q.x, q.y) > 95 ? 'lejos ' : ''}${Math.floor(q.x / 260)},${Math.floor(q.y / 260)}`; (zones.get(k) ?? zones.set(k, []).get(k)!).push(q); w.sol.box('coche', q.x, q.y, q.r, 4.4, 1.9, q.z, q.z + 1.3); }
  if (out.length) { const g = cocheAparcado(), lejos = cocheAparcado(true), m = barniz({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.25, metalness: 0.2 }, w.u, 0.09); for (const [k, l] of zones) w.copies(k.startsWith('lejos') ? lejos : g, m, l, 'aparcados'); }
  return out;
}

/** Un viaducto por su trazado: tablero con pretiles, vigas y pilares en T fuera de la pista. Devuelve los puntos cada `step` metros. */
export function viaduct(w: Workshop, s: Site, path: P[], o: { z: number; width: number; every: number; tone: string; rail?: string; key: string; pier?: number; low?: number; step?: number }): Spot[] {
  const T = new Tira(), near = clearance(s), O = w.O, out: Spot[] = [], W = o.width / 2, Z = o.z; let run = o.every / 2, mark = 0;
  w.mats[`viaducto-${o.key}`] = grained({}, w.u, { grain: 0.55, night: 0.35, reach: 60 }); const C = new THREE.Color(o.tone), col = [C.r, C.g, C.b], pale = col.map(v => v * 1.12);
  for (let i = 0; i + 1 < path.length; i++) {
    const [a, b] = [path[i], path[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.5) continue; const c = (b[0] - a[0]) / l, q = (b[1] - a[1]) / l, at = (t: number, f: number, h: number): V3 => [a[0] + c * t - q * f, h, a[1] + q * t + c * f];
    for (const f of [1, -1]) { T.quad(at(-0.3, W * f, Z - 0.5), at(l + 0.3, W * f, Z - 0.5), at(l + 0.3, W * f, Z + 0.95), at(-0.3, W * f, Z + 0.95), [-q * f, 0, c * f], undefined, pale); T.quad(at(-0.3, (W - 0.25) * f, Z), at(l + 0.3, (W - 0.25) * f, Z), at(l + 0.3, (W - 0.25) * f, Z + 0.95), at(-0.3, (W - 0.25) * f, Z + 0.95), [q * f, 0, -c * f], undefined, pale); T.quad(at(-0.3, (W - 0.25) * f, Z + 0.95), at(l + 0.3, (W - 0.25) * f, Z + 0.95), at(l + 0.3, W * f, Z + 0.95), at(-0.3, W * f, Z + 0.95), [0, 1, 0], undefined, pale); T.quad(at(-0.3, W * f, Z - 0.5), at(l + 0.3, W * f, Z - 0.5), at(l + 0.3, W * 0.55 * f, Z - 1.9), at(-0.3, W * 0.55 * f, Z - 1.9), [-q * f * 0.6, -0.8, c * f * 0.6], undefined, col.map(v => v * 0.8)); }
    T.quad(at(-0.3, -W, Z), at(l + 0.3, -W, Z), at(l + 0.3, W, Z), at(-0.3, W, Z), [0, 1, 0], undefined, col.map(v => v * 0.62)); T.quad(at(-0.3, -W * 0.55, Z - 1.9), at(l + 0.3, -W * 0.55, Z - 1.9), at(l + 0.3, W * 0.55, Z - 1.9), at(-0.3, W * 0.55, Z - 1.9), [0, -1, 0], undefined, col.map(v => v * 0.6));
    for (let t = 0; t < l; t += 14) w.sol.wall('puente', { x: a[0] + c * t, y: a[1] + q * t }, { x: a[0] + c * Math.min(l, t + 14), y: a[1] + q * Math.min(l, t + 14) }, o.width, Z - 1.9, Z + 0.95);
    for (; run < l; run += o.every) { const x = a[0] + c * run, y = a[1] + q * run; if (near(x, y) < s.half + 9 || s.ed.ocupado(x, y, 1.2)) continue; O.en(x, y, 0, Math.atan2(q, c)); const p = o.pier ?? 1.1; O.torno(`viaducto-${o.key}`, 0, 0, o.low ?? 0, [[p * 1.25, 0], [p, 0.8], [p, Z - 4.2 - (o.low ?? 0)], [p * 1.2, Z - 3.6 - (o.low ?? 0)]], col as V3, 12); O.caja(`viaducto-${o.key}`, -W * 0.72, W * 0.72, -p, p, Z - 3.6, Z - 1.85, col as V3, true); w.sol.round('pilar', x, y, p, 0, Z - 1.9); }
    run -= l;
    for (const step = o.step ?? 10; mark < l; mark += step) out.push({ x: a[0] + c * mark, y: a[1] + q * mark, z: Z, r: Math.atan2(q, c) }); mark -= l;
  }
  w.add(new THREE.Mesh(T.geo(), w.mats[`viaducto-${o.key}`]), `viaducto-${o.key}`);
  return out;
}

/** Cristal encendido por dentro en una planta redonda: paños entre montantes, cada uno con su luz. */
export function glassDrum(G: Tira, x: number, y: number, r0: number, r1: number, y0: number, y1: number, n: number, r: () => number, tone: readonly number[], eu = 1, ev = 1): void {
  for (let i = 0; i < n; i++) { const a = i / n * 6.28319, b = (i + 0.9) / n * 6.28319, m = (a + b) / 2, k = r() < 0.18 ? 0.16 : 0.45 + 0.55 * r(), P = (g: number, q: number, z: number) => [x + Math.cos(g) * q * eu, z, y + Math.sin(g) * q * ev]; G.quad(P(a, r0, y0), P(b, r0, y0), P(b, r1, y1), P(a, r1, y1), [Math.cos(m), 0, Math.sin(m)], undefined, tone.map(v => v * k)); }
}
/** Farolas bajas de explanada con su charco de luz en el suelo: en los paddocks de noche, donde no llegan los focos de la pista. */
export function lanterns(w: Workshop, name: string, at: Spot[], tone = '#ffd9a0', reach = 24): void {
  if (!at.length) return; const P = new Tira(), H = 6.4, d = rgb('#3a3d40'); for (const [u, v, n] of [[1, 0, [0, 0, 1]], [1, 0, [0, 0, -1]], [0, 1, [1, 0, 0]], [0, 1, [-1, 0, 0]]] as [number, number, number[]][]) { const q = 0.07, o = [n[0] * q, 0, n[2] * q]; P.quad([-u * q + o[0], 0, -v * q + o[2]], [u * q + o[0], 0, v * q + o[2]], [u * q + o[0], H, v * q + o[2]], [-u * q + o[0], H, -v * q + o[2]], n, undefined, d); }
  w.copies(P.geo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), at, `${name}-farola`, false); w.copies(new THREE.CylinderGeometry(0.34, 0.2, 0.3, 10).translate(0, H, 0), w.light(0.6, 3.6, tone), at, `${name}-foco`, false);
  const c = new THREE.Color(tone), m = screen(w.u, `charco${tone}`, `float q = length(vUs - 0.5) * 2.0; c = vec3(${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)}) * pow(max(0.0, 1.0 - q), 1.8) * (0.8 + 0.4 * texture2D(uRuido, vUs * 1.7).r);`, { day: 0, night: 0.2, transparent: true, additive: true }); m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2;
  const g = new THREE.CircleGeometry(reach, 20).rotateX(-Math.PI / 2); w.copies(g, m, at.map(q => ({ ...q, z: q.z + 0.09, r: 0 })), `${name}-charco`, false);
}
/** Sitios en cuadrícula dentro de una explanada, sin casas ni camiones encima. */
export const yard = (s: Site, p: P[], step: number): Spot[] => { const xs = p.map(q => q[0]), ys = p.map(q => q[1]), out: Spot[] = []; for (let x = Math.min(...xs) + step / 2; x < Math.max(...xs); x += step) for (let y = Math.min(...ys) + step / 2; y < Math.max(...ys); y += step) if (within(p, x, y) && !s.ed.ocupado(x, y, 1.6) && !s.covers(x, y, 1, 0, 7)) out.push({ x, y, z: s.ground(x, y), r: 0 }); return out; };

/** Copas sueltas (encinas, olmos…) donde caben, para el campo que el mapa no trae. A partir de `from` metros del borde (hasta 85: más allá no se mide). */
export const scatter = (s: Site, seed: number, tries: number, box: [number, number, number, number], from: number, share: (x: number, y: number) => number, room = 5): Spot[] => {
  const near = clearance(s), r = dice(seed), out: Spot[] = [];
  for (let i = 0; i < tries; i++) { const x = box[0] + r() * (box[2] - box[0]), y = box[1] + r() * (box[3] - box[1]); if (r() > share(x, y) || near(x, y) < s.half + from || s.ed.ocupado(x, y, room) || s.covers(x, y, room, 0, 9) || s.sc.water.some(v => within(v.map(q => [q.x, q.y] as P), x, y))) continue; out.push({ x, y, z: s.ground(x, y), r: r() * 6.28, s: 0.8 + r() * 0.5 }); }
  return out;
};

/** Los carteles con el nombre de cada curva: dos postes y un tablero que mira a los coches que llegan. `list`: metro, lado y nombre. */
export function signboards(w: Workshop, s: Site, lap: number, list: [number, 1 | -1, string][], o: { size: [number, number]; low: number; off?: number; back: string; ink: string; trim?: string; font?: string }): void {
  const pts = s.axis as { x: number; y: number }[], n = pts.length, near = clearance(s), T = new Tira(), B: [number[], number[], number][] = [], [L, H] = o.size, rows = list.length, off = o.off ?? 12;
  const map = lienzo(1024, Math.max(64, Math.round(1024 * H / L)) * rows, g => { const h = g.canvas.height / rows; list.forEach(([, , text], i) => { g.fillStyle = o.back; g.fillRect(0, i * h, 1024, h); if (o.trim) { g.strokeStyle = o.trim; g.lineWidth = h * 0.09; g.strokeRect(h * 0.06, i * h + h * 0.06, 1024 - h * 0.12, h * 0.88); } let f = h * 0.62; const font = o.font ?? '800 {}px Arial, sans-serif'; g.font = font.replace('{}', f.toFixed(0)); const m = g.measureText(text).width; if (m > 900) f *= 900 / m; g.font = font.replace('{}', f.toFixed(0)); g.fillStyle = o.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 512, i * h + h * 0.53); }); });
  list.forEach(([m0, side], i) => {
    for (const d of [0, -14, 14, -28, 28, -42, 42]) {
      const k = ((Math.round((m0 + d) / lap * n) % n) + n) % n, a = pts[(k - 2 + n) % n], b = pts[(k + 2) % n], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, tx = (b.x - a.x) / l, ty = (b.y - a.y) / l, q = s.half + off + L / 2, x = pts[k].x - ty * q * side, y = pts[k].y + tx * q * side;
      if (near(x, y) < s.half + off || s.ed.ocupado(x, y, L / 2) || s.covers(x, y, L / 2, 0, o.low + H + 0.5) || s.sc.water.some(v => within(v.map(p => [p.x, p.y] as P), x, y))) continue;
      const z = s.ground(x, y), turn = 0.18 * side, N = [-(tx * Math.cos(turn) - ty * Math.sin(turn)), 0, -(tx * Math.sin(turn) + ty * Math.cos(turn))], R = [N[2], 0, -N[0]], at = (u: number, h: number, v = 0) => [x + R[0] * u + N[0] * v, z + h, y + R[2] * u + N[2] * v];
      T.quad(at(-L / 2, o.low, 0.06), at(L / 2, o.low, 0.06), at(L / 2, o.low + H, 0.06), at(-L / 2, o.low + H, 0.06), N, [0, 1 - (i + 1) / rows, 1, 1 - (i + 1) / rows, 1, 1 - i / rows, 0, 1 - i / rows]);
      T.quad(at(-L / 2, o.low, -0.06), at(L / 2, o.low, -0.06), at(L / 2, o.low + H, -0.06), at(-L / 2, o.low + H, -0.06), [-N[0], 0, -N[2]], [0.001, 1 - (i + 0.02) / rows, 0.002, 1 - (i + 0.02) / rows, 0.002, 1 - (i + 0.01) / rows, 0.001, 1 - (i + 0.01) / rows]);
      for (const u of [-L * 0.36, L * 0.36]) B.push([at(u, -0.3, -0.12), at(u, o.low + H, -0.12), 0.07]);
      w.sol.wall('cartel', { x: x + R[0] * -L / 2, y: y + R[2] * -L / 2 }, { x: x + R[0] * L / 2, y: y + R[2] * L / 2 }, 0.25, z, z + o.low + H);
      return;
    }
  });
  if (!B.length) return;
  w.add(new THREE.Mesh(T.geo(), propia(new THREE.MeshStandardMaterial({ map, roughness: 0.7 }), w.u, 0.8)), 'curvas'); w.bars(B, '#7d8388', 'curvas-postes', 0.3);
}
