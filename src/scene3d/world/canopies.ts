/** [MC] La gran visera de una tribuna: un techo seguido sobre sus tramos, que sigue la cuesta, con cerchas voladas por debajo o por encima. */
import * as THREE from 'three';
import type { Stand } from '../ambience';
import { rgb } from './bigParts';
import { clearance, type Site } from './sites';
import { Tira, type Workshop } from './workshop';

type V = [number, number, number]; type Bar = [number[], number[], number];
export interface CanopyLook {
  /** Alturas del borde de delante y del de atrás sobre el suelo, y lo que vuela por cada lado de las filas. */
  front: number; back: number; ahead: number; behind: number;
  sheet: string; under: string; steel: string; fascia: string; stripes?: string[];
  /** Cercha a la vista por encima del techo, del que cuelga. */ above?: boolean; bay: number;
  /** Palcos detrás de la última fila: tono de la trasera (dos, a tramos). */ boxes?: [string, string]; glass?: string;
}

/** El marco de una fila de tramos: `a` a lo largo, `v` hacia atrás e `y` sobre el suelo; `F` mira a la pista, `K` atrás y `S` a lo largo. */
export interface Row { A0: number; A1: number; W: number; H: number; F: V; K: V; S: V; p(a: number, v: number, y: number): V }
export function rowOf(s: Site, st: readonly Stand[]): Row {
  const h = st[0].heading, d = [Math.cos(h), Math.sin(h)], c = [st.reduce((a, i) => a + i.x, 0) / st.length, st.reduce((a, i) => a + i.y, 0) / st.length], at = st.map(i => (i.x - c[0]) * d[0] + (i.y - c[1]) * d[1]), l = st[0].length / 2, near = clearance(s), back = near(c[0] - d[1] * 20, c[1] + d[0] * 20) > near(c[0] + d[1] * 20, c[1] - d[0] * 20) ? 1 : -1, n = [-d[1] * back, d[0] * back], z = Math.min(...st.map(i => i.z ?? s.ground(i.x, i.y)));
  return { A0: Math.min(...at) - l, A1: Math.max(...at) + l, W: st[0].width, H: st[0].height, F: [-n[0], 0, -n[1]], K: [n[0], 0, n[1]], S: [d[0], 0, d[1]], p: (a, v, y) => [c[0] + d[0] * a + n[0] * v, z + y, c[1] + d[1] * a + n[1] * v] };
}

/** Pone la visera sobre `st` (tramos en fila). Usa los materiales `acero` (chapa a dos caras), `cristal` y `luz` del taller. */
export function canopy(w: Workshop, s: Site, name: string, st: readonly Stand[], o: CanopyLook): void {
  if (!st.length) return;
  const h = st[0].heading, d = [Math.cos(h), Math.sin(h)], c = [st.reduce((a, i) => a + i.x, 0) / st.length, st.reduce((a, i) => a + i.y, 0) / st.length], pos = st.map(i => ({ a: (i.x - c[0]) * d[0] + (i.y - c[1]) * d[1], z: i.z ?? s.ground(i.x, i.y), l: i.length })).sort((a, b) => a.a - b.a);
  const near = clearance(s), W = st[0].width, back = near(c[0] - d[1] * 20, c[1] + d[0] * 20) > near(c[0] + d[1] * 20, c[1] - d[0] * 20) ? 1 : -1, n = [-d[1] * back, d[0] * back], last = pos[pos.length - 1], A0 = pos[0].a - pos[0].l / 2 - 1.5, A1 = last.a + last.l / 2 + 1.5;
  const z = (a: number) => { if (pos.length < 2) return pos[0].z; let i = 0; while (i + 2 < pos.length && pos[i + 1].a < a) i++; const p = pos[i], q = pos[i + 1]; return p.z + (q.z - p.z) * (a - p.a) / (q.a - p.a); };
  const p = (a: number, v: number, y: number): V => [c[0] + d[0] * a + n[0] * v, z(a) + y, c[1] + d[1] * a + n[1] * v], T = new Tira(), G = new Tira(), L = new Tira(), B: Bar[] = [], F: V = [-n[0], 0, -n[1]], K: V = [n[0], 0, n[1]], V0 = -W / 2 - o.ahead, V1 = W / 2 + o.behind, Y0 = o.front, Y1 = o.back, bays = Math.max(2, Math.round((A1 - A0) / o.bay)), top = (v: number) => Y0 + (Y1 - Y0) * (v - V0) / (V1 - V0), VP = W / 2 + 0.6;
  const steel = rgb(o.sheet), under = rgb(o.under), dark = rgb(o.fascia), glass = rgb(o.glass ?? '#5f7480');
  for (let i = 0; i < bays; i++) {
    const a = A0 + (A1 - A0) * i / bays, b = A0 + (A1 - A0) * (i + 1) / bays;
    for (let k = 0; k < 10; k++) { const u = a + (b - a) * k / 10, e = a + (b - a) * (k + 0.5) / 10, q = a + (b - a) * (k + 1) / 10; T.quad(p(u, V0, Y0), p(e, V0, Y0 + 0.12), p(e, V1, Y1 + 0.12), p(u, V1, Y1), [-d[0] * 0.35, 0.93, -d[1] * 0.35], undefined, steel); T.quad(p(e, V0, Y0 + 0.12), p(q, V0, Y0), p(q, V1, Y1), p(e, V1, Y1 + 0.12), [d[0] * 0.35, 0.93, d[1] * 0.35], undefined, steel); }
    T.quad(p(a, V0, Y0 - 0.12), p(b, V0, Y0 - 0.12), p(b, V1, Y1 - 0.12), p(a, V1, Y1 - 0.12), [F[0] * 0.8, 0.35, F[2] * 0.8], undefined, under); // Luz de horizonte por debajo: con la del suelo, la lona salía verde.
    T.quad(p(a, V0, Y0 - 1.1), p(b, V0, Y0 - 1.1), p(b, V0, Y0 + 0.14), p(a, V0, Y0 + 0.14), F, undefined, dark); (o.stripes ?? []).forEach((col, k) => T.quad(p(a, V0 - 0.03, Y0 - 1.02 + k * 0.14), p(b, V0 - 0.03, Y0 - 1.02 + k * 0.14), p(b, V0 - 0.03, Y0 - 0.88 + k * 0.14), p(a, V0 - 0.03, Y0 - 0.88 + k * 0.14), F, undefined, rgb(col)));
    L.quad(p(a + 0.6, VP - 5, top(VP - 5) - 0.5), p(b - 0.6, VP - 5, top(VP - 5) - 0.5), p(b - 0.6, VP - 4.8, top(VP - 5) - 0.5), p(a + 0.6, VP - 4.8, top(VP - 5) - 0.5), [0, -1, 0]);
    if (o.boxes) {
      const v0 = W / 2 + 0.7, v1 = W / 2 + 5.2; for (const y of [11.9, 15.4]) { T.quad(p(a, v0 - 0.5, y), p(b, v0 - 0.5, y), p(b, v1, y), p(a, v1, y), [0, 1, 0], undefined, under); T.quad(p(a, v0 - 0.5, y - 0.4), p(b, v0 - 0.5, y - 0.4), p(b, v1, y - 0.4), p(a, v1, y - 0.4), [0, -1, 0], undefined, under); T.quad(p(a, v0 - 0.5, y - 0.4), p(b, v0 - 0.5, y - 0.4), p(b, v0 - 0.5, y), p(a, v0 - 0.5, y), F, undefined, steel); }
      for (let k = 0; k < 3; k++) { const e = a + (b - a) * k / 3, q = a + (b - a) * (k + 1) / 3; G.quad(p(e + 0.06, v0, 11.9), p(q - 0.06, v0, 11.9), p(q - 0.06, v0, 15), p(e + 0.06, v0, 15), F, undefined, glass); L.quad(p(e + 0.4, v0 + 1.6, 14.9), p(q - 0.4, v0 + 1.6, 14.9), p(q - 0.4, v0 + 1.9, 14.9), p(e + 0.4, v0 + 1.9, 14.9), [0, -1, 0]); }
      T.quad(p(a, v1, 0), p(b, v1, 0), p(b, v1, 15.4), p(a, v1, 15.4), K, undefined, rgb(o.boxes[i % 2]));
    }
    B.push([p(a, V0 + 0.3, Y0 - 1.15), p(b, V0 + 0.3, Y0 - 1.15), 0.09]);
    if (o.above) for (const v of [V0 + 2, (V0 + VP) / 2, VP]) B.push([p(a, v, top(v) + 1.9), p(b, v, top(v) + 1.9), 0.08]);
  }
  if (o.boxes) for (const [a, e] of [[A0, -1], [A1, 1]]) { const v0 = W / 2 + 0.7, v1 = W / 2 + 5.2; T.quad(p(a, v0, 0), p(a, v1, 0), p(a, v1, 15.4), p(a, v0, 15.4), [d[0] * e, 0, d[1] * e], undefined, rgb(o.boxes[0])); }
  for (let i = 0; i <= bays; i++) {
    const a = A0 + (A1 - A0) * i / bays, N = 8, vs = Array.from({ length: N }, (_, k) => V0 + 0.3 + (VP - 0.3 - V0) * k / (N - 1));
    if (o.above) {
      // Cercha de canto constante sobre el techo, con sus montantes y diagonales.
      const up = (v: number) => top(v) + 1.9; B.push([p(a, V0, top(V0) + 0.1), p(a, V0 + 2, up(V0 + 2)), 0.09], [p(a, V0 + 2, up(V0 + 2)), p(a, VP, up(VP)), 0.12], [p(a, V0, top(V0) + 0.14), p(a, V1, top(V1) + 0.14), 0.12], [p(a, VP, up(VP)), p(a, V1, top(V1) + 0.1), 0.1]); vs.forEach((v, k) => { if (k) B.push([p(a, vs[k - 1], top(vs[k - 1]) + 0.1), p(a, v, k === 0 ? top(v) : up(v)), 0.06], [p(a, v, top(v) + 0.1), p(a, v, up(v)), 0.06]); });
    } else {
      const deep = (v: number) => 0.45 + 2.0 * (v - V0) / (VP - V0); B.push([p(a, V0, top(V0) - 0.2), p(a, V1, top(V1) - 0.2), 0.14], [p(a, V0, top(V0) - 0.2 - deep(V0)), p(a, VP, top(W / 2) - 0.2 - deep(VP)), 0.12]); vs.forEach((v, k) => { B.push([p(a, v, top(v) - 0.2), p(a, v, top(v) - 0.2 - deep(v)), 0.07]); if (k) B.push([p(a, vs[k - 1], top(vs[k - 1]) - 0.2), p(a, v, top(v) - 0.2 - deep(v)), 0.07]); });
    }
    B.push([p(a, VP, -0.5), p(a, VP, top(W / 2)), 0.24], [p(a, V1, -1), p(a, V1, top(V1)), 0.18], [p(a, VP, 4), p(a, V1, 9), 0.08], [p(a, V1, 4), p(a, VP, 9), 0.08]);
  }
  w.add(new THREE.Mesh(T.geo(), w.mats.acero), `${name}-techo`); if (G.v.length) w.add(new THREE.Mesh(G.geo(), w.mats.cristal), `${name}-palcos`); w.add(new THREE.Mesh(L.geo(), w.mats.luz), `${name}-luz`, false); w.bars(B, o.steel, `${name}-acero`, 0.45);
  for (const q of pos) { const m = p(q.a, (o.behind - o.ahead) / 2, 0); w.sol.box('grada', m[0], m[2], h, q.l, W + o.ahead + o.behind, q.z, q.z + Math.max(Y0, Y1) + (o.above ? 2.2 : 0.4)); }
}
