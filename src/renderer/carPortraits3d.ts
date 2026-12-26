// [T4.19] Retratos de perfil de los monoplazas para las tarjetas de equipo: el modelo 3D de R55 con la librea de cada
// equipo, fotografiado de lado una vez por equipo (decisión del usuario: los diez coches en 3D, quietos y de lateral).
// Se carga bajo demanda; si no hay WebGL o el modelo falla, la tarjeta se queda con la silueta 2D.
// [PW2, 10/12/2026] Antes de hacer nada, mira si ese coche ya viene hecho dentro del juego (carPortraitFiles.ts): los de
// serie de 2023 a 2026 no necesitan WebGL ni modelo. Si cambias aquí la luz, la cámara o el tamaño, sube PORTRAIT_STYLE
// y rehaz los retratos con `npm run retratos`.
import * as THREE from 'three';
import { carModelFiles } from './carModel3d';
import { premadePortrait } from './carPortraitFiles';
import { disposeModel, dressCar, loadCarModel } from './modelScene';
import { liveryFor } from '../data/liveries';

const WIDTH_PX = 520;
const TYRE_COLOR = '#1a1a1a';
const cache = new Map<string, string>();
let pending: Promise<void> | null = null;

type PortraitLivery = { primary: string; secondary: string; sponsors: string[] };
type PortraitTeam = { id: string; number: number; key?: string; livery?: PortraitLivery; year?: number | null };
/** [PW2] Formato de la imagen (el script de los retratos hechos pide WebP) y si se pueden usar los que ya vienen hechos. [AV7] Ancho en píxeles: las cortinillas lo piden en grande. */
export type PortraitOptions = { format?: 'image/png' | 'image/webp'; quality?: number; premade?: boolean; width?: number };
const keyOf = (team: { id: string; key?: string }) => team.key ?? team.id;

/** Retrato ya generado de un equipo (URL de imagen), o undefined si aún no existe. [TL3] `key`: equipo y año. */
export function carPortrait(teamId: string, key?: string): string | undefined {
  return cache.get(key ?? teamId);
}

/** Genera el retrato de cada equipo que aún no lo tenga. Varias llamadas a la vez comparten el mismo trabajo. */
export function buildCarPortraits(teams: PortraitTeam[], base: string, options: PortraitOptions = {}): Promise<void> {
  // [PW2] Los que ya vienen hechos (misma livery, mismo dorsal y mismo coche): al momento, sin WebGL.
  if (options.premade !== false) {
    for (const team of teams) {
      if (cache.has(keyOf(team))) continue;
      const made = premadePortrait(team, base);
      if (made) cache.set(keyOf(team), made);
    }
  }
  const missing = teams.filter(team => !cache.has(keyOf(team)));
  if (!missing.length) return Promise.resolve();
  if (pending) return pending.then(() => buildCarPortraits(teams, base, options));
  pending = (async () => {
    // [TL7] Cada año, con su coche: se hacen por tandas del mismo modelo.
    const byFile = new Map<string, typeof missing>();
    for (const team of missing) {
      const file = carModelFiles(team.year).file;
      byFile.set(file, [...(byFile.get(file) ?? []), team]);
    }
    try {
      for (const group of byFile.values()) await portraitsWith(group, base, options);
    } finally {
      pending = null;
    }
  })();
  return pending;
}

async function portraitsWith(missing: PortraitTeam[], base: string, { format = 'image/png', quality, width = WIDTH_PX }: PortraitOptions): Promise<void> {
  const gltf = await loadCarModel(base, missing[0].year);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  try {
    renderer.setPixelRatio(1);
    renderer.setClearColor(0x000000, 0);
    const scene = new THREE.Scene();
    scene.add(new THREE.AmbientLight(0xffffff, 1.4));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(2, 6, 8);
    scene.add(key);
    scene.add(gltf.scene);
    for (const team of missing) {
      const release = dressCar(gltf.scene, team.livery ?? liveryFor(team.id), team.number, TYRE_COLOR);
      // De perfil: el largo del coche va en X y la cámara mira desde su costado (Z).
      const box = new THREE.Box3().setFromObject(gltf.scene);
      const length = (box.max.x - box.min.x) * 1.06, height = (box.max.y - box.min.y) * 1.2;
      const centerX = (box.min.x + box.max.x) / 2, centerY = (box.min.y + box.max.y) / 2;
      const camera = new THREE.OrthographicCamera(-length / 2, length / 2, height / 2, -height / 2, 0.1, 50);
      camera.position.set(centerX, centerY, box.max.z + 6);
      camera.lookAt(centerX, centerY, 0);
      renderer.setSize(width, Math.round(width * height / length), false);
      renderer.render(scene, camera);
      cache.set(keyOf(team), renderer.domElement.toDataURL(format, quality));
      release();
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  } finally {
    disposeModel(gltf.scene);
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
