// [MC] Datos de la ciudad o el campo que rodea cada circuito (© colaboradores de OpenStreetMap, ODbL): edificios con sus plantas,
// altura y tipo, calles, costa, jardines, agua y árboles, en metros del juego. Salida: public/world/<circuito>.json.
// Uso: node scripts/world-data.mjs <circuito…>   (lee las fichas de docs/design/cr1 y los datos crudos de scratch/cr1/osm; si están en otra carpeta del repositorio, su ruta en WORLD_RAW)
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.env.WORLD_RAW ?? process.cwd();
const CARDS = [`${ROOT}/docs/design/cr1`, `${ROOT}/.claude/worktrees/sprint-21/docs/design/cr1`].find(d => fs.existsSync(path.join(d, 'monaco.json')));
const r1 = v => Math.round(v * 10) / 10;
const LEVELS = { apartments: 7, residential: 6, hotel: 9, house: 3, yes: 4, office: 9, commercial: 5, retail: 2, public: 4, church: 4, cathedral: 6, chapel: 2, school: 4, hospital: 6, roof: 1, kiosk: 1, toilets: 1, train_station: 2, parking: 3, garage: 1, garages: 1, industrial: 2, warehouse: 2, service: 1, shed: 1, hut: 1, barn: 2, grandstand: 3, stadium: 4, castle: 4, terrace: 3 };
const WIDTH = k => (/motorway|trunk|primary|secondary/.test(k) ? 9 : /tertiary|residential|unclassified/.test(k) ? 7 : /service/.test(k) ? 4.5 : 2.6);
const areaOf = p => p.reduce((s, q, i) => { const n = p[(i + 1) % p.length]; return s + q[0] * n[1] - n[0] * q[1]; }, 0) / 2;
const mean = p => p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0]);

/** Ajuste lineal lon/lat → juego por mínimos cuadrados con los centros de los edificios de la ficha. */
function fitLine(pairs) {
  const m0 = mean(pairs.map(p => p[0]));
  const solve = k => {
    const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], B = [0, 0, 0];
    for (const [a, g] of pairs) { const v = [(a[0] - m0[0]) * 1e3, (a[1] - m0[1]) * 1e3, 1]; for (let i = 0; i < 3; i++) { for (let j = 0; j < 3; j++) A[i][j] += v[i] * v[j]; B[i] += v[i] * g[k]; } }
    for (let i = 0; i < 3; i++) { const p = A[i][i]; for (let j = i; j < 3; j++) A[i][j] /= p; B[i] /= p; for (let r = 0; r < 3; r++) if (r !== i) { const q = A[r][i]; for (let j = i; j < 3; j++) A[r][j] -= q * A[i][j]; B[r] -= q * B[i]; } }
    return B;
  };
  const X = solve(0), Y = solve(1);
  return q => { const a = (q[0] - m0[0]) * 1e3, b = (q[1] - m0[1]) * 1e3; return [r1(X[0] * a + X[1] * b + X[2]), r1(Y[0] * a + Y[1] * b + Y[2])]; };
}

/** Circuitos entre bosques: además de los jardines llevan `bosque`, los bosques enteros del mapa (contornos, tipo de hoja y claros). */
const WOODED = new Set(['monza', 'suzuka', 'interlagos', 'spa', 'spielberg', 'hungaroring', 'silverstone', 'shanghai']), WOOD_BOX = 900;
/** Recorta un contorno a una caja (Sutherland-Hodgman). */
function clip(p, [x0, y0, x1, y1]) {
  for (const [k, v, s] of [[0, x0, 1], [0, x1, -1], [1, y0, 1], [1, y1, -1]]) {
    const inside = q => (q[k] - v) * s >= 0, out = [];
    p.forEach((b, i) => { const a = p[(i + p.length - 1) % p.length]; if (inside(a) !== inside(b)) { const t = (v - a[k]) / (b[k] - a[k]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } if (inside(b)) out.push(b); });
    p = out;
  }
  return p;
}
/** Contorno con menos puntos: fuera los que se apartan menos de `tol` metros (Douglas-Peucker). */
function slim(p, tol) {
  if (p.length < 4) return p;
  const [a, b] = [p[0], p[p.length - 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  let far = 0, at = 0;
  for (let i = 1; i < p.length - 1; i++) { const d = l < 0.01 ? Math.hypot(p[i][0] - a[0], p[i][1] - a[1]) : Math.abs((b[0] - a[0]) * (p[i][1] - a[1]) - (b[1] - a[1]) * (p[i][0] - a[0])) / l; if (d > far) { far = d; at = i; } }
  return far > tol ? [...slim(p.slice(0, at + 1), tol).slice(0, -1), ...slim(p.slice(at), tol)] : [a, b];
}
/** Une los trozos de un contorno que el mapa parte en varias vías. */
function rings(lines) {
  const left = lines.filter(l => l.length > 1).map(l => [...l]), out = [], near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1;
  while (left.length) {
    const r = left.shift();
    for (let ok = true; ok && !near(r[0], r[r.length - 1]);) { ok = false; for (let i = 0; i < left.length; i++) { const e = r[r.length - 1], l = left[i]; if (near(l[0], e)) r.push(...l.slice(1)); else if (near(l[l.length - 1], e)) r.push(...l.reverse().slice(1)); else continue; left.splice(i, 1); ok = true; break; } }
    if (r.length > 3) out.push(r);
  }
  return out;
}

for (const id of process.argv.slice(2)) {
  const card = JSON.parse(fs.readFileSync(path.join(CARDS, `${id}.json`), 'utf8')), raw = JSON.parse(fs.readFileSync(`${ROOT}/scratch/cr1/osm/${id}.json`, 'utf8')), els = raw.elements ?? raw;
  const by = new Map(els.map(e => [`${e.type}/${e.id}`, e])), nodes = new Map(els.filter(e => e.type === 'node').map(e => [e.id, e]));
  const geo = e => (e.geometry ?? e.nodes?.map(n => nodes.get(n)) ?? []).filter(Boolean).map(q => [q.lon, q.lat]);
  const buildings = [], pairs = [];
  for (const b of card.features) {
    if (b.kind !== 'building' || (b.points?.length ?? 0) < 3) continue;
    const e = by.get(b.osm), g = e && geo(e);
    if (g?.length) { const ring = g.slice(0, -1), P = b.points.length === g.length ? b.points.slice(0, -1) : b.points; if (P.length === ring.length) pairs.push([mean(ring), mean(P)]); }
    const t = e?.tags ?? {}, type = t.building ?? 'yes';
    if (type === 'construction' || t.location === 'underground') continue;
    const p = b.points.map(q => [r1(q[0]), r1(q[1])]), a = p[0], z = p[p.length - 1];
    if (Math.hypot(a[0] - z[0], a[1] - z[1]) < 0.2) p.pop();
    const area = Math.abs(areaOf(p));
    if (area < 18) continue;
    const h = parseFloat(t.height), lv = parseFloat(t['building:levels']), use = t.tourism ?? t.amenity ?? t.historic, name = b.name ?? t.name;
    buildings.push({ o: b.osm, p, a: Math.round(area), t: type, ...(h > 0 ? { h } : {}), l: lv > 0 ? lv : h > 0 ? Math.max(1, Math.round(h / 3.3)) : LEVELS[type] ?? 4, k: h > 0 || lv > 0 ? 1 : 0, ...(t['roof:shape'] ? { r: t['roof:shape'] } : {}), ...(t['building:colour'] ? { c: t['building:colour'] } : {}), ...(name ? { n: name } : {}), ...(use ? { u: use } : {}) });
  }
  const T = fitLine(pairs), err = Math.max(...pairs.map(([a, g]) => { const t = T(a); return Math.hypot(t[0] - g[0], t[1] - g[1]); }));
  const out = { edificios: buildings, costa: [], arboles: [], calles: [], verde: [], verdeId: [], agua: [] };
  const thin = (p, tol = 0.8) => p.filter((q, i) => i === 0 || i === p.length - 1 || Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) > tol);
  for (const e of els) {
    const t = e.tags ?? {};
    if (e.type === 'node') { if (t.natural === 'tree') out.arboles.push([...T([e.lon, e.lat]), /palm/i.test([t.leaf_type, t.species, t.genus, t.taxon, t.wikipedia].join(' ')) ? 1 : 0]); continue; }
    const g = geo(e);
    if (g.length < 2) continue;
    const p = thin(g.map(T));
    if (t.railway === 'monorail' && t.bridge === 'viaduct') (out.via ??= []).push(p);
    else if (t.natural === 'coastline') out.costa.push(p);
    else if (t.highway && !/proposed|construction|corridor|elevator|raceway/.test(t.highway) && t.tunnel !== 'yes') out.calles.push({ k: t.highway, w: parseFloat(t.width) || WIDTH(t.highway), p });
    else if (/^(park|garden|grass|pitch|golf_course)$/.test(t.leisure ?? t.landuse ?? '') || /^(wood|scrub|grassland)$/.test(t.natural ?? '')) { out.verde.push(p); out.verdeId.push(`${e.type}/${e.id}`); }
    else if (t.natural === 'water' && p.length > 3) out.agua.push(p);
    else if (t.natural === 'tree_row') for (let i = 0; i + 1 < p.length; i++) { const l = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]); for (let d = 0; d < l; d += 8) out.arboles.push([r1(p[i][0] + (p[i + 1][0] - p[i][0]) * d / l), r1(p[i][1] + (p[i + 1][1] - p[i][1]) * d / l), 0]); }
  }
  if (WOODED.has(id)) {
    const c = card.centerline ?? card.track?.points ?? card.points ?? [], xs = [...c.map(q => q.x ?? q[0]), ...(c.length ? [] : buildings.flatMap(b => b.p.map(q => q[0])))], ys = [...c.map(q => q.y ?? q[1]), ...(c.length ? [] : buildings.flatMap(b => b.p.map(q => q[1])))];
    const box = [Math.min(...xs) - WOOD_BOX, Math.min(...ys) - WOOD_BOX, Math.max(...xs) + WOOD_BOX, Math.max(...ys) + WOOD_BOX].map(Math.round);
    const tidy = p => slim(clip(p, box), 4).map(q => q.map(v => Math.round(v))), big = p => p.length > 2 && Math.abs(areaOf(p)) > 260;
    out.bosque = [];
    for (const e of els) {
      const t = e.tags ?? {};
      if (e.type === 'node' || !(t.landuse === 'forest' || t.natural === 'wood')) continue;
      const kind = { needleleaved: 2, broadleaved: 1 }[t.leaf_type] ?? 0, part = role => rings((e.members ?? []).filter(m => (m.role || 'outer') === role && m.geometry).map(m => m.geometry.filter(Boolean).map(q => T([q.lon, q.lat]))));
      const outer = e.type === 'way' ? [geo(e).map(T)] : part('outer'), holes = e.type === 'way' ? [] : part('inner').map(tidy).filter(big);
      for (const o of outer) { const p = tidy(o); if (big(p)) out.bosque.push({ t: kind, p, ...(holes.length ? { h: holes } : {}) }); }
    }
  }
  fs.mkdirSync('public/world', { recursive: true });
  const file = `public/world/${id}.json`;
  fs.writeFileSync(file, JSON.stringify(out));
  console.log(`${id}: ${buildings.length} edificios (${buildings.filter(b => b.k).length} con altura), ${out.calles.length} calles, ${out.verde.length} jardines, ${out.arboles.length} árboles, ${out.costa.length} costas, ${out.bosque?.length ?? 0} bosques, ajuste ${err.toFixed(2)} m, ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
}
