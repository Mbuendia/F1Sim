/**
 * [MC1] Spielberg: el valle del Mur, en Estiria. El ala de acero plegado sobre la recta, el toro, la capilla de Schönberg, los prados
 * segados a franjas con sus balas y sus vacas, los abetos y los Alpes alrededor, con nieve en lo más alto.
 */
import * as THREE from 'three';
import { barniz, propia, rgb } from './bigParts';
import { canopy } from './canopies';
import { bales, church, cows, fields, strips } from './countryside';
import { beside, flags, massif, parking, signboards } from './extras';
import { clearance, type Site } from './sites';
import { grained, Tira, Workshop, type Part } from './workshop';

type V = [number, number, number];
const LAP = 4318;

/** El ala: una chapa oscura plegada en triángulos que arranca detrás de la grada, sube y vuela por delante, con la luz metida en los pliegues. */
function wing(w: Workshop, s: Site, st: Site['stands']): void {
  if (!st.length) return;
  const h = st[0].heading, d = [Math.cos(h), Math.sin(h)], c = [st.reduce((a, i) => a + i.x, 0) / st.length, st.reduce((a, i) => a + i.y, 0) / st.length], near = clearance(s), W = st[0].width, back = near(c[0] - d[1] * 20, c[1] + d[0] * 20) > near(c[0] + d[1] * 20, c[1] - d[0] * 20) ? 1 : -1, n = [-d[1] * back, d[0] * back];
  const pos = st.map(i => (i.x - c[0]) * d[0] + (i.y - c[1]) * d[1]), A0 = Math.min(...pos) - st[0].length / 2 - 5, A1 = Math.max(...pos) + st[0].length / 2 + 5, z = Math.max(...st.map(i => i.z ?? s.ground(i.x, i.y))), N = 14, T = new Tira(), L = new Tira(), G = new Tira(), dark = rgb('#4a5056'), steel = rgb('#868e95'), glass = rgb('#54666f');
  const p = (a: number, v: number, y: number): V => [c[0] + d[0] * a + n[0] * v, z + y, c[1] + d[1] * a + n[1] * v];
  // Cada nervio: punta de delante, quiebro alto, lomo y pie trasero. Los pares y los impares se pliegan al revés.
  const rib = (i: number): V[] => { const t = i / N, a = A0 + (A1 - A0) * t, e = Math.pow(Math.sin(Math.PI * (0.10 + 0.80 * t)), 0.8), k = i % 2 ? 1 : -1; return [p(a, -W / 2 - 13 * e - k * 1.5, 18.6 + 2.2 * e + k * 0.6), p(a + k * 1.4, -W / 2 - 1, 21.6 + 3.6 * e - k * 1.1), p(a - k * 1.4, W / 2 + 3, 20.2 + 2.0 * e + k * 1.0), p(a, W / 2 + 7.5 + k * 0.7, 14.5), p(a, W / 2 + 6, -1)]; };
  const face = (a: V, b: V, q: V, lower: boolean) => { const u = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), v = new THREE.Vector3(q[0] - a[0], q[1] - a[1], q[2] - a[2]), m = u.cross(v).normalize(); if (m.y < 0) m.negate(); const o = lower ? -1.15 : 0, f = (r: V): V => [r[0], r[1] + o, r[2]]; T.quad(f(a), f(b), f(q), f(q), lower ? [-n[0] * 0.5 + m.x * 0.4, 0.45, -n[1] * 0.5 + m.z * 0.4] : [m.x, m.y, m.z], undefined, lower ? dark : steel.map(x => x * (0.82 + 0.30 * Math.abs(m.x * d[0] + m.z * d[1]) + 0.12 * m.y))); };
  for (let i = 0; i < N; i++) {
    const a = rib(i), b = rib(i + 1);
    for (let k = 0; k + 1 < a.length; k++) { const flip = (i + k) % 2 === 0; for (const low of k < 3 ? [false, true] : [false]) { if (flip) { face(a[k], b[k], b[k + 1], low); face(a[k], b[k + 1], a[k + 1], low); } else { face(a[k], b[k], a[k + 1], low); face(b[k], b[k + 1], a[k + 1], low); } } }
    // El canto de delante, con su línea de luz.
    const dn = (q: V, y: number, f = 0): V => [q[0] - n[0] * f, q[1] + y, q[2] - n[1] * f]; T.quad(dn(a[0], -1.15), dn(b[0], -1.15), b[0], a[0], [-n[0], 0.1, -n[1]], undefined, dark.map(x => x * 0.8)); L.quad(dn(a[0], -0.75, 0.05), dn(b[0], -0.75, 0.05), dn(b[0], -0.6, 0.05), dn(a[0], -0.6, 0.05), [-n[0], 0, -n[1]]);
    // El salón acristalado de detrás de la última fila.
    const u0 = A0 + (A1 - A0) * i / N, u1 = A0 + (A1 - A0) * (i + 1) / N; for (let q = 0; q < 3; q++) { const x0 = u0 + (u1 - u0) * q / 3 + 0.07, x1 = u0 + (u1 - u0) * (q + 1) / 3 - 0.07; G.quad(p(x0, W / 2 + 0.9, 13.2), p(x1, W / 2 + 0.9, 13.2), p(x1, W / 2 + 0.9, 18.2), p(x0, W / 2 + 0.9, 18.2), [-n[0], 0, -n[1]], undefined, glass); } T.quad(p(u0, W / 2 + 0.3, 12.6), p(u1, W / 2 + 0.3, 12.6), p(u1, W / 2 + 0.3, 13.2), p(u0, W / 2 + 0.3, 13.2), [-n[0], 0, -n[1]], undefined, steel); T.quad(p(u0, W / 2 + 0.3, 13.2), p(u1, W / 2 + 0.3, 13.2), p(u1, W / 2 + 6, 13.2), p(u0, W / 2 + 6, 13.2), [0, 1, 0], undefined, dark); L.quad(p(u0 + 1, W / 2 + 3, 18.4), p(u1 - 1, W / 2 + 3, 18.4), p(u1 - 1, W / 2 + 3.3, 18.4), p(u0 + 1, W / 2 + 3.3, 18.4), [0, -1, 0]);
  }
  const B: [number[], number[], number][] = []; for (let i = 1; i < N; i += 2) { const q = rib(i), a = A0 + (A1 - A0) * i / N; for (const e of [-1, 1]) B.push([p(a + e * 0.3, W / 2 + 0.6, 0), [q[1][0], q[1][1] - 1.1, q[1][2]], 0.24], [p(a, W / 2 + 0.6, 12.6), [q[0][0] + n[0] * 3 + d[0] * e * 2.5, q[0][1] - 0.9, q[0][2] + n[1] * 3 + d[1] * e * 2.5], 0.15]); }
  w.add(new THREE.Mesh(T.geo(), w.mats.ala), 'ala'); w.add(new THREE.Mesh(G.geo(), w.mats.cristal), 'ala-salon'); w.add(new THREE.Mesh(L.geo(), w.mats.luz), 'ala-luz', false); w.bars(B, '#5a6066', 'ala-tubos', 0.35);
  w.sol.box('techo', c[0] + n[0] * (W / 2 + 4), c[1] + n[1] * (W / 2 + 4), h, A1 - A0, 8, z - 1, z + 24);
}

export function spielberg(s: Site): Part {
  const w = new Workshop('spielberg', s.sol, s.u, s.ground);
  w.mats.acero = propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.35, side: THREE.DoubleSide }), s.u, 0.4); w.mats.ala = propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.55, side: THREE.DoubleSide }), s.u, 0.35); w.mats.cristal = barniz({ vertexColors: true, roughness: 0.12, side: THREE.DoubleSide }, s.u, 0.1, 0.8); w.mats.luz = w.light(0.9, 4, '#e8f1ff'); w.mats.teja = grained({ side: THREE.DoubleSide }, s.u, { grain: 1, night: 0.2 }); w.mats.cobre = grained({ side: THREE.DoubleSide }, s.u, { grain: 0.5, night: 0.2 });
  // La recta: el ala en el centro y, a los lados, techos finos y oscuros.
  const start = s.stands.filter(i => /^tribuna-salida/.test(i.id)), num = (i: { id: string }) => +i.id.replace(/^.*-/, ''), sort = [...start].sort((a, b) => num(a) - num(b)), m = Math.floor(sort.length / 2), look = { front: 18.4, back: 16.4, ahead: 5, behind: 3, bay: 8, sheet: '#5b6167', under: '#8c9298', steel: '#70777d', fascia: '#24282d' };
  // Cada techo sigue a su tramo recto (el primero de la lista manda en giro y fondo); las piezas de esquina quedan al aire.
  const straight = (list: typeof start, a: number, b: number, lead: number) => { const part = list.slice(a, b), k = list[lead]; return k ? [k, ...part.filter(i => i !== k)] : part; };
  wing(w, s, sort.slice(m - 5, m + 5)); canopy(w, s, 'salida-a', straight(sort, 1, m - 5, 3), look); canopy(w, s, 'salida-b', straight(sort, 20, 26, 22), look);
  canopy(w, s, 'estiria', straight(s.stands.filter(i => /^tribuna-estiria/.test(i.id)).sort((a, b) => num(a) - num(b)), 1, 6, 2), { ...look, sheet: '#e9ece6', under: '#d6dad2', fascia: '#2f7a3f', stripes: ['#f5f5f0'] });
  church(w, s, { x: 834, y: 293, r: -2.59 + Math.PI / 2, l: 19, w: 9, eave: 7.4, ridge: 13.6, tower: 18, wall: '#efe9da', roof: '#6b4634', top: '#5b4034', cap: 'aguja', side: -1 });
  // Prados segados a franjas entre los bosques, con balas envueltas y vacas.
  const free = fields(w, s, strips(43, [-230, -230, 1610, 1630], 0.30, [170, 74], 14, (r, x, y) => (r < 0.74 ? 'prado' : null)), 34), meadow = free.filter(q => q.crop === 'prado' && Math.abs(s.ground(q.x + 5, q.y) - s.ground(q.x - 5, q.y)) < 2 && Math.abs(s.ground(q.x, q.y + 5) - s.ground(q.x, q.y - 5)) < 2);
  bales(w, meadow.filter((_, i) => i % 9 === 0).slice(0, 150), ['#e9efe2', '#dfe9da', '#c9b36a', '#b8d6b2']); cows(w, meadow.filter((q, i) => (i * 7) % 11 === 3 && Math.sin(q.x / 60) + Math.cos(q.y / 70) > 0.7).slice(0, 90).map((q, i) => ({ ...q, x: q.x + Math.sin(i * 5) * 6, y: q.y + Math.cos(i * 3) * 6 })).map(q => ({ ...q, z: s.ground(q.x, q.y) })));
  parking(w, s, [{ x: 980, y: 1320, r: 0.12, l: 260, w: 70 }, { x: 640, y: 1290, r: 0.12, l: 130, w: 60 }, { x: 90, y: 1180, r: 1.1, l: 200, w: 70 }], ['#e8e8e6', '#17191c', '#8d9499', '#b01e22', '#1f3f73', '#e8641b', '#2b2e33', '#efefec']);
  const tri = (cs: string[]) => (g: CanvasRenderingContext2D, W: number, H: number) => cs.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, i * H / cs.length, W, H / cs.length + 1); });
  const row = [...beside(s, LAP, 500, 640, 14, 18, -1, 1.4, 11), ...beside(s, LAP, 1080, 1260, 18, 20, 1, 1.4, 11), ...beside(s, LAP, 3960, 4080, 15, 18, 1, 1.4, 11)];
  flags(w, 'austria', row.filter((_, i) => i % 3 === 0), [3.4, 2.2], 10.5, tri(['#d3222e', '#f6f4ee', '#d3222e'])); flags(w, 'estiria', row.filter((_, i) => i % 3 === 1), [3.4, 2.2], 10.5, tri(['#f6f4ee', '#2f8a45'])); flags(w, 'holanda', row.filter((_, i) => i % 3 === 2), [3.4, 2.2], 10.5, tri(['#b5202d', '#f5f3ee', '#22427f']));
  signboards(w, s, LAP, [[520, -1, 'NIKI LAUDA KURVE'], [1500, 1, 'STEIERMARK'], [3680, 1, 'JOCHEN RINDT KURVE']], { size: [9, 1.4], low: 2, off: 12, back: '#1b2a4a', ink: '#f4f4f0', trim: '#c8102e' });
  // Los Alpes por capas: los Tauern al norte, con nieve arriba; las cimas redondas del sur y el este; delante, las lomas de abetos.
  const c = { cx: 690, cy: 700 };
  w.grupo.add(massif(s.u, { ...c, r: 15000, shape: [[-3.15, 1150], [-2.9, 1500], [-2.6, 1280], [-2.35, 1650], [-2.1, 1500], [-1.85, 1780], [-1.6, 1560], [-1.4, 1740], [-1.15, 1500], [-0.9, 1580], [-0.6, 1220], [-0.3, 1080], [0.0, 1240], [0.3, 980], [0.6, 1160], [0.95, 1050], [1.25, 1380], [1.55, 1250], [1.85, 1460], [2.15, 1180], [2.5, 1320], [2.8, 1080], [3.15, 1150]], rough: 240, jag: 380, broad: 4, seed: 11, tone: '#566b80', haze: 0.36, snow: 1560 }));
  w.grupo.add(massif(s.u, { ...c, r: 7200, shape: [[-3.15, 420], [-2.7, 560], [-2.3, 480], [-1.9, 620], [-1.5, 700], [-1.1, 600], [-0.7, 520], [-0.2, 430], [0.3, 380], [0.8, 460], [1.3, 520], [1.8, 480], [2.3, 400], [2.8, 460], [3.15, 420]], rough: 110, broad: 2.6, seed: 3, tone: '#3f5f52', haze: 0.20 }));
  w.grupo.add(massif(s.u, { ...c, r: 3900, shape: [[-3.15, 110], [-2.7, 170], [-2.2, 240], [-1.7, 280], [-1.2, 250], [-0.7, 180], [-0.2, 120], [0.4, 90], [1.0, 110], [1.6, 90], [2.2, 100], [2.8, 120], [3.15, 110]], rough: 40, broad: 1.4, seed: 7, tone: '#33502f', haze: 0.14 }));
  return w.done();
}
