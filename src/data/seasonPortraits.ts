// [PW2, 10/12/2026] Los coches de serie de cada temporada, tal como salen en sus retratos: equipo, dorsal de su primer
// piloto de ese año, clave del retrato (equipo y año) y livery de ese año. Lo usan la partida nueva y el script que hace
// los retratos que van dentro del juego (scripts/build-car-portraits.mjs), así que los dos pintan lo mismo.
import { SEASON_YEARS } from './calendar';
import { DRIVERS } from './drivers';
import { driverSheetFor, lineupFor, teamFormFor } from './seasons';
import { TEAMS } from './teams';

/** Años con retratos hechos: los de la partida nueva. */
export const PORTRAIT_YEARS: readonly number[] = SEASON_YEARS;

/** [TL3] Retrato de cada equipo un año: su primer piloto de entonces y la clave del retrato (equipo y año). */
export function portraitsFor(year: number): { id: string; number: number; key: string }[] {
  const lineup = lineupFor(year);
  return Object.values(TEAMS).map(team => {
    const first = Object.keys(lineup).find(id => lineup[id] === team.id);
    return { id: team.id, number: (first && driverSheetFor(first, year)?.number) || (DRIVERS[team.drivers[0]]?.number ?? 1), key: `${team.id}-${year}` };
  });
}

/** Los diez coches de serie de un año, con la livery de ese año: lo que pinta cada retrato hecho. */
export function seasonPortraitJobs(year: number) {
  const form = teamFormFor(year);
  return portraitsFor(year).map(job => ({ ...job, livery: form[job.id]?.livery, year }));
}
