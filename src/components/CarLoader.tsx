// [PW2, 10/12/2026] Pantalla de carga del coche (maqueta pw2-carga, aprobada el 10/12/2026).
// - En lugar del coche de bloques, la silueta del coche en líneas finas se llena con lo que lleva bajado el modelo.
// - Una raya roja marca hasta dónde va.
// - Las dos imágenes salen de la captura lateral del coche de carbono (scripts/build-car-portraits.mjs).
// - Sin three: también sirve mientras baja el propio visor (CarShowcase).
import type { CSSProperties } from 'react';
import { LOADER_FILL, LOADER_LINES, loadingText, type LoadProgress } from '../utils/carLoading';
import styles from './CarLoader.module.css';

interface CarLoaderProps {
  /** Lo que lleva bajado el modelo; sin dato (aún no empieza o baja el visor), la raya recorre la silueta vacía. */
  progress?: LoadProgress | null;
  /** Temporada del coche: el estudio la dice. */
  year?: number | null;
  /** En el estudio del editor de liveries: grande, con la temporada, la barra y los MB. */
  studio?: boolean;
  /** El coche ya está: la carga se va con un fundido. */
  leaving?: boolean;
  /** Fuera del visor (mientras baja el visor en el paddock): ocupa su sitio en vez de cubrirlo. */
  inline?: boolean;
}

export function CarLoader({ progress = null, year = null, studio = false, leaving = false, inline = false }: CarLoaderProps) {
  const base = import.meta.env.BASE_URL ?? '/';
  const { percent, fraction, detail } = loadingText(progress, year);
  const fill = { '--lleno': fraction ?? 0 } as CSSProperties;
  // [Móvil P0] Ya bajado, falta montarlo: lo dice, con la silueta llena y la raya en marcha, en vez de quedarse en el 100 %.
  const mounting = fraction === 1;
  return (
    <div className={`${styles.loader}${inline ? ` ${styles.inline}` : ''}`} data-car-loader={leaving ? 'fuera' : 'cargando'}
      data-studio={studio ? '' : undefined} data-unknown={fraction === null || mounting ? '' : undefined} data-mounting={mounting ? '' : undefined} role="status" aria-live="polite" style={fill}>
      <div className={styles.silhouette} aria-hidden="true">
        <img className={styles.lines} src={base + LOADER_LINES} alt="" />
        <div className={styles.filled}>
          <img src={base + LOADER_FILL} alt="" />
          <img className={styles.lit} src={base + LOADER_LINES} alt="" />
        </div>
        <span className={styles.scan} />
      </div>
      <div className={styles.status}>
        {studio && <span className={styles.kicker}>{year ? `Estudio · temporada ${year}` : 'Estudio'}</span>}
        <span className={styles.title}>{mounting ? 'Montando tu coche' : <>Preparando tu coche{percent !== null && <b> {percent} %</b>}</>}</span>
        {studio && <span className={styles.bar} aria-hidden="true"><i /></span>}
        {studio && <small className={styles.detail}>{detail}</small>}
      </div>
    </div>
  );
}
