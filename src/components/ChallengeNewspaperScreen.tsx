import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { NEWS_MASTHEAD } from '../data/newspaper';
import type { NewsIssue } from '../simulation/Newspaper';
import type { SceneCar } from '../renderer/challengeScene3d';
import { browserDevice, effectiveQuality, readQuality } from '../settings/quality';
import type { QualityLevel } from '../settings/quality';
import { supportsWebGL } from './CarShowcase';
import s from './ChallengeNewspaperScreen.module.css';

const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/** Cómo entra el periódico: girando en 3D, con un giro plano (sin 3D o con calidad baja) o quieto («reducir movimiento»). */
export function newspaperMode(webgl: boolean, quality: QualityLevel, reduced: boolean): '3d' | 'plano' | 'quieto' {
  if (reduced) return 'quieto';
  return webgl && quality !== 'bajo' ? '3d' : 'plano';
}

/**
 * [MD21, 30/11/2026] El Pit Diario: la portada de un momento de la partida (maqueta docs/design/md-maquetas/
 * periodico-final.webp), con la foto de tu coche con tu livery. Entra girando como en las películas y se queda de frente
 * para leerla como texto. Se cierra para seguir (o pasar a la siguiente portada, o volver a la sede desde la hemeroteca).
 */
export function ChallengeNewspaperScreen({ issue, car, doneLabel, onDone }: { issue: NewsIssue; car?: SceneCar; doneLabel: string; onDone: () => void }) {
  const base = import.meta.env.BASE_URL ?? '/';
  const webgl = useMemo(() => supportsWebGL(), []);
  const mode = useMemo(() => {
    let quality: QualityLevel = 'medio';
    try { quality = effectiveQuality(readQuality(typeof localStorage !== 'undefined' ? localStorage : null), browserDevice()); } catch { /* sin ajustes: media */ }
    return newspaperMode(webgl, quality, reducedMotion());
  }, [webgl]);
  const [photo, setPhoto] = useState<string | null>(null);
  const [spinning, setSpinning] = useState(mode === '3d');
  const hostRef = useRef<HTMLDivElement>(null);

  // La foto de portada: tu coche con tu livery.
  useEffect(() => {
    if (!car || !webgl) return;
    let cancelled = false;
    import('../renderer/newspaperPhoto').then(({ renderNewsPhoto }) => renderNewsPhoto(base, car)).then(url => { if (!cancelled) setPhoto(url); }).catch(() => { /* sin foto: queda el hueco oscuro */ });
    return () => { cancelled = true; };
  }, [base, car, webgl]);

  // El giro en 3D: espera la foto (como mucho 1,5 s) y la dibuja en la hoja.
  useEffect(() => {
    const host = hostRef.current;
    if (mode !== '3d' || !spinning || !host) return;
    let dispose: (() => void) | null = null, cancelled = false;
    const go = (url: string | null) => import('../renderer/newspaper3d').then(async ({ drawFrontPage, mountNewspaperSpin }) => {
      if (cancelled || dispose) return;
      let img: HTMLImageElement | undefined;
      if (url) { img = new Image(); img.src = url; await img.decode().catch(() => undefined); }
      if (cancelled || dispose) return;
      dispose = mountNewspaperSpin(host, drawFrontPage(issue, img), () => { if (!cancelled) setSpinning(false); });
    }).catch(() => setSpinning(false));
    const timer = window.setTimeout(() => go(null), car && webgl ? 1500 : 0);
    if (photo) { window.clearTimeout(timer); go(photo); }
    return () => { cancelled = true; window.clearTimeout(timer); dispose?.(); };
    // Solo arranca una vez: con la foto si llega a tiempo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, spinning, photo === null]);

  return (
    <div className={s.screen} data-newspaper={issue.id} data-mode={mode} data-spinning={spinning || undefined}>
      {mode === '3d' && spinning && <div ref={hostRef} className={s.spin} aria-hidden="true" />}
      <article className={s.paper} aria-label={`${NEWS_MASTHEAD.name}, número ${issue.number}`}>
        <p className={s.dateline}><span>Año {issue.year} · Número {issue.number}</span><span>{NEWS_MASTHEAD.price}</span></p>
        <header className={s.mast}>
          <p className={s.name}>El <em>Pit</em> Diario</p>
          <p className={s.motto}>{NEWS_MASTHEAD.motto}</p>
        </header>
        <p className={s.kicker}>{issue.kicker}</p>
        <h1 className={s.headline}>{issue.headline}</h1>
        <p className={s.standfirst}>{issue.standfirst}</p>
        <figure className={s.photo}>
          {photo ? <img src={photo} alt="Tu coche, con tu livery" /> : <span aria-hidden="true" />}
          <figcaption>Tu coche, con tu livery. Nadie sabe todavía qué lleva debajo.</figcaption>
        </figure>
        <div className={s.columns}>
          {issue.columns.map(col => (
            <section key={col.title} className={s.column}>
              <h2>{col.title}</h2>
              {col.votes && <p className={s.votes} aria-label={`${col.votes.yes} a favor y ${col.votes.no} en contra`}>{Array.from({ length: 10 }, (_, i) => <i key={i} data-yes={i < col.votes!.yes || undefined} />)}</p>}
              <p>{col.text}</p>
            </section>
          ))}
        </div>
        <footer className={s.foot}><span>{issue.ticker}</span><span>{issue.next}</span></footer>
      </article>
      <div className={s.actions}>
        <button type="button" className={s.go} onClick={onDone} data-news-done>{doneLabel}<ArrowRight size={16} aria-hidden="true" /></button>
      </div>
    </div>
  );
}
