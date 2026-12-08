/**
 * [MD29, 04/12/2026] Lo que se pierde en tráfico en cada parada (s), por circuito: al salir de boxes detrás de coches que
 * cuesta adelantar. Medido en el motor con el coche del banco desde P10, con la parrilla completa frente al coche solo
 * (scripts/build-stop-traffic.mjs; no se edita a mano). El plan lo suma a cada parada cuando corre con la parrilla.
 */
export const STOP_TRAFFIC_SEC: Record<string, number> = {
  'austin': 0,
  'bahrain': 0,
  'baku': 5.1,
  'barcelona': 0,
  'hungaroring': 8.1,
  'interlagos': 0.4,
  'jeddah': 5.2,
  'las-vegas': 6.3,
  'lusail': 1.3,
  'marina-bay': 0,
  'melbourne': 0,
  'mexico-city': 7.7,
  'miami': 3.2,
  'monaco': 24.6,
  'montreal': 0,
  'monza': 2.2,
  'shanghai': 0,
  'silverstone': 1.7,
  'spa': 1.5,
  'spielberg': 6.9,
  'suzuka': 0,
  'yas-marina': 0,
  'zandvoort': 0,
};

/** Segundos que se pierden en tráfico en cada parada en el circuito (0 si no está medido). */
export const stopTrafficSecFor = (circuitId: string): number => STOP_TRAFFIC_SEC[circuitId] ?? 0;
