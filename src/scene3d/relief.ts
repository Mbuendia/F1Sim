/**
 * [CK5] Relieve de los circuitos, solo en 3D (opción A de CR8, decisión del usuario del 31/10/2026): Spa, Mónaco,
 * Spielberg, Interlagos, Suzuka y Austin. Los demás siguen planos. El motor no lee nada de aquí.
 * Datos: src/data/elevation/<id>.json (proceso y fuentes en docs/design/alturas-circuitos.md), en metros sobre el punto
 * más bajo de la pista. La pista tiene una altura por punto del trazado; el terreno, una rejilla de 50 m que se funde con
 * la pista en los primeros metros a cada lado.
 */
import type { TrackDefinition } from '../data/barcelonaTrack';
import { OFFICIAL_CIRCUITS } from '../data/circuits';
import { buildTrackFromSvg } from '../utils/svgTrackParser';
import { overpassFor, bridgeSide } from '../renderer/overpass';
import { bridgeRoadHeight, DECK_HALF_M, RAMP_M } from '../renderer/BridgeRenderer';
import spa from '../data/elevation/spa.json';
import monaco from '../data/elevation/monaco.json';
import spielberg from '../data/elevation/spielberg.json';
import interlagos from '../data/elevation/interlagos.json';
import suzuka from '../data/elevation/suzuka.json';
import austin from '../data/elevation/austin.json';
import { getPitLaneGeometry } from '../utils/pitLaneGeometry';
import { pitLaneZones } from '../utils/pitLaneZones';
import { pitTunnelFor } from './pitTunnel';
import { roadTunnelFor } from './roadTunnel';

interface ElevationData {
  track: number[];
  grid: { x0: number; y0: number; cell: number; cols: number; rows: number; z: number[] };
  controlPoints: { name: string; s: number; z: number; source: string }[];
}
type Pt = { x: number; y: number };

export interface Relief {
  circuitId: string;
  /** Altura de la pista (m) en la fracción de vuelta `t`. */
  trackHeight(t: number): number;
  /** Altura del suelo (m) en un punto del mundo del juego: la de la pista junto a ella; la del terreno, lejos. */
  groundHeight(x: number, y: number): number;
  /** Nivel del agua de un lago o puerto: horizontal, a la altura más baja de su orilla. */
  waterLevel(poly: Pt[]): number;
  /** [RV2] Corte vertical del suelo entre dos puntos próximos (una terraza, el muro entre dos tramos pegados): en qué fracción cae y la altura a cada lado; `null` si no hay. */
  drop(a: Pt, b: Pt): { u: number; za: number; zb: number } | null;
  controlPoints: ElevationData['controlPoints'];
}

const DATA: Record<string, ElevationData> = { spa, monaco, spielberg, interlagos, suzuka, austin } as Record<string, ElevationData>;

/** Metros a cada lado del borde de la pista en los que el suelo es el de la pista, y hasta dónde se funde con el terreno. */
const FLAT_M = 15, BLEND_M = 120, CELL = 50;
/**
 * [CK5, paredes] Pendiente máxima del terreno respecto a la pista (35 %), y desde qué pendiente se pinta como muro de
 * hormigón o roca (45 %). Donde dos tramos de pista pasan a menos de 150 m, el suelo va de uno a otro (media por
 * distancia), sin subir por encima del más alto ni bajar del más bajo; esa influencia se apaga entre 160 y 210 m (150 m
 * desde el borde de la pista, con su anchura).
 */
const MAX_SLOPE = 0.35, NEAR_M = 160, FADE_M = 210;
export const WALL_SLOPE = 0.45;
/**
 * [CR4, revisión del usuario 04/11/2026] Mónaco en terraza: donde el terreno sube, la pista queda entre paredes, no al
 * pie de una cuesta. El suelo es el de la pista hasta 13 m del borde (más que la diagonal de una celda de la malla, 9 m:
 * así ningún triángulo del terreno pisa el asfalto) y sube en 6 m (casi vertical: se pinta como muro) hasta una meseta que no pasa del 35 % medido desde 30 m del borde (lo que comprueba CK5). Fuera de la recta de meta
 * y del pit lane; en el lado del puerto el suelo no sube nunca por encima de la pista, ni [RV2] en la escapatoria de la nueva chicane
 * (antes la cruzaba una loma de 10 m, asfaltada).
 */
const TERRACE: Record<string, { flatM: number; rampM: number; skip: [number, number][]; flatSide: { from: number; to: number; side: 1 | -1; /** Lo que tarda en allanarse por cada punta (fracción de vuelta). */ fade?: number }[] }> = {
  monaco: { flatM: 13, rampM: 6, skip: [[0.9, 1], [0, 0.08]], flatSide: [{ from: 0.585, to: 0.84, side: -1 }, { from: 0.612, to: 0.651, side: 1, fade: 0.007 }] },
};

/**
 * [RV2] Sin escalones. Antes, a 15 m del borde el suelo saltaba de la altura exacta de la pista a la media con otros tramos, y entre
 * dos tramos próximos cortaba por la mitad: de ahí las paredes en medio de una escapatoria o del carril de boxes. Ahora manda la
 * pista hasta su arcén (`SHOULDER_M` desde el borde) y a partir de ahí se va pasando de un tramo a otro, según lo lejos que quede el
 * arcén de cada uno.
 */
const SHOULDER_M = 4;
/** [RV2] Lo que tarda la terraza en empezar y en acabar (fracción de vuelta). */
const TERRACE_FADE = 0.025;
/** [RV2] Desde cuántos metros un desnivel entre dos puntos próximos es un corte vertical y no una cuesta. */
const DROP_M = 0.8;
/** [RV2] Bajo el puente de Suzuka manda el tramo de abajo; a sus lados, un terraplén de estos metros hasta las rampas del de arriba. */
const EMBANKMENT_M = 16;
/**
 * [RV2] Boxes: el carril y su zona de trabajo son una explanada a la altura de su recta (antes seguían al tramo más cercano, aunque
 * fuera otro: en Mónaco bajaban a la altura de la Piscina y en Interlagos había un hoyo de 5 m). Metros llanos a cada lado de lo
 * pintado, metros en los que se junta con el suelo de alrededor y metros de carril en los que se suaviza la altura.
 */
const APRON_M = 1.5, APRON_BLEND_M = 14, APRON_EVEN_M = 20;
/** Del lado de los cajones, la explanada llega llana hasta los garajes (su fachada, en m desde el eje del carril) y sigue un poco por debajo. */
const GARAGE_M = 7.4, UNDER_GARAGE_M = 3.5;

const cache = new Map<string, Relief | null>();

export function reliefFor(circuitId: string): Relief | null {
  if (cache.has(circuitId)) return cache.get(circuitId)!;
  const data = DATA[circuitId];
  const relief = data ? build(circuitId, data, buildTrackFromSvg(OFFICIAL_CIRCUITS[circuitId])) : null;
  cache.set(circuitId, relief);
  return relief;
}

function build(circuitId: string, data: ElevationData, track: TrackDefinition): Relief {
  const pts = track.points, n = pts.length, half = (track.trackWidthMeters || 12) / 2, z = data.track;
  const reach = half + FADE_M + 10, step = (track.lapLengthMeters || n * 2) / n, sameSection = Math.round(70 / step);
  const overpass = overpassFor(circuitId), lap = track.lapLengthMeters || n * 2;
  const terrace = TERRACE[circuitId];
  /** Cuánta terraza hay en un punto de la vuelta: 0 en los tramos sin ella y 1 a partir de `TERRACE_FADE` de ellos. */
  const terraced = (i: number) => { const t = i / n; return smooth(Math.min(...terrace!.skip.map(([a, b]) => (t >= a && t <= b ? 0 : Math.min((t - b + 1) % 1, (a - t + 1) % 1)))) / TERRACE_FADE); };
  /** Lado del punto respecto a la pista en el punto i (+1 derecha, −1 izquierda; en el mundo del juego la y va hacia abajo). */
  const sideOf = (i: number, x: number, y: number) => { const a = pts[(i - 2 + n) % n], b = pts[(i + 2) % n]; return (b.x - a.x) * (y - pts[i].y) - (b.y - a.y) * (x - pts[i].x) >= 0 ? 1 : -1; };
  // Rejilla de búsqueda de 50 m con uno de cada dos puntos (a ~4 m: el error de distancia es de centímetros).
  const buckets = new Map<number, number[]>();
  const key = (cx: number, cy: number) => cx * 100003 + cy;
  pts.forEach((p, i) => { if (i % 2) return; const k = key(Math.floor(p.x / CELL), Math.floor(p.y / CELL)); (buckets.get(k) ?? buckets.set(k, []).get(k)!).push(i); });
  const g = { ...data.grid, z: data.grid.z.slice() };
  // La rejilla, dentro de la envolvente de pendiente de toda la pista: lejos tampoco hay paredes.
  for (let r = 0; r < g.rows; r++) for (let c = 0; c < g.cols; c++) {
    const x = g.x0 + c * g.cell, y = g.y0 + r * g.cell;
    let lo = -Infinity, hi = Infinity;
    for (let i = 0; i < n; i += 3) { const e = Math.max(0, Math.hypot(pts[i].x - x, pts[i].y - y) - half); lo = Math.max(lo, z[i] - MAX_SLOPE * e); hi = Math.min(hi, z[i] + MAX_SLOPE * e); }
    const k = r * g.cols + c;
    g.z[k] = lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, g.z[k]));
  }
  const terrain = (x: number, y: number) => {
    const fx = Math.min(g.cols - 1.001, Math.max(0, (x - g.x0) / g.cell)), fy = Math.min(g.rows - 1.001, Math.max(0, (y - g.y0) / g.cell));
    const c = Math.floor(fx), r = Math.floor(fy), u = fx - c, v = fy - r, at = (rr: number, cc: number) => g.z[rr * g.cols + cc];
    return (at(r, c) * (1 - u) + at(r, c + 1) * u) * (1 - v) + (at(r + 1, c) * (1 - u) + at(r + 1, c + 1) * u) * v;
  };
  const trackHeight = (t: number) => {
    const f = ((t % 1) + 1) % 1 * n, i = Math.floor(f) % n, j = (i + 1) % n, u = f - Math.floor(f);
    return z[i] * (1 - u) + z[j] * u;
  };
  /** Punto más cercano de cada tramo que pasa cerca: tramos distintos son los que están a más de 70 m por la vuelta
   * (en un cruce, el de abajo y el de arriba; en una horquilla, sus dos rectas). */
  // [RV2] Al cargar se pregunta cientos de miles de veces: los candidatos van en dos listas fijas, sin crear objetos ni ordenar.
  const nearI = new Int32Array(n), nearD = new Float64Array(n);
  const nearby = (x: number, y: number, radius: number) => {
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL), span = Math.ceil(radius / CELL), r2 = radius * radius, reps: { i: number; d: number }[] = [];
    let m = 0;
    for (let a = cx - span; a <= cx + span; a++) for (let b = cy - span; b <= cy + span; b++) {
      const list = buckets.get(key(a, b));
      if (list) for (let k = 0; k < list.length; k++) { const i = list[k], dx = pts[i].x - x, dy = pts[i].y - y, d2 = dx * dx + dy * dy; if (d2 <= r2) { nearI[m] = i; nearD[m++] = d2; } }
    }
    while (m) {
      let at = 0;
      for (let k = 1; k < m; k++) if (nearD[k] < nearD[at]) at = k;
      const i = nearI[at];
      reps.push({ i, d: Math.sqrt(nearD[at]) });
      let kept = 0;
      for (let k = 0; k < m; k++) { const gap = Math.abs(nearI[k] - i); if (Math.min(gap, n - gap) > sameSection) { nearI[kept] = nearI[k]; nearD[kept++] = nearD[k]; } }
      m = kept;
    }
    return reps;
  };
  /** Altura exacta de la pista bajo un punto: proyección sobre el segmento más cercano (con todos los puntos, no uno de
   * cada dos), para que el asfalto quede liso y a la altura del coche. */
  const exactHeight = (x: number, y: number, near: number) => {
    let best = Infinity, bz = z[near];
    for (let k = near - 3; k <= near + 2; k++) {
      const i = ((k % n) + n) % n, j = (i + 1) % n, a = pts[i], b = pts[j], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1;
      const u = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / l2)), d = Math.hypot(a.x + dx * u - x, a.y + dy * u - y);
      if (d < best) { best = d; bz = z[i] * (1 - u) + z[j] * u; }
    }
    return bz;
  };
  /**
   * [RV2] La altura que le toca a un punto por la pista que tiene alrededor: cada sitio pesa según lo lejos que quede su arcén. Antes
   * mandaba el más cercano, y donde el más cercano cambia (por dentro de una curva, entre dos tramos) el suelo daba un salto.
   * `span`: solo los puntos a menos de tantos por la vuelta.
   */
  const roadLevel = (x: number, y: number, best: { i: number; d: number }, span = n) => {
    const own = exactHeight(x, y, best.i), near = smooth((best.d - half - SHOULDER_M) / 4);
    if (!near) return own;
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL); let sw = 0, sz = 0;
    for (let a = cx - 3; a <= cx + 3; a++) for (let b = cy - 3; b <= cy + 3; b++) {
      const list = buckets.get(key(a, b));
      if (list) for (let k = 0; k < list.length; k++) {
        const i = list[k], d = Math.hypot(pts[i].x - x, pts[i].y - y), inner = Math.min(1, (NEAR_M - 10 - d) / 30), gap = Math.abs(i - best.i);
        if (inner > 0 && Math.min(gap, n - gap) <= span) { const e = Math.max(0.5, d - half - SHOULDER_M), w = inner / (e * e * Math.sqrt(e)); sw += w; sz += w * z[i]; }
      }
    }
    return sw ? own * (1 - near) + sz / sw * near : own;
  };
  const apron = pitApron(track, trackHeight);
  const fade = (d: number) => { if (d <= NEAR_M) return 1; if (d >= FADE_M) return 0; const w = (FADE_M - d) / (FADE_M - NEAR_M); return w * w * (3 - 2 * w); };
  const smooth = (w: number) => { const u = Math.min(1, Math.max(0, w)); return u * u * (3 - 2 * u); };
  const openHeight = (x: number, y: number, reps: { i: number; d: number }[]) => {
    if (!reps.length) return terrain(x, y);
    // Bajo un puente de verdad (Suzuka) manda el tramo de abajo (el de arriba va por el tablero) y, a sus lados, un terraplén.
    const under = overpass && reps.length > 1 ? reps.find(r => crossingM(r.i) < DECK_HALF_M + RAMP_M) : undefined;
    const bridge = under ? (1 - smooth((under.d - half - SHOULDER_M) / EMBANKMENT_M)) * (1 - smooth((crossingM(under.i) - DECK_HALF_M - RAMP_M) / 15 + 1)) : 0;
    const land = bridge < 1 ? landHeight(x, y, reps) : 0;
    return bridge > 0 ? exactHeight(x, y, under!.i) * bridge + land * (1 - bridge) : land;
  };
  const crossingM = (i: number) => Math.abs(((i / n - overpass!.lowerT + 1.5) % 1) - 0.5) * lap;
  /** 1 con poco desnivel, que se salva con una cuesta; 0 con mucho, que pide un muro. */
  const gentle = (dz: number) => 1 - smooth((Math.abs(dz) - 1.5) / 1.5);
  const landHeight = (x: number, y: number, reps: { i: number; d: number }[]) => {
    const far = terrain(x, y);
    // Sobre la pista y su arcén manda el tramo más cercano: el coche que va por él está a esa altura. [CR4] Antes mandaba siempre
    // el más bajo y en la horquilla de Mónaco el asfalto quedaba hasta 13 m bajo los coches.
    const best = reps[0];
    if (best.d <= half + SHOULDER_M) return exactHeight(x, y, best.i);
    if (!terrace) return terraceHeight(x, y, reps, far);
    // [RV2] La terraza empieza y acaba poco a poco, y entre dos tramos pegados, a la vez para los dos.
    const edge = half + terrace.flatM, next = reps.find(r => r !== best && r.d < edge + 12), close = next ? smooth((edge + 12 - next.d) / 8) : 0;
    const k = terraced(best.i) * (next ? 1 - (1 - terraced(next.i)) * close : 1), slope = k < 1 ? terraceHeight(x, y, reps, far) : 0;
    if (!k) return slope;
    // Es llana hasta `flatM` y ahí cambia de altura de golpe: es su muro (uno solo entre dos tramos pegados). Con poco desnivel no hay
    // muro, sino una cuesta desde el arcén (la Piscina), tanto hacia el terreno como hacia el tramo de al lado.
    const own = exactHeight(x, y, best.i), plateau = terraceHeight(x, y, reps, far, 'top'), soft = gentle(plateau - own), rise = smooth((best.d - half - SHOULDER_M) / (terrace.flatM + terrace.rampM - SHOULDER_M));
    const wall = soft === 1 || best.d <= edge ? own : own + (terraceHeight(x, y, reps, far, 'wall') - own) * (next ? smooth((best.d + next.d - 2 * edge) / (2 * terrace.rampM)) : 1);
    let step = wall * (1 - soft) + (own * (1 - rise) + plateau * rise) * soft;
    if (next) {
      const [a, b] = [best, next].map(r => Math.max(0.2, r.d - half - SHOULDER_M) ** -2), both = (own * a + exactHeight(x, y, next.i) * b) / (a + b), g = gentle(z[next.i] - z[best.i]) * close;
      step = step * (1 - g) + both * g;
    }
    return slope * (1 - k) + step * k;
  };
  /** Más allá del arcén: de la pista al terreno, y de un tramo a otro; en cuesta o en terraza (con su muro, o solo lo alto). */
  const terraceHeight = (x: number, y: number, reps: { i: number; d: number }[], far: number, stepped?: 'wall' | 'top') => {
    const best = reps[0];
    // Un tramo: de la pista al terreno, sin pasar del 35 % desde su borde.
    const z0 = roadLevel(x, y, best, stepped ? sameSection : n);
    const s = smooth((best.d - half - FLAT_M) / BLEND_M);
    const allow = MAX_SLOPE * Math.max(0, best.d - half);
    let single = Math.min(z0 + allow, Math.max(z0 - allow, z0 * (1 - s) + far * s));
    // Terraza (Mónaco): techo de altura según la distancia (llano, rampa corta y meseta) y, en el lado del puerto, nunca
    // por encima de la pista. Se aplica también a la media con otros tramos, que si no vuelve a hacer cuesta.
    let ceiling = Infinity;
    if (stepped) {
      const t = best.i / n, side = sideOf(best.i, x, y);
      const ramp = stepped === 'top' ? 1 : Math.min(1, Math.max(0, (best.d - half - terrace!.flatM) / terrace!.rampM));
      const flat = Math.max(0, ...terrace!.flatSide.filter(f => t >= f.from && t <= f.to && f.side === side).map(f => (f.fade ? smooth(Math.min(t - f.from, f.to - t) / f.fade) : 1)));
      if (flat < 1 && far > z0) single = Math.max(single, z0 + ramp * (1 - flat) * Math.min(far - z0, MAX_SLOPE * Math.max(30, best.d - half)));
      ceiling = z0 + ramp * (1 - flat) * MAX_SLOPE * Math.max(30, best.d - half);
    }
    // Varios tramos cerca: media por distancia de sus alturas (siempre entre la más baja y la más alta).
    let m = 0, sw = 0, sz = 0;
    // En la media solo cuentan, además del más cercano, los tramos a menos de 150 m (entrando poco a poco); los que
    // están a 150-210 m solo deciden cuánto pesa la media frente al terreno de un solo tramo.
    for (const r of reps) {
      if (r !== best) m = Math.max(m, fade(r.d));
      const inner = r === best ? 1 : Math.min(1, Math.max(0, (NEAR_M - 10 - r.d) / 30));
      if (!inner) continue;
      const a = inner / Math.max(0.5, r.d) ** 2;
      sw += a; sz += a * (r === best ? z0 : z[r.i]);
    }
    return Math.min(ceiling, m > 0 && sw > 0 ? single * (1 - m) + (stepped ? sz / sw : z0) * m : single);
  };
  /** Punto más cercano de la pista si está a tiro (a menos de una celda), sin buscar los demás tramos. */
  const nearest = (x: number, y: number) => {
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL); let best = CELL * CELL, at = -1;
    for (let a = cx - 1; a <= cx + 1; a++) for (let b = cy - 1; b <= cy + 1; b++) { const list = buckets.get(key(a, b)); if (list) for (let k = 0; k < list.length; k++) { const i = list[k], dx = pts[i].x - x, dy = pts[i].y - y, d2 = dx * dx + dy * dy; if (d2 < best) { best = d2; at = i; } } }
    return at < 0 ? null : { i: at, d: Math.sqrt(best) };
  };
  const bridgeAt = overpass ? pts[Math.round(overpass.lowerT * n) % n] : null;
  const groundHeight = (x: number, y: number) => {
    // En la pista y pegado a ella, que es casi todo lo que se pregunta, basta con el tramo más cercano (menos en el puente).
    const own = bridgeAt && Math.hypot(bridgeAt.x - x, bridgeAt.y - y) < 2 * (DECK_HALF_M + RAMP_M) ? null : nearest(x, y);
    if (own && own.d <= half + SHOULDER_M - 2.5) return exactHeight(x, y, own.i);
    const reps = nearby(x, y, reach), open = openHeight(x, y, reps), pad = reps.length ? apron(x, y) : null;
    if (!pad) return open;
    // La pista y su arcén mandan sobre la explanada de boxes, que se junta con ellos y con lo de alrededor sin escalón.
    const e = reps[0].d - half - SHOULDER_M + 2.5;
    if (e <= 0) return open;
    const w = smooth(e / 3) * smooth(1 - pad.away / APRON_BLEND_M) * (e * e) / (e * e + pad.away * pad.away), g = gentle(pad.z - open);
    // Si queda mucho más alta que la pista de al lado (la Rascasse), entre las dos hay un muro.
    const mix = w * g + (w > 0.5 ? 1 - g : 0);
    return open * (1 - mix) + pad.z * mix;
  };
  return {
    circuitId, trackHeight, groundHeight, controlPoints: data.controlPoints,
    drop: (a, b) => {
      // Se parte por la mitad buscando dónde está el salto: si al final cabe en unos centímetros, es un corte.
      let u = 0, v = 1, za = groundHeight(a.x, a.y), zb = groundHeight(b.x, b.y); const whole = Math.abs(za - zb), own = nearest(a.x, a.y);
      if (whole < DROP_M || !own || own.d > half + 30) return null;
      for (let k = 0; k < 8; k++) { const w = (u + v) / 2, zw = groundHeight(a.x + (b.x - a.x) * w, a.y + (b.y - a.y) * w); if (Math.abs(zw - za) > Math.abs(zb - zw)) { v = w; zb = zw; } else { u = w; za = zw; } }
      return Math.abs(za - zb) > DROP_M ? { u: (u + v) / 2, za, zb } : null;
    },
    // [CR4, autorizado por el usuario el 04/11/2026] Con terraza (Mónaco) el agua queda 0,6 m por debajo del muelle (los
    // puntos de la orilla a menos de 20 m del borde de la pista), no a la altura del punto más bajo mar adentro: si no, el
    // suelo llano del muelle la tapaba. Sigue horizontal.
    waterLevel: poly => {
      const quay = terrace ? poly.filter(p => nearby(p.x, p.y, half + 20).length) : [];
      return quay.length ? Math.min(...quay.map(p => groundHeight(p.x, p.y))) - 0.6 : Math.min(...poly.map(p => groundHeight(p.x, p.y)));
    },
  };
}

/** [RV2] La explanada de boxes: su altura junto a un punto y a cuántos metros queda (0, dentro); `null`, lejos. */
function pitApron(track: TrackDefinition, trackHeight: (t: number) => number): (x: number, y: number) => { z: number; away: number } | null {
  const pit = getPitLaneGeometry(track), lane = pit.fastLane, pts = track.points, n = pts.length;
  if (lane.length < 2 || !pit.serviceArea.length) return () => null;
  // La altura de su recta en el punto más cercano a cada metro de carril, suavizada.
  const s = [0], from = Math.floor(track.pitEntryT * n), span = Math.ceil((((track.pitExitT - track.pitEntryT) % 1) + 1) % 1 * n);
  for (let i = 1; i < lane.length; i++) s.push(s[i - 1] + Math.hypot(lane[i].x - lane[i - 1].x, lane[i].y - lane[i - 1].y));
  const total = s[lane.length - 1], own = lane.map(p => {
    let best = Infinity, at = 0;
    for (let k = -10; k <= span + 10; k++) { const j = ((from + k) % n + n) % n, d = Math.hypot(pts[j].x - p.x, pts[j].y - p.y); if (d < best) { best = d; at = j; } }
    return trackHeight(at / n);
  });
  const height = (q: number) => { let i = 1; while (i < lane.length - 1 && s[i] < q) i++; const u = Math.min(1, Math.max(0, (q - s[i - 1]) / (s[i] - s[i - 1] || 1))); return own[i - 1] * (1 - u) + own[i] * u; };
  // Media de lo que hay a cada lado, menos cuanto más cerca de las puntas: en ellas, la altura exacta de la pista.
  const even = Array.from({ length: Math.ceil(total) + 1 }, (_, m) => { const q = Math.min(total, m), r = Math.min(APRON_EVEN_M, q, total - q); let sum = 0; for (let d = -10; d <= 10; d++) sum += height(q + r * d / 10); return sum / 21; });
  // De qué lado quedan los cajones, y hasta dónde llega lo pintado por ese lado.
  const zones = pitLaneZones(track), mid = pit.boxes[0], half = pit.fastLaneWidth / 2;
  let side = 1;
  if (mid) { let best = Infinity; for (let i = 1; i < lane.length; i++) { const a = lane[i - 1], b = lane[i], d = Math.hypot((a.x + b.x) / 2 - mid.center.x, (a.y + b.y) / 2 - mid.center.y); if (d < best) { best = d; side = Math.sign((b.x - a.x) * (mid.center.y - a.y) - (b.y - a.y) * (mid.center.x - a.x)) || 1; } } }
  const work = (q: number) => { const u = (q / total - zones.serviceFrom) / (zones.serviceTo - zones.serviceFrom); return u <= 0 || u >= 1 ? 0 : 7 * Math.min(1, u / 0.12, (1 - u) / 0.12); };
  const cells = new Map<number, number[]>(), key = (a: number, b: number) => a * 100003 + b, SIZE = 40;
  for (let i = 1; i < lane.length; i++) for (const p of [lane[i - 1], lane[i]]) { const k = key(Math.floor(p.x / SIZE), Math.floor(p.y / SIZE)), list = cells.get(k); if (!list) cells.set(k, [i]); else if (list[list.length - 1] !== i) list.push(i); }
  return (x, y) => {
    let best = Infinity, q = 0, v = 0; const cx = Math.floor(x / SIZE), cy = Math.floor(y / SIZE);
    for (let a = cx - 1; a <= cx + 1; a++) for (let b = cy - 1; b <= cy + 1; b++) for (const i of cells.get(key(a, b)) ?? []) {
      const p = lane[i - 1], r = lane[i], dx = r.x - p.x, dy = r.y - p.y, l2 = dx * dx + dy * dy || 1, u = Math.max(0, Math.min(1, ((x - p.x) * dx + (y - p.y) * dy) / l2)), d = Math.hypot(p.x + dx * u - x, p.y + dy * u - y);
      if (d < best) { best = d; q = s[i - 1] + (s[i] - s[i - 1]) * u; v = dx * (y - p.y) - dy * (x - p.x); }
    }
    const away = Math.max(0, best - half - APRON_M - (v * side > 0 ? Math.max(work(q), GARAGE_M - half - APRON_M) + UNDER_GARAGE_M : 0));
    if (away >= APRON_BLEND_M) return null;
    const k = Math.min(even.length - 1, Math.floor(q)), j = Math.min(even.length - 1, k + 1), u = q - k;
    return { z: even[k] * (1 - u) + even[j] * u, away };
  };
}

/** Altura de un coche: la de la pista (o el suelo, en el pit lane), el túnel del pit lane (Yas Marina, CR2) y, en Suzuka, el puente si va por arriba. */
export function carHeightAt(circuitId: string, track: TrackDefinition, car: { trackT: number; isInPitLane?: boolean; worldX?: number; worldY?: number }): number {
  const r = reliefFor(circuitId);
  const base = !r ? 0 : car.isInPitLane && car.worldX !== undefined && car.worldY !== undefined ? r.groundHeight(car.worldX, car.worldY) : r.trackHeight(car.trackT);
  const tunnel = car.isInPitLane && car.worldX !== undefined && car.worldY !== undefined ? pitTunnelFor(circuitId) : null;
  if (tunnel) return base + tunnel.laneHeightAt(car.worldX!, car.worldY!);
  const o = overpassFor(circuitId);
  if (!o || car.isInPitLane) return base;
  const lap = track.lapLengthMeters || track.points.length * 2;
  const near = Math.abs(((car.trackT - o.upperT + 1.5) % 1) - 0.5) * lap;
  if (near > DECK_HALF_M + RAMP_M) return base;
  return base + (bridgeSide({ ...o, halfWindowT: (DECK_HALF_M + RAMP_M) / lap }, car.trackT) === 'over' ? bridgeRoadHeight(o, car.trackT, lap) : 0);
}

/** [CR4] Altura a la que se apoya un objeto del escenario: los barcos, en el agua (a su nivel, nunca sobre el terreno ni
 * la pista); lo demás, en el suelo. */
export function itemBaseHeight(circuitId: string, item: { kind: string; x: number; y: number }, water: { x: number; y: number }[][]): number {
  const r = reliefFor(circuitId);
  if (!r) return 0;
  if (item.kind === 'yacht') {
    const inPoly = (poly: { x: number; y: number }[]) => { let c = false; for (let a = 0, b = poly.length - 1; a < poly.length; b = a++) if ((poly[a].y > item.y) !== (poly[b].y > item.y) && item.x < (poly[b].x - poly[a].x) * (item.y - poly[a].y) / (poly[b].y - poly[a].y) + poly[a].x) c = !c; return c; };
    const poly = water.find(inPoly) ?? water[0];
    if (poly) return r.waterLevel(poly);
  }
  return r.groundHeight(item.x, item.y);
}

/** Altura más baja a la que puede ir la cámara: 1 m sobre el suelo. */
export function cameraFloor(circuitId: string, x: number, y: number): number {
  const r = reliefFor(circuitId);
  return (r ? r.groundHeight(x, y) : 0) + 1;
}

/** [CR4] Techo para la cámara dentro del túnel de la pista (Mónaco): medio metro bajo la losa; fuera, sin techo. */
export function cameraCeiling(circuitId: string, x: number, y: number): number {
  const tunnel = roadTunnelFor(circuitId);
  if (!tunnel || !tunnel.inside(x, y)) return Infinity;
  const r = reliefFor(circuitId), track = buildTrackFromSvg(OFFICIAL_CIRCUITS[circuitId]), pts = track.points;
  let bi = tunnel.first, best = Infinity;
  for (let i = tunnel.first; i <= tunnel.last; i++) { const d = Math.hypot(pts[i].x - x, pts[i].y - y); if (d < best) { best = d; bi = i; } }
  return (r ? r.trackHeight(bi / pts.length) : 0) + tunnel.clearanceM - 0.6;
}

/** Malla del terreno con relieve: lado de celda (m) para quedar dentro de 150.000 triángulos. */
export const TERRAIN_PAD_M = 600;
export function terrainCell(track: TrackDefinition): number {
  const b = track.bounds, area = (b.maxX - b.minX + 2 * TERRAIN_PAD_M) * (b.maxY - b.minY + 2 * TERRAIN_PAD_M);
  return Math.max(8, Math.ceil(Math.sqrt(area / 70000)));
}
export function terrainSize(track: TrackDefinition): { x0: number; y0: number; cell: number; cols: number; rows: number } {
  const b = track.bounds, cell = terrainCell(track);
  const x0 = b.minX - TERRAIN_PAD_M, y0 = b.minY - TERRAIN_PAD_M;
  return { x0, y0, cell, cols: Math.ceil((b.maxX - b.minX + 2 * TERRAIN_PAD_M) / cell) + 1, rows: Math.ceil((b.maxY - b.minY + 2 * TERRAIN_PAD_M) / cell) + 1 };
}
/** Lo que puede llegar a tener la malla del terreno (terrainMesh.ts parte celdas junto a lo pintado hasta aquí). */
export const MAX_GROUND_TRIANGLES = 150000;
/** Triángulos del suelo con relieve, como mucho (0 en los circuitos planos). */
export function groundTriangles(circuitId: string): number {
  return reliefFor(circuitId) ? MAX_GROUND_TRIANGLES : 0;
}
