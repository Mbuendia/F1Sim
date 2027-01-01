import { useEffect, useState, type CSSProperties } from 'react';
import { ArrowLeft, Dices, Lock, PenLine, SkipForward } from '../icons';
import { UNLOCKS } from '../data/unlocks';
import { perkById } from '../simulation/Perks';
import { scoreFactor } from '../simulation/Unlocks';
import type { ChallengeStart } from '../simulation/Unlocks';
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
import { defaultIdentity, identityLook, identityProblems, IDENTITY } from '../data/teamIdentity';
import type { TeamIdentity } from '../data/teamIdentity';
import { ChallengeScene } from './ChallengeScene';
import s from './ChallengeStartScreen.module.css';

const YEAR = CHALLENGE_START_YEAR;
/** Equipos ordenados como acabaron el año anterior (los coches de 2023, del más rápido al más lento). */
const ORDER = Object.keys(TEAMS).sort((a, b) => (teamFormFor(YEAR)[b]?.carPerformance ?? 0) - (teamFormFor(YEAR)[a]?.carPerformance ?? 0));

/**
 * [MD1, 26/11/2026] Inicio del Desafío, en la sala de juntas de Blender (maqueta inicio-desafio): se elige el equipo con
 * sus pilotos y su coche de 2023, y la semilla de la partida (se escribe o sale con el dado). Siempre empieza en 2023.
 * La identidad del equipo (MD17) se suma a esta pantalla en su tarea. [MD2, 27/11/2026] El dosier enseña los objetivos
 * de la directiva para 2023 con ese equipo y esa semilla, y la confianza con la que se empieza. [MD9, 28/11/2026]
 * «Desbloqueos»: una ventaja inicial (o ninguna) y los retos que quieras, de lo desbloqueado en partidas anteriores; lo
 * bloqueado dice qué hace falta. [MD17, 29/11/2026] Tras firmar, el paso «Identidad»: nombre largo y corto y tres colores
 * para tu equipo, con el coche pintado con ellos; se puede saltar y entonces se queda el equipo original.
 */
const COLOR_LABELS = ['Principal', 'Secundario', 'Acento'];

export function ChallengeStartScreen({ onStart, onBack, initialSeed, unlocked = [], initialStep = 'equipo' }: { onStart: (teamId: string, seed: string, choice?: ChallengeStart, identity?: TeamIdentity) => void; onBack: () => void; initialSeed?: string; unlocked?: string[]; initialStep?: 'equipo' | 'identidad' }) {
  const [step, setStep] = useState<'equipo' | 'identidad'>(initialStep);
  const [identity, setIdentity] = useState<TeamIdentity | null>(null);
  const [perk, setPerk] = useState<string | undefined>(undefined);
  const [retos, setRetos] = useState<string[]>([]);
  const toggleReto = (id: string) => setRetos(list => (list.includes(id) ? list.filter(x => x !== id) : [...list, id]));
  const choice: ChallengeStart | undefined = perk || retos.length ? { ...(perk ? { perk } : {}), ...(retos.length ? { retos } : {}) } : undefined;
  const factor = scoreFactor(choice);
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

  // [MD17] El coche con tus colores (el retrato 3D se rehace al cambiarlos, con una pausa corta).
  const shown = identity ?? defaultIdentity(teamId, YEAR, teamFormFor(YEAR)[teamId]?.livery);
  const [preview, setPreview] = useState('');
  const colorKey = shown.colors.join('');
  useEffect(() => {
    if (step !== 'identidad' || !supportsWebGL()) return;
    let cancelled = false;
    const lineup = lineupFor(YEAR), first = Object.keys(lineup).find(d => lineup[d] === teamId);
    const job = { id: teamId, number: (first && driverSheetFor(first, YEAR)?.number) || 1, key: `${teamId}-identidad-${colorKey}`, livery: identityLook(shown, teamId, YEAR, teamFormFor(YEAR)[teamId]?.livery?.sponsors ?? []).livery, year: YEAR };
    const timer = setTimeout(() => {
      import('../renderer/carPortraits3d').then(async ({ buildCarPortraits, carPortrait }) => {
        await buildCarPortraits([job], import.meta.env.BASE_URL);
        if (!cancelled) setPreview(carPortrait(job.id, job.key) ?? '');
      }).catch(() => { /* sin modelo: la silueta */ });
    }, 350);
    return () => { cancelled = true; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, teamId, colorKey]);
  const problems = identityProblems(shown, teamId);
  const edit = (patch: Partial<TeamIdentity>) => setIdentity({ ...shown, ...patch });
  const setColor = (i: number, color: string) => edit({ colors: shown.colors.map((c, j) => (j === i ? color.toUpperCase() : c)) as TeamIdentity['colors'] });

  const team = TEAMS[teamId], card = teamCard(teamId, YEAR);
  const goals = seasonGoals(challengeSeedNumber(valid ? seed : ''), YEAR, teamId, teamFormFor(YEAR), calendarFor(YEAR).length);
  const place = ORDER.indexOf(teamId) + 1;
  const base = import.meta.env.BASE_URL ?? '/';
  return (
    <div className={s.screen} style={{ ['--c' as string]: team.color, ['--escena' as string]: `url("${base}desafio/juntas.webp")` } as CSSProperties}>
      {/* [MD20] Su escena con capas. */}
      <div className={s.stage} aria-hidden="true"><ChallengeScene scene="juntas" /></div>
      <div className={s.ui}>
        <header className={s.top}>
          <button type="button" className={s.back} onClick={onBack}><ArrowLeft size={16} aria-hidden="true" />Menú</button>
          <p className={s.kicker}>Desafío · empieza en {YEAR}</p>
        </header>

        {step === 'equipo' ? <>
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
          <details className={s.unlocks} open={unlocked.length > 0 || undefined}>
            <summary>Desbloqueos · {unlocked.length} de {UNLOCKS.length}{factor > 1 && <em>Puntuación ×{factor.toLocaleString('es-ES', { maximumFractionDigits: 2 })}</em>}</summary>
            {(['ventaja', 'reto'] as const).map(kind => (
              <fieldset key={kind} className={s.unlockGroup}>
                <legend>{kind === 'ventaja' ? 'Ventaja inicial · elige una' : 'Retos · los que quieras'}</legend>
                {UNLOCKS.filter(u => u.kind === kind).map(u => {
                  const open = unlocked.includes(u.id), on = kind === 'ventaja' ? perk === u.id : retos.includes(u.id);
                  return (
                    <button key={u.id} type="button" className={s.unlock} data-unlock={u.id} data-kind={kind} data-locked={!open || undefined} disabled={!open} aria-pressed={open ? on : undefined}
                      title={open ? u.text : u.how} onClick={() => (kind === 'ventaja' ? setPerk(on ? undefined : u.id) : toggleReto(u.id))}>
                      <b>{!open && <Lock size={12} aria-hidden="true" />}{u.name}{u.bonus ? <i>{`+${Math.round(u.bonus * 100)} %`}</i> : null}</b>
                      <small>{open ? u.perks.map(id => perkById(id)?.lines[0]).filter(Boolean).join(' · ') : u.how}</small>
                    </button>
                  );
                })}
              </fieldset>
            ))}
          </details>
          <div className={s.seed}>
            <label htmlFor="desafio-semilla">Semilla de la partida</label>
            <div className={s.seedRow}>
              <input id="desafio-semilla" value={seed} spellCheck={false} autoComplete="off" maxLength={24} aria-invalid={!valid || undefined}
                onChange={event => setSeed(event.target.value.toUpperCase())} />
              <button type="button" className={s.dice} onClick={() => setSeed(randomSeed())} aria-label="Otra semilla al azar"><Dices size={20} aria-hidden="true" /></button>
            </div>
            <small className={s.seedNote}>{valid ? 'La misma semilla y las mismas decisiones cuentan la misma historia.' : 'Letras y números, de 3 a 24, con guiones si quieres.'}</small>
          </div>
          <div className={s.foot}>
            <button type="button" className={s.go} disabled={!valid} data-sign onClick={() => { setIdentity(null); setStep('identidad'); }}>
              <PenLine size={18} aria-hidden="true" />Firmar · Empezar {YEAR}
            </button>
          </div>
        </aside>
        </> : <>
        <section className={s.pick} aria-labelledby="desafio-identidad" data-identity-preview>
          <h1 id="desafio-identidad" className={s.title}>Tu equipo</h1>
          <p className={s.lead}>Ponle nombre y colores. Sigue siendo {seasonTeamName(teamId, YEAR)}: los mismos pilotos, el mismo coche y el mismo dinero. Si lo saltas, se queda como está.</p>
          <div className={s.identityShow} style={{ ['--c1' as string]: shown.colors[0], ['--c2' as string]: shown.colors[1], ['--c3' as string]: shown.colors[2] } as CSSProperties}>
            <span className={s.identityCar}>{preview ? <img src={preview} alt={`El coche de ${shown.name || 'tu equipo'} con tus colores`} /> : <F1CarSilhouette teamColor={shown.colors[0]} width={320} label={`El coche de ${shown.name || 'tu equipo'}`} />}</span>
            <b className={s.identityName}>{shown.name || 'Sin nombre'}</b>
            <span className={s.identityStripes} aria-hidden="true"><i /><i /><i /></span>
            <small className={s.identityShort}>{shown.shortName || '—'} · en tablas y prensa</small>
          </div>
        </section>

        <aside className={s.dossier} aria-label="Identidad del equipo" style={{ ['--c' as string]: shown.colors[0] } as CSSProperties}>
          <p className={s.dossierStamp}>Identidad · {YEAR}</p>
          <button type="button" className={s.identityBack} onClick={() => setStep('equipo')}><ArrowLeft size={14} aria-hidden="true" />Volver al contrato</button>
          <div className={s.identityField}>
            <label htmlFor="identidad-nombre">Nombre largo <small>hasta {IDENTITY.NAME_MAX}</small></label>
            <input id="identidad-nombre" value={shown.name} maxLength={IDENTITY.NAME_MAX} autoComplete="off" spellCheck={false} onChange={event => edit({ name: event.target.value })} />
          </div>
          <div className={s.identityField}>
            <label htmlFor="identidad-corto">Nombre corto <small>hasta {IDENTITY.SHORT_MAX}</small></label>
            <input id="identidad-corto" value={shown.shortName} maxLength={IDENTITY.SHORT_MAX} autoComplete="off" spellCheck={false} onChange={event => edit({ shortName: event.target.value })} />
          </div>
          <fieldset className={s.identityColors}>
            <legend>Colores</legend>
            {shown.colors.map((color, i) => (
              <label key={i} className={s.identityColor}>
                <input type="color" value={color.toLowerCase()} onChange={event => setColor(i, event.target.value)} aria-label={`Color ${COLOR_LABELS[i].toLowerCase()}`} />
                <span>{COLOR_LABELS[i]}<small>{color}</small></span>
              </label>
            ))}
          </fieldset>
          {problems.length > 0 && <ul className={s.identityProblems} role="alert">{problems.map(problem => <li key={problem}>{problem}</li>)}</ul>}
          <div className={s.foot}>
            <button type="button" className={s.go} disabled={problems.length > 0} data-identity-go onClick={() => onStart(teamId, normalizeSeed(seed), choice, identity ?? undefined)}>
              <PenLine size={18} aria-hidden="true" />Empezar con este nombre
            </button>
            <button type="button" className={s.identitySkip} data-identity-skip onClick={() => onStart(teamId, normalizeSeed(seed), choice)}>
              <SkipForward size={16} aria-hidden="true" />Saltar · seguir como {team.shortName}
            </button>
          </div>
        </aside>
        </>}
      </div>
    </div>
  );
}
