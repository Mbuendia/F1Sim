/**
 * [MC] El guardarraíl de los circuitos permanentes: tres bandas en W de acero galvanizado con sus postes, en el mismo sitio donde el
 * kit del juego ponía una valla blanca de tablones.
 */
import * as THREE from 'three';
import type { QualityLevel } from '../../settings/quality';
import type { KitPlacement } from '../kitPlacement';
import { propia } from './bigParts';
import { lienzo, Tira } from './pieces';
import type { Solids } from './solids';
import type { Uniforms } from './uniforms';

type Q = { x: number; y: number };
export function armco(kit: KitPlacement | null, axis: readonly Q[], sol: Solids, u: Uniforms, level: QualityLevel, stripe: string | null): THREE.Group {
  const G = new THREE.Group(), list = (kit?.pieces ?? []).filter(p => p.piece === 'guardarrail');
  if (!list.length) return G;
  const cells = new Map<string, Q[]>(), key = (x: number, y: number) => `${Math.floor(x / 60)},${Math.floor(y / 60)}`;
  for (const q of axis) { const k = key(q.x, q.y); (cells.get(k) ?? cells.set(k, []).get(k)!).push(q); }
  const side = (x: number, y: number, nx: number, ny: number) => {
    let b: Q | null = null, d = Infinity;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of cells.get(key(x + i * 60, y + j * 60)) ?? []) { const k = (o.x - x) ** 2 + (o.y - y) ** 2; if (k < d) { d = k; b = o; } }
    return b && (b.x - x) * nx + (b.y - y) * ny < 0 ? -1 : 1;
  };
  const W: [number, number][] = level === 'alto' ? [[0, 0], [0.078, 0.045], [0.078, 0.095], [0.012, 0.135], [0.012, 0.165], [0.078, 0.205], [0.078, 0.255], [0, 0.30]] : [[0, 0], [0.078, 0.07], [0.012, 0.15], [0.078, 0.23], [0, 0.30]];
  const T = new Tira(), posts: THREE.Matrix4[] = [], M = new THREE.Object3D(), paint = stripe ? new THREE.Color(stripe).toArray() as number[] : null;
  for (const p of list) {
    const c = Math.cos(p.heading), s = Math.sin(p.heading), k = side(p.x, p.y, -s, c), n = [-s * k, c * k], z = (p as { z?: number }).z ?? 0, at = (a: number, f: number, y: number) => [p.x + c * a + n[0] * f, z + y, p.y + s * a + n[1] * f];
    for (let r = 0; r < 3; r++) for (let i = 0; i + 1 < W.length; i++) {
      const [f0, h0] = W[i], [f1, h1] = W[i + 1], y = 0.10 + 0.33 * r, l = Math.hypot(h1 - h0, f1 - f0), up = -(f1 - f0) / l, out = (h1 - h0) / l;
      T.quad(at(-4.02, f0 + 0.05, y + h0), at(4.02, f0 + 0.05, y + h0), at(4.02, f1 + 0.05, y + h1), at(-4.02, f1 + 0.05, y + h1), [n[0] * out, up, n[1] * out], [0, h0 / 0.3, 2, h0 / 0.3, 2, h1 / 0.3, 0, h1 / 0.3], paint && r === 2 ? paint : [1, 1, 1]);
    }
    for (const a of [-3, -1, 1, 3]) { const q = at(a, -0.04, 0); M.position.set(q[0], q[1], q[2]); M.rotation.set(0, -Math.atan2(n[1], n[0]), 0); M.updateMatrix(); posts.push(M.matrix.clone()); }
    sol.box('barrera', p.x, p.y, p.heading, 8, 0.4, z, z + 1.06);
  }
  const zinc = lienzo(512, 128, g => { g.fillStyle = '#b4b9bc'; g.fillRect(0, 0, 512, 128); for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(${i % 3 ? '96,102,106' : '226,230,232'},${Math.random() * 0.10})`; const q = 3 + Math.random() * 26; g.fillRect(Math.random() * 512, Math.random() * 128, q * 2, q); } g.fillStyle = 'rgba(60,64,68,.75)'; g.fillRect(0, 0, 3, 128); for (const x of [18, 494]) for (const y of [36, 92]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); } });
  const rail = new THREE.Mesh(T.geo(), propia(new THREE.MeshStandardMaterial({ map: zinc, vertexColors: true, roughness: 0.42, metalness: 0.35, side: THREE.DoubleSide }), u, 0.10));
  rail.name = 'mundo-guardarrail'; rail.castShadow = rail.receiveShadow = true;
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.11, 1.12, 0.07).translate(0, 0.56, 0), new THREE.MeshStandardMaterial({ color: '#8b9195', roughness: 0.5, metalness: 0.4 }), posts.length);
  posts.forEach((m, i) => im.setMatrixAt(i, m)); im.computeBoundingSphere(); im.name = 'mundo-postes'; im.castShadow = true;
  G.add(rail, im); G.name = 'mundo-vallas';
  return G;
}
