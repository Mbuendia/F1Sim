/**
 * [GP4, 12/12/2026] Lo que enseña el gráfico «La carrera vuelta a vuelta» del plan de carrera, con el mismo cálculo que
 * el optimizador (ES3, ES10): el plan con N paradas (la mejor del optimizador con exactamente N y los juegos que quedan),
 * la ventana buena de cada parada (las vueltas a menos de 1 s, en neumáticos, de su mejor vuelta, sin mover las demás),
 * lo que cuesta dejar una parada fuera de ella, el tiempo de cada vuelta y lo que cambia al poner otro compuesto en un
 * tramo. Nada de esto toca el motor.
 */
import type { TireCompound } from '../types/f1';
import { TYRE_CURVES } from '../data/tyreCurves';
import { FuelModel } from './FuelModel';
import type { CompoundCurve } from './TyreCurves';
import {
  DRY_ORDER, TIE_SEC, compoundName, evaluatePlan, optimizeStrategy, planStints, setAges, stintAges, stintSec, tyreLapSec,
  type DryCompound, type OptimizerInput,
} from './StrategyOptimizer';
import { MAX_PLAN_STOPS, applyStrategy, defaultPlan, withStopCount, type CarPlan, type PlannedStop, type StopCount } from '../utils/racePlan';

/** El plan con sus paradas: neumático de salida y cada parada con su vuelta y su compuesto. */
export type PlanInput = Pick<OptimizerInput, 'circuitId' | 'totalLaps' | 'inventory' | 'curves' | 'fuelSecPerKg'> & { compound: TireCompound; stops: PlannedStop[] };
/** Ventana buena de una parada: primera y última vuelta, y la mejor. */
export interface GoodWindow { from: number; to: number; best: number }

const isDry = (c: TireCompound): c is DryCompound => (DRY_ORDER as string[]).includes(c);
const dryOf = (c: TireCompound): DryCompound => (isDry(c) ? c : 'medium');
const curvesOf = (input: Pick<OptimizerInput, 'circuitId' | 'curves'>) => input.curves ?? TYRE_CURVES[input.circuitId]?.compounds;

/**
 * [Móvil P0, 26/12/2026] El plan con el que se abre la pantalla: la mejor estrategia que llega a la meta con el neumático que
 * lleva montado y los juegos que quedan (antes, una parada al 45 % sin mirar el desgaste: no llegaba en 64 de 69 casos).
 * Con neumático de lluvia, o si ninguna llega, la propuesta de siempre.
 */
export function startPlan(current: TireCompound, input: OptimizerInput): CarPlan {
  const plan = defaultPlan(current, input.totalLaps);
  if (!isDry(current)) return plan;
  // Con posición de salida, el optimizador no junta las mismas tandas en otro orden: la que empieza con este neumático está.
  const search = { ...input, gridPosition: input.gridPosition ?? 1 };
  const from = (extra: Partial<OptimizerInput>) => optimizeStrategy({ ...search, ...extra }).strategies.find(st => st.stints[0].compound === current);
  const best = from({}) ?? from({ minStops: 4, maxStops: MAX_PLAN_STOPS });
  return best ? applyStrategy(plan, best) : plan;
}

/**
 * Con N paradas (0 a 5), la mejor estrategia del optimizador con exactamente N y los juegos que quedan; si no hay ninguna
 * (faltan juegos o no caben), las paradas repartidas a partes iguales con el compuesto que tocaba, y el plan avisa.
 */
export function planWithStops(plan: CarPlan, count: StopCount, input: OptimizerInput): CarPlan {
  if (count === 0) return { ...plan, delegated: false, stops: [] };
  const best = optimizeStrategy({ ...input, minStops: count, maxStops: count }).best;
  if (best && best.stops === count) return applyStrategy(plan, best);
  return { ...withStopCount(plan, count, input.totalLaps), delegated: false };
}

/** Tandas del plan con la edad de su juego (los más nuevos que queden, como evaluatePlan). Null si no es de seco. */
function stintsOf(input: PlanInput) {
  const st = planStints(input.compound, input.stops, input.totalLaps);
  if (!st) return null;
  const ages = stintAges(st.stints.map(s => s.compound), setAges(input.inventory));
  return st.stints.map((s, i) => ({ ...s, startAge: ages?.[i] ?? 0 }));
}

/** Lo que cuestan en neumáticos las dos tandas de alrededor de la parada `i` si se hace en la vuelta `lap`. */
function stopCost(input: PlanInput, i: number) {
  const curves = curvesOf(input), stints = stintsOf(input);
  if (!curves || !stints) return null;
  const prev = i === 0 ? 0 : input.stops[i - 1].lap, next = input.stops[i + 1]?.lap ?? input.totalLaps;
  const a = stints[i], b = stints[i + 1];
  return { prev, next, cost: (lap: number) => stintSec(curves[a.compound], a.startAge, lap - prev) + stintSec(curves[b.compound], b.startAge, next - lap) };
}

/** Ventana buena de cada parada: su mejor vuelta y las que quedan a menos de TIE_SEC de ella (sin pasar de la caída). */
export function goodWindows(input: PlanInput): GoodWindow[] {
  return input.stops.map((stop, i) => {
    const c = stopCost(input, i);
    if (!c) return { from: stop.lap, to: stop.lap, best: stop.lap };
    let best = -1, bestSec = Infinity;
    for (let lap = c.prev + 1; lap < c.next; lap++) { const v = c.cost(lap); if (v < bestSec - 1e-9) { bestSec = v; best = lap; } }
    if (best < 0) return { from: stop.lap, to: stop.lap, best: stop.lap };
    let from = best, to = best;
    for (let lap = c.prev + 1; lap < c.next; lap++) {
      const v = c.cost(lap);
      if (Number.isFinite(v) && v - bestSec < TIE_SEC) { from = Math.min(from, lap); to = Math.max(to, lap); }
    }
    return { from, to, best };
  });
}

/** Lo que se pierde (s, con un decimal) por tener la parada `i` fuera de su ventana, frente a hacerla en su mejor vuelta; dentro, 0. */
export function stopWindowCost(input: PlanInput, i: number): number {
  const w = goodWindows(input)[i], c = stopCost(input, i), lap = input.stops[i]?.lap;
  if (!w || !c || lap === undefined || (lap >= w.from && lap <= w.to)) return 0;
  const loss = c.cost(lap) - c.cost(w.best);
  return Number.isFinite(loss) ? Math.round(loss * 10) / 10 : Infinity;
}

/**
 * Tiempo de cada vuelta del plan (s): el del neumático según su edad (la forma medida, MD31) más el combustible que
 * queda. Sube con el desgaste y baja en cada parada; pasada la caída, la vuelta queda unos segundos más lenta (el plan ya
 * avisa de que esa tanda no llega). Lluvia, con el medio.
 */
export function lapTimeLine(input: PlanInput): number[] {
  const curves = curvesOf(input);
  if (!curves) return [];
  const fuelPerKg = input.fuelSecPerKg ?? TYRE_CURVES[input.circuitId]?.fuelSecPerKg ?? 0;
  const laps = [0, ...input.stops.map(s => s.lap), input.totalLaps];
  const seq = [input.compound, ...input.stops.map(s => s.compound)];
  const ages = stintAges(seq.map(c => (isDry(c) ? c : 'medium')), setAges(input.inventory));
  const line: number[] = [];
  seq.forEach((compound, i) => {
    const curve: CompoundCurve = curves[isDry(compound) ? compound : 'medium'];
    let last = curve.bestLapSec;
    for (let lap = laps[i] + 1; lap <= laps[i + 1]; lap++) {
      const tyre = tyreLapSec(curve, (ages?.[i] ?? 0) + lap - laps[i]);
      last = Number.isFinite(tyre) ? tyre : last + 0.5;
      line.push(last + fuelPerKg * FuelModel.BASE_CONSUMPTION_PER_LAP * (input.totalLaps - lap + 0.5));
    }
  });
  return line;
}

/** Un compuesto en la lista del tramo: juegos nuevos y usados, si se puede montar y si es el que lleva el tramo. */
export interface CompoundOption { compound: TireCompound; fresh: number | null; used: number | null; available: boolean; current: boolean }

const ALL: TireCompound[] = ['soft', 'medium', 'hard', 'intermediate', 'wet'];

/** Los cinco compuestos con los juegos de cada uno (sin inventario a la vista, todos se pueden montar). */
export function compoundOptions(inventory: OptimizerInput['inventory'], current: TireCompound): CompoundOption[] {
  return ALL.map(compound => {
    if (!inventory) return { compound, fresh: null, used: null, available: true, current: compound === current };
    const sets = inventory.sets.filter(set => set.compound === compound);
    const used = sets.filter(set => set.state === 'usado').length;
    return { compound, fresh: sets.length - used, used, available: sets.length - used > 0, current: compound === current };
  });
}

const fmt = (v: number) => Math.abs(v).toFixed(1).replace('.', ',');

/** El plan con otro compuesto en el tramo `stint` (0: el de salida). */
export function withStintCompound<T extends { compound: TireCompound; stops: PlannedStop[] }>(plan: T, stint: number, compound: TireCompound): T {
  return stint === 0 ? { ...plan, compound } : { ...plan, stops: plan.stops.map((st, k) => (k === stint - 1 ? { ...st, compound } : st)) };
}

/**
 * Lo que cambia al poner `compound` en el tramo `stint`: segundos frente al plan de ahora (evaluatePlan) y, si se mueve,
 * la ventana de una de sus paradas. Null para los de lluvia (el plan no calcula su tiempo) o sin curvas.
 */
export function compoundEffect(input: PlanInput & Pick<OptimizerInput, 'gridPosition'>, stint: number, compound: TireCompound): { deltaSec: number; text: string } | null {
  if (!isDry(compound)) return null;
  const next = withStintCompound(input, stint, compound);
  const curves = curvesOf(input), stints = stintsOf(next);
  const a = evaluatePlan(input), b = evaluatePlan(next);
  if (!a || !b || !curves || !stints?.[stint]) return null;
  const name = compoundName(compound), s = stints[stint];
  // Si ese tramo pasa de la vida del compuesto, no llega (aunque el resto del plan cambie).
  if (s.startAge + s.laps > curves[compound].cliffLap) return { deltaSec: Infinity, text: `Con ${name} aquí no llega: dura unas ${Math.max(0, curves[compound].cliffLap - s.startAge)} vueltas.` };
  if (!Number.isFinite(a.totalSec) && Number.isFinite(b.totalSec)) return { deltaSec: -Infinity, text: `Con ${name} aquí el plan llega hasta el final.` };
  // Si otro tramo no llega, lo que cambia en este tramo.
  const deltaSec = Number.isFinite(a.totalSec) ? b.totalSec - a.totalSec
    : stintSec(curves[compound], s.startAge, s.laps) - stintSec(curves[dryOf(stint === 0 ? input.compound : input.stops[stint - 1].compound)], s.startAge, s.laps);
  const before = goodWindows(input), after = goodWindows(next);
  const moved = [stint - 1, stint].find(k => k >= 0 && k < after.length && (after[k].from !== before[k].from || after[k].to !== before[k].to));
  const win = moved === undefined ? '' : ` y la ventana de la ${moved + 1}.ª parada pasa a ${after[moved].from}–${after[moved].to}`;
  return { deltaSec, text: `Con ${name} aquí: ${deltaSec >= 0 ? '+' : '−'}${fmt(deltaSec)} s${win}.` };
}
