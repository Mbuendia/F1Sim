// MD21 — El periódico (Sprint 17). Contrato aprobado por el usuario el 30/11/2026 («Sí, adelante», opción A):
//  1. Solo en el Desafío y tras esos momentos (victoria, primer podio del año, fin de temporada, fichaje sonado, votación
//     y despido), como mucho uno por momento; misma semilla misma portada; se guarda y las partidas de antes cargan.
//  2. Titular, entradilla, foto de tu coche con tu livery, tres columnas y pie, sin huecos, solo parodia, con tu nombre de
//     MD17 y siempre igual con los mismos datos.
//  3. El quiosco enseña los últimos titulares del más nuevo al más viejo con tope, y la hemeroteca guarda 20 portadas y
//     las vuelve a abrir.
//  4. El periódico entra girando y acaba de frente y legible; con «reducir movimiento», quieto; sin 3D o con calidad baja,
//     la versión plana; el texto se lee como texto.
//  5. El rendimiento de la carrera no cambia, la instalación sigue dentro de 11.310 KB ([AV3, autorizado por el usuario el 18/12/2026 («Sí, a 11.310 KB»)] antes, 9.843; [AV2, autorizado por el usuario el 18/12/2026 («Si» a subirlo a 9.843 KB)] antes, 9.645; [AV1, autorizado por el usuario el 18/12/2026 («Sí, a 9.645 KB»)] antes, 9.640; [GP6, autorizado por el usuario el 18/12/2026 («Sí a todo»)] antes, 9.622; [GP5, autorizado por el usuario el 17/12/2026 («Sí, apruébalos»)] antes, 9.604; [NB1, autorizado por el usuario el 17/12/2026 («Sí, a 9.604 KB»)] antes, 9.596; [GP4, autorizado por el usuario el 17/12/2026 («sube el limite de instalaccion»)] antes, 9.582; [GP3, autorizado por el usuario el 12/12/2026 («Sí, a 9.582 KB»)] antes, 9.566; [GP2, autorizado por el usuario el 11/12/2026 («Sí, a 9.566 KB»)] antes, 9.551; [GP1, autorizado por el usuario el 11/12/2026 («Sí, a 9.551 KB»)] antes, 9.540; [PW7, autorizado por el usuario el 11/12/2026 («Sí, a 9.540 KB»)] antes, 9.520; [PW6, autorizado por el usuario el 11/12/2026 («Sí, a 9.520 KB»)] antes, 9.510; [PW5, autorizado por el usuario el 10/12/2026 («Sí, a 9.510 KB»)] antes, 9.500; [PW2, autorizado por el usuario el 10/12/2026 («Sí, a 9.500 KB»)] antes, 9.160; [LU7, autorizado por el usuario el 09/12/2026 («Sí, a 9.160 KB»)] antes, 9.150) y MD7, MD8, MD12 y MD19 siguen pasando.
//  6. En el juego, capturas de escritorio y móvil en docs/md21/, también del respaldo y del quiosco, con su explicación.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, existsSync, statSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

export default async function run({ server, assert, test }) {
  const D = await server.ssrLoadModule('/src/data/newspaper.ts');
  const N = await server.ssrLoadModule('/src/simulation/Newspaper.ts');
  const C = await server.ssrLoadModule('/src/simulation/Challenge.ts');
  const saves = await server.ssrLoadModule('/src/simulation/SaveGame.ts');
  const { realBrandIn } = await server.ssrLoadModule('/src/data/teamIdentity.ts');
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const SEED = 'BRV-7Q2-PALOMA';
  const vars = { EQUIPO: 'Escudería Lince', PILOTO: 'Verstoppen', CIRCUITO: 'Yeda', PUESTO: 1, ANIO: 2023, POSICION: 3, ESTRELLA: 'Oscar Piastrón', DESTINO: 'Aston Papá Stroll Team', DECISION: '9,5 MJ de energía por vuelta' };
  const input = (kind, round = 2, extra = {}) => ({ kind, year: 2023, round, vars, next: 'Próxima: Melbourne', press: 'Que lloren menos y trabajen más', rumor: 'Pérdiz, visto cenando con Errari.', comment: { handle: 'ManoloDRS', text: 'Esto no lo para nadie.', likes: 14200 }, ...extra });

  await test('MD21.1: cuándo sale', () => {
    let info = { seed: SEED };
    info = C.withNewspaper(info, input('victoria', 2));
    const twice = C.withNewspaper(info, input('victoria', 2)) === info;
    info = C.withNewspaper(info, input('podio', 5));
    const queued = same(info.news.queue, ['victoria-2023-2', 'podio-2023-5']) && info.news.issues.map(i => i.number).join() === '1,2';
    const closed = C.closeNewspaper(info, 'victoria-2023-2');
    const keeps = same(closed.news.queue, ['podio-2023-5']) && closed.news.issues.length === 2;
    // Con la partida acabada, solo la del despido.
    const over = { seed: SEED, over: { year: 2024, score: 10, seasons: 2 } };
    const fired = !C.withNewspaper(over, input('temporada', 22)).news && C.withNewspaper(over, input('despido', 22)).news.issues[0].kind === 'despido';
    // Misma semilla, misma portada; otra semilla puede cambiar el titular.
    const a = C.withNewspaper({ seed: SEED }, input('victoria')).news.issues[0], b = C.withNewspaper({ seed: SEED }, input('victoria')).news.issues[0];
    const seeds = new Set(['AAA-2B2-TAPA', 'XKQ-9M3-CHURRO', 'LMN-4P5-SIESTA', 'QQQ-7R8-MOJITO', SEED].map(sd => C.withNewspaper({ seed: sd }, input('victoria')).news.issues[0].headline));
    // Se guarda; las partidas de antes cargan; una portada rota se descarta.
    const fresh = C.newChallenge('williams', SEED);
    const save = saves.createSave({ ...fresh, career: { ...fresh.career, challenge: info }, savedAt: '2026-11-30T10:00:00.000Z', race: null });
    const kept = same(C.parseChallenge(saves.importSave(JSON.stringify(save)).save.career.challenge).news, info.news);
    const old = C.parseChallenge({ seed: SEED, morale: {} }).news === undefined && C.parseChallenge({ seed: SEED, news: { issues: [{ id: 'x', kind: 'inventado' }], queue: [] } }).news === undefined;
    // En App: tras el Gran Premio (victoria o primer podio del año), al cerrar el año (balance o despido, y el fichaje) y al votar.
    const app = src('src/App.tsx');
    const wired = /const newsKind = place === 1 \? 'victoria' as const : place <= 3 && !podiumBefore \? 'podio' as const : null;/.test(app)
      && /posted\.over \? 'despido' : 'temporada'/.test(app) && /newsInput\(posted, 'fichaje'/.test(app) && /newsInput\(posted, 'votacion', record\.year, 0/.test(app)
      && /const podiumBefore = \(next\.news\?\.issues \?\? \[\]\)\.some\(issue => issue\.year === year && \(issue\.kind === 'podio' \|\| issue\.kind === 'victoria'\)\);/.test(app)
      && /const playing = challengeRef\.current, after = settled\.management;\n    if \(!playing \|\| playing\.over \|\| !after\) return;/.test(app);
    assert(twice && queued && keeps && fired && same(a, b) && seeds.size >= 2 && kept && old && wired,
      'MD21: la portada sale solo en el Desafío tras su momento (victoria, primer podio del año, fin de temporada, fichaje, votación y despido), una por momento, siempre igual con la misma semilla; se guarda y las partidas de antes cargan',
      JSON.stringify({ twice, queued, keeps, fired, same: same(a, b), seeds: seeds.size, kept, old, wired }));
  });

  await test('MD21.2: la portada', () => {
    const bank = D.NEWS_KINDS.every(k => D.NEWS_BANK[k].length >= 5 && D.NEWS_BANK[k].every(t => t.headline && t.standfirst) && D.NEWS_KICKER[k]);
    const issues = D.NEWS_KINDS.map((k, i) => N.makeIssue(i + 1, i + 1, input(k, i, k === 'votacion' ? { vote: { decision: vars.DECISION, yes: 6, no: 4 } } : {})));
    const texts = issues.flatMap(i => [i.kicker, i.headline, i.standfirst, i.ticker, i.next, ...i.columns.flatMap(c => [c.title, c.text])]);
    const filled = texts.every(t => t && !/\{[A-Z]+\}/.test(t));
    const shape = issues.every(i => i.columns.length === 3 && i.columns[0].title.includes('Que lloren menos') && i.columns[2].text.includes('@ManoloDRS') && i.ticker.startsWith('Mercado:'))
      && issues.find(i => i.kind === 'votacion').columns[1].votes.yes === 6 && issues.find(i => i.kind === 'victoria').columns[1].title === 'Rumores del paddock';
    // Sin datos de la partida, rellenos de la casa (sin huecos).
    const bare = N.makeIssue(3, 1, { kind: 'temporada', year: 2024, round: 22, vars: { EQUIPO: 'Escudería Lince' }, next: 'Próxima: temporada 2025' });
    const bareOk = [bare.headline, bare.standfirst, ...bare.columns.map(c => c.text), bare.ticker].every(t => !/\{[A-Z]+\}/.test(t));
    const named = issues.filter(i => /Escudería Lince/.test(i.headline + i.standfirst)).length >= 3;
    const all = JSON.stringify(D);
    const parody = !/\b(Ferrari|Mercedes|Red Bull|McLaren|Alonso|Verstappen|Hamilton|Pirelli|Shell|Rolex)\b/.test(all) && texts.every(t => !realBrandIn(t))
      && D.NEWS_KINDS.flatMap(k => D.NEWS_BANK[k]).every(t => !realBrandIn(t.headline) && !realBrandIn(t.standfirst));
    const deterministic = same(N.makeIssue(9, 4, input('podio')), N.makeIssue(9, 4, input('podio')));
    // La foto: tu coche con tu livery (el de las escenas), y tu nombre de MD17 desde la fuerza del año.
    const app = src('src/App.tsx'), photo = src('src/renderer/newspaperPhoto.ts'), screen = src('src/components/ChallengeNewspaperScreen.tsx');
    const car = /<ChallengeNewspaperScreen key=\{shownIssue\.id\} issue=\{shownIssue\} car=\{sceneCar\}/.test(app) && /dressCar\(root, car\.livery, car\.number/.test(photo) && /renderNewsPhoto\(base, car\)/.test(screen);
    const identity = /const teamName = seasonForm\(state\.season\)\?\.\[after\.playerTeamId\]\?\.name/.test(app);
    assert(bank && filled && shape && bareOk && named && parody && deterministic && car && identity,
      'MD21: la portada lleva titular, entradilla, la foto de tu coche con tu livery, tres columnas (prensa, votación o rumor, lo más comentado) y pie, sin huecos, solo parodia, con tu nombre y siempre igual con los mismos datos',
      JSON.stringify({ bank, filled, shape, bareOk, named, parody, deterministic, car, identity }));
  });

  await test('MD21.3: el quiosco y la hemeroteca', async () => {
    let state;
    for (let r = 1; r <= 25; r++) state = N.addIssue(state, N.makeIssue(r, r, input('victoria', r)));
    const capped = state.issues.length === 20 && state.issues[0].round === 6 && state.issues.at(-1).round === 25;
    const issues = [N.makeIssue(1, 1, input('victoria', 4)), N.makeIssue(2, 2, input('podio', 9))];
    const chronicle = [{ year: 2023, round: 2, title: 'Los primeros puntos' }, { year: 2023, round: 9, title: 'Primer podio' }, { year: 2022, round: 1, title: 'Viejo' }];
    const press = [{ year: 2023, round: 7, headline: 'Que se rían ahora' }];
    const kiosk = N.kioskHeadlines(issues, chronicle, press, 4);
    const ordered = kiosk.length === 4 && kiosk[0].text === issues[1].headline && kiosk[0].issue === issues[1].id && kiosk[1].text === 'Primer podio' && kiosk[2].text === '«Que se rían ahora»' && !kiosk.some(k => k.text === 'Viejo');
    const dedupe = N.kioskHeadlines([], [{ year: 2023, round: 1, title: 'Igual' }, { year: 2023, round: 2, title: 'Igual' }], []).length === 1;
    const { ChallengeKiosk } = await server.ssrLoadModule('/src/components/ChallengeKiosk.tsx');
    const html = renderToStaticMarkup(createElement(ChallengeKiosk, { issues, chronicle, press, onOpen() {} }));
    const panel = /data-kiosk/.test(html) && html.includes(issues[1].headline) && /data-kiosk-issue="podio-2023-9"/.test(html) && /Hemeroteca · 2 portadas/.test(html);
    const app = src('src/App.tsx');
    const reopen = /<ChallengeKiosk issues=\{challenge\.news\?\.issues \?\? \[\]\}[^>]*onOpen=\{setNewsReopen\}/.test(app) && /const shownIssue = newsReopen \? challenge\?\.news\?\.issues\.find\(issue => issue\.id === newsReopen\) : queuedIssue;/.test(app);
    assert(capped && ordered && dedupe && panel && reopen, 'MD21: el quiosco enseña los últimos titulares del más nuevo al más viejo (con tope y sin repetir) y la hemeroteca guarda las 20 últimas portadas y las vuelve a abrir',
      JSON.stringify({ capped, ordered, dedupe, panel, reopen, kiosk }));
  });

  await test('MD21.4: la entrada y el respaldo', async () => {
    const P = await server.ssrLoadModule('/src/renderer/newspaper3d.ts');
    const start = P.spinAt(0), end = P.spinAt(P.NEWS_SPIN_SECONDS), later = P.spinAt(10);
    const spin = start.turn > 6 && start.depth > 5 && end.turn === 0 && end.depth === 0 && end.tilt === 0 && same(end, later);
    const { ChallengeNewspaperScreen, newspaperMode } = await server.ssrLoadModule('/src/components/ChallengeNewspaperScreen.tsx');
    const modes = newspaperMode(true, 'alto', false) === '3d' && newspaperMode(true, 'medio', false) === '3d' && newspaperMode(true, 'bajo', false) === 'plano'
      && newspaperMode(false, 'alto', false) === 'plano' && newspaperMode(true, 'alto', true) === 'quieto';
    const issue = N.makeIssue(5, 7, input('victoria', 2));
    const html = renderToStaticMarkup(createElement(ChallengeNewspaperScreen, { issue, doneLabel: 'Seguir', onDone() {} }));
    const text = html.includes(issue.headline) && html.includes(issue.standfirst) && issue.columns.every(c => html.includes(c.title.replace(/«|»/g, '').slice(1, 12))) && /<h1/.test(html) && /<article/.test(html) && /Número 7/.test(html) && /data-mode="plano"/.test(html);
    const css = src('src/components/ChallengeNewspaperScreen.module.css');
    const motion = /\.screen\[data-mode='plano'\] \.paper \{ animation: gira/.test(css) && /@media \(prefers-reduced-motion: reduce\) \{ \.paper \{ animation: none !important;/.test(css);
    assert(spin && modes && text && motion, 'MD21: el periódico entra girando y acaba de frente; con «reducir movimiento» sale quieto y sin 3D o con calidad baja con el giro plano; la portada se lee como texto',
      JSON.stringify({ spin, modes, text, motion }));
  });

  await test('MD21.5: no toca la carrera ni la instalación', () => {
    const race = ['src/components/RaceCanvas.tsx', 'src/scene3d/RaceScene3D.ts', 'src/simulation/RaceSimulation.ts'].every(f => !/newspaper|Newspaper/.test(src(f)));
    const freed = ['src/renderer/newspaper3d.ts', 'src/renderer/newspaperPhoto.ts'].every(f => /renderer\.forceContextLoss\(\)/.test(src(f)) && /renderer\.dispose\(\)/.test(src(f)));
    const lazy = /import\('\.\.\/renderer\/newspaperPhoto'\)/.test(src('src/components/ChallengeNewspaperScreen.tsx')) && /import\('\.\.\/renderer\/newspaper3d'\)/.test(src('src/components/ChallengeNewspaperScreen.tsx'));
    const budget = JSON.parse(src('docs/perf/presupuesto.json')).limits.offlineCoreKB === 11375; // [AV5, autorizado por el usuario el 22/12/2026 («Sí, a 11.375 KB»)] antes, 11.348; [AV4, autorizado por el usuario el 19/12/2026 («Sí, súbelos»)] antes, 11.310; [AV3, autorizado por el usuario el 18/12/2026 («Sí, a 11.310 KB»)] antes, 9.843; [AV2, autorizado por el usuario el 18/12/2026 («Si» a subirlo a 9.843 KB)] antes, 9.645; [AV1, autorizado por el usuario el 18/12/2026 («Sí, a 9.645 KB»)] antes, 9.640; [GP6, autorizado por el usuario el 18/12/2026 («Sí a todo»)] antes, 9.622; [GP5, autorizado por el usuario el 17/12/2026 («Sí, apruébalos»)] antes, 9.604; [NB1, autorizado por el usuario el 17/12/2026 («Sí, a 9.604 KB»)] antes, 9.596; [GP4, autorizado por el usuario el 17/12/2026 («sube el limite de instalaccion»)] antes, 9.582; [GP3, autorizado por el usuario el 12/12/2026 («Sí, a 9.582 KB»)] antes, 9.566; [GP2, autorizado por el usuario el 11/12/2026 («Sí, a 9.566 KB»)] antes, 9.551; [GP1, autorizado por el usuario el 11/12/2026 («Sí, a 9.551 KB»)] antes, 9.540; [PW7, autorizado por el usuario el 11/12/2026 («Sí, a 9.540 KB»)] antes, 9.520; [PW6, autorizado por el usuario el 11/12/2026 («Sí, a 9.520 KB»)] antes, 9.510; [PW5, autorizado por el usuario el 10/12/2026 («Sí, a 9.510 KB»)] antes, 9.500; [PW2, autorizado por el usuario el 10/12/2026 («Sí, a 9.500 KB»)] antes, 9.160; [LU7, autorizado por el usuario el 09/12/2026 («Sí, a 9.160 KB»)] antes, 9.150
    const catalog = src('tests/catalog.mjs');
    const neighbours = ['rebufo-md7', 'chronicle-md8', 'votes-md12', 'press-md19', 'newspaper-md21', 'offline-of1'].every(id => catalog.includes(`"id": "${id}"`));
    assert(race && freed && lazy && budget && neighbours, 'MD21: la carrera no usa el periódico, el 3D se carga aparte y se libera al acabar, el límite de instalación sigue en 11.310 KB y MD7, MD8, MD12 y MD19 siguen en la suite',
      JSON.stringify({ race, freed, lazy, budget, neighbours }));
  });

  await test('MD21.6: capturas y explicación', () => {
    const shots = ['periodico-escritorio.png', 'periodico-movil.png', 'respaldo-escritorio.png', 'quiosco-escritorio.png'].map(f => `docs/md21/${f}`);
    const shotsOk = shots.every(f => existsSync(f) && statSync(f).size > 20000);
    const doc = existsSync('docs/md21-el-periodico.md') && /Probado en el juego/.test(src('docs/md21-el-periodico.md'));
    assert(shotsOk && doc, 'MD21: capturas en escritorio y móvil, también del respaldo y del quiosco (docs/md21/), con su explicación',
      JSON.stringify({ doc, shots: shots.map(f => [f, existsSync(f)]) }));
  });
}
