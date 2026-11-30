import { useState } from 'react';
import { FEDERATION_PRESIDENT, ruleChangeById } from '../data/federation';
import { FEDERATION } from '../simulation/Federation';
import type { MyVote, PendingVote, TeamVote, VoteRecord } from '../simulation/Federation';
import { formatMoney } from '../simulation/Finance';
import m from './Management.module.css';
import silly from './ChallengeSillySeason.module.css';
import s from './ChallengeFederation.module.css';
import { ChallengeScene } from './ChallengeScene';
import type { SceneVote } from '../renderer/challengeScene3d';

const MY_VOTES: { id: MyVote; label: string }[] = [{ id: 'si', label: 'Sí' }, { id: 'no', label: 'No' }, { id: 'abstencion', label: 'Me abstengo' }];
const TEAM_VOTE: Record<TeamVote, string> = { si: 'Sí', no: 'No', duda: 'Duda' };

/** [MD20] Las luces de voto de la sala: la postura de cada equipo en la primera propuesta (la duda y tu equipo, en gris). */
export function sceneVotes(vote: PendingVote): Record<string, SceneVote> {
  const first = vote.proposals[0];
  return Object.fromEntries(Object.entries(first?.votes ?? {}).map(([teamId, v]) => [teamId, v === 'duda' ? 'pend' : v]));
}

/**
 * [MD12, 28/11/2026] Paso «Federación» del invierno del Desafío (desde el invierno de 2026): las dos o tres propuestas
 * del presidente para el año siguiente, la postura de cada equipo, tu voto y a qué indecisos pagas; votado, el
 * resultado y lo que entra en el reglamento.
 */
export function ChallengeFederation({ vote, record, balance, teamName, onVote }: {
  vote?: PendingVote; record?: VoteRecord; balance: number; teamName: (teamId: string) => string;
  onVote: (mine: Record<string, MyVote>, bought: Record<string, string[]>) => void;
}) {
  const [mine, setMine] = useState<Record<string, MyVote>>({});
  const [bought, setBought] = useState<Record<string, string[]>>({});
  const year = vote?.year ?? record?.year ?? 0;
  const count = vote?.proposals.length ?? record?.results.length ?? 0;
  const cost = Object.entries(bought).reduce((sum, [id, teams]) => sum + ((mine[id] ?? 'abstencion') === 'abstencion' ? 0 : teams.length), 0) * FEDERATION.PRICE;
  const toggleBuy = (id: string, teamId: string) => setBought(current => {
    const list = current[id] ?? [];
    return { ...current, [id]: list.includes(teamId) ? list.filter(t => t !== teamId) : [...list, teamId] };
  });
  return (
    <div className={silly.silly} data-federation>
      {/* [MD20] La sala de votación en 3D: cada pupitre con la postura de su equipo en la primera propuesta. */}
      <div className={s.banner} aria-hidden="true">
        <ChallengeScene scene="voto" votes={vote ? sceneVotes(vote) : undefined} />
        <p className={s.bannerTitle}><small>Despacho de la federación</small>Votación {year}</p>
      </div>
      <section className={silly.headline} aria-label="Votación de la federación">
        <span className={silly.kicker}>Federación · reglamento de {year}</span>
        <h3>{FEDERATION_PRESIDENT.name} propone {count === 3 ? 'tres' : 'dos'} cambios</h3>
        <p>Cada cambio necesita {FEDERATION.MAJORITY} votos de 10. Tu voto cuenta y puedes pagar {formatMoney(FEDERATION.PRICE)} a cada equipo indeciso para que vote como tú; el resto de indecisos decide a última hora.</p>
      </section>

      {record ? (
        <div className={s.list}>
          {record.results.map(result => {
            const change = ruleChangeById(result.id);
            return (
              <section key={result.id} className={`${m.card} ${m.stack} ${s.proposal}`} data-proposal={result.id} data-result={result.approved ? 'aprobado' : 'rechazado'}>
                <div className={s.head}>
                  <b className={s.title}>{change?.title}</b>
                  <span className={s.verdict}>{result.approved ? 'Aprobado' : 'Rechazado'} · {result.yes} de 10</span>
                </div>
                <p className={m.muted}>Tu voto: {MY_VOTES.find(v => v.id === result.mine)?.label}{result.bought.length ? ` · convenciste a ${result.bought.map(teamName).join(', ')}` : ''}</p>
              </section>
            );
          })}
          <p className={m.count}>
            {record.results.some(r => r.approved) ? `Lo aprobado entra en el reglamento FAI ${record.year}.` : `Nada sale adelante: el reglamento FAI ${record.year} sigue como estaba.`}
            {record.spent ? ` Has pagado ${formatMoney(record.spent)} en convencer a otros equipos.` : ''}
          </p>
        </div>
      ) : vote ? (
        <div className={s.list}>
          {vote.proposals.map(proposal => {
            const change = ruleChangeById(proposal.id), my = mine[proposal.id] ?? 'abstencion';
            const teams = Object.entries(proposal.votes);
            const tally = (v: TeamVote) => teams.filter(([, t]) => t === v).length;
            return (
              <section key={proposal.id} className={`${m.card} ${m.stack} ${s.proposal}`} data-proposal={proposal.id}>
                <div className={s.head}>
                  <b className={s.title}>{change?.title}</b>
                  <span className={s.tally}>Sí {tally('si')} · No {tally('no')} · Dudan {tally('duda')}</span>
                </div>
                <p className={s.text}>{change?.text}</p>
                <ul className={s.teams} aria-label="Postura de los equipos">
                  {teams.map(([teamId, team]) => {
                    const paid = (bought[proposal.id] ?? []).includes(teamId);
                    return team === 'duda'
                      ? <li key={teamId}><button type="button" className={s.team} data-vote="duda" data-buy={teamId} aria-pressed={paid} disabled={my === 'abstencion' || (!paid && cost + FEDERATION.PRICE > balance)}
                          onClick={() => toggleBuy(proposal.id, teamId)} title={`Convencer a ${teamName(teamId)} por ${formatMoney(FEDERATION.PRICE)}`}>
                          {teamName(teamId)} · {paid ? 'Convencido' : `Duda · ${formatMoney(FEDERATION.PRICE)}`}</button></li>
                      : <li key={teamId}><span className={s.team} data-vote={team}>{teamName(teamId)} · {TEAM_VOTE[team]}</span></li>;
                  })}
                </ul>
                <div className={s.mine} role="group" aria-label={`Tu voto: ${change?.title}`}>
                  {MY_VOTES.map(option => (
                    <button key={option.id} type="button" className={my === option.id ? m.primary : m.button} aria-pressed={my === option.id} data-my-vote={option.id}
                      onClick={() => setMine(current => ({ ...current, [proposal.id]: option.id }))}>{option.label}</button>
                  ))}
                </div>
              </section>
            );
          })}
          <div className={`${m.row} ${m.between}`}>
            <span className={m.muted}>{cost ? `Convencer cuesta ${formatMoney(cost)} · saldo ${formatMoney(balance)}` : `Saldo ${formatMoney(balance)}`}</span>
            <button type="button" className={m.primary} data-vote-submit onClick={() => onVote(mine, bought)}>Votar</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
