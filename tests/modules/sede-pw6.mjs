// PW6 — Sede y dinero con respuesta visible (Sprint 19). Contrato aprobado por el usuario el 11/12/2026 («Empieza»), con
// la maqueta docs/design/pw-maquetas/pw6-sede.html aprobada el 10/12/2026:
//  1. Lo que cambia al ampliar cada instalación (antes y después de su efecto y del mantenimiento, coste y rondas) sale de
//     las reglas; al nivel 5, nada que ampliar.
//  2. El plano tiene los 4 edificios con la imagen de su nivel y «Nivel N de 5», y la ficha del elegido dice lo que cambia,
//     el coste, las rondas y el saldo después, con «Ampliar» activo; con una obra, grúa y andamios en ese edificio, lo que
//     queda, «Obra en marcha» y sin poder ampliar; sin dinero, sin poder ampliar y con el porqué. Las 20 imágenes existen,
//     pesan 60 KB como mucho y no se instalan.
//  3. La previsión de fin de temporada con un libro conocido y sin rondas jugadas; el panel enseña el saldo, los
//     movimientos de la última ronda con su total, el gráfico con la previsión y las 3 marcas más grandes y la cifra de la
//     previsión. T4.1 sigue pasando sin tocarlo.
//  4. Pestañas Fábrica, Dinero y Patrocinio; lo nuevo se carga con import() y el saldo que cuenta enseña el gasto y, con
//     «reducir movimiento», va directo a la cifra.
// Con el permiso del usuario cambia T4.4 «interfaz» (pinta la fábrica nueva con lo mismo que pedía); el resto de T4.4,
// T4.1, T4.9, PW5, UX10 y los del centro de mando no cambian.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const flat = s => s.replace(/\s/g, ' ');
/** Lo que hay dentro de la etiqueta que lleva ese atributo (hasta su cierre). */
const part = (html, attr, tag) => html.split(attr)[1]?.split(`</${tag}>`)[0] ?? '';
/** Las etiquetas de apertura de los botones de ampliar (React puede escribir disabled antes o después). */
const upgrades = html => html.match(/<button[^>]*data-upgrade[^>]*>/g) ?? [];
/** El botón de ampliar y lo que pone dentro (con su icono). */
const upgradeText = html => (html.match(/<button[^>]*data-upgrade[^>]*>([\s\S]*?)<\/button>/) ?? [])[1]?.replace(/<[^>]+>/g, '') ?? '';
const TEAM = 'williams';

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const fac = await load('/src/simulation/Facilities.ts');
  const F = await load('/src/simulation/Finance.ts');
  const M = await load('/src/simulation/Management.ts');
  const { MAX_ACTIVE } = await load('/src/simulation/Development.ts');
  const render = async (path, name, props) => renderToStaticMarkup(createElement((await load(path))[name], props));
  const base = M.startManagement(TEAM, 1, 7);
  /** Las instalaciones del equipo con estos niveles y estos iniciales. */
  const withLevels = (levels, initial = levels) => ({ ...base.facilities, teams: { ...base.facilities.teams, [TEAM]: { levels, base: initial, work: null } } });
  const row = (upgrade, key) => upgrade?.changes.find(change => change.label === fac.CHANGE_LABEL[key]);
  const shows = (r, from, to) => Boolean(r) && flat(r.from) === from && flat(r.to) === to;

  await test('PW6.1: lo que cambia al ampliar cada instalación sale de las reglas; al nivel 5, nada', () => {
    const state = withLevels({ tunel: 2, simulador: 2, produccion: 4, banco: 2 }, { tunel: 2, simulador: 2, produccion: 3, banco: 2 });
    const up = id => fac.facilityUpgrade(state, TEAM, id);
    const M2 = fac.FACILITIES.MAINTENANCE;
    const costs = fac.FACILITY_IDS.every(id => { const u = up(id), to = fac.levelOf(state, TEAM, id) + 1; return u && u.toLevel === to && u.cost === fac.upgradeCost(to) && u.rounds === fac.buildRounds(to); });
    const upkeep = fac.FACILITY_IDS.every(id => { const l = fac.levelOf(state, TEAM, id); return shows(row(up(id), 'mantenimiento'), flat(F.formatMoney(M2[l])), flat(F.formatMoney(M2[l + 1]))) && row(up(id), 'mantenimiento').tone === 'mal'; });
    const bench = shows(row(up('banco'), 'banco'), '100 %', '80 %') && row(up('banco'), 'banco').tone === 'bien';
    const sim = shows(row(up('simulador'), 'simulador'), '0 %', '15 %');
    const margin = fac.setupMargin(2) !== fac.setupMargin(3) ? shows(row(up('simulador'), 'setup'), `±${fac.setupMargin(2)}`, `±${fac.setupMargin(3)}`) : !row(up('simulador'), 'setup');
    const tunnel = shows(row(up('tunel'), 'tunel'), 'sin rebaja', '−1 carrera');
    // Producción va del 4 al 5 con un nivel ya ganado: una carrera más de rebaja y un proyecto más a la vez.
    const prod = shows(row(up('produccion'), 'produccion'), '−1 carrera', '−2 carreras') && shows(row(up('produccion'), 'proyectos'), `${MAX_ACTIVE}`, `${MAX_ACTIVE + 1}`);
    const noExtra = !row(up('tunel'), 'proyectos') && !row(up('banco'), 'setup');
    const top = fac.facilityUpgrade(withLevels({ tunel: 5, simulador: 2, produccion: 2, banco: 2 }), TEAM, 'tunel') === null;
    assert(costs && upkeep && bench && sim && margin && tunnel && prod && noExtra && top,
      'PW6.1: coste, rondas, mantenimiento y efecto antes → después de cada instalación (banco 100 % → 80 %, simulador 0 % → 15 %, túnel y producción una carrera menos, producción al 5 un proyecto más); al nivel 5, nada',
      JSON.stringify({ costs, upkeep, bench, sim, margin, tunnel, prod, noExtra, top, banco: up('banco')?.changes, produccion: up('produccion')?.changes }));
  });

  await test('PW6.2: el plano con los 4 edificios y la ficha del elegido; con obra, grúa y sin poder ampliar; sin dinero, el porqué', async () => {
    const balance = F.balanceOf(base.finance, TEAM);
    const props = { facilities: base.facilities, teamId: TEAM, balance, canAfford: () => true, onUpgrade() {} };
    const html = await render('/src/components/FacilitiesPanel.tsx', 'FacilitiesPanel', props);
    const level = id => fac.levelOf(base.facilities, TEAM, id);
    const plan = fac.FACILITY_IDS.every(id => html.includes(`data-building="${id}"`) && html.includes(`estetica/sede/${id}-${level(id)}.webp`) && html.includes(`Nivel ${level(id)} de 5`) && html.includes(fac.FACILITY_LABEL[id]));
    // Elegida: la de menos nivel (la primera si empatan).
    const chosen = [...fac.FACILITY_IDS].sort((a, b) => level(a) - level(b))[0];
    const up = fac.facilityUpgrade(base.facilities, TEAM, chosen);
    const card = part(html, `data-ficha="${chosen}"`, 'aside');
    const sheet = up.changes.every(c => card.includes(c.label) && flat(card).includes(flat(c.from)) && flat(card).includes(flat(c.to)))
      && card.includes(F.formatMoney(up.cost)) && card.includes(`${up.rounds} rondas`) && card.includes(F.formatMoney(balance - up.cost))
      && upgrades(card).length === 1 && !/disabled/.test(upgrades(card)[0]) && upgradeText(card).includes(`Ampliar a nivel ${up.toLevel}`)
      && (card.match(/data-other=/g) ?? []).length === 3;
    const working = fac.startWork(base, TEAM, 'simulador', 2).management;
    const busy = await render('/src/components/FacilitiesPanel.tsx', 'FacilitiesPanel', { ...props, facilities: working.facilities, balance: F.balanceOf(working.finance, TEAM) });
    const rounds = working.facilities.teams[TEAM].work.remaining;
    const obra = busy.includes('data-obra="simulador"') && busy.includes('estetica/sede/grua.webp') && /Obra en marcha/.test(busy) && busy.includes(`${rounds} rondas`)
      && upgrades(busy).every(tag => /disabled/.test(tag));
    const short = await render('/src/components/FacilitiesPanel.tsx', 'FacilitiesPanel', { ...props, canAfford: () => false });
    const broke = upgrades(short).length === 1 && /disabled/.test(upgrades(short)[0]) && /dinero/.test(part(short, 'data-why', 'p'));
    const files = [...fac.FACILITY_IDS.flatMap(id => [1, 2, 3, 4, 5].map(l => `public/estetica/sede/${id}-${l}.webp`)), 'public/estetica/sede/suelo.webp', 'public/estetica/sede/grua.webp'];
    const missing = files.filter(f => !existsSync(f)), heavy = files.filter(f => existsSync(f) && statSync(f).size > 60 * 1024);
    const lazy = /f\.startsWith\('estetica\/'\)/.test(src('scripts/vite-offline.mjs')) && existsSync('docs/design/pw6-vectorcraft/sede.vectorcraft');
    assert(plan && sheet && obra && broke && missing.length === 0 && heavy.length === 0 && lazy,
      'PW6.2: 4 edificios con la imagen y el nivel; la ficha con lo que cambia, coste, rondas, saldo después y «Ampliar»; con obra, grúa, lo que queda y sin ampliar; sin dinero, el porqué; 20 imágenes ligeras que no se instalan',
      JSON.stringify({ plan, sheet, obra, broke, missing, heavy, lazy, chosen }));
  });

  await test('PW6.3: la previsión de fin de temporada, los movimientos de la ronda y el gráfico con sus marcas', async () => {
    const points = { [TEAM]: 10 };
    let st = F.settleRound(base.finance, { round: 1, format: 'gp', points, detailed: [TEAM] });
    st = F.spend(st, TEAM, { round: 2, kind: 'obra', label: 'Obra: Simulador al nivel 3', amount: 3000 }).state;
    st = F.settleRound(st, { round: 2, format: 'gp', points: { [TEAM]: 4 }, detailed: [TEAM] });
    st = F.charge(st, TEAM, { round: 2, kind: 'danos', label: 'Daños de prueba', amount: 600 });
    const season = F.ledgerOf(st, TEAM).filter(e => e.season === st.season);
    const net = r => season.filter(e => e.round === r && e.kind !== 'obra').reduce((s, e) => s + e.amount, 0);
    const balance = F.balanceOf(st, TEAM), perRound = (net(1) + net(2)) / 2;
    const f = F.seasonForecast(st, TEAM, 24, 999);
    const media = f.basis === 'media' && f.remaining === 22 && f.perRound === perRound && f.end === Math.round(balance + 22 * perRound) && f.balance === balance;
    const fresh = F.seasonForecast(base.finance, TEAM, 24, 500);
    const fijo = fresh.basis === 'fijo' && fresh.remaining === 24 && fresh.end === F.balanceOf(base.finance, TEAM) + 24 * 500;
    const last = F.lastRoundMovements(st, TEAM), round2 = season.filter(e => e.round === 2);
    const movs = last && last.round === 2 && last.entries.length === round2.length && last.total === round2.reduce((s, e) => s + e.amount, 0);
    const big = F.bigMovements(st, TEAM, 3), expected = season.filter(e => e.kind !== 'inicial' && e.kind !== 'arrastre').sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)).slice(0, 3);
    const marks = big.length === 3 && big.every((e, i) => e.amount === expected[i].amount);
    const html = await render('/src/components/FinancePanel.tsx', 'FinancePanel', { finance: st, teamId: TEAM, totalRounds: 24, fixedPerRound: 999 });
    const list = part(html, 'data-movs', 'section');
    const panel = part(html, 'data-saldo', 'span').includes(F.formatMoney(balance))
      && round2.every(e => list.includes(e.label) && list.includes(F.formatMoney(e.amount, true))) && part(html, 'data-total', 'b').includes(F.formatMoney(last.total, true))
      && /data-line/.test(html) && /data-forecast-line/.test(html) && (html.match(/data-mark=/g) ?? []).length === 3
      && big.every(e => html.includes(F.formatMoney(e.amount, true))) && part(html, 'data-forecast', 'div').includes(F.formatMoney(f.end));
    const wired = /fixedPerRound: fixedRoundNet\(management\)/.test(src('src/App.tsx'));
    assert(media && fijo && movs && marks && panel && wired,
      'PW6.3: previsión con la media de las rondas jugadas sin obras (o lo fijo sin rondas), movimientos de la última ronda con su total, gráfico con la línea, la previsión discontinua y las 3 marcas más grandes',
      JSON.stringify({ media, fijo, movs, marks, panel, wired, f, fresh }));
  });

  await test('PW6.4: pestañas de la sede, lo nuevo aparte y el saldo que cuenta', async () => {
    const home = src('src/components/HomeScreen.tsx');
    const tabs = /SEDE_TABS[^=]*= \[\['fabrica', 'Fábrica'\], \['dinero', 'Dinero'\], \['patrocinio', 'Patrocinio'\]\]/.test(home) && /role="tab"[^>]*data-sede-tab/.test(home);
    const lazy = /lazy\(\(\) => import\('\.\/FacilitiesPanel'\)\)/.test(home) && /lazy\(\(\) => import\('\.\/FinancePanel'\)\)/.test(home)
      && !/import \{ (FacilitiesPanel|FinancePanel) \} from/.test(home);
    const counter = await render('/src/components/MoneyCounter.tsx', 'MoneyCounter', { value: 21600, from: 24600, note: '−3,0 M · obra' });
    const shown = counter.includes(F.formatMoney(21600)) && counter.includes('−3,0 M · obra');
    const reduced = /prefersReducedMotion\(\)/.test(src('src/components/MoneyCounter.tsx'));
    assert(tabs && lazy && shown && reduced, 'PW6.4: pestañas Fábrica, Dinero y Patrocinio; fábrica y dinero se cargan con import(); el saldo enseña el gasto y respeta «reducir movimiento»',
      JSON.stringify({ tabs, lazy, shown, reduced }));
  });
}
