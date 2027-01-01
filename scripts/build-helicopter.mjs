// [DC7] El plan del helicóptero de cada circuito: desde qué lado se ve el coche en cada medio segundo de la vuelta, a ×1, ×2, ×4 y ×8.
// Elige el recorrido que menos veces deja un edificio delante, no roza nada, no se acerca ni se aleja de más y no gira la imagen de golpe
// (programación dinámica sobre la vuelta entera). Prueba varios pesos, mide cada vuelo y se queda con el mejor. Salida: src/scene3d/heliPlan.json. Hay que repetirlo si cambia un trazado o su mundo.
// Uso: node scripts/build-helicopter.mjs [circuito…]   (sin nada, los 23; un minuto y medio, en seis procesos)
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { createServer } from 'vite';
import { obstacles } from '../tests/support/helicoptero.mjs';

const OUT = 'src/scene3d/heliPlan.json', PACES = [2.2, 5, 10, 20], MARGIN = 24;
const server = await createServer({ server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'error' }), load = p => server.ssrLoadModule(p);
const { OFFICIAL_CIRCUITS } = await load('/src/data/circuits.ts'), { buildTrackFromSvg } = await load('/src/utils/svgTrackParser.ts'), { reliefFor } = await load('/src/scene3d/relief.ts');
const { worldPlan } = await load('/src/scene3d/world/plan.ts'), { roadTunnelFor } = await load('/src/scene3d/roadTunnel.ts');
const { HeliCourse, heliSides, HELI_LEVELS, HELI_TURN: A, HELI_STEP_SEC, HELI_STYLE, HELI_STYLE_BY } = await load('/src/scene3d/helicopter.ts');
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), deg = 180 / Math.PI;

const pct = (list, q) => list.slice().sort((a, b) => a - b)[Math.floor((list.length - 1) * q)];

function sidesOf(id, track, world, ground, level) {
  const course = new HeliCourse(track), T = course.lapSec, n = Math.ceil(T / HELI_STEP_SEC), k = HELI_LEVELS[level], style = { ...HELI_STYLE, ...HELI_STYLE_BY[id] }, tunnel = roadTunnelFor(id), sec = T / n / PACES[level];
  const under = tunnel ? [course.phase(tunnel.from), course.phase(tunnel.to)] : [0, 0], covered = t => t > under[0] && t < under[1];
  /** El helicóptero en el segundo `t` de la vuelta, visto desde el ángulo `a`: dónde está y qué ve. */
  const spot = (t, a) => {
    const p = course.carAt(t), q = course.carAt(t + 0.3), h = course.lineAt(t, style.sigma * Math.sqrt(k)), e = { x: h.x + Math.cos(a) * style.out * k, y: h.y + Math.sin(a) * style.out * k }; e.z = Math.max(ground(h.x, h.y), ground(e.x, e.y) - 10) + style.up * k;
    return { e, d: Math.hypot(e.x - p.x, e.y - p.y) / k, yaw: Math.atan2(p.y - e.y, p.x - e.x), seen: Math.min(2, Math.floor(Math.abs(wrap(Math.atan2(e.y - p.y, e.x - p.x) - Math.atan2(q.y - p.y, q.x - p.x))) * deg / 60)), hidden: !covered(t) && Boolean(world.hides(e, { ...p, z: ground(p.x, p.y) + 0.8 })) };
  };
  const nodes = Array.from({ length: n }, (_, j) => Array.from({ length: A }, (_, i) => {
    const o = spot(j * T / n, i * 2 * Math.PI / A), { e, d } = o;
    // Con margen alrededor: el plan se suaviza después y, con un coche parado, se balancea a los lados.
    const roof = world.around(e.x, e.y);
    return { ...o, cost: (d < 42 ? ((42 - d) / 10) ** 2 * 2 : d > 95 ? ((d - 95) / 20) ** 2 : 0) + (roof + 14 > e.z ? 400 : 0) };
  }));
  const limit = 45 * Math.sqrt(k);
  /** El mejor recorrido con unos pesos: lo que cuesta cambiar de lado, que no se vea el coche, ir deprisa, y lo que se premia un lado poco visto. */
  const solve = ({ orbit, hide, rush, rare = -1, prize = 0 }) => {
    const move = (a, b, i, j) => { const o = Math.abs(wrap((j - i) * 2 * Math.PI / A)) * deg / sec, yaw = Math.abs(wrap(b.yaw - a.yaw)) * deg / sec, v = Math.hypot(b.e.x - a.e.x, b.e.y - a.e.y) / (T / n); return (o / 15) ** 2 * orbit + (yaw > limit ? ((yaw - limit) / 30) ** 2 : 0) + (v > 82 ? ((v - 82) / 6) ** 2 * rush : 0); };
    // Dos vueltas seguidas, para que el final enlace con el principio.
    let best = new Float64Array(A); const back = [];
    for (let r = 0; r < 2 * n; r++) {
      const x = nodes[r % n], y = nodes[(r + 1) % n], next = new Float64Array(A).fill(Infinity), from = new Int8Array(A);
      for (let j = 0; j < A; j++) { const here = y[j].cost + (y[j].hidden ? hide : 0) - (y[j].seen === rare ? prize : 0); for (let g = -3; g <= 3; g++) { const i = (j + g + A) % A, c = best[i] + move(x[i], y[j], i, j) + here; if (c < next[j]) { next[j] = c; from[j] = i; } } }
      best = next; back.push(from);
    }
    let cur = best.indexOf(Math.min(...best)); const seq = [];
    for (let r = back.length - 1; r >= 0; r--) { seq[(r + 1) % n] ??= cur; cur = back[r][cur]; }
    return seq.map(i => String.fromCharCode(97 + i)).join('');
  };
  /** El vuelo de verdad de ese plan, ya suavizado: cuánto se aleja de lo que se pide. */
  const judge = letters => {
    const side = heliSides(letters, T), h = 0.1, M = Math.floor(T / h), f = Array.from({ length: M }, (_, i) => spot(i * h, side(i * h))), at = i => f[(i + M) % M], v = f.map((o, i) => ({ x: (at(i + 1).e.x - o.e.x) / h, y: (at(i + 1).e.y - o.e.y) / h })).slice(0, -1), g = v.slice(1).map((q, i) => Math.hypot(q.x - v[i].x, q.y - v[i].y) / h / 9.81);
    const shares = [0, 1, 2].map(z => 100 * f.filter(o => o.seen === z).length / M), hid = 100 * f.filter(o => o.hidden).length / M, kmh = Math.max(...v.map(q => Math.hypot(q.x, q.y))) * 3.6, spin = pct(f.slice(1).map((o, i) => Math.abs(wrap(o.yaw - f[i].yaw)) * deg / h * PACES[level]), 0.95), room = Math.min(...f.flatMap((o, i) => [0, ...(i % 3 ? [] : [-style.sway, style.sway])].map(w => { const e = w ? spot(i * h, side(i * h) + w).e : o.e; return e.z - world.top(e.x, e.y); })));
    const over = (x, max, w) => Math.max(0, x - max) * w, calm = level ? 0 : over(pct(g, 0.95), 1.95, 30) + over(Math.max(...g), 4, 5) + over(kmh, 325, 0.3) + over(11 - Math.min(...shares), 0, 2) + over(spin, 105, 0.3);
    return { score: calm + hid * 0.6 + over(12 - room, 0, 3), rare: shares.indexOf(Math.min(...shares)), few: Math.min(...shares) < 11, text: `${pct(g, 0.95).toFixed(1)}/${Math.max(...g).toFixed(1)} g, ${kmh.toFixed(0)} km/h, lados ${shares.map(x => x.toFixed(0)).join('/')}, tapado ${hid.toFixed(1)} %, gira ${spin.toFixed(0)}, hueco ${room.toFixed(0)} m` };
  };
  let won = null; const attempt = w => { const letters = solve(w), r = { letters, w, ...judge(letters) }; if (!won || r.score < won.score) won = r; };
  for (const orbit of level ? [0.2, 0.5] : [0.2, 0.35, 0.6]) for (const hide of [8, 40]) for (const rush of [0, 1]) attempt({ orbit, hide, rush });
  if (!level && won.few) { const { w, rare } = won; for (const prize of [0.5, 1, 2, 4, 8, 16]) attempt({ ...w, rare, prize }); }
  console.error(id.padEnd(12), `×${2 ** level}`, won.text);
  return won.letters;
}

const args = process.argv.slice(2), part = args[0] === '--parte', all = Object.keys(OFFICIAL_CIRCUITS), ids = part ? args.slice(1) : args.length ? args : all, plan = {};
// Seis procesos a la vez; cada uno devuelve los suyos por la salida.
if (!part) {
  const lots = [0, 1, 2, 3, 4, 5].map(k => ids.filter((_, i) => i % 6 === k)).filter(l => l.length);
  const done = await Promise.all(lots.map(l => new Promise((ok, ko) => execFile(process.execPath, ['scripts/build-helicopter.mjs', '--parte', ...l], { maxBuffer: 1e8 }, (e, out, log) => (process.stderr.write(log.replace(/^.*WebSocket.*\n/gm, '')), e ? ko(e) : ok(JSON.parse(out.slice(out.indexOf('{')))))))));
  Object.assign(plan, fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {}, ...done);
  fs.writeFileSync(OUT, `{\n${all.filter(id => plan[id]).map(id => ` "${id}": ${JSON.stringify(plan[id])}`).join(',\n')}\n}\n`); console.log(`${ids.length} circuitos`);
} else for (const id of ids) {
  const track = buildTrackFromSvg(OFFICIAL_CIRCUITS[id]), g = reliefFor(id), kept = new Map();
  const ground = (x, y) => { if (!g) return 0; const i = Math.round(x / 5), j = Math.round(y / 5), q = i * 1e5 + j; let v = kept.get(q); if (v === undefined) kept.set(q, v = g.groundHeight(i * 5, j * 5)); return v; };
  const world = obstacles(worldPlan(track, id, 'alto').solids, ground), cell = 4, tops = new Map(), wide = new Map(), once = (map, i, j, f) => { const q = i * 1e5 + j; let v = map.get(q); if (v === undefined) map.set(q, v = f()); return v; };
  const ring = []; for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) if (Math.hypot(i, j) * cell <= MARGIN) ring.push([i, j]);
  /** Lo más alto que hay a menos de MARGIN metros (en cuadros de 4 m: hay torres muy finas). */
  world.around = (x, y) => { const i = Math.round(x / cell), j = Math.round(y / cell); return once(wide, i, j, () => Math.max(...ring.map(([a, b]) => once(tops, i + a, j + b, () => world.top((i + a) * cell, (j + b) * cell))))); }; plan[id] = HELI_LEVELS.map((_, level) => sidesOf(id, track, world, ground, level));
}
if (part) process.stdout.write(JSON.stringify(plan));
await server.close();
