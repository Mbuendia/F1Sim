/**
 * [MC] Los pasos bajo la pista: la calzada se hunde entre dos pretiles y el peatón baja por una escalera con marquesina de cristal.
 * Sustituyen en todos los circuitos con su mundo a los montículos verdes con boca.
 */
import * as THREE from 'three';
import { getScenario } from '../../data/scenarioRegistry';
import type { Portal } from '../osmCrossings';
import { barniz, propia, rgb } from './bigParts';
import { Obra } from './monacoPlaces';
import type { Solids } from './solids';
import { TV_SHELTER_M } from './replaced';

type V3 = [number, number, number];
export const cityUnderpasses = (id: string): boolean => getScenario(id).trackType === 'street';
export interface Mouth { x: number; y: number; heading: number; width: number; length: number; road: boolean }

/** Las bocas que se construyen: en el mapa cada sentido de una calle es un paso, y sus bocas se pisan; queda una. */
export function mouthsOf(portals: readonly Portal[], free: (x: number, y: number) => boolean): Mouth[] {
  const out: Mouth[] = [];
  for (const p of [...portals].sort((a, b) => b.width - a.width)) p.points.forEach((q, k) => {
    const road = p.width > 5, m: Mouth = { x: q.x, y: q.y, heading: p.headings[k], width: road ? 8.4 : 3.6, length: road ? 12 : 6, road };
    if (out.some(o => Math.hypot(o.x - m.x, o.y - m.y) < (o.width + m.width) / 2 + 6)) return;
    const c = Math.cos(m.heading), s = Math.sin(m.heading), l = m.length / 2, w = m.width / 2 + 0.4;
    if ([[-l, -w], [l, -w], [l, w], [-l, w], [0, 0]].every(([u, v]) => free(m.x + u * c - v * s, m.y + u * s + v * c))) out.push(m);
  });
  return out;
}

/** `cameras`: las de televisión; la escalera que queda debajo de una no lleva marquesina, que le llenaba el plano. */
export function underpasses(mouths: readonly Mouth[], sol: Solids, ground: (x: number, y: number) => number, u: never, cameras: readonly { x: number; y: number }[] = []): THREE.Group {
  const G = new THREE.Group(), O = new Obra(), c = (h: string) => rgb(h) as V3;
  const granito = c('#9a968e'), remate = c('#c4c0b6'), acero = c('#d5d9db'), vidrio = c('#a9c6ca'), calzada = c('#4a4c50'), fondo = c('#0b0d10'), huella = c('#8b8880'), azul = c('#1f4f8f'), blanco = c('#f2f1ec');
  const mezcla = (a: V3, b: V3, t: number): V3 => [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t) as V3;
  G.name = 'mundo-pasos';
  for (const m of mouths) {
    const w = m.width / 2, l = m.length / 2, z = Math.max(...[[0, 0], [l, w], [l, -w], [-l, w], [-l, -w]].map(([p, q]) => ground(m.x + p * Math.cos(m.heading) - q * Math.sin(m.heading), m.y + p * Math.sin(m.heading) + q * Math.cos(m.heading))));
    O.en(m.x, m.y, z, m.heading);
    // El hueco: la rampa (o los peldaños) se oscurece según baja hacia la pista.
    const T = O.m('obra'), n = m.road ? 8 : 12;
    for (let k = 0; k < n; k++) {
      const v0 = l - m.length * k / n, v1 = l - m.length * (k + 1) / n, t = Math.pow(k / (n - 1), 0.8);
      T.quad(O.p(-w, v0, 0.05), O.p(w, v0, 0.05), O.p(w, v1, 0.05), O.p(-w, v1, 0.05), [0, 1, 0], undefined, mezcla(m.road ? calzada : huella, fondo, t));
      if (!m.road) T.quad(O.p(-w, v0, 0.06), O.p(w, v0, 0.06), O.p(w, v0 - 0.07, 0.06), O.p(-w, v0 - 0.07, 0.06), [0, 1, 0], undefined, mezcla(blanco, fondo, t));
      else if (k % 2 === 0) T.quad(O.p(-0.07, v0, 0.06), O.p(0.07, v0, 0.06), O.p(0.07, v1, 0.06), O.p(-0.07, v1, 0.06), [0, 1, 0], undefined, mezcla(blanco, fondo, t));
    }
    // Pretiles con su albardilla y barandilla; detrás, el testero.
    const g = m.road ? 0.35 : 0.22, h = m.road ? 0.95 : 0.8;
    for (const s of [-1, 1]) {
      const [a, b] = s < 0 ? [-w - g, -w] : [w, w + g];
      O.caja('obra', a, b, -l, l, -0.6, h, granito);
      O.caja('obra', a - 0.05, b + 0.05, -l - 0.05, l + 0.05, h, h + 0.1, remate);
      O.caja('obra', (a + b) / 2 - 0.03, (a + b) / 2 + 0.03, -l, l, h + 0.38, h + 0.44, acero);
      for (let v = -l + 0.2; v <= l; v += 1.9) O.caja('obra', (a + b) / 2 - 0.025, (a + b) / 2 + 0.025, v - 0.025, v + 0.025, h + 0.1, h + 0.4, acero);
    }
    O.caja('obra', -w - g, w + g, -l - 0.4, -l, -0.6, h + 0.15, granito);
    O.caja('obra', -w - g - 0.05, w + g + 0.05, -l - 0.45, -l + 0.05, h + 0.15, h + 0.27, remate);
    O.solido(sol, 'boca', -w - g, w + g, -l - 0.4, l, 0, h + 0.1);
    if (m.road || cameras.some(q => Math.hypot(q.x - m.x, q.y - m.y) < TV_SHELTER_M)) continue;
    // Marquesina: seis postes, dos vigas y el cristal; el rótulo azul mira a quien llega.
    for (const s of [-1, 1]) {
      const x = s * (w + g / 2);
      for (const v of [-l + 0.2, 0, l - 0.2]) O.caja('obra', x - 0.05, x + 0.05, v - 0.05, v + 0.05, h, 2.85, acero);
      O.caja('obra', x - 0.06, x + 0.06, -l - 0.3, l + 0.6, 2.8, 2.95, acero);
    }
    for (let v = -l; v <= l + 0.4; v += 1.5) O.caja('obra', -w - g, w + g, v - 0.03, v + 0.03, 2.86, 2.94, acero);
    O.caja('cristal', -w - g - 0.35, w + g + 0.35, -l - 0.4, l + 0.7, 2.95, 3.0, vidrio, true);
    O.caja('obra', -w - g, w + g, l + 0.6, l + 0.68, 2.5, 2.95, azul);
    O.caja('obra', -0.16, 0.16, l + 0.68, l + 0.7, 2.58, 2.87, blanco);
    O.solido(sol, 'boca', -w - g - 0.35, w + g + 0.35, -l - 0.4, l + 0.7, 2.8, 3.0);
  }
  O.mallas({ obra: propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }), u, 0.18), cristal: barniz({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.12, metalness: 0.2 }, u, 0.35) }, G, 'paso');
  return G;
}
