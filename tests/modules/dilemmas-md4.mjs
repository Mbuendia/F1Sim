// MD4 — Decisiones entre carreras (Sprint 17). Contrato aprobado por el usuario el 27/11/2026 («Sí, adelante»):
//  1. El banco: 12 dilemas o más, cada uno con 2 o 3 salidas con texto y efectos, solo con nombres de parodia.
//  2. Cuándo salen: la misma semilla y la misma partida dan los mismos dilemas en las mismas rondas; cada uno solo si se
//     cumple su condición, ninguno se repite en una temporada y en una temporada simulada salen entre 5 y 11.
//  3. Efectos: cada salida aplica exactamente lo que dice (dinero en el libro con su nombre, movimiento de la junta con
//     su motivo, ánimo y desarrollo).
//  4. Ánimo: en 200 carreras simuladas un piloto con ánimo alto queda de media por delante del mismo piloto con ánimo
//     bajo; con menos de 20, queda marcado que pide salir.
//  5. Flujo: en el Desafío el dilema aparece tras el informe y la decisión queda guardada (también al guardar y cargar);
//     en la carrera profesional no aparece nunca.
//  6. Pantalla del garaje con capturas en escritorio y en móvil, y prueba en el juego.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, existsSync, statSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

export default async function run({ server, assert, test }) {
  const { DILEMMAS } = await server.ssrLoadModule('/src/data/dilemmas.ts');
  const D = await server.ssrLoadModule('/src/simulation/Dilemmas.ts');
  const C = await server.ssrLoadModule('/src/simulation/Challenge.ts');
  const Q = await server.ssrLoadModule('/src/simulation/QuickSim.ts');
  const S = await server.ssrLoadModule('/src/simulation/Season.ts');
  const saves = await server.ssrLoadModule('/src/simulation/SaveGame.ts');
  const F = await server.ssrLoadModule('/src/simulation/Finance.ts');
  const { rosterOf, pairOf } = await server.ssrLoadModule('/src/simulation/Contracts.ts');
  const { baseAttributes } = await server.ssrLoadModule('/src/simulation/DriverDevelopment.ts');
  const { teamFormFor } = await server.ssrLoadModule('/src/data/seasons.ts');
  const { TEAMS } = await server.ssrLoadModule('/src/data/teams.ts');
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const SEED = 'BRV-7Q2-PALOMA';
  const fresh = C.newChallenge('williams', SEED);
  const management = fresh.career.management, team = 'williams';
  const pair = pairOf(management.contracts, team);
  const names = { A: 'Albonjour', B: 'Sargentón', RIVAL: 'Escudería Alfa Torero', RESERVA: 'Joven Promesa' };
  const baseCtx = { results: [{ position: 12, points: 0 }, { position: 15, points: 0 }], balance: 20000, activeProjects: 0, reserve: null, confidence: 60, morale: [70, 70] };

  await test('MD4.1: el banco de dilemas', () => {
    const shape = DILEMMAS.length >= 12 && new Set(DILEMMAS.map(d => d.id)).size === DILEMMAS.length
      && DILEMMAS.every(d => d.title && d.text && d.options.length >= 2 && d.options.length <= 3 && d.options.every(o => o.label && o.text && o.effects.length > 0));
    const conditions = new Set(DILEMMAS.map(d => d.when));
    const real = /\b(Ferrari|Mercedes|Red Bull|McLaren|Alonso|Verstappen|Hamilton|Stroll|Bimbo|Pirelli|Shell|Rolex)\b/i;
    const parody = DILEMMAS.every(d => !real.test(JSON.stringify(d)));
    assert(shape && conditions.size >= 6 && parody, 'MD4: el banco tiene 12 dilemas o más, cada uno con 2 o 3 salidas con texto y efectos, con condiciones distintas y solo nombres de parodia',
      JSON.stringify({ count: DILEMMAS.length, conditions: [...conditions], parody }));
  });

  await test('MD4.2: cuándo salen', () => {
    // Condiciones: cada dilema solo sale si se cumple la suya.
    const pelea = DILEMMAS.find(d => d.id === 'pelea'), podio = DILEMMAS.find(d => d.id === 'podio'), mejora = DILEMMAS.find(d => d.id === 'mejora');
    const conds = D.meets(pelea.when, baseCtx) && !D.meets(pelea.when, { ...baseCtx, results: [{ position: 8, points: 4 }, { position: 15, points: 0 }] })
      && !D.meets(podio.when, baseCtx) && D.meets(podio.when, { ...baseCtx, results: [{ position: 2, points: 18 }, { position: 9, points: 2 }] })
      && !D.meets(mejora.when, baseCtx) && D.meets(mejora.when, { ...baseCtx, activeProjects: 1 });
    const picksHonour = Array.from({ length: 300 }, (_, i) => D.pickDilemma(i + 1, baseCtx, [])).filter(Boolean).every(d => D.meets(d.when, baseCtx));
    // Una temporada: 22 Grandes Premios con la semilla de la partida y sin repetir.
    const season = seed => {
      let info = { seed };
      const out = [];
      for (let round = 1; round <= 22; round++) {
        const ctx = { ...baseCtx, results: round % 3 ? baseCtx.results : [{ position: 3, points: 15 }, { position: 7, points: 6 }], activeProjects: round % 2 };
        info = C.queueDilemma(info, 2023, round, ctx, names, pair);
        if (info.pending) { out.push(`${round}:${info.pending.id}`); info = C.closeDilemma(C.decideDilemma(info, D.dilemmaById(info.pending.id).options[0].id, { finance: management.finance, board: management.board, program: fresh.career.program, teamId: team, round, raceIndex: round }).challenge); }
      }
      return out;
    };
    const a = season(SEED), b = season(SEED), counts = ['AAA-2B2-TAPA', 'XKQ-9M3-CHURRO', 'LMN-4P5-SIESTA', SEED, 'QQQ-7R8-MOJITO'].map(s => season(s).length);
    const noRepeat = new Set(a.map(x => x.split(':')[1])).size === a.length;
    assert(conds && picksHonour && same(a, b) && noRepeat && counts.every(n => n >= 5 && n <= 11), 'MD4: los dilemas salen solo si se cumple su condición, la misma semilla da los mismos en las mismas rondas, no se repiten en una temporada y salen entre 5 y 11 por temporada',
      JSON.stringify({ conds, picksHonour, same: same(a, b), noRepeat, counts, a }));
  });

  await test('MD4.3: cada salida hace lo que dice', () => {
    const program = { ...fresh.career.program, teams: { [team]: { projects: [{ id: 'p1', key: 'k', startedRace: 0, readyRace: 8, researchEndRace: 5, effect: {}, installed: false }], installed: [] } } };
    const target = { finance: management.finance, board: management.board, program, morale: {}, teamId: team, driverIds: pair, round: 3, raceIndex: 3 };
    const after = D.applyEffects(target, [{ kind: 'dinero', amount: 1500 }, { kind: 'junta', delta: -4 }, { kind: 'animo', who: 'A', delta: -25 }, { kind: 'animo', who: 'ambos', delta: 5 }, { kind: 'desarrollo', races: -2 }], 'Prueba');
    const ledger = F.ledgerOf(after.finance, team).at(-1);
    const money = F.balanceOf(after.finance, team) - F.balanceOf(management.finance, team) === 1500 && ledger.kind === 'decision' && ledger.label === 'Decisión: Prueba';
    const board = after.board.confidence === management.board.confidence - 4 && after.board.history.at(-1).reason === 'Decisión: Prueba';
    const morale = after.morale[pair[0]] === 50 && after.morale[pair[1]] === 75;
    const dev = after.program.teams[team].projects[0].readyRace === 6 && after.program.teams[team].projects[0].researchEndRace === 3;
    // Con un dilema de verdad: lo decidido queda anotado y los riesgos salen de la semilla (y decidir dos veces no suma).
    let info = { seed: SEED, pending: { year: 2023, round: 3, id: 'colonia', names, driverIds: pair } };
    const t = { finance: management.finance, board: management.board, program: fresh.career.program, teamId: team, round: 3, raceIndex: 3 };
    const first = C.decideDilemma(info, 'aceptar', t), twice = C.decideDilemma(first.challenge, 'aceptar', t);
    const real = F.balanceOf(first.target.finance, team) - F.balanceOf(management.finance, team) === 1500 && first.challenge.morale[pair[0]] === 65
      && first.challenge.decisions.length === 1 && twice.target === null && twice.challenge.decisions.length === 1 && C.closeDilemma(first.challenge).pending === undefined;
    const r1 = D.resolveOption(DILEMMAS.find(d => d.id === 'mejora').options[0], 11), r2 = D.resolveOption(DILEMMAS.find(d => d.id === 'mejora').options[0], 11);
    const risks = same(r1, r2) && Array.from({ length: 200 }, (_, i) => D.resolveOption(DILEMMAS.find(d => d.id === 'mejora').options[0], i).hit.length).some(n => n > 0);
    assert(money && board && morale && dev && real && risks, 'MD4: cada salida aplica lo que dice: dinero en el libro con su nombre, la junta con su motivo, el ánimo de cada piloto y el desarrollo; queda anotada y decidir dos veces no suma',
      JSON.stringify({ money, board, morale, dev, real, risks }));
  });

  await test('MD4.4: el ánimo', () => {
    const drivers = Object.values(rosterOf(management.contracts));
    const target = drivers.find(d => d.teamId === team);
    const avg = morale => {
      let sum = 0;
      const cars = Q.quickCars(drivers, baseAttributes, teamFormFor(2023), () => 0, d => (d.id === target.id ? morale : undefined));
      for (let s = 1; s <= 200; s++) sum += Q.quickRace({ cars, seed: s * 31, format: 'gp', totalLaps: 57, lapLengthMeters: 5412, rain: false, teamName: id => TEAMS[id].name }).rows.findIndex(r => r.driverCode === target.code) + 1;
      return sum / 200;
    };
    const high = avg(100), low = avg(5);
    const out = D.wantsOut(19) && !D.wantsOut(20) && D.moraleOf(undefined, 'x') === 70;
    assert(high < low && out, 'MD4: con ánimo alto el piloto queda de media por delante que con ánimo bajo en 200 carreras simuladas, y con menos de 20 pide salir', JSON.stringify({ high, low, out }));
  });

  await test('MD4.5: el flujo', () => {
    const info = { seed: SEED, morale: { [pair[0]]: 40 }, decisions: [{ year: 2023, round: 2, id: 'colonia', option: 'aceptar', hit: [] }], pending: { year: 2023, round: 4, id: 'mecanicos', names, driverIds: pair } };
    const save = saves.createSave({ ...fresh, career: { ...fresh.career, challenge: info }, savedAt: '2026-11-27T10:00:00.000Z', race: null });
    const back = saves.importSave(saves.exportSave ? saves.exportSave(save) : JSON.stringify(save));
    const kept = same(C.parseChallenge(back.save.career.challenge), info) && same(C.parseChallenge(JSON.parse(JSON.stringify(info))), info);
    const app = src('src/App.tsx');
    const wired = /queueChallengeDilemma\(settled, finalResult\.rows/.test(app) && /queueChallengeDilemma\(settled, gp\.result\.rows/.test(app)
      && /if \(!playing \|\| playing\.over \|\| settled\.closed \|\| !after\) return;/.test(app) && /const playing = challengeRef\.current;/.test(app)
      && /challenge\?\.pending && pendingDilemma\) \{[\s\S]{0,1500}<ChallengeDecisionScreen/.test(app);
    // Fuera del Desafío no hay dilemas: sin partida de Desafío (challengeRef vacío) no se llega a queueDilemma.
    const careerOnly = /const playing = challengeRef\.current;\n    const after = settled\.management;\n    if \(!playing/.test(app);
    assert(kept && wired && careerOnly, 'MD4: en el Desafío el dilema queda pendiente tras el Gran Premio y se decide en el garaje antes de volver a la sede; el ánimo, las decisiones y el dilema pendiente se guardan con la partida; en la carrera profesional no sale',
      JSON.stringify({ kept, wired, careerOnly }));
  });

  await test('MD4.6: pantalla y capturas', async () => {
    const { ChallengeDecisionScreen } = await server.ssrLoadModule('/src/components/ChallengeDecisionScreen.tsx');
    const drivers = [{ name: 'Albonjour', number: 23, color: '#1e5bc6', morale: 15 }, { name: 'Sargentón', number: 2, color: '#1e5bc6', morale: 80 }];
    const html = renderToStaticMarkup(createElement(ChallengeDecisionScreen, { dilemma: DILEMMAS.find(d => d.id === 'pelea'), names, year: 2024, after: 'GP de España', drivers, onChoose: () => [], onDone: () => {} }));
    const screenOk = /Tus pilotos no se hablan/.test(html) && /Culpa a Albonjour/.test(html) && /Pide salir/.test(html) && (html.match(/data-option=/g) ?? []).length === 3 && /Directiva ▲/.test(html);
    const shots = ['decision-escritorio.png', 'decision-movil.png'].map(f => `docs/md4/${f}`);
    const shotsOk = shots.every(f => existsSync(f) && statSync(f).size > 20000);
    assert(screenOk && shotsOk, 'MD4: la pantalla del garaje enseña el dilema, lo que dicen los pilotos con su ánimo y las salidas con sus efectos, con capturas en escritorio y en móvil (docs/md4/)',
      JSON.stringify({ screenOk, shots: shots.map(f => [f, existsSync(f)]) }));
  });
}
