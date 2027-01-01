import { useState, type CSSProperties } from 'react';
import { ArrowRight, Mic } from '../icons';
import { TONE_LABEL } from '../data/press';
import type { PressMoment, PressReporter, PressTone } from '../data/press';
import { compact } from '../simulation/Rebufo';
import { ChallengeScene } from './ChallengeScene';
import s from './ChallengePressScreen.module.css';

export interface PressAnswerView { tone: PressTone; text: string; tags: { text: string; tone: 'up' | 'down' | 'risk' }[] }
export interface PressQuestionView { reporter: PressReporter; text: string; answers: PressAnswerView[] }
export interface PressSummary { headline: string; board: number; followers: number; morale: { name: string; delta: number }[]; pique: string | null }

const MOMENT: Record<PressMoment, string> = {
  victoria: 'Tras la victoria', podio: 'Tras el podio', mitad: 'Mitad de temporada', desastre: 'Tras un domingo para olvidar', rutina: 'Rueda de prensa',
};

/**
 * [MD19, 29/11/2026] Rueda de prensa del Desafío en la sala de prensa hecha en Blender: de 2 a 3 preguntas de periodistas
 * de parodia, una a una, cada una con tres respuestas (diplomática, picante y de guasa) y a quién contenta cada una. Al
 * contestar la última se ve el titular y lo que ha movido, y se vuelve a la sede.
 */
export function ChallengePressScreen({ year, after, moment, team, questions, onFinish, onDone }: {
  year: number; after: string; moment: PressMoment; team: string; questions: PressQuestionView[];
  /** Contesta la rueda de prensa entera; devuelve lo que ha movido. */
  onFinish: (answers: PressTone[]) => PressSummary | null; onDone: () => void;
}) {
  const [answers, setAnswers] = useState<PressTone[]>([]);
  const [summary, setSummary] = useState<PressSummary | null>(null);
  const base = import.meta.env.BASE_URL ?? '/';
  const index = Math.min(answers.length, questions.length - 1), question = questions[index];
  const answer = (tone: PressTone) => {
    const next = [...answers, tone];
    setAnswers(next);
    if (next.length === questions.length) setSummary(onFinish(next) ?? { headline: '', board: 0, followers: 0, morale: [], pique: null });
  };
  const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)}`;
  return (
    <div className={s.screen} style={{ ['--escena' as string]: `url("${base}desafio/prensa.webp")` } as CSSProperties}>
      {/* [MD20] La sala de prensa en 3D en tiempo real (o sus capas). */}
      <div className={s.stage} aria-hidden="true"><ChallengeScene scene="prensa" /></div>
      <main className={s.ui}>
        <p className={s.bar}><span className={s.tag}>Prensa</span>{MOMENT[moment]} · {after} · {year}</p>
        {summary ? (
          <section className={s.outcome} role="status" aria-live="polite" data-press-summary>
            <p className={s.kicker}>El titular de mañana</p>
            <h1>«{summary.headline}»</h1>
            <p className={s.byline}>El jefe de {team}, en la sala de prensa</p>
            <ul className={s.fx}>
              <li data-tone={summary.board > 0 ? 'up' : summary.board < 0 ? 'down' : 'even'}>Directiva {signed(summary.board)}</li>
              <li data-tone={summary.followers >= 0 ? 'up' : 'down'}>Afición {summary.followers >= 0 ? '+' : '−'}{compact(Math.abs(summary.followers))} seguidores</li>
              {summary.morale.map(m => <li key={m.name} data-tone={m.delta > 0 ? 'up' : 'down'}>Ánimo de {m.name} {signed(m.delta)}</li>)}
              {summary.pique && <li data-tone="risk">Pique con {summary.pique}: se decide en el próximo Gran Premio</li>}
            </ul>
            <div className={s.foot}><button type="button" className={s.go} onClick={onDone}>Volver a la sede<ArrowRight size={16} aria-hidden="true" /></button></div>
          </section>
        ) : (
          <>
            <header className={s.head} key={index}>
              <p className={s.count} aria-label={`Pregunta ${index + 1} de ${questions.length}`}>
                {questions.map((_, i) => <i key={i} data-done={i < answers.length || undefined} data-now={i === index || undefined} aria-hidden="true" />)}
                <span>Pregunta {index + 1} de {questions.length}</span>
              </p>
              <p className={s.reporter}><Mic size={16} aria-hidden="true" /><b>{question.reporter.name}</b> · {question.reporter.outlet}</p>
              <h1>{question.text}</h1>
            </header>
            <div className={s.options} role="group" aria-label="Qué contestas" key={`r${index}`}>
              {question.answers.map(option => (
                <button key={option.tone} type="button" className={s.option} data-tone={option.tone} onClick={() => answer(option.tone)}>
                  <h2>{TONE_LABEL[option.tone]}</h2>
                  <q>{option.text}</q>
                  <ul className={s.fx}>{option.tags.map(tag => <li key={tag.text} data-tone={tag.tone}>{tag.text}</li>)}</ul>
                </button>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
