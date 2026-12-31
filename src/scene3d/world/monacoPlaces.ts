// [MC] los lugares que lo hacen Mónaco. Puerto lleno, tribunas, Piscina, chicane, Yacht Club, Casino y su plaza.
import { cajones, paseo, type Girados } from './pitSide';
import * as THREE from 'three';
import type { QualityLevel } from '../../settings/quality';
import type { Solids } from './solids';
import { Tira, lienzo } from './pieces';
import { barniz, propia, luzMat, rgb, yate } from './bigParts';
import { crowdSeats } from '../ambience';
import { dentroP, pistaCerca, type P, type Q } from './monaco';
type V3 = number[];
const azar = (n: number) => {
  let a = (n * 2654435761) | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
/** Piezas de obra en un marco propio: `u` a lo largo de la fachada, `v` hacia fuera, `y` hacia arriba. */
export class Obra {
  t: Record<string, Tira> = {};
  o = [0, 0, 0];
  c = 1;
  s = 0;
  en(x: number, y: number, z: number, frente: number) {
    this.o = [x, z, y];
    this.c = Math.cos(frente);
    this.s = Math.sin(frente);
    return this;
  } // `frente`: rumbo hacia el que mira
  p(u: number, v: number, y: number): V3 {
    return [this.o[0] + v * this.c - u * this.s, this.o[1] + y, this.o[2] + v * this.s + u * this.c];
  }
  n(u: number, v: number, y = 0): V3 {
    const l = Math.hypot(u, v, y) || 1;
    return [(v * this.c - u * this.s) / l, y / l, (v * this.s + u * this.c) / l];
  }
  /** Apunta lo que ocupa una caja puesta en este marco. */
  solido(sol: Solids, tipo: string, u0: number, u1: number, v0: number, v1: number, y0: number, y1: number) {
    sol.add(tipo, [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => {
      const q = this.p(u, v, 0);
      return { x: q[0], y: q[2] };
    }), this.o[1] + y0, this.o[1] + y1);
  }
  m(k: string) {
    return (this.t[k] ??= new Tira());
  }
  caja(k: string, u0: number, u1: number, v0: number, v1: number, y0: number, y1: number, col: V3, bajo = false) {
    const T = this.m(k);
    const p = (u: number, v: number, y: number) => this.p(u, v, y);
    T.quad(p(u0, v1, y0), p(u1, v1, y0), p(u1, v1, y1), p(u0, v1, y1), this.n(0, 1), [u0, y0, u1, y0, u1, y1, u0, y1], col);
    T.quad(p(u0, v0, y0), p(u1, v0, y0), p(u1, v0, y1), p(u0, v0, y1), this.n(0, -1), [u0, y0, u1, y0, u1, y1, u0, y1], col);
    T.quad(p(u0, v0, y0), p(u0, v1, y0), p(u0, v1, y1), p(u0, v0, y1), this.n(-1, 0), [v0, y0, v1, y0, v1, y1, v0, y1], col);
    T.quad(p(u1, v0, y0), p(u1, v1, y0), p(u1, v1, y1), p(u1, v0, y1), this.n(1, 0), [v0, y0, v1, y0, v1, y1, v0, y1], col);
    T.quad(p(u0, v0, y1), p(u1, v0, y1), p(u1, v1, y1), p(u0, v1, y1), [0, 1, 0], [u0, v0, u1, v0, u1, v1, u0, v1], col);
    if (bajo)
      T.quad(p(u0, v0, y0), p(u1, v0, y0), p(u1, v1, y0), p(u0, v1, y0), [0, -1, 0], [u0, v0, u1, v0, u1, v1, u0, v1], col);
    return this;
  }
  /** Sólido de revolución: perfil [radio, altura]. `lados` 4 da un pabellón cuadrado, 8 un belvedere. */
  torno(k: string, u: number, v: number, y: number, perfil: [
    number,
    number
  ][], col: V3 | V3[], lados = 20, giro = 0, eu = 1, ev = 1) {
    const T = this.m(k);
    for (let j = 0; j + 1 < perfil.length; j++) {
      const [r0, y0] = perfil[j];
      const [r1, y1] = perfil[j + 1];
      const cc = (Array.isArray(col[0]) ? (col as V3[])[Math.min(j, col.length - 1)] : col) as V3;
      for (let i = 0; i < lados; i++) {
        const a = giro + i / lados * 6.28319;
        const b = giro + (i + 1) / lados * 6.28319;
        const q = (an: number, r: number, h: number) => this.p(u + Math.cos(an) * r * eu, v + Math.sin(an) * r * ev, y + h);
        const m = (a + b) / 2;
        const dy = r0 - r1;
        const dr = y1 - y0;
        T.quad(q(a, r0, y0), q(b, r0, y0), q(b, r1, y1), q(a, r1, y1), this.n(Math.cos(m) * dr, Math.sin(m) * dr, dy || (dr === 0 ? 1 : 0)), [i / lados, y0, (i + 1) / lados, y0, (i + 1) / lados, y1, i / lados, y1], cc);
      }
    }
    return this;
  }
  /** Un paño de muro con su hueco en arco: jamba, vidrio hundido y despiece de la carpintería. */
  arco(k: string, u0: number, u1: number, y0: number, y1: number, v: number, w: number, base: number, imposta: number, col: V3, fondo = 0.55, puerta = false, abierto = false) {
    const T = this.m(k);
    const G = this.m('vidrio');
    const H = this.m('metal');
    const um = (u0 + u1) / 2;
    const r = w / 2;
    const N = 12;
    const c: [
      number,
      number
    ][] = [[um + r, base]];
    for (let i = 0; i <= N; i++) {
      const a = i / N * Math.PI;
      c.push([um + Math.cos(a) * r, imposta + Math.sin(a) * r]);
    }
    c.push([um - r, base]);
    const f = this.n(0, 1);
    const tri = (a: [
      number,
      number
    ], b: [
      number,
      number
    ], d: [
      number,
      number
    ]) => T.quad(this.p(a[0], v, a[1]), this.p(b[0], v, b[1]), this.p(d[0], v, d[1]), this.p(d[0], v, d[1]), f, [a[0], a[1], b[0], b[1], d[0], d[1], d[0], d[1]], col);
    const cuad = (a0: number, a1: number, b0: number, b1: number) => {
      if (a1 - a0 > 0.01 && b1 - b0 > 0.01) {
        tri([a0, b0], [a1, b0], [a1, b1]);
        tri([a0, b0], [a1, b1], [a0, b1]);
      }
    };
    cuad(u0, um - r, y0, y1);
    cuad(um + r, u1, y0, y1);
    cuad(um - r, um + r, y0, base);
    for (let i = 1; i < c.length - 2; i++) {
      const [a, b] = [c[i], c[i + 1]];
      tri(a, b, [b[0], y1]);
      tri(a, [b[0], y1], [a[0], y1]);
    }
    for (let i = 0; i + 1 < c.length; i++) {
      const [a, b] = [c[i], c[i + 1]];
      T.quad(this.p(a[0], v, a[1]), this.p(b[0], v, b[1]), this.p(b[0], v - fondo, b[1]), this.p(a[0], v - fondo, a[1]), this.n(um - (a[0] + b[0]) / 2, 0, imposta - (a[1] + b[1]) / 2), undefined, col.map(x => x * 0.9));
    }
    if (!abierto) {
      for (let i = 1; i < c.length - 2; i++)
        G.quad(this.p(um, v - fondo, imposta), this.p(c[i][0], v - fondo, c[i][1]), this.p(c[i + 1][0], v - fondo, c[i + 1][1]), this.p(c[i + 1][0], v - fondo, c[i + 1][1]), f, undefined, rgb('#1b2226'));
      G.quad(this.p(um - r, v - fondo, base), this.p(um + r, v - fondo, base), this.p(um + r, v - fondo, imposta), this.p(um - r, v - fondo, imposta), f, undefined, rgb('#1b2226'));
      const ma = puerta ? rgb('#5d4426') : rgb('#e8e2d2');
      const e = 0.05;
      const br = (a0: number, a1: number, b0: number, b1: number) => H.quad(this.p(a0, v - fondo + 0.05, b0), this.p(a1, v - fondo + 0.05, b0), this.p(a1, v - fondo + 0.05, b1), this.p(a0, v - fondo + 0.05, b1), f, undefined, ma);
      for (const x of [-r + e, -r / 3, r / 3, r - e])
        br(um + x - e, um + x + e, base, imposta);
      br(um - e, um + e, imposta, imposta + r);
      for (let y = base + 1.3; y < imposta; y += 1.3)
        br(um - r, um + r, y - e, y + e);
      br(um - r, um + r, imposta - e * 1.6, imposta + e * 1.6);
      if (puerta)
        br(um - r, um + r, base, base + 0.9);
    }
    // Rosca del arco y clave.
    for (let i = 1; i < c.length - 2; i++) {
      const g = (q: [
        number,
        number
      ], k2: number): [
        number,
        number
      ] => [um + (q[0] - um) * k2, imposta + (q[1] - imposta) * k2];
      const k2 = 1 + 0.34 / r;
      const a = c[i];
      const b = c[i + 1];
      const A = g(a, k2);
      const B = g(b, k2);
      const cl = col.map(x => Math.min(1, x * 1.12 + 0.03));
      T.quad(this.p(a[0], v + 0.09, a[1]), this.p(b[0], v + 0.09, b[1]), this.p(B[0], v + 0.09, B[1]), this.p(A[0], v + 0.09, A[1]), f, undefined, cl);
      T.quad(this.p(A[0], v, A[1]), this.p(B[0], v, B[1]), this.p(B[0], v + 0.09, B[1]), this.p(A[0], v + 0.09, A[1]), this.n((A[0] + B[0]) / 2 - um, 0, (A[1] + B[1]) / 2 - imposta), undefined, cl);
    }
    this.caja(k, um - 0.22, um + 0.22, v, v + 0.24, imposta + r - 0.05, imposta + r + 0.62, col.map(x => Math.min(1, x * 1.12 + 0.03)));
    return this;
  }
  /** Balaustrada: base, pasamanos y balaustres torneados. */
  baranda(k: string, u0: number, u1: number, v: number, y: number, col: V3, paso = 0.42) {
    this.caja(k, u0, u1, v - 0.14, v + 0.14, y, y + 0.14, col);
    this.caja(k, u0, u1, v - 0.16, v + 0.16, y + 0.86, y + 1.02, col);
    const n = Math.round((u1 - u0) / paso);
    for (let i = 0; i < n; i++)
      this.torno(k, u0 + (i + 0.5) * (u1 - u0) / n, v, y + 0.14, [[0.05, 0], [0.105, 0.2], [0.05, 0.48], [0.085, 0.72]], col, 6);
    return this;
  }
  rotulo(txt: string, u: number, v: number, y: number, w: number, h: number, color: string, fondo: string | null, G: THREE.Group, luces: THREE.MeshBasicMaterial[], fuente = 'Georgia, serif') {
    const t = lienzo(1024, Math.round(1024 * h / w), g => {
      const H = g.canvas.height;
      if (fondo) {
        g.fillStyle = fondo;
        g.fillRect(0, 0, 1024, H);
      }
      g.fillStyle = color;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      let f = H * 0.82;
      g.font = `600 ${f}px ${fuente}`;
      const m = g.measureText(txt).width;
      if (m > 960)
        f *= 960 / m;
      g.font = `600 ${f}px ${fuente}`;
      g.fillText(txt, 512, H * 0.53);
    });
    const T = new Tira();
    T.quad(this.p(u + w / 2, v, y), this.p(u - w / 2, v, y), this.p(u - w / 2, v, y + h), this.p(u + w / 2, v, y + h), this.n(0, 1), [0, 0, 1, 0, 1, 1, 0, 1]);
    const m = new THREE.MeshBasicMaterial({ map: t, transparent: !fondo, side: THREE.DoubleSide, color: new THREE.Color(0.9, 0.9, 0.9) });
    void luces;
    const me = new THREE.Mesh(T.geo(), m);
    me.name = 'mundo-rotulo';
    G.add(me);
    return this;
  }
  mallas(mats: Record<string, THREE.Material>, G: THREE.Group, n: string) {
    for (const [k, t] of Object.entries(this.t)) {
      if (!t.v.length)
        continue;
      const m = new THREE.Mesh(t.geo(), mats[k]);
      m.name = `mundo-${n}:${k}`;
      m.castShadow = k !== 'vidrio' && k !== 'claro' && k !== 'agua';
      m.receiveShadow = true;
      G.add(m);
    }
  }
}
// ── El puerto en fin de semana de carrera ──
export interface Barco {
  x: number;
  y: number;
  a: number;
  L: number;
  B: number;
  H: number;
  g: boolean;
  k: number;
}
const TALLAS: Record<string, [
  number,
  number,
  number,
  boolean
]> = { s: [15, 4.6, 4.6, false], m: [27, 6.8, 7.6, false], l: [44, 9, 11.5, true], x: [68, 12.4, 17, true] };
/** Los amarres: muelles de verdad (OpenStreetMap), con los barcos de popa a tierra, más los pantalanes flotantes de esos días y los fondeados fuera. */
export function flota(mar: P[], tierra: (x: number, y: number) => boolean, eje: Q[]) {
  const r = azar(5);
  const out: Barco[] = [];
  const cerca = pistaCerca(eje);
  const esq = (b: Barco, m = 0): P[] => {
    const c = Math.cos(b.a);
    const s = Math.sin(b.a);
    const l = b.L / 2 + m;
    const w = b.B / 2 + m;
    return ([[-l, -w], [l, -w], [l, w], [-l, w]] as P[]).map(([u, v]) => [b.x + u * c - v * s, b.y + u * s + v * c]);
  };
  const cruza = (A: P[], B: P[]) => {
    for (const [p, q] of [[A, B], [B, A]])
      for (let i = 0; i < 4; i++) {
        const a = p[i];
        const b = p[(i + 1) % 4];
        const n = [b[1] - a[1], a[0] - b[0]];
        const f = (l: P[]) => l.map(z => z[0] * n[0] + z[1] * n[1]);
        const u = f(p);
        const v = f(q);
        if (Math.max(...u) < Math.min(...v) || Math.max(...v) < Math.min(...u))
          return false;
      }
    return true;
  };
  const pon = (b: Barco) => {
    const e = esq(b, 0.4);
    const M: P[] = [...e, ...e.map((q, i) => [(q[0] + e[(i + 1) % 4][0]) / 2, (q[1] + e[(i + 1) % 4][1]) / 2] as P), [b.x, b.y]];
    if (!M.every(q => dentroP(mar, q[0], q[1]) && !tierra(q[0], q[1]) && cerca(q[0], q[1]).d > 9))
      return false;
    if (out.some(o => Math.hypot(o.x - b.x, o.y - b.y) < (o.L + b.L) / 2 + 4 && cruza(e, esq(o, 0.4))))
      return false;
    out.push(b);
    return true;
  };
  const fila = (x0: number, y0: number, x1: number, y1: number, lado: number, tallas: string, lleno = 0.96, sep = 1.5) => {
    const l = Math.hypot(x1 - x0, y1 - y0);
    const ux = (x1 - x0) / l;
    const uy = (y1 - y0) / l;
    const nx = -uy * lado;
    const ny = ux * lado;
    let s = 1;
    while (s < l) {
      const q = tallas[Math.floor(r() * tallas.length)];
      const [L, B, H, g] = TALLAS[q];
      const k = 0.92 + 0.16 * r();
      if (s + B > l)
        break;
      if (r() < lleno)
        for (const f of [2.2, 4, 6.5, 10])
          if (pon({ x: x0 + ux * (s + B / 2) + nx * (L * k / 2 + f), y: y0 + uy * (s + B / 2) + ny * (L * k / 2 + f), a: Math.atan2(ny, nx) + (r() - 0.5) * 0.03, L: L * k, B, H, g, k: r() }))
            break;
      s += B + sep + r() * 0.8;
    }
  };
  fila(289, 693, 502, 662, 1, 'llmlxl');
  fila(566, 653, 650, 642, 1, 'lml');
  fila(257, 760, 286, 694, 1, 'mml');
  fila(258, 822, 256.5, 762, 1, 'lml');
  fila(300, 908, 288, 846, 1, 'sss');
  fila(309, 850, 321, 906, -1, 'ss');
  fila(306, 850, 318, 906, 1, 'ss');
  fila(353, 838, 368, 895, 1, 'ssm');
  fila(362, 836, 391, 984, -1, 'mlml');
  fila(323, 933, 338, 990, 1, 'ss');
  fila(326, 932, 341, 990, -1, 'ss');
  fila(371, 925, 384, 984, 1, 'ss');
  fila(388, 1137, 467, 1114, -1, 'mlm');
  fila(478, 1111, 727, 1039, -1, 'xlxxl');
  fila(448, 1050, 467, 1110, 1, 'sm');
  fila(455, 1048, 474, 1108, -1, 'sms');
  fila(674, 762, 652, 645, -1, 'lml');
  fila(727, 1034, 707, 928, -1, 'xl');
  fila(707, 640, 836, 603, 1, 'mlm');
  fila(884, 730, 852, 602, -1, 'ml');
  fila(955, 236, 1020, 262, 1, 's');
  // Pantalanes flotantes del Gran Premio, en medio de la dársena.
  const pant: [
    number,
    number,
    number,
    number
  ][] = [[424, 760, 560, 738], [436, 850, 610, 822], [452, 945, 640, 915]];
  for (const [a, b, c, d] of pant) {
    fila(a, b, c, d, 1, 'mlmm', 0.97);
    fila(a, b, c, d, -1, 'mlmm', 0.97);
  }
  for (let i = 0, n = 0; i < 400 && n < 26; i++) {
    const lejos = n > 13;
    const x = 900 + r() * (lejos ? 1500 : 560);
    const y = 330 + r() * (lejos ? 1500 : 900);
    const q = 'xxlxlm'[Math.floor(r() * 6)];
    const [L, B, H, g] = TALLAS[q];
    const k = q === 'x' ? 0.95 + 0.6 * r() : 1;
    if (out.some(o => Math.hypot(o.x - x, o.y - y) < 75))
      continue;
    if (pon({ x, y, a: 0.5 + (r() - 0.5) * 0.7, L: L * k, B: B * k, H: H * k, g, k: r() }))
      n++;
  }
  for (let i = 0; i < 24; i++)
    pon({ x: 330 + r() * 340, y: 690 + r() * 380, a: r() * 6.28, L: 8, B: 2.8, H: 2.6, g: false, k: 0.5 });
  return { barcos: out, pant };
}
export function barcos(l: Barco[], pant: [
  number,
  number,
  number,
  number
][], nivel: number, u: any, G: THREE.Group, sol: Solids, detalle: QualityLevel) {
  const M = new THREE.Object3D();
  for (const b of l)
    sol.box('barco', b.x, b.y, b.a, b.L, b.B, nivel, nivel + b.H);
  /** En media y baja, menos colores de casco; en baja, además, sin los cristales aparte. */
  const tono = (k: number) => (detalle === 'bajo' ? 0 : k < 0.62 ? 0 : k < 0.78 ? 1 : detalle === 'medio' ? 0 : k < 0.92 ? 2 : 3);
  const mk = () => barniz({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.35 }, u, 0.05);
  const mv = () => barniz({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.1 }, u, 0.16);
  const K = mk();
  const V = mv();
  const COL = ['#f3f3f0', '#1b2a40', '#e6e9ea', '#5b6470'];
  let tri = 0;
  for (const [n, [L, B, H, g]] of Object.entries({ ...TALLAS, z: [8, 2.8, 2.6, false] as [
      number,
      number,
      number,
      boolean
    ] }))
    for (let c = 0; c < 4; c++) {
      const mios = l.filter(b => Math.abs(b.B / b.L - B / L) < 0.03 && (n === 'z' ? b.L < 9 : b.L >= 9) && b.g === g && Math.abs(b.L - L) < L * 0.09 + (n === 'x' ? 45 : 0) && tono(b.k) === c);
      if (!mios.length)
        continue;
      const y = yate(L, B, H, g, rgb(COL[c]));
      for (const [geo, mat, s] of [[y.K, K, 'casco'], [y.V, V, 'cristal']] as [
        THREE.BufferGeometry,
        THREE.Material,
        string
      ][]) {
        if (detalle === 'bajo' && s === 'cristal' && L < 40)
          continue;
        const zonas = new Map<string, Barco[]>();
        for (const b of mios) {
          const k = detalle === 'alto' && b.x >= 860 ? 'fuera' : 'puerto';
          (zonas.get(k) ?? zonas.set(k, []).get(k)!).push(b);
        }
        for (const z of zonas.values()) {
          const im = new THREE.InstancedMesh(geo, mat, z.length);
          z.forEach((b, i) => {
            M.position.set(b.x, nivel - 0.05, b.y);
            M.rotation.set(0, -b.a, 0);
            M.scale.set(b.L / L, b.H / H, b.B / B);
            M.updateMatrix();
            im.setMatrixAt(i, M.matrix);
          });
          im.computeBoundingSphere();
          im.name = `mundo-barco:${n}:${s}`;
          im.castShadow = s === 'casco' && n !== 'z';
          im.receiveShadow = true;
          G.add(im);
          tri += geo.attributes.position.count / 3 * z.length;
        }
      }
    }
  // Pantalanes: tablero de madera sobre flotadores, con sus pasarelas y pilotes.
  const O = new Obra();
  for (const [a, b, c, d] of pant) {
    const L = Math.hypot(c - a, d - b);
    O.en((a + c) / 2, (b + d) / 2, nivel, Math.atan2(c - a, -(d - b)));
    O.caja('piedra', -L / 2, L / 2, -1.4, 1.4, 0.1, 0.62, rgb('#b3a184'));
    for (let k = -L / 2 + 4; k < L / 2; k += 14)
      O.torno('piedra', k, 1.6, -1, [[0.2, 0], [0.2, 3.6], [0, 3.8]], rgb('#e8e8e4'), 8);
  }
  for (const b of l)
    if (b.L > 12 && b.x < 860) {
      const c = Math.cos(b.a);
      const s = Math.sin(b.a);
      const q = b.L / 2 + 1.6;
      O.en(b.x - c * q, b.y - s * q, nivel + 0.75, b.a);
      O.caja('piedra', b.B * 0.2 - 0.35, b.B * 0.2 + 0.35, -1.8, 1.8, 0, 0.09, rgb('#c9c2b4'));
    }
  return { O, tri: Math.round(tri) };
}
/** Gente en cubierta: a popa y en las terrazas de los yates amarrados. */
export function abordo(l: Barco[], nivel: number) {
  const r = azar(9);
  const o: {
    x: number;
    y: number;
    z: number;
    color: string;
  }[] = [];
  for (const b of l) {
    if (b.L < 12 || b.x > 880)
      continue;
    const c = Math.cos(b.a);
    const s = Math.sin(b.a);
    const pisos = b.g ? 3 : 2;
    const n = Math.round(b.L * 0.34);
    for (let i = 0; i < n; i++) {
      const k = Math.floor(r() * pisos);
      const u = -b.L * (0.44 - 0.07 * k) + r() * b.L * 0.07;
      const v = (r() - 0.5) * b.B * (0.66 - 0.12 * k);
      const z = b.H * (0.20 + k * (b.g ? 0.235 : 0.30));
      o.push({ x: b.x + u * c - v * s, y: b.y + u * s + v * c, z: nivel + z + 0.86, color: '#fff' });
    }
  }
  return o;
}
// ── Tribunas del Gran Premio ──
export function tribunas(track: any, alto: (x: number, y: number) => number, gradas: any[], publico: {
  x: number;
  y: number;
  z: number;
}[], boxes: Girados) {
  const eje = track.points as {
    x: number;
    y: number;
    angle: number;
  }[];
  const N = eje.length;
  const half = (track.trackWidthMeters || 12) / 2;
  const lap = track.lapLengthMeters;
  const cerca = pistaCerca(eje);
  const viejas = gradas.filter(s => cerca(s.x, s.y).d < 38);
  const en = (s: any, x: number, y: number) => {
    const c = Math.cos(s.heading);
    const n = Math.sin(s.heading);
    const dx = x - s.x;
    const dy = y - s.y;
    return Math.abs(dx * c + dy * n) < s.length / 2 + 0.5 && Math.abs(-dx * n + dy * c) < s.width / 2 + 0.5;
  };
  const fuera = gradas.filter(s => !viejas.includes(s));
  const asientos = publico.filter(q => !fuera.some(s => en(s, q.x, q.y)));
  const nueva = (s: number, lado: number, sep: number, L: number, W: number, H: number, dz = 0) => {
    const p = eje[Math.floor(((s / lap) % 1) * N)];
    const n = p.angle + Math.PI / 2;
    const d = (half + sep + W / 2) * lado;
    const x = p.x + Math.cos(n) * d;
    const y = p.y + Math.sin(n) * d;
    const fx = -Math.cos(n) * lado;
    const fy = -Math.sin(n) * lado;
    const zs = [-L / 2, 0, L / 2].map(k => alto(x + Math.cos(p.angle) * k + fx * W / 2, y + Math.sin(p.angle) * k + fy * W / 2));
    return { model: 'grandstand', kind: 'grandstand', x, y, heading: Math.atan2(fx, -fy), length: L, width: W, height: H, z: Math.min(...zs) + dz, t: s / lap };
  };
  const nuevas = [nueva(2402, 1, 5.2, 34, 9, 8.4), nueva(2440, 1, 5.2, 34, 9, 8.4), nueva(2477, 1, 5.2, 30, 9, 8.4), nueva(2776, -1, 6, 34, 11, 9), nueva(2818, -1, 6, 32, 11, 9)];
  {
    const q = boxes.en(238, -boxes.R * 14.4);
    const fx = -q.ty * boxes.R;
    const fy = q.tx * boxes.R;
    const zs = [-20, 0, 20].map(k => alto(q.x + q.tx * k, q.y + q.ty * k));
    nuevas.push({ model: 'grandstand', kind: 'grandstand', x: q.x, y: q.y, heading: Math.atan2(fx, -fy), length: 40, width: 10, height: 9.5, z: Math.min(...zs), t: 0.95 });
  }
  for (const s of nuevas)
    asientos.push(...crowdSeats(s as any, track.points, 6, 1).map((q: any) => ({ x: q.x, y: q.y, z: q.up })));
  return { lista: [...viejas, ...nuevas], nuevas, asientos };
}
// ── El Casino de Montecarlo ──
const PI = '#ead9b6';
const PIO = '#d9c49b';
const CLARA = '#f4ead2';
const COBRE = '#6fa592';
const ORO = '#c79a3c';
export const CASINO = { o: 'way/157719654', x: 738, y: 323.7, f: Math.atan2(-0.598, -0.802), mueve: [9, 6.8] as P };
export function casino(O: Obra, z: number, G: THREE.Group) {
  const pi = rgb(PI);
  const po = rgb(PIO);
  const cl = rgb(CLARA);
  const co = rgb(COBRE);
  const or = rgb(ORO);
  const V0 = 0.8;
  const k = 'piedra';
  O.en(CASINO.x, CASINO.y, z, CASINO.f);
  const imposta = (u0: number, u1: number, v: number, y: number, a = 0.35, vu = 0.3) => {
    O.caja(k, u0, u1, v, v + vu, y, y + a, cl);
    O.caja(k, u0, u1, v, v + vu * 0.55, y - a * 0.7, y, po);
  };
  const dentil = (u0: number, u1: number, v: number, y: number) => {
    for (let u = u0 + 0.2; u < u1 - 0.2; u += 0.62)
      O.caja(k, u, u + 0.3, v, v + 0.34, y, y + 0.3, cl);
  };
  const pilastra = (u: number, v: number, y0: number, y1: number, w = 0.72) => {
    O.caja(k, u - w / 2 - 0.12, u + w / 2 + 0.12, v, v + 0.34, y0, y0 + 0.7, cl);
    O.caja(k, u - w / 2, u + w / 2, v, v + 0.24, y0 + 0.7, y1 - 0.6, cl);
    O.caja(k, u - w / 2 - 0.1, u + w / 2 + 0.1, v, v + 0.36, y1 - 0.6, y1, or.map((c, i) => c * 0.35 + cl[i] * 0.65));
  };
  // Alas: dos plantas con arcos, imposta, cornisa y balaustrada.
  for (const s of [-1, 1]) {
    const a = s < 0 ? -23.6 : 13.4;
    const b = a + 10.2;
    for (let i = 0; i < 3; i++) {
      const u0 = a + i * 3.4;
      const u1 = u0 + 3.4;
      O.arco(k, u0, u1, 0, 5.8, V0, 1.9, 0.9, 3.5, pi);
      O.arco(k, u0, u1, 5.8, 11.2, V0, 1.7, 6.9, 9.2, pi);
      O.baranda(k, u0 + 0.6, u1 - 0.6, V0 + 0.3, 5.95, cl, 0.36);
    }
    for (let i = 0; i <= 3; i++) {
      pilastra(a + i * 3.4, V0, 0.2, 5.5);
      pilastra(a + i * 3.4, V0, 6.1, 11.0);
    }
    O.caja(k, a, b, -0.5, V0 + 0.12, 0, 0.55, po);
    imposta(a, b, V0, 5.75);
    dentil(a, b, V0, 10.9);
    imposta(a - 0.2, b + 0.2, V0, 11.35, 0.5, 0.65);
    O.baranda(k, a, b, V0 + 0.1, 11.85, cl);
    O.caja(k, a, b, -0.6, V0, 11.2, 11.6, pi);
    for (let i = 0; i <= 3; i++) {
      O.caja(k, a + i * 3.4 - 0.32, a + i * 3.4 + 0.32, V0 - 0.22, V0 + 0.42, 11.85, 13.05, cl);
      O.torno(k, a + i * 3.4, V0 + 0.1, 13.05, [[0.2, 0], [0.34, 0.25], [0.3, 0.55], [0.12, 0.75], [0, 1.0]], cl, 8);
    }
  }
  // Torres: cuerpo saliente, ático con óculos, cúpula de cobre a cuatro aguas con nervios, linterna y aguja.
  for (const s of [-1, 1]) {
    const m = s * 10.45;
    const a = m - 3.1;
    const b = m + 3.1;
    const V = V0 + 1.5;
    O.arco(k, a, b, 0, 6, V, 2.7, 0.8, 3.6, pi);
    O.arco(k, a, b, 6, 13, V, 2.5, 7.2, 10, pi);
    O.baranda(k, a + 1.2, b - 1.2, V + 0.7, 6.3, cl, 0.36);
    O.caja(k, a + 1, b - 1, V, V + 0.95, 6.0, 6.3, cl);
    for (const u of [a, b])
      O.caja(k, u - 0.02, u + 0.02, -0.5, V, 0, 13, pi);
    O.caja(k, a - 0.05, b + 0.05, V, V + 0.15, 0, 0.6, po);
    for (const u of [a + 0.42, b - 0.42]) {
      pilastra(u, V, 0.2, 5.6, 0.7);
      pilastra(u, V, 6.3, 12.8, 0.7);
    }
    imposta(a - 0.1, b + 0.1, V, 5.85);
    dentil(a, b, V, 12.7);
    O.caja(k, a - 0.55, b + 0.55, V - 7.1, V + 0.6, 13.1, 13.65, cl);
    O.caja(k, a + 0.25, b - 0.25, V - 6.3, V - 0.25, 13.65, 17.4, pi);
    for (const [f, uu, vv] of [[0, m, V - 0.25]] as number[][]) {
      void f;
      O.arco(k, a + 0.25, b - 0.25, 13.65, 17.4, V - 0.2, 2.1, 14.3, 15.5, pi, 0.35);
      O.caja(k, uu - 2.6, uu - 2.1, vv, vv + 0.3, 13.7, 17.3, cl);
      O.caja(k, uu + 2.1, uu + 2.6, vv, vv + 0.3, 13.7, 17.3, cl);
    }
    O.caja(k, a - 0.35, b + 0.35, V - 6.95, V + 0.4, 17.4, 17.95, cl);
    const c0 = V - 3.27;
    const R = Math.SQRT2;
    O.torno(k, m, c0, 17.95, ([[3.15, 0], [3.2, 0.9], [2.95, 2.3], [2.3, 3.7], [1.35, 4.7], [1.05, 5.0]] as [
      number,
      number
    ][]).map(([r, y]) => [r * R, y]), co, 4, Math.PI / 4);
    O.caja(k, m - 1.2, m + 1.2, c0 - 1.2, c0 + 1.2, 22.9, 23.2, cl);
    O.torno(k, m, c0, 23.2, [[0.62, 0], [0.62, 1.7], [0.95, 1.75], [0.8, 2.3], [0.35, 2.9], [0.12, 3.2], [0.07, 5.4], [0, 5.5]], [cl, cl, co, co, or, or, or], 10);
    for (const e of [-1, 1])
      for (const g of [-1, 1]) {
        O.torno(k, m + e * 3.2, c0 + g * 3.2, 17.95, [[0.42, 0], [0.42, 0.5], [0.2, 0.7], [0.4, 1.1], [0.32, 1.5], [0, 2.2]], cl, 8);
      }
    O.torno(k, m, c0 + 3.0, 19.2, [[0, 0], [0.5, 0.1], [0.62, 0.9], [0.4, 1.4], [0, 1.6]], cl, 8, 0, 1, 0.5);
  }
  {
    const V = V0 + 0.7;
    for (let i = 0; i < 3; i++) {
      const u0 = -7.35 + i * 4.9;
      O.arco(k, u0, u0 + 4.9, 0, 6.6, V, 3.1, 0.15, 4.0, pi, 0.7, true);
      O.arco(k, u0, u0 + 4.9, 6.6, 12.4, V, 2.9, 7.6, 9.9, pi);
      O.baranda(k, u0 + 0.8, u0 + 4.1, V + 0.55, 6.85, cl, 0.36);
    }
    O.caja(k, -7.35, 7.35, V, V + 0.8, 6.5, 6.85, cl);
    for (let i = 0; i <= 3; i++)
      for (const d of [-0.42, 0.42]) {
        const u = -7.35 + i * 4.9 + d;
        if (Math.abs(u) > 7.4)
          continue;
        O.torno(k, u, V + 0.42, 6.95, [[0.3, 0], [0.3, 0.25], [0.22, 0.4], [0.19, 3.9], [0.32, 4.3], [0.32, 4.5]], cl, 10);
      }
    dentil(-7.3, 7.3, V, 11.9);
    imposta(-7.5, 7.5, V, 12.4, 0.55, 0.9);
    O.caja(k, -7.4, 7.4, -0.5, V, 12.3, 14.3, pi);
    O.baranda(k, -7.3, -3, V + 0.35, 12.95, cl);
    O.baranda(k, 3, 7.3, V + 0.35, 12.95, cl);
    // Ático del reloj con frontón curvo.
    O.caja(k, -2.7, 2.7, V - 1.2, V + 0.2, 12.9, 17.2, pi);
    for (const u of [-2.4, 2.4])
      O.caja(k, u - 0.36, u + 0.36, V + 0.2, V + 0.55, 12.95, 17.0, cl);
    const T = O.m(k);
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * Math.PI;
      const b = (i + 1) / 14 * Math.PI;
      const q = (an: number, r: number, v: number) => O.p(Math.cos(an) * r, v, 17.1 + Math.sin(an) * r * 0.62);
      T.quad(q(a, 2.6, V + 0.55), q(b, 2.6, V + 0.55), q(b, 3.15, V + 0.55), q(a, 3.15, V + 0.55), O.n(0, 1), undefined, cl);
      T.quad(q(a, 3.15, V + 0.55), q(b, 3.15, V + 0.55), q(b, 3.15, V - 1.2), q(a, 3.15, V - 1.2), O.n(Math.cos((a + b) / 2), 0, Math.sin((a + b) / 2)), undefined, co);
      T.quad(q(a, 0, V + 0.2), q(a, 2.6, V + 0.2), q(b, 2.6, V + 0.2), q(b, 0, V + 0.2), O.n(0, 1), undefined, pi);
    }
    const reloj = lienzo(256, 256, g => {
      g.fillStyle = '#c79a3c';
      g.beginPath();
      g.arc(128, 128, 126, 0, 7);
      g.fill();
      g.fillStyle = '#fbf6e6';
      g.beginPath();
      g.arc(128, 128, 108, 0, 7);
      g.fill();
      g.strokeStyle = '#23201a';
      g.lineCap = 'round';
      for (let i = 0; i < 12; i++) {
        const a = i / 12 * 6.2832;
        g.lineWidth = i % 3 ? 5 : 11;
        g.beginPath();
        g.moveTo(128 + Math.cos(a) * 82, 128 + Math.sin(a) * 82);
        g.lineTo(128 + Math.cos(a) * 100, 128 + Math.sin(a) * 100);
        g.stroke();
      }
      g.lineWidth = 10;
      g.beginPath();
      g.moveTo(128, 128);
      g.lineTo(90, 88);
      g.stroke();
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(128, 128);
      g.lineTo(168, 60);
      g.stroke();
    });
    const R = new Tira();
    const N = 28;
    for (let i = 0; i < N; i++) {
      const a = i / N * 6.2832;
      const b = (i + 1) / N * 6.2832;
      const q = (an: number, r: number) => O.p(-Math.cos(an) * r, V + 0.27, 15.5 + Math.sin(an) * r);
      const w = (an: number, r: number) => [0.5 + Math.cos(an) * r / 3.2, 0.5 + Math.sin(an) * r / 3.2];
      R.quad(q(a, 0), q(a, 1.55), q(b, 1.55), q(b, 1.55), O.n(0, 1), [...w(a, 0), ...w(a, 1.55), ...w(b, 1.55), ...w(b, 1.55)]);
    }
    const rl = new THREE.Mesh(R.geo(), new THREE.MeshStandardMaterial({ map: reloj, side: THREE.DoubleSide, roughness: 0.4 }));
    rl.name = 'mundo-reloj';
    G.add(rl);
    for (const s of [-1, 1]) {
      O.torno(k, s * 4.0, V - 0.1, 13.95, [[0.75, 0], [0.8, 0.4], [0.5, 1.0], [0.55, 1.5], [0.42, 1.95], [0.14, 2.1], [0.24, 2.3], [0.22, 2.6], [0, 2.75]], cl, 10);
      O.torno(k, s * 5.1, V - 0.1, 13.95, [[0.6, 0], [0.62, 0.5], [0.3, 0.9], [0.18, 1.05], [0.22, 1.3], [0, 1.5]], cl, 8);
    }
    O.rotulo('CASINO', 0, V + 0.62, 5.55, 5.4, 0.85, '#8a6420', null, G, []);
    // Marquesina de hierro y cristal, escalinata, alfombra y farolas de globo.
    const me = rgb('#23483f');
    O.caja('metal', -6.6, 6.6, V, V + 4.6, 5.0, 5.14, me, true);
    O.caja('metal', -6.7, 6.7, V + 4.5, V + 4.7, 4.72, 5.3, or);
    for (let u = -6.6; u <= 6.7; u += 1.65)
      O.caja('metal', u - 0.05, u + 0.05, V, V + 4.6, 5.14, 5.34, me);
    O.caja('vidrio', -6.5, 6.5, V + 0.1, V + 4.5, 5.14, 5.2, rgb('#9fc4bd'));
    for (const u of [-6.3, -2.1, 2.1, 6.3])
      O.torno('metal', u, V + 4.1, 0.45, [[0.2, 0], [0.2, 0.3], [0.09, 0.5], [0.08, 4.0], [0.2, 4.4]], me, 8);
    for (let i = 0; i < 3; i++)
      O.caja(k, -9.5 + i * 0.4, 9.5 - i * 0.4, V0 - 0.5, V + 6.2 - i * 0.5, i * 0.15, (i + 1) * 0.15, cl);
    O.caja('metal', -1.4, 1.4, V - 0.6, V + 5.3, 0.45, 0.47, rgb('#8c1622'));
    for (const s of [-1, 1])
      for (const u of [13.4, 17, 20.6, 23.4])
        farola(O, s * u, V0 + 3.4, 0);
  }
  // Cubiertas de cobre: el atrio con su linterna de cristal y la Ópera, con las dos torres del lado del mar.
  O.torno(k, 0, -17, 12.1, [[12.5, 0], [12.2, 1.6], [9.5, 3.6], [7.2, 4.2]], co, 4, Math.PI / 4);
  O.torno('vidrio', 0, -17, 16.3, [[7.2, 0], [5.6, 2.2], [2.2, 3.4], [0, 3.7]], rgb('#a9c7c4'), 16);
  O.torno(k, 0, -17, 19.9, [[0.5, 0], [0.5, 0.9], [0.2, 1.4], [0.06, 1.6], [0.05, 3.2], [0, 3.3]], or, 8);
  O.torno(k, -9, -47, 12.1, [[17, 0], [16.4, 2.4], [12.6, 5.2], [9.8, 5.9], [0, 6.6]], co, 4, Math.PI / 4, 1, 0.9);
  for (const u of [-24, 4]) {
    const v = -61;
    O.caja(k, u - 2.4, u + 2.4, v - 2.4, v + 2.4, 0, 20, pi);
    O.caja(k, u - 2.8, u + 2.8, v - 2.8, v + 2.8, 20, 20.5, cl);
    O.torno(k, u, v, 20.5, [[1.9, 0], [1.9, 3.4], [2.3, 3.5], [1.9, 5.2], [1.0, 6.8], [0.3, 7.6], [0.08, 9.6], [0, 9.7]], [pi, cl, co, co, co, or, or], 12);
  }
}
export function farola(O: Obra, u: number, v: number, y: number) {
  const f = rgb('#20332d');
  O.torno('metal', u, v, y, [[0.28, 0], [0.28, 0.3], [0.13, 0.55], [0.075, 0.8], [0.06, 3.4], [0.12, 3.5]], f, 8);
  O.caja('metal', u - 0.62, u + 0.62, v - 0.04, v + 0.04, y + 3.3, y + 3.38, f);
  for (const [d, h] of [[-0.62, 3.38], [0, 3.55], [0.62, 3.38]])
    O.torno('claro', u + d, v, y + h, [[0, 0], [0.18, 0.06], [0.24, 0.24], [0.18, 0.42], [0, 0.48]], [1, 0.97, 0.9], 10);
}
/** Un estanque o un disco de césped: anillo de piedra con su lámina dentro. */
function redondel(O: Obra, u: number, v: number, r: number, alto: number, k: string, col: V3, borde: V3) {
  O.torno('piedra', u, v, 0, [[r + 0.45, 0], [r + 0.45, alto], [r, alto], [r, alto - 0.12]], borde, 40);
  O.torno(k, u, v, 0, [[r, alto - 0.12], [0, alto - 0.12]], col, 40);
}
/** Jardín de la plaza del Casino: césped, anillo de flores, estanque con surtidores y el gran espejo redondo; detrás, los Boulingrins. */
export function plaza(O: Obra, alto: (x: number, y: number) => number, cerca: ReturnType<typeof pistaCerca>, libre: (x: number, y: number, r: number) => boolean, G: THREE.Group, u: any, arboles: [
  number,
  number,
  number
][]) {
  const cl = rgb('#d8cdb6');
  const ver = rgb('#4c7a2c');
  const flor = ['#c2313c', '#f0e8dc', '#d9782a'].map(rgb);
  const F = CASINO.f;
  const c = Math.cos(F);
  const s = Math.sin(F);
  let ox = CASINO.x + c * 52;
  let oy = CASINO.y + s * 52;
  const R = Math.min(17, cerca(ox, oy).d - 9.5);
  if (R > 7) {
    O.en(ox, oy, alto(ox, oy), F);
    redondel(O, 0, 0, R, 0.35, 'cesped', ver, cl);
    redondel(O, 0, 0, R * 0.56, 0.5, 'piedra', rgb('#c9bfa9'), cl);
    redondel(O, 0, 0, R * 0.40, 0.85, 'agua', rgb('#1f7f92'), cl);
    for (let i = 0; i < 72; i++) {
      const a = i / 72 * 6.283;
      O.torno('flores', Math.cos(a) * R * 0.68, Math.sin(a) * R * 0.68, 0.2, [[0.5, 0], [0.55, 0.3], [0.3, 0.6], [0, 0.7]], flor[Math.floor(i / 4) % 3], 6);
    }
    for (let i = 0; i < 18; i++) {
      const a = i / 18 * 6.283;
      O.torno('claro', Math.cos(a) * R * 0.33, Math.sin(a) * R * 0.33, 0.75, [[0.05, 0], [0.09, 0.9], [0.16, 1.15], [0, 1.25]], [0.86, 0.93, 0.97], 6);
    }
    // El espejo: un disco cóncavo de acero que refleja la fachada y el cielo.
    const T = new Tira();
    const N = 40;
    for (let j = 0; j < 6; j++)
      for (let i = 0; i < N; i++) {
        const q = (a: number, r: number) => {
          const x = Math.cos(a) * r;
          const y = Math.sin(a) * r;
          const f = 0.55 * (r / 3.2) ** 2;
          return O.p(x, 0.4 - f * 0.9 - y * 0.42, 5.1 + y * 0.9 - f * 0.42);
        };
        const a = i / N * 6.283;
        const b = (i + 1) / N * 6.283;
        const r0 = j / 6 * 3.2;
        const r1 = (j + 1) / 6 * 3.2;
        const m = (a + b) / 2;
        const rm = (r0 + r1) / 2 / 3.2 * 0.34;
        T.quad(q(a, r0), q(b, r0), q(b, r1), q(a, r1), O.n(-Math.cos(m) * rm, -0.9, -0.42 - Math.sin(m) * rm), undefined, rgb('#dfe6ea'));
      }
    const e = new THREE.Mesh(T.geo(), barniz({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.06, metalness: 0.4 }, u, 0.75));
    e.name = 'mundo-espejo';
    e.castShadow = true;
    G.add(e);
    O.torno('metal', 0, 0, 0.8, [[0.7, 0], [0.5, 0.6], [0.28, 1.6], [0.28, 3.6]], rgb('#9aa3a8'), 12);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * 6.283 + 0.39;
      const x = ox + Math.cos(a) * R * 0.84;
      const y = oy + Math.sin(a) * R * 0.84;
      if (cerca(x, y).d > 13)
        arboles.push([x, y, 1]);
    }
  }
  // Parterres en cuesta, con palmeras a los lados.
  for (let k = 0; k < 5; k++) {
    const d = 52 + R + 16 + k * 26;
    const x = CASINO.x + c * d;
    const y = CASINO.y + s * d;
    if (!libre(x, y, 14) || cerca(x, y).d < 24)
      continue;
    O.en(x, y, alto(x, y), F);
    O.caja('piedra', -8.4, 8.4, -11, 11, -1.2, 0.22, cl);
    O.caja('cesped', -8, 8, -10.6, 10.6, 0, 0.34, ver);
    for (const e of [-1, 1])
      for (let i = 0; i < 14; i++)
        O.torno('flores', e * 6.4, -9.6 + i * 1.48, 0.3, [[0.6, 0], [0.62, 0.25], [0, 0.6]], flor[(k + (i >> 2)) % 3], 6);
    redondel(O, 0, 0, 2.6, 0.7, 'agua', rgb('#1f7f92'), cl);
    for (const e of [-1, 1])
      for (const v of [-9, 0, 9]) {
        const q = O.p(e * 11, v, 0);
        arboles.push([q[0], q[2], 1]);
        farola(O, e * 9.4, v + 4.5, 0);
      }
  }
  for (const [x, y, r] of [[672, 362, 6], [714, 393, 6]] as number[][]) {
    const q = Math.min(r, cerca(x, y).d - 9.5);
    if (q < 2.5)
      continue;
    O.en(x, y, alto(x, y), F);
    redondel(O, 0, 0, q, 0.6, 'agua', rgb('#1f7f92'), cl);
    O.torno('piedra', 0, 0, 0.4, [[0.9, 0], [0.4, 0.4], [0.3, 1.2], [1.4, 1.5], [1.5, 1.7], [0.2, 1.75], [0.16, 2.5], [0.7, 2.7], [0.05, 2.8]], cl, 14);
    O.torno('claro', 0, 0, 3.0, [[0.05, 0], [0.12, 0.9], [0.3, 1.1], [0, 1.2]], [0.86, 0.93, 0.97], 8);
  }
}
// ── Piscina, Yacht Club, faros, quiosco y chicane ──
export function piscina(O: Obra, z: number, G: THREE.Group, u: any) {
  const a = 1.38;
  const x = 264;
  const y = 912;
  const cl = rgb('#d9d2c2');
  const ho = rgb('#e8e5dc');
  O.en(x, y, z, a - Math.PI / 2);
  O.caja('piedra', -33, 33, -15.5, 15.5, -0.6, 0.55, cl);
  for (const [p0, p1, q0, q1] of [[-25.6, 25.6, 10.5, 11.1], [-25.6, 25.6, -11.1, -10.5], [-25.6, -25, -11, 11], [25, 25.6, -11, 11]])
    O.caja('piedra', p0, p1, q0, q1, 0.5, 0.72, ho);
  const t = lienzo(1024, 448, g => {
    const f = g.createLinearGradient(0, 0, 1024, 0);
    f.addColorStop(0, '#39b4cf');
    f.addColorStop(1, '#1688b4');
    g.fillStyle = f;
    g.fillRect(0, 0, 1024, 448);
    for (let i = 1; i < 8; i++) {
      g.fillStyle = 'rgba(8,52,92,.75)';
      g.fillRect(40, i * 56 - 32, 944, 7);
      for (let k = 0; k < 64; k++) {
        g.fillStyle = k % 4 < 2 ? '#d5352f' : '#f6f4ee';
        g.fillRect(k * 16, i * 56 - 2, 13, 5);
      }
    }
    g.strokeStyle = 'rgba(214,248,255,.20)';
    g.lineWidth = 2;
    for (let i = 0; i < 420; i++) {
      const X = Math.random() * 1024;
      const Y = Math.random() * 448;
      g.beginPath();
      g.moveTo(X, Y);
      g.quadraticCurveTo(X + 10, Y + 8 * (Math.random() - 0.5), X + 22, Y + 12 * (Math.random() - 0.5));
      g.stroke();
    }
  });
  const T = new Tira();
  T.quad(O.p(-25, -10.5, 0.6), O.p(25, -10.5, 0.6), O.p(25, 10.5, 0.6), O.p(-25, 10.5, 0.6), [0, 1, 0], [0, 0, 1, 0, 1, 1, 0, 1]);
  const w = new THREE.Mesh(T.geo(), barniz({ map: t, side: THREE.DoubleSide, roughness: 0.12 }, u, 0.10));
  w.receiveShadow = true;
  w.name = 'mundo-piscina';
  G.add(w);
  // Trampolines, gradería de hormigón con casetas y sombrillas.
  const az = rgb('#2f6fae');
  O.caja('piedra', -31.6, -30.4, -2.6, -1.4, 0.5, 11.2, ho);
  for (const [h, v] of [[10.6, -2], [5.6, 2.2], [3.4, -5.6]]) {
    O.caja('piedra', -31.8, -24.2, v - 1.2, v + 1.2, h, h + 0.3, ho, true);
    for (const e of [-1.15, 1.15])
      O.caja('metal', -31.8, -25.6, v + e - 0.03, v + e + 0.03, h + 1.15, h + 1.21, az);
    O.caja('piedra', -31.6, -30.8, v - 0.4, v + 0.4, 0.5, h, ho);
  }
  for (let i = 0; i < 24; i++)
    O.caja('metal', -32.4, -31.7, -3.4, -2.5, 0.8 + i * 0.42, 0.86 + i * 0.42, az);
  for (let i = 0; i < 9; i++)
    for (const v of [13.2, -13.4]) {
      const uu = -26 + i * 6.4;
      O.torno('metal', uu, v, 0.5, [[0.04, 0], [0.04, 2.3]], ho, 6);
      O.torno('lona', uu, v, 2.6, [[1.5, 0], [0.05, 0.55]], rgb(i % 2 ? '#e9e6dd' : '#2f6fae'), 8);
      for (const d of [-0.9, 0.9])
        O.caja('lona', uu + d - 0.3, uu + d + 0.3, v - 0.9, v + 0.9, 0.8, 0.9, rgb('#f0ede4'));
    }
}
/** Yacht Club: un barco de seis cubiertas que se retranquean, con mástiles y toldos tensados. */
export function yachtClub(O: Obra, z: number) {
  const bl = rgb('#f2f2ee');
  const te = rgb('#a67c4f');
  const me = rgb('#c9ced1');
  // 6 m hacia el muelle: la esquina de poniente asomaba sobre la salida del túnel.
  O.en(747.5, 613.8, z, -0.254 + Math.PI / 2);
  for (let k = 0; k < 6; k++) {
    const y = k * 3.9;
    const a = -80 + k * k * 1.1 + k * 2.4;
    const b = 78 - k * 6.5;
    const f = 10.4 - k * 1.25;
    const d = -9.4 + k * 0.5;
    O.caja('vidrio', a + 3, b - 3, d + 0.8, f - 2.6, y, y + 3.5, rgb('#22343f'));
    O.caja('claro', a + 3.4, b - 3.4, d + 1, f - 2.5, y + 3.0, y + 3.35, [0.95, 0.86, 0.7]);
    O.caja('piedra', a, b, d, f, y + 3.5, y + 3.9, bl, true);
    O.torno('piedra', a, (d + f) / 2, y + 3.5, [[(f - d) / 2, 0], [(f - d) / 2, 0.4], [0, 0.4]], bl, 24, 0, 1.25, 1);
    O.caja('piedra', a + 1, b - 1, f - 2.4, f - 0.3, y + 3.9, y + 3.93, te);
    for (let u = a + 1; u < b; u += 2.4)
      O.caja('metal', u - 0.025, u + 0.025, f - 0.2, f - 0.15, y + 3.9, y + 4.95, me);
    for (const h of [4.3, 4.6, 4.95])
      O.caja('metal', a + 1, b - 1, f - 0.2, f - 0.16, y + h, y + h + 0.04, me);
    for (let u = a + 6; u < b - 4; u += 7.8)
      O.torno('piedra', u, f - 1.6, y, [[0.2, 0], [0.2, 3.5]], bl, 8);
  }
  for (let u = -52; u < 44; u += 15.6) {
    O.torno('metal', u, 7.4, 0, [[0.28, 0], [0.24, 20], [0.1, 33], [0, 33.4]], bl, 8);
    O.caja('metal', u - 0.08, u + 0.08, -4, 7.4, 27.4, 27.7, bl);
    O.caja('lona', u - 5.6, u + 5.6, -3, 6.6, 26.9, 27.0, rgb('#f3efe4'), true);
  }
  O.caja('metal', 36, 40, -5, -1, 23.3, 27.5, bl);
}
export function faro(O: Obra, x: number, y: number, z: number, col: string) {
  const b = rgb('#eceae3');
  const c = rgb(col);
  O.en(x, y, z, 0);
  O.torno('piedra', 0, 0, 0, [[3.4, 0], [3.4, 1.2], [2.0, 1.25], [1.7, 5], [1.55, 9], [2.1, 9.4], [2.1, 9.7], [0, 9.7]], [b, b, b, c, b, b, b], 18);
  O.torno('metal', 0, 0, 9.7, [[2.0, 0.9], [2.0, 1.0]], c, 18);
  O.torno('vidrio', 0, 0, 9.7, [[0.9, 0], [0.9, 1.9]], rgb('#d9e6df'), 12);
  O.torno('piedra', 0, 0, 11.6, [[1.15, 0], [0.9, 0.5], [0.15, 1.1], [0.05, 2.2], [0, 2.3]], c, 12);
}
export function quiosco(O: Obra, x: number, y: number, z: number, f: number, G: THREE.Group) {
  const cr = rgb('#ece2cc');
  const ro = rgb('#b3202b');
  O.en(x, y, z, f);
  O.caja('piedra', -3.2, 3.2, -1.8, 1.8, -0.4, 3.0, cr);
  O.caja('piedra', -3.5, 3.5, -2.1, 2.1, 3.0, 3.3, rgb('#f6efdf'));
  O.caja('vidrio', -2.7, 2.7, 1.8, 1.84, 0.9, 2.3, rgb('#27323a'));
  O.caja('lona', -3.2, 3.2, 1.8, 3.4, 2.45, 2.55, ro, true);
  O.caja('metal', -0.45, 0.45, 1.9, 2.1, 3.5, 5.0, ro);
  O.rotulo('TABAC', 0, 2.16, 3.36, 5.6, 0.95, '#fff6e6', '#b3202b', G, [], 'Arial, sans-serif');
}
/** Suelo pintado: un lienzo tendido sobre el terreno, que nunca pisa la pista. */
export function tapiz(x0: number, y0: number, x1: number, y1: number, pinta: (g: CanvasRenderingContext2D) => void, eje: Q[], ancho: number, alto: (x: number, y: number) => number, G: THREE.Group, n: string, res = 0.125, sube = 0.05) {
  const W = Math.min(4096, Math.round((x1 - x0) / res));
  const H = Math.min(4096, Math.round((y1 - y0) / res));
  const t = lienzo(W, H, g => {
    g.clearRect(0, 0, W, H);
    g.setTransform(W / (x1 - x0), 0, 0, H / (y1 - y0), -x0 * W / (x1 - x0), -y0 * H / (y1 - y0));
    pinta(g);
    g.globalCompositeOperation = 'destination-out';
    g.strokeStyle = '#000';
    g.lineWidth = ancho;
    g.lineJoin = 'round';
    g.beginPath();
    eje.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
    g.closePath();
    g.stroke();
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  const nx = Math.ceil((x1 - x0) / 2);
  const ny = Math.ceil((y1 - y0) / 2);
  const g = new THREE.PlaneGeometry(1, 1, nx, ny);
  const p = g.attributes.position;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const u = uv.getX(i);
    const v = 1 - uv.getY(i);
    const x = x0 + u * (x1 - x0);
    const y = y0 + v * (y1 - y0);
    p.setXYZ(i, x, alto(x, y) + sube, y);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map: t, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.receiveShadow = true;
  m.renderOrder = 1;
  m.name = 'mundo-tapiz:' + n;
  G.add(m);
  return m;
}
/** La chicane del puerto: escapatoria de asfalto claro con sus bordes blancos y las franjas azules y rojas del vértice. */
export function chicane(eje: Q[], alto: (x: number, y: number) => number, half: number, poli: P[], G: THREE.Group) {
  tapiz(500, 612, 632, 658, g => {
    const via = () => {
      g.beginPath();
      poli.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])));
      g.closePath();
    };
    g.save();
    via();
    g.clip();
    g.fillStyle = '#5c5d5f';
    g.fillRect(490, 600, 150, 70);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(${i % 2 ? '30,30,32' : '150,150,150'},.10)`;
      g.fillRect(500 + Math.random() * 130, 610 + Math.random() * 48, 0.4 + Math.random() * 5, 0.15 + Math.random() * 0.3);
    }
    // Franjas en diagonal, solo junto al vértice de la chicane.
    for (let k = 0; k < 9; k++) {
      const x = 512 + k * 4.4;
      g.fillStyle = k % 3 === 2 ? '#b8323a' : k % 3 ? '#e9e9e6' : '#2c5c9e';
      g.beginPath();
      g.moveTo(x, 660);
      g.lineTo(x + 1.5, 660);
      g.lineTo(x + 13.5, 630);
      g.lineTo(x + 12, 630);
      g.closePath();
      g.fill();
    }
    g.strokeStyle = '#efefec';
    g.lineWidth = 0.6;
    via();
    g.stroke();
    g.restore();
  }, eje, 2 * half + 3.4, alto, G, 'chicane');
}
/** La plaza del Casino: calzada de adoquín en abanico alrededor del jardín y aceras de piedra clara. */
export function suelosPlaza(eje: Q[], alto: (x: number, y: number) => number, half: number, G: THREE.Group) {
  const c = Math.cos(CASINO.f);
  const s = Math.sin(CASINO.f);
  const ox = CASINO.x + c * 52;
  const oy = CASINO.y + s * 52;
  tapiz(600, 210, 800, 446, g => {
    const cir = (x: number, y: number, r: number, col: string) => {
      g.fillStyle = col;
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    };
    for (const l of [[[618, 330], [650, 262], [700, 212], [738, 212], [722, 268], [706, 330], [676, 400], [655, 402]], [[716, 346], [744, 372], [758, 392], [730, 440], [716, 432], [704, 400]]] as P[][]) {
      g.save();
      g.beginPath();
      l.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])));
      g.closePath();
      g.clip();
      g.fillStyle = '#b3a996';
      g.fillRect(590, 200, 220, 260);
      for (let i = 0; i < 2600; i++) {
        g.fillStyle = `rgba(${i % 2 ? '120,104,84' : '226,216,198'},.16)`;
        g.fillRect(600 + Math.floor(Math.random() * 130) * 1.6, 208 + Math.floor(Math.random() * 140) * 1.6, 1.6, 1.6);
      }
      g.strokeStyle = 'rgba(84,72,58,.38)';
      g.lineWidth = 0.12;
      for (let k = 0; k < 140; k++) {
        g.beginPath();
        g.moveTo(600 + k * 1.6, 200);
        g.lineTo(600 + k * 1.6, 450);
        g.moveTo(600, 208 + k * 1.6);
        g.lineTo(800, 208 + k * 1.6);
        g.stroke();
      }
      g.restore();
    }
    cir(ox, oy, 43, '#b9ab93');
    cir(ox, oy, 41.6, '#7d7a75');
    g.lineWidth = 0.16;
    g.strokeStyle = 'rgba(40,38,36,.40)';
    for (let r = 19; r < 41; r += 1.1) {
      g.beginPath();
      g.arc(ox, oy, r, 0, 7);
      g.stroke();
    }
    for (let i = 0; i < 150; i++) {
      const a = i / 150 * 6.2832;
      g.beginPath();
      g.moveTo(ox + Math.cos(a) * 19, oy + Math.sin(a) * 19);
      g.lineTo(ox + Math.cos(a) * 41, oy + Math.sin(a) * 41);
      g.stroke();
    }
    cir(ox, oy, 21.5, '#cfc3ab');
    // Explanada de piedra delante de la fachada.
    g.save();
    g.translate(CASINO.x, CASINO.y);
    g.rotate(CASINO.f);
    g.fillStyle = '#d6cab1';
    g.fillRect(0, -25, 14, 50);
    g.strokeStyle = 'rgba(120,96,60,.55)';
    g.lineWidth = 0.14;
    for (let u = -25; u <= 25; u += 1.6) {
      g.beginPath();
      g.moveTo(0, u);
      g.lineTo(14, u);
      g.stroke();
    }
    for (let v = 0; v < 14; v += 1.6) {
      g.beginPath();
      g.moveTo(v, -25);
      g.lineTo(v, 25);
      g.stroke();
    }
    g.restore();
  }, eje, 2 * half + 7.4, alto, G, 'plaza', 0.14, 0.09);
}
/** Un coche de calle bajo y ancho: perfil extruido con los costados metidos arriba, lunas oscuras, ruedas y faros. */
/** `far`: el mismo coche con ruedas de cinco lados y sin llanta, para los que quedan lejos de la pista. */
export function cocheAparcado(far = false) {
  const K = new Tira();
  const bl = [1, 1, 1];
  const ne = rgb('#0c0e11');
  const lu = rgb('#d8dde0');
  const ro = rgb('#7c1216');
  const L: [
    number,
    number,
    number
  ][] = [[-2.15, 0.28, 0.86], [-2.2, 0.62, 0.92], [-2.05, 0.86, 0.9], [-1.35, 0.93, 0.88], [-0.55, 1.22, 0.62], [0.25, 1.22, 0.60], [1.0, 0.84, 0.86], [1.85, 0.68, 0.9], [2.2, 0.5, 0.86], [2.22, 0.26, 0.82]];
  const q = (a: V3, b: V3, c: V3, d: V3, n: V3, col: V3) => K.quad(a, b, c, d, n, undefined, col);
  for (let i = 0; i + 1 < L.length; i++) {
    const [x0, y0, w0] = L[i];
    const [x1, y1, w1] = L[i + 1];
    const luna = i === 3 || i === 5;
    const n = [-(y1 - y0), x1 - x0, 0].map(v => v / Math.hypot(x1 - x0, y1 - y0));
    q([x0, y0, -w0], [x1, y1, -w1], [x1, y1, w1], [x0, y0, w0], n, luna ? ne : i === 0 ? ro : i === 8 ? lu : bl);
    for (const s of [-1, 1]) {
      const hw0 = 0.95;
      const y = (v: number) => Math.min(0.8, v);
      q([x0, 0.24, s * w0], [x1, 0.24, s * w1], [x1, y(y1), s * Math.max(w1, y1 > 0.8 ? hw0 * 0.95 : w1)], [x0, y(y0), s * Math.max(w0, y0 > 0.8 ? hw0 * 0.95 : w0)], [0, 0.1, s], bl);
      if (y0 > 0.8 || y1 > 0.8)
        q([x0, y(y0), s * hw0 * 0.95], [x1, y(y1), s * hw0 * 0.95], [x1, y1, s * w1], [x0, y0, s * w0], [0, 0.5, s], ne);
    }
  }
  for (const x of [-1.32, 1.36])
    for (const s of [-1, 1])
      for (let i = 0; i < (far ? 5 : 10); i++) {
        const a = i / (far ? 5 : 10) * 6.2832;
        const b = (i + 1) / (far ? 5 : 10) * 6.2832;
        const r = 0.34;
        const p = (an: number, rr: number, z: number): V3 => [x + Math.cos(an) * rr, r + Math.sin(an) * rr, z];
        if (!far) q(p(a, r, s * 0.72), p(b, r, s * 0.72), p(b, r, s * 0.97), p(a, r, s * 0.97), [Math.cos(a), Math.sin(a), 0], ne);
        q(p(a, 0, s * 0.97), p(a, r, s * 0.97), p(b, r, s * 0.97), p(b, r, s * 0.97), [0, 0, s], ne);
        if (!far) q(p(a, 0, s * 0.98), p(a, r * 0.62, s * 0.98), p(b, r * 0.62, s * 0.98), p(b, r * 0.62, s * 0.98), [0, 0, s], rgb('#9aa0a6'));
      }
  return K.geo();
}
/** Coches aparcados: en abanico en la plaza del Casino y en fila junto a las aceras de las calles de alrededor. */
export function aparcados(calles: {
  k: string;
  w: number;
  p: P[];
}[], alto: (x: number, y: number) => number, cerca: ReturnType<typeof pistaCerca>, libre: (x: number, y: number, r: number) => boolean, u: any, G: THREE.Group, sol: Solids, tope: number) {
  const r = azar(21);
  const l: [
    number,
    number,
    number
  ][] = [];
  const c = Math.cos(CASINO.f);
  const s = Math.sin(CASINO.f);
  const ox = CASINO.x + c * 52;
  const oy = CASINO.y + s * 52;
  const bien = (x: number, y: number) => cerca(x, y).d > 13 && libre(x, y, 2.6) && !l.some(q => Math.hypot(q[0] - x, q[1] - y) < 2.4);
  for (let i = 0; i < 44; i++) {
    const a = i / 44 * 6.2832;
    const x = ox + Math.cos(a) * 37.5;
    const y = oy + Math.sin(a) * 37.5;
    if (r() < 0.8 && bien(x, y))
      l.push([x, y, a + Math.PI]);
  }
  for (const q of calles) {
    if (/foot|steps|path|pedestrian|track|cycle/.test(q.k) || q.w < 5)
      continue;
    for (let i = 0; i + 1 < q.p.length; i++) {
      const [a, b] = [q.p[i], q.p[i + 1]];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const an = Math.atan2(b[1] - a[1], b[0] - a[0]);
      for (let d = 3; d < L - 3; d += 5.6)
        for (const e of [-1, 1]) {
          const x = a[0] + (b[0] - a[0]) * d / L - Math.sin(an) * e * (q.w / 2 - 1.05);
          const y = a[1] + (b[1] - a[1]) * d / L + Math.cos(an) * e * (q.w / 2 - 1.05);
          if (l.length < tope && r() < 0.6 && cerca(x, y).d < 240 && bien(x, y))
            l.push([x, y, an + (e > 0 ? 0 : Math.PI)]);
        }
    }
  }
  const COL = ['#e8e8e6', '#17191c', '#8d9499', '#b01e22', '#1f3f73', '#d9d9d4', '#2b2e33', '#c9a227', '#3a6b4a', '#6d7278'];
  const geo = cocheAparcado();
  const mat = barniz({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.25, metalness: 0.2 }, u, 0.09);
  const M = new THREE.Object3D();
  const C = new THREE.Color();
  const zonas = new Map<string, [
    number,
    number,
    number
  ][]>();
  M.rotation.order = 'YZX';
  for (const q of l) {
    const k = `${Math.floor(q[0] / 900)}`;
    (zonas.get(k) ?? zonas.set(k, []).get(k)!).push(q);
  }
  for (const z of zonas.values()) {
    const im = new THREE.InstancedMesh(geo, mat, z.length);
    z.forEach(([x, y, a], i) => {
      const h0 = alto(x - Math.cos(a) * 1.4, y - Math.sin(a) * 1.4);
      const h1 = alto(x + Math.cos(a) * 1.4, y + Math.sin(a) * 1.4);
      sol.box('coche', x, y, a, 4.4, 1.9, (h0 + h1) / 2, (h0 + h1) / 2 + 1.3);
      M.position.set(x, (h0 + h1) / 2 + 0.06, y);
      M.rotation.set(0, -a, Math.atan2(h1 - h0, 2.8));
      M.updateMatrix();
      im.setMatrixAt(i, M.matrix);
      im.setColorAt(i, C.set(COL[Math.floor(r() * COL.length)]));
    });
    im.computeBoundingSphere();
    im.name = 'mundo-aparcados';
    im.castShadow = im.receiveShadow = true;
    G.add(im);
  }
  return l.length;
}
/** Letreros, marquesinas y banderas de los edificios de la pista. */
function rotulos(O: Obra, eje: Q[], lap: number, half: number, alto: (x: number, y: number) => number, G: THREE.Group) {
  const N = eje.length;
  const fachada = (s: number, lado: number, D = half + 5.3) => {
    const i = Math.floor(s / lap * N);
    const a = eje[(i - 2 + N) % N];
    const b = eje[(i + 2) % N];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    const nx = -(b.y - a.y) / l * lado;
    const ny = (b.x - a.x) / l * lado;
    const x = eje[i].x + nx * D;
    const y = eje[i].y + ny * D;
    O.en(x, y, alto(x, y), Math.atan2(-ny, -nx));
  };
  const cl = rgb('#efe6d2');
  const ro = rgb('#a3222c');
  fachada(874, -1);
  O.rotulo('HÔTEL', 0, 0.6, 14.6, 11, 2.3, '#8a6420', null, G, []);
  for (const u of [-9, -4.5, 0, 4.5, 9]) {
    O.caja('metal', u - 0.03, u + 0.03, 0, 2.4, 9.6, 9.66, cl);
    O.caja('lona', u - 0.02, u + 0.02, 0.9, 2.4, 7.6, 9.55, rgb(['#c1272d', '#f1efe8'][Math.abs(Math.round(u / 4.5)) % 2]));
  }
  fachada(2958, 1);
  O.rotulo('LA RASCASSE', 0, 0.5, 5.4, 9.5, 1.25, '#f6efe0', '#7c1d22', G, [], 'Arial, sans-serif');
  void ro;
}
/** Sainte-Dévote: la capilla clara al fondo de la curva y el viaducto de arcos que le pasa por delante. */
function devota(O: Obra, alto: (x: number, y: number) => number, sol: Solids) {
  const cr = rgb('#efe3c4');
  const bl = rgb('#f7f2e6');
  const te = rgb('#b5623c');
  const pi = rgb('#d9cbb0');
  const k = 'piedra';
  const x = 178;
  const y = 603;
  O.en(x, y, alto(x, y), 1.01);
  O.solido(sol, 'edificio', -6.1, 6.1, -19.4, 0.8, -4, 11.8);
  O.solido(sol, 'edificio', 5.2, 9.6, -5.4, -1, -4, 21);
  O.caja(k, -5.5, 5.5, -19, 0, -4, 8.2, cr);
  O.arco(k, -5.5, 5.5, 0, 8.2, 0.15, 2.6, 0.7, 3.4, cr, 0.6, true);
  for (const u of [-5.1, -2.6, 2.6, 5.1])
    O.caja(k, u - 0.4, u + 0.4, 0.15, 0.5, 0, 7.8, bl);
  O.caja(k, -5.9, 5.9, -0.4, 0.8, 7.8, 8.4, bl);
  const T = O.m(k);
  T.quad(O.p(-5.9, 0.6, 8.4), O.p(5.9, 0.6, 8.4), O.p(0, 0.6, 11.6), O.p(0, 0.6, 11.6), O.n(0, 1), undefined, bl);
  for (const s of [-1, 1])
    T.quad(O.p(s * 6.1, 0.8, 8.3), O.p(0, 0.8, 11.8), O.p(0, -19.4, 11.8), O.p(s * 6.1, -19.4, 8.3), O.n(s * 0.5, 0, 0.86), undefined, te);
  O.caja(k, 5.6, 9.2, -5, -1.4, -4, 14.5, cr);
  O.caja(k, 5.3, 9.5, -5.3, -1.1, 10.2, 10.6, bl);
  O.arco(k, 5.6, 9.2, 10.6, 14.5, -1.3, 1.5, 11.2, 12.9, bl, 0.4);
  O.caja(k, 5.2, 9.6, -5.4, -1.0, 14.5, 15, bl);
  O.torno(k, 7.4, -3.2, 15, [[3.0, 0], [0.12, 5.2], [0.08, 7]], te, 4, Math.PI / 4);
  O.caja('metal', 6.95, 7.85, -3.25, -3.15, 21.3, 21.45, bl);
  for (let i = 0; i < 5; i++)
    O.caja(k, -4 - i * 0.3, 4 + i * 0.3, 0.1, 1.4 + i * 0.5, -4, 0.7 - i * 0.16, bl);
  const a = [268, 602];
  const b = [181, 642];
  const L = Math.hypot(a[0] - b[0], a[1] - b[1]);
  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2;
  const N = 8;
  const z0 = Math.min(alto(a[0], a[1]), alto(b[0], b[1]), alto(mx, my)) - 1;
  const z1 = Math.max(alto(mx, my) + 11.5, z0 + 13) - z0;
  const f = Math.atan2(b[0] - a[0] > 0 ? -(b[0] - a[0]) : a[0] - b[0], a[1] - b[1] > 0 ? a[1] - b[1] : b[1] - a[1]);
  void f;
  const F = Math.atan2(87, 40);
  for (const g of [F, F + Math.PI]) {
    O.en(mx, my, z0, g);
    if (g === F)
      O.solido(sol, 'viaducto', -L / 2, L / 2, -4.75, 4.75, 0, z1 + 1);
    for (let i = 0; i < N; i++) {
      const u0 = -L / 2 + i * L / N;
      O.arco(k, u0, u0 + L / N, 0, z1, 4.4, L / N - 2.6, 0.1, z1 - 6.6, pi, 8.8, false, true);
    }
    O.caja(k, -L / 2, L / 2, 4.4, 4.75, z1 - 0.5, z1, bl);
    O.baranda(k, -L / 2, L / 2, 4.4, z1, bl, 0.8);
  }
  O.caja(k, -L / 2, L / 2, -4.4, 4.4, z1 - 0.3, z1 + 0.02, rgb('#5b5c5e'));
}
/** Entrada y salida de boxes bien señaladas: cebra en el morro, líneas, flechas y «BOXES» en el carril, y un cartel de cara a la pista. Vale para cualquier circuito. */
export interface Boca {
  line: Q[];
  arrows: Q[];
  sign: {
    id: string;
    x: number;
    y: number;
    z: number;
  };
}
export function bocasBoxes(track: any, pit: any, alto: (x: number, y: number) => number, u: any, sol: Solids) {
  const G = new THREE.Group();
  const eje = track.points as Q[];
  const half = (track.trackWidthMeters || 12) / 2;
  const F = pit.fastLane as Q[];
  const w = (pit.fastLaneWidth ?? 4) / 2;
  const cP = pistaCerca(eje);
  const O = new Obra();
  const bocas: Boca[] = [];
  G.name = 'mundo-bocas';
  const sitios: {
    x: number;
    y: number;
  }[] = [];
  for (const sale of [false, true]) {
    const l: {
      x: number;
      y: number;
      s: number;
      a: number;
      d: number;
    }[] = [];
    let s = 0;
    for (let k = 0; k < F.length && s < 78; k++) {
      const i = sale ? F.length - 1 - k : k;
      const p = F[i];
      const a = F[Math.max(0, i - 1)];
      const b = F[Math.min(F.length - 1, i + 1)];
      if (k) {
        const o = F[sale ? i + 1 : i - 1];
        s += Math.hypot(p.x - o.x, p.y - o.y);
      }
      l.push({ x: p.x, y: p.y, s, a: Math.atan2(b.y - a.y, b.x - a.x), d: cP(p.x, p.y).d });
    }
    const en = (q: number) => {
      let j = l.findIndex(v => v.s >= q);
      if (j < 1)
        j = 1;
      const a = l[j - 1];
      const b = l[j];
      const t = (q - a.s) / ((b.s - a.s) || 1);
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, a: b.a };
    };
    const cL = pistaCerca(F);
    const aire = (v: Q & {
      d: number;
    }) => {
      const q = cP(v.x, v.y);
      const k = ((v.d + half - w) / 2) / (v.d || 1);
      return { x: q.x + (v.x - q.x) * k, y: q.y + (v.y - q.y) * k };
    };
    const m0 = l.find(v => v.d > half + w + 1.9) ?? l[Math.floor(l.length / 2)];
    const holgura = (v: Q & {
      d: number;
    }) => {
      const q = aire(v);
      return Math.min(cP(q.x, q.y).d - half, cL(q.x, q.y).d - w);
    };
    const m = l.filter(v => v.s >= m0.s && v.s < m0.s + 14).reduce((a, v) => (Math.min(2.2, holgura(v)) > Math.min(2.2, holgura(a)) + 0.02 ? v : a), m0);
    const c = cP(m.x, m.y);
    const nx = (m.x - c.x) / (c.d || 1);
    const ny = (m.y - c.y) / (c.d || 1);
    const /** Donde el carril va pegado a la pista no hay cuña: el cartel, al otro lado del carril. */ pegado = holgura(m) < 1.1;
    // El cartel va en el primer sitio libre: en la cuña o, si no cabe, por fuera del carril; nunca sobre la pista, el carril ni la zona de trabajo.
    const cabe = (x: number, y: number) => cP(x, y).d > half + 1.2 && cL(x, y).d > w + 1.25 && !(pit.serviceArea?.length > 2 && dentroP(pit.serviceArea.map((q: Q) => [q.x, q.y] as P), x, y));
    let puesto = { x: aire(m).x, y: aire(m).y, v: pegado ? 60 : 0 };
    if (pegado || !cabe(puesto.x, puesto.y))
      for (const v of l.filter(q => q.s >= m0.s && q.s < m0.s + 36))
        for (const [q, coste] of [[aire(v), 0], ...[1.5, 2.2, 3, 4].flatMap(o => [[{ x: v.x + nx * (w + o), y: v.y + ny * (w + o) }, 6 + o], [{ x: v.x - Math.sin(v.a) * (w + o), y: v.y + Math.cos(v.a) * (w + o) }, 7 + o], [{ x: v.x + Math.sin(v.a) * (w + o), y: v.y - Math.cos(v.a) * (w + o) }, 7 + o]])] as [Q, number][]) {
          const c0 = coste + (v.s - m0.s) * 0.35;
          if (c0 < puesto.v && cabe(q.x, q.y))
            puesto = { x: q.x, y: q.y, v: c0 };
        }
    const mx = puesto.x;
    const my = puesto.y;
    const S0 = m0.s;
    sitios.push({ x: mx, y: my });
    const xs = l.map(v => v.x);
    const ys = l.map(v => v.y);
    const X0 = Math.min(...xs) - 9;
    const X1 = Math.max(...xs) + 9;
    const Y0 = Math.min(...ys) - 9;
    const Y1 = Math.max(...ys) + 9;
    tapiz(X0, Y0, X1, Y1, g => {
      const linea = (off: number, a: number, b: number, an: number, col: string, tr: number[] = []) => {
        g.setLineDash(tr);
        g.strokeStyle = col;
        g.lineWidth = an;
        g.beginPath();
        let ya = false;
        for (const v of l) {
          if (v.s < a || v.s > b)
            continue;
          const x = v.x - Math.sin(v.a) * off;
          const y = v.y + Math.cos(v.a) * off;
          if (ya)
            g.lineTo(x, y);
          else {
            g.moveTo(x, y);
            ya = true;
          }
        }
        g.stroke();
        g.setLineDash([]);
      };
      linea(0, 0, 78, 2 * w - 0.1, 'rgba(74,86,104,.55)');
      for (const e of [-1, 1])
        linea(e * (w - 0.16), 0, 78, 0.24, '#f4f4f1');
      // Cebra en la cuña que separa la pista del carril.
      g.save();
      g.beginPath();
      for (const v of l)
        if (v.s <= S0 + 1) {
          const q = cP(v.x, v.y);
          const dx = (v.x - q.x) / (q.d || 1);
          const dy = (v.y - q.y) / (q.d || 1);
          if (q.d > half + w) {
            g.moveTo(q.x + dx * half, q.y + dy * half);
            g.lineTo(v.x - dx * w, v.y - dy * w);
          }
        }
      g.strokeStyle = '#f4f4f1';
      g.lineWidth = 0.55;
      g.setLineDash([]);
      g.stroke();
      g.restore();
      const pinta = (q: number, fn: () => void) => {
        const p = en(q);
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.a + Math.PI / 2);
        fn();
        g.restore();
      };
      const flecha = () => {
        g.fillStyle = '#f4f4f1';
        g.beginPath();
        g.moveTo(0, -3.2);
        g.lineTo(0.85, -1.1);
        g.lineTo(0.26, -1.1);
        g.lineTo(0.26, 2.6);
        g.lineTo(-0.26, 2.6);
        g.lineTo(-0.26, -1.1);
        g.lineTo(-0.85, -1.1);
        g.closePath();
        g.fill();
      };
      for (const q of sale ? [12, 34, 56] : [9, 40, 64])
        pinta(q, flecha);
      if (!sale)
        pinta(25, () => {
          g.scale(1, 2.6);
          g.fillStyle = '#f4f4f1';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.font = '700 1.15px Arial, sans-serif';
          g.fillText('BOXES', 0, 0, 2 * w - 0.8);
        });
    }, eje, 2 * half - 0.2, alto, G, sale ? 'salida-boxes' : 'entrada-boxes', 0.06, 0.07);
    // Cartel en el morro, de cara a quien llega.
    const z = alto(mx, my);
    const f = m.a + Math.PI;
    const adentro = Math.sign(-Math.sin(m.a) * nx + Math.cos(m.a) * ny) || 1;
    O.en(mx, my, z, f);
    {
      const id = sale ? 'cartel-salida-boxes' : 'cartel-entrada-boxes';
      sol.round('cartel', mx, my, 0.12, z, z + 2.55, `${id}-poste`);
      sol.box('cartel', mx, my, f + Math.PI / 2, 1.76, 0.1, z + 2.55, z + 4.75, id);
      const recta = l.map(v => ({ x: v.x - Math.sin(v.a) * (w - 0.16), y: v.y + Math.cos(v.a) * (w - 0.16) }));
      bocas.push({ line: recta, arrows: (sale ? [12, 34, 56] : [9, 40, 64]).map(q => ({ x: en(q).x, y: en(q).y })), sign: { id, x: mx, y: my, z: z + 3.65 } });
    }
    O.torno('metal', 0, -0.2, 0, [[0.09, 0], [0.07, 4.6]], rgb('#c9ced2'), 8);
    O.caja('metal', -0.88, 0.88, -0.16, -0.08, 2.55, 4.75, rgb('#1c2024'));
    const tx = lienzo(512, 640, g => {
      g.fillStyle = sale ? '#14803c' : '#1b4fa8';
      g.fillRect(0, 0, 512, 640);
      g.strokeStyle = '#fff';
      g.lineWidth = 16;
      g.strokeRect(14, 14, 484, 612);
      g.fillStyle = '#fff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 128px Arial, sans-serif';
      g.fillText(sale ? 'SALIDA' : 'BOXES', 256, 120, 440);
      if (sale) {
        g.font = '700 110px Arial, sans-serif';
        g.fillText('BOXES', 256, 250, 440);
      }
      g.save();
      g.translate(256, sale ? 460 : 420);
      g.rotate(adentro * (sale ? -0.6 : 0.6));
      g.beginPath();
      g.moveTo(0, -150);
      g.lineTo(100, -30);
      g.lineTo(38, -30);
      g.lineTo(38, 130);
      g.lineTo(-38, 130);
      g.lineTo(-38, -30);
      g.lineTo(-100, -30);
      g.closePath();
      g.fill();
      g.restore();
    });
    const T = new Tira();
    T.quad(O.p(0.8, -0.06, 2.62), O.p(-0.8, -0.06, 2.62), O.p(-0.8, -0.06, 4.68), O.p(0.8, -0.06, 4.68), O.n(0, 1), [0, 0, 1, 0, 1, 1, 0, 1]);
    const me = new THREE.Mesh(T.geo(), new THREE.MeshBasicMaterial({ map: tx, side: THREE.DoubleSide, color: new THREE.Color(0.86, 0.86, 0.86) }));
    me.name = 'mundo-cartel-boxes';
    G.add(me);
  }
  O.mallas({ metal: propia(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.3 }), u, 0.2) }, G, 'bocas');
  return { grupo: G, sitios, bocas };
}
/** Todo junto. Se llama antes de plantar los árboles (añade los suyos) y devuelve el público de más. */
export function* lugares(e: {
  sol: Solids;
  detalle: QualityLevel;
  track: any;
  alto: (x: number, y: number) => number;
  mar: P[];
  tierra: (x: number, y: number) => boolean;
  nivel: number;
  u: any;
  escape: P[] | null;
  libre: (x: number, y: number, r: number) => boolean;
  arboles: [
    number,
    number,
    number
  ][];
  calles: {
    k: string;
    w: number;
    p: P[];
  }[];
  boxes: Girados;
}) {
  const G = new THREE.Group();
  const eje = e.track.points as Q[];
  const half = (e.track.trackWidthMeters || 12) / 2;
  const cerca = pistaCerca(eje);
  const { u, nivel, alto, sol } = e;
  G.name = 'mundo-lugares';
  const F = flota(e.mar, e.tierra, eje);
  yield;
  const B = barcos(F.barcos, F.pant, nivel, u, G, sol, e.detalle);
  const O = B.O;
  casino(O, alto(CASINO.x + Math.cos(CASINO.f) * 3, CASINO.y + Math.sin(CASINO.f) * 3), G);
  plaza(O, alto, cerca, e.libre, G, u, e.arboles);
  piscina(O, alto(264, 912), G, u);
  O.solido(sol, 'trampolines', -32.4, -24.2, -6.8, 3.4, 0, 12.5);
  paseo(O, e.boxes, alto);
  cajones(e.boxes, eje, alto, G, undefined, false, u.uRelieve);
  {
    const z = Math.max(nivel + 0.8, alto(746, 608));
    yachtClub(O, z);
    // Cubiertas retranqueadas: una caja por planta.
    for (let k = 0; k < 6; k++)
      O.solido(sol, 'edificio', -80 + k * k * 1.1 + k * 2.4, 78 - k * 6.5, -9.4 + k * 0.5, 10.4 - k * 1.25, k * 3.9, (k + 1) * 3.9 + 1);
  }
  yield;
  for (const [x, y, c] of [[1066, 730, '#b3202b'], [690, 778, '#2c7a4b']] as [number, number, string][]) {
    faro(O, x, y, nivel + 0.9, c);
    sol.round('faro', x, y, 2.3, nivel + 0.9, nivel + 13.5);
  }
  {
    const p = eje[Math.floor(2350 / e.track.lapLengthMeters * eje.length)];
    const c = cerca(p.x, p.y);
    const x = p.x - c.ty * 13;
    const y = p.y + c.tx * 13;
    quiosco(O, x, y, alto(x, y), Math.atan2(-c.tx, c.ty), G);
    O.solido(sol, 'quiosco', -3.5, 3.5, -2.1, 3.4, 0, 5);
  }
  if (e.escape)
    chicane(eje, alto, half, e.escape, G);
  suelosPlaza(eje, alto, half, G);
  devota(O, alto, sol);
  rotulos(O, eje, e.track.lapLengthMeters, half, alto, G);
  yield;
  const nCoches = aparcados(e.calles, alto, cerca, e.libre, u, G, sol, e.detalle === 'alto' ? 420 : e.detalle === 'medio' ? 200 : 70);
  {
    const q = eje[Math.floor(2893 / e.track.lapLengthMeters * eje.length)];
    void q;
  }
  const st = { vertexColors: true, side: THREE.DoubleSide };
  O.mallas({ piedra: propia(new THREE.MeshStandardMaterial({ ...st, roughness: 0.85 }), u, 0.3), vidrio: barniz({ ...st, roughness: 0.1 }, u, 0.14), metal: propia(new THREE.MeshStandardMaterial({ ...st, roughness: 0.45, metalness: 0.35 }), u, 0.2), claro: new THREE.MeshBasicMaterial({ ...st }), agua: barniz({ ...st, roughness: 0.08 }, u, 0.05), cesped: new THREE.MeshLambertMaterial(st), flores: new THREE.MeshLambertMaterial(st), lona: propia(new THREE.MeshStandardMaterial({ ...st, roughness: 0.9 }), u, 0.3) }, G, 'lugar');
  void luzMat;
  return { grupo: G, info: { barcos: F.barcos.length, amarrados: F.barcos.filter(b => b.x < 860 && b.L > 12).length, triBarcos: B.tri, aparcados: nCoches }, gente: abordo(F.barcos, nivel) };
}
