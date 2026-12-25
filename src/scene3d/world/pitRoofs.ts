/**
 * [MC4] Lo que hace distinto el edificio de boxes de cada circuito: su cubierta, su frente, su torre y su rótulo, según su ficha.
 * El edificio se recorre con `at(s, d, y)`: metros a lo largo, metros hacia el carril de boxes (el frente está en `half`) y altura.
 */
import * as THREE from 'three';
import type { PitLook } from './character';
import { lienzo, type Tira } from './pieces';

type V = number[];
export interface PitShape { at(s: number, d: number, y: number): V; total: number; bays: number; half: number; height: number; floor: number }
const rgb = (hex: string): V => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const UP: V = [0, 1, 0], DOWN: V = [0, -1, 0];
/** Capa de fachada de la planta de arriba y su color: cristal, lamas, hormigón, madera, caliza, chapa o cristal con toldos. */
export function front(look: PitLook): { layer: number; color: V; glass: number } {
  const wall = rgb(look.wall);
  return ({
    cristal: { layer: 16, color: rgb('#d9dcde'), glass: 1 }, toldos: { layer: 16, color: rgb('#e6dfd0'), glass: 1 }, lamas: { layer: 17, color: rgb(look.trim).map((v, i) => v * 0.45 + wall[i] * 0.55), glass: 0 },
    hormigon: { layer: 19, color: wall, glass: 0 }, madera: { layer: 17, color: rgb('#a8794c'), glass: 0 }, caliza: { layer: 21, color: wall, glass: 0 }, chapa: { layer: 19, color: wall.map(v => v * 0.92), glass: 0 },
  } as const)[look.front];
}

/** Superficie por tramos a lo largo del edificio: `profile(s)` da los puntos (d, y) de su sección, de atrás hacia delante. */
function shell(T: Tira, b: PitShape, steps: number, profile: (s: number) => V[], thick: number, top: V, under: V): void {
  const e = 0.9, ss = Array.from({ length: steps + 1 }, (_, i) => -e + (b.total + 2 * e) * i / steps);
  for (let i = 0; i < steps; i++) {
    const p = profile(ss[i]), q = profile(ss[i + 1]);
    for (let k = 0; k + 1 < p.length; k++) {
      const A = b.at(ss[i], p[k][0], p[k][1]), B = b.at(ss[i + 1], q[k][0], q[k][1]), C = b.at(ss[i + 1], q[k + 1][0], q[k + 1][1]), D = b.at(ss[i], p[k + 1][0], p[k + 1][1]);
      const n = new THREE.Vector3(B[0] - A[0], B[1] - A[1], B[2] - A[2]).cross(new THREE.Vector3(D[0] - A[0], D[1] - A[1], D[2] - A[2])).normalize();
      if (n.y < 0) n.negate();
      T.quad(A, B, C, D, [n.x, n.y, n.z], undefined, top);
      const low = (v: V) => [v[0], v[1] - thick, v[2]];
      T.quad(low(A), low(B), low(C), low(D), [-n.x, -n.y, -n.z], undefined, under);
    }
    // Canto delantero, con su color.
    const a = p[p.length - 1], c = q[q.length - 1], o = b.at(ss[i], 0, 0), f = b.at(ss[i], 1, 0);
    T.quad(b.at(ss[i], a[0], a[1] - thick), b.at(ss[i + 1], c[0], c[1] - thick), b.at(ss[i + 1], c[0], c[1]), b.at(ss[i], a[0], a[1]), [f[0] - o[0], 0, f[2] - o[2]], undefined, top);
  }
}
function box(T: Tira, b: PitShape, s0: number, s1: number, d0: number, d1: number, y0: number, y1: number, color: V): void {
  const P = (s: number, d: number, y: number) => b.at(s, d, y), o = b.at((s0 + s1) / 2, 0, 0), f = b.at((s0 + s1) / 2, 1, 0), F = [f[0] - o[0], 0, f[2] - o[2]], S = [-F[2], 0, F[0]], g = b.at((s0 + s1) / 2 + 1, 0, 0), sg = Math.sign((g[0] - o[0]) * S[0] + (g[2] - o[2]) * S[2]) || 1, E = S.map(v => v * sg), neg = (v: V) => v.map(x => -x);
  T.quad(P(s0, d1, y0), P(s1, d1, y0), P(s1, d1, y1), P(s0, d1, y1), F, undefined, color); T.quad(P(s0, d0, y0), P(s1, d0, y0), P(s1, d0, y1), P(s0, d0, y1), neg(F), undefined, color);
  T.quad(P(s1, d0, y0), P(s1, d1, y0), P(s1, d1, y1), P(s1, d0, y1), E, undefined, color); T.quad(P(s0, d0, y0), P(s0, d1, y0), P(s0, d1, y1), P(s0, d0, y1), neg(E), undefined, color);
  T.quad(P(s0, d0, y1), P(s1, d0, y1), P(s1, d1, y1), P(s0, d1, y1), UP, undefined, color); T.quad(P(s0, d0, y0), P(s1, d0, y0), P(s1, d1, y0), P(s0, d1, y0), DOWN, undefined, color);
}

/** La cubierta. La losa plana hace de techo en todas; encima va la forma de cada circuito. Devuelve hasta dónde sube. */
export function roof(look: PitLook, b: PitShape, T: Tira, glow: Tira, led: Tira): number {
  const { half, height: H, total, bays } = b, wall = rgb(look.wall), trim = rgb(look.trim), dark = rgb(look.dark), under = wall.map(v => v * 0.82), w = total / bays;
  const line = (s0: number, s1: number, d: number, y: number) => glow.quad(b.at(s0, d - 0.08, y), b.at(s1, d - 0.08, y), b.at(s1, d + 0.08, y), b.at(s0, d + 0.08, y), DOWN);
  const slab = (front: number, back = half + 0.6, y = H, color = wall) => { for (let k = 0; k < bays; k++) { box(T, b, k * w, (k + 1) * w, -back, front, y - 0.5, y, color); line(k * w, (k + 1) * w, front - 0.42, y - 0.53); } };
  const every = (m: number, fn: (s: number, i: number) => void) => { const n = Math.max(1, Math.round(total / m)); for (let i = 0; i <= n; i++) fn(total * i / n, i); };
  switch (look.roof) {
    case 'vuelo': slab(half + 2.8); every(16, s => box(T, b, s - 0.12, s + 0.12, half + 1.1, half + 1.35, 5.8, H - 0.5, trim)); return H;
    case 'terraza': {
      // Azotea que se pisa: antepecho de cristal, pérgola blanca y sombrillas.
      slab(half + 1.4);
      for (const d of [half + 1.3, -half - 0.4]) for (let k = 0; k < bays; k++) { box(T, b, k * w, (k + 1) * w, d - 0.03, d + 0.03, H + 1.02, H + 1.1, trim); box(T, b, k * w - 0.03, k * w + 0.03, d - 0.03, d + 0.03, H, H + 1.05, trim); }
      every(26, (s, i) => { if (i % 2 || s > total - 10 || s < 2) return; for (const [x, d] of [[0, -1.6], [8, -1.6], [0, 2.4], [8, 2.4]]) box(T, b, s + x - 0.08, s + x + 0.08, d - 0.08, d + 0.08, H, H + 2.7, wall); for (let x = 0; x <= 8; x += 1) box(T, b, s + x - 0.06, s + x + 0.06, -2.0, 2.8, H + 2.7, H + 2.86, wall); });
      return H + 2.9;
    }
    case 'lona': {
      // Jaimas: cada dos garajes, una lona tensada con su pico.
      slab(half + 1.0); const n = Math.max(1, Math.round(total / 16)), l = total / n;
      for (let i = 0; i < n; i++) for (const [d0, d1] of [[-half - 0.8, 0], [0, half + 3.2]] as const) {
        const s0 = i * l, m = s0 + l / 2, dm = (d0 + d1) / 2, peak = b.at(m, dm, H + 4.4), c = [[s0, d0], [s0 + l, d0], [s0 + l, d1], [s0, d1]].map(([s, d]) => b.at(s, d, H + 0.5)), k = [[m, d0], [s0 + l, dm], [m, d1], [s0, dm]].map(([s, d]) => b.at(s, d, H + 1.25)), h = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]].map(([u, v]) => b.at(m + (s0 + l * u - m) * 0.42, dm + (d0 + (d1 - d0) * v - dm) * 0.42, H + 2.3));
        for (let j = 0; j < 4; j++) for (const [a, e, f] of [[c[j], k[j], h[j]], [k[j], c[(j + 1) % 4], h[(j + 1) % 4]], [k[j], h[(j + 1) % 4], h[j]], [h[j], h[(j + 1) % 4], peak]]) {
          const nn = new THREE.Vector3(e[0] - a[0], e[1] - a[1], e[2] - a[2]).cross(new THREE.Vector3(f[0] - a[0], f[1] - a[1], f[2] - a[2])).normalize(); if (nn.y < 0) nn.negate();
          T.quad(a, e, f, f, [nn.x, nn.y, nn.z], undefined, wall);
        }
      }
      every(16, s => box(T, b, s - 0.1, s + 0.1, half + 2.9, half + 3.1, H - 0.4, H + 0.6, trim));
      return H + 4.4;
    }
    case 'ala': {
      // Un ala: sube desde atrás y vuela sobre el carril.
      slab(half + 0.6); const c = [0, 0.18, 0.4, 0.65, 0.85, 1].map(t => [-half - 1.6 + (2 * half + 6.0) * t, H + 0.55 + 2.7 * Math.sin(t * 1.9) - 0.5 * t]);
      shell(T, b, bays, () => c, 0.34, wall, under); every(16, s => { box(T, b, s - 0.14, s + 0.14, half - 1.2, half - 0.9, H, H + 2.7, trim); box(T, b, s - 0.14, s + 0.14, -half + 0.9, -half + 1.2, H, H + 1.2, trim); });
      for (let k = 0; k < bays; k++) line(k * w, (k + 1) * w, half + 3.4, H + 2.3); return H + 3.3;
    }
    case 'onda': {
      slab(half + 0.8); const y = (s: number, d: number) => H + 1.5 + 1.05 * Math.sin(s / 7.2) + 0.09 * d;
      shell(T, b, bays * 3, s => [-half - 1.2, -half / 3, half / 2, half + 3.4].map(d => [d, y(s, d)]), 0.26, wall, under); every(16, s => { for (const d of [half - 0.6, -half + 0.6]) box(T, b, s - 0.11, s + 0.11, d - 0.11, d + 0.11, H, y(s, d) - 0.2, trim); });
      return H + 3.1;
    }
    case 'sierra': {
      // Dientes de sierra: cada garaje, un faldón y una cristalera que mira al norte.
      slab(half + 1.4); const n = Math.max(1, Math.round(total / 12)), l = total / n;
      for (let i = 0; i < n; i++) {
        const s0 = i * l, s1 = s0 + l, d0 = -half - 0.5, d1 = half + 1.6, o = b.at(s0, 0, 0), e = b.at(s1, 0, 0), S = [(e[0] - o[0]) / l, 0, (e[2] - o[2]) / l];
        T.quad(b.at(s0, d0, H + 0.05), b.at(s1, d0, H + 2.5), b.at(s1, d1, H + 2.5), b.at(s0, d1, H + 0.05), [-S[0] * 0.2, 0.98, -S[2] * 0.2], undefined, trim);
        T.quad(b.at(s1, d0, H), b.at(s1, d1, H), b.at(s1, d1, H + 2.5), b.at(s1, d0, H + 2.5), S, undefined, dark);
        for (const d of [d0, d1]) { const f = b.at(s0, d > 0 ? 1 : -1, 0); T.quad(b.at(s0, d, H), b.at(s1, d, H), b.at(s1, d, H + 2.5), b.at(s0, d, H + 0.05), [f[0] - o[0], 0, f[2] - o[2]], undefined, wall); }
      }
      return H + 2.5;
    }
    case 'cinta': {
      // Silverstone: una cinta de aluminio plegada que vuela sobre la fachada, ondula a lo largo y en la punta de Club se alza en aleta y cae a tierra, ya de pizarra.
      slab(half + 1.4); const slate = rgb('#3b4046'), alu = rgb('#dfe2e4'), below = rgb('#9aa0a4'), L = total, K: [number, number, number, number, number][] = [[-15, 0, -half - 8, half + 1.5, 0], [-7, H + 3, -half - 12, half + 3.5, 1.2], [5, 31, -half - 15, half + 8.5, 3.4], [24, H + 2.6, -half - 17, half + 5.2, -1.2], [L * 0.24, H + 4.4, -half - 14, half + 7.4, 1.5], [L * 0.40, H + 1.7, -half - 17, half + 4.2, -0.8], [L * 0.57, H + 3.6, -half - 14, half + 7.6, 1.4], [L * 0.74, H + 1.4, -half - 17, half + 4.4, -0.7], [L * 0.90, H + 3.8, -half - 14, half + 7.0, 1.2], [L + 3, H + 1.0, -half - 12, half + 3.8, -0.5], [L + 14, 0, -half - 8, half + 1.5, 0]];
      const o0 = b.at(0, 0, 0), f0v = b.at(0, 1, 0), tri = (a: V, c: V, d: V, col: V, up: boolean) => { const n = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]).cross(new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize(); if ((n.y > 0) !== up) n.negate(); T.quad(a, c, d, d, up ? [n.x, n.y, n.z] : [(f0v[0] - o0[0]) * 0.7 + n.x * 0.5, 0.35, (f0v[2] - o0[2]) * 0.7 + n.z * 0.5], undefined, col); };
      for (let i = 0; i + 1 < K.length; i++) {
        const [s0, y0, b0, f0, t0] = K[i], [s1, y1, b1, f1, t1] = K[i + 1], end = i < 2 || i === K.length - 2, col = end ? slate : alu, P = (s: number, d: number, y: number) => b.at(s, d, Math.max(0, y)), A = P(s0, b0, y0 - t0), B = P(s1, b1, y1 - t1), C = P(s1, f1, y1 + t1), D = P(s0, f0, y0 + t0), M0 = P(s0, (b0 + f0) / 2 + (i % 2 ? 4 : -4), y0 + (end ? 0 : 3.0)), M1 = P(s1, (b1 + f1) / 2 + (i % 2 ? -4 : 4), y1 + (end ? 0 : 3.0)), low = (v: V): V => [v[0], Math.max(0, v[1] - 1.0), v[2]];
        for (const [p, q, r, k] of [[A, B, M1, 0.80], [A, M1, M0, 0.92], [M0, M1, C, 1.06], [M0, C, D, 0.94]] as [V, V, V, number][]) { tri(p, q, r, col.map(v => v * k) as V, true); tri(low(p), low(q), low(r), end ? col.map(v => v * 0.7) as V : below, false); }
        // El canto de delante, claro, con su filo rojo junto a la aleta.
        const o = b.at(0, 0, 0), f = b.at(0, 1, 0), F = [f[0] - o[0], 0, f[2] - o[2]]; for (const [p, q, e] of [[D, C, 1], [A, B, -1]] as [V, V, number][]) T.quad(low(p), low(q), q, p, F.map(v => v * e), undefined, end ? slate : rgb('#f3f4f4'));
        if (i === 1 || i === 2) T.quad(P(s0, f0 + 0.05, y0 + t0 - 0.28), P(s1, f1 + 0.05, y1 + t1 - 0.28), P(s1, f1 + 0.05, y1 + t1), P(s0, f0 + 0.05, y0 + t0), F, undefined, rgb('#c8142e'));
      }
      // Detrás, las tres plantas de cristal del paddock bajo la misma cubierta.
      for (let k = 0; k < bays; k++) for (let e = 0; e < 3; e++) { const y = e * H / 3; box(T, b, k * w, (k + 1) * w, -half - 13, -half + 0.2, y + H / 3 - 0.45, y + H / 3, wall); box(T, b, k * w + 0.12, (k + 1) * w - 0.12, -half - 12 + e * 1.4, -half - 11.8 + e * 1.4, y, y + H / 3 - 0.45, rgb('#46565f')); }
      return H + 4.5;
    }
    case 'celosia': {
      // Celosía: lamas inclinadas delante del cristal, de la terraza a la cubierta.
      slab(half + 2.4); const n = bays * 4, l = total / n;
      for (let i = 0; i < n; i++) { const s = i * l, k = i % 2 ? 1 : -1; for (const o of [-1, 1]) { const x = s + l / 2, dx = k * o * l / 2; const A = b.at(x - dx, half + 2.1, 6.9), B = b.at(x + dx, half + 2.1, H - 0.5), f = b.at(x, 1, 0), c = b.at(x, 0, 0); const u = b.at(x - dx + 0.16, half + 2.1, 6.9), v = b.at(x + dx + 0.16, half + 2.1, H - 0.5); T.quad(A, u, v, B, [f[0] - c[0], 0, f[2] - c[2]], undefined, trim); } }
      return H;
    }
    case 'pantalla': {
      // Todo el frente es una pantalla encendida, con sus dos colores.
      slab(half + 2.2, half + 0.6, H, dark); const n = bays * 2, l = total / n, c = look.sign.bands.map(rgb);
      for (let i = 0; i < n; i++) { const o = b.at(i * l, 0, 0), f = b.at(i * l, 1, 0), F = [f[0] - o[0], 0, f[2] - o[2]], q = (y0: number, y1: number, col: V) => led.quad(b.at(i * l + 0.04, half + 2.26, y0), b.at((i + 1) * l - 0.04, half + 2.26, y0), b.at((i + 1) * l - 0.04, half + 2.26, y1), b.at(i * l + 0.04, half + 2.26, y1), F, undefined, col); q(H - 2.6, H - 1.5, i % 6 < 3 ? c[0].map(v => v * 0.5) : [0.35, 0.33, 0.3]); q(H - 1.42, H + 0.1, i % 4 < 2 ? c[0].map(v => v * 0.8) : [0.05, 0.05, 0.07]); }
      return H + 0.1;
    }
    case 'dos-aguas': {
      slab(half + 0.8); const e = half + 2.2, r = H + 2.9;
      shell(T, b, bays, () => [[-e, H + 0.1], [0, r], [e, H + 0.1]], 0.22, trim, under);
      for (const s of [-0.6, total + 0.6]) { const o = b.at(0, 0, 0), f = b.at(1, 0, 0), k = s < 0 ? -1 : 1; T.quad(b.at(s, -e + 0.3, H), b.at(s, e - 0.3, H), b.at(s, 0, r - 0.2), b.at(s, 0, r - 0.2), [(f[0] - o[0]) * k, 0, (f[2] - o[2]) * k], undefined, wall); }
      return r;
    }
  }
}
/** Toldos sobre la terraza (Yas Marina): uno por garaje, del color del ribete. */
export function awnings(look: PitLook, b: PitShape, T: Tira): void {
  if (look.front !== 'toldos') return;
  const w = b.total / b.bays, c = rgb(look.trim), y = Math.min(b.height - 0.7, 8.6);
  for (let k = 0; k < b.bays; k++) { const s = k * w; T.quad(b.at(s + 0.3, b.half - 1.5, y), b.at(s + w - 0.3, b.half - 1.5, y), b.at(s + w - 0.3, b.half + 1.0, y - 0.8), b.at(s + 0.3, b.half + 1.0, y - 0.8), [0, 1, 0.2], undefined, k % 2 ? c : rgb(look.wall)); }
}

/** Torre de control sobre el extremo del edificio: dentro de su planta, así no ocupa nada más. Devuelve su caja, o null si no lleva. */
export function tower(look: PitLook, b: PitShape, T: Tira, glow: Tira): { s0: number; s1: number; d0: number; d1: number; top: number } | null {
  if (!look.tower || b.total < 60) return null;
  const s1 = b.total - 2, s0 = s1 - 9, d = Math.min(b.half - 0.4, 4.4), wall = rgb(look.wall), trim = rgb(look.trim), glass = rgb('#26343d'), H = b.height, up = look.tower === 'mirador' ? 13 : look.tower === 'hormigon' ? 11 : 9.5, m = (s0 + s1) / 2;
  if (look.tower === 'cristal') { box(T, b, s0, s1, -d, d, H, H + up, glass); for (let y = 0; y <= up; y += up / 3) box(T, b, s0 - 0.15, s1 + 0.15, -d - 0.15, d + 0.15, H + y - 0.12, H + y + 0.12, wall); for (const [s, q] of [[s0, -d], [s0, d], [s1, -d], [s1, d]]) box(T, b, s - 0.18, s + 0.18, q - 0.18, q + 0.18, H, H + up, trim); }
  else if (look.tower === 'hormigon') { box(T, b, s0 + 1.4, s1 - 1.4, -d + 1, d - 1, H, H + up - 3.4, wall); box(T, b, s0, s1, -d, d, H + up - 3.4, H + up - 2.9, wall); box(T, b, s0 + 0.25, s1 - 0.25, -d + 0.25, d - 0.25, H + up - 2.9, H + up - 0.6, glass); box(T, b, s0 - 0.3, s1 + 0.3, -d - 0.3, d + 0.3, H + up - 0.6, H + up, trim); }
  else { box(T, b, m - 1.3, m + 1.3, -1.3, 1.3, H, H + up - 3.6, trim); box(T, b, s0 + 0.6, s1 - 0.6, -d + 0.4, d - 0.4, H + up - 3.6, H + up - 3.2, wall); box(T, b, s0 + 0.9, s1 - 0.9, -d + 0.7, d - 0.7, H + up - 3.2, H + up - 0.7, glass); box(T, b, s0, s1, -d - 0.2, d + 0.2, H + up - 0.7, H + up - 0.35, wall); box(T, b, m - 0.08, m + 0.08, -0.08, 0.08, H + up - 0.35, H + up + 3, trim); }
  glow.quad(b.at(s0, d + 0.2, H + up - 0.62), b.at(s1, d + 0.2, H + up - 0.62), b.at(s1, d + 0.2, H + up - 0.52), b.at(s0, d + 0.2, H + up - 0.52), [0, 1, 0]);
  return { s0, s1, d0: -d, d1: d, top: H + up };
}
/** Rótulo de los extremos: el nombre del circuito y a qué se va por ese lado. */
export const signTexture = (look: PitLook, exit: boolean): THREE.Texture => lienzo(1024, 512, g => {
  const { text, bands, ink } = look.sign;
  g.fillStyle = bands[0]; g.fillRect(0, 0, 1024, 256); g.fillStyle = bands[1]; g.fillRect(0, 256, 1024, 256);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'italic 800 190px "Barlow Condensed", Arial Narrow, Arial, sans-serif'; g.fillStyle = ink[0]; g.fillText(text, 512, 134, 940);
  g.font = 'italic 800 150px "Barlow Condensed", Arial Narrow, Arial, sans-serif'; g.fillStyle = ink[1]; g.fillText(exit ? 'PIT LANE' : 'PADDOCK', 512, 390, 940);
});
