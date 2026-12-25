// MC — El mundo de cada circuito (la «opción 2» de la muestra, en los 23 circuitos y con aspecto propio en cada uno).
// Contrato acordado con el usuario el 24/12/2026 (propuesta y tabla de circuitos en docs/design/mundo-mc.md).
//  MC1. Carácter propio: cada circuito tiene su ficha (circuitCharacter) con su edificio de boxes, fachadas, suelo, plantas, luz,
//       asfalto y público. No hay dos edificios de boxes iguales y dos circuitos cualesquiera comparten como mucho la mitad de los rasgos.
//       Cada uno enseña al menos tres sitios reconocibles, con su fuente pública (OpenStreetMap, Wikimedia Commons o Wikipedia).
//  MC2. Nada estorba: ni edificios, ni gradas, ni árboles, ni farolas sobre la pista, el carril de boxes o la zona de trabajo. En los
//       circuitos de ciudad no queda tierra ni césped a menos de 15 m de la pista, salvo jardines de verdad (con su fuente).
//  MC3. Cámaras de TV: el coche queda tapado como mucho en el 5 % de la vuelta en cada circuito (los túneles no cuentan), con las mismas
//       cámaras en las tres calidades.
//  MC4. Boxes: nada sólido cruza el carril de punta a punta; los garajes miran al carril, y en Mónaco además al puerto (el edificio da la
//       espalda a la recta); entrada y salida llevan raya, flechas y cartel, y el cartel de entrada se ve desde la pista 60 m antes.
//  MC5. Paradas: el código que para los coches no cambia, y alrededor de cada cajón hay sitio libre para el coche y sus mecánicos.
//       (La parada en sí la siguen vigilando repaso-3d-rv2, double-stack, pit-stop y los demás módulos de boxes, sin tocarlos.)
//  MC6. Lluvia: mojar la pista solo mueve valores; no prepara materiales nuevos, que es lo que hoy congela la imagen.
//  MC7. Coste: en calidad alta, 450 llamadas de dibujo y 3,5 millones de triángulos como mucho; en media y baja, 250 llamadas (el límite de
//       siempre) y 1,2 y 0,5 millones. Cada circuito descarga solo lo suyo: 400 KB como mucho, más 2.500 KB comunes a todos.
//  Nada más cambia: ni menús, ni coches, ni liveries, ni el motor de carrera. De eso responden los módulos que ya existen
//  (race-split-pf5, repaso-3d-rv2, double-stack, pit-stop, los de liveries…), que tienen que seguir en verde sin tocarlos.
import { existsSync, statSync } from 'node:fs';

const CITY = ['monaco', 'baku', 'marina-bay', 'las-vegas', 'jeddah'], LEVELS = ['alto', 'medio', 'bajo'];
const MAX_HIDDEN = 5, MAX_CALLS = { alto: 450, medio: 250, bajo: 250 }, MAX_TRIANGLES = { alto: 3.5e6, medio: 1.2e6, bajo: 0.5e6 }, OWN_KB = 400, COMMON_KB = 2500;
const TRAITS = ['pit', 'facades', 'ground', 'plants', 'light', 'asphalt', 'crowd'];
const SOURCE = /openstreetmap\.org|commons\.wikimedia\.org|wikipedia\.org|^(way|relation|node)\/\d+$/;

const inside = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i].y > y) !== (P[j].y > y) && x < (P[j].x - P[i].x) * (y - P[i].y) / (P[j].y - P[i].y) + P[i].x) c = !c; return c; };
/** Tramos [u0, u1] del segmento a→b que quedan dentro del polígono. */
function spans(a, b, P) {
  const cuts = [0, 1], dx = b.x - a.x, dy = b.y - a.y;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const ex = P[i].x - P[j].x, ey = P[i].y - P[j].y, d = dx * ey - dy * ex; if (Math.abs(d) < 1e-9) continue; const u = ((P[j].x - a.x) * ey - (P[j].y - a.y) * ex) / d, v = ((P[j].x - a.x) * dy - (P[j].y - a.y) * dx) / d; if (u > 0 && u < 1 && v >= 0 && v <= 1) cuts.push(u); }
  cuts.sort((p, q) => p - q); const out = [];
  for (let i = 1; i < cuts.length; i++) { const m = (cuts[i] + cuts[i - 1]) / 2; if (cuts[i] - cuts[i - 1] > 1e-9 && inside(a.x + dx * m, a.y + dy * m, P)) out.push([cuts[i - 1], cuts[i]]); }
  return out;
}
/** ¿Algún cuerpo sólido corta la línea a→b (con alturas za y zb), entre los metros `from` y `to`? Devuelve el primero. */
function blocker(solids, a, za, b, zb, from, to) {
  const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  for (const s of solids) {
    if (Math.min(a.x, b.x) > s.box[2] || Math.max(a.x, b.x) < s.box[0] || Math.min(a.y, b.y) > s.box[3] || Math.max(a.y, b.y) < s.box[1]) continue;
    for (const [p, q] of spans(a, b, s.points)) { const u0 = Math.max(p, from / L), u1 = Math.min(q, to / L); if (u1 <= u0) continue; const h0 = za + (zb - za) * u0, h1 = za + (zb - za) * u1; if (Math.min(h0, h1) < s.z1 && Math.max(h0, h1) > s.z0) return s; }
  }
  return null;
}

export default async function run({ server, assert, test }) {
  const load = p => server.ssrLoadModule(p).catch(e => { if (existsSync(p.slice(1))) throw e; return {}; });
  const { OFFICIAL_CIRCUITS } = await load('/src/data/circuits.ts'), { getPitLaneGeometry } = await load('/src/utils/pitLaneGeometry.ts'), { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts');
  const { circuitCharacter } = await load('/src/scene3d/world/character.ts'), { worldPlan } = await load('/src/scene3d/world/plan.ts'), { buildWorld } = await load('/src/scene3d/world/build.ts');
  const { TV_MIN_SHOT_SEC, tvCamerasFor } = await load('/src/scene3d/cameras.ts'), { roadTunnelFor } = await load('/src/scene3d/roadTunnel.ts'), { reliefFor } = await load('/src/scene3d/relief.ts');
  const ids = Object.keys(OFFICIAL_CIRCUITS), tracks = Object.fromEntries(ids.map(id => [id, new RaceSimulation(id).activeTrack])), plans = {};
  const planOf = (id, level = 'alto') => { if (!worldPlan) throw new Error('falta src/scene3d/world/plan.ts (worldPlan)'); return (plans[`${id}:${level}`] ??= (() => { const p = worldPlan(tracks[id], id, level); for (const s of p.solids) { const xs = s.points.map(q => q.x), ys = s.points.map(q => q.y); s.box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; } return p; })()); };
  const near = (pts, x, y) => { let d = Infinity; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dy = b.y - a.y, u = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1))); d = Math.min(d, Math.hypot(x - a.x - dx * u, y - a.y - dy * u)); } return d; };
  const alarm = list => list.slice(0, 8).join(' · ') + (list.length > 8 ? ` · y ${list.length - 8} más` : '');

  await test('MC1: carácter propio', () => {
    assert(ids.length === 23, 'MC1: los 23 circuitos', String(ids.length));
    assert(typeof circuitCharacter === 'function', 'MC1: src/scene3d/world/character.ts da la ficha de cada circuito');
    const cards = Object.fromEntries(ids.map(id => [id, circuitCharacter(id)])), key = v => JSON.stringify(v);
    const lacking = ids.filter(id => !cards[id] || TRAITS.some(k => cards[id][k] === undefined));
    assert(!lacking.length, 'MC1: cada ficha tiene boxes, fachadas, suelo, plantas, luz, asfalto y público', alarm(lacking));
    const twins = [], alike = [];
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { const a = cards[ids[i]], b = cards[ids[j]]; if (key(a.pit) === key(b.pit)) twins.push(`${ids[i]} y ${ids[j]}`); const same = TRAITS.filter(k => key(a[k]) === key(b[k])); if (same.length > TRAITS.length / 2) alike.push(`${ids[i]} y ${ids[j]}: ${same.join(', ')}`); }
    assert(!twins.length, 'MC1: no hay dos edificios de boxes iguales', alarm(twins));
    assert(!alike.length, 'MC1: dos circuitos comparten como mucho la mitad de los rasgos', alarm(alike));
    const few = ids.filter(id => { const p = planOf(id).places ?? []; return new Set(p.map(q => q.name)).size < 3 || p.some(q => !SOURCE.test(q.source ?? '') || !Number.isFinite(q.x) || !Number.isFinite(q.y)); });
    assert(!few.length, 'MC1: al menos tres sitios reconocibles por circuito, puestos en el mapa y con fuente pública', alarm(few));
  });

  await test('MC2: nada estorba', () => {
    const over = [], soil = [];
    for (const id of ids) {
      const t = tracks[id], half = (t.trackWidthMeters || 12) / 2, pit = getPitLaneGeometry(t), plan = planOf(id), g = reliefFor(id), z = (x, y) => (g ? g.groundHeight(x, y) : 0);
      for (const s of plan.solids) {
        if (s.z0 > z(s.points[0].x, s.points[0].y) + 4.5) continue; // puentes y cubiertas: pasan por encima
        const edge = s.points.flatMap((p, i) => { const q = s.points[(i + 1) % s.points.length], n = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 4)); return Array.from({ length: n }, (_, k) => ({ x: p.x + (q.x - p.x) * k / n, y: p.y + (q.y - p.y) * k / n })); });
        const hit = edge.find(p => near(t.points, p.x, p.y) < half || near(pit.fastLane, p.x, p.y) < pit.fastLaneWidth / 2 || (s.kind !== 'boxes' && pit.serviceArea?.length > 2 && inside(p.x, p.y, pit.serviceArea)));
        if (hit) over.push(`${id}: ${s.kind} ${s.id}`);
      }
      if (CITY.includes(id)) { let bad = 0; for (let i = 0; i < t.points.length; i += 4) { const p = t.points[i], q = t.points[(i + 1) % t.points.length], a = Math.atan2(q.y - p.y, q.x - p.x); for (const side of [-1, 1]) for (const d of [3, 8, 15]) { const f = plan.surfaceAt(p.x - Math.sin(a) * side * (half + d), p.y + Math.cos(a) * side * (half + d)); if (['tierra', 'cesped', 'arena'].includes(f.kind) && !SOURCE.test(f.source ?? '')) bad++; } } if (bad) soil.push(`${id}: ${bad} puntos`); }
    }
    assert(!over.length, 'MC2: nada sólido sobre la pista, el carril de boxes ni la zona de trabajo', alarm(over));
    assert(!soil.length, 'MC2: en ciudad no queda tierra ni césped junto a la pista, salvo jardines con fuente', alarm(soil));
  });

  await test('MC3: cámaras de televisión', () => {
    const hidden = [], differ = [];
    for (const id of ids) {
      const t = tracks[id], lap = t.lapLengthMeters, plan = planOf(id), cams = tvCamerasFor(t, id), T = roadTunnelFor(id), g = reliefFor(id), z = (x, y) => (g ? g.groundHeight(x, y) : 0), n = t.points.length, step = Math.max(1, Math.round(n * 10 / lap)), speed = lap / 85;
      let cur = -1, since = -1e9, bad = 0, seen = 0;
      for (let k = 0; k < 2 * n; k += step) { const p = t.points[k % n], s = k * lap / n, time = s / speed, d = i => Math.hypot(cams[i].x - p.x, cams[i].y - p.y); let b = 0; for (let i = 1; i < cams.length; i++) if (d(i) < d(b)) b = i; if (cur < 0) { cur = b; since = time; } else if (b !== cur && time - since >= TV_MIN_SHOT_SEC && d(b) + 30 < d(cur)) { cur = b; since = time; }
        if (k < n) continue; const lt = (k % n) / n; if (T && lt > T.from && lt < T.to) continue; seen++; const c = cams[cur], L = d(cur), za = z(c.x, c.y) + c.z, zb = z(p.x, p.y) + 0.9; let block = blocker(plan.solids.filter(q => q.kind !== 'valla'), c, za, p, zb, 0.5, L - 3); for (let m = 4; !block && m < L - 4; m += 4) { const u = m / L; if (z(c.x + (p.x - c.x) * u, c.y + (p.y - c.y) * u) > za + (zb - za) * u) block = { id: 'terreno' }; } if (block) bad++; }
      const pct = 100 * bad / Math.max(1, seen); if (pct > MAX_HIDDEN) hidden.push(`${id} ${pct.toFixed(1)} %`);
      if (LEVELS.some(l => JSON.stringify(planOf(id, l).tv) !== JSON.stringify(cams))) differ.push(id);
    }
    assert(!hidden.length, `MC3: el coche tapado como mucho el ${MAX_HIDDEN} % de la vuelta en cada circuito`, alarm(hidden));
    assert(!differ.length, 'MC3: las mismas cámaras en las tres calidades', alarm(differ));
  });

  await test('MC4 y MC5: boxes', () => {
    const cut = [], turned = [], blind = [], tight = [];
    for (const id of ids) {
      const t = tracks[id], pit = getPitLaneGeometry(t), plan = planOf(id), g = reliefFor(id), z = (x, y) => (g ? g.groundHeight(x, y) : 0), F = pit.fastLane, solid = plan.solids;
      for (let i = 0; i < F.length - 1; i++) for (const h of [0.5, 1.1]) for (const o of [-1.3, 0, 1.3]) { const a = Math.atan2(F[i + 1].y - F[i].y, F[i + 1].x - F[i].x), m = p => ({ x: p.x - Math.sin(a) * o, y: p.y + Math.cos(a) * o }), L = Math.hypot(F[i + 1].x - F[i].x, F[i + 1].y - F[i].y), b = blocker(solid, m(F[i]), z(F[i].x, F[i].y) + h, m(F[i + 1]), z(F[i + 1].x, F[i + 1].y) + h, 0, L); if (b) { cut.push(`${id}: ${b.kind} ${b.id}`); i = F.length; break; } }
      const mid = pit.boxes[pit.boxes.length >> 1], i = F.reduce((b, p, k) => (Math.hypot(p.x - mid.center.x, p.y - mid.center.y) < Math.hypot(F[b].x - mid.center.x, F[b].y - mid.center.y) ? k : b), 0), q = F[Math.min(F.length - 1, i + 1)], w = F[Math.max(0, i - 1)], sideOf = p => Math.sign((q.x - w.x) * (p.y - F[i].y) - (q.y - w.y) * (p.x - F[i].x));
      const garage = plan.pitGarages?.[plan.pitGarages.length >> 1]; if (!garage || sideOf(garage) !== sideOf(mid.center) || (F[i].x - garage.x) * Math.cos(garage.facing) + (F[i].y - garage.y) * Math.sin(garage.facing) <= 0) turned.push(id);
      for (const end of ['entry', 'exit']) { const m = plan.pitMouths?.[end]; if (!m || !(m.line?.length >= 2) || !(m.arrows?.length >= 1) || !m.sign) blind.push(`${id}: falta la señal de ${end === 'entry' ? 'entrada' : 'salida'}`); }
      const sign = plan.pitMouths?.entry?.sign; if (sign) { const n = t.points.length, k0 = t.points.reduce((b, p, k) => (Math.hypot(p.x - F[0].x, p.y - F[0].y) < Math.hypot(t.points[b].x - F[0].x, t.points[b].y - F[0].y) ? k : b), 0), e = t.points[(k0 - Math.round(60 * n / t.lapLengthMeters) + n) % n], L = Math.hypot(sign.x - e.x, sign.y - e.y); const b = blocker(solid.filter(s => s.id !== sign.id && s.kind !== 'valla'), e, z(e.x, e.y) + 1, sign, sign.z, 1, L - 1); if (b) blind.push(`${id}: ${b.kind} ${b.id} tapa el cartel de entrada`); }
      for (const b of pit.boxes) { const c = Math.cos(b.angle), s = Math.sin(b.angle), corner = [[3.2, 1.6], [3.2, -1.6], [-3.2, -1.6], [-3.2, 1.6]].map(([u, v]) => ({ x: b.center.x + u * c - v * s, y: b.center.y + u * s + v * c })), h = z(b.center.x, b.center.y); const hit = solid.find(o => o.z0 < h + 2 && o.z1 > h + 0.3 && corner.some((p, k) => inside(p.x, p.y, o.points) || spans(p, corner[(k + 1) % 4], o.points).length)); if (hit) { tight.push(`${id}: ${hit.kind} ${hit.id} en el cajón de ${b.team.shortName}`); break; } }
    }
    assert(!cut.length, 'MC4: nada cruza el carril de boxes, de la entrada a la salida', alarm(cut));
    assert(!turned.length, 'MC4: los garajes están al lado de los cajones y miran al carril', alarm(turned));
    { const t = tracks.monaco, plan = planOf('monaco'), gar = plan.pitGarages[plan.pitGarages.length >> 1], sea = plan.places.find(p => /puerto/i.test(p.name)); assert(sea && (sea.x - gar.x) * Math.cos(gar.facing) + (sea.y - gar.y) * Math.sin(gar.facing) > 0 && near(t.points, gar.x, gar.y) < 30, 'MC4: en Mónaco los garajes miran al puerto y el edificio da la espalda a la recta'); }
    assert(!blind.length, 'MC4: entrada y salida con raya, flechas y cartel, y el de entrada visible 60 m antes', alarm(blind));
    assert(!tight.length, 'MC5: sitio libre para el coche y sus mecánicos en cada cajón', alarm(tight));
  });

  await test('MC6: lluvia sin parones', () => {
    assert(typeof buildWorld === 'function', 'MC6: src/scene3d/world/build.ts monta el mundo');
    const bad = [];
    for (const id of ['monaco', 'marina-bay', 'spa', 'suzuka']) {
      const w = buildWorld(planOf(id)), mats = new Set(); w.group.traverse(o => { for (const m of [o.material].flat()) if (m) mats.add(m); });
      const look = () => [...mats].map(m => `${m.uuid}|${m.version}|${m.customProgramCacheKey()}|${JSON.stringify(m.defines ?? {})}|${m.transparent}|${m.side}`).join('\n'), shown = () => { let n = 0; w.group.traverseVisible(o => { if (o.isMesh) n++; }); return n; };
      w.setWet(0); const dry = look(), n0 = shown(); w.setWet(1); if (look() !== dry) bad.push(`${id}: cambia el material`); if (shown() !== n0) bad.push(`${id}: aparecen mallas nuevas`); w.dispose?.();
    }
    assert(!bad.length, 'MC6: mojar la pista no prepara materiales ni mallas nuevas', alarm(bad));
  });

  await test('MC7: coste', () => {
    const heavy = [], big = [];
    for (const id of ids) for (const level of LEVELS) {
      const w = buildWorld(planOf(id, level)); let calls = 0, tri = 0;
      w.group.traverseVisible(o => { if (!o.isMesh && !o.isPoints && !o.isLine) return; calls += Array.isArray(o.material) ? Math.max(1, o.geometry.groups.length) : 1; if (o.isMesh) tri += (o.geometry.index?.count ?? o.geometry.attributes.position?.count ?? 0) / 3 * (o.isInstancedMesh ? o.count : 1); });
      if (calls > MAX_CALLS[level] || tri > MAX_TRIANGLES[level]) heavy.push(`${id} en ${level}: ${calls} llamadas, ${(tri / 1e6).toFixed(2)} M`); w.dispose?.();
    }
    for (const id of ids) { const kb = planOf(id).files.own.reduce((s, f) => s + statSync(`public/${f}`).size / 1024, 0); if (kb > OWN_KB) big.push(`${id} ${kb.toFixed(0)} KB`); }
    const common = new Set(ids.flatMap(id => planOf(id).files.common)), kb = [...common].reduce((s, f) => s + statSync(`public/${f}`).size / 1024, 0);
    assert(!heavy.length, 'MC7: llamadas de dibujo y triángulos dentro del límite en las tres calidades', alarm(heavy));
    assert(!big.length, `MC7: cada circuito descarga ${OWN_KB} KB suyos como mucho`, alarm(big));
    assert(kb <= COMMON_KB, `MC7: lo común a todos, ${COMMON_KB} KB como mucho`, `${kb.toFixed(0)} KB`);
  });

}
