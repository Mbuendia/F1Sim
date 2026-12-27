/**
 * [AV8] El choque, calculado de una vez al empezar y con su propia semilla: por dónde va el coche, contra qué da y adónde cae cada
 * trozo. Solo cuentas, en pasos cortos y sin tocar el motor. x, y: metros del circuito; en los trozos (x, alto, y), como en la escena.
 */
import * as THREE from 'three';
import type { TrackDefinition } from '../data/barcelonaTrack';
import type { CrashSite, CrashSites, Floor, Wall } from './crashSite';
import { bendAt, endOf, walled, wayOf, WAYS, type CrashWay, type Jolt } from './crashWays';

export interface CrashStart {
  x: number; y: number; angle: number; /** m/s */ speed: number; /** Fracción de vuelta. */ t: number; seed: number;
  /** El motivo del abandono: dice cómo acaba. */ reason: string; /** Agua en la pista, de 0 a 1. */ wet?: number;
  /** Los coches de al lado, para no irse contra ellos. */
  others: readonly { x: number; y: number }[];
}
export interface Pose { x: number; y: number; a: number; v: number; floor: Floor }
export interface Hit { t: number; x: number; y: number; z: number; nx: number; ny: number; strength: number; front: boolean; side: 1 | -1; scrape: boolean; /** Lo que se ha hundido la barrera (m). */ deep: number }
export type DebrisKind = 'ala' | 'carbono' | 'pintura';
/** Un trozo: medias medidas, golpe del que sale, cuándo y su recorrido, cada `STEP` segundos hasta que se para. */
export interface Debris { kind: DebrisKind; half: [number, number, number]; hit: number; born: number; /** Qué medio alerón es. */ wing?: 1 | -1; pos: Float32Array; rot: Float32Array }
export interface CrashPlan {
  duration: number; step: number; car: Pose[]; hits: Hit[]; debris: Debris[]; stoppedAt: number; way: CrashWay;
  /** Cuándo pierde el alerón (null: no lo pierde) y qué ruedas se doblan. */
  wingAt: number | null; wheels: { t: number; front: boolean; side: 1 | -1 }[];
}

const G = 9.81, DT = 1 / 240, EVERY = 4;
/** Segundos entre dos posiciones guardadas. */
export const STEP = DT * EVERY;
/** Medio largo y medio ancho del coche (m). */
export const HALF_L = 2.7, HALF_W = 0.98;
/** Lo más que dura un accidente (s) y lo que frena una barrera que cede (m/s²): unas 17 veces la gravedad. */
const LONGEST = 11, CRUSH = 170;
/** Frenada de un coche que resbala (m/s²): fija, la que pone el aire con la velocidad, y lo que frena el giro. */
const DRAG: Record<Floor, [number, number, number]> = { asfalto: [10.5, 0.0016, 0.7], grava: [15, 0.0016, 2.2], hierba: [7, 0.0016, 0.9], agua: [20, 0.002, 3] };
export const dice = (s: number) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Donde toca el coche: las cuatro esquinas y, sin alerón, la punta del morro y las ruedas de delante. */
const CORNERS = [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [0.72, 1], [0.72, -1]] as const;
/** Un punto del coche a `u` metros por delante y `q` a su izquierda. */
const onCar = (p: { x: number; y: number; a: number }, u: number, q: number) => ({ x: p.x + u * Math.cos(p.a) - q * Math.sin(p.a), y: p.y + u * Math.sin(p.a) + q * Math.cos(p.a) });

interface Ride { car: Pose[]; hits: Hit[]; stoppedAt: number }
/** El coche: resbala, gira sobre sí mismo y da con lo que haya. Lo blando cede y lo agarra; lo duro lo devuelve. */
function* ride(a: CrashStart, jolts: readonly Jolt[], k: number, floats: boolean, s: CrashSite): Generator<void, Ride> {
  let x = a.x, y = a.y, yaw = a.angle, w = 0, vx = Math.cos(yaw) * a.speed, vy = Math.sin(yaw) * a.speed, stoppedAt = -1, worn = 1, off = false, close: Wall[] = [];
  const I = (HALF_L * HALF_L + HALF_W * HALF_W) / 3, car: Pose[] = [], hits: Hit[] = [], place = (e: number) => onCar({ x, y, a: yaw }, CORNERS[e][0] * HALF_L, CORNERS[e][1] * HALF_W), was = CORNERS.map((_, e) => place(e)), seen = CORNERS.map(() => -1), last: (Hit | null)[] = CORNERS.map(() => null), grip = floats ? 0.5 : 1 - 0.3 * (a.wet ?? 0);
  for (let i = 0; i * DT < LONGEST; i++) {
    const t = i * DT, v = Math.hypot(vx, vy); if (i % 160 === 159) yield;
    const floor = s.floorAt(x, y), [fixed, air, turn] = DRAG[floor], road = floor === 'asfalto';
    if (i % EVERY === 0) car.push({ x, y, a: yaw, v, floor });
    if (i % 12 === 0) close = s.near(x, y, 4 + v * 0.06);
    if (v < 0.25 && Math.abs(w) < 0.1) { if (stoppedAt < 0) stoppedAt = t; break; }
    // De lado resbala más caro que de frente con las ruedas girando.
    const across = Math.abs(Math.sin(Math.atan2(vy, vx) - yaw)), dv = (worn * fixed * (road ? grip : 1) * (0.72 + 0.28 * across) + air * v * v) * DT, slow = v > dv ? 1 - dv / v : 0;
    vx *= slow; vy *= slow; w *= Math.exp(-turn * (road && floats ? 0.3 : 1) * DT); if (v < 3) w *= Math.exp(-4 * DT);
    for (const [at, lasts, swerve, spin] of jolts) if (t >= at && t < at + lasts) { const g = k * swerve * DT / lasts, c = Math.cos(g), z = Math.sin(g); [vx, vy] = [vx * c - vy * z, vx * z + vy * c]; w += k * spin * DT / lasts; }
    x += vx * DT; y += vy * DT; yaw += w * DT;
    for (let e = 0; e < (off ? 7 : 4); e++) {
      const [u, q] = CORNERS[e], c = Math.cos(yaw), z = Math.sin(yaw), rx = u * HALF_L * c - q * HALF_W * z, ry = u * HALF_L * z + q * HALF_W * c;
      for (const m of close) {
        // Sin alerón, las esquinas de delante ya no son coche.
        const dx = x + rx - m.ax, dy = y + ry - m.ay, free = off && e < 2 ? (m.soft ? 0.45 : 0.4) : 0, d = dx * m.nx + dy * m.ny + free; if (d > 0 || d < -2.5) continue;
        const l = (dx * (m.bx - m.ax) + dy * (m.by - m.ay)) / m.length; if (l < -0.4 || l > m.length + 0.4) continue;
        // Solo si llega de frente a la cara: por detrás o por la punta no hay salto.
        if ((was[e].x - m.ax) * m.nx + (was[e].y - m.ay) * m.ny < -0.3 - free - m.soft) continue;
        const give = free ? 0 : m.soft, more = d + give; if (more < 0) { x -= m.nx * more; y -= m.ny * more; }
        const px = vx - w * ry, py = vy + w * rx, vn = px * m.nx + py * m.ny, now = last[e]; if (now && give && t - seen[e] < 0.1) { if (-d > now.deep) { now.deep = Math.min(give, -d); now.x = x + rx; now.y = y + ry; } }
        if (vn >= 0) { seen[e] = t; continue; }
        const rn = rx * m.ny - ry * m.nx, all = -(1 + (m.soft ? 0 : 0.2)) * vn / (1 + rn * rn / I), j = more > 0 ? Math.min(all, CRUSH * DT) : all, tx = -m.ny, ty = m.nx, vt = px * tx + py * ty, rt = rx * ty - ry * tx, mu = m.soft ? 0.8 : 0.42;
        const f = Math.max(-mu * j, Math.min(mu * j, -vt / (1 + rt * rt / I)));
        vx += j * m.nx + f * tx; vy += j * m.ny + f * ty; w += (rn * j + rt * f) / I;
        const scrape = -vn < 3.2; if (!scrape) worn = 1.3; // roto y arrastrando, frena más
        if (t - seen[e] > 0.1 || (now && now.scrape && !scrape)) {
          hits.push(last[e] = { t, x: x + rx, y: y + ry, z: s.heightAt(x + rx, y + ry) + 0.35, nx: m.nx, ny: m.ny, strength: -vn, front: u > 0, side: (q || (rn > 0 ? 1 : -1)) as 1 | -1, scrape, deep: 0 });
          if (!scrape && u > 0 && -vn > WING_OFF && !off) { off = true; for (let o = 4; o < 7; o++) was[o] = place(o); }
        }
        seen[e] = t;
      }
    }
    for (let e = 0; e < 7; e++) was[e] = place(e);
  }
  return { car, hits, stoppedAt: stoppedAt < 0 ? LONGEST : stoppedAt };
}

/** Metros que un coche parado ahí se mete en la pista. */
export function onTrack(p: { x: number; y: number; a: number }, s: CrashSite): number {
  let m = Infinity; for (const [u, q] of [...CORNERS, [0, 1], [0, -1]] as const) m = Math.min(m, s.axis(...Object.values(onCar(p, u * HALF_L, q * HALF_W)) as [number, number]).dist);
  return Math.max(0, s.half - m);
}
/** Cuánto iba cruzado el coche en el segundo `t` (rad): 0, de frente; π, de espaldas. */
export function crossed(car: readonly Pose[], t: number): number {
  const i = Math.max(4, Math.min(car.length - 1, Math.round(t / STEP) - 1)), p = car[i - 4], q = car[i], d = Math.atan2(q.y - p.y, q.x - p.x) - q.a; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
}
/** Lo que ha girado el coche (rad) hasta el primer golpe fuerte, o hasta pararse. */
function spun(r: Ride): number {
  const end = r.hits.find(h => !h.scrape)?.t ?? r.stoppedAt; let sum = 0;
  for (let i = 1; i < r.car.length && i * STEP <= end; i++) { const d = r.car[i].a - r.car[i - 1].a; sum += Math.atan2(Math.sin(d), Math.cos(d)); }
  return Math.abs(sum);
}
/** Se va por fuera, se recoge y cruza al otro lado. */
function whips(r: Ride, s: CrashSite, out: number): boolean {
  const from = s.axis(r.car[0].x, r.car[0].y).side; let gone = false;
  for (let i = 6; i < r.car.length; i += 6) { const d = (s.axis(r.car[i].x, r.car[i].y).side - from) * out; if (i === 18 && d <= 0) return false; if (i >= 18) gone ||= d < -1.2; }
  return gone;
}
/** Si el recorrido ha salido como manda su manera. `out`: hacia dónde queda el lado de fuera. */
function looks(r: Ride, way: CrashWay, s: CrashSite, out: number): boolean {
  const hard = r.hits.filter(h => !h.scrape), at = crossed(r.car, hard[0]?.t ?? 1.1), turn = spun(r), side = (h: { x: number; y: number }) => s.axis(h.x, h.y).side * out;
  return way === 'recto' ? at < 0.6 && turn < 0.95 : way === 'cruzado' ? at > 0.55 && at < 2.1 && turn > 0.4 : way === 'trompo' ? turn > 1.65 : way === 'latigazo' ? whips(r, s, out) : way === 'agua' ? turn > 2.5 : r.hits.some(h => side(h) < 0) && hard.some(h => side(h) > 0);
}
/** Cuánto desmerece un recorrido: atravesar algo, quedarse en la pista, no acabar como dice la carrera, tardar en pararse… */
function flaws(r: Ride, s: CrashSite, a: CrashStart, way: CrashWay, out: number): number {
  let bad = r.stoppedAt >= LONGEST ? 900 : 0; const end = r.car[r.car.length - 1], hard = r.hits.filter(h => !h.scrape), wing = hard.find(h => h.front && h.strength > WING_OFF), goal = endOf(a.reason);
  for (let i = 4; i < r.car.length + 3; i += 4) {
    const k = Math.min(i, r.car.length - 1), p = r.car[k], off = wing && k * STEP >= wing.t; if (p.floor === 'agua') bad += 500;
    for (const [u, q] of [...(off ? CORNERS.slice(2) : CORNERS.slice(0, 5)), [0.5, 1], [0.5, -1], [-0.5, 1], [-0.5, -1], [0, 0]] as const) { const c = onCar(p, u * HALF_L, q * HALF_W); if (s.inside(c.x, c.y, true) > 0.16) bad += 300; }
    if (s.splits(p, off ? HALF_L * 0.72 : HALF_L, HALF_L, HALF_W)) bad += 300;
    if (i * STEP < 0.7) for (const o of a.others) if (Math.hypot(o.x - p.x, o.y - p.y) < 2.4) bad += 20;
  }
  // Y el centro del coche, sin saltarse ni un palmo: una valla mide 30 cm y a 50 m/s se cruza entre dos pasos.
  for (let i = 1; i < r.car.length; i++) { const p = r.car[i - 1], q = r.car[i], n = Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 0.2); let through = false; for (let k = 1; k <= n && !through; k++) through = s.inside(p.x + (q.x - p.x) * k / n, p.y + (q.y - p.y) * k / n) > 0; if (through) { bad += 300; break; } }
  const over = onTrack(end, s), ends = goal === 'muro' || !goal ? (hard.length ? 0 : 55) : (end.floor === goal ? 0 : 40) + Math.max(0, ...hard.map(h => h.strength - 7)) * 2;
  return bad + over * 60 + Math.max(0, over - 1) * 200 + ends + (looks(r, way, s, out) ? 0 : 22) + Math.max(0, r.stoppedAt - 4) * 9 + Math.max(0, s.axis(end.x, end.y).dist - 45);
}

/** Fuerza de un golpe de morro (m/s contra la barrera) con la que se arranca el alerón, y la que dobla una rueda. */
const WING_OFF = 5;
interface Loose { kind: DebrisKind; wing?: 1 | -1; half: [number, number, number]; hit: number; born: number; p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; w: THREE.Vector3 }
const UP = new THREE.Vector3(0, 1, 0);
/** Una placa suelta desde un punto, con la velocidad del coche y hacia donde manda la normal. */
export function plate(rng: () => number, hit: number, born: number, at: { x: number; y: number; z: number }, n: { x: number; y: number }, v: { x: number; y: number }, force: number): Loose {
  const r = (a: number, b: number) => a + (b - a) * rng(), big = rng() < 0.22, hx = big ? r(0.1, 0.22) : r(0.025, 0.09), hz = hx * r(0.45, 1), out = r(0.5, 1) * Math.min(9, 2 + force * 0.45), side = r(-1, 1) * 4, keeps = r(0.35, 0.95), off = r(0.25, 0.7), along = r(-0.5, 0.5);
  return { kind: rng() < 0.62 ? 'carbono' : 'pintura', half: [hx, 0.012, hz], hit, born, p: new THREE.Vector3(at.x + n.x * off - n.y * along, at.z + r(0.05, 0.45), at.y + n.y * off + n.x * along),
    v: new THREE.Vector3(v.x * keeps + n.x * out - n.y * side, r(0.8, 3 + Math.min(3, force * 0.3)), v.y * keeps + n.y * out + n.x * side), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(r(0, 6), r(0, 6), r(0, 6))), w: new THREE.Vector3(r(-22, 22), r(-14, 14), r(-22, 22)) };
}
/** Qué se suelta en cada golpe: el alerón, partido en dos, con el primero fuerte de morro; paneles del fondo del lado que da, y placas según la fuerza. */
function shed(m: Ride, s: CrashSite, rng: () => number, most: number) {
  const list: Loose[] = [], r = (a: number, b: number) => a + (b - a) * rng(), wheels: CrashPlan['wheels'] = []; let wingAt: number | null = null, panels = 2;
  m.hits.forEach((g, i) => {
    const k = Math.min(m.car.length - 1, Math.round(g.t / STEP)), c = m.car[k], b = m.car[Math.max(0, k - 1)], v = { x: (c.x - b.x) / STEP, y: (c.y - b.y) / STEP }, hard = !g.scrape && g.strength > WING_OFF, flat = () => new THREE.Quaternion().setFromAxisAngle(UP, -c.a);
    if (hard && !wheels.some(o => o.front === g.front && o.side === g.side)) wheels.push({ t: g.t, front: g.front, side: g.side });
    // Los dos medios alerones no salen volando: caen delante del morro y resbalan un poco.
    if (hard && g.front && wingAt === null) for (const wing of [1, -1] as const) {
      wingAt = g.t; const p = onCar(c, 2.2, wing * 0.5), into = Math.max(0, 0.55 - ((p.x - g.x) * g.nx + (p.y - g.y) * g.ny)), x = p.x + g.nx * into, y = p.y + g.ny * into, near = wing === g.side;
      list.push({ kind: 'ala', wing, half: [0.42, 0.1, 0.46], hit: i, born: g.t, p: new THREE.Vector3(x, s.heightAt(x, y) + 0.24, y), v: new THREE.Vector3(v.x * (near ? 0.2 : 0.45) + g.nx * r(0.3, 1.8), r(0.6, near ? 2.6 : 1.4), v.y * (near ? 0.2 : 0.45) + g.ny * r(0.3, 1.8)), q: flat(), w: new THREE.Vector3(r(-2, 2), r(-4, 4), r(-3, 3)) });
    }
    if (hard) for (; panels > 0 && list.length < most; panels--) {
      const p = onCar(c, r(-0.6, 0.9), g.side * 0.95), into = Math.max(0, 0.4 - ((p.x - g.x) * g.nx + (p.y - g.y) * g.ny)), x = p.x + g.nx * into, y = p.y + g.ny * into; if (Math.hypot(x - g.x, y - g.y) > 2.4) break;
      list.push({ kind: 'carbono', half: [r(0.26, 0.36), 0.015, r(0.16, 0.24)], hit: i, born: g.t, p: new THREE.Vector3(x, s.heightAt(x, y) + 0.3, y), v: new THREE.Vector3(v.x * 0.3 + g.nx * r(0.5, 2.5), r(1.5, 3.2), v.y * 0.3 + g.ny * r(0.5, 2.5)), q: flat(), w: new THREE.Vector3(r(-7, 7), r(-5, 5), r(-7, 7)) });
    }
    const many = g.scrape ? (rng() < 0.25 ? 1 : 0) : Math.round(Math.min(24, 3 + g.strength * 1.5));
    for (let j = 0; j < many && list.length < most; j++) list.push(plate(rng, i, g.t + (g.scrape ? 0 : rng() * 0.05), g, { x: g.nx, y: g.ny }, v, g.strength));
  });
  // Todo sale del lado de la pista: en lo blando el coche se hunde y el golpe queda por dentro de la barrera.
  for (let k = 0; k < 2; k++) for (const o of list) for (const w of s.near(o.p.x, o.p.z, 2)) {
    const x = o.p.x - w.ax, y = o.p.z - w.ay, l = (x * (w.bx - w.ax) + y * (w.by - w.ay)) / w.length, d = 0.08 - x * w.nx - y * w.ny; if (d > 0 && d < 1.5 && l > -0.1 && l < w.length + 0.1) { o.p.x += w.nx * d; o.p.z += w.ny * d; }
  }
  // El alerón, lo primero: tiene que estar calculado cuando se suelta del coche.
  return { list: [...list.filter(o => o.kind === 'ala'), ...list.filter(o => o.kind !== 'ala')], wingAt, wheels };
}

/** Velocidad (m/s) a la que el aire iguala al peso de un trozo: una placa de carbono pesa muy poco y el aire la frena en unos metros. */
const terminal = (o: Loose) => (o.kind === 'ala' ? 17 : 10.5 + Math.min(4, o.half[0] * 18));
/** Un trozo: caja que gira, rebota con sus esquinas en el suelo y en las barreras, y se para. */
export function* toss(o: Loose, s: CrashSite): Generator<void, Debris> {
  const [hx, hy, hz] = o.half, I = [(hy * hy + hz * hz) / 3, (hx * hx + hz * hz) / 3, (hx * hx + hy * hy) / 3].map(v => Math.max(v, 1e-4)), pos: number[] = [], rot: number[] = [];
  const p = o.p.clone(), v = o.v.clone(), q = o.q.clone(), w = o.w.clone(), r = new THREE.Vector3(), rel = new THREE.Vector3(), qi = new THREE.Quaternion(), L = new THREE.Vector3(), nrm = new THREE.Vector3(), tan = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), dq = new THREE.Quaternion();
  const inv = (a: THREE.Vector3) => { L.copy(a).applyQuaternion(qi); return L.set(L.x / I[0], L.y / I[1], L.z / I[2]).applyQuaternion(q); };
  const heavy = (d: THREE.Vector3) => { tmp.crossVectors(r, d); return 1 + tmp2.copy(inv(tmp)).cross(r).dot(d); };
  const strike = (e: number, mu: number) => {
    rel.crossVectors(w, r).add(v); const vn = rel.dot(nrm); if (vn >= 0) return;
    const j = -(1 + (vn < -0.8 ? e : 0)) * vn / heavy(nrm); v.addScaledVector(nrm, j); tmp.crossVectors(r, nrm).multiplyScalar(j); w.add(inv(tmp));
    rel.crossVectors(w, r).add(v); tan.copy(rel).addScaledVector(nrm, -rel.dot(nrm)); const vt = tan.length(); if (vt < 1e-3) return; tan.multiplyScalar(-1 / vt);
    const f = Math.min(mu * j, vt / heavy(tan)); v.addScaledVector(tan, f); tmp.crossVectors(r, tan).multiplyScalar(f); w.add(inv(tmp));
  };
  const air = G * DT / terminal(o) ** 2, first = Math.ceil(o.born / DT), end = first + Math.round(8 / DT); let quiet = 0, close: Wall[] = [];
  for (let i = 0; ; i++) {
    if (i % EVERY === 0) { pos.push(p.x, p.y, p.z); rot.push(q.x, q.y, q.z, q.w); }
    if (i < first) continue;
    if (quiet > 30 || i > end) { if (i % EVERY === 0 && quiet++ > 44 + 30) break; if (i > end && quiet < 31) quiet = 31; continue; }
    if (i % 160 === 0) yield;
    v.y -= G * DT; v.multiplyScalar(1 / (1 + air * v.length())); w.multiplyScalar(Math.exp(-0.7 * DT));
    const x0 = p.x, z0 = p.z; p.addScaledVector(v, DT); const ww = w.length(); if (ww > 1e-4) { dq.setFromAxisAngle(tmp.copy(w).multiplyScalar(1 / ww), ww * DT); q.premultiply(dq).normalize(); } qi.copy(q).invert();
    const soft = s.floorAt(p.x, p.z) !== 'asfalto', ground = s.heightAt(p.x, p.z); let deep = 0, touches = false;
    if (p.y - ground < 1.3) for (let e = 0; e < 8; e++) {
      r.set(e & 1 ? hx : -hx, e & 2 ? hy : -hy, e & 4 ? hz : -hz).applyQuaternion(q); const d = ground - (p.y + r.y); if (d > 0) { touches = true; deep = Math.max(deep, d); nrm.copy(UP); strike(soft ? 0.05 : 0.32, soft ? 0.9 : 0.42); }
    }
    p.y += deep;
    if ((i - first) % 24 === 0) close = s.near(p.x, p.z, 6);
    for (const m of close) {
      const dx = p.x - m.ax, dy = p.z - m.ay, d = dx * m.nx + dy * m.ny - 0.06; if (d > 0 || d < -1 || p.y - ground > m.height) continue; const l = (dx * (m.bx - m.ax) + dy * (m.by - m.ay)) / m.length; if (l < -0.1 || l > m.length + 0.1 || (x0 - m.ax) * m.nx + (z0 - m.ay) * m.ny < -0.05) continue;
      r.set(-m.nx * Math.min(hx, 0.2), 0, -m.ny * Math.min(hx, 0.2)); nrm.set(m.nx, 0, m.ny); strike(0.35, 0.3); p.x -= m.nx * d; p.z -= m.ny * d;
    }
    if (touches) { w.multiplyScalar(1 - (soft ? 9 : 1.6) * DT); quiet = v.lengthSq() < 0.05 && w.lengthSq() < 0.6 ? quiet + 1 : 0; }
  }
  return { kind: o.kind, wing: o.wing, half: o.half, hit: o.hit, born: o.born, pos: new Float32Array(pos), rot: new Float32Array(rot) };
}

/** Si con su manera no cuadra, se prueba todo esto: hacia qué lado (1: por fuera), cuánto se desvía (rad) y cuánto gira (rad/s). */
const TRIES = [[1, 0.17, 1.3], [1, 0.3, 2.4], [-1, 0.17, 1.3], [1, 0.09, 0.9], [-1, 0.3, 2.4], [1, 0.42, 1.8], [-1, 0.09, 0.9], [1, 0.24, -1.6], [-1, 0.42, 1.8], [-1, 0.24, -1.6], [1, 0.55, 3], [-1, 0.55, 3], [1, 0.02, 0.5], [-1, 0.02, 0.5], [1, 0.7, 2.2], [-1, 0.7, 2.2]] as const;
/** El accidente entero, en pasos cortos: la manera que toca ahí, con la variante que mejor cuadra con lo pintado. `ready`: ya se sabe por dónde va el coche; los trozos llegan después, por orden. */
export function* planCrashSteps(a: CrashStart, sites: CrashSites, track: TrackDefinition, most: number, ready?: (plan: CrashPlan) => void): Generator<void, CrashPlan> {
  const s = sites.at(a.t), n = track.points.length, rng = dice(a.seed ^ 0x5bd1), way = wayOf(track, a.t, { wet: a.wet ?? 0, walls: walled(s, track.points[Math.round(a.t * n) % n]), speed: a.speed, rng });
  const out = -bendAt(track, a.t).turn || Math.sign(s.axis(a.x, a.y).side) || (a.seed % 2 ? 1 : -1), own = WAYS[way], from = Math.floor(rng() * 3); let best: Ride | null = null, least = Infinity;
  for (let i = 0; i < own.length + TRIES.length; i++) {
    const t = TRIES[i - own.length], jolts: readonly Jolt[] = t ? [[0, 0.45, t[1], t[2]]] : own[(i + from) % own.length], r = yield* ride(a, jolts, (t ? t[0] : 1) * out, way === 'agua', s), f = flaws(r, s, a, way, out); yield;
    if (f < least) { least = f; best = r; } if (least < (i < own.length - 1 ? 12 : i < 11 ? 32 : 60)) break;
  }
  const m = best!, { list, wingAt, wheels } = shed(m, s, dice(a.seed), most), debris: Debris[] = [];
  for (let k = 0; k < 40; k++) m.car.push({ ...m.car[m.car.length - 1], v: 0 });
  const plan: CrashPlan = { duration: (m.car.length - 1) * STEP, step: STEP, car: m.car, hits: m.hits, debris, stoppedAt: m.stoppedAt, way, wingAt, wheels }; ready?.(plan);
  for (const o of list) { const d = yield* toss(o, s); debris.push(d); plan.duration = Math.max(plan.duration, (d.pos.length / 3 - 1) * STEP); yield; }
  return plan;
}

/** El coche en el segundo `t`. */
export function poseAt(plan: Pick<CrashPlan, 'car' | 'step'>, t: number): Pose {
  const u = Math.max(0, Math.min(plan.car.length - 1, t / plan.step)), i = Math.min(plan.car.length - 2, Math.floor(u)), a = plan.car[i], b = plan.car[i + 1], k = u - i;
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, a: a.a + (b.a - a.a) * k, v: a.v + (b.v - a.v) * k, floor: a.floor };
}

/** Cuánto se puede salir un coche por un lado (m desde el eje), en `along` metros desde `t`: hasta poco antes de lo primero que haya. */
export function roomSteps(track: TrackDefinition, s: CrashSite, t: number, side: 1 | -1, along: number, margin: number, most = 14): number[] {
  const n = track.points.length, lap = track.lapLengthMeters || n, out: number[] = [];
  for (let m = 0; m <= along; m += 5) {
    const p = track.points[((Math.round((t + m / lap) * n) % n) + n) % n]; let d = s.half;
    for (; d < s.half + most + margin; d += 0.7) { const x = p.x - Math.sin(p.angle) * d * side, y = p.y + Math.cos(p.angle) * d * side; if (s.inside(x, y) > 0 || s.floorAt(x, y) === 'agua' || s.axis(x, y).dist < d - 2) break; }
    out.push(Math.max(0, d - margin));
  }
  return out;
}
