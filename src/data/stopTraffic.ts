/**
 * [MD29, 04/12/2026] Lo que se pierde en tráfico en cada parada (s), por circuito: al salir de boxes detrás de coches que
 * cuesta adelantar. Medido en el motor con el coche del banco desde P10, con la parrilla completa frente al coche solo
 * (scripts/build-stop-traffic.mjs; no se edita a mano). El plan lo suma a cada parada cuando corre con la parrilla.
 */
export const STOP_TRAFFIC_SEC: Record<string, number> = {
  'austin': 0,
  'bahrain': 0,
  'baku': 4.9,
  'barcelona': 0,
  'hungaroring': 8.1,
  'interlagos': 0,
  'jeddah': 5.7,
  'las-vegas': 7.4,
  'lusail': 5,
  'marina-bay': 0,
  'melbourne': 0,
  'mexico-city': 8.4,
  'miami': 0,
  'monaco': 20.4,
  'montreal': 0,
  'monza': 2.2,
  'shanghai': 0.3,
  'silverstone': 1.7,
  'spa': 1.5,
  'spielberg': 1.9,
  'suzuka': 0,
  'yas-marina': 1.4,
  'zandvoort': 0,
};

/** Segundos que se pierden en tráfico en cada parada en el circuito (0 si no está medido). */
export const stopTrafficSecFor = (circuitId: string): number => STOP_TRAFFIC_SEC[circuitId] ?? 0;
