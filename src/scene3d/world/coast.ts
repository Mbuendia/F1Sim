/**
 * [MC] Lo que rodea a un circuito más allá del mapa: el mar abierto que sigue a su costa de verdad, el terreno con dunas o colinas
 * que respeta pista, boxes, gradas, casas y cámaras, y las sierras del horizonte.
 */
import * as THREE from 'three';
import type { CircuitCharacter } from './character';
import type { Datos } from './data';
import type { Uniforms } from './uniforms';
import { Field, noise, smooth, type P, type Q } from './workshop';

const size = (w: readonly Q[]) => Math.abs(w.reduce((s, q, i) => { const n = w[(i + 1) % w.length]; return s + q.x * n.y - n.x * q.y; }, 0) / 2);
/** Láminas de agua sin repetir (el mapa trae alguna dos veces). */
export const basins = (water: readonly Q[][]): Q[][] => water.filter((w, i) => !water.slice(0, i).some(v => Math.abs(size(v) - size(w)) < size(w) * 0.5 && Math.hypot(v[0].x - w[0].x, v[0].y - w[0].y) < 60 && size(w) > 300));
export const basinSize = size;

/** El mar que falta: de donde acaba el mapa hasta el horizonte, siguiendo la costa de OpenStreetMap. */
export function openSea(id: string, d: Datos): Q[][] {
  const pt = (l: P[]) => l.map(([x, y]) => ({ x, y })), c = d.costa;
  if (id === 'baku') return [pt([[2395, 505], ...c[0].filter(q => q[0] > 2395), [14000, 1400], [14000, 12000], [2500, 12000], [1500, 5000], [1080, 3300], ...c[1].filter(q => q[1] > 2582), [1105, 2582], [2395, 2582]])];
  if (id === 'jeddah') return [pt([[3081, 187], ...c[0].filter(q => q[0] > 3081), [3700, -320], [4300, -900], [5200, -1500], [9000, -4200], [14000, -6000], [14000, 12000], [-9000, 12000], [-6000, 6500], [-3000, 3600], ...c[0].filter(q => q[0] < -190 && q[1] > 2055), [-190, 2055], [3081, 2055]])];
  if (id === 'melbourne') { const k = c[0].findIndex(q => q[0] > -2600 && q[1] < 700 && q[0] < 0); return [pt([...c[0].slice(k), [900, 6000], [2200, 14000], [-14000, 14000], [-14000, 300], [-3300, 400]])]; }
  if (id === 'zandvoort') return [pt([...c[0], [-3200, 14000], [-14000, 14000], [-14000, -14000], [0, -14000]])];
  // El San Lorenzo: los contornos ya vienen cerrados en los datos.
  if (id === 'montreal') return c.map(pt);
  if (id === 'yas-marina') { const e = c[4].findIndex(q => q[0] > 1464), f = c[5].map((q, i) => (q[0] > 1464 ? i : -1)).reduce((a, b) => Math.max(a, b), 0); return [pt([[-883, -486], ...c[1], ...c[0], [1060, 2300], [1160, 2560], [1700, 5200], [3200, 14000], [-14000, 14000], [-14000, -14000], [300, -14000], [300, -4600], [-500, -3700], [-1050, -2300]]), pt([...c[4].slice(e), [3000, -4300], ...c[5].slice(1, f + 1)])]; }
  return [];
}

export interface Land { h(x: number, y: number): number; grupo: THREE.Group; /** Las calles del mapa, pintadas también en el terreno. */ paint(masks: Record<string, THREE.IUniform>): void }
export interface LandInput {
  id: string; axis: readonly Q[]; half: number; pit: { fastLane: Q[]; walls: Q[][]; serviceArea?: Q[] }; pitBuilding?: { points: Q[]; depth: number };
  water: Q[][]; sea: Q[][]; houses: P[][]; boxes: { x: number; y: number; heading: number; length: number; width: number }[]; pieces: Q[]; streets: { w: number; p: P[] }[]; cameras: readonly (Q & { z?: number })[];
  cell: number; u: Uniforms;
}

function sheet(x0: number, y0: number, x1: number, y1: number, cell: number, h: (x: number, y: number) => number, skip?: (x: number, y: number) => boolean): THREE.BufferGeometry {
  const nx = Math.round((x1 - x0) / cell), ny = Math.round((y1 - y0) / cell), pos = new Float32Array((nx + 1) * (ny + 1) * 3), index: number[] = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = x0 + (x1 - x0) * i / nx, y = y0 + (y1 - y0) * j / ny, k = (j * (nx + 1) + i) * 3; pos[k] = x; pos[k + 1] = h(x, y); pos[k + 2] = y; }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1, z = (k: number) => pos[k * 3 + 1];
    if (Math.max(z(a), z(b), z(c), z(d)) < 0.04 || skip?.(x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell)) continue;
    index.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals();
  return g;
}

interface Tones { bare: string; grass: string; scrub: string; amount: number }
function soil(u: Uniforms, t: Tones, streets: { masks?: Record<string, THREE.IUniform> }): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ color: '#ffffff' }), v = (c: string) => { const q = new THREE.Color(c); return `vec3(${q.r.toFixed(4)}, ${q.g.toFixed(4)}, ${q.b.toFixed(4)})`; };
  m.onBeforeCompile = sh => {
    const k = streets.masks; Object.assign(sh.uniforms, { uRuido: u.uRuido, uNoche: u.uNoche, uMojado: u.uMojado }, k ? { uMasA: k.uMasA, uCajaE: k.uCajaE } : {});
    sh.vertexShader = 'varying vec3 vPm, vNm;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vPm = (modelMatrix * vec4(transformed, 1.0)).xyz; vNm = normal;');
    sh.fragmentShader = `uniform sampler2D uRuido${k ? ', uMasA; uniform vec4 uCajaE' : ''}; uniform float uNoche, uMojado; varying vec3 vPm, vNm;\n` + sh.fragmentShader.replace('#include <color_fragment>', `{ vec4 a = texture2D(uRuido, vPm.xz * 0.0047), b = texture2D(uRuido, vPm.zx * 0.021 + 0.3), c = texture2D(uRuido, vPm.xz * 0.13), f = texture2D(uRuido, vPm.xz * vec2(1.7, 0.9));
   if (vPm.y < 0.22 * c.r * smoothstep(400.0, 60.0, length(cameraPosition - vPm))) discard; float ny = normalize(vNm).y, d = length(cameraPosition - vPm);
   float onda = sin((vPm.x * 0.8 + vPm.z * 0.6) * 2.1 + 9.0 * b.g); vec3 suelo = ${v(t.bare)} * (0.78 + 0.34 * b.g) * (0.90 + 0.2 * c.a) * (1.0 + 0.07 * onda * smoothstep(80.0, 10.0, d));
   float h = smoothstep(0.62 - ${t.amount.toFixed(2)}, 0.80 - ${t.amount.toFixed(2)}, 0.52 * a.g + 0.30 * b.a + 0.18 * c.g) * smoothstep(0.70, 0.90, ny), mt = smoothstep(0.60, 0.70, 0.55 * a.a + 0.45 * b.r) * smoothstep(1.0, 3.5, vPm.y);
   vec3 col = mix(suelo, ${v(t.grass)} * (0.62 + 0.75 * mix(0.5, f.r, smoothstep(70.0, 10.0, d))) * (0.8 + 0.4 * b.r), h * (0.55 + 0.45 * c.r)); col = mix(col, ${v(t.scrub)} * (0.6 + 0.8 * c.r), mt * 0.85);${k ? `
   { vec2 q = (vPm.xz - uCajaE.xy) * uCajaE.zw; vec2 fuera = step(0.5, abs(q - 0.5)); vec3 ma = texture2D(uMasA, q).rgb * (1.0 - max(fuera.x, fuera.y)); col = mix(col, vec3(0.105, 0.105, 0.108) * (0.85 + 0.3 * c.g), smoothstep(0.42, 0.58, ma.r)); }` : ''}
   diffuseColor.rgb = col * (1.0 - 0.38 * uMojado) * mix(1.0, 0.8, uNoche); }`);
  };
  m.customProgramCacheKey = () => `terreno${streets.masks ? 'calles' : ''}${t.bare}${t.grass}${t.scrub}${t.amount}`;
  return m;
}

const LANDS: Record<string, { box: [number, number, number, number]; tones: Tones }> = {
  zandvoort: { box: [-1100, -1500, 2700, 2300], tones: { bare: '#d9c596', grass: '#8d9058', scrub: '#5a6a3e', amount: 0.30 } },
  baku: { box: [-1500, 1900, 900, 4300], tones: { bare: '#b7a274', grass: '#8b8a55', scrub: '#4a5a34', amount: 0.24 } },
  hungaroring: { box: [-500, -500, 1980, 2110], tones: { bare: '#a59a62', grass: '#858a4e', scrub: '#5f6a3a', amount: 0.36 } },
  bahrain: { box: [-600, -600, 2200, 1780], tones: { bare: '#c8ad7e', grass: '#a8895a', scrub: '#7a6a48', amount: 0.16 } },
  lusail: { box: [-600, -600, 2300, 1930], tones: { bare: '#d2bd92', grass: '#b89a6a', scrub: '#8a7c56', amount: 0.12 } },
};

/** Terreno propio (dunas de Zandvoort, colina de Bakú, cuenco de Hungaroring, lomas de Sakhir y Lusail). Llano a cota cero junto a todo lo que ya está puesto, y sin tapar a ninguna cámara. */
export function landOf(o: LandInput): Land | null {
  const spec = LANDS[o.id];
  if (!spec) return null;
  const [x0, y0, x1, y1] = spec.box, near = new Field(x0, y0, x1, y1, 8), shore = new Field(x0, y0, x1, y1, 16), dunes = o.id === 'zandvoort';
  near.line([...o.axis, o.axis[0]], o.half + (dunes ? 5 : 9)); near.line(o.pit.fastLane, 9);
  for (const w of o.pit.walls) near.line(w, 3);
  if (o.pit.serviceArea?.length) near.area(o.pit.serviceArea.map(q => [q.x, q.y] as P), 4);
  if (o.pitBuilding) near.line(o.pitBuilding.points, o.pitBuilding.depth + 6);
  for (const b of o.boxes) { const c = Math.cos(b.heading), s = Math.sin(b.heading), l = b.length / 2, w = b.width / 2; near.area(([[-l, -w], [l, -w], [l, w], [-l, w]] as P[]).map(([p, q]) => [b.x + p * c - q * s, b.y + p * s + q * c] as P), 5); }
  for (const q of o.pieces) near.mark(q.x, q.y, 2.5);
  if (dunes) { for (const h of o.houses) near.area(h, 4); for (const s of o.streets) near.line(s.p.map(([x, y]) => ({ x, y })), s.w / 2 + 2); }
  for (const w of o.water) if (size(w) > 200) near.area(w.map(q => [q.x, q.y] as P), 3);
  for (const c of o.cameras) near.mark(c.x, c.y, 5);
  for (const w of o.sea) { shore.area(w.map(q => [q.x, q.y] as P)); }
  near.spread(); shore.spread();
  // Techo del terreno en la línea de cada cámara: un metro y medio por debajo de lo que mira.
  const lid = new Field(x0, y0, x1, y1, 8), cams = o.cameras.map(c => ({ ...c, h: c.z ?? 9 }));
  o.axis.forEach((p, i) => {
    if (i % 3) return;
    const d = cams.map(c => Math.hypot(c.x - p.x, c.y - p.y)), least = Math.min(...d);
    cams.forEach((c, k) => { if (d[k] > least + 45) return; const n = Math.ceil(d[k] / 6); for (let j = 0; j <= n; j++) { const t = j / n, z = c.h + (0.9 - c.h) * t - 1.6, x = c.x + (p.x - c.x) * t, y = c.y + (p.y - c.y) * t; for (const [a, b] of [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8], [8, 8], [-8, 8], [8, -8], [-8, -8]]) lid.mark(x + a, y + b, -Math.max(0, z)); } });
  });
  const loop = o.axis.filter((_, i) => i % 6 === 0), hills = (x: number, y: number) => 24 + 15 * noise(x / 430 + 2, y / 430) + 5 * noise(x / 150, y / 150 + 4);
  const h = (x: number, y: number): number => {
    if (o.id === 'hungaroring') {
      // El valle: la pista queda en el fondo, con taludes de hierba junto a la valla y lomas que suben hasta el pueblo.
      const d = near.at(x, y), top = lid.at(x, y), roof = top > 1e5 ? 1e6 : Math.max(0, top); if (insideQ(loop, x, y)) return Math.min(roof, smooth(4, 40, d) * 3.4 * noise(x / 60, y / 60 + 9));
      return Math.min(roof, smooth(2, 26, d) * (2.2 + 3.6 * noise(x / 75 + 1, y / 75)) * smooth(420, 120, d) + smooth(24, 470, d) * hills(x, y));
    }
    if (o.id === 'bahrain' || o.id === 'lusail') {
      const d = near.at(x, y), top = lid.at(x, y), roof = top > 1e5 ? 1e6 : Math.max(0, top), k = o.id === 'bahrain' ? 1 : 0.42, m = noise(x / 88, y / 88 + 3), n = noise(x / 27 + 5, y / 27);
      return Math.min(roof, smooth(8, 70, d) * k * (6.5 * Math.max(0, m - 0.42) * 1.7 + 1.5 * n * m + 0.5 * noise(x / 9, y / 9) * n) * smooth(760, 420, d));
    }
    if (dunes) {
      const n = noise(x / 105 + 3, y / 105), m = noise(x / 41, y / 41 + 7), s = shore.at(x, y), first = smooth(105, 165, s) * smooth(330, 215, s);
      const top = 1.2 + 15 * Math.pow(n, 1.7) + 5.5 * m * m + 1.1 * noise(x / 13, y / 13) + 9 * first * (0.6 + 0.6 * m);
      return Math.min(lid.at(x, y) > 1e5 ? 1e6 : Math.max(0, lid.at(x, y)), smooth(1, 34, near.at(x, y)) * smooth(85, 150, s) * top);
    }
    // Bakú: el monte de las Torres de Fuego y el parque de los Mártires.
    const c = Math.hypot((x + 250) * 0.95, y - 3150), rise = 92 * smooth(1010, 330, c);
    return Math.min(smooth(0, 60, near.at(x, y)) * smooth(140, 420, shore.at(x, y)) * rise * (0.93 + 0.14 * noise(x / 60, y / 60)), 200);
  };
  const G = new THREE.Group(), streets: { masks?: Record<string, THREE.IUniform> } = {}, mat = soil(o.u, spec.tones, streets), add = (g: THREE.BufferGeometry) => { const m = new THREE.Mesh(g, mat); m.name = 'mundo-terreno'; m.receiveShadow = true; G.add(m); };
  add(sheet(x0, y0, x1, y1, o.cell, h));
  if (dunes) add(sheet(-6200, -7000, 8000, 7000, 71, (x, y) => { const s = shore.at(Math.min(x1, Math.max(x0, x)), Math.min(y1, Math.max(y0, y))), out = x < x0 || x > x1 || y < y0 || y > y1; const wet = o.sea.some(w => insideQ(w, x + 90, y) || insideQ(w, x, y)); return !out || wet ? -3 : 3 + 17 * Math.pow(noise(x / 260, y / 260), 1.4) + 0 * s; }));
  if (o.id === 'hungaroring') add(sheet(-6000, -6000, 7400, 7600, 80, (x, y) => (x < x0 - 80 || x > x1 || y < y0 - 80 || y > y1 ? hills(x, y) : -3)));
  return { h, grupo: G, paint: m => { if (!dunes) streets.masks = m; } };
}
const insideQ = (p: readonly Q[], x: number, y: number): boolean => {
  let ok = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i].y > y) !== (p[j].y > y) && x < (p[j].x - p[i].x) * (y - p[i].y) / (p[j].y - p[i].y) + p[i].x) ok = !ok;
  return ok;
};

/** El tono medio del suelo de un circuito visto de lejos: el de sus calles en las ciudades; si no, su hierba con lo seco, o su arena. */
export const farTone = (id: string, card: CircuitCharacter): THREE.Color => {
  if (!['melbourne', 'zandvoort', 'austin', 'montreal', 'barcelona', 'yas-marina', 'monza', 'suzuka', 'miami', 'interlagos', 'spa', 'hungaroring', 'bahrain', 'shanghai', 'silverstone', 'lusail', 'spielberg'].includes(id)) return new THREE.Color(card.ground.paving).multiplyScalar(0.40);
  const c = new THREE.Color(card.ground.tones[0]).lerp(new THREE.Color(card.ground.tones[1]), 0.5);
  return card.ground.base === 'hierba' ? c.lerp(new THREE.Color(0.165, 0.155, 0.060), 0.30 * card.ground.dry) : c.multiplyScalar(0.55);
};
/** La llanura más allá del suelo del juego, del mismo tono, con las luces de los barrios de noche. */
export function plain(id: string, card: CircuitCharacter, u: Uniforms): THREE.Group {
  const tone = farTone(id, card), G = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color: tone, depthWrite: false });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uRuido: u.uRuido, uNoche: u.uNoche }); sh.vertexShader = 'varying vec3 vPl;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPl = position;');
    sh.fragmentShader = 'uniform sampler2D uRuido; uniform float uNoche; varying vec3 vPl;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= (0.7 + 0.6 * texture2D(uRuido, vPl.xz * 0.0031).g) * (0.8 + 0.4 * texture2D(uRuido, vPl.zx * 0.043 + 0.3).g);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { vec2 q = vPl.xz / 46.0, c = floor(q); float r = fract(sin(dot(c, vec2(12.9, 78.2))) * 4375.5), w = max(fwidth(q.x), fwidth(q.y)); float p = mix(smoothstep(0.16, 0.03, length(fract(q) - 0.5)), 0.035, clamp(w * 1.6, 0.0, 1.0)); totalEmissiveRadiance += uNoche * step(0.35, r) * p * smoothstep(0.35, 0.55, texture2D(uRuido, vPl.xz * 0.0007).g) * vec3(1.0, 0.68, 0.36) * 1.6; }');
  };
  m.customProgramCacheKey = () => 'llanura'; const mesh = new THREE.Mesh(new THREE.PlaneGeometry(26000, 26000, 8, 8).rotateX(-Math.PI / 2), m); mesh.name = 'mundo-llanura'; mesh.renderOrder = -10.8; G.add(mesh); return G;
}

/** Sierra o costa lejana: una silueta con relieve que se funde con el color del horizonte, con las luces de sus barrios de noche. */
export function ridge(u: Uniforms, o: { cx: number; cy: number; r: number; from: number; to: number; low: number; high: number; seed: number; tone: string; haze: number; lights?: number; scale?: number }): THREE.Mesh {
  const N = Math.ceil((o.to - o.from) * 90), pos: number[] = [], uv: number[] = [], index: number[] = [], k = o.scale ?? 9;
  for (let i = 0; i <= N; i++) {
    const t = i / N, a = o.from + (o.to - o.from) * t, end = smooth(0, 0.08, t) * smooth(1, 0.92, t);
    const n = 0.55 * noise(a * k + o.seed, 1.7) + 0.28 * noise(a * k * 2.7, o.seed + 4) + 0.17 * noise(a * k * 8, o.seed + 9), h = (o.low + (o.high - o.low) * smooth(0.22, 0.85, n)) * end;
    for (const [y, r] of [[-6, 0], [h * 0.45, 0.02], [h, 0.05]]) { const R = o.r * (1 + r); pos.push(o.cx + Math.cos(a) * R, y, o.cy + Math.sin(a) * R); uv.push(a * 40, y); }
    if (i < N) for (const j of [0, 1]) { const p = i * 3 + j; index.push(p, p + 3, p + 1, p + 1, p + 3, p + 4); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals();
  const m = new THREE.MeshBasicMaterial({ color: o.tone, fog: false, side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uRuido: u.uRuido, uNoche: u.uNoche, uHorizonte: u.uHorizonte, uSolColor: u.uSolColor });
    sh.vertexShader = 'varying vec2 vUr; varying vec3 vPr;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vUr = uv; vPr = position;');
    sh.fragmentShader = 'uniform sampler2D uRuido; uniform float uNoche; uniform vec3 uHorizonte, uSolColor; varying vec2 vUr; varying vec3 vPr;\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
 { float s = texture2D(uRuido, vec2(vUr.x * 0.11, vUr.y * 0.0021)).g, q = texture2D(uRuido, vec2(vUr.x * 0.43, vUr.y * 0.009)).r; vec3 luz = diffuseColor.rgb * (0.55 + 0.6 * s) * (0.75 + 0.5 * q) * mix(0.32 * uSolColor + 0.25, vec3(0.035, 0.04, 0.055), uNoche);
   diffuseColor.rgb = mix(luz, uHorizonte * mix(1.0, 0.75, uNoche), clamp(${o.haze.toFixed(2)} + 0.28 * exp(-max(vUr.y, 0.0) / 60.0), 0.0, 1.0));
   vec2 c = floor(vec2(vUr.x * 9.0, vUr.y / 7.0)); float r = fract(sin(dot(c, vec2(12.9, 78.2))) * 4375.5); vec2 f = fract(vec2(vUr.x * 9.0, vUr.y / 7.0)) - 0.5; diffuseColor.rgb += uNoche * ${(o.lights ?? 0).toFixed(2)} * step(0.72, r) * smoothstep(0.32, 0.05, length(f)) * exp(-max(vUr.y, 0.0) / 34.0) * mix(vec3(1.0, 0.70, 0.40), vec3(0.8, 0.9, 1.0), step(0.93, r)); }`);
  };
  m.customProgramCacheKey = () => `sierra${o.haze}/${o.lights ?? 0}`;
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'mundo-sierra'; mesh.renderOrder = -11.8;
  return mesh;
}
