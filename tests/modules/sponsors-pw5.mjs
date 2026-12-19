// PW5 — Patrocinadores y presentación de tu coche (Sprint 19). Contrato aprobado por el usuario el 10/12/2026
// («Empieza»), con la maqueta docs/design/pw-maquetas/pw5-patrocinios.html aprobada el mismo día:
//  1. Se colocan solos: el que más paga por Gran Premio (a igualdad, el de prima mayor y luego el más antiguo) va en el
//     pontón y en las placas del alerón, el segundo en la tapa motor y el tercero en el morro; un hueco libre va vacío.
//     Tu livery se pinta con los contratos aunque tenga otros huecos guardados, y una partida antigua carga igual.
//  2. El editor de livery no tiene desplegables ni el bloque «Patrocinadores»: dice que se colocan solos y dónde se firman,
//     y su coche lleva los contratos.
//  3. El panel de Patrocinio enseña la vitrina, la leyenda con los 3 sitios (los libres, «libre»), «El que más paga», el
//     sitio de cada firmado y el hueco libre, y cada oferta dice dónde iría (y quién se mueve si paga más que todos). Las
//     comprobaciones de T4.9 siguen pasando sin tocarlas y el panel no entra en el paquete principal.
//  4. Tras la livery de la carrera nueva sale una sola tarjeta (la tuya), sin «Siguiente coche» ni contador, con «Empezar
//     la temporada» y «Ver la presentación», que enseña las 10; el paso del invierno sigue igual.
// Con el permiso del usuario cambian TL5.2 (0 desplegables en lugar de 4) y TL5.3 (tu coche lleva los firmados en su
// sitio y un hueco libre no pinta nada); el resto de TL5, T4.9, TL6, MD17 y MD18 no cambia.
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const deal = (name, perRound, bonus = 0) => ({ name, perRound, goal: bonus ? { kind: 'podio' } : null, bonus, untilSeason: 2 });
/** Lo que hay dentro de la etiqueta que lleva ese atributo (hasta su cierre). */
const part = (html, attr, tag = 'article') => html.split(attr)[1]?.split(`</${tag}>`)[0] ?? '';

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const sp = await load('/src/simulation/Sponsors.ts');
  const L = await load('/src/data/playerLivery.ts');
  const M = await load('/src/simulation/Management.ts');
  const { formatMoney } = await load('/src/simulation/Finance.ts');
  const { SEASON_RACES } = await load('/src/simulation/Season.ts');
  const team = deals => ({ version: 1, teams: { williams: { deals, offers: [] } } });

  await test('PW5.1: se colocan solos por lo que pagan, también en tu livery; un hueco libre va vacío', () => {
    const ranked = sp.carSponsors(team([deal('Bajo', 300), deal('Alto', 500), deal('Medio', 400)]), 'williams');
    const ties = sp.carSponsors(team([deal('Viejo', 400), deal('Prima', 400, 200), deal('Nuevo', 400)]), 'williams');
    const free = sp.carSponsors(team([deal('Uno', 300)]), 'williams');
    const order = same(ranked, ['Alto', 'Medio', 'Bajo']) && same(ties, ['Prima', 'Viejo', 'Nuevo']) && same(free, ['Uno', '', '']);
    const slots = same(L.sponsorSlots(['Alto', 'Medio', 'Bajo']), { ponton: 'Alto', placas: 'Alto', tapa: 'Medio', morro: 'Bajo' }) && same(L.sponsorSlots(['Uno', '', '']), { ponton: 'Uno', placas: 'Uno' });
    // Tu livery con otros huecos guardados se pinta con los contratos: logos del dibujo y las placas.
    const saved = { ...L.defaultPlayerLivery('#d7263d', '#f4f4f4', []), slots: { ponton: 'Guardado', tapa: 'Otro', placas: 'Guardado' } };
    const painted = L.playerSeasonLivery(L.withSponsors(saved, ['Alto', 'Medio', '']), 'williams', 2025);
    const logos = painted.art.side.filter(s => 'logo' in s).map(s => s.logo);
    const livery = same(logos, ['Alto', 'Medio']) && painted.decalSlots?.decal_endplate === 'Alto' && !JSON.stringify(painted).includes('Guardado');
    const app = src('src/App.tsx');
    // La app guarda y carga la gestión con tu livery ya colocada, así la llevan todas las llamadas de siempre (management.livery).
    const base = M.startManagement('williams', 1, 7);
    const placedState = M.withPlacedSponsors({ ...base, livery: saved });
    const everywhere = same(placedState.livery.slots, L.sponsorSlots(sp.carSponsors(base.sponsors, 'williams'))) && M.withPlacedSponsors(base) === base
      && /const placed = withPlacedSponsors\(next\)/.test(app) && /withPlacedSponsors\(parseManagement\(/.test(app);
    const old = M.readManagement(JSON.parse(JSON.stringify({ ...base, livery: saved })));
    const loads = same(old?.livery?.slots, saved.slots);
    assert(order && slots && livery && everywhere && loads,
      'PW5: el que más paga va en el pontón y las placas, el segundo en la tapa y el tercero en el morro (a igualdad, la prima y luego el más antiguo); tu coche usa los contratos en todas partes y las partidas antiguas cargan igual',
      JSON.stringify({ ranked, ties, free, slots, logos, endplate: painted.decalSlots?.decal_endplate, everywhere, loads }));
  });

  await test('PW5.2: el editor ya no tiene los patrocinadores y su coche lleva los contratos', async () => {
    const { default: LiveryEditor } = await load('/src/components/LiveryEditor.tsx');
    const html = renderToStaticMarkup(createElement(LiveryEditor, { teamId: 'williams', year: 2025, number: 23, sponsors: ['Altiro', 'Nexaro', ''], value: L.defaultPlayerLivery('#d7263d', '#f4f4f4', []), onSave() {}, onSkip() {} }));
    const gone = !html.includes('<select') && !/>Patrocinadores</.test(html);
    const says = /se colocan solos/i.test(html) && /Sede › Patrocinio/.test(html);
    // El editor parte de la livery que le da la app, ya colocada (la tuya, o la de partida con los firmados en su sitio).
    const preview = /value=\{management\.livery \?\? withSponsors\(/.test(src('src/App.tsx')) && /useState<PlayerLivery>\(\(\) => upgradeLivery\(value\)\)/.test(src('src/components/LiveryEditor.tsx'));
    assert(gone && says && preview, 'PW5: sin desplegables ni bloque «Patrocinadores»; dice que se colocan solos y que se firman en Sede › Patrocinio; el coche del editor lleva los contratos',
      JSON.stringify({ gone, says, preview }));
  });

  await test('PW5.3: el panel enseña tu coche, los sitios y dónde iría cada oferta', async () => {
    const { SponsorsPanel } = await load('/src/components/SponsorsPanel.tsx');
    const fresh = M.startManagement('williams', 1, 7).sponsors.teams.williams;
    const html = renderToStaticMarkup(createElement(SponsorsPanel, { sponsors: fresh, onSign() {}, car: createElement('p', null, 'COCHE-AQUI') }));
    const [first, second] = sp.rankDeals(fresh.deals);
    const legend = part(html, 'data-legend', 'ol');
    const places = sp.SPONSOR_PLACES.propia;
    const vitrina = /data-vitrina/.test(html) && html.includes('COCHE-AQUI')
      && [1, 2, 3].every(i => legend.includes(`data-place="${i}"`)) && legend.includes(first.name) && legend.includes(second.name) && /libre/.test(part(legend, 'data-place="3"', 'li'))
      && places.every(p => legend.includes(p.label));
    const cards = (html.match(/El que más paga/g) ?? []).length === 1 && part(html, `data-deal="${first.name}"`).includes('El que más paga')
      && part(html, `data-deal="${first.name}"`).includes(places[0].label) && part(html, `data-deal="${second.name}"`).includes(places[1].label)
      && /El morro está libre/.test(part(html, 'data-free'));
    const where = fresh.offers.every(offer => part(html, `data-offer="${offer.id}"`).includes(`va ${places[sp.offerPlace(fresh.deals, offer).place].to}`))
      && fresh.offers.every(offer => sp.offerPlace(fresh.deals, offer).place === 2);
    // Una oferta que paga más que todos va al pontón y las placas, y dice quién se mueve.
    const rich = { ...fresh, offers: [{ ...fresh.offers[0], perRound: first.perRound * 3 }] };
    const move = sp.offerPlace(rich.deals, rich.offers[0]);
    const richHtml = part(renderToStaticMarkup(createElement(SponsorsPanel, { sponsors: rich, onSign() {} })), `data-offer="${rich.offers[0].id}"`);
    const moves = move.place === 0 && same(move.moves, [{ name: first.name, place: 1 }, { name: second.name, place: 2 }])
      && /Paga más que todos/.test(richHtml) && richHtml.includes(`va ${places[0].to}`) && richHtml.includes(`${first.name} pasa ${places[1].to}`) && richHtml.includes(`${second.name}, ${places[2].to}`);
    const income = /data-income/.test(html) && html.includes(formatMoney(fresh.deals.reduce((sum, d) => sum + d.perRound, 0) * SEASON_RACES));
    const own = renderToStaticMarkup(createElement(SponsorsPanel, { sponsors: fresh, onSign() {}, ownLivery: false }));
    const team = part(own, 'data-legend', 'ol').includes(sp.SPONSOR_PLACES.equipo[2].label) && /El alerón trasero está libre/.test(part(own, 'data-free'));
    const home = src('src/components/HomeScreen.tsx');
    const lazy = /lazy\(\(\) => import\('\.\/SponsorsPanel'\)/.test(home) && !/import \{ SponsorsPanel \} from '\.\/SponsorsPanel'/.test(home);
    assert(vitrina && cards && where && moves && income && team && lazy,
      'PW5: vitrina con tu coche y la leyenda 1 · 2 · 3 (los libres, «libre»), «El que más paga», el sitio de cada firmado y el hueco libre; cada oferta dice dónde iría y quién se mueve; el fijo por temporada; el panel se carga aparte',
      JSON.stringify({ vitrina, cards, where, moves, income, team, lazy }));
  });

  await test('PW5.4: tras la livery de la carrera nueva, solo tu coche; «Ver la presentación» enseña los 10', async () => {
    const P = await load('/src/data/presentation.ts');
    const { default: SeasonPresentation } = await load('/src/components/SeasonPresentation.tsx');
    const pres = P.seasonPresentation(2026, 'williams');
    const yours = pres.cards[0], other = pres.cards[1];
    const html = renderToStaticMarkup(createElement(SeasonPresentation, { presentation: pres, playerOnly: true, onAll() {}, onDone() {}, doneLabel: 'Empezar la temporada' }));
    const only = yours.player && html.includes(yours.name) && !html.includes(other.name) && yours.drivers.every(d => html.includes(d.name))
      && !/Siguiente coche/.test(html) && !/1 \/ 10/.test(html) && /Empezar la temporada/.test(html) && /Ver la presentación/.test(html);
    const all = renderToStaticMarkup(createElement(SeasonPresentation, { presentation: pres, onDone() {} }));
    const ten = /Siguiente coche/.test(all) && /1 \/ 10/.test(all) && !/Ver la presentación/.test(all);
    const app = src('src/App.tsx');
    const wired = /playerOnly=\{!allCars\}/.test(app) && /onAll=\{\(\) => setAllCars\(true\)\}/.test(app)
      && /if \(liveryEditor === 'new'\) setOpeningPresentation\(true\)/.test(app) && /presentation=\{presentation \? <Suspense fallback=\{null\}><SeasonPresentation presentation=\{presentation\} embedded/.test(app);
    assert(only && ten && wired, 'PW5: tras la livery de la carrera nueva, una sola tarjeta (la tuya) con «Empezar la temporada» y «Ver la presentación»; los 10 siguen en «Ver la presentación» y en el invierno',
      JSON.stringify({ only, ten, wired }));
  });
}
