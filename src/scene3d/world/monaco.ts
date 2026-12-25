// [MC] el terreno de la ciudad, los edificios reales pegados a la pista y la boca de boxes.
import * as THREE from 'three';
import type { Solids } from './solids';
import { Tira } from './pieces';
import type { Dato } from './data';
export type P = [
  number,
  number
];
export type Q = {
  x: number;
  y: number;
};
type V3 = number[];
export const suave = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const dentroP = (p: P[], x: number, y: number) => {
  let ok = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0])
      ok = !ok;
  return ok;
};
const area = (p: P[]) => p.reduce((s, q, i) => {
  const n = p[(i + 1) % p.length];
  return s + q[0] * n[1] - n[0] * q[1];
}, 0) / 2;
/** El punto de la pista más cercano: distancia, índice y rumbo. */
export function pistaCerca(eje: {
  x: number;
  y: number;
}[]) {
  const n = eje.length;
  const rej = new Map<string, number[]>();
  eje.forEach((q, i) => {
    const k = `${Math.floor(q.x / 40)},${Math.floor(q.y / 40)}`;
    (rej.get(k) ?? rej.set(k, []).get(k)!).push(i);
  });
  const mira = (l: number[], x: number, y: number, b: {
    d: number;
    i: number;
  }) => {
    for (const i of l) {
      const d = (eje[i].x - x) ** 2 + (eje[i].y - y) ** 2;
      if (d < b.d) {
        b.d = d;
        b.i = i;
      }
    }
  };
  const poco = eje.map((_, i) => i).filter(i => i % 5 === 0);
  return (x: number, y: number) => {
    const b = { d: Infinity, i: 0 };
    const I = Math.floor(x / 40);
    const J = Math.floor(y / 40);
    for (let p = -1; p <= 1; p++)
      for (let q = -1; q <= 1; q++)
        mira(rej.get(`${I + p},${J + q}`) ?? [], x, y, b);
    if (b.d > 1600)
      mira(poco, x, y, b);
    const a = eje[(b.i - 2 + n) % n];
    const c = eje[(b.i + 2) % n];
    const l = Math.hypot(c.x - a.x, c.y - a.y) || 1;
    return { d: Math.sqrt(b.d), i: b.i, tx: (c.x - a.x) / l, ty: (c.y - a.y) / l, x: eje[b.i].x, y: eje[b.i].y };
  };
}
/** El terreno de la ciudad: el del juego junto a la pista y, más allá, la ladera de verdad (sube hacia la montaña y nunca queda bajo el mar). */
export function ladera(eje: Q[], suelo: (x: number, y: number) => number, alto: (i: number) => number, mar: P[], nivel: number) {
  const cerca = pistaCerca(eje);
  const lazo = eje.filter((_, i) => i % 6 === 0).map(q => [q.x, q.y] as P);
  const ref = eje.map((q, i) => ({ x: q.x, y: q.y, z: alto(i) })).filter((_, i) => i % 14 === 0);
  const T = (x: number, y: number) => {
    const c = cerca(x, y);
    return { c, t: suave(34, 82, c.d) };
  };
  const cota = (x: number, y: number, ya?: ReturnType<typeof T>) => {
    const g = suelo(x, y);
    if (y > 1235 || (mar.length && dentroP(mar, x, y)))
      return g;
    const { c, t } = ya ?? T(x, y);
    if (dentroP(lazo, x, y))
      return Math.max(g, nivel + 0.8);
    if (t <= 0)
      return Math.max(g, nivel + 0.8);
    let s = 0;
    let w = 0;
    for (const r of ref) {
      const k = 1 / (((r.x - x) ** 2 + (r.y - y) ** 2) ** 1.5 + 1);
      s += r.z * k;
      w += k;
    }
    const dot = ((x - c.x) * -0.72 + (y - c.y) * -0.69) / (c.d || 1);
    const d0 = 46 + 130 * suave(600, 700, y);
    const sube = suave(-0.2, 0.55, dot) * 0.27 * Math.max(0, c.d - d0);
    return Math.max(nivel + 1, g * (1 - t) + Math.max(g, s / w + sube) * t);
  };
  return { cota, T, cerca, lazo };
}
/** La malla de ese terreno, solo donde se aparta del que ya dibuja el juego. */
export function mallaLadera(L: ReturnType<typeof ladera>, mar: P[], mat: THREE.Material, paso = 9) {
  const X0 = -460;
  const Y0 = -570;
  const X1 = 1330;
  const Y1 = 1240;
  const nx = Math.ceil((X1 - X0) / paso);
  const ny = Math.ceil((Y1 - Y0) / paso);
  const pos = new Float32Array((nx + 1) * (ny + 1) * 3);
  const ok = new Uint8Array((nx + 1) * (ny + 1));
  const idx: number[] = [];
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const k = j * (nx + 1) + i;
      const x = X0 + i * paso;
      const y = Y0 + j * paso;
      const a = L.T(x, y);
      const en = dentroP(mar, x, y);
      const h = L.cota(x, y, a);
      pos[k * 3] = x;
      pos[k * 3 + 1] = en ? h - 3 : h - 0.7 * (1 - a.t) - 0.04;
      pos[k * 3 + 2] = y;
      ok[k] = en ? 0 : a.t > 0 && !dentroP(L.lazo, x, y) ? 2 : 1;
    }
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i;
      const b = a + 1;
      const c = a + nx + 1;
      const d = c + 1;
      if (Math.max(ok[a], ok[b], ok[c], ok[d]) < 2 || Math.min(ok[a], ok[b], ok[c], ok[d]) < 1)
        continue;
      idx.push(a, c, b, b, c, d);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.name = 'mundo-ladera';
  m.receiveShadow = true;
  return m;
}
/** Corta un polígono por la recta que pasa por `o` y se queda con el lado hacia el que apunta `n`. */
function corta(p: P[], o: P, n: P): P[] {
  const f = (q: P) => (q[0] - o[0]) * n[0] + (q[1] - o[1]) * n[1];
  const r: P[] = [];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length];
    const u = f(a);
    const v = f(b);
    if (u >= 0)
      r.push(a);
    if (u * v < 0) {
      const t = u / (u - v);
      r.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  });
  return r;
}
/** Los edificios de verdad que rozan la pista del juego (es algo más ancha que la calle): se recorta o se aparta la fachada, no se tira el edificio. */
export function ajusta(datos: Dato[], eje: Q[], half: number, tunel: {
  a: number;
  b: number;
  techo: (i: number) => number;
}, mueve: Record<string, P>) {
  const cerca = pistaCerca(eje);
  const D = half + 5.3;
  const info = { recortados: 0, apartados: 0, sobre: 0, perdidos: [] as string[] };
  const enTunel = (i: number) => i >= tunel.a && i <= tunel.b;
  const out: Dato[] = [];
  for (const b0 of datos) {
    const mv = mueve[b0.o];
    const b: Dato = mv ? { ...b0, p: b0.p.map(q => [q[0] + mv[0], q[1] + mv[1]] as P) } : b0;
    let p = b.p;
    let peor = { d: Infinity, i: 0, x: 0, y: 0, tx: 0, ty: 0 };
    const bordes = (l: P[]) => {
      const o: P[] = [];
      l.forEach((a, i) => {
        const c = l[(i + 1) % l.length];
        const n = Math.max(1, Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / 4));
        for (let k = 0; k < n; k++)
          o.push([a[0] + (c[0] - a[0]) * k / n, a[1] + (c[1] - a[1]) * k / n]);
      });
      return o;
    };
    let techo = -Infinity;
    let fuera = false;
    for (const q of bordes(p)) {
      const c = cerca(q[0], q[1]);
      if (c.d < D + 3 && enTunel(c.i))
        techo = Math.max(techo, tunel.techo(c.i));
      else if (c.d < peor.d) {
        peor = c;
      }
    }
    for (let i = 0; i < eje.length; i += 3)
      if (dentroP(p, eje[i].x, eje[i].y)) {
        if (enTunel(i))
          techo = Math.max(techo, tunel.techo(i));
        else
          fuera = true;
      }
    if (techo > -Infinity) {
      out.push({ ...b, z: techo } as Dato);
      info.sobre++;
      continue;
    }
    if (peor.d >= D && !fuera) {
      out.push(b);
      continue;
    }
    if (fuera) {
      const n: P = [-peor.ty, peor.tx];
      const A = corta(p, [peor.x + n[0] * D, peor.y + n[1] * D], n);
      const B = corta(p, [peor.x - n[0] * D, peor.y - n[1] * D], [-n[0], -n[1]]);
      p = (A.length > 2 ? Math.abs(area(A)) : 0) > (B.length > 2 ? Math.abs(area(B)) : 0) ? A : B;
      info.recortados++;
    }
    else
      info.apartados++;
    // Lo que aún queda cerca se aparta punto a punto, siguiendo la curva de la pista.
    if (p.length > 2)
      p = bordes(p).map(q => {
        const c = cerca(q[0], q[1]);
        if (c.d >= D)
          return q;
        const l = c.d || 1;
        return [c.x + (q[0] - c.x) / l * D, c.y + (q[1] - c.y) / l * D] as P;
      });
    if (p.length < 3 || Math.abs(area(p)) < 24) {
      info.perdidos.push(b.n ?? b.o);
      continue;
    }
    out.push({ ...b, p });
  }
  return { datos: out, info };
}
/** La boca de boxes: el guardarraíl de la pista se abre donde sale y donde entra el carril, y la calle se cierra por fuera. */
export function abreBoxes(barreras: any[], pit: any, eje: Q[], half: number) {
  const F = pit.fastLane as Q[];
  const w = (pit.fastLaneWidth ?? 4) / 2;
  const cP = pistaCerca(eje);
  const cC = pistaCerca(F);
  const sep = half + w + 5.5;
  const morro: {
    x: number;
    y: number;
    a: number;
    lado: number;
  }[] = [];
  const quita = (p: Q) => {
    const c = cC(p.x, p.y);
    if (c.d < w + 2.2)
      return true;
    const d = cP(p.x, p.y).d;
    const dt = cP(F[c.i].x, F[c.i].y).d;
    return dt < sep && d + c.d < dt + 2.5;
  };
  const out: any[] = [];
  for (const b of barreras) {
    let run: Q[] = [];
    const pts: Q[] = [];
    b.points.forEach((p: Q, i: number) => {
      const q = b.points[i + 1];
      pts.push(p);
      if (q) {
        const n = Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 1.5);
        for (let k = 1; k < n; k++)
          pts.push({ x: p.x + (q.x - p.x) * k / n, y: p.y + (q.y - p.y) * k / n });
      }
    });
    const toca = pts.some(quita);
    if (!toca) {
      out.push(b);
      continue;
    }
    const cierra = () => {
      if (run.length > 2)
        out.push({ ...b, points: run });
      run = [];
    };
    pts.forEach((p, i) => {
      const q = quita(p);
      if (q)
        cierra();
      else
        run.push(p);
      const s = pts[i + 1];
      if (s && q !== quita(s)) {
        const v = q ? s : p;
        const o = q ? p : s;
        morro.push({ x: v.x, y: v.y, a: Math.atan2(o.y - v.y, o.x - v.x), lado: 1 });
      }
    });
    cierra();
  }
  // El morro donde se separan calle y pista, y el lado de fuera del carril hasta el edificio.
  const lados: Q[][] = [];
  for (const [de, paso] of [[0, 1], [F.length - 1, -1]] as [
    number,
    number
  ][]) {
    let s = 0;
    const l: Q[] = [];
    for (let j = de; j >= 0 && j < F.length && s < 62; j += paso) {
      const e = F[Math.min(F.length - 1, j + 1)];
      const f = F[Math.max(0, j - 1)];
      const L = Math.hypot(e.x - f.x, e.y - f.y) || 1;
      const c = cP(F[j].x, F[j].y);
      if (j !== de)
        s += Math.hypot(F[j].x - F[j - paso].x, F[j].y - F[j - paso].y);
      let nx = -(e.y - f.y) / L;
      let ny = (e.x - f.x) / L;
      if (nx * (F[j].x - c.x) + ny * (F[j].y - c.y) < 0) {
        nx = -nx;
        ny = -ny;
      }
      const x = F[j].x + nx * (w + 2.6);
      const y = F[j].y + ny * (w + 2.6);
      if (cP(x, y).d > half + 3.3 && cC(x, y).d > w + 2.2)
        l.push({ x, y });
    }
    if (l.length > 3)
      lados.push(l);
  }
  return { barreras: out, morro, lados };
}
/** Bloques, flechas y cartel del morro de boxes. */
export function morros(sol: Solids, l: {
  x: number;
  y: number;
  a: number;
  lado: number;
}[], alto: (x: number, y: number) => number) {
  const T = new Tira();
  const G = new THREE.Group();
  const col = (h: string) => {
    const c = new THREE.Color(h);
    return [c.r, c.g, c.b];
  };
  for (const m of l) {
    const c = Math.cos(m.a);
    const s = Math.sin(m.a);
    const pt = (u: number, v: number, y: number): V3 => [m.x + u * c - v * s, alto(m.x, m.y) + y, m.y + u * s + v * c];
    const caja = (u0: number, u1: number, v0: number, v1: number, y0: number, y1: number, k: V3) => {
      const n = (a: number, b: number) => [a * c - b * s, 0, a * s + b * c];
      T.quad(pt(u0, v0, y0), pt(u1, v0, y0), pt(u1, v0, y1), pt(u0, v0, y1), n(0, -1), undefined, k);
      T.quad(pt(u0, v1, y0), pt(u1, v1, y0), pt(u1, v1, y1), pt(u0, v1, y1), n(0, 1), undefined, k);
      T.quad(pt(u0, v0, y0), pt(u0, v1, y0), pt(u0, v1, y1), pt(u0, v0, y1), n(-1, 0), undefined, k);
      T.quad(pt(u1, v0, y0), pt(u1, v1, y0), pt(u1, v1, y1), pt(u1, v0, y1), n(1, 0), undefined, k);
      T.quad(pt(u0, v0, y1), pt(u1, v0, y1), pt(u1, v1, y1), pt(u0, v1, y1), [0, 1, 0], undefined, k);
    };
    const e = m.lado;
    sol.box('morro', m.x - c * e * 1.25, m.y - s * e * 1.25, m.a, 3.7, 1.1, alto(m.x, m.y), alto(m.x, m.y) + 1.1);
    for (let i = 0; i < 3; i++)
      caja(-e * i * 1.25 - 0.6, -e * i * 1.25 + 0.6, -0.55, 0.55, 0, 1.1, col(i % 2 ? '#e9eaec' : '#c4202c'));
  }
  const me = new THREE.Mesh(T.geo(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide }));
  me.castShadow = me.receiveShadow = true;
  me.name = 'mundo-morros';
  G.add(me);
  return G;
}
/** La Roca de verdad: el pie del cortado por el puerto, el cabo y la costa sur; dentro sube a la mesa del palacio y la ciudad vieja. */
export function mesaRoca(costa: P[][]) {
  const sur = [...(costa.find(c => Math.hypot(c[0][0] - 331, c[0][1] - 1511) < 6) ?? [])].reverse();
  const oeste = [...(costa.find(c => Math.hypot(c[0][0] + 18, c[0][1] - 1339) < 6) ?? [])];
  const R: P[] = [[-30, 1238], [60, 1222], [160, 1222], [250, 1243], [330, 1232], [400, 1212], [520, 1176], [640, 1138], [716, 1112], [762, 1126], [752, 1200], ...sur, ...oeste.slice().reverse(), [-40, 1290]].filter((q, i, l) => i === 0 || Math.hypot(q[0] - l[i - 1][0], q[1] - l[i - 1][1]) > 1) as P[];
  return (x: number, y: number) => {
    if (x < -60 || x > 800 || y < 1090 || y > 1540 || !dentroP(R, x, y))
      return 0;
    let d = Infinity;
    for (let i = 0; i < R.length; i++) {
      const a = R[i];
      const b = R[(i + 1) % R.length];
      const u = b[0] - a[0];
      const v = b[1] - a[1];
      const t = Math.min(1, Math.max(0, ((x - a[0]) * u + (y - a[1]) * v) / (u * u + v * v || 1)));
      d = Math.min(d, Math.hypot(x - a[0] - u * t, y - a[1] - v * t));
    }
    return d;
  };
}
export const ROCA = 48;
