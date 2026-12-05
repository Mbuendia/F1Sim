/**
 * [MD29, 04/12/2026] Lo que se pierde en tráfico en cada parada (s), por circuito: al salir de boxes detrás de coches que
 * cuesta adelantar. Medido en el motor con el coche del banco desde P10, con la parrilla completa frente al coche solo
 * (scripts/build-stop-traffic.mjs; no se edita a mano). El plan lo suma a cada parada cuando corre con la parrilla.
 */
export const STOP_TRAFFIC_SEC: Record<string, number> = {
  'austin': 3.8,
  'bahrain': 0.4,
  'baku': 6,
  'barcelona': 4,
  'hungaroring': 10.6,
  'interlagos': 0,
  'jeddah': 0.1,
  'las-vegas': 5.4,
  'lusail': 0,
  'marina-bay': 0,
  'melbourne': 0,
  'mexico-city': 3.1,
  'miami': 5.2,
  'monaco': 17.2,
  'montreal': 0,
  'monza': 0,
  'shanghai': 0,
  'silverstone': 2.3,
  'spa': 0,
  'spielberg': 0,
  'suzuka': 0.6,
  'yas-marina': 0,
  'zandvoort': 0,
};

/** Segundos que se pierden en tráfico en cada parada en el circuito (0 si no está medido). */
export const stopTrafficSecFor = (circuitId: string): number => STOP_TRAFFIC_SEC[circuitId] ?? 0;
