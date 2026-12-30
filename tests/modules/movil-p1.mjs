// Fallos del móvil, Prioridad 1 (el usuario, 26/12/2026): ninguna pantalla contradice a otra ni a sí misma. Contrato aprobado por el usuario el 27/12/2026 («ok»):
//  1. El total de rondas sale del calendario del año (22 en 2023), también en Desarrollo, en el patrocinio y en las finanzas.
//  2. Sin ninguna carrera corrida no hay puesto en constructores, y se dice igual en la cabecera, en Inicio y en Desarrollo.
//  3. En «Sede y dinero» el saldo sale una sola vez.
//  4. Al guardar a mano, «Guardado ahora mismo».
//  5. Si el navegador no dice cuánto ocupan los datos, no se enseña «0 MB».
//  6. En una partida nueva, el contrato que lleva «El que más paga» paga más que los otros; si empatan, nadie lleva el rótulo.
//  7. En los libres cada piloto tiene su tiempo, y no todos los rivales dan las mismas vueltas (los tuyos, las de siempre).
//  8. En la clasificación, quien no marca tiempo lleva el motivo.
//  9. En «Tiempos» el hueco es al líder, lo dice, y nunca baja de un puesto al siguiente.
// 10. El texto de la propuesta de ritmo dice la batería del indicador; a tu compañero no se le ataca ni se le llama rival.
// 11. «Líder» solo el primero y «último» solo el último: antes de la salida, ni una cosa ni la otra.
// 12. Antes de la salida no se enseña bandera verde y la tira de la vuelta está en la salida, no al 99 %.
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { raceFactory } from '../support/race.mjs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
const text = (component, props) => renderToStaticMarkup(createElement(component, props)).replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const noop = () => {};

export default async function run({ server, assert, test }) {
  const load = path => server.ssrLoadModule(path);
  const F = await load('/src/simulation/Finance.ts'), Sp = await load('/src/simulation/Sponsors.ts'), { TEAMS } = await load('/src/data/teams.ts');

  await test('1 y 2: rondas y puesto', async () => {
    const { DevelopmentPanel } = await load('/src/components/DevelopmentPanel.tsx'), { emptyProgram } = await load('/src/simulation/Development.ts'), { SponsorsPanel } = await load('/src/components/SponsorsPanel.tsx');
    const { standingText } = await load('/src/utils/standing.ts').catch(() => ({}));
    const dev = text(DevelopmentPanel, { program: emptyProgram(), teamId: 'astonmartin', drivers: [{ id: 'alonso', code: 'ALO' }], raceIndex: 0, constructorsPosition: null, totalRounds: 22, onStart: noop, onInstall: noop });
    const deals = Sp.startSponsors(1, 7).teams.williams, fixed = deals.deals.reduce((sum, d) => sum + d.perRound, 0);
    assert(/Carrera 1 de 22/.test(dev) && text(SponsorsPanel, { sponsors: deals, onSign: noop, totalRounds: 22 }).includes(F.formatMoney(fixed * 22)), 'Móvil P1.1: Desarrollo y Patrocinio cuentan las rondas del año', dev.slice(0, 110));
    const app = src('src/App.tsx');
    assert(!/totalRounds: SEASON_RACES/.test(app) && !/de \$\{SEASON_RACES\}/.test(src('src/components/HomeScreen.tsx')), 'Móvil P1.1: finanzas y botón de correr, también');
    assert(standingText?.(null) === 'Sin carreras' && standingText?.(7) === 'P7' && /Sin carreras/i.test(dev) && !/P7|null/.test(dev), 'Móvil P1.2: sin carreras no hay puesto, y Desarrollo lo dice');
    assert((app.match(/standingText\(/g) ?? []).length >= 2, 'Móvil P1.2: la cabecera y el Inicio usan el mismo texto');
  });

  await test('3, 4 y 5: saldo, guardado y datos', async () => {
    const { kpisFor } = await load('/src/components/HubHeader.tsx'), { elapsedText } = await load('/src/components/GameMenu.tsx'), { StorageSettings } = await load('/src/components/StorageSettings.tsx');
    const top = (section, label) => (kpisFor?.(section, [{ label, value: '12,4 M' }, { label: 'junta', value: '50' }]) ?? []).map(k => k.label).join(), home = src('src/components/HomeScreen.tsx');
    assert(top('inicio', 'saldo') === 'saldo,junta' && top('sede', 'saldo') === 'junta' && top('sede', 'deuda') === 'junta' && /kpis=\{kpisFor\(section, hub\.kpis\)\}/.test(home) && /sedeTab !== 'dinero' && \(\s*<span className=\{styles\.sedeBalance\}/.test(home), 'Móvil P1.3: en «Sede y dinero», el saldo una sola vez');
    const save = src('src/App.tsx').match(/const saveGameNow = [\s\S]*?\n  \}, \[/)?.[0] ?? '';
    assert(elapsedText(1000, 1000) === 'ahora mismo' && elapsedText(0, 12000) === 'hace 12 s' && /if \(outcome\.ok\) \{[\s\S]*setSavedAt\(/.test(save), 'Móvil P1.4: guardar a mano pone la hora a cero', elapsedText(1000, 1000));
    const data = usageBytes => text(StorageSettings, { status: { state: 'normal', usageBytes, quotaBytes: 1e10 }, hint: null, onProtect: noop });
    assert(!/\b0 MB/.test(data(0)) && !/\b0 MB/.test(data(3e5)) && /10 MB/.test(data(1e7)), 'Móvil P1.5: nunca «0 MB»', data(0).slice(0, 150));
  });

  await test('6: patrocinio', async () => {
    const { SponsorsPanel } = await load('/src/components/SponsorsPanel.tsx'), start = Sp.startSponsors(1, 7).teams;
    const bad = Object.keys(TEAMS).filter(id => { const { deals: [a, b], offers } = start[id], safe = offers.find(o => !o.goal), money = x => F.formatMoney(x.perRound); return money(a) === money(b) || a.perRound <= b.perRound || a.perRound <= safe.perRound || Math.abs(a.perRound + b.perRound + safe.perRound - 3 * Sp.sponsorValue(id)) > 20; });
    assert(bad.length === 0, 'Móvil P1.6: el primer contrato paga más, a la vista, y entre los tres suman lo de siempre', bad.join(', '));
    const tie = { deals: start.williams.deals.map(d => ({ ...d, perRound: 600 })), offers: [] };
    assert(!/El que más paga/.test(text(SponsorsPanel, { sponsors: tie, onSign: noop })), 'Móvil P1.6: con empate, sin rótulo');
  });

  await test('7 y 8: libres y clasificación', async () => {
    const P = await load('/src/simulation/Practice.ts'), { QualifyingResults } = await load('/src/components/QualifyingResults.tsx'), { allSetups } = P;
    const setups = allSetups(), drivers = Array.from({ length: 22 }, (_, i) => ({ driverId: `d${i}`, code: `D${i}`, teamId: `t${i >> 1}`, simulatorLevel: 1, tyreWear: 1, lapTable: setups.map((setup, k) => ({ setup, lapSec: 90 + i * 0.05 + k * 0.001 })) }));
    const { log: [{ times }] } = P.runPracticeSession({ round: 1, seed: 7, sprintWeekend: false, lapLengthMeters: 5000, circuitId: 'bahrain', programs: { d0: 'setup', d1: 'setup' }, compounds: {}, setups: { d0: setups[0], d1: setups[0] }, drivers }, null);
    const mine = times.filter(t => ['d0', 'd1'].includes(t.driverId)), others = times.filter(t => !mine.includes(t));
    assert(new Set(times.map(t => t.lapSec)).size >= 20 && mine.every(t => t.laps === P.PRACTICE.LAPS_PER_SESSION) && new Set(others.map(t => t.laps)).size >= 4 && others.every(t => t.laps >= 14 && t.laps <= 32), 'Móvil P1.7: tiempos y vueltas propios de cada coche', [...new Set(others.map(t => t.laps))].join(' '));
    const slot = (position, extra) => ({ position, driverId: `d${position}`, code: `D${position}`, name: `Piloto ${position}`, teamName: 'X', teamColor: '#fff', bestSec: 90, noTime: false, outside107: false, eliminatedIn: null, ...extra });
    const seen = text(QualifyingResults, { result: { format: 'gp', grid: [slot(1), slot(2, { bestSec: null, noTime: true, eliminatedIn: 'Q1' })] }, onContinue: noop });
    assert(/Sin tiempo[^.]*límites de pista/.test(seen), 'Móvil P1.8: sin tiempo, con su motivo', seen.slice(0, 200));
  });

  const make = await raceFactory(server);
  await test('9 y 11: huecos y vecinos', async () => {
    const { Leaderboard } = await load('/src/components/Leaderboard.tsx'), { BottomTelemetryDock } = await load('/src/components/BottomTelemetryDock.tsx');
    const { cars } = make('barcelona', 5);
    cars.forEach((c, i) => { c.currentPosition = i + 1; c.gapToLeaderSec = [0, 0.2, 0.4, 0.6, 0.5][i]; c.lapsBehindLeader = 0; });
    const board = text(Leaderboard, { cars, selectedCarId: null, onSelectCar: noop }), gaps = [...board.matchAll(/\+(\d+\.\d)s/g)].map(m => +m[1]);
    assert(gaps.length === 4 && gaps.every((g, i) => i === 0 || g >= gaps[i - 1]) && /al líder/i.test(board), 'Móvil P1.9: huecos al líder, sin saltos atrás', gaps.join(' '));
    const near = { id: 9, driverName: 'Otro', driverCode: 'OTR', teamName: 'X', teamColor: '#fff', gapSec: 1, position: 1 };
    const dock = (position, aheadInfo, behindInfo) => { const car = structuredClone(cars[0]); Object.assign(car, { currentPosition: position, aheadInfo, behindInfo }); const t = text(BottomTelemetryDock, { car, onSelectCar: noop }); return `${/LÍDER/.test(t) ? 'L' : '-'}${/ÚLTIMO/.test(t) ? 'U' : '-'}`; };
    const got = [dock(7, null, null), dock(1, null, null), dock(1, null, near), dock(20, near, null), dock(7, near, near)].join(' ');
    assert(got === '-- L- L- -U --', 'Móvil P1.11: líder y último, solo quien lo es', got);
  });

  await test('10: el muro', async () => {
    const W = await load('/src/simulation/Wall.ts'), { WallPanel } = await load('/src/components/WallPanel.tsx');
    const rule = more => W.paceProposal({ fuelShort: false, batteryPercent: 80, gapAheadSec: 0.5, aheadCode: 'LAW', gapBehindSec: null, behindCode: null, current: 'balanced', ...more });
    assert(rule({})?.paceMode === 'push' && rule({ aheadMate: true }) === null && rule({ gapAheadSec: null, gapBehindSec: 0.5, behindMate: true }) === null, 'Móvil P1.10: a tu compañero no se le ataca ni se le defiende');
    const sim = make('barcelona', 3), [car, rival] = sim.cars;
    sim.update(.02); sim.playerCars = [car.driver.id]; rival.team = { ...rival.team, id: 'otro' }; car.carAheadId = rival.id; car.gapToCarAheadSec = 0.5; car.energy.storedMJ = 3.6; car.telemetry.batterySoc = 90; car.wallPaceLap = -1;
    sim.proposePace(car, false); const first = sim.getWallProposals(car.id).find(p => p.kind === 'ritmo')?.reason ?? '';
    car.energy.storedMJ = 3.2; car.telemetry.batterySoc = 80; sim.proposePace(car, false); const then = sim.getWallProposals(car.id).find(p => p.kind === 'ritmo')?.reason ?? '';
    assert(/90 %/.test(first) && /80 %/.test(then), 'Móvil P1.10: la batería del texto es la del indicador', `${first} → ${then}`);
    const mates = make('barcelona', 2), [a, b] = mates.cars; mates.update(.02); mates.playerCars = [a.driver.id, b.driver.id]; b.team = a.team; b.driver.teamId = a.driver.teamId; a.currentPosition = 1; b.currentPosition = 2; b.carAheadId = a.id; b.gapToCarAheadSec = 0.6;
    const panel = text(WallPanel, { reading: mates.getWallReading(b.id), ownColor: '#fff' });
    assert(/compañero/i.test(panel), 'Móvil P1.10: el panel del muro llama compañero a tu compañero', panel.slice(0, 160));
  });

  await test('12: antes de la salida', async () => {
    const { lapStripDots } = await load('/src/components/LapStrip.tsx'), { raceChip } = await load('/src/utils/raceChip.ts').catch(() => ({}));
    const dot = progress => lapStripDots([{ id: 1, code: 'VER', progress, position: 1, teamId: 'x', status: 'running', inPit: false }], 'x')[0];
    assert(dot(-0.0024).x === 0 && !dot(-0.0024).nearLine && dot(3.97).nearLine && Math.abs(dot(3.5).x - 0.5) < 1e-9, 'Móvil P1.12: en la parrilla, la tira en la salida', String(dot(-0.0024).x));
    const before = ['idle', 'formation-lap', 'grid-parking', 'grid-ready', 'lights-1', 'lights-3', 'lights-5'].map(light => raceChip?.('green', light)?.label ?? 'nada');
    assert(raceChip && !before.some(l => /VERDE|nada/.test(l)) && raceChip('green', 'racing').label === 'VERDE' && raceChip('red', 'grid-ready').label === 'BANDERA ROJA', 'Móvil P1.12: sin bandera verde antes de la salida', [...new Set(before)].join(', '));
    assert(/raceChip\(/.test(src('src/App.tsx')), 'Móvil P1.12: la barra de carrera lo usa');
  });
}
