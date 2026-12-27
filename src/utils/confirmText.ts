import { seasonSalary } from '../simulation/Contracts';
import { formatMoney } from '../simulation/Finance';
import { goalText, type SponsorOffer } from '../simulation/Sponsors';
import type { Junior } from '../simulation/Academy';

/** [Móvil P2, 27/12/2026] Lo que se pregunta antes de firmar o fichar: con quién, cuánto y hasta cuándo. No se puede deshacer. */
export interface ConfirmText { title: string; lines: string[]; confirm: string }

export const SIMULATE_TO_END: ConfirmText = {
  title: '¿Simular hasta el final?', confirm: 'Simular',
  lines: ['El estratega lleva tus dos coches hasta la bandera a cuadros y después ves el resultado.', 'No podrás volver a esta vuelta.'],
};

export function sponsorConfirm(offer: SponsorOffer): ConfirmText {
  return {
    title: `¿Firmar con ${offer.name}?`, confirm: 'Firmar',
    lines: [
      `Paga ${formatMoney(offer.perRound)} por Gran Premio hasta la temporada ${offer.untilSeason}.`,
      offer.goal ? `Objetivo: ${goalText(offer.goal)}, con prima de ${formatMoney(offer.bonus, true)}.` : 'Sin objetivo: es un pago seguro.',
      'El contrato no se puede romper: ocupa uno de los tres sitios del coche hasta que acabe.',
    ],
  };
}

export function reserveConfirm(junior: Junior): ConfirmText {
  const name = `${junior.driver.firstName} ${junior.driver.lastName}`;
  return {
    title: `¿Fichar a ${name}?`, confirm: 'Fichar',
    lines: [`Cobra ${formatMoney(seasonSalary(junior.salary))} por temporada (${formatMoney(junior.salary)} por carrera).`, 'Será tu reserva desde ahora; el que tienes vuelve a la cantera.'],
  };
}

/** `arrives`: la ronda en la que se incorpora. */
export function staffConfirm(member: { name: string; salary: number; level: number }, arrives: number): ConfirmText {
  return {
    title: `¿Fichar a ${member.name}?`, confirm: 'Fichar',
    lines: [`Nivel ${member.level}. Cobra ${formatMoney(member.salary)} por temporada.`, `Se incorpora en la ronda ${arrives} y sustituye a quien ocupa su puesto.`],
  };
}
