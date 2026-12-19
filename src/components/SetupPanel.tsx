import React, { useState } from 'react';
import s from './CarWorkshop.module.css';
import { ArrowUpDown, Lock, RotateCcw, Settings, Wind } from '../icons';
import type { Driver } from '../types/f1';
import { GEARING_NOTE, NEUTRAL_SETUP, SETUP_FIELDS, SETUP_RANGE, isNeutralSetup, normalizeSetup, parcFermeCheck, setupTradeoffs, withSetupValue } from '../simulation/Setup';
import type { CarSetup } from '../simulation/Setup';

type Setups = Record<string, Partial<CarSetup> | undefined>;

interface SetupPanelProps {
  /** Pilotos del jugador. */
  drivers: Driver[];
  setups: Setups;
  onChange: (driverId: string, setup: CarSetup) => void;
  /** Setup con el que se clasificó cada piloto: si se pasa, el coche está en parc fermé. */
  parcFerme?: Setups | null;
  /** [PW8] Piloto que se enseña al abrir (por defecto, el primero). */
  initialDriver?: string;
}

/** [PW8] Color e icono de cada ajuste: azul la carga, ámbar la rigidez y morado el cambio. */
const LOOK: Record<keyof CarSetup, { icon: typeof Wind; tone: string }> = {
  wing: { icon: Wind, tone: s.toneWing },
  stiffness: { icon: ArrowUpDown, tone: s.toneStiff },
  gearing: { icon: Settings, tone: s.toneGear },
};

/** Engranaje de `teeth` dientes centrado en (cx, cy). */
function gear(cx: number, cy: number, r: number, teeth: number, turn = 0): string {
  const points: string[] = [];
  for (let i = 0; i < teeth * 2; i++) {
    const a = (i / (teeth * 2)) * Math.PI * 2 + turn, rr = i % 2 ? r * 0.84 : r;
    points.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`);
  }
  return points.join(' ');
}

/**
 * [PW8] Dibujo de cada ajuste, que cambia con el valor: el alerón se inclina con la carga (la línea discontinua es la
 * referencia del circuito), el muelle se comprime y engorda con la rigidez y el engranaje de salida crece con un cambio
 * más corto.
 */
function SetupDrawing({ field, value }: { field: keyof CarSetup; value: number }) {
  const common = { className: s.drawingSvg, viewBox: '0 0 280 150', 'data-drawing': field, 'data-value': value, 'aria-hidden': true } as const;
  if (field === 'wing') {
    const profile = 'M70 75 C92 59 160 53 206 63 C212 65 212 70 206 72 C160 75 100 83 70 75 Z';
    return (
      <svg {...common}>
        {[38, 112].map(y => <path key={y} className={s.flow} d={`M24 ${y} C90 ${y - 6} 190 ${y - 6} 256 ${y}`} />)}
        <rect className={s.post} x="84" y="30" width="8" height="90" />
        <rect className={s.post} x="190" y="30" width="8" height="90" />
        <path className={s.ghost} d={profile} transform="rotate(-4 140 70)" />
        <path className={s.main} d={profile} transform={`rotate(${-(4 + value * 7)} 140 70)`} />
      </svg>
    );
  }
  if (field === 'stiffness') {
    const turns = 7, height = 96 - value * 12, top = 75 - height / 2, step = height / turns;
    let d = `M140 ${top}`;
    for (let i = 0; i < turns; i++) d += ` L${i % 2 ? 110 : 170} ${(top + step * (i + 0.5)).toFixed(1)}`;
    d += ` L140 ${top + height}`;
    return (
      <svg {...common}>
        <rect className={s.post} x="100" y={top - 10} width="80" height="8" />
        <rect className={s.post} x="100" y={top + height + 2} width="80" height="8" />
        <rect className={s.post} x="136" y={top - 22} width="8" height="12" />
        <rect className={s.post} x="136" y={top + height + 10} width="8" height="12" />
        <path className={s.coil} d={d} style={{ strokeWidth: 5 + value }} />
        <text className={s.drawingText} x="62" y="80" textAnchor="middle">Blanda</text>
        <text className={s.drawingText} x="218" y="80" textAnchor="middle">Dura</text>
      </svg>
    );
  }
  const rA = 26, rB = 26 + value * 12, cxA = 140 - (rA + rB) / 2 + 2;
  return (
    <svg {...common}>
      <polygon className={s.gearSmall} points={gear(cxA, 72, rA, 10)} />
      <circle className={s.hub} cx={cxA} cy={72} r={7} />
      <polygon className={s.main} points={gear(cxA + rA + rB - 6, 72, rB, 10 + value * 5, 0.2)} />
      <circle className={s.hub} cx={cxA + rA + rB - 6} cy={72} r={9} />
      <text className={s.drawingText} x="140" y="140" textAnchor="middle">Cuanto más corta, más acelera</text>
    </svg>
  );
}

/** [R49, PW8] Reglaje de los coches del jugador: por piloto, tres tarjetas con su dibujo, un deslizador y lo que gana y pierde. */
export const SetupPanel: React.FC<SetupPanelProps> = ({ drivers, setups, onChange, parcFerme, initialDriver }) => {
  const [chosen, setChosen] = useState(initialDriver ?? drivers[0]?.id);
  const driver = drivers.find(d => d.id === chosen) ?? drivers[0];
  if (!driver) return null;
  const setup = normalizeSetup(setups[driver.id]);
  const qualifying = parcFerme ? normalizeSetup(parcFerme[driver.id]) : null;
  const check = parcFermeCheck(qualifying, setup);
  const changed = qualifying !== null && (check.changes.length > 0 || check.breaches.length > 0);
  return (
    <section className={s.setup} aria-label="Setup del coche">
      <div className={s.setupTop}>
        <div className={s.seg} role="group" aria-label="Piloto">
          {drivers.map(d => (
            <button key={d.id} type="button" aria-pressed={d.id === driver.id} onClick={() => setChosen(d.id)}>
              <b>{d.code}</b> <span>{d.firstName} {d.lastName}</span>
            </button>
          ))}
        </div>
        <p className={s.rule}><Lock size={16} aria-hidden="true" />
          {parcFerme
            ? 'Parc fermé: tras la clasificación solo se puede mover un punto la carga aerodinámica. Cualquier otro cambio obliga a salir desde el pit lane.'
            : 'Con clasificación, el setup queda cerrado después de ella: solo se podrá mover un punto la carga aerodinámica.'}
        </p>
      </div>
      <div className={s.adjustments}>
        {SETUP_FIELDS.map((field, i) => {
          const value = setup[field.key], range = SETUP_RANGE[field.key], { icon: Icon, tone } = LOOK[field.key];
          const { gains, losses } = setupTradeoffs(field.key, value);
          const ticks = Array.from({ length: range.max - range.min + 1 }, (_, k) => range.min + k);
          return (
            <article key={field.key} className={`${s.adj} ${tone}`} data-setup-card={field.key} style={{ '--i': i } as React.CSSProperties}>
              <header className={s.adjHead}>
                <Icon size={20} aria-hidden="true" />
                <h3>{field.label}</h3>
                <b>{field.valueLabel(value)}</b>
              </header>
              <div className={s.drawing}><SetupDrawing field={field.key} value={value} /></div>
              <div className={s.slider}>
                <input type="range" min={range.min} max={range.max} step={1} value={value} className={s.range}
                  style={{ '--pos': `${((value - range.min) / (range.max - range.min)) * 100}%` } as React.CSSProperties}
                  aria-label={`${field.label} de ${driver.code}`} aria-valuetext={field.valueLabel(value)}
                  onChange={e => onChange(driver.id, withSetupValue(setup, field.key, e.target.value))} />
                <div className={s.ticks} aria-hidden="true">
                  {ticks.map(t => <span key={t} className={t === value ? s.tickOn : undefined}>{field.valueLabel(t)}</span>)}
                </div>
              </div>
              <div className={s.balance}>
                {gains.map(g => (
                  <div key={g.label} className={s.gain} data-gain><small>Ganas</small><i style={{ '--p': `${g.share * 100}%` } as React.CSSProperties} /><span>{g.label}</span></div>
                ))}
                {losses.map(l => (
                  <div key={l.label} className={s.loss} data-loss><small>Pierdes</small><i style={{ '--p': `${l.share * 100}%` } as React.CSSProperties} /><span>{l.label}</span></div>
                ))}
              </div>
              <p className={s.effect}>{field.effect(value)}</p>
            </article>
          );
        })}
      </div>
      <div className={s.setupFoot}>
        {qualifying && (
          <p className={`${s.status} ${check.allowed ? (changed ? s.allowed : '') : s.breach}`} role="status">
            {!check.allowed
              ? `Parc fermé: ${check.breaches.join(' y ').toLowerCase()}. Obliga a salir desde el pit lane.`
              : changed ? `Parc fermé: ${check.changes.join(' y ').toLowerCase()}, permitido sin sanción.`
              : 'Parc fermé: sin cambios respecto a la clasificación.'}
          </p>
        )}
        {qualifying && changed && (
          <button type="button" className={s.ghostButton} onClick={() => onChange(driver.id, qualifying)}><RotateCcw size={16} aria-hidden="true" />Volver al setup de la clasificación</button>
        )}
        {!qualifying && !isNeutralSetup(setup) && (
          <button type="button" className={s.ghostButton} onClick={() => onChange(driver.id, { ...NEUTRAL_SETUP })}><RotateCcw size={16} aria-hidden="true" />Volver al setup de referencia</button>
        )}
        <p className={s.note}>{GEARING_NOTE} Los rivales corren con el setup de referencia. Cada cambio se guarda al momento.</p>
      </div>
    </section>
  );
};
