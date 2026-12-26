/**
 * [GP5] La previa en la parrilla, como en la televisión: «En directo · Parrilla», los pasos de la cuenta atrás real
 * (15, 5, 3 y 1 min y 15 s; en la sprint, 5 y 1 min y 15 s), el reloj, los rótulos de lo que pasa en la parrilla, la
 * entrevista en texto, la banda con los datos de la salida y «Saltar», siempre a mano. Debajo, el lienzo de la carrera
 * pinta la parrilla viva con su cámara (comparten `run`). Si la escena 3D no está lista en un momento, sale la cuenta
 * atrás con los datos sobre el dibujo del circuito, en unos 10 s.
 */
import React, { useEffect, useRef, useState } from 'react';
import styles from './PreRaceScreen.module.css';
import { CALLOUT_TEXT, clockAt, formatClock, preRaceScript, type GridFacts, type InterviewLine, type PreRaceCallout } from '../simulation/PreRace';
import type { PreRaceRun } from '../scene3d/preRaceRun';
import { ChevronRight } from '../icons';

/** Lo que se espera a la parrilla en 3D antes de pasar a la previa sin 3D (s); mientras, el reloj no corre. */
const WAIT_3D_SEC = 2.5;
/** [MC] Con el circuito aún cargando (se ve su barra), espera hasta esto: es más que lo que tarda un equipo normal. */
const WAIT_LOADING_SEC = 15;

export interface PreRaceScreenProps {
  run: PreRaceRun;
  facts: GridFacts;
  interview: InterviewLine[];
  onDone: () => void;
  /** El dibujo del circuito, para la previa sin 3D. */
  trackImage?: string;
  circuitName?: string;
  /** [GP5] El rótulo de la tele bajo quien da la entrevista («R. VEGA» · «Piloto · 14» o «Ingeniero de pista» · «Coche 14»). */
  caption?: { name: string; role: string };
}

const surname = (name: string) => name.trim().split(/\s+/).slice(-1)[0] ?? name;

function snapshot(run: PreRaceRun) {
  const c = clockAt(run.script, run.t);
  return { index: c.index, clock: formatClock(c.clockSec), flat: run.script.flat, line: -1 };
}

export default function PreRaceScreen({ run, facts, interview, onDone, trackImage, circuitName, caption }: PreRaceScreenProps) {
  const [view, setView] = useState(() => snapshot(run));
  const rootRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef<HTMLDivElement | null>(null);
  const calloutRefs = useRef<Partial<Record<PreRaceCallout, HTMLDivElement | null>>>({});
  const skipRef = useRef<HTMLButtonElement | null>(null);
  const clockRef = useRef<HTMLDivElement | null>(null);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  const finish = () => {
    if (run.done) return;
    run.done = true;
    doneRef.current();
  };

  useEffect(() => {
    // Al montar, la previa está abierta. React, en desarrollo, monta, limpia y vuelve a montar cada efecto: sin esto, la
    // limpieza de abajo la dejaba acabada desde el principio (sin parrilla 3D, sin avisar al acabar y sin «Saltar»).
    run.done = false;
    skipRef.current?.focus({ preventScroll: true });
    let frame = 0, last = performance.now(), waited = 0, loading = 0, preparing = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
      last = now;
      // Mientras se monta la parrilla en 3D, el reloj espera; si no llega a tiempo (sin WebGL, en la vista cenital o
      // cargando), la cuenta atrás corta, sin 3D.
      const waiting = !run.has3d && !run.script.flat;
      // La parrilla se prepara sin parar la página, y con su propio margen: en un aparato lento, el circuito ya gasta el suyo.
      if (waiting && run.preparing && preparing < WAIT_LOADING_SEC) preparing += dt;
      else if (waiting && run.loading && loading < WAIT_LOADING_SEC) loading += dt;
      else if (waiting) waited += dt;
      if (waiting && waited >= WAIT_3D_SEC) run.script = preRaceScript(run.script.format, true);
      if (!waiting || run.script.flat) run.t = Math.min(run.script.duration, run.t + dt);
      const c = clockAt(run.script, run.t);
      const step = c.step;
      const lines = step.shot === 'entrevista' && !run.script.flat ? interview.length : 0;
      const line = lines ? Math.min(lines - 1, Math.floor(((run.t - step.start) / Math.max(0.001, step.end - step.start)) * lines)) : -1;
      const next = { index: c.index, clock: formatClock(c.clockSec), flat: run.script.flat, line };
      setView(prev => (prev.index === next.index && prev.clock === next.clock && prev.flat === next.flat && prev.line === next.line ? prev : next));
      progressRef.current?.style.setProperty('--avance', `${(c.progress * 100).toFixed(2)}%`);
      // Los rótulos van pegados a lo que señalan en la escena (los pone el lienzo en cada fotograma). Ninguno tapa el
      // reloj ni a otro rótulo: si cae encima, baja hasta donde cabe.
      const box = rootRef.current?.getBoundingClientRect();
      const taken: { l: number; r: number; t: number; b: number }[] = [];
      const clockBox = clockRef.current?.getBoundingClientRect();
      if (box && clockBox) taken.push({ l: clockBox.left - box.left - 6, r: clockBox.right - box.left + 6, t: clockBox.top - box.top - 6, b: clockBox.bottom - box.top + 6 });
      for (const key of Object.keys(CALLOUT_TEXT) as PreRaceCallout[]) {
        const el = calloutRefs.current[key];
        if (!el) continue;
        const anchor = run.anchors[key];
        const p = step.callouts.includes(key) && anchor && run.project && run.has3d ? run.project(anchor) : null;
        let y = p?.y ?? 0;
        // El rótulo va hacia dentro: a la izquierda del punto si está a la derecha o si no cabe por ese lado.
        const toLeft = Boolean(p && box && (p.x > box.width * 0.62 || p.x - 7 + el.offsetWidth > box.width - 8));
        if (p && p.visible && box) {
          const w = el.offsetWidth, h = el.offsetHeight, l = toLeft ? p.x + 7 - w : p.x - 7;
          for (let tries = 0; tries < 6; tries++) {
            const hit = taken.find(r => l < r.r && l + w > r.l && y - 7 < r.b && y - 7 + h > r.t);
            if (!hit) break;
            y = hit.b + 11;
          }
          taken.push({ l, r: l + w, t: y - 7, b: y - 7 + h });
        }
        const inside = p && p.visible && box && p.x > 8 && p.x < box.width - 8 && y > 60 && y < box.height - 120;
        el.dataset.visible = inside ? 'true' : 'false';
        if (inside && p) {
          el.dataset.lado = toLeft ? 'izquierda' : 'derecha';
          el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(y)}px)`;
        }
      }
      if (run.t >= run.script.duration) { finish(); return; }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') finish(); };
    window.addEventListener('keydown', onKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKey);
      // Si la pantalla se va sin acabar (se sale de la carrera), el lienzo libera la parrilla viva igual.
      run.done = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, interview]);

  const step = run.script.steps[view.index] ?? run.script.steps[0];
  const own = facts.cars[0];
  const calloutText = (key: PreRaceCallout) => (key === 'piloto' ? `${surname(own?.name ?? 'Tu piloto')} ${CALLOUT_TEXT.piloto}` : CALLOUT_TEXT[key]);
  const said = view.line >= 0 ? interview[view.line] : null;
  const speaker = (who: InterviewLine['who']) => (who === 'piloto' ? surname(own?.name ?? 'Piloto') : who === 'ingeniero' ? 'Ingeniero de pista' : 'Entrevista');

  return (
    <div ref={rootRef} className={styles.tv} role="dialog" aria-modal="true" aria-label="Previa de la carrera en la parrilla" data-urgente={step.urgent ? 'true' : undefined} data-plano={view.flat ? 'sin3d' : '3d'}>
      {view.flat && (
        <div className={styles.flat} aria-hidden="true">
          {trackImage && <img src={trackImage} alt="" />}
          {circuitName && <span className={styles.flatName}>{circuitName}</span>}
        </div>
      )}
      <div className={styles.top}>
        <span className={styles.live}>En directo · Parrilla</span>
        <ol className={styles.steps} aria-label="Cuenta atrás">
          {run.script.steps.map((s, i) => <li key={s.id} data-on={i === view.index ? 'true' : undefined} aria-current={i === view.index ? 'step' : undefined}>{s.label}</li>)}
        </ol>
        <button ref={skipRef} type="button" className={styles.skip} onClick={finish}>Saltar<ChevronRight size={18} aria-hidden="true" /></button>
      </div>

      {(Object.keys(CALLOUT_TEXT) as PreRaceCallout[]).map(key => (
        <div key={key} ref={el => { calloutRefs.current[key] = el; }} className={styles.callout} data-visible="false" aria-hidden={!step.callouts.includes(key)}>
          <i /><span>{calloutText(key)}</span>
        </div>
      ))}

      {step.banner && <div className={styles.banner}><span>{step.banner}</span></div>}

      <div ref={clockRef} className={styles.clock} aria-live="polite">
        <span className={styles.clockNum}>{view.clock}</span>
        <small>{step.caption}</small>
      </div>

      <div className={styles.bottom}>
        {caption && step.shot === 'entrevista' && !view.flat && (
          <p className={styles.caption} aria-label={`${caption.name}, ${caption.role}`}>
            <b>{caption.name}</b><span>{caption.role}</span>
          </p>
        )}
        {said && (
          <p className={styles.said} data-who={said.who}>
            <b>{speaker(said.who)}</b>{said.text}
          </p>
        )}
        <dl className={styles.band}>
          <div><dt>Aire</dt><dd>{facts.airC} °C</dd></div>
          <div><dt>Pista</dt><dd>{facts.trackC} °C</dd></div>
          <div><dt>Lluvia</dt><dd>{facts.rainPct} %</dd></div>
          <div><dt>Hasta la curva 1</dt><dd>{facts.turn1M.toLocaleString('es-ES')} m</dd></div>
          {facts.cars.map(car => (
            <div key={car.code} className={styles.own}><dt>{surname(car.name)} · lado {car.side}</dt><dd>P{car.grid}</dd></div>
          ))}
        </dl>
        <div ref={progressRef} className={styles.progress} />
      </div>
    </div>
  );
}
