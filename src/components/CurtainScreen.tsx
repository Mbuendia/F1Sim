/**
 * [AV7] Las tres cortinillas, con los datos ya hechos (simulation/Curtains.ts): la entrada al Gran Premio, el ganador y el
 * campeón. Lo que se ve quieto es la composición final; las animaciones (en el CSS) solo dicen de dónde viene cada cosa y
 * mueven posición y opacidad, así que siguen fluidas aunque el juego esté cargando el 3D detrás. Va en su propio trozo.
 */
import React, { useEffect, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import styles from './CurtainScreen.module.css';
import { Helmet } from './Helmet';
import type { HelmetConfig } from '../data/helmets';
import { ChevronRight } from '../icons';
import { largeCar } from '../renderer/carLarge';
import { BLADE_SECONDS, CURTAIN_SECONDS, type ChampionCurtain, type CurtainCard, type GrandPrixCurtain, type WinnerCurtain } from '../simulation/Curtains';

export { prepareLargeCars } from '../renderer/carLarge';

const css = (vars: Record<`--${string}`, string | number>) => vars as CSSProperties;
const wait = (seconds: number) => css({ '--d': `${seconds}s` });
const base = import.meta.env.BASE_URL || '/';

/** Lo que ocupa de verdad cada letra de los titulares, medido (em); las que no están, 0,46. */
const LETTER: Record<string, number> = { i: 0.22, m: 0.54, w: 0.68, n: 0.5, a: 0.49, k: 0.48, v: 0.48, e: 0.42, f: 0.41, l: 0.42, z: 0.4, ' ': 0.19, "'": 0.18, '-': 0.32, '.': 0.22 };
/** Ancho de un titular en em, con un margen para la inclinación: así cabe entero en su sitio. */
const wide = (text: string) => css({ '--n': ([...text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')].reduce((sum, letter) => sum + (LETTER[letter] ?? 0.46), 0.16)).toFixed(2) });

/** Un titular que sube desde su línea. `fit`: su texto, si tiene que caber entero en un ancho. */
const Rise = ({ children, at, className, fit }: { children: ReactNode; at: number; className: string; fit?: string }) => (
  <span className={styles.line} style={wait(at)}><span className={className} style={fit ? wide(fit) : undefined}>{children}</span></span>
);

/** La vuelta que no deja de correr por el trazado: unos puntos seguidos que mueve la gráfica, aunque el juego esté cargando. */
const LAP_DOTS = 15, LAP_MS = 2600, LAP_STEP_MS = LAP_MS * 0.005, LAP_FROM_MS = 1700, DOT = 24;
function Lap({ outline }: { outline: GrandPrixCurtain['outline'] }) {
  const box = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const flat = (outline.path.match(/-?[\d.]+/g) ?? []).map(Number), line = Array.from({ length: flat.length / 2 }, (_, i) => [flat[2 * i], flat[2 * i + 1]]);
    line.push(line[0]);
    const far = [0]; line.forEach(([x, y], i) => { if (i) far.push(far[i - 1] + Math.hypot(x - line[i - 1][0], y - line[i - 1][1])); });
    let k = 1;
    const frames = Array.from({ length: 121 }, (_, i) => {
      const at = far[far.length - 1] * i / 120;
      while (k < far.length - 1 && far[k] < at) k++;
      const s = (at - far[k - 1]) / (far[k] - far[k - 1] || 1), [x, y] = [0, 1].map(c => (line[k - 1][c] + (line[k][c] - line[k - 1][c]) * s) / DOT * 100 - 50);
      return { transform: `translate(${x.toFixed(1)}%, ${y.toFixed(1)}%)` };
    });
    const runs = [...box.current?.children ?? []].flatMap((dot, i) => typeof dot.animate !== 'function' ? [] : [
      dot.animate(frames, { duration: LAP_MS, delay: LAP_FROM_MS + i * LAP_STEP_MS, iterations: Infinity }),
      dot.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 250, delay: LAP_FROM_MS + i * LAP_STEP_MS, fill: 'both' }),
    ]);
    return () => runs.forEach(run => run.cancel());
  }, [outline]);
  return <div ref={box}>{Array.from({ length: LAP_DOTS }, (_, i) => <i key={i} className={styles.lap} />)}</div>;
}

function GrandPrix({ card, still }: { card: GrandPrixCurtain; still: boolean }) {
  const { outline } = card;
  return (
    <>
      <div className={styles.field} />
      <div className={styles.track} style={css({ '--w': outline.width, '--h': outline.height })} aria-hidden="true">
        <svg viewBox={`0 0 ${outline.width} ${outline.height}`}>
          <path className={styles.road} d={outline.path} />
          <path className={styles.drawn} pathLength={1000} d={outline.path} />
          <path className={styles.finish} d={outline.finish} />
        </svg>
        {!still && <Lap outline={outline} />}
      </div>
      <div className={styles.heading}>
        <p className={styles.label}>{card.label}</p>
        <h2>{card.title.map((part, i) => <Rise key={part.text} at={0.6 + i * 0.12} className={`${styles.big} ${part.big ? styles.place : styles.common}`} fit={part.text}>{part.text} </Rise>)}</h2>
      </div>
      <div className={styles.grid}>
        {card.own.map((driver, i) => (
          <div key={driver.code} className={styles.slot} style={css({ '--d': `${1.5 + i * 0.16}s`, '--eq': driver.color, '--tinta': driver.ink })}>
            <b>{driver.start}</b> <span><strong>{driver.name}</strong> <small>{driver.note}</small></span>
          </div>
        ))}
      </div>
    </>
  );
}

const OwnTag = ({ own }: { own: boolean }) => (own ? <> <span className={styles.own}>Tu equipo</span></> : null);

function Winner({ card }: { card: WinnerCurtain }) {
  const car = largeCar(card.car, base);
  return (
    <>
      <div className={styles.stage}><span className={styles.number} aria-hidden="true">{card.driver.number}</span></div>
      {car && <div className={styles.car}><img src={car} alt={`El coche de ${card.team.name}`} /></div>}
      <div className={styles.data}>
        <div>
          <p className={styles.gold} style={wait(0.55)}>Gana el {card.gpName}<OwnTag own={card.own} /></p>
          <h2>
            <Rise at={0.7} className={styles.first}>{card.driver.first} </Rise>
            <Rise at={0.78} className={`${styles.big} ${styles.last}`} fit={card.driver.last}>{card.driver.last}</Rise>
          </h2>
        </div>
        <ul className={styles.facts}>
          {card.facts.map((fact, i) => <li key={fact.label} style={wait(1.35 + i * 0.16)}><b>{fact.value}</b> <span>{fact.label}</span></li>)}
        </ul>
      </div>
    </>
  );
}

function Champion({ card }: { card: ChampionCurtain }) {
  const { lead, driver, makers } = card, top = Math.max(10, ...lead), bottom = Math.min(0, ...lead);
  const y = (points: number) => (top - points) / (top - bottom) * 100, x = (i: number) => (lead.length > 1 ? i / (lead.length - 1) * 100 : 100);
  // Con una sola ronda disputada, la línea sale del cero.
  const line = (lead.length > 1 ? lead.map((points, i) => [x(i), y(points)]) : [[0, y(0)], [100, y(lead[0])]]).map(([a, b]) => `${a.toFixed(2)} ${b.toFixed(2)}`).join('L');
  const final = lead[lead.length - 1], margin = final > 0 ? `+${final}` : '0', car = largeCar(makers.car, base);
  return (
    <>
      <span className={styles.year} aria-hidden="true">{card.year}</span>
      <div className={styles.upper}>
        <div className={styles.before}>
          <p className={styles.label}>Temporada {card.year}</p>
          <h2>{['El título,', 'ronda a ronda'].map((words, i) => <Rise key={words} at={0.45 + i * 0.12} className={styles.big}>{words} </Rise>)}</h2>
        </div>
        <div className={styles.who}>
          <div>
            <p className={styles.gold} style={wait(3.5)}>Campeón de pilotos {card.year}<OwnTag own={card.own} /></p>
            <h2>
              <Rise at={3.6} className={styles.first}>{driver.first} </Rise>
              <Rise at={3.68} className={`${styles.big} ${styles.last}`} fit={driver.last}>{driver.last}</Rise>
            </h2>
            <p className={styles.figures}>{card.figures}</p>
          </div>
          <div className={styles.helmet}><Helmet teamId={card.team.id} number={driver.number} driverId={driver.id} config={driver.helmet as HelmetConfig | undefined} person={{ firstName: driver.first, lastName: driver.last }} size={240} /></div>
        </div>
      </div>
      <div className={styles.edge}><i className={styles.blade} /></div>
      <div className={styles.chart} role="img" aria-label={`Ventaja del campeón sobre su mejor rival tras cada ronda: acaba con ${final} puntos.`}>
        <div className={styles.canvas}>
          <i className={styles.zero} style={{ top: `${y(0)}%` }} />
          <div className={styles.reveal}><div>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none"><path className={styles.area} d={`M0 ${y(0)}L${line}L100 ${y(0)}Z`} /><path className={styles.curve} d={`M${line}`} /></svg>
            {card.wins.map(i => <i key={i} className={styles.dot} style={{ left: `${x(i)}%`, top: `${y(lead[i])}%` }} />)}
          </div></div>
          <span className={styles.margin} style={{ top: `${y(final)}%` }}>{margin}</span>
        </div>
        <div className={styles.rounds}>
          <span>{card.firstPlace}</span>
          <span className={styles.legend}>Ventaja en puntos sobre el mejor rival. Cada círculo, una victoria.{card.comeback ? ` ${card.comeback}` : ''}</span>
          <span>{card.lastPlace}</span>
        </div>
      </div>
      <div className={styles.makers} style={css({ '--m': makers.color, '--mt': makers.ink })}>
        <span>Campeón de constructores</span> <strong style={wide(makers.name)}>{makers.name}</strong>{car && <img src={car} alt="" />}
      </div>
    </>
  );
}

const LABEL = { gp: 'Entrada al Gran Premio', ganador: 'El ganador', campeon: 'El campeón' };

export default function CurtainScreen({ card, still, leaving = false, onSkip }: { card: CurtainCard; still: boolean; leaving?: boolean; onSkip: () => void }) {
  const skip = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    skip.current?.focus({ preventScroll: true });
    // Al irse, el foco vuelve a donde estaba, salvo que la pantalla siguiente ya lo tenga.
    return () => { const now = document.activeElement; if ((!now || now === document.body) && before?.isConnected) before.focus({ preventScroll: true }); };
  }, []);
  const accent: Record<`--${string}`, string> = card.kind === 'gp' ? {} : { '--eq': card.team.color, '--tinta': card.team.ink, '--hoja': card.team.color };
  return (
    <div className={styles.curtain} data-cortinilla={card.kind} data-quieta={still ? 'true' : undefined} role="dialog" aria-modal="true" aria-label={LABEL[card.kind]}
      style={css({ '--dur': `${CURTAIN_SECONDS[card.kind]}s`, '--corte': `${BLADE_SECONDS}s`, ...accent })}>
      <div className={`${styles.card} ${leaving ? styles.gone : ''}`}>
        {card.kind === 'gp' ? <GrandPrix card={card} still={still} /> : card.kind === 'ganador' ? <Winner card={card} /> : <Champion card={card} />}
      </div>
      {(leaving ? ['in', 'out'] : ['in']).map(when => <React.Fragment key={when}><i className={styles.blade} data-hoja={when} /><i className={`${styles.blade} ${styles.thin}`} data-hoja={when} /></React.Fragment>)}
      <button ref={skip} type="button" className={styles.skip} onClick={onSkip}>Saltar<ChevronRight size={18} aria-hidden="true" /></button>
    </div>
  );
}
