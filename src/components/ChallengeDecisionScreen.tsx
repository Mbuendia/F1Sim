import { useState, type CSSProperties } from 'react';
import { ArrowRight } from '../icons';
import type { Dilemma } from '../data/dilemmas';
import { fill, optionTags, wantsOut } from '../simulation/Dilemmas';
import type { DilemmaNames } from '../simulation/Dilemmas';
import { ChallengeScene } from './ChallengeScene';
import s from './ChallengeDecisionScreen.module.css';

export interface DecisionDriver { name: string; number: number; color: string; morale: number }

/**
 * [MD4, 27/11/2026] Decisión entre carreras en el garaje (maqueta decision): el dilema, lo que dicen tus pilotos si
 * salen en él (con su ánimo) y dos o tres salidas, cada una con a quién contenta y a quién no. Al elegir se ve lo que
 * ha pasado (los riesgos que han salido mal) y se vuelve al centro de gestión.
 */
export function ChallengeDecisionScreen({ dilemma, names, year, after, drivers, onChoose, onDone }: {
  dilemma: Dilemma; names: DilemmaNames; year: number; after: string; drivers: [DecisionDriver, DecisionDriver];
  /** Elige una salida; devuelve los riesgos que han salido mal. */
  onChoose: (optionId: string) => string[]; onDone: () => void;
}) {
  const [chosen, setChosen] = useState<{ label: string; text: string; hit: string[] } | null>(null);
  const base = import.meta.env.BASE_URL ?? '/';
  const voices = dilemma.voices;
  return (
    <div className={s.screen} style={{ ['--escena' as string]: `url("${base}desafio/garaje.webp")` } as CSSProperties}>
      {/* [MD20] El garaje con sus capas. */}
      <div className={s.stage} aria-hidden="true"><ChallengeScene scene="garaje" /></div>
      <main className={s.ui}>
        <p className={s.bar}><span className={s.tag}>Decisión</span>{dilemma.place} · después del {after} · {year}</p>
        <header className={s.head}>
          <p className={s.kicker}>{fill(dilemma.kicker, names)}</p>
          <h1>{fill(dilemma.title, names)}</h1>
          <p>{fill(dilemma.text, names)}</p>
        </header>

        {voices && (
          <div className={s.sides}>
            {(['A', 'B'] as const).map((key, i) => (
              <article key={key} className={s.side} style={{ ['--c' as string]: drivers[i].color, ['--m' as string]: `${drivers[i].morale}%` } as CSSProperties}>
                <span className={s.avatar} aria-hidden="true">{drivers[i].number}</span>
                <b>{drivers[i].name}<small>n.º {drivers[i].number}</small></b>
                <q>{voices[key]}</q>
                <span className={s.mood}>Ánimo <i aria-hidden="true" /> {Math.round(drivers[i].morale)}{wantsOut(drivers[i].morale) && <em>Pide salir</em>}</span>
              </article>
            ))}
            <p className={s.vs} aria-hidden="true">VS</p>
          </div>
        )}

        {chosen ? (
          <section className={s.outcome} role="status" aria-live="polite">
            <h2>{chosen.label}</h2>
            <p>{chosen.text}{chosen.hit.length > 0 ? ` Ha salido mal: ${chosen.hit.join(', ').toLowerCase()}.` : ''}</p>
            <div className={s.foot}><button type="button" className={s.go} onClick={onDone}>Volver a la sede<ArrowRight size={16} aria-hidden="true" /></button></div>
          </section>
        ) : (
          <div className={`${s.options} ${voices ? '' : s.optionsAlone}`} style={{ ['--n' as string]: dilemma.options.length } as CSSProperties} role="group" aria-label="Qué haces">
            {dilemma.options.map(option => (
              <button key={option.id} type="button" className={s.option} data-option={option.id}
                onClick={() => setChosen({ label: fill(option.label, names), text: fill(option.text, names), hit: onChoose(option.id) })}>
                <h2>{fill(option.label, names)}</h2>
                <p>{fill(option.text, names)}</p>
                <ul className={s.fx}>{optionTags(option, names).map(tag => <li key={tag.text} data-tone={tag.tone}>{tag.text}</li>)}</ul>
              </button>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
