/**
 * [AV9] Las marcas de rueda del asfalto: una lista por circuito, siempre la misma. Están solo donde el motor calcula que se frena o se acelera
 * (`lineData`), siguen la trazada y no se salen de la pista. Van en hileras: cada hilera reparte la vuelta en casillas y pone como mucho una en
 * cada casilla, para que el suelo solo tenga que mirar una por hilera (una textura con dos puntos por casilla).
 */
import * as THREE from 'three';

export interface RoadMark {
  kind: 'frenada' | 'salida';
  /** Metro de la vuelta en que empieza y largo. */ from: number; length: number;
  /** Lado, desde la trazada, y lo que se va hacia un lado al final. */ side: number; drift: number;
  /** Ancho de la rueda, lo marcada que está (0 a 1) y si es de una sola rueda (la derecha) o de las dos. */ width: number; power: number; single: boolean;
  row: number; cell: number;
}
interface Row { kind: RoadMark['kind']; step: number; shift: number; chance: number; width: number; power: number; side: number }
const row = (kind: RoadMark['kind'], step: number, shift: number, chance: number, width: number, power = 1, side = 0): Row => ({ kind, step, shift, chance, width, power, side });
/** Las recientes, las de otros días (más finas y gastadas, a los dos lados) y las de acelerar a la salida de las curvas. */
const ROWS: readonly Row[] = [
  row('frenada', 34, 0, 0.85, 0.30), row('frenada', 47, 11, 0.85, 0.34), row('frenada', 61, 29, 0.75, 0.28), row('frenada', 26, 5, 0.60, 0.26),
  row('frenada', 53, 19, 0.95, 0.22, 0.62, -0.37), row('frenada', 39, 37, 0.95, 0.20, 0.62, 0.40), row('frenada', 71, 8, 0.95, 0.24, 0.62, -0.15),
  row('salida', 41, 0, 0.55, 0.40, 0.62), row('salida', 58, 17, 0.45, 0.38, 0.62),
];
/** Media vía del coche, y lo que la trazada se queda corta del borde (igual que en el suelo). */
const WHEEL = 0.80, MARGIN = 1.1, STEPS = 12;
/** Desde cuánto se cuenta que se frena o se acelera. */
const BRAKING = 0.10, PUSHING = 0.30;

/** Cuatro números al azar de una casilla, siempre los mismos. */
function dice(cell: number, seed: number): number[] {
  let h = Math.imul(cell + 1, 374761393) ^ Math.imul(seed + 7, 668265263);
  return Array.from({ length: 4 }, () => { h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; h = (h + 1013904223) | 0; return (h >>> 0) / 4294967296; });
}

/** `line`: lo que pasa a lo largo de la vuelta (trackMaps.ts); `half`, media pista. */
export function roadMarks(line: Float32Array, lap: number, half: number): RoadMark[] {
  const n = line.length / 4, at = (s: number, k: number) => line[(((Math.floor(s / lap * n) % n) + n) % n) * 4 + k], out: RoadMark[] = [];
  // La trazada, entre punto y punto, como la lee la tarjeta: un palmo de error ya se nota en una marca de rueda.
  const path = (s: number) => { const x = s / lap * n - 0.5, i = Math.floor(x), a = line[(((i % n) + n) % n) * 4], b = line[((((i + 1) % n) + n) % n) * 4]; return (a + (b - a) * (x - i)) * (half - MARGIN); };
  ROWS.forEach((r, i) => {
    const works = (s: number) => (r.kind === 'frenada' ? at(s, 1) >= BRAKING : at(s, 3) >= PUSHING);
    for (let cell = 0; cell * r.step - r.shift < lap; cell++) {
      const [a, b, c, d] = dice(cell, i * 97 + Math.round(lap)), low = Math.max(0, cell * r.step - r.shift), high = Math.min(lap, (cell + 1) * r.step - r.shift), long = r.step * (0.30 + 0.42 * c);
      // Se recorta a lo que cae dentro de la frenada (o de la salida).
      let from = low + b * Math.max(0, high - low - long), to = Math.min(high, from + long);
      while (from < to && !works(from)) from++;
      let end = from; while (end + 1 <= to && works(end + 1)) end++; to = end;
      const length = to - from, mid = (from + to) / 2, force = r.kind === 'frenada' ? smooth(0.03, 0.40, at(mid, 1)) : smooth(0.20, 0.50, at(mid, 3));
      if (length < 6 || a > r.chance * force) continue;
      const single = c > 0.70, width = r.width * (0.85 + 0.3 * b), drift = 0.9 * (b - 0.5), edge = half - width / 2 - 0.1; let left = -Infinity, right = Infinity;
      for (let k = 0; k <= STEPS; k++) { const u = k / STEPS, base = path(from + length * u) + drift * u * u; left = Math.max(left, -edge - base + (single ? -WHEEL : WHEEL)); right = Math.min(right, edge - base - WHEEL); }
      if (left > right) continue;
      out.push({ kind: r.kind, from, length, side: Math.min(right, Math.max(left, (d - 0.5) * 2.4 + r.side)), drift, width, power: (0.35 + 0.65 * d) * (single ? 1 : 0.72) * r.power, single, row: i, cell });
    }
  });
  return out;
}
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** La lista, para la tarjeta: en cada casilla, principio, largo, lado y deriva; debajo, media rueda, fuerza y si es de una sola. */
export function marksTexture(marks: readonly RoadMark[], lap: number): THREE.DataTexture {
  const wide = Math.max(...ROWS.map(r => Math.ceil((lap + r.shift) / r.step))) + 1, data = new Float32Array(wide * ROWS.length * 2 * 4);
  for (const m of marks) { data.set([m.from, m.length, m.side, m.drift], (m.row * 2 * wide + m.cell) * 4); data.set([m.width / 2, m.power, m.single ? 1 : 0, 0], ((m.row * 2 + 1) * wide + m.cell) * 4); }
  const t = new THREE.DataTexture(data, wide, ROWS.length * 2, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true;
  return t;
}
/** Cuánto marca una hilera en el metro `s`, a `d` de la trazada. `px`: lo que mide un punto de la pantalla, para suavizar el canto. */
export const MARKS_GLSL = `
uniform highp sampler2D uMarcas;
float marca(float s, float d, float px, float paso, float corre, int fila) {
 ivec2 q = ivec2(int(floor((s + corre) / paso)), fila); vec4 a = texelFetch(uMarcas, q, 0); if (a.y <= 0.0) return 0.0; float t = (s - a.x) / a.y; if (t <= 0.0 || t >= 1.0) return 0.0;
 vec4 b = texelFetch(uMarcas, q + ivec2(0, 1), 0); float e = d - a.z - a.w * t * t, x = b.z > 0.5 ? abs(e - ${WHEEL.toFixed(2)}) : abs(abs(e) - ${WHEEL.toFixed(2)});
 return (1.0 - smoothstep(b.x - 0.03 - px, b.x + 0.03 + px, x)) * smoothstep(0.0, 0.40, t) * (1.0 - smoothstep(0.93, 1.0, t)) * b.y; }
`;
/** Todas las hileras: `m`, lo marcado que está ese punto. */
export const MARKS_SUM = ROWS.map((r, i) => `q = marca(sv, d, px, ${r.step.toFixed(1)}, ${r.shift.toFixed(1)}, ${i * 2}); m = max(m, q) + 0.18 * min(m, q);`).join(' ');
