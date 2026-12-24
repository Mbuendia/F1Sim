// RV2 — Repaso del 3D, segunda tanda: el terreno de los seis circuitos con cuestas.
//  3. Terreno: nunca queda por encima de la pista, del carril de boxes, de la zona de trabajo ni de las escapatorias, y lo pintado no
//     se queda en el aire; el carril y las escapatorias suben y bajan sin escalones; donde el suelo cae de golpe se dibuja un muro, no
//     dientes de sierra; las rayas pintadas se ven enteras; el puerto de Mónaco se ve entero, con sus barcos a flote. Todo, en los 150.000
//     triángulos de siempre.
//  4. Gradas y edificios: ninguno tiene una esquina en el aire, y la ladera no entierra a ninguna grada.
import * as THREE from 'three';

const HILLS = ['spa', 'monaco', 'spielberg', 'interlagos', 'suzuka', 'austin'];
const inPoly = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i].y > y) !== (P[j].y > y) && x < (P[j].x - P[i].x) * (y - P[i].y) / (P[j].y - P[i].y) + P[i].x) c = !c; return c; };
/** Altura de una malla en un punto (la más alta de las que lo cubren; −∞ si ninguna). Las posiciones de three van x, alto, y. */
function heights(mesh, cell) {
  const p = mesh.geometry.attributes.position.array, ix = mesh.geometry.index?.array, n = ix ? ix.length : p.length / 3, H = new Map(), at = k => (ix ? ix[k] : k) * 3;
  for (let k = 0; k < n; k += 3) {
    const a = at(k), b = at(k + 1), c = at(k + 2), x0 = Math.min(p[a], p[b], p[c]), x1 = Math.max(p[a], p[b], p[c]), y0 = Math.min(p[a + 2], p[b + 2], p[c + 2]), y1 = Math.max(p[a + 2], p[b + 2], p[c + 2]);
    if (x1 - x0 > 400) continue;
    for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++) for (let j = Math.floor(y0 / cell); j <= Math.floor(y1 / cell); j++) { const q = i * 100003 + j, list = H.get(q); if (list) list.push(a, b, c); else H.set(q, [a, b, c]); }
  }
  return (x, y) => {
    const list = H.get(Math.floor(x / cell) * 100003 + Math.floor(y / cell)); let best = -Infinity;
    if (list) for (let k = 0; k < list.length; k += 3) {
      const a = list[k], b = list[k + 1], c = list[k + 2], d = (p[b + 2] - p[c + 2]) * (p[a] - p[c]) + (p[c] - p[b]) * (p[a + 2] - p[c + 2]); if (Math.abs(d) < 1e-9) continue;
      const u = ((p[b + 2] - p[c + 2]) * (x - p[c]) + (p[c] - p[b]) * (y - p[c + 2])) / d, v = ((p[c + 2] - p[a + 2]) * (x - p[c]) + (p[a] - p[c]) * (y - p[c + 2])) / d;
      if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) best = Math.max(best, u * p[a + 1] + v * p[b + 1] + (1 - u - v) * p[c + 1]);
    }
    return best;
  };
}

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts'), { sceneryFor } = await load('/src/scene3d/scenery.ts'), { kitPlacementFor, drawnScenery } = await load('/src/scene3d/kitPlacement.ts');
  const { getPitLaneGeometry } = await load('/src/utils/pitLaneGeometry.ts'), { buildGround } = await load('/src/scene3d/RaceScene3D.ts'), R = await load('/src/scene3d/relief.ts');

  for (const id of HILLS) await test(`RV2.3: terreno de ${id}`, () => {
    const track = new RaceSimulation(id).activeTrack, sc = sceneryFor(track, id), kit = id === 'monaco' ? null : kitPlacementFor(track, id, { quality: 'alto' }), pit = getPitLaneGeometry(track), relief = R.reliefFor(id);
    const half = (track.trackWidthMeters || 12) / 2, P = track.points, n = P.length, big = drawnScenery(kit, sc).filter(i => ['grandstand', 'building', 'paddock', 'vip', 'landmark'].includes(i.kind));
    const [terrain, painted] = buildGround(track, id, sc.infield, sc.water, sc.street, kit, sc.escapes ?? [], drawnScenery(kit, sc)).children, ground = heights(terrain, 8), paint = heights(painted, 4);
    // Lo que tapa el terreno (m²) y lo peor (m) de cada sitio.
    const seen = {}, look = (what, x, y, area) => { const o = seen[what] ??= { area: 0, hidden: 0, worst: 0 }, top = paint(x, y); if (top === -Infinity) return; o.area += area; const over = ground(x, y) - top; if (over > 0.02) { o.hidden += area; o.worst = Math.max(o.worst, over); } };
    const across = (what, path, closed, reach, step) => { for (let i = 0; i + (closed ? 0 : 1) < path.length; i++) { const a = path[i], b = path[(i + 1) % path.length], L = Math.hypot(b.x - a.x, b.y - a.y); if (L < 1e-6) continue; const nx = -(b.y - a.y) / L, ny = (b.x - a.x) / L; for (let u = step / 2; u < Math.max(L, step); u += step) for (let d = -reach; d <= reach + 1e-6; d += reach / 5) look(what, a.x + (b.x - a.x) * Math.min(1, u / L) + nx * d, a.y + (b.y - a.y) * Math.min(1, u / L) + ny * d, Math.min(L, step) * reach / 5); } };
    const fill = (what, poly, step) => { const xs = poly.map(p => p.x), ys = poly.map(p => p.y); for (let x = Math.min(...xs) + step / 2; x < Math.max(...xs); x += step) for (let y = Math.min(...ys) + step / 2; y < Math.max(...ys); y += step) if (inPoly(x, y, poly)) look(what, x, y, step * step); };
    across('pista', P, true, half + 1.5, 2); across('carril', pit.fastLane, false, 2.4, 2); if (pit.serviceArea.length) fill('zona de trabajo', pit.serviceArea, 1);
    for (const s of kit?.strips ?? []) fill('escapatorias', s.points, 2); for (const e of sc.escapes ?? []) fill('escapatorias', e.points, 2);
    const bad = Object.entries(seen).filter(([, o]) => o.hidden > Math.max(1, o.area * 0.0005)), tell = list => list.map(([k, o]) => `${k} ${Math.round(o.hidden)} m² (hasta ${o.worst.toFixed(1)} m)`).join(', ');
    assert(['pista', 'carril', 'zona de trabajo', 'escapatorias'].every(k => seen[k]?.area > 500) && bad.length === 0, `RV2: en ${id}, el terreno no tapa la pista, los boxes ni las escapatorias`, tell(bad));
    // El carril, metro a metro: a la altura a la que van los coches.
    const jumps = []; let s = 0, last = null; for (let i = 0; i + 1 < pit.fastLane.length; i++) { const a = pit.fastLane[i], b = pit.fastLane[i + 1], L = Math.hypot(b.x - a.x, b.y - a.y); for (let u = 0; u < L; u += 0.5) { const z = relief.groundHeight(a.x + (b.x - a.x) * u / L, a.y + (b.y - a.y) * u / L); if (last !== null && Math.abs(z - last) > 0.5 * 0.2 + 0.02) jumps.push(`m ${Math.round(s + u)}: ${(z - last).toFixed(2)} m`); last = z; } s += L; }
    assert(jumps.length === 0, `RV2: en ${id}, el carril de boxes sube y baja sin escalones`, `${jumps.length}: ${jumps.slice(0, 4).join(', ')}`);
    // Las escapatorias, metro a metro: sin escalones (más de 75 cm en medio metro; una cuesta fuerte no lo es).
    const strips = [...(kit?.strips ?? []), ...(sc.escapes ?? [])].map(e => e.points), looked = new Set(), steps = [];
    for (const poly of strips) for (let x = Math.ceil(Math.min(...poly.map(p => p.x))); x < Math.max(...poly.map(p => p.x)); x++) for (let y = Math.ceil(Math.min(...poly.map(p => p.y))); y < Math.max(...poly.map(p => p.y)); y++) {
      const k = x * 100003 + y; if (looked.has(k) || !inPoly(x, y, poly)) continue; looked.add(k);
      const z = relief.groundHeight(x, y), m = Math.max(Math.abs(relief.groundHeight(x + 0.5, y) - z), Math.abs(relief.groundHeight(x, y + 0.5) - z)); if (m > 0.75) steps.push({ m, x, y });
    }
    assert(looked.size > 1000 && steps.length <= looked.size * 0.001, `RV2: en ${id}, las escapatorias no tienen escalones`, `${steps.length} m² de ${looked.size}${steps.length ? `, hasta ${Math.max(...steps.map(q => q.m)).toFixed(1)} m` : ''}`);
    // Junto a la pista, el terreno dibujado está a la altura del suelo (con metro y medio de margen, por los muros): sin dientes de sierra.
    const onto = (x, y, edge, except) => big.some(o => { if (o === except) return false; const c = Math.cos(o.heading), q = Math.sin(o.heading), dx = x - o.x, dy = y - o.y; return Math.abs(dx * c + dy * q) < o.length / 2 + edge && Math.abs(dy * c - dx * q) < o.width / 2 + edge; });
    const near = new Set(), teeth = [];
    for (let i = 0; i < n; i++) for (const sd of [1, -1]) { const a = P[(i - 2 + n) % n], b = P[(i + 2) % n], h = Math.hypot(b.x - a.x, b.y - a.y) || 1; for (let d = half + 1; d <= half + 11; d += 2) near.add(Math.round((P[i].x - (b.y - a.y) / h * sd * d) / 2) * 200003 + Math.round((P[i].y + (b.x - a.x) / h * sd * d) / 2)); }
    for (const k of near) {
      const y = ((k % 200003 + 200003 + 100001) % 200003 - 100001) * 2, x = Math.round((k - y / 2) / 200003) * 2, z = ground(x, y); if (z === -Infinity || onto(x, y, 2)) continue;
      if (Math.abs(relief.groundHeight(x, y) - z) > 1 && ![[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5], [1, 1], [-1, 1], [1, -1], [-1, -1]].some(([u, v]) => Math.abs(relief.groundHeight(x + u, y + v) - z) < 1)) teeth.push(k);
    }
    assert(near.size > 3000 && teeth.length <= near.size * 0.005, `RV2: en ${id}, donde el suelo cae de golpe hay un muro y no dientes de sierra`, `${teeth.length * 4} m² de ${near.size * 4}`);
    // Las rayas pintadas entre el asfalto y la grava: se ven de punta a punta.
    const marks = (kit?.pieces ?? []).filter(p => p.piece === 'marcas_suelo'); let shown = 0, all = 0;
    for (const m of marks) for (let u = -4.5; u <= 4.5; u++) { all++; const z = m.ends ? m.ends[0] + (m.ends[1] - m.ends[0]) * (u + 5) / 10 : m.z ?? 0; if (z + 0.03 > ground(m.x + u * Math.cos(m.heading), m.y + u * Math.sin(m.heading))) shown++; }
    if (kit) assert(marks.length > 20 && shown > all * 0.98, `RV2: en ${id}, las rayas pintadas del suelo se ven enteras`, `${(100 * shown / (all || 1)).toFixed(0)} % de ${marks.length} rayas`);
    const size = terrain.geometry.index.count / 3;
    assert(size <= 150000 && R.groundTriangles(id) >= size - 8, `RV2: en ${id}, el terreno sigue en 150.000 triángulos o menos`, `${size}, y groundTriangles dice ${R.groundTriangles(id)}`);
    if (id === 'monaco') {
      const harbour = sc.water[0]; let area = 0, dry = 0; const xs = harbour.map(p => p.x), ys = harbour.map(p => p.y), level = relief.waterLevel(harbour);
      for (let x = Math.min(...xs) + 2; x < Math.max(...xs); x += 4) for (let y = Math.min(...ys) + 2; y < Math.max(...ys); y += 4) if (inPoly(x, y, harbour)) { area++; if (ground(x, y) > level) dry++; }
      const boats = sc.items.filter(i => i.kind === 'yacht'), aground = boats.filter(b => ground(b.x, b.y) > level);
      assert(area > 5000 && dry <= area * 0.01, 'RV2: en Mónaco se ve el puerto entero', `tapado el ${(100 * dry / area).toFixed(1)} %`);
      assert(boats.length > 10 && aground.length === 0, 'RV2: en Mónaco los barcos están a flote', `${aground.length} de ${boats.length} en seco`);
    }
    // Gradas y edificios: el suelo (o su zócalo) les llega a las cuatro esquinas, y la ladera no entierra al público.
    const level = it => R.itemBaseHeight(id, it, sc.water) - (it.sunk ?? 0), at = (it, u, v) => { const c = Math.cos(it.heading), q = Math.sin(it.heading); return ground(it.x + u * it.length / 2 * c - v * it.width / 2 * q, it.y + u * it.length / 2 * q + v * it.width / 2 * c); };
    const name = it => it.id ?? it.model, worst = list => `${list.length} de ${big.length}: ${list.sort((a, b) => b.m - a.m).slice(0, 5).map(h => `${h.id} ${h.m.toFixed(1)} m`).join(', ')}`;
    const hang = big.map(it => ({ id: name(it), m: Math.max(...[[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([u, v]) => level(it) - at(it, u, v))) })).filter(h => h.m > 0.5);
    assert(hang.length === 0, `RV2: en ${id}, ninguna grada ni edificio tiene una esquina en el aire`, worst(hang));
    // Sin contar lo que pisa otra grada: las de una misma fila se solapan en las esquinas.
    const over = (it, u, v) => { const c = Math.cos(it.heading), q = Math.sin(it.heading), x = it.x + u * it.length / 2 * c - v * it.width / 2 * q, y = it.y + u * it.length / 2 * q + v * it.width / 2 * c; return onto(x, y, 0.5, it) ? -Infinity : ground(x, y) - level(it); };
    const sunk = big.filter(it => it.kind === 'grandstand').map(it => ({ id: name(it), m: Math.max(...[-0.9, -0.45, 0, 0.45, 0.9].flatMap(u => [-0.9, 0, 0.9].map(v => over(it, u, v)))) })).filter(h => h.m > 0.6);
    assert(sunk.length === 0, `RV2: en ${id}, la ladera no entierra ninguna grada`, worst(sunk));
  });
}
