// [MC] las piezas que eran cajas. Guardarraíl de tres bandas con postes y valla, TecPro por bloques, muros
// de contención de piedra, vallas publicitarias con su estructura, grúas de celosía y los monumentos de noche.
import type { QualityLevel } from '../../settings/quality';
import * as THREE from 'three';
import { getPitLaneGeometry } from '../../utils/pitLaneGeometry';
import type { Solids } from './solids';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
type Q = {
  x: number;
  y: number;
};
export class Tira {
  v: number[] = [];
  n: number[] = [];
  uv: number[] = [];
  c: number[] = [];
  quad(a: number[], b: number[], c: number[], d: number[], n: number[], uv = [0, 0, 1, 0, 1, 1, 0, 1], col = [1, 1, 1]) {
    const w = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
    const del = w[0] * n[0] + w[1] * n[1] + w[2] * n[2] >= 0;
    const P = del ? [a, b, c, a, c, d] : [a, c, b, a, d, c];
    const U = del ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
    for (let i = 0; i < 6; i++) {
      this.v.push(...P[i]);
      this.n.push(...n);
      this.uv.push(uv[U[i] * 2], uv[U[i] * 2 + 1]);
      this.c.push(...col);
    }
  }
  geo() {
    const g = new THREE.BufferGeometry();
    const f = (k: string, a: number[], s: number) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, s));
    f('position', this.v, 3);
    f('normal', this.n, 3);
    f('uv', this.uv, 2);
    f('color', this.c, 3);
    return g;
  }
}
/** Textura pintada por código. Sin navegador (pruebas), vacía. */
export const lienzo = (w: number, h: number, fn: (g: CanvasRenderingContext2D) => void, color = true): THREE.Texture => {
  if (typeof document === 'undefined')
    return new THREE.Texture();
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  fn(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.userData.once = true;
  if (color)
    t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
/** Barra entre dos puntos, para celosías. */
export function barras(l: [
  number[],
  number[],
  number
][], col: string) {
  const pos: number[] = [];
  const nor: number[] = [];
  const M = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  for (const [a, b, r] of l) {
    const A = new THREE.Vector3(...a);
    const B = new THREE.Vector3(...b);
    const d = B.clone().sub(A);
    const L = d.length();
    const g = new THREE.CylinderGeometry(r, r, L, 5, 1, true).toNonIndexed();
    q.setFromUnitVectors(up, d.normalize());
    M.compose(A.add(B).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(M);
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: col, roughness: 0.55, metalness: 0.35 }));
}
export function piezas(e: {
  sol: Solids;
  carteles: THREE.Texture[];
  detalle: QualityLevel;
  track: any;
  id: string;
  ground: (x: number, y: number) => number;
  sc: any;
  items: any[];
  ed: any; /** Junto a la boca de boxes la valla alta estorba: ahí solo va el guardarraíl. */
  bajo?: Q[];
}) {
  const sinValla = (x: number, y: number) => (e.bajo ?? []).some(q => (q.x - x) ** 2 + (q.y - y) ** 2 < 30 * 30);
  const { sol, id, sc, items, ed, carteles } = e;
  const grupo = new THREE.Group();
  const luces: ((n: boolean) => void)[] = [];
  const info: Record<string, number> = {};
  grupo.name = 'mundo-piezas';
  const g0 = e.ground;
  const M = new THREE.Object3D();
  const mete = (o: THREE.Object3D, n: string, sombra = true) => {
    o.name = `mundo-${n}`;
    o.traverse(q => {
      q.castShadow = sombra;
      q.receiveShadow = true;
    });
    grupo.add(o);
    return o;
  };
  if (id === 'monaco') {
    // Perfil de la banda en W (fuera, alto) y sus normales; tres bandas apiladas.
    const W: [
      number,
      number
    ][] = e.detalle === 'bajo' ? [[0.00, 0.00], [0.075, 0.15], [0.00, 0.30]] : e.detalle === 'medio' ? [[0.00, 0.00], [0.075, 0.07], [0.012, 0.15], [0.075, 0.23], [0.00, 0.30]]
      : [[0.00, 0.00], [0.075, 0.045], [0.075, 0.095], [0.012, 0.135], [0.012, 0.165], [0.075, 0.205], [0.075, 0.255], [0.00, 0.30]];
    const banda = new Tira();
    const postes: number[][] = [];
    const malla = new Tira();
    const mastiles: number[][] = [];
    const cables = new Tira();
    const hormigon = new Tira();
    // La valla se abre donde cruza el carril de boxes.
    const carril = getPitLaneGeometry(e.track).fastLane as Q[];
    for (const b of sc.barriers as {
      kind: string;
      points: Q[];
      width: number;
    }[]) {
      if (b.kind === 'tecpro')
        continue;
      const pts: Q[] = [];
      b.points.forEach((p, i) => {
        const q = b.points[i + 1];
        pts.push(p);
        if (q) {
          const l = Math.hypot(q.x - p.x, q.y - p.y);
          const n = Math.ceil(l / 4);
          for (let k = 1; k < n; k++)
            pts.push({ x: p.x + (q.x - p.x) * k / n, y: p.y + (q.y - p.y) * k / n });
        }
      });
      const nrm = pts.map((p, i) => {
        const a = pts[Math.max(0, i - 1)];
        const c = pts[Math.min(pts.length - 1, i + 1)];
        const l = Math.hypot(c.x - a.x, c.y - a.y) || 1;
        return [-(c.y - a.y) / l, (c.x - a.x) / l];
      });
      const h = pts.map(p => g0(p.x, p.y));
      let run = 0;
      let sig = 0;
      // ¿De qué lado queda la pista? La banda mira hacia ella.
      const eje = e.track.points as Q[];
      const mid = pts[Math.floor(pts.length / 2)];
      const nm = nrm[Math.floor(pts.length / 2)];
      let best = eje[0];
      let bd = Infinity;
      for (const q of eje) {
        const d = (q.x - mid.x) ** 2 + (q.y - mid.y) ** 2;
        if (d < bd) {
          bd = d;
          best = q;
        }
      }
      const lado = (best.x - mid.x) * nm[0] + (best.y - mid.y) * nm[1] > 0 ? 1 : -1;
      for (let i = 0; i + 1 < pts.length; i++) {
        const p = pts[i];
        const q = pts[i + 1];
        const l = Math.hypot(q.x - p.x, q.y - p.y);
        if (l < 0.02)
          continue;
        if (carril.some(c => (c.x - (p.x + q.x) / 2) ** 2 + (c.y - (p.y + q.y) / 2) ** 2 < 12)) {
          run += l;
          sig = Math.max(sig, run);
          continue;
        }
        sol.wall('barrera', p, q, 0.3, Math.min(h[i], h[i + 1]), Math.max(h[i], h[i + 1]) + 1.1);
        const at = (k: number, f: number, y: number) => [pts[k].x + nrm[k][0] * f * lado, h[k] + y, pts[k].y + nrm[k][1] * f * lado];
        const n = [nrm[i][0] * lado, 0, nrm[i][1] * lado];
        if (b.kind === 'concrete') {
          const w = 0.22;
          hormigon.quad(at(i, w, 0), at(i + 1, w, 0), at(i + 1, w * 0.55, 1.05), at(i, w * 0.55, 1.05), [n[0], 0.2, n[2]], [run / 4, 0, (run + l) / 4, 0, (run + l) / 4, 1, run / 4, 1]);
          hormigon.quad(at(i, -w, 0), at(i + 1, -w, 0), at(i + 1, -w * 0.55, 1.05), at(i, -w * 0.55, 1.05), [-n[0], 0.2, -n[2]], [run / 4, 0, (run + l) / 4, 0, (run + l) / 4, 1, run / 4, 1]);
          hormigon.quad(at(i, w * 0.55, 1.05), at(i + 1, w * 0.55, 1.05), at(i + 1, -w * 0.55, 1.05), at(i, -w * 0.55, 1.05), [0, 1, 0], [run / 4, 0.9, (run + l) / 4, 0.9, (run + l) / 4, 1, run / 4, 1]);
        }
        else
          for (let r = 0; r < 3; r++)
            for (let k = 0; k + 1 < W.length; k++) {
              const [f0, y0] = W[k];
              const [f1, y1] = W[k + 1];
              const s = 0.10 + r * 0.33;
              const dx = y1 - y0;
              const dy = -(f1 - f0);
              const L = Math.hypot(dx, dy);
              banda.quad(at(i, 0.06 + f0, s + y0), at(i + 1, 0.06 + f0, s + y0), at(i + 1, 0.06 + f1, s + y1), at(i, 0.06 + f1, s + y1), [n[0] * dx / L, dy / L, n[2] * dx / L], [run / 4, 0, (run + l) / 4, 0, (run + l) / 4, 1, run / 4, 1]);
            }
        while (sig < run + l) {
          const t = (sig - run) / l;
          const x = p.x + (q.x - p.x) * t;
          const y = p.y + (q.y - p.y) * t;
          const z = h[i] + (h[i + 1] - h[i]) * t;
          const an = Math.atan2(n[2], n[0]);
          if (b.kind !== 'concrete' && (e.detalle !== 'bajo' || Math.round(sig / 2) % 2 === 0))
            postes.push([x, z, y, an]);
          if (Math.round(sig / 2) % 2 === 0 && !sinValla(x, y))
            mastiles.push([x - n[0] * 0.20, z, y - n[2] * 0.20, an]);
          sig += 2;
        }
        if (sinValla((p.x + q.x) / 2, (p.y + q.y) / 2)) {
          run += l;
          continue;
        }
        sol.wall('valla', p, q, 0.1, Math.min(h[i], h[i + 1]) + 1, Math.max(h[i], h[i + 1]) + 3.75);
        const f = -0.20;
        const u0 = run / 0.4;
        const u1 = (run + l) / 0.4;
        const nn = n;
        malla.quad(at(i, f, 1.0), at(i + 1, f, 1.0), at(i + 1, f, 3.1), at(i, f, 3.1), nn, [u0, 0, u1, 0, u1, 5.25, u0, 5.25]);
        malla.quad(at(i, f, 3.1), at(i + 1, f, 3.1), at(i + 1, f + 0.55, 3.75), at(i, f + 0.55, 3.75), nn, [u0, 0, u1, 0, u1, 2.1, u0, 2.1]);
        for (const y of [1.0, 1.7, 2.4, 3.1])
          cables.quad(at(i, f + 0.015, y - 0.012), at(i + 1, f + 0.015, y - 0.012), at(i + 1, f + 0.015, y + 0.012), at(i, f + 0.015, y + 0.012), n);
        run += l;
      }
    }
    const zinc = lienzo(256, 64, g => {
      g.fillStyle = '#b6bdc4';
      g.fillRect(0, 0, 256, 64);
      for (let i = 0; i < 260; i++) {
        g.fillStyle = `rgba(${Math.random() < 0.5 ? '70,78,86' : '232,238,242'},${0.05 + Math.random() * 0.13})`;
        g.fillRect(Math.random() * 256, Math.random() * 64, 4 + Math.random() * 50, 1 + Math.random() * 3);
      }
      g.fillStyle = 'rgba(40,44,50,.75)';
      g.fillRect(0, 0, 2, 64);
      for (const y of [10, 32, 54])
        for (const x of [6, 14]) {
          g.beginPath();
          g.arc(x, y, 2, 0, 7);
          g.fill();
        }
    });
    const mz = new THREE.MeshStandardMaterial({ map: zinc, roughness: 0.42, metalness: 0.55, side: THREE.DoubleSide });
    const mp = new THREE.MeshStandardMaterial({ color: '#7d858c', roughness: 0.5, metalness: 0.5 });
    const rej = lienzo(128, 128, g => {
      g.clearRect(0, 0, 128, 128);
      g.strokeStyle = 'rgba(196,202,206,1)';
      g.lineWidth = 2.6;
      for (let k = 0; k <= 8; k++) {
        g.beginPath();
        g.moveTo(k * 16, 0);
        g.lineTo(k * 16, 128);
        g.moveTo(0, k * 16);
        g.lineTo(128, k * 16);
        g.stroke();
      }
    });
    mete(new THREE.Mesh(banda.geo(), mz), 'guardarrail');
    mete(new THREE.Mesh(hormigon.geo(), new THREE.MeshStandardMaterial({ color: '#b9b5ac', map: lienzo(256, 128, g => {
        g.fillStyle = '#c9c5bc';
        g.fillRect(0, 0, 256, 128);
        for (let i = 0; i < 700; i++) {
          g.fillStyle = `rgba(${Math.random() < 0.6 ? '60,58,54' : '240,238,230'},${Math.random() * 0.08})`;
          const s = 2 + Math.random() * 18;
          g.fillRect(Math.random() * 256, Math.random() * 128, s, s * Math.random() * 3);
        }
        g.fillStyle = 'rgba(30,30,30,.6)';
        g.fillRect(0, 0, 3, 128);
      }), roughness: 0.92 })), 'murete');
    const mm = mete(new THREE.Mesh(malla.geo(), new THREE.MeshStandardMaterial({ map: rej, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.4 })), 'malla', false);
    mm.renderOrder = 3;
    mete(new THREE.Mesh(cables.geo(), new THREE.MeshStandardMaterial({ color: '#aab0b5', side: THREE.DoubleSide, roughness: 0.4, metalness: 0.6 })), 'cables', false);
    const poste = new THREE.BoxGeometry(0.11, 1.12, 0.07).translate(0, 0.56, 0);
    const mast = new THREE.CylinderGeometry(0.038, 0.045, 3.1, 7).translate(0, 1.55, 0);
    const codo = new THREE.CylinderGeometry(0.03, 0.036, 0.86, 7).translate(0, 0.43, 0).rotateZ(-0.70).translate(0, 3.08, 0);
    for (const [geo, l, n] of [[poste, postes, 'postes'], [mast, mastiles, 'mastiles'], [codo, mastiles, 'codos']] as [
      THREE.BufferGeometry,
      number[][],
      string
    ][]) {
      const im = new THREE.InstancedMesh(geo, mp, l.length);
      l.forEach((p, i) => {
        M.position.set(p[0], p[1], p[2]);
        M.rotation.set(0, -p[3], 0);
        M.scale.setScalar(1);
        M.updateMatrix();
        im.setMatrixAt(i, M.matrix);
      });
      im.computeBoundingSphere();
      mete(im, n);
    }
    info.postes = postes.length;
    // Anuncios sobre el guardarraíl, por tramos de 24 m, y TecPro a la altura del suelo (hoy quedan enterradas).
    const tec = (sc.barriers as any[]).filter(b => b.kind === 'tecpro');
    const bloque = new RoundedBoxGeometry(1.46, 1.15, 0.62, 3, 0.09).translate(0, 0.58, 0);
    const lista: [
      number,
      number,
      number,
      number,
      number
    ][] = [];
    tec.forEach((b, j) => {
      let run = 0;
      let sig = 0.75;
      const faja = new Tira();
      for (let i = 0; i + 1 < b.points.length; i++) {
        const p = b.points[i];
        const q = b.points[i + 1];
        const l = Math.hypot(q.x - p.x, q.y - p.y);
        if (l < 0.01)
          continue;
        while (sig < run + l) {
          const t = (sig - run) / l;
          lista.push([p.x + (q.x - p.x) * t, g0(p.x + (q.x - p.x) * t, p.y + (q.y - p.y) * t), p.y + (q.y - p.y) * t, Math.atan2(q.y - p.y, q.x - p.x), lista.length]);
          sig += 1.5;
        }
        const nx = -(q.y - p.y) / l * 0.335;
        const ny = (q.x - p.x) / l * 0.335;
        const za = g0(p.x, p.y);
        const zb = g0(q.x, q.y);
        sol.wall('tecpro', p, q, 0.66, Math.min(za, zb), Math.max(za, zb) + 1.15);
        for (const s of [1, -1]) {
          const a = [p.x + nx * s, za + 0.22, p.y + ny * s];
          const c = [q.x + nx * s, zb + 0.22, q.y + ny * s];
          const u = [run / 5 * s, 0, (run + l) / 5 * s, 0, (run + l) / 5 * s, 1, run / 5 * s, 1];
          faja.quad(a, c, [c[0], zb + 0.94, c[2]], [a[0], za + 0.94, a[2]], [nx * s, 0, ny * s], u);
        }
        run += l;
      }
      const t = carteles[j % Math.max(1, carteles.length)];
      if (t)
        mete(new THREE.Mesh(faja.geo(), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.6 })), 'faja');
    });
    const im = new THREE.InstancedMesh(bloque, new THREE.MeshStandardMaterial({ roughness: 0.55 }), lista.length);
    const c = new THREE.Color();
    lista.forEach((p, i) => {
      M.position.set(p[0], p[1], p[2]);
      M.rotation.set(0, -p[3], 0);
      M.updateMatrix();
      im.setMatrixAt(i, M.matrix);
      im.setColorAt(i, c.set(i % 2 ? '#e9eaec' : '#2a4f9e'));
    });
    im.computeBoundingSphere();
    mete(im, 'tecpro');
    info.tecpro = lista.length;
    // Muros de contención: piedra con arcos ciegos los altos y mampostería los bajos, con albardilla.
    const pos: number[] = [];
    const nor: number[] = [];
    const uv: number[] = [];
    const co: number[] = [];
    const cel: number[] = [];
    const ac: number[] = [];
    const ta: number[] = [];
    const C = new THREE.Color('#e2d6bd');
    const cara = (a: number[], b: number[], y0: number, y1: number, n: number[], capa: number, esc: number) => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const P = [[a[0], y0, a[1], 0, 0], [b[0], y0, b[1], l / esc, 0], [b[0], y1, b[1], l / esc, (y1 - y0) / esc], [a[0], y1, a[1], 0, (y1 - y0) / esc]];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const p = P[k];
        pos.push(p[0], p[1], p[2]);
        nor.push(...n);
        uv.push(p[3] + a[0] * 0, p[4]);
        co.push(C.r, C.g, C.b);
        cel.push(capa, -1, -1, y0 - 3);
        ac.push(0, 0, 0);
        ta.push(esc, esc, 0);
      }
    };
    for (const it of items.filter(i => i.model === 'muro-piedra')) {
      const cs = Math.cos(it.heading);
      const sn = Math.sin(it.heading);
      const l = it.length / 2 + 0.1;
      const w = it.width / 2;
      const z = g0(it.x, it.y) - 0.4;
      const H = z + it.height + 0.4;
      sol.box('muro', it.x, it.y, it.heading, it.length, it.width, z, H);
      const p = (u: number, v: number) => [it.x + u * cs - v * sn, it.y + u * sn + v * cs];
      const capa = it.height > 5.2 ? 31 : 30;
      const esc = capa === 31 ? Math.max(4.6, it.height / Math.max(1, Math.round(it.height / 5.2))) : 3.3;
      for (const s of [1, -1]) {
        const A = p(-l * s, w * s);
        const B = p(l * s, w * s);
        cara(s > 0 ? B : B, s > 0 ? A : A, z, H, [-sn * s, 0, cs * s], capa, esc);
      }
      const A = p(-l, w + 0.12);
      const B = p(l, w + 0.12);
      const D = p(l, -w - 0.12);
      const E = p(-l, -w - 0.12);
      for (const [a, b, n] of [[A, B, [-sn, 0, cs]], [D, E, [sn, 0, -cs]]] as [
        number[],
        number[],
        number[]
      ][])
        cara(a, b, H, H + 0.22, n, 12, 3.3);
      const T = [A, B, D, E].map(q => [q[0], H + 0.22, q[1]]);
      for (const k of [0, 1, 2, 0, 2, 3]) {
        pos.push(...T[k]);
        nor.push(0, 1, 0);
        uv.push(T[k][0] / 3.3 + 500, T[k][2] / 3.3 + 500);
        co.push(C.r, C.g, C.b);
        cel.push(12, -1, -1, H);
        ac.push(0, 0, 0);
        ta.push(3.3, 3.3, 0);
      }
    }
    const g = new THREE.BufferGeometry();
    for (const [n, v, k] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', co, 3], ['aCel', cel, 4], ['aAcento', ac, 3], ['aTam', ta, 3]] as [
      string,
      number[],
      number
    ][])
      g.setAttribute(n, new THREE.Float32BufferAttribute(v, k));
    mete(new THREE.Mesh(g, ed.materiales.matMuelle), 'contencion');
  }
  // Vallas publicitarias: marco, patas de celosía y la imagen a su proporción, encendida de noche.
  const vallas = items.filter(i => i.model === 'billboard');
  vallas.forEach((it, j) => {
    const G = new THREE.Group();
    const w = it.length;
    const h = Math.min(it.height * 0.55, w * 0.42);
    const y = it.height - h;
    const zv = g0(it.x, it.y);
    sol.box('cartel', it.x, it.y, it.heading, w + 0.3, 0.4, zv + y, zv + it.height);
    for (const s of [-1, 1])
      sol.box('cartel', it.x + Math.cos(it.heading) * w * 0.34 * s, it.y + Math.sin(it.heading) * w * 0.34 * s, it.heading, 0.5, 0.5, zv, zv + y);
    const t = carteles[(j * 5 + 2) % Math.max(1, carteles.length)];
    const marco = new THREE.Mesh(new RoundedBoxGeometry(w + 0.3, h + 0.3, 0.34, 2, 0.06), new THREE.MeshStandardMaterial({ color: '#202428', roughness: 0.5, metalness: 0.4 }));
    marco.position.y = y + h / 2;
    G.add(marco);
    if (t) {
      const tt = t.clone();
      tt.wrapS = THREE.RepeatWrapping;
      tt.repeat.set(1, 1);
      tt.needsUpdate = true;
      const m = new THREE.MeshBasicMaterial({ map: tt });
      luces.push(n => m.color.setScalar(n ? 1.5 : 0.92));
      for (const s of [1, -1]) {
        const c = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
        c.position.set(0, y + h / 2, 0.18 * s);
        if (s < 0)
          c.rotation.y = Math.PI;
        G.add(c);
      }
    }
    const l: [
      number[],
      number[],
      number
    ][] = [];
    for (const x of [-w * 0.34, w * 0.34]) {
      for (const [a, b] of [[-0.22, -0.22], [0.22, -0.22], [0.22, 0.22], [-0.22, 0.22]])
        l.push([[x + a, 0, b], [x + a, y, b], 0.045]);
      for (let k = 0; k < y / 0.7; k++) {
        const s = k % 2 ? 1 : -1;
        l.push([[x - 0.22 * s, k * 0.7, -0.22], [x + 0.22 * s, Math.min(y, (k + 1) * 0.7), -0.22], 0.022], [[x - 0.22 * s, k * 0.7, 0.22], [x + 0.22 * s, Math.min(y, (k + 1) * 0.7), 0.22], 0.022]);
      }
    }
    G.add(barras(l, '#7c848b'));
    G.position.set(it.x, g0(it.x, it.y), it.y);
    G.rotation.y = -it.heading;
    mete(G, 'valla');
  });
  // Grúas torre de celosía.
  for (const it of items.filter(i => i.model === 'grua')) {
    const H = it.height;
    const l: [
      number[],
      number[],
      number
    ][] = [];
    const s = 0.8;
    const J = it.length;
    sol.box('grua', it.x, it.y, it.heading, 1.6, 1.6, g0(it.x, it.y), g0(it.x, it.y) + H);
    for (let k = 0; k < H / 1.6; k++) {
      const y0 = k * 1.6;
      const y1 = Math.min(H, y0 + 1.6);
      const c = [[-s, -s], [s, -s], [s, s], [-s, s]];
      c.forEach(([x, z], i) => {
        const [p, q] = c[(i + 1) % 4];
        l.push([[x, y0, z], [x, y1, z], 0.09], [[x, y0, z], [p, y1, q], 0.045], [[x, y1, z], [p, y1, q], 0.045]);
      });
    }
    for (let k = 0; k < J / 1.5; k++) {
      const x0 = -7 + k * 1.5;
      const x1 = x0 + 1.5;
      for (const z of [-0.6, 0.6])
        l.push([[x0, H, z], [x1, H, z], 0.07], [[x0, H, z], [(x0 + x1) / 2, H + 1.2, 0], 0.035], [[(x0 + x1) / 2, H + 1.2, 0], [x1, H, z], 0.035]);
      l.push([[x0, H, -0.6], [x0, H, 0.6], 0.035], [[x0 + 0.75, H + 1.2, 0], [x1 + 0.75, H + 1.2, 0], 0.07]);
    }
    l.push([[0, H, 0], [0, H + 6, 0], 0.16], [[0, H + 6, 0], [J * 0.62, H + 1.2, 0], 0.03], [[0, H + 6, 0], [-6.5, H + 1.2, 0], 0.03], [[J * 0.5, H, 0], [J * 0.5, H - 13, 0], 0.02]);
    const G = new THREE.Group();
    G.add(barras(l, '#e3b51f'));
    const cab = new THREE.Mesh(new RoundedBoxGeometry(1.6, 2, 1.4, 2, 0.1), new THREE.MeshStandardMaterial({ color: '#e8e4da', roughness: 0.4 }));
    cab.position.set(0.4, H - 1.2, 1.3);
    const lastre = new THREE.Mesh(new RoundedBoxGeometry(2.4, 1.8, 1.4, 2, 0.08), new THREE.MeshStandardMaterial({ color: '#9b978e', roughness: 0.95 }));
    lastre.position.set(-5.9, H - 0.6, 0);
    G.add(cab, lastre);
    G.position.set(it.x, g0(it.x, it.y), it.y);
    G.rotation.y = -it.heading;
    mete(G, 'grua');
  }
  return { grupo, info, luz(noche: boolean) {
      for (const l of luces)
        l(noche);
    } };
}
