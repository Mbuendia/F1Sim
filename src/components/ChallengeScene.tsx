import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { CHALLENGE_SCENES, layerFiles } from '../data/challengeScenes';
import type { ChallengeSceneId } from '../data/challengeScenes';
import type { SceneCar, SceneVote } from '../renderer/challengeScene3d';
import { QUALITY_PROFILES, browserDevice, effectiveQuality, readQuality } from '../settings/quality';
import type { QualityLevel } from '../settings/quality';
import { supportsWebGL } from './CarShowcase';
import s from './ChallengeScene.module.css';

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/** Nivel de calidad gráfica de este dispositivo (el de Ajustes o el recomendado). */
function qualityNow(): QualityLevel {
  try { return effectiveQuality(readQuality(typeof localStorage !== 'undefined' ? localStorage : null), browserDevice()); } catch { return 'medio'; }
}

/** ¿Va en 3D en tiempo real? Solo las escenas 3D, con WebGL y sin la calidad baja (móviles flojos). */
export function sceneMode(id: ChallengeSceneId, webgl: boolean, quality: QualityLevel): '3d' | 'capas' {
  return CHALLENGE_SCENES[id].realtime && webgl && quality !== 'bajo' ? '3d' : 'capas';
}

/**
 * [MD20, 30/11/2026] La escena de una pantalla del Desafío, dentro de su fondo (`.stage`): siempre las dos capas hechas
 * en Blender (el fondo y el primer plano, que se mueven un poco con el ratón o el giro del móvil) y, si el dispositivo
 * puede, la escena 3D en tiempo real encima, que aparece al estar lista. Entra con el corte en diagonal. Con «reducir
 * movimiento», todo quieto y en su encuadre final.
 */
export function ChallengeScene({ scene, car, votes, layersOnly = false }: { scene: ChallengeSceneId; car?: SceneCar; votes?: Record<string, SceneVote>; /** Solo las capas (pantallas de lectura, como la crónica). */ layersOnly?: boolean }) {
  const base = import.meta.env.BASE_URL ?? '/';
  const layers = layerFiles(scene);
  const hostRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [live, setLive] = useState(false);
  const quality = useMemo(qualityNow, []);
  const mode = useMemo(() => (layersOnly ? 'capas' : sceneMode(scene, supportsWebGL(), quality)), [scene, quality, layersOnly]);
  const carKey = car ? JSON.stringify(car) : '', votesKey = votes ? JSON.stringify(votes) : '';

  // Las capas siguen al ratón o al giro del móvil (un poco: el primer plano más que el fondo).
  useEffect(() => {
    const root = rootRef.current;
    if (!root || reducedMotion()) return;
    const set = (x: number, y: number) => { root.style.setProperty('--px', x.toFixed(3)); root.style.setProperty('--py', y.toFixed(3)); };
    const onMove = (e: PointerEvent) => set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
    const onTilt = (e: DeviceOrientationEvent) => { if (e.gamma !== null && e.beta !== null) set(Math.max(-1, Math.min(1, e.gamma / 25)), Math.max(-1, Math.min(1, (e.beta - 45) / 25))); };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('deviceorientation', onTilt);
    return () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('deviceorientation', onTilt); };
  }, []);

  // La escena 3D, en su propio trozo (three y el .glb solo se bajan cuando hace falta).
  useEffect(() => {
    const host = hostRef.current;
    if (!host || mode !== '3d') return;
    let dispose: (() => void) | null = null, cancelled = false;
    setLive(false);
    import('../renderer/challengeScene3d').then(({ mountChallengeScene }) => {
      if (cancelled) return;
      dispose = mountChallengeScene(host, scene, {
        base, bloom: quality === 'alto', pixelRatioMax: QUALITY_PROFILES[quality].pixelRatioMax, reduced: reducedMotion(),
        car, votes, onReady: () => { if (!cancelled) setLive(true); }, onError: () => { if (!cancelled) setLive(false); },
      });
    }).catch(() => { /* sin el trozo 3D: quedan las capas */ });
    return () => { cancelled = true; dispose?.(); };
    // car y votes van por su clave de texto (un objeto nuevo con lo mismo no rehace la escena).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, mode, quality, base, carKey, votesKey]);

  return (
    <div ref={rootRef} className={s.scene} data-scene={scene} data-mode={mode} data-live={live || undefined} style={{ '--px': 0, '--py': 0 } as CSSProperties}>
      <img className={s.fondo} src={`${base}${layers.fondo}`} alt="" decoding="async" draggable={false} />
      <img className={s.frente} src={`${base}${layers.frente}`} alt="" decoding="async" draggable={false} />
      {mode === '3d' && <div ref={hostRef} className={s.live} />}
    </div>
  );
}
