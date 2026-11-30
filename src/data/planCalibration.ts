/**
 * [MD24, 30/11/2026] Bases de cada circuito para el plan de carrera con tu coche (src/simulation/PlanCalibration.ts),
 * medidas en el motor con carreras en solitario de los coches que salen P1, P5, P10, P15 y P20 (scripts/build-plan-calibration.mjs;
 * no se edita a mano): la base del ritmo (s por vuelta), el peso de las curvas rápidas en el agarre del chasis, la salida
 * parada (s, base y lo que suma cada puesto más atrás) y la vuelta de salida de boxes con el neumático frío (s por parada).
 */
export interface CircuitPlanBase { paceBase: number; fastShare: number; startBase: number; startPerPlace: number; outLapSec: number }

export const PLAN_CALIBRATION: Record<string, CircuitPlanBase> = {
  'austin': { paceBase: 32.558, fastShare: 0.918, startBase: 3.55, startPerPlace: 0.083, outLapSec: 2.458 },
  'bahrain': { paceBase: 31.814, fastShare: 0.919, startBase: 4.182, startPerPlace: 0.086, outLapSec: 2.386 },
  'baku': { paceBase: 32.525, fastShare: 0.913, startBase: 3.336, startPerPlace: 0.115, outLapSec: 1.52 },
  'barcelona': { paceBase: 25.309, fastShare: 0.93, startBase: 3.861, startPerPlace: 0.086, outLapSec: 1.408 },
  'hungaroring': { paceBase: 27.877, fastShare: 0.896, startBase: 3.411, startPerPlace: 0.095, outLapSec: 0.845 },
  'interlagos': { paceBase: 24.035, fastShare: 0.919, startBase: 3.691, startPerPlace: 0.103, outLapSec: 1.866 },
  'jeddah': { paceBase: 29.034, fastShare: 0.954, startBase: 3.93, startPerPlace: 0.097, outLapSec: 0.961 },
  'las-vegas': { paceBase: 29.416, fastShare: 0.947, startBase: 2.993, startPerPlace: 0.109, outLapSec: 0.553 },
  'lusail': { paceBase: 27.86, fastShare: 0.954, startBase: 3.677, startPerPlace: 0.095, outLapSec: 1.25 },
  'marina-bay': { paceBase: 33.164, fastShare: 0.893, startBase: 3.349, startPerPlace: 0.1, outLapSec: 2.783 },
  'melbourne': { paceBase: 27.514, fastShare: 0.95, startBase: 3.188, startPerPlace: 0.105, outLapSec: 0.801 },
  'mexico-city': { paceBase: 28.175, fastShare: 0.887, startBase: 3.643, startPerPlace: 0.094, outLapSec: 0.872 },
  'miami': { paceBase: 30.031, fastShare: 0.924, startBase: 3.529, startPerPlace: 0.102, outLapSec: 1.721 },
  'monaco': { paceBase: 25.662, fastShare: 0.83, startBase: 2.699, startPerPlace: 0.117, outLapSec: 0.892 },
  'montreal': { paceBase: 24.691, fastShare: 0.921, startBase: 3.23, startPerPlace: 0.117, outLapSec: 1.647 },
  'monza': { paceBase: 25.478, fastShare: 0.969, startBase: 3.654, startPerPlace: 0.084, outLapSec: -0.261 },
  'shanghai': { paceBase: 32.067, fastShare: 0.908, startBase: 3.926, startPerPlace: 0.088, outLapSec: 2.152 },
  'silverstone': { paceBase: 29.916, fastShare: 0.949, startBase: 3.698, startPerPlace: 0.096, outLapSec: 1.287 },
  'spa': { paceBase: 33.254, fastShare: 0.95, startBase: 3.134, startPerPlace: 0.113, outLapSec: 1.017 },
  'spielberg': { paceBase: 22.636, fastShare: 0.952, startBase: 3.638, startPerPlace: 0.099, outLapSec: 1.45 },
  'suzuka': { paceBase: 30.5, fastShare: 0.945, startBase: 3.878, startPerPlace: 0.086, outLapSec: 2.338 },
  'yas-marina': { paceBase: 28.976, fastShare: 0.932, startBase: 3.203, startPerPlace: 0.102, outLapSec: 1.714 },
  'zandvoort': { paceBase: 24.043, fastShare: 0.914, startBase: 3.423, startPerPlace: 0.104, outLapSec: 1.334 },
};
