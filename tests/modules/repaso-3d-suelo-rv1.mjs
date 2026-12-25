// RV1 — Repaso del 3D, primera tanda: el suelo (punto 4 del contrato de repaso-3d-rv1, aprobado por el usuario el 23/12/2026,
// «Aplica los arreglos»). Va aparte porque preparar el suelo de los circuitos con cuestas lleva medio minuto.
//  4. Suelo: la franja junto a la pista es del color del suelo de alrededor en los 23 circuitos; arena en Baréin, Lusail y
//     Yas Marina, duna en Zandvoort y hierba en los parques de Melbourne y Montreal; el mapa 2D no cambia.
import { createHash } from 'node:crypto';
import * as THREE from 'three';

const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts'), { OFFICIAL_CIRCUITS } = await load('/src/data/circuits.ts');
  const { buildGround } = await load('/src/scene3d/RaceScene3D.ts'), scenery = await load('/src/scene3d/scenery.ts'), { getTrackLayers } = await load('/src/renderer/trackLayers.ts');
  const ids = Object.keys(OFFICIAL_CIRCUITS), trackOf = id => new RaceSimulation(id).activeTrack;
  assert(ids.length === 23, 'RV1: se comprueban los 23 circuitos', String(ids.length));

  await test('RV1.4: el suelo de cada circuito', () => {
    // Solo el suelo: sin escapatorias.
    const bare = { circuitId: '', pieces: [], runoff: [], strips: [], stadium: null }, lum = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, bad = {}, tones = {}, map = createHash('sha1');
    for (const id of ids) {
      const track = trackOf(id), sc = scenery.sceneryFor(track, id);
      map.update(JSON.stringify(getTrackLayers(track, id).shapes.map(s => [s.color, s.width ?? 0, s.points.length])));
      const root = buildGround(track, id, sc.infield, sc.water, sc.street, bare, []), meshes = []; root.traverse(o => { if (o.isMesh) meshes.push(o); }); meshes.sort((a, b) => a.renderOrder - b.renderOrder);
      // El color que queda encima en cada punto: el del último triángulo pintado que lo cubre.
      const half = (track.trackWidthMeters || 12) / 2, n = track.points.length, near = [], far = [], pts = [], colors = [];
      // En las rectas: de cada cuarentavo de vuelta, su punto más recto; y de ellos, la mitad más recta.
      const turn = i => { let s = 0; for (let j = -8; j < 8; j++) s += Math.abs(wrap(track.points[(i + j + 1 + n) % n].angle - track.points[(i + j + n) % n].angle)); return s; }, straight = Array.from({ length: 40 }, (_, k) => { let best = 0, how = Infinity; for (let i = Math.floor(k * n / 40); i < Math.floor((k + 1) * n / 40); i++) { const s = turn(i); if (s < how) { how = s; best = i; } } return { i: best, how }; }).sort((a, b) => a.how - b.how).slice(0, 20);
      for (const { i } of straight) { const p = track.points[i]; for (const side of [1, -1]) for (const [d, list] of [[half + 17, near], [half + 26, far]]) { const q = { x: p.x + Math.cos(p.angle + Math.PI / 2) * d * side, y: p.y + Math.sin(p.angle + Math.PI / 2) * d * side }; list.push(pts.push(q) - 1); } }
      const cells = new Map(), cell = (gx, gy) => (gx + 2000) * 8192 + gy + 2000; pts.forEach((p, i) => { const key = cell(Math.floor(p.x / 100), Math.floor(p.y / 100)); if (cells.has(key)) cells.get(key).push(i); else cells.set(key, [i]); });
      const all = pts.map((_, j) => j), x = [0, 0, 0], y = [0, 0, 0];
      for (const m of meshes) {
        const pos = m.geometry.attributes.position, col = m.geometry.attributes.color, index = m.geometry.index, count = index ? index.count : pos.count; if (!col) continue;
        const paint = (list, a) => { for (const j of list) { const p = pts[j], s1 = (x[1] - x[0]) * (p.y - y[0]) - (y[1] - y[0]) * (p.x - x[0]), s2 = (x[2] - x[1]) * (p.y - y[1]) - (y[2] - y[1]) * (p.x - x[1]), s3 = (x[0] - x[2]) * (p.y - y[2]) - (y[0] - y[2]) * (p.x - x[2]); if ((s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0)) colors[j] = { r: col.getX(a), g: col.getY(a), b: col.getZ(a) }; } };
        for (let i = 0; i < count; i += 3) {
          for (let k = 0; k < 3; k++) { const v = index ? index.getX(i + k) : i + k; x[k] = pos.getX(v); y[k] = pos.getZ(v); }
          const x0 = Math.floor(Math.min(x[0], x[1], x[2]) / 100), x1 = Math.floor(Math.max(x[0], x[1], x[2]) / 100), y0 = Math.floor(Math.min(y[0], y[1], y[2]) / 100), y1 = Math.floor(Math.max(y[0], y[1], y[2]) / 100), a = index ? index.getX(i) : i;
          if ((x1 - x0 + 1) * (y1 - y0 + 1) > 60) paint(all, a); else for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) { const list = cells.get(cell(gx, gy)); if (list) paint(list, a); }
        }
      }
      // Sin contar los puntos que caen en el agua (el lago de Melbourne, el río de Montreal).
      const wet = c => !c || c.b > c.g * 1.5, dry = near.map((_, k) => k).filter(k => !wet(colors[near[k]]) && !wet(colors[far[k]]));
      const mid = list => { const v = dry.map(k => colors[list[k]]).sort((a, b) => lum(a) - lum(b)); return v[v.length >> 1] ?? { r: 0, g: 0, b: 0 }; };
      const a = mid(near), b = mid(far), ratio = Math.max(lum(a), lum(b)) / Math.max(1e-6, Math.min(lum(a), lum(b))); if (ratio > 1.5) bad[id] = +ratio.toFixed(1);
      const hsl = {}; new THREE.Color(b.r, b.g, b.b).getHSL(hsl); tones[id] = { tono: Math.round(hsl.h * 360), fuerza: +hsl.s.toFixed(2) };
    }
    assert(Object.keys(bad).length === 0, 'RV1: la franja de 20 m a cada lado de la pista es del color del suelo de alrededor (1,5 veces más claro u oscuro como mucho) en los 23 circuitos', JSON.stringify(bad));
    const between = (id, a, b) => tones[id].fuerza > 0.12 && tones[id].tono >= a && tones[id].tono <= b;
    assert(['bahrain', 'lusail', 'yas-marina'].every(id => between(id, 28, 48)) && between('zandvoort', 36, 70) && ['melbourne', 'montreal'].every(id => between(id, 75, 140)), 'RV1: arena en Baréin, Lusail y Yas Marina, duna en Zandvoort y hierba en los parques de Melbourne y Montreal', JSON.stringify(Object.fromEntries(['bahrain', 'lusail', 'yas-marina', 'zandvoort', 'melbourne', 'montreal'].map(id => [id, tones[id]]))));
    const mapPrint = map.digest('hex').slice(0, 12);
    assert(mapPrint === '2cbf0f2ac9b8', 'RV1: el mapa 2D no cambia de colores (su huella)', mapPrint);
  });
}
