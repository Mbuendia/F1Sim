/**
 * [MC1] Shanghái: el delta del Yangtsé. Las dos alas que cruzan la recta entre torres redondas de cristal, la grada con su armazón rojo,
 * los pabellones sobre el lago, los arrozales y la colza entre canales, las autopistas elevadas y las torres de Jiading en la bruma.
 */
import * as THREE from 'three';
import { barniz, propia, rgb } from './bigParts';
import { fields, strips } from './countryside';
import { beside, farCity, flags, parking, signboards, viaduct } from './extras';
import { cocheAparcado } from './monacoPlaces';
import type { Site } from './sites';
import { dice, Tira, Workshop, type P, type Part } from './workshop';

type V = [number, number, number];
const LAP = 5451, SKIN = rgb('#e9ecee'), GLASS = rgb('#3f5766'), RED = rgb('#b3202b');
interface Box { x: number; y: number; heading: number; length: number; width: number }

/** Una torre redonda de cristal, planta a planta, con sus parasoles blancos y el núcleo de ascensores. */
function drum(w: Workshop, x: number, y: number, R: number, H: number, floors: number): void {
  const O = w.O.en(x, y, 0, 0), F = H / floors; O.torno('cristal', 0, 0, 0, [[R - 0.5, 0], [R - 0.5, H]], GLASS as V, 40);
  for (let f = 0; f <= floors; f++) O.torno('metal', 0, 0, f * F, [[R - 0.6, -0.35], [R + (f % 5 === 0 ? 0.9 : 0.35), -0.3], [R + (f % 5 === 0 ? 0.9 : 0.35), 0.1], [R - 0.6, 0.15]], SKIN as V, 40);
  const B: [number[], number[], number][] = []; for (let i = 0; i < 40; i++) { const a = i / 40 * 6.2832; B.push([[x + Math.cos(a) * (R - 0.3), 0, y + Math.sin(a) * (R - 0.3)], [x + Math.cos(a) * (R - 0.3), H, y + Math.sin(a) * (R - 0.3)], 0.07]); } w.bars(B, '#dfe3e6', 'torre-montantes', 0.3);
  O.torno('metal', 0, 0, H, [[R + 0.9, 0], [R * 0.7, 1.6], [0.1, 2.3]], SKIN as V, 40); w.sol.round('edificio', x, y, R + 0.6, 0, H + 2.3);
}
/** El ala: un puente con sección de ala de avión, blanco por arriba y por abajo, con una banda corrida de cristal y el panel rojo del borde. */
function bridge(w: Workshop, s: Site, it: Box, k: number): void {
  const c = Math.cos(it.heading), e = Math.sin(it.heading), U = it.length / 2 + 6, V0 = it.width / 2, z0 = 18.6, T = new Tira(), G = new Tira(), N = 26, at = (u: number, v: number, y: number): V => [it.x + u * c - v * e, y, it.y + u * e + v * c];
  // Sección: [v, abajo, arriba] y el alzado, que se afina hacia las puntas y sube hacia la grada.
  const sec = (t: number) => { const u = -U + 2 * U * t, fat = Math.pow(Math.sin(Math.PI * Math.min(1, 0.10 + 0.86 * t)), 0.5), lift = 2.4 * Math.pow(2 * t - 1, 2), W = V0 * (0.62 + 0.38 * fat), P: V[] = [], low: V[] = []; for (let j = 0; j <= 10; j++) { const v = -1 + 2 * j / 10, th = Math.sqrt(1 - v * v * 0.985); P.push(at(u, v * W, z0 + lift + 4.2 + 6.4 * fat * th * (1 - 0.22 * v))); low.push(at(u, v * W, z0 + lift + 4.2 - 3.6 * fat * th)); } return { P, low }; };
  const normal = (a: V, b: V, d: V, up: boolean): V => { const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize(); if ((n.y > 0) !== up) n.negate(); return [n.x, n.y, n.z]; };
  for (let i = 0; i < N; i++) { const a = sec(i / N), b = sec((i + 1) / N); for (let j = 0; j < 10; j++) { const window = (j === 0 || j === 9 || j === 1 || j === 8) && i > 1 && i < N - 1; const n = normal(a.P[j], b.P[j], a.P[j + 1], true), m = normal(a.low[j], b.low[j], a.low[j + 1], false); (window ? G : T).quad(a.P[j], b.P[j], b.P[j + 1], a.P[j + 1], n, undefined, window ? GLASS : SKIN); T.quad(a.low[j], b.low[j], b.low[j + 1], a.low[j + 1], [m[0] * 0.5, m[1] * 0.4 + 0.5, m[2] * 0.5], undefined, SKIN.map(v => v * (j % 2 ? 0.92 : 0.86)));
      if (window && i % 1 === 0) { const q = (p: V, d: number): V => [p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d], mix = (p: V, r: V, t: number): V => [p[0] + (r[0] - p[0]) * t, p[1] + (r[1] - p[1]) * t, p[2] + (r[2] - p[2]) * t]; for (const t of [0.0, 0.5]) T.quad(q(mix(a.P[j], b.P[j], t), 0.08), q(mix(a.P[j], b.P[j], t + 0.05), 0.08), q(mix(a.P[j + 1], b.P[j + 1], t + 0.05), 0.08), q(mix(a.P[j + 1], b.P[j + 1], t), 0.08), n, undefined, SKIN); } } }
  w.add(new THREE.Mesh(T.geo(), w.mats.chapa), `ala-${k}`); w.add(new THREE.Mesh(G.geo(), w.mats.cristal), `ala-cristal-${k}`);
  const L = new Tira(); for (const v of [-0.55, 0, 0.55]) L.quad(at(-U * 0.8, v * V0 - 0.12, z0 - 0.02), at(U * 0.8, v * V0 - 0.12, z0 - 0.02), at(U * 0.8, v * V0 + 0.12, z0 - 0.02), at(-U * 0.8, v * V0 + 0.12, z0 - 0.02), [0, -1, 0]); w.add(new THREE.Mesh(L.geo(), w.mats.luz), `ala-luz-${k}`, false);
  w.sol.box('puente', it.x, it.y, it.heading, 2 * U, it.width, z0, z0 + 11);
}

export function shanghai(s: Site): Part {
  const w = new Workshop('shanghai', s.sol, s.u, s.ground), item = (id: string) => (s.items as unknown as (Box & { id: string })[]).find(i => i.id === id);
  w.mats.cristal = barniz({ vertexColors: true, roughness: 0.1, side: THREE.DoubleSide }, s.u, 0.12, 0.9); w.mats.chapa = propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.2, side: THREE.DoubleSide }), s.u, 0.35); w.mats.luz = w.light(0.9, 4, '#fff4e2');
  // Las dos alas, cada una con su torre en la grada y sus dos cilindros de ascensor en el lado de los boxes.
  [1, 2].forEach(k => { const a = item(`ala-${k}`), t = item(`torre-ala-${k}`); if (!a || !t) return; bridge(w, s, a, k); drum(w, t.x, t.y, 17.5, 41, 10); const c = Math.cos(a.heading), e = Math.sin(a.heading), far = (t.x - a.x) * c + (t.y - a.y) * e > 0 ? -1 : 1; for (const v of [-9, 9]) { const u = far * (a.length / 2 - 4), x = a.x + u * c - v * e, y = a.y + u * e + v * c; w.O.en(x, y, 0, 0).torno('metal', 0, 0, 0, [[2.6, 0], [2.6, 21.5]], SKIN as V, 20); w.sol.round('pilar', x, y, 2.6, 0, 21.5); } });
  // La grada: pies derechos y tirantes rojos por detrás, y el canto rojo del techo.
  const st = item('tribuna-principal'); if (st) { const c = Math.cos(st.heading), e = Math.sin(st.heading), side = s.axis.reduce((m, q) => { const d = Math.hypot(q.x - st.x, q.y - st.y); return d < m.d ? { d, k: -(q.x - st.x) * e + (q.y - st.y) * c } : m; }, { d: 1e9, k: 0 }).k > 0 ? -1 : 1, B: [number[], number[], number][] = [], at = (u: number, v: number, y: number) => [st.x + u * c - v * side * e, y, st.y + u * e + v * side * c]; const n = Math.round(st.length / 16), V1 = st.width / 2; for (let i = 0; i <= n; i++) { const u = -st.length / 2 + i * st.length / n; B.push([at(u, V1 + 4.5, 0), at(u, V1 + 1.2, 29.5), 0.42], [at(u, V1 + 4.5, 0), at(u, V1 - 6, 22), 0.2]); if (i < n) B.push([at(u, V1 + 2.2, 20), at(u + st.length / n, V1 + 2.2, 20), 0.2], [at(u, V1 + 3.4, 10), at(u + st.length / n, V1 + 3.4, 10), 0.2]); } w.bars(B, '#b3202b', 'grada-roja', 0.4); void RED; }
  // Las gradas de las sombrillas, por fuera: paños rojos y amarillos entre pilares claros en vez de un muro liso.
  { const T = new Tira(); for (const q of s.stands.filter(i => /^grada-[hk]-/.test(i.id))) { const c = Math.cos(q.heading), e = Math.sin(q.heading); let best = 1, m = -1; for (const k of [1, -1]) { const x = q.x - e * k * q.width / 2, y = q.y + c * k * q.width / 2, d = Math.min(...s.axis.map(o => Math.hypot(o.x - x, o.y - y))); if (d > m) { m = d; best = k; } } const n: V = [-e * best, 0, c * best], z = q.z ?? 0, i = +q.id.replace(/^.*-/, ''), v = q.width / 2 + 0.35, at = (u: number, h: number, o = 0): V => [q.x + c * u + n[0] * (v + o), z + h, q.y + e * u + n[2] * (v + o)], pane = (a: number, b: number, y0: number, y1: number, o: number, col: number[]) => T.quad(at(a, y0, o), at(b, y0, o), at(b, y1, o), at(a, y1, o), n, undefined, col);
    pane(-6.4, 6.4, 2.6, 11.4, 0.12, rgb(i % 3 === 0 ? '#e0ab28' : i % 3 === 1 ? '#b3202b' : '#9c1b25')); for (const u of [-7.6, 7.6]) pane(u - 0.55, u + 0.55, 0, 12.6, 0.3, rgb('#e6e8e8')); pane(-8.2, 8.2, 11.9, 12.7, 0.3, rgb('#e6e8e8')); pane(-6.4, 6.4, 0, 2.3, 0.05, rgb('#23282c')); }
    if (T.v.length) w.add(new THREE.Mesh(T.geo(), w.mats.chapa), 'gradas-panos'); }
  // El delta: arrozales, colza y huerta entre canales.
  fields(w, s, strips(53, [-230, -230, 1820, 1730], -0.06, [120, 46], 7, r => (r < 0.40 ? 'arroz' : r < 0.60 ? 'colza' : r < 0.78 ? 'prado' : null)), 80);
  parking(w, s, [{ x: 250, y: 860, r: 1.51, l: 260, w: 90 }, { x: 640, y: 1360, r: -0.43, l: 260, w: 80 }, { x: 260, y: 620, r: 1.51, l: 140, w: 70 }], ['#f0f0ee', '#17191c', '#8d9499', '#f0f0ee', '#1f3f73', '#c9a24a', '#2b2e33', '#efefec']);
  // Las dos autopistas elevadas, con su tráfico.
  const ring: P[] = [], hai: P[] = []; for (let i = 0; i <= 22; i++) { const t = i / 22; ring.push([1330 + 720 * t + 60 * Math.sin(t * 3), -1050 + 2700 * t]); hai.push([2750 - 2900 * t, 935 + 1600 * t]); }
  const road = [...viaduct(w, s, ring, { z: 8.6, width: 26, every: 34, tone: '#b9b8b2', key: 'anillo', step: 9 }), ...viaduct(w, s, hai, { z: 13.8, width: 26, every: 34, tone: '#b4b4b0', key: 'costera', step: 9 })];
  const d = dice(37), cars = road.flatMap(q => { const out = []; for (const v of [-8.6, -4.8, 4.8, 8.6]) if (d() < (s.level === 'alto' ? 0.22 : 0.1)) { const u = (d() - 0.5) * 5; out.push({ x: q.x + Math.cos(q.r) * u - Math.sin(q.r) * v, y: q.y + Math.sin(q.r) * u + Math.cos(q.r) * v, z: q.z + 0.05, r: q.r + (v > 0 ? Math.PI : 0), c: ['#f0f0ee', '#17191c', '#8d9499', '#b01e22', '#1f3f73', '#d8c66a'][Math.floor(d() * 6)] }); } return out; });
  w.copies(cocheAparcado(true), barniz({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.25, metalness: 0.2 }, w.u, 0.09), cars, 'autopista-coches');
  const row = [...beside(s, LAP, 5060, 5240, 18, 17, -1, 1.4, 11), ...beside(s, LAP, 420, 560, 18, 18, -1, 1.4, 11), ...beside(s, LAP, 4300, 4560, 26, 20, 1, 1.4, 11)];
  const star = (g: CanvasRenderingContext2D, x: number, y: number, r: number, a0: number) => { g.beginPath(); for (let k = 0; k < 10; k++) { const q = k % 2 ? r * 0.382 : r, a = a0 + k * Math.PI / 5; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); };
  flags(w, 'china', row.filter((_, i) => i % 3 !== 2), [3.6, 2.4], 10.5, (g, W, H) => { g.fillStyle = '#d8202a'; g.fillRect(0, 0, W, H); g.fillStyle = '#f8d21c'; star(g, W / 6, H / 4, H * 0.15, -Math.PI / 2); for (const [x, y] of [[10, 2], [12, 4], [12, 7], [10, 9]]) star(g, x / 30 * W, y / 20 * H, H * 0.05, Math.atan2(5 - y, 5 - x)); });
  flags(w, 'amarilla', row.filter((_, i) => i % 3 === 2), [1.1, 5.2], 10.5, (g, W, H) => { g.fillStyle = '#f0b81f'; g.fillRect(0, 0, W, H); g.fillStyle = '#b3202b'; g.fillRect(0, 0, W, H * 0.12); g.fillRect(0, H * 0.88, W, H * 0.12); });
  signboards(w, s, LAP, [[430, -1, '上海'], [1120, 1, '嘉定'], [3560, 1, '上海'], [4900, 1, 'SHANGHAI']], { size: [6.4, 1.7], low: 2, off: 13, back: '#b3202b', ink: '#fbe9b0', trim: '#f0b81f', font: '700 {}px "Microsoft YaHei", "Noto Sans SC", sans-serif' });
  // Las torres de Jiading y Anting, medio borradas por la calima.
  const c = { cx: 760, cy: 700 }, q = dice(9), list: [number, number, number][] = []; for (const [a0, a1, n, h] of [[-2.75, -1.85, 70, 95], [-1.3, -0.4, 46, 75], [0.25, 1.15, 64, 110], [1.9, 2.9, 52, 80]]) for (let i = 0; i < n; i++) list.push([a0 + (a1 - a0) * q(), 22 + q() * 20, 34 + q() * h]);
  w.grupo.add(farCity(s.u, { ...c, r: 4600, list, tone: '#8d979c', haze: 0.60 })); const more: [number, number, number][] = []; for (let i = 0; i < 90; i++) { const a = 0.35 + (q() + q()) * 0.45; more.push([a, 40 + q() * 34, 120 + q() * 260]); } more.push([0.80, 60, 632], [0.77, 52, 492], [0.83, 50, 420]); w.grupo.add(farCity(s.u, { ...c, r: 9000, list: more, tone: '#9aa4aa', haze: 0.80 }));
  return w.done();
}
