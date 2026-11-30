/**
 * [MD22, 30/11/2026] Pianos en las curvas, no en las rectas. A partir del trazado del juego se mide cuánto gira la pista
 * en cada punto (curvatura con signo, suavizada para quitar las ondulaciones pequeñas) y se sacan las curvas: tramos con
 * radio por debajo de KERB_RULES.cornerRadiusM que giran al menos KERB_RULES.minTurnDeg. En cada curva:
 *   · piano interior en el vértice (el punto de radio mínimo), por dentro (el lado hacia el que gira);
 *   · piano exterior a la salida, por fuera, que sigue un poco en la recta como prolongación de esa salida (como mucho
 *     KERB_RULES.exitRunMaxM), la única forma de que un piano toque una recta.
 * Las chicanes alternan solas (cada curva con su lado). Lo usan los escenarios (src/data/cornerKerbs.json, generado con
 * scripts/build-kerbs.mjs), así que el mapa 2D y la carrera 3D tienen los mismos pianos.
 */
export const KERB_RULES = {
  /** Por debajo de este radio (m) la pista está en curva. */
  cornerRadiusM: 250,
  /** Una curva gira al menos esto (grados); lo de menos es una ondulación. */
  minTurnDeg: 20,
  /** Curva clara: radio mínimo por debajo de esto (m) y giro de al menos clearTurnDeg. Lleva siempre sus dos pianos. */
  clearRadiusM: 150,
  clearTurnDeg: 30,
  /** Dos tramos curvos del mismo sentido separados por menos de esto (m) son la misma curva. */
  mergeGapM: 15,
  /** Medio largo del piano interior: entre estos dos (m), según el largo de la curva. */
  apexHalfMinM: 12, apexHalfMaxM: 45,
  /** Lo que el piano exterior sigue en la recta tras la salida: entre estos dos (m). */
  exitRunMinM: 15, exitRunMaxM: 60,
  /** Suavizado de la curvatura (m a cada lado) y paso para medir el rumbo (m). */
  smoothM: 15, headingM: 12,
};

export interface TrackPointLike { x: number; y: number }
export type KerbKind = 'interior' | 'exterior';
export interface CornerKerb { startT: number; endT: number; side: 'left' | 'right'; kind: KerbKind; style: 'standard' | 'flat'; corner: number }
export interface Corner { start: number; end: number; apex: number; side: 'left' | 'right'; turnDeg: number; minRadiusM: number }

const wrapAngle = (a: number) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

/** Curvatura con signo (1/m) en cada punto de un trazado cerrado: positiva si gira hacia la izquierda (el lado «left»). */
export function signedCurvature(points: TrackPointLike[], lapLengthM: number): number[] {
  const n = points.length, step = lapLengthM / n;
  const k = Math.max(1, Math.round(KERB_RULES.headingM / step));
  const heading = (i: number) => { const a = points[(i - k + n) % n], b = points[(i + k) % n]; return Math.atan2(b.y - a.y, b.x - a.x); };
  const headings = Array.from({ length: n }, (_, i) => heading(i));
  const raw = headings.map((h, i) => wrapAngle(headings[(i + 1) % n] - h) / step);
  const w = Math.max(1, Math.round(KERB_RULES.smoothM / step));
  return raw.map((_, i) => { let sum = 0; for (let j = -w; j <= w; j++) sum += raw[(i + j + n) % n]; return sum / (2 * w + 1); });
}

/** Las curvas del trazado (índices de inicio, fin y vértice; pueden cruzar la línea de meta). */
export function findCorners(points: TrackPointLike[], lapLengthM: number): Corner[] {
  const n = points.length, step = lapLengthM / n;
  const kap = signedCurvature(points, lapLengthM);
  const curved = kap.map(x => Math.abs(x) > 1 / KERB_RULES.cornerRadiusM);
  // Empieza a recorrer desde un punto recto, para no partir una curva en la línea de meta.
  const first = curved.findIndex(c => !c);
  if (first < 0) return [];
  const runs: { start: number; end: number; sign: number }[] = [];
  for (let s = 0; s < n; s++) {
    const i = (first + s) % n;
    if (!curved[i]) continue;
    const sign = Math.sign(kap[i]), last = runs[runs.length - 1];
    const gap = last ? ((i - last.end + n) % n) * step : Infinity;
    if (last && last.sign === sign && gap <= KERB_RULES.mergeGapM) last.end = i;
    else runs.push({ start: i, end: i, sign });
  }
  const span = (a: number, b: number) => ((b - a + n) % n) + 1;
  return runs.map(run => {
    let turn = 0, apex = run.start, best = 0;
    for (let s = 0; s < span(run.start, run.end); s++) {
      const i = (run.start + s) % n;
      turn += kap[i] * step;
      if (Math.abs(kap[i]) > best) { best = Math.abs(kap[i]); apex = i; }
    }
    return { start: run.start, end: run.end, apex, side: run.sign > 0 ? 'left' as const : 'right' as const, turnDeg: Math.abs(turn) * 180 / Math.PI, minRadiusM: best > 0 ? 1 / best : Infinity };
  }).filter(c => c.turnDeg >= KERB_RULES.minTurnDeg);
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const round = (v: number) => Math.round(v * 10000) / 10000;

/** Los pianos de un trazado: interior en el vértice y exterior a la salida de cada curva. */
export function cornerKerbs(points: TrackPointLike[], lapLengthM: number, style: 'standard' | 'flat'): CornerKerb[] {
  const n = points.length, step = lapLengthM / n;
  const corners = findCorners(points, lapLengthM);
  const T = (i: number) => round((((i % n) + n) % n) / n);
  const kerbs: CornerKerb[] = [];
  corners.forEach((c, index) => {
    const length = ((((c.end - c.start) % n) + n) % n + 1) * step;
    const half = Math.round(clamp(length * 0.3, KERB_RULES.apexHalfMinM, KERB_RULES.apexHalfMaxM) / step);
    kerbs.push({ startT: T(c.apex - half), endT: T(c.apex + half), side: c.side, kind: 'interior', style, corner: index });
    // A la salida: desde medio camino entre el vértice y el final de la curva hasta un poco de recta después.
    const toEnd = ((c.end - c.apex) % n + n) % n;
    const run = Math.round(clamp(length * 0.4, KERB_RULES.exitRunMinM, KERB_RULES.exitRunMaxM) / step);
    kerbs.push({ startT: T(c.apex + Math.round(toEnd / 2)), endT: T(c.end + run), side: c.side === 'left' ? 'right' : 'left', kind: 'exterior', style, corner: index });
  });
  return kerbs;
}
