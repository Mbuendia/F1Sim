/**
 * Efectos de la vista 3D (22/10/2026): el color del hotel de Abu Dabi, que pasa suavemente de rojo a azul y vuelve. Sin
 * three: se prueban en Node.
 */

/** Segundos de un ciclo completo rojo → azul → rojo. */
const HOTEL_CYCLE_SEC = 24;
const RED = { r: 0.95, g: 0.08, b: 0.28 };
const BLUE = { r: 0.12, g: 0.22, b: 0.98 };

/** Color (0 a 1) de las luces del hotel en el segundo `timeSec`: siempre entre rojo, morado y azul. */
export function yasHotelColor(timeSec: number): { r: number; g: number; b: number } {
  const k = (1 - Math.cos(2 * Math.PI * timeSec / HOTEL_CYCLE_SEC)) / 2;
  return { r: RED.r + (BLUE.r - RED.r) * k, g: RED.g + (BLUE.g - RED.g) * k, b: RED.b + (BLUE.b - RED.b) * k };
}
