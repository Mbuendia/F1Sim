/** [MC1] Lo propio de cada circuito: un módulo por sitio, con los monumentos y el paisaje que solo tiene él. */
import type { TrackDefinition } from '../../data/barcelonaTrack';
import type { QualityLevel } from '../../settings/quality';
import type { SceneItem } from '../scenery';
import { austin } from './austin';
import { bahrain } from './bahrain';
import { baku } from './baku';
import { barcelona } from './barcelona';
import type { CircuitCharacter } from './character';
import type { Datos } from './data';
import { hungaroring } from './hungaroring';
import { interlagos } from './interlagos';
import { jeddah } from './jeddah';
import { lasVegas } from './lasVegas';
import { lusail } from './lusail';
import { melbourne } from './melbourne';
import { mexico } from './mexico';
import { miami } from './miami';
import { montreal } from './montreal';
import { monza } from './monza';
import { shanghai } from './shanghai';
import { silverstone } from './silverstone';
import type { Solids } from './solids';
import { spa } from './spa';
import { spielberg } from './spielberg';
import { suzuka } from './suzuka';
import type { Uniforms } from './uniforms';
import type { Stand } from '../ambience';
import type { P, Part, Q } from './workshop';
import { yasMarina } from './yasMarina';
import { zandvoort } from './zandvoort';

export interface Site {
  id: string; sol: Solids; u: Uniforms; axis: TrackDefinition['points']; half: number;
  pit: { fastLane: Q[]; fastLaneWidth: number; walls: Q[][]; serviceArea?: Q[] }; sc: { water: Q[][] }; items: readonly SceneItem[]; d: Datos; level: QualityLevel;
  ed: { ocupado(x: number, y: number, r?: number): boolean; buenos: { p: P[]; b: { o: string; t?: string; n?: string; h?: number; l: number } }[] };
  ground(x: number, y: number): number;
  /** Si algo redondo (radio y alturas) se pone delante de una cámara de televisión. */
  covers(x: number, y: number, r: number, z0: number, z1: number): boolean;
  sea: Q[][]; ficha: CircuitCharacter;
  /** Las gradas tal como quedan, con su altura de suelo. */ stands: readonly Stand[];
}
const MAKE: Record<string, (s: Site) => Part> = { baku, jeddah, 'las-vegas': lasVegas, melbourne, zandvoort, 'mexico-city': mexico, austin, montreal, barcelona, 'yas-marina': yasMarina, monza, suzuka, miami, interlagos, spa, hungaroring, bahrain, shanghai, silverstone, lusail, spielberg };
export const ownSites = (s: Site): Part => MAKE[s.id](s);

/** Distancia (en metros) al eje de la pista o al carril de boxes. */
export function clearance(s: Site): (x: number, y: number) => number {
  const cells = new Map<string, Q[]>(), key = (x: number, y: number) => `${Math.floor(x / 50)},${Math.floor(y / 50)}`;
  for (const q of [...(s.axis as readonly Q[]), ...s.pit.fastLane]) { const k = key(q.x, q.y); (cells.get(k) ?? cells.set(k, []).get(k)!).push(q); }
  return (x, y) => { let m = 1e4; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of cells.get(key(x + i * 50, y + j * 50)) ?? []) m = Math.min(m, (o.x - x) ** 2 + (o.y - y) ** 2); return Math.sqrt(m); };
}
