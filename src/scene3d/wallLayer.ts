/**
 * [AV5] La capa del muro sobre el circuito 3D: el muro alto con su valla y el altillo (toda la carrera), el comisario, el
 * equipo que sale a celebrar cuando tu coche cruza la meta (las reglas y el guion, en src/simulation/WallParty.ts) y los
 * coches que siguen de largo tras la bandera a cuadros. La monta RaceCanvas con import() cuando el circuito ya está
 * cargado, así que no pesa en el paquete principal. Solo mira la carrera: no cambia nada del motor.
 */
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type * as THREE from 'three';
import type { TrackDefinition } from '../data/barcelonaTrack';
import type { RosterEntry } from '../engine/raceCars';
import { carLivery } from '../data/liveries';
import { modelUrl } from '../renderer/carModel3d';
import { loadModel } from '../renderer/modelScene';
import type { GpObjective } from '../simulation/Board';
import { PARTY_TIMES, PARTY_TITLE, WallPartyRun, type Arrival } from '../simulation/WallParty';
import { raceStore } from '../state/raceStore';
import type { CarState } from '../types/f1';
import { calculateCarWorldPosition } from '../utils/carPosition';
import type { CameraView } from './cameras';
import { CREW_MODEL } from './pitCrew3d';
import { buildPitWall, wallSite, type WallSite } from './pitWall';
import type { RaceScene3D, WallLamp } from './RaceScene3D';
import { reliefFor } from './relief';
import { createWallCrew, fallbackCrew, type CrewModels, type MarshalDuty, type WallCrew } from './wallCrew';
export { createWallCrew, fallbackCrew };

/** Lo que enseña el rótulo (null: no hay corte de cámara). `caption`: si ya toca enseñar el resultado. */
export interface PartyShow { position: number; name: string; team: string; color: string; title: string; caption: boolean }
/** Lo que la aplicación le dice a la celebración: el objetivo de la junta y a quién avisar para que el podio espere. */
export interface PartyLink { objective: GpObjective | null; onHold(hold: boolean): void }

/** Tras la bandera a cuadros, los coches sueltan el acelerador hasta esta velocidad (m/s), como mucho a este ritmo (m/s²). */
const COAST = { speed: 50, ease: 8, brake: 20, grip: 22, braking: 14, side: 0.55 };
/** Más lejos que esto de la cámara (m), la gente del muro no se mueve ni se dibuja. */
const NEAR_M = 450;

/** Los coches que ya han cruzado la meta siguen de largo y van soltando el acelerador hasta la entrada de los boxes. */
export function createCoast(track: TrackDefinition) {
  const pts = track.points, n = pts.length, L = track.lapLengthMeters, ds = L / n, wrap = (t: number) => ((t % 1) + 1) % 1;
  // A cuánto se puede ir en cada punto: por el giro de la pista y por la frenada de la curva que viene.
  const limit = pts.map((_, i) => { const a = pts[(i + n - 2) % n].angle, b = pts[(i + 2) % n].angle, turn = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) / (4 * ds); return Math.sqrt(COAST.grip / Math.max(turn, 1e-4)); });
  for (let k = 2 * n; k > 0; k--) { const i = k % n; limit[i] = Math.min(limit[i], Math.sqrt(limit[(i + 1) % n] ** 2 + 2 * COAST.braking * ds)); }
  const running = new Set<number>(), coasting = new Map<number, { progress: number; from: number; v: number; lateral: number; side: number }>();
  return {
    /** `dt`: segundos de carrera que han pasado. Devuelve los mismos coches, con los que han acabado siguiendo de largo. */
    step(cars: CarState[], dt: number): CarState[] {
      return cars.map(car => {
        if (car.status !== 'finished') { running.add(car.id); coasting.delete(car.id); return car; }
        let c = coasting.get(car.id);
        if (!c) { if (!running.has(car.id) || car.isInPitLane) return car; coasting.set(car.id, c = { progress: car.progress, from: car.progress, v: car.currentSpeedKmh / 3.6, lateral: car.lateralOffset, side: (car.lateralOffset < 0 ? -1 : 1) * COAST.side }); }
        const here = wrap(c.progress); if (c.progress - c.from > 0.1 && here > track.pitEntryT) return car; // ya ha entrado en los boxes
        c.v = Math.max(c.v - COAST.brake * dt, Math.min(limit[Math.floor(here * n) % n], c.v > COAST.speed ? c.v - COAST.ease * dt : COAST.speed));
        c.progress += (c.v * dt) / L; c.lateral += (c.side - c.lateral) * Math.min(1, dt * 0.6);
        const next = { ...car, status: 'running' as const, progress: c.progress, trackT: wrap(c.progress), lateralOffset: c.lateral, targetLateralOffset: c.side, currentSpeedKmh: c.v * 3.6 };
        return Object.assign(next, calculateCarWorldPosition(next, track));
      });
    },
  };
}

export interface WallLayer {
  /** Un fotograma: los coches (con los que siguen de largo) y, si hay corte, la cámara de la celebración y a quién enfoca. */
  frame(f: { cars: CarState[]; dt: number; raceTimeSec: number; aspect: number }): { cars: CarState[]; view: CameraView | null; carId: number | null };
  /** Focos que alumbran el muro de noche mientras dura el corte. */
  lamps: WallLamp[];
  /** Dónde ha quedado la cámara. */
  eye: { x: number; y: number } | null;
  skip(): void;
  dispose(): void;
}

/** De noche el muro y la recta son de lo más iluminado del circuito: tres focos altos, desde el otro lado de la pista. */
function wallLamps(site: WallSite, heightAt: (x: number, y: number) => number): WallLamp[] {
  return [-16, 0, 16].map(u => { const f = site.at(u), z = heightAt(f.x, f.y); return { x: f.x + f.nx * 14, y: f.y + f.ny * 14, z: z + 12, aim: { x: f.x, y: f.y, z: z + 2.6 }, intensity: 400 }; });
}

export function mountWall(o: { scene: RaceScene3D; track: TrackDefinition; circuitId: string; base: string; roster: () => readonly RosterEntry[]; teamId: string | null; still: boolean; shadows: boolean; link: () => PartyLink | null; onShow: (show: PartyShow | null) => void }): WallLayer {
  const { track, circuitId } = o, relief = reliefFor(circuitId), heightAt = (x: number, y: number) => relief?.groundHeight(x, y) ?? 0;
  const site = wallSite(track, circuitId), coast = createCoast(track), run = new WallPartyRun({ teamId: o.teamId, still: o.still });
  const wall = site ? buildPitWall(site, heightAt, o.shadows) : null; if (wall) o.scene.addPreRace(wall.group);
  // La lista de pilotos puede llegar después que el circuito: los colores se toman cuando ya está (los mecánicos salen al final).
  const livery = { primary: '#444b55', secondary: '#ffffff' }; let dressed = false;
  const dress = () => { const own = dressed ? undefined : o.roster().find(e => e.team.id === o.teamId); if (own) { const { primary, secondary } = carLivery(own.team); Object.assign(livery, { primary, secondary }); dressed = true; } };
  const small = typeof window !== 'undefined' && window.matchMedia?.('(max-width: 700px)').matches === true;
  const input = { track, circuitId, heightAt, livery, small, still: o.still };

  // --- La gente: el comisario, al montar la capa; los mecánicos, cuando se acerca el final ---
  let crew: WallCrew | null = null, models: CrewModels | null = null, dead = false, asked = false, ready = false, warm = false, fresh = 0, shown: PartyShow | null = null, level: string | null = null, hold = false, clock = 0, wavingFor = 0;
  const loaded: GLTF[] = [], get = async (file: string) => { const g = await loadModel(modelUrl(o.base, file)); loaded.push(g); if (dead) release(g); return g; };
  const seat = (next: WallCrew) => { if (dead) { next.dispose(); return; } crew?.dispose(); crew = next; level = null; fresh = 4; o.scene.addPreRace(next.group); };
  const spare = () => get(CREW_MODEL).then(model => { ready = true; models = null; seat(fallbackCrew({ ...input, model })); }).catch(error => console.warn('El muro se queda sin gente', error));
  if (site) void Promise.all([get('previa/piloto.glb'), get('previa/canoso.glb')]).then(([driver, marshal]) => { models = { driver, marshal }; seat(createWallCrew({ ...input, models })); }).catch(spare);
  const callMechanics = () => {
    if (asked || !models) return; asked = true;
    Promise.all([get('previa/mecanico.glb'), get('previa/ingeniero.glb')]).then(([mechanic, engineer]) => { if (models) Object.assign(models, { mechanic, engineer }); ready = true; }).catch(spare);
  };
  const setHold = (next: boolean) => { if (next !== hold) { hold = next; o.link()?.onHold(next); } };
  const setShow = (next: PartyShow | null) => { if (next?.caption !== shown?.caption || Boolean(next) !== Boolean(shown)) { shown = next; o.onShow(next); } };

  const layer: WallLayer = {
    eye: null,
    lamps: site ? wallLamps(site, heightAt) : [],
    frame(f) {
      const slow = raceStore.getState().slow, paused = Boolean(slow?.paused), speed = slow?.speed ?? 1, dt = paused ? 0 : f.dt, cars = coast.step(f.cars, dt * speed);
      if (!site || !slow) return { cars, view: null, carId: null };
      clock += dt; dress();
      const lapM = track.lapLengthMeters, lastLap = slow.lap >= slow.totalLaps, someone = f.cars.some(c => c.status === 'finished');
      // Sin la clasificación prevista (un motor de una versión anterior), los puestos de ahora.
      const arrival: Arrival = (slow as typeof slow & { arrival?: Arrival }).arrival ?? f.cars.filter(c => c.status !== 'out').map(c => [c.id, c.currentPosition] as const);
      run.objective = o.link()?.objective ?? null;
      run.step({ dt, timeSec: f.raceTimeSec, speed, paused, finished: Boolean(slow.finished), totalLaps: slow.totalLaps, lapM, view3d: crew !== null, arrival,
        cars: f.cars.map(c => ({ id: c.id, teamId: c.team.id, status: c.status, trackT: c.trackT, speedKmh: c.currentSpeedKmh, lap: c.currentLap })) });
      setHold(run.hold);

      const far = !run.cut && fresh <= 0 && (!layer.eye || Math.hypot(layer.eye.x - site.x, layer.eye.y - site.y) > NEAR_M);
      if (crew) {
        if (o.teamId && (lastLap || someone)) callMechanics();
        const people = run.expected === null || run.level !== null || (ready && crew.prepare(run.expected));
        if (!people) fresh = 4; // unos fotogramas a la vista, para que su primera vez no dé un tirón en el corte
        else if (run.expected && !run.level && !warm) warm = o.scene.warmUp();
        if (run.level && run.level !== level) { crew.setLevel(run.level); level = run.level; }
        if (!run.level && level && far) { crew.setLevel(null); level = null; }
        crew.group.visible = !far;
        if (!far) {
          fresh--;
          // El comisario agita la bandera desde un poco antes de que llegue el primero hasta un rato después del último.
          const p0 = track.points[0], leader = cars.reduce<CarState | null>((a, c) => (c.status === 'running' && (!a || c.progress > a.progress) ? c : a), null);
          const eta = leader && lastLap ? ((1 - leader.trackT) * lapM) / Math.max(5, leader.currentSpeedKmh / 3.6) / speed : Infinity;
          wavingFor = slow.finished ? wavingFor + dt : 0;
          const duty: MarshalDuty = lastLap || someone ? 'bandera' : slow.light === 'racing' ? 'carrera' : 'salida';
          const mine = run.level ? cars.find(c => c.id === run.carId) : undefined, near = mine ?? cars.filter(c => c.status === 'running').map(c => ({ c, d: Math.hypot(c.worldX - p0.x, c.worldY - p0.y) })).filter(x => x.d < 160).sort((a, b) => a.d - b.d)[0]?.c;
          crew.update({ t: run.level ? run.t : null, clock, car: near ? { x: near.worldX, y: near.worldY, z: heightAt(near.worldX, near.worldY) } : null, duty, waving: (someone || eta < 1.5) && wavingFor < 14 });
        }
      }

      if (!run.cut || !crew || !run.level) { setShow(null); return { cars, view: null, carId: null }; }
      const who = o.roster().find(e => e.id === run.carId), place = arrival.find(([id]) => id === run.carId)?.[1] ?? 0;
      setShow({ position: place, name: who ? `${who.driver.firstName} ${who.driver.lastName}` : '', team: who?.team.name ?? '', color: livery.primary, title: PARTY_TITLE[run.level], caption: run.t > 1.1 && run.t < PARTY_TIMES.end - 0.2 });
      return { cars, view: crew.view(run.t, f.aspect), carId: run.carId };
    },
    skip() { run.skip(); setHold(false); setShow(null); },
    dispose() { dead = true; setHold(false); setShow(null); crew?.dispose(); wall?.dispose(); loaded.forEach(release); },
  };
  return layer;
}

/** Suelta lo que ocupa un modelo en la tarjeta gráfica. */
function release(g: GLTF): void {
  g.scene.traverse(x => {
    const m = x as THREE.Mesh; if (!m.isMesh) return; m.geometry.dispose();
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) { for (const v of Object.values(mat)) if ((v as THREE.Texture | null)?.isTexture) (v as THREE.Texture).dispose(); mat.dispose(); }
  });
}
