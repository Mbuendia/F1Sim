/**
 * [MD5, 27/11/2026] Eventos de temporada del Desafío y sus ventajas y maldiciones (`src/data/perks.ts`). Dos eventos por
 * temporada (al empezar y a mitad); la semilla decide el evento y sus tres cartas, y nunca ofrece algo que ya tengas
 * (si faltan cartas, se completa con «Cobrar y seguir»). Lo elegido dura el resto de la partida. Ritmo y fiabilidad
 * cambian el coche de tu equipo (motor de carrera y simulación rápida); dinero, junta y ánimo se aplican en cada Gran
 * Premio; la lluvia solo cuenta en la simulación rápida. La carrera profesional no usa nada de esto.
 */
import { PERKS, SEASON_EVENTS } from '../data/perks';
import type { EventCard, Perk, PerkEffect, SeasonEvent } from '../data/perks';
import type { TeamForm } from '../data/seasons';
import { mulberry32 } from './Random';

export type EventSlot = 'inicio' | 'mitad';
export interface PendingEvent { year: number; slot: EventSlot; id: string; cards: EventCard[] }
export interface PerkRecord { id: string; year: number; slot: EventSlot; event: string; /** Gran Premio desde el que cuenta (de la partida). */ since: number }

export const FILLER_CARD: EventCard = { label: 'Cobrar y seguir', text: 'Nada nuevo en la vitrina: un cheque y a la siguiente carrera.', perks: [], money: 1000 };

export function perkById(id: string): Perk | undefined { return PERKS.find(perk => perk.id === id); }
export function eventById(id: string): SeasonEvent | undefined { return SEASON_EVENTS.find(event => event.id === id); }

function seeded(seed: number): () => number {
  const rng = mulberry32(seed >>> 0);
  for (let i = 0; i < 4; i++) rng();
  return rng;
}

/** Evento de ese momento con sus tres cartas: sin lo que ya tienes y sin repetir el evento de la otra mitad del año. */
export function pickEvent(seed: number, owned: string[], avoid: string[] = []): { id: string; cards: EventCard[] } {
  const rng = seeded(seed);
  const pool = SEASON_EVENTS.filter(event => !avoid.includes(event.id));
  const event = pool[Math.floor(rng() * pool.length) % pool.length];
  const valid = event.cards.filter(card => card.perks.every(id => !owned.includes(id)));
  // Barajado con la semilla y las tres primeras; si no llegan a tres, «Cobrar y seguir».
  const shuffled = valid.map(card => ({ card, key: rng() })).sort((a, b) => a.key - b.key).map(x => x.card).slice(0, 3);
  while (shuffled.length < 3 && !shuffled.includes(FILLER_CARD)) shuffled.push(FILLER_CARD);
  return { id: event.id, cards: shuffled };
}

const effectsOf = (ids: string[]): PerkEffect[] => ids.flatMap(id => perkById(id)?.effects ?? []);

/** El coche de tu equipo con tus ventajas de ritmo y fiabilidad (el resto de equipos, igual). */
export function perkForm(form: TeamForm, ids: string[], teamId: string): TeamForm {
  const team = form[teamId];
  if (!team || !ids.length) return form;
  let carPerformance = team.carPerformance, reliability = team.reliability;
  for (const effect of effectsOf(ids)) {
    if (effect.kind === 'ritmo') carPerformance += effect.value;
    if (effect.kind === 'fiabilidad') reliability = Math.min(0.999, Math.max(0.8, reliability + effect.value));
  }
  return { ...form, [teamId]: { ...team, carPerformance: Math.round(carPerformance * 10000) / 10000, reliability: Math.round(reliability * 10000) / 10000 } };
}

/** Ritmo extra con lluvia en la simulación rápida. */
export function perkRain(ids: string[]): number {
  return effectsOf(ids).reduce((sum, effect) => sum + (effect.kind === 'lluvia' ? effect.value : 0), 0);
}

/** Lo que tus ventajas hacen en cada Gran Premio: dinero, junta, ánimo y suelo de ánimo. */
export function perRound(ids: string[]): { money: number; board: number; morale: number; floor: number } {
  const out = { money: 0, board: 0, morale: 0, floor: 0 };
  for (const effect of effectsOf(ids)) {
    if (effect.kind === 'dinero') out.money += effect.perRound;
    if (effect.kind === 'junta') out.board += effect.perRound;
    if (effect.kind === 'animo') out.morale += effect.perRound;
    if (effect.kind === 'animoSuelo') out.floor = Math.max(out.floor, effect.floor);
  }
  return out;
}
