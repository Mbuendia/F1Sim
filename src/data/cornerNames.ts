/**
 * [GP2] Nombre propio de las curvas más conocidas, por el número oficial de la curva (el de circuitReferences.json).
 * Lista corta y a propósito: solo nombres muy conocidos y sin pilotos ni marcas reales (el juego los parodia); las demás
 * curvas se presentan con su número.
 */
export const CORNER_NAMES: Record<string, Record<number, string>> = {
  barcelona: { 1: 'Elf' },
  monaco: { 1: 'Sainte Dévote', 4: 'Casino', 6: 'Horquilla', 8: 'Portier', 10: 'Nouvelle Chicane', 12: 'Tabac', 19: 'Anthony Noghès' },
  monza: { 1: 'Variante del Rettifilo', 3: 'Curva Grande', 4: 'Variante della Roggia', 6: 'Lesmo 1', 7: 'Lesmo 2', 11: 'Parabolica' },
  spa: { 1: 'La Source', 2: 'Eau Rouge', 3: 'Raidillon', 5: 'Les Combes', 10: 'Pouhon' },
  silverstone: { 1: 'Abbey', 3: 'Village', 6: 'Brooklands', 7: 'Luffield', 9: 'Copse', 10: 'Maggotts', 15: 'Stowe', 16: 'Vale' },
  suzuka: { 8: 'Degner', 11: 'Horquilla', 13: 'Spoon', 15: '130R' },
  interlagos: { 4: 'Descida do Lago', 6: 'Ferradura', 10: 'Pinheirinho', 11: 'Bico de Pato', 12: 'Mergulho', 13: 'Junção' },
  zandvoort: { 1: 'Tarzan', 3: 'Hugenholtz' },
  montreal: { 14: 'Muro de los Campeones' },
  baku: { 8: 'Castillo' },
};

/** Nombre propio de la curva `number` del circuito, o null si no tiene uno conocido. */
export function cornerName(circuitId: string, number: number): string | null {
  return CORNER_NAMES[circuitId]?.[number] ?? null;
}
