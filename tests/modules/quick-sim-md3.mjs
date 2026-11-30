// MD3 — Correr o simular cada ronda (Sprint 17). Contrato aprobado por el usuario el 27/11/2026 («Sí, adelante»):
//  1. Simular una ronda tarda menos de 1 s y da un resultado completo y válido: 20 pilotos, posiciones únicas,
//     abandonos marcados y los puntos del año (con la vuelta rápida en 2023).
//  2. La misma semilla da el mismo resultado y otra semilla, otro.
//  3. Creíble en 200 carreras: el coche más rápido gana más que nadie pero no siempre, la media de puesto sigue el orden
//     de los coches, abandonos entre el 3 % y el 15 %, alguno de la mitad de abajo puntúa a veces y con lluvia hay más
//     mezcla.
//  4. Una ronda simulada deja campeonato, dinero, junta, objetivos de MD2 y componentes como una corrida con ese
//     resultado; una ronda sprint suma el sprint y el Gran Premio.
//  5. La carrera profesional no cambia: sin simulación rápida, y auto-race-v8 pasa sin cambios.
//  6. El botón «Simular en segundos» del Desafío, con capturas en escritorio y en móvil, y prueba en el juego.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, existsSync, statSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

export default async function run({ server, assert, test }) {
  const Q = await server.ssrLoadModule('/src/simulation/QuickSim.ts');
  const C = await server.ssrLoadModule('/src/simulation/Challenge.ts');
  const B = await server.ssrLoadModule('/src/simulation/ChallengeBoard.ts');
  const S = await server.ssrLoadModule('/src/simulation/Season.ts');
  const { rosterOf } = await server.ssrLoadModule('/src/simulation/Contracts.ts');
  const { baseAttributes } = await server.ssrLoadModule('/src/simulation/DriverDevelopment.ts');
  const { teamFormFor } = await server.ssrLoadModule('/src/data/seasons.ts');
  const { TEAMS } = await server.ssrLoadModule('/src/data/teams.ts');
  const { balanceOf } = await server.ssrLoadModule('/src/simulation/Finance.ts');
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const SEED = 'BRV-7Q2-PALOMA';

  const fresh = C.newChallenge('williams', SEED);
  const drivers = Object.values(rosterOf(fresh.career.management.contracts));
  const carsFor = year => Q.quickCars(drivers, baseAttributes, teamFormFor(year), () => 0);
  const race = (year, seed, extra = {}) => Q.quickRace({ cars: carsFor(year), seed, format: 'gp', totalLaps: 57, lapLengthMeters: 5412, rain: false, teamName: id => TEAMS[id].name, ...extra });

  await test('MD3.1: rápida y completa', () => {
    const t0 = performance.now();
    const r = race(2023, 42);
    const ms = performance.now() - t0;
    const positions = r.rows.filter(row => row.position !== null).map(row => row.position);
    const valid = r.rows.length === 20 && new Set(r.rows.map(row => row.driverCode)).size === 20 && new Set(positions).size === positions.length
      && positions.every((p, i) => p === i + 1) && r.status === 'final' && r.rows.slice(0, 10).map(row => row.points).join() === '25,18,15,12,10,8,6,4,2,1';
    // Abandonos marcados: en muchas semillas hay alguno, sin posición o detrás, y sin puntos si no acaba clasificado.
    const withDnf = Array.from({ length: 50 }, (_, i) => race(2023, 1000 + i)).find(x => x.rows.some(row => row.retired));
    const dnfOk = Boolean(withDnf) && withDnf.rows.filter(row => row.retired).every(row => row.status === 'NC' ? row.points === 0 && row.position === null : row.position > withDnf.rows.filter(x => !x.retired).length);
    // La vuelta rápida suma en 2023 al pasar por la liquidación (withFastestLapPoint) y no en 2025.
    const fl = S.withFastestLapPoint(r, 'gp', 2023), fl25 = S.withFastestLapPoint(r, 'gp', 2025);
    const flRow = r.rows.find(row => row.driverName === r.fastestLap?.driverName);
    const flOk = Boolean(r.fastestLap) && (flRow.position > 10 || fl.rows.reduce((s, x) => s + x.points, 0) === 102) && same(fl25.rows, r.rows);
    const sprint = Q.quickRace({ cars: carsFor(2023), seed: 7, format: 'sprint', totalLaps: 19, lapLengthMeters: 5412, rain: false, teamName: id => TEAMS[id].name });
    const sprintOk = sprint.rows.slice(0, 8).map(row => row.points).join() === '8,7,6,5,4,3,2,1';
    assert(ms < 1000 && valid && dnfOk && flOk && sprintOk, 'MD3: simular una ronda tarda menos de 1 s y da un resultado completo: 20 pilotos, posiciones únicas, abandonos marcados y los puntos del año (vuelta rápida en 2023, sprint con su tabla)',
      JSON.stringify({ ms: Math.round(ms * 100) / 100, valid, dnfOk, flOk, sprintOk }));
  });

  await test('MD3.2: la semilla', () => {
    const a = race(2023, 99), b = race(2023, 99), c = race(2023, 100);
    const seeded = C.challengeSeed(SEED, 'carrera-2023-1-gp') === C.challengeSeed(SEED, 'carrera-2023-1-gp');
    assert(same(a, b) && !same(a.rows, c.rows) && seeded, 'MD3: la misma semilla da el mismo resultado y otra semilla, otro', JSON.stringify({ same: same(a, b), differs: !same(a.rows, c.rows) }));
  });

  await test('MD3.3: creíble en 200 carreras', () => {
    const stats = (year, rain) => {
      const form = teamFormFor(year), order = Object.keys(TEAMS).sort((x, y) => form[y].carPerformance - form[x].carPerformance);
      const wins = {}, sum = {}; let dnf = 0, rows = 0, lowPoints = 0, winners = new Set();
      for (let s = 1; s <= 200; s++) {
        const r = race(year, s * 7919, { rain });
        wins[r.rows[0].teamId] = (wins[r.rows[0].teamId] ?? 0) + 1; winners.add(r.rows[0].teamId);
        for (const row of r.rows) { sum[row.teamId] = (sum[row.teamId] ?? 0) + (row.position ?? 21); rows++; if (row.retired) dnf++; }
        if (r.rows.some(row => row.points > 0 && order.indexOf(row.teamId) >= 5)) lowPoints++;
      }
      const avg = order.map(id => sum[id] / 400);
      // Correlación de rangos entre el orden de los coches y la media de puesto.
      const ranks = [...avg.keys()].sort((x, y) => avg[x] - avg[y]);
      const rho = 1 - 6 * ranks.reduce((s, r, i) => s + (r - i) ** 2, 0) / (10 * 99);
      return { top: wins[order[0]] ?? 0, maxOther: Math.max(0, ...order.slice(1).map(id => wins[id] ?? 0)), dnfPct: 100 * dnf / rows, lowPoints, rho, winners: winners.size };
    };
    const dry = stats(2025, false), wet = stats(2025, true), y23 = stats(2023, false);
    const ok = dry.top > dry.maxOther && dry.top < 200 && y23.top < 200 && dry.rho > 0.8 && dry.dnfPct >= 3 && dry.dnfPct <= 15 && wet.dnfPct <= 15
      && dry.lowPoints > 0 && wet.winners >= dry.winners && wet.top < dry.top;
    assert(ok, 'MD3: en 200 carreras el coche más rápido gana más que nadie pero no siempre, la media de puesto sigue el orden de los coches, abandonan entre el 3 % y el 15 %, alguno de la mitad de abajo puntúa a veces y con lluvia hay más mezcla',
      JSON.stringify({ dry, wet, y23 }));
  });

  await test('MD3.4: cuenta igual que una ronda corrida', () => {
    const career = { championship: fresh.career.championship, components: fresh.career.components, program: fresh.career.program, archive: [], season: fresh.career.season, management: fresh.career.management };
    const round = S.nextRound(career.championship, career.season);
    const result = race(2023, C.challengeSeed(SEED, `carrera-2023-${round.round}-gp`));
    const settled = S.settleRace(career, { counts: true, id: 'sim_1', circuitId: round.circuitId, result, format: 'gp', raceKm: 300, playerCodes: [] });
    const team = 'williams', mine = result.rows.filter(row => row.teamId === team).reduce((s, row) => s + row.points, 0);
    const champOk = settled.championship.races.length === 1 && settled.championship.races[0].rows.length === 20;
    const moneyOk = balanceOf(settled.management.finance, team) !== balanceOf(career.management.finance, team);
    const boardOk = settled.management.board.history.length > 0 || settled.management.board.confidence === career.management.board.confidence;
    const goals = C.challengeGoals(SEED, settled.season, team).map(goal => B.goalProgress(goal, { teamId: team, championship: settled.championship, finance: settled.management.finance, program: settled.program, rounds: S.seasonRounds(settled.season), roundsDone: 1 }));
    const goalsOk = goals[0].value === `Vas ${B.constructorsPlace(settled.championship, team)}.º`;
    const kmOk = JSON.stringify(settled.components) !== JSON.stringify(career.components);
    // Ronda sprint: el sprint deja el fin de semana a medias y el Gran Premio lo cierra; suman los dos.
    const sprintRound = S.seasonCalendar(career.season).find(r => r.sprint);
    const atSprint = { ...career, championship: { version: 1, races: [] }, season: { ...career.season, skipped: S.seasonCalendar(career.season).filter(r => r.round < sprintRound.round).map(r => r.round) } };
    const sprint = Q.quickRace({ cars: carsFor(2023), seed: 5, format: 'sprint', totalLaps: 19, lapLengthMeters: 5412, rain: false, teamName: id => TEAMS[id].name });
    const s1 = S.settleRace(atSprint, { counts: true, id: 's', circuitId: sprintRound.circuitId, result: sprint, format: 'sprint', raceKm: 100, playerCodes: [] });
    const s2 = S.settleRace(s1, { counts: true, id: 'g', circuitId: sprintRound.circuitId, result: race(2023, 6), format: 'gp', raceKm: 300, playerCodes: [] });
    const sprintOk = s1.season.weekend?.round === sprintRound.round && s2.championship.races.map(r => r.format).join() === 'sprint,gp' && !s2.season.weekend;
    const app = src('src/App.tsx');
    const wired = /const handleQuickSimulate = useCallback/.test(app) && /quickRace\(/.test(app) && /settleRace\(career, \{ counts: true, id, circuitId: round\.circuitId, result: gp\.result/.test(app) && /applyCareer\(settled\)/.test(app);
    assert(champOk && moneyOk && boardOk && goalsOk && kmOk && sprintOk && wired, 'MD3: una ronda simulada se liquida como una corrida (campeonato, dinero, junta, objetivos de MD2 y componentes) y una ronda sprint suma el sprint y el Gran Premio',
      JSON.stringify({ champOk, moneyOk, boardOk, goalsOk, kmOk, sprintOk, wired, mine }));
  });

  await test('MD3.5: la carrera profesional no cambia', async () => {
    const app = src('src/App.tsx');
    const gated = /challenge && !challenge\.over \? \{ onQuickSimulate: handleQuickSimulate \} : \{ onSimulate: handleSimulateRound \}/.test(app)
      && /onQuick=\{challenge && !challenge\.over \? handleQuickSimulate : undefined\}/.test(app);
    const { SeasonCalendar } = await server.ssrLoadModule('/src/components/SeasonCalendar.tsx');
    const rounds = S.calendarView({ version: 1, races: [] }, fresh.career.season);
    const careerHtml = renderToStaticMarkup(createElement(SeasonCalendar, { rounds, seasonNumber: 1, selectedCircuitId: rounds[0].circuitId, onSelectNext: () => {}, onSkip: () => {}, onSimulate: () => {} }));
    const challengeHtml = renderToStaticMarkup(createElement(SeasonCalendar, { rounds, seasonNumber: 1, selectedCircuitId: rounds[0].circuitId, onSelectNext: () => {}, onSkip: () => {}, onQuickSimulate: () => {} }));
    const ok = gated && /Simular este Gran Premio/.test(careerHtml) && !/Simular en segundos/.test(careerHtml) && /Simular en segundos/.test(challengeHtml) && !/Simular este Gran Premio/.test(challengeHtml);
    assert(ok, 'MD3: en la carrera profesional sigue «Simular este Gran Premio» (V8, con el motor) y la simulación rápida solo sale en el Desafío', JSON.stringify({ gated }));
  });

  await test('MD3.6: botón y capturas', async () => {
    const { RaceWeekendPanel } = await server.ssrLoadModule('/src/components/RaceWeekendPanel.tsx');
    const props = { round: { round: 1, circuitName: 'Bahrain', laps: 57, rainPercent: 1 }, sessions: [], drivers: [], followedId: '', onFollow: () => {}, launchLabel: 'Entrar a pista', onStart: () => {} };
    const withQuick = renderToStaticMarkup(createElement(RaceWeekendPanel, { ...props, onQuick: () => {} }));
    const without = renderToStaticMarkup(createElement(RaceWeekendPanel, props));
    const shots = ['correr-escritorio.png', 'correr-movil.png', 'informe-escritorio.png'].map(f => `docs/md3/${f}`);
    const shotsOk = shots.every(f => existsSync(f) && statSync(f).size > 20000);
    assert(/Simular en segundos/.test(withQuick) && !/Simular en segundos/.test(without) && shotsOk, 'MD3: el Desafío ofrece «Simular en segundos» junto a correr la ronda, con capturas en escritorio y en móvil (docs/md3/)',
      JSON.stringify(shots.map(f => [f, existsSync(f)])));
  });
}
