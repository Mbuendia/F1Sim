import { useEffect, useState, type CSSProperties } from 'react';
import { ArrowLeft, Dices, PenLine } from 'lucide-react';
import { calendarFor, SEASON_YEARS } from '../data/calendar';
import { DRIVERS } from '../data/drivers';
import { driverSheetFor, lineupFor, seasonTeamName, teamFormFor } from '../data/seasons';
import { TEAMS } from '../data/teams';
import { CHALLENGE_START_YEAR, challengeSeedNumber, isValidSeed, normalizeSeed, randomSeed } from '../simulation/Challenge';
import { goalText, seasonGoals } from '../simulation/ChallengeBoard';
import { BOARD } from '../simulation/Board';
import { TrustBars } from './ChallengeBoardPanel';
import { formatMoney, startBalance } from '../simulation/Finance';
import { supportsWebGL } from './CarShowcase';
import { F1CarSilhouette } from './F1CarSilhouette';
import { teamCard } from './NewCareerScreen';
import s from './ChallengeStartScreen.module.css';

const YEAR = CHALLENGE_START_YEAR;
/** Equipos ordenados como acabaron el año anterior (los coches de 2023, del más rápido al más lento). */
const ORDER = Object.keys(TEAMS).sort((a, b) => (teamFormFor(YEAR)[b]?.carPerformance ?? 0) - (teamFormFor(YEAR)[a]?.carPerformance ?? 0));

/**
 * [MD1, 26/11/2026] Inicio del Desafío, en la sala de juntas de Blender (maqueta inicio-desafio): se elige el equipo con
 * sus pilotos y su coche de 2023, y la semilla de la partida (se escribe o sale con el dado). Siempre empieza en 2023.
 * La identidad del equipo (MD17) se suma a esta pantalla en su tarea. [MD2, 27/11/2026] El dosier enseña los objetivos
 * de la directiva para 2023 con ese equipo y esa semilla, y la confianza con la que se empieza.
 */
export function ChallengeStartScreen({ onStart, onBack, initialSeed }: { onStart: (teamId: string, seed: string) => void; onBack: () => void; initialSeed?: string }) {
  const [teamId, setTeamId] = useState(ORDER[Math.floor(ORDER.length / 2)] ?? 'williams');
  const [seed, setSeed] = useState(() => initialSeed ?? randomSeed());
  const valid = isValidSeed(seed);
  // Los retratos 3D de los coches de 2023, como en la partida nueva; sin WebGL, las siluetas.
  const [portraits, setPortraits] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!supportsWebGL()) return;
    let cancelled = false;
    const form = teamFormFor(YEAR), lineup = lineupFor(YEAR);
    const jobs = ORDER.map(id => {
      const first = Object.keys(lineup).find(d => lineup[d] === id);
      return { id, number: (first && driverSheetFor(first, YEAR)?.number) || (DRIVERS[TEAMS[id].drivers[0]]?.number ?? 1), key: `${id}-${YEAR}`, livery: form[id]?.livery, year: YEAR };
    });
    import('../renderer/carPortraits3d').then(async ({ buildCarPortraits, carPortrait }) => {
      await buildCarPortraits(jobs, import.meta.env.BASE_URL);
      if (!cancelled) setPortraits(Object.fromEntries(jobs.map(job => [job.id, carPortrait(job.id, job.key) ?? ''])));
    }).catch(() => { /* sin modelo: se quedan las siluetas */ });
    return () => { cancelled = true; };
  }, []);

  const team = TEAMS[teamId], card = teamCard(teamId, YEAR);
  const goals = seasonGoals(challengeSeedNumber(valid ? seed : ''), YEAR, teamId, teamFormFor(YEAR), calendarFor(YEAR).length);
  const place = ORDER.indexOf(teamId) + 1;
  const base = import.meta.env.BASE_URL ?? '/';
  return (
    <div className={s.screen} style={{ ['--c' as string]: team.color, ['--escena' as string]: `url("${base}desafio/juntas.webp")` } as CSSProperties}>
      <div className={s.stage} aria-hidden="true" />
      <div className={s.ui}>
        <header className={s.top}>
          <button type="button" className={s.back} onClick={onBack}><ArrowLeft size={16} aria-hidden="true" />Menú</button>
          <p className={s.kicker}>Desafío · empieza en {YEAR}</p>
        </header>

        <section className={s.pick} aria-labelledby="desafio-equipo">
          <h1 id="desafio-equipo" className={s.title}>Elige tu equipo</h1>
          <p className={s.lead}>Diriges uno de los diez equipos de la parrilla de {YEAR}, con sus pilotos, su coche y su dinero. Lo que pase después lo escribe la partida.</p>
          <div className={s.teams} role="radiogroup" aria-label={`Equipos de ${YEAR}`}>
            {ORDER.map(id => {
              const option = TEAMS[id], info = teamCard(id, YEAR);
              return (
                <button key={id} type="button" role="radio" aria-checked={id === teamId} aria-label={`${option.name} · ${info.names.join(' y ')}`}
                  className={s.team} data-team={id} style={{ ['--c' as string]: option.color } as CSSProperties} onClick={() => setTeamId(id)}>
                  <span className={s.teamCar}>
                    {portraits[id] ? <img src={portraits[id]} alt="" /> : <F1CarSilhouette teamColor={option.color} width={150} label="" />}
                  </span>
                  <b className={s.teamName}>{seasonTeamName(id, YEAR) ?? option.shortName}</b>
                  <small className={s.teamDrivers}>{info.drivers.join(' · ')}</small>
                </button>
              );
            })}
          </div>
        </section>

        <aside className={s.dossier} aria-label="Tu partida">
          <p className={s.dossierStamp}>Contrato · {YEAR}</p>
          <h2 className={s.dossierTeam}>{seasonTeamName(teamId, YEAR) ?? team.name}</h2>
          <dl className={s.facts}>
            <div><dt>Pilotos</dt><dd>{card.names.join(' y ')}</dd></div>
            <div><dt>Motor</dt><dd>{card.engine}</dd></div>
            <div><dt>Coche</dt><dd>{place}.º de la parrilla</dd></div>
            <div><dt>Saldo</dt><dd>{formatMoney(startBalance(teamId))}</dd></div>
            <div><dt>Dificultad</dt><dd data-hard={card.difficulty === 'Alta' || undefined}>{card.difficulty}</dd></div>
          </dl>
          <section className={s.goals} aria-labelledby="desafio-objetivos">
            <h3 id="desafio-objetivos">Objetivos de la directiva · {YEAR}</h3>
            <ul>
              {goals.map(goal => { const text = goalText(goal); return (
                <li key={goal.kind} data-goal={goal.kind}><span>{text.label}<small>{text.detail.split(' · ').slice(1).join(' · ')}</small></span><b data-required={goal.required || undefined}>{goal.required ? 'Obligatorio' : 'Deseable'}</b></li>
              ); })}
            </ul>
            <p className={s.trust}>Confianza <TrustBars confidence={BOARD.START} /><em>Dos temporadas de margen</em></p>
          </section>
          <ol className={s.road} aria-label="Las temporadas">
            {SEASON_YEARS.map(year => <li key={year} data-first={year === YEAR || undefined}><b>{year}</b><small>{calendarFor(year).length} rondas</small></li>)}
            <li className={s.roadInfinity}><b aria-hidden="true">∞</b><small>sin fin</small></li>
          </ol>
          <div className={s.seed}>
            <label htmlFor="desafio-semilla">Semilla de la partida</label>
            <div className={s.seedRow}>
              <input id="desafio-semilla" value={seed} spellCheck={false} autoComplete="off" maxLength={24} aria-invalid={!valid || undefined}
                onChange={event => setSeed(event.target.value.toUpperCase())} />
              <button type="button" className={s.dice} onClick={() => setSeed(randomSeed())} aria-label="Otra semilla al azar"><Dices size={20} aria-hidden="true" /></button>
            </div>
            <small className={s.seedNote}>{valid ? 'La misma semilla y las mismas decisiones cuentan la misma historia.' : 'Letras y números, de 3 a 24, con guiones si quieres.'}</small>
          </div>
          <button type="button" className={s.go} disabled={!valid} onClick={() => onStart(teamId, normalizeSeed(seed))}>
            <PenLine size={18} aria-hidden="true" />Firmar · Empezar {YEAR}
          </button>
        </aside>
      </div>
    </div>
  );
}
