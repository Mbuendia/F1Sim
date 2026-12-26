import React, { lazy, Suspense, useState } from 'react';
import { CarLoader } from './CarLoader';
import { F1CarSilhouette } from './F1CarSilhouette';
import { ModelCredit } from './ModelCredit';
import { carCreditKey } from '../data/liveries';
import { activeCarYear } from '../renderer/carModel3d';

// [R46] El visor 3D es un módulo aparte: solo se descarga al mostrar la vitrina con WebGL disponible.
const Car3DViewer = lazy(() => import('./Car3DViewer'));

interface CarShowcaseProps {
  teamColor: string;
  accentColor: string;
  number: number;
  compound: string;
  label?: string;
  className?: string;
  /** [R55] Equipo del coche: el modelo 3D lleva sus patrocinadores (ficticios). */
  teamId?: string;
  /** [T4.9] Patrocinadores firmados en la partida (sin esto, los de la librea). */
  sponsors?: string[];
  /** [TL3] Librea del año (carrera profesional); sin ella, la del equipo. */
  livery?: { primary: string; secondary: string; sponsors: string[] };
}

let known: boolean | null = null;
/** Comprueba si el navegador puede crear un contexto WebGL, sin lanzar errores. Una vez por página: cada prueba dejaba un contexto abierto, y un móvil aguanta pocos. */
export function supportsWebGL(doc: Pick<Document, 'createElement'> | undefined = typeof document !== 'undefined' ? document : undefined): boolean {
  const own = typeof document !== 'undefined' && doc === document;
  if (own && known !== null) return known;
  let can = false;
  try {
    const canvas = doc?.createElement('canvas') as HTMLCanvasElement | undefined, gl = canvas?.getContext('webgl2') || canvas?.getContext('webgl');
    can = Boolean(gl);
    if (own) gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* sin 3D */ }
  if (own) known = can;
  return can;
}

/** Vitrina del monoplaza: visor 3D girable o, sin WebGL, la silueta 2D. [PW2] Mientras baja el visor, la silueta en líneas de la carga. */
export const CarShowcase: React.FC<CarShowcaseProps> = ({ teamColor, accentColor, number, compound, label = 'Monoplaza', className, teamId, sponsors, livery }) => {
  // [PW2] Se sabe en el primer pintado (el juego no se pinta en el servidor): sin un instante de silueta 2D antes de la carga.
  const [webgl] = useState(() => supportsWebGL());
  const fallback = <F1CarSilhouette teamColor={teamColor} width={260} label={label} />;
  return (
    <div className={className} data-car-showcase={webgl ? '3d' : '2d'} style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', minHeight: 190 }}>
      {webgl
        ? <Suspense fallback={<CarLoader inline />}><Car3DViewer teamColor={teamColor} accentColor={accentColor} number={number} compound={compound} label={label} teamId={teamId} sponsors={sponsors} livery={livery} /></Suspense>
        : fallback}
      {/* [R55] El modelo 3D es de un tercero: su atribución va junto a él. */}
      {webgl && <ModelCredit model={carCreditKey(activeCarYear())} />}
    </div>
  );
};
