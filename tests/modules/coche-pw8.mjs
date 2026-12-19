// PW8 — Coche de la temporada: piezas, reglajes y desarrollo (Sprint 19). Contrato aprobado por el usuario el 11/12/2026
// («Empieza»), con la maqueta docs/design/pw-maquetas/pw8-coche.html aprobada el 10/12/2026:
//  1. Reglaje: cada piloto con las 3 tarjetas y su dibujo, que cambia con el valor; deslizador con el rango de
//     SETUP_RANGE y el valor actual, sin botones − y +; las barras de ganas y pierdes corresponden al valor (+1 de carga:
//     gana curva rápida y pierde velocidad punta; −1, al revés; 0, referencia); mover el deslizador guarda el setup
//     normalizado.
//  2. Desarrollo: un proyecto en marcha enseña sus celdas por carrera (investigación, fabricación y hoy), su efecto
//     antes → después calculado de PROJECTS (tu coche de hoy = 100) y cuándo llega; listo, «Montar en» cada piloto; el
//     catálogo, efecto, plazo, coste, «Empezar» bloqueado cuando toca y «Ver en el coche», que resalta su pieza
//     (PART_FOR_PROJECT).
//  3. Piezas enseña el nivel de cada pieza en cada coche (upgradeLevels), lo montado y lo heredado; la unidad de potencia,
//     los 7 componentes del piloto elegido con su desgaste (carreras frente a su vida), el cupo usado, la sanción si se
//     monta uno nuevo y «Montar nuevo», y el que pasa de su vida va marcado.
//  4. Sección Coche: las 4 pestañas; el coche 3D con la pieza elegida solo en la pestaña abierta y cargado aparte;
//     CarWorkshop y los paneles no van en el paquete principal (lo mide PF8, que sigue pasando); R18, R19, R49, T4.2,
//     T4.22 y T4.3 siguen pasando sin tocarlos.
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const count = (html, re) => (html.match(re) ?? []).length;
const es1 = n => (Math.round(n * 10) / 10).toLocaleString('es-ES', { maximumFractionDigits: 1 });
const PLAYER = 'astonmartin';
const noop = () => {};

/** Trozo del HTML desde la marca `attr="value"` hasta la siguiente marca del mismo atributo (o el final). */
function block(html, attr, value) {
  const start = html.indexOf(`${attr}="${value}"`);
  if (start < 0) return '';
  const next = html.indexOf(`${attr}="`, start + attr.length + value.length + 3);
  return html.slice(start, next < 0 ? undefined : next);
}
const svgOf = (html, key) => { const i = html.indexOf(`data-drawing="${key}"`); return i < 0 ? '' : html.slice(i, html.indexOf('</svg>', i)); };

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const S = await load('/src/simulation/Setup.ts');
  const dev = await load('/src/simulation/Development.ts');
  const up = await load('/src/simulation/upgradeParts.ts');
  const c = await load('/src/simulation/ComponentPool.ts');
  const { PART_FOR_PROJECT } = await load('/src/scene3d/partVisuals.ts');
  const { DRIVERS } = await load('/src/data/drivers.ts');
  const render = async (path, name, props) => renderToStaticMarkup(createElement((await load(path))[name], props));
  const drivers = [DRIVERS.alonso, DRIVERS.stroll];
  const codes = drivers.map(d => ({ id: d.id, code: d.code }));

  await test('PW8.1: reglaje con dibujo, deslizador y lo que ganas y pierdes', async () => {
    const setups = { alonso: { wing: 1, stiffness: -1, gearing: 2 }, stroll: { wing: -2, stiffness: 2, gearing: 0 } };
    const bad = [];
    for (const d of drivers) {
      const html = await render('/src/components/SetupPanel.tsx', 'SetupPanel', { drivers, setups, onChange: noop, initialDriver: d.id });
      const setup = S.normalizeSetup(setups[d.id]);
      if (count(html, /data-setup-card="/g) !== 3) bad.push(`${d.code}: ${count(html, /data-setup-card="/g)} tarjetas`);
      for (const key of ['wing', 'stiffness', 'gearing']) {
        const card = block(html, 'data-setup-card', key), r = S.SETUP_RANGE[key];
        if (!/<svg[^>]*data-drawing="/.test(card)) bad.push(`${d.code} ${key}: sin dibujo`);
        const range = card.match(/<input[^>]*type="range"[^>]*>/)?.[0] ?? '';
        if (!range.includes(`min="${r.min}"`) || !range.includes(`max="${r.max}"`) || !range.includes(`value="${setup[key]}"`)) bad.push(`${d.code} ${key}: deslizador ${range}`);
      }
      if (/>[−+]<\/button>/.test(html) || /aria-label="(Menos|Más) /.test(html)) bad.push(`${d.code}: quedan botones − y +`);
    }
    for (const key of ['wing', 'stiffness', 'gearing']) {
      const r = S.SETUP_RANGE[key];
      const lo = await render('/src/components/SetupPanel.tsx', 'SetupPanel', { drivers, setups: { alonso: { [key]: r.min } }, onChange: noop });
      const hi = await render('/src/components/SetupPanel.tsx', 'SetupPanel', { drivers, setups: { alonso: { [key]: r.max } }, onChange: noop });
      if (!svgOf(lo, key) || svgOf(lo, key) === svgOf(hi, key)) bad.push(`${key}: el dibujo no cambia con el valor`);
    }
    assert(bad.length === 0, 'PW8.1: cada piloto con las 3 tarjetas, su dibujo y su deslizador (rango de SETUP_RANGE y valor actual), sin − ni +; el dibujo cambia con el valor', bad.slice(0, 6).join(' | ') || 'ok');

    const labels = list => list.map(t => t.label);
    const t = S.setupTradeoffs;
    const wingUp = t('wing', 1), wingDown = t('wing', -1), wingZero = t('wing', 0), stiff = t('stiffness', 1), soft = t('stiffness', -1), gear = t('gearing', 1);
    const rules = labels(wingUp.gains).join() === 'Curva rápida' && labels(wingUp.losses).join() === 'Velocidad punta'
      && labels(wingDown.gains).join() === 'Velocidad punta' && labels(wingDown.losses).join() === 'Curva rápida'
      && wingZero.gains.length === 0 && wingZero.losses.length === 0
      && labels(stiff.gains).join() === 'Curva rápida' && labels(stiff.losses).includes('Curva lenta') && labels(stiff.losses).includes('Vida de neumáticos')
      && labels(soft.losses).join() === 'Curva rápida' && labels(soft.gains).includes('Curva lenta')
      && labels(gear.gains).join() === 'Aceleración' && labels(gear.losses).join() === 'Velocidad punta'
      && t('gearing', 0).gains.length === 0 && t('wing', 2).gains[0].share > wingUp.gains[0].share;
    const html = await render('/src/components/SetupPanel.tsx', 'SetupPanel', { drivers, setups: { alonso: { wing: 1 } }, onChange: noop });
    const card = block(html, 'data-setup-card', 'wing');
    const rows = attr => (card.match(new RegExp('<[^>]*' + attr + '[^>]*>[\\s\\S]*?</div>', 'g')) ?? []).join(' ');
    const shown = rows('data-gain').includes('Curva rápida') && rows('data-loss').includes('Velocidad punta') && !rows('data-gain').includes('Velocidad punta');
    const zero = await render('/src/components/SetupPanel.tsx', 'SetupPanel', { drivers, setups: {}, onChange: noop });
    assert(rules && shown && !/data-gain/.test(block(zero, 'data-setup-card', 'wing')) && /referencia/i.test(block(zero, 'data-setup-card', 'wing')),
      'PW8.1: +1 de carga gana curva rápida y pierde velocidad punta; −1, al revés; 0, referencia; rigidez y cambio con lo suyo, y la tarjeta lo enseña', JSON.stringify({ rules, shown }));

    const saved = S.withSetupValue({ wing: 0, stiffness: 0, gearing: 0 }, 'wing', '5');
    const back = S.withSetupValue({ wing: 1, stiffness: 1, gearing: 2 }, 'gearing', '-3');
    const wired = /type="range"/.test(src('src/components/SetupPanel.tsx')) && /onChange\(driver\.id, withSetupValue\(/.test(src('src/components/SetupPanel.tsx'));
    assert(JSON.stringify(saved) === JSON.stringify({ wing: 2, stiffness: 0, gearing: 0 }) && JSON.stringify(back) === JSON.stringify({ wing: 1, stiffness: 1, gearing: 0 }) && wired,
      'PW8.1: mover el deslizador guarda el setup normalizado', JSON.stringify({ saved, back, wired }));
  });

  await test('PW8.2: desarrollo en tarjetas, con su progreso, su efecto y «Ver en el coche»', async () => {
    let program = dev.startProject(dev.emptyProgram(), PLAYER, 'suelo', 0, 7).program;
    const project = program.teams[PLAYER].projects[0];
    const raceIndex = project.startedRace + 1;
    const props = { program, teamId: PLAYER, drivers: codes, raceIndex, constructorsPosition: 7, onStart: noop, onInstall: noop, onShow: noop };
    const html = await render('/src/components/DevelopmentPanel.tsx', 'DevelopmentPanel', props);
    const card = block(html, 'data-project', 'suelo');
    const timeline = dev.projectTimeline(project, raceIndex);
    const research = project.researchEndRace - project.startedRace, total = project.readyRace - project.startedRace;
    const cells = timeline.length === total && timeline.filter(x => x.phase === 'investigacion').length === research && timeline.filter(x => x.today).length === 1
      && count(card, /data-cell/g) === total && count(card, /data-phase="investigacion"/g) === research && count(card, /data-phase="fabricacion"/g) === total - research && count(card, /data-today/g) === 1;
    const effects = dev.projectEffects('suelo');
    const shown = effects.length === Object.keys(dev.PROJECTS.suelo.effect).length && effects.every(e => card.includes(`data-effect="${e.field}"`) && card.includes(`100 → ${es1(e.after)}`))
      && card.includes(`carrera ${project.readyRace % 24 + 1}`);
    assert(cells && shown, 'PW8.2: un proyecto en marcha enseña sus celdas por carrera (investigación, fabricación y hoy), su efecto antes → después y cuándo llega', JSON.stringify({ cells, shown, total, research }));

    const bad = [];
    for (const [key, spec] of Object.entries(dev.PROJECTS)) {
      for (const e of dev.projectEffects(key)) {
        const v = spec.effect[e.field], better = ['dragFactor', 'tyreWear'].includes(e.field) ? v < 0 : v > 0;
        if (e.before !== 100 || Math.abs(e.after - 100 * (1 + v)) > 0.051 || e.gain !== better || !e.label) bad.push(`${key}.${e.field}: ${JSON.stringify(e)}`);
      }
    }
    assert(bad.length === 0 && dev.projectEffects('alerones').find(e => e.field === 'fastCornerGrip').after === 100.6 && dev.projectEffects('alerones').find(e => e.field === 'dragFactor').gain === false,
      'PW8.2: el efecto sale de PROJECTS con tu coche de hoy = 100 (curva rápida 100 → 100,6) y marca lo que ganas y lo que pierdes', bad.slice(0, 4).join(' | ') || 'ok');

    const ready = await render('/src/components/DevelopmentPanel.tsx', 'DevelopmentPanel', { ...props, raceIndex: project.readyRace });
    program = dev.startProject(program, PLAYER, 'alerones', 0, 7).program;
    const full = await render('/src/components/DevelopmentPanel.tsx', 'DevelopmentPanel', { ...props, program,
      costs: { costOf: () => 1400, shortfallOf: () => 0, leadTimeOf: () => 4, maxActive: 2 } });
    const catalog = Object.keys(dev.PROJECTS).every(key => { const b = block(full, 'data-catalog', key); return b.includes('Empezar') && b.includes('Ver en el coche') && /4 carreras/.test(b) && /1,4 M/.test(b) && /data-effect="/.test(b); });
    const blocked = Object.keys(dev.PROJECTS).every(key => /<button[^>]*disabled=""[^>]*>[^<]*Empezar/.test(block(full, 'data-catalog', key)));
    const free = await render('/src/components/DevelopmentPanel.tsx', 'DevelopmentPanel', { ...props, program: dev.emptyProgram() });
    const open = !/disabled=""/.test(free) && count(free, /Ver en el coche/g) === Object.keys(dev.PROJECTS).length;
    const wired = /onShow\?\.\(/.test(src('src/components/DevelopmentPanel.tsx'));
    const ws = { teamId: PLAYER, drivers, accent: '#00bfa0', initialTab: 'desarrollo',
      development: { program: dev.startProject(dev.emptyProgram(), PLAYER, 'suelo', 0, 7).program, raceIndex: 1, constructorsPosition: 7, onStart: noop, onInstall: noop } };
    const focused = await render('/src/components/CarWorkshop.tsx', 'CarWorkshop', ws);
    const first = await render('/src/components/CarWorkshop.tsx', 'CarWorkshop', { ...ws, development: { ...ws.development, program: dev.emptyProgram() } });
    const parts = h => h.match(/data-viewer[^>]*data-parts="([^"]*)"/)?.[1] ?? h.match(/data-parts="([^"]*)"[^>]*data-viewer/)?.[1];
    const highlight = parts(focused) === PART_FOR_PROJECT.suelo.join(' ') && parts(first) === PART_FOR_PROJECT[Object.keys(dev.PROJECTS)[0]].join(' ');
    assert(ready.includes('Montar en ALO') && ready.includes('Montar en STR') && catalog && blocked && open && wired && highlight,
      'PW8.2: lista, «Montar en» cada piloto; el catálogo con efecto, plazo, coste, «Empezar» bloqueado cuando toca y «Ver en el coche», que resalta su pieza',
      JSON.stringify({ ready: ready.includes('Montar en ALO'), catalog, blocked, open, wired, highlight, focused: parts(focused), first: parts(first) }));
  });

  await test('PW8.3: piezas de cada coche y la unidad de potencia en tarjetas', async () => {
    let program = dev.startProject(dev.emptyProgram(), PLAYER, 'alerones', 0, 7).program;
    const a = program.teams[PLAYER].projects[0];
    program = dev.installFirst(program, a.id, 'alonso', a.readyRace).program;
    program = { ...program, legacy: { [PLAYER]: [{ key: 'suelo', share: 0.5 }] } };
    const raceIndex = a.readyRace;
    const html = await render('/src/components/CarPartsPanel.tsx', 'CarPartsPanel', { program, teamId: PLAYER, drivers: codes, raceIndex, onShow: noop });
    const bad = [];
    for (const d of codes) {
      const car = block(html, 'data-car', d.id), levels = up.upgradeLevels(program, PLAYER, d.id, raceIndex);
      for (const key of up.UPGRADE_PROJECTS) if (!new RegExp(`data-piece="${key}"[^>]*data-level="${levels[key]}"`).test(car)) bad.push(`${d.code} ${key}: nivel ${levels[key]}`);
    }
    const mounted = /data-mounted/.test(html) && html.includes(dev.PROJECTS.alerones.label) && html.includes(`carrera ${raceIndex % 24 + 1}`);
    const legacy = /data-legacy/.test(html) && html.includes(dev.PROJECTS.suelo.label) && /50 %/.test(html);
    assert(bad.length === 0 && up.upgradeLevels(program, PLAYER, 'alonso', raceIndex).alerones === 1 && mounted && legacy,
      'PW8.3: Piezas enseña el nivel de cada pieza en cada coche, lo montado (desde qué carrera) y lo heredado', bad.join(' | ') || JSON.stringify({ mounted, legacy }));

    let state = c.ensureDriver(c.emptyComponents(), 'alonso');
    for (let n = 0; n < 3; n++) state = c.fitNew(state, 'alonso', 'ICE');
    state = { ...state, units: state.units.map(u => (u.type === 'ICE' ? { ...u, firstUsedRace: 0 } : u.type === 'TC' ? { ...u, races: 9, firstUsedRace: 0 } : u.type === 'EX' ? { ...u, races: 2, firstUsedRace: 0 } : u)) };
    const pu = await render('/src/components/ComponentsPanel.tsx', 'ComponentsPanel', { state, drivers: [DRIVERS.alonso], onFitNew: noop, onUndo: noop, costOf: () => 900 });
    const wrong = [];
    for (const type of c.COMPONENT_TYPES) {
      const card = block(pu, 'data-component', type), unit = c.fittedUnit(state, 'alonso', type);
      const wear = Math.round(unit.races / c.NOMINAL_RACES[type] * 100);
      if (!card.includes(`data-wear="${wear}"`)) wrong.push(`${type}: desgaste`);
      if (count(card, /data-slot/g) !== c.ALLOCATION[type] || count(card, /data-used/g) !== c.unitsUsed(state, 'alonso', type)) wrong.push(`${type}: cupo ${count(card, /data-slot/g)}/${count(card, /data-used/g)}`);
      const penalty = c.penaltyForNext(state, 'alonso', type);
      if (penalty > 0 ? !card.includes(`+${penalty} puestos`) : !/sin sanción/.test(card)) wrong.push(`${type}: sanción`);
      if (!/Montar nuevo/.test(card)) wrong.push(`${type}: sin «Montar nuevo»`);
      if (/data-risk/.test(card) !== (c.wearFactor(unit) > 1)) wrong.push(`${type}: aviso de avería`);
    }
    assert(count(pu, /data-component="/g) === 7 && wrong.length === 0 && /data-risk/.test(block(pu, 'data-component', 'TC')),
      'PW8.3: los 7 componentes con su desgaste (carreras frente a su vida), el cupo usado, la sanción si se monta uno nuevo y «Montar nuevo»; el que pasa de su vida, marcado', wrong.slice(0, 6).join(' | ') || 'ok');
  });

  await test('PW8.4: Coche con 4 pestañas y el coche 3D solo en la abierta, cargado aparte', async () => {
    const program = dev.emptyProgram();
    const state = c.ensureDriver(c.ensureDriver(c.emptyComponents(), 'alonso'), 'stroll');
    const base = { teamId: PLAYER, drivers, accent: '#00bfa0',
      setup: { setups: {}, onChange: noop },
      development: { program, raceIndex: 0, constructorsPosition: 7, onStart: noop, onInstall: noop },
      components: { state, onFitNew: noop, onUndo: noop } };
    const tabs = { reglaje: 'Reglaje', desarrollo: 'Desarrollo', piezas: 'Piezas', potencia: 'Unidad de potencia' };
    const html = await render('/src/components/CarWorkshop.tsx', 'CarWorkshop', base);
    const four = Object.entries(tabs).every(([id, label]) => new RegExp(`role="tab"[^>]*data-tab="${id}"[^>]*>[^<]*${label}|data-tab="${id}"[^>]*role="tab"[^>]*>[^<]*${label}`).test(html))
      && count(html, /role="tab"/g) === 4 && /aria-selected="true"[^>]*data-tab="reglaje"|data-tab="reglaje"[^>]*aria-selected="true"/.test(html);
    const shown = {};
    for (const id of Object.keys(tabs)) shown[id] = count(await render('/src/components/CarWorkshop.tsx', 'CarWorkshop', { ...base, initialTab: id }), /data-viewer/g);
    const power = await render('/src/components/CarWorkshop.tsx', 'CarWorkshop', { ...base, initialTab: 'potencia' });
    const onlyOpen = shown.reglaje === 0 && shown.desarrollo === 1 && shown.piezas === 1 && shown.potencia === 1 && /data-parts="tapa_motor"/.test(power);
    const ws = src('src/components/CarWorkshop.tsx'), home = src('src/components/HomeScreen.tsx');
    const lazyParts = /lazy\(\(\) => import\('\.\/PartViewer'\)\)/.test(ws) && /lazy\(\(\) => import\('\.\/CarWorkshop'\)\)/.test(home)
      && !/from '\.\/(SetupPanel|DevelopmentPanel|ComponentsPanel|CarPartsPanel|CarWorkshop)'/.test(home);
    assert(four && onlyOpen && lazyParts, 'PW8.4: las 4 pestañas; el coche 3D con la pieza elegida solo en la pestaña abierta; Coche y su visor se cargan aparte',
      JSON.stringify({ four, shown, lazyParts }));
  });
}
