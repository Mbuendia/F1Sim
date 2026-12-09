// LU6 — Farolas en los circuitos de noche (Sprint 18). Decisiones del grill: cada 30 m a los dos lados, menos en calidad
// baja, solo en los 6 circuitos de noche; sin tocar puentes ni edificios; capturas de antes y después por circuito.
// Contrato escrito el 09/12/2026 en el modo seguido que pide el usuario («quiero que hagas lo que falta del sprint de una
// sola vez»):
//  1. Solo en los 6 circuitos de noche, con el estilo de cada uno (urbana en Las Vegas, Singapur y Yeda; torre en Baréin,
//     Lusail y Yas Marina); en los demás, ninguna.
//  2. Calidad alta y media: cada 30 m a los dos lados (separación mediana de 27 a 33 m en cada lado y una farola en el 60 %
//     o más de los puntos de cada lado); calidad baja: la mitad o menos.
//  3. Ninguna dentro de un puente, un edificio o un monumento, en el pit lane, en el agua ni en la pista; los puentes y los
//     edificios, sin cambios.
//  4. Siguen en verde las comprobaciones de antes (CK2 a CK4, escenario 3D, PF8: se pasan sus módulos); escenario + kit +
//     farolas, 250 llamadas de dibujo o menos.
//  5. Capturas de antes y después por circuito en docs/lu6/.
//  6. [Añadido el 09/12/2026 tras la revisión del usuario, en modo seguido] En los 6 circuitos y en las tres calidades,
//     también bajo los puentes y frente a los boxes, ningún punto del asfalto (cada 2 m a lo largo y 5 a lo ancho) se queda
//     con menos de la mitad de la luz típica de su pista.
// Supuestos (en el panel): una pareja enfrentada cada 30 m; en calidad baja, un lado cada 30 m, alternando; la urbana justo
// detrás del muro con el brazo sobre la pista; la torre, 4 m detrás del muro; los puntos donde no cabe se saltan.
import { readFileSync, existsSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const pngWidth = f => { if (!existsSync(f)) return 0; const b = readFileSync(f); return b.subarray(1, 4).toString() === 'PNG' ? b.readUInt32BE(16) : 0; };
const NIGHT = ['las-vegas', 'marina-bay', 'jeddah', 'bahrain', 'lusail', 'yas-marina'];
// Huella de los puentes y de los edificios reales dibujados, medida el 09/12/2026 antes de LU6 (scratch/lu6/baseline.mjs).
const BEFORE = {
  'las-vegas': { bridges: 11, bfp: 51134, real: 203, rfp: 844435 },
  'marina-bay': { bridges: 16, bfp: 56783, real: 77, rfp: 194755 },
  jeddah: { bridges: 4, bfp: 18038, real: 7, rfp: 32234 },
  bahrain: { bridges: 1, bfp: 4043, real: 135, rfp: 432072 },
  lusail: { bridges: 1, bfp: 4636, real: 107, rfp: 384278 },
  'yas-marina': { bridges: 9, bfp: 47684, real: 96, rfp: 382074 },
};
/** Puntos del asfalto: cada 2 m a lo largo del eje y 5 a lo ancho (del 5 % al 95 % del ancho). */
const asphalt = track => {
  const pts = track.points, n = pts.length, lap = track.lapLengthMeters || n * 2, stride = Math.max(1, Math.round(2 / (lap / n))), half = (track.trackWidthMeters || 12) / 2, out = [];
  for (let i = 0; i < n; i += stride) {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n], tx = b.x - a.x, ty = b.y - a.y, l = Math.hypot(tx, ty) || 1, nx = -ty / l, ny = tx / l;
    for (const f of [-0.9, -0.45, 0, 0.45, 0.9]) out.push({ x: pts[i].x + nx * f * half, y: pts[i].y + ny * f * half });
  }
  return out;
};
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };
const inRect = (p, it, m = 0) => { const dx = p.x - it.x, dy = p.y - it.y, c = Math.cos(it.heading), s = Math.sin(it.heading); return Math.abs(dx * c + dy * s) < it.length / 2 + m && Math.abs(-dx * s + dy * c) < it.width / 2 + m; };
const inPoly = (p, poly) => { let inside = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside; } return inside; };

export default async function run({ server, assert, test }) {
  if (!existsSync('src/scene3d/lampSpecs.ts') || !existsSync('src/scene3d/nightLights.ts')) {
    assert(false, 'LU6: existen src/scene3d/lampSpecs.ts y src/scene3d/nightLights.ts', 'faltan');
    return;
  }
  const { NIGHT_LAMP_STYLE, lampHead } = await server.ssrLoadModule('/src/scene3d/lampSpecs.ts');
  const { NightLights } = await server.ssrLoadModule('/src/scene3d/nightLights.ts');
  const { kitPlacementFor, kitGroups, realBuildingsClearOfKit } = await server.ssrLoadModule('/src/scene3d/kitPlacement.ts');
  const { sceneryFor } = await server.ssrLoadModule('/src/scene3d/scenery.ts');
  const { planInstances } = await server.ssrLoadModule('/src/scene3d/instancing.ts');
  const { getPitLaneGeometry } = await server.ssrLoadModule('/src/utils/pitLaneGeometry.ts');
  const { RaceSimulation } = await server.ssrLoadModule('/src/simulation/RaceSimulation.ts');
  const { OFFICIAL_CIRCUITS } = await server.ssrLoadModule('/src/data/circuits.ts');
  const ids = Object.keys(OFFICIAL_CIRCUITS);
  const tracks = Object.fromEntries(ids.map(id => [id, new RaceSimulation(id).activeTrack]));
  const plans = Object.fromEntries(ids.map(id => [id, kitPlacementFor(tracks[id], id)]));
  const lampsOf = plan => plan.pieces.filter(p => p.piece === 'poste_luz');
  const drawn = group => { const out = []; group.traverse(o => { if (o.isMesh || o.isPoints || o.isLine || o.isSprite) out.push(o); }); return out; };
  /** Distancia al eje con una rejilla de 20 m (el eje entero por cada farola es demasiado lento). */
  const grids = new Map();
  const axis = (track, p) => {
    let g = grids.get(track);
    if (!g) { g = new Map(); track.points.forEach((q, i) => { const k = `${Math.floor(q.x / 20)},${Math.floor(q.y / 20)}`; (g.get(k) ?? g.set(k, []).get(k)).push(i); }); grids.set(track, g); }
    const cx = Math.floor(p.x / 20), cy = Math.floor(p.y / 20);
    let best = Infinity;
    for (let x = cx - 2; x <= cx + 2; x++) for (let y = cy - 2; y <= cy + 2; y++) for (const i of g.get(`${x},${y}`) ?? []) best = Math.min(best, Math.hypot(track.points[i].x - p.x, track.points[i].y - p.y));
    return best;
  };

  await test('LU6.1: solo en los 6 circuitos de noche, con el estilo de cada uno', () => {
    const bad = [];
    for (const id of ids) {
      const list = lampsOf(plans[id]);
      if (NIGHT.includes(id)) { if (!list.length || list.some(p => p.lamp !== NIGHT_LAMP_STYLE[id])) bad.push({ id, n: list.length, styles: [...new Set(list.map(p => p.lamp))] }); }
      else if (list.length) bad.push({ id, n: list.length });
    }
    assert(bad.length === 0, 'LU6: farola urbana en Las Vegas, Singapur y Yeda, torre de focos en Baréin, Lusail y Yas Marina, y ninguna en los otros 17 circuitos', JSON.stringify(bad));
  });

  await test('LU6.2: cada 30 m a los dos lados; en calidad baja, la mitad o menos', () => {
    const bad = [], seen = {};
    for (const id of NIGHT) {
      const lap = tracks[id].lapLengthMeters, slots = Math.floor(lap / 30);
      const high = lampsOf(plans[id]);
      for (const quality of ['alto', 'medio']) {
        const list = quality === 'alto' ? high : lampsOf(kitPlacementFor(tracks[id], id, { quality }));
        for (const side of [1, -1]) {
          const ts = list.filter(p => p.side === side).map(p => p.t).sort((a, b) => a - b);
          const gaps = ts.map((t, k) => (((ts[(k + 1) % ts.length] - t) % 1 + 1) % 1) * lap);
          const m = median(gaps);
          seen[`${id}|${quality}|${side}`] = { n: ts.length, slots, median: +m.toFixed(1) };
          if (m < 27 || m > 33 || ts.length < 0.6 * slots) bad.push({ id, quality, side, n: ts.length, need: Math.ceil(0.6 * slots), median: +m.toFixed(1) });
        }
      }
      const low = lampsOf(kitPlacementFor(tracks[id], id, { quality: 'bajo' })).length;
      seen[`${id}|bajo`] = { low, high: high.length };
      if (low > high.length / 2 || low === 0) bad.push({ id, quality: 'bajo', low, high: high.length });
    }
    assert(bad.length === 0, 'LU6: en calidad alta y media, una farola cada 30 m (mediana de 27 a 33 m) en el 60 % o más de los puntos de cada lado; en calidad baja, la mitad o menos',
      JSON.stringify(bad.length ? bad.slice(0, 8) : Object.fromEntries(Object.entries(seen).filter(([k]) => k.includes('|alto|1') || k.includes('bajo')))));
  });

  await test('LU6.3: ninguna en un puente, un edificio, un monumento, el pit lane, el agua o la pista; puentes y edificios, igual', () => {
    const bad = [], changed = [];
    for (const id of NIGHT) {
      const track = tracks[id], scene = sceneryFor(track, id), half = track.trackWidthMeters / 2;
      const bridges = scene.items.filter(it => it.kind === 'bridge');
      const monuments = scene.items.filter(it => it.kind !== 'bridge' && it.kind !== 'yacht');
      const pit = getPitLaneGeometry(track), pitPts = [...pit.fastLane, ...pit.walls.flat()];
      for (const p of lampsOf(plans[id])) {
        const head = lampHead(p);
        const why = [];
        if (axis(track, p) < half + 0.5) why.push('pista');
        if (bridges.some(b => inRect(p, b, 1) || inRect(head, b, 1))) why.push('puente');
        if (monuments.some(it => inRect(p, it))) why.push('monumento');
        if ((scene.realBuildings ?? []).some(b => inPoly(p, b.points))) why.push('edificio');
        if (pitPts.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 2.5)) why.push('pit lane');
        if (scene.water.some(poly => inPoly(p, poly))) why.push('agua');
        if (why.length) bad.push({ id, x: p.x, y: p.y, why });
      }
      const real = realBuildingsClearOfKit(plans[id], scene.realBuildings ?? []);
      const now = { bridges: bridges.length, bfp: bridges.reduce((s, b) => s + Math.round(b.x) + Math.round(b.y) * 3 + Math.round(b.length * 10) + Math.round(b.width * 10), 0),
        real: real.length, rfp: real.reduce((s, b) => s + b.points.length + Math.round(b.points[0].x) + Math.round(b.points[0].y) * 3, 0) };
      if (JSON.stringify(now) !== JSON.stringify(BEFORE[id])) changed.push({ id, now, before: BEFORE[id] });
    }
    assert(bad.length === 0 && changed.length === 0, 'LU6: ninguna farola (ni la cabeza de la urbana) en un puente, ni en un edificio, un monumento, el pit lane, el agua o la pista; puentes y edificios como antes',
      JSON.stringify({ bad: bad.slice(0, 6), total: bad.length, changed }));
  });

  await test('LU6.4: escenario + kit + farolas en 250 llamadas de dibujo o menos', () => {
    const budget = JSON.parse(readFileSync('docs/perf/presupuesto.json', 'utf8'));
    const prims = model => { const p = `public/models/scenery/${model}.glb`; if (!existsSync(p)) return 1; const b = readFileSync(p); const j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')); return Math.max(1, j.meshes.reduce((s, m) => s + m.primitives.length, 0)); };
    let worst = { id: '', calls: 0 };
    for (const id of ids) {
      const plan = planInstances(sceneryFor(tracks[id], id).items), list = lampsOf(plans[id]);
      // El grupo «poste_luz» del kit ya no lo pinta buildKit: lo cambian las llamadas de las farolas.
      const lampCalls = list.length ? drawn(new NightLights(list, NIGHT_LAMP_STYLE[id]).group).length : 0;
      const calls = plan.groups.reduce((s, g) => s + prims(g.model), 0) + plan.singles.reduce((s, it) => s + prims(it.model), 0) + kitGroups(plans[id]).length - (list.length ? 1 : 0) + lampCalls;
      if (calls > worst.calls) worst = { id, calls };
    }
    const kit = src('src/scene3d/kitMeshes.ts'), scene = src('src/scene3d/RaceScene3D.ts');
    const wired = kit.includes("'poste_luz'") && /new NightLights\(/.test(scene) && /\.setNight\(night\)/.test(scene);
    assert(budget.limits.sceneryDrawCallsPerCircuit === 250 && worst.calls <= 250 && wired, 'LU6: escenario, kit y farolas dentro de 250 llamadas de dibujo en el peor circuito (sin subir el límite); el kit ya no pinta el poste viejo y la escena 3D pone las farolas nuevas',
      JSON.stringify({ worst, wired }));
  });

  await test('LU6.5: capturas de antes y después por circuito', () => {
    const missing = [];
    for (const when of ['antes', 'despues']) for (const id of NIGHT) for (const cam of ['persecucion', 'helicoptero']) {
      const f = `docs/lu6/${when}/${id}-${cam}.png`;
      if (pngWidth(f) < 1000) missing.push(f);
    }
    assert(missing.length === 0, 'LU6: capturas de antes y después de los 6 circuitos de noche (persecución y helicóptero) en docs/lu6/', JSON.stringify(missing.slice(0, 6)));
  });

  await test('LU6.6: toda la pista con luz en los 6 circuitos y en las tres calidades, también bajo los puentes y frente a los boxes', async () => {
    if (!existsSync('src/scene3d/lampGround.ts')) { assert(false, 'LU6: existe src/scene3d/lampGround.ts (la luz de las farolas sobre el suelo)', 'falta'); return; }
    const { groundLightAt } = await server.ssrLoadModule('/src/scene3d/lampGround.ts');
    const bad = [];
    for (const id of NIGHT) for (const quality of ['alto', 'medio', 'bajo']) {
      const track = tracks[id], list = kitPlacementFor(track, id, { quality }).pieces.filter(p => p.piece === 'poste_luz');
      const nl = new NightLights(list, NIGHT_LAMP_STYLE[id], track);
      const on = nl.ground ? asphalt(track).map(p => groundLightAt(nl.ground, p.x, p.y)) : [0], typical = median(on), low = Math.min(...on);
      if (!nl.ground || !(typical > 0) || low < 0.5 * typical) bad.push({ id, quality, low: typical ? +(low / typical).toFixed(2) : null });
      nl.dispose();
    }
    assert(bad.length === 0, 'LU6: de noche toda la pista tiene luz en los 6 circuitos y en las tres calidades: ningún punto del asfalto (cada 2 m, 5 a lo ancho), ni bajo los puentes ni frente a los boxes, con menos de la mitad de la luz típica de su pista', JSON.stringify(bad));
  });
}
