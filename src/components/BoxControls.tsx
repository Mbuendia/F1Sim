import { useCallback, useEffect, useRef, useState } from 'react';
import { animate } from 'animejs';
import { ArrowUpDown, Check, CloudRain, Dices, Fuel, Gauge, Hourglass, Lock, Radio, Swords, Wrench, Zap } from '../icons';
import { RadioPanel, useDriverCalls, useRadioHotkey, useRadioModeCheck } from './RadioPanel';
import { lapsLeftText } from '../radio/scheduled';
import type { SlowView } from '../engine/RaceView';
import type { CarState, TireCompound } from '../types/f1';
import type { EngineOrder } from '../engine/EngineHost';
import type { TeamView } from '../engine/RaceView';
import type { Ack } from '../engine/RaceSession';
import type { WallProposal, WallReading } from '../simulation/Wall';
import type { PaceStatus } from './PaceControls';
import styles from './BoxControls.module.css';
import { OwnTag } from './OwnTag';
import { PaceControls, paceNote } from './PaceControls';
import { CompoundBadge } from './CompoundBadge';
import { COMPOUND_STYLES, TIRE_COMPOUNDS } from '../utils/compounds';
import { WallProposals } from './WallProposals';
import { PitStopSummary, lastStop } from './PitStopSummary';
import { PitWindowLine } from './WallPanel';
import { Segmented } from './ui/Segmented';
import { Meter, meterTone } from './ui/Meter';
import { Chip } from './ui/Tile';
import { speedReadout } from '../utils/useTweenedNumber';
import { REV_LEDS, ledColor, revLights } from '../utils/revLights';

const CROSSOVER_LABEL = { slick: 'neumático de seco', intermediate: 'INTERMEDIO', wet: 'LLUVIA' } as const;
const ORDER_STATUS = { consumed: 'EJECUTADA', committed: 'CONFIRMADA', cancelled: 'CANCELADA', rejected: 'RECHAZADA', accepted: 'ACEPTADA' } as const;
const decimal = (value: number) => value.toFixed(1).replace('.', ',');
/** [OF4] Compuesto de una parada programada, como se dice en la radio. */
const PLANNED_NAME = { soft: 'blandos', medium: 'medios', hard: 'duros', intermediate: 'intermedios', wet: 'de lluvia' } as const;

const reduceMotion = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const rpmText = (rpm: number) => Math.max(0, Math.round(rpm)).toLocaleString('es-ES');

/** [PW1] Compuesto escrito en el botón BOX. */
const BOX_NAME = { soft: 'BLANDO', medium: 'MEDIO', hard: 'DURO', intermediate: 'INTERMEDIO', wet: 'LLUVIA' } as const;

/** [PW1, 10/12/2026] La orden del botón BOX: con el chip de morro encendido pide también el morro (nose: true). */
export function boxOrder(carId: number, compound: TireCompound, nose: boolean): EngineOrder {
  return { kind: 'box', carId, compound, ...(nose ? { nose: true } : {}) };
}

/** [PW1, 10/12/2026] «Morro» es un chip con el dibujo del morro (antes, una casilla). Pulsado, la parada cambia también el
 *  morro; se marca como pulsado (aria-pressed) para los lectores de pantalla. */
export function NoseChip({ checked, disabled, onToggle }: { checked: boolean; disabled?: boolean; onToggle: () => void }) {
  return (
    <button type="button" data-nose-chip className={styles.noseChip} aria-pressed={checked} disabled={disabled}
      title="Cambiar también el morro en la parada" onClick={onToggle}>
      <svg className={styles.noseIcon} viewBox="0 0 40 20" aria-hidden="true" focusable="false">
        <path d="M2 12 C9 10 17 8.5 26 8.6 L33 11 L33 13.6 L2 13.6 Z" />
        <path d="M27 13.6 H39 V18 H27 Z" opacity=".75" />
      </svg>
      <span className={styles.noseText}>Morro</span>
    </button>
  );
}

/**
 * [UX7] Velocímetro del muro: el número se anima (Q23), nunca enseña negativos ni NaN. [UX17] Uno por cada coche del
 * jugador, en una caja de medidas fijas (no se mueve con los números), con las 15 luces de revoluciones de un volante de
 * F1. Las animaciones (número, revoluciones, luces y un destello al cambiar de marcha) las hace anime.js escribiendo en
 * el DOM por referencias: React solo pinta la caja al principio y cuando cambia lo que se lee (la etiqueta).
 * `selected`/`onSelect`: en tableta y móvil, tocarlo enseña la tarjeta de ese piloto.
 */
export function WallSpeedometer({ car, selected, onSelect }: { car: CarState; selected?: boolean; onSelect?: () => void }) {
  const speed = speedReadout(car.telemetry.speedKmh);
  const gear = car.telemetry.gear ?? 0;
  const rpm = car.telemetry.rpm ?? 0;
  // Lo que se pinta al principio (también en el servidor); después lo cambia anime.js.
  const first = useRef({ speed, rpm, lights: revLights(rpm) }).current;
  const root = useRef<HTMLElement | null>(null), speedEl = useRef<HTMLSpanElement>(null), rpmEl = useRef<HTMLSpanElement>(null), gearEl = useRef<HTMLSpanElement>(null);
  const shown = useRef({ speed, rpm }), lastGear = useRef(gear), anim = useRef<{ pause(): unknown } | null>(null);
  useEffect(() => {
    const paint = (s: number, r: number) => {
      if (speedEl.current) speedEl.current.textContent = String(speedReadout(s));
      if (rpmEl.current) rpmEl.current.textContent = rpmText(r);
      const { lit, flash } = revLights(r);
      root.current?.querySelectorAll<HTMLElement>('[data-led]').forEach((led, i) => { led.dataset.on = i < lit ? 'true' : 'false'; });
      if (root.current) { if (flash) root.current.dataset.flash = 'true'; else delete root.current.dataset.flash; }
    };
    anim.current?.pause();
    if (reduceMotion()) { shown.current = { speed, rpm }; paint(speed, rpm); return; }
    const from = { ...shown.current };
    const tween = { s: Number.isFinite(from.speed) ? from.speed : speed, r: Number.isFinite(from.rpm) ? from.rpm : rpm };
    anim.current = animate(tween, {
      s: speed, r: rpm, duration: 150, ease: 'outQuad',
      onUpdate: () => { shown.current = { speed: tween.s, rpm: tween.r }; paint(tween.s, tween.r); },
    });
  }, [speed, rpm]);
  useEffect(() => {
    if (gear === lastGear.current) return;
    lastGear.current = gear;
    if (gearEl.current) gearEl.current.textContent = gear ? String(gear) : 'N';
    if (gearEl.current && !reduceMotion()) animate(gearEl.current, { scale: [1.35, 1], duration: 260, ease: 'outBack' });
  }, [gear]);
  useEffect(() => () => { anim.current?.pause(); }, []);
  const label = `${car.driver.code}: ${speed} km/h, marcha ${gear || 'N'}`;
  return (
    <button type="button" ref={el => { root.current = el; }} className={styles.speedometer} aria-label={label} aria-pressed={selected}
      onClick={onSelect} data-flash={first.lights.flash || undefined} style={{ ['--equipo' as string]: car.team.color }}>
      <span className={styles.speedLeds} aria-hidden="true">
        {Array.from({ length: REV_LEDS }, (_, i) => <span key={i} data-led={ledColor(i)} data-on={i < first.lights.lit ? 'true' : 'false'} />)}
      </span>
      <span className={styles.speedCode} aria-hidden="true">{car.driver.code}</span>
      <span className={styles.speedDigits} aria-hidden="true" ref={speedEl} data-odometer="speed">{first.speed}</span>
      <small className={styles.speedUnit} aria-hidden="true">km/h</small>
      <span className={styles.speedGear} aria-hidden="true" title="Marcha" ref={gearEl} data-gear>{gear || 'N'}</span>
      <span className={styles.speedRpm} aria-hidden="true" ref={rpmEl} data-odometer="rpm">{rpmText(first.rpm)}</span>
      <small className={styles.rpmUnit} aria-hidden="true">rpm</small>
    </button>
  );
}

// [Q11] Panel dual de pilotos del equipo — controles independientes de boxes para ambos coches.
// [V3] Sin desplegables: el ritmo y el compuesto son controles segmentados, el estado del coche son medidores y los
// avisos, fichas en una sola línea. Cada tarjeta mide siempre lo mismo, así que el muro no le cambia el alto al circuito.
export function BoxControls({ car, teamCars, team, race, send, slow, focusId, onSelectCar }: {
  car: CarState;
  /** [UX7] Coche que el jugador ha seleccionado: si es suyo, el muro (y su velocímetro) pasa a ese piloto. */
  focusId?: number | null;
  teamCars?: CarState[];
  /** [N3] Vista privada del equipo (muro, propuestas, órdenes, ritmo y cruce de compuestos) que manda el motor. */
  team: TeamView | null | undefined;
  /** [N3] Estado de la carrera que decide si se pueden dar órdenes. */
  race: { lightState: string; isFinished: boolean; raceFlagState: string };
  /** [N3] Manda una orden al motor; se resuelve con su acuse. */
  send: (order: EngineOrder) => Promise<Ack>;
  /** [IA2] Última vista lenta de la carrera: hora, vuelta, tiempo y avisos para las llamadas de los pilotos. */
  slow?: SlowView | null;
  /** [MJ6, 19/11/2026] Tocar el nombre del piloto lo selecciona (se remarca en la pista). */
  onSelectCar?: (carId: number) => void;
}) {
  const own = (carId: number) => team?.cars.find(c => c.id === carId);
  // State is keyed per car id so toggling between pilots doesn't lose compound selection
  // [R44] Cruce de compuestos según el agua actual.
  const crossover = (carId: number) => (own(carId)?.crossover as { recommended: 'slick' | 'intermediate' | 'wet'; depthMm: number; advise: boolean } | undefined) ?? { recommended: 'slick' as const, depthMm: 0, advise: false };
  const [compounds, setCompounds] = useState<Record<number, TireCompound>>({});
  const [feedbacks, setFeedbacks] = useState<Record<number, string>>({});
  // [TL4] «Cambiar morro» en la próxima parada (solo se ve en el 3D: no cambia el tiempo).
  const [noses, setNoses] = useState<Record<number, boolean>>({});
  // [V2] En pantallas estrechas se enseña un piloto cada vez; el conmutador elige cuál.
  const [shownId, setShownId] = useState<number | null>(null);

  // Determine which cars to show: both team pilots if available, otherwise just the single car
  const pilots = teamCars && teamCars.length === 2 ? teamCars : [car];

  const shown = pilots.some(p => p.id === shownId) ? shownId! : pilots[0].id;
  useEffect(() => { if (focusId != null && pilots.some(p => p.id === focusId)) setShownId(focusId); }, [focusId]); // eslint-disable-line react-hooks/exhaustive-deps
  const speedCar = pilots.find(p => p.id === shown) ?? pilots[0];
  // [IA1] Radio del muro: coche con el que se habla (null: panel cerrado). La tecla R la abre con el piloto a la vista.
  const [radioCar, setRadioCar] = useState<number | null>(null);
  const openRadio = useCallback(() => setRadioCar(current => current ?? shown), [shown]);
  const closeRadio = useCallback(() => setRadioCar(null), []);
  useRadioHotkey(openRadio);
  useDriverCalls(pilots, team, slow ?? null);
  useRadioModeCheck();
  // [T4.14] Orden de equipo vigente entre los dos coches.
  const teamId = pilots[0].driver.teamId;
  const teamOrder = (team?.teamOrder as { mode: string; favouredCarId?: number } | null) ?? { mode: 'libre' };
  const orderValue = teamOrder.mode === 'dejar-pasar' ? String(teamOrder.favouredCarId) : teamOrder.mode;
  const ordersAvailable = race.lightState === 'racing' && !race.isFinished && pilots.every(p => p.status === 'running');

  const setCompoundFor = (carId: number, compound: TireCompound) => {
    setCompounds(prev => ({ ...prev, [carId]: compound }));
  };
  const setFeedbackFor = (carId: number, msg: string) => {
    setFeedbacks(prev => ({ ...prev, [carId]: msg }));
  };

  return (
    <section className={styles.controls} aria-label="Órdenes de boxes del equipo">
      {radioCar !== null && (
        <RadioPanel cars={pilots} team={team} ordersAvailable={race.lightState === 'racing' && !race.isFinished} send={send} carId={radioCar} onClose={closeRadio} slow={slow ?? null} />
      )}
      <div className={styles.teamHeader}>
        <strong>MURO · {car.team.shortName.toUpperCase()}</strong>
      </div>
      {/* [UX17] Un velocímetro por coche, en el orden de las tarjetas; en tableta y móvil, tocarlo enseña su tarjeta. */}
      <div className={styles.speedRow} data-count={pilots.length}>
        {pilots.map(p => <WallSpeedometer key={p.id} car={p} selected={pilots.length > 1 ? p.id === shown : undefined}
          onSelect={() => setShownId(p.id)} />)}
      </div>
      <div className={styles.pilotsGrid} data-orders={pilots.length > 1 ? 'true' : undefined}>
        {/* [T4.14] Órdenes de equipo: franja estrecha entre las dos tarjetas. */}
        {pilots.length > 1 && (
          <div className={styles.teamOrders}>
            <Segmented compact label="Órdenes de equipo" name="ordenes-equipo" value={orderValue} disabled={!ordersAvailable}
              onChange={value => {
                if (value === 'libre' || value === 'mantener') void send({ kind: 'teamOrder', teamId, mode: value });
                else void send({ kind: 'teamOrder', teamId, mode: 'dejar-pasar', favouredCarId: Number(value) });
              }}
              options={[
                { value: 'libre', label: 'Lucha libre', title: 'Lucha libre: cada piloto hace su carrera', content: <><Swords size={16} aria-hidden="true" />Libre</> },
                { value: 'mantener', label: 'Mantener posiciones', title: 'Mantener posiciones: el de detrás no ataca a su compañero', content: <><Lock size={16} aria-hidden="true" />Mantener</> },
                ...pilots.map(p => ({ value: String(p.id), label: `Dejar pasar a ${p.driver.code}`, title: `Dejar pasar a ${p.driver.code}: su compañero levanta en la siguiente zona de adelantamiento`,
                  content: <><ArrowUpDown size={16} aria-hidden="true" />Pasa {p.driver.code}</> })),
              ]} />
          </div>
        )}
        {pilots.map(p => {
          const order = p.pitStop.activeBoxOrder;
          const available = race.lightState === 'racing' && !race.isFinished &&
            race.raceFlagState !== 'red' && p.status === 'running' && !p.isInPitLane && !p.pitStop.isPitting;
          const locked = order?.status === 'committed';
          // [OF4] Parada programada pendiente (si no hay ya una orden en curso, es lo que se enseña).
          const planned = p.pitStop.plannedStops?.[0];
          const orderActive = order?.status === 'accepted' || order?.status === 'committed';
          const showPlan = Boolean(planned) && !orderActive;
          const lapsLeft = planned ? planned.lap - p.currentLap : 0;
          const plannedText = planned ? `Parada programada en la vuelta ${planned.lap} · ${lapsLeft > 0 ? `dentro de ${lapsLeftText(lapsLeft)}` : 'esta vuelta'} · ${planned.compound ? PLANNED_NAME[planned.compound] : 'compuesto: lo elige el muro'}` : '';
          // [PW1] Sin tocar el selector, enseña el compuesto de la parada en curso (si la pidió la radio o el estratega).
          const compound = compounds[p.id] || order?.compound || 'hard';
          // [PW1] BOX dice el compuesto; «Aceptada» si el equipo ya aceptó esa misma parada y «Confirmada» si ya no se puede cambiar.
          const sameStop = order?.status === 'accepted' && order.compound === compound && Boolean(order.nose) === Boolean(noses[p.id]);
          const boxState = locked ? 'confirmada' : sameStop ? 'aceptada' : 'pedir';
          const boxCompound = locked && order ? order.compound : compound;
          const boxWord = boxState === 'confirmada' ? 'Confirmada' : boxState === 'aceptada' ? 'Aceptada' : 'BOX';
          const boxTitle = boxState === 'confirmada' ? 'Parada confirmada: ya no se puede cambiar'
            : boxState === 'aceptada' ? 'El equipo ha aceptado esta parada'
            : `${order?.status === 'accepted' ? 'Cambiar la parada aceptada' : 'Pedir la parada'}: neumáticos ${PLANNED_NAME[compound]}${noses[p.id] ? ' y morro nuevo' : ''}`;
          const feedback = feedbacks[p.id] || '';
          const isWaiting = p.pitStop.waitingForBox;
          const isPitting = p.pitStop.isPitting && p.isInPitLane;
          const reading = (own(p.id)?.reading as WallReading | null | undefined) ?? null;
          const advice = crossover(p.id);
          const paceStatus = own(p.id)?.paceStatus as PaceStatus | null | undefined;
          const pace = paceNote(paceStatus);

          // Status badge
          let statusBadge = '';
          let statusClass = '';
          if (p.status === 'out') { statusBadge = 'DNF'; statusClass = styles.badgeDnf; }
          else if (p.status === 'finished') { statusBadge = 'FIN'; statusClass = styles.badgeFinished; }
          else if (isWaiting) { statusBadge = 'ESPERANDO'; statusClass = styles.badgeWaiting; }
          else if (isPitting && p.pitStop.currentStopTimer < p.pitStop.stopDuration) { statusBadge = 'EN SERVICIO'; statusClass = styles.badgeService; }
          else if (isPitting) { statusBadge = 'PIT'; statusClass = styles.badgePit; }
          else if (order?.status === 'committed') { statusBadge = 'CONFIRMADA'; statusClass = styles.badgeCommitted; }
          else if (order?.status === 'accepted') { statusBadge = 'ACEPTADA'; statusClass = styles.badgeAccepted; }
          else if (showPlan) { statusBadge = 'PROGRAMADA'; statusClass = styles.badgeAccepted; }

          const message = feedback || (p.status === 'out' || p.status === 'finished' ? 'No disponible.' : showPlan ? plannedText : order?.message) || '';
          const health = Math.round(p.tires.health);

          return (
            <div key={p.id} className={styles.pilotCard} data-shown={p.id === shown ? 'true' : undefined} data-chosen={p.id === focusId ? 'true' : undefined}>
              <div className={styles.pilotIdentity}>
                <span className={styles.pilotCode} {...(onSelectCar ? { role: 'button', tabIndex: 0, 'data-select-car': p.id, title: `Remarcar a ${p.driver.code} en la pista`,
                  onClick: () => onSelectCar(p.id), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelectCar(p.id); } } } : {})}>{p.driver.code} #{p.driver.number}</span>
                <span className={styles.pilotPos}>P{p.currentPosition}</span>
                {/* [MD23] Las órdenes son para tus pilotos: lo dice cada tarjeta. */}
                <OwnTag own compact color={p.team.color} />
                {statusBadge && <span className={`${styles.badge} ${statusClass}`}>{statusBadge}</span>}
                <button type="button" data-radio className={styles.radioButton} onClick={() => setRadioCar(p.id)} title="Hablar por radio con el piloto (tecla R)"
                  aria-label={`Radio con ${p.driver.code}`} aria-pressed={radioCar === p.id}>
                  <Radio size={14} aria-hidden="true" /><span>Radio</span>
                </button>
              </div>
              <div className={styles.gauges}>
                <Meter label="Neumático" percent={health} text={`${health}%`} tone={meterTone(health, 50, 25)}
                  icon={<CompoundBadge compound={p.tires.compound} size={20} detail={`montado · salud ${health}%`} />} />
                {reading && (
                  <Meter label="Batería" icon={<Zap size={16} />} percent={reading.energy.percent} text={`${Math.round(reading.energy.percent)}%`}
                    tone={meterTone(reading.energy.percent, 30, 10)} />
                )}
                {reading && (
                  <Meter label="Combustible: vueltas de margen" icon={<Fuel size={16} />}
                    percent={reading.fuel.lapsToGo > 0 ? 100 * reading.fuel.lapsOfFuel / reading.fuel.lapsToGo : 100}
                    text={`${reading.fuel.reserveLaps >= 0 ? '+' : '−'}${decimal(Math.abs(reading.fuel.reserveLaps))} v`}
                    tone={reading.fuel.reserveLaps < 0 ? 'bad' : reading.fuel.reserveLaps < 0.5 ? 'warn' : 'ok'} />
                )}
                <span className={styles.stops} title={`Vuelta ${p.currentLap} · paradas hechas: ${p.pitStop.totalPitStops}`}>
                  <Wrench size={15} aria-hidden="true" />{p.pitStop.totalPitStops}
                </span>
              </div>
              <div className={styles.paceControls}>
                <PaceControls car={p} pace={paceStatus} send={send} />
              </div>
              {/* [R57] Dos grupos (selección y botones) para que la fila salte de línea entera cuando la columna es estrecha.
                  [PW1, 10/12/2026] Compuesto, el chip de morro, BOX en el color del compuesto y «Seguir» como botón secundario. */}
              <div className={styles.orderRow}>
                <Segmented compact label={`Compuesto para ${p.driver.code}`} name={`compuesto-${p.id}`} value={compound}
                  disabled={!available || locked} onChange={value => setCompoundFor(p.id, value)}
                  options={TIRE_COMPOUNDS.map(c => ({ value: c, label: COMPOUND_STYLES[c].name, content: <CompoundBadge compound={c} size={24} detail="selección para la orden" /> }))} />
                <NoseChip checked={Boolean(noses[p.id])} disabled={!available || locked} onToggle={() => setNoses(n => ({ ...n, [p.id]: !n[p.id] }))} />
                <span className={styles.orderActions}>
                  <button type="button" data-box={boxState} className={styles.boxButton} disabled={!available || locked} title={boxTitle}
                    style={{ '--compuesto': COMPOUND_STYLES[boxCompound].color } as React.CSSProperties} onClick={() => {
                    void send(boxOrder(p.id, compound, Boolean(noses[p.id]))).then(ack => setFeedbackFor(p.id, ack.ok ? '' : 'Rechazada'));
                  }}>
                    {boxState === 'pedir' ? <span className={styles.boxTyre} data-letter={COMPOUND_STYLES[compound].letter} aria-hidden="true" /> : <Check size={18} aria-hidden="true" />}
                    <span className={styles.boxWord}>{boxWord}</span><span className={styles.boxName}> · {BOX_NAME[boxCompound]}</span>
                  </button>
                  <button type="button" className={styles.seguir} disabled={!available || (order?.status !== 'accepted' && !showPlan)} title="Anular la parada y seguir en pista" onClick={() => {
                    void send({ kind: 'cancelBox', carId: p.id }).then(ack => setFeedbackFor(p.id, ack.ok ? '' : 'No cancelable'));
                  }}>Seguir</button>
                </span>
              </div>
              {/* Avisos en una sola línea de altura fija: ventana de parada, cruce de compuestos, suerte, cola y acuse. */}
              <div className={styles.statusLine} role="status" aria-live="polite">
                {/* [T4.15] Dónde saldría este coche si parase ahora. */}
                <PitWindowLine window={reading?.pitWindow ?? null} />
                {advice.advise && (
                  <Chip tone="warn" icon={<CloudRain size={15} aria-hidden="true" />} data-weather-crossover={advice.recommended}
                    title="Cruce de compuestos según el agua media actual de la pista">
                    Conviene {CROSSOVER_LABEL[advice.recommended]} ({decimal(advice.depthMm)} mm de agua)
                  </Chip>
                )}
                {p.pitStop.crewBenefit && p.currentLap <= p.pitStop.crewBenefit.expiresLap && (
                  <Chip tone="ok" icon={<Dices size={15} aria-hidden="true" />} data-crew-benefit={p.pitStop.crewBenefit.eventId}
                    title="Beneficio D20: solo acorta el servicio de la próxima parada; el tránsito por el pit lane no cambia">
                    {p.pitStop.crewBenefit.label}: servicio {decimal(p.pitStop.crewBenefit.minSec)}–{decimal(p.pitStop.crewBenefit.maxSec)} s hasta V{p.pitStop.crewBenefit.expiresLap}
                  </Chip>
                )}
                {/* [CA6] Última parada: tiempo, diferencia con la media y motivo si fue lenta. */}
                <PitStopSummary log={lastStop(p.pitStop.stopLog)} />
                {isWaiting && <Chip tone="warn" icon={<Hourglass size={15} aria-hidden="true" />}>Esperando cajón ({p.pitStop.boxWaitTimer.toFixed(1)}s)</Chip>}
                {pace && <Chip tone="warn" icon={<Gauge size={15} aria-hidden="true" />} title={`Ritmo: ${pace}`}>{pace}</Chip>}
                {(message || order) && (
                  <span className={styles.message}>
                    {message}
                    {order && !showPlan && <span> <CompoundBadge compound={order.compound} size={14} detail="solicitado" /> {order.compound.toUpperCase()} · {order.status in ORDER_STATUS ? ORDER_STATUS[order.status as keyof typeof ORDER_STATUS] : 'ACEPTADA'}</span>}
                  </span>
                )}
              </div>
              {/* [R54] El estratega propone; nada se ejecuta en este coche sin aceptar (o sin delegar). */}
              {(p.status === 'running' || p.status === 'pit') && !race.isFinished ? (
                <WallProposals proposals={(own(p.id)?.proposals as WallProposal[] | undefined) ?? []} delegated={Boolean(own(p.id)?.delegated ?? p.wallDelegated)}
                  onAccept={id => { void send({ kind: 'acceptProposal', carId: p.id, proposalId: id }).then(ack => setFeedbackFor(p.id, ack.ok ? '' : 'Propuesta no aplicable ahora')); }}
                  onDiscard={id => { void send({ kind: 'discardProposal', carId: p.id, proposalId: id }); setFeedbackFor(p.id, ''); }}
                  onDelegate={on => { void send({ kind: 'delegate', carId: p.id, delegated: on }); setFeedbackFor(p.id, ''); }} />
              ) : <div className={styles.proposalsGap} />}
            </div>
          );
        })}
      </div>
    </section>
  );
}
