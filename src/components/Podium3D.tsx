/**
 * [AV4] La parte de arriba de la ventana del podio en 3D (maqueta docs/design/av4-podio/index.html): la escena del podio
 * (src/scene3d/podiumScene.ts) con el rótulo del Gran Premio y, debajo, las placas de los tres. Va en su propio trozo:
 * la ventana la carga con un import dinámico al abrirse. Si la escena no se puede abrir (sin WebGL o sin los modelos),
 * avisa con onFail y la ventana vuelve al podio de hoy. Mira la preferencia «reducir movimiento» del sistema (foto fija)
 * y el tamaño de la pantalla (en el móvil, sin desenfoque y con la mitad de confeti y champán).
 */
import React, { useEffect, useMemo, useRef } from 'react';
import styles from './Podium3D.module.css';
import { FlagIcon } from './FlagIcon';
import { createPodiumScene } from '../scene3d/podiumScene';
import { podiumGap, podiumLineup, podiumQuality, podiumSmallScreen } from '../simulation/Podium';
import type { RaceResult } from '../simulation/RaceResult';
import type { CarState } from '../types/f1';

export interface Podium3DProps {
  cars: CarState[];
  /** El resultado oficial: de ahí sale la distancia al ganador. */
  result?: Pick<RaceResult, 'rows'>;
  gpName?: string;
  circuitName?: string;
  year?: number;
  onFail: () => void;
}

const matches = (query: string) => typeof window !== 'undefined' && window.matchMedia?.(query).matches === true;

const Podium3D: React.FC<Podium3DProps> = ({ cars, result, gpName, circuitName, year, onFail }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lineup = useMemo(() => podiumLineup(cars), [cars]);
  // El aviso de fallo más reciente, sin volver a abrir la escena cada vez que la ventana se dibuja.
  const latest = useRef({ onFail });
  latest.current.onFail = onFail;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let gone = false, dispose: (() => void) | null = null;
    const small = podiumSmallScreen({ width: window.innerWidth, height: window.innerHeight, coarse: matches('(pointer: coarse)') });
    const quality = podiumQuality({ small, reduce: matches('(prefers-reduced-motion: reduce)') });
    createPodiumScene(canvas, { base: import.meta.env.BASE_URL, lineup, gpName: gpName ?? 'Gran Premio', circuitName: circuitName ?? '', year, quality })
      .then(scene => { if (gone) scene.dispose(); else dispose = () => scene.dispose(); })
      .catch(() => { if (!gone) latest.current.onFail(); });
    return () => { gone = true; dispose?.(); };
  }, [lineup, gpName, circuitName, year]);

  return (
    <div className={styles.podium3d}>
      <section className={styles.scene} aria-label="Ceremonia del podio en 3D">
        <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" />
        {gpName && <div className={styles.caption}><b>Podio</b><span>{circuitName ? `${gpName} · ${circuitName}` : gpName}</span></div>}
      </section>
      <div className={styles.plates}>
        {lineup.map(entry => (
          <article key={entry.carId} data-place={entry.place} className={`${styles.plate} ${entry.place === 1 ? styles.winner : ''}`} style={{ '--eq': entry.primary } as React.CSSProperties}>
            <span className={styles.pos}>{entry.place}</span>
            <span className={styles.flag}><FlagIcon country={entry.country} emoji={entry.flag} size={entry.place === 1 ? 28 : 24} /></span>
            <span className={styles.name}><b>{entry.driverName}</b><small>{entry.teamName}</small></span>
            <span className={styles.gap}>{entry.place === 1 ? 'GANADOR' : podiumGap(cars[entry.place - 1], result)}</span>
          </article>
        ))}
      </div>
    </div>
  );
};

export default Podium3D;
