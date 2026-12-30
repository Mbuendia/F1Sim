import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Play } from '../icons';
import { calendarFor, DEFAULT_SEASON_YEAR, fastestLapPoint, SEASON_YEARS } from '../data/calendar';
import { driverSheetFor, lineupFor, teamFormFor } from '../data/seasons';
import { portraitsFor } from '../data/seasonPortraits';
import { TEAMS } from '../data/teams';
import { teamDifficulty } from '../simulation/Career';
import { initialLevel } from '../simulation/Facilities';
import { formatMoney, startBalance } from '../simulation/Finance';
import { premadePortrait, preloadPortraits } from '../renderer/carPortraitFiles';
import { preloadLoaderImages } from '../utils/carLoading';
import { nameProblem, PRINCIPAL_MAX } from '../utils/principal';
import { supportsWebGL } from './CarShowcase';
import { F1CarSilhouette } from './F1CarSilhouette';
import { Pips } from './Pips';
import s from './Screens.module.css';

/** Equipos ordenados del coche más rápido al más lento. */
const TEAM_ORDER = Object.values(TEAMS).sort((a, b) => b.carPerformance - a.carPerformance);

/** [TL2] Lo que dice la tarjeta de un equipo el año elegido: sus pilotos, su dificultad y su motor. */
export function teamCard(teamId: string, year: number): { drivers: string[]; names: string[]; difficulty: 'Baja' | 'Media' | 'Alta'; engine: string } {
  const lineup = lineupFor(year);
  const ids = Object.keys(lineup).filter(id => lineup[id] === teamId);
  return {
    drivers: ids.map(id => driverSheetFor(id, year)?.code ?? id), names: ids.map(id => driverSheetFor(id, year)?.lastName ?? id),
    difficulty: teamDifficulty(teamId, year), engine: teamFormFor(year)[teamId]?.engineManufacturer ?? TEAMS[teamId].engineManufacturer,
  };
}

/**
 * [T4.19] Partida nueva: se elige equipo, no piloto. Diez tarjetas con el coche (el modelo 3D con su librea, de
 * perfil), sus dos pilotos, el saldo inicial, el nivel de sus instalaciones y la dificultad; tu nombre como jefe de
 * equipo (obligatorio: da nombre a la partida) y «Empezar».
 */
export function NewCareerScreen({ onStart, onBack }: { onStart: (teamId: string, principal: string, startYear: number) => void; onBack: () => void }) {
  const [teamId, setTeamId] = useState('astonmartin');
  // [TL1] Año en que empieza la carrera: cada temporada tiene el calendario de su año.
  const [startYear, setStartYear] = useState<number>(DEFAULT_SEASON_YEAR);
  // [Móvil P2] Tu nombre: vacío no deja empezar, y lo dice al intentarlo.
  const [name, setName] = useState(''), [tried, setTried] = useState(false);
  const nameField = useRef<HTMLInputElement>(null), teamsRef = useRef<HTMLDivElement>(null);
  const problem = tried ? nameProblem(name) : null;
  const start = () => {
    if (nameProblem(name)) { setTried(true); nameField.current?.focus(); return; }
    onStart(teamId, name.trim(), startYear);
  };
  // El equipo elegido, a la vista al abrir: en el móvil está en la tercera fila y lo tapaba el pie.
  useLayoutEffect(() => { teamsRef.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' }); }, []);
  // Retratos de los diez coches; sin retrato, la silueta. [TL3] Cada año, con la librea de ese año.
  // [PW2, 10/12/2026] Los de serie van ya hechos dentro del juego (carPortraitFiles.ts):
  // - salen en el primer pintado y al cambiar de año, sin WebGL ni espera;
  // - al abrir la pantalla se precargan los de los cuatro años;
  // - si alguno no coincide (una livery cambiada sin rehacer los retratos), se hace en el momento con el 3D, como antes.
  const base = import.meta.env.BASE_URL;
  const jobs = useMemo(() => {
    const form = teamFormFor(startYear);
    return portraitsFor(startYear).map(job => ({ ...job, livery: form[job.id]?.livery, year: startYear }));
  }, [startYear]);
  const [made, setMade] = useState<Record<string, string>>({});
  const portraits = useMemo<Record<string, string>>(() => Object.fromEntries(jobs.map(job => [job.id, premadePortrait(job, base) ?? made[job.key] ?? ''])), [jobs, made, base]);
  // [PW2] Y la silueta de la carga del estudio, que sale justo después.
  useEffect(() => { preloadPortraits(base); preloadLoaderImages(base); }, [base]);
  useEffect(() => {
    const missing = jobs.filter(job => !premadePortrait(job, base));
    if (!missing.length || !supportsWebGL()) return;
    let cancelled = false;
    import('../renderer/carPortraits3d').then(async ({ buildCarPortraits, carPortrait }) => {
      await buildCarPortraits(missing, base);
      if (!cancelled) setMade(previous => ({ ...previous, ...Object.fromEntries(missing.map(job => [job.key, carPortrait(job.id, job.key) ?? ''])) }));
    }).catch(() => { /* sin modelo: se quedan las siluetas */ });
    return () => { cancelled = true; };
  }, [jobs, base]);
  const team = TEAMS[teamId];
  return (
    <div className={s.screen} style={{ ['--c' as string]: team.color }}>
      <header className={s.head}>
        <button type="button" className={`${s.button} ${s.ghost}`} onClick={onBack}><ArrowLeft size={16} aria-hidden="true" />Menú</button>
        <h1>Nueva carrera profesional · elige tu equipo</h1>
      </header>
      <div className={s.body}>
        <div className={s.teams} ref={teamsRef}>
          {TEAM_ORDER.map(option => {
            const card = teamCard(option.id, startYear), difficulty = card.difficulty;
            return (
              <button key={option.id} type="button" className={s.team} data-team={option.id} style={{ ['--c' as string]: option.color }}
                aria-pressed={teamId === option.id} onClick={() => setTeamId(option.id)}>
                <span className={s.teamName}>{option.shortName}</span>
                <span className={s.car}>
                  {portraits[option.id]
                    ? <img src={portraits[option.id]} alt={`Monoplaza de ${option.shortName}`} />
                    : <F1CarSilhouette teamColor={option.color} width={200} label={`Monoplaza de ${option.shortName}`} />}
                </span>
                <span className={s.kv}><span>Pilotos</span><b>{card.drivers.join(' · ')}</b></span>
                <span className={s.kv}><span>Motor</span><b>{card.engine}</b></span>
                <span className={s.kv}><span>Saldo inicial</span><b>{formatMoney(startBalance(option.id))}</b></span>
                <span className={s.kv}><span>Instalaciones</span><Pips level={initialLevel(option.id)} /></span>
                <span className={s.kv}><span>Dificultad</span><b className={difficulty === 'Alta' ? s.warn : undefined}>{difficulty}</b></span>
              </button>
            );
          })}
        </div>
        {/* [TL1] Año de inicio: cuatro botones (sin desplegable), cada uno con sus rondas y su reglamento. */}
        <fieldset className={s.years} aria-label="Temporada de inicio">
          <legend className={s.label}>Temporada de inicio</legend>
          <div className={s.yearList}>
            {SEASON_YEARS.map(year => (
              <label key={year} className={s.year} data-year={year}>
                <input type="radio" name="start-year" value={year} checked={startYear === year} onChange={() => setStartYear(year)} />
                <span className={s.yearNumber}>{year}{year === DEFAULT_SEASON_YEAR && <small>actual</small>}</span>
                <span className={s.yearNote}>{calendarFor(year).length} rondas · 6 sprints</span>
                <span className={s.yearNote}>{fastestLapPoint(year) ? 'Vuelta rápida: +1 punto' : 'Vuelta rápida: sin punto'}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <footer className={s.foot}>
        <span className={s.muted}>Diriges a los dos pilotos de <b style={{ color: '#fff' }}>{team.shortName}</b>: {teamCard(teamId, startYear).names.join(' y ')}, desde {startYear}.</span>
        <span className={s.spacer} />
        <label className={`${s.row} ${s.nameRow}`}>
          <span className={s.label}>Tu nombre como jefe de equipo</span>
          <input ref={nameField} className={s.field} value={name} maxLength={PRINCIPAL_MAX} placeholder="Por ejemplo, Alex Serra" autoComplete="off" required
            aria-invalid={problem ? true : undefined} aria-describedby={problem ? 'nombre-problema' : undefined}
            onChange={event => setName(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') start(); }} />
          {problem && <span id="nombre-problema" className={s.nameProblem} role="alert">{problem}</span>}
        </label>
        <button type="button" className={s.primary} onClick={start}><Play size={16} fill="#fff" aria-hidden="true" />Empezar</button>
      </footer>
    </div>
  );
}
