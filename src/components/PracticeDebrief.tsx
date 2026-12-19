import type { CSSProperties } from 'react';
import { Check, Gauge, Radio, Timer, TrendingDown, TrendingUp, Wrench } from '../icons';
import { TYRE_CURVES, withTyreShapes } from '../data/tyreCurves';
import { PRACTICE, SLICKS, curveLossAt, debriefPlan, paceChart, practiceLifeFactors, scaleCurves, sessionsDone, setupFit, setupHints, setupLossSec, storedTable } from '../simulation/Practice';
import type { PaceRow, PlanSuggestion, PracticeResult, SlickCompound } from '../simulation/Practice';
import { NEUTRAL_SETUP, SETUP_FIELDS, normalizeSetup } from '../simulation/Setup';
import type { CarSetup } from '../simulation/Setup';
import type { Strategy } from '../simulation/StrategyOptimizer';
import type { CompoundCurve } from '../simulation/TyreCurves';
import { compoundStyle } from '../utils/compounds';
import { ChartInfo } from './ChartInfo';
import s from './Practice.module.css';

// [GP3, 11/12/2026] Lo que dejan los libres: el acierto del setup con lo que dice el ingeniero, la degradación medida y el
// ritmo a una vuelta, y el debrief (desde el viernes) con el plan recomendado. Las gráficas son SVG hechas a mano.

export const TYRE_NAME: Record<SlickCompound, string> = { soft: 'blando', medium: 'medio', hard: 'duro' };
const sec = (value: number, digits = 2) => value.toFixed(digits).replace('.', ',');
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
type Curve = CompoundCurve;
const joinAnd = (list: string[]) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} y ${list[list.length - 1]}`);
const NOUN: Record<keyof CarSetup, string> = { wing: 'la carga', stiffness: 'la rigidez', gearing: 'el cambio' };
interface Person { id: string; code: string }

/** Un setup en corto: «carga +1, rigidez Media, cambio Corta». */
export const setupText = (setup: CarSetup) => SETUP_FIELDS.map(field => `${field.label.split(' ')[0].toLowerCase()} ${field.valueLabel(setup[field.key])}`).join(', ');

/** Setup montado de un piloto: el que lleva ahora (puede haberlo cambiado en Reglaje) o el que dejaron los libres. */
const mounted = (result: PracticeResult, id: string, setups?: Record<string, CarSetup>) => normalizeSetup(setups?.[id] ?? result.setups?.[id] ?? NEUTRAL_SETUP);

/** Acierto del setup de cada piloto y lo que dice el ingeniero de cada ajuste (y lo que se pierde por vuelta). */
export function SetupFits({ result, drivers, setups }: { result: PracticeResult; drivers: Person[]; setups?: Record<string, CarSetup> }) {
  const rows = drivers.map(driver => ({ driver, table: storedTable(result, driver.id), setup: mounted(result, driver.id, setups) })).filter(row => row.table.length > 0);
  if (rows.length === 0) return <p className={s.dim}>Acierto del setup: sin datos de estas vueltas.</p>;
  return (
    <div className={s.fits}>
      <span className={s.dim}>Acierto del setup (el ideal del circuito está oculto)</span>
      {rows.map(({ driver, table, setup }) => {
        const fit = setupFit(table, setup);
        return (
          <div key={driver.id} className={s.fit} data-fit={driver.id} title={`Con ${setupText(setup)}`}>
            <span>{driver.code}</span>
            <span className={s.bar} style={{ '--p': `${fit}%` } as CSSProperties}><i /></span>
            <span className={s.num}>{`${fit} %`}</span>
          </div>
        );
      })}
      <div className={s.engineer} data-engineer="">
        <Radio size={22} aria-hidden="true" />
        <div>
          {rows.map(({ driver, table, setup }) => {
            const learned = result.learning[driver.id];
            const hints = setupHints(learned?.setupCandidates, setup), loss = setupLossSec(table, setup);
            const searched = (learned?.setupSessions ?? (learned?.setupCandidates ? 1 : 0)) > 0;
            const known = hints.filter(hint => hint.known).map(hint => hint.text), unknown = hints.filter(hint => !hint.known).map(hint => NOUN[hint.key]);
            const said = [...known, ...(unknown.length ? [`de ${joinAnd(unknown)}, aún no lo sabemos`] : [])].join('; ');
            const lossText = loss < 0.005 ? 'Está en el ideal: no pierde nada por vuelta.' : `Lejos del ideal pierde ${sec(loss)} s por vuelta.`;
            return (
              <p key={driver.id}>
                <b>{`Ingeniero de ${driver.code}: `}</b>
                {searched ? `«${said[0].toUpperCase()}${said.slice(1)}». ${lossText}` : `«Aún no hemos buscado el setup: no sé hacia dónde moverlo». ${lossText}`}
              </p>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** Curvas de la gráfica de degradación: lo medido por cualquiera de tus pilotos, tal cual; lo demás, como lo estima el primero. */
export function practiceCurves(circuitId: string | undefined, result: PracticeResult, drivers: Person[], seed: number, tyreWear?: Record<string, number>) {
  const base = circuitId ? TYRE_CURVES[circuitId]?.compounds : undefined;
  const lead = drivers[0];
  if (!base || !circuitId || !lead) return null;
  const measured = SLICKS.filter(c => drivers.some(driver => result.learning[driver.id]?.measured?.includes(c)));
  const factors = practiceLifeFactors(circuitId, result, lead.id, seed, tyreWear?.[lead.id] ?? 1);
  const curves = scaleCurves(withTyreShapes(base, circuitId) as Record<SlickCompound, Curve>, Object.fromEntries(SLICKS.map(c => [c, measured.includes(c) ? 1 : factors[c]])));
  return { curves, measured };
}

/** [GP3] Degradación: lo que se pierde en cada vuelta frente al neumático nuevo, por compuesto (continua, medido; discontinua, estimado). */
export function DegradationChart({ curves, measured, windowCompound }: { curves: Record<SlickCompound, Curve>; measured: SlickCompound[]; windowCompound?: SlickCompound | null }) {
  const L = 44, R = 404, T = 14, B = 150;
  const xMax = Math.min(60, Math.ceil((Math.max(...SLICKS.map(c => curves[c].cliffLap)) + 4) / 10) * 10);
  const end = (c: SlickCompound) => Math.min(xMax, curves[c].cliffLap);
  const loss = (c: SlickCompound, age: number) => (age <= 0 ? 0 : curveLossAt(curves[c], age));
  const yMax = Math.max(0.5, Math.ceil(Math.max(...SLICKS.map(c => loss(c, end(c)))) * 2) / 2);
  const X = (lap: number) => L + (lap / xMax) * (R - L), Y = (value: number) => B - (Math.min(value, yMax) / yMax) * (B - T);
  const win = windowCompound ? { from: Math.max(1, curves[windowCompound].cliffLap - 4), to: curves[windowCompound].cliffLap } : null;
  const xTicks = Array.from({ length: xMax / 10 + 1 }, (_, i) => i * 10), yTicks = [0, yMax / 2, yMax];
  const label = SLICKS.map(c => `${TYRE_NAME[c]} ${measured.includes(c) ? 'medido' : 'estimado'}: cae hacia la vuelta ${curves[c].cliffLap}`).join('; ');
  return (
    <>
      <svg className={s.chart} viewBox="0 0 420 180" data-chart="degradacion" role="img" aria-label={`Degradación por vuelta. ${label}.`}>
        {yTicks.map(v => <line key={`y${v}`} className={s.grid} x1={L} x2={R} y1={Y(v)} y2={Y(v)} />)}
        {win && (
          <g>
            <rect className={s.window} x={X(win.from)} y={T} width={X(win.to) - X(win.from)} height={B - T} />
            <text className={s.windowText} x={X(win.from) + 4} y={B - 6}>ventana</text>
          </g>
        )}
        <line className={s.axis} x1={L} x2={R} y1={B} y2={B} />
        <line className={s.axis} x1={L} x2={L} y1={T} y2={B} />
        {xTicks.map(v => <text key={`x${v}`} x={X(v)} y={B + 18} textAnchor="middle">{v}</text>)}
        {yTicks.map(v => <text key={`t${v}`} x={L - 6} y={Y(v) + 5} textAnchor="end">{`${sec(v, v % 1 ? 1 : 0)} s`}</text>)}
        {SLICKS.map(c => {
          // Hasta la caída, lo que pierde cada vuelta; en la caída, el neumático se hunde (la línea sube hasta arriba).
          const last = end(c), points = Array.from({ length: last + 1 }, (_, lap) => `${X(lap).toFixed(1)},${Y(loss(c, lap)).toFixed(1)}`);
          if (curves[c].cliffLap < xMax) points.push(`${X(last + 0.6).toFixed(1)},${T}`);
          return (
            <g key={c}>
              <polyline className={`${s.line} ${measured.includes(c) ? '' : s.estimate}`} points={points.join(' ')} style={{ stroke: compoundStyle(c).color }}>
                <title>{`${TYRE_NAME[c]}, ${measured.includes(c) ? 'medido' : 'estimado'}: cae hacia la vuelta ${curves[c].cliffLap}`}</title>
              </polyline>
              <text className={s.strong} x={X(last) - 4} y={T - 2} textAnchor="end">{compoundStyle(c).letter}</text>
            </g>
          );
        })}
      </svg>
      <ul className={s.legend}>
        {SLICKS.map(c => (
          <li key={c} style={{ '--c': compoundStyle(c).color } as CSSProperties}><i className={measured.includes(c) ? undefined : s.dashed} />{`${TYRE_NAME[c][0].toUpperCase()}${TYRE_NAME[c].slice(1)} · ${measured.includes(c) ? 'medido' : 'estimado'}`}</li>
        ))}
      </ul>
    </>
  );
}

const lapText = (value: number) => { const m = Math.floor(value / 60); return `${m}:${(value - m * 60).toFixed(3).padStart(6, '0')}`; };
const KIND_CLASS: Record<PaceRow['kind'], string> = { propio: s.own, 'a-fondo': s.spied, basico: s.spied, estimado: s.guess };

/** [GP3] Ritmo a una vuelta por equipo: lo más probable (la raya) y su margen (la barra); tu equipo y los espiados, estrechos. */
export function PaceChart({ rows, teamName }: { rows: PaceRow[]; teamName: (teamId: string) => string }) {
  if (rows.length === 0) return null;
  const L = 150, R = 404, T = 8, rowH = 26;
  const pole = Math.min(...rows.map(row => row.centerSec));
  const lo = Math.min(0, ...rows.map(row => row.lowSec - pole)), hi = Math.ceil(Math.max(0.5, ...rows.map(row => row.highSec - pole)) * 4) / 4;
  const X = (gap: number) => L + ((gap - lo) / (hi - lo)) * (R - L), H = T + rows.length * rowH + 26;
  const ticks = Array.from({ length: Math.floor(hi / 0.5) + 1 }, (_, i) => i * 0.5);
  const spied = rows.filter(row => row.longRunSec !== undefined);
  return (
    <>
      <svg className={s.chart} viewBox={`0 0 420 ${H}`} data-chart="ritmo" role="img" aria-label={`Ritmo a una vuelta: ${rows.map(row => `${teamName(row.teamId)} a ${sec(row.centerSec - pole)} s`).join(', ')}.`}>
        {ticks.map(t => <line key={t} className={s.grid} x1={X(t)} x2={X(t)} y1={T} y2={H - 22} />)}
        {rows.map((row, i) => {
          const y = T + i * rowH, name = `${teamName(row.teamId)}${row.kind === 'a-fondo' || row.kind === 'basico' ? ' · espiado' : ''}`;
          return (
            <g key={row.teamId}>
              <title>{`${name}: a ${sec(row.centerSec - pole)} s de la pole (de ${sec(row.lowSec - pole)} a ${sec(row.highSec - pole)} s)${row.longRunSec ? `; tanda larga ${lapText(row.longRunSec)}` : ''}`}</title>
              <text className={row.kind === 'propio' ? s.strong : undefined} x={4} y={y + 14}>{name}</text>
              <rect className={`${KIND_CLASS[row.kind]} ${s.band}`} x={X(row.lowSec - pole)} y={y + 3} width={Math.max(2, X(row.highSec - pole) - X(row.lowSec - pole))} height={14} />
              <rect className={KIND_CLASS[row.kind]} x={X(row.centerSec - pole) - 2} y={y} width={4} height={20} />
            </g>
          );
        })}
        {ticks.map(t => <text key={`l${t}`} x={X(t)} y={H - 6} textAnchor="middle">{t === 0 ? 'pole' : `+${sec(t, 1)} s`}</text>)}
      </svg>
      <ul className={s.legend}>
        <li style={{ '--c': 'var(--accion)' } as CSSProperties}><i className={s.swatch} />Tu equipo</li>
        <li style={{ '--c': 'var(--info)' } as CSSProperties}><i className={s.swatch} />Espiado</li>
        <li style={{ '--c': 'var(--text-3)' } as CSSProperties}><i className={s.swatch} />Estimado</li>
      </ul>
      {spied.length > 0 && <p className={s.dim}>{`Tanda larga de los espiados (medio, depósito lleno): ${spied.map(row => `${teamName(row.teamId)} ${lapText(row.longRunSec!)}`).join(' · ')}.`}</p>}
    </>
  );
}

/** Puesto probable de cada piloto a una vuelta (o lo que falta para saberlo). */
export function RankLines({ result, drivers }: { result: PracticeResult; drivers: Person[] }) {
  return (
    <div className={s.fits}>
      {drivers.map(driver => {
        const learned = result.learning[driver.id];
        if (!learned?.paceRank) return <p key={driver.id} className={s.dim}>{`Puesto probable de ${driver.code}: sin simular aún (haz una simulación de clasificación).`}</p>;
        const margin = learned.paceRankMargin ?? 0, low = Math.max(1, learned.paceRank - margin), high = learned.paceRank + margin;
        return (
          <p key={driver.id} className={s.rank}>
            <span className={s.dim}>{`Puesto probable de ${driver.code}`}</span>
            <b>{`P${low} a P${high}`}</b>
            <span className={s.dim}>{`a ${sec(learned.paceGapSec ?? 0)} s de la pole`}</span>
          </p>
        );
      })}
    </div>
  );
}

/** El plan del estratega como plan de partida de la carrera («Usar este plan»). */
export const suggestionOf = (best: Pick<Strategy, 'stints' | 'stopLaps'>): PlanSuggestion => ({
  compound: best.stints[0].compound, stops: best.stopLaps.map((lap, i) => ({ lap, compound: best.stints[i + 1].compound })),
});

export interface DebriefProps {
  result: PracticeResult;
  drivers: Person[];
  setups?: Record<string, CarSetup>;
  circuitId?: string;
  totalLaps?: number;
  seed: number;
  teamOf?: Record<string, string>;
  playerTeamId?: string;
  teamName: (teamId: string) => string;
  tyreWear?: Record<string, number>;
  onUsePlan?: (plan: PlanSuggestion) => void;
  /** [GP4] «Ver el plan de carrera»: el plan completo, con la parrilla probable de los libres, para verlo y guardarlo. */
  onOpenPlan?: () => void;
}

/** [GP3] Debrief de los libres (desde el viernes; tras la única sesión en la sprint): plan, setup, degradación y ritmo. */
export function PracticeDebrief({ result, drivers, setups, circuitId, totalLaps, seed, teamOf, playerTeamId, teamName, tyreWear, onUsePlan, onOpenPlan }: DebriefProps) {
  const lead = drivers[0];
  const plan = circuitId && totalLaps && lead ? debriefPlan({ circuitId, totalLaps, practice: result, driverId: lead.id, seed, tyreWear: tyreWear?.[lead.id] ?? 1 }) : null;
  const best = plan?.best ?? null;
  const suggestion = best ? suggestionOf(best) : null;
  const chosen = Boolean(suggestion && result.plan && JSON.stringify(result.plan) === JSON.stringify(suggestion));
  const chart = practiceCurves(circuitId, result, drivers, seed, tyreWear);
  const learned = lead ? result.learning[lead.id] : undefined;
  const estimated = SLICKS.filter(c => !chart?.measured.includes(c));
  const margin = learned?.tyreLifeMargin ?? PRACTICE.LIFE_MARGIN_LAPS[0];
  const why = !chart || chart.measured.length === 0
    ? `Sin tanda larga, las vidas son estimadas (±${PRACTICE.LIFE_MARGIN_LAPS[0]} vueltas): el plan se puede equivocar de vuelta.`
    : `Con lo medido en las tandas largas (${chart.measured.map(c => TYRE_NAME[c]).join(' y ')})${estimated.length ? `; ${estimated.map(c => TYRE_NAME[c]).join(' y ')}, estimado (±${margin} vueltas)` : ''}.`;
  const rows = teamOf && playerTeamId && result.pace ? paceChart({ practice: result, reports: result.spy, teamOf, playerTeamId }) : [];
  return (
    <div className={s.debrief}>
      {best && suggestion && totalLaps && (
        <div className={s.plan} data-plan="">
          <Radio size={40} aria-hidden="true" />
          <div>
            <span className={s.kicker}>{`Debrief del ${sessionsDone(result) >= 3 ? 'sábado' : 'viernes'} · plan recomendado`}</span>
            <p className={s.planTitle}>{`${best.stops} ${plural(best.stops, 'parada', 'paradas')}: ${best.stints.map(stint => TYRE_NAME[stint.compound as SlickCompound] ?? stint.compound).join(' → ')}${best.stopLaps.length ? `, ${plural(best.stopLaps.length, 'vuelta', 'vueltas')} ${best.stopLaps.join(' y ')}` : ''}`}</p>
            <div className={s.stints}>
              {best.stints.map(stint => (
                <span key={`${stint.compound}-${stint.fromLap}`} className={s.stint} data-stint="" style={{ width: `${(stint.laps / totalLaps) * 100}%`, '--tyre': compoundStyle(stint.compound).color } as CSSProperties}>
                  {`${compoundStyle(stint.compound).letter} · ${stint.fromLap}–${stint.toLap}`}
                </span>
              ))}
            </div>
            <p className={s.dim}>{`${why} Saldrías hacia el puesto ${plan!.grid}.`}</p>
          </div>
          <div className={s.planActions}>
            <button type="button" className={chosen ? s.ghost : s.primary} data-use-plan="" aria-pressed={chosen} onClick={() => onUsePlan?.(suggestion)}>
              <Check size={18} aria-hidden="true" />{chosen ? 'Usar este plan · elegido' : 'Usar este plan'}
            </button>
            {onOpenPlan && (
              <button type="button" className={s.ghost} data-open-plan="" onClick={onOpenPlan}>
                <TrendingUp size={18} aria-hidden="true" />Ver el plan de carrera
              </button>
            )}
            <span className={s.dim}>El plan de carrera arrancará con él.</span>
          </div>
        </div>
      )}
      <article className={s.card} data-setup-card="">
        <h3 className={s.label}><Wrench size={18} aria-hidden="true" />Setup</h3>
        <SetupFits result={result} drivers={drivers} setups={setups} />
        {drivers.map(driver => <p key={driver.id} className={s.dim}>{`${driver.code} lleva ${setupText(mounted(result, driver.id, setups))}. Se cambia en Reglaje.`}</p>)}
      </article>
      <article className={s.card}>
        <ChartInfo chart="degradacion" title="Degradación medida" icon={<TrendingDown size={18} aria-hidden="true" />} />
        {chart ? <DegradationChart curves={chart.curves} measured={chart.measured} windowCompound={(best?.stints[0].compound as SlickCompound | undefined) ?? 'medium'} /> : <p className={s.dim}>Sin curvas de este circuito.</p>}
      </article>
      <article className={`${s.card} ${s.paceCard}`}>
        {rows.length > 0
          ? <ChartInfo chart="ritmo" title="Ritmo a una vuelta" icon={<Timer size={18} aria-hidden="true" />} />
          : <h3 className={s.label}><Gauge size={18} aria-hidden="true" />Ritmo a una vuelta</h3>}
        <div className={s.paceBody}>
          {rows.length > 0 && <div><PaceChart rows={rows} teamName={teamName} /></div>}
          <RankLines result={result} drivers={drivers} />
        </div>
      </article>
    </div>
  );
}
