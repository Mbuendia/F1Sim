// MD2 — Objetivos de la directiva y despido (Sprint 17). Contrato aprobado por el usuario el 27/11/2026 («Sí, adelante»):
//  1. Cada temporada trae 3 objetivos según el coche de ese año: uno obligatorio de constructores (más exigente con un
//     coche rápido) y dos de la semilla, uno obligatorio y otro deseable; la misma semilla da los mismos objetivos.
//  2. Con resultados preparados, cada objetivo pasa a cumplido, fallado o en riesgo como toca (gasto y mejoras incluidos).
//  3. Fallar un año y cumplir el siguiente no despide; dos seguidos sí y la partida acaba; la confianza a 0 cuenta como
//     año fallado.
//  4. La carrera profesional sigue igual (sus tests de la junta, T4.10, pasan sin cambios).
//  5. La puntuación sale de la fórmula y la mejor partida solo se reemplaza si la nueva es mejor.
//  6. Objetivos en la pantalla de inicio, panel del hub y fin de partida, con capturas en escritorio y en móvil.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, existsSync, statSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

function memoryStorage(init = {}) {
  const map = new Map(Object.entries(init));
  return { getItem: k => (map.has(k) ? map.get(k) : null), setItem: (k, v) => { map.set(k, String(v)); }, removeItem: k => { map.delete(k); } };
}

export default async function run({ server, assert, test }) {
  const C = await server.ssrLoadModule('/src/simulation/Challenge.ts');
  const B = await server.ssrLoadModule('/src/simulation/ChallengeBoard.ts');
  const Board = await server.ssrLoadModule('/src/simulation/Board.ts');
  const S = await server.ssrLoadModule('/src/simulation/Season.ts');
  const career = await server.ssrLoadModule('/src/simulation/Career.ts');
  const { teamFormFor } = await server.ssrLoadModule('/src/data/seasons.ts');
  const { TEAMS } = await server.ssrLoadModule('/src/data/teams.ts');
  const render = async (path, name, props) => renderToStaticMarkup(createElement((await server.ssrLoadModule(path))[name], props));
  const noop = () => {};
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const SEED = 'BRV-7Q2-PALOMA';
  const form = teamFormFor(2023), order = B.gridOrder(form);
  const fast = order[0], slow = order[9], mid = order[5];

  // Campeonato preparado: n Grandes Premios en los que el equipo acaba en ese puesto (los demás, por orden de coche).
  const championshipWith = (teamId, place, n, scoring = true) => ({
    version: 1,
    races: Array.from({ length: n }, (_, k) => {
      const others = order.filter(id => id !== teamId);
      const ranking = [...others.slice(0, place - 1), teamId, ...others.slice(place - 1)];
      const points = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
      return { id: `r${k}`, circuitId: 'x', format: 'gp', rows: ranking.map((id, i) => ({ driverCode: id.slice(0, 3).toUpperCase(), driverName: id, teamId: id, teamName: TEAMS[id].name, position: i + 1, points: scoring ? points[i] : (id === teamId ? 0 : points[i]) })) };
    }),
  });
  const financeWith = (teamId, spent) => ({ version: 1, season: 1, settled: [], accounts: { [teamId]: spent ? [{ season: 1, round: 1, kind: 'operacion', label: 'gasto', amount: -spent }] : [] } });
  const programWith = (teamId, installed) => ({ version: 1, catalog: 'x', teams: { [teamId]: { projects: [], installed: Array.from({ length: installed }, (_, i) => ({ key: `k${i}`, firstDriverId: 'd', fromRace: 1 })) } } });

  await test('MD2.1: los objetivos de cada temporada', () => {
    const a = B.seasonGoals(C.challengeSeedNumber(SEED), 2023, mid, form, 22), b = B.seasonGoals(C.challengeSeedNumber(SEED), 2023, mid, form, 22);
    const shape = a.length === 3 && a[0].kind === 'constructores' && a[0].required && a[0].target === 6
      && a[1].kind !== 'constructores' && a[2].kind !== 'constructores' && a[1].kind !== a[2].kind && a[1].required !== a[2].required;
    const byCar = B.seasonGoals(1, 2023, fast, form, 22)[0].target < B.seasonGoals(1, 2023, slow, form, 22)[0].target;
    // Con muchas semillas salen los cuatro tipos extra.
    const kinds = new Set(Array.from({ length: 40 }, (_, i) => B.seasonGoals(i + 1, 2023, mid, form, 22).slice(1).map(g => g.kind)).flat());
    const fresh = C.newChallenge(mid, SEED);
    const board = fresh.career.management.board;
    const wired = board.objective === C.challengeGoals(SEED, fresh.career.season, mid)[0].target && board.noTransfer === true;
    // Otro año, otro coche: el objetivo sale de la forma de ese año.
    const year26 = B.seasonGoals(1, 2026, mid, teamFormFor(2026), 24)[0].target === B.carRank(mid, teamFormFor(2026));
    assert(shape && same(a, b) && byCar && kinds.size === 4 && wired && year26, 'MD2: cada temporada trae 3 objetivos según el coche de ese año (uno obligatorio de constructores, más exigente con un coche rápido, y dos de la semilla, uno obligatorio y otro deseable), y la misma semilla da los mismos',
      JSON.stringify({ shape, repeat: same(a, b), byCar, kinds: [...kinds], wired, year26, goals: a }));
  });

  await test('MD2.2: cómo va cada objetivo', () => {
    const P = (goal, ev) => B.goalProgress(goal, { teamId: mid, championship: { version: 1, races: [] }, finance: financeWith(mid, 0), program: programWith(mid, 0), rounds: 22, roundsDone: 11, ...ev }).status;
    const k = { kind: 'constructores', target: 3, required: true };
    const cons = P(k, { championship: championshipWith(mid, 2, 11) }) === 'en-camino' && P(k, { championship: championshipWith(mid, 5, 11) }) === 'en-riesgo'
      && P(k, { championship: championshipWith(mid, 3, 22), roundsDone: 22 }) === 'cumplido' && P(k, { championship: championshipWith(mid, 4, 22), roundsDone: 22 }) === 'fallado';
    const g = { kind: 'gasto', target: 1000, required: true };
    const spend = P(g, { finance: financeWith(mid, 400) }) === 'en-camino' && P(g, { finance: financeWith(mid, 700) }) === 'en-riesgo'
      && P(g, { finance: financeWith(mid, 1200) }) === 'fallado' && P(g, { finance: financeWith(mid, 900), roundsDone: 22 }) === 'cumplido';
    const p = { kind: 'puntuar', target: 3, required: false };
    const score = P(p, { championship: championshipWith(mid, 5, 3) }) === 'cumplido' && P(p, { championship: championshipWith(mid, 9, 20, false), roundsDone: 20 }) === 'fallado'
      && P(p, { championship: championshipWith(mid, 9, 11, false) }) === 'en-riesgo';
    const m = { kind: 'mejoras', target: 2, required: true };
    const upgrades = P(m, { program: programWith(mid, 2) }) === 'cumplido' && P(m, { program: programWith(mid, 1), roundsDone: 22 }) === 'fallado' && P(m, { program: programWith(mid, 1) }) === 'en-camino';
    const rival = order[4], r = { kind: 'rival', target: 5, rival, required: false };
    const rivalOk = P(r, { championship: championshipWith(mid, 1, 11) }) === 'en-camino' && P(r, { championship: championshipWith(mid, 9, 22), roundsDone: 22 }) === 'fallado';
    assert(cons && spend && score && upgrades && rivalOk, 'MD2: con resultados preparados cada objetivo pasa a cumplido, fallado o en riesgo como toca (constructores, gasto, puntuar, mejoras y rival)',
      JSON.stringify({ cons, spend, score, upgrades, rivalOk }));
  });

  await test('MD2.3: el despido', () => {
    const fresh = C.newChallenge(mid, SEED);
    const base = { championship: fresh.career.championship, components: fresh.career.components, program: fresh.career.program, archive: [], season: fresh.career.season, management: fresh.career.management };
    const rounds = S.seasonRounds(base.season);
    const good = { ...base, championship: championshipWith(mid, 1, rounds), program: programWith(mid, 3), management: { ...base.management, finance: financeWith(mid, 0) } };
    const bad = { ...base, championship: championshipWith(mid, 10, rounds, false), management: { ...base.management, finance: financeWith(mid, 999999) } };
    const close = (info, final) => C.closeChallengeSeason(info, final, { season: base.season, management: base.management });
    let info = { seed: SEED };
    info = close(info, bad).challenge; const afterFail = !info.over && info.seasons[0].failed;
    info = close(info, good).challenge; const afterPass = !info.over && !info.seasons[1].failed && B.strikes(info.seasons) === 0;
    info = close(info, bad).challenge; const oneMore = !info.over && B.strikes(info.seasons) === 1;
    info = close(info, bad).challenge; const fired = Boolean(info.over) && info.over.seasons === 4 && info.over.score === B.challengeScore(info.seasons);
    // Todo cumplido pero la confianza a cero: la temporada cuenta como fallada y la junta no cambia de equipo.
    const zero = { ...good, management: { ...good.management, board: { ...good.management.board, confidence: 0 } } };
    const z = close({ seed: SEED }, zero);
    const noConfidence = z.challenge.seasons[0].failed && z.challenge.seasons[0].noConfidence && z.management.board.confidence >= 30;
    const stays = Board.closeBoard({ ...fresh.career.management.board, confidence: 0 }, mid, 10, 1).teamId === mid;
    const app = src('src/App.tsx');
    const ends = /challenge\?\.over\) \{[\s\S]{0,300}<ChallengeEndScreen/.test(app) && /closeChallengeSeason\(/.test(app);
    assert(afterFail && afterPass && oneMore && fired && noConfidence && stays && ends, 'MD2: fallar un año y cumplir el siguiente no despide; dos seguidos sí y la partida acaba en la pantalla del despido; la confianza a cero cuenta como año fallado y en el Desafío nadie cambia de equipo',
      JSON.stringify({ afterFail, afterPass, oneMore, fired, noConfidence, stays, ends }));
  });

  await test('MD2.4: la carrera profesional sigue igual', () => {
    const fresh = career.newCareer(mid, 'Mi carrera', 3, 2023);
    const board = fresh.career.management.board;
    const lower = Board.closeBoard({ ...board, confidence: 0 }, mid, 10, 1);
    const ok = board.noTransfer === undefined && board.objective === Board.seasonObjective(mid) && lower.teamId !== mid && lower.board.lastOutcome.dismissed;
    assert(ok, 'MD2: en la carrera profesional la junta es la de siempre (objetivo de T4.10 y paso a un equipo de menor nivel con la confianza a cero)',
      JSON.stringify({ noTransfer: board.noTransfer, objective: board.objective, moved: lower.teamId }));
  });

  await test('MD2.5: puntuación y mejor partida', () => {
    const seasons = [
      { year: 2023, teamId: mid, position: 6, points: 100, wins: 1, podiums: 3, goals: [{ kind: 'constructores', required: true, met: true }, { kind: 'gasto', required: true, met: true }, { kind: 'puntuar', required: false, met: false }], noConfidence: false, failed: false },
      { year: 2024, teamId: mid, position: 9, points: 20, wins: 0, podiums: 0, goals: [{ kind: 'constructores', required: true, met: false }, { kind: 'mejoras', required: true, met: true }, { kind: 'rival', required: false, met: false }], noConfidence: false, failed: true },
    ];
    const formula = B.challengeScore(seasons) === 2 * 5000 + 120 * 10 + 1 * 1000 + 3 * 250 + 3 * 1500;
    const storage = memoryStorage();
    const run = (score, seed) => ({ score, seasons: 2, seed, teamId: mid, from: 2023, to: 2024 });
    const first = B.recordBest(storage, run(17450, 'A')), worse = B.recordBest(storage, run(9000, 'B')), better = B.recordBest(storage, run(30000, 'C'));
    const best = first && !worse && better && B.readBest(storage).seed === 'C';
    assert(formula && best, 'MD2: la puntuación sale de temporadas, puntos, victorias, podios y objetivos, y la mejor partida solo se reemplaza si la nueva es mejor',
      JSON.stringify({ formula, score: B.challengeScore(seasons), best }));
  });

  await test('MD2.6: pantallas y capturas', async () => {
    const start = await render('/src/components/ChallengeStartScreen.tsx', 'ChallengeStartScreen', { onStart: noop, onBack: noop, initialSeed: SEED });
    const startOk = /Objetivos de la directiva · 2023/.test(start) && /Obligatorio/.test(start) && /Deseable/.test(start) && /Dos temporadas de margen/.test(start) && /Firmar/.test(start);
    const goals = B.seasonGoals(1, 2023, mid, form, 22).map(goal => B.goalProgress(goal, { teamId: mid, championship: championshipWith(mid, 5, 4), finance: financeWith(mid, 0), program: programWith(mid, 0), rounds: 22, roundsDone: 4 }));
    const panel = await render('/src/components/ChallengeBoardPanel.tsx', 'ChallengeBoardPanel', { year: 2023, goals, confidence: 60, strikes: 1 });
    const panelOk = /Objetivos de la directiva · 2023/.test(panel) && /si fallas esta, la directiva te despide/i.test(panel) && goals.every(g => panel.includes(g.label));
    const records = [2023, 2024, 2025].map((year, i) => ({ year, teamId: mid, position: 7, points: 30, wins: 0, podiums: i, goals: [{ kind: 'constructores', required: true, met: i === 0 }], noConfidence: false, failed: i > 0 }));
    const end = await render('/src/components/ChallengeEndScreen.tsx', 'ChallengeEndScreen', { challenge: { seed: SEED, seasons: records, over: { year: 2025, score: 21900, seasons: 3 } }, teamId: mid, onNew: noop, onMenu: noop });
    const endOk = /Despedido/.test(end) && end.includes('21.900') && /2024 y 2025/.test(end) && /Nueva partida/.test(end);
    const menu = await render('/src/components/GameMenuScreen.tsx', 'GameMenuScreen', { current: null, slots: [], onContinue: noop, onNew: noop, onLoad: noop, onFree: noop, onChallenge: noop, challenge: null, challengeBest: { score: 21900, seasons: 3 } });
    const menuOk = /Tu mejor partida: 3 temporadas · 21.900 puntos/.test(menu);
    const shots = ['inicio-escritorio.png', 'inicio-movil.png', 'hub-escritorio.png', 'hub-movil.png', 'despido-escritorio.png', 'despido-movil.png'].map(f => `docs/md2/${f}`);
    const shotsOk = shots.every(f => existsSync(f) && statSync(f).size > 20000);
    assert(startOk && panelOk && endOk && menuOk && shotsOk, 'MD2: objetivos en la pantalla de inicio, panel de la directiva en el hub, fin de partida con la carta y la puntuación, mejor partida en el menú y capturas en escritorio y en móvil (docs/md2/)',
      JSON.stringify({ startOk, panelOk, endOk, menuOk, shots: shots.map(f => [f, existsSync(f)]) }));
  });
}
