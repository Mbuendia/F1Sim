/**
 * [MC] El mundo de un circuito sin dibujarlo: qué ocupa cada cosa, dónde están sus sitios, sus boxes y sus cámaras, y qué descarga.
 * Se calcula al pedirlo y una vez: la escena solo usa las cámaras y los archivos, y no paga lo demás.
 */
import type { TrackDefinition } from '../../data/barcelonaTrack';
import type { QualityLevel } from '../../settings/quality';
import { tvCamerasFor } from '../cameras';
import { construct, type Surface, type World } from './construct';
import { COMMON_FILES, hasWorld, ownFiles } from './data';
import type { Garaje } from './bigParts';
import type { Boca } from './monacoPlaces';
import { placesOf, type Place } from './places';
import type { Solid } from './solids';
import { worldUniforms } from './uniforms';

export interface WorldPlan {
  id: string;
  level: QualityLevel;
  track: TrackDefinition;
  tv: ReturnType<typeof tvCamerasFor>;
  files: { own: string[]; common: readonly string[] };
  places: Place[];
  solids: Solid[];
  pitGarages: Garaje[];
  pitMouths: { entry: Boca; exit: Boca } | null;
  surfaceAt(x: number, y: number): Surface;
}
type Facts = Pick<World, 'solids' | 'garages' | 'surfaceAt'> & { mouths: World['mouths'] | null };

export function worldPlan(track: TrackDefinition, id: string, level: QualityLevel): WorldPlan {
  const ready = hasWorld(id);
  let facts: Facts | null = null;
  const get = (): Facts => {
    if (facts) return facts;
    if (!ready) return (facts = { solids: [], garages: [], mouths: null, surfaceAt: () => ({ kind: 'cesped' }) });
    const w = construct(track, id, level, worldUniforms());
    dispose(w.group);
    return (facts = { solids: w.solids, garages: w.garages, mouths: w.mouths, surfaceAt: w.surfaceAt });
  };
  return {
    id, level, track, tv: tvCamerasFor(track, id), files: { own: ready ? ownFiles(id) : [], common: ready ? COMMON_FILES : [] }, places: placesOf(id),
    get solids() { return get().solids; }, get pitGarages() { return get().garages; }, get pitMouths() { return get().mouths; }, surfaceAt: (x, y) => get().surfaceAt(x, y),
  };
}
/** Suelta las mallas del mundo. Los materiales comunes (anuncios, hojas de fachada) se quedan: los usan otros circuitos. */
export function dispose(group: import('three').Group): void {
  group.traverse(o => { const m = o as import('three').Mesh; if (m.geometry) m.geometry.dispose(); (o as import('three').InstancedMesh).dispose?.(); });
}
