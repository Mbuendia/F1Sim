import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { ChevronRight, Radio, Timer } from '../icons';
import { PROGRAM_LABEL } from '../simulation/Practice';
import type { PracticeResult, PracticeSessionLog, SlickCompound } from '../simulation/Practice';
import { SETUP_FIELDS } from '../simulation/Setup';
import type { CarSetup } from '../simulation/Setup';
import { compoundStyle } from '../utils/compounds';
import s from './Practice.module.css';
import { useBackStep } from '../utils/useBackButton';

// [GP3, 11/12/2026] Una sesión de libres en un resumen corto (unos 12 s): el reloj de 60 minutos baja, salen los tiempos
// y «Lo que pasa en tu garaje». «Ir al final de la sesión» lo salta; con «reducir movimiento», se ve el final directamente.

const DURATION_MS = 12000, TICK_MS = 250, SESSION_SEC = 3600;
const NAME: Record<SlickCompound, string> = { soft: 'blando', medium: 'medio', hard: 'duro' };
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
const sec = (value: number) => value.toFixed(2).replace('.', ',');
const lapText = (value: number) => { const m = Math.floor(value / 60); return `${m}:${(value - m * 60).toFixed(3).padStart(6, '0')}`; };
const clock = (progress: number) => { const left = Math.round(SESSION_SEC * (1 - progress)); return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`; };
/** Momento de la sesión (0 a 1) en que cada coche marca su mejor vuelta: fijo para cada puesto de la tabla. */
const revealAt = (index: number) => 0.12 + 0.82 * (((index * 7) % 20) / 19);

/** Qué ajuste cambió una sesión de setup, en palabras. */
function moveText(from: CarSetup, to: CarSetup) {
  const field = SETUP_FIELDS.find(f => from[f.key] !== to[f.key]);
  return field ? `Monta ${field.label.toLowerCase()} ${field.valueLabel(to[field.key])}` : 'Ningún ajuste de un punto mejora: el setup está en su sitio';
}

interface GarageItem { key: string; code: string; color: string; text: string }

/** Lo que pasa en tu garaje: el ajuste de cada sesión de setup, lo medido en cada tanda larga y el puesto probable. */
function garage(log: PracticeSessionLog, drivers: { id: string; code: string }[]): GarageItem[] {
  const items: GarageItem[] = [];
  for (const driver of drivers) {
    const move = log.moves[driver.id], measure = log.measured[driver.id], rank = log.ranks[driver.id];
    if (move) items.push({ key: `${driver.id}-setup`, code: driver.code, color: 'var(--info)', text: `${PROGRAM_LABEL.setup}: acierto ${move.fitFrom} → ${move.fitTo} %. ${moveText(move.from, move.to)}.` });
    if (measure) {
      const diff = measure.degPerLap - measure.expectedDegPerLap;
      const compare = diff < -0.005 ? ', menos de lo esperado' : diff > 0.005 ? ', más de lo esperado' : ', lo esperado';
      items.push({ key: `${driver.id}-larga`, code: driver.code, color: 'var(--aviso)', text: `Tanda larga con ${NAME[measure.compound]}: aguanta ${measure.lifeLaps} vueltas y pierde ${sec(measure.degPerLap)} s por vuelta${compare}.` });
    }
    if (rank) items.push({ key: `${driver.id}-clasi`, code: driver.code, color: 'var(--morado)', text: `Simulación de clasificación: puesto probable P${Math.max(1, rank.rank - rank.margin)} a P${rank.rank + rank.margin}, a ${sec(rank.gapSec)} s de la pole.` });
  }
  return items;
}

/** [GP3] La sesión de libres que se acaba de correr, contada en un resumen corto. */
export function PracticeSession({ session, result, drivers, teamOf, teamName, atEnd, onFinish, onClose }: {
  session: number;
  result: PracticeResult;
  drivers: { id: string; code: string }[];
  teamOf: Record<string, string>;
  teamName: (teamId: string) => string;
  /** Al final de la sesión (tras el resumen, o directamente). */
  atEnd: boolean;
  onFinish: () => void;
  onClose: () => void;
}) {
  const [progress, setProgress] = useState(0);
  // [Móvil P2] «Atrás» hace lo mismo que el botón de abajo.
  useBackStep(true, atEnd ? onClose : onFinish);
  const log = result.log?.find(entry => entry.session === session) ?? null;

  useEffect(() => {
    if (atEnd) return undefined;
    if (reducedMotion()) { onFinish(); return undefined; }
    const started = Date.now();
    const timer = window.setInterval(() => {
      const value = Math.min(1, (Date.now() - started) / DURATION_MS);
      setProgress(value);
      if (value >= 1) { window.clearInterval(timer); onFinish(); }
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [atEnd, onFinish]);

  if (!log) return null;
  const p = atEnd ? 1 : progress;
  const mine = new Set(drivers.map(driver => driver.id));
  const fastest = log.times[0]?.lapSec ?? 0;
  const rows = log.times.map((time, index) => ({ ...time, shown: p >= revealAt(index) }))
    .sort((a, b) => Number(b.shown) - Number(a.shown) || (a.shown ? a.lapSec - b.lapSec : 0));
  const items = garage(log, drivers);
  const visible = items.filter((_, i) => p >= (i + 1) / (items.length + 1));

  return (
    <section className={s.session} aria-label={`Libres ${session}`}>
      <div className={s.card}>
        <div className={s.clock}>
          <span className={s.kicker}>{`Libres ${session} · ${p >= 1 ? 'terminada' : 'en pista'}`}</span>
          <span className={s.spacer} />
          <b data-clock="">{clock(p)}</b>
          <span className={s.dim}>{p >= 1 ? 'fin' : 'quedan'}</span>
        </div>
        <div className={s.progress} style={{ '--p': `${Math.round(p * 100)}%` } as CSSProperties} />
        <table className={s.times}>
          <caption className={s.dim}>{`Mejor vuelta de cada coche. Tus pilotos, marcados. Cada uno rueda con su programa: los tiempos no son de clasificación.`}</caption>
          <thead><tr><th>Pos</th><th>Piloto</th><th className={s.team}>Equipo</th><th>Mejor vuelta</th><th>Vueltas</th><th aria-label="Neumático">N</th></tr></thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.driverId} data-row="" data-lap={row.shown ? row.lapSec.toFixed(3) : undefined} {...(mine.has(row.driverId) ? { 'data-mine': '' } : {})}>
                <td>{row.shown ? String(index + 1) : '—'}</td>
                <td>{row.code}</td>
                <td className={s.team}>{teamName(teamOf[row.driverId] ?? '')}</td>
                <td className={row.shown ? (row.lapSec === fastest ? s.best : undefined) : s.none} title={row.shown ? `${PROGRAM_LABEL[row.program]} con ${NAME[row.compound]}` : undefined}>{row.shown ? lapText(row.lapSec) : 'Sin tiempo'}</td>
                <td>{String(Math.round(row.laps * p))}</td>
                <td><span className={s.tyre} style={{ '--tyre': compoundStyle(row.compound).color } as CSSProperties} title={NAME[row.compound]}>{compoundStyle(row.compound).letter}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <aside className={s.card} aria-label="Lo que pasa en tu garaje">
        <h3 className={s.label}><Radio size={18} aria-hidden="true" />Lo que pasa en tu garaje</h3>
        <ul className={s.feed}>
          {visible.map(item => <li key={item.key} data-garage="" style={{ '--c': item.color } as CSSProperties}><b>{item.code}</b><span>{item.text}</span></li>)}
          {visible.length === 0 && <li><b><Timer size={18} aria-hidden="true" /></b><span>Los coches salen a pista.</span></li>}
        </ul>
        {p < 1
          ? <button type="button" className={s.ghost} data-finish="" onClick={onFinish}><ChevronRight size={18} aria-hidden="true" />Ir al final de la sesión</button>
          : <button type="button" className={s.primary} onClick={onClose}><ChevronRight size={18} aria-hidden="true" />Volver a los libres</button>}
      </aside>
    </section>
  );
}

export default PracticeSession;
