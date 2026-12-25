// [MC] lo propio de Marina Bay de noche. SkyPark sobre las tres torres, la noria, las cúpulas de la
// Esplanade, y los muros, vallas y neumáticos del borde de la pista.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { EdgeLook } from './character';
import type { Solids } from './solids';
import { Tira, barras, lienzo } from './pieces';
import { propia, barniz, luzMat, rgb } from './bigParts';
type P = [
  number,
  number
];
/** Las torres de Marina Bay Sands: la 3 y la 2 de OpenStreetMap, y la 1 (que allí no tiene contorno propio) siguiendo la curva. */
export function torresMBS(datos: any[]) {
  const t3 = datos.find(b => /Sands Tower 3/.test(b.n ?? ''));
  const t2 = datos.find(b => /Sands Tower 2/.test(b.n ?? ''));
  if (!t3 || !t2)
    return [];
  const c = (p: P[]) => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
  const a = c(t2.p);
  const g = 0.20;
  const cs = Math.cos(g);
  const sn = Math.sin(g);
  return [{ ...t2, o: 'mbs-1', n: 'Marina Bay Sands Tower 1', p: t2.p.map(([x, y]: P) => [a[0] - 52 + (x - a[0]) * cs - (y - a[1]) * sn, a[1] + 96 + (x - a[0]) * sn + (y - a[1]) * cs] as P) }];
}
export function singapur(e: {
  sol: Solids;
  track: any;
  sc: any;
  kit: any;
  items: any[];
  u: any;
  datos: any[];
  borde?: EdgeLook;
}) {
  const { sol, kit, items, u } = e;
  const grupo = new THREE.Group();
  const luces: THREE.MeshBasicMaterial[] = [];
  const info: Record<string, number> = {};
  grupo.name = 'mundo-singapur';
  const mete = (o: THREE.Object3D, n: string, s = true) => {
    o.name = `mundo-${n}`;
    o.traverse(q => {
      const m = q as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = s && !(m.material as THREE.Material).transparent;
        m.receiveShadow = true;
      }
    });
    grupo.add(o);
    return o;
  };
  const luz = (d: number, n: number, c: string) => {
    const m = luzMat(d, n, c);
    luces.push(m);
    return m;
  };
  // ── SkyPark ──
  const sky = e.datos.find(b => b.n === 'SkyPark');
  if (sky) {
    const p = sky.p as P[];
    sol.add('edificio', p.map(q => ({ x: q[0], y: q[1] })), 193, 203.6, 'skypark');
    const cx = p.reduce((s, q) => s + q[0], 0) / p.length;
    const cy = p.reduce((s, q) => s + q[1], 0) / p.length;
    const sh = new THREE.Shape(p.map(q => new THREE.Vector2(q[0], q[1])));
    const g = new THREE.ExtrudeGeometry(sh, { depth: 5, bevelEnabled: true, bevelThickness: 2.6, bevelSize: 3.2, bevelOffset: -3.2, bevelSegments: 4 }).rotateX(Math.PI / 2).translate(0, 201, 0);
    mete(new THREE.Mesh(g, propia(new THREE.MeshStandardMaterial({ color: '#dfe2e4', roughness: 0.4, side: THREE.DoubleSide }), u, 0.12)), 'skypark');
    const T = new Tira();
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const n = [(b[1] - a[1]) / l, 0, -(b[0] - a[0]) / l];
      const s = (n[0] * (a[0] - cx) + n[2] * (a[1] - cy)) > 0 ? 0.12 : -0.12;
      for (const [y0, y1] of [[196.2, 196.8], [203.7, 204.1]])
        T.quad([a[0] + n[0] * s, y0, a[1] + n[2] * s], [b[0] + n[0] * s, y0, b[1] + n[2] * s], [b[0] + n[0] * s, y1, b[1] + n[2] * s], [a[0] + n[0] * s, y1, a[1] + n[2] * s], n);
    });
    mete(new THREE.Mesh(T.geo(), luz(1, 2.2, '#cfe4ff')), 'skypark-luz', false);
  }
  // ── Noria ──
  const nor = items.find(i => i.model === 'noria');
  if (nor) {
    const G = new THREE.Group();
    const R = 72;
    const y0 = nor.height - R - 3;
    const N = 56;
    const l: [
      number[],
      number[],
      number
    ][] = [];
    const cab: [
      number[],
      number[],
      number
    ][] = [];
    const q = (k: number, r: number, z: number) => [Math.cos(k / N * 6.28319) * r, y0 + Math.sin(k / N * 6.28319) * r, z];
    for (let k = 0; k < N; k++) {
      for (const z of [-1.5, 1.5]) {
        l.push([q(k, R, z), q(k + 1, R, z), 0.26], [q(k, R - 2.6, z * 0.4), q(k + 1, R - 2.6, z * 0.4), 0.18], [q(k, R, z), q(k + 0.5, R - 2.6, z * 0.4), 0.10], [q(k + 0.5, R - 2.6, z * 0.4), q(k + 1, R, z), 0.10]);
      }
      l.push([q(k, R, -1.5), q(k, R, 1.5), 0.12]);
      cab.push([q(k, R - 2.6, 0), [0, y0, k % 2 ? 5 : -5], 0.05]);
    }
    for (const s of [-1, 1])
      for (const x of [-26, 26])
        l.push([[x, 0, s * 15], [0, y0, s * 6], 1.15]);
    for (const [x, c, k] of [[l, '#e4e8ec', 0.50], [cab, '#c9d2da', 0.45]] as [
      typeof l,
      string,
      number
    ][]) {
      const b = barras(x, c);
      b.material = propia(b.material as THREE.Material, u, k) as any;
      G.add(b);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 14, 20).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#dfe3e6', roughness: 0.4 }));
    hub.position.y = y0;
    G.add(hub);
    const cps = new THREE.InstancedMesh(new THREE.CapsuleGeometry(1.9, 3.4, 6, 14).rotateX(Math.PI / 2), barniz({ color: '#38506a', roughness: 0.12 }, u, 0.12, 1.1), 28);
    const int = new THREE.InstancedMesh(new THREE.CylinderGeometry(1.94, 1.94, 1.1, 14, 1, true).rotateX(Math.PI / 2), luz(0.8, 2.4, '#ffe2b0'), 28);
    const M = new THREE.Matrix4();
    for (let k = 0; k < 28; k++) {
      const a = k / 28 * 6.28319;
      M.makeTranslation(Math.cos(a) * (R + 2.6), y0 + Math.sin(a) * (R + 2.6), 0);
      cps.setMatrixAt(k, M);
      int.setMatrixAt(k, M);
    }
    G.add(cps, int);
    for (const [r, c, z] of [[R + 0.1, '#7a5cff', 1.8], [R + 0.1, '#7a5cff', -1.8], [R - 2.8, '#36c6ff', 0]] as [
      number,
      string,
      number
    ][]) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.24, 6, 168), luz(0.8, 4.6, c));
      t.position.set(0, y0, z);
      G.add(t);
    }
    const base = new THREE.Mesh(new THREE.CylinderGeometry(31, 33, 9, 48), barniz({ color: '#2c3a46', roughness: 0.15 }, u, 0.10, 0.5));
    base.position.y = 4.5;
    G.add(base);
    for (const y of [3.2, 6.2, 9.1]) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(y > 9 ? 31.2 : 32.4, 0.22, 5, 72).rotateX(Math.PI / 2), luz(0.9, 3.0, '#ffd9a0'));
      t.position.y = y;
      G.add(t);
    }
    for (const o of G.children)
      if ((o as THREE.InstancedMesh).isInstancedMesh)
        (o as THREE.InstancedMesh).computeBoundingSphere();
    sol.round('noria', nor.x, nor.y, 32.5, 0, 9);
    sol.box('noria', nor.x, nor.y, nor.heading, 2 * R, 5, y0 - R, y0 + R);
    G.position.set(nor.x, 0, nor.y);
    G.rotation.y = -nor.heading;
    mete(G, 'noria');
  }
  // ── Esplanade: dos cúpulas de cristal con sus miles de parasoles en punta ──
  const punta = new THREE.ConeGeometry(1.72, 2.3, 3, 1, true).translate(0, 0.75, 0);
  const alu = propia(new THREE.MeshStandardMaterial({ color: '#c9bfa6', roughness: 0.45, metalness: 0.4, side: THREE.DoubleSide }), u, 0.26);
  for (const it of items.filter(i => i.model === 'esplanade-domo')) {
    const G = new THREE.Group();
    const A = it.length / 2;
    const B = it.width / 2;
    const H = it.height * 0.98;
    const l: THREE.Matrix4[] = [];
    const O = new THREE.Object3D();
    const up = new THREE.Vector3(0, 1, 0);
    const n = new THREE.Vector3();
    for (let j = 0; j < 17; j++) {
      const f = 0.05 + j / 17 * 1.5;
      const r = Math.cos(f);
      const c = Math.max(6, Math.round(92 * r));
      for (let i = 0; i < c; i++) {
        const a = (i + (j % 2) * 0.5) / c * 6.28319;
        O.position.set(Math.cos(a) * r * A, Math.sin(f) * H, Math.sin(a) * r * B);
        n.set(O.position.x / (A * A), O.position.y / (H * H), O.position.z / (B * B)).normalize();
        O.quaternion.setFromUnitVectors(up, n.lerp(up, 0.25).normalize());
        const k = A / 48 * (0.75 + 0.5 * r);
        O.scale.set(k, k, k);
        O.updateMatrix();
        l.push(O.matrix.clone());
      }
    }
    const im = new THREE.InstancedMesh(punta, alu, l.length);
    l.forEach((m, i) => im.setMatrixAt(i, m));
    im.computeBoundingSphere();
    G.add(im);
    const cup = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 24, 0, 6.28319, 0, Math.PI / 2).scale(A * 0.985, H * 0.985, B * 0.985), barniz({ color: '#c98a3e', roughness: 0.12 }, u, 0.08, 1.15));
    G.add(cup);
    sol.box('edificio', it.x, it.y, it.heading, A * 1.7, B * 1.7, 0, H);
    G.position.set(it.x, 0, it.y);
    G.rotation.y = -it.heading;
    mete(G, 'esplanade');
    info.parasoles = (info.parasoles ?? 0) + l.length;
  }
  // ── Borde de la pista: muro de hormigón limpio, valla fina y neumáticos con su faja ──
  const pts = e.track.points as {
    x: number;
    y: number;
  }[];
  const rej = new Map<string, {
    x: number;
    y: number;
  }[]>();
  for (const q of pts) {
    const k = `${Math.floor(q.x / 60)},${Math.floor(q.y / 60)}`;
    (rej.get(k) ?? rej.set(k, []).get(k)!).push(q);
  }
  const lado = (x: number, y: number, nx: number, ny: number) => {
    let b: any = null;
    let d = Infinity;
    const i = Math.floor(x / 60);
    const j = Math.floor(y / 60);
    for (let p = -1; p <= 1; p++)
      for (let q = -1; q <= 1; q++)
        for (const o of rej.get(`${i + p},${j + q}`) ?? []) {
          const k = (o.x - x) ** 2 + (o.y - y) ** 2;
          if (k < d) {
            d = k;
            b = o;
          }
        }
    return b && (b.x - x) * nx + (b.y - y) * ny < 0 ? -1 : 1;
  };
  const mu = new Tira();
  const ma = new Tira();
  const cb = new Tira();
  const fa = new Tira();
  const led = new Tira();
  const B = e.borde, color = (c: string) => new THREE.Color(c).toArray() as number[];
  const banda = B?.band ? color(B.band) : null, gomas = B ? B.tyres.map(color) : [[0.62, 0.03, 0.04], [0.80, 0.80, 0.79]];
  const post: THREE.Matrix4[] = [];
  const gom: THREE.Matrix4[] = [];
  const O = new THREE.Object3D();
  for (const p of kit?.pieces ?? []) {
    if (!/^(valla_alta|bloque_hormigon|muro_neumaticos)$/.test(p.piece))
      continue;
    const c = Math.cos(p.heading);
    const s = Math.sin(p.heading);
    const n: P = [-s, c];
    const k = lado(p.x, p.y, n[0], n[1]);
    const z = p.z ?? 0;
    const L = p.piece === 'valla_alta' ? 8 : p.piece === 'bloque_hormigon' ? 2.04 : 10;
    const at = (a: number, f: number, y: number) => [p.x + c * a + n[0] * f * k, z + y, p.y + s * a + n[1] * f * k];
    const F = [n[0] * k, 0, n[1] * k];
    const h = L / 2;
    sol.box(p.piece === 'valla_alta' ? 'valla' : p.piece === 'bloque_hormigon' ? 'barrera' : 'neumaticos', p.x, p.y, p.heading, L, p.piece === 'muro_neumaticos' ? 1.36 : 0.4, z + (p.piece === 'valla_alta' ? 0.9 : 0), z + (p.piece === 'valla_alta' ? 3.75 : 1.02));
    if (p.piece === 'bloque_hormigon') {
      const v = (p.x + p.y) * 0.13;
      for (const e2 of [1, -1]) {
        const w = 0.27 * e2;
        const w2 = 0.12 * e2;
        mu.quad(at(-h, w, 0), at(h, w, 0), at(h, w2 * 1.5, 0.38), at(-h, w2 * 1.5, 0.38), [F[0] * e2, 0.4, F[2] * e2], [v, 0, v + 0.5, 0, v + 0.5, 0.35, v, 0.35]);
        mu.quad(at(-h, w2 * 1.5, 0.38), at(h, w2 * 1.5, 0.38), at(h, w2, 1.0), at(-h, w2, 1.0), [F[0] * e2, 0.1, F[2] * e2], [v, 0.35, v + 0.5, 0.35, v + 0.5, 1, v, 1]);
      }
      if (banda) fa.quad(at(-h, 0.172, 0.58), at(h, 0.172, 0.58), at(h, 0.150, 0.88), at(-h, 0.150, 0.88), [F[0], 0.1, F[2]], undefined, banda);
      if (B?.light) led.quad(at(-h, 0.135, 0.955), at(h, 0.135, 0.955), at(h, 0.13, 1.0), at(-h, 0.13, 1.0), F);
      mu.quad(at(-h, 0.12, 1), at(h, 0.12, 1), at(h, -0.12, 1), at(-h, -0.12, 1), [0, 1, 0], [v, 0.9, v + 0.5, 0.9, v + 0.5, 1, v, 1]);
    }
    else if (p.piece === 'valla_alta') {
      ma.quad(at(-h, 0, 0.9), at(h, 0, 0.9), at(h, 0, 3.1), at(-h, 0, 3.1), F, [0, 0, 20, 0, 20, 5.5, 0, 5.5]);
      ma.quad(at(-h, 0, 3.1), at(h, 0, 3.1), at(h, 0.6, 3.75), at(-h, 0.6, 3.75), F, [0, 0, 20, 0, 20, 2.2, 0, 2.2]);
      for (const y of [0.95, 1.65, 2.4, 3.1])
        cb.quad(at(-h, 0.02, y - 0.013), at(h, 0.02, y - 0.013), at(h, 0.02, y + 0.013), at(-h, 0.02, y + 0.013), F);
      for (const a of [-h, 0]) {
        const q = at(a, -0.05, 0);
        O.position.set(q[0], q[1], q[2]);
        O.rotation.set(0, -Math.atan2(F[2], F[0]), 0);
        O.scale.setScalar(1);
        O.updateMatrix();
        post.push(O.matrix.clone());
      }
    }
    else {
      for (let i = 0; i < 4; i++) {
        const a0 = -h + i * 2.5;
        const col = gomas[i % 2];
        for (const e2 of [1, -1])
          fa.quad(at(a0, 0.68 * e2, 0.02), at(a0 + 2.5, 0.68 * e2, 0.02), at(a0 + 2.5, 0.68 * e2, 1.02), at(a0, 0.68 * e2, 1.02), [F[0] * e2, 0, F[2] * e2], undefined, col);
      }
      for (let i = 0; i < 15; i++)
        for (const f of [-0.33, 0.33]) {
          const q = at(-h + 0.33 + i * 0.667, f, 0.88);
          O.position.set(q[0], q[1], q[2]);
          O.rotation.set(0, i, 0);
          O.scale.setScalar(1);
          O.updateMatrix();
          gom.push(O.matrix.clone());
        }
    }
  }
  const hor = lienzo(512, 128, g => {
    g.fillStyle = '#cbc8c0';
    g.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(${Math.random() < 0.6 ? '52,50,47' : '244,242,236'},${Math.random() * 0.06})`;
      const s = 2 + Math.random() * 22;
      g.fillRect(Math.random() * 512, Math.random() * 128, s, s * (0.4 + Math.random() * 2));
    }
    g.fillStyle = 'rgba(25,25,25,.55)';
    for (const x of [0, 256])
      g.fillRect(x, 0, 3, 128);
    g.fillStyle = 'rgba(20,18,16,.28)';
    g.fillRect(0, 100, 512, 28);
  });
  const red = lienzo(128, 128, g => {
    g.clearRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(176,184,190,1)';
    g.lineWidth = 2.4;
    for (let k = 0; k <= 8; k++) {
      g.beginPath();
      g.moveTo(k * 16, 0);
      g.lineTo(k * 16, 128);
      g.moveTo(0, k * 16);
      g.lineTo(128, k * 16);
      g.stroke();
    }
  });
  const mp = propia(new THREE.MeshStandardMaterial({ color: '#79828a', roughness: 0.5, metalness: 0.4 }), u, 0.22);
  if (mu.v.length)
    mete(new THREE.Mesh(mu.geo(), propia(new THREE.MeshStandardMaterial({ map: hor, color: B?.wall ?? '#ffffff', roughness: 0.9 }), u, B ? 0.42 : 0.10)), 'muro');
  if (led.v.length)
    mete(new THREE.Mesh(led.geo(), luz(0.55, 2.6, B!.light!)), 'tira-luz', false);
  if (fa.v.length)
    mete(new THREE.Mesh(fa.geo(), propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), u, B ? 0.5 : 0.12)), 'faja');
  if (ma.v.length) {
    const m = mete(new THREE.Mesh(ma.geo(), propia(new THREE.MeshStandardMaterial({ map: red, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 0.5 }), u, 0.16)), 'red', false);
    m.renderOrder = 3;
    mete(new THREE.Mesh(cb.geo(), propia(new THREE.MeshStandardMaterial({ color: '#79828a', roughness: 0.5, metalness: 0.4 }), u, 0.22)), 'cable', false);
  }
  const copia = (g: THREE.BufferGeometry, m: THREE.Material, l: THREE.Matrix4[], n: string) => {
    if (!l.length)
      return;
    const im = new THREE.InstancedMesh(g, m, l.length);
    l.forEach((q, i) => im.setMatrixAt(i, q));
    im.computeBoundingSphere();
    mete(im, n);
  };
  copia(mergeGeometries([new THREE.CylinderGeometry(0.04, 0.05, 3.12, 7).translate(0, 1.56, 0), new THREE.CylinderGeometry(0.032, 0.04, 0.90, 7).translate(0, 0.45, 0).rotateZ(-0.74).translate(0, 3.10, 0)]), mp, post, 'poste-valla');
  copia(new THREE.TorusGeometry(0.23, 0.105, 5, 11).rotateX(Math.PI / 2).scale(1, 1.15, 1).translate(0, 0.10, 0), new THREE.MeshStandardMaterial({ color: '#17181a', roughness: 0.9 }), gom, 'neumatico');
  info.vallas = post.length / 2;
  info.neumaticos = gom.length;
  return { grupo, info, luz(noche: boolean) {
      for (const l of luces)
        l.userData.set(noche);
    } };
}
