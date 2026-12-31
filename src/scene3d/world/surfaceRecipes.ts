/**
 * [AV9] Las recetas de las once texturas del suelo, los boxes y el podio: cuentas, sin imágenes y sin three.js, para poder hacerlas en otro
 * hilo (surfaceBake.ts). Cada punto lleva: rojo y verde, hacia dónde mira; azul, lo áspero que es (y el tono de cada piedra o brizna); alfa,
 * su altura. Todas encajan al repetirse, porque el azar de cada una sale de una rejilla que da la vuelta.
 */
export const LAYER = { asfalto: 0, hierba: 1, grava: 2, arena: 3, hormigon: 4, chapa: 5, goma: 6, tierra: 7, resina: 8, tela: 9, lagrima: 10 } as const;
export type Layer = keyof typeof LAYER;
export const LAYERS = Object.keys(LAYER) as Layer[];
/** Metros que mide en el mundo una repetición de cada capa, y su aspereza media. */
export const TILE_M = [1.1, 1.5, 1.5, 2.6, 2.4, 1.2, 2.4, 1.8, 2.4, 0.10, 0.60] as const;
export const MEAN = [0.90, 0.83, 0.87, 0.90, 0.86, 0.50, 0.69, 0.96, 0.32, 0.87, 0.50] as const;

const { floor, imul, sqrt, abs, min, max } = Math;
const clamp = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x), mix = (a: number, b: number, t: number) => a + (b - a) * t, fract = (x: number) => x - floor(x);
const step = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const wrap = (i: number, n: number) => { while (i < 0) i += n; while (i >= n) i -= n; return i; };

/** Azar de una rejilla de `nx` × `ny` casillas: tres números (0 a 1) en cada una, siempre los mismos. */
function grid(nx: number, ny: number, seed: number): Float32Array {
  const t = new Float32Array(nx * ny * 3), mark = (v: number) => (imul(v, 1664525) + 1013904223) | 0;
  for (let j = 0, q = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    let x = mark(i), y = mark(j), z = mark(seed);
    for (let k = 0; k < 2; k++) { if (k) { x ^= x >>> 16; y ^= y >>> 16; z ^= z >>> 16; } x = (x + imul(y, z)) | 0; y = (y + imul(z, x)) | 0; z = (z + imul(x, y)) | 0; }
    t[q++] = (x >>> 8) / 16777215; t[q++] = (y >>> 8) / 16777215; t[q++] = (z >>> 8) / 16777215;
  }
  return t;
}
type Soft = (u: number, v: number) => number;
/** Ruido suave. */
function soft(nx: number, ny: number, seed: number): Soft {
  const t = grid(nx, ny, seed);
  return (u, v) => {
    const x = u * nx, y = v * ny, i = floor(x), j = floor(y); let a = x - i, b = y - j; a = a * a * (3 - 2 * a); b = b * b * (3 - 2 * b);
    const i0 = wrap(i, nx) * 3, i1 = wrap(i + 1, nx) * 3, j0 = wrap(j, ny) * nx * 3, j1 = wrap(j + 1, ny) * nx * 3, p = t[j0 + i0], q = t[j1 + i0];
    return (p + (t[j0 + i1] - p) * a) * (1 - b) + (q + (t[j1 + i1] - q) * a) * b;
  };
}
/** Manchas: el mismo ruido a cuatro tamaños. */
function cloud(n: number, seed: number): Soft { const [a, b, c, d] = [1, 2, 4, 8].map((k, i) => soft(n * k, n * k, seed + i)); return (u, v) => 0.5 * a(u, v) + 0.27 * b(u, v) + 0.15 * c(u, v) + 0.08 * d(u, v); }
/** Piedras: `edge`, lo lejos que queda el borde; `id`, su número; `mid`, distancia a su centro. */
function stones(n: number, seed: number) {
  const t = grid(n, n, seed), o = { edge: 0, id: 0, mid: 0, at };
  function at(u: number, v: number): void {
    const x = u * n, y = v * n, i = floor(x), j = floor(y); let d1 = 9, d2 = 9;
    for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const q = (wrap(j + b, n) * n + wrap(i + a, n)) * 3, e = i + a + 0.12 + 0.76 * t[q] - x, f = j + b + 0.12 + 0.76 * t[q + 1] - y, d = sqrt(e * e + f * f); if (d < d1) { d2 = d1; d1 = d; o.id = t[q + 2]; } else if (d < d2) d2 = d; }
    o.edge = d2 - d1; o.mid = d1;
  }
  return o;
}
/** Briznas: una hoja por casilla, con su dirección; `high`, su altura; `id`, su número. */
function blades(n: number, seed: number) {
  const t = grid(n, n, seed), o = { high: 0, id: 0, at };
  function at(u: number, v: number): void {
    const x = u * n, y = v * n, i = floor(x), j = floor(y); o.high = o.id = 0;
    for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) {
      const q = (wrap(j + b, n) * n + wrap(i + a, n)) * 3, r = t[q], s = t[q + 1], dx = x - i - a - r, dy = y - j - b - s; if (dx * dx + dy * dy > 0.25) continue;
      const g = t[q + 2] * 6.2832, ex = Math.cos(g), ey = Math.sin(g), l = dx * ex + dy * ey; if (l > 0.475 || l < -0.475) continue;
      const k = clamp(l / 0.95 + 0.5), w = 0.115 * (1 - k * k) + 0.012, c = abs(dy * ex - dx * ey - 0.4 * (r - 0.5) * k * k); if (c >= w) continue;
      const h = step(w, w * 0.35, c) * (0.3 + 0.7 * k) * (0.7 + 0.3 * s); if (h > o.high) { o.high = h; o.id = s; }
    }
  }
  return o;
}

/** Lo que sale de cada punto: altura y aspereza. */
const out = { high: 0, rough: 0 };
type Recipe = (u: number, v: number) => void;
/** De cada capa, cuánto se nota su relieve y cómo se hace (sus rejillas se preparan al empezar y se sueltan al acabar). */
const RECIPES: Record<Layer, [number, () => Recipe]> = {
  // Áridos gordos, unos sí y otros no, sobre finos.
  asfalto: [2.4, () => { const a = stones(62, 3), b = stones(118, 9), c = cloud(9, 5); return (u, v) => { a.at(u, v); b.at(u, v); const big = a.id < 0.42 ? 0 : step(0.03, 0.34, a.edge), small = step(0.02, 0.36, b.edge) * (0.3 + 0.42 * b.id); out.high = min(1, mix(small, 0.62 + 0.38 * a.id, big) * (0.8 + 0.3 * c(u, v))); out.rough = mix(0.98 - 0.1 * b.id * small, 0.66 + 0.28 * fract(a.id * 7.3), big); }; }],
  hierba: [3, () => { const l = Array.from({ length: 7 }, (_, k) => blades(24 + 3 * k, 20 + k)), c = cloud(5, 40); return (u, v) => { let h = 0, id = 0; for (let k = 0; k < 7; k++) { const b = l[k]; b.at(u + 0.013 * k, v + 0.013 * k); const x = b.high * (0.62 + 0.38 * k / 6); if (x > h) { h = x; id = b.id; } } const t = c(u, v); out.high = clamp(h * (0.7 + 0.55 * t) + 0.1 * t); out.rough = 0.72 + 0.28 * (0.65 * id + 0.35 * t); }; }],
  grava: [5, () => { const a = stones(24, 13), b = stones(45, 17); return (u, v) => { a.at(u, v); b.at(u, v); const x = sqrt(clamp(a.edge * 1.7)) * (0.42 + 0.58 * a.id), y = 0.6 * sqrt(clamp(b.edge * 1.7)) * (0.5 + 0.5 * b.id); out.high = max(x, y); out.rough = 0.74 + 0.26 * fract((x > y ? a.id : b.id) * 5.7); }; }],
  arena: [2, () => { const a = soft(5, 5, 21), b = soft(13, 13, 22), c = soft(34, 34, 23), g = grid(256, 256, 24); return (u, v) => { const w = 0.5 + 0.5 * Math.sin((v * 9 + 0.55 * a(u, v) + 0.18 * b(u, v)) * 6.28319); out.high = 0.62 * w ** 1.4 + 0.22 * c(u, v) + 0.16 * g[(wrap(floor(v * 256), 256) * 256 + wrap(floor(u * 256), 256)) * 3]; out.rough = 0.95 - 0.1 * w; }; }],
  // Losa llaneada, con poros y alguna grieta.
  hormigon: [1.6, () => { const a = cloud(7, 33), b = soft(170, 170, 34), w = soft(4, 4, 30), c = soft(5, 150, 35), p = stones(46, 31), bend = cloud(6, 36), g = stones(4, 37), where = soft(3, 3, 38); return (u, v) => { const base = a(u, v), sand = b(u, v), trowel = c(u, v + 0.02 * w(u, v)), d = 0.03 * bend(u, v); p.at(u, v); g.at(u + d, v + d); const pore = p.id < 0.62 ? 0 : step(0.1 + 0.16 * p.id, 0.02, p.mid), crack = step(0.012, 0, g.edge) * step(0.52, 0.66, where(u, v)); out.high = clamp(0.44 + 0.3 * (base - 0.5) + 0.14 * sand + 0.16 * trowel - 0.55 * pore - 0.45 * crack); out.rough = 0.76 + 0.16 * base + 0.06 * sand + 0.1 * pore; }; }],
  chapa: [0.7, () => { const a = soft(8, 8, 41), b = soft(3, 150, 42), c = soft(44, 44, 43); return (u, v) => { const x = b(u, v), y = c(u, v); out.high = 0.55 * a(u, v) + 0.2 * x + 0.25 * y; out.rough = 0.34 + 0.2 * x + 0.14 * y; }; }],
  // El árido con los huecos cegados, estirado en el sentido de la marcha (u).
  goma: [1.2, () => { const a = soft(4, 96, 51), b = soft(9, 210, 52), c = soft(12, 64, 53), s = stones(136, 3); return (u, v) => { const streak = 0.55 * a(u, v) + 0.45 * b(u, v), blob = step(0.55, 0.85, c(u, v)); s.at(u, v); const grain = s.id < 0.42 ? 0 : step(0.03, 0.34, s.edge); out.high = clamp(0.46 + 0.16 * grain * (1 - blob) + 0.26 * (streak - 0.5) + 0.16 * blob); out.rough = 0.76 - 0.24 * blob - 0.12 * streak + 0.1 * grain; }; }],
  tierra: [3.6, () => { const a = cloud(6, 61), b = soft(74, 74, 62), c = soft(150, 150, 63), p = stones(30, 64), bend = cloud(5, 65), g = stones(8, 66), where = soft(3, 3, 67); return (u, v) => { const crumbs = b(u, v) * 0.6 + c(u, v) * 0.4, d = 0.05 * bend(u, v); p.at(u, v); g.at(u + d, v + d); const pebble = p.id < 0.8 ? 0 : step(0.3, 0.16, p.mid), crack = step(0.05, 0, g.edge) * step(0.45, 0.62, where(u, v)); out.high = clamp(0.3 * a(u, v) + 0.42 * crumbs + 0.55 * pebble * (1 - p.mid * 2.4) - 0.4 * crack + 0.1); out.rough = mix(0.94, 0.8, pebble) + 0.06 * crumbs; }; }],
  // Resina del suelo de los garajes: piel de naranja, marca del rodillo y roces.
  resina: [0.5, () => { const a = soft(120, 120, 71), b = soft(46, 3, 72), bend = cloud(3, 73), c = soft(7, 190, 74), e = cloud(4, 75); return (u, v) => { const d = 0.04 * bend(u, v), scuff = step(0.8, 0.95, c(u + d, v + d)); out.high = 0.5 + 0.22 * (a(u, v) - 0.5) + 0.16 * (b(u, v) - 0.5) - 0.2 * scuff; out.rough = 0.27 + 0.1 * e(u, v) + 0.26 * scuff; }; }],
  // Sarga: cada hilo pasa por encima de dos y por debajo de otros dos. El borde cae en mitad de un hilo, no entre dos: así no se nota.
  tela: [1.6, () => { const a = grid(32, 32, 81), b = grid(32, 32, 82); return (u, v) => { const x = u * 32 + 0.5, y = v * 32 + 0.5, i = floor(x), j = floor(y), f = x - i - 0.5, g = y - j - 0.5, warp = (i + j) % 4 < 2, across = warp ? f : g, along = warp ? g : f, q = (wrap(j, 32) * 32 + wrap(i, 32)) * 3; out.high = sqrt(max(0, 1 - 3.6 * across * across)) * (warp ? 1 : 0.8) * (1 - 0.35 * along * along) * (0.86 + 0.14 * a[q]); out.rough = 0.8 + 0.14 * b[q + 1]; }; }],
  // Chapa antideslizante: resaltes alargados, cruzados de dos en dos.
  lagrima: [2.6, () => { const a = cloud(9, 91), b = soft(5, 130, 92); return (u, v) => { const x = u * 8, y = v * 8, i = floor(x), j = floor(y), f = x - i - 0.5, g = y - j - 0.5, s = (i + j) % 2 < 1 ? 1 : -1, tear = step(0.5, 0.3, Math.hypot((f + s * g) * 0.7071, (g - s * f) * 0.7071 * 4.4)); out.high = 0.16 * a(u, v) + 0.84 * tear; out.rough = 0.46 - 0.16 * tear + 0.12 * b(u, v); }; }],
};

/** Las capas de `only`, de `side` × `side` puntos, una detrás de otra en un solo bloque (las demás, lisas). Va fila a fila: se puede hacer a trozos. */
export function* bakeSteps(side: number, only: readonly Layer[] = LAYERS): Generator<void, Uint8Array> {
  const data = new Uint8Array(side * side * 4 * LAYERS.length), high = new Float32Array(side * side), rough = new Float32Array(side * side);
  for (const name of LAYERS) {
    const base = LAYER[name] * side * side * 4;
    if (!only.includes(name)) { flat(data.subarray(base, base + side * side * 4), LAYER[name]); continue; }
    const [rise, make] = RECIPES[name], at = make(), e = rise * sqrt(side / 256); yield;
    for (let j = 0; j < side; j++) { for (let i = 0; i < side; i++) { at((i + 0.5) / side, (j + 0.5) / side); high[j * side + i] = out.high; rough[j * side + i] = out.rough; } yield; }
    for (let j = 0; j < side; j++) {
      const up = ((j + side - 1) % side) * side, down = ((j + 1) % side) * side;
      for (let i = 0; i < side; i++) { const k = j * side + i, x = (high[j * side + (i + side - 1) % side] - high[j * side + (i + 1) % side]) * e, y = (high[up + i] - high[down + i]) * e, l = 1 / sqrt(x * x + y * y + 1), q = base + k * 4; data[q] = 127.5 + 127.5 * x * l; data[q + 1] = 127.5 + 127.5 * y * l; data[q + 2] = 255 * clamp(rough[k]); data[q + 3] = 255 * clamp(high[k]); }
      if (j % 16 === 15) yield;
    }
  }
  return data;
}
/** Una capa lisa: mira hacia arriba, con su aspereza media y a media altura. */
export function flat(to: Uint8Array, layer: number): void { for (let i = 0; i < to.length; i += 4) { to[i] = to[i + 1] = to[i + 3] = 128; to[i + 2] = 255 * MEAN[layer]; } }
