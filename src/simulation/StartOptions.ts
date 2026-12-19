/**
 * [GP6, 18/12/2026] Lo que gana y arriesga cada salida, para las tarjetas de la radio y el panel de formación: la media
 * medida con el motor (src/data/startChoices.json, de scripts/build-start-choices.mjs) de puestos ganados en la primera
 * vuelta y de salidas con toque en la curva 1. Mismos colores e iconos que el ritmo de GP4. Solo lo cargan las pantallas
 * de GP6 (aparte del paquete principal).
 */
import { summary } from '../data/startChoices.json';
import type { StartMode } from './StartDecisions';

export interface StartOption { mode: StartMode; label: string; gain: string; risk: string; riskPct: number; icon: 'Shield' | 'Gauge' | 'Flame'; tone: 'save' | 'balanced' | 'push' }

/** «+0,7 puestos», «−0,3 puestos» o «±0 puestos». */
export function gainText(g: number): string {
  const v = Math.abs(g).toFixed(1).replace('.', ',');
  return Math.abs(g) < 0.05 ? '±0 puestos' : `${g > 0 ? '+' : '−'}${v} puestos`;
}
const pct = (p: number) => `${Math.round(p * 100)} %`;

export const START_OPTIONS: readonly StartOption[] = [
  { mode: 'prudente', label: 'Prudente', gain: gainText(summary.gain.prudente), risk: `Riesgo bajo: toque en el ${pct(summary.contact.prudente)}`, riskPct: Math.min(100, summary.contact.prudente * 400), icon: 'Shield', tone: 'save' },
  { mode: 'normal', label: 'Normal', gain: gainText(summary.gain.normal), risk: `Riesgo medio: toque en el ${pct(summary.contact.normal)}`, riskPct: Math.min(100, summary.contact.normal * 400), icon: 'Gauge', tone: 'balanced' },
  { mode: 'agresiva', label: 'Agresiva', gain: gainText(summary.gain.agresiva), risk: `Riesgo alto: toque en la curva 1 en el ${pct(summary.contact.agresiva)}`, riskPct: Math.min(100, summary.contact.agresiva * 400), icon: 'Flame', tone: 'push' },
];
/** Lo que separa de media la salida agresiva de la prudente en la primera vuelta. */
export const STAKES_PLACES = Math.round((summary.gain.agresiva - summary.gain.prudente) * 10) / 10;
