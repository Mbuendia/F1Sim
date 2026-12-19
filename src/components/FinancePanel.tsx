import { useEffect, useRef, useState } from 'react';
import type { PointerEvent, ReactNode } from 'react';
import { balanceByRound, balanceOf, bigMovements, debtOf, FINANCE, formatMoney, interestOn, LEDGER_KIND_LABEL, ledgerOf, lastRoundMovements, roundForecast, seasonForecast } from '../simulation/Finance';
import type { FinanceState, LedgerEntry, LedgerKind, SeasonForecast } from '../simulation/Finance';
import { SEASON_RACES } from '../simulation/Season';
import { AlertTriangle, Award, Box, Building2, Dices, FlaskConical, Flag, Hourglass, Info, Medal, Settings, Shield, Sparkles, Target, TrendingDown, TrendingUp, Trophy, UserPlus, Users } from '../icons';
import { MoneyCounter } from './MoneyCounter';
import m from './Management.module.css';
import s from './FinancePanel.module.css';

/** Icono de cada concepto del libro en los movimientos de la ronda. */
const KIND_ICON: Partial<Record<LedgerKind, typeof Flag>> = {
  ronda: Flag, puntos: Trophy, premio: Medal, prima: Sparkles, patrocinio: Award, operacion: Settings, intereses: TrendingDown, proyecto: FlaskConical,
  componente: Box, danos: AlertTriangle, obra: Hourglass, mantenimiento: Building2, sueldos: Users, cantera: Users, fichaje: UserPlus, junta: Shield,
  decision: Dices, ventaja: Sparkles,
};
const tone = (amount: number) => (amount > 0 ? s.pos : amount < 0 ? s.neg : '');

/** Suma por concepto de los movimientos de esta temporada con ese signo (sin el saldo inicial ni el arrastrado). */
function byKind(entries: LedgerEntry[], sign: 1 | -1): { label: string; amount: number }[] {
  const totals = new Map<string, number>();
  for (const entry of entries) {
    if (entry.kind === 'inicial' || entry.kind === 'arrastre' || Math.sign(entry.amount) !== sign) continue;
    const label = LEDGER_KIND_LABEL[entry.kind] ?? entry.kind;
    totals.set(label, (totals.get(label) ?? 0) + entry.amount);
  }
  return [...totals].map(([label, amount]) => ({ label, amount })).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
}

/** Paso de las líneas del eje (en miles) para que salgan unas cinco. */
function tickStep(range: number): number {
  return [500, 1000, 2000, 5000, 10000, 20000, 50000].find(step => range / step <= 5) ?? 100000;
}
const short = (text: string, max = 24) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/**
 * [PW6] Saldo ronda a ronda: la línea de lo jugado, la previsión discontinua hasta la última ronda, los movimientos más
 * grandes marcados con su importe, ejes en millones y rondas, la línea del cero si hay deuda y, al pasar o tocar una ronda,
 * su saldo. El dibujo se mide con su caja para que la letra no se encoja en el móvil. Antes (T4.1): solo la línea.
 */
function BalanceChart({ points, forecast, totalRounds, marks }: {
  points: { round: number; balance: number }[]; forecast: SeasonForecast; totalRounds: number; marks: LedgerEntry[];
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(760);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(300, Math.round(entry.contentRect.width))));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const H = 300, narrow = width < 480, L0 = narrow ? 46 : 60, R0 = width - 18, T0 = 24, B0 = 262;
  const last = points[points.length - 1] ?? { round: 0, balance: forecast.balance };
  const values = [...points.map(point => point.balance), forecast.end, last.balance];
  const lo = Math.min(...values), hi = Math.max(...values), step = tickStep(Math.max(1000, hi - lo));
  const min = Math.floor((lo - step * 0.3) / step) * step, max = Math.ceil((hi + step * 0.3) / step) * step;
  const X = (round: number) => L0 + (round / totalRounds) * (R0 - L0);
  const Y = (value: number) => B0 - ((value - min) / (max - min || 1)) * (B0 - T0);
  const balanceAt = (round: number) => {
    if (round > last.round) return last.balance + ((forecast.end - last.balance) * (round - last.round)) / Math.max(1, totalRounds - last.round);
    return [...points].reverse().find(point => point.round <= round)?.balance ?? points[0]?.balance ?? forecast.balance;
  };
  const ticks: number[] = [];
  for (let v = min; v <= max + 1; v += step) ticks.push(v);
  const roundTicks = narrow ? [1, Math.round(totalRounds / 2), totalRounds] : [1, 6, 12, 18, totalRounds].filter(r => r <= totalRounds);
  const path = points.map((point, i) => `${i ? 'L' : 'M'}${X(point.round).toFixed(1)} ${Y(point.balance).toFixed(1)}`).join(' ');
  const placed: { x: number; y: number }[] = [];
  const onMove = (event: PointerEvent<SVGRectElement>) => {
    const rect = event.currentTarget.ownerSVGElement?.getBoundingClientRect();
    if (!rect) return;
    const sx = ((event.clientX - rect.left) * width) / rect.width;
    setHover(Math.max(0, Math.min(totalRounds, Math.round(((sx - L0) / (R0 - L0)) * totalRounds))));
  };
  return (
    <div className={s.chart} ref={box}>
      <svg viewBox={`0 0 ${width} ${H}`} role="img" aria-label="Saldo de cada ronda de la temporada; la línea discontinua es la previsión hasta la última ronda">
        {ticks.map(v => (
          <g key={v}>
            <line x1={L0} x2={R0} y1={Y(v)} y2={Y(v)} className={v === 0 ? s.zero : s.grid} />
            <text className={s.axis} x={L0 - 8} y={Y(v) + 5} textAnchor="end">{`${(v / 1000).toLocaleString('es-ES')} M`}</text>
          </g>
        ))}
        {roundTicks.map(r => <text key={r} className={s.axis} x={X(r)} y={H - 10} textAnchor="middle">{`R${r}`}</text>)}
        {last.round < totalRounds && (
          <path data-forecast-line d={`M${X(last.round).toFixed(1)} ${Y(last.balance).toFixed(1)} L${X(totalRounds).toFixed(1)} ${Y(forecast.end).toFixed(1)}`} className={s.forecastLine} />
        )}
        <path data-line d={path} className={s.line} />
        {marks.map((entry, i) => {
          const x = X(entry.round), y = Y(balanceAt(entry.round)), below = entry.amount < 0;
          const clash = placed.filter(p => Math.abs(p.x - x) < 90 && Math.abs(p.y - y) < 60).length;
          placed.push({ x, y });
          const ly = below ? y + 26 + clash * 36 : y - 30 - clash * 36, end = x > R0 - 130;
          return (
            <g key={`${entry.round}-${i}`} data-mark={i}>
              <circle cx={x} cy={y} r={6} className={below ? s.markNeg : s.markPos} />
              <text className={s.markValue} x={end ? x - 10 : x + 10} y={ly} textAnchor={end ? 'end' : 'start'}>{formatMoney(entry.amount, true)}</text>
              <text className={s.markLabel} x={end ? x - 10 : x + 10} y={ly + 17} textAnchor={end ? 'end' : 'start'}>{short(entry.label)}</text>
            </g>
          );
        })}
        <circle cx={X(totalRounds)} cy={Y(forecast.end)} r={5} className={s.endPoint} />
        <text className={s.markValue} x={X(totalRounds)} y={Y(forecast.end) - 14} textAnchor="end">{`${formatMoney(forecast.end)} · previsión`}</text>
        {hover !== null && (
          <g pointerEvents="none">
            <line x1={X(hover)} x2={X(hover)} y1={T0 - 4} y2={B0} className={s.cross} />
            <circle cx={X(hover)} cy={Y(balanceAt(hover))} r={5} className={s.dot} />
          </g>
        )}
        <rect x={L0} y={T0 - 14} width={R0 - L0} height={B0 - T0 + 18} fill="transparent" onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)} />
      </svg>
      {hover !== null && (
        <div className={s.tip} style={{ left: `${(X(hover) / width) * 100}%`, top: `${(Y(balanceAt(hover)) / H) * 100}%` }}>
          {formatMoney(Math.round(balanceAt(hover)))}
          <small>{hover === 0 ? 'Inicio de la temporada' : `Ronda ${hover}${hover > last.round ? ' · previsión' : ''}`}</small>
        </div>
      )}
    </div>
  );
}

/**
 * [PW6, 11/12/2026] El dinero de la sede: el saldo en vivo (cuenta desde el de antes de la última ronda), la previsión de
 * la ronda siguiente y el préstamo, los movimientos de la última ronda con su total, el saldo ronda a ronda con la
 * previsión de fin de temporada y los movimientos grandes, y, plegados, ingresos y gastos por concepto y el libro.
 * `fixedPerRound` es lo que mueve una ronda normal (la previsión antes de jugar ninguna); sin él, la próxima ronda.
 * `children` son las tarjetas que añaden otras tareas al final. Antes, T4.1.
 */
export function FinancePanel({ finance, teamId, totalRounds = SEASON_RACES, fixedPerRound, children }: {
  finance: FinanceState; teamId: string; totalRounds?: number; fixedPerRound?: number; children?: ReactNode;
}) {
  const balance = balanceOf(finance, teamId), debt = debtOf(finance, teamId), next = roundForecast(finance, teamId);
  const season = ledgerOf(finance, teamId).filter(entry => entry.season === finance.season);
  const income = byKind(season, 1), costs = byKind(season, -1);
  const last = lastRoundMovements(finance, teamId);
  const forecast = seasonForecast(finance, teamId, totalRounds, fixedPerRound ?? next.net);
  const before = balance - (last?.total ?? 0);
  const sum = (lines: { amount: number }[]) => lines.reduce((total, line) => total + line.amount, 0);
  const Trend = (last?.total ?? 0) < 0 ? TrendingDown : TrendingUp;
  return (
    <section className={s.money} aria-label="Dinero del equipo">
      <div className={s.col}>
        <article className={s.card}>
          <h2>{debt > 0 ? 'Deuda' : 'Saldo'} <span className={s.live}>en vivo</span></h2>
          <MoneyCounter className={`${s.big} ${debt > 0 ? s.neg : ''}`} value={debt > 0 ? debt : balance} from={debt > 0 ? Math.max(0, -before) : before} />
          {last && <span className={`${s.delta} ${tone(last.total)}`}><Trend size={20} />{`${formatMoney(last.total, true)} en la ronda ${last.round}`}</span>}
          <span className={s.muted}>Próxima ronda: <b className={tone(next.net)}>{formatMoney(next.net, true)}</b> <span className={s.dim}>sin contar puntos</span></span>
          {debt > 0
            ? <span className={s.muted}>Préstamo: {formatMoney(debt)} de {formatMoney(FINANCE.DEBT_LIMIT)} · intereses de la ronda: {formatMoney(interestOn(balance))}</span>
            : <span className={s.muted}>Sin deuda · límite del préstamo {formatMoney(FINANCE.DEBT_LIMIT)}</span>}
          <span className={s.dim}>En negativo se pagan intereses cada ronda; en el límite no se pueden empezar gastos nuevos.</span>
        </article>
        <section className={s.card} data-movs aria-label="Movimientos de la última ronda">
          <h2>{last ? `Movimientos de la ronda ${last.round}` : 'Movimientos de la ronda'}</h2>
          {last ? (
            <div className={s.movs}>
              {last.entries.map((entry, i) => {
                const Icon = KIND_ICON[entry.kind] ?? Info, kind = LEDGER_KIND_LABEL[entry.kind] ?? entry.kind;
                return (
                  <div key={`${entry.kind}-${i}`} className={s.mov} style={{ ['--i' as string]: i }}>
                    <Icon size={20} />
                    <span>{kind}{entry.label !== kind && <small>{entry.label}</small>}</span>
                    <b className={tone(entry.amount)}>{formatMoney(entry.amount, true)}</b>
                  </div>
                );
              })}
              <div className={`${s.mov} ${s.total}`} style={{ ['--i' as string]: last.entries.length }}>
                <span>Total de la ronda</span><b data-total className={tone(last.total)}>{formatMoney(last.total, true)}</b>
              </div>
            </div>
          ) : <p className={s.dim}>Aún no se ha jugado ninguna ronda: aquí saldrá lo que entra y lo que sale en cada una.</p>}
        </section>
      </div>
      <div className={s.col}>
        <div className={s.forecast} data-forecast>
          <Target size={26} /><b>{formatMoney(forecast.end)}</b>
          <span>
            {forecast.basis === 'media'
              ? `Previsión a fin de temporada, sin obras nuevas y con rondas como las jugadas (${formatMoney(Math.round(forecast.perRound), true)} por ronda de media; quedan ${forecast.remaining}).`
              : `Previsión a fin de temporada con lo fijo de cada ronda (${formatMoney(Math.round(forecast.perRound), true)}), sin contar puntos, premios ni obras.`}
          </span>
        </div>
        <article className={`${s.card} ${s.chartCard}`}>
          <h2>{`Saldo ronda a ronda · temporada ${finance.season}`}</h2>
          <BalanceChart points={balanceByRound(finance, teamId)} forecast={forecast} totalRounds={totalRounds} marks={bigMovements(finance, teamId, 3)} />
        </article>
      </div>
      <details className={s.book}>
        <summary>Ingresos, gastos y libro de la temporada</summary>
        <div className={s.bookBody}>
          <div className={s.card}>
            <span className={m.label}>Ingresos de la temporada</span>
            <div className={m.lines}>
              {income.map(line => <div key={line.label}><span>{line.label}</span><span className={`${m.num} ${m.pos}`}>{formatMoney(line.amount, true)}</span></div>)}
              <div><span>Total</span><span className={`${m.num} ${m.pos}`}>{formatMoney(sum(income), true)}</span></div>
            </div>
          </div>
          <div className={s.card}>
            <span className={m.label}>Gastos de la temporada</span>
            <div className={m.lines}>
              {costs.map(line => <div key={line.label}><span>{line.label}</span><span className={`${m.num} ${m.neg}`}>{formatMoney(line.amount, true)}</span></div>)}
              <div><span>Total</span><span className={`${m.num} ${m.neg}`}>{formatMoney(sum(costs), true)}</span></div>
            </div>
          </div>
          <div className={`${s.card} ${s.ledger}`}>
            <span className={m.label}>Libro</span>
            <table className={m.table}>
              <thead><tr><th>Ronda</th><th>Concepto</th><th className={m.right}>Importe</th></tr></thead>
              <tbody>
                {[...season].reverse().map((entry, i) => (
                  <tr key={`${entry.round}-${entry.kind}-${i}`}>
                    <td className={m.num}>{entry.round === 0 ? 'inicio' : entry.round}</td>
                    <td>{entry.label}</td>
                    <td className={`${m.right} ${m.num} ${entry.amount > 0 ? m.pos : entry.amount < 0 ? m.neg : ''}`}>{formatMoney(entry.amount, true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </details>
      {children}
    </section>
  );
}

export default FinancePanel;
