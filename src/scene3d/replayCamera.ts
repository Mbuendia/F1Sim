/**
 * [DC6] El operador de la repetición: dónde se pone para que se vea el golpe y cómo sigue al coche. Siempre igual para el mismo
 * accidente: va con el reloj de la repetición, no con el de la pantalla.
 */
import type { TrackDefinition } from '../data/barcelonaTrack';
import type { CameraView } from './cameras';
import type { CrashSite } from './crashSite';

type P = { x: number; y: number };
const ease = (k: number) => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };

/** Si entre dos puntos hay una barrera, que suele llevar su valla encima. */
const fenced = (s: CrashSite, a: P, b: P) => s.near((a.x + b.x) / 2, (a.y + b.y) / 2, Math.hypot(b.x - a.x, b.y - a.y) / 2 + 1).some(w => {
  const p = (a.x - w.ax) * w.nx + (a.y - w.ay) * w.ny, q = (b.x - w.ax) * w.nx + (b.y - w.ay) * w.ny; if (p * q >= 0) return false;
  const k = p / (p - q), l = ((a.x + (b.x - a.x) * k - w.ax) * (w.bx - w.ax) + (a.y + (b.y - a.y) * k - w.ay) * (w.by - w.ay)) / w.length; return l >= 0 && l <= w.length;
});
/** Lo que hay en medio entre la cámara y un coche: nada (0), una valla (1) o algo más alto (2). */
export function between(s: CrashSite, eye: P & { z: number }, p: P): 0 | 1 | 2 {
  const far = Math.hypot(p.x - eye.x, p.y - eye.y), near = Math.max(0, far - 3) / Math.max(far, 1e-3), z1 = s.heightAt(p.x, p.y) + 0.8;
  if (s.blocks(eye, { x: p.x, y: p.y, z: z1 }, near)) return 2;
  for (let m = 1.6; m < far - 3; m += 1.6) { const k = m / far; if (s.heightAt(eye.x + (p.x - eye.x) * k, eye.y + (p.y - eye.y) * k) > eye.z + (z1 - eye.z) * k) return 2; }
  return fenced(s, eye, { x: eye.x + (p.x - eye.x) * near, y: eye.y + (p.y - eye.y) * near }) ? 1 : 0;
}

/** Cuántos lados del plano tapa algo que está cerca de la cámara: el coche se ve, pero un cartel pegado estropea la imagen. */
const cramped = (s: CrashSite, eye: P & { z: number }, p: P) => {
  const far = Math.hypot(p.x - eye.x, p.y - eye.y) || 1, ux = (p.x - eye.x) / far * 4, uy = (p.y - eye.y) / far * 4, z = s.heightAt(p.x, p.y) + 0.8;
  return [1, -1].filter(k => s.blocks(eye, { x: p.x - uy * k, y: p.y + ux * k, z }, 0.6)).length;
};

/** Desde dónde se ve: enfrente del golpe, un poco más adelante, del lado de la pista y donde no haya nada en medio. `looks`: por dónde pasa el coche. */
export function* standSteps(track: TrackDefinition, s: CrashSite, o: { hit: P; end: P; looks: readonly P[]; /** Todo su recorrido: el operador no se pone donde le pase por encima. */ path: readonly P[] }): Generator<void, P & { z: number }> {
  const lap = track.lapLengthMeters || track.points.length, half = (track.trackWidthMeters || 12) / 2, n = track.points.length, mid = s.axis((o.hit.x + o.end.x) / 2, (o.hit.y + o.end.y) / 2), away = mid.side > 0 ? -1 : 1; let best: (P & { z: number }) | null = null, least = Infinity;
  for (const [ahead, side] of [[16, away], [28, away], [6, away], [42, away], [-10, away], [-26, away], [60, away], [80, away], [48, -away], [20, -away], [-20, -away], [75, -away], [6, -away], [34, -away], [0, away], [-6, -away]] as const) {
    const f = track.points[((Math.round((mid.t + ahead / lap) * n) % n) + n) % n], at = (d: number) => ({ x: f.x - Math.sin(f.angle) * d * side, y: f.y + Math.cos(f.angle) * d * side });
    let d = half - 0.4; while (d < half + 5.5) { const q = at(d + 0.9); if (s.inside(q.x, q.y) !== 0 || fenced(s, f, q)) break; d += 0.4; }
    for (const up of [d < half + 3 ? 2.9 : 4.2, 6.5, 10.5]) {
      const q = at(d), eye = { ...q, z: s.heightAt(q.x, q.y) + up }; let bad = Math.abs(Math.hypot(o.end.x - q.x, o.end.y - q.y) - 24) / 12 + Math.abs(ahead - 16) / 40 + (up > 7 ? 2 : up > 5 ? 1 : 0) + Math.max(0, 9 - Math.min(...o.path.map(p => Math.hypot(p.x - q.x, p.y - q.y)))) * 2;
      bad += [0, 2.5, 15][between(s, eye, o.hit)]; yield; bad += 2 * between(s, eye, o.end) + 2 * cramped(s, eye, o.hit) + cramped(s, eye, o.end); yield; for (const p of o.looks) { bad += between(s, eye, p) * 5 / o.looks.length; yield; }
      if (bad < least) { least = bad; best = eye; } yield;
    }
  }
  return best!;
}

/** Hasta dónde se abre el plano al final, y desde qué segundo. */
export interface Opening { x: number; y: number; wide: number; at: number }
const STEP = 1 / 60;
/** Sigue al coche con algo de retraso, pero sin perderlo. */
export function createOperator(eye: P & { z: number }, s: CrashSite, from: number, where: (t: number) => P, open: Opening | null) {
  let aim: (P & { z: number }) | null = null, t = from;
  const step = (p: P, dt: number) => {
    const z = s.heightAt(p.x, p.y) + 0.5; if (!aim) { aim = { ...p, z }; return; } const k = 1 - Math.exp(-dt * 7); aim.x += (p.x - aim.x) * k; aim.y += (p.y - aim.y) * k; aim.z += (z - aim.z) * k;
    // De cerca no puede retrasarse tanto: se le saldría del plano.
    const lag = Math.hypot(aim.x - p.x, aim.y - p.y), most = Math.min(2.2, Math.hypot(p.x - eye.x, p.y - eye.y) * 0.16); if (lag > most) { aim.x = p.x + (aim.x - p.x) * most / lag; aim.y = p.y + (aim.y - p.y) * most / lag; }
  };
  return (now: number, aspect: number): CameraView => {
    if (now < t) { aim = null; t = from; } if (!aim) step(where(t), 0); while (t + STEP <= now) { t += STEP; step(where(t), STEP); }
    const a = aim!, o = open ? ease((now - open.at) / 1.3) : 0, d = Math.max(6, Math.hypot(a.x - eye.x, a.y - eye.y)), wide = (11 + 2 * (1 - ease((now - from) / 0.8))) * (1 - o) + (open?.wide ?? 11) * o;
    return { position: eye, target: open ? { x: a.x + (open.x - a.x) * o, y: a.y + (open.y - a.y) * o, z: a.z } : { ...a }, fov: Math.max(9, Math.min(58, 2 * Math.atan(wide / 2 / d / Math.min(1.78, aspect)) * 180 / Math.PI)) };
  };
}
