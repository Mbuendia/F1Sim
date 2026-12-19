/**
 * [GP2] Toma de helicóptero de la presentación del circuito: los cuatro capítulos, lo que señala cada uno y, en cada
 * momento, dónde está la cámara y adónde mira. Puro (sin escena): el componente lo usa para pintar la escena 3D del juego
 * y para colocar los rótulos. Coordenadas del trazado (m; y hacia abajo del plano) y z en metros sobre el suelo.
 */
import type { TrackDefinition } from '../data/barcelonaTrack';
import type { CircuitPresentationData } from './CircuitPresentation';

export type ChapterId = 'trazado' | 'curvas' | 'drs' | 'neumaticos';
export interface PlanPoint { x: number; y: number; z: number }
/** Punto que señala un capítulo; `key` lo une con su rótulo. */
export interface PlanAnchor extends PlanPoint { key: string }
export interface PlanChapter { id: ChapterId; label: string; start: number; end: number; anchors: PlanAnchor[] }
export interface PlanShot { position: PlanPoint; target: PlanPoint; fov: number }
export interface PresentationPlan { duration: number; chapters: PlanChapter[]; cameraAt(t: number): PlanShot }
/** Parte de la pantalla (fracción de cada borde) que tapan los rótulos fijos: lo señalado queda fuera de ella. */
export interface SafeArea { top: number; bottom: number; left: number; right: number }

/** Segundos del paso de un capítulo al siguiente: la cámara viaja de un encuadre al otro sin cortes. */
export const TRANSITION_SEC = 2.5;
export const CHAPTER_IDS: ChapterId[] = ['trazado', 'curvas', 'drs', 'neumaticos'];
const CHAPTERS: Record<ChapterId, { label: string; sec: number; elevationDeg: number }> = {
  trazado: { label: 'Trazado', sec: 7, elevationDeg: 42 },
  curvas: { label: 'Curvas', sec: 6, elevationDeg: 50 },
  drs: { label: 'DRS y adelantamiento', sec: 6.5, elevationDeg: 40 },
  neumaticos: { label: 'Neumáticos', sec: 5.5, elevationDeg: 46 },
};
export const CHAPTER_LABEL: Record<ChapterId, string> = Object.fromEntries(CHAPTER_IDS.map(id => [id, CHAPTERS[id].label])) as Record<ChapterId, string>;
const FOV_DEG = 50;
/** Giro lento de la cámara alrededor de lo que enseña (grados por segundo). */
const ORBIT_DEG_S = 1;
/** Altura de la cámara (m): ni a ras de suelo ni tan alta que el circuito sea un dibujo. */
const MIN_HEIGHT = 120, MAX_HEIGHT = 1150;
/** Margen de encuadre (fracción de la pantalla) que se deja libre alrededor de lo señalado. */
const MARGIN = 0.1;
const EVEN: SafeArea = { top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN };
/** Radio mínimo de lo encuadrado (m), para no acercarse demasiado cuando lo señalado está junto. */
const MIN_RADIUS_M = 180;

const rad = (deg: number) => (deg * Math.PI) / 180;
const smooth = (s: number) => { const x = Math.min(1, Math.max(0, s)); return x * x * (3 - 2 * x); };

/** Punto del trazado a una fracción t de la vuelta (0, la línea de meta). */
export function pointAt(track: TrackDefinition, t: number): PlanPoint {
  const n = track.points.length, p = track.points[Math.floor((((t % 1) + 1) % 1) * n) % n];
  return { x: p.x, y: p.y, z: 0 };
}

/** Mitad de un tramo de la vuelta que puede cruzar la meta. */
const midT = (a: number, b: number) => (((a + ((((b - a) % 1) + 1) % 1) / 2) % 1) + 1) % 1;

interface Frame { cx: number; cy: number; g: number; h: number }

/** Posición de la cámara que mira al punto (cx, cy) con rumbo theta, a g metros en horizontal y h de alto. */
const shotOf = (f: Frame, theta: number): PlanShot => ({
  position: { x: f.cx - f.g * Math.cos(theta), y: f.cy - f.g * Math.sin(theta), z: f.h },
  target: { x: f.cx, y: f.cy, z: 0 },
  fov: FOV_DEG,
});

/** Si todos los puntos quedan delante de la cámara y dentro del encuadre, con el margen. */
function fits(shot: PlanShot, points: PlanPoint[], aspect: number, safe: SafeArea): boolean {
  const { position: o, target: c } = shot;
  let fx = c.x - o.x, fy = c.y - o.y, fz = c.z - o.z;
  const fl = Math.hypot(fx, fy, fz); fx /= fl; fy /= fl; fz /= fl;
  let rx = fy, ry = -fx; const rl = Math.hypot(rx, ry); rx /= rl; ry /= rl;
  const ux = ry * fz, uy = -rx * fz, uz = rx * fy - ry * fx;
  const tv = Math.tan(rad(shot.fov) / 2), th = tv * aspect;
  for (const p of points) {
    const dx = p.x - o.x, dy = p.y - o.y, dz = p.z - o.z, depth = dx * fx + dy * fy + dz * fz;
    if (depth <= 1) return false;
    const x = 0.5 + (dx * rx + dy * ry) / (depth * th) / 2, y = 0.5 - (dx * ux + dy * uy + dz * uz) / (depth * tv) / 2;
    if (x < safe.left || x > 1 - safe.right || y < safe.top || y > 1 - safe.bottom) return false;
  }
  return true;
}

/** Encuadre de un capítulo: el más cercano que, girando la cámara en esos rumbos, deja todos los puntos dentro. */
function frameFor(points: PlanPoint[], headings: number[], elevationDeg: number, aspect: number, safe: SafeArea): Frame {
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const ring = [0, 1, 2, 3].map(i => ({ x: cx + MIN_RADIUS_M * Math.cos((i * Math.PI) / 2), y: cy + MIN_RADIUS_M * Math.sin((i * Math.PI) / 2), z: 0 }));
  const all = [...points, ...ring];
  const ok = (d: number, e: number) => headings.every(theta => fits(shotOf({ cx, cy, g: d * Math.cos(e), h: d * Math.sin(e) }, theta), all, aspect, safe));
  let last: Frame | null = null;
  // Si para que quepa todo la cámara tendría que subir demasiado, baja el ángulo (toma más tendida).
  for (let deg = elevationDeg; deg >= 8; deg -= 2) {
    const e = rad(deg);
    let lo = 50, hi = 40000;
    if (!ok(hi, e)) continue;
    for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (ok(mid, e)) hi = mid; else lo = mid; }
    const d = Math.max(hi, MIN_HEIGHT / Math.sin(e));
    last = { cx, cy, g: d * Math.cos(e), h: d * Math.sin(e) };
    if (last.h <= MAX_HEIGHT) return last;
  }
  const e = rad(8);
  return last && last.h <= MAX_HEIGHT ? last : { cx, cy, g: MAX_HEIGHT / Math.tan(e), h: MAX_HEIGHT };
}

/** Lo que señala cada capítulo, en el orden de sus rótulos. */
export function chapterAnchors(track: TrackDefinition, data: CircuitPresentationData): Record<ChapterId, PlanAnchor[]> {
  const at = (key: string, t: number): PlanAnchor => ({ key, ...pointAt(track, t) });
  const cornerT = (n: number) => track.corners.find(k => k.number === n)?.t ?? 0;
  return {
    trazado: [at('salida', 0)],
    curvas: data.corners.map(k => at(`curva-${k.number}`, k.t)),
    drs: [...data.drs.map(z => at(`drs-${z.id}`, midT(z.startT, z.endT))), ...(data.overtaking ? [at('adelantamiento', data.overtaking.brakeT)] : [])],
    neumaticos: [at('boxes', 0), ...data.tyres.loaded.corners.map(n => at(`carga-${n}`, cornerT(n)))],
  };
}

/**
 * `safe`: lo que tapan los rótulos fijos de la pantalla; `panelRight`: lo que tapa además, a la derecha, la ficha de los
 * neumáticos en su capítulo.
 */
export function presentationPlan(track: TrackDefinition, data: CircuitPresentationData, options: { aspect: number; reducedMotion?: boolean; safe?: SafeArea; panelRight?: number }): PresentationPlan {
  const aspect = Math.max(0.4, Math.min(3, options.aspect || 16 / 9));
  const safe = options.safe ?? EVEN;
  const anchors = chapterAnchors(track, data);
  let clock = 0;
  const chapters: PlanChapter[] = CHAPTER_IDS.map(id => {
    const start = clock; clock += CHAPTERS[id].sec;
    return { id, label: CHAPTERS[id].label, start, end: clock, anchors: anchors[id] };
  });
  const duration = clock;
  const b = track.bounds, wide = b.maxX - b.minX >= b.maxY - b.minY;
  // El giro se reparte a los dos lados de la vista de plano (de sur a norte si el circuito es ancho; de este a oeste si es alto).
  const theta0 = (wide ? -Math.PI / 2 : Math.PI) - rad(ORBIT_DEG_S * duration) / 2;
  const headingAt = (t: number) => theta0 + rad(ORBIT_DEG_S * t);
  const outline = track.points.filter((_, i) => i % 8 === 0).map(p => ({ x: p.x, y: p.y, z: 0 }));
  const frames = chapters.map((c, i) => {
    const from = c.start + (i > 0 ? TRANSITION_SEC : 0);
    const headings = options.reducedMotion ? [headingAt((c.start + c.end) / 2)] : [0, 0.25, 0.5, 0.75, 1].map(s => headingAt(from + (c.end - from) * s));
    const area = c.id === 'neumaticos' && options.panelRight ? { ...safe, right: Math.max(safe.right, options.panelRight) } : safe;
    return frameFor(c.id === 'trazado' ? [...outline, ...c.anchors] : c.anchors, headings, CHAPTERS[c.id].elevationDeg, aspect, area);
  });
  const indexAt = (t: number) => { const i = chapters.findIndex(c => t < c.end); return i < 0 ? chapters.length - 1 : i; };

  return {
    duration,
    chapters,
    cameraAt(time: number): PlanShot {
      const t = Math.min(duration, Math.max(0, time)), i = indexAt(t), c = chapters[i];
      if (options.reducedMotion) return shotOf(frames[i], headingAt((c.start + c.end) / 2));
      const s = i > 0 ? smooth((t - c.start) / TRANSITION_SEC) : 1, a = frames[Math.max(0, i - 1)], f = frames[i];
      const mix = (k: keyof Frame) => a[k] + (f[k] - a[k]) * s;
      return shotOf({ cx: mix('cx'), cy: mix('cy'), g: mix('g'), h: mix('h') }, headingAt(t));
    },
  };
}

/** Capítulo de un momento de la presentación (antes del comienzo, el primero; después del final, el último). */
export function chapterAt(plan: Pick<PresentationPlan, 'chapters'>, t: number): PlanChapter {
  return plan.chapters.find(c => t < c.end) ?? plan.chapters[plan.chapters.length - 1];
}
