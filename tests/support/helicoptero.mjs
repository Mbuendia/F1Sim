// DC7 — Lo que comparten los módulos del helicóptero (el contrato, en tests/modules/helicoptero-dc7.mjs).
// El coche da una vuelta tipo por el eje de la pista, a la velocidad que dejan las curvas (`lapSpeeds`, la misma cuenta del guion de la
// tele): no hace falta correr la carrera, y los 23 circuitos caben en un módulo.
export const FPS = 60, SCALE = { 1: 2.2, 2: 5, 4: 10, 8: 20 }, ASPECT = 16 / 9, HEIGHT = 900, G = 9.81;
export const pct = (list, p) => list.slice().sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * p))] ?? 0;
export const mean = list => list.reduce((a, b) => a + b, 0) / (list.length || 1);
export const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export const alarm = list => list.slice(0, 6).join(' · ') + (list.length > 6 ? ` · y ${list.length - 6} más` : '');

/** Dónde cae un punto en la imagen: de −1 a 1 a lo ancho y a lo alto; `front`, si está delante de la cámara. */
export function onScreen(view, p) {
  const e = view.position, F = [view.target.x - e.x, view.target.y - e.y, view.target.z - e.z], l = Math.hypot(...F); F.forEach((v, i) => { F[i] = v / l; });
  const r = Math.hypot(F[0], F[1]) || 1, R = [F[1] / r, -F[0] / r, 0], U = [R[1] * F[2], -R[0] * F[2], R[0] * F[1] - R[1] * F[0]], b = [p.x - e.x, p.y - e.y, p.z - e.z], dot = V => b[0] * V[0] + b[1] * V[1] + b[2] * V[2], d = dot(F), f = Math.tan(view.fov * Math.PI / 360);
  return { front: d > 0, x: dot(R) / d / f / ASPECT, y: dot(U) / d / f };
}

export async function openFlight(server) {
  const load = p => server.ssrLoadModule(p);
  const { OFFICIAL_CIRCUITS } = await load('/src/data/circuits.ts'), { buildTrackFromSvg } = await load('/src/utils/svgTrackParser.ts'), { lapSpeeds } = await load('/src/scene3d/tvPlan.ts');
  const { reliefFor } = await load('/src/scene3d/relief.ts'), { CameraDirector3D } = await load('/src/scene3d/director3d.ts'), ids = Object.keys(OFFICIAL_CIRCUITS), tracks = new Map();
  const trackOf = id => { if (!tracks.has(id)) tracks.set(id, buildTrackFromSvg(OFFICIAL_CIRCUITS[id])); return tracks.get(id); };
  const groundOf = id => { const g = reliefFor(id); return (x, y) => g?.groundHeight(x, y) ?? 0; };

  /** El coche en el metro `m` de la vuelta, y a qué velocidad pasa por ahí (m/s). */
  const roads = new Map(), roadOf = id => { if (!roads.has(id)) roads.set(id, lapSpeeds(trackOf(id))); return roads.get(id); };
  const carAt = (id, m, n = 1) => {
    const track = trackOf(id), lap = track.lapLengthMeters, P = track.points, road = roadOf(id), at = q => { const k = ((q / lap % 1) + 1) % 1 * P.length, i = Math.floor(k), u = k - i, a = P[i % P.length], b = P[(i + 1) % P.length]; return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u }; };
    const p = at(m), a = at(m - 4), b = at(m + 4), k = ((m / lap % 1) + 1) % 1 * road.length, i = Math.floor(k), v = road[i % road.length].v + (road[(i + 1) % road.length].v - road[i % road.length].v) * (k - i);
    return { v, car: { id: n, worldX: p.x, worldY: p.y, worldAngle: Math.atan2(b.y - a.y, b.x - a.x), trackT: ((m / lap % 1) + 1) % 1, currentSpeedKmh: v * 3.6, currentPosition: n, status: 'running' } };
  };

  /**
   * Un vuelo entero siguiendo al coche 1. `pace(t)`: cuánto de su velocidad lleva (1, la de carrera); `clock`: si el reloj de carrera corre
   * (en la vuelta de formación, no). Devuelve, fotograma a fotograma, la cámara, el coche y dónde se ve.
   */
  const fly = (id, { speed = 1, laps = 1.05, seconds = Infinity, from = 0, fps = FPS, mode = 'helicoptero', still = false, lens = 1, pace = () => 1, clock = true, each = null, rig = null } = {}) => {
    const ground = groundOf(id), lap = trackOf(id).lapLengthMeters, holder = rig?.holder ?? { mode3d: mode }, director = rig?.director ?? new CameraDirector3D(trackOf(id), id, holder), out = []; director.still = still;
    let m = from, time = rig?.time ?? 100;
    for (let i = 0; i < seconds * fps && m < from + lap * laps && i < fps * 400; i++) {
      const { car, v } = carAt(id, m), k = pace(i / fps), step = SCALE[speed] / fps; car.currentSpeedKmh *= k; const o = { cars: [car], selected: 1, paused: false }; each?.(o, i / fps, holder);
      const { view } = director.view(o.cars, o.selected, time, 1 / fps, ASPECT, c => ground(c.worldX, c.worldY), o.paused), who = o.cars.find(c => c.id === o.selected) ?? car, p = { x: who.worldX, y: who.worldY, z: ground(who.worldX, who.worldY) + 0.8 };
      if (i === 0 && lens !== 1) director.touchZoom(lens, null);
      out.push({ view, p, a: who.worldAngle, t: who.trackT, flying: director.flying, shot: director.lastShot, ...onScreen(view, p), dist: Math.hypot(view.position.x - p.x, view.position.y - p.y) });
      if (!o.paused) { m += v * k * step; if (clock) time += step; }
    }
    return Object.assign(out, { rig: { director, holder, time }, m });
  };

  /** Cómo vuela: velocidad (m/s) y aceleración (g) en el tiempo de la carrera, sin contar el primer segundo. */
  const motion = (frames, { speed = 1, fps = FPS } = {}) => {
    const k = fps / SCALE[speed], v = [], g = [], climb = []; let last = null;
    for (let i = fps + 1; i < frames.length; i++) { const a = frames[i - 1].view.position, b = frames[i].view.position, q = { x: (b.x - a.x) * k, y: (b.y - a.y) * k }; v.push(Math.hypot(q.x, q.y)); climb.push(Math.abs(b.z - a.z) * k); if (last) g.push(Math.hypot(q.x - last.x, q.y - last.y) * k / G); last = q; }
    return { v, g, climb };
  };
  /** Lo que gira la imagen (grados por segundo de quien mira). */
  const swing = (frames, fps = FPS) => { const yaw = f => Math.atan2(f.view.target.y - f.view.position.y, f.view.target.x - f.view.position.x), out = []; for (let i = fps + 1; i < frames.length; i++) out.push(Math.abs(turn(yaw(frames[i - 1]), yaw(frames[i]))) * fps * 180 / Math.PI); return out; };
  /** La vibración: lo que se mueve la mirada (píxeles de una imagen de 900 de alto) quitando lo que va despacio (media de un tercio de segundo). */
  const shake = (frames, fps = FPS) => {
    const px = frames.map(f => { const e = f.view.position, q = f.view.target, far = Math.hypot(q.x - e.x, q.y - e.y), s = HEIGHT / 2 / Math.tan(f.view.fov * Math.PI / 360); return { yaw: Math.atan2(q.y - e.y, q.x - e.x), pitch: Math.atan2(q.z - e.z, far), s }; }), R = Math.round(fps / 6), out = [];
    for (let i = fps + R; i < px.length - R; i++) { let a = 0, b = 0; for (let j = -R; j <= R; j++) { a += turn(px[i].yaw, px[i + j].yaw); b += px[i + j].pitch - px[i].pitch; } out.push(Math.hypot(a, b) / (2 * R + 1) * px[i].s); }
    return out;
  };
  return { load, ids, trackOf, groundOf, carAt, fly, motion, swing, shake, CameraDirector3D };
}

const inside = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i].y > y) !== (P[j].y > y) && x < (P[j].x - P[i].x) * (y - P[i].y) / (P[j].y - P[i].y) + P[i].x) c = !c; return c; };
function spans(a, b, P) {
  const cuts = [0, 1], dx = b.x - a.x, dy = b.y - a.y, out = [];
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const ex = P[i].x - P[j].x, ey = P[i].y - P[j].y, d = dx * ey - dy * ex; if (Math.abs(d) < 1e-9) continue; const u = ((P[j].x - a.x) * ey - (P[j].y - a.y) * ex) / d, v = ((P[j].x - a.x) * dy - (P[j].y - a.y) * dx) / d; if (u > 0 && u < 1 && v >= 0 && v <= 1) cuts.push(u); }
  cuts.sort((p, q) => p - q); for (let i = 1; i < cuts.length; i++) { const m = (cuts[i] + cuts[i - 1]) / 2; if (cuts[i] - cuts[i - 1] > 1e-9 && inside(a.x + dx * m, a.y + dy * m, P)) out.push([cuts[i - 1], cuts[i]]); }
  return out;
}
/** Lo que hay pintado en un circuito (`solids` de su mundo) y su terreno: qué tapa el coche y qué hay debajo de la cámara. Las mallas se ven a través. */
export function obstacles(solids, ground) {
  const C = 60, cells = new Map(), to = v => Math.floor(v / C), key = (i, j) => i * 1e5 + j;
  for (const s of solids) { if (s.kind === 'valla') continue; const xs = s.points.map(p => p.x), ys = s.points.map(p => p.y); for (let i = to(Math.min(...xs)); i <= to(Math.max(...xs)); i++) for (let j = to(Math.min(...ys)); j <= to(Math.max(...ys)); j++) { const k = key(i, j); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(s); } }
  const near = (x0, y0, x1, y1) => { const out = new Set(); for (let i = to(Math.min(x0, x1)); i <= to(Math.max(x0, x1)); i++) for (let j = to(Math.min(y0, y1)); j <= to(Math.max(y0, y1)); j++) for (const s of cells.get(key(i, j)) ?? []) out.add(s); return out; };
  return {
    hides(e, p) {
      const L = Math.hypot(p.x - e.x, p.y - e.y) || 1, z = u => e.z + (p.z - e.z) * u;
      for (const s of near(e.x, e.y, p.x, p.y)) for (const [a, b] of spans(e, p, s.points)) { const end = Math.min(b, (L - 3) / L); if (end > a && Math.min(z(a), z(end)) < s.z1 && Math.max(z(a), z(end)) > s.z0) return s.kind; }
      for (let m = 6; m < L - 4; m += 8) if (ground(e.x + (p.x - e.x) * m / L, e.y + (p.y - e.y) * m / L) > z(m / L)) return 'terreno';
      return null;
    },
    top(x, y) { let t = ground(x, y); for (const s of near(x, y, x, y)) if (s.z1 > t && inside(x, y, s.points)) t = s.z1; return t; },
  };
}
