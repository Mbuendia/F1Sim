import { useMemo, useState, type CSSProperties } from 'react';
import { Check, Minus, Plus } from 'lucide-react';
import type { TeamForm } from '../data/seasons';
import { AREA_LABEL, AREA_TEXT, PRESEASON, PRESEASON_AREAS, emptyDays, preseasonRumors, testTimes, validDays } from '../simulation/Preseason';
import type { PreseasonDays } from '../simulation/Preseason';
import { ChallengeScene } from './ChallengeScene';
import s from './Preseason.module.css';

const lap = (sec: number) => `${Math.floor(sec / 60)}:${(sec % 60).toFixed(3).padStart(6, '0').replace('.', ',')}`;

/**
 * [MD16, 29/11/2026] Pretemporada del Desafío: se reparten 6 días de test entre las cuatro áreas (sin enseñar el efecto
 * real) y luego se ven los tiempos de test de todos, que engañan, y tres rumores del paddock.
 */
export function PreseasonScreen({ year, form, playerTeamId, seed, onDone }: { year: number; form: TeamForm; playerTeamId: string; seed: number; onDone: (days: PreseasonDays) => void }) {
  const [days, setDays] = useState<PreseasonDays>(emptyDays);
  const [ran, setRan] = useState(false);
  const left = PRESEASON.DAYS - PRESEASON_AREAS.reduce((sum, area) => sum + days[area], 0);
  const times = useMemo(() => testTimes(form, playerTeamId, seed), [form, playerTeamId, seed]);
  const rumors = useMemo(() => preseasonRumors(form, playerTeamId, seed), [form, playerTeamId, seed]);
  const best = times[0]?.lapSec ?? 0;
  const base = import.meta.env.BASE_URL ?? '/';
  const change = (area: keyof PreseasonDays, delta: number) => setDays(d => ({ ...d, [area]: Math.max(0, Math.min(d[area] + delta, d[area] + (delta > 0 ? left : 0))) }));
  return (
    <div className={s.screen} style={{ ['--escena' as string]: `url("${base}desafio/pista.webp")` } as CSSProperties}>
      {/* [MD20] Su escena con capas. */}
      <div className={s.stage} aria-hidden="true"><ChallengeScene scene="pista" /></div>
      <main className={s.ui}>
        <p className={s.bar}><span className={s.tag}>Pretemporada</span>Test de invierno · {year}</p>
        <header className={s.head}>
          <h1>Pretemporada {year}</h1>
          <p>{ran ? 'Los test han acabado. La tabla de tiempos dice mucho y no dice nada: todos esconden algo.'
            : `Tienes ${PRESEASON.DAYS} días de test antes de la primera carrera. Repártelos: lo que salga se notará en las primeras carreras.`}</p>
        </header>
        {!ran ? (
          <>
            <ul className={s.areas} aria-label="Días de test por área">
              {PRESEASON_AREAS.map(area => (
                <li key={area} className={s.area} data-area={area}>
                  <div><h2>{AREA_LABEL[area]}</h2><p>{AREA_TEXT[area]}</p></div>
                  <div className={s.stepper}>
                    <button type="button" aria-label={`Un día menos de ${AREA_LABEL[area]}`} disabled={!days[area]} onClick={() => change(area, -1)}><Minus size={16} aria-hidden="true" /></button>
                    <output aria-live="polite">{days[area]} {days[area] === 1 ? 'día' : 'días'}</output>
                    <button type="button" aria-label={`Un día más de ${AREA_LABEL[area]}`} disabled={!left} onClick={() => change(area, 1)}><Plus size={16} aria-hidden="true" /></button>
                  </div>
                </li>
              ))}
            </ul>
            <div className={s.actions}>
              <p className={s.left}>{left ? `Quedan ${left} ${left === 1 ? 'día' : 'días'} por repartir` : 'Todo repartido'}</p>
              <button type="button" className={s.primary} disabled={!validDays(days)} onClick={() => setRan(true)} data-test-start>
                <Check size={16} aria-hidden="true" />Empezar los test
              </button>
            </div>
          </>
        ) : (
          <>
            <div className={s.results}>
              <section aria-label="Tiempos de test" className={s.panel}>
                <h2>Mejores tiempos de los test</h2>
                <ol className={s.times}>
                  {times.map((t, i) => (
                    <li key={t.teamId} data-mine={t.teamId === playerTeamId}>
                      <span className={s.pos}>{i + 1}</span><span className={s.team}>{t.name}</span>
                      <span className={s.lap}>{i ? `+${(t.lapSec - best).toFixed(3).replace('.', ',')}` : lap(t.lapSec)}</span>
                    </li>
                  ))}
                </ol>
              </section>
              <section aria-label="Rumores del paddock" className={s.panel}>
                <h2>Rumores del paddock</h2>
                <ul className={s.rumors}>{rumors.map(r => <li key={r.teamId}>{r.text}</li>)}</ul>
                <p className={s.note}>Unos son ciertos y otros no. Las primeras carreras lo dirán.</p>
              </section>
            </div>
            <div className={s.actions}>
              <button type="button" className={s.primary} onClick={() => onDone(days)} data-preseason-done>
                <Check size={16} aria-hidden="true" />Ir a la temporada
              </button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
