// GP4 — Plan de carrera rediseñado (Sprint 20). Contrato aprobado por el usuario el 12/12/2026 («Empieza»), con la maqueta
// docs/design/gp-maquetas/gp4-plan.html aprobada el 11/12/2026. Decisiones aprobadas: el garaje y tu coche siguen detrás,
// con una pantalla de carga hasta que tu livery está lista; «Ver el plan de carrera» desde el debrief de los libres, con
// «Guardar el plan»; de 4 a 5 paradas, el optimizador busca para el plan la mejor con exactamente ese número (por defecto,
// de 1 a 3: los rivales no cambian) y el validador de órdenes admite hasta 5; el efecto de cada ritmo, medido en el motor
// en todos los circuitos; el puesto al salir de la 1.ª parada, estimado con el ritmo de cada coche (MD24) y la mejor
// estrategia de cada rival desde su puesto.
//  1. Paradas: deslizador de 0 a 5 sin botones; con N paradas, la mejor del optimizador con N y tus juegos; sin juegos,
//     reparto con lo que queda y aviso; EngineHost admite 5 y rechaza 6; un plan de 5 llega al motor.
//  2. Gráfico: un tramo por tanda con su compuesto, sus vueltas y su ancho; la ventana buena de cada parada (las vueltas a
//     menos de 1 s de su mejor vuelta); la línea, un punto por vuelta, sube con el desgaste y baja en cada parada; las
//     marcas son deslizadores (valores, 44 px o más), las flechas mueven una vuelta sin cruzar la otra parada; fuera de la
//     ventana, amarilla y con el coste real (el de evaluatePlan); dentro, sin aviso.
//  3. Compuesto en el tramo: los 5 compuestos con sus juegos, los agotados desactivados y «el que lleva»; lo que cambia, de
//     evaluatePlan y de la ventana; Escape cierra.
//  4. Ritmo: tres opciones con su color, icono y texto; la tabla medida cubre todos los circuitos (atacar, más rápido y
//     dura menos; cuidar, más lento y dura más); medida otra vez, coincide; el texto sale de la tabla.
//  5. Resumen y lateral: tiempo y «frente a la mejor» del optimizador; el puesto al salir de la 1.ª parada; estrategias con
//     la del plan destacada; pestañas Estrategias, Reserva y Rival; juegos; pestañas de piloto; estratega; cabecera del
//     Gran Premio; «Ir a la parrilla», «Enviar plan» y «Guardar el plan»; «Ver el plan de carrera»; de dónde salen las
//     curvas.
//  6. Peso y regresiones: el plan se carga aparte; pantalla de carga hasta que la livery está lista; el motor no cambia;
//     MJ11, ES3, ES4, ES5, ES6, ES7, ES9, ES10, MD24, MD29, GP1 y GP3 siguen en la batería.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const text = html => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ');
const count = (html, re) => (html.match(re) ?? []).length;
const noop = () => {};
const fmt = v => v.toFixed(1).replace('.', ',');
const COMPOUNDS = ['soft', 'medium', 'hard', 'intermediate', 'wet'];
/** Inventario de prueba: por compuesto, [nuevos, usados]. */
const inv = counts => ({
  sets: Object.entries(counts).flatMap(([compound, [fresh, used]]) => [
    ...Array.from({ length: fresh }, (_, i) => ({ id: `${compound}n${i}`, compound, state: 'nuevo', laps: 0, tires: null })),
    ...Array.from({ length: used }, (_, i) => ({ id: `${compound}u${i}`, compound, state: 'usado', laps: 3, tires: null })),
  ]),
});

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const P = await load('/src/utils/racePlan.ts');
  const C = await load('/src/simulation/PlanChart.ts');
  const X = await load('/src/simulation/PitExitEstimate.ts');
  const F = await load('/src/simulation/PaceEffects.ts');
  const O = await load('/src/simulation/StrategyOptimizer.ts');
  const B = await load('/src/simulation/BackupPlans.ts');
  const { TYRE_CURVES } = await load('/src/data/tyreCurves.ts');
  const Screen = await load('/src/components/RacePlanScreen.tsx');
  const practice = await load('/src/simulation/Practice.ts');
  const { EngineHost } = await load('/src/engine/EngineHost.ts');
  const { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts');
  const render = (component, props) => renderToStaticMarkup(createElement(component, props));
  let seq = 0;
  const order = (host, o) => host.handle({ type: 'order', seq: ++seq, order: o }).find(m => m.type === 'ack');
  const circuitId = 'barcelona', totalLaps = 66;
  const full = inv({ soft: [4, 2], medium: [3, 0], hard: [2, 0], intermediate: [5, 0], wet: [2, 0] });

  await test('GP4.1: paradas de 0 a 5 que reparten solas los juegos', () => {
    const base = P.defaultPlan('medium', totalLaps);
    const input = { circuitId, totalLaps, inventory: full, gridPosition: 6 };
    const plans = [0, 1, 2, 3, 4, 5].map(n => C.planWithStops(base, n, input));
    const shape = plans.every((p, n) => p.stops.length === n && p.stops.every((st, i) => st.lap >= 1 && st.lap < totalLaps && (i === 0 || st.lap > p.stops[i - 1].lap)));
    const bests = [1, 2, 3, 4, 5].map(n => O.optimizeStrategy({ ...input, minStops: n, maxStops: n }).best);
    const best = bests.every((b, k) => {
      const p = plans[k + 1];
      return !b || (b.stops === k + 1 && p.compound === b.stints[0].compound && p.stops.every((st, i) => st.lap === b.stopLaps[i] && st.compound === b.stints[i + 1].compound));
    });
    const deep = Boolean(bests[3] && bests[4]);
    const few = inv({ medium: [1, 0], hard: [1, 0] });
    const short = C.planWithStops(base, 3, { circuitId, totalLaps, inventory: few });
    const warn = short.stops.length === 3 && O.evaluatePlan({ circuitId, totalLaps, inventory: few, compound: short.compound, stops: short.stops })?.missingSets === true;
    const defaults = O.MAX_STOPS === 3 && P.MAX_PLAN_STOPS === 5;
    assert(shape && best && deep && warn && defaults, 'GP4: con N paradas (0 a 5) el plan es la mejor del optimizador con exactamente N y tus juegos; sin juegos, reparte lo que queda y avisa; el optimizador sigue buscando de 1 a 3 por defecto',
      JSON.stringify({ shape, best, deep, warn, defaults, short: short.stops }));

    const html = render(Screen.RacePlanScreen, { cars: [{ id: 1, code: 'ARR', number: 6, color: '#e10600', compound: 'medium', grid: 6, inventory: full }], totalLaps, role: 'solo', onConfirm: noop, circuitId });
    const input5 = html.match(/<input[^>]*data-plan-stops[^>]*>/)?.[0] ?? '';
    // [Móvil P0, autorizado por el usuario el 26/12/2026 («Si»)] Se abre con 2 paradas (antes, 1): en Barcelona ningún plan de una parada llega a la meta.
    const slider = /type="range"/.test(input5) && /min="0"/.test(input5) && /max="5"/.test(input5) && /value="2"/.test(input5) && count(html, /data-stop-mark=/g) === 6;
    const noButtons = !/Ninguna/.test(html) && !/>Tres</.test(html) && !/name="paradas-/.test(html);
    assert(slider && noButtons, 'GP4: el número de paradas se elige con un deslizador de 0 a 5 con sus marcas, sin botones', JSON.stringify({ input5, slider, noButtons }));

    const sim = new RaceSimulation(circuitId);
    sim.setSeed(11);
    sim.setFixedStep(0.02);
    const host = new EngineHost(sim);
    const car = sim.cars[0];
    const five = [10, 20, 30, 40, 50].map((lap, i) => ({ lap, compound: i % 2 ? 'medium' : 'soft' }));
    const orders = P.planOrders(car.id, { compound: 'soft', stops: five, pace: 'balanced', delegated: false });
    const sent = orders.map(o => order(host, o)?.ok);
    const ok5 = sent.every(Boolean) && car.pitStop.plannedStops?.length === 5;
    const no6 = order(host, { kind: 'planStops', carId: car.id, stops: [...five, { lap: 60, compound: 'soft' }] })?.ok === false;
    assert(ok5 && no6, 'GP4: un plan de cinco paradas llega al motor y el motor lo admite; con seis, se rechaza', JSON.stringify({ sent, ok5, no6 }));
  });

  await test('GP4.2: el gráfico de la carrera vuelta a vuelta', () => {
    const plan = { compound: 'medium', stops: [{ lap: 20, compound: 'hard' }, { lap: 44, compound: 'medium' }], pace: 'balanced', delegated: false };
    const input = { circuitId, totalLaps, compound: plan.compound, stops: plan.stops };
    const windows = C.goodWindows(input);
    const curves = TYRE_CURVES[circuitId].compounds;
    // Ventana buena: las vueltas de la parada a menos de 1 s (en neumáticos) de su mejor vuelta, sin mover las demás.
    const cost = (i, lap) => O.evaluatePlan({ ...input, stops: plan.stops.map((st, k) => (k === i ? { ...st, lap } : st)) }).totalSec;
    const windowsOk = windows.length === 2 && windows.every((w, i) => {
      const prev = i ? plan.stops[i - 1].lap : 0, next = plan.stops[i + 1]?.lap ?? totalLaps;
      const laps = Array.from({ length: next - prev - 1 }, (_, k) => prev + 1 + k);
      const best = laps.reduce((a, lap) => (cost(i, lap) < cost(i, a) - 1e-9 ? lap : a), laps[0]);
      const inside = laps.filter(lap => cost(i, lap) - cost(i, best) < O.TIE_SEC);
      return w.best === best && w.from === Math.min(...inside) && w.to === Math.max(...inside);
    });
    const line = C.lapTimeLine(input);
    const tyresOnly = C.lapTimeLine({ ...input, fuelSecPerKg: 0 });
    const stints = [[1, 20], [21, 44], [45, 66]];
    const lineOk = line.length === totalLaps && line.every(Number.isFinite) && plan.stops.every(st => line[st.lap] < line[st.lap - 1])
      && stints.every(([a, b]) => tyresOnly[b - 1] > tyresOnly[a - 1]) && Math.abs(tyresOnly[0] - O.tyreLapSec(curves.medium, 1)) < 1e-9;

    const out = { ...plan, stops: [{ lap: 12, compound: 'hard' }, { lap: 44, compound: 'medium' }] };
    const outInput = { ...input, stops: out.stops };
    const outWindows = C.goodWindows(outInput);
    const outCost = C.stopWindowCost(outInput, 0);
    const realCost = O.evaluatePlan(outInput).totalSec - O.evaluatePlan({ ...outInput, stops: out.stops.map((st, k) => (k === 0 ? { ...st, lap: outWindows[0].best } : st)) }).totalSec;
    const costOk = (12 < outWindows[0].from || 12 > outWindows[0].to) && outCost > 0 && Math.abs(outCost - Math.round(realCost * 10) / 10) < 1e-9 && C.stopWindowCost(input, 0) === 0;

    const html = render(Screen.LapChart, { plan, totalLaps, windows, line, costs: plan.stops.map((_, i) => C.stopWindowCost(input, i)), code: 'ARR', open: null, onPick: noop, onMove: noop });
    const txt = text(html);
    const stintsOk = count(html, /data-stint="/g) === 3 && ['Medio · 1–20', 'Duro · 21–44', 'Medio · 45–66'].every(t => txt.includes(t));
    const zones = count(html, /data-window-zone=/g) === 2 && windows.every(w => txt.includes(`ventana ${w.from}–${w.to}`));
    const points = (html.match(/data-plan-line[^>]*points="([^"]+)"/)?.[1] ?? html.match(/points="([^"]+)"[^>]*data-plan-line/)?.[1] ?? '').trim().split(/\s+/).length === totalLaps;
    const knobs = [...html.matchAll(/<button[^>]*role="slider"[^>]*>/g)].map(m => m[0]);
    const sliders = knobs.length === 2 && plan.stops.every((st, i) => {
      const b = P.stopBounds(plan, i, totalLaps);
      return knobs[i].includes(`aria-valuenow="${st.lap}"`) && knobs[i].includes(`aria-valuemin="${b.min}"`) && knobs[i].includes(`aria-valuemax="${b.max}"`);
    }) && !/data-out/.test(html);
    const css = src('src/components/RacePlanScreen.module.css');
    const size = Number(css.match(/\.knob \{[^}]*width: (\d+)px/)?.[1] ?? 0) >= 44 && Number(css.match(/\.knob \{[^}]*height: (\d+)px/)?.[1] ?? 0) >= 44;
    const keys = P.stopKey(plan, 0, 'ArrowRight', totalLaps).stops[0].lap === 21 && P.stopKey(plan, 0, 'ArrowLeft', totalLaps).stops[0].lap === 19
      && P.stopKey({ ...plan, stops: [{ lap: 24, compound: 'hard' }, { lap: 25, compound: 'medium' }] }, 0, 'ArrowRight', totalLaps).stops[0].lap === 24
      && P.stopKey(plan, 1, 'End', totalLaps).stops[1].lap === totalLaps - 1 && P.stopKey(plan, 1, 'Home', totalLaps).stops[1].lap === 21 && P.stopKey(plan, 0, 'a', totalLaps) === null;
    const outHtml = render(Screen.LapChart, { plan: out, totalLaps, windows: outWindows, line: C.lapTimeLine(outInput), costs: [outCost, 0], code: 'ARR', open: null, onPick: noop, onMove: noop });
    const outShown = count(outHtml, /data-out=/g) === 1 && text(outHtml).includes(`Fuera de la ventana · +${fmt(outCost)} s`);
    const drag = /onPointerDown/.test(src('src/components/RacePlanScreen.tsx')) && /P\.?lapAtFraction|lapAtFraction\(/.test(src('src/components/RacePlanScreen.tsx')) && P.lapAtFraction(24 / 66, 66) === 24;
    assert(windowsOk && lineOk && costOk && stintsOk && zones && points && sliders && size && keys && outShown && drag,
      'GP4: tramos con compuesto y vueltas, ventana buena de cada parada, línea de tiempos por vuelta que sube con el desgaste y baja al parar, paradas que se arrastran o se mueven con las flechas sin cruzarse, y fuera de la ventana el coste real',
      JSON.stringify({ windowsOk, windows, lineOk, costOk, outCost, realCost, outWindows, stintsOk, zones, points, sliders, size, keys, outShown, drag }));
  });

  await test('GP4.3: el compuesto se cambia en el tramo', () => {
    const plan = { compound: 'medium', stops: [{ lap: 20, compound: 'hard' }, { lap: 44, compound: 'medium' }], pace: 'balanced', delegated: false };
    const inventory = inv({ soft: [0, 2], medium: [2, 0], hard: [2, 0], intermediate: [4, 0], wet: [3, 0] });
    const options = C.compoundOptions(inventory, 'medium');
    const byC = Object.fromEntries(options.map(o => [o.compound, o]));
    const optionsOk = options.map(o => o.compound).join() === COMPOUNDS.join() && byC.soft.available === false && byC.soft.fresh === 0 && byC.soft.used === 2
      && byC.medium.fresh === 2 && byC.medium.current === true && byC.hard.current === false && byC.intermediate.fresh === 4;
    const input = { circuitId, totalLaps, inventory, compound: plan.compound, stops: plan.stops };
    const effect = C.compoundEffect(input, 2, 'hard');
    const swapped = { ...input, stops: plan.stops.map((st, k) => (k === 1 ? { ...st, compound: 'hard' } : st)) };
    const delta = O.evaluatePlan(swapped).totalSec - O.evaluatePlan(input).totalSec;
    const effectOk = Math.abs(effect.deltaSec - delta) < 1e-9 && effect.text.startsWith(`Con duro aquí: ${delta >= 0 ? '+' : '−'}${fmt(Math.abs(delta))} s`) && C.compoundEffect(input, 1, 'wet') === null
      // El blando que queda es usado (3 vueltas): le quedan las de su vida menos esas.
      && C.compoundEffect(input, 1, 'soft')?.text === `Con blando aquí no llega: dura unas ${TYRE_CURVES[circuitId].compounds.soft.cliffLap - 3} vueltas.`;
    const effects = Object.fromEntries(['soft', 'medium', 'hard'].map(c => [c, C.compoundEffect(input, 2, c)?.text ?? null]));
    const html = render(Screen.CompoundPop, { stint: 2, from: 45, to: 66, options, effects, onPick: noop, onClose: noop });
    const buttons = [...html.matchAll(/<button[^>]*data-compound-option="([a-z]+)"[^>]*>/g)];
    const popOk = buttons.length === 5 && /disabled/.test(buttons.find(b => b[1] === 'soft')?.[0] ?? '') && !/disabled/.test(buttons.find(b => b[1] === 'hard')?.[0] ?? 'disabled')
      && text(html).includes('el que lleva') && text(html).includes('2 nuevos') && text(html).includes('0 nuevos · 2 usados') && text(html).includes(effect.text) && text(html).includes('Tramo 3 · vueltas 45 a 66');
    const screen = src('src/components/RacePlanScreen.tsx');
    const closes = /e\.key === 'Escape'/.test(screen) && /onClose\(\)/.test(screen);
    assert(optionsOk && effectOk && popOk && closes, 'GP4: al tocar un tramo salen los cinco compuestos con sus juegos (el agotado, desactivado; el que lleva, marcado) y lo que cambia con cada uno; Escape la cierra',
      JSON.stringify({ optionsOk, effectOk, effect, delta, popOk, closes }));
  });

  await test('GP4.4: el ritmo de salida con su efecto medido', () => {
    const html = render(Screen.PaceSelector, { value: 'balanced', circuitId, code: 'ARR', onChange: noop });
    const radios = [...html.matchAll(/<button[^>]*role="radio"[^>]*>[\s\S]*?<\/button>/g)].map(m => m[0]);
    const radiosOk = /role="radiogroup"/.test(html) && radios.length === 3 && ['save', 'balanced', 'push'].every((v, i) => radios[i].includes(`data-pace-option="${v}"`) && /<svg/.test(radios[i]))
      && ['Cuidar', 'Normal', 'Atacar'].every((label, i) => text(radios[i]).includes(label)) && radios[1].includes('aria-checked="true"') && text(html).includes(F.paceEffectText(circuitId, 'balanced'));
    const css = src('src/components/RacePlanScreen.module.css');
    const colours = ['save', 'balanced', 'push'].map(v => css.match(new RegExp(`\\[data-pace-option="${v}"\\] \\{[^}]*--c: ([^;]+);`))?.[1]);
    const coloursOk = colours.every(Boolean) && new Set(colours).size === 3;
    const ids = Object.keys(TYRE_CURVES);
    const table = F.PACE_EFFECTS;
    // [GP4, autorizado por el usuario el 17/12/2026 («Acepta el motor»)] Atacar es más rápido en todos los circuitos salvo
    // donde el neumático se pasa de temperatura (por encima de su ventana, F.PACE_HOT_C): ahí puede ir más lento, como
    // mide el motor en Hungaroring, y el texto lo dice. Antes: atacar más rápido en todos.
    const pushOk = id => table[id].push.secPerLap < 0 || (table[id].push.tyreC > F.PACE_HOT_C && F.pushOverheats(table[id].push)
      && F.paceEffectText(id, 'push').includes('más lento por vuelta: aquí el neumático se pasa de temperatura'));
    const tableOk = ids.every(id => table[id] && pushOk(id) && table[id].push.lifeLaps < 0 && table[id].save.secPerLap > 0 && table[id].save.lifeLaps > 0);
    const slower = ids.filter(id => table[id] && table[id].push.secPerLap >= 0);
    const again = F.measurePaceEffects('monza');
    const sameOk = ['push', 'save'].every(k => Math.abs(again[k].secPerLap - table.monza[k].secPerLap) <= 0.05 && Math.abs(again[k].lifeLaps - table.monza[k].lifeLaps) <= 1 && Math.abs(again[k].tyreC - table.monza[k].tyreC) <= 1);
    const e = table[circuitId].push;
    const textOk = F.paceEffectText(circuitId, 'push') === `${fmt(Math.abs(e.secPerLap))} s más rápido por vuelta; el neumático dura unas ${Math.round(Math.abs(e.lifeLaps))} vueltas menos.`
      && F.paceEffectText(circuitId, 'balanced') === 'El ritmo de referencia del plan.';
    assert(radiosOk && coloursOk && tableOk && sameOk && textOk, 'GP4: el ritmo de salida tiene tres opciones con su color, icono y texto; lo que gana o pierde cada una está medido en el motor en todos los circuitos y vuelve a salir igual',
      JSON.stringify({ radiosOk, colours, tableOk, slower, sameOk, again, monza: table.monza, textOk }));
  });

  await test('GP4.5: resumen, lateral y pie del plan', () => {
    // Puesto al salir de la 1.ª parada: los rivales con el mismo neumático y sin parar antes; sales tras perder 22 s.
    const own = { code: 'ARR', grid: 6, paceOffsetSec: 0, startLossSec: 0, compound: 'medium', stops: [{ lap: 24, compound: 'hard' }] };
    const rival = (code, pace) => ({ code, grid: 1, paceOffsetSec: pace, startLossSec: 0, compound: 'medium', stops: [{ lap: 40, compound: 'hard' }] });
    const est = X.pitExitEstimate({ circuitId, totalLaps, pitLossSec: 22, own, rivals: [rival('AAA', 0.5), rival('BBB', 0.8), rival('CCC', 1.0), rival('DDD', -0.2)] });
    const near = X.pitExitEstimate({ circuitId, totalLaps, pitLossSec: 22, own, rivals: [rival('AAA', 0.5), rival('BBB', 0.8), rival('CCC', 1.0), rival('DDD', -0.2), rival('EEE', 0.95)] });
    const exitOk = est.position === 4 && est.traffic === false && near.position === 4 && near.traffic === true && X.pitExitText(near) === 'P4 · con tráfico' && X.pitExitText(est) === 'P4 · aire limpio'
      && X.pitExitEstimate({ circuitId, totalLaps, pitLossSec: 22, own: { ...own, stops: [] }, rivals: [] }) === null;
    const rb = O.optimizeStrategy({ circuitId, totalLaps, gridPosition: 3 }).best;
    const rp = X.rivalPlanOf(circuitId, totalLaps, 3);
    const rivalOk = rp.compound === rb.stints[0].compound && rp.stops.length === rb.stopLaps.length && rp.stops.every((st, i) => st.lap === rb.stopLaps[i] && st.compound === rb.stints[i + 1].compound);

    const field = Array.from({ length: 20 }, (_, i) => ({ code: i === 5 ? 'ARR' : i === 10 ? 'MOR' : `R${String(i + 1).padStart(2, '0')}`, grid: i + 1, paceOffsetSec: (i - 5) * 0.08, startLossSec: 1 + i * 0.1 }));
    const cars = [
      { id: 1, code: 'ARR', name: 'Valeria Arranz', number: 6, color: '#e10600', compound: 'medium', grid: 6, inventory: full, measured: ['medium', 'hard'], suggested: { compound: 'medium', stops: [{ lap: 20, compound: 'hard' }, { lap: 44, compound: 'medium' }] } },
      { id: 2, code: 'MOR', name: 'Iker Mora', number: 11, color: '#e10600', compound: 'medium', grid: 11, inventory: full },
    ];
    const sessions = ['FP1', 'FP2', 'FP3', 'Clasificación', 'Carrera'].map((name, i) => ({ name, day: ['vie', 'vie', 'sáb', 'sáb', 'dom'][i], done: i < 4, current: i === 4 }));
    const weekend = { kicker: 'Ronda 9 de 24 · Con clasificación', title: 'Gran Premio de España', sessions };
    const html = render(Screen.RacePlanScreen, { cars, totalLaps, role: 'solo', onConfirm: noop, circuitId, field, weekend });
    const txt = text(html);
    const plan = P.planFromSuggestion(cars[0].suggested, totalLaps, P.availableCompounds(full));
    const mate = P.defaultPlan('medium', totalLaps);
    const ev = O.evaluatePlan({ circuitId, totalLaps, inventory: full, gridPosition: 6, compound: plan.compound, stops: plan.stops });
    const opt = O.optimizeStrategy({ circuitId, totalLaps, inventory: full, gridPosition: 6 });
    const top = opt.strategies.slice(0, Screen.PLAN_STRATEGIES);
    const list = opt.expectedBest && !top.includes(opt.expectedBest) ? [...top, opt.expectedBest] : top;
    const rank = Screen.planRank(ev.totalSec, list);
    const rankOk = rank.of === list.length + (list.some(st => Math.abs(st.totalSec - ev.totalSec) < 1e-6) ? 0 : 1) && rank.rank === 1 + list.filter(st => st.totalSec < ev.totalSec - 1e-6).length;
    const exit = X.pitExitEstimate({ circuitId, totalLaps, own: { ...field[5], compound: plan.compound, stops: plan.stops },
      rivals: field.filter(f => f.code !== 'ARR' && f.code !== 'MOR').map(f => ({ ...f, ...X.rivalPlanOf(circuitId, totalLaps, f.grid) })).concat([{ ...field[10], compound: mate.compound, stops: mate.stops }]) });
    const summary = txt.includes('Tiempo estimado') && txt.includes(Screen.raceClock(ev.totalSec)) && Screen.raceClock(5512.4) === '1:31:52' && txt.includes('Frente a la mejor') && txt.includes(`+${fmt(ev.deltaSec)} s · ${rank.rank}.ª de ${rank.of}`)
      && txt.includes('Al salir de la 1.ª parada') && txt.includes(X.pitExitText(exit));
    const side = ['estrategias', 'reserva', 'rival'].every(t => html.includes(`data-plan-tab="${t}"`)) && !html.includes('data-plan-tab="plan"') && count(html, /data-plan-strategy=/g) === list.length
      && /aria-label="Juegos de neumáticos"/.test(html);
    const drivers = count(html, /data-plan-driver=/g) === 2 && txt.includes('ARR · P6') && txt.includes('MOR · P11') && txt.includes('Plan de Valeria Arranz') && txt.includes('sale 6.ª');
    const delegate = /role="switch"[^>]*aria-checked="false"|aria-checked="false"[^>]*role="switch"/.test(html) && txt.includes('Lo decide el estratega');
    const head = txt.includes('Gran Premio de España') && /<li[^>]*aria-current="step"[^>]*>[\s\S]*?Carrera/.test(html);
    const source = txt.includes('El plan usa la degradación medida en la tanda larga de los libres (medio y duro).');
    const go = /data-plan-go/.test(html) && txt.includes('Ir a la parrilla');
    const guest = text(render(Screen.RacePlanScreen, { cars: [cars[1]], totalLaps, role: 'invitado', onConfirm: noop, circuitId })).includes('Enviar plan');
    let saved = null;
    const preview = render(Screen.RacePlanScreen, { cars, totalLaps, role: 'solo', onConfirm: noop, circuitId, preview: { onSave: p => { saved = p; }, onClose: noop } });
    const previewOk = /data-plan-save/.test(preview) && text(preview).includes('Guardar el plan') && !/data-plan-go/.test(preview) && saved === null;
    const plainSource = text(render(Screen.RacePlanScreen, { cars: [cars[1]], totalLaps, role: 'solo', onConfirm: noop, circuitId })).includes('El plan usa las curvas de degradación de este circuito.');
    assert(exitOk && rivalOk && rankOk && summary && side && drivers && delegate && head && source && go && guest && previewOk && plainSource,
      'GP4: tiempo estimado, frente a la mejor y puesto al salir de la 1.ª parada; estrategias, Reserva, Rival y juegos al lado; pestañas de piloto, estratega y cabecera del Gran Premio; «Ir a la parrilla», «Enviar plan» y «Guardar el plan»; de dónde salen las curvas',
      JSON.stringify({ exitOk, est, near, rivalOk, rankOk, rank, summary, side, drivers, delegate, head, source, go, guest, previewOk, plainSource }));

    // «Ver el plan de carrera» desde el debrief: guarda el plan de cada piloto y la carrera arranca con él.
    const debrief = src('src/components/PracticeDebrief.tsx'), app = src('src/App.tsx');
    const opens = /data-open-plan/.test(debrief) && debrief.includes('Ver el plan de carrera') && app.includes('racePractice.practice?.plans?.[c.driver.id] ?? racePractice.practice?.plan ?? null');
    const saved1 = { round: 9, sessions: 3, done: 3, seed: 5, learning: {}, rivalSetups: {}, tyreUse: {}, km: {} };
    const stored = practice.readPractice({ ...saved1, plans: { d1: { compound: 'medium', stops: [{ lap: 24, compound: 'hard' }] }, d2: { compound: 'medium', stops: 'mal' } } });
    const keeps = stored?.plans?.d1?.stops?.[0]?.lap === 24 && !stored.plans.d2 && P.planFromSuggestion(stored.plans.d1, totalLaps, ['medium', 'hard'])?.stops[0].lap === 24
      && practice.readPractice(saved1)?.plans === undefined;
    assert(opens && keeps, 'GP4: «Ver el plan de carrera» abre el plan desde el debrief; «Guardar el plan» lo guarda por piloto y la carrera arranca con él', JSON.stringify({ opens, keeps }));
  });

  await test('GP4.6: peso, pantalla de carga y regresiones', () => {
    const app = src('src/App.tsx');
    const lazy = /lazy\(\(\) => import\('\.\/components\/RacePlanScreen'\)\)/.test(app) && !/^import \{[^}]*\bRacePlanScreen\b[^}]*\} from '\.\/components\/RacePlanScreen'/m.test(app)
      && /export default RacePlanScreen;/.test(src('src/components/RacePlanScreen.tsx'));
    assert(lazy, 'GP4: el plan de carrera se carga aparte');
    const look = { team: { id: 'ferrari', color: '#e10600' }, number: 6, compound: 'medium' };
    const waiting = render(Screen.RacePlanScreen, { cars: [{ id: 1, code: 'ARR', number: 6, color: '#e10600', compound: 'medium' }], totalLaps, role: 'solo', onConfirm: noop, circuitId, look });
    const none = render(Screen.RacePlanScreen, { cars: [{ id: 1, code: 'ARR', number: 6, color: '#e10600', compound: 'medium' }], totalLaps, role: 'solo', onConfirm: noop, circuitId });
    const screen = src('src/components/RacePlanScreen.tsx');
    const loading = /data-plan-loading/.test(waiting) && text(waiting).includes('Preparando tu coche') && !/data-plan-loading/.test(none)
      && /setTimeout\(/.test(screen) && /PLAN_CAR_WAIT_MS/.test(screen) && /prefers-reduced-motion/.test(src('src/components/RacePlanScreen.module.css'));
    assert(loading, 'GP4: mientras tu coche carga con su livery, una pantalla de carga (con tope de espera); sin coche, nada', JSON.stringify({ loading }));
    // Huella del motor de carrera (la misma que en GP3): GP4 no lo toca.
    // [GP6, autorizado por el usuario el 18/12/2026 («Sí, empieza»)] La salida, la vuelta de formación y el rival vigilado cambian el motor: huella nueva (antes 2c4ebd63…).
    const files = ['src/simulation/RaceSimulation.ts', 'src/simulation/RejoinModel.ts', 'src/simulation/TireModel.ts', 'src/simulation/Setup.ts', ...readdirSync('src/simulation/race').filter(f => f.endsWith('.ts')).sort().map(f => `src/simulation/race/${f}`)];
    const hash = createHash('sha256');
    for (const f of files) hash.update(src(f));
    // [DC1, 01/01/2027] Huella nueva, con el visto bueno del usuario: la grúa retira el coche y el Safety Car se va con ella.
    // [DC5, 01/01/2027] Y otra, con el visto bueno del usuario («Sí, apruébalas»): los errores de pilotaje pasan a las curvas y se puede elegir cuántos hay (antes 3e9c239a…).
    assert(hash.digest('hex') === '9aa44b7aba71c716d1438c79d2526a801807d61cf7574b917e8be979628262bc' && src('src/engine/EngineHost.ts').includes('stops.length > 5'),
      'GP4: el motor de carrera no cambia; solo el validador de órdenes admite hasta cinco paradas', `${files.length} archivos`);
    assert(!/\.(png|jpe?g|mp4|webm|glb)\b/.test(screen), 'GP4: sin imágenes ni vídeos nuevos');
    const catalog = src('tests/catalog.mjs');
    const kept = ['plan-mj11', 'strategy-optimizer-es3', 'sc-risk-es4', 'start-tyre-es5', 'backup-plans-es6', 'rain-plan-es7', 'undercut-es9', 'strategy-screen-es10', 'plan-md24', 'strategy-md29', 'weekend-gp1', 'practice-gp3', 'budget-pf8'];
    assert(kept.every(id => catalog.includes(`"id": "${id}"`)), 'GP4: MJ11, ES3, ES4, ES5, ES6, ES7, ES9, ES10, MD24, MD29, GP1, GP3 y PF8 siguen en la batería');
  });
}
