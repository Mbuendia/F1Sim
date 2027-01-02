/**
 * [DC8, 02/01/2027] Multicámara: los recuadros de las luchas sobre la pista. Mira lo que llega a la pantalla, decide cuáles hay (Fights.ts), lleva la
 * cámara de cada uno (fightCamera.ts) y los pinta después de la carrera: uno por fotograma y por turnos, sin volver a calcular las sombras, y menos
 * veces si la carrera se frena. La monta la capa del muro la primera vez que se usa. Contrato: docs/design/dc8-multicamara/propuesta.md.
 */
import type { TrackDefinition } from '../data/barcelonaTrack';
import { carLivery } from '../data/liveries';
import type { RosterEntry } from '../engine/raceCars';
import { FightWatch, type FightNews, type FightState } from '../simulation/Fights';
import { raceStore } from '../state/raceStore';
import type { CarState, SafetyCarState } from '../types/f1';
import type { CameraView } from './cameras';
import type { WreckPose } from './crashLayer';
import { fightBox, fightRoom, isPhone, type Box } from './fightBoxes';
import { fightCameras, type FightCamera } from './fightCamera';
import type { RaceScene3D } from './RaceScene3D';

export interface FightDriver { id: number; code: string; name: string; color: string; position: number }
/** Un recuadro. `canvas`: dónde se pinta (lo pone la pantalla); `still`: sin animación. */
export interface FightShot { id: number; slot: number; box: Box; state: FightState; attacker: FightDriver; target: FightDriver; still: boolean; canvas: HTMLCanvasElement | null }
/** Lo que enseña la pantalla. `said`: lo que dice el lector de pantalla, una vez por lucha. */
export interface FightShow { list: FightShot[]; said: string }
export interface FightFrame {
  /** Está puesta la multicámara. */ on: boolean; cars: CarState[]; wrecks?: ReadonlyMap<number, WreckPose>; safetyCar: SafetyCarState | null; timeSec: number; /** Segundos de reloj. */ dt: number;
  /** La pista, en píxeles. */ size: readonly [number, number]; /** El coche de la imagen grande. */ followed: number | null; /** Una repetición, la celebración, los fuegos o el final. */ busy: boolean;
}
export interface FightLayer { frame(f: FightFrame): void; /** Después de pintar la carrera. */ after(): void; /** Aún pueden pintarse menos veces. */ readonly yielding: boolean; dispose(): void }

const MAX_GAP = 8, WARM_SEC = 2, /** Con «reducir movimiento», cada cuánto cambia la foto (s). */ PHOTO_SEC = 1;
interface Flight { camera: FightCamera; view: CameraView | null; /** Cuándo se pintó por última vez (s de reloj). */ at: number }

export function mountFights(o: { scene: RaceScene3D; track: TrackDefinition; circuitId: string; roster: () => readonly RosterEntry[]; teamId: string | null; still: boolean; onFights(show: FightShow | null): void }): FightLayer {
  const watch = new FightWatch(o.track), flights = new Map<number, Flight>(), said = new Map<number, string>();
  let make: (() => FightCamera) | null = null, show: FightShow | null = null, last = '', frame: FightFrame | null = null, due: FightShot | null = null, clock = 0, time: number | null = null, warm = false, waited = 0;
  // Cuánto tarda la carrera en pintarse, sin recuadros y con ellos, y cada cuántos fotogramas se pinta uno.
  let calm = 0, quiet = 0, pace = 0, judged = 0, gap = 1, since = 0;

  const leave = () => { if (!show) return; watch.step({ fast: null, slow: null, dt: 0, max: 0, own: new Set(), followed: null, busy: true }); flights.clear(); said.clear(); show = null; due = null; last = ''; time = null; o.scene.insetOff(); o.onFights(null); };
  const driver = (id: number, cars: CarState[]): FightDriver => {
    const e = o.roster().find(r => r.id === id), car = cars.find(c => c.id === id);
    return { id, code: e?.driver.code ?? '', name: e ? `${e.driver.firstName} ${e.driver.lastName}` : '', color: car ? carLivery(car.team).primary : '', position: car?.currentPosition ?? 0 };
  };

  return {
    get yielding() { return Boolean(show?.list.length) && !o.still && gap < MAX_GAP; },
    frame(f) {
      due = null; frame = f; if (!f.on) { leave(); return; }
      const { fast, slow } = raceStore.getState(), news = slow as FightNews | null, [w, h] = f.size, dt = Math.min(0.1, f.dt), low = o.scene.level === 'bajo', least = isPhone(w, h) ? 2 : 1;
      if (!show) { show = { list: [], said: '' }; o.onFights(show); }
      // De lejos los coches son puntos: la tarjeta gráfica se prepara antes para verlos de cerca.
      if (!warm) warm = o.scene.warmUp() || (waited += dt) > WARM_SEC;
      const fights = watch.step({ fast, slow: news, dt, max: Math.min(low ? 1 : 3, fightRoom(w, h)), own: new Set(o.roster().filter(r => r.team.id === o.teamId).map(r => r.id)), followed: f.followed, busy: f.busy || !warm });

      const ran = time === null ? 0 : Math.max(0, f.timeSec - time), paused = Boolean(news?.paused), n = Math.max(0, ...fights.map(x => x.slot + 1)), had = show.list.length; time = f.timeSec; clock += dt;
      for (const id of [...flights.keys()]) if (!fights.some(x => x.id === id)) { flights.delete(id); said.delete(id); }
      const list = fights.map((x): FightShot => ({ id: x.id, slot: x.slot, box: fightBox(w, h, x.slot, n), state: x.state, attacker: driver(x.attacker, f.cars), target: driver(x.target, f.cars), still: o.still || low, canvas: show!.list.find(y => y.id === x.id)?.canvas ?? null }));
      const now = JSON.stringify(list.map(({ id, box, state, attacker: a, target: b }) => [id, box, state, a.id, a.position, b.id, b.position]));
      if (now !== last) {
        last = now; let words = list.length ? show.said : '';
        for (const { id, attacker: a, target: b } of list) { const pair = [a.id, b.id].sort().join(); if (said.get(id) !== pair) { said.set(id, pair); words = `${a.name} ataca a ${b.name}`; } }
        show = { list, said: words }; o.onFights(show);
      }
      for (const { id, attacker, target, box } of list) {
        const A = f.cars.find(c => c.id === attacker.id), B = f.cars.find(c => c.id === target.id); let x = flights.get(id);
        if (!x) flights.set(id, x = { camera: (make ??= fightCameras(o.track, o.circuitId))(), view: null, at: -Infinity });
        if (A && B && (!paused || !x.view)) x.view = x.camera.view(A, B, box.w / box.h, ran, dt);
      }

      if (!list.length) { calm += (f.dt - calm) * Math.max(0.04, 1 / ++quiet); gap = Math.max(gap, least); return; }
      if (!had) { pace = calm ||= f.dt; judged = 0; gap = Math.max(least, gap - 1); }
      pace += (f.dt - pace) * 0.08; if ((judged += f.dt) > 0.5) { judged = 0; if (pace > calm * 1.1 + 0.0005 && gap < MAX_GAP) gap++; }
      since++; const wait = show.list.filter(x => x.canvas && flights.get(x.id)?.view && (paused ? flights.get(x.id)!.at < 0 : !o.still || clock - flights.get(x.id)!.at >= PHOTO_SEC)).sort((a, b) => flights.get(a.id)!.at - flights.get(b.id)!.at);
      if (wait.length && since >= Math.max(least, o.still ? 1 : gap)) due = wait[0];
    },
    after() {
      const x = due, out = x?.canvas, flight = x && flights.get(x.id); due = null; if (!frame || !out?.clientWidth || !flight?.view) return;
      since = 0; flight.at = clock; o.scene.inset({ cars: frame.cars, wrecks: frame.wrecks, safetyCar: frame.safetyCar, view: flight.view, timeSec: frame.timeSec, shadows: false }, out);
    },
    dispose() { leave(); },
  };
}
