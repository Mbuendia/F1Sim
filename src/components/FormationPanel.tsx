/**
 * [GP6, 18/12/2026] Panel de la vuelta de formación: temperatura de las cuatro ruedas y de los frenos frente a su banda
 * buena, cómo calentar lo que queda de vuelta (suave, en su punto, fuerte) con su resumen, la salida (se puede cambiar
 * hasta que se apaguen los semáforos), el semáforo y «A la salida». Maqueta: docs/design/gp-maquetas/gp6-decisiones.html
 * (estado «formación»). Se carga aparte (lazy) desde App.
 */
import React, { useState } from 'react';
import styles from './FormationPanel.module.css';
import { AlertTriangle, Check, Flag, Flame, Gauge, Play, Shield, SkipForward, Thermometer } from '../icons';
import { START, tyreBand, type StartMode, type WarmMode } from '../simulation/StartDecisions';
import { bandState, WARM_OPTIONS, warmSummary } from '../simulation/StartRadio';
import { START_OPTIONS } from '../simulation/StartOptions';
import type { TireCompound } from '../types/f1';

export interface FormationCar {
  carId: number; code: string; name: string; grid: number; compound: string;
  /** Del. izq., del. der., tras. izq., tras. der. (°C). */
  wheelsC: [number, number, number, number]; brakeC: number;
  warm: WarmMode; mode: StartMode; watchCode: string | null;
}
export interface FormationPanelProps {
  cars: FormationCar[];
  /** Estado del semáforo del motor: vuelta de formación, colocándose, en la parrilla o luces encendidas. */
  phase: string;
  onWarm: (carId: number, warm: WarmMode) => void;
  onMode: (carId: number, mode: StartMode) => void;
  onStart: () => void;
  /** [Móvil P2] Saltar la vuelta de formación (se da igual, sin esperarla). Sin él, no se ofrece: hay invitados en la sala. */
  onSkip?: () => Promise<unknown>;
}

const COMPOUND: Record<string, string> = { soft: 'blando', medium: 'medio', hard: 'duro', intermediate: 'intermedio', wet: 'lluvia' };
const WHEELS = ['Del. izq.', 'Del. der.', 'Tras. izq.', 'Tras. der.'];
const MODE_ICON = { prudente: Shield, normal: Gauge, agresiva: Flame } as const;
const WARM_TONE: Record<WarmMode, string> = { suave: 'cold', punto: 'good', fuerte: 'hot' };

/** Una escala de temperatura con su banda buena y la aguja de ahora. */
function Scale({ title, value, band, min, max }: { title: string; value: number; band: { min: number; max: number }; min: number; max: number }) {
  const pct = (v: number) => `${(Math.max(0, Math.min(1, (v - min) / (max - min))) * 100).toFixed(1)}%`;
  const fmt = (v: number) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (
    <div className={styles.temp} data-temp={title}>
      <div className={styles.tempHead}><b>{title}</b><span className={styles.big} data-state={bandState(value, band)}>{fmt(value)} °C</span></div>
      <div className={styles.scale} role="meter" aria-valuemin={min} aria-valuemax={max} aria-valuenow={Math.round(value)} aria-label={`${title}: ${fmt(value)} °C, banda buena ${fmt(band.min)}–${fmt(band.max)} °C`}>
        <span className={styles.band} style={{ '--a': pct(band.min), '--w': `calc(${pct(band.max)} - ${pct(band.min)})` } as React.CSSProperties} />
        <span className={styles.needle} style={{ '--v': pct(value) } as React.CSSProperties} />
      </div>
      <div className={styles.marks}><span>{fmt(min)} °C</span><span>banda buena {fmt(band.min)}–{fmt(band.max)} °C</span><span>{fmt(max)} °C</span></div>
    </div>
  );
}

export default function FormationPanel({ cars, phase, onWarm, onMode, onStart, onSkip }: FormationPanelProps) {
  const [selected, setSelected] = useState(cars[0]?.carId ?? 0);
  const [skipping, setSkipping] = useState(false);
  const car = cars.find(c => c.carId === selected) ?? cars[0];
  if (!car) return null;
  const moving = phase === 'formation-lap' || phase === 'grid-parking';
  const onGrid = phase === 'grid-ready';
  const lit = /^lights-(\d)$/.exec(phase)?.[1];
  const lights = lit ? Number(lit) : 0;
  const band = tyreBand(car.compound as TireCompound);
  const tyreC = car.wheelsC.reduce((a, b) => a + b, 0) / 4;
  const summary = warmSummary({ warm: car.warm, tyreC, brakeC: car.brakeC, band, mode: car.mode });
  const tyreState = bandState(tyreC, band);
  const cold = tyreState === 'frio';
  return (
    <section className={styles.panel} aria-label="Vuelta de formación" data-formation-panel={phase} data-covers-view>
      <article className={styles.temps}>
        <p className={styles.label}><Thermometer size={16} aria-hidden="true" />{moving ? 'Vuelta de formación' : 'En la parrilla'}
          {cars.length > 1 && (
            <span className={styles.tabs} role="tablist" aria-label="Coche">
              {cars.map(c => (
                <button key={c.carId} type="button" role="tab" aria-selected={c.carId === car.carId} onClick={() => setSelected(c.carId)}>{c.code}</button>
              ))}
            </span>
          )}
        </p>
        <Scale title={`Neumáticos (${COMPOUND[car.compound] ?? car.compound})`} value={tyreC} band={band} min={40} max={140} />
        <div className={styles.wheels}>
          {car.wheelsC.map((t, i) => (
            <div key={WHEELS[i]} data-wheel={i}><small>{WHEELS[i]}</small><b data-state={bandState(t, band)}>{Math.round(t)}°</b></div>
          ))}
        </div>
        <Scale title="Frenos" value={car.brakeC} band={START.BRAKE_BAND} min={100} max={1000} />
      </article>
      <article className={styles.warm}>
        <p className={styles.label}><Flame size={16} aria-hidden="true" />Cómo calentar lo que queda de vuelta</p>
        <div className={styles.options} role="radiogroup" aria-label={`Vuelta de formación de ${car.code}`}>
          {WARM_OPTIONS.map(o => (
            <button key={o.warm} type="button" role="radio" aria-checked={car.warm === o.warm} disabled={!moving} className={styles.option} data-warm-option={o.warm} data-tone={WARM_TONE[o.warm]}
              onClick={() => onWarm(car.carId, o.warm)}>
              <b>{o.label}</b><span className={styles.good}>{o.good}</span><span className={styles.cost} data-high={o.warm === 'fuerte' || undefined}>{o.cost}</span>
            </button>
          ))}
        </div>
        <div className={styles.summary} data-cold={cold || undefined} data-formation-summary aria-live="polite">
          {tyreState === 'bien' ? <Check size={22} aria-hidden="true" /> : <AlertTriangle size={22} aria-hidden="true" />}<span>{summary}</span>
        </div>
        {!moving && <p className={styles.dim}>Ya en la parrilla: los neumáticos llegan con esta temperatura.</p>}
      </article>
      <article className={styles.start}>
        <p className={styles.label}><Flag size={16} aria-hidden="true" />La salida</p>
        <div className={styles.lights} role="img" aria-label={`Semáforo: ${lights} de 5 luces encendidas`}>
          {[1, 2, 3, 4, 5].map(i => <i key={i} data-on={i <= lights || undefined} />)}
        </div>
        <div className={styles.pace} role="radiogroup" aria-label={`Salida de ${car.code}`} data-v={car.mode} style={{ '--i': START_OPTIONS.findIndex(o => o.mode === car.mode) } as React.CSSProperties}>
          <span className={styles.pill} aria-hidden="true" />
          {START_OPTIONS.map(o => {
            const Icon = MODE_ICON[o.mode];
            return (
              <button key={o.mode} type="button" role="radio" aria-checked={car.mode === o.mode} className={styles.paceOption} data-start-option={o.mode} data-tone={o.tone}
                onClick={() => onMode(car.carId, o.mode)}>
                <Icon size={15} aria-hidden="true" />{o.label}
              </button>
            );
          })}
        </div>
        <p className={styles.dim}>
          {cars.map((c, i) => <span key={c.carId}>{i > 0 ? ' ' : ''}{c.name} sale en el puesto {c.grid}, {c.mode}{c.watchCode ? <>, vigilando a <b>{c.watchCode}</b></> : ''}.</span>)}
        </p>
        {moving && onSkip ? (
          <button type="button" className={styles.primary} disabled={skipping} data-formation-skip
            onClick={() => { setSkipping(true); void onSkip().finally(() => setSkipping(false)); }}>
            <SkipForward size={18} aria-hidden="true" />Saltar la vuelta de formación
          </button>
        ) : (
          <button type="button" className={styles.primary} disabled={!onGrid} onClick={onStart} data-formation-go>
            <Play size={18} aria-hidden="true" />{onGrid ? 'A la salida' : lights ? 'Semáforo en marcha' : 'En la vuelta de formación'}
          </button>
        )}
      </article>
    </section>
  );
}
