// PW7 — Cascos realistas (Sprint 19). Contrato aprobado por el usuario el 11/12/2026 («Empieza»), con la maqueta
// docs/design/pw-maquetas/pw7-cascos.html aprobada el 10/12/2026:
//  1. Los 20 pilotos tienen casco: uno de los 8 diseños, el color del equipo de base, su acento de segundo y su dorsal;
//     los dos de cada equipo, con diseños distintos; el mismo piloto, siempre el mismo; el dorsal contrasta al menos 3:1
//     con la base.
//  2. El dibujo (helmetArt) tiene calota, visera, mentonera, alerón y los 8 diseños, y el archivo de VectorCraft existe;
//     el casco pintado lleva la forma recortada, el diseño en los colores del piloto, la visera y el dorsal; con adornos,
//     la bandera de su país (flags/<país>.svg), 3 estrellas y sus iniciales.
//  3. En Equipo, las tarjetas de los titulares y del reserva llevan el casco grande y «Editar casco»; «Cascos de la
//     parrilla» enseña los 18 rivales con sus siglas. T4.7, T4.8 y T4.11 siguen pasando sin tocarlos; los paneles de
//     pilotos y el invierno no van en el paquete principal (lo mide PF8, que sigue pasando).
//  4. El editor tiene los 8 diseños (el elegido marcado), los 4 colores con el selector de la livery, los 3 adornos y
//     «Original»; cambiar el diseño o un color cambia el casco y se guarda; «Original» vuelve al de por defecto; la partida
//     guardada lo conserva y una antigua carga con los de por defecto.
import { existsSync, readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const lum = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
const count = (html, re) => (html.match(re) ?? []).length;
const PLAYER = 'astonmartin';

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const H = await load('/src/data/helmets.ts');
  const art = await load('/src/data/helmetArt.ts');
  const { DRIVERS } = await load('/src/data/drivers.ts');
  const { TEAMS } = await load('/src/data/teams.ts');
  const M = await load('/src/simulation/Management.ts');
  const C = await load('/src/simulation/Contracts.ts');
  const render = async (path, name, props) => renderToStaticMarkup(createElement((await load(path))[name], props));
  const ids = Object.keys(DRIVERS);

  await test('PW7.1: cada uno de los 20 pilotos, con su casco por defecto', () => {
    const bad = [];
    for (const id of ids) {
      const team = DRIVERS[id].teamId, h = H.defaultHelmet(id, team);
      if (!H.HELMET_DESIGNS.includes(h.design)) bad.push(`${id}: diseño ${h.design}`);
      if (!same(h.base, TEAMS[team].color)) bad.push(`${id}: base ${h.base}`);
      if (!same(h.second, TEAMS[team].accentColor)) bad.push(`${id}: segundo ${h.second}`);
      if (contrast(h.number, h.base) < 3) bad.push(`${id}: dorsal ${h.number} sobre ${h.base}`);
      if (JSON.stringify(H.defaultHelmet(id, team)) !== JSON.stringify(h)) bad.push(`${id}: cambia`);
    }
    const byTeam = Object.groupBy(ids, id => DRIVERS[id].teamId);
    for (const [team, pair] of Object.entries(byTeam)) if (new Set(pair.map(id => H.defaultHelmet(id, team).design)).size !== pair.length) bad.push(`${team}: diseño repetido`);
    assert(ids.length === 20 && H.HELMET_DESIGNS.length === 8 && bad.length === 0,
      'PW7.1: los 20 pilotos con uno de los 8 diseños, el color del equipo y su acento; compañeros con diseños distintos; siempre el mismo; dorsal ≥ 3:1',
      bad.slice(0, 6).join(' | ') || 'ok');
  });

  await test('PW7.2: el casco dibujado en VectorCraft, pintado con los colores del piloto', async () => {
    const parts = ['calota', 'visera', 'mentonera', 'aleron'].every(p => typeof art.HELMET_PARTS[p] === 'string' && art.HELMET_PARTS[p].length > 20);
    const designs = H.HELMET_DESIGNS.every(d => Array.isArray(art.DESIGN_ART[d]) && art.DESIGN_ART[d].length > 0 && art.DESIGN_ART[d].every(layer => layer.d.length > 10));
    const source = existsSync('docs/design/pw7-vectorcraft/cascos.vectorcraft');
    const h = H.defaultHelmet('alonso', PLAYER);
    const html = (await render('/src/components/Helmet.tsx', 'Helmet', { driverId: 'alonso', teamId: PLAYER, number: 14, size: 120 })).toLowerCase();
    const painted = /<clippath id="[^"]+"/.test(html) && /clip-path="url\(#/.test(html) && html.includes(`data-design="${h.design}"`)
      && html.includes(h.base.toLowerCase()) && html.includes(h.second.toLowerCase()) && html.includes('data-part="visera"') && />14<\/text>/.test(html);
    const custom = { ...h, design: 'rayo', base: '#123456', second: '#abcdef', flag: true, stars: true, initials: true };
    const dressed = await render('/src/components/Helmet.tsx', 'Helmet', { driverId: 'alonso', teamId: PLAYER, number: 14, size: 120, config: custom });
    const extras = dressed.includes('data-design="rayo"') && dressed.toLowerCase().includes('#123456') && dressed.toLowerCase().includes('#abcdef')
      && dressed.includes('flags/es.svg') && count(dressed, /data-star/g) === 3 && />FA<\/text>/.test(dressed);
    assert(parts && designs && source && painted && extras,
      'PW7.2: calota, visera, mentonera, alerón y 8 diseños de VectorCraft; el casco recortado con el diseño en sus colores, visera y dorsal; con adornos, bandera, 3 estrellas e iniciales',
      JSON.stringify({ parts, designs, source, painted, extras }));
  });

  await test('PW7.3: Equipo con el casco grande de tus pilotos y los cascos de la parrilla', async () => {
    const contracts = C.startContracts(1, 7);
    const start = M.startManagement(PLAYER, 1, 7);
    const props = { contracts, teamId: PLAYER, season: 1, round: 3, onOffer() {}, onEditHelmet() {} };
    const cards = await render('/src/components/DriverContractsPanel.tsx', 'DriverContractsPanel', props);
    const vitrinas = cards.split('data-vitrina').slice(1).map(s => s.split('</div>')[0]);
    const titulares = vitrinas.length === 2 && count(cards, /Editar casco/g) === 2;
    const reserve = await render('/src/components/ReservePanel.tsx', 'ReservePanel', { academy: start.academy, contracts: start.contracts, teamId: PLAYER, season: 1, round: 3, onStandIn() {}, onSignReserve() {}, onPromote() {}, onEditHelmet() {} });
    const reserva = count(reserve, /data-vitrina/g) === 1 && /Editar casco/.test(reserve);
    const grid = await render('/src/components/HelmetGrid.tsx', 'HelmetGrid', { contracts, teamId: PLAYER });
    const roster = C.rosterOf(contracts), mine = C.pairOf(contracts, PLAYER);
    const rivals = grid.match(/data-rival="[^"]+"/g) ?? [];
    const parrilla = /Cascos de la parrilla/i.test(grid) && rivals.length === 18 && rivals.every(r => { const id = r.split('"')[1]; return !mine.includes(id) && grid.includes(roster[id].code); })
      && count(grid, /<svg/g) >= 18;
    const home = src('src/components/HomeScreen.tsx'), app = src('src/App.tsx');
    const lazy = /lazy\(\(\) => import\('\.\/DriverContractsPanel'\)\)/.test(home) && /lazy\(\(\) => import\('\.\/ReservePanel'\)\)/.test(home)
      && /lazy\(\(\) => import\('\.\/HelmetGrid'\)\)/.test(home) && !/^import \{[^}]*\b(DriverContractsPanel|ReservePanel)\b[^}]*\} from/m.test(home)
      && /lazy\(\(\) => import\('\.\/components\/WinterScreen'\)\)/.test(app) && !/^import \{[^}]*\bWinterScreen\b[^}]*\} from/m.test(app);
    assert(titulares && reserva && parrilla && lazy,
      'PW7.3: dos titulares y el reserva con el casco grande y «Editar casco»; los 18 rivales con sus siglas; los paneles de pilotos, la parrilla y el invierno se cargan aparte',
      JSON.stringify({ titulares, vitrinas: vitrinas.length, reserva, parrilla, rivales: rivals.length, lazy }));
  });

  await test('PW7.4: el editor del casco y su guardado', async () => {
    const h = H.defaultHelmet('alonso', PLAYER);
    const html = await render('/src/components/HelmetEditor.tsx', 'HelmetEditor', { driverId: 'alonso', teamId: PLAYER, number: 14, name: 'Fernando Alonsoplán', year: 2026, value: { ...h, design: 'llamas' }, onChange() {}, onBack() {} });
    const designs = (html.match(/<button[^>]*data-design="[^"]+"[^>]*>/g) ?? []);
    const chosen = designs.filter(b => /aria-pressed="true"/.test(b));
    const slots = ['Base', 'Segundo', 'Detalle', 'Dorsal'].every(l => html.includes(l)) && count(html, /data-slot="/g) === 4;
    const picker = /react-colorful/.test(html) && /aria-label="Color en hexadecimal"/.test(html);
    const adornos = count(html, /data-adorno="/g) === 3 && ['Bandera', 'Estrellas', 'Iniciales'].every(l => html.includes(l));
    const ui = designs.length === 8 && chosen.length === 1 && /data-design="llamas"/.test(chosen[0]) && slots && picker && adornos && /Original/.test(html) && /Equipo/.test(html);
    const rayo = H.withDesign(h, 'rayo'), blue = H.withColor(h, 'base', '#123456'), stars = H.withAdorno(h, 'stars');
    const rules = rayo.design === 'rayo' && blue.base === '#123456' && stars.stars === !h.stars && blue.design === h.design;
    const start = M.startManagement(PLAYER, 1, 7);
    const saved = M.withHelmet(start, 'alonso', rayo);
    const round = M.readManagement(JSON.parse(JSON.stringify({ ...saved, helmets: { ...saved.helmets, stroll: { design: 'x' } } })));
    const keeps = JSON.stringify(round.helmets.alonso) === JSON.stringify(rayo) && !round.helmets.stroll && H.helmetFor('alonso', PLAYER, round.helmets).design === 'rayo';
    const original = M.withHelmet(saved, 'alonso', null);
    const reset = !original.helmets?.alonso && JSON.stringify(H.helmetFor('alonso', PLAYER, original.helmets)) === JSON.stringify(h);
    const { helmets: _drop, ...old } = start; void _drop;
    const legacy = M.readManagement(JSON.parse(JSON.stringify(old)));
    const oldOk = Boolean(legacy) && JSON.stringify(H.helmetFor('alonso', PLAYER, legacy.helmets)) === JSON.stringify(h);
    const editor = src('src/components/HelmetEditor.tsx'), app = src('src/App.tsx');
    const wired = /withDesign\(/.test(editor) && /withColor\(/.test(editor) && /withAdorno\(/.test(editor) && /withHelmet\(management, /.test(app)
      && /HelmetsContext\.Provider value=\{management\.helmets/.test(app);
    assert(ui && rules && keeps && reset && oldOk && wired,
      'PW7.4: 8 diseños (el elegido marcado), Base · Segundo · Detalle · Dorsal con el selector de la livery, 3 adornos y «Original»; los cambios se guardan, «Original» vuelve al de por defecto y una partida antigua carga',
      JSON.stringify({ ui, designs: designs.length, chosen: chosen.length, slots, picker, adornos, rules, keeps, reset, oldOk, wired }));
  });
}
