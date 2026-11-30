import { useEffect, useState, type CSSProperties } from 'react';
import { Download, Home, RotateCcw } from 'lucide-react';
import { ChronicleList, downloadChronicle } from './ChallengeChronicle';
import { seasonTeamName } from '../data/seasons';
import { TEAMS } from '../data/teams';
import type { ChallengeInfo } from '../simulation/Challenge';
import { scoreFactor, unlockById } from '../simulation/Unlocks';
import { challengeScore } from '../simulation/ChallengeBoard';
import type { GoalKind } from '../simulation/ChallengeBoard';
import { ChallengeScene } from './ChallengeScene';
import s from './ChallengeEndScreen.module.css';

const GOAL: Record<GoalKind, string> = { constructores: 'constructores', gasto: 'gasto', puntuar: 'puntuar', rival: 'el rival', mejoras: 'mejoras' };
const fmt = (n: number) => n.toLocaleString('es-ES');
const listYears = (years: number[]) => (years.length > 1 ? `${years.slice(0, -1).join(', ')} y ${years[years.length - 1]}` : String(years[0] ?? ''));

/** La puntuación sube desde cero (sin animación si se piden menos movimientos). */
function useCountUp(end: number): number {
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const [value, setValue] = useState(reduced || typeof window === 'undefined' ? end : 0);
  useEffect(() => {
    if (reduced) { setValue(end); return; }
    let frame = 0; const t0 = performance.now() + 700;
    const step = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - t0) / 1800));
      setValue(Math.round(end * (1 - Math.pow(1 - p, 3))));
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [end, reduced]);
  return value;
}

/**
 * [MD2, 27/11/2026] Fin de la partida del Desafío (maqueta despido): la sala de juntas vacía, la carta de despido, la
 * puntuación, los números de la partida y el balance de cada temporada. [MD8] Con crónica, la columna es «Tu crónica»
 * (como en la maqueta) y se puede guardar como archivo de texto. [MD9] Lo que la partida desbloquea para las siguientes,
 * en el recuadro amarillo de la maqueta, y los retos con los que se jugó.
 */
export function ChallengeEndScreen({ challenge, teamId, newBest, onNew, onMenu }: { challenge: ChallengeInfo; teamId: string; newBest?: boolean; onNew: () => void; onMenu: () => void }) {
  const seasons = challenge.seasons ?? [];
  const score = challenge.over?.score ?? challengeScore(seasons);
  const shown = useCountUp(score);
  const last = seasons[seasons.length - 1];
  const team = challenge.identity?.name ?? seasonTeamName(teamId, last?.year ?? 2023) ?? TEAMS[teamId]?.name ?? 'el equipo';
  const failedYears = seasons.slice(-2).filter(season => season.failed).map(season => season.year);
  const from = seasons[0]?.year ?? 2023, to = last?.year ?? from;
  const wins = seasons.reduce((sum, season) => sum + season.wins, 0), podiums = seasons.reduce((sum, season) => sum + season.podiums, 0);
  const bestYear = [...seasons].sort((a, b) => a.position - b.position || b.points - a.points)[0];
  const base = import.meta.env.BASE_URL ?? '/';
  const chronicle = challenge.chronicle ?? [];
  const unlocked = (challenge.over?.unlocked ?? []).map(unlockById).filter(u => u !== undefined);
  const factor = scoreFactor(challenge.start);
  const retos = (challenge.start?.retos ?? []).map(id => unlockById(id)?.name).filter(Boolean).join(', ');
  const initials = team.split(/\s+/).map(word => word[0]).join('').slice(0, 2).toUpperCase();
  return (
    <div className={s.screen} style={{ ['--escena' as string]: `url("${base}desafio/despido.webp")` } as CSSProperties}>
      {/* [MD20] Su escena con capas. */}
      <div className={s.stage} aria-hidden="true"><ChallengeScene scene="despido" /></div>
      <main className={s.ui}>
        <article className={s.letter} aria-label="Carta de la directiva">
          <h1>De la directiva de {team}</h1>
          <p>Estimado director:</p>
          <p>Le agradecemos {seasons.length === 1 ? 'una temporada' : `${seasons.length} temporadas`} inolvidables. Algunas, por desgracia, también para los accionistas.</p>
          <p>Tras no alcanzar los objetivos de {listYears(failedYears)}, el consejo ha decidido prescindir de sus servicios con efecto inmediato. Puede quedarse la taza.</p>
          <p className={s.sign}>El consejo</p>
          <span className={s.seal} aria-hidden="true">{initials}</span>
        </article>

        <section className={s.center} aria-label="Fin de la partida">
          <p className={s.kicker}>Fin de la partida · {from === to ? from : `${from} – ${to}`}</p>
          <h2>Despedido</h2>
          <p className={s.score} aria-label={`${fmt(score)} puntos`}><span aria-hidden="true">{fmt(shown)}</span><small aria-hidden="true">puntos</small></p>
          {newBest && <p className={s.best}>Tu mejor partida</p>}
          {factor > 1 && <p className={s.retos}>{`Retos ×${factor.toLocaleString('es-ES', { maximumFractionDigits: 2 })} · ${retos}`}</p>}
          <ul className={s.stats}>
            <li><b>{seasons.length}</b>Temporadas</li>
            <li><b>{wins}</b>Victorias</li>
            <li><b>{podiums}</b>Podios</li>
            {bestYear && <li><b>P{bestYear.position} · {bestYear.year}</b>Mejor año</li>}
          </ul>
          <div className={s.actions}>
            <button type="button" className={s.primary} onClick={onNew}><RotateCcw size={16} aria-hidden="true" />Nueva partida</button>
            <button type="button" className={s.ghost} onClick={onMenu}><Home size={16} aria-hidden="true" />Menú</button>
          </div>
          {chronicle.length > 0 && <button type="button" className={s.save} onClick={() => downloadChronicle({ seed: challenge.seed, team, from, to, score, chronicle })} data-save><Download size={16} aria-hidden="true" />Guardar la crónica</button>}
          {unlocked.length > 0 && (
            <div className={s.unlock} aria-label="Desbloqueado para la próxima partida" data-many={unlocked.length > 2 || undefined}>
              <small>Desbloqueado para la próxima partida</small>
              {unlocked.length > 2 ? (
                <>
                  <ul className={s.unlockNames}>{unlocked.map(u => <li key={u.id} data-unlocked={u.id} data-kind={u.kind}>{u.kind === 'reto' ? `${u.name} · reto +${Math.round((u.bonus ?? 0) * 100)} %` : u.name}</li>)}</ul>
                  <span className={s.unlockNote}>Los eliges en «Desbloqueos» al empezar otra partida.</span>
                </>
              ) : unlocked.map(u => <p key={u.id} data-unlocked={u.id}><b>{u.name}</b><span>{u.kind === 'reto' ? `Reto (+${Math.round((u.bonus ?? 0) * 100)} %). ` : ''}{u.text}</span></p>)}
            </div>
          )}
        </section>

        {chronicle.length > 0 ? (
          <aside className={s.seasons} aria-label="Tu crónica">
            <h3>Tu crónica</h3>
            <p>Semilla {challenge.seed} · {team}</p>
            <ChronicleList chronicle={chronicle} compact />
          </aside>
        ) : (
        <aside className={s.seasons} aria-label="Tus temporadas">
          <h3>Tus temporadas</h3>
          <p>Semilla {challenge.seed} · {team}</p>
          <ol>
            {seasons.map(season => {
              const met = season.goals.filter(goal => goal.met).length, missed = season.goals.filter(goal => goal.required && !goal.met);
              return (
                <li key={season.year} className={s.season} data-failed={season.failed || undefined}>
                  <time>{season.year}</time>
                  <div>
                    <b>{season.position}.º en constructores · {season.failed ? 'objetivo fallado' : 'objetivos cumplidos'}</b>
                    <span>
                      {season.points} puntos, {season.wins} victorias y {season.podiums} podios. {met} de {season.goals.length} objetivos.
                      {missed.length > 0 && ` Falló: ${missed.map(goal => GOAL[goal.kind]).join(', ')}.`}
                      {season.noConfidence && ' La junta perdió toda la confianza.'}
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
        </aside>
        )}
      </main>
    </div>
  );
}
