/**
 * [GP2] Lo que cuenta la presentación del circuito, sacado de lo que ya tiene el juego: la ficha del circuito
 * (circuits.ts), sus curvas reales (circuitReferences.json, vía el trazado), las zonas de adelantamiento del motor
 * (OvertakingZones), la vida medida de cada compuesto (tyreCurves) y el mejor plan del estratega para un coche medio.
 */
import { OFFICIAL_CIRCUITS } from '../data/circuits';
import { cornerName } from '../data/cornerNames';
import { tyreLifeLaps } from '../data/tyreCurves';
import type { TrackDefinition } from '../data/barcelonaTrack';
import { buildTrackFromSvg } from '../utils/svgTrackParser';
import { overtakingZonesOf } from './OvertakingZones';
import { optimizeStrategy } from './StrategyOptimizer';

export type CornerSide = 'derecha' | 'izquierda';

export interface PresentationCorner {
  number: number;
  name: string | null;
  side: CornerSide;
  /** Velocidad en el vértice y de la que se viene (km/h). */
  apexKmh: number;
  fromKmh: number;
  t: number;
  kind: 'frenada' | 'lenta' | 'rapida';
  title: string;
  text: string;
}

export interface PresentationDrs {
  id: number;
  startT: number;
  endT: number;
  lengthKm: number;
  /** La zona cruza la línea de meta. */
  main: boolean;
  detectionCorner: number | null;
  title: string;
  text: string;
}

export interface PresentationOvertake { corner: number; startT: number; brakeT: number; endT: number; title: string; text: string }

export interface PresentationTyres {
  pressure: string;
  abrasion: string;
  grip: string;
  life: Record<'soft' | 'medium' | 'hard', number>;
  loaded: { axle: 'delantero' | 'trasero'; side: 'izquierdo' | 'derecho'; corners: number[] };
  stops: number;
  text: string;
}

export interface CircuitPresentationData {
  circuitId: string;
  km: number;
  laps: number;
  turns: number;
  /** Curvas a derechas y a izquierdas; null si la lista de curvas del juego no tiene todas las oficiales. */
  right: number | null;
  left: number | null;
  drsZones: number;
  pitLossSec: number;
  sides: { number: number; side: CornerSide }[];
  corners: PresentationCorner[];
  drs: PresentationDrs[];
  overtaking: PresentationOvertake | null;
  tyres: PresentationTyres;
}

/** Metros a cada lado del vértice con los que se mide hacia dónde gira la curva. */
const SIDE_REACH_M = 40;
/** Coche medio para la velocidad de llegada a cada curva: potencia por kilo (W/kg), tracción (m/s²), resistencia al aire
 *  (1/m; con ella la punta queda en unos 340 km/h) y frenada (m/s², más fuerte a más velocidad por la carga). */
const POWER_W_KG = 940, TRACTION_MS2 = 10, DRAG_PER_M = 0.0011;
const brakeMs2 = (v: number) => 20 + 0.004 * v * v;
/** Paso con el que se recorre cada tramo entre curvas (m). */
const STEP_M = 5;
/** Desde esta velocidad de paso, la curva se toma a fondo (km/h). */
const FLAT_OUT_KMH = 300;
/** Velocidad media (ponderada) de las curvas a partir de la cual sufre más el eje delantero (km/h). */
const FRONT_LIMITED_KMH = 170;

const cyclicGap = (a: number, b: number) => { const d = Math.abs(a - b) % 1; return Math.min(d, 1 - d); };
const kmText = (km: number) => km.toFixed(1).replace('.', ',');
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const STOPS_TEXT = ['ninguna parada', 'una parada', 'dos paradas', 'tres paradas'];

/** Lado de la curva en el punto t: el giro entre los tramos de antes y de después (el eje y del trazado va hacia abajo). */
function sideAt(track: TrackDefinition, t: number): CornerSide {
  const n = track.points.length, reach = Math.max(1, Math.round(SIDE_REACH_M / (track.lapLengthMeters / n)));
  const i = Math.round(t * n), a = track.points[((i - reach) % n + n) % n], b = track.points[((i % n) + n) % n], d = track.points[(i + reach) % n];
  return (b.x - a.x) * (d.y - b.y) - (b.y - a.y) * (d.x - b.x) > 0 ? 'derecha' : 'izquierda';
}

/**
 * Velocidad de llegada a cada curva (km/h, de 10 en 10): un coche medio acelera desde el vértice de la curva anterior y
 * frena para pasar por esta a su velocidad; la más alta del tramo es la del punto de frenada.
 */
function approachSpeeds(track: TrackDefinition): number[] {
  const n = Math.max(1, Math.round(track.lapLengthMeters / STEP_M)), ds = track.lapLengthMeters / n;
  const at = (t: number) => ((Math.round(t * n) % n) + n) % n, cap = new Array<number>(n).fill(Infinity);
  for (const k of track.corners) cap[at(k.t)] = Math.min(cap[at(k.t)], k.apexSpeedKmh / 3.6);
  // Dos vueltas hacia delante (acelerando) y dos hacia atrás (frenando), para que el comienzo de la vuelta no cuente.
  const fwd = new Array<number>(n).fill(0), bwd = new Array<number>(n).fill(0);
  for (let s = 1; s < 2 * n; s++) {
    const i = s % n, v = fwd[(i - 1 + n) % n];
    fwd[i] = Math.min(cap[i], Math.sqrt(Math.max(0, v * v + 2 * ds * (Math.min(TRACTION_MS2, POWER_W_KG / Math.max(v, 1)) - DRAG_PER_M * v * v))));
  }
  for (let s = 2 * n - 2; s >= 0; s--) { const i = s % n, v = bwd[(i + 1) % n] || cap[(i + 1) % n]; bwd[i] = Math.min(cap[i], Math.sqrt(v * v + 2 * ds * brakeMs2(v))); }
  const speed = (i: number) => Math.min(fwd[i], bwd[i]);
  // Algunas listas repiten número o sitio (dos vértices de una misma curva): cada vértice cuenta desde el anterior.
  const order = track.corners.map((k, i) => i).sort((a, b) => track.corners[a].t - track.corners[b].t), out = new Array<number>(track.corners.length).fill(0);
  order.forEach((ci, j) => {
    const from = at(track.corners[order[(j - 1 + order.length) % order.length]].t), to = at(track.corners[ci].t);
    let peak = speed(to);
    if (from !== to) for (let i = (from + 1) % n; i !== to; i = (i + 1) % n) peak = Math.max(peak, speed(i));
    out[ci] = Math.round((peak * 3.6) / 10) * 10;
  });
  return out;
}

const nearestCorner = (track: TrackDefinition, t: number) => track.corners.reduce((a, b) => (cyclicGap(b.t, t) < cyclicGap(a.t, t) ? b : a));

export function circuitPresentation(circuitId: string, track?: TrackDefinition): CircuitPresentationData {
  const c = OFFICIAL_CIRCUITS[circuitId as keyof typeof OFFICIAL_CIRCUITS];
  const tr = track ?? buildTrackFromSvg(c);
  const sides = tr.corners.map(k => ({ number: k.number, side: sideAt(tr, k.t) }));
  const sideOf = (n: number) => sides.find(s => s.number === n)?.side ?? 'derecha';
  const complete = tr.corners.length === c.turns;
  const right = sides.filter(s => s.side === 'derecha').length;

  // Las tres curvas destacadas, sin repetir: la frenada más fuerte, la más lenta y la más rápida.
  const approach = approachSpeeds(tr);
  const all = tr.corners.map((k, i) => ({ ...k, from: approach[i] }));
  const brake = all.reduce((a, b) => (b.from - b.apexSpeedKmh > a.from - a.apexSpeedKmh ? b : a));
  const others = all.filter(k => k.number !== brake.number);
  const slow = others.reduce((a, b) => (b.apexSpeedKmh < a.apexSpeedKmh ? b : a));
  const fast = others.filter(k => k.number !== slow.number).reduce((a, b) => (b.apexSpeedKmh > a.apexSpeedKmh ? b : a));
  const corner = (k: typeof all[number], kind: PresentationCorner['kind']): PresentationCorner => {
    const name = cornerName(circuitId, k.number), side = sideOf(k.number);
    const detail = kind === 'frenada' ? `la frenada más fuerte, de ${k.from} a ${k.apexSpeedKmh} km/h` : kind === 'lenta' ? `la más lenta, a ${k.apexSpeedKmh} km/h`
      : k.apexSpeedKmh >= FLAT_OUT_KMH ? 'la más rápida, se pasa a fondo' : `la más rápida, a ${k.apexSpeedKmh} km/h`;
    return { number: k.number, name, side, apexKmh: k.apexSpeedKmh, fromKmh: k.from, t: k.t, kind, title: `Curva ${k.number}${name ? ` · ${name}` : ''}`, text: `${capital(side)} · ${detail}` };
  };

  const drs = c.drsZoneSpecs.map(z => {
    const lengthKm = Math.round((((z.endT - z.startT) % 1 + 1) % 1) * c.lapLengthMeters / 100) / 10;
    const main = z.endT < z.startT;
    const detection = (c.drsDetections ?? []).find(d => d.zoneIds.includes(z.id));
    const detectionCorner = detection ? nearestCorner(tr, detection.t).number : null;
    return {
      id: z.id, startT: z.startT, endT: z.endT, lengthKm, main, detectionCorner, title: `Zona de DRS ${z.id}`,
      text: `${main ? 'Recta principal' : 'Recta'} · ${kmText(lengthKm)} km${detectionCorner !== null ? ` · detección en la curva ${detectionCorner}` : ''}`,
    };
  });

  const zones = overtakingZonesOf(tr);
  const best = zones.length ? zones.reduce((a, b) => (b.quality > a.quality ? b : a)) : null;
  const closing = best ? nearestCorner(tr, best.endT).number : null;
  const overtaking = best && closing !== null
    ? { corner: closing, startT: best.startT, brakeT: best.brakeT, endT: best.endT, title: 'Adelantamiento', text: `La frenada de la curva ${closing} es el mejor sitio` }
    : null;

  // La rueda que más sufre: la de fuera del lado al que más se gira (las curvas rápidas pesan más); delante si las curvas
  // son rápidas, detrás (tracción) si son lentas. Las que se pasan a fondo son retoques del volante y no cuentan.
  const real = all.filter(k => k.apexSpeedKmh < FLAT_OUT_KMH);
  const weight = (kmh: number) => (kmh / 100) ** 2;
  const load = (s: CornerSide) => real.filter(k => sideOf(k.number) === s).reduce((sum, k) => sum + weight(k.apexSpeedKmh), 0);
  const turn: CornerSide = load('derecha') >= load('izquierda') ? 'derecha' : 'izquierda';
  const totalWeight = real.reduce((sum, k) => sum + weight(k.apexSpeedKmh), 0) || 1;
  const axle = real.reduce((sum, k) => sum + k.apexSpeedKmh * weight(k.apexSpeedKmh), 0) / totalWeight > FRONT_LIMITED_KMH ? 'delantero' : 'trasero';
  const sameSide = real.filter(k => sideOf(k.number) === turn).sort((a, b) => (axle === 'delantero' ? b.apexSpeedKmh - a.apexSpeedKmh : a.apexSpeedKmh - b.apexSpeedKmh));
  const loadedCorners = sameSide.slice(0, 2).map(k => k.number).sort((a, b) => a - b);
  const loaded = { axle, side: turn === 'derecha' ? 'izquierdo' : 'derecho', corners: loadedCorners } as PresentationTyres['loaded'];
  const stops = optimizeStrategy({ circuitId, totalLaps: c.totalLaps }).best?.stops ?? 1;
  const which = loadedCorners.length === 2 ? `las curvas ${loadedCorners[0]} y ${loadedCorners[1]}` : `la curva ${loadedCorners[0] ?? '1'}`;
  const why = axle === 'delantero' ? `${which} son rápidas a ${turn}s` : `${which}, lentas y a ${turn}s, castigan la tracción`;
  const tyres: PresentationTyres = {
    pressure: c.tireStressLevel, abrasion: c.asphaltAbrasion, grip: c.asphaltGripLevel,
    life: { soft: tyreLifeLaps('soft', circuitId), medium: tyreLifeLaps('medium', circuitId), hard: tyreLifeLaps('hard', circuitId) },
    loaded, stops,
    text: `Sufre más el ${axle} ${loaded.side}: ${why}. Con ${c.totalLaps} vueltas, lo normal ${stops === 1 ? 'es' : 'son'} ${STOPS_TEXT[stops] ?? `${stops} paradas`}.`,
  };

  return {
    circuitId, km: c.lapLengthMeters / 1000, laps: c.totalLaps, turns: c.turns,
    right: complete ? right : null, left: complete ? sides.length - right : null,
    drsZones: c.drsZoneSpecs.length, pitLossSec: c.pitLaneTimeLossSec, sides,
    corners: [corner(brake, 'frenada'), corner(slow, 'lenta'), corner(fast, 'rapida')], drs, overtaking, tyres,
  };
}
