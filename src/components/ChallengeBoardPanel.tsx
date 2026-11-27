import type { GoalProgress, GoalStatus } from '../simulation/ChallengeBoard';
import m from './Management.module.css';
import s from './ChallengeBoardPanel.module.css';

const STATUS: Record<GoalStatus, string> = { 'en-camino': 'En camino', 'en-riesgo': 'En riesgo', cumplido: 'Cumplido', fallado: 'Fallado' };

/** Confianza de la junta en cinco barras (0 a 100). */
export function TrustBars({ confidence }: { confidence: number }) {
  const lit = Math.max(0, Math.min(5, Math.ceil(confidence / 20)));
  return <span className={s.bars} aria-hidden="true">{Array.from({ length: 5 }, (_, i) => <i key={i} data-off={i >= lit || undefined} />)}</span>;
}

/**
 * [MD2, 27/11/2026] La directiva del Desafío en el centro de gestión: los objetivos del año con cómo va cada uno, la
 * confianza y, si ya llevas una temporada fallada, el aviso de que otra más es el despido.
 */
export function ChallengeBoardPanel({ year, goals, confidence, strikes, collection, chronicle }: { year: number; goals: GoalProgress[]; confidence: number; strikes: number;
  /** [MD5] Ventajas y maldiciones conseguidas y cómo abrir la colección. */ collection?: { count: number; onOpen: () => void };
  /** [MD8] Hitos de tu crónica y cómo abrirla. */ chronicle?: { count: number; onOpen: () => void } }) {
  const risk = confidence < 25;
  return (
    <section className={`${m.card} ${m.stack}`} aria-label="Objetivos de la directiva">
      <span className={m.label}>Objetivos de la directiva · {year}</span>
      <ul className={s.goals}>
        {goals.map(item => (
          <li key={item.goal.kind} className={s.goal} data-status={item.status} data-goal={item.goal.kind}>
            <span className={s.goalLabel}>{item.label}</span>
            <span className={s.goalDetail}>{item.detail}</span>
            <span className={s.goalState}><b>{STATUS[item.status]}</b>{item.value}</span>
          </li>
        ))}
      </ul>
      <div className={s.trust} data-risk={risk || undefined}>
        <span className={m.muted}>Confianza</span>
        <TrustBars confidence={confidence} />
        <span className={m.dim}>{Math.round(confidence)} de 100 · a cero, la temporada cuenta como fallada</span>
      </div>
      {strikes > 0
        ? <p className={s.strike} role="status">Ya llevas una temporada sin cumplir. Si fallas esta, la directiva te despide.</p>
        : <span className={m.dim}>Dos temporadas seguidas sin cumplir los obligatorios y te despiden.</span>}
      {(collection || chronicle) && (
        <span className={s.links}>
          {collection && <button type="button" className={s.collection} onClick={collection.onOpen} data-collection>Ventajas y maldiciones · {collection.count}</button>}
          {chronicle && <button type="button" className={s.collection} onClick={chronicle.onOpen} data-chronicle>Tu crónica · {chronicle.count}</button>}
        </span>
      )}
    </section>
  );
}
