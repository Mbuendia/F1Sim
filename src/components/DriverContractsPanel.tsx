import { useState } from 'react';
import { DRIVERS } from '../data/drivers';
import { TEAMS } from '../data/teams';
import { CONTRACTS, candidates, demandFor, driverValue, negotiationOpen, pairOf, rosterOf, seasonSalary, seatsTaken } from '../simulation/Contracts';
import type { ContractsState } from '../simulation/Contracts';
import { formatMoney } from '../simulation/Finance';
import { PenLine } from '../icons';
import { Helmet } from './Helmet';
import h from './Helmets.module.css';
import m from './Management.module.css';

const perSeason = (salary: number) => `${formatMoney(seasonSalary(salary))} por temporada`;

interface Props {
  contracts: ContractsState;
  teamId: string;
  season: number;
  /** Ronda que toca: la negociación se abre a mitad de temporada. */
  round: number;
  onOffer: (driverId: string, salary: number, seasons: number) => void;
  /** Respuesta a la última oferta. */
  message?: string | null;
  /** [T4.11] Edad de cada piloto en esta temporada. */
  ages?: Record<string, number>;
  /** [PW7] Abre el editor del casco de ese piloto; sin él, la vitrina no lleva «Editar casco». */
  onEditHelmet?: (driverId: string) => void;
}

/**
 * [T4.7] Pilotos del equipo y sus contratos: una tarjeta por piloto (casco, dorsal, sueldo y hasta cuándo dura) y,
 * desde la mitad de la temporada, la negociación de la siguiente: renovar a quien acaba contrato u ofrecer el asiento
 * a un piloto de otro equipo. Lo firmado vale desde la primera ronda de la temporada que viene.
 */
export function DriverContractsPanel({ contracts, teamId, season, round, onOffer, message, ages, onEditHelmet }: Props) {
  const [seasons, setSeasons] = useState(2);
  const open = negotiationOpen(round);
  const full = seatsTaken(contracts, season, teamId) >= 2;
  const arriving = Object.keys(contracts.agreed).filter(id => contracts.agreed[id].teamId === teamId && contracts.contracts[id].teamId !== teamId);
  // [T4.8] La ficha sale de la plantilla: en la parrilla puede haber pilotos que no están en drivers.ts.
  const roster = rosterOf(contracts);
  const market = candidates(contracts, season, teamId).sort((a, b) => driverValue(b, contracts) - driverValue(a, contracts));
  return (
    <section className={m.stack} aria-label="Pilotos y contratos">
      <div className={m.reportCars}>
        {pairOf(contracts, teamId).map(id => {
          const driver = roster[id], contract = contracts.contracts[id], renewed = contracts.agreed[id];
          const ends = contract.until <= season;
          const demand = demandFor(contracts, id, teamId);
          return (
            <div key={id} className={`${m.card} ${m.reportCar} ${h.withVitrina}`}>
              {/* [PW7] La vitrina: su casco grande, sobre su foco (maqueta pw7-cascos). */}
              <div className={h.vitrina} data-vitrina>
                <Helmet driverId={id} teamId={teamId} number={driver.number} size={240} person={driver} className={h.vitrinaHelmet} />
                {onEditHelmet && <button type="button" className={h.edit} onClick={() => onEditHelmet(id)}><PenLine size={16} aria-hidden="true" />Editar casco</button>}
              </div>
              <div className={m.row}>
                <span className={h.dorsal}>{driver.number}</span>
                <div className={m.stack} style={{ gap: 2 }}>
                  <span className={m.title}>{driver.firstName} {driver.lastName}</span>
                  <span className={m.muted}>{ages?.[id] ? `${ages[id]} años · ` : ''}{perSeason(contract.salary)}</span>
                  <span className={renewed ? m.pos : ends ? m.warn : m.muted}>
                    {renewed ? (renewed.teamId === teamId ? `Renovado hasta la temporada ${renewed.until}` : `Se va a ${TEAMS[renewed.teamId]?.shortName ?? renewed.teamId}`)
                      : ends ? 'Vence esta temporada' : `Hasta la temporada ${contract.until}`}
                  </span>
                </div>
              </div>
              {open && ends && !renewed && !full && demand !== null && (
                <button type="button" className={m.button} onClick={() => onOffer(id, demand, seasons)}>Renovar · pide {perSeason(demand)}</button>
              )}
            </div>
          );
        })}
      </div>
      {arriving.map(id => (
        <span key={id} className={m.pos}>
          Fichado para la temporada que viene: {(roster[id] ?? DRIVERS[id])?.firstName} {(roster[id] ?? DRIVERS[id])?.lastName}, {perSeason(contracts.agreed[id].salary)}, hasta la temporada {contracts.agreed[id].until}.
        </span>
      ))}
      {message && <span className={m.muted} role="status">{message}</span>}
      {!open && <span className={m.dim}>La negociación de la temporada que viene se abre en la ronda {CONTRACTS.NEGOTIATION_ROUND}. Durante la temporada no hay fichajes entre equipos.</span>}
      {open && full && <span className={m.dim}>Los dos asientos de la temporada que viene están ocupados.</span>}
      {open && !full && (
        <div className={`${m.card} ${m.stack}`}>
          <div className={`${m.row} ${m.between} ${m.wrap}`}>
            <span className={m.label}>Mercado · pilotos que acaban contrato</span>
            <div className={m.segmented} role="group" aria-label="Duración del contrato que se propone">
              {Array.from({ length: CONTRACTS.MAX_SEASONS }, (_, i) => i + 1).map(count => (
                <button key={count} type="button" aria-pressed={seasons === count} onClick={() => setSeasons(count)}>{count} {count === 1 ? 'temporada' : 'temporadas'}</button>
              ))}
            </div>
          </div>
          <div className={m.ledger}>
            {market.map(id => {
              const driver = roster[id], demand = demandFor(contracts, id, teamId);
              return (
                <div key={id} className={m.facility}>
                  <div className={m.row}>
                    <Helmet driverId={id} teamId={contracts.contracts[id].teamId} number={driver.number} size={40} person={driver} />
                    <b>{driver.firstName} {driver.lastName}</b>
                    <span className={m.muted}>{TEAMS[contracts.contracts[id].teamId]?.shortName}{ages?.[id] ? ` · ${ages[id]} años` : ''}</span>
                  </div>
                  {demand !== null
                    ? <button type="button" className={m.button} onClick={() => onOffer(id, demand, seasons)}>Ofrecer</button>
                    : <span className={m.dim}>No quiere venir</span>}
                  <span className={m.muted}>{demand !== null ? `Pide ${perSeason(demand)}` : 'No correría en un equipo de este nivel'}</span>
                </div>
              );
            })}
            {market.length === 0 && <span className={m.dim}>Ningún piloto de otro equipo acaba contrato esta temporada.</span>}
          </div>
        </div>
      )}
    </section>
  );
}

export default DriverContractsPanel;
