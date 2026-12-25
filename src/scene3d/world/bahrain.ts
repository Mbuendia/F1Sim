/**
 * [MC1] Baréin: el desierto de Sakhir de noche. Las jaimas blancas sobre las gradas entre torres de viento de celosía, la Torre de Sakhir con sus
 * balcones en anillo, los pozos de petróleo con su antorcha, los campamentos de invierno y el monte Dukhan al este.
 */
import * as THREE from 'three';
import { propia, rgb } from './bigParts';
import { rowOf } from './canopies';
import { ridge } from './coast';
import { beside, farCity, flags, glassDrum, lanterns, parking, scatter, signboards, yard } from './extras';
import { PAVED } from './paved';
import type { Site } from './sites';
import { dice, grained, screen, Tira, Workshop, type Part } from './workshop';

type V = [number, number, number]; type Bar = [number[], number[], number];
const LAP = 5412, SAND = rgb('#dcc79c'), CREAM = rgb('#f3e8d0'), WHITE = rgb('#f1eee6'), GLASS = rgb('#8b7d66');

/** Una fila de jaimas: cada lona cuelga de cuatro esquinas y sube en pico; entre lona y lona, detrás, una torre de viento de celosía. */
function tents(w: Workshop, s: Site, name: string, id: RegExp, bay: number): void {
  const st = s.stands.filter(q => id.test(q.id)); if (!st.length) return;
  const r = rowOf(s, st), n = Math.max(1, Math.round((r.A1 - r.A0) / bay)), l = (r.A1 - r.A0) / n, V0 = -r.W / 2 - 5, V1 = r.W / 2 + 4.6, VM = (V0 + V1) / 2, E = r.H * 0.78 + 4.4, UP = Math.min(11, l * 0.36), N = 12, pos: number[] = [], col: number[] = [], index: number[] = [], B: Bar[] = [], T = new Tira(), L = new Tira(), G = new Tira();
  for (let i = 0; i < n; i++) {
    const am = r.A0 + (i + 0.5) * l, b0 = pos.length / 3;
    for (let j = 0; j <= N; j++) for (let k = 0; k <= N; k++) { const u = -1 + 2 * k / N, v = -1 + 2 * j / N, h = Math.min(1, Math.hypot(u, v)), t = 0.70 + 0.30 * (1 - h); pos.push(...r.p(am + u * l / 2 * (1 - 0.13 * (1 - v * v) * u * u), VM + v * (V1 - V0) / 2 * (1 - 0.10 * (1 - u * u) * v * v), E + UP * Math.pow(1 - h, 1.5) - 0.9 * (1 - Math.abs(u)) * v * v)); col.push(t, t * 0.985, t * 0.95); }
    for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) { const a = b0 + j * (N + 1) + k; index.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); }
    const top = r.p(am, VM, E + UP - 0.2); for (const e of [-1, 1]) B.push([r.p(am + e * l / 2, V1 + 2.2, E + UP * 0.8), top, 0.05]); B.push([top, r.p(am, VM, E + UP + 1.6), 0.09]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals(); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); w.add(new THREE.Mesh(g, w.mats.lona), `${name}-jaimas`);
  for (let i = 0; i <= n; i++) {
    const a = r.A0 + i * l, h = E + UP * 0.8 + 1.5, q = 2.1, vt = V1 + 2.2, c: [number, number][] = [[a - q, vt - q], [a + q, vt - q], [a + q, vt + q], [a - q, vt + q]];
    // Torre de viento: cuatro pies, aspas y, arriba, los paños con sus ranuras.
    c.forEach(([x, y], k) => { const [x1, y1] = c[(k + 1) % 4]; B.push([r.p(x, y, -0.4), r.p(x, y, h), 0.13]); for (let e = 0; e < 5; e++) { const y0 = e * h / 5, y2 = (e + 1) * h / 5; B.push([r.p(x, y, y0), r.p(x1, y1, y2), 0.055], [r.p(x1, y1, y0), r.p(x, y, y2), 0.055], [r.p(x, y, y2), r.p(x1, y1, y2), 0.075]); } });
    const A: V[] = [r.F, r.S, r.K, [-r.S[0], 0, -r.S[2]]]; c.forEach(([x, y], k) => { const [x1, y1] = c[(k + 1) % 4], m = (t: number, z: number) => r.p(x + (x1 - x) * t, y + (y1 - y) * t, z); T.quad(m(0.04, h - 6), m(0.96, h - 6), m(0.96, h - 0.1), m(0.04, h - 0.1), A[k], undefined, CREAM); for (const t of [0.2, 0.42, 0.64]) { const o = (z: number, d: number): V => { const f = m(d, z); return [f[0] + A[k][0] * 0.04, f[1], f[2] + A[k][2] * 0.04]; }; L.quad(o(h - 5, t), o(h - 5, t + 0.14), o(h - 1.4, t + 0.14), o(h - 1.4, t), A[k]); } });
    // La ménsula que lleva la lona hasta delante, sin poner ningún poste entre el público y la pista.
    const lo = (v: number) => E - 0.4 - 2.8 * (v - V0) / (V1 - V0); B.push([r.p(a, V1 + 0.2, E), r.p(a, V0, E), 0.13], [r.p(a, V1 + 0.2, lo(V1)), r.p(a, V0, E - 0.4), 0.11], [r.p(a, V1 + 2, h), r.p(a, V0 + 3, E), 0.05]); for (let k = 0; k < 8; k++) { const v0 = V0 + (V1 - V0) * k / 8, v1 = V0 + (V1 - V0) * (k + 1) / 8; B.push([r.p(a, v0, E), r.p(a, v1, lo(v1)), 0.05], [r.p(a, v1, E), r.p(a, v1, lo(v1)), 0.05]); }
    if (i < n) for (let k = 0; k < 4; k++) { const f = a + (k + 0.5) * l / 4; L.quad(r.p(f - 0.9, r.W / 2 + 0.2, E - 2.4), r.p(f + 0.9, r.W / 2 + 0.2, E - 2.4), r.p(f + 0.9, r.W / 2 + 0.6, E - 2.2), r.p(f - 0.9, r.W / 2 + 0.6, E - 2.2), [r.F[0] * 0.7, -0.7, r.F[2] * 0.7]); }
  }
  for (const q of st) { const m = r.p(0, 0, 0), c = r.S, u = (q.x - m[0]) * c[0] + (q.y - m[2]) * c[2], o = r.p(u, (V0 + V1) / 2, 0); w.sol.box('grada', o[0], o[2], q.heading, q.length, V1 - V0, o[1], o[1] + E + UP * 0.55); } for (let i = 0; i <= n; i++) { const o = r.p(r.A0 + i * l, V1 + 2.2, 0); w.sol.box('pilar', o[0], o[2], st[0].heading, 4.4, 4.4, o[1], o[1] + E + UP * 0.8 + 1.5); }
  // Por detrás, el muro de color arena con sus arcos apuntados.
  const q0 = dice(19), m = Math.max(1, Math.round((r.A1 - r.A0) / 5.6)), lm = (r.A1 - r.A0) / m, vb = r.W / 2 + 0.95, top = r.H * 0.78 - 1.7;
  T.quad(r.p(r.A0, vb, 0), r.p(r.A1, vb, 0), r.p(r.A1, vb, top), r.p(r.A0, vb, top), r.K, undefined, SAND); T.quad(r.p(r.A0, vb + 0.05, top - 1.3), r.p(r.A1, vb + 0.05, top - 1.3), r.p(r.A1, vb + 0.05, top - 0.5), r.p(r.A0, vb + 0.05, top - 0.5), r.K, undefined, rgb('#a5402f'));
  for (let i = 0; i < m; i++) { const am = r.A0 + (i + 0.5) * lm, lk = q0() < 0.2 ? 0.2 : 0.5 + 0.5 * q0(), lit = GLASS.map(v => v * lk), arch = (Z: Tira, hw: number, y0: number, y1: number, y2: number, o: number, c?: number[]) => { Z.quad(r.p(am - hw, vb + o, y0), r.p(am + hw, vb + o, y0), r.p(am + hw, vb + o, y1), r.p(am - hw, vb + o, y1), r.K, undefined, c); for (let k = 0; k < 5; k++) { const t0 = k / 5, t1 = (k + 1) / 5, x0 = hw * (1 - t0 * t0 * 0.55 - t0 * 0.45), x1 = hw * (1 - t1 * t1 * 0.55 - t1 * 0.45); Z.quad(r.p(am - x0, vb + o, y1 + (y2 - y1) * t0), r.p(am + x0, vb + o, y1 + (y2 - y1) * t0), r.p(am + x1, vb + o, y1 + (y2 - y1) * t1), r.p(am - x1, vb + o, y1 + (y2 - y1) * t1), r.K, undefined, c); } }; arch(T, 1.75, 0, 4.4, 6.7, 0.06, CREAM); arch(G, 1.4, 0, 4.3, 6.2, 0.12, lit); for (const [x, y] of [[0, 6], [-0.72, 5], [0.72, 5]]) T.quad(r.p(am + x - 0.05, vb + 0.16, 0), r.p(am + x + 0.05, vb + 0.16, 0), r.p(am + x + 0.05, vb + 0.16, y), r.p(am + x - 0.05, vb + 0.16, y), r.K, undefined, CREAM); T.quad(r.p(am - 1.4, vb + 0.16, 3.1), r.p(am + 1.4, vb + 0.16, 3.1), r.p(am + 1.4, vb + 0.16, 3.25), r.p(am - 1.4, vb + 0.16, 3.25), r.K, undefined, CREAM); arch(T, 0.95, 8.2, 9.9, 11.2, 0.06, CREAM); arch(G, 0.7, 8.4, 9.8, 10.8, 0.12, lit); }
  w.add(new THREE.Mesh(T.geo(), w.mats.muro), `${name}-muro`); w.add(new THREE.Mesh(G.geo(), w.mats.arco), `${name}-arcos`); w.add(new THREE.Mesh(L.geo(), w.mats.luz), `${name}-luces`, false); w.bars(B, '#f0eee8', `${name}-celosia`, 0.42);
}

/** La Torre de Sakhir: ocho plantas de cristal con balcones en anillo que crecen hacia arriba, sus tiras de luz y la vela de la azotea. */
function tower(w: Workshop, x: number, y: number): void {
  const O = w.O.en(x, y, 0, 0), F = 5.3, y0 = 10, N = 8, R = (k: number) => 10.6 + k * 0.95, G = O.m('cristal'), r = dice(31); O.torno('estuco', 0, 0, 0, [[15.5, 0], [15.5, 7.4], [16.1, 7.5], [16.1, 8.6], [9, 8.8]], SAND as V, 40); glassDrum(G, x, y, 15.66, 15.66, 1.2, 5.6, 40, r, GLASS);
  for (let i = 0; i < 20; i++) { const a = i / 20 * 6.2832; O.torno('estuco', Math.cos(a) * 15.6, Math.sin(a) * 15.6, 0, [[0.55, 0], [0.55, 7.4]], CREAM as V, 6); }
  for (let k = 0; k <= N; k++) { const q = R(k), h = y0 + k * F; O.torno('estuco', 0, 0, h, [[6, -0.55], [q, -0.35], [q + 0.12, 0.3], [q + 0.12, 1.25], [q - 0.1, 1.25], [q - 0.1, 0.1], [6, 0.1]], WHITE as V, 48); if (k < N) { O.torno('estuco', 0, 0, h, [[q - 3, 0.1], [q - 2.8, F - 0.5]], rgb('#4a4d50') as V, 40); glassDrum(G, x, y, q - 2.88, q - 2.68, h + 0.15, h + F - 0.6, 40, r, GLASS); } if (k) O.torno('neon', 0, 0, h, [[q + 0.2, -0.32], [q + 0.24, 0.2]], [1, 1, 1], 48); }
  const B: Bar[] = [], h1 = y0 + N * F, q = R(N); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.2832, c = Math.cos(a), e = Math.sin(a); for (let k = 0; k < N; k++) B.push([[x + c * (R(k) - 0.3), y0 + k * F, y + e * (R(k) - 0.3)], [x + c * (R(k + 1) - 0.3), y0 + (k + 1) * F, y + e * (R(k + 1) - 0.3)], 0.11]); if (i % 2 === 0) B.push([[x + c * (q - 0.8), h1, y + e * (q - 0.8)], [x + c * (q + 1.6), h1 + 5.6, y + e * (q + 1.6)], 0.14], [[x + c * (q + 1.6), h1 + 5.6, y + e * (q + 1.6)], [x, h1 + 15.6, y], 0.05]); }
  B.push([[x, h1, y], [x, h1 + 17.5, y], 0.22]); w.bars(B, '#eeece6', 'sakhir-acero', 0.4);
  // La vela: ocho gajos tensados desde el mástil a los puntales.
  const pos: number[] = [], col: number[] = [], index: number[] = [], M = 64, J = 8; for (let j = 0; j <= J; j++) for (let i = 0; i <= M; i++) { const a = i / M * 6.28319, t = j / J, dip = Math.abs(Math.sin(a * 4)), rad = 0.5 + (q + 1.1 - 2.2 * dip * t) * t, c = 0.72 + 0.28 * (1 - t); pos.push(x + Math.cos(a) * rad, h1 + 5.5 + 9.6 * Math.pow(1 - t, 1.6) - 0.7 * dip * t, y + Math.sin(a) * rad); col.push(c, c * 0.985, c * 0.95); if (i < M && j < J) { const p = j * (M + 1) + i; index.push(p, p + 1, p + M + 1, p + 1, p + M + 2, p + M + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals(); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); w.add(new THREE.Mesh(g, w.mats.lona), 'sakhir-vela'); w.sol.round('monumento', x, y, q + 1.8, 0, h1 + 15);
}

/** Los pozos del campo de Awali: el balancín, su cabeza de caballo, el contrapeso y el motor, con la tubería a ras de suelo. */
function pumps(w: Workshop, s: Site): void {
  const at = scatter(s, 61, 260, [-560, -560, 2160, 1740], 78, () => 0.13, 16).slice(0, 14), B: Bar[] = [], D: Bar[] = [], r = dice(23);
  for (const q of at) { const h = r() * 6.28, c = Math.cos(h), e = Math.sin(h), t = (r() - 0.5) * 0.5, z = s.ground(q.x, q.y), p = (u: number, v: number, y: number) => [q.x + u * c - v * e, z + y, q.y + u * e + v * c], beam = (u: number, v = 0, y = 0) => p(u * Math.cos(t), v, 5.4 + u * Math.sin(t) + y);
    for (const v of [-1, 1]) B.push([p(-1.4, v * 1.1, 0), p(0, v * 0.25, 5.3), 0.16], [p(1.4, v * 1.1, 0), p(0, v * 0.25, 5.3), 0.16], [p(-0.8, v * 0.75, 2.4), p(0.8, v * 0.75, 2.4), 0.08], [p(-4.2, v * 0.8, 1.6), beam(-3.8, v * 0.5), 0.1]); B.push([beam(-4), beam(4), 0.3]); for (let k = 0; k < 5; k++) { const a0 = -0.75 + k * 0.3, a1 = a0 + 0.3; D.push([beam(3.2 + Math.cos(a0) * 1.1, 0, Math.sin(a0) * 1.8), beam(3.2 + Math.cos(a1) * 1.1, 0, Math.sin(a1) * 1.8), 0.34]); }
    B.push([beam(4.3, 0, -0.9), p(4.2, 0, 0), 0.05]); D.push([p(-4.2, -0.9, 1.5), p(-4.2 + Math.cos(t * 5) * 1.8, -0.9, 1.5 + Math.sin(t * 5) * 1.6), 0.42], [p(-4.2, 0.9, 1.5), p(-4.2 + Math.cos(t * 5) * 1.8, 0.9, 1.5 + Math.sin(t * 5) * 1.6), 0.42], [p(-6.8, 0, 0.8), p(-5.2, 0, 0.8), 0.62], [p(-7.6, 0, 0.12), p(4.8, 0, 0.12), 0.22]); w.sol.round('pilar', q.x, q.y, 5, z, z + 8); }
  w.bars(B, '#d9b23a', 'pozos', 0.22); w.bars(D, '#5b5f62', 'pozos-hierro', 0.16);
  // La antorcha: chimenea atirantada y llama al viento.
  const x = 2060, y = 90, H = 52, T: Bar[] = [[[x, -1, y], [x, H, y], 0.55]]; for (const a of [0.4, 2.5, 4.6]) T.push([[x + Math.cos(a) * 20, 0, y + Math.sin(a) * 20], [x, H * 0.75, y], 0.06]); w.bars(T, '#8c8f90', 'antorcha', 0.3);
  const m = screen(w.u, 'antorcha', `float y = vUs.y, x = (vUs.x - 0.5) * 2.0, n = texture2D(uRuido, vec2(x * 0.22 + 0.3, y * 0.5 - t * 0.55)).r, n2 = texture2D(uRuido, vec2(x * 0.6, y * 1.3 - t * 1.1)).g; x += (n - 0.5) * 1.1 * y - 0.42 * y * y; float an = 0.52 * sqrt(y + 0.03) * (1.0 - 0.72 * y); a = smoothstep(an, an * 0.2, abs(x)) * smoothstep(0.98, 0.42, y + 0.42 * (n2 - 0.4)); c = mix(vec3(1.0, 0.86, 0.52), vec3(1.0, 0.34, 0.06), smoothstep(0.05, 0.8, y)) * 1.7;`, { day: 0.8, night: 1.6, side: THREE.DoubleSide, transparent: true, additive: true });
  const f = new THREE.Group(); for (const k of [0, 1]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(20, 30).translate(0, 14.4, 0), m); q.rotation.y = k * Math.PI / 2 + 0.6; q.renderOrder = 4; f.add(q); } f.position.set(x, H, y); w.add(f, 'llama', false);
}

/** Los campamentos de invierno: jaimas largas de lana con su puerta iluminada, coches al lado. */
function camps(w: Workshop, s: Site): void {
  const T = new Tira(), L = new Tira(), black = rgb('#efe9dc'), stripe = rgb('#8d3a2c'), P = (x: number, y: number, z: number): V => [x, y, z];
  for (let k = 0; k < 6; k++) { const a = -6 + k * 2, b = a + 2, h = (x: number) => 2.75 + 0.35 * Math.cos(x * Math.PI / 2 * 0.98), c = k % 2 ? stripe : black; T.quad(P(a, h(a), 0), P(b, h(b), 0), P(b, 1.75, -2.9), P(a, 1.75, -2.9), [0, 0.92, -0.38], undefined, c); T.quad(P(a, h(a), 0), P(b, h(b), 0), P(b, 1.95, 2.9), P(a, 1.95, 2.9), [0, 0.92, 0.38], undefined, c); T.quad(P(a, 0, -2.95), P(b, 0, -2.95), P(b, 1.75, -2.9), P(a, 1.75, -2.9), [0, 0, -1], undefined, black); if (k < 2 || k > 3) T.quad(P(a, 0, 2.95), P(b, 0, 2.95), P(b, 1.95, 2.9), P(a, 1.95, 2.9), [0, 0, 1], undefined, c); else L.quad(P(a, 0.1, 2.6), P(b, 0.1, 2.6), P(b, 1.9, 2.6), P(a, 1.9, 2.6), [0, 0, 1]); }
  for (const e of [-1, 1]) { T.quad(P(e * 6, 0, -2.95), P(e * 6, 0, 2.95), P(e * 6, 1.95, 2.9), P(e * 6, 1.75, -2.9), [e, 0, 0], undefined, black); T.quad(P(e * 6, 1.75, -2.9), P(e * 6, 1.95, 2.9), P(e * 6, 3.1, 0), P(e * 6, 3.1, 0), [e, 0, 0], undefined, black); }
  const at = scatter(s, 83, 900, [-520, -520, 2120, 1700], 72, (x, y) => (Math.hypot(x - 1560, y - 260) < 330 || Math.hypot(x + 120, y - 380) < 260 || Math.hypot(x - 560, y + 330) < 260 ? 0.55 : 0.01), 9).map(q => ({ ...q, z: s.ground(q.x, q.y) })); w.copies(T.geo(), w.mats.toldo, at, 'campamento'); w.copies(L.geo(), w.mats.vela, at, 'campamento-luz', false);
}

export function bahrain(s: Site): Part {
  const w = new Workshop('bahrain', s.sol, s.u, s.ground), cloth = (n: number, d = 0.03) => propia(new THREE.MeshStandardMaterial({ vertexColors: true, color: '#f6ead2', roughness: 0.85, side: THREE.DoubleSide }), s.u, n, d);
  w.mats.lona = cloth(0.62, 0.05); w.mats.toldo = cloth(0.2, 0); w.mats.muro = grained({ side: THREE.DoubleSide }, s.u, { grain: 0.3, night: 0.55, reach: 60 }); w.mats.cristal = propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.3 }), s.u, 1.3); w.mats.arco = propia(new THREE.MeshStandardMaterial({ vertexColors: true, color: '#ffd9a0', roughness: 0.3 }), s.u, 2.2); w.mats.luz = w.light(0.85, 3.4, '#ffdca4'); w.mats.vela = w.light(0.5, 1.5, '#ffb96a'); w.mats.neon = w.light(0.8, 2.6, '#fff2dc');
  tents(w, s, 'principal', /^grada-principal-bhr/, 27); tents(w, s, 'curva-1', /^grada-primera-curva/, 27); tents(w, s, 'b', /^grada-b-/, 28); tents(w, s, 'uni-1', /^grada-university-1/, 24); tents(w, s, 'uni-2', /^grada-university-2/, 24); tents(w, s, 'uni-3', /^grada-university-3/, 24);
  lanterns(w, 'paddock', [...yard(s, PAVED.bahrain[0], 27), ...yard(s, [[560, 1070], [960, 1070], [960, 1180], [560, 1180]], 42)]);
  tower(w, 353, 887); pumps(w, s); camps(w, s);
  parking(w, s, [{ x: 760, y: 1120, r: 0, l: 380, w: 90 }, { x: 420, y: 1105, r: 0, l: 170, w: 70 }, { x: 1300, y: 1090, r: 0, l: 260, w: 90 }, { x: 60, y: 760, r: 1.57, l: 260, w: 80 }], ['#f4f4f2', '#f4f4f2', '#e2ddd0', '#17191c', '#8d9499', '#c9b48a', '#2b2e33', '#efefec']);
  // El monte Dukhan al este, el llano con sus pozos y Awali, Riffa y Manama hacia el norte.
  w.grupo.add(ridge(s.u, { cx: 800, cy: 600, r: 4300, from: -0.85, to: 0.75, low: 26, high: 92, seed: 5, tone: '#8b7250', haze: 0.34, lights: 0.25 }));
  for (const [from, to, seed, r] of [[0.6, 3.5, 9, 6200], [3.3, 5.6, 13, 6600]]) w.grupo.add(ridge(s.u, { cx: 800, cy: 600, r, from, to, low: 5, high: 20, seed, tone: '#9c835c', haze: 0.46, lights: seed === 13 ? 2.4 : 0.7 }));
  const r = dice(71), list: [number, number, number][] = [[-1.36, 90, 240], [-1.352, 90, 238], [-1.40, 70, 260], [-1.33, 80, 200], [-1.43, 90, 170]]; for (let i = 0; i < 46; i++) { const e = (r() + r() - 1) * 0.36; list.push([-1.38 + e, 55 + r() * 50, 50 + r() * 150 * (1 - Math.abs(e) * 2)]); } w.grupo.add(farCity(s.u, { cx: 800, cy: 600, r: 21000, list, tone: '#8f8878', haze: 0.55 }));
  const flag = (g: CanvasRenderingContext2D, W: number, H: number) => { g.fillStyle = '#c8202c'; g.fillRect(0, 0, W, H); g.fillStyle = '#f7f5f0'; g.beginPath(); g.moveTo(0, 0); g.lineTo(W * 0.24, 0); for (let i = 0; i < 5; i++) { g.lineTo(W * 0.40, (i + 0.5) * H / 5); g.lineTo(W * 0.24, (i + 1) * H / 5); } g.lineTo(0, H); g.closePath(); g.fill(); };
  flags(w, 'barein', [...beside(s, LAP, 60, 260, 20, 20, -1, 1.4, 12), ...beside(s, LAP, 560, 700, 24, 24, -1, 1.4, 12), ...beside(s, LAP, 5120, 5300, 20, 20, -1, 1.4, 12)], [3.8, 2.28], 11.5, flag);
  signboards(w, s, LAP, [[520, -1, 'صخير'], [1350, -1, 'SAKHIR'], [2650, 1, 'البحرين'], [4100, -1, 'BAHRAIN']], { size: [6.6, 1.7], low: 2, off: 15, back: '#b3202b', ink: '#fdf6e6', trim: '#f3e8d0', font: '700 {}px "Segoe UI", "Noto Sans Arabic", sans-serif' });
  return w.done();
}
