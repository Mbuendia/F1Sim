import { loopholeById } from '../data/loopholes';
import { canResearch, LOOPHOLE } from '../simulation/Loopholes';
import type { LoopholeState, LoopholeStatus } from '../simulation/Loopholes';
import { formatMoney } from '../simulation/Finance';
import m from './Management.module.css';
import s from './ChallengeLoopholes.module.css';

const STATUS: Record<LoopholeStatus, string> = { encontrado: 'Encontrado', explotando: 'Explotando', legal: 'Legal', prohibido: 'Prohibido', sancionado: 'Sancionado' };
const pct = (value: number) => `${Math.round(value * 100)} %`;
const pace = (value: number) => `+${(value * 100).toFixed(2).replace('.', ',')} % de ritmo`;

/**
 * [MD13, 28/11/2026] Tarjeta «Agujeros del reglamento» del centro de gestión del Desafío: investigar (dinero y dos
 * Grandes Premios), lo encontrado con su ritmo y su riesgo, explotarlo o dejarlo, y lo que decidió la federación.
 */
export function ChallengeLoopholesPanel({ state, label, grandPrix, balance, onResearch, onExploit }: {
  state: LoopholeState; label: string; grandPrix: number; balance: number;
  onResearch: () => void; onExploit: (id: string, on: boolean) => void;
}) {
  const left = state.research ? Math.max(0, LOOPHOLE.ROUNDS - (grandPrix - state.research.since)) : 0;
  return (
    <section className={`${m.card} ${m.stack}`} aria-label="Agujeros del reglamento" data-loopholes>
      <div className={`${m.row} ${m.between}`}>
        <span className={m.label}>Agujeros del reglamento · {label}</span>
        <span className={m.dim}>{state.found.length} encontrado{state.found.length === 1 ? '' : 's'}</span>
      </div>
      {state.research
        ? <p className={m.count} data-research>Tus ingenieros leen el reglamento con lupa: {left === 0 ? 'resultado tras el próximo Gran Premio' : `quedan ${left} Gran${left === 1 ? '' : 'des'} Premio${left === 1 ? '' : 's'}`}.</p>
        : canResearch(state)
          ? <div className={`${m.row} ${m.between}`}>
              <span className={m.muted}>Cada reglamento esconde algún agujero. Buscarlo lleva {LOOPHOLE.ROUNDS} Grandes Premios y no siempre sale.</span>
              <button type="button" className={m.button} data-research-start disabled={balance < LOOPHOLE.COST} onClick={onResearch}>Investigar · {formatMoney(LOOPHOLE.COST)}</button>
            </div>
          : <p className={m.muted}>No queda nada por encontrar en este reglamento.</p>}
      {state.found.length > 0 && (
        <ul className={s.list}>
          {state.found.map(found => {
            const hole = loopholeById(found.id);
            if (!hole) return null;
            const risk = hole.risk + LOOPHOLE.RISK_PER_ROUND * found.rounds;
            const on = found.status === 'explotando';
            return (
              <li key={found.id} className={s.hole} data-loophole={found.id} data-status={found.status}>
                <div className={`${m.row} ${m.between}`}>
                  <b>{hole.name}</b>
                  <span className={s.status}>{STATUS[found.status]}{found.copied ? ' · copiado' : ''}</span>
                </div>
                <p className={s.text}>{hole.text}</p>
                <div className={`${m.row} ${m.between}`}>
                  <span className={m.muted}>
                    {found.status === 'prohibido' ? 'Prohibido por la federación: ya no da ritmo'
                      : found.status === 'sancionado' ? `Prohibido y multado con ${formatMoney(LOOPHOLE.FINE)}: ya no da ritmo`
                      : pace(found.copied ? hole.pace / 2 : hole.pace)}
                    {on ? ` · riesgo de protesta ${pct(risk)} por Gran Premio` : found.status === 'encontrado' ? ` · riesgo de protesta ${pct(risk)}` : found.status === 'legal' ? ' · la federación lo da por bueno' : ''}
                  </span>
                  {(found.status === 'encontrado' || on) && (
                    <button type="button" className={on ? m.button : m.primary} data-exploit={on ? 'off' : 'on'} onClick={() => onExploit(found.id, !on)}>{on ? 'Dejar de explotarlo' : 'Explotarlo'}</button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
