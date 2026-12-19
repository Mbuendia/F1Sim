/**
 * [GP6, 18/12/2026] Lo que enseña la radio del ingeniero antes de la vuelta de formación (maqueta
 * docs/design/gp-maquetas/gp6-decisiones.html): los rivales de alrededor con una línea sacada de sus datos, lo que dice
 * el ingeniero a cada piloto y lo que gana y arriesga cada salida. Sin React, para poder probarlo.
 */
import { gridSide } from './PreRace';
import type { StartMode, WarmMode } from './StartDecisions';

export interface RadioFieldCar {
  carId: number; code: string; name: string; teamId: string; teamName: string; grid: number;
  compound: string; raceCraft: number; consistency: number;
  /** Rendimiento del coche (carPerformance del equipo, 0–1). */
  performance: number;
  own: boolean;
}

const COMPOUND_NAME: Record<string, string> = { soft: 'blando', medium: 'medio', hard: 'duro', intermediate: 'intermedio', wet: 'lluvia' };

/** Los rivales que se pueden vigilar: los dos de delante y los dos de detrás que no son de tu equipo (si no hay delante,
 *  más de detrás, y al revés), ordenados por cercanía. */
export function rivalsAround(field: readonly RadioFieldCar[], grid: number, count = 4): RadioFieldCar[] {
  const others = field.filter(c => !c.own).sort((a, b) => a.grid - b.grid);
  const ahead = others.filter(c => c.grid < grid).reverse(), behind = others.filter(c => c.grid > grid);
  const half = Math.floor(count / 2);
  const takeAhead = Math.min(ahead.length, Math.max(half, count - behind.length));
  const picked = [...ahead.slice(0, takeAhead), ...behind.slice(0, count - takeAhead)];
  return picked.sort((a, b) => Math.abs(a.grid - grid) - Math.abs(b.grid - grid) || a.grid - b.grid);
}

/** Una línea de un rival, sacada de sus datos frente a los tuyos: neumático, oficio en la salida, ritmo de carrera. */
export function rivalTrait(rival: RadioFieldCar, own: RadioFieldCar): string {
  const name = rival.teamName;
  if (rival.compound === 'soft' && own.compound !== 'soft') return `${name} · blando: sale fuerte y cae antes`;
  if (rival.performance - own.performance >= 0.03) return `${name} · más rápido en carrera`;
  if (rival.raceCraft >= 0.94) return `${name} · frena muy tarde`;
  if (rival.compound === own.compound) return `${name} · mismo neumático que tú`;
  if (rival.compound === 'hard') return `${name} · duro: sale lento, para tarde`;
  if (own.performance - rival.performance >= 0.03) return `${name} · más lento en carrera`;
  if (rival.consistency >= 0.93) return `${name} · no comete errores`;
  return `${name} · ${COMPOUND_NAME[rival.compound] ?? rival.compound}, se defiende fuerte`;
}

/** Lo que el ingeniero dice a un piloto: su puesto y su lado, los metros a la curva 1 y el rival más a tener en cuenta. */
export function radioText(input: { firstName: string; grid: number; turn1M: number; compound: string; rivals: readonly RadioFieldCar[]; own: RadioFieldCar }): { text: string; key: string } {
  const side = gridSide(input.grid);
  const near = input.rivals[0];
  const lead = `«${input.firstName}, sales en el puesto ${input.grid}, por el lado ${side}, a ${Math.round(input.turn1M)} m de la curva 1.`;
  let key: string;
  if (input.grid <= 2) key = 'Sal limpio y protege la curva 1: el puesto ya es bueno.';
  else if (near && near.compound === 'soft' && input.compound !== 'soft') key = `${near.teamName} lleva blando y arranca fuerte: cúbrete en la frenada.`;
  else if (near && input.own.performance - near.performance >= 0.03) key = `Eres más rápido que ${near.teamName}: si sales fuerte, la curva 1 es tuya.`;
  else if (side === 'sucio') key = 'Tienes el lado sucio: sal limpio y piensa en la parada.';
  else key = 'Tienes el lado limpio: aprovecha el agarre en el arranque.';
  return { text: `${lead} ${key}»`, key };
}

/** Las tres formas de calentar en la vuelta de formación. */
export const WARM_OPTIONS: readonly { warm: WarmMode; label: string; good: string; cost: string }[] = [
  { warm: 'suave', label: 'Suave', good: 'Cuida el juego', cost: 'Sale frío: pierde décimas hasta la curva\u00a01' },
  { warm: 'punto', label: 'En su punto', good: 'Entra en la banda', cost: 'Lo normal' },
  { warm: 'fuerte', label: 'Fuerte', good: 'Agarre desde la salida', cost: 'Se pasa: más desgaste en el primer tramo' },
];

/** Dónde queda una temperatura frente a su banda buena. */
export function bandState(c: number, band: { min: number; max: number }): 'frio' | 'bien' | 'caliente' {
  return c < band.min ? 'frio' : c > band.max ? 'caliente' : 'bien';
}

/** El resumen bajo las tres opciones: cómo llega a la parrilla y qué supone para la salida elegida. */
export function warmSummary(input: { warm: WarmMode; tyreC: number; brakeC: number; band: { min: number; max: number }; mode: StartMode }): string {
  const t = Math.round(input.tyreC), b = Math.round(input.brakeC);
  const label = WARM_OPTIONS.find(o => o.warm === input.warm)?.label ?? input.warm;
  const state = bandState(input.tyreC, input.band);
  const tail = state === 'frio' ? (input.mode === 'agresiva' ? 'neumáticos fríos: más riesgo de toque con la salida agresiva.' : 'neumáticos fríos: pierde algo hasta la curva 1.')
    : state === 'caliente' ? 'neumáticos por encima de la banda: arranca bien, pero desgasta más al principio.'
    : `salida ${input.mode} sin penalización.`;
  return `Con «${label}» llega a la parrilla con ${t} °C en neumáticos y ${b} °C en frenos: ${tail}`;
}

/** ¿Sale la radio del ingeniero? La misma regla que la previa: carrera profesional y libre, no multijugador ni al
 *  reanudar (aunque la previa se haya quitado en Ajustes, la radio sale: es una decisión de la carrera). */
export function startRadioShown(input: { mode: 'career' | 'free' | 'multiplayer'; resumed: boolean }): boolean {
  return input.mode !== 'multiplayer' && !input.resumed;
}

export interface RadioCard {
  carId: number; code: string; name: string; firstName: string; number?: number; grid: number; side: 'limpio' | 'sucio';
  compound: string; text: string; key: string; rivals: (RadioFieldCar & { trait: string })[];
}

/** Las tarjetas de la radio (una por coche propio, en orden de parrilla) y la zona de la parrilla. */
export function radioModel(input: { field: readonly (RadioFieldCar & { firstName: string; number?: number })[]; turn1M: (grid: number) => number }) {
  const own = input.field.filter(c => c.own).sort((a, b) => a.grid - b.grid);
  const cards: RadioCard[] = own.map(car => {
    const rivals = rivalsAround(input.field, car.grid).map(r => ({ ...r, trait: rivalTrait(r, car) }));
    const radio = radioText({ firstName: car.firstName, grid: car.grid, turn1M: input.turn1M(car.grid), compound: car.compound, rivals, own: car });
    return { carId: car.carId, code: car.code, name: car.name, firstName: car.firstName, number: car.number, grid: car.grid, side: gridSide(car.grid), compound: car.compound, text: radio.text, key: radio.key, rivals };
  });
  // La zona: de dos puestos delante del mejor coche propio a dos detrás del peor (como mucho 12 huecos).
  const lo = Math.max(1, (own[0]?.grid ?? 1) - 2), hi = Math.min(input.field.length, Math.max(lo + 5, (own[own.length - 1]?.grid ?? 1) + 2, lo + 1));
  const zone = input.field.filter(c => c.grid >= lo && c.grid <= Math.min(hi, lo + 11)).sort((a, b) => a.grid - b.grid).map(c => ({ carId: c.carId, code: c.code, grid: c.grid, own: c.own }));
  return { cards, zone };
}
