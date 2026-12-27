/**
 * [AV5] El muro de los boxes como los de verdad (maqueta docs/design/av5-muro/index.html, aprobada el 22/12/2026): bloques
 * de hormigón más altos que un coche, valla metálica de rombos encima con el remate inclinado hacia la pista, huecos cada
 * 3 m para enseñar la pizarra, plataforma detrás con sus armarios y, en la meta, el altillo del comisario que da la salida
 * y agita la bandera a cuadros. En Mónaco el muro de boxes no llega a la meta: va en la valla de la pista. Todo se junta
 * en una malla por material. Solo lo importa la capa del muro (wallLayer.ts), que va en su propio trozo.
 */
import * as THREE from 'three';
import type { TrackDefinition } from '../data/barcelonaTrack';
import { getPitLaneGeometry } from '../utils/pitLaneGeometry';
import { sceneryFor } from './scenery';

/** Medidas (m) sobre el suelo. `crewAt`: metros desde la meta donde celebra el equipo; `standAt`, el altillo. */
export const WALL = { height: 1.25, half: 0.32, fence: 2.4, fenceAt: -0.2, platform: 0.45, deck: 0.66, module: 3, gap: 1.5, gapHeight: 1.2, crewAt: 14, standAt: 4 } as const;
export const STAND = { floor: 2.75, width: 2.3, depth: 1.35, rail: 0.98, front: -0.3, button: 0.42 } as const;
/** Hasta dónde llega el muro alto, antes y después de donde celebra el equipo (m). */
const REACH = { back: 150, ahead: 110 };
type P2 = { x: number; y: number };
const world = (x: number, y: number, z = 0) => new THREE.Vector3(x, z, y);

/** El tramo de muro junto a la meta: un recorrido con origen (u = 0) donde celebra el equipo y v hacia la pista. */
export function wallSite(track: TrackDefinition, circuitId = '') {
  const p = track.points[0], q = track.points[2], a = Math.atan2(q.y - p.y, q.x - p.x), tx = Math.cos(a), ty = Math.sin(a);
  type Found = { line: P2[]; i: number; k: number; d: number; s: number; cost: number };
  const chain = (lines: P2[][]) => {
    const out: P2[][] = [];
    for (const w of lines) { const u = out[out.length - 1]; if (u && Math.hypot(u[u.length - 1].x - w[0].x, u[u.length - 1].y - w[0].y) < 0.5) u.push(...w.slice(1)); else out.push([...w]); }
    return out;
  };
  const search = (lines: P2[][], side = 0): Found | null => {
    let found: Found | null = null;
    for (const line of lines) for (let i = 0; i + 1 < line.length; i++) for (let k = 0; k < 1; k += 0.125) {
      const x = line[i].x + (line[i + 1].x - line[i].x) * k, y = line[i].y + (line[i + 1].y - line[i].y) * k;
      const s = (x - p.x) * tx + (y - p.y) * ty, d = -(x - p.x) * ty + (y - p.y) * tx, cost = Math.abs(s - WALL.crewAt);
      if (Math.abs(d) < 45 && cost < (found?.cost ?? Infinity) && (!side || Math.sign(d) === side)) found = { line, i, k, d, s, cost };
    }
    return found;
  };
  let best = search(chain(getPitLaneGeometry(track).walls)), kind: 'muro' | 'valla' = 'muro';
  if (!best || best.cost > 12) {
    const barriers = sceneryFor(track, circuitId).barriers.filter(b => b.kind !== 'tecpro').map(b => b.points);
    best = search(barriers, best ? Math.sign(best.d) : 0) ?? search(barriers); kind = 'valla';
  }
  if (!best) return null;
  let pts = best.line;
  const backwards = (pts[best.i + 1].x - pts[best.i].x) * tx + (pts[best.i + 1].y - pts[best.i].y) * ty < 0;
  let sum = [0]; for (let i = 1; i < pts.length; i++) sum.push(sum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const total = sum[sum.length - 1]; let s0 = sum[best.i] + (sum[best.i + 1] - sum[best.i]) * best.k;
  if (backwards) { pts = [...pts].reverse(); sum = sum.map(x => total - x).reverse(); s0 = total - s0; }
  const toTrack = best.d > 0 ? -1 : 1;
  /** Punto del muro a `u` metros del equipo (positivo, en el sentido de la marcha), con su dirección y su normal hacia la pista. */
  const at = (u: number) => {
    const s = s0 + u; let i = 1; while (i < pts.length - 1 && sum[i] < s) i++;
    const A = pts[i - 1], B = pts[i], l = sum[i] - sum[i - 1] || 1, k = (s - sum[i - 1]) / l, dx = (B.x - A.x) / l, dy = (B.y - A.y) / l;
    return { x: A.x + (B.x - A.x) * k, y: A.y + (B.y - A.y) * k, tx: dx, ty: dy, nx: -dy * toTrack, ny: dx * toTrack };
  };
  return { ...at(0), kind, at, s: best.s, toAxis: Math.abs(best.d), from: -s0, to: total - s0 };
}
export type WallSite = NonNullable<ReturnType<typeof wallSite>>;

/** Los ejes del muro en la escena: `at` da un punto (a lo largo, hacia la pista y hacia arriba) y `axes`, sus direcciones. */
export function wallFrame(site: WallSite, heightAt: (x: number, y: number) => number) {
  const at = (u: number, v: number, h: number) => { const f = site.at(u); return world(f.x + f.nx * v, f.y + f.ny * v, heightAt(f.x, f.y) + h); };
  const axes = (u: number) => { const f = site.at(u); return { t: world(f.tx, f.ty), n: world(f.nx, f.ny), y: new THREE.Vector3(0, 1, 0) }; };
  const e = axes(0);
  /** +1 si, mirando el muro desde la pista, la marcha va de izquierda a derecha. */
  const side = Math.sign(e.n.clone().negate().cross(e.y).dot(e.t)) || 1;
  return { at, axes, side, standU: -site.s + WALL.standAt };
}
export type WallFrame = ReturnType<typeof wallFrame>;

/** Textura pintada en un lienzo; null fuera del navegador. */
export function paintedTexture(w: number, h: number, paint: (x: CanvasRenderingContext2D) => void): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); if (!x) return null;
  paint(x);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData.once = true; return t;
}

/** Piezas sueltas (cajas y paños) que se juntan en una sola malla por material. */
class Pieces {
  private p: number[] = []; private c: number[] = []; private uv: number[] = []; private n: number[] = [];
  face(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, color: THREE.Color, uv = [0, 0, 1, 0, 1, 1, 0, 1]) {
    const no = b.clone().sub(a).cross(d.clone().sub(a)).normalize();
    for (const [v, i] of [[a, 0], [b, 1], [c, 2], [a, 0], [c, 2], [d, 3]] as const) { this.p.push(v.x, v.y, v.z); this.c.push(color.r, color.g, color.b); this.uv.push(uv[i * 2], uv[i * 2 + 1]); this.n.push(no.x, no.y, no.z); }
  }
  /** Caja con centro `o` y medios lados `l`, `h`, `a`. */
  box(o: THREE.Vector3, l: THREE.Vector3, h: THREE.Vector3, a: THREE.Vector3, color: THREE.Color) {
    const v = (i: number, j: number, k: number) => o.clone().addScaledVector(l, i).addScaledVector(h, j).addScaledVector(a, k);
    this.face(v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1), color); this.face(v(1, -1, -1), v(-1, -1, -1), v(-1, 1, -1), v(1, 1, -1), color);
    this.face(v(1, -1, 1), v(1, -1, -1), v(1, 1, -1), v(1, 1, 1), color); this.face(v(-1, -1, -1), v(-1, -1, 1), v(-1, 1, 1), v(-1, 1, -1), color);
    this.face(v(-1, 1, 1), v(1, 1, 1), v(1, 1, -1), v(-1, 1, -1), color); this.face(v(-1, -1, -1), v(1, -1, -1), v(1, -1, 1), v(-1, -1, 1), color);
  }
  /** Tubo o perfil de `a` a `b`, de `g` × `g`. */
  bar(a: THREE.Vector3, b: THREE.Vector3, g: number, color: THREE.Color, ref = new THREE.Vector3(0, 1, 0)) {
    const d = b.clone().sub(a), l = d.length(); d.divideScalar(l);
    const x = Math.abs(d.dot(ref)) > 0.95 ? new THREE.Vector3(1, 0, 0) : ref, s = d.clone().cross(x).normalize(), k = s.clone().cross(d);
    this.box(a.clone().add(b).multiplyScalar(0.5), d.multiplyScalar(l / 2), k.multiplyScalar(g / 2), s.multiplyScalar(g / 2), color);
  }
  mesh(name: string, material: THREE.Material, shadow: boolean) {
    const g = new THREE.BufferGeometry();
    for (const [k, a, n] of [['position', this.p, 3], ['normal', this.n, 3], ['color', this.c, 3], ['uv', this.uv, 2]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    const m = new THREE.Mesh(g, material); m.name = name; m.castShadow = shadow; m.receiveShadow = true; return m;
  }
}

export interface PitWall extends WallFrame { group: THREE.Group; /** Huecos de la valla. */ gaps: number; triangles: number; dispose(): void }

/** Construye el muro con su valla, su plataforma y el altillo. `shadows`: si el metal y el hormigón dan sombra. */
export function buildPitWall(site: WallSite, heightAt: (x: number, y: number) => number, shadows = true): PitWall {
  const frame = wallFrame(site, heightAt), { at, axes, side, standU } = frame;
  const group = new THREE.Group(); group.name = 'muro-de-boxes';
  const metal = new Pieces(), concrete = new Pieces(), panel = new Pieces(), mesh = new Pieces(), paint = new Pieces(), stand = new Pieces();
  const col = (c: string) => new THREE.Color(c), steel = col('#a3abb3'), steel2 = col('#7d868f'), grey = col('#b7bcc0'), deck = col('#9da3a8'), white = col('#ffffff'), joint = col('#5b6167'), yellow = col('#ffcf2e');
  const k = (v: THREE.Vector3, n: number) => v.clone().multiplyScalar(n);
  const M = WALL, top = M.height + M.fence, bend = top - 0.5, F = M.fenceAt, over = F + 0.32, line = -site.s;
  const from = Math.max(site.from + 0.2, -REACH.back), to = Math.min(site.to - 0.2, REACH.ahead);
  const diamonds = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => { const l = a.distanceTo(b) / 0.16, h = a.distanceTo(d) / 0.16; mesh.face(a, b, c, d, white, [0, 0, l, 0, l, h, 0, h]); };
  let gaps = 0;
  for (let i = Math.ceil(from / M.module); i < Math.floor(to / M.module); i++) {
    const u0 = i * M.module, u1 = u0 + M.module, um = u0 + M.module / 2, e = axes(um), [l0, l1] = side > 0 ? [u0, u1] : [u1, u0];
    // Hormigón: caras de detrás, de arriba y de delante, con un pelo de más sobre el muro de siempre; delante, su panel.
    concrete.face(at(l1, -M.half, 0), at(l0, -M.half, 0), at(l0, -M.half, M.height), at(l1, -M.half, M.height), grey);
    concrete.face(at(l0, M.half, M.height), at(l1, M.half, M.height), at(l1, -M.half, M.height), at(l0, -M.half, M.height), grey);
    concrete.face(at(l0, M.half, 0), at(l1, M.half, 0), at(l1, M.half, M.height), at(l0, M.half, M.height), grey);
    const onLine = line >= u0 && line < u1, v0 = 0.12, v1 = M.height - 0.07, odd = ((i % 2) + 2) % 2, face = M.half + 0.012;
    panel.face(at(l0, face, v0), at(l1, face, v0), at(l1, face, v1), at(l0, face, v1), white, onLine ? [0, 0, 1, 0, 1, 0.33, 0, 0.33] : side * (odd ? 1 : -1) > 0 ? [0, 0.67, 1, 0.67, 1, 1, 0, 1] : [0, 0.34, 1, 0.34, 1, 0.66, 0, 0.66]);
    metal.box(at(u0, face, M.height / 2), k(e.t, 0.012), k(e.y, M.height / 2), k(e.n, 0.006), joint);
    // Postes a los lados del hueco: perfil recto y remate inclinado hacia la pista.
    const h0 = um - M.gap / 2, h1 = um + M.gap / 2, z = M.height + M.gapHeight; gaps++;
    for (const u of [h0, h1]) {
      metal.bar(at(u, F, M.height), at(u, F, bend), 0.09, steel, e.t); metal.bar(at(u, F, bend), at(u, over, top), 0.08, steel, e.t);
      metal.box(at(u, F, M.height + 0.012), k(e.t, 0.11), k(e.y, 0.014), k(e.n, 0.12), steel2);
    }
    // Valla de rombos: paño entero entre huecos y paño de arriba sobre el hueco.
    for (const [a, b, low] of [[u0, h0, M.height + 0.04], [h1, u1, M.height + 0.04], [h0, h1, z]]) { diamonds(at(a, F, low), at(b, F, low), at(b, F, bend), at(a, F, bend)); diamonds(at(a, F, bend), at(b, F, bend), at(b, over, top), at(a, over, top)); }
    for (const [a, b] of [[u0, h0], [h1, u1]]) for (const zz of [M.height + 0.06, M.height + 0.62, z, M.height + 1.62]) metal.bar(at(a, F, zz), at(b, F, zz), 0.022, steel2);
    // El marco del hueco: dintel, umbral y los largueros de arriba.
    metal.bar(at(h0, F, z), at(h1, F, z), 0.06, steel); metal.bar(at(h0, F, M.height + 1.62), at(h1, F, M.height + 1.62), 0.022, steel2);
    metal.box(at(um, F, M.height + 0.02), k(e.t, M.gap / 2), k(e.y, 0.02), k(e.n, 0.13), steel2);
    metal.bar(at(u0, F, bend), at(u1, F, bend), 0.05, steel); metal.bar(at(u0, over, top), at(u1, over, top), 0.05, steel);
    // La plataforma, con el canto amarillo, y algún armario de cables lejos del equipo.
    metal.box(at(um, -M.half - M.deck / 2, M.platform / 2), k(e.t, M.module / 2), k(e.y, M.platform / 2), k(e.n, M.deck / 2), deck);
    paint.box(at(um, -M.half - M.deck - 0.004, M.platform - 0.03), k(e.t, M.module / 2), k(e.y, 0.03), k(e.n, 0.006), yellow);
    if (i % 2 === 0 && Math.abs(um) > 8) metal.box(at(u1, -M.half - 0.17, M.platform + 0.42), k(e.t, 0.36), k(e.y, 0.42), k(e.n, 0.16), steel2);
  }

  // El altillo: una cabina abierta sobre el muro, junto a la meta, con su escalera y el botón de las luces de salida.
  const A = STAND, u = standU, e = axes(u), v = A.front - A.depth / 2, z = A.floor, half = A.width / 2, L = (n: number) => k(e.t, n), Y = (n: number) => k(e.y, n), N = (n: number) => k(e.n, n), blue = col('#1c2430');
  stand.box(at(u, v, z - 0.06), L(half), Y(0.06), N(A.depth / 2), steel2);
  for (const s of [-1, 1]) {
    for (const w of [-0.5, -1.0]) stand.bar(at(u + s * (half - 0.12), w, 0), at(u + s * (half - 0.12), w, z), 0.1, steel, e.t);
    stand.bar(at(u + s * (half - 0.12), -1.0, 1.6), at(u + s * (half - 0.12), v - A.depth / 2, z - 0.06), 0.07, steel, e.t);
    stand.box(at(u + s * half, v, z + A.rail / 2), L(0.02), Y(A.rail / 2), N(A.depth / 2), blue);
    stand.bar(at(u + s * half, v - A.depth / 2, z), at(u + s * half, v - A.depth / 2, z + 2.55), 0.07, steel, e.t);
    stand.bar(at(u + s * half, v - A.depth / 2, z + 2.1), at(u + s * half, v + 0.35, z + 2.56), 0.04, steel, e.t);
  }
  for (const w of [A.front, v - A.depth / 2]) stand.box(at(u, w, z + A.rail / 2), L(half), Y(A.rail / 2), N(0.02), blue);
  stand.bar(at(u - half, A.front, z + A.rail + 0.02), at(u + half, A.front, z + A.rail + 0.02), 0.05, steel);
  stand.box(at(u, v - 0.12, z + 2.58), L(half + 0.1), Y(0.035), N(A.depth / 2 - 0.05), steel2);
  const [b0, b1] = side > 0 ? [u - half, u + half] : [u + half, u - half], band = A.front + 0.026;
  panel.face(at(b0, band, z + 0.3), at(b1, band, z + 0.3), at(b1, band, z + 0.78), at(b0, band, z + 0.78), white, [0, 0, 1, 0, 1, 0.16, 0, 0.16]);
  // La caja del botón, a la derecha del comisario (que mira a la pista).
  const bu = u - side * A.button;
  stand.box(at(bu, A.front - 0.12, z + A.rail - 0.02), L(0.12), Y(0.04), N(0.09), col('#30363d')); stand.box(at(bu, A.front - 0.1, z + A.rail + 0.03), L(0.03), Y(0.012), N(0.03), col('#e10600'));
  const steps = 9;
  for (let i = 0; i < steps; i++) stand.box(at(u - (half + 0.22 * (steps - i) - 0.1), -0.68, M.platform + (z - M.platform) * (i + 1) / (steps + 1)), L(0.13), Y(0.02), N(0.3), steel);
  for (const w of [-0.38, -0.98]) {
    const a = at(u - (half + 0.22 * steps + 0.05), w, M.platform), b = at(u - half, w, z);
    stand.bar(a, b, 0.05, steel2, e.n); stand.bar(a.clone().add(Y(0.95)), b.clone().add(Y(0.95)), 0.04, steel);
    for (const q of [0, 0.5, 1]) { const x = a.clone().lerp(b, q); stand.bar(x, x.clone().add(Y(0.95)), 0.035, steel, e.t); }
  }

  const poster = paintedTexture(1024, 1024, x => {
    const strip = (y: number, ground: string, ink: string) => { x.fillStyle = ground; x.fillRect(0, y, 1024, 342); x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = 'italic 800 235px "F-Uno Titular", "Barlow Condensed", sans-serif'; x.fillText('F-UNO', 512, y + 180, 900); };
    strip(0, '#14181f', '#ffffff'); strip(341, '#e8eaec', '#c60500');
    for (let i = 0; i < 18; i++) for (let j = 0; j < 6; j++) { x.fillStyle = (i + j) % 2 ? '#f2f3f4' : '#101215'; x.fillRect(i * 1024 / 18, 684 + j * 57, 58, 58); }
  });
  const net = paintedTexture(64, 64, x => { x.clearRect(0, 0, 64, 64); x.strokeStyle = 'rgba(196,203,210,1)'; x.lineWidth = 5; for (const [a, b, c, d] of [[-4, -4, 68, 68], [68, -4, -4, 68]]) { x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); } });
  if (net) net.wrapS = net.wrapT = THREE.RepeatWrapping;
  const both = { side: THREE.DoubleSide, vertexColors: true } as const, steelLook = new THREE.MeshStandardMaterial({ ...both, roughness: 0.55, metalness: 0.35 });
  const fence = mesh.mesh('valla', new THREE.MeshLambertMaterial({ ...both, map: net, transparent: true, depthWrite: false }), false); fence.renderOrder = 2; fence.receiveShadow = false;
  const meshes = [concrete.mesh('hormigon', new THREE.MeshLambertMaterial(both), shadows), metal.mesh('postes-y-plataforma', steelLook, shadows), stand.mesh('altillo', steelLook, shadows),
    paint.mesh('canto', new THREE.MeshLambertMaterial(both), false), panel.mesh('paneles', new THREE.MeshLambertMaterial({ ...both, map: poster }), false), fence];
  group.add(...meshes);
  return {
    ...frame, group, gaps, triangles: meshes.reduce((n, m) => n + m.geometry.attributes.position.count / 3, 0),
    dispose() { group.removeFromParent(); for (const m of meshes) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } poster?.dispose(); net?.dispose(); },
  };
}
