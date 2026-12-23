/**
 * [GP5] La parrilla viva de la previa y la cámara de televisión, sin three.js (para poder probarlo): quién está junto a
 * cada coche, qué hace en cada paso de la cuenta atrás, qué se quita a los 15 segundos y desde dónde mira la cámara.
 * Coordenadas del mundo del juego (x este, y sur, en metros); `z` es la altura del suelo bajo cada hueco.
 * Cada hueco mira hacia `heading`: delante = (cos, sin) e izquierda = (sin, −cos), como el coche en la escena 3D.
 * [GP5, revisión con las fotos del usuario] La parrilla va escalonada (solo en la previa: cada coche en su cajón, uno a
 * cada lado); el equipo de cada coche se pone a su alrededor y por el lado del centro de la pista, que es donde queda
 * sitio, pasan los famosos de atrás hacia delante y se hace la entrevista.
 */
import { clockAt, intervieweeFor, type Commentator, type Interviewee, type PreRaceScript, type PreRaceShot, type PreRaceStep, type PreRaceStepId } from '../simulation/PreRace';

export interface GridSlot {
  carId: number;
  teamId: string;
  grid: number;
  own: boolean;
  x: number; y: number; z: number;
  heading: number;
  /** Lado del centro de la pista: 1 a su izquierda, −1 a su derecha (por defecto, el de su cajón: la pole, a la derecha). */
  inward?: 1 | -1;
  /** Metros del coche al centro de la pista (0 si no va escalonado). */
  toCenter?: number;
  /** Para el cartel delante del coche: número y nombre corto del piloto. */
  number?: number;
  short?: string;
}

export interface Point3 { x: number; y: number; z: number }
export interface PreRaceView { position: Point3; target: Point3; fov: number }

/** Las personas del paquete de la previa (Rocketbox, MIT, vestidas en los estudios de GP5). Sin el paquete, el
 *  mecánico de los boxes (CA7, que va con el juego) hace de mecánico. */
export const PRE_RACE_PEOPLE = ['mecanico', 'ingeniero', 'piloto', 'piloto-chaleco', 'rubia', 'canoso', 'camara', 'invitado-1', 'invitado-2', 'invitado-3', 'invitado-4', 'invitado-5', 'invitado-6'] as const;
export type PersonModel = typeof PRE_RACE_PEOPLE[number];
const GUESTS = ['invitado-1', 'invitado-2', 'invitado-3', 'invitado-4', 'invitado-5', 'invitado-6'] as const;

export type ActorKind = 'mecanico' | 'ingeniero' | 'equipo' | 'invitado' | 'piloto' | 'comentarista' | 'camara';
/** Animaciones de las personas; con el mecánico de los boxes (sin el paquete) se usan las suyas más parecidas. */
export type ActorClip = 'quieto' | 'andar' | 'correr' | 'hablar' | 'mirar' | 'animar' | 'foto' | 'entrevista' | 'entrevista-piloto' | 'entrevista-ingeniero';
export interface ActorBeat { at: number; x: number; y: number; heading: number; clip: ActorClip }
export interface PreRaceActor {
  id: string;
  kind: ActorKind;
  model: PersonModel;
  carId: number | null;
  teamId: string | null;
  /** Se ve desde `from` hasta `to` (s de la previa). */
  from: number;
  to: number;
  /** Dónde está y qué hace desde cada momento; andando o corriendo va hacia el siguiente. */
  beats: ActorBeat[];
  /** El piloto: cuándo se sienta en el coche (desde entonces lo que se ve es el casco del coche). */
  seatAt?: number;
  /** El entrevistador lleva el micro (en la mano del modelo). */
  mic?: boolean;
}

export type PropKind = 'manta' | 'caja-mantas' | 'refrigeracion' | 'generador' | 'ruedas-recambio' | 'pistola' | 'botella' | 'carro-ingeniero' | 'paraguas' | 'cartel' | 'cordon' | 'carro' | 'soporte-ruedas' | 'pantalla';
export interface PreRaceProp {
  id: string;
  kind: PropKind;
  /** La pieza de parrilla.glb (la manta de cada rueda es distinta: su rótulo). */
  node: string;
  carId: number | null;
  teamId: string | null;
  x: number; y: number; z: number;
  heading: number;
  to: number;
}

export interface PreRaceInterview {
  who: Interviewee;
  carId: number;
  subject: { x: number; y: number; heading: number };
  host: { x: number; y: number; heading: number };
  /** Hasta cuándo dura (el paso de 15 min). */
  end: number;
}

export interface PreRaceLayout {
  /** Coches que se ven en algún plano: solo ellos llevan su gente y sus cosas. */
  inView: number[];
  actors: PreRaceActor[];
  props: PreRaceProp[];
  /** La entrevista (solo en el Gran Premio). */
  interview: PreRaceInterview | null;
  /** Puntos que mira la cámara (para montar solo ahí el público de las gradas). */
  focus: Point3[];
}

export interface LayoutInput {
  script: PreRaceScript;
  slots: readonly GridSlot[];
  /** Lado del muro de boxes respecto a la izquierda de la parrilla: 1 izquierda, −1 derecha. */
  pitSide: 1 | -1;
  /** Puntos del pit lane, para la gente del equipo y las máquinas de los boxes. */
  pitLane?: readonly { x: number; y: number }[];
  /** Sol fuerte o lluvia: hay paraguas. */
  umbrellas: boolean;
  /** Ronda: elige el entrevistador. */
  commentator: Commentator;
  seed: number;
}

const WALK_MS = 1.4, RUN_MS = 3.2;
const fwd = (h: number) => ({ x: Math.cos(h), y: Math.sin(h) });
const left = (h: number) => ({ x: Math.sin(h), y: -Math.cos(h) });
/** Un punto respecto a un hueco: `a` metros hacia delante y `b` hacia la izquierda. */
export function local(slot: Pick<GridSlot, 'x' | 'y' | 'heading'>, a: number, b: number): { x: number; y: number } {
  const f = fwd(slot.heading), l = left(slot.heading);
  return { x: slot.x + f.x * a + l.x * b, y: slot.y + f.y * a + l.y * b };
}
const headingTo = (from: { x: number; y: number }, to: { x: number; y: number }) => Math.atan2(to.y - from.y, to.x - from.x);
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
/** Lado del centro de la pista: el de su cajón si no se dice (la pole, a la derecha; el centro, a su izquierda). */
export const inwardOf = (slot: GridSlot): 1 | -1 => slot.inward ?? (slot.grid % 2 ? 1 : -1);
/** Un punto a la altura del hueco: `a` hacia delante y `b` metros desde el centro de la pista hacia el coche. */
const center = (slot: GridSlot, a: number, b = 0) => local(slot, a, inwardOf(slot) * ((slot.toCenter ?? 0) - b));

function rng(seed: number) {
  let s = (Math.floor(seed) ^ 0x9e3779b9) >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let r = Math.imul(s ^ (s >>> 15), 1 | s); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
}

const stepOf = (script: PreRaceScript, id: PreRaceStepId): PreRaceStep | null => script.steps.find(s => s.id === id) ?? null;
const pole = (slots: readonly GridSlot[]) => slots.reduce((a, b) => (b.grid < a.grid ? b : a));
const ownFirst = (slots: readonly GridSlot[]) => slots.filter(s => s.own).sort((a, b) => a.grid - b.grid)[0] ?? pole(slots);
const byGrid = (slots: readonly GridSlot[], grid: number) => slots.find(s => s.grid === grid) ?? null;

// ── La entrevista ──

/**
 * Dónde se pone el entrevistador respecto a quien entrevista, medido en los estudios de Blender (scripts/blender/
 * previa-personas.py): x a la izquierda e y hacia atrás de quien habla (que mira hacia −y), en metros, y hacia dónde
 * mira (`yaw`, rad: 0 = como quien habla). El micro llega a su boca con la postura de entrevista de cada uno.
 */
export const INTERVIEW_POSE: Record<Commentator, Record<Interviewee, { x: number; y: number; yaw: number }>> = {
  rubia: { piloto: { x: -0.314, y: -0.4607, yaw: 1.9548 }, ingeniero: { x: -0.3085, y: -0.4607, yaw: 1.9548 } },
  canoso: { piloto: { x: -0.3402, y: -0.4941, yaw: 1.9548 }, ingeniero: { x: -0.3347, y: -0.4942, yaw: 1.9548 } },
};

/** Quien habla, junto al morro de tu mejor coche por el lado del centro de la pista, de espaldas al coche y algo girado
 *  hacia delante; el entrevistador, donde lo pone su estudio. */
export function interviewSpot(slots: readonly GridSlot[], commentator: Commentator = 'rubia'): Omit<PreRaceInterview, 'end'> {
  const o = ownFirst(slots), into = inwardOf(o), who = intervieweeFor(o.grid);
  const at = local(o, 1.3, into * 2.5);
  const heading = o.heading - into * (Math.PI / 2 - 0.5);
  const pose = INTERVIEW_POSE[commentator][who];
  const host = local({ ...at, heading }, -pose.y, pose.x);
  const f = fwd(heading), l = left(heading);
  const look = { x: f.x * Math.cos(pose.yaw) + l.x * Math.sin(pose.yaw), y: f.y * Math.cos(pose.yaw) + l.y * Math.sin(pose.yaw) };
  return { who, carId: o.carId, subject: { ...at, heading }, host: { ...host, heading: Math.atan2(look.y, look.x) } };
}

// ── La cámara ──

function shotView(shot: PreRaceShot, k: number, slots: readonly GridSlot[], pitSide: 1 | -1): PreRaceView {
  const p = pole(slots), o = ownFirst(slots), s = pitSide, into = inwardOf(o);
  const up = (q: { x: number; y: number }, slot: GridSlot, z: number): Point3 => ({ x: q.x, y: q.y, z: slot.z + z });
  const lerp = (a: Point3, b: Point3, u: number): Point3 => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: a.z + (b.z - a.z) * u });
  if (shot === 'entrevista') {
    // Delante de quien habla y algo a su izquierda: se le ve la cara y, a la derecha, el entrevistador de perfil con el
    // micro; detrás, su coche con el equipo.
    const frame = interviewSpot(slots).subject;
    return { position: lerp(up(local(frame, 2.6, 0.8), o, 1.64), up(local(frame, 2.3, 0.65), o, 1.6), k), target: up(local(frame, 0.15, -0.1), o, 1.5), fov: 34 };
  }
  if (shot === 'parrilla') {
    // Dron sobre el centro de la pista que baja por la parrilla desde la pole hasta tu coche (cuanto peor sales, más baja).
    const deep = byGrid(slots, Math.max(4, o.grid)) ?? p;
    const ahead = byGrid(slots, Math.min(slots.length, deep.grid + 3)) ?? deep;
    const fourth = byGrid(slots, Math.min(4, slots.length)) ?? p;
    // [RV1] Sale a 4 m de la pole: a 7 m la cámara nacía dentro del travesaño del pórtico de salida y todo se veía gris.
    const start = up(center(p, 4), p, 8.5), end = up(center(deep, 8), deep, 6.5);
    return { position: lerp(start, end, k), target: lerp(up(center(fourth, 0), fourth, 0.6), up(center(ahead, 0), ahead, 0.5), k), fov: 50 };
  }
  // De tres cuartos y alta (por encima de los mecánicos), por el lado del centro: tu piloto, ya con el mono, va al coche
  // y se sienta.
  if (shot === 'piloto') return { position: lerp(up(local(o, 2.2, into * 4.4), o, 3.4), up(local(o, 1.8, into * 4.0), o, 3.2), k), target: up(local(o, -0.4, into * 0.2), o, 0.7), fov: 40 };
  // Baja, delante de la pole, mirando hacia atrás: los coches en sus cajones, uno a cada lado.
  if (shot === 'motores') return { position: lerp(up(center(p, 10), p, 0.9), up(center(p, 8.5), p, 0.85), k), target: up(center(p, -40), p, 0.6), fov: 42 };
  const deep = byGrid(slots, Math.min(10, slots.length)) ?? p;
  // Grúa sobre el muro de boxes que sube despacio: los mecánicos se llevan mantas y generadores.
  const wall = { ...center(p, 0), heading: p.heading };
  return { position: lerp(up(local(wall, -6, s * 10), p, 12), up(local(wall, -10, s * 10), p, 14), k), target: up(center(deep, 0), deep, 0), fov: 52 };
}

/** La cámara de televisión en un momento de la previa; con «reducir movimiento» cada plano va quieto. */
export function preRaceCamera(script: PreRaceScript, slots: readonly GridSlot[], pitSide: 1 | -1, t: number, still = false): PreRaceView {
  const { step } = clockAt(script, t);
  const k = still ? 0 : Math.max(0, Math.min(1, (t - step.start) / Math.max(0.001, step.end - step.start)));
  const ease = k * k * (3 - 2 * k);
  return shotView(step.shot, ease, slots, pitSide);
}

// ── La parrilla viva ──

/** Momentos clave del guion (s de la previa). `suitUp`: el piloto ya lleva el mono puesto (cambia en un corte de plano). */
export function preRaceMoments(script: PreRaceScript): { seatAt: number; suitUp: number; guestsLeave: number; clearAt: number; propsOff: number; end: number } {
  const s3 = stepOf(script, '3min'), s5 = stepOf(script, '5min'), s1 = stepOf(script, '1min'), s15 = stepOf(script, '15s');
  const seatAt = s3 ? s3.start + Math.min(2, (s3.end - s3.start) * 0.4) : s5 ? (s5.start + s5.end) / 2 : 0;
  const guestsLeave = s1 ? s1.start : s15 ? s15.start : script.duration;
  const clearAt = s15 ? s15.start : script.duration;
  return { seatAt, suitUp: s3 ? s3.start : 0, guestsLeave, clearAt, propsOff: clearAt + Math.min(1.5, (script.duration - clearAt) * 0.3), end: script.duration };
}

/** Coches que se ven: los ocho primeros de la parrilla, los tuyos con el de delante y el de detrás, y hasta tres por
 *  detrás de tu primer coche (hasta donde baja el dron). */
export function slotsInView(slots: readonly GridSlot[]): GridSlot[] {
  const own = slots.filter(s => s.own).map(s => s.grid);
  const deepest = own.length ? Math.min(...own) + 3 : 0;
  return slots.filter(s => s.grid <= 8 || s.grid <= deepest || own.some(g => Math.abs(g - s.grid) <= 1));
}

/** Los coches con todo su equipo (mecánicos en las cuatro ruedas, ingeniero y piloto): los ocho primeros y los tuyos
 *  con sus vecinos. Los demás que se ven, de paso del dron, llevan sus cosas y tres mecánicos. */
function fullCrew(slot: GridSlot, slots: readonly GridSlot[]): boolean {
  return slot.grid <= 8 || slots.some(s => s.own && Math.abs(s.grid - slot.grid) <= 1);
}

/** Las cosas de cada coche: dónde van respecto a él (`a` delante, `b` a su izquierda). */
function carProps(slot: GridSlot, umbrellas: boolean, to: number): PreRaceProp[] {
  const into = inwardOf(slot), out = -into;
  const put = (kind: PropKind, node: string, a: number, b: number, turn = 0): PreRaceProp =>
    ({ id: `${node}-${slot.carId}`, kind, node, carId: slot.carId, teamId: slot.teamId, ...local(slot, a, b), z: slot.z, heading: slot.heading + turn, to });
  const list = [
    // Las mantas, en las cuatro ruedas (cada una con su rótulo), y su caja de control en el suelo.
    put('manta', 'manta-FL', 1.71, 0.77), put('manta', 'manta-FR', 1.71, -0.77), put('manta', 'manta-RL', -1.71, 0.72), put('manta', 'manta-RR', -1.71, -0.72),
    put('caja-mantas', 'caja-mantas', -0.5, into * 1.25),
    // El aire acondicionado a la derecha del coche, con el tubo metido en el pontón (va modelado así).
    put('refrigeracion', 'refrigeracion', 0.55, -1.75),
    put('generador', 'generador', -3.7, into * 0.6),
    put('ruedas-recambio', 'ruedas-recambio', -4.1, out * 1.1),
    put('pistola', 'pistola', 2.3, out * 1.25, 0.6),
    put('botella', 'botella', -3.0, out * 1.7),
    // El carro del ingeniero, con las pantallas hacia el coche.
    put('carro-ingeniero', 'carro-ingeniero', -1.3, into * 2.3, into > 0 ? 0 : Math.PI),
    // El cartel con su número y nombre, mirando hacia delante, y el cordón del equipo.
    put('cartel', 'cartel', 3.4, 0, Math.PI),
    put('cordon', 'cordon', 4.4, 0),
  ];
  if (umbrellas) list.push(put('paraguas', 'paraguas', 0.1, into * 1.2));
  return list;
}

export function preRaceLayout(input: LayoutInput): PreRaceLayout {
  const { script, slots, pitSide: side, seed } = input;
  if (!slots.length) return { inView: [], actors: [], props: [], interview: null, focus: [] };
  const rand = rng(seed), m = preRaceMoments(script), end = script.duration;
  const view = slotsInView(slots);
  const actors: PreRaceActor[] = [], props: PreRaceProp[] = [];
  const s15min = stepOf(script, '15min');
  const interview: PreRaceInterview | null = s15min ? { ...interviewSpot(slots, input.commentator), end: s15min.end } : null;
  /** Hacia fuera de la parrilla: `way` es el lado (1 izquierda del coche, −1 derecha). */
  const walkOut = (from: { x: number; y: number }, slot: GridSlot, at: number, run = false, way: number = side): ActorBeat[] => {
    const outPt = local({ x: from.x, y: from.y, heading: slot.heading }, (rand() - 0.5) * 3, way * (9 + rand() * 4));
    const time = dist(from, outPt) / (run ? RUN_MS : WALK_MS);
    const h = headingTo(from, outPt), clip: ActorClip = run ? 'correr' : 'andar';
    return [{ at, x: from.x, y: from.y, heading: h, clip }, { at: at + time, x: outPt.x, y: outPt.y, heading: h, clip }];
  };
  const lastAt = (beats: ActorBeat[]) => beats[beats.length - 1].at;
  const facing = (p: { x: number; y: number }, slot: GridSlot, a: number, b: number) => headingTo(p, local(slot, a, b));

  for (const slot of view) {
    const into = inwardOf(slot);
    props.push(...carProps(slot, input.umbrellas, m.propsOff));
    // Cuatro mecánicos, uno en cada rueda (por fuera), sin casco; a los 15 s se van corriendo con las mantas.
    const wheels: [number, number, number, ActorClip][] = [[1.75, 1.45, 0.77, 'quieto'], [1.75, -1.45, -0.77, 'mirar'], [-1.65, 1.42, 0.72, 'hablar'], [-1.65, -1.42, -0.72, 'quieto']];
    const full = fullCrew(slot, slots);
    wheels.forEach(([a, b, wb, clip], i) => {
      if (!full && i > 2) return;
      const at = local(slot, a, b), look = facing(at, slot, a > 0 ? 1.71 : -1.71, wb);
      const beats: ActorBeat[] = [{ at: 0, ...at, heading: look, clip }, ...walkOut(at, slot, m.clearAt + 0.2 + i * 0.2, true, Math.sign(b))];
      actors.push({ id: `mecanico-${slot.carId}-${i}`, kind: 'mecanico', model: 'mecanico', carId: slot.carId, teamId: slot.teamId, from: 0, to: lastAt(beats), beats });
    });
    if (!full) continue;
    // El ingeniero de pista junto al cockpit, con la tableta (el tuyo, si no sales entre los tres primeros, da la entrevista).
    const eng = local(slot, -0.3, into * 1.6), engLook = facing(eng, slot, 0.2, 0);
    const engBeats: ActorBeat[] = [];
    if (interview && interview.who === 'ingeniero' && interview.carId === slot.carId) {
      engBeats.push({ at: 0, ...interview.subject, clip: 'entrevista' });
      engBeats.push({ at: interview.end, x: interview.subject.x, y: interview.subject.y, heading: headingTo(interview.subject, eng), clip: 'andar' });
      engBeats.push({ at: interview.end + dist(interview.subject, eng) / WALK_MS, ...eng, heading: engLook, clip: 'quieto' });
    } else engBeats.push({ at: 0, ...eng, heading: engLook, clip: 'quieto' });
    // «Despejad la parrilla»: también se va corriendo, detrás de los mecánicos.
    engBeats.push(...walkOut(eng, slot, Math.max(lastAt(engBeats) + 0.5, m.clearAt + 0.6), true, into));
    actors.push({ id: `ingeniero-${slot.carId}`, kind: 'ingeniero', model: 'ingeniero', carId: slot.carId, teamId: slot.teamId, from: 0, to: lastAt(engBeats), beats: engBeats });
    // El piloto: con el mono bajado y el chaleco hasta el paso de 3 min (cambia en el corte de plano); luego con el mono
    // puesto, va al coche y se sienta. El tuyo, si sales entre los tres primeros, da la entrevista.
    const stand = local(slot, 1.2, into * 1.9), seat = local(slot, 0.2, into * 0.95);
    const seatAt = slot.own ? m.seatAt : Math.max(0, m.seatAt - 0.6 - rand() * 1.5);
    const standLook = facing(stand, slot, 0, 0);
    if (m.suitUp > 0) {
      const beats: ActorBeat[] = [];
      if (interview && interview.who === 'piloto' && interview.carId === slot.carId) {
        beats.push({ at: 0, ...interview.subject, clip: 'entrevista' });
        beats.push({ at: interview.end, x: interview.subject.x, y: interview.subject.y, heading: headingTo(interview.subject, stand), clip: 'andar' });
        beats.push({ at: interview.end + dist(interview.subject, stand) / WALK_MS, ...stand, heading: standLook, clip: 'hablar' });
      } else beats.push({ at: 0, ...stand, heading: standLook, clip: rand() < 0.5 ? 'hablar' : 'quieto' });
      actors.push({ id: `piloto-chaleco-${slot.carId}`, kind: 'piloto', model: 'piloto-chaleco', carId: slot.carId, teamId: slot.teamId, from: 0, to: Math.min(m.suitUp, seatAt), beats });
    }
    const walkSeat = Math.max(m.suitUp, seatAt - 1.4);
    const suited: ActorBeat[] = [{ at: 0, ...stand, heading: standLook, clip: 'quieto' }, { at: walkSeat, ...stand, heading: headingTo(stand, seat), clip: 'andar' }, { at: seatAt, ...seat, heading: slot.heading, clip: 'quieto' }];
    actors.push({ id: `piloto-${slot.carId}`, kind: 'piloto', model: 'piloto', carId: slot.carId, teamId: slot.teamId, from: Math.min(m.suitUp, seatAt), to: seatAt, beats: suited, seatAt });
  }

  // La entrevista (solo en el Gran Premio): el entrevistador con el micro y el cámara que la graba; luego se van.
  if (interview) {
    const o = slots.find(s => s.carId === interview.carId)!;
    const host: ActorBeat[] = [{ at: 0, ...interview.host, clip: interview.who === 'piloto' ? 'entrevista-piloto' : 'entrevista-ingeniero' }, ...walkOut(interview.host, o, interview.end + 0.3, false, inwardOf(o))];
    actors.push({ id: 'comentarista', kind: 'comentarista', model: input.commentator, carId: null, teamId: null, from: 0, to: lastAt(host), beats: host, mic: true });
    // El cámara que graba la entrevista, junto a la cámara de la tele (fuera del plano).
    const frame = interview.subject, cam = local(frame, 2.5, 1.35);
    const camBeats: ActorBeat[] = [{ at: 0, ...cam, heading: headingTo(cam, frame), clip: 'quieto' }, ...walkOut(cam, o, interview.end + 0.5, false, inwardOf(o))];
    actors.push({ id: 'camara-entrevista', kind: 'camara', model: 'camara', carId: null, teamId: null, from: 0, to: lastAt(camBeats), beats: camBeats });
  }
  // Otro cámara graba el coche de la pole desde delante, por fuera (sin taparlo desde el centro), hasta que se despeja.
  const p = pole(slots), pCam = local(p, 2.6, -inwardOf(p) * 1.7);
  const poleCam: ActorBeat[] = [{ at: 0, ...pCam, heading: headingTo(pCam, local(p, 0.4, 0)), clip: 'quieto' }, ...walkOut(pCam, p, m.clearAt + 0.4, true, -inwardOf(p))];
  actors.push({ id: 'camara-pole', kind: 'camara', model: 'camara', carId: null, teamId: null, from: 0, to: lastAt(poleCam), beats: poleCam });

  // Los famosos: andan por el centro de la pista de atrás hacia delante y se paran a mirar uno o dos coches; al empezar
  // el último minuto se van.
  const route = view.filter(s => s.grid <= 9 || s.own).sort((a, b) => b.grid - a.grid);
  for (let i = 0; i < GUESTS.length && route.length; i++) {
    const first = route[i % route.length], second = route[Math.min(route.length - 1, (i % route.length) + 1)];
    const start = center(first, -6 - rand() * 3);
    const stop1 = center(first, -0.6 - rand() * 0.8, 0.75), stop2 = center(second, -0.4 - rand() * 0.8, 0.75);
    const look1 = facing(stop1, first, 0, 0), look2 = facing(stop2, second, 0.3, 0);
    const pose = (): ActorClip => (['foto', 'quieto', 'hablar', 'foto', 'animar'] as const)[Math.floor(rand() * 5)];
    const t0 = rand() * 1.5, t1 = t0 + dist(start, stop1) / WALK_MS, t2 = t1 + 3.5 + rand() * 2, t3 = t2 + dist(stop1, stop2) / WALK_MS;
    const beats: ActorBeat[] = [
      { at: 0, ...start, heading: headingTo(start, stop1), clip: 'quieto' },
      { at: t0, ...start, heading: headingTo(start, stop1), clip: 'andar' },
      { at: t1, ...stop1, heading: look1, clip: pose() },
    ];
    if (second !== first && t3 < m.guestsLeave - 1) beats.push({ at: t2, ...stop1, heading: headingTo(stop1, stop2), clip: 'andar' }, { at: t3, ...stop2, heading: look2, clip: pose() });
    const last = beats[beats.length - 1], lastSlot = beats.length > 3 ? second : first;
    beats.push(...walkOut(last, lastSlot, Math.max(last.at + 1, m.guestsLeave + rand() * 0.8), false, inwardOf(lastSlot)));
    actors.push({ id: `invitado-${i}`, kind: 'invitado', model: GUESTS[i], carId: null, teamId: null, from: 0, to: Math.min(lastAt(beats), m.clearAt), beats });
  }

  // Gente del equipo en el pit lane, delante de los boxes, y las máquinas de los boxes; se quedan toda la previa.
  const lane = input.pitLane ?? [];
  if (lane.length) {
    for (const slot of view.filter(s => s.grid <= 4 || s.own)) {
      let near = lane[0];
      for (const q of lane) if (dist(q, slot) < dist(near, slot)) near = q;
      const outV = { x: near.x - slot.x, y: near.y - slot.y }, d = Math.hypot(outV.x, outV.y) || 1;
      const ux = outV.x / d, uy = outV.y / d;
      const front = { x: near.x + ux * 4, y: near.y + uy * 4 };
      const back = headingTo(front, slot);
      for (let i = 0; i < 2; i++) {
        const at = { x: front.x + -uy * (i * 1.6 - 0.8), y: front.y + ux * (i * 1.6 - 0.8) };
        actors.push({ id: `equipo-${slot.carId}-${i}`, kind: 'equipo', model: 'mecanico', carId: slot.carId, teamId: slot.teamId, from: 0, to: end, beats: [{ at: 0, ...at, heading: back, clip: i ? 'mirar' : 'quieto' }] });
      }
      const inside = { x: near.x + ux * 8, y: near.y + uy * 8 };
      (['carro', 'soporte-ruedas', 'pantalla'] as const).forEach((kind, i) => {
        props.push({ id: `${kind}-${slot.carId}`, kind, node: kind, carId: slot.carId, teamId: slot.teamId, x: inside.x + -uy * (i * 2.2 - 2.2), y: inside.y + ux * (i * 2.2 - 2.2), z: slot.z, heading: back, to: end + 1 });
      });
    }
  }

  const focus = script.steps.map(st => preRaceCamera(script, slots, side, (st.start + st.end) / 2).target);
  return { inView: view.map(s => s.carId), actors, props, interview, focus };
}

/** Dónde está un personaje y qué hace en un momento de la previa. */
export function actorAt(actor: PreRaceActor, t: number): { visible: boolean; x: number; y: number; heading: number; clip: ActorClip } {
  const beats = actor.beats;
  let i = 0;
  while (i + 1 < beats.length && beats[i + 1].at <= t) i++;
  const b = beats[i], next = beats[i + 1];
  const moving = next && (b.clip === 'andar' || b.clip === 'correr') && t > b.at;
  const u = moving ? Math.max(0, Math.min(1, (t - b.at) / Math.max(0.001, next.at - b.at))) : 0;
  return {
    visible: t >= actor.from && t < actor.to,
    x: b.x + (moving ? (next.x - b.x) * u : 0),
    y: b.y + (moving ? (next.y - b.y) * u : 0),
    heading: b.heading,
    clip: b.clip,
  };
}

/** Asientos de las gradas cerca de lo que mira la cámara: solo ahí se monta el público con figuras. */
export function seatsNear<T extends { x: number; y: number }>(seats: readonly T[], focus: readonly { x: number; y: number }[], radius: number, max: number): T[] {
  const r2 = radius * radius;
  const near = seats.filter(s => focus.some(f => (s.x - f.x) ** 2 + (s.y - f.y) ** 2 <= r2));
  if (near.length <= max) return near;
  const step = near.length / max;
  return Array.from({ length: max }, (_, i) => near[Math.floor(i * step)]);
}

/** Sin el paquete de la previa (la primera vez, sin conexión) solo quedan los mecánicos, con el modelo de los boxes. */
export function availableActors(actors: readonly PreRaceActor[], loaded: ReadonlySet<PersonModel>): PreRaceActor[] {
  return actors.filter(a => loaded.has(a.model));
}
