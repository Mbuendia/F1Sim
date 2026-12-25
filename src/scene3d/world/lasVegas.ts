/**
 * [MC1] Las Vegas: el Strip de noche. Torre Eiffel dorada, fuentes del lago, noria, campanile, arco, marquesinas de neón, pantallas
 * gigantes, monorraíl por su viaducto de verdad y las montañas del desierto al fondo.
 */
import * as THREE from 'three';
import { propia, rgb } from './bigParts';
import { ridge } from './coast';
import { clearance, type Site } from './sites';
import { barras, dice, grained, ribbon, screen, Tira, wheel, within, Workshop, type P, type Part } from './workshop';

type V = number[];
const GOLD = '#d7a24a';

/** Media altura de la de París: cuatro patas de celosía curvadas, tres plataformas y antena. */
function eiffel(w: Workshop, x: number, y: number, a: number): void {
  const H = 165, half = (h: number) => 1.1 + 23.5 * Math.pow(1 - h / H, 2.35) + 2.4 * (1 - h / H), l: [V, V, number][] = [], leg = (h: number) => Math.max(0.9, 7.2 * Math.pow(1 - h / H, 1.25)), steps: number[] = [];
  for (let h = 0, d = 7.5; h < 118; h += d, d *= 0.955) steps.push(h); steps.push(118);
  for (let i = 0; i + 1 < steps.length; i++) {
    const [h0, h1] = [steps[i], steps[i + 1]], A = half(h0), B = half(h1), a0 = Math.max(0, A - leg(h0)), b0 = Math.max(0, B - leg(h1));
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const c = (o: number, k: number, h: number): V[] => [[o, o], [k, o], [k, k], [o, k]].map(([p, q]) => [p * sx, h, q * sz]), p = c(A, a0, h0), q = c(B, b0, h1), r = 0.46 * (1 - h0 / H) + 0.13;
      for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; l.push([p[k], q[k], r], [p[k], q[n], r * 0.45], [p[n], q[k], r * 0.45], [q[k], q[n], r * 0.5]); }
    }
  }
  for (const [y0, k] of [[31, 1], [63, 0.8]]) { const R = half(y0) + 1.6; for (const s of [-1, 1]) for (const v of [y0, y0 + 2.6 * k]) l.push([[-R, v, R * s], [R, v, R * s], 0.4], [[R * s, v, -R], [R * s, v, R], 0.4]); for (let i = 0; i <= 18; i++) { const u = -R + 2 * R * i / 18; for (const s of [-1, 1]) l.push([[u, y0, R * s], [u, y0 + 2.6 * k, R * s], 0.12], [[R * s, y0, u], [R * s, y0 + 2.6 * k, u], 0.12]); } }
  // Los arcos entre patas.
  for (const s of [-1, 1]) for (const f of [0, 1]) for (let i = 0; i < 18; i++) { const q = (k: number, d: number): V => { const t = k / 18 * Math.PI, R = half(20) - 2.5, v = [Math.cos(t) * (R + d), 7 + Math.sin(t) * (19 + d), s * (half(7 + Math.sin(t) * 19) + 0.2)]; return f ? [v[2], v[1], v[0]] : v; }; l.push([q(i, 0), q(i + 1, 0), 0.3], [q(i, 2.2), q(i + 1, 2.2), 0.22], [q(i, 0), q(i + 1, 2.2), 0.13], [q(i, 2.2), q(i + 1, 0), 0.13]); }
  for (let h = 118; h < 150; h += 4) for (const [p, q] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) { const A = half(h), B = half(h + 4); l.push([[A * p, h, A * q], [B * p, h + 4, B * q], 0.2], [[A * p, h, A * q], [-B * q, h + 4, B * p], 0.1], [[A * p, h, A * q], [-A * q, h, A * p], 0.1]); }
  l.push([[0, 150, 0], [0, H, 0], 0.35]);
  const G = new THREE.Group(), m = barras(l, GOLD); m.material = propia(new THREE.MeshStandardMaterial({ color: GOLD, roughness: 0.5, metalness: 0.3 }), w.u, 1.55); G.add(m);
  for (const [y0, r] of [[31, 1], [63, 1], [118, 1]]) { const R = half(y0) + 1.8 * r, b = new THREE.Mesh(new THREE.BoxGeometry(2 * R, 1.1, 2 * R), propia(new THREE.MeshStandardMaterial({ color: '#8a6a34', roughness: 0.6 }), w.u, 0.8)); b.position.y = y0; G.add(b); }
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.4, 5, 8), w.light(0.7, 2.6, '#ffe0a0')); cab.position.y = 121; G.add(cab); const tip = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), w.light(1, 6, '#fff4d8')); tip.position.y = H + 0.6; G.add(tip);
  G.position.set(x, 0, y); G.rotation.y = -a; w.add(G, 'eiffel'); const C = Math.cos(a), S = Math.sin(a);
  for (const p of [-1, 1]) for (const q of [-1, 1]) w.sol.box('monumento', x + (p * C - q * S) * 21, y + (p * S + q * C) * 21, a, 8, 8, 0, 32); w.sol.box('monumento', x, y, a, 30, 30, 32, 70); w.sol.box('monumento', x, y, a, 12, 12, 70, H);
}

/** Las fuentes del lago: tres coronas de chorros que suben y bajan al compás, con bruma e iluminadas desde el agua. */
function fountains(w: Workshop, lake: P[]): void {
  const pos: number[] = [], uv: number[] = [], info: number[] = [], add = (x: number, y: number, h: number, wd: number, ph: number) => {
    if (![[0, 0], [5, 0], [-5, 0], [0, 5], [0, -5]].every(([a, b]) => within(lake, x + a, y + b))) return;
    for (const an of [0, Math.PI / 2]) { const c = Math.cos(an) * wd, s = Math.sin(an) * wd; for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]]) { pos.push(x + a * c, b * h, y + a * s); uv.push(a * 0.5 + 0.5, b); info.push(ph, h, 0); } }
  };
  const cx = 1606, cy = 1452;
  for (let i = 0; i < 74; i++) { const t = i / 73 * 2 - 1; add(cx + t * 128, cy + 22 * Math.cos(t * 2.4) - 8, 34, 1.5, Math.abs(t) * 2.2); }
  for (const [rx, ry, n, h, ox] of [[34, 17, 44, 26, 0], [19, 10, 26, 44, 0], [13, 8, 18, 30, 72], [13, 8, 18, 30, -72]]) for (let i = 0; i < n; i++) { const a = i / n * 6.28319; add(cx + ox + Math.cos(a) * rx, cy + Math.sin(a) * ry, h, 1.35, 3 + Math.abs(ox) * 0.03 + i % 2 * 0.6); }
  for (let i = 0; i < 9; i++) add(cx + (i - 4) * 24, cy + 4, 74, 2.1, 6 + Math.abs(i - 4) * 0.35);
  const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', pos, 3], ['uv', uv, 2], ['aAgua', info, 3]] as [string, number[], number][]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n));
  const m = screen(w.u, 'bellagio', `float x = vUs.x - 0.5, y = vUs.y; float n = texture2D(uRuido, vec2(x * 0.5 + vFase * 0.37, y * 0.7 - t * 0.9)).r; float an = mix(0.07, 0.42, pow(y, 1.6)); a = exp(-pow(x / an, 2.0)) * smoothstep(1.0, 0.62, y) * (0.35 + 0.95 * n) * vVive; c = mix(vec3(0.90, 0.95, 1.0), vec3(1.0, 0.90, 0.72) * (1.7 - 1.1 * y), uNoche); a = clamp(a, 0.0, 1.0) * 0.85;`,
    { day: 0.9, night: 1.15, side: THREE.DoubleSide, transparent: true, head: 'varying float vFase, vVive;', vertex: 'vFase = aAgua.x; { float s = uTiempo * 0.55, k = 0.5 + 0.5 * sin(s * 1.7 - aAgua.x * 1.1), k2 = 0.5 + 0.5 * sin(s * 0.61 + 1.3 + aAgua.x * 0.2); float al = aAgua.y > 60.0 ? pow(k2, 5.0) * step(0.6, 0.5 + 0.5 * sin(s * 0.33)) : 0.18 + 0.82 * k * (0.45 + 0.55 * k2); vVive = smoothstep(0.02, 0.12, al); transformed.y = position.y * al; }' });
  const before = m.onBeforeCompile; m.onBeforeCompile = function (sh, r) { before.call(this, sh, r); sh.vertexShader = 'attribute vec3 aAgua; varying float vFase, vVive;\n' + sh.vertexShader; };
  const mesh = new THREE.Mesh(g, m); mesh.renderOrder = 4; mesh.position.y = 0.2; mesh.frustumCulled = false; w.add(mesh, 'fuentes', false);
}

const PANEL = `vec2 g = vUs * vec2(vPl.z > 0.0 ? 1.0 : 1.0, 1.0); float k = floor(vSerie * 7.0), tt = t * (0.5 + 0.5 * fract(vSerie * 3.7)) + vSerie * 40.0, esc = floor(mod(tt * 0.25, 4.0)); vec3 A = 0.55 + 0.45 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + vSerie * 1.7 + esc * 0.21)), B = 0.55 + 0.45 * cos(6.2832 * (vec3(0.5, 0.62, 0.86) + vSerie * 2.9)); vec2 q = vUs - 0.5;
  if (esc < 1.0) { float r = length(q * vec2(1.6, 1.0)); c = mix(A, B, smoothstep(0.48, 0.52, fract(r * 5.0 - tt * 0.6))); c = mix(c, vec3(1.0, 0.95, 0.75), smoothstep(0.17, 0.15, r)); }
  else if (esc < 2.0) { float s = fract((vUs.x + vUs.y * 0.6) * 4.0 - tt * 0.35); c = mix(A * 0.25, A, smoothstep(0.45, 0.5, s) * smoothstep(1.0, 0.95, s)); c += vec3(1.0, 0.85, 0.5) * step(0.988, fract(sin(dot(floor(vUs * vec2(60.0, 40.0)) + floor(tt * 3.0), vec2(12.9, 78.2))) * 4375.5)); }
  else if (esc < 3.0) { float n = texture2D(uRuido, vUs * 0.35 + vec2(tt * 0.03, -tt * 0.02)).g, m = texture2D(uRuido, vUs.yx * 0.8 - tt * 0.02).r; c = mix(B * 0.2, A * 1.2, smoothstep(0.35, 0.7, n)) + vec3(0.9, 0.7, 0.3) * smoothstep(0.66, 0.8, m); }
  else { vec2 f = fract(vUs * vec2(6.0, 4.0)) - 0.5, id = floor(vUs * vec2(6.0, 4.0)); float on = step(0.45, fract(sin(dot(id + floor(tt), vec2(12.9, 78.2))) * 4375.5)); c = mix(B * 0.12, mix(A, B, fract(id.x * 0.37)), on * smoothstep(0.42, 0.36, max(abs(f.x), abs(f.y)))); }
  c *= 0.85 + 0.15 * step(0.2, fract(vUs.y * 160.0));`;

/** Pantallas en las fachadas del Strip, marquesinas de neón de pie y tiras de luz en los hoteles. */
function neon(w: Workshop, s: Site): void {
  const T = new Tira(), id: number[] = [], near = clearance(s), O = w.O, r = dice(33), axis = s.axis as { x: number; y: number; angle: number }[], n = axis.length, lap = 6201;
  const face = (a: V, b: V, h0: number, h1: number, nor: V) => { T.quad([a[0], h0, a[1]], [b[0], h0, b[1]], [b[0], h1, b[1]], [a[0], h1, a[1]], nor); const k = r(); for (let i = 0; i < 6; i++) id.push(k); };
  const tubes: Tira[] = [new Tira(), new Tira(), new Tira(), new Tira()], strip = (x: number, y: number) => { let d = 1e9, m = 0; for (let i = 0; i < n; i += 6) { const q = Math.hypot(axis[i].x - x, axis[i].y - y); if (q < d) { d = q; m = i / n * lap; } } return { d, m }; };
  let screens = 0;
  s.ed.buenos.forEach(({ p, b }, k) => {
    const h = b.h ?? b.l * 3.6, area = p.reduce((q, a, i) => { const e = p[(i + 1) % p.length]; return q + a[0] * e[1] - e[0] * a[1]; }, 0), sg = area > 0 ? 1 : -1;
    const c = p.reduce((q, a) => [q[0] + a[0] / p.length, q[1] + a[1] / p.length], [0, 0]), q = strip(c[0], c[1]);
    if (h > 55 && q.d < 700) { const t = tubes[k % 4]; ribbon(t, p, h - 1.6, 0.7, 0.4); if (k % 3 === 0) { ribbon(t, p, h * 0.66, 0.4, 0.35); ribbon(t, p, h * 0.33, 0.4, 0.35); } }
    p.forEach((a, i) => {
      const e = p[(i + 1) % p.length], l = Math.hypot(e[0] - a[0], e[1] - a[1]), nx = (e[1] - a[1]) / l * sg, ny = -(e[0] - a[0]) / l * sg, mx = (a[0] + e[0]) / 2, my = (a[1] + e[1]) / 2;
      if (l < 13 || h < 9 || screens > 150) return; const v = strip(mx, my), front = strip(mx + nx * 8, my + ny * 8).d < v.d - 5; if (!front || v.d > 95 || v.d < s.half + 6 || !(v.m > 3050 && v.m < 5450 || v.d < 45 && r() < 0.35)) return;
      const W = Math.min(l * 0.8, 15 + r() * 20), y0 = 5.4, y1 = Math.min(h - 0.8, y0 + W * (0.4 + 0.3 * r())); if (y1 - y0 < 3) return; const f = W / l / 2, A = [a[0] + (e[0] - a[0]) * (0.5 - f) + nx * 1.15, a[1] + (e[1] - a[1]) * (0.5 - f) + ny * 1.15], B = [a[0] + (e[0] - a[0]) * (0.5 + f) + nx * 1.15, a[1] + (e[1] - a[1]) * (0.5 + f) + ny * 1.15]; O.en((A[0] + B[0]) / 2 - nx * 1.15, (A[1] + B[1]) / 2 - ny * 1.15, 0, Math.atan2(ny, nx)); O.caja('oscuro', -W / 2 - 0.35, W / 2 + 0.35, 0, 1.08, y0 - 0.35, y1 + 0.35, rgb('#15161b'), true); face(A, B, y0, y1, [nx, 0, ny]); screens++;
    });
  });
  // Marquesinas: un pilar con su pantalla alta, una corona de bombillas y su rótulo.
  const words = ['CASINO', 'JACKPOT', 'SHOW', 'HOTEL', 'SLOTS', 'BUFFET', 'POKER', 'CABARET'], colors = ['#ff3fa4', '#ffb02e', '#3fd0ff', '#b56bff']; let placed = 0;
  for (let m = 3180; m < 5320; m += 74) {
    const q = axis[Math.round(m / lap * n) % n], side = placed % 2 ? 1 : -1, off = s.half + 17, x = q.x - Math.sin(q.angle) * off * side, y = q.y + Math.cos(q.angle) * off * side, H = 17 + r() * 13;
    if (near(x, y) < s.half + 12 || s.ed.ocupado(x, y, 6) || s.covers(x, y, 5.5, 4, H + 6) || s.sc.water.some(v => within(v.map(o => [o.x, o.y] as P), x, y))) { placed++; continue; }
    O.en(x, y, 0, q.angle + (r() < 0.5 ? 0 : Math.PI)); O.caja('oscuro', -4.6, 4.6, -0.7, 0.7, 5.5, H, rgb('#1a1b22'), true); for (const u of [-3.4, 3.4]) O.caja('oscuro', u - 0.5, u + 0.5, -0.5, 0.5, 0, 5.5, rgb('#3a3c46'));
    for (const v of [1, -1]) { const A = O.p(-4.2, 0.74 * v, 0), B = O.p(4.2, 0.74 * v, 0), N = O.n(0, v); face([A[0], A[2]], [B[0], B[2]], 6.4, H - 3.2, N); }
    const K = placed % 4, TT = tubes[K], c = [[-4.9, -0.95], [4.9, -0.95], [4.9, 0.95], [-4.9, 0.95]].map(([u, v]) => { const e = O.p(u, v, 0); return [e[0], e[2]] as P; }); for (const h of [5.6, H - 2.9, H + 0.1]) ribbon(TT, c, h, 0.28, 0.05);
    O.torno('bombilla', 0, 0, H + 0.4, [[4.6, 0], [4.9, 0.5], [3.2, 1.8], [0, 2.4]], [1, 1, 1], 14, 0, 1, 0.25);
    const G = new THREE.Group(); O.rotulo(words[placed % words.length], 0, 0.80, H - 1.55, 8.4, 2.0, '#fff3d6', '#0d0e13', G, w['luces' as never] ?? [], 'Arial Black, sans-serif'); w.add(G, 'rotulo', false);
    w.sol.box('cartel', x, y, q.angle + Math.PI / 2, 9.8, 1.9, 5.4, H + 2.4); for (const u of [-3.4, 3.4]) { const e = O.p(u, 0, 0); w.sol.round('poste', e[0], e[2], 0.6, 0, 5.5); }
    placed++;
  }
  const g = T.geo(); g.setAttribute('aSerie', new THREE.Float32BufferAttribute(id, 1)); g.deleteAttribute('color');
  const m = screen(w.u, 'pantallas', PANEL, { day: 0.9, night: 1.35, side: THREE.DoubleSide, head: 'varying float vSerie;', vertex: 'vSerie = aSerie;' }), before = m.onBeforeCompile; m.onBeforeCompile = function (sh, rr) { before.call(this, sh, rr); sh.vertexShader = 'attribute float aSerie; varying float vSerie;\n' + sh.vertexShader; };
  w.add(new THREE.Mesh(g, m), 'pantallas', false); tubes.forEach((t, i) => { if (t.v.length) w.add(new THREE.Mesh(t.geo(), w.light(0.7, 3.6, colors[i])), `neon-${i}`, false); });
}

/** El monorraíl por el viaducto del mapa: dos vigas, pilares fuera de la pista y dos trenes. */
function monorail(w: Workshop, s: Site): void {
  const near = clearance(s), O = w.O, Z = 8.2, beam = new Tira(), trains: { x: number; y: number; z: number; r: number }[] = [];
  for (const p of s.d.via ?? []) {
    let run = 14, along = 0;
    for (let i = 0; i + 1 < p.length; i++) {
      const [a, b] = [p[i], p[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.5) continue; const c = (b[0] - a[0]) / l, q = (b[1] - a[1]) / l, N = [-q, c], at = (t: number, f: number, h: number) => [a[0] + c * t + N[0] * f, h, a[1] + q * t + N[1] * f];
      for (const f of [1, -1]) beam.quad(at(0, 0.36 * f, Z - 1.5), at(l, 0.36 * f, Z - 1.5), at(l, 0.36 * f, Z), at(0, 0.36 * f, Z), [N[0] * f, 0, N[1] * f]); beam.quad(at(0, -0.36, Z), at(l, -0.36, Z), at(l, 0.36, Z), at(0, 0.36, Z), [0, 1, 0]); beam.quad(at(0, -0.36, Z - 1.5), at(l, -0.36, Z - 1.5), at(l, 0.36, Z - 1.5), at(0, 0.36, Z - 1.5), [0, -1, 0]);
      for (let t = 0; t < l; t += 12) w.sol.wall('puente', { x: a[0] + c * t, y: a[1] + q * t }, { x: a[0] + c * Math.min(l, t + 12), y: a[1] + q * Math.min(l, t + 12) }, 0.8, Z - 1.5, Z);
      for (; run < l; run += 27) { const x = a[0] + c * run, y = a[1] + q * run; if (near(x, y) < s.half + 7 || s.ed.ocupado(x, y, 1.2)) { run -= 24; continue; } O.en(x, y, 0, Math.atan2(q, c)); O.torno('hormigon', 0, 0, 0, [[0.85, 0], [0.7, Z - 3.2], [1.5, Z - 1.5]], rgb('#b9b4aa'), 10); w.sol.round('pilar', x, y, 0.8, 0, Z - 1.5); } run -= l;
      for (const m of [420, 1650]) if (along < m && along + l >= m) for (let k = 0; k < 4; k++) trains.push({ x: a[0] + c * (m - along - k * 10.6), y: a[1] + q * (m - along - k * 10.6), z: Z - 0.6, r: Math.atan2(q, c) }); along += l;
    }
  }
  w.add(new THREE.Mesh(beam.geo(), grained({ color: '#cbc5b8' }, w.u, { night: 0.5, reach: 60 })), 'viga'); const box = new THREE.BoxGeometry(10.2, 3.1, 2.7).translate(0, 1.75, 0); w.copies(box, propia(new THREE.MeshStandardMaterial({ color: '#e9ebee', roughness: 0.3 }), w.u, 0.35), trains, 'tren'); w.copies(new THREE.BoxGeometry(9.2, 1.1, 2.76).translate(0, 2.25, 0), w.light(0.25, 1.7, '#cfe6ff'), trains, 'tren-luz', false); w.copies(new THREE.BoxGeometry(10.25, 0.28, 2.78).translate(0, 0.95, 0), w.light(0.8, 2.6, '#ff3f8a'), trains, 'tren-franja', false);
}

/** Campanile veneciano de ladrillo y arco de triunfo. */
function european(w: Workshop): void {
  const O = w.O.en(644, 1211, 0, 1.2), B = rgb('#b06a45'), C = rgb('#ece2cb');
  O.caja('ladrillo', -6, 6, -6, 6, 0, 62, B); for (const k of [-4.6, -1.6, 1.6, 4.6]) for (const t of [0, 1, 2, 3]) { O.en(644, 1211, 0, 1.2 + t * Math.PI / 2); O.caja('ladrillo', k - 0.6, k + 0.6, 6, 6.35, 4, 60, B); }
  O.en(644, 1211, 0, 1.2); O.caja('claroP', -6.7, 6.7, -6.7, 6.7, 62, 63.6, C); for (let t = 0; t < 4; t++) { O.en(644, 1211, 63.6, 1.2 + t * Math.PI / 2); for (let i = 0; i < 4; i++) O.arco('claroP', -6 + i * 3, -3 + i * 3, 0, 8.6, 6, 2.1, 0.8, 5.6, C, 0.7); }
  O.en(644, 1211, 0, 1.2); O.caja('claroP', -6.8, 6.8, -6.8, 6.8, 72.2, 73.6, C); O.caja('ladrillo', -5.6, 5.6, -5.6, 5.6, 73.6, 79, B); O.torno('cobre', 0, 0, 79, [[8.2, 0], [0.4, 15.5]], rgb('#5f8f78'), 4, Math.PI / 4); O.torno('oro', 0, 0, 94.5, [[0.3, 0], [0.7, 1], [0.2, 2.4], [0.1, 4]], rgb(GOLD), 8); w.sol.box('monumento', 644, 1211, 1.2, 13, 13, 0, 94);
  const a = 2.9; O.en(1741, 1235, 0, a); for (const v of [0, Math.PI]) { O.en(1741, 1235, 0, a + v); O.arco('claroP', -9.5, 9.5, 0, 17, 4.6, 6.4, 0, 9, C, 4.6, false, true); O.caja('claroP', -10, 10, 4.2, 5.2, 17, 18.2, C); for (const k of [-6.6, 6.6]) O.caja('claroP', k - 1.6, k + 1.6, 4.6, 5.0, 3, 8.6, rgb('#d9ccb0')); } O.en(1741, 1235, 0, a); O.caja('claroP', -9.5, 9.5, -4.6, 4.6, 18.2, 23, C); O.caja('claroP', -10, 10, -5.1, 5.1, 23, 23.9, C); for (const k of [-1, 1]) O.solido(w.sol, 'monumento', k < 0 ? -9.5 : 3.2, k < 0 ? -3.2 : 9.5, -4.6, 4.6, 0, 24);
}

export function lasVegas(s: Site): Part {
  const w = new Workshop('las-vegas', s.sol, s.u, s.ground), lake = s.sc.water.find(q => q.length === 124);
  w.mats.oscuro = propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), s.u, 0.4); w.mats.bombilla = w.light(1, 1.15, '#ffcf6a'); w.mats.hormigon = grained({}, s.u, { night: 0.45, reach: 60 }); w.mats.ladrillo = grained({}, s.u, { row: 0.3, brick: 0.7, night: 0.9, reach: 90 }); w.mats.claroP = grained({}, s.u, { grain: 0.3, night: 1.1, reach: 90 }); w.mats.cobre = grained({}, s.u, { grain: 0.4, night: 0.9, reach: 200 }); w.mats.oro = propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.5 }), s.u, 1.0);
  eiffel(w, 1645, 1286, 2.34); if (lake) fountains(w, lake.map(q => [q.x, q.y] as P)); neon(w, s); monorail(w, s); european(w);
  wheel(w, { x: 1077, y: 930, heading: 0.35, R: 79, low: 6, cabins: 28, ring: '#ff3fb0', second: '#4f7dff', steel: '#e4e8ec' });
  // La torre más alta de la ciudad, al norte, y el haz de luz de la pirámide, al sur.
  const O = w.O.en(-2229, -197, 0, 0); O.torno('claroP', 0, 0, 0, [[26, 0], [13, 60], [8, 150], [7.4, 236], [14, 246], [21, 262], [21, 268], [15, 276], [5, 282], [2.2, 300], [0.6, 350]], rgb('#dcd6c8'), 18); for (const h of [246, 262, 268]) O.torno('bombilla', 0, 0, h, [[21.4 - (h === 246 ? 7 : 0), 0], [21.4 - (h === 246 ? 7 : 0), 1.2]], [1, 1, 1], 24);
  const py = new THREE.Mesh(new THREE.ConeGeometry(128, 106, 4, 1).rotateY(0.6), propia(new THREE.MeshStandardMaterial({ color: '#15171c', roughness: 0.2, metalness: 0.4 }), s.u, 0.2)); py.position.set(3560, 53, 1620); w.add(py, 'piramide'); w.sol.box('torre', 3560, 1620, 0, 170, 170, 0, 90);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(26, 3, 2600, 20, 1, true).translate(0, 1300, 0), screen(s.u, 'haz', 'c = vec3(0.75, 0.86, 1.0); a = uNoche * 0.30 * pow(1.0 - vUs.y, 1.6);', { night: 1, side: THREE.DoubleSide, transparent: true, additive: true })); beam.position.set(3560, 104, 1620); beam.renderOrder = 4; w.add(beam, 'haz', false);
  for (const [from, to, high, seed] of [[0.6, 2.6, 520, 2], [3.5, 5.9, 640, 6]]) w.grupo.add(ridge(s.u, { cx: 1300, cy: 800, r: 6600, from, to, low: 150, high, seed, tone: '#7a5a4c', haze: 0.42, lights: 1.6, scale: 7 }));
  return w.done();
}
