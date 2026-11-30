// MD9 — Desbloqueos entre partidas (Sprint 17). Contrato aprobado por el usuario el 28/11/2026 («Sí, adelante»):
//  1. Catálogo: 12 desbloqueos (8 ventajas iniciales y 4 retos), cada carta existe y cada uno tiene su condición.
//  2. Al acabar una partida se desbloquea lo que toca y nada más, sin repetir lo ya conseguido y aguantando un dato
//     guardado roto; la lista de las 5 mejores partidas va ordenada y sin repetidas.
//  3. Empezar con elecciones: la partida nueva lleva la ventaja y los retos elegidos, sobrevive a guardar y cargar y
//     apunta su hito en la crónica; lo no desbloqueado se rechaza; la misma semilla con las mismas elecciones da la misma
//     partida.
//  4. Efectos: la ventaja inicial actúa como una de MD5 y los retos multiplican la puntuación final; sin elecciones, la
//     puntuación es la de antes.
//  5. Pantallas: la sección del inicio, «Desbloqueos N de 12» en el menú, el recuadro del fin de partida y la lista de
//     las mejores.
//  6. Capturas y documentación: 8 capturas en docs/md9/ (inicio, fin de partida, menú y mejores partidas, en escritorio
//     y en móvil) y su explicación.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, existsSync, statSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

function memoryStorage(init = {}) {
  const map = new Map(Object.entries(init));
  return { getItem: k => (map.has(k) ? map.get(k) : null), setItem: (k, v) => { map.set(k, String(v)); }, removeItem: k => { map.delete(k); } };
}

export default async function run({ server, assert, test }) {
  const { UNLOCKS } = await server.ssrLoadModule('/src/data/unlocks.ts');
  const { PERKS } = await server.ssrLoadModule('/src/data/perks.ts');
  const U = await server.ssrLoadModule('/src/simulation/Unlocks.ts');
  const C = await server.ssrLoadModule('/src/simulation/Challenge.ts');
  const B = await server.ssrLoadModule('/src/simulation/ChallengeBoard.ts');
  const P = await server.ssrLoadModule('/src/simulation/Perks.ts');
  const S = await server.ssrLoadModule('/src/simulation/Season.ts');
  const { teamFormFor } = await server.ssrLoadModule('/src/data/seasons.ts');
  const { TEAMS } = await server.ssrLoadModule('/src/data/teams.ts');
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const SEED = 'BRV-7Q2-PALOMA', TEAM = 'williams';
  const ALL = UNLOCKS.map(u => u.id);
  // Una temporada cerrada con esos números.
  const season = (year, o = {}) => ({ year, teamId: TEAM, position: 8, points: 20, wins: 0, podiums: 0, goals: [{ kind: 'constructores', required: true, met: !o.failed }], noConfidence: false, failed: false, ...o });

  await test('MD9.1: el catálogo de desbloqueos', () => {
    const ventajas = UNLOCKS.filter(u => u.kind === 'ventaja'), retos = UNLOCKS.filter(u => u.kind === 'reto');
    const ids = new Set(ALL);
    const perksExist = UNLOCKS.every(u => u.perks.length > 0 && u.perks.every(id => PERKS.some(p => p.id === id)));
    const kinds = ventajas.every(u => u.perks.every(id => PERKS.find(p => p.id === id).rarity !== 'maldicion') && !u.bonus)
      && retos.every(u => u.perks.every(id => PERKS.find(p => p.id === id).rarity === 'maldicion') && u.bonus > 0);
    const conditions = UNLOCKS.every(u => u.condition && typeof u.condition.kind === 'string' && u.how.length > 5 && u.name && u.text);
    // Al menos uno se consigue acabando cualquier partida.
    const first = UNLOCKS.some(u => u.condition.kind === 'acabar');
    assert(UNLOCKS.length === 12 && ventajas.length === 8 && retos.length === 4 && ids.size === 12 && perksExist && kinds && conditions && first,
      'MD9: 12 desbloqueos (8 ventajas iniciales y 4 retos con maldiciones que suben la puntuación), con cartas que existen y su condición',
      JSON.stringify({ n: UNLOCKS.length, ventajas: ventajas.length, retos: retos.length, perksExist, kinds, conditions, first }));
  });

  await test('MD9.2: lo que se desbloquea al acabar y las mejores partidas', () => {
    // Partida corta y mala: solo «acabar».
    const short = U.earnedUnlocks({ score: 11000, seasons: [season(2023, { failed: true }), season(2024, { failed: true })] });
    // Partida larga: podio, victoria, 5 temporadas, 2 años cumplidos y 45.000 puntos, sin título.
    const long = U.earnedUnlocks({ score: 45000, seasons: [season(2023), season(2024, { podiums: 2 }), season(2025, { wins: 1, podiums: 3 }), season(2026, { failed: true }), season(2027, { failed: true })] });
    const longOk = same(long, ['contable', 'patrocinador', 'psicologo', 'mecanicos', 'amigo', 'motor', 'tunel', 'reto-directiva', 'reto-gafe']);
    // Campeón: también el genio y «Todo en contra».
    const champ = U.earnedUnlocks({ score: 30000, seasons: [season(2023, { position: 1, wins: 8, podiums: 15 })] });
    const champOk = champ.includes('genio') && champ.includes('reto-todo') && !champ.includes('reto-sobrepeso');
    const store = memoryStorage();
    const a = U.recordUnlocks(store, { score: 11000, seasons: [season(2023)] });
    const b = U.recordUnlocks(store, { score: 11000, seasons: [season(2023)] });
    const c = U.recordUnlocks(store, { score: 25000, seasons: [season(2023), season(2024), season(2025)] });
    const record = same(a, ['contable']) && b.length === 0 && same(c, ['psicologo', 'mecanicos', 'amigo']) && same(U.readUnlocks(store), ['contable', 'psicologo', 'mecanicos', 'amigo']);
    const broken = same(U.readUnlocks(memoryStorage({ [U.CHALLENGE_UNLOCKS_KEY]: '{roto' })), []) && same(U.readUnlocks(memoryStorage({ [U.CHALLENGE_UNLOCKS_KEY]: '["genio","inventado","genio"]' })), ['genio'])
      && same(U.recordUnlocks(memoryStorage({ [U.CHALLENGE_UNLOCKS_KEY]: 'null' }), { score: 1, seasons: [season(2023)] }), ['contable']);
    // Las 5 mejores: ordenadas, sin repetir la misma partida y con su puesto.
    const top = memoryStorage();
    const run = (seed, score) => ({ score, seasons: 2, seed, teamId: TEAM, team: 'Vowlliams', from: 2023, to: 2024, endedAt: '2026-11-28T10:00:00.000Z' });
    const places = [U.recordTop(top, run('A', 10)), U.recordTop(top, run('B', 30)), U.recordTop(top, run('B', 30)), U.recordTop(top, run('C', 20)), U.recordTop(top, run('D', 5)), U.recordTop(top, run('E', 40)), U.recordTop(top, run('F', 1)), U.recordTop(top, run('G', 50))];
    const list = U.readTop(top).map(e => e.score);
    const topOk = same(list, [50, 40, 30, 20, 10]) && same(places, [1, 1, 1, 2, 4, 1, 0, 1]) && same(U.readTop(memoryStorage({ [U.CHALLENGE_TOP_KEY]: '{' })), []);
    assert(same(short, ['contable']) && longOk && champOk && record && broken && topOk,
      'MD9: al acabar se desbloquea lo que toca y nada más, sin repetir lo ya conseguido y aguantando un dato roto; las 5 mejores partidas van ordenadas y sin repetidas',
      JSON.stringify({ short, long, champ, a, b, c, broken, list, places }));
  });

  await test('MD9.3: empezar con la ventaja y los retos elegidos', () => {
    const owned = ['tunel', 'reto-gafe', 'reto-directiva'];
    const choice = { perk: 'tunel', retos: ['reto-gafe'] };
    const a = C.newChallenge(TEAM, SEED, choice, owned), b = C.newChallenge(TEAM, SEED, choice, owned);
    const info = a.career.challenge;
    const ids = C.perkIds(info);
    const carried = same(info.start, choice) && ids.includes('tunel-nocturno') && ids.includes('gafe') && info.perks.every(p => p.event === 'desbloqueo' && p.since === 0 && p.year === 2023);
    const chronicle = (info.chronicle ?? []).filter(e => e.round === 0 && e.year === 2023);
    const noted = chronicle.some(e => e.kind === 'desbloqueo' && e.text.includes('Túnel de noche')) && chronicle.some(e => e.kind === 'reto' && (e.title + e.text).includes('Gafe'));
    // El evento de inicio no ofrece lo que ya tienes.
    const eventOk = info.event && info.event.cards.every(card => card.perks.every(id => !ids.includes(id)));
    const reloaded = C.parseChallenge(JSON.parse(JSON.stringify(info)));
    const survives = same(reloaded.start, choice) && same(C.perkIds(reloaded), ids) && reloaded.chronicle.length === info.chronicle.length;
    const repeat = same(a.career.challenge, b.career.challenge) && same(a.career.management.board, b.career.management.board);
    // Lo no desbloqueado (o mal elegido) se rechaza: la partida empieza como si no se eligiera nada.
    const plain = C.newChallenge(TEAM, SEED).career.challenge;
    const locked = C.newChallenge(TEAM, SEED, { perk: 'genio', retos: ['reto-todo'] }, owned).career.challenge;
    const wrongKind = C.newChallenge(TEAM, SEED, { perk: 'reto-gafe' }, owned).career.challenge;
    const rejected = same(locked, plain) && same(wrongKind, plain) && !plain.start && !plain.perks;
    assert(carried && noted && eventOk && survives && repeat && rejected,
      'MD9: la partida nueva lleva la ventaja y los retos elegidos desde el primer Gran Premio, sobrevive a guardar y cargar y lo apunta en la crónica; lo no desbloqueado se rechaza y la misma semilla con las mismas elecciones da la misma partida',
      JSON.stringify({ carried, noted, eventOk, survives, repeat, rejected, start: info.start, ids, chronicle: chronicle.map(e => [e.kind, e.title]) }));
  });

  await test('MD9.4: los efectos de la ventaja y de los retos', () => {
    const form = teamFormFor(2023);
    const withPerk = C.newChallenge(TEAM, SEED, { perk: 'tunel' }, ['tunel']).career.challenge;
    const faster = P.perkForm(form, C.perkIds(withPerk), TEAM)[TEAM].carPerformance > form[TEAM].carPerformance;
    const money = P.perRound(C.perkIds(C.newChallenge(TEAM, SEED, { perk: 'contable' }, ['contable']).career.challenge)).money === 80;
    const factor = U.scoreFactor(undefined) === 1 && Math.abs(U.scoreFactor({ retos: ['reto-gafe', 'reto-todo'] }) - 1.65) < 1e-9 && Math.abs(U.scoreFactor({ retos: ALL.filter(id => id.startsWith('reto-')) }) - 2) < 1e-9;
    // El despido con y sin retos: la misma partida, la puntuación multiplicada solo con retos.
    const fresh = C.newChallenge(TEAM, SEED);
    const base = { season: fresh.career.season, championship: { version: 1, races: [] }, components: fresh.career.components, program: fresh.career.program, management: fresh.career.management };
    const rounds = S.seasonRounds(base.season);
    const order = B.gridOrder(form);
    const bad = { ...base, championship: { version: 1, races: Array.from({ length: rounds }, (_, k) => ({ id: `r${k}`, circuitId: 'x', format: 'gp', rows: order.map((id, i) => ({ driverCode: id.slice(0, 3).toUpperCase(), driverName: id, teamId: id, teamName: TEAMS[id].name, position: id === TEAM ? 20 : i + 1, points: id === TEAM ? 0 : Math.max(0, 10 - i) })) })) } };
    const fire = info => { let x = info; for (let i = 0; i < 2; i++) x = C.closeChallengeSeason(x, bad, { season: base.season, management: base.management }).challenge; return x; };
    const plain = fire({ seed: SEED }), hard = fire({ seed: SEED, start: { retos: ['reto-gafe'] } });
    const scores = Boolean(plain.over && hard.over) && plain.over.score === B.challengeScore(plain.seasons) && hard.over.score === Math.round(B.challengeScore(hard.seasons) * 1.15);
    assert(faster && money && factor && scores, 'MD9: la ventaja inicial actúa como una de MD5 y los retos multiplican la puntuación final; sin retos, la puntuación es la de antes',
      JSON.stringify({ faster, money, factor, scores, plain: plain.over, hard: hard.over }));
  });

  await test('MD9.5: las pantallas de los desbloqueos', async () => {
    const { ChallengeStartScreen } = await server.ssrLoadModule('/src/components/ChallengeStartScreen.tsx');
    const { ChallengeEndScreen } = await server.ssrLoadModule('/src/components/ChallengeEndScreen.tsx');
    const { GameMenuScreen } = await server.ssrLoadModule('/src/components/GameMenuScreen.tsx');
    const { ChallengeChronicleScreen } = await server.ssrLoadModule('/src/components/ChallengeChronicle.tsx');
    const start = renderToStaticMarkup(createElement(ChallengeStartScreen, { onStart() {}, onBack() {}, unlocked: ['contable', 'reto-gafe'] }));
    const startOk = start.includes('Desbloqueos') && (start.match(/data-unlock=/g) ?? []).length === 12 && (start.match(/data-locked/g) ?? []).length === 10
      && start.includes('Aguanta 5 temporadas') === false && start.includes('Gana una carrera') && start.includes('+15 %');
    const startEmpty = renderToStaticMarkup(createElement(ChallengeStartScreen, { onStart() {}, onBack() {} }));
    const emptyOk = (startEmpty.match(/data-locked/g) ?? []).length === 12;
    const seasons = [season(2023, { failed: true }), season(2024, { failed: true })];
    const end = renderToStaticMarkup(createElement(ChallengeEndScreen, { challenge: { seed: SEED, seasons, over: { year: 2024, score: 12000, seasons: 2, unlocked: ['contable', 'patrocinador'] } }, teamId: TEAM, onNew() {}, onMenu() {} }));
    const endOk = end.includes('Desbloqueado para la próxima partida') && end.includes('Contable creativo') && end.includes('Patrocinador generoso') && (end.match(/data-unlocked=/g) ?? []).length === 2;
    const endNone = !renderToStaticMarkup(createElement(ChallengeEndScreen, { challenge: { seed: SEED, seasons, over: { year: 2024, score: 12000, seasons: 2 } }, teamId: TEAM, onNew() {}, onMenu() {} })).includes('Desbloqueado para');
    const endRetos = renderToStaticMarkup(createElement(ChallengeEndScreen, { challenge: { seed: SEED, seasons, start: { retos: ['reto-gafe'] }, over: { year: 2024, score: 13800, seasons: 2 } }, teamId: TEAM, onNew() {}, onMenu() {} })).includes('Retos ×1,15');
    const menuProps = { current: null, slots: [], onContinue() {}, onNew() {}, onLoad() {}, onFree() {}, onChallenge() {} };
    const menu = renderToStaticMarkup(createElement(GameMenuScreen, { ...menuProps, challengeUnlocks: 3 }));
    const menuOk = menu.includes('Desbloqueos: 3 de 12') && !renderToStaticMarkup(createElement(GameMenuScreen, menuProps)).includes('Desbloqueos:');
    const game = { seed: SEED, team: 'Vowlliams', from: 2023, to: 2024, score: 12000, seasons: 2, chronicle: [] };
    const top = [{ score: 50000, seasons: 6, seed: 'A-1', teamId: TEAM, team: 'Vowlliams', from: 2023, to: 2028, endedAt: '' }, { score: 12000, seasons: 2, seed: SEED, teamId: TEAM, team: 'Vowlliams', from: 2023, to: 2024, endedAt: '', retos: ['reto-gafe'] }];
    const history = renderToStaticMarkup(createElement(ChallengeChronicleScreen, { games: [game], top, title: 'Partidas anteriores', onBack() {} }));
    const topOk = history.includes('Mejores partidas') && (history.match(/data-top=/g) ?? []).length === 2 && history.indexOf('50.000') < history.indexOf('12.000');
    const app = src('src/App.tsx');
    const wired = /recordUnlocks\(/.test(app) && /recordTop\(/.test(app) && /readUnlocks\(/.test(app) && /challengeUnlocks=/.test(app) && /newChallenge\(teamId, seed, choice/.test(app);
    assert(startOk && emptyOk && endOk && endNone && endRetos && menuOk && topOk && wired,
      'MD9: «Desbloqueos» en el inicio (lo bloqueado con lo que hace falta), el recuadro «Desbloqueado para la próxima partida», «Desbloqueos N de 12» en el menú y las 5 mejores partidas en «Partidas anteriores»',
      JSON.stringify({ startOk, emptyOk, endOk, endNone, endRetos, menuOk, topOk, wired }));
  });

  await test('MD9.6: capturas y documentación', () => {
    const shots = ['inicio-escritorio.png', 'inicio-movil.png', 'despido-escritorio.png', 'despido-movil.png', 'menu-escritorio.png', 'menu-movil.png', 'mejores-escritorio.png', 'mejores-movil.png'].map(f => `docs/md9/${f}`);
    const shotsOk = shots.every(f => existsSync(f) && statSync(f).size > 20000);
    const doc = existsSync('docs/md9-desbloqueos.md') ? src('docs/md9-desbloqueos.md') : '';
    const docOk = doc.includes('MD9') && doc.includes('Probado en el juego') && UNLOCKS.every(u => doc.includes(u.name));
    assert(shotsOk && docOk, 'MD9: capturas del inicio, el fin de partida, el menú y las mejores partidas en escritorio y en móvil (docs/md9/), y la explicación con los 12 desbloqueos',
      JSON.stringify({ shots: shots.map(f => [f, existsSync(f)]), docOk }));
  });
}
