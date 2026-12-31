// [GS1] Lo que se ve al mirar cada garaje desde el carril, en el suelo y el mundo que monta el juego. Lo usan los tres módulos garajes-suelo-*:
// montar los 23 circuitos lleva más de lo que dura un módulo, así que cada uno mira un tercio.
//  1. Desde delante de cada garaje no se ve hierba, grava ni arena en su suelo ni entre su puerta y el carril (o en los primeros 5 m, si el
//     carril no queda delante). La junta entre el suelo y la solera se mira más de cerca: ahí quedaban rendijas de 3 cm.
//  2. La solera no se monta en el carril ni en la pista: medio metro como mucho.
//  3. Ningún garaje sale plegado sobre sí mismo: sus paredes no se cruzan y el fondo mide al menos 1 m de ancho.
//  4. Los diez equipos tienen al menos un garaje de su color.
//  5. Tampoco se ve agua en el suelo de ningún garaje ni delante de su puerta: las balsas del mapa no pasan por los boxes.
import * as THREE from 'three';

const inside = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i].y > y) !== (P[j].y > y) && x < (P[j].x - P[i].x) * (y - P[i].y) / (P[j].y - P[i].y) + P[i].x) c = !c; return c; };
const same = (p, q) => Math.hypot(p.x - q.x, p.y - q.y) < 1e-6;
const toPath = (x, y, F) => { let m = Infinity; for (let i = 1; i < F.length; i++) { const o = F[i - 1], ux = F[i].x - o.x, uy = F[i].y - o.y, t = Math.max(0, Math.min(1, ((x - o.x) * ux + (y - o.y) * uy) / (ux * ux + uy * uy || 1))); m = Math.min(m, Math.hypot(o.x + ux * t - x, o.y + uy * t - y)); } return m; };
/** Desde dónde se mira (m delante de la puerta y de alto), la rejilla de rayos y hasta dónde llega el suelo que cuenta (m). */
const EYE = { out: 6.5, up: 2.6 }, RAYS = { across: 72, down: 26, seam: 32 }, DEEP = 9.5, REACH = 26, FREE = 5;

const tone = c => { const q = new THREE.Color(c); return [q.r, q.g, q.b]; }, is = (col, i, c) => Math.abs(col.getX(i) - c[0]) + Math.abs(col.getY(i) - c[1]) + Math.abs(col.getZ(i) - c[2]) < 0.012, SLAB = tone('#7f8286'), FLOOR = tone('#9a9da0');

export async function garagesCheck({ server, assert, test }, ids) {
  const load = path => server.ssrLoadModule(path);
  const { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts'), { sceneryFor } = await load('/src/scene3d/scenery.ts'), { kitPlacementFor, drawnScenery } = await load('/src/scene3d/kitPlacement.ts'), { hasWorld } = await load('/src/scene3d/world/data.ts');
  const { getPitLaneGeometry } = await load('/src/utils/pitLaneGeometry.ts'), { buildGround } = await load('/src/scene3d/RaceScene3D.ts'), { reliefFor } = await load('/src/scene3d/relief.ts'), { buildWorld } = await load('/src/scene3d/world/build.ts');
  const { kindOf, KIND } = await load('/src/scene3d/world/groundShader.ts'), { circuitCharacter } = await load('/src/scene3d/world/character.ts');
  const soft = new Set([KIND.hierba, KIND.grava, KIND.arena]), seen = [], over = [], folded = [], missing = [], wet = []; let garages = 0;

  const look = id => {
    const track = new RaceSimulation(id).activeTrack, sc = sceneryFor(track, id), harbour = circuitCharacter(id).pit.harbour === true, kit = harbour ? null : kitPlacementFor(track, id, { quality: 'alto' }), pit = getPitLaneGeometry(track), relief = reliefFor(id);
    const root = buildGround(track, id, sc.infield, sc.water, sc.street, kit, sc.escapes ?? [], drawnScenery(kit, sc), hasWorld(id) && !harbour ? sc.pitBuilding : null), built = buildWorld({ id, level: 'alto', track }), G = built.world.garages, all = built.world.solids;
    built.group.updateMatrixWorld(true); root.updateMatrixWorld(true); garages += G.length;
    // La planta de cada garaje: dos esquinas de la puerta y dos del fondo (en los sólidos va seguida de su voladizo).
    const plans = all.filter((o, i) => o.kind === 'boxes' && all[i + 1]?.kind === 'boxes' && same(o.points[0], all[i + 1].points[0]) && same(o.points[1], all[i + 1].points[1])).map(o => o.points);
    if (plans.length !== G.length) throw new Error(`${id}: ${plans.length} plantas y ${G.length} garajes`);
    const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x), bent = plans.flatMap(([a, b, c, d], k) => { const s = Math.sign(cross(a, b, c)); return [cross(a, b, c), cross(b, c, d), cross(c, d, a), cross(d, a, b)].some(v => v * s <= 0) || Math.hypot(c.x - d.x, c.y - d.y) < 1 ? [k] : []; });
    if (bent.length) folded.push(`${id} ${bent.join(',')}`);

    const face = [plans[0][0], ...G.flatMap((g, k) => [{ x: g.x, y: g.y }, plans[k][1]])], key = (i, j) => i * 100003 + j, near = new Set(), grid = new Map(), flat = new Map(), pond = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); let order = 0;
    for (const p of face) for (let i = -30; i <= 30; i++) for (let j = -30; j <= 30; j++) near.add(key(Math.floor(p.x) + i, Math.floor(p.y) + j));
    const X = face.map(p => p.x), Y = face.map(p => p.y), box = [Math.min(...X) - 32, Math.min(...Y) - 32, Math.max(...X) + 32, Math.max(...Y) + 32];
    const add = (mesh, ground, water = false) => {
      const p = mesh.geometry.attributes.position, col = mesh.geometry.attributes.color, ix = mesh.geometry.index, n = ix ? ix.count : p.count, into = water ? pond : ground && !relief ? flat : grid;
      for (let k = 0; k + 2 < n; k += 3) {
        const q = [0, 1, 2].map(j => (ix ? ix.getX(k + j) : k + j)); [a, b, c].forEach((v, j) => v.fromBufferAttribute(p, q[j]).applyMatrix4(mesh.matrixWorld));
        const x0 = Math.min(a.x, b.x, c.x), x1 = Math.max(a.x, b.x, c.x), y0 = Math.min(a.z, b.z, c.z), y1 = Math.max(a.z, b.z, c.z); if (x1 < box[0] || x0 > box[2] || y1 < box[1] || y0 > box[3]) continue;
        const t = { a: a.toArray(), e: [b.x - a.x, b.y - a.y, b.z - a.z], f: [c.x - a.x, c.y - a.y, c.z - a.z], kind: ground && col ? kindOf(col.getX(q[0]), col.getY(q[0]), col.getZ(q[0])) : -1, ground, order: order++, low: Math.min(a.y, b.y, c.y) - 1e-3, high: Math.max(a.y, b.y, c.y) + 1e-3, skin: ground || !col ? 0 : is(col, q[0], FLOOR) ? 1 : is(col, q[0], SLAB) ? 2 : 0 };
        for (let i = Math.floor(Math.max(x0, box[0])); i <= Math.min(x1, box[2]); i++) for (let j = Math.floor(Math.max(y0, box[1])); j <= Math.min(y1, box[3]); j++) { const h = key(i, j); if (!near.has(h)) continue; const list = into.get(h); if (list) list.push(t); else into.set(h, [t]); }
      }
    };
    const boxes = []; root.traverse(o => { if (o.isMesh) add(o, true); });
    built.group.traverse(o => { if (o.name === 'mundo-boxes') o.traverse(m => { if (m.isMesh && m.geometry.attributes.color) boxes.push(m.geometry.attributes); }); if (o.isMesh && /bahia/.test(o.name)) add(o, false, true); else if (o.isMesh && !o.isInstancedMesh && !o.material.transparent && !/tapiz/.test(o.name)) add(o, false); });

    /** Por dónde corta un rayo a un triángulo (m), o −1. */
    const hit = (t, o, d) => {
      const [ex, ey, ez] = t.e, [fx, fy, fz] = t.f, px = d[1] * fz - d[2] * fy, py = d[2] * fx - d[0] * fz, pz = d[0] * fy - d[1] * fx, det = ex * px + ey * py + ez * pz; if (Math.abs(det) < 1e-9) return -1;
      const s = [o[0] - t.a[0], o[1] - t.a[1], o[2] - t.a[2]], u = (s[0] * px + s[1] * py + s[2] * pz) / det; if (u < -1e-5 || u > 1 + 1e-5) return -1;
      const qx = s[1] * ez - s[2] * ey, qy = s[2] * ex - s[0] * ez, qz = s[0] * ey - s[1] * ex, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det; return v < -1e-5 || u + v > 1 + 1e-5 ? -1 : (fx * qx + fy * qy + fz * qz) / det;
    };
    const cast = (o, d, far, grid) => {
      let best = null, bt = far, x = Math.floor(o[0]), y = Math.floor(o[2]), at = 0; const sx = Math.sign(d[0]), sy = Math.sign(d[2]), dx = Math.abs(1 / d[0]), dy = Math.abs(1 / d[2]); let tx = (sx > 0 ? x + 1 - o[0] : o[0] - x) * dx, ty = (sy > 0 ? y + 1 - o[2] : o[2] - y) * dy;
      while (at < bt) { const top = o[1] + d[1] * at, foot = o[1] + d[1] * Math.min(tx, ty); for (const t of grid.get(key(x, y)) ?? []) { if (t.high < foot || t.low > top) continue; const h = hit(t, o, d); if (h > 0.05 && h < bt) { bt = h; best = t; } } if (tx < ty) { at = tx; tx += dx; x += sx; } else { at = ty; ty += dy; y += sy; } }
      return { at: bt, tri: best };
    };
    /** En los circuitos llanos el suelo va pintado a capas en el mismo plano: manda la última. */
    const painted = (x, y) => { let top = null; for (const t of flat.get(key(Math.floor(x), Math.floor(y))) ?? []) if ((!top || t.order > top.order) && hit(t, [x, 50, y], [0, -1, 0]) > 0) top = t; return top; };
    const ring = [...track.points, track.points[0]], wide = (track.trackWidthMeters || 12) / 2, area = pit.serviceArea ?? [], lane = (x, y) => (area.length > 2 && inside(x, y, area)) || toPath(x, y, pit.fastLane) < pit.fastLaneWidth / 2 || toPath(x, y, ring) < wide;
    const side = Math.sign((face[1].x - face[0].x) * Math.sin(G[0].facing) - (face[1].y - face[0].y) * Math.cos(G[0].facing));
    /** ¿Está el punto en el suelo de un garaje o entre su puerta y el carril (o la pista, donde se juntan)? Más allá de las dos puntas del edificio, no. */
    const between = (x, y) => {
      let m = Infinity, r = null; for (let i = 1; i < face.length; i++) { const p = face[i - 1], q = face[i], ux = q.x - p.x, uy = q.y - p.y, t = ((x - p.x) * ux + (y - p.y) * uy) / (ux * ux + uy * uy), k = Math.max(0, Math.min(1, t)), d = Math.hypot(p.x + ux * k - x, p.y + uy * k - y); if (d < m) { m = d; r = { end: (i === 1 && t < 0.02) || (i === face.length - 1 && t > 0.98), x: p.x + ux * k, y: p.y + uy * k, out: (ux * (y - p.y) - uy * (x - p.x)) * side > 0 }; } }
      if (r.end || m > REACH) return false; if (!r.out) return m < DEEP; const ux = (x - r.x) / m, uy = (y - r.y) / m;
      for (let d = 0; d <= m; d += 0.2) if (lane(r.x + ux * d, r.y + uy * d)) return false; if (m < FREE) return true; for (let d = m; d < REACH; d += 0.3) if (lane(r.x + ux * d, r.y + uy * d)) return true; return false;
    };
    G.forEach((g, k) => {
      const cs = Math.cos(g.facing), sn = Math.sin(g.facing), o = [g.x + cs * EYE.out, EYE.up, g.y + sn * EYE.out]; if (relief) o[1] = Math.max(relief.groundHeight(g.x, g.y) + EYE.up, relief.groundHeight(o[0], o[2]) + 1.6); let n = 0, damp = 0, where = '';
      const peek = (h, v) => {
        const L = Math.hypot(1, h, v), d = [(-cs - sn * h) / L, v / L, (-sn + cs * h) / L], far = relief ? 30 : -o[1] / d[1]; if (far > 30) return 0;
        const r = cast(o, d, far, grid), w = pond.size ? cast(o, d, r.at, pond) : null; if (w?.tri && between(o[0] + d[0] * w.at, o[2] + d[2] * w.at)) damp++; if (relief ? !r.tri?.ground : r.tri) return r.tri?.skin ?? 0;
        const x = o[0] + d[0] * r.at, y = o[2] + d[2] * r.at, t = relief ? r.tri : painted(x, y); if (t?.kind === KIND.agua && between(x, y)) damp++; if (t && soft.has(t.kind) && between(x, y)) { n++; where ||= `${x.toFixed(0)},${y.toFixed(0)}`; } return 0;
      };
      for (let i = 0; i < RAYS.across; i++) {
        const h = ((i + 0.5) / RAYS.across * 2 - 1) * 1.05, down = j => -(j + 0.5) / RAYS.down * 0.95 - 0.12; let last = 0;
        for (let j = 0; j < RAYS.down; j++) { const skin = peek(h, down(j)); if (last && skin && skin !== last) for (let q = 1; q < RAYS.seam; q++) peek(h, down(j - 1 + q / RAYS.seam)); last = skin; }
      }
      if (damp) wet.push(`${id} garaje ${k} (${damp} puntos)`);
      if (n) seen.push(`${id} garaje ${k} (${n} puntos, ${where})`);
    });

    // La solera, por su color; y los colores de los equipos.
    let worst = 0, onTrack = 0;
    const teams = pit.boxes.map(q => tone(q.team.color)), found = teams.map(() => false);
    for (const { position: p, color: col } of boxes) for (let i = 0; i < p.count; i++) { if (is(col, i, SLAB)) { const x = p.getX(i), y = p.getZ(i); worst = Math.max(worst, pit.fastLaneWidth / 2 - toPath(x, y, pit.fastLane)); onTrack = Math.max(onTrack, wide - toPath(x, y, ring)); } teams.forEach((c, k) => { if (!found[k] && is(col, i, c)) found[k] = true; }); }
    if (worst > 0.5 || onTrack > 0.5) over.push(`${id}: ${worst.toFixed(2)} m dentro del carril, ${onTrack.toFixed(2)} m dentro de la pista`); const none = pit.boxes.filter((_, k) => !found[k]).map(q => q.team.name); if (none.length) missing.push(`${id}: ${none.join(', ')}`);
    built.dispose();
  };

  await test(`GS1: ${ids.join(', ')}`, () => {
    for (const id of ids) look(id); const places = new Set(seen.map(s => s.split(' ')[0]));
    assert(garages > ids.length * 20, 'GS1: hay garajes que mirar', String(garages));
    assert(!seen.length, 'GS1.1: desde el carril no se ve hierba, grava ni arena en el suelo de ningún garaje ni entre su puerta y el carril', `${seen.length} garajes de ${places.size} circuitos: ${[...places].map(q => seen.find(s => s.startsWith(q))).join(' · ')}`);
    assert(!over.length, 'GS1.2: la solera no se monta en el carril ni pisa la pista', over.join(' · '));
    assert(!folded.length, 'GS1.3: ningún garaje sale plegado sobre sí mismo', folded.join(' · '));
    assert(!missing.length, 'GS1.4: cada equipo tiene un garaje de su color', missing.join(' · '));
    assert(!wet.length, 'GS1.5: no se ve agua en el suelo de ningún garaje ni delante de su puerta', wet.join(' · '));
  });
}
