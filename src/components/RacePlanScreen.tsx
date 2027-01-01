// [MJ11, 20/11/2026] Plan de carrera antes de la vuelta de formación: para cada coche del jugador, el neumático de salida,
// las paradas previstas, el ritmo de salida o dejarlo al estratega.
// [ES3, 20/11/2026] Con las mejores estrategias del optimizador (la óptima destacada).
// De fondo, la escena del garaje hecha en Blender (scripts/blender/mj11-garaje.py) en tres capas que se mueven un poco
// (fondo, coche y personas), como la portada de PF9. En solitario o como anfitrión, «Ir a la parrilla» da la salida; el
// invitado envía su plan y espera a que el anfitrión la dé.
// [GP4, 12/12/2026] Rediseño (maqueta docs/design/gp-maquetas/gp4-plan.html, aprobada el 11/12/2026): en la carrera
// profesional, la cabecera del Gran Premio y la línea del fin de semana; un piloto a la vista (pestañas); de 0 a 5 paradas
// con un deslizador, y cada número de paradas pone la mejor estrategia del optimizador con tus juegos; el gráfico «La
// carrera vuelta a vuelta» con un tramo por tanda (al tocarlo, se cambia el compuesto), la ventana buena de cada parada, el
// tiempo de cada vuelta y las paradas que se arrastran (fuera de su ventana, en amarillo y con lo que cuestan); el ritmo
// de salida con lo que gana o pierde, medido en el motor; el tiempo, la diferencia con la mejor y el puesto al salir de
// la 1.ª parada; al lado, estrategias, reserva, rival y juegos. Mientras tu coche carga con su livery, una pantalla de
// carga. Desde el debrief de los libres se abre para verlo y guardarlo («Guardar el plan»).
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { ArrowLeft, Check, Flag, Flame, Gauge, ListOrdered, Save, Shield, TrendingUp } from '../icons';
import type { TireCompound } from '../types/f1';
import { compoundStyle } from '../utils/compounds';
import {
  applyStrategy, availableCompounds, defaultPlan, lapAtFraction, moveStop, planFromSuggestion, rivalOf, stopBounds, stopKey,
  stopRelativeTo, withStopCount, DRY, MAX_PLAN_STOPS, type CarPlan, type PlanPace, type StopCount,
} from '../utils/racePlan';
import { scaleCurves, type PlanSuggestion } from '../simulation/Practice';
import { bestUndercut, gainText, offsetText, undercutTable } from '../simulation/Undercut';
import { backupPlansFor } from '../simulation/BackupPlans';
import type { DryCompound } from '../simulation/StrategyOptimizer';
import { compoundName, crossoverText, evaluatePlan, optimizeStrategy, riskText, startText, type OptimizerInput, type PlanEvaluation, type Strategy, type StopWindow } from '../simulation/StrategyOptimizer';
import { formatDuration } from '../freeRace/freeRace';
import { PlanCar3D, type PlanCarLook } from './PlanCar3D';
import type { AccidentLevel } from '../simulation/Accidents';
import s from './RacePlanScreen.module.css';
import w from './GpWeekend.module.css';
import { rainPlan, rainPlanText } from '../simulation/RainPlan';
import type { RainForecast } from '../simulation/WeatherForecast';
import { TYRE_CURVES } from '../data/tyreCurves';
import { pitLossSecFor } from '../data/pitLoss';
import { calibrationText, trafficCurves, tyreWearText, withDriverWear, type PlanCalibration } from '../simulation/PlanCalibration';
import type { CompoundCurve } from '../simulation/TyreCurves';
import { compoundEffect, compoundOptions, goodWindows, lapTimeLine, planWithStops, startPlan, stopWindowCost, withStintCompound, type CompoundOption, type GoodWindow, type PlanInput } from '../simulation/PlanChart';
import { pitExitEstimate, pitExitText, rivalPlanOf, type PitExit } from '../simulation/PitExitEstimate';
import { paceEffectText } from '../simulation/PaceEffects';
import { SESSION_DAY } from '../simulation/Hub';
import type { TyreGroup } from '../simulation/Weekend';
import { TyreSetsPanel } from './WeekendSide';
import { useBackStep } from '../utils/useBackButton';

export interface PlanCar {
  id: number;
  code: string;
  /** [GP4] Nombre del piloto («Plan de Valeria Arranz»); sin él, su código. */
  name?: string;
  number: number;
  color: string;
  compound: TireCompound;
  inventory?: { sets: { compound: TireCompound; state: string; laps?: number }[] } | null;
  /** [ES5] Posición de salida (para el efecto del neumático de salida). */
  grid?: number;
  /** [ES7] Puntos de lluvia del piloto. */
  wetPoints?: number;
  /** [MD24] Lo que el plan cuenta para este coche: su ritmo, la salida parada, la vuelta fría y el tráfico (sin él, como antes). */
  calibration?: PlanCalibration | null;
  /** [GP3] Carrera profesional: vida de cada compuesto según los libres frente a la real (lo medido, 1; lo estimado, su desvío). */
  lifeFactors?: Partial<Record<DryCompound, number>> | null;
  /** [GP3] Plan aceptado en el debrief de los libres: el plan arranca con él si quedan esos juegos. */
  suggested?: PlanSuggestion | null;
  /** [GP4] Compuestos con la degradación medida en la tanda larga de los libres (para decir de dónde salen las curvas). */
  measured?: DryCompound[];
  /** [GP4] Juegos del fin de semana (GP1); sin ellos, los del inventario. */
  tyres?: TyreGroup[];
}

/** [GP4] Un coche de la parrilla: su puesto de salida, su ritmo frente al de referencia y lo que pierde en la salida (MD24). */
export interface PlanField { code: string; grid: number; paceOffsetSec?: number; startLossSec?: number }
/** [GP4] La cabecera del Gran Premio en la carrera profesional: ronda, nombre y sesiones del fin de semana. */
export interface PlanWeekend { kicker: string; title: string; sessions: { name: string; day?: string; done: boolean; current: boolean }[] }

/** [ES3] Cuántas estrategias se enseñan. */
export const PLAN_STRATEGIES = 5;
/** [GP4] Lo que se espera como mucho a que tu coche cargue con su livery; después, el coche de carbono del render. */
export const PLAN_CAR_WAIT_MS = 6000;

const BG = `${import.meta.env.BASE_URL ?? '/'}plan/`;
// [20/11/2026] El coche va encima (en directo, con la livery del jugador): fondo, personas y coche.
const LAYERS = ['fondo', 'personas', 'coche'] as const;
// [GP4] Cuidar, normal y atacar: cada uno con su color, su icono y su texto (el color nunca va solo).
const PACES: { value: PlanPace; label: string; Icon: typeof Shield }[] = [
  { value: 'save', label: 'Cuidar', Icon: Shield }, { value: 'balanced', label: 'Normal', Icon: Gauge }, { value: 'push', label: 'Atacar', Icon: Flame },
];
// [GP4] En el móvil, los nombres cortos de las sesiones (como en el fin de semana, GP1).
const SESSION_SHORT: Record<string, string> = { 'Entrenamientos libres': 'Libres', 'Clasificación sprint': 'Clas. sprint', Clasificación: 'Clasif.' };
const TYRE_NAME: Record<TireCompound, string> = { soft: 'Blando', medium: 'Medio', hard: 'Duro', intermediate: 'Intermedio', wet: 'Lluvia' };
const fmtSec = (v: number) => v.toFixed(1).replace('.', ',');
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** [GP4] Tiempo de carrera con segundos («1:31:52»), como en la maqueta. */
export const raceClock = (sec: number) => {
  const s = Math.round(sec);
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

/** Las curvas y el ritmo de este coche para el optimizador: su calibración, su desgaste y lo que dejaron los libres. */
function tunedFor(car: PlanCar, circuitId: string | undefined): Partial<OptimizerInput> {
  const cal = car.calibration ?? null, factors = car.lifeFactors ?? null;
  const base = cal && circuitId ? withDriverWear({ paceOffsetSec: cal.paceOffsetSec, startLossSec: cal.startLossSec, outLapSec: cal.outLapSec, stopTrafficSec: cal.stopTrafficSec, curves: trafficCurves(circuitId, cal.trafficLife) }, circuitId, cal.tyreWear ?? 1) : {};
  const curves = (base as { curves?: Record<DryCompound, CompoundCurve> }).curves ?? (circuitId ? TYRE_CURVES[circuitId]?.compounds : undefined);
  return factors && curves ? { ...base, curves: scaleCurves(curves, factors) } : base;
}

/** [ES10] Lo que da el plan de un coche, con su inventario, su puesto y sus curvas. */
function evaluationOf(car: PlanCar, plan: CarPlan, totalLaps: number, circuitId: string | undefined): PlanEvaluation | null {
  const tuned = car.calibration ? tunedFor(car, circuitId) : {};
  return circuitId ? evaluatePlan({ circuitId, totalLaps, inventory: car.inventory, gridPosition: car.grid, compound: plan.compound, stops: plan.stops, ...tuned }) : null;
}

/** [Móvil P0] El plan con el que se abre: el del debrief de los libres o, sin él, el mejor que llega a la meta. */
const openingPlan = (car: PlanCar, totalLaps: number, circuitId: string | undefined): CarPlan => planFromSuggestion(car.suggested, totalLaps, availableCompounds(car.inventory))
  ?? (circuitId ? startPlan(car.compound, { circuitId, totalLaps, inventory: car.inventory, gridPosition: car.grid, ...tunedFor(car, circuitId) }) : defaultPlan(car.compound, totalLaps));

const cliffText = (o: NonNullable<PlanEvaluation['overCliff']>) => `El ${compoundName(o.compound)} no llega a la vuelta ${o.lap}: dura unas ${o.life} vueltas.`;

export function RacePlanScreen({ cars, totalLaps, role, onConfirm, look, circuitId, field = [], weather, weekend, preview, accidentLevel }: {
  cars: PlanCar[];
  /** [ES7] Previsión del radar, agua en pista y temperatura del asfalto, para el plan de lluvia. */
  weather?: { forecast: RainForecast; waterMm: number; trackTempC: number } | null;
  /** [ES9] Toda la parrilla (código y posición de salida), para elegir el rival del undercut; [GP4] con el ritmo de cada coche. */
  field?: PlanField[];
  /** [ES3] Circuito de la carrera, para el optimizador de estrategia. */
  circuitId?: string;
  /** [20/11/2026] El coche del garaje: el del jugador, con su livery y su dorsal (sin esto, el de carbono del render). */
  look?: PlanCarLook;
  totalLaps: number;
  /** «solo» y «anfitrion» dan la salida; «invitado» envía su plan y espera. */
  role: 'solo' | 'anfitrion' | 'invitado';
  onConfirm: (plans: Record<number, CarPlan>) => void | Promise<void>;
  /** [GP4] Carrera profesional: la cabecera del Gran Premio y la línea del fin de semana. */
  weekend?: PlanWeekend;
  /** [GP4] Abierto desde el debrief de los libres: «Guardar el plan» lo guarda para la carrera y «Volver» lo cierra. */
  preview?: { onSave: (plans: Record<number, CarPlan>) => void; onClose: () => void };
  /** [DC5] Cuántos accidentes se han elegido en Ajustes: el plan se calcula con los del circuito y avisa si habrá más. */
  accidentLevel?: AccidentLevel;
}) {
  const [plans, setPlans] = useState<Record<number, CarPlan>>(() => Object.fromEntries(cars.map(car => [car.id, openingPlan(car, totalLaps, circuitId)])));
  useBackStep(Boolean(preview), () => preview?.onClose());
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  // Cambios con función: dos toques seguidos no se pisan (cada uno parte del plan que dejó el anterior).
  const update = (id: number, change: (plan: CarPlan) => CarPlan) => { setSent(false); setPlans(prev => ({ ...prev, [id]: change(prev[id]) })); };
  const confirm = async () => {
    setBusy(true);
    try { await onConfirm(plans); setSent(true); } finally { setBusy(false); }
  };
  const guest = role === 'invitado';
  // [Móvil P0] Los planes que no llegan se avisan junto al botón de salir, también el del coche que no se está mirando. Se puede salir igual.
  const short = useMemo(() => cars.flatMap(c => {
    const plan = plans[c.id], over = plan && !plan.delegated ? evaluationOf(c, plan, totalLaps, circuitId)?.overCliff : null;
    return over ? [`${c.code}: ${cliffText(over).replace(/^E/, 'e')}`] : [];
  }), [cars, plans, totalLaps, circuitId]);
  const [car3d, setCar3d] = useState(false);
  // [GP4] Hasta que tu coche está con su livery, la pantalla de carga (no el de carbono, que luego cambiaba); con tope.
  const [waiting, setWaiting] = useState(Boolean(look));
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setWaiting(false), PLAN_CAR_WAIT_MS);
    return () => clearTimeout(timer);
  }, [waiting]);
  const [active, setActive] = useState(cars[0]?.id);
  const car = cars.find(c => c.id === active) ?? cars[0];

  return (
    <div className={s.screen} data-race-plan role="dialog" aria-modal="true" aria-labelledby="plan-titulo">
      <div className={s.scene} aria-hidden="true">
        {LAYERS.map(layer => (
          <picture key={layer} className={`${s.layer} ${s[layer]}`} hidden={layer === 'coche' && (car3d || waiting)}>
            <source media="(max-width: 767px)" type="image/avif" srcSet={`${BG}garaje-movil-${layer}.avif`} />
            <source media="(max-width: 767px)" type="image/webp" srcSet={`${BG}garaje-movil-${layer}.webp`} />
            <source type="image/avif" srcSet={`${BG}garaje-escritorio-${layer}.avif`} />
            <img src={`${BG}garaje-escritorio-${layer}.webp`} alt="" decoding="async" data-plan-layer={layer} />
          </picture>
        ))}
        {look && <div className={`${s.layer} ${s.coche}`}><PlanCar3D look={look} onReady={ready => { setCar3d(ready); setWaiting(false); }} /></div>}
      </div>
      <div className={s.shade} aria-hidden="true" />
      <div className={s.page}>
        {weekend && <WeekendHead weekend={weekend} />}
        <header className={s.head}>
          <p className={s.brand}>Antes de la salida</p>
          <h1 id="plan-titulo" className={s.title}>Plan de carrera</h1>
          <p className={s.dim}>{count(totalLaps, 'vuelta', 'vueltas')}. Lo puedes cambiar en carrera desde el muro.</p>
        </header>
        {car && plans[car.id] && (
          <CarCard accidentLevel={accidentLevel} key={car.id} car={car} cars={cars} plans={plans} plan={plans[car.id]} totalLaps={totalLaps} circuitId={circuitId} field={field}
            weather={weather ?? null} onDriver={setActive} onChange={change => update(car.id, change)} />
        )}
        {car && <p className={s.source} data-plan-source>{sourceText(car)}</p>}
        <footer className={s.actions}>
          {short.length > 0 && <p className={s.shortPlan} role="alert" data-plan-aviso>{`Este plan no llega a la meta. ${short.join(' ')} Cambia una parada o sal así, por tu cuenta.`}</p>}
          <span className={s.spacer} />
          {guest && sent && <p className={s.sent} role="status"><Check size={16} aria-hidden="true" />Plan enviado. Esperando la salida del anfitrión.</p>}
          {preview ? (
            <>
              <button type="button" className={s.ghost} onClick={preview.onClose}><ArrowLeft size={18} aria-hidden="true" />Volver</button>
              <button type="button" className={s.primary} onClick={() => preview.onSave(plans)} data-plan-save><Save size={18} aria-hidden="true" />Guardar el plan</button>
            </>
          ) : (
            <button type="button" className={s.primary} onClick={() => void confirm()} disabled={busy || (guest && sent)} data-plan-go>
              <Flag size={18} aria-hidden="true" />{guest ? (sent ? 'Plan enviado' : 'Enviar plan') : 'Ir a la parrilla'}
            </button>
          )}
        </footer>
      </div>
      {waiting && <div className={s.loading} role="status" data-plan-loading><span className={s.spinner} aria-hidden="true" />Preparando tu coche</div>}
    </div>
  );
}

export default RacePlanScreen;

/** [GP4] De dónde salen las curvas del plan: la tanda larga de los libres o las del circuito. */
function sourceText(car: PlanCar): string {
  const names = (car.measured ?? []).map(compoundName);
  if (!names.length) return 'El plan usa las curvas de degradación de este circuito.';
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
  return `El plan usa la degradación medida en la tanda larga de los libres (${list}).`;
}

/** [GP4] Cabecera del Gran Premio y línea del fin de semana (como en GP1), con la carrera como sesión de ahora. */
function WeekendHead({ weekend }: { weekend: PlanWeekend }) {
  return (
    <>
      <header className={`${w.top} ${s.gpTop}`}>
        <div>
          <span className={w.kicker}>{weekend.kicker}</span>
          <p className={w.topTitle}>{weekend.title}</p>
        </div>
      </header>
      <ol className={`${w.timeline} ${s.gpLine}`} aria-label="Sesiones del fin de semana" style={{ '--n': weekend.sessions.length } as CSSProperties}>
        {weekend.sessions.map((session, i) => {
          const state = session.done ? 'hecha' : session.current ? 'ahora' : 'pendiente';
          return (
            <li key={session.name} data-state={state} aria-current={session.current ? 'step' : undefined}>
              <span className={w.day}>{(session.day ?? SESSION_DAY[session.name] ?? '').slice(0, 3)}</span>
              <span className={w.mark}>{session.done ? <Check size={16} aria-label="hecha" /> : i + 1}</span>
              <b><span className={SESSION_SHORT[session.name] ? w.long : undefined}>{session.name}</span>{SESSION_SHORT[session.name] && <span className={w.short}>{SESSION_SHORT[session.name]}</span>}</b>
              <small>{session.done ? 'Hecha' : session.current ? 'Ahora' : ' '}</small>
            </li>
          );
        })}
      </ol>
    </>
  );
}

/** [GP4] Juegos de cada compuesto a partir del inventario (sin los del fin de semana). */
function tyreGroups(inventory: PlanCar['inventory']): TyreGroup[] | null {
  if (!inventory) return null;
  return (['soft', 'medium', 'hard', 'intermediate', 'wet'] as TireCompound[]).map(compound => {
    const sets = inventory.sets.filter(set => set.compound === compound);
    return { compound, total: sets.length, used: sets.filter(set => set.state !== 'nuevo').map(() => ({ code: 'U', label: 'el fin de semana' })) };
  });
}

function CarCard({ car, cars, plans, plan, totalLaps, circuitId, field, weather, onDriver, onChange, accidentLevel }: {
  accidentLevel?: AccidentLevel;
  car: PlanCar; cars: PlanCar[]; plans: Record<number, CarPlan>; plan: CarPlan; totalLaps: number; circuitId?: string; field: PlanField[];
  weather: { forecast: RainForecast; waterMm: number; trackTempC: number } | null; onDriver: (id: number) => void; onChange: (change: (plan: CarPlan) => CarPlan) => void;
}) {
  // [ES5] Con su posición de salida: el neumático de salida suma lo que gana o pierde en el tráfico de las primeras vueltas.
  // [MD24] Con tu coche y con tráfico: su ritmo, la salida parada, la vuelta fría de cada parada y el desgaste en grupo.
  const cal = car.calibration ?? null;
  // [MD29] Y el desgaste de tu piloto sobre esas curvas.
  // [GP3] En la carrera profesional, con la vida de cada compuesto que dejaron los libres (lo medido, exacto; lo estimado,
  // con su desvío): sin tanda larga, el plan se puede equivocar de vuelta.
  const factors = car.lifeFactors ?? null;
  const tuned = useMemo(() => tunedFor(car, circuitId), [cal, circuitId, factors]); // eslint-disable-line react-hooks/exhaustive-deps
  // Sin calibración (sin tabla del circuito) ni libres, como antes.
  const optimized = useMemo(() => (!circuitId ? null : cal || factors ? optimizeStrategy({ circuitId, totalLaps, inventory: car.inventory, gridPosition: car.grid, ...tuned }) : optimizeStrategy({ circuitId, totalLaps, inventory: car.inventory, gridPosition: car.grid })), [circuitId, totalLaps, car.inventory, car.grid, cal, factors, tuned]);
  const start = useMemo(() => (circuitId && car.grid ? startText(circuitId, car.grid) : null), [circuitId, car.grid]);
  // [ES7] Plan de lluvia con la previsión de la salida (solo si la lluvia cambia algo).
  const rain = useMemo(() => {
    if (!circuitId || !weather) return null;
    const p = rainPlan({ current: plan.compound, depthNowMm: weather.waterMm, forecast: weather.forecast, lap: 1, lapsLeft: totalLaps, lapSec: TYRE_CURVES[circuitId]?.compounds.medium.bestLapSec ?? 90, pitLossSec: pitLossSecFor(circuitId, 22), wetPoints: car.wetPoints ?? 0, trackTempC: weather.trackTempC });
    return rainPlanText(p, plan.compound);
  }, [circuitId, weather, plan.compound, totalLaps, car.wetPoints]);
  // [ES6] Planes B, C y D del plan de este coche.
  const backups = useMemo(() => (circuitId ? backupPlansFor(circuitId, totalLaps, plan.compound, plan.stops, car.inventory) : []), [circuitId, totalLaps, plan.compound, plan.stops, car.inventory]);
  // [ES10] Tiempo del plan al momento, con el cálculo del optimizador.
  // [MD24] La calibración solo cambia con la posición de salida (car.grid, ya en la lista).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const evaluation = useMemo(() => (!circuitId ? null : cal ? evaluatePlan({ circuitId, totalLaps, inventory: car.inventory, gridPosition: car.grid, compound: plan.compound, stops: plan.stops, ...tuned }) : evaluatePlan({ circuitId, totalLaps, inventory: car.inventory, gridPosition: car.grid, compound: plan.compound, stops: plan.stops })), [circuitId, totalLaps, car.inventory, car.grid, plan.compound, plan.stops]);

  // [GP4] El gráfico, con las mismas curvas que el plan (las de tu coche y tus libres, si las hay).
  const curves = (tuned as { curves?: Record<DryCompound, CompoundCurve> }).curves;
  const chartInput = useMemo<PlanInput | null>(() => (circuitId ? { circuitId, totalLaps, inventory: car.inventory, curves, compound: plan.compound, stops: plan.stops } : null), [circuitId, totalLaps, car.inventory, curves, plan.compound, plan.stops]);
  const windows = useMemo(() => (chartInput ? goodWindows(chartInput) : []), [chartInput]);
  const line = useMemo(() => (chartInput ? lapTimeLine(chartInput) : []), [chartInput]);
  const costs = useMemo(() => (chartInput ? chartInput.stops.map((_, i) => stopWindowCost(chartInput, i)) : []), [chartInput]);
  const [open, setOpen] = useState<number | null>(null);
  const options = useMemo(() => (open === null ? [] : compoundOptions(car.inventory, open === 0 ? plan.compound : plan.stops[open - 1]?.compound ?? plan.compound)), [open, car.inventory, plan.compound, plan.stops]);
  const effects = useMemo(() => (open === null || !chartInput ? {} : Object.fromEntries(DRY.map(c => [c, compoundEffect({ ...chartInput, gridPosition: car.grid }, open, c)?.text ?? null]))), [open, chartInput, car.grid]);
  const bounds = [0, ...plan.stops.map(st => st.lap), totalLaps];

  // [GP4] Con N paradas, la mejor estrategia del optimizador con exactamente N y tus juegos (sin ella, repartidas y con aviso).
  const setStops = (n: number) => onChange(p => (circuitId
    ? planWithStops(p, n as StopCount, { circuitId, totalLaps, inventory: car.inventory, gridPosition: car.grid, ...tuned })
    : { ...withStopCount(p, n as StopCount, totalLaps), delegated: false }));
  const list = useMemo(() => (optimized ? strategyList(optimized) : []), [optimized]);
  const rank = evaluation && Number.isFinite(evaluation.totalSec) ? planRank(evaluation.totalSec, list) : null;
  // [GP4] Dónde sales en la 1.ª parada: tu compañero con su plan y los rivales con la mejor estrategia desde su puesto.
  const exit = useMemo(() => {
    // [Móvil P0] Sin plan que llegue no hay puesto que predecir.
    if (!circuitId || plan.stops.length === 0 || evaluation?.overCliff) return null;
    const of = (c: PlanCar): PlanField => field.find(f => f.code === c.code) ?? { code: c.code, grid: c.grid ?? field.length + 1, paceOffsetSec: c.calibration?.paceOffsetSec, startLossSec: c.calibration?.startLossSec };
    const mates = cars.filter(c => c.id !== car.id && plans[c.id]).map(c => ({ ...of(c), compound: plans[c.id].compound, stops: plans[c.id].stops }));
    const rivals = field.filter(f => !cars.some(c => c.code === f.code)).map(f => ({ ...f, ...rivalPlanOf(circuitId, totalLaps, f.grid) }));
    return pitExitEstimate({ circuitId, totalLaps, own: { ...of(car), compound: plan.compound, stops: plan.stops }, rivals: [...rivals, ...mates] });
  }, [circuitId, totalLaps, field, cars, car, plans, plan.compound, plan.stops, evaluation]);

  const [tab, setTab] = useState<PlanTab>('estrategias');
  const rivalsField = field.filter(f => !cars.some(c => c.code === f.code));
  const off = plan.delegated;
  return (
    <div className={s.plan}>
      <article className={s.main} aria-label={`Plan de ${car.code}`} data-plan-car={car.id} style={{ '--car': car.color } as CSSProperties}>
        <div className={s.topRow}>
          {cars.length > 1 && (
            <div className={s.drivers} role="tablist" aria-label="Pilotos">
              {cars.map(c => (
                <button key={c.id} type="button" role="tab" aria-selected={c.id === car.id} className={s.driver} onClick={() => onDriver(c.id)} data-plan-driver={c.id}>
                  {c.grid ? `${c.code} · P${c.grid}` : c.code}
                </button>
              ))}
            </div>
          )}
          <h2 className={s.who}>{`Plan de ${car.name ?? car.code}`}</h2>
          {car.grid ? <span className={s.pos}>{`sale ${car.grid}.ª · ${car.grid % 2 ? 'lado limpio' : 'lado sucio'}`}</span> : null}
          <span className={s.spacer} />
          <button type="button" role="switch" aria-checked={off} className={s.switch} onClick={() => onChange(p => ({ ...p, delegated: !p.delegated }))}>
            <i aria-hidden="true" />Lo decide el estratega
          </button>
        </div>
        {off ? (
          <p className={s.dim}>El estratega elige el neumático, las paradas y el ritmo de este coche durante la carrera.</p>
        ) : (
          <>
            <div className={s.controls}>
              <StopsSlider value={plan.stops.length} code={car.code} onChange={setStops} disabled={totalLaps < 2} />
              <PaceSelector value={plan.pace} circuitId={circuitId} code={car.code} onChange={pace => onChange(p => ({ ...p, pace }))} />
            </div>
            <div className={s.chartBox}>
              <p className={s.h2}><TrendingUp size={16} aria-hidden="true" />La carrera vuelta a vuelta</p>
              <p className={s.dim}>Arrastra una parada para alargar o acortar el tramo, aunque salgas de la ventana verde; toca un tramo para cambiar el compuesto.</p>
              <LapChart plan={plan} totalLaps={totalLaps} windows={windows} line={line} costs={costs} code={car.code} open={open}
                onPick={i => setOpen(o => (o === i ? null : i))} onMove={(i, lap) => onChange(p => moveStop(p, i, lap, totalLaps))}>
                {open !== null && bounds[open + 1] !== undefined && (
                  <CompoundPop stint={open} from={bounds[open] + 1} to={bounds[open + 1]} options={options} effects={effects}
                    left={`min(calc(${(100 * bounds[open] / totalLaps).toFixed(2)}% + 8px), calc(100% - 300px))`}
                    onPick={c => { onChange(p => withStintCompound(p, open, c)); setOpen(null); }} onClose={() => setOpen(null)} />
                )}
              </LapChart>
            </div>
            {evaluation && <PlanTime evaluation={evaluation} />}
            <PlanSummary evaluation={evaluation} rank={rank} exit={exit} />
          </>
        )}
      </article>
      <aside className={s.side}>
        <div className={s.box}>
          {/* [ES10] Pestañas: las mejores estrategias, los planes de reserva y el rival ([GP4] el plan va a la vista). */}
          <div className={s.tabs} role="tablist" aria-label={`Secciones del plan de ${car.code}`}>
            {TABS.filter(t => t.id !== 'rival' || (circuitId && rivalsField.length > 0)).map(t => (
              <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={s.tab} onClick={() => setTab(t.id)} data-plan-tab={t.id}>{t.label}</button>
            ))}
          </div>
          <div role="tabpanel" className={s.tabPanel} data-plan-panel={tab}>
            {tab === 'estrategias' && (
              <>
                {optimized && optimized.strategies.length > 0 && <Strategies result={optimized} plan={plan} code={car.code} onUse={st => onChange(p => applyStrategy(p, st))} />}
                {accidentLevel && accidentLevel !== 'realistas' && <p className={s.dim} data-plan-accidents>Accidentes en «{accidentLevel === 'mas' ? 'Más' : 'Muchos'}»: habrá más Safety Car del que cuentan estas estrategias.</p>}
                {start && <p className={s.dim} data-plan-start>{start}</p>}
                {cal && <p className={s.dim} data-plan-calibration>{calibrationText(cal)}</p>}
                {cal && <p className={s.dim} data-plan-wear>{tyreWearText(cal)}</p>}
              </>
            )}
            {tab === 'reserva' && (
              <>
                {rain && <p className={s.dim} data-plan-rain>{rain}</p>}
                {backups.length > 0 && (
                  <div className={s.strategies} data-plan-backups>
                    <span className={s.label}>Planes de reserva</span>
                    <ul className={s.strategyList} aria-label={`Planes de reserva de ${car.code}`}>
                      {backups.map(b => (
                        <li key={b.id} className={`${s.strategy} ${s.ucRow}`} data-plan-backup={b.id}>
                          <span className={s.strategyText}><b>{b.title}</b><br />{b.trigger}{b.example && <><br /><em className={s.backupNote}>{b.example}</em></>}</span>
                        </li>
                      ))}
                    </ul>
                    <p className={s.dim}>En carrera, el muro te propone el plan cuando se cumpla lo que lo dispara.</p>
                  </div>
                )}
                {!rain && backups.length === 0 && <p className={s.dim}>Sin planes de reserva para este plan.</p>}
              </>
            )}
            {tab === 'rival' && circuitId && rivalsField.length > 0 && <Undercut circuitId={circuitId} car={car} plan={plan} totalLaps={totalLaps} field={rivalsField} onChange={onChange} />}
          </div>
        </div>
        {(() => {
          const tyres = car.tyres ?? tyreGroups(car.inventory);
          return tyres ? <TyreSetsPanel drivers={[{ id: String(car.id), code: car.code, tyres }]} /> : null;
        })()}
      </aside>
    </div>
  );
}

/** [ES10] Pestañas de cada coche ([GP4] al lado del plan, que va a la vista). */
type PlanTab = 'estrategias' | 'reserva' | 'rival';
export const TABS: { id: PlanTab; label: string }[] = [{ id: 'estrategias', label: 'Estrategias' }, { id: 'reserva', label: 'Reserva' }, { id: 'rival', label: 'Rival' }];

/** [GP4] Paradas de 0 a 5 con un deslizador y sus marcas. Apagado si en la carrera no cabe ninguna (una sola vuelta). */
export function StopsSlider({ value, code, onChange, disabled }: { value: number; code: string; onChange: (stops: number) => void; disabled?: boolean }) {
  return (
    <div className={s.stops}>
      <div className={s.stopsHead}>
        <span className={s.label}>Paradas</span>
        <b className={s.stopsValue}>{value}</b>
        <span className={s.dim}>{disabled ? 'con una vuelta no cabe ninguna' : 'los neumáticos se reparten solos'}</span>
      </div>
      <input type="range" className={s.range} min={0} max={MAX_PLAN_STOPS} step={1} value={value} disabled={disabled} aria-label={`Paradas de ${code}`}
        aria-valuetext={count(value, 'parada', 'paradas')} onChange={e => onChange(Number(e.target.value))} data-plan-stops
        style={{ '--fill': `${(100 * value / MAX_PLAN_STOPS).toFixed(1)}%` } as CSSProperties} />
      <div className={s.stopMarks} aria-hidden="true">
        {Array.from({ length: MAX_PLAN_STOPS + 1 }, (_, n) => <span key={n} data-stop-mark={n} data-on={n === value || undefined} onClick={disabled ? undefined : () => onChange(n)}>{n}</span>)}
      </div>
    </div>
  );
}

/** [GP4] Ritmo de salida: cuidar, normal o atacar, y lo que gana o pierde cada uno (medido en el motor). */
export function PaceSelector({ value, circuitId, code, onChange }: { value: PlanPace; circuitId?: string; code: string; onChange: (pace: PlanPace) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const index = Math.max(0, PACES.findIndex(p => p.value === value));
  const key = (e: KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const n = (i + d + PACES.length) % PACES.length;
    onChange(PACES[n].value);
    refs.current[n]?.focus();
  };
  return (
    <div className={s.paceBox}>
      <span className={s.label}>Ritmo de salida</span>
      <div className={s.pace} role="radiogroup" aria-label={`Ritmo de salida de ${code}`} data-v={value} style={{ '--i': index } as CSSProperties}>
        <span className={s.pill} aria-hidden="true" />
        {PACES.map((p, i) => (
          <button key={p.value} ref={el => { refs.current[i] = el; }} type="button" role="radio" aria-checked={value === p.value} tabIndex={value === p.value ? 0 : -1}
            className={s.paceOption} data-pace-option={p.value} onClick={() => onChange(p.value)} onKeyDown={e => key(e, i)}>
            <p.Icon size={16} aria-hidden="true" />{p.label}
          </button>
        ))}
      </div>
      <p className={s.paceEffect} data-pace-effect aria-live="polite">{paceEffectText(circuitId, value)}</p>
    </div>
  );
}

/**
 * [GP4] «La carrera vuelta a vuelta»: los tramos (al tocarlos, el compuesto), la ventana buena de cada parada, el tiempo
 * de cada vuelta y las paradas, que se arrastran o se mueven con las flechas como un deslizador.
 */
export function LapChart({ plan, totalLaps, windows, line, costs, code, open, onPick, onMove, children }: {
  plan: Pick<CarPlan, 'compound' | 'stops'>; totalLaps: number; windows: GoodWindow[]; line: number[]; costs: number[]; code: string;
  open: number | null; onPick: (stint: number) => void; onMove: (index: number, lap: number) => void; children?: ReactNode;
}) {
  const plot = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const pct = (x: number) => `${(100 * x / totalLaps).toFixed(3)}%`;
  const finite = line.filter(Number.isFinite);
  const min = finite.length ? Math.min(...finite) : 0, max = finite.length ? Math.max(...finite) : 1, span = Math.max(0.5, max - min);
  // Más arriba, más lenta.
  const points = line.map((v, k) => `${(100 * (k + 0.5) / totalLaps).toFixed(2)},${(92 - 84 * (Math.min(v, max) - min) / span).toFixed(2)}`).join(' ');
  const lapAt = (clientX: number) => {
    const r = plot.current?.getBoundingClientRect();
    return r && r.width > 0 ? lapAtFraction((clientX - r.left) / r.width, totalLaps) : null;
  };
  const ticks = [...new Set([1, ...[1, 2, 3, 4, 5].map(k => Math.round(totalLaps * k / 6)).filter(lap => lap > 0), totalLaps])];
  const laps = [0, ...plan.stops.map(st => st.lap), totalLaps];
  return (
    <div className={s.chart} data-plan-chart>
      <StintBar plan={plan} totalLaps={totalLaps} windows={[]} code={code} open={open} onPick={onPick} />
      <div className={s.plot} ref={plot}>
        {windows.map((win, i) => (
          <span key={`w${i}`} className={s.zone} style={{ left: pct(win.from - 0.5), width: pct(win.to - win.from + 1) }} data-window-zone={i} data-plan-window={i}>
            <span>{`ventana ${win.from}–${win.to}`}</span>
          </span>
        ))}
        <span className={s.slower} aria-hidden="true">Más arriba, vuelta más lenta</span>
        <svg className={s.line} viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label={`Tiempo por vuelta de ${code}: sube con el desgaste y baja en cada parada`}>
          <polyline data-plan-line points={points} fill="none" vectorEffect="non-scaling-stroke" />
        </svg>
        {plan.stops.map((st, i) => {
          const b = stopBounds(plan, i, totalLaps), cost = costs[i] ?? 0, out = cost > 0;
          const costText = Number.isFinite(cost) ? `+${fmtSec(cost)} s` : 'no llega';
          return (
            <div key={i} className={s.stopMark} style={{ left: pct(st.lap) }} data-out={out || undefined} data-dragging={drag === i || undefined}>
              <button type="button" role="slider" className={s.knob} aria-label={`Parada ${i + 1} de ${code}`} aria-valuemin={b.min} aria-valuemax={b.max} aria-valuenow={st.lap}
                aria-valuetext={`Vuelta ${st.lap}${out ? ', fuera de la ventana' : ''}`}
                onKeyDown={e => { const next = stopKey({ ...plan, pace: 'balanced', delegated: false }, i, e.key, totalLaps); if (next) { e.preventDefault(); onMove(i, next.stops[i].lap); } }}
                onPointerDown={e => { e.currentTarget.setPointerCapture?.(e.pointerId); setDrag(i); }}
                onPointerMove={e => { if (drag !== i) return; const lap = lapAt(e.clientX); if (lap !== null && lap !== st.lap) onMove(i, lap); }}
                onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)}>
                {`V${st.lap}`}
              </button>
              {out && (
                <span className={s.outCost}>
                  <span className={s.long}>{`Fuera de la ventana · ${costText}`}</span><span className={s.short}>{`Fuera · ${costText}`}</span>
                </span>
              )}
              {drag === i && !out && <span className={s.dragLaps}>{`Tramo de ${count(st.lap - laps[i], 'vuelta', 'vueltas')}`}</span>}
            </div>
          );
        })}
      </div>
      <div className={s.axis} aria-hidden="true">{ticks.map(t => <span key={t}>{`V${t}`}</span>)}</div>
      {children}
    </div>
  );
}

/** [GP4] Al tocar un tramo: los cinco compuestos con sus juegos y lo que cambia con cada uno. Escape o tocar fuera, se cierra. */
export function CompoundPop({ stint, from, to, options, effects, onPick, onClose, left }: {
  stint: number; from: number; to: number; options: CompoundOption[]; effects: Partial<Record<TireCompound, string | null>>;
  onPick: (compound: TireCompound) => void; onClose: () => void; left?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    const away = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (ref.current && target && !ref.current.contains(target) && !target.closest?.('[data-stint]')) close.current();
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, []);
  const sets = (o: CompoundOption) => (o.fresh === null ? '' : o.used ? `${count(o.fresh, 'nuevo', 'nuevos')} · ${count(o.used, 'usado', 'usados')}` : count(o.fresh, 'nuevo', 'nuevos'));
  const shown = options.filter(o => o.available && !o.current && effects[o.compound]);
  return (
    <div ref={ref} className={s.pop} style={left ? { left } : undefined} role="dialog" aria-label={`Compuesto del tramo ${stint + 1}`}
      onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
      <p className={s.popHead}>{`Tramo ${stint + 1} · vueltas ${from} a ${to}`}</p>
      {options.map(o => {
        const st = compoundStyle(o.compound);
        return (
          <button key={o.compound} type="button" className={s.popOption} data-compound-option={o.compound} disabled={!o.available} aria-pressed={o.current}
            style={{ '--tyre': st.color } as CSSProperties} onClick={() => onPick(o.compound)}>
            <span className={s.tyreDot} aria-hidden="true">{st.letter}</span>
            <b>{TYRE_NAME[o.compound]}</b>
            <small>{o.current ? (sets(o) ? `${sets(o)} · el que lleva` : 'el que lleva') : sets(o)}</small>
          </button>
        );
      })}
      {shown.map(o => <p key={o.compound} className={s.popEffect} data-compound-effect={o.compound}>{effects[o.compound]}</p>)}
    </div>
  );
}

/** [ES10] Barra de tandas: un tramo por tanda, de ancho proporcional a sus vueltas y del color de su compuesto, con la ventana de cada parada. */
// [GP4] Cada tramo dice su compuesto y sus vueltas; en el gráfico se toca para cambiar el compuesto.
export function StintBar({ plan, totalLaps, windows, code, open = null, onPick }: {
  plan: Pick<CarPlan, 'compound' | 'stops'>; totalLaps: number; windows: StopWindow[]; code: string; open?: number | null; onPick?: (stint: number) => void;
}) {
  const laps = [0, ...plan.stops.map(st => st.lap), totalLaps];
  const tyres = [plan.compound, ...plan.stops.map(st => st.compound)];
  const pct = (lap: number) => `${(100 * lap / totalLaps).toFixed(3)}%`;
  return (
    <div className={s.stintBar} role={onPick ? 'group' : 'img'} aria-label={`Tandas de ${code}: ${tyres.map((t, i) => `${compoundStyle(t).name} ${count(laps[i + 1] - laps[i], 'vuelta', 'vueltas')}`).join(', ')}`} data-stint-bar>
      {tyres.map((t, i) => {
        const st = compoundStyle(t), n = laps[i + 1] - laps[i];
        const inner = <><span className={s.tyreDot} aria-hidden="true">{st.letter}</span><span className={s.stintText}>{`${TYRE_NAME[t]} · ${laps[i] + 1}–${laps[i + 1]}`}</span></>;
        return onPick ? (
          <button key={i} type="button" className={s.stint} style={{ width: pct(n), ['--tyre' as string]: st.color }} data-stint={t} data-laps={n} aria-expanded={open === i}
            aria-label={`Tramo ${i + 1}: ${TYRE_NAME[t]}, vueltas ${laps[i] + 1} a ${laps[i + 1]}. Cambiar el compuesto`} onClick={() => onPick(i)}>{inner}</button>
        ) : (
          <span key={i} className={s.stint} style={{ width: pct(n), ['--tyre' as string]: st.color }} data-stint={t} data-laps={n}>{inner}</span>
        );
      })}
      {windows.map((win, i) => (win.to > win.from ? <i key={`w${i}`} className={s.stintWindow} style={{ left: pct(win.from - 1), width: pct(win.to - win.from + 1) }} data-stint-window={i} aria-hidden="true" /> : null))}
    </div>
  );
}

/** [ES10] Aviso si una tanda pasa de la vida de su neumático o faltan juegos ([GP4] el tiempo va en el resumen). */
function PlanTime({ evaluation }: { evaluation: PlanEvaluation }) {
  if (evaluation.overCliff) {
    return <p className={s.planWarn} role="status" data-plan-time="over">{cliffText(evaluation.overCliff)}</p>;
  }
  if (evaluation.missingSets) return <p className={s.planWarn} role="status" data-plan-time="sets">No hay juegos para todas las tandas de este plan.</p>;
  return null;
}

/** [GP4] Tiempo estimado, frente a la mejor del optimizador y el puesto al salir de la 1.ª parada. */
function PlanSummary({ evaluation, rank, exit }: { evaluation: PlanEvaluation | null; rank: { rank: number; of: number } | null; exit: PitExit | null }) {
  const ok = evaluation !== null && Number.isFinite(evaluation.totalSec);
  const delta = evaluation?.deltaSec ?? 0;
  return (
    <div className={s.summary} role="status" data-plan-summary>
      <div><small>Tiempo estimado</small><b>{ok ? raceClock(evaluation.totalSec) : evaluation ? 'No llega' : '—'}</b></div>
      <div><small>Frente a la mejor</small><b>{ok && rank ? `${delta < 0 ? '−' : '+'}${fmtSec(Math.abs(delta))} s · ${rank.rank}.ª de ${rank.of}` : '—'}</b></div>
      <div><small>Al salir de la 1.ª parada</small><b data-traffic={exit ? String(exit.traffic) : undefined}>{exit ? pitExitText(exit) : evaluation?.overCliff ? '—' : 'Sin paradas'}</b></div>
    </div>
  );
}

/** [GP4] Puesto del plan entre las estrategias de la lista (si no es ninguna de ellas, cuenta como una más). */
export function planRank(totalSec: number, list: Pick<Strategy, 'totalSec'>[]): { rank: number; of: number } {
  const same = list.some(st => Math.abs(st.totalSec - totalSec) < 1e-6);
  return { rank: 1 + list.filter(st => st.totalSec < totalSec - 1e-6).length, of: list.length + (same ? 0 : 1) };
}

/** [ES3] Las que se enseñan: las cinco mejores y, [ES4] si no está entre ellas, la óptima contando con el Safety Car. */
function strategyList(result: ReturnType<typeof optimizeStrategy>): Strategy[] {
  const top = result.strategies.slice(0, PLAN_STRATEGIES);
  return result.expectedBest && !top.includes(result.expectedBest) ? [...top, result.expectedBest] : top;
}

/** ¿El plan es esta estrategia? (mismo neumático de salida y mismas paradas). */
const isPlan = (plan: CarPlan, st: Strategy) => plan.compound === st.stints[0].compound && plan.stops.length === st.stopLaps.length
  && st.stopLaps.every((lap, i) => plan.stops[i].lap === lap && plan.stops[i].compound === st.stints[i + 1].compound);

/** [ES3] Las mejores estrategias del optimizador para este coche, con la óptima destacada y el punto de cruce. */
function Strategies({ result, plan, code, onUse }: { result: ReturnType<typeof optimizeStrategy>; plan: CarPlan; code: string; onUse: (st: Strategy) => void }) {
  const cross = crossoverText(result), risk = riskText(result);
  const list = strategyList(result);
  return (
    <div className={s.strategies} data-plan-strategies>
      <p className={s.h2}><ListOrdered size={16} aria-hidden="true" />Estrategias del optimizador</p>
      <ol className={s.strategyList} aria-label={`Mejores estrategias de ${code}`}>
        {list.map((st, i) => {
          const chosen = isPlan(plan, st);
          const robust = st === result.expectedBest && !st.optimal;
          return (
            <li key={i} className={`${s.strategy} ${st.optimal || robust ? s.optimal : ''} ${chosen ? s.current : ''}`} data-plan-strategy={i} data-optimal={st.optimal || undefined} data-tied={st.tied || undefined} data-expected-best={st === result.expectedBest || undefined}>
              <span className={s.tyres} aria-hidden="true">
                {st.stints.map((t, k) => <i key={k} style={{ ['--tyre' as string]: compoundStyle(t.compound).color, flexGrow: t.laps }}>{compoundStyle(t.compound).letter}</i>)}
              </span>
              <span className={s.strategyText}>
                <b>{st.optimal ? 'Óptima · ' : robust ? 'Óptima con Safety Car · ' : st.tied ? 'Empatada · ' : ''}{st.stops} {st.stops === 1 ? 'parada' : 'paradas'}</b>
                {' '}{st.stints.map(t => `${compoundName(t.compound)} ${t.laps}`).join(' → ')}
                <em>{st.optimal ? `≈ ${formatDuration(st.totalSec)}` : `+${st.deltaSec.toFixed(1).replace('.', ',')} s`}</em>
              </span>
              <button type="button" className={s.use} onClick={() => onUse(st)} aria-pressed={chosen} data-plan-use={i}>{chosen ? 'En el plan' : 'Usar esta'}</button>
            </li>
          );
        })}
      </ol>
      {cross && <p className={s.dim} data-plan-crossover>{cross.charAt(0).toUpperCase() + cross.slice(1)}.</p>}
      {risk && <p className={s.dim} data-plan-risk>{risk}</p>}
    </div>
  );
}

const isDry = (c: TireCompound): c is DryCompound => c === 'soft' || c === 'medium' || c === 'hard';

/**
 * [ES9] Undercut y overcut contra un rival (por defecto, el de delante en parrilla, que se supone con la estrategia
 * óptima): lo que se gana parando de 1 a 5 vueltas antes o después que él, y un botón para dejar el plan así.
 */
function Undercut({ circuitId, car, plan, totalLaps, field, onChange }: { circuitId: string; car: PlanCar; plan: CarPlan; totalLaps: number; field: { code: string; grid: number }[]; onChange: (change: (plan: CarPlan) => CarPlan) => void }) {
  const [rivalCode, setRivalCode] = useState<string | null>(() => (car.grid ? rivalOf(field, car.grid)?.code ?? null : null) ?? field[0]?.code ?? null);
  const rival = field.find(f => f.code === rivalCode) ?? null;
  const rivalBest = useMemo(() => (rival ? optimizeStrategy({ circuitId, totalLaps, gridPosition: rival.grid }).best : null), [circuitId, totalLaps, rival]);
  const next = plan.stops[0]?.compound ?? (plan.compound === 'hard' ? 'medium' : 'hard');
  if (!rival || !rivalBest || rivalBest.stops < 1 || !isDry(plan.compound) || !isDry(next)) return null;
  const rivalPlan = { compound: rivalBest.stints[0].compound, stopLap: rivalBest.stopLaps[0], next: rivalBest.stints[1].compound };
  const options = undercutTable(circuitId, { compound: plan.compound, next }, rivalPlan, totalLaps);
  const best = bestUndercut(options);
  return (
    <div className={s.strategies} data-plan-undercut>
      <div className={s.row}>
        <span className={s.label}>Undercut contra</span>
        <select className={s.use} value={rival.code} onChange={e => setRivalCode(e.target.value)} aria-label={`Rival de referencia de ${car.code}`}>
          {[...field].sort((a, b) => a.grid - b.grid).map(f => <option key={f.code} value={f.code}>P{f.grid} {f.code}</option>)}
        </select>
      </div>
      <p className={s.dim}>{rival.code} para en la vuelta {rivalPlan.stopLap} ({compoundName(rivalPlan.compound)} → {compoundName(rivalPlan.next)}). Parando tú, hasta que sale de boxes:</p>
      <ol className={s.strategyList} aria-label={`Undercut y overcut de ${car.code} contra ${rival.code}`}>
        {options.map(o => (
          <li key={o.offset} className={`${s.strategy} ${s.ucRow} ${o === best ? s.optimal : ''}`} data-best={o === best || undefined}>
            <span className={s.strategyText}><b>{offsetText(o.offset)}</b> (vuelta {o.lap}) <em>{gainText(o.gainSec)}</em></span>
            <button type="button" className={s.use} disabled={o.gainSec === null} aria-label={`Parar ${offsetText(o.offset)} que ${rival.code}`} onClick={() => onChange(p => stopRelativeTo(p, rivalPlan.stopLap, o.offset, totalLaps))}>
              Parar ahí
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
