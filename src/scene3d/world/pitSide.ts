// [MC] los boxes como son desde 2004. El edificio va entre la recta y el carril, da la espalda a la recta y los garajes miran al puerto.
import * as THREE from 'three';
import { pistaCerca } from './monaco';
import { Obra, tapiz } from './monacoPlaces';
import { boxFloor } from './surfaceDress';
type Q = {
  x: number;
  y: number;
};
const rgb = (h: string) => {
  const c = new THREE.Color(h);
  return [c.r, c.g, c.b];
};
const FONDO = 10;
const ALTO = 11;
const TRABAJO = 9.5;
/** Medidas sobre el carril de boxes de cualquier circuito: metros desde la entrada y separación con signo. R es el lado de los cajones. */
export function ejeBoxes(pit: any) {
  const F = pit.fastLane as Q[];
  const n = F.length;
  const S = [0];
  const cF = pistaCerca(F);
  for (let i = 1; i < n; i++)
    S.push(S[i - 1] + Math.hypot(F[i].x - F[i - 1].x, F[i].y - F[i - 1].y));
  const total = S[n - 1];
  const pos = (x: number, y: number) => {
    const i = cF(x, y).i;
    let b = { s: 0, d: 1e9, tx: 1, ty: 0 };
    for (const j of [i - 1, i]) {
      if (j < 0 || j + 1 >= n)
        continue;
      const p = F[j];
      const q = F[j + 1];
      const L = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const tx = (q.x - p.x) / L;
      const ty = (q.y - p.y) / L;
      const t = Math.min(L, Math.max(0, (x - p.x) * tx + (y - p.y) * ty));
      const dx = x - p.x - tx * t;
      const dy = y - p.y - ty * t;
      const d = Math.hypot(dx, dy);
      if (d < Math.abs(b.d))
        b = { s: S[j] + t, d: d * (Math.sign(-ty * dx + tx * dy) || 1), tx, ty };
    }
    return b;
  };
  const en = (s: number, d: number) => {
    const v = Math.min(total, Math.max(0, s));
    let j = 1;
    while (j < n - 1 && S[j] < v)
      j++;
    const p = F[j - 1];
    const q = F[j];
    const L = S[j] - S[j - 1] || 1;
    const t = (v - S[j - 1]) / L;
    const a = F[Math.max(0, j - 3)];
    const b = F[Math.min(n - 1, j + 2)];
    const M = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const tx = (b.x - a.x) / M;
    const ty = (b.y - a.y) / M;
    return { x: p.x + (q.x - p.x) * t - ty * d, y: p.y + (q.y - p.y) * t + tx * d, tx, ty };
  };
  const c = pit.boxes[0].center;
  return { pit, pos, en, total, R: Math.sign(pos(c.x, c.y).d) || 1 };
}
export type EjeBoxes = ReturnType<typeof ejeBoxes>;
/** Lado en el que se queda la recta de meta: el trozo de pista que no es el de la Piscina. */
export function giraBoxes(track: any, pit0: any) {
  const F = pit0.fastLane as Q[];
  const n = F.length;
  const S = [0];
  for (let i = 1; i < n; i++)
    S.push(S[i - 1] + Math.hypot(F[i].x - F[i - 1].x, F[i].y - F[i - 1].y));
  const total = S[n - 1];
  const cF = pistaCerca(F);
  const N = track.points.length;
  const recta = (track.points as Q[]).filter((_, i) => i / N > 0.88 || i / N < 0.04);
  const puerto = (track.points as Q[]).filter((_, i) => i / N > 0.72 && i / N < 0.87);
  const cR = pistaCerca(recta);
  const cP = pistaCerca(puerto);
  const { pos, en } = ejeBoxes(pit0);
  const m = en(total / 2, 0);
  const k = cR(m.x, m.y).i;
  const R = Math.sign(pos(recta[k].x, recta[k].y).d) || 1;
  const pts: Q[] = [];
  for (let s = 84; s <= 284; s += 3) {
    const q = en(s, R * (TRABAJO + 0.2 + FONDO / 2));
    if (cR(q.x, q.y).d > FONDO / 2 + 8.9)
      pts.push({ x: q.x, y: q.y });
    else if (pts.length)
      break;
  }
  const edificio = { points: pts, depth: FONDO, height: ALTO, front: -R, espalda: true };
  // Los cajones, los mecánicos y los coches se quedan donde los pone el juego: ya estaban entre la recta y el carril.
  return { pit: pit0, edificio, pos, en, R, total, hueco: (s: number) => {
      const q = en(s, 0);
      return cP(q.x, q.y).d;
    } };
}
export type Girados = ReturnType<typeof giraBoxes>;
/** La zona de trabajo nueva: asfalto claro hasta los garajes y el cajón de cada equipo con su nombre. */
export function cajones(b: EjeBoxes, eje: Q[], alto: (x: number, y: number) => number, G: THREE.Group, tramos: [
  number,
  number
][] = [[62, 134], [134, 208], [208, 300]], noche = false, map?: THREE.IUniform) {
  const T0 = tramos[0][0];
  const T1 = tramos[tramos.length - 1][1];
  for (const [s0, s1] of tramos) {
    const l: Q[] = [];
    for (let s = s0 - 2; s <= s1 + 2; s += 2)
      for (const d of [1, 11])
        l.push(b.en(s, b.R * d));
    const X = l.map(q => q.x);
    const Y = l.map(q => q.y);
    const floor = tapiz(Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y), g => {
      const franja = (d0: number, d1: number, a: number, z: number, col: string) => {
        g.fillStyle = col;
        g.beginPath();
        // Justo de `a` a `z`, y un poco más: a pasos de un metro se quedaba corto y dejaba un corte entre tramo y tramo.
        const N = Math.ceil(z - a);
        for (let i = 0; i <= N; i++) {
          const q = b.en(a + (z + 0.15 - a) * i / N, b.R * d0);
          if (!i)
            g.moveTo(q.x, q.y);
          else
            g.lineTo(q.x, q.y);
        }
        for (let i = N; i >= 0; i--) {
          const q = b.en(a + (z + 0.15 - a) * i / N, b.R * d1);
          g.lineTo(q.x, q.y);
        }
        g.closePath();
        g.fill();
      };
      const A = s0 === T0 ? s0 + 10 : s0;
      const Z = s1 === T1 ? s1 - 8 : s1;
      franja(noche ? 1.2 : 2.62, 9.9, A, Z, noche ? '#3d414b' : '#55585c');
      franja(8.7, 9.9, A, Z, noche ? '#72757c' : '#8e8e8a');
      // Rodadas finas, algo curvas, y manchas de goma y aceite: sin cantos rectos, que parecían las tablas de una tarima.
      g.lineCap = 'round';
      for (let k = 0; k < 520; k++) {
        const q = b.en(A + Math.random() * (Z - A), b.R * (2.9 + Math.random() * 5.5)), L = 1.2 + Math.random() * 5, tuerce = (Math.random() - 0.5) * 0.5;
        g.save();
        g.translate(q.x, q.y);
        g.rotate(Math.atan2(q.ty, q.tx) + (Math.random() - 0.5) * 0.09);
        if (k % 5) {
          g.strokeStyle = `rgba(20,20,23,${(0.03 + Math.random() * 0.07).toFixed(3)})`;
          g.lineWidth = 0.12 + Math.random() * 0.2;
          g.beginPath();
          g.moveTo(-L / 2, 0);
          g.quadraticCurveTo(0, tuerce, L / 2, tuerce * 0.4);
          g.stroke();
        } else {
          const r = 0.35 + Math.random() * 1.3, m = g.createRadialGradient(0, 0, 0, 0, 0, r), claro = k % 15 === 0;
          m.addColorStop(0, claro ? 'rgba(170,170,166,.10)' : 'rgba(18,18,20,.17)');
          m.addColorStop(1, claro ? 'rgba(170,170,166,0)' : 'rgba(18,18,20,0)');
          g.fillStyle = m;
          g.scale(1.7, 1);
          g.beginPath();
          g.arc(0, 0, r, 0, 7);
          g.fill();
        }
        g.restore();
      }
      franja(2.62, 2.78, A, Z, '#e9e9e4');
      for (const x of b.pit.boxes) {
        const p = b.pos(x.center.x, x.center.y);
        if (p.s < A - 9 || p.s > Z + 9)
          continue;
        const q = b.en(p.s, b.R * 6);
        const an = Math.atan2(q.ty, q.tx);
        const lado = b.R;
        g.save();
        g.translate(q.x, q.y);
        g.rotate(an);
        const c = x.team.color;
        g.globalAlpha = 0.9;
        g.fillStyle = c;
        g.fillRect(-5.2, lado * 2.15 - 0.2, 10.4, 0.4);
        g.globalAlpha = 1;
        g.strokeStyle = '#f1f1ec';
        g.lineWidth = 0.14;
        g.strokeRect(-5.2, -2.35, 10.4, 4.7);
        // Marcas de parada de las ruedas delanteras y rodadas de los que ya han parado.
        for (const v of [-0.85, 0.85]) {
          g.fillStyle = '#f1f1ec';
          g.fillRect(1.75, v - 0.45, 0.14, 0.9);
          g.fillStyle = 'rgba(14,14,16,.42)';
          g.fillRect(-4.6, v - 0.19, 6.3, 0.38);
        }
        g.save();
        g.translate(0, lado * 3.62);
        if (lado > 0)
          g.rotate(Math.PI);
        g.fillStyle = c;
        g.font = 'italic 800 1.5px "Barlow Condensed", "Arial Narrow", Arial, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.lineWidth = 0.16;
        g.strokeStyle = 'rgba(12,13,15,.85)';
        g.strokeText(String(x.team.shortName).toUpperCase(), 0, 0, 9.6);
        g.fillText(String(x.team.shortName).toUpperCase(), 0, 0, 9.6);
        g.restore();
        g.restore();
      }
    }, eje, 9, alto, G, 'cajones-' + s0, 0.03, 0.2);
    boxFloor(floor.material as THREE.Material, map);
  }
}
/** Los cajones de un circuito cuyo edificio de boxes ya está bien puesto. */
export function cajonesDe(pit: any, eje: Q[], alto: (x: number, y: number) => number, map?: THREE.IUniform) {
  const G = new THREE.Group();
  const b = ejeBoxes(pit);
  const s = pit.boxes.map((x: any) => b.pos(x.center.x, x.center.y).s);
  const a = Math.min(...s) - 24;
  const z = Math.max(...s) + 22;
  const n = Math.ceil((z - a) / 75);
  G.name = 'mundo-cajones';
  cajones(b, eje, alto, G, Array.from({ length: n }, (_, i) => [a + (z - a) * i / n, a + (z - a) * (i + 1) / n] as [
    number,
    number
  ]), true, map);
  return G;
}
/** Lado del puerto: muro de boxes, paseo con barandilla y el muro de contención que baja al muelle. */
export function paseo(O: Obra, b: Girados, alto: (x: number, y: number) => number) {
  const T = O.m('piedra');
  const M = O.m('metal');
  const L = -b.R;
  const HO = rgb('#c9c5bb');
  const PI = rgb('#bfb193');
  const SU = rgb('#a9a69e');
  const ME = rgb('#c9ced1');
  const RO = rgb('#b8242c');
  const BL = rgb('#f2f2ef');
  const l: {
    a: number;
    f: number;
    z: number;
    s: number;
    pie: number;
  }[] = [];
  for (let s = 48; s <= b.total - 60; s += 2) {
    const k = Math.min(1, Math.max(0, (s - 48) / 14)) * Math.min(1, Math.max(0, (b.total - 60 - s) / 14));
    const a = 5.1 - 1.5 * k;
    const f = Math.max(a + 0.7, Math.min(8.2, b.hueco(s) - 9.0));
    const q = b.en(s, L * 2.4);
    const e = b.en(s, L * f);
    const e2 = b.en(s, L * (f + 1.2));
    l.push({ a, f, z: alto(q.x, q.y), s, pie: Math.min(alto(e.x, e.y), alto(e2.x, e2.y)) - 0.9 });
  }
  const p = (c: (typeof l)[0], d: number, y: number) => {
    const q = b.en(c.s, L * d);
    return [q.x, y, q.y];
  };
  const nor = (c: (typeof l)[0], sg: number) => {
    const q = b.en(c.s, 0);
    return [-q.ty * L * sg, 0, q.tx * L * sg];
  };
  for (let i = 0; i + 1 < l.length; i++) {
    const c = l[i];
    const e = l[i + 1];
    const n1 = nor(c, 1);
    const n0 = nor(c, -1);
    const v = (d0: 'a' | 'f', o: number, y0: number, y1: number, nn: number[], col: number[], TT = T, abs = false) => TT.quad(p(c, c[d0] + o, abs ? c.pie : c.z + y0), p(e, e[d0] + o, abs ? e.pie : e.z + y0), p(e, e[d0] + o, e.z + y1), p(c, c[d0] + o, c.z + y1), nn as any, [c.s, 0, e.s, 0, e.s, y1 - y0, c.s, y1 - y0], col as any);
    const h = (d0: 'a' | 'f', o0: number, d1: 'a' | 'f', o1: number, y: number, col: number[], TT = T) => TT.quad(p(c, c[d0] + o0, c.z + y), p(e, e[d0] + o0, e.z + y), p(e, e[d1] + o1, e.z + y), p(c, c[d1] + o1, c.z + y), [0, 1, 0], [c.s, 0, e.s, 0, e.s, 1, c.s, 1], col as any);
    // Muro de boxes, con la franja roja y blanca que da al carril.
    v('a', 0, -0.2, 1.05, n0, HO);
    v('a', 0.3, 0, 1.05, n1, HO);
    h('a', 0, 'a', 0.3, 1.05, HO);
    v('a', -0.015, 0.72, 0.98, n0, i % 2 ? RO : BL);
    // Paseo y muro de contención con su imposta.
    h('a', 0.3, 'f', 0, 0.04, SU);
    v('f', 0, 0, 0.04, n1, PI, T, true);
    v('f', 0.12, -0.32, 0.12, n1, HO);
    h('f', -0.25, 'f', 0.12, 0.12, HO);
    v('f', -0.25, 0.04, 0.12, n0, HO);
    for (const y of [0.5, 0.82, 1.12])
      v('f', -0.08, y - 0.02, y + 0.02, n1, ME, M);
    const q = b.en(c.s, L * (c.f - 0.08));
    O.en(q.x, q.y, c.z, 0);
    O.caja('metal', -0.025, 0.025, -0.025, 0.025, 0.1, 1.14, ME as any);
  }
  // Remates en los dos extremos.
  return l.length;
}
