// [PW7, 11/12/2026] Cascos de la parrilla: el de cada piloto rival, con sus siglas y el color de su equipo arriba, para
// ver que cada uno lleva el suyo. Se carga aparte (con el dibujo del casco) desde Equipo.
import type { CSSProperties } from 'react';
import { TEAMS } from '../data/teams';
import { pairOf, rosterOf, type ContractsState } from '../simulation/Contracts';
import { Helmet } from './Helmet';
import h from './Helmets.module.css';

interface Props {
  contracts: ContractsState;
  /** Tu equipo: sus pilotos no salen aquí (tienen su vitrina arriba). */
  teamId: string;
}

export function HelmetGrid({ contracts, teamId }: Props) {
  const roster = rosterOf(contracts);
  const rivals = Object.keys(TEAMS).filter(team => team !== teamId).flatMap(team => pairOf(contracts, team).map(id => ({ id, team })));
  return (
    <section className={h.grid} aria-label="Cascos de la parrilla">
      <h3 className={h.gridTitle}>Cascos de la parrilla · cada piloto con el suyo</h3>
      <ul className={h.gridList}>
        {rivals.map(({ id, team }, i) => {
          const driver = roster[id];
          if (!driver) return null;
          return (
            <li key={id} data-rival={id} style={{ '--c': TEAMS[team].color, '--i': i } as CSSProperties} title={`${driver.firstName} ${driver.lastName} · ${TEAMS[team].shortName}`}>
              <Helmet driverId={id} teamId={team} number={driver.number} size={120} person={driver} />
              {driver.code}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export default HelmetGrid;
