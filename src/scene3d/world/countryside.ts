/**
 * [MC1] El campo de alrededor: parcelas con su cultivo, balas de paja, vacas, iglesias de pueblo y la gente que ve la carrera sentada en
 * la ladera. Cada circuito lleva lo de su tierra y su época: girasoles en Hungría, prados segados en Estiria, colza en Shanghái.
 */
import * as THREE from 'three';
import { rgb } from './bigParts';
import type { Spot } from './extras';
import { clearance, type Site } from './sites';
import type { Uniforms } from './uniforms';
import { dice, noise, Tira, within, type P, type Q, type Workshop } from './workshop';

type V = [number, number, number];
export type Crop = 'trigo' | 'girasol' | 'maiz' | 'prado' | 'colza' | 'arroz' | 'vina';
/** Alto de la mata, los dos tonos y cómo se dibuja: `q` son metros a lo largo y a lo ancho de la parcela; `f`, lo cerca que se ve (0–1). */
const CROPS: Record<Crop, { h: number; a: string; b: string; body: string }> = {
  trigo: { h: 0.8, a: '#b9a468', b: '#9c8854', body: 'float ola = texture2D(uRuido, vPc.xz * 0.012 + uTiempo * vec2(0.012, 0.005)).g; c = mix(b, a, smoothstep(0.30, 0.72, ola)) * (0.82 + 0.36 * mix(0.5, r1.r, f)); c *= 1.0 - 0.45 * smoothstep(0.30, 0.42, abs(fract(q.y / 21.0) - 0.5) * 21.0 - 9.7);' },
  girasol: { h: 1.7, a: '#c79a22', b: '#4d6130', body: 'vec2 g = q / vec2(0.46, 0.40), k = floor(g), o = (vec2(fract(sin(dot(k, vec2(12.9, 78.2))) * 4375.5), fract(sin(dot(k, vec2(39.3, 11.1))) * 2753.1)) - 0.5) * 0.4; float d = length(fract(g) - 0.5 - o), w = clamp(fwidth(g.x) + fwidth(g.y), 0.02, 0.6), flor = smoothstep(0.42 + w, 0.40 - w, d), ojo = smoothstep(0.17 + w, 0.15 - w, d); c = mix(b * (0.6 + 0.6 * r1.r), a * (0.85 + 0.3 * r1.g), mix(0.44, flor, f)); c = mix(c, vec3(0.055, 0.032, 0.014), 0.9 * ojo * f);' },
  maiz: { h: 2.2, a: '#75803f', b: '#3d5229', body: 'float s = 0.5 + 0.5 * sin(q.y * 6.2832 / 0.75); c = mix(b, a, mix(0.42, s * (0.5 + 0.7 * r1.r), f)) * (0.85 + 0.3 * r2.g);' },
  prado: { h: 0.30, a: '#72895a', b: '#5d7747', body: 'float s = smoothstep(-0.25, 0.25, sin(q.y * 6.2832 / 11.0)); c = mix(b, a, s) * (0.84 + 0.32 * mix(0.5, r1.r, f)) * (0.86 + 0.28 * r2.g);' },
  colza: { h: 1.2, a: '#b8a548', b: '#7c8c3a', body: 'c = mix(b, a, smoothstep(0.22, 0.55, mix(0.55, r1.r, f)) * (0.72 + 0.28 * smoothstep(0.25, 0.6, r2.g))) * (0.90 + 0.2 * r2.a);' },
  arroz: { h: 0.28, a: '#7f9a4e', b: '#4c5f52', body: 'float s = smoothstep(0.30, 0.44, abs(fract(q.y / 0.55) - 0.5)); c = mix(b * (0.9 + 0.3 * r2.g), a, mix(0.42, s * (0.5 + 0.6 * r1.r), f));' },
  vina: { h: 1.5, a: '#5c7a33', b: '#9a8558', body: 'float s = smoothstep(0.95, 0.55, abs(fract(q.y / 2.6) - 0.5) * 2.6); c = mix(b * (0.8 + 0.4 * r1.g), a * (0.6 + 0.8 * r1.r), mix(0.5, s, smoothstep(700.0, 120.0, lejos)));' },
};
function crop(u: Uniforms, k: Crop): THREE.MeshLambertMaterial {
  const o = CROPS[k], m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), v = (h: string) => `vec3(${rgb(h).map(x => x.toFixed(4)).join(', ')})`;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uRuido: u.uRuido, uTiempo: u.uTiempo, uNoche: u.uNoche });
    sh.vertexShader = 'varying vec3 vPc; varying vec2 vQc;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vPc = (modelMatrix * vec4(transformed, 1.0)).xyz; vQc = uv;');
    sh.fragmentShader = 'uniform sampler2D uRuido; uniform float uTiempo, uNoche; varying vec3 vPc; varying vec2 vQc;\n' + sh.fragmentShader.replace('#include <color_fragment>', `{ vec2 q = vQc; float lejos = length(cameraPosition - vPc), f = smoothstep(150.0, 25.0, lejos); vec4 r1 = texture2D(uRuido, vPc.xz * 0.61), r2 = texture2D(uRuido, vPc.zx * 0.043 + 0.3); vec3 a = ${v(o.a)}, b = ${v(o.b)}, c = a; ${o.body}\n diffuseColor.rgb = c * vColor.rgb * mix(1.0, 0.8, uNoche); }`);
  };
  m.customProgramCacheKey = () => `cultivo:${k}`;
  return m;
}

export interface Plot { x: number; y: number; r: number; l: number; w: number; c: Crop }
/** Parcelas que siguen el terreno, sin pisar pista, casas, bosque ni agua, a partir de `from` metros del borde (hasta 85: más allá no se mide). Devuelve los sitios libres de los prados y del trigo, para las balas. */
export function fields(w: Workshop, s: Site, plots: Plot[], from = 26): (Spot & { crop: Crop })[] {
  const near = clearance(s), by = new Map<Crop, Tira>(), woods = (s.d.bosque ?? []).map(b => { const xs = b.p.map(q => q[0]), ys = b.p.map(q => q[1]); return { p: b.p, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; }), lakes = s.sc.water.map(v => v.map(q => [q.x, q.y] as P)), free: (Spot & { crop: Crop })[] = [], used: [number, number, number, number, number, number][] = [];
  const taken = (x: number, y: number) => near(x, y) < s.half + from || s.ed.ocupado(x, y, 7) || woods.some(b => x > b.x0 - 6 && x < b.x1 + 6 && y > b.y0 - 6 && y < b.y1 + 6 && within(b.p, x, y)) || lakes.some(q => within(q, x, y)) || s.stands.some(q => Math.hypot(q.x - x, q.y - y) < q.length / 2 + 16) || used.some(([a, b, c, e, l, g]) => { const dx = x - a, dy = y - b; return Math.abs(dx * c + dy * e) < l && Math.abs(-dx * e + dy * c) < g; });
  for (const o of plots) {
    const c = Math.cos(o.r), e = Math.sin(o.r), nu = Math.max(1, Math.round(o.l / 15)), nv = Math.max(1, Math.round(o.w / 15)), at = (i: number, j: number): P => { const u = (i / nu - 0.5) * o.l, v = (j / nv - 0.5) * o.w; return [o.x + u * c - v * e, o.y + u * e + v * c]; };
    const ok = Array.from({ length: nu }, (_, i) => Array.from({ length: nv }, (_, j) => !taken(...at(i + 0.5, j + 0.5)) && !taken(...at(i + 0.05, j + 0.05)) && !taken(...at(i + 0.95, j + 0.95)) && !taken(...at(i + 0.05, j + 0.95)) && !taken(...at(i + 0.95, j + 0.05)))), look = CROPS[o.c], T = by.get(o.c) ?? by.set(o.c, new Tira()).get(o.c)!, tone = 0.9 + 0.2 * noise(o.x / 97, o.y / 97), h = look.h;
    if (ok.flat().filter(Boolean).length < nu * nv * 0.3) continue;
    const z = new Map<string, number>(), p = (i: number, j: number, up: number): V => { const [x, y] = at(i, j), k = `${i},${j}`, g = z.get(k) ?? z.set(k, s.ground(x, y)).get(k)!; return [x, g + up, y]; }, uv = (i: number, j: number) => [i / nu * o.l, j / nv * o.w];
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      if (!ok[i][j]) continue;
      const A = p(i, j, h), B = p(i + 1, j, h), C = p(i + 1, j + 1, h), D = p(i, j + 1, h), n = new THREE.Vector3(D[0] - A[0], D[1] - A[1], D[2] - A[2]).cross(new THREE.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2])).normalize(); if (n.y < 0) n.negate();
      T.quad(A, B, C, D, [n.x, n.y, n.z], [...uv(i, j), ...uv(i + 1, j), ...uv(i + 1, j + 1), ...uv(i, j + 1)], [tone, tone, tone]);
      if (h > 0.5) for (const [di, dj, a, b, N] of [[-1, 0, [i, j], [i, j + 1], [-c, -e]], [1, 0, [i + 1, j], [i + 1, j + 1], [c, e]], [0, -1, [i, j], [i + 1, j], [e, -c]], [0, 1, [i, j + 1], [i + 1, j + 1], [-e, c]]] as [number, number, P, P, P][]) if (!ok[i + di]?.[j + dj]) T.quad(p(a[0], a[1], -0.3), p(b[0], b[1], -0.3), p(b[0], b[1], h), p(a[0], a[1], h), [N[0], 0.3, N[1]], [...uv(...a), ...uv(...b), ...uv(...b), ...uv(...a)], [tone * 0.5, tone * 0.55, tone * 0.45]);
      if (o.c === 'prado' || o.c === 'trigo') { const [x, y] = at(i + 0.5, j + 0.5); free.push({ x, y, z: s.ground(x, y), r: o.r, crop: o.c }); }
    }
    used.push([o.x, o.y, c, e, o.l / 2 + 2, o.w / 2 + 2]);
  }
  for (const [k, T] of by) if (T.v.length) w.add(new THREE.Mesh(T.geo(), crop(w.u, k)), `campo-${k}`, false);
  return free;
}
/** Reparte parcelas en franjas alrededor del circuito: `pick` elige el cultivo de cada una. */
export function strips(seed: number, box: [number, number, number, number], heading: number, size: [number, number], gap: number, pick: (r: number, x: number, y: number) => Crop | null): Plot[] {
  const r = dice(seed), out: Plot[] = [], cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2, R = Math.hypot(box[2] - box[0], box[3] - box[1]) / 2, c = Math.cos(heading), s = Math.sin(heading);
  for (let u = -R; u < R; u += size[0] + gap) for (let v = -R; v < R;) { const g = size[1] * (0.55 + 0.9 * r()), x = cx + u * c - (v + g / 2) * s, y = cy + u * s + (v + g / 2) * c, k = r(); if (x > box[0] && x < box[2] && y > box[1] && y < box[3]) { const e = pick(k, x, y); if (e) out.push({ x, y, r: heading, l: size[0], w: g, c: e }); } v += g + gap; }
  return out;
}

/** Balas redondas: de paja a la vista en el rastrojo, o envueltas en plástico claro en los prados. */
export function bales(w: Workshop, at: Spot[], tones: string[]): void {
  const T = new Tira(), N = 14, R = 0.72, L = 0.62; for (let i = 0; i < N; i++) { const a = i / N * 6.283, b = (i + 1) / N * 6.283, p = (g: number, r: number, v: number): V => [Math.cos(g) * r, R + Math.sin(g) * r, v], m = (a + b) / 2; T.quad(p(a, R, -L), p(b, R, -L), p(b, R, L), p(a, R, L), [Math.cos(m), Math.sin(m), 0], undefined, i % 2 ? [1, 1, 1] : [0.93, 0.93, 0.93]); for (const e of [-1, 1]) { T.quad(p(a, R, L * e), p(b, R, L * e), p(b, R * 0.55, L * e), p(a, R * 0.55, L * e), [0, 0, e], undefined, [0.86, 0.86, 0.86]); T.quad(p(a, R * 0.55, L * e), p(b, R * 0.55, L * e), p(b, 0, L * e), p(b, 0, L * e), [0, 0, e], undefined, [0.72, 0.72, 0.72]); } }
  const r = dice(61); w.copies(T.geo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), at.map(q => ({ ...q, r: r() * 6.28, s: 0.95 + r() * 0.2, c: tones[Math.floor(r() * tones.length)] })), 'balas');
}

/** Vacas de Estiria, castañas con la cara blanca, pastando a su aire. */
export function cows(w: Workshop, at: Spot[]): void {
  if (!at.length) return;
  const T = new Tira(), coat = rgb('#8a4a26'), white = rgb('#ece6d8'), dark = rgb('#2a1d16'), S = 10;
  /** Un cuerpo a lo largo de X por secciones ovaladas: [x, alto del centro, ancho, alto, tono]. */
  const hull = (rings: [number, number, number, number, number[]][]) => { for (let k = 0; k + 1 < rings.length; k++) { const [x0, y0, a0, b0, col] = rings[k], [x1, y1, a1, b1] = rings[k + 1]; for (let i = 0; i < S; i++) { const g = i / S * 6.283, e = (i + 1) / S * 6.283, m = (g + e) / 2, p = (x: number, y: number, a: number, b: number, t: number): V => [x, y + Math.sin(t) * b, Math.cos(t) * a]; T.quad(p(x0, y0, a0, b0, g), p(x0, y0, a0, b0, e), p(x1, y1, a1, b1, e), p(x1, y1, a1, b1, g), [0, Math.sin(m), Math.cos(m)], undefined, Math.sin(m) < -0.75 ? white : col); } } };
  hull([[-0.92, 1.05, 0.05, 0.1, coat], [-0.86, 1.04, 0.24, 0.3, coat], [-0.5, 1.0, 0.33, 0.38, coat], [0.1, 0.97, 0.36, 0.42, coat], [0.55, 1.03, 0.29, 0.38, coat], [0.8, 1.05, 0.2, 0.28, coat], [1.05, 0.86, 0.14, 0.2, white], [1.2, 0.62, 0.13, 0.15, white], [1.36, 0.36, 0.09, 0.1, white], [1.42, 0.28, 0.02, 0.03, white]]);
  for (const [x, v] of [[-0.68, 0.2], [-0.68, -0.2], [0.55, 0.18], [0.55, -0.18]]) for (const [y0, y1, a, col] of [[0, 0.12, 0.065, dark], [0.12, 0.45, 0.055, white], [0.45, 0.8, 0.09, coat]] as [number, number, number, number[]][]) for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) T.quad([x + nx * a - nz * a, y0, v + nz * a - nx * a], [x + nx * a + nz * a, y0, v + nz * a + nx * a], [x + nx * a + nz * a, y1, v + nz * a + nx * a], [x + nx * a - nz * a, y1, v + nz * a - nx * a], [nx, 0, nz], undefined, col);
  T.quad([-0.92, 1.2, 0.02], [-0.92, 1.2, -0.02], [-1.0, 0.5, -0.03], [-1.0, 0.5, 0.03], [-1, 0, 0], undefined, white); const r = dice(23);
  w.copies(T.geo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), at.map(q => ({ ...q, r: r() * 6.28, s: 0.95 + r() * 0.25, c: r() < 0.7 ? '#ffffff' : r() < 0.5 ? '#d9b08a' : '#6a5a52' })), 'vacas');
}

export interface ChurchLook { x: number; y: number; r: number; l: number; w: number; eave: number; ridge: number; tower: number; wall: string; roof: string; top: string; /** Remate de la torre: bulbo barroco o aguja. */ cap: 'bulbo' | 'aguja'; stone?: boolean; side: number }
/** Iglesia de pueblo: nave con sus ventanas en arco, torre con reloj y campanas, y su bulbo de cobre o su aguja. Usa `estuco`, `piedra`, `teja` y `cobre`. */
export function church(w: Workshop, s: Site, o: ChurchLook): void {
  const c = Math.cos(o.r), e = Math.sin(o.r), U = o.l / 2, V0 = o.w / 2, zs = [-1, 1].flatMap(a => [-1, 1].map(b => s.ground(o.x + e * a * U + c * b * V0, o.y - c * a * U + e * b * V0))), z = Math.max(...zs), low = Math.min(...zs) - z - 0.5, O = w.O.en(o.x, o.y, z, o.r), wall = rgb(o.wall), roof = rgb(o.roof), top = rgb(o.top), k = o.stone ? 'piedra' : 'estuco', trim = rgb('#f3efe4'), glass = rgb('#2c3840');
  const arch = (u: number, side: number, v: number, y: number, a: number, h: number) => { const T = w.O.m('cristal'), F = w.O.m('estuco'), n = O.n(0, side), vv = v * side; for (const [G, g, q, col] of [[F, a + 0.18, 0.03, trim], [T, a, 0.06, glass]] as [Tira, number, number, number[]][]) { G.quad(O.p(u - g, vv + q * side, y), O.p(u + g, vv + q * side, y), O.p(u + g, vv + q * side, y + h), O.p(u - g, vv + q * side, y + h), n, undefined, col); for (let i = 0; i < 6; i++) { const t0 = i / 6 * Math.PI, t1 = (i + 1) / 6 * Math.PI; G.quad(O.p(u, vv + q * side, y + h), O.p(u + Math.cos(t0) * g, vv + q * side, y + h + Math.sin(t0) * g), O.p(u + Math.cos(t1) * g, vv + q * side, y + h + Math.sin(t1) * g), O.p(u + Math.cos(t1) * g, vv + q * side, y + h + Math.sin(t1) * g), n, undefined, col); } } };
  O.caja('piedra', -U - 0.15, U + 0.15, -V0 - 0.15, V0 + 0.15, low, 0.7, rgb('#8f887a')); O.caja(k, -U, U, -V0, V0, 0.7, o.eave, wall); O.caja('estuco', -U - 0.25, U + 0.25, -V0 - 0.25, V0 + 0.25, o.eave - 0.35, o.eave, o.stone ? wall.map(x => x * 1.1) : trim);
  const n = Math.max(2, Math.round(o.l / 4.6)); for (let i = 0; i < n; i++) for (const q of [1, -1]) arch(-U + (i + 0.5) * o.l / n, q, V0, 2.0, 0.55, o.eave - 4.2);
  const R = w.O.m('teja'), g = V0 + 0.5; for (const q of [1, -1]) { R.quad(O.p(-U - 0.4, g * q, o.eave - 0.12), O.p(U + 0.4, g * q, o.eave - 0.12), O.p(U + 0.4, 0, o.ridge), O.p(-U - 0.4, 0, o.ridge), O.n(0, q * (o.ridge - o.eave), g), undefined, roof); w.O.m(k).quad(O.p(U * q, -V0, o.eave), O.p(U * q, V0, o.eave), O.p(U * q, 0, o.ridge - 0.2), O.p(U * q, 0, o.ridge - 0.2), O.n(q, 0), undefined, wall); }
  // La torre, en un extremo.
  const t = Math.min(2.9, V0 * 0.72), u0 = o.side * (U + t * 0.6), a0 = u0 - t, a1 = u0 + t, H = o.tower; O.caja(k, a0, a1, -t, t, low, H, wall); O.caja('piedra', a0 - 0.12, a1 + 0.12, -t - 0.12, t + 0.12, low, 0.8, rgb('#8f887a')); for (const y of [H * 0.42, H * 0.7, H]) O.caja('estuco', a0 - 0.22, a1 + 0.22, -t - 0.22, t + 0.22, y - 0.3, y, o.stone ? wall.map(x => x * 1.1) : trim);
  for (const q of [1, -1]) { arch(u0, q, t, H * 0.74, 0.62, 1.7); arch(u0, q, t, H * 0.46, 0.4, 1.2); const ends = w.O.m('cristal'), v = o.side > 0 ? a1 + 0.05 : a0 - 0.05; if (q > 0) ends.quad(O.p(v, -0.6, H * 0.74), O.p(v, 0.6, H * 0.74), O.p(v, 0.6, H * 0.74 + 2.2), O.p(v, -0.6, H * 0.74 + 2.2), O.n(o.side, 0), undefined, glass); }
  O.torno('estuco', u0, 0, 0, [[0, H * 0.63], [0, H * 0.63]], trim, 4); for (const q of [1, -1]) O.caja('estuco', u0 - 0.75, u0 + 0.75, q > 0 ? t : -t - 0.07, q > 0 ? t + 0.07 : -t, H * 0.615 - 0.75, H * 0.615 + 0.75, rgb('#f7f4ea'));
  const prof: [number, number][] = o.cap === 'bulbo' ? [[t * 1.35, H], [t * 1.1, H + 0.7], [t * 0.72, H + 1.3], [t * 1.02, H + 2.3], [t * 1.08, H + 3.1], [t * 0.84, H + 4.1], [t * 0.38, H + 4.9], [t * 0.34, H + 6.2], [t * 0.5, H + 6.9], [t * 0.28, H + 7.7], [0.07, H + 8.6], [0.05, H + 10.4]] : [[t * 1.42, H], [t * 0.95, H + 1.5], [0.08, H + o.w * 1.35], [0.05, H + o.w * 1.35 + 1.4]];
  O.torno('cobre', u0, 0, 0, prof, top, 8, Math.PI / 8); const peak = prof[prof.length - 1][1]; O.caja('cobre', u0 - 0.5, u0 + 0.5, -0.05, 0.05, peak - 0.75, peak - 0.62, rgb('#c9a24a'));
  O.solido(w.sol, 'edificio', Math.min(-U, a0) - 0.3, Math.max(U, a1) + 0.3, -V0 - 0.3, V0 + 0.3, low, peak);
}

/** Dónde se sienta la gente en la hierba: tramos de vuelta (m), con su lado, y a cuántos metros del borde. */
export const BANKS: Record<string, { many: number; seed: number; spans: [number, number, 1 | -1][]; from: number; to: number }> = {
  hungaroring: { many: 7000, seed: 13, spans: [[560, 1250, 1], [560, 1250, -1], [1500, 2300, 1], [1500, 2300, -1], [2900, 3700, 1], [2900, 3700, -1]], from: 17, to: 62 },
  spielberg: { many: 2600, seed: 19, spans: [[700, 1200, 1], [700, 1200, -1], [1500, 2100, 1], [1500, 2100, -1], [2300, 2700, 1]], from: 18, to: 55 },
  silverstone: { many: 2800, seed: 29, spans: [[700, 1500, 1], [700, 1500, -1], [2600, 3600, 1], [2600, 3600, -1]], from: 18, to: 40 },
};
/** Quien ve la carrera sentado en la hierba: grupos en la ladera de fuera, donde no hay grada, valla ni agua. `up`, la altura del suelo. */
export function onTheBank(o: { axis: readonly Q[]; half: number; seed: number; shirts: string[]; many: number; spans: [number, number, 1 | -1][]; lap: number; from: number; to: number; free(x: number, y: number): boolean; fence(x: number, y: number): number; lane: readonly Q[]; up(x: number, y: number): number }): { x: number; y: number; z: number; color: string }[] {
  const r = dice(o.seed), n = o.axis.length, out: { x: number; y: number; z: number; color: string }[] = [], long = o.spans.reduce((a, [p, q]) => a + q - p, 0) || 1;
  for (const [a, b, side] of o.spans) for (let i = 0, N = Math.round(o.many * (b - a) / long); i < N; i++) {
    const m = a + (b - a) * r(), k = ((Math.round(m / o.lap * n) % n) + n) % n, p = o.axis[k], q = o.axis[(k + 3) % n], l = Math.hypot(q.x - p.x, q.y - p.y) || 1, d = o.half + o.from + (o.to - o.from) * Math.pow(r(), 0.8), x = p.x - (q.y - p.y) / l * d * side, y = p.y + (q.x - p.x) / l * d * side;
    if (noise(x / 9 + 5, y / 9) < 0.42 || !o.free(x, y)) continue;
    // Siempre detrás de la valla: desde su tramo de pista, desde el que tenga más cerca y desde el pit lane, a su sitio hay que cruzarla.
    const near = (l: readonly Q[]): Q => { let b = l[0], B = Infinity; for (const v of l) { const D = (v.x - x) ** 2 + (v.y - y) ** 2; if (D < B) { B = D; b = v; } } return b; }, walled = (v: Q): boolean => { const D = Math.hypot(v.x - x, v.y - y); for (let e = 2; e < D; e += 1.2) if (o.fence(v.x + (x - v.x) * e / D, v.y + (y - v.y) * e / D) < 1.5) return true; return false; }, close = near(o.axis), pits = o.lane.length ? near(o.lane) : null;
    if (Math.hypot(close.x - x, close.y - y) < o.half + 9 || !walled(p) || !walled(close) || (pits && Math.hypot(pits.x - x, pits.y - y) < 60 && !walled(pits))) continue;
    out.push({ x, y, z: o.up(x, y), color: o.shirts[Math.floor(r() * o.shirts.length)] });
  }
  return out;
}
