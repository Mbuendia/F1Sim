import type { CSSProperties } from 'react';
import { Check, ClipboardList, Eye, Gauge, Play, Timer, TrendingDown, Wrench } from '../icons';
import { PRACTICE, PRACTICE_PROGRAMS, PROGRAM_EFFECT, PROGRAM_LABEL, SLICKS, sessionsDone } from '../simulation/Practice';
import type { PlanSuggestion, PracticeProgram, PracticeResult, SlickCompound } from '../simulation/Practice';
import type { CarSetup } from '../simulation/Setup';
import { compoundStyle } from '../utils/compounds';
import { ChartInfo } from './ChartInfo';
import { DegradationChart, PracticeDebrief, RankLines, SetupFits, TYRE_NAME, practiceCurves, setupText } from './PracticeDebrief';
import s from './Practice.module.css';

export { setupText };

const ICON: Record<PracticeProgram, typeof Gauge> = { setup: Wrench, 'tanda-larga': TrendingDown, clasificacion: Timer };
const CARD: Record<PracticeProgram, string> = { setup: s.setupProgram, 'tanda-larga': s.longProgram, clasificacion: s.qualiProgram };
const capital = (text: string) => `${text[0].toUpperCase()}${text.slice(1)}`;

export interface PracticePanelProps {
  drivers: { id: string; code: string }[];
  /** Programa de cada piloto para la sesión que toca (por defecto, buscar el setup). */
  programs: Record<string, PracticeProgram>;
  onProgram: (driverId: string, program: PracticeProgram) => void;
  /** Libres de esta ronda (las sesiones hechas), o null. */
  result: PracticeResult | null;
  sprintWeekend: boolean;
  /** Corre la sesión que toca. */
  onRun: () => void;
  primaryRun?: boolean;
  /** [GP3] Compuesto de la tanda larga de cada piloto (por defecto, medio). */
  compounds?: Record<string, SlickCompound>;
  onCompound?: (driverId: string, compound: SlickCompound) => void;
  /** [GP3] «Usar este plan» del debrief. */
  onUsePlan?: (plan: PlanSuggestion) => void;
  /** [GP4] Abre el plan de carrera desde el debrief («Ver el plan de carrera»). */
  onOpenPlan?: () => void;
  circuitId?: string;
  totalLaps?: number;
  /** [GP3] Equipo de cada piloto y el del jugador (gráfica de ritmo) y su nombre. */
  teamOf?: Record<string, string>;
  playerTeamId?: string;
  teamName?: (teamId: string) => string;
  /** [GP3] Semilla de las estimaciones sin tanda larga (la misma que usa el plan de carrera). */
  seed?: number;
  /** [GP3] Setup montado de cada piloto (se puede cambiar en Reglaje entre sesiones). */
  setups?: Record<string, CarSetup>;
  tyreWear?: Record<string, number>;
}

/**
 * [T4.13] Entrenamientos libres en la pestaña «Correr»: el programa de cada piloto y lo aprendido. Son opcionales: sin
 * ellos el fin de semana es el de siempre.
 * [GP1] Cuando los libres son la sesión que toca, su botón es el rojo del fin de semana (`primaryRun`).
 * [GP3, 11/12/2026] Van sesión a sesión (FP1, FP2 y FP3; una en la sprint): tarjetas de programa con el juego que gasta
 * cada una, «Lo que sabes» entre sesiones (acierto del setup, ingeniero, degradación) y, desde el viernes, el debrief.
 */
export function PracticePanel({ drivers, programs, onProgram, result, sprintWeekend, onRun, primaryRun = false, compounds = {}, onCompound, onUsePlan, onOpenPlan,
  circuitId, totalLaps, teamOf, playerTeamId, teamName = id => id, seed = 0, setups, tyreWear }: PracticePanelProps) {
  const sessions = result?.sessions ?? (sprintWeekend ? PRACTICE.SESSIONS.sprint : PRACTICE.SESSIONS.normal);
  const done = result ? sessionsDone(result) : 0, left = sessions - done, next = done + 1;
  const debrief = result !== null && done >= (sessions === 1 ? 1 : 2);
  const circuit = result?.circuitId ?? circuitId;
  const programOf = (id: string) => programs[id] ?? 'setup';
  const compoundOf = (id: string) => compounds[id] ?? PRACTICE.PROGRAM_TYRE['tanda-larga'];
  const tyreOf = (id: string): SlickCompound => (programOf(id) === 'tanda-larga' ? compoundOf(id) : PRACTICE.PROGRAM_TYRE[programOf(id)]);
  const groups: { compound: SlickCompound; codes: string[] }[] = [];
  for (const driver of drivers) {
    const compound = tyreOf(driver.id), group = groups.find(entry => entry.compound === compound);
    if (group) group.codes.push(driver.code); else groups.push({ compound, codes: [driver.code] });
  }
  const spend = `La FP${next} gasta ${groups.map((group, i) => `${group.codes.length}${i === 0 ? (group.codes.length === 1 ? ' juego' : ' juegos') : ''} de ${TYRE_NAME[group.compound]} (${group.codes.join(' y ')})`).join(' y ')}.`;
  const chart = result ? practiceCurves(circuit, result, drivers, seed, tyreWear) : null;

  return (
    <section className={s.panel} aria-label="Entrenamientos libres">
      <div className={s.head}>
        <h2 className={s.label}><ClipboardList size={18} aria-hidden="true" />{`Entrenamientos libres · ${sessions === 1 ? '1 sesión' : `${sessions} sesiones`}`}</h2>
        <span className={s.spacer} />
        {result && left === 0 && <span className={s.done}><Check size={14} aria-hidden="true" />{`Hechos · ${String(Object.values(result.km)[0] ?? 0).replace('.', ',')} km por coche`}</span>}
        {result && left > 0 && <span className={s.dim}>{`FP${done} hecha · ${left === 1 ? 'queda 1 sesión' : `quedan ${left} sesiones`}`}</span>}
      </div>

      {debrief && result && (
        <PracticeDebrief result={result} drivers={drivers} setups={setups} circuitId={circuit} totalLaps={totalLaps} seed={seed} teamOf={teamOf} playerTeamId={playerTeamId}
          teamName={teamName} tyreWear={tyreWear} onUsePlan={onUsePlan} onOpenPlan={onOpenPlan} />
      )}

      {left > 0 && (
        <>
          <div className={debrief || !result ? undefined : s.layout}>
            <div className={s.drivers}>
              {drivers.map(driver => {
                const program = programOf(driver.id), compound = compoundOf(driver.id);
                return (
                  <article key={driver.id} className={s.driver}>
                    <header><b>{driver.code}</b><span className={s.spacer} /><span className={s.dim}>{`FP${next}`}</span></header>
                    <fieldset className={s.programs}>
                      <legend>{`Programa de ${driver.code} en la FP${next}`}</legend>
                      {PRACTICE_PROGRAMS.map(id => {
                        const Icon = ICON[id], checked = program === id;
                        const tyre = id === 'tanda-larga'
                          ? (checked ? `Con ${TYRE_NAME[compound]} · gasta 1 juego de ${TYRE_NAME[compound]}` : 'Gasta 1 juego del compuesto elegido')
                          : `Gasta 1 juego de ${TYRE_NAME[PRACTICE.PROGRAM_TYRE[id]]}`;
                        return (
                          <label key={id} className={`${s.program} ${CARD[id]}`}>
                            <input type="radio" name={`libres-${driver.id}`} checked={checked} value={id} onChange={() => onProgram(driver.id, id)} />
                            <span className={s.icon}><Icon size={22} aria-hidden="true" /></span>
                            <span><b>{PROGRAM_LABEL[id]}</b><span>{PROGRAM_EFFECT[id]}</span><small>{tyre}</small></span>
                          </label>
                        );
                      })}
                    </fieldset>
                    {program === 'tanda-larga' && (
                      <div className={s.compounds} role="group" aria-label={`Compuesto de la tanda larga de ${driver.code}`}>
                        {SLICKS.map(c => (
                          <button key={c} type="button" className={s.compound} aria-pressed={c === compound} data-compound={c} style={{ '--tyre': compoundStyle(c).color } as CSSProperties}
                            onClick={() => onCompound?.(driver.id, c)}>
                            <i aria-hidden="true" />{capital(TYRE_NAME[c])}
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
            {!debrief && result && (
              <aside className={s.card} aria-label="Lo que sabes">
                <h3 className={s.label}><Eye size={18} aria-hidden="true" />Lo que sabes</h3>
                <SetupFits result={result} drivers={drivers} setups={setups} />
                {chart && (
                  <div className={s.chartHead}>
                    <ChartInfo chart="degradacion" title="Degradación: lo que pierdes por vuelta" icon={<TrendingDown size={18} aria-hidden="true" />} />
                    <DegradationChart curves={chart.curves} measured={chart.measured} windowCompound="medium" />
                  </div>
                )}
                <RankLines result={result} drivers={drivers} />
              </aside>
            )}
          </div>
          <div className={s.foot}>
            <span>{spend}</span>
            <span className={s.spacer} />
            <button type="button" className={primaryRun ? s.primary : s.ghost} {...(primaryRun ? { 'data-primary': '' } : {})} onClick={onRun}
              title="Gasta un juego por piloto y suma kilómetros a los componentes; los rivales también ruedan y afinan su setup">
              <Play size={18} aria-hidden="true" />{`Empezar la FP${next}`}
            </button>
          </div>
          {done === 0 && <p className={s.dim}>Opcionales. Tras la FP1 verás el acierto del setup de cada piloto, lo que dice el ingeniero y cómo se gastan los neumáticos. Lo aprendido vale para este fin de semana y nunca es exacto del todo.</p>}
        </>
      )}
    </section>
  );
}

export default PracticePanel;
