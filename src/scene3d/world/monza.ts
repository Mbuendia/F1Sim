/**
 * [MC1] Monza: el parque real. El peralte de hormigón del óvalo de 1955, con su raya amarilla, sus contrafuertes y la chapa oxidada,
 * que pasa por encima de la pista de hoy; el podio volado sobre la recta, las viejas cocheras, los robles, el Lambro y los Alpes.
 */
import * as THREE from 'three';
import { barniz, propia, rgb } from './bigParts';
import { beside, flags, massif, parking, signboards } from './extras';
import { FLYOVER, NORTH, SOUTH, STRAIGHT } from './monzaOval';
import { clearance, type Site } from './sites';
import { dice, grained, lienzo, smooth, Tira, Workshop, type P, type Part } from './workshop';

type V = [number, number, number]; type Bar = [number[], number[], number];
const LAP = 5793, WHITE = rgb('#ece8de'), CONCRETE = rgb('#b3aea2'), OLD = rgb('#8f8a7e');
const az = (degrees: number) => (degrees - 90) * Math.PI / 180;

/** Un camino con un punto cada `step` metros. */
function even(path: P[], step: number): P[] {
  const out: P[] = []; let rest = 0;
  for (let i = 0; i + 1 < path.length; i++) { const [a, b] = [path[i], path[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); for (; rest < l; rest += step) out.push([a[0] + (b[0] - a[0]) * rest / l, a[1] + (b[1] - a[1]) * rest / l]); rest -= l; }
  return out;
}

/** El peralte: 10,5 m de losa que sube hasta 5,6 m con un 80 % de pendiente arriba, sobre costillas de hormigón. */
function oval(w: Workshop, s: Site): void {
  const near = clearance(s), S = new Tira(), C = new Tira(), R = new Tira(), I = 5, W = 10.5, H = 5.6, K = 8, STEP = 4;
  for (const path of [NORTH, SOUTH]) {
    const p = even(path, STEP), n = p.length, fly = p.reduce((b, q, i) => (Math.hypot(q[0] - FLYOVER[0], q[1] - FLYOVER[1]) < Math.hypot(p[b][0] - FLYOVER[0], p[b][1] - FLYOVER[1]) ? i : b), 0), crosses = Math.hypot(p[fly][0] - FLYOVER[0], p[fly][1] - FLYOVER[1]) < 20;
    const st = p.map((q, i) => {
      const a = p[Math.max(0, i - 2)], b = p[Math.min(n - 1, i + 2)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, N: P = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l], ds = crosses ? Math.abs(i - fly) * STEP : 1e4;
      return { q, N, ds, h: 7.7 * smooth(104, 18, ds), b: smooth(0, 70, i * STEP) * smooth(0, 70, (n - 1 - i) * STEP) * (0.18 + 0.82 * smooth(14, 60, ds)), ok: ds < 44 || near(q[0], q[1]) > s.half + 14, over: near(q[0], q[1]) < s.half + 13 };
    }), at = (k: number, e: typeof st[0], dy = 0): V => { const r = -I + W * k / K; return [e.q[0] + e.N[0] * r, e.h + 0.07 + e.b * H * Math.pow(k / K, 1.6) + dy, e.q[1] + e.N[1] * r]; };
    for (let i = 0; i + 1 < n; i++) {
      const a = st[i], b = st[i + 1]; if (!a.ok || !b.ok) continue;
      const u0 = i * STEP / 24, u1 = (i + 1) * STEP / 24, out: V = [a.N[0], 0, a.N[1]], inn: V = [-a.N[0], 0, -a.N[1]], top = at(K, a), topB = at(K, b), foot = at(0, a), footB = at(0, b);
      for (let k = 0; k < K; k++) { const slope = a.b * H * 1.6 * Math.pow((k + 0.5) / K, 0.6) / W, l = Math.hypot(1, slope); S.quad(at(k, a), at(k, b), at(k + 1, b), at(k + 1, a), [-a.N[0] * slope / l, 1 / l, -a.N[1] * slope / l], [u0, k / K, u1, k / K, u1, (k + 1) / K, u0, (k + 1) / K]); }
      const low = (v: V, h: number): V => [v[0], h, v[2]], in1 = (v: V, d: number): V => [v[0] - a.N[0] * d, v[1], v[2] - a.N[1] * d];
      // Canto de arriba y, por detrás, la losa en sombra y una costilla cada cuatro metros.
      C.quad(top, topB, [topB[0], topB[1] - 0.45, topB[2]], [top[0], top[1] - 0.45, top[2]], out, undefined, CONCRETE);
      if (a.over) { const z = a.h - 0.95; C.quad(low(foot, z), low(footB, z), low(topB, z), low(top, z), [0, -1, 0], undefined, OLD.map(v => v * 0.7)); C.quad(low(top, z), low(topB, z), topB, top, out, undefined, CONCRETE); C.quad(low(foot, z), low(footB, z), footB, foot, inn, undefined, CONCRETE); w.sol.wall('puente', { x: a.q[0], y: a.q[1] }, { x: b.q[0], y: b.q[1] }, W, z, a.h + 1.2); }
      else {
        if (a.b * H > 0.6) { const lip = in1([top[0], top[1] - 0.4, top[2]], 0.2), lipB = in1([topB[0], topB[1] - 0.4, topB[2]], 0.2), mid = at(4, a, -0.3), midB = at(4, b, -0.3); C.quad(mid, midB, lipB, lip, [a.N[0] * 0.6, -0.8, a.N[1] * 0.6], undefined, OLD.map(v => v * 0.55)); const c = [a.q[0] - b.q[0], 0, a.q[1] - b.q[1]], l = Math.hypot(c[0], c[2]) || 1, t = [c[0] / l * 0.22, 0, c[2] / l * 0.22], rib = (d: number, h: number, e: number): V => { const v = in1(top, d); return [v[0] + t[0] * e, h, v[2] + t[2] * e]; }; for (const e of [-1, 1]) C.quad(rib(0.1, 0, e), rib(6.2, 0, e), rib(6.2, at(3.4, a)[1] - 0.2, e), rib(0.1, top[1] - 0.4, e), [t[0] * e * 4.5, 0, t[2] * e * 4.5], undefined, OLD); C.quad(rib(0.1, 0, -1), rib(0.1, 0, 1), rib(0.1, top[1] - 0.4, 1), rib(0.1, top[1] - 0.4, -1), out, undefined, CONCRETE); }
        else if (a.h > 0.15) C.quad(low(top, 0), low(topB, 0), topB, top, out, undefined, OLD);
        if (a.h > 0.15) C.quad(low(foot, 0), low(footB, 0), footB, foot, inn, undefined, OLD);
        if (a.h > 0.15 || a.b * H > 0.6) w.sol.wall('peralte', { x: a.q[0], y: a.q[1] }, { x: b.q[0], y: b.q[1] }, W, 0, a.h + a.b * H + 0.4); else w.sol.wall('peralte', { x: a.q[0], y: a.q[1] }, { x: b.q[0], y: b.q[1] }, W, 0, 0.2);
      }
      // El guardarraíl oxidado de lo alto.
      const rail = (e: typeof a, h: number): V => { const v = at(K, e, h); return [v[0] - e.N[0] * 0.25, v[1], v[2] - e.N[1] * 0.25]; }; for (const h of [0.34, 0.74]) { R.quad(rail(a, h), rail(b, h), rail(b, h + 0.3), rail(a, h + 0.3), inn, [u0 * 3, 0, u1 * 3, 0, u1 * 3, 1, u0 * 3, 1]); R.quad(rail(a, h), rail(b, h), rail(b, h + 0.3), rail(a, h + 0.3), out, [u0 * 3, 0, u1 * 3, 0, u1 * 3, 1, u0 * 3, 1]); } const j = rail(a, 0), t: V = [(b.q[0] - a.q[0]) / STEP * 0.07, 0, (b.q[1] - a.q[1]) / STEP * 0.07]; R.quad([j[0] - t[0], j[1], j[2] - t[2]], [j[0] + t[0], j[1], j[2] + t[2]], [j[0] + t[0], j[1] + 1.05, j[2] + t[2]], [j[0] - t[0], j[1] + 1.05, j[2] - t[2]], inn, [0, 0, 0.02, 0, 0.02, 1, 0, 1]);
    }
  }
  // La recta que unía los dos peraltes, con su asfalto viejo.
  const F = new Tira(), q = even(STRAIGHT, 8); for (let i = 0; i + 1 < q.length; i++) { const [a, b] = [q[i], q[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, N = [(b[1] - a[1]) / l * 5, -(b[0] - a[0]) / l * 5]; if (near(a[0], a[1]) < s.half + 12) continue; F.quad([a[0] - N[0], 0.07, a[1] - N[1]], [b[0] - N[0], 0.07, b[1] - N[1]], [b[0] + N[0], 0.07, b[1] + N[1]], [a[0] + N[0], 0.07, a[1] + N[1]], [0, 1, 0], undefined, rgb('#6c6a64')); }
  w.add(new THREE.Mesh(F.geo(), grained({}, s.u, { grain: 0.8, night: 0.15 })), 'ovalo-recta', false);
  const slab = lienzo(1024, 512, g => {
    const r = dice(55); g.fillStyle = '#a7a397'; g.fillRect(0, 0, 1024, 512);
    for (let i = 0; i < 1500; i++) { const v = 120 + r() * 70; g.fillStyle = `rgba(${v},${v - 4},${v - 14},${0.10 + r() * 0.12})`; g.fillRect(r() * 1024, r() * 512, 8 + r() * 70, 3 + r() * 16); }
    for (let i = 0; i < 70; i++) { const x = r() * 1024, k = g.createLinearGradient(0, 0, 0, 512); k.addColorStop(0, 'rgba(52,50,42,.45)'); k.addColorStop(1, 'rgba(52,50,42,0)'); g.fillStyle = k; g.fillRect(x, 0, 2 + r() * 12, 160 + r() * 340); }
    g.strokeStyle = 'rgba(46,44,38,.75)'; g.lineWidth = 3; for (let x = 0; x <= 1024; x += 1024 / 6) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); } g.lineWidth = 2; for (const y of [170, 340]) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); }
    g.strokeStyle = 'rgba(40,40,34,.55)'; g.lineWidth = 1.4; for (let i = 0; i < 26; i++) { let x = r() * 1024, y = r() * 512; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 9; k++) { x += (r() - 0.5) * 60; y += (r() - 0.5) * 60; g.lineTo(x, y); } g.stroke(); }
    // Hierba en el pie, la raya amarilla y la blanca a trazos.
    for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(${60 + r() * 30},${84 + r() * 30},38,.55)`; g.fillRect(r() * 1024, 494 + r() * 18, 6 + r() * 16, 18); } g.fillStyle = 'rgba(216,150,38,.82)'; g.fillRect(0, 424, 1024, 9); g.fillStyle = 'rgba(236,232,220,.55)'; for (let x = 0; x < 1024; x += 256) g.fillRect(x, 250, 128, 6);
  });
  w.add(new THREE.Mesh(S.geo(), propia(new THREE.MeshStandardMaterial({ map: slab, roughness: 0.95, side: THREE.DoubleSide }), s.u, 0.35)), 'peralte'); w.add(new THREE.Mesh(C.geo(), grained({ side: THREE.DoubleSide }, s.u, { grain: 0.7, night: 0.3 })), 'peralte-costillas');
  const rust = lienzo(256, 32, g => { const r = dice(8); g.fillStyle = '#7d4527'; g.fillRect(0, 0, 256, 32); for (let i = 0; i < 260; i++) { g.fillStyle = ['rgba(150,86,46,.4)', 'rgba(70,38,24,.4)', 'rgba(150,140,130,.25)'][Math.floor(r() * 3)]; g.fillRect(r() * 256, r() * 32, 3 + r() * 22, 2 + r() * 7); } g.fillStyle = 'rgba(30,16,10,.5)'; g.fillRect(0, 13, 256, 5); }); w.add(new THREE.Mesh(R.geo(), propia(new THREE.MeshStandardMaterial({ map: rust, roughness: 0.85, metalness: 0.2 }), s.u, 0.35)), 'peralte-guardarrail');
}

/** El podio: un disco de acero que vuela sobre el borde de la recta, con su viga roja hasta el edificio de boxes y un solo pilar. */
function podium(w: Workshop, s: Site): void {
  const pts = s.axis as { x: number; y: number }[], i = Math.round(23 / LAP * pts.length), a = pts[i - 2], b = pts[i + 2], l = Math.hypot(b.x - a.x, b.y - a.y), t = [(b.x - a.x) / l, (b.y - a.y) / l], lane = s.pit.fastLane.reduce((m, q) => (Math.hypot(q.x - pts[i].x, q.y - pts[i].y) < Math.hypot(m.x - pts[i].x, m.y - pts[i].y) ? q : m)), side = Math.sign((lane.x - pts[i].x) * -t[1] + (lane.y - pts[i].y) * t[0]), n = [-t[1] * side, t[0] * side], L = (lane.x - pts[i].x) * n[0] + (lane.y - pts[i].y) * n[1];
  // Marco: v, de la recta hacia los boxes; u, a lo largo.
  const O = w.O.en(pts[i].x, pts[i].y, 0, Math.atan2(n[1], n[0])), Z = 9.2, c = 7.2, Rr = 5.4, post = Math.min(L - s.pit.fastLaneWidth / 2 - 1.1, s.half + 3.2);
  O.torno('acero', 0, post, 0, [[1.25, 0], [1.05, 0.5], [0.72, 1.4], [0.72, Z - 3], [1.8, Z - 1.1]], rgb('#c9c7c0'), 24);
  O.torno('acero', 0, c, Z - 1.1, [[1.6, -0.5], [Rr - 0.5, 0.35], [Rr, 0.75], [Rr, 1.1], [0, 1.12]], [rgb('#b9bec2'), rgb('#d9dcde'), rgb('#e8eaeb'), rgb('#8f979c')], 48);
  O.torno('neon', 0, c, Z - 0.62, [[Rr + 0.03, 0], [Rr + 0.03, 0.16]], [1, 1, 1], 48); O.torno('vidrio', 0, c, Z, [[Rr - 0.1, 0], [Rr - 0.1, 1.1]], rgb('#9fb6bf'), 48);
  const top: Bar[] = [], far = L + 7.6; for (let k = 0; k < 48; k++) { const g = k / 48 * 6.283, h = (k + 1) / 48 * 6.283; top.push([O.p(Math.cos(g) * (Rr - 0.1), c + Math.sin(g) * (Rr - 0.1), Z + 1.12), O.p(Math.cos(h) * (Rr - 0.1), c + Math.sin(h) * (Rr - 0.1), Z + 1.12), 0.045]); } w.bars(top, '#e6e8e9', 'podio-baranda', 0.6);
  for (const u of [-1.9, 1.9]) O.caja('rojo', u - 0.22, u + 0.22, c + 3, far, Z - 1.15, Z - 0.35, rgb('#c4121f'), true); O.caja('acero', -1.7, 1.7, c + 4.6, far, Z - 0.42, Z - 0.2, rgb('#9aa1a6'), true); for (const u of [-1.7, 1.7]) O.caja('vidrio', u - 0.04, u + 0.04, c + 4.8, far, Z - 0.2, Z + 0.9, rgb('#9fb6bf'));
  // Los tres escalones y el telón de cuadros blancos y azules, de cara a la recta.
  O.caja('blanco', -1.0, 1.0, c + 0.4, c + 1.9, Z, Z + 0.62, WHITE); O.caja('blanco', -3.0, -1.0, c + 0.4, c + 1.9, Z, Z + 0.40, WHITE); O.caja('blanco', 1.0, 3.0, c + 0.4, c + 1.9, Z, Z + 0.26, WHITE);
  const T = new Tira(), wall = lienzo(1024, 512, g => { for (let x = 0; x < 16; x++) for (let y = 0; y < 8; y++) { g.fillStyle = (x + y) % 2 ? '#f3f2ec' : '#1c4f9e'; g.fillRect(x * 64, y * 64, 64, 64); } g.fillStyle = '#f3f2ec'; g.fillRect(150, 150, 724, 212); g.fillStyle = '#c4121f'; g.font = '900 120px Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('MONZA', 512, 222); g.fillStyle = '#1c4f9e'; g.font = '700 46px Arial, sans-serif'; g.fillText("GRAN PREMIO D'ITALIA", 512, 318); });
  T.quad(O.p(4.2, c + 2.9, Z), O.p(-4.2, c + 2.9, Z), O.p(-4.2, c + 2.9, Z + 3.6), O.p(4.2, c + 2.9, Z + 3.6), O.n(0, -1), [1, 0, 0, 0, 0, 1, 1, 1]); w.add(new THREE.Mesh(T.geo(), propia(new THREE.MeshStandardMaterial({ map: wall, roughness: 0.6 }), s.u, 1.0)), 'podio-telon'); O.caja('acero', -4.4, 4.4, c + 2.95, c + 3.15, Z, Z + 3.8, rgb('#2b3035'));
  const at = (v: number): P => [pts[i].x + n[0] * v, pts[i].y + n[1] * v], C = at(c), Q = at(post), m = at((c + Rr + far) / 2); w.sol.round('podio', C[0], C[1], Rr, Z - 1.6, Z + 3.8); w.sol.round('pilar', Q[0], Q[1], 0.8, 0, Z - 1.6); w.sol.box('podio', m[0], m[1], Math.atan2(n[1], n[0]), far - c - Rr, 4.4, Z - 1.2, Z + 1);
}

/** Las cocheras viejas: catorce portones de madera verde bajo un tejado de teja. */
function oldGarages(w: Workshop, s: Site): void {
  const x = 343, y = 1540, z = s.ground(x, y), O = w.O.en(x, y, z, 1.71), n = 14, U = 32.4, cream = rgb('#e6d3a8'), green = rgb('#3d5d48'), tile = rgb('#a9573a');
  O.caja('estuco', -U, U, -6, 6, 0, 4.3, cream); O.caja('estuco', -U - 0.15, U + 0.15, 5.9, 6.12, 3.55, 4.3, rgb('#d3bb86'));
  for (let i = 0; i < n; i++) { const u = -U + (i + 0.5) * 2 * U / n; O.caja('madera', u - 1.72, u + 1.72, 6, 6.1, 0, 2.95, green); O.caja('madera', u - 0.03, u + 0.03, 6.1, 6.14, 0, 2.95, rgb('#22362b')); for (const e of [-1, 1]) for (const h of [0.5, 1.5, 2.5]) O.caja('madera', u + e * 0.88 - 0.7, u + e * 0.88 + 0.7, 6.1, 6.14, h - 0.07, h + 0.07, rgb('#2e4a3a')); O.caja('estuco', u - 1.95, u + 1.95, 6.0, 6.16, 2.95, 3.2, rgb('#f2e6c8')); O.torno('lampara', u, 6.35, 3.35, [[0.02, 0.2], [0.2, 0], [0, -0.02]], [1, 1, 1], 10); }
  const T = w.O.m('teja'), H = 7.0; for (const e of [-1, 1]) for (let k = 0; k < 7; k++) { const v0 = 6.9 * (1 - k / 7), v1 = 6.9 * (1 - (k + 1) / 7), h0 = 4.15 + (H - 4.15) * k / 7, h1 = 4.15 + (H - 4.15) * (k + 1) / 7, g = tile.map(c => c * (0.9 + 0.2 * (k % 2))); T.quad(O.p(-U - 0.6, v0 * e, h0 + 0.09), O.p(U + 0.6, v0 * e, h0 + 0.09), O.p(U + 0.6, v1 * e, h1), O.p(-U - 0.6, v1 * e, h1), O.n(0, e * 0.4, 0.92), undefined, g); T.quad(O.p(-U - 0.6, v0 * e, h0 - 0.02), O.p(U + 0.6, v0 * e, h0 - 0.02), O.p(U + 0.6, v0 * e, h0 + 0.09), O.p(-U - 0.6, v0 * e, h0 + 0.09), O.n(0, e), undefined, g.map(c => c * 0.8)); }
  for (const e of [-1, 1]) w.O.m('estuco').quad(O.p(U * e, -6, 4.3), O.p(U * e, 6, 4.3), O.p(U * e, 0, H - 0.1), O.p(U * e, 0, H - 0.1), O.n(e, 0), undefined, cream); w.sol.box('edificio', x, y, 1.71 - Math.PI / 2, 2 * U + 1, 13, z, z + 7);
}

export function monza(s: Site): Part {
  const w = new Workshop('monza', s.sol, s.u, s.ground);
  w.mats.acero = propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.45, side: THREE.DoubleSide }), s.u, 0.5); w.mats.rojo = propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), s.u, 0.7); w.mats.blanco = propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }), s.u, 0.9); w.mats.neon = w.light(0.8, 3.4, '#fff2da'); w.mats.lampara = w.light(0.7, 4, '#ffd9a0'); w.mats.madera = grained({}, s.u, { grain: 0.8, night: 0.4 }); w.mats.teja = grained({ side: THREE.DoubleSide }, s.u, { grain: 1, night: 0.2 }); void barniz;
  oval(w, s); podium(w, s); oldGarages(w, s);
  signboards(w, s, LAP, [[640, -1, 'PRIMA VARIANTE'], [1120, -1, 'CURVA GRANDE'], [1980, -1, 'VARIANTE DELLA ROGGIA'], [2420, -1, 'CURVE DI LESMO'], [3820, 1, 'VARIANTE ASCARI'], [5080, -1, 'CURVA PARABOLICA']], { size: [9.6, 1.5], low: 2.3, off: 13, back: '#f3f1ea', ink: '#0a6b3f', trim: '#c8102e' });
  const italy = (g: CanvasRenderingContext2D, W: number, H: number) => { for (const [k, c] of [[0, '#12803f'], [1, '#f5f3ec'], [2, '#cb2331']] as [number, string][]) { g.fillStyle = c; g.fillRect(k * W / 3, 0, W / 3 + 1, H); } }, red = (g: CanvasRenderingContext2D, W: number, H: number) => { g.fillStyle = '#cf1019'; g.fillRect(0, 0, W, H); g.fillStyle = '#f5c518'; g.fillRect(0, H * 0.42, W, H * 0.16); };
  const row = [...beside(s, LAP, 430, 720, 18, 15, 1, 1.4, 11), ...beside(s, LAP, 4900, 5080, 18, 17, -1, 1.4, 11), ...beside(s, LAP, 4260, 4640, 24, 15, -1, 1.4, 11)]; flags(w, 'italia', row.filter((_, i) => i % 2 === 0), [3.4, 2.2], 10.5, italy); flags(w, 'rossa', row.filter((_, i) => i % 2 === 1), [3.4, 2.2], 10.5, red);
  parking(w, s, [{ x: 640, y: 1760, r: 1.64, l: 260, w: 62 }, { x: 372, y: 2090, r: 1.64, l: 150, w: 60 }], ['#e8e8e6', '#17191c', '#8d9499', '#b01e22', '#1f3f73', '#d9d9d4', '#2b2e33', '#c4121f', '#6d7278']);
  // Los Alpes de Lecco al norte (San Primo, los Cuernos de Canzo, las Grignas y el Resegone) y, a 115 km, el Monte Rosa nevado.
  const c = { cx: 620, cy: 1300 }, line = (l: [number, number][]) => l.map(([b, h]) => [az(b), h] as [number, number]);
  w.grupo.add(massif(s.u, { ...c, r: 60000, shape: line([[-62, 0], [-50, 1500], [-40, 2300], [-30, 2100], [-18, 2600], [-6, 2400], [6, 2700], [18, 2500], [32, 2700], [48, 2300], [64, 1700], [80, 0]]), rough: 420, jag: 520, broad: 2.4, seed: 14, tone: '#8b98a8', haze: 0.66 }));
  w.grupo.add(massif(s.u, { ...c, r: 34000, shape: line([[-58, 0], [-46, 620], [-38, 900], [-31, 1190], [-25, 820], [-16, 780], [-7, 1460], [-3, 1080], [2, 1380], [5, 1656], [8, 1230], [11, 1700], [12.4, 1904], [13.6, 1870], [15.5, 1360], [20, 1080], [25, 1500], [27, 1760], [28.4, 1833], [30, 1700], [34, 1180], [40, 1260], [46, 1410], [54, 960], [70, 860], [88, 420], [108, 0]]), rough: 190, jag: 300, broad: 2, seed: 5, tone: '#5f7185', haze: 0.46 }));
  w.grupo.add(massif(s.u, { ...c, r: 115000, shape: line([[276, 0], [280, 1500], [284, 2500], [286.5, 3300], [288, 3560], [289.4, 3420], [291, 2900], [294, 2300], [299, 2100], [304, 1200], [308, 0]]), rough: 420, jag: 500, broad: 1.6, seed: 22, tone: '#8794a6', haze: 0.52, snow: 1900 }));
  return w.done();
}
