/**
 * [RV1] Color del suelo de la vista 3D en cada circuito, fuera y dentro del trazado: hierba en los permanentes y ciudad en
 * los urbanos, salvo los que tienen el suyo. Los tonos del mapa 2D son oscuros a propósito y aquí no sirven.
 */
export interface GroundLook { outside: string; infield: string }

const GRASS: GroundLook = { outside: '#3f6a34', infield: '#4a7a3c' };
const CITY: GroundLook = { outside: '#3b3f46', infield: '#464a51' };
const SAND: GroundLook = { outside: '#a78c62', infield: '#9d8259' };
const DUNE: GroundLook = { outside: '#7f7a4a', infield: '#6f7a45' };
const PARK: GroundLook = { outside: '#44703a', infield: '#4a7a3c' };
/** [CR4] Mónaco: piedra clara de ciudad en vez de la ladera oscura (revisión del usuario, 04/11/2026). */
const STONE: GroundLook = { outside: '#8a8378', infield: '#7d776d' };
const OWN: Record<string, GroundLook | undefined> = { monaco: STONE, bahrain: SAND, lusail: SAND, 'yas-marina': SAND, zandvoort: DUNE, melbourne: PARK, montreal: PARK };

export const groundLook = (circuitId: string, street: boolean): GroundLook => OWN[circuitId] ?? (street ? CITY : GRASS);
