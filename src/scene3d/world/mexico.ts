/**
 * [MC1] México: el Autódromo dentro de la Ciudad Deportiva. La cúpula de cobre del Palacio de los Deportes, el estadio de béisbol con su
 * cubierta en tridente, el metro naranja por su viaducto, el papel picado y el cempasúchil del Día de Muertos (la carrera es a finales de
 * octubre) y los dos volcanes nevados al sureste.
 */
import * as THREE from 'three';
import { barniz, propia, rgb } from './bigParts';
import { beside, farCity, massif, viaduct, type Spot } from './extras';
import { METRO_LINE } from './districts';
import { clearance, type Site } from './sites';
import { dice, grained, lienzo, noise, Tira, within, Workshop, type P, type Part } from './workshop';

type V = [number, number, number];
const LAP = 4304, STONE = rgb('#5b5450'), CONCRETE = rgb('#b9b2a5');

/** Palacio de los Deportes: casquete de 160 m con once arcos en cada sentido y, en cada hueco, cuatro paraboloides de cobre en punta. */
function palace(w: Workshop, x: number, y: number): void {
  const T = new Tira(), R = 118, N = 11, A = 0.76, foot = R * Math.cos(Math.asin(77 / R)), z0 = 9.5, turn = 0.62, ct = Math.cos(turn), st = Math.sin(turn);
  const at = (a: number, b: number, out: number): V => { const p = Math.tan(a), q = Math.tan(b), l = Math.hypot(p, q, 1), r = R + out, X = p / l * r, Z = q / l * r; return [X * ct - Z * st, 1 / l * r - foot + z0, X * st + Z * ct]; };
  const tones = ['#6e4024', '#7d4a2a', '#5f361f', '#74452a', '#6a4a30'].map(rgb), step = 2 * A / N; let k = 0;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const a0 = -A + i * step, b0 = -A + j * step, mid = at(a0 + step / 2, b0 + step / 2, 0); if (Math.hypot(mid[0], mid[2]) > 74) continue;
    const c = tones[(k++ * 7 + i) % tones.length], g = (u: number, v: number) => at(a0 + step * u, b0 + step * v, 5.2 * Math.max(0, 1 - 2 * Math.abs(u - 0.5)) * Math.max(0, 1 - 2 * Math.abs(v - 0.5)) - 1.2 * (Math.min(u, 1 - u, v, 1 - v) < 0.01 ? 1 : 0));
    for (let p = 0; p < 4; p++) for (let q = 0; q < 4; q++) { const P0 = g(p / 4, q / 4), P1 = g((p + 1) / 4, q / 4), P2 = g((p + 1) / 4, (q + 1) / 4), P3 = g(p / 4, (q + 1) / 4), n = new THREE.Vector3(P2[0] - P0[0], P2[1] - P0[1], P2[2] - P0[2]).cross(new THREE.Vector3(P3[0] - P1[0], P3[1] - P1[1], P3[2] - P1[2])).normalize(); if (n.y < 0) n.negate(); const f = 0.9 + 0.2 * noise(P0[0] * 0.3, P0[2] * 0.3); T.quad(P0, P1, P2, P3, [n.x, n.y, n.z], undefined, c.map(v => v * f)); }
  }
  const dome = new THREE.Mesh(T.geo(), w.mats.cobre); dome.position.set(x, w.ground(x, y), y); w.add(dome, 'palacio');
  // Corona de contrafuertes inclinados, banda de vidrio y graderío bajo la cúpula.
  const O = w.O; O.en(x, y, w.ground(x, y), 0); O.torno('vidrio', 0, 0, 0, [[70, 0], [71, 9.5]], rgb('#2c3438'), 60); O.torno('hormigon', 0, 0, 0, [[84, 0], [84, 2.2], [76, 2.6], [76, 3.4]], CONCRETE, 60); O.torno('hormigon', 0, 0, 8.2, [[79, 0], [80, 1.6], [72, 2.4]], CONCRETE, 60);
  const l: [number[], number[], number][] = []; for (let i = 0; i < 44; i++) { const a = i / 44 * 6.28319, b = a + 0.0714; l.push([[Math.cos(a) * 83, 2, Math.sin(a) * 83], [Math.cos(b) * 78, 9.4, Math.sin(b) * 78], 0.62], [[Math.cos(b + 0.0714) * 83, 2, Math.sin(b + 0.0714) * 83], [Math.cos(b) * 78, 9.4, Math.sin(b) * 78], 0.62]); }
  w.bars(l, '#c4bdb0', 'palacio-pies', 0.4, { x, y, z: w.ground(x, y), r: 0 }); w.sol.round('monumento', x, y, 80, 0, 26); w.sol.round('monumento', x, y, 46, 26, 45);
}

/** Estadio Alfredo Harp Helú: el campo, las gradas en ele y la cubierta blanca de tres puntas sobre basas de piedra volcánica. */
const ROOF: P[] = [[1345, 602], [1303, 521], [1321, 511], [1312, 494], [1330, 484], [1321, 466], [1338, 457], [1311, 404], [1320, 376], [1348, 385], [1375, 435], [1393, 426], [1402, 444], [1420, 434], [1429, 451], [1451, 440], [1497, 526], [1379, 491]];
function baseball(w: Workshop): void {
  const T = new Tira(), C: P = [1360, 455], tips = new Set([0, 8, 16]), H = (i: number) => (tips.has(i) ? 39 : i === 17 ? 25 : i % 2 ? 30 : 26), tri = (a: V, b: V, c: V, col: number[]) => { const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize(); if (n.y < 0) n.negate(); T.quad(a, b, c, c, [n.x, n.y, n.z], undefined, col); };
  const W1 = rgb('#f1efe9'), W2 = rgb('#dedcd4'), top: V = [C[0], 47, C[1]];
  ROOF.forEach((p, i) => { const q = ROOF[(i + 1) % ROOF.length], j = (i + 1) % ROOF.length, a: V = [p[0], H(i), p[1]], b: V = [q[0], H(j), q[1]], m: V = [(p[0] + C[0]) / 2, (H(i) + 47) / 2 + 2.5, (p[1] + C[1]) / 2], n: V = [(q[0] + C[0]) / 2, (H(j) + 47) / 2 + 2.5, (q[1] + C[1]) / 2]; tri(a, b, n, i % 2 ? W1 : W2); tri(a, n, m, i % 2 ? W2 : W1); tri(m, n, top, i % 2 ? W1 : W2); T.quad(a, b, [b[0], b[1] - 1.6, b[2]], [a[0], a[1] - 1.6, a[2]], [0, 0, 1], undefined, rgb('#c9c6bd')); });
  w.add(new THREE.Mesh(T.geo(), w.mats.lona), 'tridente');
  const O = w.O, l: [number[], number[], number][] = [];
  ROOF.forEach((p, i) => { if (i === 17) return; const x = p[0] + (C[0] - p[0]) * 0.05, y = p[1] + (C[1] - p[1]) * 0.05, z = i % 2 && !tips.has(i); if (z) { O.en(x, y, 0, Math.atan2(p[1] - C[1], p[0] - C[0])); O.torno('volcan', 0, 0, 0, [[8.6, 0], [4.6, 15], [4.6, 15.4], [0, 15.4]], STONE, 4, Math.PI / 4); w.sol.round('pilar', x, y, 6, 0, 15); for (const k of [-3, 0, 3]) l.push([[x + k * 0.5, 15, y - k * 0.5], [p[0] * 0.9 + C[0] * 0.1 + k * 2, H(i) + 1, p[1] * 0.9 + C[1] * 0.1 - k * 2], 0.35]); } else l.push([[x, 0, y], [p[0], H(i) - 0.6, p[1]], tips.has(i) ? 0.55 : 0.4]); });
  w.bars(l, '#e6e4de', 'tridente-pies', 0.5);
  w.sol.add('cubierta', ROOF.map(([x, y]) => ({ x, y })), 25, 48);
  // El campo, pintado entero en una lámina: césped segado a franjas, el cuadro de tierra y las bases.
  const S = 150, map = lienzo(1024, 1024, g => {
    const q = 1024 / S, c: P = [512, 1024 - 14 * q]; g.fillStyle = '#5f8a3c'; g.fillRect(0, 0, 1024, 1024); g.save(); g.beginPath(); g.moveTo(...c); g.arc(c[0], c[1], 122 * q, -Math.PI * 0.75, -Math.PI * 0.25); g.closePath(); g.clip(); for (let i = -20; i < 20; i++) { g.fillStyle = i % 2 ? '#3f7a34' : '#4d8a3e'; g.fillRect(512 + i * 7 * q, 0, 7 * q, 1024); } g.restore();
    g.strokeStyle = '#a9683f'; g.lineWidth = 5 * q; g.beginPath(); g.arc(c[0], c[1], 119 * q, -Math.PI * 0.75, -Math.PI * 0.25); g.stroke(); g.fillStyle = '#b0703f'; g.beginPath(); g.moveTo(...c); g.arc(c[0], c[1] - 18 * q, 31 * q, -Math.PI * 1.02, Math.PI * 0.02); g.closePath(); g.fill(); g.beginPath(); g.arc(c[0], c[1], 7 * q, 0, 7); g.fill();
    g.save(); g.translate(c[0], c[1] - 19.4 * q); g.rotate(Math.PI / 4); g.fillStyle = '#4a873d'; g.fillRect(-12 * q, -12 * q, 24 * q, 24 * q); g.restore(); g.fillStyle = '#b0703f'; g.beginPath(); g.arc(c[0], c[1] - 18.4 * q, 2.8 * q, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 0.5 * q; for (const k of [-1, 1]) { g.beginPath(); g.moveTo(...c); g.lineTo(c[0] + k * 86 * q, c[1] - 86 * q); g.stroke(); } g.fillStyle = '#fff'; for (const [u, v] of [[0, 0], [19.4, 19.4], [-19.4, 19.4], [0, 38.8]]) g.fillRect(c[0] + u * q - 5, c[1] - v * q - 5, 10, 10);
  });
  const f = new THREE.Mesh(new THREE.PlaneGeometry(S, S).rotateX(-Math.PI / 2), propia(new THREE.MeshStandardMaterial({ map, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 }), w.u, 0.5)), h = 0.80; f.position.set(1378 + Math.cos(h) * 52, 0.12, 468 + Math.sin(h) * 52); f.rotation.y = -h - Math.PI / 2; f.renderOrder = -9; w.add(f, 'campo', false);
  // Torres de luz del estadio.
  for (const [x, y] of [[1290, 640], [1412, 690], [1546, 622], [1556, 500]] as P[]) { O.en(x, y, 0, Math.atan2(560 - y, 1430 - x)); O.torno('metalc', 0, 0, 0, [[0.8, 0], [0.4, 38]], rgb('#c9ced1'), 10); O.caja('metalc', -4, 4, -0.2, 0.2, 37, 42.5, rgb('#8d959b'), true); for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) O.torno('foco', -3.2 + i * 1.6, 0.35, 37.6 + j * 1.7, [[0.55, 0], [0.55, 1.1]], [1, 1, 1], 8); w.sol.round('torre', x, y, 0.8, 0, 43); }
}

/** Línea 9 del metro: el viaducto del mapa, dos estaciones y trenes naranjas. */
function metro(w: Workshop, s: Site): void {
  const path = METRO_LINE;
  const road = viaduct(w, s, path, { z: 7.4, width: 9.2, every: 24, tone: '#a9a49a', key: 'metro', step: 5 }), cars: Spot[] = [];
  for (const [at, side] of [[1180, 1], [1760, -1], [2560, 1]] as [number, number][]) for (let k = 0; k < 9; k++) { const q = road[Math.round((at + k * 17.6) / 5)]; if (q) cars.push({ x: q.x - Math.sin(q.r) * 2.1 * side, y: q.y + Math.cos(q.r) * 2.1 * side, z: 7.9, r: q.r }); }
  const T = new Tira(), box = (x0: number, x1: number, y0: number, y1: number, z: number, c: number[]) => { for (const e of [1, -1]) T.quad([x0, y0, z * e], [x1, y0, z * e], [x1, y1, z * e], [x0, y1, z * e], [0, 0, e], undefined, c); T.quad([x0, y1, z], [x1, y1, z], [x1, y1, -z], [x0, y1, -z], [0, 1, 0], undefined, c); for (const e of [x0, x1]) T.quad([e, y0, z], [e, y0, -z], [e, y1, -z], [e, y1, z], [e === x0 ? -1 : 1, 0, 0], undefined, c); };
  const orange = rgb('#e8590c'), dark = rgb('#15191d'); box(-8.5, 8.5, 0.35, 3.3, 1.25, orange); box(-8.4, 8.4, 3.3, 3.5, 1.1, rgb('#c9c7c0')); box(-8, 8, 0, 0.4, 1.0, dark); for (let i = 0; i < 4; i++) { box(-7.6 + i * 4.1, -5.2 + i * 4.1, 1.5, 2.65, 1.27, dark); box(-4.9 + i * 4.1, -3.7 + i * 4.1, 0.55, 2.75, 1.27, rgb('#f0e9dc')); }
  w.copies(T.geo(), barniz({ vertexColors: true, roughness: 0.35, side: THREE.DoubleSide }, w.u, 0.08, 0.6), cars, 'metro'); w.copies(new THREE.BoxGeometry(15, 1.0, 2.58).translate(0, 2.08, 0), w.light(0.0, 1.6, '#fff0cf'), cars, 'metro-luz', false);
  // Estaciones: andenes a los lados y bóveda de lámina.
  for (const [x, y, r] of [[798, -15, 0.17], [1731, 148, 0.17]] as V[]) {
    const O = w.O; O.en(x, y, 0, r + Math.PI / 2); for (const v of [-7, 7]) { O.caja('hormigon', -75, 75, v - 2.4, v + 2.4, 6.6, 8.3, CONCRETE, true); for (let u = -70; u <= 70; u += 14) O.caja('hormigon', u - 0.6, u + 0.6, v - 1.4, v + 1.4, 0, 6.6, CONCRETE); O.caja('vidrio', -75, 75, v + Math.sign(v) * 2.2, v + Math.sign(v) * 2.4, 8.3, 11.6, rgb('#4a5a60')); }
    const S = new Tira(); for (let i = 0; i < 12; i++) { const a = (k: number) => Math.PI * k / 12, p = (k: number, u: number) => O.p(u, Math.cos(a(k)) * 9.9, 11.4 + Math.sin(a(k)) * 3.8), m = a(i + 0.5); S.quad(p(i, -76), p(i, 76), p(i + 1, 76), p(i + 1, -76), O.n(0, Math.cos(m), Math.sin(m)), [0, 0, 38, 0, 38, 1, 0, 1], i % 4 === 1 ? rgb('#dfe6e6') : rgb('#cfd2cd')); }
    w.add(new THREE.Mesh(S.geo(), w.mats.lona), 'estacion'); O.caja('hormigon', -9, 9, 9.6, 21, 0, 9.4, CONCRETE); O.caja('vidrio', -7, 7, 21, 21.2, 3, 8.6, rgb('#3b4a50')); w.sol.box('estacion', x, y, r, 152, 20, 6.5, 15.5);
  }
}

/** Papel picado de lado a lado, cempasúchil en macizos y calaveras de azúcar: el Día de Muertos en el estadio y en el paddock. */
function deadDay(w: Workshop, s: Site): void {
  const COL = ['#e0218a', '#ff7a00', '#7b2fbe', '#12a5a0', '#f2c500', '#d8262c', '#4aa832'], r = dice(19), T = new Tira(), rope: [number[], number[], number][] = [];
  const spots = [...beside(s, LAP, 3560, 4290, 13, 13, 1), ...beside(s, LAP, 3560, 4290, 13, 13, -1), ...beside(s, LAP, 40, 560, 13, 22, 1), ...beside(s, LAP, 1220, 1480, 13, 14, 1)], posts = spots.filter((q, i) => spots.findIndex(o => Math.hypot(o.x - q.x, o.y - q.y) < 7) === i);
  posts.forEach((q, i) => { const e = posts[i + 1]; if (!e || Math.hypot(e.x - q.x, e.y - q.y) > 24) return; for (const [H, k] of [[6.2, 0], [5.2, 3]]) { const L = Math.hypot(e.x - q.x, e.y - q.y), n = Math.floor(L / 0.95), at = (t: number): V => [q.x + (e.x - q.x) * t, H + q.z - Math.sin(Math.PI * t) * 0.9, q.y + (e.y - q.y) * t], N = [-(e.y - q.y) / L, 0, (e.x - q.x) / L]; for (let j = 0; j < n; j++) { const a = at((j + 0.06) / n), b = at((j + 0.94) / n), c = rgb(COL[(j + k + i * 2) % COL.length]), sw = (r() - 0.5) * 0.16; T.quad([a[0] + N[0] * sw, a[1] - 0.78, a[2] + N[2] * sw], [b[0] + N[0] * sw, b[1] - 0.78, b[2] + N[2] * sw], b, a, N, [0, 0, 1, 0, 1, 1, 0, 1], c); } for (let j = 0; j < 6; j++) rope.push([at(j / 6), at((j + 1) / 6), 0.018]); } });
  if (T.v.length) w.add(new THREE.Mesh(T.geo(), (() => { const m = propia(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8, alphaTest: 0.5, map: lienzo(128, 128, g => { g.clearRect(0, 0, 128, 128); g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 104); for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(8 + i * 16, 104, 8, 0, Math.PI); g.fill(); } g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(64, 48, 25, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over'; g.beginPath(); g.arc(64, 44, 20, 0, 7); g.fill(); g.fillRect(53, 56, 22, 13); g.globalCompositeOperation = 'destination-out'; for (const x of [56, 72]) { g.beginPath(); g.arc(x, 44, 5, 0, 7); g.fill(); } for (let i = 0; i < 3; i++) g.fillRect(56 + i * 6, 60, 2, 8); for (const [x, y] of [[16, 18], [112, 18], [16, 48], [112, 48], [16, 78], [112, 78], [40, 88], [88, 88], [64, 90]]) { g.beginPath(); g.moveTo(x - 8, y); g.lineTo(x, y - 8); g.lineTo(x + 8, y); g.lineTo(x, y + 8); g.fill(); } }) }), w.u, 0.55); return m; })()), 'papel-picado', false);
  w.bars([...rope, ...posts.map(q => [[q.x, q.z, q.y], [q.x, q.z + 6.5, q.y], 0.06] as [number[], number[], number])], '#d9d3c4', 'papel-hilo'); for (const q of posts) w.sol.round('poste', q.x, q.y, 0.1, q.z, q.z + 6.5);
  // Macizos de flor naranja al pie de los muros del estadio.
  const near = clearance(s), beds: Spot[] = []; for (const side of [1, -1] as const) for (const [a, b] of [[3600, 4260], [0, 420], [1180, 1420]]) for (const q of beside(s, LAP, a, b, 4.2, 9.5, side, 1.1, 1.5)) for (let i = 0; i < 9; i++) { const x = q.x + (r() - 0.5) * 4.4, y = q.y + (r() - 0.5) * 2.4; if (near(x, y) > s.half + 7) beds.push({ x, y, z: q.z, r: r() * 6.28, s: 0.7 + r() * 0.6, c: r() < 0.75 ? '#ff8a00' : r() < 0.6 ? '#ffb300' : '#b3164f' }); }
  const F = new Tira(); for (let i = 0; i < 26; i++) { const a = r() * 6.28, q = Math.sqrt(r()) * 0.42, h = 0.26 + r() * 0.16, x = Math.cos(a) * q, z = Math.sin(a) * q, e = 0.07; for (let k = 0; k < 2; k++) { const c = Math.cos(a + k * 1.57) * e, d = Math.sin(a + k * 1.57) * e; F.quad([x - c, h - 0.05, z - d], [x + c, h - 0.05, z + d], [x + c, h + 0.06, z + d], [x - c, h + 0.06, z - d], [0, 1, 0]); } F.quad([x - e, h + 0.03, z - e], [x + e, h + 0.03, z - e], [x + e, h + 0.03, z + e], [x - e, h + 0.03, z + e], [0, 1, 0]); }
  const few = s.level === 'alto' ? beds : beds.filter((_, i) => i % (s.level === 'medio' ? 6 : 8) === 0).map(q => ({ ...q, s: (q.s ?? 1) * 1.6 }));
  w.copies(F.geo(), propia(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 }), w.u, 0.4), few, 'cempasuchil', false); w.copies(new THREE.SphereGeometry(0.46, 8, 5, 0, 6.29, 0, 1.6).scale(1, 0.55, 1), new THREE.MeshLambertMaterial({ color: '#3f5a26' }), few.map(q => ({ ...q, c: undefined })), 'cempasuchil-mata', false);
  // Calaveras de azúcar de seis metros.
  const big = [...beside(s, LAP, 3660, 3960, 95, 19, 1, 4.5, 8), ...beside(s, LAP, 3700, 4240, 110, 19, -1, 4.5, 8)].slice(0, 6); if (!big.length) return;
  const skin = lienzo(1024, 512, g => { g.fillStyle = '#f6f2e8'; g.fillRect(0, 0, 1024, 512); const flower = (x: number, y: number, q: number, c: string, d: string) => { g.fillStyle = c; for (let i = 0; i < 8; i++) { g.beginPath(); g.arc(x + Math.cos(i * 0.785) * q, y + Math.sin(i * 0.785) * q, q * 0.52, 0, 7); g.fill(); } g.fillStyle = d; g.beginPath(); g.arc(x, y, q * 0.62, 0, 7); g.fill(); };
    for (const [x, c] of [[448, '#e0218a'], [576, '#12a5a0']] as [number, string][]) { flower(x, 268, 34, c, '#120d14'); g.fillStyle = '#120d14'; g.beginPath(); g.arc(x, 268, 31, 0, 7); g.fill(); } g.fillStyle = '#120d14'; g.beginPath(); g.moveTo(512, 300); g.lineTo(494, 338); g.lineTo(512, 330); g.lineTo(530, 338); g.fill(); flower(512, 178, 22, '#ff7a00', '#f2c500'); flower(430, 178, 12, '#7b2fbe', '#fff'); flower(594, 178, 12, '#7b2fbe', '#fff'); flower(512, 118, 12, '#4aa832', '#fff'); g.strokeStyle = '#120d14'; g.lineWidth = 5; g.beginPath(); g.moveTo(440, 376); g.quadraticCurveTo(512, 398, 584, 376); g.stroke(); for (let i = 0; i < 11; i++) { g.beginPath(); g.moveTo(448 + i * 13, 364); g.lineTo(448 + i * 13, 402); g.stroke(); } g.strokeStyle = '#e0218a'; for (const k of [-1, 1]) for (const q of [0, 1]) { g.beginPath(); g.arc(512 + k * 118, 330 - q * 60, 22, 0, 5); g.stroke(); } for (let i = 0; i < 16; i++) flower(32 + i * 64, 60, 9, COL[i % 7], '#fff'); });
  const g = new THREE.SphereGeometry(2.6, 40, 28), p = g.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { let [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]; const f = x > 0 ? 1 : 0, jaw = THREE.MathUtils.smoothstep(-y, 0.4, 2.2); x *= 1.08; z *= 1 - 0.34 * jaw; x -= f * 0.2 * jaw; y *= 1.08; for (const e of [-0.72, 0.72]) { const d = Math.hypot(z - e, y - 0.1); if (f && d < 0.75) x -= 0.55 * (1 - d / 0.75); } p.setXYZ(i, x, y + 3.3, z); } g.computeVertexNormals(); g.rotateY(0);
  const mid = (q: Spot) => { const a = s.axis.reduce((b, o) => (Math.hypot(o.x - q.x, o.y - q.y) < Math.hypot(b.x - q.x, b.y - q.y) ? o : b)); return Math.atan2(a.y - q.y, a.x - q.x); }; w.copies(g, propia(new THREE.MeshStandardMaterial({ map: skin, roughness: 0.55 }), w.u, 0.6), big.map(q => ({ ...q, r: mid(q) })), 'calavera'); w.copies(new THREE.CylinderGeometry(2.5, 2.8, 0.7, 20).translate(0, 0.35, 0), propia(new THREE.MeshStandardMaterial({ color: '#e0218a', roughness: 0.7 }), w.u, 0.4), big, 'calavera-peana'); for (const q of big) w.sol.round('monumento', q.x, q.y, 2.8, q.z, q.z + 6.2);
}

/** Los campos de la Ciudad Deportiva: fútbol en tierra y en hierba, con sus porterías. */
function pitches(w: Workshop, s: Site): void {
  const near = clearance(s), done: P[] = [], a = 0.17, C = Math.cos(a), S = Math.sin(a), goals: [number[], number[], number][] = [], kinds: Spot[][] = [[], []];
  const free = (x: number, y: number) => { for (let u = -50; u <= 50; u += 12.5) for (let v = -32; v <= 32; v += 16) { const X = x + u * C - v * S, Y = y + u * S + v * C; if (near(X, Y) < s.half + 26 || s.ed.ocupado(X, Y, 5) || s.covers(X, Y, 4, 0, 6)) return false; } return true; };
  const r = dice(61); for (let n = 0; n < 6000 && done.length < 16; n++) { const i = -350 + r() * 2350, j = -60 + r() * 1560, x = i * C - j * S, y = i * S + j * C; if (done.some(q => Math.hypot(q[0] - x, q[1] - y) < 122 && Math.abs((x - q[0]) * -S + (y - q[1]) * C) < 78 && Math.abs((x - q[0]) * C + (y - q[1]) * S) < 114) || Math.hypot(x - 1430, y - 560) < 190 || !free(x, y)) continue; done.push([x, y]); kinds[done.length % 3 ? 0 : 1].push({ x, y, z: 0.09, r: a });
    for (const e of [-47, 47]) { const at = (v: number): P => [x + e * C - v * S, y + e * S + v * C], p = at(-3.66), q = at(3.66); goals.push([[p[0], 0, p[1]], [p[0], 2.44, p[1]], 0.07], [[q[0], 0, q[1]], [q[0], 2.44, q[1]], 0.07], [[p[0], 2.44, p[1]], [q[0], 2.44, q[1]], 0.07]); } }
  const paint = (base: string, other: string) => lienzo(1024, 660, g => { g.fillStyle = base; g.fillRect(0, 0, 1024, 660); for (let i = 0; i < 10; i++) if (i % 2) { g.fillStyle = other; g.fillRect(30 + i * 96.4, 24, 96.4, 612); } g.strokeStyle = 'rgba(250,250,244,.85)'; g.lineWidth = 4; g.strokeRect(30, 24, 964, 612); g.beginPath(); g.moveTo(512, 24); g.lineTo(512, 636); g.stroke(); g.beginPath(); g.arc(512, 330, 93, 0, 7); g.stroke(); for (const k of [0, 1]) { const x = k ? 994 - 165 : 30; g.strokeRect(x, 124, 165, 412); g.strokeRect(k ? 994 - 56 : 30, 236, 56, 188); } });
  for (const [k, l] of kinds.entries()) w.copies(new THREE.PlaneGeometry(100, 64).rotateX(-Math.PI / 2), propia(new THREE.MeshStandardMaterial({ map: k ? paint('#8f7651', '#87704c') : paint('#56702f', '#607a36'), roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 }), w.u, 0.12), l, 'campos', false);
  w.bars(goals, '#f1efe8', 'porterias');
}

/** Tinacos negros en las azoteas de las casas. */
function tanks(w: Workshop, s: Site): void {
  const r = dice(23), l: Spot[] = []; for (const { p, b } of s.ed.buenos) { if (b.l > 4 || (b.h ?? 0) > 13) continue; const c = p.reduce((q, a) => [q[0] + a[0] / p.length, q[1] + a[1] / p.length], [0, 0]); if (!within(p, c[0], c[1]) || r() < 0.25) continue; const h = b.h && b.h > 4 ? b.h : 3.4 + (b.l - 1) * 3; l.push({ x: c[0] + (r() - 0.5) * 3, y: c[1] + (r() - 0.5) * 3, z: h, r: 0, s: 0.85 + r() * 0.3, c: r() < 0.72 ? '#17181a' : '#d9d4c6' }); }
  const g = new THREE.LatheGeometry([[0, 2.55], [0.22, 2.5], [0.24, 2.3], [0.6, 2.05], [0.66, 1.9], [0.66, 0.9], [0.5, 0.85], [0.5, 0]].map(([x, y]) => new THREE.Vector2(x, y)), 12); w.copies(g, new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, side: THREE.DoubleSide }), l.slice(0, s.level === 'alto' ? 1600 : s.level === 'medio' ? 400 : 160), 'tinaco', false);
}

export function mexico(s: Site): Part {
  const w = new Workshop('mexico-city', s.sol, s.u, s.ground);
  w.mats.cobre = barniz({ vertexColors: true, roughness: 0.55, metalness: 0, side: THREE.DoubleSide }, s.u, 0.02, 0.45); w.mats.lona = propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }), s.u, 0.75, 0.10); w.mats.hormigon = grained({}, s.u, { grain: 0.5, night: 0.45, reach: 30 }); w.mats.volcan = grained({}, s.u, { grain: 0.9, row: 0.5, brick: 0.7, night: 0.5 }); w.mats.metalc = propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.3 }), s.u, 0.2); w.mats.foco = w.light(0.95, 4.5, '#fff6e2');
  palace(w, -114, 311); baseball(w); metro(w, s); deadDay(w, s); tanks(w, s); pitches(w, s);
  // Los volcanes, con su rumbo y su altura sobre el horizonte: la Mujer Dormida y el Popocatépetl; al suroeste, el Ajusco.
  const c = { cx: 900, cy: 700, r: 9000 };
  const snowy = massif(s.u, { ...c, shape: [[0.02, 0], [0.18, 90], [0.33, 210], [0.40, 395], [0.425, 430], [0.445, 400], [0.475, 372], [0.505, 505], [0.53, 480], [0.555, 405], [0.585, 385], [0.61, 330], [0.65, 260], [0.68, 255], [0.705, 330], [0.732, 440], [0.742, 447], [0.752, 440], [0.782, 320], [0.84, 190], [0.95, 105], [1.12, 60], [1.25, 0]], rough: 26, seed: 4, tone: '#4a5a72', haze: 0.22, snow: 372 }); snowy.scale.y = 1.3; w.grupo.add(snowy);
  w.grupo.add(massif(s.u, { ...c, shape: [[1.45, 0], [1.7, 130], [1.95, 230], [2.12, 390], [2.24, 540], [2.31, 548], [2.42, 420], [2.6, 330], [2.8, 180], [2.95, 0]], rough: 60, seed: 9, tone: '#4f6260', haze: 0.45, lights: 0.8 }));
  const r = dice(5), list: [number, number, number][] = [[-2.53, 34, 256], [-2.86, 40, 320], [-2.84, 44, 290], [-2.81, 36, 330], [-2.88, 38, 260], [3.06, 50, 300]]; for (let i = 0; i < 90; i++) list.push([-3.05 + r() * 0.72, 34 + r() * 40, 50 + r() * r() * 190]); w.grupo.add(farCity(s.u, { cx: 900, cy: 700, r: 7000, list, tone: '#525a66', haze: 0.46 }));
  return w.done();
}
