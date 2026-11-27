// MD7 — Red social de parodia (Sprint 17). Contrato aprobado por el usuario el 27/11/2026 («Sí, adelante»):
//  1. Banco: 80 frases o más de al menos 6 tipos de autor y para al menos 10 momentos; rellenas no queda ningún hueco y
//     solo hay nombres de parodia.
//  2. Tras cada ronda, según el resultado, de 2 a 4 publicaciones que nombran lo que pasó (victoria: celebración;
//     abandono: memes); la misma semilla da lo mismo.
//  3. Una decisión, un evento, un fichaje sonado y un despido generan publicaciones que los nombran.
//  4. El muro guarda las 80 últimas, cuenta las no leídas, Menciones y Prensa filtran bien, las encuestas suman 100 % y los
//     me gusta se guardan al cargar la partida.
//  5. Solo en el Desafío y nunca en carrera: en la carrera profesional no hay Rebufo y durante una carrera no salta nada.
//  6. Avisos en la sede y el móvil abierto, con capturas en escritorio y en móvil, y prueba en el juego.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, existsSync, statSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

export default async function run({ server, assert, test }) {
  const { REBUFO, ACCOUNTS } = await server.ssrLoadModule('/src/data/rebufo.ts');
  const R = await server.ssrLoadModule('/src/simulation/Rebufo.ts');
  const C = await server.ssrLoadModule('/src/simulation/Challenge.ts');
  const saves = await server.ssrLoadModule('/src/simulation/SaveGame.ts');
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const SEED = 'BRV-7Q2-PALOMA';
  const vars = { EQUIPO: 'Vowlliams Racing', PILOTO: 'Albonjour', COMPANERO: 'Sargentón', GANADOR: 'Max Verstapón', RIVAL: 'Oráculo Red Bulla Racing', PUESTO: 3, CIRCUITO: 'Bakú', DECISION: 'Una colonia de ajo quiere tu alerón', CARTA: 'Firmar con sus condiciones', ESTRELLA: 'Carlos Sainzoperator', DESTINO: 'Totocedes-AMG', ANIO: 2024 };
  const accounts = { team: R.accountOf(vars.EQUIPO), driver: R.accountOf(vars.PILOTO), rival: R.accountOf(vars.RIVAL) };
  const mine = [vars.EQUIPO, vars.PILOTO, vars.COMPANERO];
  const post = (key, triggers, count = 3, v = vars) => C.withRebufo({ seed: SEED }, key, triggers, count, v, accounts, mine).feed?.posts ?? [];

  await test('MD7.1: el banco de frases', () => {
    const authors = new Set(REBUFO.map(t => t.author)), triggers = new Set(REBUFO.map(t => t.trigger));
    const filled = REBUFO.every(t => !/\{[A-Z]+\}/.test(R.fillRebufo(t.text, vars)) && (t.poll ?? []).every(o => !/\{[A-Z]+\}/.test(R.fillRebufo(o, vars))));
    const emptyVars = REBUFO.every(t => !/\{[A-Z]+\}/.test(R.fillRebufo(t.text, { EQUIPO: 'X' })));
    const real = /\b(Ferrari|Mercedes|Red Bull|McLaren|Alonso|Verstappen|Hamilton|Stroll|Twitter|Instagram|TikTok|DAZN|Sky Sports)\b/i;
    const bank = JSON.stringify(REBUFO) + JSON.stringify(ACCOUNTS);
    // Los diarios reales «Marca» y «AS», solo con su mayúscula (en minúscula son palabras normales).
    const parody = !real.test(bank) && !/\b(Marca|AS)\b/.test(bank);
    assert(REBUFO.length >= 80 && authors.size >= 6 && triggers.size >= 10 && filled && emptyVars && parody, 'MD7: 80 frases o más de al menos 6 tipos de autor y para al menos 10 momentos, rellenas sin huecos y solo con nombres de parodia',
      JSON.stringify({ frases: REBUFO.length, authors: [...authors], triggers: [...triggers], filled, emptyVars, parody }));
  });

  await test('MD7.2: tras cada ronda', () => {
    const win = post('gp-2024-4', [R.raceTrigger([{ position: 1, points: 25 }, { position: 6, points: 8 }])], 3);
    const dnf = post('gp-2024-5', [R.raceTrigger([{ position: null, points: 0, retired: true }, { position: null, points: 0, retired: true }])], 2);
    const triggers = R.raceTrigger([{ position: 3, points: 15 }]) === 'podio' && R.raceTrigger([{ position: 8, points: 4 }]) === 'puntos' && R.raceTrigger([{ position: 14, points: 0 }]) === 'cero';
    const winOk = win.length === 3 && win.every(p => p.trigger === 'victoria') && win.some(p => /Albonjour|Vowlliams|Bakú/.test(p.text));
    const dnfOk = dnf.length === 2 && dnf.every(p => p.trigger === 'abandono');
    const repeat = same(post('gp-2024-4', ['victoria'], 3), post('gp-2024-4', ['victoria'], 3)) && !same(post('gp-2024-4', ['victoria'], 3), post('gp-2024-6', ['victoria'], 3));
    const app = src('src/App.tsx');
    const wired = /postRaceRebufo\(settled, finalResult\.rows/.test(app) && /postRaceRebufo\(settled, gp\.result\.rows, round\.round\)/.test(app) && /\[raceTrigger\(mine\)\], 2 \+ \(round % 2\)/.test(app) && /\['rivalGana'\], 1/.test(app);
    assert(triggers && winOk && dnfOk && repeat && wired, 'MD7: tras cada ronda salen de 2 a 4 publicaciones según el resultado (victoria, podio, puntos, cero o abandono, más la del ganador rival), que nombran lo que pasó; la misma semilla da lo mismo',
      JSON.stringify({ triggers, winOk, dnfOk, repeat, wired, win: win.map(p => p.text) }));
  });

  await test('MD7.3: los otros momentos', () => {
    const decision = post('decision-2024-3', ['decision'], 2), event = post('evento-2024-inicio', ['evento'], 2), fichaje = post('fichaje-2024', ['fichaje'], 2), despido = post('despido-2025', ['despido'], 3);
    const named = decision.every(p => p.text.includes(vars.DECISION) || p.trigger === 'decision') && decision.some(p => p.text.includes(vars.DECISION))
      && event.some(p => p.text.includes(vars.CARTA)) && fichaje.some(p => p.text.includes(vars.ESTRELLA) || p.text.includes(vars.DESTINO)) && despido.length === 3 && despido.every(p => p.trigger === 'despido');
    const app = src('src/App.tsx');
    const wired = /`decision-\$\{pending\.year\}-\$\{pending\.round\}`, \['decision'\]/.test(app) && /`evento-\$\{event\.year\}-\$\{event\.slot\}`, \['evento'\]/.test(app)
      && /`fichaje-\$\{year\}`, \['fichaje'\]/.test(app) && /`despido-\$\{year\}`, \['despido'\]/.test(app) && /`invierno-\$\{year\}`, \['invierno'\]/.test(app);
    assert(named && wired, 'MD7: una decisión, un evento, un fichaje sonado y un despido generan publicaciones que los nombran (también el invierno)', JSON.stringify({ named, wired, decision: decision.map(p => p.text) }));
  });

  await test('MD7.4: el muro', () => {
    let info = { seed: SEED };
    for (let r = 1; r <= 40; r++) info = C.withRebufo(info, `gp-2024-${r}`, ['puntos', 'rivalGana'], 3, vars, accounts, mine);
    const feed = info.feed;
    const capped = feed.posts.length === 80 && feed.posts[0].key === 'gp-2024-40' && feed.unread === 80;
    const again = C.withRebufo(info, 'gp-2024-40', ['puntos'], 3, vars, accounts, mine) === info;
    const read = R.readFeed(feed).unread === 0;
    const menciones = R.feedTab(feed, 'menciones').every(p => mine.some(n => p.text.toLowerCase().includes(n.toLowerCase()))) && R.feedTab(feed, 'menciones').length > 0;
    const prensa = R.feedTab(feed, 'prensa').every(p => p.author === 'prensa' || p.author === 'federacion');
    const polls = feed.posts.filter(p => p.poll).every(p => p.poll.reduce((s, o) => s + o.pct, 0) === 100) && REBUFO.some(t => t.poll);
    const liked = R.toggleLike(R.readFeed(feed), feed.posts[0].id);
    const likeOk = liked.posts[0].liked === true && liked.posts[0].likes === feed.posts[0].likes + 1 && R.toggleLike(liked, feed.posts[0].id).posts[0].likes === feed.posts[0].likes;
    const fresh = C.newChallenge('williams', SEED);
    const save = saves.createSave({ ...fresh, career: { ...fresh.career, challenge: { ...fresh.career.challenge, feed: liked } }, savedAt: '2026-11-27T12:00:00.000Z', race: null });
    const kept = same(C.parseChallenge(saves.importSave(JSON.stringify(save)).save.career.challenge).feed, liked);
    assert(capped && again && read && menciones && prensa && polls && likeOk && kept, 'MD7: el muro guarda las 80 últimas, cuenta y limpia las no leídas, Menciones y Prensa filtran bien, las encuestas suman 100 % y los me gusta se guardan con la partida',
      JSON.stringify({ capped, again, read, menciones, prensa, polls, likeOk, kept }));
  });

  await test('MD7.5: solo en el Desafío y nunca en carrera', () => {
    const app = src('src/App.tsx');
    const onlyChallenge = /const playing = challengeRef\.current, after = settled\.management;\n    if \(!playing \|\| playing\.over \|\| !after\) return;/.test(app);
    const hubOnly = /phoneOpen && challenge\?\.feed && <RebufoPhone/.test(app) && /challenge\.feed && <RebufoStrip/.test(app);
    // Los avisos solo viven en la sede (centro de gestión): ni en la vista de carrera ni en la pantalla de carrera.
    const notInRace = !/<RebufoStrip|<RebufoPhone/.test(src('src/components/HomeScreen.tsx')) && (app.match(/<RebufoPhone/g) ?? []).length === 1 && (app.match(/<RebufoStrip/g) ?? []).length === 1;
    assert(onlyChallenge && hubOnly && notInRace, 'MD7: Rebufo solo publica con un Desafío en curso y sus avisos y el móvil solo están en la sede, nunca durante una carrera', JSON.stringify({ onlyChallenge, hubOnly, notInRace }));
  });

  await test('MD7.6: pantallas y capturas', async () => {
    const { RebufoStrip, RebufoPhone } = await server.ssrLoadModule('/src/components/Rebufo.tsx');
    let info = { seed: SEED };
    info = C.withRebufo(info, 'gp-2024-4', ['victoria'], 3, vars, accounts, mine);
    info = C.withRebufo(info, 'gp-2024-4-rival', ['rivalGana'], 2, vars, accounts, mine);
    const strip = renderToStaticMarkup(createElement(RebufoStrip, { feed: info.feed, onOpen: () => {} }));
    const phone = renderToStaticMarkup(createElement(RebufoPhone, { feed: info.feed, after: '2024 · ronda 5 de 24', onLike: () => {}, onClose: () => {} }));
    const ok = /Abrir el móvil/.test(strip) && /5 sin leer/.test(strip) && /Rebu/.test(phone) && /Menciones/.test(phone) && /Prensa/.test(phone) && (phone.match(/data-post=/g) ?? []).length === 5 && /data-like/.test(phone);
    const shots = ['avisos-escritorio.png', 'movil-escritorio.png', 'movil-movil.png'].map(f => `docs/md7/${f}`);
    const shotsOk = shots.every(f => existsSync(f) && statSync(f).size > 20000);
    assert(ok && shotsOk, 'MD7: los avisos de la sede con las no leídas y el móvil del director con pestañas, publicaciones y me gusta; capturas en escritorio y en móvil (docs/md7/)',
      JSON.stringify({ ok, shots: shots.map(f => [f, existsSync(f)]) }));
  });
}
