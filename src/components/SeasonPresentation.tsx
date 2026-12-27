// [TL6, 19/11/2026] Presentación de la temporada: cada coche sale en el escenario hecho en Blender (public/presentacion/
// escenario.glb): oscuro, se encienden los focos uno a uno, el coche sube en la plataforma y la cámara gira a su alrededor
// (unos 6 s; se puede pasar). Tu coche va primero y luego los otros nueve por puesto previsto. Al lado, lo que cambia
// respecto al año anterior. Con «reducir movimiento» se ve quieto; sin 3D, quedan las tarjetas.
// [PW5, 10/12/2026] Tras tu livery al crear la carrera, solo tu coche (maqueta pw5-patrocinios, ?e=presentacion): el
// mismo escenario, tu equipo y tus pilotos encima, «Empezar la temporada» y «Ver la presentación» (los 10 coches).
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ArrowLeft, ArrowRight, SkipForward } from '../icons';
import type { PresentationCard, SeasonPresentation as Presentation } from '../data/presentation';
import { modelUrl } from '../renderer/carModel3d';
import { dressCar, loadCarModel, loadModel } from '../renderer/modelScene';
import { supportsWebGL } from './CarShowcase';
import styles from './SeasonPresentation.module.css';
import { regulationFor } from '../rules/regulations';
import { portraitsFor } from '../data/seasonPortraits';
import { premadePortrait } from '../renderer/carPortraitFiles';
import { LOADER_FILL } from '../utils/carLoading';

/** Duración del efecto de cada coche (s). */
export const REVEAL_SECONDS = 6;
const STAGE_FILE = 'presentacion/escenario.glb';
const ease = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

/** Estado del efecto en el segundo t: focos encendidos (0-1 cada uno), altura de la plataforma, giro y cámara. */
export function revealAt(t: number, spots = 8): { spots: number[]; rise: number; spin: number; camAngle: number; camRadius: number; camHeight: number } {
  return {
    spots: Array.from({ length: spots }, (_, i) => ease((t - 0.8 - i * 0.2) / 0.4)),
    rise: ease((t - 1.6) / 2),
    spin: t * 0.35,
    camAngle: -0.9 + t * 0.25,
    camRadius: 11 - 3 * ease(t / 5),
    camHeight: 3.2 - 1.5 * ease(t / 5),
  };
}

/**
 * [Móvil P0, 26/12/2026] Encuadre del recuadro del móvil (vertical o casi cuadrado): la distancia sale de su proporción, para
 * que el coche quepa entero en todo el giro y, de lado, ocupe más del 80 % del ancho. El de escritorio, a 8-11 m, lo cortaba.
 */
export function presentationShot(t: number, aspect: number): { fov: number; position: [number, number, number]; target: [number, number, number]; spin: number; lift: number } {
  const fov = 38, angle = -0.9 + t * 0.25;
  const far = (1 + 2.75 / (0.9 * Math.tan((fov * Math.PI) / 360) * aspect)) * (1.2 - 0.2 * ease(t / 3));
  return { fov, position: [Math.cos(angle) * far, 0.55 + far * 0.15, Math.sin(angle) * far], target: [0, 0.55, 0], spin: t * 0.35, lift: -0.7 + 0.79 * ease((t - 0.4) / 2) };
}

const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

function Changes({ card, previousYear }: { card: PresentationCard; previousYear: number | null }) {
  const sign = (d: number) => (d > 0 ? `sube ${d}` : d < 0 ? `baja ${-d}` : 'igual');
  return (
    <div className={styles.changes}>
      <h2>{card.name}{card.player && <span className={styles.badge}>Tu equipo</span>}</h2>
      {card.previousName && <p className={styles.change}>Antes: {card.previousName}</p>}
      <ul className={styles.facts}>
        {card.newCar && <li><strong>Coche nuevo</strong> por el reglamento de este año</li>}
        <li>Motor: <strong>{card.engine}</strong>{card.previousEngine && <> · antes {card.previousEngine}</>}</li>
        <li>Puesto previsto: <strong>{card.expected}.º</strong>{card.delta !== null && previousYear !== null && <> · {sign(card.delta)} respecto a {previousYear}</>}</li>
      </ul>
      <ul className={styles.drivers}>
        {card.drivers.map(d => <li key={d.id}><span className={styles.num}>{d.number}</span> {d.name}{d.isNew && <span className={styles.badge}>Nuevo</span>}</li>)}
      </ul>
    </div>
  );
}

function LiveryCompare({ card, year, previousYear, portraits }: { card: PresentationCard; year: number; previousYear: number | null; portraits: Record<string, string> }) {
  const swatch = (l: PresentationCard['livery']) => (l ? <span className={styles.swatch} style={{ background: `linear-gradient(90deg, ${l.primary} 60%, ${l.secondary} 60%)` }} /> : null);
  return (
    <div className={styles.liveries}>
      {previousYear !== null && card.previousLivery && (
        <figure><figcaption>{previousYear}</figcaption>{portraits[`${card.teamId}-${previousYear}`] ? <img src={portraits[`${card.teamId}-${previousYear}`]} alt={`Livery de ${previousYear}`} /> : swatch(card.previousLivery)}</figure>
      )}
      <figure><figcaption>{year}</figcaption>{portraits[`${card.teamId}-${year}`] ? <img src={portraits[`${card.teamId}-${year}`]} alt={`Livery de ${year}`} /> : swatch(card.livery)}</figure>
    </div>
  );
}

export default function SeasonPresentation({ presentation, onDone, doneLabel = 'Continuar', embedded = false, playerOnly = false, onAll, note }: { presentation: Presentation; onDone: () => void; doneLabel?: string; /** [PW5] Solo tu coche, con «Ver la presentación» (onAll) para los 10 y una línea bajo tu equipo (note). */ playerOnly?: boolean; onAll?: () => void; note?: string; /** Dentro del invierno: sin «Saltar» ni botón final (el invierno sigue con el suyo). */ embedded?: boolean }) {
  const { year, previousYear } = presentation;
  const cards = useMemo(() => { const mine = presentation.cards.filter(c => c.player); return playerOnly && mine.length ? mine : presentation.cards; }, [presentation.cards, playerOnly]);
  // [MD12] El reglamento votado de la temporada (Desafío desde 2027) o el del año.
  const rules = presentation.rules ?? regulationFor(year);
  const [index, setIndex] = useState(0);
  const [portraits, setPortraits] = useState<Record<string, string>>({});
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<{ show: (card: PresentationCard) => void } | null>(null);
  const webgl = useMemo(() => supportsWebGL(), []);
  const card = cards[index];
  // [Móvil P0] Hasta que el coche está en el escenario (o si no puede estarlo), una imagen suya en vez de un hueco negro.
  const [onStage, setOnStage] = useState(false);

  // Retratos de lado de cada coche con la librea de este año y la del anterior (para compararlas).
  useEffect(() => {
    // [PW5] Solo tu coche: sin la comparación de liveries, no hacen falta los retratos.
    if (!webgl || playerOnly) return;
    let cancelled = false;
    // [PW2] Con la livery de siempre de ese año sale el retrato ya hecho, que lleva el dorsal del primer piloto de ese año.
    // Sin retrato hecho (tu livery, otro año), el dorsal del primer piloto de la tarjeta, como hasta ahora.
    const withPremade = <J extends { id: string; number: number; livery: object; year: number }>(job: J): J => {
      const number = portraitsFor(job.year).find(p => p.id === job.id)?.number;
      return number !== undefined && premadePortrait({ ...job, number }, import.meta.env.BASE_URL) ? { ...job, number } : job;
    };
    const jobs = cards.flatMap(c => [
      ...(c.livery ? [{ id: c.teamId, number: c.drivers[0]?.number ?? 1, key: `pres-${c.teamId}-${year}-${c.livery.artKey ?? c.livery.primary}`, livery: c.livery, year, as: `${c.teamId}-${year}` }] : []),
      ...(previousYear !== null && c.previousLivery ? [{ id: c.teamId, number: c.drivers[0]?.number ?? 1, key: `pres-${c.teamId}-${previousYear}-${c.previousLivery.artKey ?? c.previousLivery.primary}`, livery: c.previousLivery, year: previousYear, as: `${c.teamId}-${previousYear}` }] : []),
    ]).map(withPremade);
    import('../renderer/carPortraits3d').then(async ({ buildCarPortraits, carPortrait }) => {
      await buildCarPortraits(jobs, import.meta.env.BASE_URL);
      if (!cancelled) setPortraits(Object.fromEntries(jobs.map(j => [j.as, carPortrait(j.id, j.key) ?? ''])));
    }).catch(() => { /* sin modelo: quedan las muestras de color */ });
    return () => { cancelled = true; };
  }, [cards, year, previousYear, webgl, playerOnly]);

  // El escenario 3D: se monta una vez y cambia de coche con cada tarjeta.
  useEffect(() => {
    const host = hostRef.current;
    if (!host || !webgl) return;
    const reduced = prefersReducedMotion();
    const width = host.clientWidth || 800, height = host.clientHeight || 450;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(renderer.domElement);
    renderer.domElement.addEventListener('webglcontextlost', () => { if (!disposed) setOnStage(false); });
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#020203');
    scene.fog = new THREE.Fog('#020203', 14, 30);
    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 80);
    // Con el panel de cambios a la derecha, el coche se ve a la izquierda (en el móvil el panel va debajo).
    const frameView = (w: number, h: number) => { if (w > 760) camera.setViewOffset(w, h, w * 0.16, 0, w, h); else camera.clearViewOffset(); };
    frameView(width, height);
    // El brillo de las luces del escenario (aros, tiras y lentes de los focos).
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(width, height), 0.45, 0.3, 0.99));
    composer.addPass(new OutputPass());
    const ambient = new THREE.AmbientLight(0xffffff, 0.04);
    scene.add(ambient);
    const key = new THREE.DirectionalLight(0xffffff, 0);
    key.position.set(4, 6, 6);
    scene.add(key);
    const spots: THREE.SpotLight[] = [];
    const glows: THREE.MeshStandardMaterial[] = [];
    let platform: THREE.Object3D | null = null;
    let car: THREE.Object3D | null = null;
    let carTemplate: THREE.Object3D | null = null;
    let release: (() => void) | null = null;
    let pendingCard: PresentationCard | null = null;
    let start = performance.now();
    let frame = 0;
    let disposed = false;

    const mountCar = (c: PresentationCard) => {
      if (!carTemplate || !platform) { pendingCard = c; return; }
      // Las geometrías son las del modelo cargado (compartidas): solo se liberan los materiales de cada coche.
      if (car) { platform.remove(car); release?.(); car.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) (Array.isArray(m.material) ? m.material : [m.material]).forEach(x => x.dispose()); }); }
      const root = carTemplate.clone(true);
      root.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) m.material = Array.isArray(m.material) ? m.material.map(x => x.clone()) : m.material.clone(); });
      release = c.livery ? dressCar(root, c.livery, c.drivers[0]?.number ?? 1, '#1a1a1a') : null;
      root.position.y = 0.09;
      platform.add(root);
      car = root;
      start = performance.now();
      setOnStage(true);
    };
    sceneRef.current = { show: mountCar };

    Promise.all([loadModel(modelUrl(import.meta.env.BASE_URL, STAGE_FILE)), loadCarModel(import.meta.env.BASE_URL, year)]).then(([stage, carModel]) => {
      if (disposed) return;
      scene.add(stage.scene);
      // Las luces del escenario brillan según el efecto: se guardan para encenderlas con los focos.
      stage.scene.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.emissive && m.emissiveIntensity > 0) { glows.push(m); m.userData.full = Math.min(1.4, m.emissiveIntensity); } });
      platform = stage.scene.getObjectByName('plataforma') ?? null;
      stage.scene.updateMatrixWorld(true);
      for (let i = 0; i < 8; i++) {
        const foco = stage.scene.getObjectByName(`tl6_foco_${i}`);
        if (!foco) continue;
        const spot = new THREE.SpotLight(0xfff4e6, 0, 30, 0.32, 0.55, 1.2);
        spot.position.setFromMatrixPosition(foco.matrixWorld);
        spot.target.position.set(0, 0.6, 0);
        scene.add(spot, spot.target);
        spots.push(spot);
      }
      carTemplate = carModel.scene;
      mountCar(pendingCard ?? cards[0]);
    }).catch(() => { /* sin escenario: quedan las tarjetas */ });

    const tick = () => {
      if (disposed) return;
      // En desarrollo, `window.__presentationTime` fija el segundo del efecto (para las capturas de revisión).
      const fixed = import.meta.env.DEV ? (globalThis as { __presentationTime?: number }).__presentationTime : undefined;
      const t = fixed ?? (reduced ? REVEAL_SECONDS : (performance.now() - start) / 1000);
      // En el móvil el recuadro es pequeño: su encuadre, y se ve desde el principio en vez de empezar a oscuras.
      const phone = host.clientWidth <= 760, shot = phone ? presentationShot(t, camera.aspect) : null;
      const r = revealAt(phone ? t + 0.8 : t, spots.length);
      spots.forEach((s, i) => { s.intensity = 12 * r.spots[i]; });
      const lit = r.spots.length ? r.spots.reduce((a, b) => a + b, 0) / r.spots.length : 1;
      for (const g of glows) g.emissiveIntensity = (g.userData.full as number) * (0.08 + 0.92 * lit);
      key.intensity = 0.6 * (phone ? Math.max(0.5, r.rise) : r.rise);
      ambient.intensity = 0.04 + 0.12 * (phone ? 1 : r.rise);
      if (platform) {
        platform.position.y = shot?.lift ?? -0.7 + 0.79 * r.rise;
        platform.rotation.y = reduced ? 0.6 : r.spin;
      }
      if (shot) { camera.position.set(...shot.position); camera.lookAt(...shot.target); }
      else {
        camera.position.set(Math.cos(r.camAngle) * r.camRadius, r.camHeight, Math.sin(r.camAngle) * r.camRadius);
        camera.lookAt(0, 0.7, 0);
      }
      composer.render();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    const onResize = () => {
      const w = host.clientWidth || width, h = host.clientHeight || height;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h);
      composer.setSize(w, h);
      camera.aspect = w / h;
      frameView(w, h);
      camera.updateProjectionMatrix();
    };
    // El recuadro cambia de tamaño con la ventana y al girar el móvil (su tamaño manda, no el de la ventana).
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    observer?.observe(host);
    window.addEventListener('resize', onResize);
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onResize);
      observer?.disconnect();
      release?.();
      composer.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      sceneRef.current = null;
    };
    // El escenario se monta una vez por año; el coche cambia con la tarjeta (efecto de abajo).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, webgl]);

  useEffect(() => { if (card) sceneRef.current?.show(card); }, [card]);

  if (!card) return null;
  if (playerOnly) {
    // El retrato ya hecho si lleva la livery de serie; con la tuya, el coche de carbono de la pantalla de carga.
    const number = portraitsFor(year).find(p => p.id === card.teamId)?.number ?? card.drivers[0]?.number ?? 1;
    const reserve = premadePortrait({ id: card.teamId, number, livery: card.livery ?? undefined, year }, import.meta.env.BASE_URL) ?? import.meta.env.BASE_URL + LOADER_FILL;
    return (
      <section className={`${styles.presentation} ${styles.solo}`} aria-label={`Presentación de tu coche, temporada ${year}`} data-player-only>
        <div className={styles.stage}>
          {webgl ? <div ref={hostRef} className={styles.canvas} role="img" aria-label={`Tu coche, de ${card.name}, en el escenario`} /> : null}
          <img className={styles.reserve} src={reserve} alt="" data-coche-reserva={onStage ? 'fuera' : 'puesta'} />
          <div className={styles.soloTitle}>
            <span className={styles.kicker}>Presentación · temporada {year}</span>
            <h1>{card.name}</h1>
            {note && <p>{note}</p>}
            <ul className={styles.soloDrivers}>{card.drivers.map(d => <li key={d.id}><b>{d.number}</b>{d.name}</li>)}</ul>
          </div>
          <div className={styles.soloFoot}>
            <button type="button" className={styles.primary} onClick={onDone}>{doneLabel} <ArrowRight size={20} aria-hidden /></button>
            {onAll && <button type="button" onClick={onAll}>Ver la presentación</button>}
            <p>Solo tu coche, que gira en la plataforma. Los 10 coches salen en <b>«Ver la presentación»</b> y, cada invierno, en la pretemporada.</p>
          </div>
        </div>
      </section>
    );
  }
  const last = index === cards.length - 1;
  return (
    <section className={styles.presentation} aria-label={`Presentación de la temporada ${year}`}>
      <header className={styles.head}>
        <h1>Presentación {year}</h1>
        <span className={styles.count}>{index + 1} / {cards.length}</span>
      </header>
      {/* [MD11, 28/11/2026] Lo que cambia en el reglamento de ese año. */}
      <ul className={styles.rules} data-rules aria-label={`Reglamento ${rules.label}`}>
        <li><b>Reglamento {rules.label}</b></li>
        {rules.changes.map(change => <li key={change}>{change}</li>)}
        {presentation.pace && <li data-era>{presentation.pace}</li>}
      </ul>
      <div className={styles.stage}>
        {webgl ? <div ref={hostRef} className={styles.canvas} role="img" aria-label={`El coche de ${card.name} en el escenario`} /> : null}
        <div className={styles.panel}>
          <LiveryCompare card={card} year={year} previousYear={previousYear} portraits={portraits} />
          <Changes card={card} previousYear={previousYear} />
        </div>
      </div>
      <nav className={styles.nav}>
        <button type="button" onClick={() => setIndex(i => Math.max(0, i - 1))} disabled={index === 0}><ArrowLeft size={16} aria-hidden /> Anterior</button>
        {!embedded && <button type="button" onClick={onDone}><SkipForward size={16} aria-hidden /> Saltar presentación</button>}
        {last
          ? (embedded ? <span /> : <button type="button" className={styles.primary} onClick={onDone}>{doneLabel} <ArrowRight size={16} aria-hidden /></button>)
          : <button type="button" className={styles.primary} onClick={() => setIndex(i => i + 1)}>Siguiente coche <ArrowRight size={16} aria-hidden /></button>}
      </nav>
    </section>
  );
}
