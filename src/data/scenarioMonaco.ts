import type { CircuitScenario } from './scenarioTypes';

/**
 * Escenario de Mónaco (Circuit de Monaco)
 * Arquetipo: CIRCUITO URBANO
 *
 * Características reales:
 * - Sin escapatorias de grava ni hierba en todo el circuito
 * - Barreras armco y muros de hormigón delimitando la pista a ambos lados
 * - Pianos mínimos, solo en chicanes principales (Sainte Dévote, Piscine)
 * - Fondo urbano gris oscuro (asfalto de ciudad, no hierba)
 * - Túnel de Mónaco con paredes de hormigón reforzado
 * - Puerto de Hércules como referencia geográfica
 *
 * APPROX: calibrated artwork, not FIA-sourced
 * Los valores de t son aproximaciones calibradas contra los corners generados
 * por svgTrackParser para monaco-6.svg con startOffsetT=0.6.
 */
export const monacoScenario: CircuitScenario = {
  trackType: 'street',
  backgroundColor: '#1a1d24',   // Asfalto urbano gris oscuro (no hierba)
  defaultRunoffSurface: 'wall',
  hasGravelGlobal: false,       // ¡CERO grava en Mónaco!

  // ── ESCAPATORIAS: NO HAY ──
  // Mónaco no tiene escapatorias de grava ni asfalto; la pista está delimitada por muros
  runoffZones: [],

  // ── PIANOS: PLANOS, EN CADA CURVA ──
  // [MD22] Pianos en las curvas (generado con scripts/build-kerbs.mjs): interior en el vértice, exterior a la salida.
  kerbs: [
    { startT: 0.0575, endT: 0.0677, side: 'left', style: 'flat' }, // curva 1, interior
    { startT: 0.0683, endT: 0.0803, side: 'right', style: 'flat' }, // curva 1, exterior
    { startT: 0.2288, endT: 0.2561, side: 'right', style: 'flat' }, // curva 2, interior
    { startT: 0.2482, endT: 0.2715, side: 'left', style: 'flat' }, // curva 2, exterior
    { startT: 0.2629, endT: 0.2777, side: 'left', style: 'flat' }, // curva 3, interior
    { startT: 0.276, endT: 0.2914, side: 'right', style: 'flat' }, // curva 3, exterior
    { startT: 0.333, endT: 0.3466, side: 'left', style: 'flat' }, // curva 4, interior
    { startT: 0.346, endT: 0.3608, side: 'right', style: 'flat' }, // curva 4, exterior
    { startT: 0.354, endT: 0.3608, side: 'right', style: 'flat' }, // curva 5, interior
    { startT: 0.3603, endT: 0.3677, side: 'left', style: 'flat' }, // curva 5, exterior
    { startT: 0.3728, endT: 0.3853, side: 'right', style: 'flat' }, // curva 6, interior
    { startT: 0.3842, endT: 0.3967, side: 'left', style: 'flat' }, // curva 6, exterior
    { startT: 0.3967, endT: 0.4104, side: 'left', style: 'flat' }, // curva 7, interior
    { startT: 0.4087, endT: 0.4223, side: 'right', style: 'flat' }, // curva 7, exterior
    { startT: 0.4223, endT: 0.4348, side: 'left', style: 'flat' }, // curva 8, interior
    { startT: 0.4343, endT: 0.4479, side: 'right', style: 'flat' }, // curva 8, exterior
    { startT: 0.617, endT: 0.6238, side: 'right', style: 'flat' }, // curva 9, interior
    { startT: 0.6227, endT: 0.6295, side: 'left', style: 'flat' }, // curva 9, exterior
    { startT: 0.6283, endT: 0.6352, side: 'left', style: 'flat' }, // curva 10, interior
    { startT: 0.6346, endT: 0.642, side: 'right', style: 'flat' }, // curva 10, exterior
    { startT: 0.6966, endT: 0.7205, side: 'right', style: 'flat' }, // curva 11, interior
    { startT: 0.724, endT: 0.7553, side: 'left', style: 'flat' }, // curva 11, exterior
    { startT: 0.7564, endT: 0.7655, side: 'right', style: 'flat' }, // curva 12, interior
    { startT: 0.7632, endT: 0.7712, side: 'left', style: 'flat' }, // curva 12, exterior
    { startT: 0.7678, endT: 0.7758, side: 'left', style: 'flat' }, // curva 13, interior
    { startT: 0.7758, endT: 0.7843, side: 'right', style: 'flat' }, // curva 13, exterior
    { startT: 0.8025, endT: 0.8093, side: 'left', style: 'flat' }, // curva 14, interior
    { startT: 0.8082, endT: 0.815, side: 'right', style: 'flat' }, // curva 14, exterior
    { startT: 0.8122, endT: 0.8201, side: 'right', style: 'flat' }, // curva 15, interior
    { startT: 0.8207, endT: 0.8304, side: 'left', style: 'flat' }, // curva 15, exterior
    { startT: 0.8475, endT: 0.8668, side: 'right', style: 'flat' }, // curva 16, interior
    { startT: 0.8594, endT: 0.8742, side: 'left', style: 'flat' }, // curva 16, exterior
    { startT: 0.8611, endT: 0.8884, side: 'left', style: 'flat' }, // curva 17, interior
    { startT: 0.8924, endT: 0.9277, side: 'right', style: 'flat' }, // curva 17, exterior
  ],
  // [MD22] Fin de los pianos generados.

  // ── BARRERAS ARMCO Y MUROS DE HORMIGÓN ──
  // Ambos lados en todo el circuito: esto es lo que define un circuito urbano
  barriers: [
    // Tramo completo lado izquierdo — armco continuo
    { startT: 0.3035, endT: 0.8035, side: 'left', type: 'armco', color: '#b0b8c4' },
    { startT: 0.8035, endT: 1, side: 'left', type: 'armco', color: '#b0b8c4' },
    { startT: 0, endT: 0.3035, side: 'left', type: 'armco', color: '#b0b8c4' },

    // Tramo completo lado derecho — armco continuo
    { startT: 0.3035, endT: 0.8035, side: 'right', type: 'armco', color: '#b0b8c4' },
    { startT: 0.8035, endT: 1, side: 'right', type: 'armco', color: '#b0b8c4' },
    { startT: 0, endT: 0.3035, side: 'right', type: 'armco', color: '#b0b8c4' },

    // Túnel de Mónaco — muros de hormigón reforzado (más oscuro y grueso)
    { startT: 0.6035, endT: 0.7235, side: 'both', type: 'concrete', color: '#6b7280' },

    // Sainte Dévote — muro de hormigón en el interior
    { startT: 0.3235, endT: 0.3835, side: 'left', type: 'concrete', color: '#6b7280' },

    // Tabac / Piscine — hormigón reforzado
    { startT: 0.8235, endT: 0.9835, side: 'both', type: 'concrete', color: '#6b7280' },
  ],
};
