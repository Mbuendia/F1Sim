/** Cómo es la pista en un punto: el radio de la curva ahí, de la que viene y de la que se deja. Lo usan los accidentes del motor y su dibujo. */
import type { TrackDefinition } from '../data/barcelonaTrack';

/** Radios de curva (m): por debajo del primero se frena fuerte; por encima del último es una recta. */
export const TIGHT = 85, MEDIUM = 190, STRAIGHT = 620;
const AHEAD = 90, BEHIND = 70;

/** El radio en ese punto, el de la curva que viene y el de la que se deja, y hacia dónde gira. */
export function bendAt(track: TrackDefinition, t: number): { here: number; next: number; past: number; turn: 1 | -1 | 0 } {
  const P = track.points, n = P.length, step = (track.lapLengthMeters || n) / n, at = (m: number) => P[((Math.round(t * n + m / step) % n) + n) % n].angle, bend = (m: number) => { const d = at(m + 12) - at(m - 12); return Math.atan2(Math.sin(d), Math.cos(d)) / 24; };
  let next = 0, past = 0; const here = bend(0);
  for (let m = 12; m <= AHEAD; m += 6) { const b = bend(m); if (Math.abs(b) > Math.abs(next)) next = b; }
  for (let m = 12; m <= BEHIND; m += 6) { const b = bend(-m); if (Math.abs(b) > Math.abs(past)) past = b; }
  const most = [here, next, past].find(b => Math.abs(b) > 1 / STRAIGHT) ?? 0, radius = (b: number) => 1 / Math.max(1e-5, Math.abs(b));
  return { here: radius(here), next: radius(next), past: radius(past), turn: Math.sign(most) as 1 | -1 | 0 };
}

/** En plena curva, o frenando para una cerrada. */
export function inCorner(track: TrackDefinition, t: number): boolean { const b = bendAt(track, t); return b.here < MEDIUM || b.next < TIGHT; }
