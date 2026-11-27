// MD5 — Eventos de temporada y ventajas (Sprint 17). Contrato aprobado por el usuario el 27/11/2026 («Sí, adelante»):
//  1. Catálogo y eventos: 18 ventajas o maldiciones o más con rareza, texto y un efecto real cada una; 8 eventos o más
//     con 3 cartas; solo nombres de parodia.
//  2. Cuándo salen: exactamente dos eventos por temporada (al empezar y a mitad); la misma semilla da los mismos eventos
//     y cartas, y nunca se ofrece algo que ya tengas.
//  3. Efectos: ritmo y fiabilidad cambian el coche de tu equipo (solo el tuyo) que reciben el motor y la simulación
//     rápida; el dinero se apunta en cada ronda; junta y ánimo actúan; las maldiciones también.
//  4. Se nota: en 200 carreras simuladas, con una ventaja de ritmo tu equipo queda de media por delante y con la
//     maldición de averías abandona más.
//  5. Flujo y guardado: el evento sale en su momento y lo elegido queda en la colección, también al guardar y cargar;
//     en la carrera profesional no sale nunca.
//  6. Pantallas de evento y colección con capturas en escritorio y en móvil, y prueba en el juego.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, existsSync, statSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

export default async function run({ server, assert, test }) {
  const { PERKS, SEASON_EVENTS } = await server.ssrLoadModule('/src/data/perks.ts');
  const P = await server.ssrLoadModule('/src/simulation/Perks.ts');
  const C = await server.ssrLoadModule('/src/simulation/Challenge.ts');
  const Q = await server.ssrLoadModule('/src/simulation/QuickSim.ts');
  const S = await server.ssrLoadModule('/src/simulation/Season.ts');
  const saves = await server.ssrLoadModule('/src/simulation/SaveGame.ts');
  const { rosterOf } = await server.ssrLoadModule('/src/simulation/Contracts.ts');
  const { baseAttributes } = await server.ssrLoadModule('/src/simulation/DriverDevelopment.ts');
  const { teamFormFor } = await server.ssrLoadModule('/src/data/seasons.ts');
  const { TEAMS } = await server.ssrLoadModule('/src/data/teams.ts');
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const SEED = 'BRV-7Q2-PALOMA', team = 'williams';
  const fresh = C.newChallenge(team, SEED);

  await test('MD5.1: catálogo y eventos', () => {
    const kinds = new Set(PERKS.flatMap(p => p.effects.map(e => e.kind)));
    const rarities = new Set(PERKS.map(p => p.rarity));
    const perksOk = PERKS.length >= 18 && new Set(PERKS.map(p => p.id)).size === PERKS.length && PERKS.every(p => p.name && p.text && p.effects.length > 0 && p.lines.length > 0)
      && rarities.size === 5 && ['ritmo', 'fiabilidad', 'dinero', 'junta', 'animo', 'animoSuelo', 'lluvia'].every(k => kinds.has(k));
    const eventsOk = SEASON_EVENTS.length >= 8 && SEASON_EVENTS.every(e => e.title && e.text && e.cards.length >= 3 && e.cards.every(c => c.label && c.perks.every(id => P.perkById(id))));
    const real = /\b(Ferrari|Mercedes|Red Bull|McLaren|Alonso|Verstappen|Hamilton|Bimbo|Pirelli|Shell|Rolex|Galicia Motor)\b/i;
    const parody = !real.test(JSON.stringify(PERKS) + JSON.stringify(SEASON_EVENTS));
    assert(perksOk && eventsOk && parody, 'MD5: 18 ventajas o maldiciones o más con rareza, texto y efecto real (ritmo, fiabilidad, dinero, junta, ánimo, suelo de ánimo y lluvia), 8 eventos o más con 3 cartas y solo parodia',
      JSON.stringify({ perks: PERKS.length, events: SEASON_EVENTS.length, rarities: [...rarities], kinds: [...kinds], parody }));
  });

  await test('MD5.2: dos eventos por temporada', () => {
    // La partida nueva empieza con el evento de 2023; luego, a mitad y al empezar el año siguiente.
    const start = fresh.career.challenge.event;
    const startOk = start && start.year === 2023 && start.slot === 'inicio' && start.cards.length === 3;
    let info = fresh.career.challenge;
    const seen = [];
    for (let year = 2023; year <= 2027; year++) {
      for (const slot of ['inicio', 'mitad']) {
        info = C.queueSeasonEvent(info, year, slot);
        const again = C.queueSeasonEvent(info, year, slot);
        seen.push({ year, slot, id: info.event.id, owned: C.perkIds(info), cards: info.event.cards, twice: again === info });
        info = C.chooseEventCard(info, 0, year).challenge;
        info = C.queueSeasonEvent(info, year, slot); // ya resuelto: no vuelve
        if (info.event) seen.push({ dup: true });
      }
    }
    const two = seen.length === 10 && seen.every(x => !x.dup) && info.events.length === 10;
    const never = seen.every(x => x.cards.every(card => card.perks.every(id => !x.owned.includes(id))));
    const repeat = same(C.queueSeasonEvent({ seed: SEED }, 2025, 'mitad').event, C.queueSeasonEvent({ seed: SEED }, 2025, 'mitad').event);
    const differ = !same(C.queueSeasonEvent({ seed: SEED }, 2025, 'mitad').event, C.queueSeasonEvent({ seed: 'OTR-4K9-BOTIJO' }, 2025, 'mitad').event);
    // Con casi todo conseguido, las cartas que faltan se completan con «Cobrar y seguir».
    const full = P.pickEvent(7, PERKS.map(p => p.id));
    const filler = full.cards.length >= 1 && full.cards.every(c => c.perks.length === 0);
    const app = src('src/App.tsx');
    const mid = /seasonRounds\(settled\.season\) \/ 2\)\) next = queueSeasonEvent\(next, year, 'mitad'\)/.test(app) && /queueSeasonEvent\(closed, seasonYear\(next\.season\), 'inicio'\)/.test(src('src/simulation/Challenge.ts'));
    assert(startOk && two && never && repeat && differ && filler && mid, 'MD5: hay dos eventos por temporada (al empezar y a mitad), la misma semilla da los mismos eventos y cartas y nunca se ofrece algo que ya tengas',
      JSON.stringify({ startOk, two, never, repeat, differ, filler, mid, ids: seen.map(x => x.id) }));
  });

  await test('MD5.3: los efectos', () => {
    const form = teamFormFor(2023);
    const boosted = P.perkForm(form, ['genio-aero', 'motor-mimado'], team);
    const cursed = P.perkForm(form, ['gafe', 'coche-pesado'], team);
    const onlyMine = Object.keys(form).every(id => id === team || same(boosted[id], form[id]));
    const formOk = boosted[team].carPerformance > form[team].carPerformance && boosted[team].reliability > form[team].reliability
      && cursed[team].carPerformance < form[team].carPerformance && cursed[team].reliability < form[team].reliability && onlyMine;
    const round = P.perRound(['mecenas', 'multa-recurrente', 'amigo-directiva', 'vestuario-unido', 'psicologo']);
    const roundOk = round.money === 180 && round.board === 1 && round.morale === 2 && round.floor === 40 && P.perkRain(['especialistas-mojado', 'mojado-maldito']) === 0;
    const morale = C.withPerkMorale({ seed: SEED, perks: [{ id: 'psicologo' }, { id: 'vestuario-toxico' }], morale: { a: 42, b: 90 } }, ['a', 'b'], true).morale;
    const moraleOk = morale.a === 40 && morale.b === 87;
    const app = src('src/App.tsx');
    const engine = /perkForm\(raceForm, perks, management\.playerTeamId\)/.test(app) && /if \(mode === 'career' && raceForm && perks\.length\) simulation\.setTeamForm\(withPlayerLivery\(perkForm/.test(app);
    const quick = /const form = perkForm\(seasonForm\(season\) \?\? teamFormFor\(year\), perkIds\(playing\), management\.playerTeamId\)/.test(app) && /wetBonus: \{ \[management\.playerTeamId\]: perkRain\(perkIds\(playing\)\) \}/.test(app);
    const money = /kind: 'ventaja' as const/.test(app) && /effects\.board/.test(app) && /withPerkMorale\(playing, pair, true\)/.test(app);
    assert(formOk && roundOk && moraleOk && engine && quick && money, 'MD5: ritmo y fiabilidad cambian solo el coche de tu equipo, que reciben el motor y la simulación rápida; el dinero, la junta y el ánimo actúan en cada Gran Premio, también las maldiciones',
      JSON.stringify({ formOk, roundOk, moraleOk, engine, quick, money }));
  });

  await test('MD5.4: se nota en las carreras', () => {
    const drivers = Object.values(rosterOf(fresh.career.management.contracts));
    const run = (ids, rain = false) => {
      const form = P.perkForm(teamFormFor(2023), ids, team);
      const cars = Q.quickCars(drivers, baseAttributes, form, () => 0);
      let pos = 0, dnf = 0;
      for (let s = 1; s <= 200; s++) {
        const r = Q.quickRace({ cars, seed: s * 131, format: 'gp', totalLaps: 57, lapLengthMeters: 5412, rain, teamName: id => TEAMS[id].name, wetBonus: { [team]: P.perkRain(ids) } });
        r.rows.forEach((row, i) => { if (row.teamId === team) { pos += i + 1; if (row.retired) dnf++; } });
      }
      return { pos: pos / 400, dnf };
    };
    const base = run([]), pace = run(['genio-aero']), cursed = run(['gafe']), wet = run(['especialistas-mojado'], true), dry = run([], true);
    assert(pace.pos < base.pos && cursed.dnf > base.dnf && wet.pos < dry.pos, 'MD5: en 200 carreras simuladas, con una ventaja de ritmo tu equipo queda de media por delante, con la maldición de averías abandona más y con los especialistas en mojado va mejor con lluvia',
      JSON.stringify({ base, pace, cursed, wet, dry }));
  });

  await test('MD5.5: flujo y guardado', async () => {
    let info = fresh.career.challenge;
    const chosen = C.chooseEventCard(info, 1, 0);
    const card = info.event.cards[1];
    const gained = card.perks.every(id => C.perkIds(chosen.challenge).includes(id)) && chosen.challenge.event === undefined && chosen.money === (card.money ?? 0);
    const save = saves.createSave({ ...fresh, career: { ...fresh.career, challenge: chosen.challenge }, savedAt: '2026-11-27T12:00:00.000Z', race: null });
    const back = saves.importSave(JSON.stringify(save));
    const kept = same(C.parseChallenge(back.save.career.challenge), chosen.challenge);
    const app = src('src/App.tsx');
    const wired = /challenge\?\.event && !challenge\.over\) \{[\s\S]{0,600}<ChallengeEventScreen/.test(app) && /currentView === 'vitrina' && challenge\) \{[\s\S]{0,200}<ChallengeCollectionScreen/.test(app)
      && /const pendingDilemma = challenge\?\.pending && !challenge\.over && !challenge\.event \?/.test(app);
    // Solo en el Desafío: la carrera profesional no lleva eventos ni ventajas.
    const career = (await server.ssrLoadModule('/src/simulation/Career.ts')).newCareer(team, 'Mi carrera', 3, 2023);
    const careerOk = career.career.challenge === undefined && C.perkIds(null).length === 0;
    assert(gained && kept && wired && careerOk, 'MD5: el evento sale en su momento, lo elegido queda en la colección (también al guardar y cargar) y en la carrera profesional no hay eventos ni ventajas',
      JSON.stringify({ gained, kept, wired, careerOk }));
  });

  await test('MD5.6: pantallas y capturas', async () => {
    const { ChallengeEventScreen } = await server.ssrLoadModule('/src/components/ChallengeEventScreen.tsx');
    const { ChallengeCollectionScreen } = await server.ssrLoadModule('/src/components/ChallengeCollectionScreen.tsx');
    const event = fresh.career.challenge.event;
    const eventHtml = renderToStaticMarkup(createElement(ChallengeEventScreen, { event, owned: [], onChoose: () => {}, onCollection: () => {} }));
    const eventOk = eventHtml.includes(P.eventById(event.id).title) && (eventHtml.match(/data-card=/g) ?? []).length === 3 && /Elige una carta/.test(eventHtml);
    const collHtml = renderToStaticMarkup(createElement(ChallengeCollectionScreen, { perks: [{ id: 'genio-aero', year: 2023, slot: 'inicio', event: 'ingeniero', since: 0 }], racesRun: 9, onBack: () => {} }));
    const collOk = /1 de 20|1 de \d+/.test(collHtml) && /Genio de la aerodinámica/.test(collHtml) && /activa desde hace 9 carreras/.test(collHtml) && (collHtml.match(/data-owned="false"/g) ?? []).length === PERKS.length - 1;
    const shots = ['evento-escritorio.png', 'evento-movil.png', 'coleccion-escritorio.png', 'coleccion-movil.png'].map(f => `docs/md5/${f}`);
    const shotsOk = shots.every(f => existsSync(f) && statSync(f).size > 20000);
    assert(eventOk && collOk && shotsOk, 'MD5: la pantalla del evento enseña la escena, el texto y tres cartas, y la colección todas las ventajas (las tuyas encendidas) con la ficha de la elegida; capturas en escritorio y en móvil (docs/md5/)',
      JSON.stringify({ eventOk, collOk, shots: shots.map(f => [f, existsSync(f)]) }));
  });
}
