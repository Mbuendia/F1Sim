/**
 * [MC] Monta el mundo de un circuito: su ciudad o su campo, su edificio de boxes, sus gradas y sus sitios. Es la misma función
 * para dibujar (`buildWorld`) y para saber qué ocupa cada cosa (`worldPlan`), así que las pruebas miden lo que se ve.
 */
import * as THREE from 'three';
import type { QualityLevel } from '../../settings/quality';
import type { TrackDefinition } from '../../data/barcelonaTrack';
import { pitLine } from './pitFloor';
import { getPitLaneGeometry } from '../../utils/pitLaneGeometry';
import { crowdSeats, stadiumSeats, standsOf } from '../ambience';
import { tvCamerasFor, tvSight } from '../cameras';
import { CIRCUIT_KIT } from '../circuitKit';
import { drawnScenery, kitFootprint, kitPlacementFor } from '../kitPlacement';
import { reliefFor } from '../relief';
import { roadTunnelFor } from '../roadTunnel';
import { itemBaseHeight } from '../relief';
import { sceneryFor, type SceneItem } from '../scenery';
import { grandes, type Garaje } from './bigParts';
import { basins, landOf, openSea, plain } from './coast';
import { BANKS, onTheBank } from './countryside';
import { districts, OWN, ownBuilding, taken } from './districts';
import { armco } from './fences';
import { ownSites } from './sites';
import { edificios } from './buildings';
import { circuitCharacter } from './character';
import { worldData, worldSigns, type Dato, type Datos } from './data';
import { singapur, torresMBS } from './marinaBay';
import { lighten } from './lighter';
import { compact, mergeStatic } from './merge';
import { abreBoxes, ajusta, ladera, mallaLadera, mesaRoca, morros } from './monaco';
import { bocasBoxes, CASINO, lugares, tribunas, type Boca } from './monacoPlaces';
import { piezas } from './pieces';
import { cajonesDe, giraBoxes } from './pitSide';
import { placesOf, type Place } from './places';
import { keptItems, keptKit, restyle, restyled, swept } from './replaced';
import { Solids, type Pt, type Solid } from './solids';
import { entorno, marAbierto, monte, ponFreno, ponMesa, REGION, roca } from './surroundings';
import { cityUnderpasses, mouthsOf, underpasses } from './underpasses';
import type { Uniforms } from './uniforms';

type P = [number, number];
export type Surface = { kind: string; source?: string };
export interface Seat { x: number; y: number; z: number; color?: string }
export interface World {
  group: THREE.Group;
  solids: Solid[];
  places: Place[];
  garages: Garaje[];
  mouths: { entry: Boca; exit: Boca };
  surfaceAt(x: number, y: number): Surface;
  /** Pinta las calles, aceras y jardines del mapa en los materiales del suelo del juego (después de los de `WorldLook`). */
  ground(material: THREE.Material): void;
  /** En cada fotograma: los árboles lejanos, más sencillos. */
  frame(camera: THREE.Vector3): void;
  /** Al hacerse de noche o de día. */
  light(night: boolean): void;
  stands: any[];
  seats: Seat[];
}

/** Lo que el mapa trae mal o a medias de los edificios con nombre de Mónaco. */
const MEJOR: Record<string, Partial<Dato>> = { 'relation/8280869': { n: 'Hôtel de Paris', l: 7, h: 27 }, 'way/94252402': { n: 'Hermitage', l: 7 }, 'relation/2093796': { n: 'Fairmont', t: 'hotel', l: 8, h: 27 }, 'way/176722821': { l: 8 }, 'way/112689159': { h: 5, l: 1 }, 'way/157719654': { n: 'Casino', h: 12, l: 2 }, 'way/161769674': { h: 5, l: 1, t: 'roof' }, 'way/94399491': { n: 'Café', l: 3, h: 12 }, 'way/778744700': { l: 1, h: 4 }, 'way/161885377': { l: 3 }, 'way/112681614': { n: 'Rascasse', l: 2, h: 8 } };
/** Los que se levantan aparte: el Yacht Club, la grada de la Piscina y Santa Devota. */
const APARTE = new Set(['relation/8269572', 'way/572939161', 'way/94399398']);
const ESCAPE: P[] = [[626, 633], [508, 652], [505, 637], [624, 618]];

const within = (p: readonly P[], x: number, y: number): boolean => {
  let ok = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) ok = !ok;
  return ok;
};
const rect = (x: number, y: number, h: number, l: number, w: number): P[] => {
  const c = Math.cos(h), s = Math.sin(h);
  return ([[-l, -w], [l, -w], [l, w], [-l, w]] as P[]).map(([p, q]) => [x + p / 2 * c - q / 2 * s, y + p / 2 * s + q / 2 * c]);
};
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** Distancia (rápida) a un puñado de puntos, por cuadros. */
function nearest(points: readonly Pt[], cell = 40) {
  const grid = new Map<string, Pt[]>();
  for (const q of points) { const k = `${Math.floor(q.x / cell)},${Math.floor(q.y / cell)}`; (grid.get(k) ?? grid.set(k, []).get(k)!).push(q); }
  return (x: number, y: number, r = cell): number => {
    let m = Infinity;
    const i = Math.floor(x / cell), j = Math.floor(y / cell), n = Math.ceil(r / cell);
    for (let p = -n; p <= n; p++) for (let q = -n; q <= n; q++) for (const o of grid.get(`${i + p},${j + q}`) ?? []) m = Math.min(m, (o.x - x) ** 2 + (o.y - y) ** 2);
    return Math.sqrt(m);
  };
}

/** Una cámara de televisión y los tramos de la vuelta que enseña (pares de metros; pueden empezar antes de la meta o acabar después). */
type TvPost = Pt & { z?: number; see?: readonly number[] };
const shows = (see: readonly number[] | undefined, m: number, lap: number): boolean => { for (let k = 0; see && k < see.length; k += 2) for (const q of [m - lap, m, m + lap]) if (q >= see[k] && q <= see[k + 1]) return true; return false; };

/** Si algo redondo (una copa de `r` metros, entre las alturas z0 y z1) se cruza entre una cámara de televisión y los coches que
 *  enseña: los puntos de la pista que tiene más cerca y un poco más, y los tramos que le da el guion de la vuelta (`see`). */
/** Circuitos en los que una copa pegada a la cámara tampoco puede llenar un lado de la imagen, aunque no tape el coche. */
const CLEAN_SHOTS = new Set(['hungaroring', 'bahrain', 'shanghai', 'silverstone', 'lusail', 'spielberg']);
/** Una copa a menos de 45 m que ocuparía más de un 15 % del ancho de lo que enseña la cámara (con el zoom que lleva a cada punto). */
function fillsShot(cameras: readonly TvPost[], axis: readonly Pt[], lap: number, height: (x: number, y: number) => number) {
  const all = cameras.map(c => ({ x: c.x, y: c.y, z: height(c.x, c.y) + (c.z ?? 9), to: axis.flatMap((p, i) => { if (i % 3 || !shows(c.see, i * lap / axis.length, lap)) return []; const D = Math.hypot(p.x - c.x, p.y - c.y) || 1, fv = Math.max(12, Math.min(45, 2 * Math.atan(18 / D) * 180 / Math.PI)) * Math.PI / 360; return [{ a: Math.atan2(p.y - c.y, p.x - c.x), up: Math.atan2(height(p.x, p.y) - height(c.x, c.y) - (c.z ?? 9), D), fv, fh: Math.atan(Math.tan(fv) * 16 / 9) }]; }) }));
  return (x: number, y: number, r: number, z1: number): boolean => all.some(c => {
    const D = Math.hypot(x - c.x, y - c.y); if (D > 45 + r) return false; if (D < r + 1) return z1 > c.z - 2;
    const a = Math.atan2(y - c.y, x - c.x), w = Math.atan(r / D), top = Math.atan2(z1 - c.z, D);
    return c.to.some(p => { const d = Math.atan2(Math.sin(a - p.a), Math.cos(a - p.a)); return top > p.up - p.fv * 0.6 && Math.min(p.fh, d + w) - Math.max(-p.fh, d - w) > 0.3 * p.fh; });
  });
}

/** `thin`: un tronco fino tampoco pasa entre dos puntos seguidos de la pista (van cada pocos metros; a mitad de camino, el hueco es la mitad). */
function sightTest(cameras: readonly TvPost[], axis: readonly Pt[], lap: number, height: (x: number, y: number) => number, thin = false) {
  const HOLD = 45, step = thin ? 2 * lap / axis.length : 0, all = cameras.map(c => ({ x: c.x, y: c.y, z: height(c.x, c.y) + (c.z ?? 9), far: 0, to: [] as { x: number; y: number; z: number }[] }));
  for (let i = 0; i < axis.length; i += 2) {
    const p = axis[i], d = all.map(c => Math.hypot(c.x - p.x, c.y - p.y)), least = Math.min(...d);
    const m = i * lap / axis.length;
    all.forEach((c, k) => { if (d[k] <= least + HOLD || shows(cameras[k].see, m, lap)) { c.to.push({ x: p.x, y: p.y, z: height(p.x, p.y) + 0.9 }); c.far = Math.max(c.far, d[k]); } });
  }
  return (x: number, y: number, r: number, z0: number, z1: number): boolean => all.some(c => {
    const dx = x - c.x, dy = y - c.y, D = dx * dx + dy * dy;
    if (D > (c.far + r) ** 2) return false;
    if (D < r * r) return c.z > z0 - 1 && c.z < z1 + 1;
    return c.to.some(p => {
      const ex = p.x - c.x, ey = p.y - c.y, L = ex * ex + ey * ey, t = (dx * ex + dy * ey) / L;
      const w = r < 1 && z1 - z0 > 2.5 ? r + step * t / 2 : r;
      if (t <= 0 || t >= 1 || (dx * ey - dy * ex) ** 2 > w * w * L) return false;
      const z = c.z + (p.z - c.z) * t;
      return z > z0 && z < z1;
    });
  });
}

/** Lo mismo para quien llega a boxes: desde 60 m antes se ve el carril y su cartel, que está en la cuña entre la pista y él. */
function mouthSight(axis: readonly Pt[], lane: readonly Pt[], lap: number, height: (x: number, y: number) => number) {
  const n = axis.length, nearestTo = (p: Pt) => axis.reduce((b, q, k) => (Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(axis[b].x - p.x, axis[b].y - p.y) ? k : b), 0), to: Pt[] = [];
  for (let i = 0, s = 0; i < lane.length && s < 95; i++) {
    if (i) s += Math.hypot(lane[i].x - lane[i - 1].x, lane[i].y - lane[i - 1].y);
    const q = axis[nearestTo(lane[i])]; to.push(lane[i], lane[i], { x: (lane[i].x + q.x) / 2, y: (lane[i].y + q.y) / 2 }, lane[i]);
  }
  const eye = axis[(nearestTo(lane[0]) - Math.round(60 * n / lap) + n) % n];
  // El cartel, a 3,6 m; los ojos, a uno.
  return sightTest([{ x: eye.x, y: eye.y, z: -1.7 }], to, lap, (x, y) => height(x, y) + 2.7);
}

/** Casas de más donde los datos no llegan: las que trepan por el monte de Mónaco y los barrios de alrededor de Marina Bay. */
function filler(id: string, axis: readonly Pt[], sea: P[] | null, water: P[][], hill: { s(x: number, y: number): number }): Dato[] {
  const out: Dato[] = [];
  const near = (x: number, y: number) => { let d = Infinity; for (let k = 0; k < axis.length; k += 8) d = Math.min(d, Math.hypot(axis[k].x - x, axis[k].y - y)); return d; };
  if (id === 'monaco') {
    const r = dice(7);
    for (let i = 0; i < 5200; i++) {
      const x = -900 + r() * 2300, y = -1100 + r() * 2900, s = hill.s(x, y), l = 11 + r() * 14, w = 10 + r() * 5, l2 = r();
      if (i > 2600 && s > 40) continue;
      if (s < -420 || s > 470 || (s > 60 && r() < 0.25 + s / 500) || (sea && within(sea, x, y))) continue;
      if (near(x, y) < (i > 2600 ? 230 : 45) || Math.hypot(x - 625, y - 235) < 115) continue;
      out.push({ o: `monte-${i}`, p: rect(x, y, Math.atan2(-0.806, 0.592) + (r() - 0.5) * 0.35, l, w), a: l * w, t: 'apartments', l: s > 300 ? 2 + Math.floor(l2 * 3) : 4 + Math.floor(l2 * 6), k: 0 });
    }
  }
  if (id === 'marina-bay') {
    const r = dice(11);
    const put = (x: number, y: number, g: number, l: number, w: number, n: number, t: string, o: string) => {
      if (water.some(a => [[0, 0], [30, 0], [-30, 0], [0, 30], [0, -30]].some(([u, v]) => within(a, x + u, y + v))) || near(x, y) < 75) return;
      out.push({ o, p: rect(x, y, g, l, w), a: l * w, t, l: n, h: n * 4, k: 0 });
    };
    for (let i = 0; i < 150; i++) put(-420 + r() * 820, 1230 + r() * 760, 0.35 + (r() - 0.5) * 0.3, 30 + r() * 16, 28 + r() * 12, 24 + Math.floor(r() * r() * 46), 'office', `cbd-${i}`);
    for (const [x, y, l, w, n] of [[1085, 1360, 88, 46, 3], [1068, 1462, 84, 48, 3], [1040, 1560, 78, 46, 3], [1185, 1640, 64, 40, 5]]) put(x, y, 1.78, l, w, n, 'retail', `mbs-${y}`);
    for (let i = 0; i < 130; i++) put(1290 + r() * 720, 1170 + r() * 800, 0.45 + Math.floor(r() * 2) * 1.57, 28 + r() * 20, 22 + r() * 12, 8 + Math.floor(r() * r() * 44), r() < 0.5 ? 'apartments' : 'office', `sur-${i}`);
    for (let i = 0; i < 620; i++) {
      const x = -640 + r() * 2500, y = -620 + r() * 1700;
      if (y > 30 && x > -190 && x < 1560) continue;
      put(x, y, 0.2 + Math.floor(r() * 2) * 1.57 + r() * 0.1, 22 + r() * 26, 16 + r() * 12, 5 + Math.floor(r() * r() * 32), r() < 0.5 ? 'apartments' : 'office', `barrio-${i}`);
    }
  }
  return out;
}

/** `cameras`: las de televisión, para dejar libre su línea (la búsqueda de cámaras lo monta sin ninguna). */
export function construct(track: TrackDefinition, id: string, level: QualityLevel, u: Uniforms, cameras?: readonly Pt[]): World {
  const work = constructSteps(track, id, level, u, cameras);
  for (;;) { const step = work.next(); if (step.done) return step.value; }
}
/** La cota más baja del terreno que se dibuja: la llanura lejana va por debajo; a cota cero tapaba las hondonadas. */
function lowest(h: (x: number, y: number) => number, axis: readonly Pt[]): number {
  const xs = axis.map(q => q.x), ys = axis.map(q => q.y); let low = 0;
  for (let x = Math.min(...xs) - 3400; x <= Math.max(...xs) + 3400; x += 160) for (let y = Math.min(...ys) - 3400; y <= Math.max(...ys) + 3400; y += 160) low = Math.min(low, h(x, y));
  return low;
}
/** Las siluetas del horizonte bajan su pie hasta la llanura, para que nada flote. */
function rooted(g: THREE.Object3D, foot: number): void {
  g.traverse(o => {
    if (!/^mundo-(horizonte|silueta|sierra)/.test(o.name)) return;
    const p = (o as THREE.Mesh).geometry.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, foot - o.position.y);
  });
}
/** Circuitos cuyo edificio de boxes acaba donde acaban los garajes (y estos metros más), aunque el carril siga por las curvas. */
const SHORT_PITS: Record<string, number> = { interlagos: 34, suzuka: 60, miami: 22, monza: 60, spa: 40, 'mexico-city': 90, hungaroring: 12, spielberg: 20, silverstone: 12, bahrain: 20, lusail: 20, shanghai: 20 };
function shortened<T extends { points: Pt[] }>(b: T, area: readonly Pt[], more: number): T {
  if (area.length < 3) return b;
  const gap = (p: Pt) => { let m = Infinity; area.forEach((a, i) => { const c = area[(i + 1) % area.length], dx = c.x - a.x, dy = c.y - a.y, t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1))); m = Math.min(m, Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y)); }); return m; };
  const near = b.points.map(gap), least = Math.min(...near), points = b.points.filter((_, i) => near[i] < Math.hypot(least + 4, more));
  // Un quiebro en la punta deja la fachada retorcida: fuera.
  const bent = (p: Pt, q: Pt, r: Pt) => { const t = Math.atan2(r.y - q.y, r.x - q.x) - Math.atan2(q.y - p.y, q.x - p.x); return Math.abs(Math.atan2(Math.sin(t), Math.cos(t))) > 0.5; };
  while (points.length > 4 && bent(points[0], points[1], points[2])) points.shift();
  while (points.length > 4 && bent(points[points.length - 1], points[points.length - 2], points[points.length - 3])) points.pop();
  return points.length > 3 ? { ...b, points } : b;
}
/** El mismo montaje, en trozos: entre uno y otro la pantalla de carga sigue viva. */
export function* constructSteps(track: TrackDefinition, id: string, level: QualityLevel, u: Uniforms, cameras: readonly TvPost[] = tvCamerasFor(track, id).map((c, i) => ({ ...c, see: tvSight(id)[i] }))): Generator<void, World> {
  const mc = id === 'monaco', ficha = circuitCharacter(id), sol = new Solids(), group = new THREE.Group();
  group.name = 'mundo';
  const axis = track.points as Pt[], n = axis.length, half = (track.trackWidthMeters || 12) / 2;
  const base = sceneryFor(track, id) as any, pit = getPitLaneGeometry(track) as any, relief = reliefFor(id);
  const turned = mc ? giraBoxes(track, pit) : null, mouth = mc ? abreBoxes(base.barriers, pit, track.points as never, half) : null;
  const own5 = !!OWN[id], d: Datos = worldData(id), open = own5 ? openSea(id, d) : [];
  const sc = own5 ? { ...base, water: [...basins(base.water), ...open] } : mouth ? { ...base, pitBuilding: turned!.edificio, barriers: [...mouth.barreras, ...mouth.lados.map(points => ({ kind: 'armco', points, width: 0.6, color: '#9aa' }))] } : base;
  // Shanghái trae la fila de boxes aparte, para el modelo de la escena: aquí lleva los garajes de todos.
  if (own5 && !sc.pitBuilding && base.pitRow) sc.pitBuilding = base.pitRow;
  if (sc.pitBuilding && !mc) sc.pitBuilding = pitLine(sc.pitBuilding);
  if (sc.pitBuilding && SHORT_PITS[id]) sc.pitBuilding = shortened(sc.pitBuilding, pit.serviceArea ?? [], SHORT_PITS[id]);
  const kit = mc ? null : kitPlacementFor(track, id, { quality: level });
  yield;
  const loop = axis.filter((_, i) => i % 6 === 0).map(q => [q.x, q.y] as P);
  const items = (drawnScenery(kit, sc) as SceneItem[]).filter(it => !swept(it) && (!mc || (!(it.model === 'grua' && within(loop, it.x, it.y)) && !(it.model === 'muro-piedra' && it.x < 290 && it.y > 690 && it.y < 860)))).map(it => (restyled(it) ? restyle(it) : it));
  const ground0 = (x: number, y: number) => (relief ? relief.groundHeight(x, y) : 0);

  // Donde no puede ir una casa: muros de boxes, barreras, el propio edificio de boxes y las piezas del kit.
  const banned: { x: number; y: number; r: number }[] = [];
  for (const w of pit.walls) for (const p of w) banned.push({ x: p.x, y: p.y, r: 5 });
  for (const b of sc.barriers) b.points.forEach((p: Pt, i: number) => { if (i % 2 === 0) banned.push({ x: p.x, y: p.y, r: 1.2 }); });
  for (const p of sc.pitBuilding?.points ?? []) banned.push({ x: p.x, y: p.y, r: (sc.pitBuilding.depth ?? 16) + 1 });
  if (kit) for (const p of kit.pieces) for (const q of kitFootprint(p)) banned.push({ x: q.x, y: q.y, r: /grada|torre/.test(p.piece) ? 2 : 0.6 });

  // Metros hasta la barrera, valla o cartel más cercano: ninguna mata los atraviesa.
  const line: Pt[] = [];
  for (const b of sc.barriers) for (let i = 1; i < b.points.length; i++) { const a = b.points[i - 1] as Pt, q = b.points[i] as Pt, k = Math.max(1, Math.ceil(Math.hypot(q.x - a.x, q.y - a.y) / 1.5)); for (let j = 0; j < k; j++) line.push({ x: a.x + (q.x - a.x) * j / k, y: a.y + (q.y - a.y) * j / k }); }
  // Lo que de verdad separa la pista del público: guardarraíl, neumáticos, valla alta u hormigón (ni pianos ni carteles).
  const toBarrier = nearest([...line, ...(kit?.pieces ?? []).filter(p => /^(guardarrail|muro_|valla_alta|bloque_)/.test(p.piece)).flatMap(p => kitFootprint(p) as Pt[])], 5);
  if (kit) for (const p of kit.pieces) if (!/^arbol_/.test(p.piece)) line.push(...kitFootprint(p));
  const toFence = nearest(line, 5);

  // Gradas y público. La densidad, la del juego: en baja, la mitad.
  const density = level === 'bajo' ? 0.35 : level === 'medio' ? 0.7 : 1, shirts = ficha.crowd.shirts;
  let stands: any[] = standsOf(items, kit?.pieces ?? [], piece => CIRCUIT_KIT.find(p => p.id === piece)?.dims, track);
  if (relief) for (const s of stands) s.z ??= itemBaseHeight(id, { kind: 'grandstand', x: s.x, y: s.y } as never, []);
  let seats: Seat[] = [...stands.flatMap(s => crowdSeats(s, track.points as never, shirts.length, density)), ...stadiumSeats(kit?.stadium ?? null, shirts.length, density)].map(s => ({ x: s.x, y: s.y, z: s.up, color: shirts[s.color % shirts.length] }));
  const own = mc ? tribunas(track, ground0, stands, seats, turned!) : null;
  if (own) { stands = own.lista; seats = own.asientos; }

  yield;
  ponMesa(mc ? mesaRoca(d.costa) : null);
  if (mc) {
    d.arboles = d.arboles.filter(([x, y]) => Math.hypot(x - 712, y - 384) > 46 && !(x > 690 && x < 790 && y > 255 && y < 345));
    const keep = d.verde.map(v => !v.some(q => q[0] > 405 && q[0] < 470 && q[1] > 618 && q[1] < 655));
    d.verdeId = d.verdeId.filter((_, i) => keep[i]);
    d.verde = d.verde.filter((_, i) => keep[i]);
    const ej = axis.filter((q, i) => i % 3 === 0 && q.y > 1050);
    ponFreno((x, y) => { let m = Infinity; for (const q of ej) m = Math.min(m, (q.x - x) ** 2 + (q.y - y) ** 2); const t = Math.min(1, Math.max(0, (Math.sqrt(m) - half - 10) / 42)); return t * t * (3 - 2 * t); });
  } else ponFreno(() => 1);
  const sea = marAbierto(id, d), waterLevel = relief && sc.water.length ? relief.waterLevel(sc.water[0]) : null;
  const slope = mc ? ladera(track.points as never, ground0, i => relief!.trackHeight(i / n), sea!, waterLevel!) : null;
  const raw = own5 ? d.edificios.filter(b => !ownBuilding(id, b) && !taken(id, b.p)) : d.edificios, town = own5 ? districts(id, axis, (sc.water as Pt[][]).map(w => w.map(q => [q.x, q.y] as P)), raw, d.costa, half) : null, blocks = town?.blocks ?? null;
  const boxed = (it: { x: number; y: number; heading: number; length: number; width: number }) => ({ x: it.x, y: it.y, heading: it.heading, length: it.length, width: it.width });
  const land = own5 ? landOf({ id, axis, half, pit, pitBuilding: sc.pitBuilding, water: basins(base.water), sea: open, houses: [...raw, ...blocks!].map(b => b.p), streets: [...d.calles, ...town!.streets], cameras, u, cell: level === 'alto' ? 8 : level === 'medio' ? 13 : 22,
    boxes: [...stands, ...items.filter(it => !['tree', 'dune', 'floodlight'].includes(it.kind) && it.model !== 'flame-towers')].map(boxed), pieces: kit?.pieces ?? [] }) : null;
  const ground = slope ? slope.cota : land ? land.h : ground0;
  yield;
  if (id === 'marina-bay') raw.push(...torresMBS(raw));
  const tunnel = roadTunnelFor(id);
  const houses = mc
    ? ajusta(raw.map(b => ({ ...b, ...(MEJOR[b.o] ?? {}) })), track.points as never, half, { a: Math.floor(tunnel!.from * n), b: Math.ceil(tunnel!.to * n), techo: i => relief!.trackHeight(i / n) + tunnel!.clearanceM + 1.3 }, { [CASINO.o]: CASINO.mueve }).datos
    : raw.filter(b => !(id === 'marina-bay' && /SkyPark|Marina Bay Sands$|Esplanade (Con|The)|Singapore Flyer$|ArtScience/i.test(b.n ?? '')));
  const hill = monte(id, d, houses.map(b => b.p), ground, sea);
  const water = (sc.water as Pt[][]).map(w => w.map(q => [q.x, q.y] as P)), harbour = mc && water.length ? water[0] : null;
  const height = (x: number, y: number): number => {
    const r = roca(id, x, y);
    if (harbour && waterLevel !== null && within(harbour, x, y)) return waterLevel + 0.78 + r;
    if (r > 1) return Math.max(ground(x, y), waterLevel! + 0.6 + r);
    return hill.s(x, y) > 0 ? hill.h(x, y) : ground(x, y);
  };

  // Las cámaras de televisión ven la pista: ni árboles ni casas de relleno en su línea (los edificios de verdad se quedan).
  const sight: Pt[] = [];
  for (const c of cameras) {
    let q = axis[0], m = Infinity;
    for (const p of axis) { const k = (p.x - c.x) ** 2 + (p.y - c.y) ** 2; if (k < m) { m = k; q = p; } }
    const steps = Math.ceil(Math.sqrt(m) / 3);
    for (let k = 0; k <= steps; k++) sight.push({ x: c.x + (q.x - c.x) * k / steps, y: c.y + (q.y - c.y) * k / steps });
  }
  const toSight = nearest(sight, 12);
  const tv = sightTest(cameras, axis, track.lapLengthMeters || n, height, CLEAN_SHOTS.has(id)), entry = mouthSight(axis, pit.fastLane, track.lapLengthMeters || n, height);
  const fills = CLEAN_SHOTS.has(id) ? fillsShot(cameras, axis, track.lapLengthMeters || n, height) : null;
  const covers = (x: number, y: number, r: number, z0: number, z1: number) => tv(x, y, r, z0, z1) || entry(x, y, r, z0, z1) || (r > 1 && !!fills?.(x, y, r, z1));
  /** Para banderas, carteles y demás piezas sueltas, con las alturas desde el suelo: tampoco nada alto a menos de 13 m de una cámara. */
  const hidesCar = (x: number, y: number, r: number, z0: number, z1: number) => { const g = height(x, y); return covers(x, y, r, g + z0, g + z1) || (z1 > 3 && cameras.some(c => Math.hypot(c.x - x, c.y - y) < 13 + r)); };
  const hides = (b: Dato) => b.p.some((a, i) => {
    const c = b.p[(i + 1) % b.p.length], k = Math.max(1, Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1]) / 3));
    for (let j = 0; j < k; j++) if (toSight(a[0] + (c[0] - a[0]) * j / k, a[1] + (c[1] - a[1]) * j / k) < 4) return true;
    return false;
  }) || sight.some(q => within(b.p, q.x, q.y));
  const mine = new Set((sc.realBuildings ?? []).map((b: { osm: string }) => b.osm));
  const far = (b: Dato) => { let m = Infinity; for (let i = 0; i < n; i += 6) for (const q of b.p) m = Math.min(m, (axis[i].x - q[0]) ** 2 + (axis[i].y - q[1]) ** 2); return m > (half + 45) ** 2; };
  /** En plena ladera de La Roca no hay edificios: quedarían sobre un muro de decenas de metros. */
  const steep = (b: Dato) => { const h = b.p.map(q => roca(id, q[0], q[1])); return Math.max(...h) - Math.min(...h) > 12; };
  const boxes = (it: { x: number; y: number; heading: number; length: number; width: number }) => ({ x: it.x, y: it.y, heading: it.heading, length: it.length + 3, width: it.width + 3 });
  const extra: Dato[] = items.filter(q => q.model === 'vip-lounge').map(it => ({ o: 'vip', n: 'Paddock Club', p: rect(it.x, it.y, it.heading, it.length, it.width), a: it.length * it.width, t: 'commercial', l: 2, h: 9, k: 0 }));
  yield;
  const ed = yield* edificios(houses.filter(b => !steep(b) && (mc ? !APARTE.has(b.o) : mine.size === 0 || mine.has(b.o) || far(b))), {
    sol, ficha, nivel: level, track, id, ground: height, relleno: (blocks ?? filler(id, axis, sea, water, hill)).filter(b => !hides(b)), prohibido: banned,
    mar: mc && sea ? [sea.map(([x, y]) => ({ x, y }))] : sc.water, extra, u,
    cajas: [...stands.map(boxes), ...items.filter(it => ['vip', 'paddock', 'landmark'].includes(it.kind) && !/grua|casino|marina-bay-sands|hotel-lago|city-wall|monorrail|dune|flame-towers/.test(it.model as string)).map(boxes)],
  });

  yield;
  // Ni árboles ni farolas dentro de gradas, boxes, su carril o la línea de una cámara.
  const pitPoints = [...pit.fastLane, ...(pit.serviceArea ?? []), ...pit.walls.flat(), ...pit.boxes.map((b: { center: Pt }) => b.center)] as Pt[];
  const toPit = nearest(pitPoints, 15), toBuilding = nearest(sc.pitBuilding?.points ?? [], 30), deep = (sc.pitBuilding?.depth ?? 0) / 2 + 9;
  const strips = (kit?.strips ?? []).map(s => { const p = s.points.map(q => [q.x, q.y] as P), xs = p.map(q => q[0]), ys = p.map(q => q[1]); return { p, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }; });
  /** En la grava y en las escapatorias no crece nada. */
  const paved = (x: number, y: number) => strips.some(s => x > s.box[0] && x < s.box[2] && y > s.box[1] && y < s.box[3] && within(s.p, x, y));
  // Los pasos bajo la pista son rampas y escaleras, no montículos de hierba; ninguno dentro del edificio de boxes.
  const mouths = own5 || cityUnderpasses(id) ? mouthsOf(sc.portals ?? [], (x, y) => !ed.ocupado(x, y, 0.5) && !paved(x, y) && toBuilding(x, y) > deep - 5 && !(sea && within(sea, x, y)) && !water.some(w => within(w, x, y))).filter(m => { const z = [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const c = Math.cos(m.heading), s = Math.sin(m.heading), u = a * m.length / 2, v = b * m.width / 2; return height(m.x + u * c - v * s, m.y + u * s + v * c); }); return Math.max(...z) - Math.min(...z) < 0.9; }) : [];
  const vetoed = (x: number, y: number) => paved(x, y) || mouths.some(m => Math.hypot(m.x - x, m.y - y) < m.length / 2 + 4) || toSight(x, y) < 9 || toPit(x, y) < 9 || toBuilding(x, y) < deep || stands.some(s => {
    const c = Math.cos(s.heading), t = Math.sin(s.heading), dx = x - s.x, dy = y - s.y;
    return Math.abs(dx * c + dy * t) < s.length / 2 + 4 && Math.abs(-dx * t + dy * c) < s.width / 2 + 5;
  });
  const lg = mc ? yield* lugares({ sol, detalle: level, track, alto: height, mar: sea!, tierra: (x, y) => !!harbour && !within(sea!, x, y), nivel: waterLevel!, u, escape: ESCAPE, arboles: d.arboles, calles: d.calles, boxes: turned!,
    libre: (x, y, r) => ![[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([p, q]) => ed.pisa(x + p, y + q)) }) : null;
  if (lg) seats = [...seats, ...lg.gente];
  yield;
  const region = REGION[id];
  const treesOf = own5 ? (kit?.pieces ?? []).filter(p => /^arbol_/.test(p.piece)) : [], tufts: Pt[] = [];
  if (id === 'zandvoort') { const r = dice(91); for (let i = 0; i < 26000; i++) { const p = axis[Math.floor(r() * n)], a = r() * 6.283, q = half + 8 + 95 * r() * r(), x = p.x + Math.cos(a) * q, y = p.y + Math.sin(a) * q; if (ground(x, y) > 0.35) tufts.push({ x, y }); } }
  const en = yield* entorno({ arboles: [...treesOf, ...(town?.trees ?? [])], matas: tufts, barrios: town?.streets, sol, ficha, detalle: level, region, track, id, ground, u, ed, sc, items, d: town ? { ...d, verde: [...d.verde, ...town.gardens] } : d, mar: sea, monte: hill, nivel: waterLevel, puerto: harbour, vetado: vetoed, valla: toFence, tapa: covers, carril: pit.fastLane, ancho: pit.fastLaneWidth, servicio: pit.serviceArea,
    boxes: sc.pitBuilding?.points, ladera: slope ? (m: THREE.Material) => mallaLadera(slope, sea!, m, level === 'bajo' ? 15 : level === 'medio' ? 11 : 9) : undefined });
  yield;
  land?.paint(en.mascaras);
  const bank = BANKS[id]; if (bank) seats = [...seats, ...onTheBank({ ...bank, axis, half, lap: track.lapLengthMeters || n, shirts, many: Math.round(bank.many * density), free: (x, y) => !vetoed(x, y) && toFence(x, y) > 1.6 && !ed.ocupado(x, y, 1.2) && !covers(x, y, 0.5, height(x, y), height(x, y) + 1.9), fence: toBarrier, lane: pit.fastLane, up: height })];
  yield;
  const signs = worldSigns(), bx = bocasBoxes(track, pit, height, u, sol), garages: Garaje[] = [];
  const pz = piezas({ sol, carteles: signs, detalle: level, track, id, ground, sc, items, ed, bajo: bx.sitios });
  yield;
  const gr = grandes({ sol, ficha, garajes: garages, tribunas: stands, asientos: seats, camisetas: shirts, track, id, ground, sc, items, u, ed, carteles: signs, nivel: waterLevel });
  const parts: { grupo: THREE.Group; luz?(night: boolean): void }[] = [ed, en, pz, gr, bx];
  if (!turned) bx.grupo.add(cajonesDe(pit, track.points as never, height, u.uRelieve));
  if (lg) parts.push(lg);
  if (mouths.length) parts.push({ grupo: underpasses(mouths, sol, height, u as never, cameras) });
  if (mouth) pz.grupo.add(morros(sol, mouth.morro, ground));
  if (!mc) parts.push(singapur({ sol, track, sc, kit, items, u, datos: raw, borde: ficha.edge }));
  if (own5) {
    parts.push(ownSites({ id, sol, u, axis: track.points, half, pit, sc, items, d, level, ed, ground: height, covers: hidesCar, sea: open, ficha, stands }));
    pz.grupo.add(armco(kit, axis, sol, u, level, null));
    if (land) parts.push({ grupo: land.grupo });
    const far = plain(id, ficha, u), low = relief && !land && !sea ? lowest(ground0, axis) : 0;
    parts.push({ grupo: far });
    if (low < 0) { far.position.y = low - 0.6; parts.forEach(p => rooted(p.grupo, low - 40)); }
  }
  kept(sol, items, kit, ground);
  for (const p of parts) { yield; mergeStatic(p.grupo); lighten(p.grupo, level); compact(p.grupo); group.add(p.grupo); }

  const toAxis = nearest(axis, 20), toLane = nearest(pit.fastLane, 15);
  return {
    group, solids: atHand(sol.list, axis, pit.fastLane), places: placesOf(id), garages, stands, seats,
    mouths: { entry: bx.bocas.find(b => /entrada/.test(b.sign.id))!, exit: bx.bocas.find(b => /salida/.test(b.sign.id))! },
    surfaceAt: (x, y) => surface(x, y),
    ground: m => en.suelo(m), frame: c => en.mira(c), light: night => { for (const p of parts) p.luz?.(night); },
  };
  /** Lo que pinta el suelo en un punto: lo mismo que las máscaras de `entorno`. Los jardines llevan la vía de la que salen. */
  function surface(x: number, y: number): Surface {
    const a = toAxis(x, y);
    if (a < half) return { kind: 'asfalto' };
    if (toLane(x, y) < pit.fastLaneWidth / 2) return { kind: 'asfalto' };
    if (sea && within(sea, x, y)) return { kind: 'agua' };
    if (water.some(w => within(w, x, y)) && !harbour) return { kind: 'agua' };
    const strip = kit?.strips.find(s => within(s.points.map(q => [q.x, q.y] as P), x, y));
    if (strip) return { kind: strip.surface === 'verde' ? 'pintura' : strip.surface };
    if (a > half + 6.5) {
      const i = d.verde.findIndex(v => within(v, x, y));
      if (i >= 0) return { kind: 'cesped', source: d.verdeId[i] };
      if (town?.gardens.some(v => within(v, x, y))) return { kind: 'cesped' };
      if (d.calles.some(c => c.p.some((p, k) => { const q = c.p[k + 1]; if (!q) return false; const dx = q[0] - p[0], dy = q[1] - p[1], t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - p[0] - dx * t, y - p[1] - dy * t) < c.w / 2; }))) return { kind: 'calle' };
    }
    return { kind: ficha.ground.base === 'hierba' ? 'cesped' : ficha.ground.base === 'arena' ? 'arena' : 'losa' };
  }
}

/** Lo que sigue dibujando el juego también ocupa sitio: focos, farolas, carteles, torre de posiciones y puentes. */
/** Los cuerpos que pueden estorbar: los que tienen algo a menos de 240 m de la pista o del carril de boxes. Más lejos no pisan nada, ni caben entre una cámara (a 60 m de la pista como mucho) y un coche que esté a menos de 400 m de ella. */
function atHand(list: Solid[], axis: readonly Pt[], lane: readonly Pt[]): Solid[] {
  const way = [...axis.filter((_, i) => i % 4 === 0), ...lane.filter((_, i) => i % 4 === 0)], C = 60, cells = new Set<string>();
  // Casillas de 60 m a cuatro o menos de una con pista: ninguna a menos de 240 m se queda fuera.
  const own = new Set(way.map(p => `${Math.floor(p.x / C)},${Math.floor(p.y / C)}`));
  for (const k of own) { const [i, j] = k.split(',').map(Number); for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) cells.add(`${i + a},${j + b}`); }
  const hit = (x: number, y: number) => cells.has(`${Math.floor(x / C)},${Math.floor(y / C)}`);
  // De los cuerpos grandes se miran también los lados, cada 60 m como mucho.
  return list.filter(s => s.points.some((p, i) => { const q = s.points[(i + 1) % s.points.length], n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / C)); for (let k = 0; k < n; k++) if (hit(p.x + (q.x - p.x) * k / n, p.y + (q.y - p.y) * k / n)) return true; return false; }));
}
function kept(sol: Solids, items: readonly SceneItem[], kit: ReturnType<typeof kitPlacementFor> | null, ground: (x: number, y: number) => number): void {
  for (const it of keptItems(items)) {
    const z = ground(it.x, it.y);
    if (/^puente/.test(it.model as string)) continue; // bajo la calzada: sus bocas son hueco, no muro
    if (it.kind === 'floodlight') sol.round('farola', it.x, it.y, 0.18, z, z + it.height);
    else if (it.kind === 'tree') { sol.round('tronco', it.x, it.y, 0.25, z, z + it.height * 0.7); sol.round('planta', it.x, it.y, Math.max(it.length, it.width) / 2 * 0.9, z + it.height * 0.6, z + it.height); }
    else sol.box(it.kind, it.x, it.y, it.heading, it.length, it.width, z + (it.kind === 'bridge' ? it.clearance ?? 0 : 0), z + it.height);
  }
  if (!kit) return;
  const FLAT = new Set(['pianos', 'grava', 'escapatoria', 'marcas_suelo', 'pancarta']);
  for (const p of keptKit(kit).pieces) {
    const dims = CIRCUIT_KIT.find(q => q.id === p.piece)?.dims;
    if (!dims || FLAT.has(p.piece)) continue;
    const z = p.z ?? ground(p.x, p.y);
    if (p.piece === 'farola' || p.piece === 'poste_luz') sol.round('farola', p.x, p.y, 0.18, z, z + dims[2]);
    else sol.box(p.piece === 'torre_posiciones' ? 'torre' : 'cartel', p.x, p.y, p.heading, dims[0], Math.max(0.1, dims[1]), z, z + dims[2]);
  }
}
