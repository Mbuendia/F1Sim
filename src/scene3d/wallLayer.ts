/**
 * [AV5] La capa del muro sobre el circuito 3D: el muro alto con su valla y el altillo (toda la carrera), el comisario, el
 * equipo que sale a celebrar cuando tu coche cruza la meta (las reglas y el guion, en src/simulation/WallParty.ts) y los
 * coches que siguen de largo tras la bandera a cuadros. La monta RaceCanvas con import() cuando el circuito ya está
 * cargado, así que no pesa en el paquete principal. Solo mira la carrera: no cambia nada del motor.
 */
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type * as THREE from 'three';
import type { EngineHost } from '../audio/EngineSound';
import type { TrackDefinition } from '../data/barcelonaTrack';
import type { RosterEntry } from '../engine/raceCars';
import { carLivery } from '../data/liveries';
import { modelUrl } from '../renderer/carModel3d';
import { NIGHT_RACES } from '../renderer/lighting';
import { loadModel } from '../renderer/modelScene';
import type { GpObjective } from '../simulation/Board';
import type { CrashNews } from '../simulation/CrashRun';
import { PARTY_TIMES, PARTY_TITLE, WallPartyRun, type Arrival } from '../simulation/WallParty';
import { raceStore } from '../state/raceStore';
import type { CarState, SafetyCarState } from '../types/f1';
import { calculateCarWorldPosition } from '../utils/carPosition';
import type { CameraView } from './cameras';
import type { CraneLayer, RescueShot } from './craneLayer';
import type { CrashLayer, WreckPose } from './crashLayer';
import type { FightLayer, FightShow } from './fightLayer';
import type { ReplayLayer, ReplayShow } from './replayLayer';
import type { SmokeLayer } from './smokeLayer';
import type { Fireworks } from './fireworksLayer';
import { CREW_MODEL } from './pitCrew3d';
import { buildPitWall, wallSite, type WallSite } from './pitWall';
import type { RaceScene3D, WallLamp } from './RaceScene3D';
import { reliefFor } from './relief';
import { createWallCrew, fallbackCrew, type CrewModels, type MarshalDuty, type WallCrew } from './wallCrew';
export { createWallCrew, fallbackCrew };

/** Lo que enseña el rótulo (null: no hay corte de cámara). `caption`: si ya toca enseñar el resultado. */
export interface PartyShow { position: number; name: string; team: string; color: string; title: string; caption: boolean }
/**
 * Lo que la aplicación le dice a la celebración: el objetivo de la junta, a quién avisar para que el podio espere y, [AV6],
 * si es la última carrera de la temporada (fuegos con traca mayor) y a quién avisar de que hay corte de cámara. [DC6] `own`: los coches
 * cuya repetición para la carrera (ninguno con invitados); `quiet`: se está simulando; `onReplay`: qué repetición hay.
 */
export interface PartyLink { objective: GpObjective | null; finale?: boolean; onHold(hold: boolean): void; onCut?(cut: boolean): void; own?: readonly number[]; quiet?: boolean; onReplay?(replay: { carId: number; own: boolean } | null): void }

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
  /** Un fotograma: los coches (con los que siguen de largo) y, si hay corte, la cámara de la celebración o de los fuegos y a quién enfoca. */
  frame(f: { cars: CarState[]; dt: number; raceTimeSec: number; aspect: number; /** [DC6] El Safety Car, para la repetición. */ safetyCar?: SafetyCarState | null; /** [DC1] El coche al que sigues desde detrás, a bordo o en la tele. */ chased?: number | null; /** [DC8] Si está puesta la multicámara, a quién se sigue en grande y lo que mide la pista. */ fights?: { on: boolean; followed: number | null; size: readonly [number, number] } }): { cars: CarState[]; view: CameraView | null; carId: number | null; /** [AV8] Cómo quedan los coches que han chocado o se han salido. */ wrecks?: ReadonlyMap<number, WreckPose>; /** [DC1] El plano de la grúa recogiendo el coche que sigues, en lugar del de siempre. */ rescue?: RescueShot | null; /** [DC6] En la repetición, el Safety Car de entonces. */ safetyCar?: SafetyCarState | null };
  /** Focos que alumbran el muro de noche mientras se celebra (ninguno en la toma de los fuegos: quemaban el pórtico de la meta). */
  lamps: WallLamp[];
  /** La cámara con la que se ha pintado el último fotograma. */
  eye: CameraView | null;
  skip(): void;
  /** [DC6] Después de pintar la carrera: la ventana de la repetición, o un recuadro de la multicámara. */ after(): void;
  /** [DC6] La ventana está puesta y aún puede pintarse menos: los fotogramas de ahora no dicen cómo va el juego. */ readonly yielding: boolean;
  closeReplay(): void; againReplay(): void;
  dispose(): void;
}

/** De noche el muro y la recta son de lo más iluminado del circuito: tres focos altos, desde el otro lado de la pista. */
function wallLamps(site: WallSite, heightAt: (x: number, y: number) => number): WallLamp[] {
  return [-16, 0, 16].map(u => { const f = site.at(u), z = heightAt(f.x, f.y); return { x: f.x + f.nx * 14, y: f.y + f.ny * 14, z: z + 12, aim: { x: f.x, y: f.y, z: z + 2.6 }, intensity: 400 }; });
}

export function mountWall(o: { scene: RaceScene3D; track: TrackDefinition; circuitId: string; base: string; roster: () => readonly RosterEntry[]; teamId: string | null; still: boolean; shadows: boolean; audio?: EngineHost | null; link: () => PartyLink | null; onShow: (show: PartyShow | null) => void; onReplay?: (show: ReplayShow | null) => void; onFights?: (show: FightShow | null) => void }): WallLayer {
  const { track, circuitId } = o, relief = reliefFor(circuitId), heightAt = (x: number, y: number) => relief?.groundHeight(x, y) ?? 0;
  const site = wallSite(track, circuitId), coast = createCoast(track), run = new WallPartyRun({ teamId: o.teamId, still: o.still });
  const wall = site ? buildPitWall(site, heightAt, o.shadows) : null; if (wall) o.scene.addPreRace(wall.group, true);
  // La lista de pilotos puede llegar después que el circuito: los colores se toman cuando ya está (los mecánicos salen al final).
  const livery = { primary: '#444b55', secondary: '#ffffff' }; let dressed = false;
  const dress = () => { const own = dressed ? undefined : o.roster().find(e => e.team.id === o.teamId); if (own) { const { primary, secondary } = carLivery(own.team); Object.assign(livery, { primary, secondary }); dressed = true; } };
  const small = typeof window !== 'undefined' && window.matchMedia?.('(max-width: 700px)').matches === true;
  const input = { track, circuitId, heightAt, livery, small, still: o.still };

  // --- La gente: el comisario, al montar la capa; los mecánicos, cuando se acerca el final ---
  let crew: WallCrew | null = null, models: CrewModels | null = null, dead = false, asked = false, ready = false, warm: boolean | null = null, fresh = 0, shown: PartyShow | null = null, wanted: PartyShow | null = null, cut = false, level: string | null = null, hold = false, clock = 0, wavingFor = 0;
  const loaded: GLTF[] = [], get = async (file: string) => { const g = await loadModel(modelUrl(o.base, file)); loaded.push(g); if (dead) release(g); return g; };
  const seat = (next: WallCrew) => { if (dead) { next.dispose(); return; } crew?.dispose(); crew = next; level = null; fresh = 4; o.scene.addPreRace(next.group, true); };
  const spare = () => get(CREW_MODEL).then(model => { ready = true; models = null; seat(fallbackCrew({ ...input, model })); }).catch(error => console.warn('El muro se queda sin gente', error));
  if (site) void Promise.all([get('previa/piloto.glb'), get('previa/canoso.glb')]).then(([driver, marshal]) => { models = { driver, marshal }; seat(createWallCrew({ ...input, models })); }).catch(spare);
  const callMechanics = () => {
    if (asked || !models) return; asked = true;
    Promise.all([get('previa/mecanico.glb'), get('previa/ingeniero.glb')]).then(([mechanic, engineer]) => { if (models) Object.assign(models, { mechanic, engineer }); ready = true; }).catch(spare);
  };
  const setHold = (next: boolean) => { if (next !== hold) { hold = next; o.link()?.onHold(next); } };
  const setCut = (next: boolean) => { if (next !== cut) { cut = next; o.link()?.onCut?.(next); } };
  const setShow = (next: PartyShow | null) => {
    setCut(next !== null || Boolean(replay?.hold));
    if ((['caption', 'title', 'name', 'position'] as const).every(k => next?.[k] === shown?.[k])) return;
    shown = next; o.onShow(next);
  };

  // [AV6] Los fuegos de las carreras nocturnas y su toma, en su propio trozo: con los circuitos de día no se baja.
  let sky: Fireworks | null = null, replay: ReplayLayer | null = null, fights: FightLayer | null = null, called = false;
  if (site && NIGHT_RACES.has(circuitId)) import('./fireworksLayer').then(m => { if (!dead) sky = m.mountFireworks({ scene: o.scene, track, circuitId, site, heightAt, teamId: o.teamId, still: o.still, small, audio: o.audio ?? null }); }).catch(error => console.warn('Carrera sin fuegos', error));

  // [AV8] Los choques, en su propio trozo. Los avisos esperan desde que llega la noticia, sin aguardar al siguiente fotograma.
  let crash: CrashLayer | null = null;
  // [DC1] Y la grúa que retira los coches parados, sobre cómo los dejan los choques.
  let cranes: CraneLayer | null = null;
  import('./craneLayer').then(m => { if (!dead) cranes = m.mountCranes({ scene: o.scene, track, circuitId, base: o.base, still: o.still, shadows: o.shadows, heightAt }); }).catch(error => console.warn('Carrera sin grúa', error));
  // [DC5] El humo de las averías, en su propio trozo.
  let smoke: SmokeLayer | null = null;
  import('./smokeLayer').then(m => { if (!dead) smoke = m.mountSmoke({ scene: o.scene, circuitId, still: o.still, small, heightAt }); }).catch(error => console.warn('Averías sin humo', error));
  import('./crashLayer').then(m => { if (!dead) crash = m.mountCrashes({ scene: o.scene, track, circuitId, still: o.still, small, audio: o.audio ?? null }); }).catch(error => console.warn('Carrera sin choques dibujados', error));
  // [DC6] La repetición, con lo que dejan las anteriores.
  import('./replayLayer').then(m => { if (!dead) replay = m.mountReplays({ scene: o.scene, track, circuitId, roster: o.roster, still: o.still, small, onShow(show) { o.onReplay?.(show); o.link()?.onReplay?.(show && { carId: show.carId, own: show.own }); } }); }).catch(error => console.warn('Carrera sin repeticiones', error));
  type Slow = NonNullable<ReturnType<typeof raceStore.getState>['slow']> & { crashes?: CrashNews[] };
  const quiet = raceStore.subscribe((now, was) => { const slow = now.slow as Slow | null, dnf = slow?.dnf as { id?: string } | null | undefined; if (slow === was.slow || !replay) return; const told = /^dnf_(\d+)_/.exec(dnf?.id ?? ''); if (told) replay.notice(Number(told[1])); if (replay.hold) setCut(true); });

  const spots = site ? wallLamps(site, heightAt) : [];
  type Shot = { cars: CarState[]; view: CameraView | null; carId: number | null };
  const layer: WallLayer = {
    eye: null,
    lamps: [],
    frame(f) {
      wanted = null; const base = party(f), slow = raceStore.getState().slow as Slow | null; if (!crash || !slow) { setShow(wanted); return base; }
      const { sectorFlags, weather } = slow, paused = Boolean(slow.paused), clouds = slow.weatherScene?.cloudCover ?? 0, wet = Math.min(1, (weather?.waterMm ?? 0) / 1.5);
      const c = crash.frame({ cars: base.cars, dt: paused ? 0 : f.dt, timeSec: f.raceTimeSec, speed: slow.speed ?? 1, paused, clouds, wet, news: slow.crashes, clear: t => (sectorFlags?.[t < track.sector1EndT ? 0 : t < track.sector2EndT ? 1 : 2] ?? 'green') === 'green', eye: layer.eye });
      const picked = cranes?.frame({ cars: c.cars, wrecks: c.wrecks, timeSec: f.raceTimeSec, sites: crash.sites(), chased: f.chased, dt: paused ? 0 : f.dt, aspect: f.aspect, eye: layer.eye });
      smoke?.frame({ cars: (picked ?? c).cars, timeSec: f.raceTimeSec, clouds });
      const link = o.link(), past = replay?.frame({ cars: c.plain, safetyCar: f.safetyCar ?? null, begun: c.begun, dt: f.dt, timeSec: f.raceTimeSec, speed: slow.speed ?? 1, paused, busy: base.view !== null || run.hold || Boolean(slow.finished) || Boolean(link?.quiet) || slow.light !== 'racing', clouds, wet, aspect: f.aspect, luckyId: (slow.luck as { luckyCarId?: number } | null)?.luckyCarId ?? null, own: link?.own ?? [], crash, cranes, smoke });
      // [DC8] Los recuadros de la multicámara, en su propio trozo: se carga la primera vez que se usa.
      if (f.fights?.on && !called) { called = true; import('./fightLayer').then(m => { if (!dead) fights = m.mountFights({ scene: o.scene, track, circuitId, roster: o.roster, teamId: o.teamId, still: o.still, onFights: show => o.onFights?.(show) }); }).catch(error => console.warn('Carrera sin recuadros', error)); }
      fights?.frame({ on: Boolean(f.fights?.on), cars: (picked ?? c).cars, wrecks: (picked ?? c).wrecks, safetyCar: f.safetyCar ?? null, timeSec: f.raceTimeSec, dt: f.dt, size: f.fights?.size ?? [0, 0], followed: f.fights?.followed ?? null, busy: Boolean(past || replay?.hold || picked?.rescue || link?.quiet) || base.view !== null || run.hold });
      setShow(wanted); if (past) return past;
      return { cars: (picked ?? c).cars, view: base.view, carId: base.carId, wrecks: (picked ?? c).wrecks, rescue: picked?.rescue };
    },
    skip() { if (run.cut || !sky) run.skip(); sky?.skip(); setHold(false); setShow(null); },
    after() { replay?.after(); fights?.after(); }, get yielding() { return Boolean(replay?.yielding || fights?.yielding); }, closeReplay() { replay?.close(); }, againReplay() { replay?.again(); },
    dispose() { dead = true; quiet(); setHold(false); fights?.dispose(); replay?.dispose(); setShow(null); crash?.dispose(); cranes?.dispose(); smoke?.dispose(); sky?.dispose(); crew?.dispose(); wall?.dispose(); loaded.forEach(release); },
  };
  /** La celebración del muro y los fuegos. */
  function party(f: Parameters<WallLayer['frame']>[0]): Shot {
      const slow = raceStore.getState().slow, paused = Boolean(slow?.paused), speed = slow?.speed ?? 1, dt = paused ? 0 : f.dt, cars = coast.step(f.cars, dt * speed);
      if (!site || !slow) return { cars, view: null, carId: null };
      clock += dt; dress();
      const lapM = track.lapLengthMeters, lastLap = slow.lap >= slow.totalLaps, someone = f.cars.some(c => c.status === 'finished');
      // Sin la clasificación prevista (un motor de una versión anterior), los puestos de ahora.
      const entry = (id: number | null | undefined) => o.roster().find(e => e.id === id);
      const arrival: Arrival = (slow as typeof slow & { arrival?: Arrival }).arrival ?? f.cars.filter(c => c.status !== 'out').map(c => [c.id, c.currentPosition] as const);
      run.objective = o.link()?.objective ?? null;
      const step = { dt, timeSec: f.raceTimeSec, speed, paused, cars: f.cars.map(c => ({ id: c.id, teamId: c.team.id, status: c.status, trackT: c.trackT, speedKmh: c.currentSpeedKmh, lap: c.currentLap })) };
      run.step({ ...step, finished: Boolean(slow.finished), totalLaps: slow.totalLaps, lapM, view3d: crew !== null, arrival });
      // Sin nadie clasificado todavía (a todos les falta algo, como cambiar de compuesto), quien va primero en la pista.
      const winner = entry(arrival.find(([, place]) => place === 1)?.[0] ?? f.cars.find(c => c.currentPosition === 1)?.id);
      const up = sky?.frame({ ...step, sprint: slow.raceFormat === 'sprint', party: run.hold, ending: lastLap || someone, finale: Boolean(o.link()?.finale), winner, eye: layer.eye, aspect: f.aspect });
      setHold(run.hold || Boolean(up?.hold));

      const far = !run.cut && !up?.view && fresh <= 0 && (!layer.eye || Math.hypot(layer.eye.position.x - site.x, layer.eye.position.y - site.y) > NEAR_M);
      if (crew) {
        if (o.teamId && (lastLap || someone)) callMechanics();
        const people = run.expected === null || run.level !== null || (ready && crew.prepare(run.expected));
        // Antes de un corte, con todos en su sitio, se prepara la tarjeta gráfica (desde el principio si hay gente nueva). Hasta
        // entonces los mecánicos no se ven, y al acabar salen unos fotogramas a la vista: así ni al salir ni en el corte hay tirón.
        if (!people) warm = null;
        else if (!run.level && !warm && (run.expected || (sky && lastLap))) { warm = o.scene.warmUp(warm === null); if (warm) fresh = 4; }
        for (const p of crew.people) if (p.role !== 'comisario') p.root.visible = warm === true || run.level !== null;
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

      // La celebración y, al acabar, la toma de los fuegos con el nombre de quien ha ganado: sin hueco entre las dos.
      const party = run.cut && crew ? run.level : null, who = party ? entry(run.carId) : winner; layer.lamps = party ? spots : [];
      if (!party && !up?.view) return { cars, view: null, carId: null };
      const place = party ? arrival.find(([id]) => id === run.carId)?.[1] ?? 0 : 1;
      wanted = { position: place, name: who ? `${who.driver.firstName} ${who.driver.lastName}` : '', team: who?.team.name ?? '', color: party ? livery.primary : carLivery(who?.team).primary, title: PARTY_TITLE[party ?? 'victoria'],
        caption: !party || (run.t > 1.1 && (run.t < PARTY_TIMES.end - 0.2 || Boolean(up?.hold))) };
      return { cars, view: party && crew ? crew.view(run.t, f.aspect) : up?.view ?? null, carId: party ? run.carId : null };
  }
  return layer;
}

/** Suelta lo que ocupa un modelo en la tarjeta gráfica. */
function release(g: GLTF): void {
  g.scene.traverse(x => {
    const m = x as THREE.Mesh; if (!m.isMesh) return; m.geometry.dispose();
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) { for (const v of Object.values(mat)) if ((v as THREE.Texture | null)?.isTexture) (v as THREE.Texture).dispose(); mat.dispose(); }
  });
}
