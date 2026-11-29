// MD19 — Ruedas de prensa (Sprint 17). Contrato aprobado por el usuario el 29/11/2026 («Sí, adelante», opción A):
//  1. Cuándo salen: solo en el Desafío, tras los momentos que las provocan, como mucho una por ronda y nunca con un
//     dilema; en muchas partidas, de media una cada 2 a 4 Grandes Premios; misma semilla mismas ruedas, se guardan en la
//     partida y las partidas de antes cargan bien.
//  2. El banco: 30 preguntas o más con tres respuestas, 2 a 3 por rueda y sin repetir en la temporada, solo parodia, con
//     tu equipo (nombre de MD17), tus pilotos y los rivales.
//  3. Los efectos: cada tipo de respuesta mueve el ánimo, la junta, los seguidores y el pique en la dirección esperada y
//     dentro de sus límites; las mismas respuestas dan lo mismo.
//  4. Las consecuencias: publicaciones en Rebufo y una entrada en la crónica, y el pique se decide en el Gran Premio
//     siguiente.
//  5. Sin cambios en el rendimiento salvo lo que el ánimo ya hacía; MD4, MD7 y MD8 siguen pasando.
//  6. En el juego, capturas de escritorio y móvil en docs/md19/ con su explicación.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

export default async function run({ server, assert, test }) {
  const { PRESS_QUESTIONS, REPORTERS, PRESS_TONES, questionById } = await server.ssrLoadModule('/src/data/press.ts');
  const P = await server.ssrLoadModule('/src/simulation/Press.ts');
  const C = await server.ssrLoadModule('/src/simulation/Challenge.ts');
  const D = await server.ssrLoadModule('/src/simulation/Dilemmas.ts');
  const saves = await server.ssrLoadModule('/src/simulation/SaveGame.ts');
  const { realBrandIn } = await server.ssrLoadModule('/src/data/teamIdentity.ts');
  const { pairOf } = await server.ssrLoadModule('/src/simulation/Contracts.ts');
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const SEED = 'BRV-7Q2-PALOMA';
  const fresh = C.newChallenge('williams', SEED);
  const management = fresh.career.management, pair = pairOf(management.contracts, 'williams');
  const board = { ...management.board, confidence: 60, history: [] };
  const dnames = { A: 'Albonjour', B: 'Sargentón', RIVAL: 'Escudería Alfa Torero', RESERVA: 'Joven Promesa' };
  const pnames = { EQUIPO: 'Escudería Lince', PILOTO: 'Albonjour', COMPANERO: 'Sargentón', RIVAL: 'Errari', CIRCUITO: 'Bakú', PUESTO: 2 };
  const pts = p => (p <= 10 ? [25, 18, 15, 12, 10, 8, 6, 4, 2, 1][p - 1] : 0);

  // Temporadas de 22 Grandes Premios con dilemas y prensa, como en App (dilema primero, prensa después).
  const season = (seed, lo, hi, answer = () => 'diplomatica') => {
    let x = [...seed].reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0, 2166136261);
    const rnd = () => { x = (Math.imul(x, 1103515245) + 12345) >>> 0; return x / 4294967296; };
    let info = { seed }, clash = false, back2back = false, last = -9;
    const out = [];
    for (let round = 1; round <= 22; round++) {
      const results = [0, 1].map(() => { const p = lo + Math.floor(rnd() * (hi - lo + 1)); return { position: p, points: pts(p) }; });
      info = C.queueDilemma(info, 2023, round, { results, balance: 20000, activeProjects: round % 2, reserve: null, confidence: 60, morale: [70, 70] }, dnames, pair);
      const before = info;
      info = C.queuePress(info, 2023, round, { results, done: round, rounds: 22 }, pnames, pair, 'ferrari');
      if (info.pending && info.press?.pending && info.press.pending.round === round && info.pending.round === round) clash = true;
      if (before.pending && info !== before) clash = true;
      if (info.pending) info = C.closeDilemma(C.decideDilemma(info, D.dilemmaById(info.pending.id).options[0].id, { finance: management.finance, board: management.board, program: fresh.career.program, teamId: 'williams', round, raceIndex: round }).challenge);
      if (info.press?.pending) {
        const p = info.press.pending;
        if (round - last < 2) back2back = true;
        last = round;
        out.push({ round, moment: p.moment, questions: p.questions });
        info = C.closePress(C.answerPress(info, p.questions.map((id, i) => answer(round, i)), board).challenge);
      }
    }
    return { out, clash, back2back, info };
  };

  await test('MD19.1: cuándo salen', () => {
    // Momentos: victoria, podio, mitad de temporada, desastre o rutina.
    const m = r => P.pressMoment({ results: r, done: 5, rounds: 22 });
    const moments = m([{ position: 1, points: 25 }, { position: 9, points: 2 }]) === 'victoria' && m([{ position: 3, points: 15 }, { position: 12, points: 0 }]) === 'podio'
      && m([{ position: 14, points: 0 }, { position: null, points: 0 }]) === 'desastre' && m([{ position: 8, points: 4 }, { position: 12, points: 0 }]) === 'rutina'
      && P.pressMoment({ results: [{ position: 8, points: 4 }, { position: 12, points: 0 }], done: 11, rounds: 22 }) === 'mitad';
    // Nunca con un dilema de esa ronda, ni con otra pendiente, ni en dos rondas seguidas, ni con la partida acabada.
    const ctx = { results: [{ position: 1, points: 25 }, { position: 2, points: 18 }], done: 6, rounds: 22 };
    const withDilemma = { seed: SEED, pending: { year: 2023, round: 6, id: 'mecanicos', names: dnames, driverIds: pair } };
    const blocked = C.queuePress(withDilemma, 2023, 6, ctx, pnames, pair, 'ferrari') === withDilemma
      && C.queuePress({ seed: SEED, over: { year: 2023, score: 1, seasons: 1 } }, 2023, 6, ctx, pnames, pair, 'ferrari').press === undefined
      && P.pickPress(1, 'victoria', [], 1) === null;
    // Frecuencia: tres tipos de equipo, 30 partidas cada uno.
    const profiles = { arriba: [1, 6], medio: [5, 14], abajo: [11, 20] };
    const stats = {};
    let clash = false, back2back = false, perRound = true;
    for (const [name, [lo, hi]] of Object.entries(profiles)) {
      const counts = Array.from({ length: 30 }, (_, g) => { const r = season(`SEM-${g}-${name.toUpperCase()}`, lo, hi); clash ||= r.clash; back2back ||= r.back2back; perRound &&= new Set(r.out.map(o => o.round)).size === r.out.length; return r.out.length; });
      const avg = counts.reduce((a, b) => a + b, 0) / counts.length;
      stats[name] = { media: +(22 / avg).toFixed(2), min: Math.min(...counts), max: Math.max(...counts) };
    }
    const often = Object.values(stats).every(st => st.media >= 2 && st.media <= 4);
    const a = season(SEED, 5, 14).out, b = season(SEED, 5, 14).out;
    // Se guarda en la partida; las de antes cargan sin prensa; una prensa rota se descarta.
    const played = season(SEED, 1, 6).info;
    const save = saves.createSave({ ...fresh, career: { ...fresh.career, challenge: played }, savedAt: '2026-11-29T10:00:00.000Z', race: null });
    const back = saves.importSave(JSON.stringify(save));
    const kept = Boolean(played.press?.log.length) && same(C.parseChallenge(back.save.career.challenge).press, played.press);
    const old = C.parseChallenge({ seed: SEED, morale: { x: 50 } }).press === undefined;
    const broken = C.parseChallenge({ seed: SEED, press: { log: [{ year: 2023, round: 3, questions: ['no-existe'], answers: ['picante'], headline: 'x' }] } }).press === undefined;
    // Solo en el Desafío: la prensa sale desde queueChallengeDilemma (que sale si no hay Desafío) y la pantalla pide Desafío.
    const app = src('src/App.tsx');
    const wired = /next = queuePress\(next, year, round,/.test(app) && /const playing = challengeRef\.current;\n    const after = settled\.management;\n    if \(!playing/.test(app)
      && /currentView === 'home' && mode === 'career' && challenge && pendingPress\) \{[\s\S]{0,2600}<ChallengePressScreen/.test(app)
      && app.indexOf('<ChallengePressScreen') < app.indexOf('<ChallengeDecisionScreen');
    assert(moments && blocked && !clash && !back2back && perRound && often && a.length > 0 && same(a, b) && kept && old && broken && wired,
      'MD19: la rueda de prensa sale solo en el Desafío tras su momento, como mucho una por ronda, nunca con un dilema ni dos rondas seguidas, de media una cada 2 a 4 Grandes Premios; la misma semilla da las mismas; se guarda y las partidas de antes cargan',
      JSON.stringify({ moments, blocked, clash, back2back, perRound, stats, same: same(a, b), kept, old, broken, wired }));
  });

  await test('MD19.2: el banco de preguntas', () => {
    const ids = new Set(PRESS_QUESTIONS.map(q => q.id));
    const shape = PRESS_QUESTIONS.length >= 30 && ids.size === PRESS_QUESTIONS.length
      && PRESS_QUESTIONS.every(q => q.text && REPORTERS[q.reporter] && ['PILOTO', 'COMPANERO', 'RIVAL'].includes(q.spicy) && PRESS_TONES.every(t => q.answers[t]?.length > 10));
    const moments = new Set(PRESS_QUESTIONS.map(q => q.when));
    const all = JSON.stringify({ PRESS_QUESTIONS, REPORTERS });
    const real = /\b(Ferrari|Mercedes|Red Bull|McLaren|Alonso|Verstappen|Hamilton|Sainz|Leclerc|Norris|Pirelli|Shell|Rolex|Marca|AS|Autosport|Gazzetta dello Sport)\b/;
    const texts = PRESS_QUESTIONS.flatMap(q => [q.text, ...PRESS_TONES.map(t => q.answers[t])]).concat(REPORTERS.flatMap(r => [r.name, r.outlet]));
    const parody = !real.test(all) && texts.every(t => !realBrandIn(t));
    // Huecos: todo se rellena; la picante habla de quien defiende o del rival.
    const filled = texts.every(t => !/\{[A-Z]+\}/.test(P.fillPress(t, pnames)));
    const spicyNamed = PRESS_QUESTIONS.every(q => q.answers.picante.includes(`{${q.spicy}}`) || q.text.includes(`{${q.spicy}}`));
    // De 2 a 3 por rueda, sin repetir en la temporada.
    const runs = ['AAA-2B2-TAPA', 'XKQ-9M3-CHURRO', SEED, 'QQQ-7R8-MOJITO'].flatMap(s => [season(s, 1, 6), season(s, 5, 14), season(s, 11, 20)]);
    const sizes = runs.every(r => r.out.every(o => o.questions.length >= 2 && o.questions.length <= 3 && o.questions.every(id => questionById(id))));
    const noRepeat = runs.every(r => { const qs = r.out.flatMap(o => o.questions); return new Set(qs).size === qs.length; });
    // Tu equipo con el nombre de MD17: la fuerza del año ya lleva tu nombre y App lo usa para {EQUIPO}.
    const identity = { name: 'Escudería Lince', shortName: 'Lince', colors: ['#1f8a4c', '#f2c230', '#ffffff'] };
    const lince = C.newChallenge('williams', SEED, undefined, [], identity).career.season.form.williams.name === 'Escudería Lince';
    const app = src('src/App.tsx');
    const names = /\{ EQUIPO: form\[teamId\]\?\.name \?\? TEAMS\[teamId\]\?\.name \?\? teamId, PILOTO: drivers\[byPlace\[0\]\]\.lastName, COMPANERO: drivers\[byPlace\[1\]\]\.lastName, RIVAL: names\.RIVAL,/.test(app);
    assert(shape && moments.size >= 5 && parody && filled && spicyNamed && sizes && noRepeat && lince && names,
      'MD19: el banco tiene 30 preguntas o más de periodistas de parodia con tres respuestas cada una, de 2 a 3 por rueda y sin repetir en la temporada, con tu equipo (nombre de MD17), tus pilotos y el rival',
      JSON.stringify({ count: PRESS_QUESTIONS.length, shape, moments: [...moments], parody, filled, spicyNamed, sizes, noRepeat, lince, names }));
  });

  await test('MD19.3: los efectos de cada respuesta', () => {
    const qPiloto = PRESS_QUESTIONS.find(q => q.spicy === 'PILOTO'), qComp = PRESS_QUESTIONS.find(q => q.spicy === 'COMPANERO'), qRival = PRESS_QUESTIONS.find(q => q.spicy === 'RIVAL');
    const pending = { year: 2023, round: 6, moment: 'podio', questions: [qPiloto.id, qComp.id, qRival.id], names: pnames, driverIds: pair, rivalId: 'ferrari' };
    const info = { seed: SEED, morale: { [pair[0]]: 70, [pair[1]]: 70 }, feed: { posts: [], unread: 0, followers: 100000 }, press: { log: [], pending } };
    const run = (answers, base = info, b = board) => C.answerPress(base, answers, b);
    const dip = run(['diplomatica', 'diplomatica', 'diplomatica']);
    const pic = run(['picante', 'picante', 'picante']);
    const gua = run(['guasa', 'guasa', 'guasa']);
    const f = r => r.challenge.feed.followers - 100000, j = r => r.board.confidence - 60, mo = (r, i) => r.challenge.morale[pair[i]] - 70;
    const directions = j(dip) > 0 && f(dip) > 0 && mo(dip, 0) === 0 && !dip.challenge.press.pique
      && j(pic) < 0 && mo(pic, 0) > 0 && mo(pic, 1) > 0 && f(pic) > f(dip) && pic.challenge.press.pique?.rivalId === 'ferrari' && pic.challenge.press.pique.rival === 'Errari'
      && j(gua) < j(dip) && f(gua) > f(pic) && mo(gua, 0) === 0 && !gua.challenge.press.pique
      && pic.board.history.at(-1).reason === 'Rueda de prensa';
    // Dentro de sus límites: la junta y el ánimo entre 0 y 100, los seguidores nunca por debajo de 1000; como mucho ±9 de junta.
    const top = run(['diplomatica', 'diplomatica', 'diplomatica'], { ...info, morale: { [pair[0]]: 98, [pair[1]]: 99 } }, { ...board, confidence: 99 });
    const highMorale = run(['picante', 'picante', 'guasa'], { ...info, morale: { [pair[0]]: 98, [pair[1]]: 99 } });
    const floor = run(['guasa', 'guasa', 'guasa'], info, { ...board, confidence: 2 });
    const lowFans = C.resolvePique({ seed: SEED, feed: { posts: [], unread: 0, followers: 1500 }, press: { log: [], pique: { year: 2023, round: 1, rivalId: 'ferrari', rival: 'Errari' } } }, 2023, 2, 9, 3, board);
    const bounded = top.board.confidence === 100 && highMorale.challenge.morale[pair[0]] === 100 && highMorale.challenge.morale[pair[1]] === 100 && floor.board.confidence === 0
      && lowFans.challenge.feed.followers === 1000 && [dip, pic, gua].every(r => Math.abs(r.outcome.board) <= 9);
    // Lo mismo con las mismas respuestas; contestar dos veces o mal no cambia nada; el titular es la frase más sonada.
    const again = run(['picante', 'picante', 'picante']);
    const twice = C.answerPress(pic.challenge, ['guasa', 'guasa', 'guasa'], pic.board);
    const wrong = run(['picante']).outcome === null && run(['grito', 'guasa', 'guasa']).outcome === null;
    const headline = gua.outcome.headline === P.fillPress(qPiloto.answers.guasa, pnames).replace(/\.$/, '') && pic.challenge.press.log[0].headline === pic.outcome.headline;
    const closed = C.closePress(pic.challenge).press.pending === undefined && C.closePress(pic.challenge).press.log.length === 1;
    assert(directions && bounded && same(again, pic) && twice.outcome === null && same(twice.challenge, pic.challenge) && wrong && headline && closed,
      'MD19: la diplomática sube la junta; la picante anima al piloto que defiendes o deja un pique con el rival y baja la junta; la de guasa trae más seguidores y baja la junta; todo dentro de sus límites y siempre igual con las mismas respuestas',
      JSON.stringify({ directions, bounded, again: same(again, pic), twice: twice.outcome === null, wrong, headline, closed, dip: [j(dip), f(dip)], pic: [j(pic), f(pic), mo(pic, 0)], gua: [j(gua), f(gua)] }));
  });

  await test('MD19.4: publicaciones, crónica y pique', () => {
    const headline = 'Que lloren menos y trabajen más';
    const vars = { EQUIPO: 'Escudería Lince', PILOTO: 'Albonjour', DECISION: headline, RIVAL: 'Errari' };
    const accounts = { team: { name: 'Escudería Lince', handle: 'Lince' }, rival: { name: 'Errari', handle: 'Errari' } };
    const posts = C.withRebufo({ seed: SEED }, 'prensa-2023-6', ['prensa'], 2, vars, accounts, ['Escudería Lince']).feed?.posts ?? [];
    const rebufo = posts.length === 2 && posts.every(p => p.trigger === 'prensa') && posts.some(p => p.text.includes(headline));
    const won = C.withRebufo({ seed: SEED }, 'pique-2023-7', ['piqueGanado'], 2, vars, accounts, []).feed?.posts ?? [];
    const lost = C.withRebufo({ seed: SEED }, 'pique-2023-7', ['piquePerdido'], 2, vars, accounts, []).feed?.posts ?? [];
    const piquePosts = won.length === 2 && lost.length === 2 && won.every(p => p.text.includes('Errari') || p.text.includes('Lince'));
    const told = C.withChronicle({ seed: SEED }, [{ id: 'prensa-2023-6', kind: 'prensa', year: 2023, round: 6, vars: { DECISION: headline, EQUIPO: 'Escudería Lince', CIRCUITO: 'Bakú' } }]);
    const chronicle = told.chronicle.length === 1 && told.chronicle[0].kind === 'prensa' && `${told.chronicle[0].title} ${told.chronicle[0].text}`.includes(headline);
    // El pique se decide en el Gran Premio siguiente.
    const pique = { year: 2023, round: 6, rivalId: 'ferrari', rival: 'Errari' };
    const base = { seed: SEED, feed: { posts: [], unread: 0, followers: 100000 }, press: { log: [{ year: 2023, round: 6, moment: 'podio', questions: [PRESS_QUESTIONS[1].id, PRESS_QUESTIONS[20].id], answers: ['picante', 'diplomatica'], headline }], pique } };
    const sameRound = C.resolvePique(base, 2023, 6, 1, 5, board);
    const ahead = C.resolvePique(base, 2023, 7, 4, 6, board), behind = C.resolvePique(base, 2023, 7, 8, 2, board), dnf = C.resolvePique(base, 2023, 7, null, null, board);
    const nextYear = C.resolvePique(base, 2024, 1, 1, 9, board);
    const decided = sameRound.result === null && sameRound.challenge === base
      && ahead.result.won && ahead.board.confidence > 60 && ahead.challenge.feed.followers > 100000 && !ahead.challenge.press.pique && ahead.challenge.press.log[0].pique === 'ganado'
      && !behind.result.won && behind.board.confidence < 60 && behind.challenge.feed.followers < 100000 && behind.challenge.press.log[0].pique === 'perdido'
      && dnf.result.won === false && nextYear.result === null && !nextYear.challenge.press.pique && nextYear.board === board;
    const app = src('src/App.tsx');
    const wired = /kind: 'prensa', year: press\.year, round: press\.round/.test(app) && /\['prensa'\], 2, \{ DECISION: outcome\.headline \}/.test(app)
      && /resolvePique\(next, year, round, bestOf\(teamId\), bestOf\(next\.press\.pique\.rivalId\), managed\.board\)/.test(app) && /'piqueGanado' : 'piquePerdido'/.test(app)
      && app.indexOf('resolvePique(next, year') < app.indexOf('next = queuePress(next, year');
    assert(rebufo && piquePosts && chronicle && decided && wired,
      'MD19: la rueda de prensa sale en Rebufo y en la crónica con su titular, y el pique se decide en el Gran Premio siguiente (por delante del rival se gana, por detrás se pierde)',
      JSON.stringify({ rebufo, piquePosts, chronicle, decided, wired, posts: posts.map(p => p.text) }));
  });

  await test('MD19.5: sin cambios en el rendimiento', () => {
    // La prensa solo la leen el Desafío, App y su pantalla: ni el motor ni la simulación rápida saben de ella.
    const files = dir => readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(`${dir}/${e.name}`) : /\.(ts|tsx)$/.test(e.name) ? [`${dir}/${e.name}`] : []));
    const users = files('src').filter(f => /from '[./]+(simulation\/)?Press'|from '[./]+(data\/)?press'|(challenge|info|next|playing)\??\.press\b/.test(src(f))).map(f => f.replace(/^src\//, '')).sort();
    const allowed = ['App.tsx', 'components/ChallengePressScreen.tsx', 'simulation/Challenge.ts', 'simulation/Press.ts'];
    const contained = users.every(f => allowed.includes(f));
    // El ánimo sigue siendo lo único que llega a la simulación (MD4); la prensa no toca dinero, desarrollo ni coche.
    const press = src('src/simulation/Press.ts');
    const noPerf = !/carPerformance|reliability|FinanceState|DevelopmentProgram|charge\(|credit\(/.test(press);
    const catalog = src('tests/catalog.mjs');
    const neighbours = ['dilemmas-md4', 'rebufo-md7', 'chronicle-md8', 'press-md19'].every(id => catalog.includes(`"id": "${id}"`));
    assert(contained && noPerf && neighbours, 'MD19: la prensa no cambia el rendimiento (solo mueve el ánimo, que ya contaba en la simulación rápida) y MD4, MD7 y MD8 siguen en la suite',
      JSON.stringify({ users, contained, noPerf, neighbours }));
  });

  await test('MD19.6: pantalla y capturas', async () => {
    const { ChallengePressScreen } = await server.ssrLoadModule('/src/components/ChallengePressScreen.tsx');
    const qRival = PRESS_QUESTIONS.find(q => q.id === 'v-legal');
    const view = { reporter: REPORTERS[qRival.reporter], text: P.fillPress(qRival.text, pnames), answers: PRESS_TONES.map(tone => ({ tone, text: P.fillPress(qRival.answers[tone], pnames), tags: P.toneTags(qRival, tone, pnames) })) };
    const html = renderToStaticMarkup(createElement(ChallengePressScreen, { year: 2023, after: 'GP de Azerbaiyán', moment: 'victoria', team: 'Escudería Lince', questions: [view, view], onFinish: () => null, onDone: () => {} }));
    const screenOk = /En Errari dicen que vuestro coche no es legal/.test(html) && /Hans Kurvenmeister/.test(html) && (html.match(/data-tone="(diplomatica|picante|guasa)"/g) ?? []).length === 3
      && /Directiva ▲/.test(html) && /Pique con Errari/.test(html) && /Pregunta 1 de 2/.test(html) && /prensa\.webp/.test(html) && /Tras la victoria/.test(html);
    const shots = ['prensa-escritorio.png', 'prensa-movil.png', 'titular-escritorio.png'].map(f => `docs/md19/${f}`);
    const shotsOk = shots.every(f => existsSync(f) && statSync(f).size > 20000);
    const doc = existsSync('docs/md19-ruedas-de-prensa.md') && /Probado en el juego/.test(src('docs/md19-ruedas-de-prensa.md'));
    assert(screenOk && shotsOk && doc, 'MD19: la sala de prensa enseña la pregunta del periodista y las tres respuestas con lo que mueven, con capturas en escritorio y móvil (docs/md19/) y su explicación',
      JSON.stringify({ screenOk, doc, shots: shots.map(f => [f, existsSync(f)]) }));
  });
}
