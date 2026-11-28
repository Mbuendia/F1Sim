// MD13 — Agujeros del reglamento (Sprint 17). Alcance aprobado por el usuario el 28/11/2026 («Sí, adelante»): solo en el
// Desafío, cada reglamento esconde dos o tres agujeros de parodia; investigar cuesta 1 M y dos Grandes Premios y encuentra
// uno o nada; explotarlo da ritmo a tu coche; tras cada Gran Premio los rivales pueden copiarlo (la mitad) o protestar, y
// la federación lo declara legal, lo prohíbe o te sanciona (multa y junta; sin quita de puntos). Contrato:
//  1. Cada temporada tiene dos o tres agujeros del catálogo, iguales con la misma semilla y reglamento, distintos si cambia
//     el reglamento; la carrera profesional no tiene.
//  2. Investigar cuesta 1 M, dura dos Grandes Premios y encuentra un agujero o nada según la semilla; nunca dos a la vez.
//  3. Explotarlo da su ritmo en la carrera y en la simulación rápida; copiado, la mitad; sin explotarlo, nada.
//  4. La protesta sale según la semilla y sube con las rondas; legal, prohibido o sanción (multa y junta); prohibido quita
//     el ritmo.
//  5. Con el reglamento siguiente los de antes dejan de contar; se ve en la tarjeta, Rebufo, la crónica y las cuentas, y
//     guardar y cargar lo conserva.
//  6. Probado en una partida del Desafío (investigar, encontrar, explotar y una protesta); capturas en docs/md13/.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const SEED = 'MD13-AGUJ';

export default async function run({ server, assert, test }) {
  const L = await server.ssrLoadModule('/src/simulation/Loopholes.ts');
  const C = await server.ssrLoadModule('/src/simulation/Challenge.ts');
  const { LOOPHOLES, loopholeById } = await server.ssrLoadModule('/src/data/loopholes.ts');
  const { teamFormFor } = await server.ssrLoadModule('/src/data/seasons.ts');
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const R26 = 'temporada-2026', R27 = 'temporada-2027+energia-mas';
  const info = { seed: SEED };

  await test('MD13.1: los agujeros de cada reglamento', () => {
    const rules = ['temporada-2023', 'temporada-2024', 'temporada-2025', R26, R27, 'temporada-2028'];
    const sets = rules.map(r => C.challengeLoopholes(info, r).hidden);
    const shape = sets.every(h => h.length >= 2 && h.length <= 3 && h.every(id => loopholeById(id)) && new Set(h).size === h.length);
    const repeat = same(C.challengeLoopholes(info, R26), C.challengeLoopholes({ seed: SEED }, R26)) && !same(C.challengeLoopholes({ seed: 'OTRA-SEMILLA' }, R26).hidden, sets[3]);
    const differ = new Set(sets.map(h => h.join())).size >= 4;
    const catalog = LOOPHOLES.length >= 10 && LOOPHOLES.every(l => l.pace > 0 && l.pace <= 0.004 && l.risk > 0 && l.risk < 0.3);
    // La carrera profesional no tiene: la tarjeta solo va en la directiva del Desafío (que no existe sin Desafío).
    const app = src('src/App.tsx');
    const onlyChallenge = /if \(!challenge \|\| challenge\.over\) return undefined;[\s\S]{0,2600}<ChallengeLoopholesPanel/.test(app);
    assert(shape && repeat && differ && catalog && onlyChallenge, 'MD13: cada reglamento esconde dos o tres agujeros del catálogo, iguales con la misma semilla y distintos si cambia el reglamento; la carrera profesional no tiene',
      JSON.stringify({ shape, repeat, differ, catalog, onlyChallenge, sets }));
  });

  await test('MD13.2: investigar', () => {
    const started = C.researchLoophole(info, R26, 5);
    const once = started && started.loopholes.research.since === 5 && C.researchLoophole(started, R26, 5) === null;
    // Tras un Gran Premio sigue; tras dos, encuentra algo o nada según la semilla.
    const one = C.loopholesAfterGrandPrix(started, R26, 6);
    const waiting = one.challenge.loopholes.research && one.events.length === 0;
    let found = 0, nothing = 0;
    for (let i = 0; i < 60; i++) {
      const s = C.researchLoophole({ seed: `S${i}` }, R26, 0);
      const done = C.loopholesAfterGrandPrix(s, R26, 2);
      if (done.events.some(e => e.kind === 'encontrado')) found++;
      if (done.events.some(e => e.kind === 'nada')) nothing++;
      if (done.challenge.loopholes.research) found = -999;
    }
    const outcome = found > 25 && nothing > 5 && found + nothing === 60;
    const repeat = same(C.loopholesAfterGrandPrix(C.researchLoophole(info, R26, 0), R26, 2), C.loopholesAfterGrandPrix(C.researchLoophole(info, R26, 0), R26, 2));
    const app = src('src/App.tsx');
    const cost = L.LOOPHOLE.COST === 1000 && L.LOOPHOLE.ROUNDS === 2 && /kind: 'agujeros', label: 'Investigar agujeros del reglamento', amount: LOOPHOLE\.COST/.test(app);
    assert(once && waiting && outcome && repeat && cost, 'MD13: investigar cuesta 1 M, dura dos Grandes Premios y encuentra un agujero o nada según la semilla; nunca dos investigaciones a la vez',
      JSON.stringify({ once: Boolean(once), waiting, found, nothing, repeat, cost }));
  });

  await test('MD13.3: explotarlo da ritmo', () => {
    const id = C.challengeLoopholes(info, R26).hidden[0], hole = loopholeById(id);
    const state = { rules: R26, hidden: [id], found: [{ id, status: 'encontrado', rounds: 0 }] };
    const on = L.setExploit(state, id, true), copied = { ...on, found: [{ ...on.found[0], copied: true }] };
    const pace = L.loopholePace(state, R26) === 0 && L.loopholePace(on, R26) === hole.pace && Math.abs(L.loopholePace(copied, R26) - hole.pace / 2) < 1e-6
      && L.loopholePace(on, R27) === 0 && L.loopholePace(L.setExploit(on, id, false), R26) === 0;
    const form = teamFormFor(2026);
    const faster = L.withPace(form, 'haas', 0.003).haas.carPerformance > form.haas.carPerformance && L.withPace(form, 'haas', 0).haas === form.haas;
    const app = src('src/App.tsx');
    const wired = /withPace\(perkForm\(raceForm, perks, management\.playerTeamId\), management\.playerTeamId, holes\)/.test(app)
      && /quickCars\(Object\.values\(roster\), driver => attributesOf\(development, driver\), withPace\(form, management\.playerTeamId, loopholePace\(playing\.loopholes, seasonRegulation\(season\)\.ruleSetId\)\)/.test(app);
    assert(pace && faster && wired, 'MD13: explotar un agujero da su ritmo a tu coche en la carrera y en la simulación rápida; copiado, la mitad; sin explotarlo, nada',
      JSON.stringify({ pace, faster, wired, id }));
  });

  await test('MD13.4: protestas y veredictos', () => {
    // Muchos agujeros explotados muchas rondas: salen los tres veredictos, la sanción multa y quita junta, y lo prohibido no da ritmo.
    const kinds = new Set();
    let fines = 0, boards = 0, bannedPace = true, firstProtests = 0, lateProtests = 0;
    for (let i = 0; i < 200; i++) {
      const id = LOOPHOLES[i % LOOPHOLES.length].id;
      const base = { rules: R26, hidden: [id], found: [{ id, status: 'explotando', rounds: 0 }] };
      const r = L.afterGrandPrix(base, 1, 1000 + i);
      if (r.events.some(e => ['legal', 'prohibido', 'sancionado'].includes(e.kind))) firstProtests++;
      const late = L.afterGrandPrix({ ...base, found: [{ id, status: 'explotando', rounds: 8 }] }, 1, 1000 + i);
      if (late.events.some(e => ['legal', 'prohibido', 'sancionado'].includes(e.kind))) lateProtests++;
      for (const e of [...r.events, ...late.events]) kinds.add(e.kind);
      for (const x of [r, late]) {
        if (x.events.some(e => e.kind === 'sancionado')) { fines += x.fine === L.LOOPHOLE.FINE ? 1 : -999; boards += x.board === L.LOOPHOLE.BOARD ? 1 : -999; }
        if (x.state.found[0].status === 'prohibido' || x.state.found[0].status === 'sancionado') bannedPace = bannedPace && L.loopholePace(x.state, R26) === 0;
      }
    }
    const verdicts = ['legal', 'prohibido', 'sancionado', 'copiado'].every(k => kinds.has(k));
    const grows = lateProtests > firstProtests;
    // Lo legal ya no recibe protestas.
    const legal = { rules: R26, hidden: ['fondo-flexible'], found: [{ id: 'fondo-flexible', status: 'legal', rounds: 20 }] };
    const safe = Array.from({ length: 30 }, (_, i) => L.afterGrandPrix(legal, 1, i)).every(r => r.state.found[0].status === 'legal' && r.fine === 0);
    const app = src('src/App.tsx');
    const wired = /label: 'Multa de la federación', amount: holes\.fine/.test(app) && /reason: 'Sanción de la federación'/.test(app);
    assert(verdicts && grows && fines > 0 && boards > 0 && bannedPace && safe && wired, 'MD13: la protesta sale según la semilla y su riesgo sube con las rondas; la federación lo declara legal, lo prohíbe o sanciona (multa y junta), y lo prohibido deja de dar ritmo',
      JSON.stringify({ kinds: [...kinds], firstProtests, lateProtests, fines, boards, bannedPace, safe, wired }));
  });

  await test('MD13.5: el reglamento siguiente, la tarjeta, Rebufo, la crónica y el guardado', async () => {
    const started = C.researchLoophole(info, R26, 0);
    const reset = C.challengeLoopholes(started, R27).found.length === 0 && !C.challengeLoopholes(started, R27).research && C.challengeLoopholes(started, R27).rules === R27
      && C.loopholesAfterGrandPrix(started, R27, 2).challenge === started;
    const { ChallengeLoopholesPanel } = await server.ssrLoadModule('/src/components/ChallengeLoopholes.tsx');
    const id = started.loopholes.hidden[0];
    const html = renderToStaticMarkup(createElement(ChallengeLoopholesPanel, { state: { ...started.loopholes, found: [{ id, status: 'explotando', rounds: 1 }] }, label: 'FAI 2026', grandPrix: 1, balance: 9000, onResearch() {}, onExploit() {} }));
    const fresh = renderToStaticMarkup(createElement(ChallengeLoopholesPanel, { state: C.challengeLoopholes(info, R26), label: 'FAI 2026', grandPrix: 0, balance: 9000, onResearch() {}, onExploit() {} }));
    const card = /Agujeros del reglamento · FAI 2026/.test(html) && html.includes(loopholeById(id).name) && /riesgo de protesta/.test(html) && /data-exploit="off"/.test(html) && /quedan 1 Gran Premio/.test(html)
      && /data-research-start/.test(fresh);
    const { CHRONICLE } = await server.ssrLoadModule('/src/data/chronicle.ts');
    const { REBUFO } = await server.ssrLoadModule('/src/data/rebufo.ts');
    const app = src('src/App.tsx');
    const told = ['agujero', 'prohibido', 'sancion'].every(k => CHRONICLE[k]?.length >= 3) && REBUFO.filter(t => t.trigger === 'protesta').length >= 4 && REBUFO.filter(t => t.trigger === 'copia').length >= 2
      && /\['protesta'\]/.test(app) && /\['copia'\]/.test(app) && /withChronicle\(next, \[\{ id: `\$\{kind\}-\$\{hole\.id\}-\$\{year\}`/.test(app);
    const ledger = /agujeros: 'Agujeros del reglamento'/.test(src('src/simulation/Finance.ts'));
    const saved = C.parseChallenge(JSON.parse(JSON.stringify(started)));
    const kept = same(saved.loopholes, started.loopholes) && !C.parseChallenge({ seed: SEED, loopholes: { rules: R26, hidden: ['inventado'], found: [] } }).loopholes;
    assert(reset && card && told && ledger && kept, 'MD13: con el reglamento siguiente los agujeros de antes dejan de contar; se ven en la tarjeta del centro de gestión, en Rebufo, en la crónica y en las cuentas, y guardar y cargar lo conserva',
      JSON.stringify({ reset, card, told, ledger, kept}));
  });

  await test('MD13.6: probado en el juego, capturas y documentación', () => {
    const shots = ['agujeros-escritorio.png', 'agujeros-movil.png', 'protesta-escritorio.png', 'protesta-movil.png'].map(f => `docs/md13/${f}`);
    const shotsOk = shots.every(f => existsSync(f) && statSync(f).size > 20000);
    const doc = existsSync('docs/md13-agujeros.md') ? src('docs/md13-agujeros.md') : '';
    const docOk = doc.includes('MD13') && doc.includes('Probado en el juego') && /protesta/i.test(doc) && !/PENDIENTE/.test(doc);
    assert(shotsOk && docOk, 'MD13: capturas de la tarjeta con un agujero explotado y de una protesta en escritorio y en móvil (docs/md13/) y su explicación, tras una partida del Desafío',
      JSON.stringify({ shots: shots.map(f => [f, existsSync(f)]), docOk }));
  });
}
