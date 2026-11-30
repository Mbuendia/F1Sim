/**
 * [MD20, 30/11/2026] Las escenas del Desafío (scripts/blender/md20-escenas.py, a partir de las salas de md-maquetas.py):
 * cinco en 3D en tiempo real (public/desafio/escenas/<id>.glb) y todas con su respaldo de dos capas (public/desafio/capas/
 * <id>-fondo.webp y <id>-frente.webp), con el mismo encuadre que la cámara final de la escena 3D. Todo está en desafio/,
 * que se baja la primera vez que hace falta (no cuenta en la instalación). Qué escena lleva cada pantalla está en
 * SCREEN_SCENES; el recorrido de la cámara de entrada, en introCamera (acaba siempre en el encuadre de Blender).
 */
export type ChallengeSceneId = 'juntas' | 'tunel' | 'pista' | 'prensa' | 'voto' | 'despido' | 'garaje' | 'vitrina';

export interface ChallengeSceneInfo {
  label: string;
  /** Escena 3D en tiempo real (si no, solo las capas). */
  realtime: boolean;
  /** Entrada de la cámara: cuánto gira alrededor de lo que mira (rad), cuánto se aleja (m) y cuánto sube (m) al empezar. */
  intro: { orbit: number; back: number; rise: number };
}

export const CHALLENGE_SCENES: Record<ChallengeSceneId, ChallengeSceneInfo> = {
  juntas: { label: 'Sala de juntas', realtime: true, intro: { orbit: -0.35, back: 2.2, rise: 0.6 } },
  tunel: { label: 'Túnel de viento', realtime: true, intro: { orbit: 0.5, back: 2.5, rise: 0.4 } },
  pista: { label: 'Paddock', realtime: true, intro: { orbit: -0.45, back: 3.5, rise: 1.2 } },
  prensa: { label: 'Sala de prensa', realtime: true, intro: { orbit: 0.18, back: 3.0, rise: 0.3 } },
  voto: { label: 'Federación', realtime: true, intro: { orbit: 0.4, back: 3.0, rise: 1.5 } },
  despido: { label: 'Sala de juntas', realtime: false, intro: { orbit: 0, back: 0, rise: 0 } },
  garaje: { label: 'Garaje', realtime: false, intro: { orbit: 0, back: 0, rise: 0 } },
  vitrina: { label: 'Vitrina', realtime: false, intro: { orbit: 0, back: 0, rise: 0 } },
};

/** Qué escena lleva cada pantalla del Desafío (los eventos, según su tipo). */
export const SCREEN_SCENES = {
  evento: { juntas: 'juntas', pista: 'pista', prensa: 'prensa', tunel: 'tunel' },
  prensa: 'prensa', federacion: 'voto', sillySeason: 'pista',
  decision: 'garaje', coleccion: 'vitrina', despido: 'despido', inicio: 'juntas', pretemporada: 'pista',
} as const satisfies Record<string, ChallengeSceneId | Record<string, ChallengeSceneId>>;

/** Segundos de la entrada de la cámara. */
export const INTRO_SECONDS = 4.5;

export const sceneFile = (id: ChallengeSceneId) => `desafio/escenas/${id}.glb`;
export const layerFiles = (id: ChallengeSceneId) => ({ fondo: `desafio/capas/${id}-fondo.webp`, frente: `desafio/capas/${id}-frente.webp` });

type V3 = [number, number, number];
const easeOut = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

/**
 * La cámara en el segundo t de la entrada: empieza más lejos, más alta y girada alrededor de lo que mira, y llega con
 * suavidad al encuadre final de Blender. Desde INTRO_SECONDS es exactamente ese encuadre (también con «reducir
 * movimiento», que pide directamente el final).
 */
export function introCamera(t: number, final: { position: V3; target: V3 }, intro: ChallengeSceneInfo['intro']): { position: V3; target: V3 } {
  const left = 1 - easeOut(t / INTRO_SECONDS);
  if (left <= 0) return { position: [...final.position], target: [...final.target] };
  const [tx, ty, tz] = final.target;
  const dx = final.position[0] - tx, dz = final.position[2] - tz;
  const flat = Math.hypot(dx, dz) || 1;
  const angle = Math.atan2(dz, dx) + intro.orbit * left;
  const radius = flat + intro.back * left;
  return { position: [tx + Math.cos(angle) * radius, final.position[1] + intro.rise * left, tz + Math.sin(angle) * radius], target: [...final.target] };
}
