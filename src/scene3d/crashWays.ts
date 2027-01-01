/**
 * [AV8] Las maneras de irse de la pista, sacadas de accidentes reales (docs/design/av8-choques/propuesta.md): cuál toca en cada sitio,
 * según la curva, el agua y si es urbano, y qué hace el coche en cada una.
 */
import type { TrackDefinition } from '../data/barcelonaTrack';
import { bendAt, MEDIUM, STRAIGHT, TIGHT } from '../simulation/Bends';
import type { CrashSite, Floor } from './crashSite';
export { bendAt };

export type CrashWay = 'recto' | 'cruzado' | 'trompo' | 'latigazo' | 'agua' | 'roce';
/** Un volantazo: cuándo empieza y cuánto dura (s), cuánto se desvía (rad; positivo, hacia fuera) y cuánto gira el coche (rad/s). */
export type Jolt = readonly [at: number, lasts: number, swerve: number, spin: number];

/** Cada manera, con sus variantes: se prueban hasta dar con una que cuadre con lo que hay pintado. */
export const WAYS: Record<CrashWay, readonly (readonly Jolt[])[]> = {
  // Bloquea en la frenada y no gira.
  recto: [[[0, 0.5, 0.05, 0.12]], [[0, 0.5, 0.13, 0.3]], [[0, 0.5, 0, -0.15]], [[0, 0.5, 0.22, 0.45]], [[0, 0.5, 0.32, 0.7]]],
  // Se le va la trasera: resbala de lado y toca primero con ella.
  cruzado: [[[0, 0.45, 0.17, -1.5]], [[0, 0.45, 0.27, -1.9]], [[0, 0.45, 0.1, -1.2]], [[0, 0.45, 0.38, -2.3]], [[0, 0.45, 0.22, -1.1]]],
  // Rápido: da la vuelta entera y llega de espaldas.
  trompo: [[[0, 0.35, 0.16, -3.2]], [[0, 0.35, 0.26, -3.8]], [[0, 0.35, 0.1, -2.7]], [[0, 0.35, 0.36, -4.4]], [[0, 0.3, 0.05, -4.8]], [[0, 0.25, 0.12, -6]]],
  // Pisa fuera, el coche se recoge de golpe y cruza la pista.
  latigazo: [[[0, 0.3, 0.09, 0.5], [0.3, 0.35, -0.42, -2.3]], [[0, 0.3, 0.09, 0.5], [0.3, 0.35, -0.3, -1.8]], [[0, 0.3, 0.12, 0.6], [0.3, 0.35, -0.58, -2.9]], [[0, 0.3, 0.06, 0.4], [0.3, 0.35, -0.22, -1.4]], [[0, 0.3, 0.12, 0.6], [0.3, 0.35, -0.75, -3.3]], [[0, 0.3, 0.05, 0.4], [0.3, 0.3, -0.9, -3.6]]],
  // Flota: gira como una peonza y casi no frena.
  agua: [[[0, 0.3, 0.06, 4]], [[0, 0.3, -0.08, -4.6]], [[0, 0.3, 0.14, 5.2]], [[0, 0.3, -0.17, -3.6]], [[0, 0.3, 0.24, 4.4]], [[0, 0.25, 0.03, 6.4]]],
  // Roza el muro de dentro, rompe la dirección y sigue recto.
  roce: [[[0, 0.3, -0.12, -0.3]], [[0, 0.3, -0.2, -0.4]], [[0, 0.3, -0.08, -0.15]], [[0, 0.3, -0.3, -0.5]]],
};

/** Qué manera toca. `wet`: de 0 (seco) a 1 (encharcada); `walls`: con los muros pegados a la pista. Una de cada cuatro veces, otra que también podría pasar ahí. */
export function wayOf(track: TrackDefinition, t: number, o: { wet: number; walls: boolean; speed: number; rng: () => number }): CrashWay {
  const { here, next, past } = bendAt(track, t), dice = o.rng(), rare = o.rng(), wet = o.wet > 0.25;
  const list: CrashWay[] = here > STRAIGHT && next > MEDIUM && past > MEDIUM ? (wet ? ['agua', 'latigazo'] : ['latigazo', 'trompo'])
    : next < TIGHT && next < here * 0.8 ? (wet ? ['cruzado', 'recto', 'trompo'] : ['recto', 'cruzado', 'trompo'])
    : here > MEDIUM && past < here * 0.7 ? ['latigazo', wet ? 'agua' : 'cruzado']
    : here < TIGHT ? ['cruzado', 'recto', 'trompo'] : here < MEDIUM ? (wet || dice < 0.6 ? ['cruzado', 'trompo'] : ['trompo', 'cruzado']) : ['trompo', wet ? 'agua' : 'latigazo'];
  // Entre muros, al entrar o en plena curva, lo suyo es rozar el de dentro.
  if (o.walls && (here < MEDIUM || next < MEDIUM) && dice < 0.38) return 'roce';
  // [DC5] Frenando también se va de atrás: a veces da media vuelta y llega de espaldas.
  return rare < 0.25 ? list[1] : rare > 0.82 ? list[2] ?? list[0] : list[0];
}

/** Cómo acaba, según el motivo del abandono que ya ha dado la carrera (null: da igual). */
export function endOf(reason: string): 'muro' | Floor | null {
  return /MURO|GRAVE/.test(reason) ? 'muro' : /GRAVA/.test(reason) ? 'grava' : /HIERBA/.test(reason) ? 'hierba' : /ESCAPATORIA/.test(reason) ? 'asfalto' : null;
}
/** Entre muros: a los dos lados hay algo duro a pocos metros del borde. */
export function walled(s: CrashSite, p: { x: number; y: number; angle: number }): boolean {
  return [1, -1].every(k => { for (let d = s.half; d < s.half + 5; d += 0.5) if (s.inside(p.x - Math.sin(p.angle) * d * k, p.y + Math.cos(p.angle) * d * k) > 0) return true; return false; });
}

/** Una salida sin abandono: `u`, de 0 (se va) a 1 (ya ha vuelto). Cuánto se separa (0–1) y cuánto se cruza (rad). */
export type OutWay = 'frenada' | 'ancho' | 'culebreo';
export function outWayOf(track: TrackDefinition, t: number, wet: number): OutWay {
  const b = bendAt(track, t); return wet > 0.25 ? 'culebreo' : Math.min(b.next, b.here) < TIGHT && b.next <= b.here * 1.2 ? 'frenada' : 'ancho';
}
const ease = (k: number) => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };
export const wander: Record<OutWay, (u: number) => readonly [aside: number, yaw: number]> = {
  // Recto por la escapatoria, casi se para y vuelve despacio.
  frenada: u => [ease(u / 0.3) * (1 - ease((u - 0.5) / 0.5)), 0],
  // Dos ruedas por fuera a la salida de la curva: poco y largo.
  ancho: u => [ease(u / 0.45) * (1 - ease((u - 0.6) / 0.4)), 0.035 * Math.sin(u * 14) * (1 - ease((u - 0.5) / 0.4)) * ease(u / 0.1)],
  // Patina: de lado a lado hasta que lo recoge.
  culebreo: u => [ease(u / 0.35) * (1 - ease((u - 0.52) / 0.48)), 0.42 * Math.sin(u * 21) * Math.exp(-3.2 * u) * ease(u / 0.06) * (1 - ease((u - 0.75) / 0.2))],
};
/**
 * [DC5] Un trompo del que se sigue, a los `t` segundos: gira mientras resbala y acaba la vuelta justo al pararse (`stop`); espera quieto y, al
 * arrancar, vuelve a su sitio en `BACK` metros (`moved`: los que lleva). `aside`, de 0 a 1: cuánto se ha apartado; `turn`, qué parte de la vuelta lleva.
 */
const BACK = 40;
export function spinAt(t: number, stop: number, moved: number): { aside: number; turn: number; run: number } {
  const k = Math.max(0, Math.min(1, t / stop)); return { aside: ease(k / 0.85) * (1 - ease(moved / BACK)), turn: ease(k / 0.97), run: k * (2 - k) };
}
/** Lo más que se aleja del borde de la pista el centro del coche en cada una (m): en el ancho solo salen dos ruedas. */
export const WIDEST: Record<OutWay, number> = { frenada: 8, ancho: 0.6, culebreo: 4.5 };
