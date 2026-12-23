/**
 * [AV6] El espectáculo de fuegos de las carreras nocturnas, como datos (maqueta docs/design/av6-fuegos/index.html, aprobada
 * el 22/12/2026): desde dónde se lanza en cada circuito, qué, cuándo y de qué color, lo que alumbra y dónde va la cámara de
 * su toma. Sin three.js: solo cuentas; lo pinta fireworksLayer.ts. Sacado de fotos de las carreras nocturnas: filas de
 * esferas iguales a la misma altura, cometas inclinados desde la azotea de los boxes, abanicos desde los edificios y humo
 * teñido. Nada sale del muro ni cerca de la gente.
 */
import type { TrackDefinition } from '../data/barcelonaTrack';
import { SKY_SHOT } from '../simulation/FireworksRun';
import type { CameraView } from './cameras';
import type { WallSite } from './pitWall';
import { sceneryFor } from './scenery';
import { rngFor } from './trackSpace';

interface P2 { x: number; y: number }
export interface P3 extends P2 { z: number }
export type RGB = readonly [number, number, number];
/** Esfera con estela, esfera de puntos, sauce que cae, palmera de brazos gruesos, cometas en fila y abanico. */
export type Kind = 'crisantemo' | 'peonia' | 'sauce' | 'palmera' | 'cometas' | 'abanico';
export interface Launch {
  kind: Kind;
  /** Segundo en que se enciende (desde que el ganador cruza la meta) y cuánto se ve. */
  t: number; life: number;
  at: P3; color: RGB; tip: RGB;
  /** Radio o alcance (m). */
  size: number;
  /** Las carcasas suben desde el suelo: segundos y metros de subida antes de reventar, y lo que se apartan de la vertical de su mortero (m). */
  rise?: number; climb?: number; drift?: P2;
  /** Cometas y abanicos: brazos, inclinación y apertura (rad), el plano en que se abren, la separación entre brazos (m) y lo que tarda cada uno en salir tras el anterior (s). */
  arms?: number; lean?: number; spread?: number; plane?: P2; step?: P2; delay?: number;
  seed: number;
}
/** Dónde revienta (en planta) y desde dónde sale. */
interface Spot extends P3 { from: P3 }
export interface Sites { roof: { at: P3; step: P2; n: number }; back: Spot[]; end: Spot[]; icons: P3[]; along: P2 }
export interface Show { launches: Launch[]; seconds: number }

const GOLD: RGB = [1, 0.62, 0.2], WHITE: RGB = [1, 0.96, 0.9], SILVER: RGB = [0.86, 0.92, 1], RED: RGB = [1, 0.06, 0.07], GREEN: RGB = [0.12, 1, 0.3], PINK: RGB = [1, 0.2, 0.52], MAROON: RGB = [1, 0.07, 0.3], EMBER: RGB = [1, 0.3, 0.08];
/**
 * El estilo de cada sitio, según las fotos de su carrera: sus dos colores (se alternan con los del equipo que gana), cómo
 * salen los cometas de la azotea (cruzados, en abanico o en ola), de qué son sus filas y su golpe de efecto.
 */
const STYLE: Record<string, { local: [RGB, RGB]; roof: 'cruce' | 'abanico' | 'ola'; row: Kind; accent: Kind; /** Tamaño de sus filas y si llevan siete. */ rows: [size: number, seven: boolean] }> = {
  'yas-marina': { local: [RED, GREEN], roof: 'cruce', row: 'crisantemo', accent: 'palmera', rows: [44, false] },
  'marina-bay': { local: [PINK, GOLD], roof: 'abanico', row: 'crisantemo', accent: 'sauce', rows: [46, false] },
  'las-vegas': { local: [GOLD, RED], roof: 'ola', row: 'palmera', accent: 'sauce', rows: [50, false] },
  bahrain: { local: [WHITE, RED], roof: 'cruce', row: 'peonia', accent: 'crisantemo', rows: [30, true] },
  jeddah: { local: [GREEN, WHITE], roof: 'abanico', row: 'crisantemo', accent: 'palmera', rows: [44, false] },
  lusail: { local: [MAROON, WHITE], roof: 'ola', row: 'peonia', accent: 'crisantemo', rows: [42, true] },
};

/** Un color de equipo hecho luz: el mismo tono, siempre vivo (el azul marino sale azul; el negro y los grises, plata). */
function lightOf(hex: string): RGB {
  const v = parseInt(hex.slice(1), 16), c = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map(x => (x / 255) ** 2.2), max = Math.max(...c), min = Math.min(...c);
  if (max < 0.012 || (max - min) / max < 0.22) return SILVER;
  const k = (x: number) => 0.03 + 0.97 * ((x - min * 0.7) / (max - min * 0.7));
  return [k(c[0]), k(c[1]), k(c[2])];
}

// ── Desde dónde se lanza ──
/** Una grada vista desde arriba: centro, rumbo de su largo y medidas (m). */
export interface Footprint extends P2 { heading: number; length: number; width: number }
/** Lejos de la gente: lo que hay, como poco, del punto de donde sale una carcasa al borde de la pista y a la grada más cercana (m). */
const SAFE = { track: 45, stand: 60 };
/** Cuánto sobra (m) hasta esos mínimos en un punto; negativo: no se puede lanzar desde ahí. */
function spareRoom(track: TrackDefinition, stands: readonly Footprint[]): (q: P2) => number {
  const pts = track.points.filter((_, i) => i % 4 === 0), half = track.trackWidthMeters / 2;
  return q => {
    let road = Infinity, stand = Infinity;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], dx = b.x - a.x, dy = b.y - a.y, k = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
      road = Math.min(road, (q.x - a.x - dx * k) ** 2 + (q.y - a.y - dy * k) ** 2);
    }
    for (const s of stands) {
      const c = Math.cos(s.heading), n = Math.sin(s.heading), dx = q.x - s.x, dy = q.y - s.y;
      stand = Math.min(stand, Math.hypot(Math.max(0, Math.abs(dx * c + dy * n) - s.length / 2), Math.max(0, Math.abs(-dx * n + dy * c) - s.width / 2)));
    }
    return Math.min(Math.sqrt(road) - half - SAFE.track, stand - SAFE.stand);
  };
}

/** Lo que se aparta una esfera de la vertical de su mortero (m), como mucho: a 100 m de altura, unos 30 grados. */
const LEAN_M = 58;
/** Los sitios de lanzamiento, medidos desde el muro de la meta (`w`): la azotea de los boxes, una fila detrás, otra al final de la recta y los edificios del circuito. */
export function fireworkSites(track: TrackDefinition, circuitId: string, w: WallSite, heightAt: (x: number, y: number) => number, stands: readonly Footprint[]): Sites {
  const pits = sceneryFor(track, circuitId).pitBuilding, away = { x: -w.nx, y: -w.ny };
  const p = (u: number, v: number, h = 0): P3 => { const x = w.x + w.tx * u + away.x * v, y = w.y + w.ty * u + away.y * v; return { x, y, z: heightAt(x, y) + h }; };
  const uv = (q: P2) => ({ u: (q.x - w.x) * w.tx + (q.y - w.y) * w.ty, v: (q.x - w.x) * away.x + (q.y - w.y) * away.y });
  // Azotea: el edificio de boxes entre 90 m antes y 150 m después de la meta.
  const row = (pits?.points ?? []).map(uv).filter(q => q.u > -90 && q.u < 150).sort((a, b) => a.u - b.u), first = row[0] ?? { u: -60, v: 40 }, last = row[row.length - 1] ?? { u: 90, v: 40 };
  const top = (pits?.height ?? 9) + 0.6, n = Math.max(5, Math.min(13, Math.round((last.u - first.u) / 17) + 1)), a = p(first.u + 4, first.v, top), b = p(last.u - 4, last.v, top);
  const roof = { at: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 }, step: { x: (b.x - a.x) / (n - 1), y: (b.y - a.y) / (n - 1) }, n };
  const v0 = Math.max(first.v, last.v) + (pits?.depth ?? 20) / 2;
  // Las carcasas salen lejos de la pista y de las gradas: la fila entera se corre a donde caben más y las que no, al sitio libre más cercano.
  const room = spareRoom(track, stands), STEP = 15;
  const free = (u: number, v: number, vMin: number): [number, number] | null => {
    for (let r = 0; r <= 8; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) if (Math.max(Math.abs(i), Math.abs(j)) === r && v + j * STEP >= vMin && room(p(u + i * STEP, v + j * STEP)) >= 0) return [u + i * STEP, v + j * STEP];
    return null;
  };
  /** Una fila en el cielo: cada esfera en su puesto y el mortero en el sitio libre más cercano, inclinado como mucho LEAN_M. */
  const line = (list: [number, number][], du: number[], dv: number[], vMin: number): Spot[] => {
    // Cada mortero que cabe en su puesto vale un punto; apartar la fila 150 m cuesta otro.
    let best = list, most = -Infinity;
    const shifts = du.flatMap(x => dv.map(y => [x, y, Math.hypot(x, y) / 150])).sort((x, y) => x[2] - y[2]);
    for (const [x, y, cost] of shifts) {
      if (list.length - cost <= most) break;
      const moved = list.map(([u, v]): [number, number] => [u + x, v + y]), fit = moved.filter(([u, v]) => v >= vMin && room(p(u, v)) >= 0).length - cost;
      if (fit > most) { most = fit; best = moved; }
    }
    return best.map(([u, v]) => { const f = free(u, v, vMin) ?? [u, v], d = Math.hypot(u - f[0], v - f[1]), k = d > LEAN_M ? LEAN_M / d : 1; return { ...p(f[0] + (u - f[0]) * k, f[1] + (v - f[1]) * k), from: p(f[0], f[1]) }; });
  };
  const near = (count: number, step: number) => Array.from({ length: 2 * count + 1 }, (_, i) => (i % 2 ? 1 : -1) * Math.ceil(i / 2) * step);
  // En Baréin la pista pasa justo por detrás de los boxes: la fila va más adelante, donde hay sitio.
  const [rowU, rowV] = circuitId === 'bahrain' ? [400, 250] : [25, 175];
  const back = line([-3, -2, -1, 0, 1, 2, 3].map(i => [rowU + i * 64, v0 + rowV]), near(5, 25), near(9, STEP), v0 + 80);
  const end = line([-2, -1, 0, 1, 2].map(i => [470, -20 + i * 78]), near(10, 20), near(5, 25), -Infinity);
  const ICONS: Record<string, [number, number, number][]> = {
    'yas-marina': [[110, 272, 40], [168, 268, 48], [226, 262, 40]], bahrain: [[505, 40, 2], [533, 98, 2], [561, 40, 2]],
    'marina-bay': [[-190, 150, 2], [-60, 165, 2], [20, 260, 2]], 'las-vegas': [[-170, 210, 30], [-40, 250, 34], [120, 235, 30]],
    jeddah: [[-190, 150, 2], [-60, 170, 2], [300, 150, 2]], lusail: [[-120, 150, 2], [60, 170, 2], [240, 150, 2]],
  };
  // Los abanicos de las azoteas de los edificios no se mueven; los que salen del suelo, lejos de la gente como las carcasas.
  const icons = (ICONS[circuitId] ?? []).flatMap(([u, v, h]) => { const f = h >= 20 ? [u, v] : free(u, v, -Infinity); return f ? [p(f[0], f[1], h)] : []; });
  return { roof, back, end, icons, along: { x: w.tx, y: w.ty } };
}

// ── Qué, cuándo y de qué color ──
const PULL = 9.8;
/** Física y aspecto de cada tipo: rozamiento, caída, estela (s), ancho del trazo (m), brazos y chispas por brazo, desorden, centelleo y brillo. */
export const LOOK: Record<Kind, { life: number; drag: number; fall: number; trail: number; width: number; arms: number; strands: number; jitter: number; loose: number; twinkle: number; gain: number }> = {
  crisantemo: { life: 2.1, drag: 1.7, fall: 6.5, trail: 0.85, width: 0.6, arms: 110, strands: 1, jitter: 0.05, loose: 0.07, twinkle: 0.15, gain: 1 },
  peonia: { life: 1.9, drag: 1.9, fall: 6, trail: 0.2, width: 1.0, arms: 120, strands: 1, jitter: 0.06, loose: 0.3, twinkle: 0.35, gain: 1.2 },
  sauce: { life: 4.2, drag: 1.05, fall: 7.5, trail: 2.3, width: 0.5, arms: 96, strands: 1, jitter: 0.1, loose: 0.22, twinkle: 0.6, gain: 0.85 },
  palmera: { life: 2.6, drag: 1.3, fall: 8, trail: 1.15, width: 0.7, arms: 17, strands: 7, jitter: 0.05, loose: 0.2, twinkle: 0.45, gain: 0.34 },
  cometas: { life: 1.45, drag: 0.42, fall: PULL, trail: 0.7, width: 0.4, arms: 9, strands: 7, jitter: 0.018, loose: 0.24, twinkle: 0.55, gain: 0.3 },
  abanico: { life: 1.6, drag: 0.5, fall: PULL, trail: 0.75, width: 0.4, arms: 13, strands: 6, jitter: 0.02, loose: 0.24, twinkle: 0.55, gain: 0.3 },
};
/** Segundos que se ve un lanzamiento desde que se enciende, con lo que tarda en salir su último brazo. */
const secondsOf = (l: Launch): number => l.life * 1.08 + (l.delay ?? 0) * ((l.arms ?? 1) - 1);

/** Hasta cuándo dura lo de antes de la traca, la traca y lo que tarda en caer el final (s): una carrera normal y la última de la temporada. */
const LENGTH = { normal: { body: 48, traca: 7, fall: 6.2 }, finale: { body: 64, traca: 11, fall: 7.9 } };
/** Todo tiene que haber acabado antes de esto; si no cabe, traca más corta, solo la cortina de oro o nada (s). */
const MOST = 90, TRACAS = [11, 7, 4, 0];
/** Lanzamientos a la vez como mucho: los huecos de la malla que los dibuja (menos en el móvil). */
export const slotsFor = (small: boolean): number => (small ? 24 : 30);

export interface ShowInput {
  circuitId: string; sites: Sites;
  /** Los colores del equipo que gana. */
  team: { primary: string; secondary: string };
  /** La última carrera de la temporada: más largo y con la traca mayor. */
  finale: boolean;
  /** En el móvil: menos esferas, pero mayores (la pantalla vertical tiene mucho cielo). */
  small: boolean;
  /** Cuándo empieza la toma (null: no la hay, o aún no se sabe): ahí va la salva grande. */
  shotAt: number | null;
  /** La traca no empieza antes de esto. Lo de antes no cambia, así el guion se puede rehacer en marcha sin que se note. */
  until: number;
}
/** El espectáculo entero de una carrera: siempre el mismo con los mismos datos. */
export function fireworkShow(o: ShowInput): Show {
  const { sites, circuitId, small } = o, S = STYLE[circuitId] ?? STYLE['yas-marina'], [l1, l2] = S.local, c1 = lightOf(o.team.primary), L = LENGTH[o.finale ? 'finale' : 'normal'];
  // La salva empieza una décima antes de la toma: al cortar la cámara ya hay cometas en el aire.
  const s0 = o.shotAt === null ? 7.7 : o.shotAt - 0.1, salvoEnd = s0 + SKY_SHOT.seconds + 0.4, body = Math.max(L.body, o.until, o.shotAt === null ? 0 : salvoEnd);
  let c2 = lightOf(o.team.secondary); if (Math.hypot(c1[0] - c2[0], c1[1] - c2[1], c1[2] - c2[2]) < 0.35) c2 = WHITE;
  let out: Launch[] = [], rand = rngFor(`fuegos-${circuitId}`);
  const seed = () => Math.floor(rand() * 997) + 1, big = small ? 1.3 : 1, high = small ? 1.2 : 1;
  // En vertical, las del final de la recta y, de la fila del fondo, las del lado de los boxes: las otras no caben en el cuadro.
  const seven = small ? sites.back.filter((_, i) => i % 2 === 0) : sites.back, five = small ? sites.back.slice(4) : sites.back.slice(1, 6), far = small ? sites.end.slice(2) : sites.end, pair = (k: number) => [sites.back[3 - k], sites.back[3 + k]];
  /** Una carcasa que revienta en `t` a `h0` metros sobre su sitio. */
  const shell = (t: number, s: Spot, kind: Kind, size: number, h0: number, color: RGB, tip: RGB = color) => { const h = h0 * high, at = { x: s.x + (rand() - 0.5) * 8, y: s.y + (rand() - 0.5) * 8, z: s.z + h + (rand() - 0.5) * 5 }; out.push({ kind, t, life: LOOK[kind].life, at, color, tip, size: size * big, rise: 0.75 + h / 210, climb: at.z - s.from.z, drift: { x: at.x - s.from.x, y: at.y - s.from.y }, seed: seed() }); };
  /** Una fila: a la vez (paso 0), barriendo en un sentido o abriéndose desde el centro. */
  const row = (t: number, list: Spot[], kind: Kind, size: number, h: number, color: RGB, tip: RGB = color, step = 0, sweep = false) => list.forEach((s, i) => shell(t + (sweep ? i : Math.abs(i - (list.length - 1) / 2)) * step, s, kind, size, h, color, tip));
  /** Cometas desde toda la azotea. */
  const comets = (t: number, color: RGB, lean: number, spread = 0, delay = 0, reach = 60) => out.push({ kind: 'cometas', t, life: LOOK.cometas.life, at: sites.roof.at, color, tip: GOLD, size: reach, arms: sites.roof.n, lean, spread, plane: sites.along, step: sites.roof.step, delay, seed: seed() });
  const cross = (t: number, a: RGB, b: RGB, reach = 58) => { comets(t, a, 0.5, 0, 0, reach); comets(t + 0.06, b, -0.5, 0, 0, reach); };
  /** La azotea, a la manera de cada circuito: cruzados, todos en un gran abanico o uno tras otro. */
  const roof = (t: number, a: RGB, b: RGB) => {
    if (S.roof === 'cruce') cross(t, a, b, 62); else if (S.roof === 'abanico') { comets(t, a, 0, 1.7, 0, 66); comets(t + 0.4, b, 0, 0.9, 0, 72); } else { comets(t, a, 0.25, 0, 0.055, 66); comets(t + 0.5, b, -0.25, 0, 0.055, 62); }
  };
  const fan = (t: number, at: P3, color: RGB) => out.push({ kind: 'abanico', t, life: LOOK.abanico.life, at, color, tip: color === GOLD ? EMBER : GOLD, size: 84, arms: 13, lean: 0, spread: 1.9, plane: sites.along, step: { x: 0, y: 0 }, seed: seed() });
  const icons = (t: number, color: RGB, step = 0.22) => sites.icons.forEach((s, i) => fan(t + i * step, s, color));
  const [size, long] = S.rows, own = long ? seven : five;

  // 1 · La meta: la azotea y la primera fila, del color del equipo que gana.
  roof(0.1, c1, WHITE); row(1.35, five, 'crisantemo', 40, 92, c1);
  roof(2.0, c2, c1); row(2.9, pair(2), 'crisantemo', 46, 100, c2, WHITE); shell(3.7, sites.back[3], S.accent, 58, 116, GOLD, EMBER);
  row(4.7, own, S.row, size, 94, l1, l2, 0.1); roof(5.4, WHITE, c1); row(6.3, pair(1), 'crisantemo', 48, 112, c1, c2);
  // 2 · Mientras llegan los demás: golpes sueltos y, cada pocos segundos, una fila.
  const palette: RGB[] = [c1, l1, GOLD, c2, l2, WHITE];
  for (let t = 8.6, k = 0; t < body; k++) {
    const color = palette[k % palette.length], next = palette[(k + 1) % palette.length], beat = k % 6;
    if (beat === 0) row(t, five, S.row, size, 96 + rand() * 24, color, next, 0.14, rand() < 0.5);
    else if (beat === 1) { row(t, pair(1 + Math.floor(rand() * 3)), 'peonia', 44, 100 + rand() * 26, color, next); row(t + 0.5, [sites.end[1], sites.end[3]], 'crisantemo', 48, 112, next, WHITE); }
    else if (beat === 2) shell(t, sites.back[2 + Math.floor(rand() * 3)], S.accent, 60, 122, GOLD, EMBER);
    else if (beat === 3) { roof(t, color, WHITE); shell(t + 0.9, sites.end[2], 'crisantemo', 56, 126, color, next); }
    else if (beat === 4) { icons(t, k % 2 ? GOLD : SILVER, 0.3); row(t + 0.8, pair(2), 'crisantemo', 48, 118, color, WHITE); }
    else row(t, [sites.back[2], sites.back[4]], 'sauce', 56, 132, GOLD, EMBER, 0.3, true);
    if (o.finale) row(t + 0.7, [sites.end[k % 5], sites.end[(k + 2) % 5]], 'crisantemo', 50, 116 + rand() * 24, next, color);
    t += (o.finale ? 1.8 : 2.3) + rand() * 0.7;
  }
  // 3 · La traca: cada vez más seguido y, al final, una cortina de oro que cae sobre la recta.
  const traca = TRACAS.find(x => x <= L.traca && body + x + L.fall < MOST);
  if (traca !== undefined) {
    for (let t = body + 0.4, k = 0; t < body + traca; k++) {
      const color = palette[k % 4]; if (k % 2) cross(t, color, WHITE, 60); else roof(t, color, WHITE);
      row(t + 0.45, sites.back.filter((_, i) => i % 2 === (k + 1) % 2), k % 3 ? 'crisantemo' : 'peonia', 44, 96 + (k % 3) * 16, color, WHITE);
      if (k % 2 === 0) row(t + 0.7, small ? [sites.end[2]] : [sites.end[0], sites.end[2], sites.end[4]], 'crisantemo', 50, 110, palette[(k + 1) % 4], WHITE);
      t += Math.max(0.95, 1.4 - k * 0.08);
    }
    const close = body + traca + 1.2; icons(close - 0.6, GOLD, 0.05); row(close, seven, 'sauce', 64, 134, GOLD, EMBER, 0.05); row(close + 0.25, far, 'sauce', 64, 130, GOLD, EMBER, 0.05);
    if (o.finale) { row(close + 1.9, seven, 'sauce', 70, 160, WHITE, GOLD, 0.05); cross(close + 1.9, c1, c1, 66); }
  }

  // 4 · La salva de la toma: lo más vistoso, de lado a lado. Lo que caía en esos segundos le deja el cielo. Las esferas del final suben
  // cuando ya se han apagado las primeras: así caben todas en la malla.
  const kept = out.filter(l => l.t > salvoEnd || l.t + l.life < s0 + 0.4), fall: Kind = s0 + 9 < MOST ? 'sauce' : 'crisantemo'; out = []; rand = rngFor(`salva-${circuitId}`);
  roof(s0, c1, c1); row(s0 + 0.8, seven, 'crisantemo', 44, 104, c1, WHITE); icons(s0 + 0.9, SILVER);
  roof(s0 + 1.65, WHITE, c1); row(s0 + 2.4, seven, S.row, size + 2, 122, l1, l2, 0.09); row(s0 + 2.7, far, 'crisantemo', 60, 118, c1, WHITE, 0.06);
  cross(s0 + 3.3, c1, GOLD, 64); row(s0 + 4.0, five, fall, 58, 128, GOLD, EMBER, 0.12); row(s0 + 4.35, far, 'peonia', 56, 104, c2, WHITE); cross(s0 + 4.7, c1, WHITE, 64);
  // Por orden de salida, lo que no cabe en la malla o no acabaría a tiempo se queda sin lanzar.
  const launches: Launch[] = [], from = (l: Launch) => l.t - (l.rise ?? 0), until = (l: Launch) => l.t + secondsOf(l);
  for (const l of [...kept, ...out].sort((a, b) => from(a) - from(b))) if (until(l) < MOST && launches.filter(x => until(x) > from(l)).length < slotsFor(small)) launches.push(l);
  return { launches, seconds: Math.max(...launches.map(until)) };
}

/** Los lanzamientos que se ven en el segundo `t`, subiendo o encendidos. */
export function alive(show: Show, t: number): Launch[] { return show.launches.filter(l => l.t - (l.rise ?? 0) <= t && t < l.t + secondsOf(l)); }

const smooth = (k: number) => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };
/** La luz que dan los fuegos sobre la recta en el segundo `t` (0..1 por color): cada uno sube y baja despacio, para que no parpadee, y la suma tiene tope. */
export function skyLight(show: Show, t: number): RGB {
  let r = 0, g = 0, b = 0;
  for (const l of show.launches) {
    const age = t - l.t, all = secondsOf(l); if (age <= 0 || age >= all) continue;
    const k = smooth(age / 0.35) * (1 - smooth((age / all - 0.25) / 0.75)) * (l.plane ? 0.3 : (l.size / 55) ** 2 * 0.24);
    r += l.color[0] * k; g += l.color[1] * k; b += l.color[2] * k;
  }
  const max = Math.max(1, r, g, b); return [r / max, g / max, b / max];
}

/** La cámara de la toma a los `s` segundos: una grúa al otro lado de la pista que sube mirando la recta, los boxes y el cielo. `ground`: la altura del suelo en el muro. */
export function skyShot(w: WallSite, trackWidth: number, ground: number, s: number, aspect: number): CameraView {
  const k = smooth(s / SKY_SHOT.seconds), tall = aspect < 1, edge = w.toAxis + trackWidth / 2 + 2.5, RAD = Math.PI / 180;
  // En vertical, la recta queda siempre a la izquierda del cuadro: cuanto más estrecha la pantalla, más abierto y más girado hacia ella.
  const narrow = Math.max(0, Math.min(1, (0.8 - aspect) / 0.34)), fov = tall ? 74 + 10 * narrow : 54, turn = Math.atan(Math.tan(fov / 2 * RAD) * aspect) - (3.5 + 2 * narrow) * RAD;
  const at = (u: number, v: number, h: number): P3 => ({ x: w.x + w.tx * u - w.nx * v, y: w.y + w.ty * u - w.ny * v, z: ground + h });
  return { position: at(-58 + k * 6, -edge, 3.2 + k * 4.5), target: tall ? at(120, 178 * Math.tan(turn) - edge, 52 + k * 8) : at(130, 62, 44 + k * 8), fov };
}
