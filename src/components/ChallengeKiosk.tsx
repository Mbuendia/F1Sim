import { useState } from 'react';
import { Newspaper } from 'lucide-react';
import { kioskHeadlines } from '../simulation/Newspaper';
import type { NewsIssue } from '../simulation/Newspaper';
import m from './Management.module.css';
import s from './ChallengeKiosk.module.css';

/**
 * [MD21, 30/11/2026] El quiosco de la sede del Desafío: los últimos titulares (portadas de El Pit Diario, la crónica y
 * las ruedas de prensa), del más nuevo al más viejo, y la hemeroteca con las portadas guardadas para volver a abrirlas.
 */
export function ChallengeKiosk({ issues, chronicle, press, onOpen }: {
  issues: NewsIssue[]; chronicle: { year: number; round?: number; title: string }[]; press: { year: number; round: number; headline: string }[];
  onOpen: (issueId: string) => void;
}) {
  const [archive, setArchive] = useState(false);
  const headlines = kioskHeadlines(issues, chronicle, press);
  if (!headlines.length) return null;
  return (
    <section className={`${m.card} ${m.stack}`} aria-label="Quiosco" data-kiosk>
      <span className={m.label}><Newspaper size={16} aria-hidden="true" /> Quiosco · El Pit Diario</span>
      <ul className={s.list}>
        {headlines.map(item => (
          <li key={item.text}>
            {item.issue
              ? <button type="button" className={s.link} onClick={() => onOpen(item.issue!)} data-kiosk-issue={item.issue}>{item.text}</button>
              : <span>{item.text}</span>}
            <small>{item.year}</small>
          </li>
        ))}
      </ul>
      {issues.length > 0 && (
        <button type="button" className={m.button} onClick={() => setArchive(open => !open)} aria-expanded={archive} data-archive>
          Hemeroteca · {issues.length} {issues.length === 1 ? 'portada' : 'portadas'}
        </button>
      )}
      {archive && (
        <ol className={s.archive} reversed>
          {[...issues].reverse().map(issue => (
            <li key={issue.id}><button type="button" className={s.link} onClick={() => onOpen(issue.id)}>N.º {issue.number} · {issue.year} · {issue.headline}</button></li>
          ))}
        </ol>
      )}
    </section>
  );
}
