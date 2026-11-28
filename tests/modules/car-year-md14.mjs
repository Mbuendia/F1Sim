// MD14 — El coche de cada año (Sprint 17). Alcance aprobado por el usuario el 28/11/2026 («Sí, adelante»): sobre el
// coche anual de TL2 y el cambio grande votado de MD12, al pasar de 2025 a 2026 la herencia pesa menos; desde 2027 todos
// los coches ganan cada año algo de agarre hasta un techo y un cambio grande votado los frena; de 2023 a 2026 los tiempos
// no cambian; vale en el Desafío y en la carrera profesional; la presentación lo cuenta. Contrato:
//  1. Herencia normal: en 300 partidas el mejor coche sigue entre los 3 primeros al menos el 65 % de las veces.
//  2. Reglamento nuevo: al llegar 2026 y tras un cambio grande votado las distancias se aprietan y el mejor coche repite
//     primero menos que en un año normal.
//  3. Pelotazo: un equipo del 5.º para abajo entra entre los 3 primeros entre el 3 % y el 15 % de los años.
//  4. Desarrollo: quien más desarrolla tiene mejor coche y la media de la parrilla mejora cada año.
//  5. Tiempos por vuelta: el agarre del año sube desde 2027 sin pasar del techo, baja tras un cambio grande y se
//     recupera, y de 2023 a 2026 no cambia.
//  6. Partidas guardadas, carrera libre y multijugador sin cambios, y la línea en la presentación.
import { readFileSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const RUNS = 300;

export default async function run({ server, assert, test }) {
  const seasons = await server.ssrLoadModule('/src/data/seasons.ts');
  const Y = await server.ssrLoadModule('/src/simulation/CarYear.ts');
  const Season = await server.ssrLoadModule('/src/simulation/Season.ts');
  const F = await server.ssrLoadModule('/src/simulation/Federation.ts');
  const { RaceSimulation } = await server.ssrLoadModule('/src/simulation/RaceSimulation.ts');
  const { RejoinModel: Rejoin } = await server.ssrLoadModule('/src/simulation/RejoinModel.ts');
  const quiet = { legacy: {} };
  const ranked = form => Object.keys(form).sort((a, b) => form[b].carPerformance - form[a].carPerformance);
  const spread = form => { const v = Object.values(form).map(t => t.carPerformance); const m = v.reduce((s, x) => s + x, 0) / v.length; return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / v.length); };
  const base = seasons.teamFormFor(2025), best = ranked(base)[0];
  // Años normales: del coche de 2025 al de un año sin reglamento nuevo (2027 en adelante).
  const normal = Array.from({ length: RUNS }, (_, i) => seasons.evolveForm(base, 2027 + (i % 10), quiet, i + 1));
  const newRules = Array.from({ length: RUNS }, (_, i) => seasons.evolveForm(base, 2026, quiet, i + 1));

  await test('MD14.1: herencia normal, el mejor suele seguir arriba', () => {
    const top3 = normal.filter(f => ranked(f).slice(0, 3).includes(best)).length / RUNS;
    assert(top3 >= 0.65, 'MD14: en un año normal el mejor coche sigue entre los 3 primeros al menos el 65 % de las veces', `${best}: ${(top3 * 100).toFixed(1)} %`);
    const first = normal.filter(f => ranked(f)[0] === best).length / RUNS;
    assert(first > 0.3, 'MD14: y sigue siendo el primero con más opciones que nadie', `${(first * 100).toFixed(1)} %`);
  });

  await test('MD14.2: con el reglamento nuevo la herencia pesa menos', () => {
    const avg = list => list.reduce((s, f) => s + spread(f), 0) / list.length;
    assert(avg(newRules) < avg(normal), 'MD14: al llegar 2026 las distancias entre coches se aprietan', `${avg(newRules).toFixed(5)} < ${avg(normal).toFixed(5)}`);
    const firstNew = newRules.filter(f => ranked(f)[0] === best).length, firstNormal = normal.filter(f => ranked(f)[0] === best).length;
    assert(firstNew < firstNormal, 'MD14: y el mejor coche repite primero menos que en un año normal', `${firstNew} < ${firstNormal} de ${RUNS}`);
    const voted = normal.map(f => F.compressForm(f));
    assert(avg(voted) < avg(normal), 'MD14: con un cambio grande votado (MD12) también se aprietan', `${avg(voted).toFixed(5)} < ${avg(normal).toFixed(5)}`);
    assert(seasons.EVOLUTION.KEEP_NEW_RULES < seasons.EVOLUTION.KEEP, 'MD14: la herencia del reglamento nuevo es menor que la normal');
  });

  await test('MD14.3: el pelotazo de un equipo de mitad de tabla', () => {
    const order = ranked(base), lower = order.slice(4);
    const jumps = normal.filter(f => ranked(f).slice(0, 3).some(id => lower.includes(id))).length / RUNS;
    assert(jumps >= 0.03 && jumps <= 0.15, 'MD14: un equipo del 5.º para abajo entra entre los 3 primeros entre el 3 % y el 15 % de los años', `${(jumps * 100).toFixed(1)} %`);
  });

  await test('MD14.4: el desarrollo cuenta y la parrilla mejora cada año', () => {
    const busy = seasons.evolveForm(base, 2027, { legacy: { haas: [{ key: 'a' }, { key: 'b' }, { key: 'c' }, { key: 'd' }] } }, 11);
    const still = seasons.evolveForm(base, 2027, quiet, 11);
    assert(busy.haas.carPerformance > still.haas.carPerformance, 'MD14: quien más desarrolla tiene mejor coche al año siguiente', `${still.haas.carPerformance} → ${busy.haas.carPerformance}`);
    let era, last = 0, rises = true;
    const means = [];
    for (let year = 2027; year <= 2030; year++) {
      era = Y.nextEra(era, year);
      const raced = Y.withEra(base, era), mean = Object.values(raced).reduce((s, t) => s + t.aerodynamics + t.carPerformance, 0) / 10;
      means.push(mean.toFixed(4));
      if (mean <= last) rises = false;
      last = mean;
    }
    assert(rises, 'MD14: la media de la parrilla mejora cada año desde 2027', means.join(' → '));
  });

  await test('MD14.5: los tiempos por vuelta bajan con techo y suben con un reglamento nuevo', () => {
    assert([2023, 2024, 2025, 2026].every(y => Y.nextEra(undefined, y) === undefined), 'MD14: de 2023 a 2026 el agarre no cambia');
    let era, grips = [], ok = true;
    for (let year = 2027; year <= 2045; year++) { const next = Y.nextEra(era, year); if (next.grip < (era?.grip ?? 0) || next.grip > Y.ERA.CAP) ok = false; era = next; grips.push(next.grip); }
    assert(ok && grips[0] > 0 && grips.at(-1) === Y.ERA.CAP, 'MD14: el agarre sube desde 2027 y nunca pasa del techo', grips.slice(0, 7).join(', '));
    const before = Y.nextEra(Y.nextEra(undefined, 2027), 2028), voted = Y.afterBigChange(Y.nextEra(before, 2029));
    const later = [2030, 2031, 2032, 2033, 2034].reduce((acc, y) => [...acc, Y.nextEra(acc.at(-1), y)], [voted]);
    assert(voted.grip < before.grip && voted.change < 0, 'MD14: un cambio grande de reglamento frena los coches', `${before.grip} → ${voted.grip}`);
    assert(later.at(-1).grip > before.grip, 'MD14: y luego lo recuperan', later.map(e => e.grip).join(' → '));
    // En la carrera: el agarre del año hace la vuelta más rápida, en la medida que dice la presentación.
    // La vuelta en régimen estable del modelo de la carrera (la que usa para reincorporarse) con el coche del McPapaya.
    const lap = form => { const sim = new RaceSimulation('barcelona'); sim.setTeamForm(form); return Rejoin.lapProfile(sim.activeTrack, sim.cars[0], null).lapTime; };
    const t0 = lap(base), t1 = lap(Y.withEra(base, { grip: 0.02, change: 0.02 }));
    const measured = (t0 - t1) / 0.02;
    assert(t1 < t0 && Math.abs(measured - Y.ERA.SEC_PER_GRIP) <= Y.ERA.SEC_PER_GRIP * 0.35, 'MD14: en la carrera el agarre ganado baja el tiempo por vuelta como dice la presentación', `vuelta ${t0.toFixed(2)} s → ${t1.toFixed(2)} s; ${measured.toFixed(0)} s por unidad de agarre (usa ${Y.ERA.SEC_PER_GRIP})`);
    // La temporada que cierra pasa el agarre al año siguiente.
    const fromSeason = Season.withEra(Season.emptySeason(2027, base), Y.nextEra(undefined, 2027));
    assert(Season.raceSeasonForm(fromSeason).haas.aerodynamics > base.haas.aerodynamics && Season.raceSeasonForm(Season.emptySeason(2026, base)).haas.aerodynamics === base.haas.aerodynamics, 'MD14: la carrera usa el agarre de la temporada (y en 2026 el de siempre)');
  });

  await test('MD14.6: guardado, carrera libre y presentación', () => {
    const season = Season.withEra(Season.emptySeason(2028, base), { grip: 0.006, change: 0.003 });
    const back = Season.parseSeason(JSON.stringify(season));
    assert(JSON.stringify(back.era) === JSON.stringify(season.era), 'MD14: el agarre del año se guarda y se recupera');
    assert(Season.parseSeason(JSON.stringify(Season.emptySeason(2025, base))).era === undefined, 'MD14: las partidas de antes siguen sin agarre');
    const app = src('src/App.tsx');
    assert(/if \(mode === 'career' && season\.era\) simulation\.setTeamForm\(withPlayerLivery\(raceSeasonForm\(season\)/.test(app) && /const raceForm = raceSeasonForm\(season\)/.test(app), 'MD14: el agarre va solo en la carrera profesional y el Desafío (la libre y el multijugador, sin fuerza del año)');
    const sim = new RaceSimulation('barcelona'), grip = sim.cars.map(c => c.technical?.fastCornerGrip ?? '').join(',');
    sim.setTeamForm(null);
    assert(sim.cars.map(c => c.technical?.fastCornerGrip ?? '').join(',') === grip, 'MD14: la carrera libre corre igual que antes');
    const faster = Y.eraLine({ grip: 0.014, change: 0.007 }), slower = Y.eraLine({ grip: -0.014, change: -0.028 });
    assert(/más rápidos por vuelta/.test(faster) && /frena los coches/.test(slower) && Y.eraLine(undefined) === '', 'MD14: la línea de la presentación dice si los coches van más rápidos o más lentos', `${faster} | ${slower}`);
    assert(/presentation\.pace && <li data-era>/.test(src('src/components/SeasonPresentation.tsx')) && /pace = eraLine\(season\.era\)/.test(app) && /return pace \? \{ \.\.\.shown, pace \} : shown;/.test(app),'MD14: la presentación de la temporada muestra la línea');
  });
}
