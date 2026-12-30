// [PW7, 11/12/2026] Editor del casco (maqueta pw7-cascos, aprobada por el usuario): el casco grande a la izquierda y, a
// la derecha, sus 8 diseños, sus cuatro colores (base, segundo, detalle y dorsal) con el mismo selector de la livery
// (rueda, campo #hex, colores del equipo y últimos usados), los adornos (bandera, estrellas, iniciales) y «Original»,
// que vuelve al de por defecto. Cada cambio se guarda al momento (onChange); «Equipo» vuelve a la lista.
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ColorPicker } from './ColorPicker';
import { ArrowLeft, RotateCcw } from '../icons';
import { DRIVERS } from '../data/drivers';
import { loadRecent, parseHex, pushRecent, saveRecent, teamSwatches } from '../data/liveryPicker';
import {
  DESIGN_NAMES, HELMET_ADORNOS, HELMET_DESIGNS, HELMET_SLOTS, defaultHelmet, withAdorno, withColor, withDesign,
  type HelmetConfig, type HelmetSlot,
} from '../data/helmets';
import { Helmet } from './Helmet';
import h from './Helmets.module.css';
import { useBackStep } from '../utils/useBackButton';

interface Props {
  driverId: string;
  teamId: string;
  number: number;
  name: string;
  year: number;
  value: HelmetConfig;
  /** El casco nuevo; null vuelve al de por defecto. */
  onChange: (config: HelmetConfig | null) => void;
  onBack: () => void;
  person?: { firstName?: string; lastName?: string; countryFlag?: string };
}

const ADORNO_MARK: Record<string, string> = { flag: '⚑', stars: '★', initials: 'AB' };

export function HelmetEditor({ driverId, teamId, number, name, year, value, onChange, onBack, person }: Props) {
  const [slot, setSlot] = useState<HelmetSlot>('base');
  useBackStep(true, onBack);
  // Al abrirse, el editor sube a la vista (la lista de Equipo puede estar más abajo).
  const top = useRef<HTMLElement | null>(null);
  useEffect(() => { top.current?.scrollIntoView({ block: 'start' }); }, []);
  const current = value[slot];
  const [hexText, setHexText] = useState(current.slice(1).toUpperCase());
  useEffect(() => { setHexText(current.slice(1).toUpperCase()); }, [current]);
  const team = useMemo(() => teamSwatches(teamId, year), [teamId, year]);
  // Los colores usados hace poco, los mismos de la livery: el último cuando deja de cambiar.
  const [recent, setRecent] = useState<string[]>(() => loadRecent());
  const [used, setUsed] = useState<string | null>(null);
  useEffect(() => {
    if (!used) return;
    const t = setTimeout(() => setRecent(r => { const next = pushRecent(r, used); saveRecent(next); return next; }), 700);
    return () => clearTimeout(t);
  }, [used]);
  const who = person ?? DRIVERS[driverId];
  const setColor = (color: string) => { onChange(withColor(value, slot, color)); setUsed(color); };
  const swatch = (color: string) => (
    <button key={color} type="button" className={h.swatch} style={{ background: color }} aria-label={`Color ${color}`} onClick={() => setColor(color)} />
  );
  const original = defaultHelmet(driverId, teamId);
  const isOriginal = JSON.stringify(original) === JSON.stringify(value);
  return (
    <section ref={top} className={h.editor} aria-label={`Casco de ${name}`}>
      <div className={h.edTop}>
        <button type="button" className={h.back} onClick={onBack}><ArrowLeft size={18} aria-hidden="true" />Equipo</button>
        <h2>Casco de <em>{name}</em></h2>
      </div>
      <div className={h.edBody}>
        <div className={h.stage}>
          <div className={h.stageCap}><span>Dorsal {number} · {DESIGN_NAMES[value.design]}</span><b>{name}</b></div>
          <Helmet driverId={driverId} teamId={teamId} number={number} size={520} config={value} person={who} className={h.big} />
        </div>
        <div className={h.panel}>
          <div>
            <h3>Diseño</h3>
            <div className={h.designs}>
              {HELMET_DESIGNS.map(design => (
                <button key={design} type="button" className={h.choice} aria-pressed={value.design === design} data-design={design}
                  onClick={() => onChange(withDesign(value, design))}>
                  <Helmet teamId={teamId} number={number} size={96} config={{ ...value, design, flag: false, stars: false, initials: false }} />
                  {DESIGN_NAMES[design]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <h3>Colores</h3>
            <div className={h.slots} role="group" aria-label="Color que cambias">
              {HELMET_SLOTS.map(([id, label]) => (
                <button key={id} type="button" className={h.slot} aria-pressed={slot === id} data-slot={id} onClick={() => setSlot(id)}>
                  <i style={{ background: value[id] } as CSSProperties} />{label}
                </button>
              ))}
            </div>
            <div className={h.picker}>
              <ColorPicker color={current} onChange={setColor} />
              <div className={h.hexRow}>
                <label>
                  <span>#</span>
                  <input value={hexText} maxLength={7} spellCheck={false} autoComplete="off" aria-label="Color en hexadecimal" aria-invalid={parseHex(hexText) ? undefined : true}
                    onChange={e => { setHexText(e.target.value); const c = parseHex(e.target.value); if (c) setColor(c); }}
                    onBlur={() => setHexText(current.slice(1).toUpperCase())} />
                </label>
                {team.map(swatch)}
              </div>
              {recent.length > 0 && <div className={h.hexRow} aria-label="Últimos colores">{recent.map(swatch)}</div>}
            </div>
          </div>
          <div>
            <h3>Adornos</h3>
            <div className={h.adornos}>
              {HELMET_ADORNOS.map(([id, label]) => (
                <button key={id} type="button" className={h.chip} aria-pressed={value[id]} data-adorno={id} onClick={() => onChange(withAdorno(value, id))}>
                  <b aria-hidden="true">{ADORNO_MARK[id]}</b>{label}
                </button>
              ))}
            </div>
          </div>
          <button type="button" className={h.reset} disabled={isOriginal} onClick={() => onChange(null)}>
            <RotateCcw size={18} aria-hidden="true" />Original
          </button>
        </div>
      </div>
    </section>
  );
}

export default HelmetEditor;
