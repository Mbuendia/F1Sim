import type { CircuitScenario } from './scenarioTypes';

/**
 * Escenario de Barcelona (Circuit de Barcelona-Catalunya)
 * Arquetipo: CIRCUITO PERMANENTE
 *
 * Características reales:
 * - Escapatorias amplias de asfalto en T1/T2 (alta velocidad)
 * - Lechos de grava profundos en T4, T5, T10 (zonas de frenada severa)
 * - Hierba perimetral exterior como base
 * - Pianos rojos/blancos solo en entradas, ápices y salidas de curvas
 * - Muro de campeones en T16 (barrera a pie de pista)
 *
 * APPROX: calibrated artwork, not FIA-sourced
 * Los valores de t son aproximaciones calibradas contra los corners generados
 * por svgTrackParser para catalunya-6.svg con startOffsetT=0.12.
 */
export const barcelonaScenario: CircuitScenario = {
  trackType: 'permanent',
  backgroundColor: '#181e1a',  // Hierba verde oscura perimetral
  defaultRunoffSurface: 'gravel',
  hasGravelGlobal: true,

  // ── ESCAPATORIAS LOCALIZADAS ──
  runoffZones: [
    // T1 Elf / T2 — amplia escapatoria de asfalto (alta velocidad, frenada de ~300km/h)
    { startT: 0.086, endT: 0.166, side: 'both', surface: 'asphalt', widthMultiplier: 2.0 },

    // T4 Repsol — grava profunda exterior
    { startT: 0.226, endT: 0.286, side: 'right', surface: 'gravel', widthMultiplier: 1.8 },

    // T5 Seat — grava profunda en la chicana lenta
    { startT: 0.306, endT: 0.366, side: 'both', surface: 'gravel', widthMultiplier: 1.6 },

    // T7/T8 — escapatoria moderada de asfalto
    { startT: 0.416, endT: 0.486, side: 'right', surface: 'asphalt', widthMultiplier: 1.3 },

    // T9 — contrarrecta: escapatoria de asfalto
    { startT: 0.506, endT: 0.546, side: 'left', surface: 'asphalt', widthMultiplier: 1.4 },

    // T10 La Caixa — grava profunda (frenada severa)
    { startT: 0.566, endT: 0.626, side: 'both', surface: 'gravel', widthMultiplier: 2.0 },

    // T12/T13 — grava moderada en la chicana
    { startT: 0.686, endT: 0.766, side: 'both', surface: 'gravel', widthMultiplier: 1.2 },

    // T14/T15 — escapatoria de asfalto en la curva de enlace
    { startT: 0.806, endT: 0.886, side: 'right', surface: 'asphalt', widthMultiplier: 1.5 },

    // T16 (Última curva) — el lado del muro tiene barrera, el otro lado tiene asfalto
    { startT: 0.916, endT: 0.986, side: 'left', surface: 'asphalt', widthMultiplier: 1.4 },
  ],

  // ── PIANOS LOCALIZADOS EN CURVAS ──
  // Solo en entradas, ápices y salidas — nunca en rectas
  // [MD22] Pianos en las curvas (generado con scripts/build-kerbs.mjs): interior en el vértice, exterior a la salida.
  kerbs: [
    { startT: 0.1721, endT: 0.1835, side: 'left', style: 'standard' }, // curva 1, interior
    { startT: 0.1815, endT: 0.1929, side: 'right', style: 'standard' }, // curva 1, exterior
    { startT: 0.1884, endT: 0.1998, side: 'right', style: 'standard' }, // curva 2, interior
    { startT: 0.2002, endT: 0.2133, side: 'left', style: 'standard' }, // curva 2, exterior
    { startT: 0.2174, endT: 0.2369, side: 'left', style: 'standard' }, // curva 3, interior
    { startT: 0.2639, endT: 0.3136, side: 'right', style: 'standard' }, // curva 3, exterior
    { startT: 0.3524, endT: 0.3719, side: 'left', style: 'standard' }, // curva 4, interior
    { startT: 0.383, endT: 0.4168, side: 'right', style: 'standard' }, // curva 4, exterior
    { startT: 0.4445, endT: 0.46, side: 'right', style: 'standard' }, // curva 5, interior
    { startT: 0.4592, endT: 0.4768, side: 'left', style: 'standard' }, // curva 5, exterior
    { startT: 0.5371, endT: 0.5485, side: 'right', style: 'standard' }, // curva 6, interior
    { startT: 0.5477, endT: 0.5595, side: 'left', style: 'standard' }, // curva 6, exterior
    { startT: 0.5575, endT: 0.5657, side: 'left', style: 'standard' }, // curva 7, interior
    { startT: 0.5653, endT: 0.5738, side: 'right', style: 'standard' }, // curva 7, exterior
    { startT: 0.6032, endT: 0.6211, side: 'left', style: 'standard' }, // curva 8, interior
    { startT: 0.6236, endT: 0.6464, side: 'right', style: 'standard' }, // curva 8, exterior
    { startT: 0.7369, endT: 0.7565, side: 'right', style: 'standard' }, // curva 9, interior
    { startT: 0.7651, endT: 0.7961, side: 'left', style: 'standard' }, // curva 9, exterior
    { startT: 0.7965, endT: 0.8161, side: 'left', style: 'standard' }, // curva 10, interior
    { startT: 0.8181, endT: 0.8426, side: 'right', style: 'standard' }, // curva 10, exterior
    { startT: 0.8532, endT: 0.8719, side: 'left', style: 'standard' }, // curva 11, interior
    { startT: 0.8752, endT: 0.8997, side: 'right', style: 'standard' }, // curva 11, exterior
    { startT: 0.9213, endT: 0.9409, side: 'left', style: 'standard' }, // curva 12, interior
    { startT: 0.9384, endT: 0.9588, side: 'right', style: 'standard' }, // curva 12, exterior
  ],
  // [MD22] Fin de los pianos generados.

  // ── BARRERAS ──
  barriers: [
    // T16 — muro de campeones (barrera de hormigón a pie de pista)
    { startT: 0.926, endT: 0.986, side: 'right', type: 'concrete', color: '#8a8a8a' },
  ],
};
