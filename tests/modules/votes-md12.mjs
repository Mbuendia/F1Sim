// MD12 — Votaciones y federación (Sprint 17). Alcance aprobado por el usuario el 28/11/2026 («Sí, adelante»): solo en el
// Desafío, desde el invierno de 2026 la federación de parodia propone dos o tres cambios al año con lo que el motor ya lee
// (energía, adelantamiento, Mónaco, vuelta rápida y puntos) y de vez en cuando un reglamento nuevo. Los equipos votan
// según su interés; el jugador vota y puede pagar a los indecisos. Sin «favores» (no existen en el juego). Contrato:
//  1. Antes del invierno de 2026 no hay votaciones; desde él, dos o tres propuestas al año del catálogo, iguales con la
//     misma semilla.
//  2. Los equipos votan según su interés (lo mismo con la misma semilla); mayoría de 6, tu voto cuenta y pagar convence
//     a un indeciso y descuenta el precio del saldo.
//  3. Lo aprobado cambia el reglamento del año siguiente y el motor lo usa (carrera y simulación rápida); lo rechazado
//     no; se acumula; la carrera profesional sigue con MD11.
//  4. El reglamento nuevo sale según la semilla y, aprobado, acorta las diferencias de rendimiento al año siguiente.
//  5. Se ve en el invierno (votar y pagar), en «Reglas: FAI 2027», en la presentación, en la crónica y en Rebufo; guardar
//     y cargar conserva lo votado.
//  6. Probado en una partida del Desafío que pasa de 2026 a 2027 con una votación; capturas en docs/md12/ y su explicación.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { raceFactory } from '../support/race.mjs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const SEED = 'MD12-FEDE';

export default async function run({ server, assert, test }) {
  const F = await server.ssrLoadModule('/src/simulation/Federation.ts');
  const C = await server.ssrLoadModule('/src/simulation/Challenge.ts');
  const Season = await server.ssrLoadModule('/src/simulation/Season.ts');
  const R = await server.ssrLoadModule('/src/rules/regulations.ts');
  const S = await server.ssrLoadModule('/src/rules/ruleSets.ts');
  const { RULE_CHANGES, ruleChangeById, FEDERATION_PRESIDENT } = await server.ssrLoadModule('/src/data/federation.ts');
  const { teamFormFor } = await server.ssrLoadModule('/src/data/seasons.ts');
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const seasonOf = year => Season.emptySeason(year, teamFormFor(Math.min(year, 2026)));
  const record = (year, approved, rejected = []) => ({ year, spent: 0, results: [...approved.map(id => ({ id, approved: true, yes: 7, mine: 'si', bought: [] })), ...rejected.map(id => ({ id, approved: false, yes: 3, mine: 'no', bought: [] }))] });

  await test('MD12.1: las propuestas de la federación', () => {
    const info = { seed: SEED };
    const before = [2023, 2024, 2025, 2026].every(y => C.queueVote(info, seasonOf(y), 'haas') === info);
    const votes = [];
    for (let y = 2027; y <= 2040; y++) {
      const v = C.queueVote(info, seasonOf(y), 'haas').vote;
      votes.push(v);
    }
    const shape = votes.every((v, i) => v && v.year === 2027 + i && v.proposals.length >= 2 && v.proposals.length <= 3
      && v.proposals.every(p => ruleChangeById(p.id)) && new Set(v.proposals.map(p => ruleChangeById(p.id).slot)).size === v.proposals.length
      && v.proposals.every(p => Object.keys(p.votes).length === 9 && !('haas' in p.votes)));
    const repeat = same(C.queueVote(info, seasonOf(2027), 'haas').vote, votes[0]) && !same(C.queueVote({ seed: 'OTRA-SEMILLA' }, seasonOf(2027), 'haas').vote, votes[0]);
    // Nada que deje el reglamento como está: en 2027 (el de 2026) no se propone volver a 350 kW ni a 1 s.
    const fresh = votes[0].proposals.every(p => !['mguk-350', 'energia-85', 'adelantamiento-10', 'monaco-dos', 'vuelta-rapida-sin', 'puntos-10'].includes(p.id));
    const wired = /queueVote\(queueSeasonEvent\(closed, seasonYear\(next\.season\), 'inicio'\), next\.season, teamId\)/.test(src('src/simulation/Challenge.ts'));
    const catalog = RULE_CHANGES.length >= 12 && new Set(RULE_CHANGES.map(c => c.slot)).size >= 6;
    assert(before && shape && repeat && fresh && wired && catalog, 'MD12: antes del invierno de 2026 no hay votaciones; desde él, dos o tres propuestas al año del catálogo (casillas distintas, sin repetir lo que ya hay), iguales con la misma semilla',
      JSON.stringify({ before, shape, repeat, fresh, wired, catalog, first: votes[0] }));
  });

  await test('MD12.2: los votos de los equipos, el tuyo y el dinero', () => {
    const form = teamFormFor(2026);
    const ranked = Object.keys(form).sort((a, b) => form[b].carPerformance - form[a].carPerformance);
    // Puntos hasta el 12.º conviene a los de atrás: el último vota sí y el primero no, con cualquier semilla.
    let interest = true, found = 0;
    for (let seed = 1; seed < 400 && found < 12; seed++) {
      const v = F.proposeChanges(seed, 2027, [], form, 'none');
      const p = v.proposals.find(x => x.id === 'puntos-12');
      if (!p) continue;
      found++;
      if (p.votes[ranked[9]] !== 'si' || p.votes[ranked[0]] !== 'no') interest = false;
    }
    const deterministic = same(F.proposeChanges(7, 2027, [], form, 'haas'), F.proposeChanges(7, 2027, [], form, 'haas'));
    const teams = ranked.filter(id => id !== 'haas');
    const pending = (si, duda) => ({ year: 2027, proposals: [{ id: 'mguk-400', votes: Object.fromEntries(teams.map((id, i) => [id, i < si ? 'si' : i < si + duda ? 'duda' : 'no'])) }] });
    const r = (p, mine, bought) => F.resolveVote(3, p, { 'mguk-400': mine }, bought ? { 'mguk-400': bought } : {});
    const majority = r(pending(5, 0), 'si').results[0].approved && r(pending(5, 0), 'si').results[0].yes === 6 && !r(pending(5, 0), 'no').results[0].approved
      && !r(pending(5, 0), 'abstencion').results[0].approved && F.FEDERATION.MAJORITY === 6;
    const doubters = teams.slice(5, 9);
    const paidYes = r(pending(5, 4), 'si', doubters), paidNo = r(pending(5, 4), 'no', doubters);
    const buy = paidYes.results[0].yes === 10 && paidYes.spent === 4 * F.FEDERATION.PRICE && paidNo.results[0].yes === 5 && !paidNo.results[0].approved
      && r(pending(5, 4), 'si', [teams[0]]).spent === 0 && r(pending(5, 4), 'abstencion', doubters).spent === 0;
    const app = src('src/App.tsx');
    const charged = /charge\(management\.finance, teamId, \{ round: 0, kind: 'federacion', label: 'Votación de la federación', amount: record\.spent \}\)/.test(app);
    assert(found >= 5 && interest && deterministic && majority && buy && charged, 'MD12: cada equipo vota según su interés (lo mismo con la misma semilla); con 6 votos de 10 se aprueba, tu voto cuenta y pagar convence a un indeciso y sale del saldo',
      JSON.stringify({ found, interest, deterministic, majority, buy, charged, paidYes, paidNo }));
  });

  await test('MD12.3: lo aprobado entra en el reglamento y el motor lo usa', async () => {
    const votes = [record(2027, ['mguk-400', 'vuelta-rapida-punto', 'puntos-12'], ['adelantamiento-12'])];
    const r27 = F.votedRegulation(votes, 2027), set27 = S.getRuleSet(r27.ruleSetId);
    const applied = S.ruleValue(set27, 'mgukMaxPowerKw') === 400 && S.ruleValue(set27, 'drsGapSec') === 1 && r27.fastestLapPoint && r27.points.race.length === 12
      && r27.label === 'FAI 2027' && S.validateRuleSet(set27).length === 0 && r27.changes.includes('MGU-K de 400 kW') && !r27.changes.includes('Adelantamiento a menos de 1,2 s');
    votes.push(record(2028, ['adelantamiento-12', 'monaco-una']), record(2029, ['mguk-300']));
    const r29 = F.votedRegulation(votes, 2029), set29 = S.getRuleSet(r29.ruleSetId);
    const piled = S.ruleValue(set29, 'mgukMaxPowerKw') === 300 && S.ruleValue(set29, 'drsGapSec') === 1.2 && S.ruleValue(set29, 'monacoSetsRequired') === 0 && r29.fastestLapPoint
      && same(r29.changes, ['MGU-K de 300 kW']) && S.ruleValue(S.getRuleSet(F.votedRegulation(votes, 2028).ruleSetId), 'mgukMaxPowerKw') === 400;
    // El motor: la carrera con ese perfil, Mónaco con una parada, y una carrera guardada lo conserva.
    const make = await raceFactory(server);
    const { createSnapshot, restoreSnapshot } = await server.ssrLoadModule('/src/simulation/Snapshot.ts');
    const sim = make('monaco', 1);
    sim.setRuleSet(S.getRuleSet(r29.ruleSetId));
    const engine = sim.rule('mgukMaxPowerKw') === 300 && sim.rule('monacoSetsRequired') === 0 && sim.rule('drsGapSec') === 1.2;
    const other = make('monaco', 1);
    const outcome = restoreSnapshot(other, JSON.parse(JSON.stringify(createSnapshot(sim))));
    const kept = (outcome.ok ?? true) && other.rules.id === r29.ruleSetId && S.ruleSetExists(r29.ruleSetId) && !S.ruleSetExists('temporada-2027+inventado');
    // La temporada guarda su reglamento: puntos de la carrera, la vuelta rápida al liquidar y la simulación rápida.
    const season = { ...seasonOf(2027), rules: r27.ruleSetId };
    const read = Season.seasonRegulation(season).fastestLapPoint && Season.seasonRegulation(season).points.race.length === 12
      && Season.parseSeason(JSON.stringify(season)).rules === r27.ruleSetId && R.regulationByRuleSet(r27.ruleSetId).points.race.length === 12;
    const app = src('src/App.tsx'), seasonSrc = src('src/simulation/Season.ts');
    const wired = /if \(mode === 'career' && season\.rules\) simulation\.setRuleSet\(getRuleSet\(season\.rules\)\)/.test(app) && /points: seasonRegulation\(season\)\.points/.test(app)
      && /seasonRegulation\(career\.season\)\.fastestLapPoint/.test(seasonSrc);
    // La carrera profesional no vota: sin perfil votado, el reglamento del año (MD11).
    const career = Season.seasonRegulation(seasonOf(2027)) === R.regulationFor(2027);
    assert(applied && piled && engine && kept && read && wired && career, 'MD12: lo aprobado entra en el reglamento del año siguiente y el motor lo usa (carrera, puntos y vuelta rápida también en la simulación rápida); lo rechazado no; se acumula; la carrera profesional sigue con MD11',
      JSON.stringify({ applied, piled, engine, kept, read, wired, career, r27: r27.ruleSetId, r29: r29.ruleSetId }));
  });

  await test('MD12.4: el reglamento nuevo', () => {
    const form = teamFormFor(2026);
    let bigs = 0, afterBig = 0;
    const N = 300;
    for (let seed = 1; seed <= N; seed++) {
      if (F.proposeChanges(seed, 2030, [], form, 'haas').proposals.some(p => ruleChangeById(p.id).big)) bigs++;
      if (F.proposeChanges(seed, 2030, [], form, 'haas', true).proposals.some(p => ruleChangeById(p.id).big)) afterBig++;
    }
    const chance = bigs / N > 0.1 && bigs / N < 0.32 && afterBig === 0;
    const squeezed = F.compressForm(form);
    const ids = Object.keys(form), spread = f => Math.max(...ids.map(id => f[id].carPerformance)) - Math.min(...ids.map(id => f[id].carPerformance));
    const mean = f => ids.reduce((s, id) => s + f[id].carPerformance, 0) / ids.length;
    const closer = Math.abs(spread(squeezed) - spread(form) * F.FEDERATION.COMPRESS) < 0.001 && Math.abs(mean(squeezed) - mean(form)) < 0.001;
    const flagged = F.bigChangeIn([record(2031, ['reglamento-nuevo'])], 2031) && !F.bigChangeIn([record(2031, [], ['reglamento-nuevo'])], 2031)
      && same(F.votedRegulation([record(2031, ['reglamento-nuevo'])], 2031).changes, ['Reglamento nuevo']);
    const wired = /if \(bigChangeIn\(voted\.votes, record\.year\) && season\.form\) nextSeason = \{ \.\.\.nextSeason, form: compressForm\(season\.form\) \}/.test(src('src/App.tsx'));
    assert(chance && closer && flagged && wired, 'MD12: el reglamento nuevo sale según la semilla (nunca dos años seguidos) y, aprobado, acorta las diferencias de rendimiento ese año',
      JSON.stringify({ bigs, afterBig, chance, closer, flagged, wired }));
  });

  await test('MD12.5: votar en el invierno, verlo y guardarlo', async () => {
    const { ChallengeFederation } = await server.ssrLoadModule('/src/components/ChallengeFederation.tsx');
    const { WinterScreen } = await server.ssrLoadModule('/src/components/WinterScreen.tsx');
    const vote = C.queueVote({ seed: SEED }, seasonOf(2027), 'haas').vote;
    const teamName = id => `Equipo ${id}`;
    const pendingHtml = renderToStaticMarkup(createElement(ChallengeFederation, { vote, balance: 20000, teamName, onVote() {} }));
    const doubt = vote.proposals.some(p => Object.values(p.votes).includes('duda'));
    const pendingOk = pendingHtml.includes(FEDERATION_PRESIDENT.name) && vote.proposals.every(p => pendingHtml.includes(ruleChangeById(p.id).title)) && /data-vote-submit/.test(pendingHtml)
      && /data-my-vote="si"/.test(pendingHtml) && (!doubt || /data-buy=/.test(pendingHtml));
    const { challenge: voted, record: rec } = C.castVote({ seed: SEED, vote }, Object.fromEntries(vote.proposals.map(p => [p.id, 'si'])));
    const doneHtml = renderToStaticMarkup(createElement(ChallengeFederation, { record: rec, balance: 20000, teamName, onVote() {} }));
    const doneOk = !voted.vote && voted.votes.length === 1 && /Aprobado|Rechazado/.test(doneHtml) && /FAI 2027/.test(doneHtml);
    const report = { version: 1, season: 4, nextSeason: 5, year: 2026, teamId: 'haas', teamName: 'Haasta', close: { champion: 'X', constructorsChampion: 'Y', races: 24, position: 7, points: 40, prize: 1000, balance: 2000 },
      board: { objective: 7, position: 7, met: true, money: 0, dismissed: false, lastChance: false, newTeamName: null, confidence: 60, nextObjective: 7 },
      market: { retired: [], moves: [], promoted: [], left: [] }, grid: [], car: { teamName: 'Haasta', legacy: [], objective: 7, balance: 2000 } };
    const winter = renderToStaticMarkup(createElement(WinterScreen, { report, onConfirm() {}, silly: createElement('p', null, 'silly'), federation: createElement(ChallengeFederation, { vote, balance: 20000, teamName, onVote() {} }), initialStep: 4 }));
    const winterOk = /Paso 5 de 7 · Federación/.test(winter) && winter.includes(FEDERATION_PRESIDENT.name);
    const app = src('src/App.tsx');
    const shown = /rules: seasonRegulation\(season\)\.label/.test(app) && /rulesLabel=\{mode === 'career' \? seasonRegulation\(season\)\.label/.test(app)
      && /onConfirm=\{\(\) => \{ if \(winterVote\) voteFederation\(\{\}, \{\}\); showWinter\(null\); \}\}/.test(app) && /drivers: roster, rules \}/.test(app);
    const { seasonPresentation } = await server.ssrLoadModule('/src/data/presentation.ts');
    const pres = seasonPresentation(2027, 'haas', { rules: { label: 'FAI 2027', changes: ['MGU-K de 400 kW'] } });
    const presOk = pres.rules?.label === 'FAI 2027' && /presentation\.rules \?\? regulationFor\(year\)/.test(src('src/components/SeasonPresentation.tsx'));
    const { CHRONICLE } = await server.ssrLoadModule('/src/data/chronicle.ts');
    const { REBUFO } = await server.ssrLoadModule('/src/data/rebufo.ts');
    const told = CHRONICLE.reglamento?.length >= 3 && REBUFO.filter(t => t.trigger === 'votacion').length >= 4
      && /kind: 'reglamento'/.test(app) && /\['votacion'\]/.test(app);
    const saved = C.parseChallenge(JSON.parse(JSON.stringify({ seed: SEED, vote, votes: voted.votes })));
    const kept = same(saved.vote, vote) && same(saved.votes, voted.votes) && !C.parseChallenge({ seed: SEED, vote: { year: 2027, proposals: [{ id: 'inventado', votes: {} }] } }).vote;
    assert(pendingOk && doneOk && winterOk && shown && presOk && told && kept, 'MD12: el paso «Federación» del invierno para votar y pagar con su resultado, «Reglas: FAI 2027» en el inicio, la presentación con lo aprobado, la crónica y Rebufo; guardar y cargar conserva lo votado',
      JSON.stringify({ pendingOk, doneOk, winterOk, shown, presOk, told, kept }));
  });

  await test('MD12.6: probado en el juego, capturas y documentación', () => {
    const shots = ['votacion-escritorio.png', 'votacion-movil.png', 'resultado-escritorio.png', 'resultado-movil.png', 'inicio-escritorio.png', 'inicio-movil.png'].map(f => `docs/md12/${f}`);
    const shotsOk = shots.every(f => existsSync(f) && statSync(f).size > 20000);
    const doc = existsSync('docs/md12-votaciones.md') ? src('docs/md12-votaciones.md') : '';
    const docOk = doc.includes('MD12') && doc.includes('Probado en el juego') && /2027/.test(doc) && !/PENDIENTE/.test(doc);
    assert(shotsOk && docOk, 'MD12: capturas de la votación, su resultado y el inicio de 2027 en escritorio y en móvil (docs/md12/) y su explicación, tras una partida del Desafío que pasa de 2026 a 2027 votando',
      JSON.stringify({ shots: shots.map(f => [f, existsSync(f)]), docOk }));
  });
}
