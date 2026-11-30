import { useState, type CSSProperties } from 'react';
import { ArrowLeft, Download } from 'lucide-react';
import { chronicleByYear, chronicleText, roundLabel } from '../simulation/Chronicle';
import type { ChronicleEntry } from '../simulation/Chronicle';
import type { ChallengeTopEntry } from '../simulation/Unlocks';
import s from './ChallengeChronicle.module.css';
import { ChallengeScene } from './ChallengeScene';

/** Una partida para leer su crónica: la que se juega o una del historial. */
export interface ChronicleGame { seed: string; team: string; from: number; to: number; score?: number; seasons?: number; chronicle: ChronicleEntry[]; live?: boolean }

/** [MD8] Guarda la crónica como archivo de texto (lo descarga el navegador; no se sube a ningún sitio). */
export function downloadChronicle(game: ChronicleGame): void {
  const blob = new Blob([chronicleText(game)], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `cronica-${game.seed.toLowerCase()}.txt`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** [MD8] La crónica por años: el titular de cada año y sus hitos, con la ronda en que pasaron. */
export function ChronicleList({ chronicle, compact = false }: { chronicle: ChronicleEntry[]; compact?: boolean }) {
  const years = chronicleByYear(chronicle);
  if (!years.length) return <p className={s.empty}>Todavía no ha pasado nada digno de contarse. Dale tiempo.</p>;
  return (
    <ol className={s.years} data-compact={compact || undefined}>
      {years.map(year => (
        <li key={year.year} className={s.year} data-year={year.year}>
          <h4><time>{year.year}</time><span>{year.headline.title}</span></h4>
          <ol className={s.entries}>
            {year.entries.map(entry => (
              <li key={entry.id} className={s.entry} data-kind={entry.kind} data-headline={entry === year.headline || undefined}>
                <small>{roundLabel(entry)}</small>
                <b>{entry.title}</b>
                <span>{entry.text}</span>
              </li>
            ))}
          </ol>
        </li>
      ))}
    </ol>
  );
}

const span = (g: ChronicleGame) => (g.from === g.to ? String(g.from) : `${g.from} – ${g.to}`);

/**
 * [MD8, 27/11/2026] «Tu crónica» a pantalla completa, en la sala de prensa: la de la partida en curso (desde la sede) o,
 * desde el menú, las partidas anteriores con la lista a un lado. Se puede guardar como archivo de texto.
 */
export function ChallengeChronicleScreen({ games, title = 'Tu crónica', backLabel = 'Volver a la sede', onBack, top = [] }: { games: ChronicleGame[]; title?: string; backLabel?: string; onBack: () => void; /** [MD9] Las mejores partidas, de más a menos puntos. */ top?: ChallengeTopEntry[] }) {
  const [index, setIndex] = useState(0);
  const game = games[Math.min(index, games.length - 1)];
  const base = import.meta.env.BASE_URL ?? '/';
  return (
    <div className={s.screen} style={{ ['--escena' as string]: `url("${base}desafio/prensa.webp")` } as CSSProperties}>
      {/* [MD20] La sala de prensa con sus capas (la crónica es lectura: sin 3D). */}
      <div className={s.stage} aria-hidden="true"><ChallengeScene scene="prensa" layersOnly /></div>
      <main className={s.ui} data-list={games.length > 1 || top.length > 0 || undefined}>
        <div className={s.bar}>
          <button type="button" className={s.ghost} onClick={onBack}><ArrowLeft size={16} aria-hidden="true" />{backLabel}</button>
          <span className={s.tag}>{title}</span>
          <span className={s.spacer} />
          {game && <button type="button" className={s.primary} onClick={() => downloadChronicle(game)} data-save><Download size={16} aria-hidden="true" />Guardar la crónica</button>}
        </div>
        {(games.length > 1 || top.length > 0) && (
        <div className={s.side}>
        {top.length > 0 && (
          <section className={s.top} aria-labelledby="mejores-partidas">
            <h2 id="mejores-partidas">Mejores partidas</h2>
            <ol>
              {top.map((g, i) => (
                <li key={`${g.seed}-${g.score}-${i}`} data-top={i + 1}>
                  <span className={s.place}>{i + 1}</span>
                  <span><b>{g.score.toLocaleString('es-ES')} puntos</b><small>{`${g.team} · ${g.from === g.to ? g.from : `${g.from} – ${g.to}`} · ${g.seasons === 1 ? '1 temporada' : `${g.seasons} temporadas`}${g.retos?.length ? ' · con retos' : ''}`}</small><small>{g.seed}</small></span>
                </li>
              ))}
            </ol>
          </section>
        )}
        {games.length > 1 && (
          <ul className={s.games} aria-label="Partidas anteriores">
            {games.map((g, i) => (
              <li key={`${g.seed}-${g.to}-${i}`}>
                <button type="button" aria-pressed={i === index} onClick={() => setIndex(i)} data-game={i}>
                  <b>{g.team}</b>
                  <span>{span(g)} · {g.seed}</span>
                  {g.score !== undefined && <small>{g.score.toLocaleString('es-ES')} puntos{g.seasons ? ` · ${g.seasons === 1 ? '1 temporada' : `${g.seasons} temporadas`}` : ''}</small>}
                </button>
              </li>
            ))}
          </ul>
        )}
        </div>
        )}
        {game ? (
          <article className={s.paper} aria-live="polite">
            <header>
              <p className={s.kicker}>Desafío {game.seed} · {span(game)}{game.live ? ' · en curso' : ''}</p>
              <h1>{game.team}</h1>
              <p className={s.sub}>{game.chronicle.length === 1 ? 'Un hito' : `${game.chronicle.length} hitos`}{game.score !== undefined ? ` · ${game.score.toLocaleString('es-ES')} puntos` : ''}</p>
            </header>
            <ChronicleList chronicle={game.chronicle} />
          </article>
        ) : <p className={s.empty}>Aún no has acabado ninguna partida del Desafío.</p>}
      </main>
    </div>
  );
}
