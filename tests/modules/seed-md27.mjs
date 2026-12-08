// MD27 — Revisar el azar sin semilla al preparar la carrera (Sprint 17). Contrato aprobado por el usuario el 04/12/2026
// («sigue con A»):
//  1. La misma semilla de carrera y formato dan la misma semilla de clasificación, el GP y el sprint distintas, y App.tsx ya
//     no pasa Date.now() a runQualifying.
//  2. Con la misma semilla la clasificación da la misma parrilla, y con semillas distintas parrillas distintas en al menos
//     4 de 5 pares.
//  3. El recorrido del juego (semilla, circuito, clasificación, parrilla, salida) dos veces con la misma semilla y una
//     tirada del d20 da el mismo snapshot tras 3 vueltas.
//  4. El código de carrera de src/simulation no tiene Date.now() ni Math.random() salvo el azar de reserva sin semilla,
//     documentado.
//  5. En el Desafío, la misma semilla de partida y ronda da la misma semilla de clasificación.
//  6. docs/md27-azar.md con lo revisado y lo arreglado.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

export default async function run({ server, assert, test }) {
  const Q = await server.ssrLoadModule('/src/simulation/Qualifying.ts');
  const { RaceSimulation } = await server.ssrLoadModule('/src/simulation/RaceSimulation.ts');
  const { createSnapshot } = await server.ssrLoadModule('/src/simulation/Snapshot.ts');
  const { challengeSeed } = await server.ssrLoadModule('/src/simulation/Challenge.ts');

  const entrants = circuit => { const sim = new RaceSimulation(circuit); return sim.qualifyingEntrants(); };
  const gridOf = (seed, circuit = 'monza', format = 'gp') => Q.runQualifying(entrants(circuit), Q.qualifyingSeed(seed, format), { format }).grid.map(s => s.driverId).join();

  await test('MD27.1: la semilla de la clasificación sale de la de la carrera', () => {
    const app = src('src/App.tsx');
    const same = Q.qualifyingSeed(4242, 'gp') === Q.qualifyingSeed(4242, 'gp');
    const differ = Q.qualifyingSeed(4242, 'gp') !== Q.qualifyingSeed(4242, 'sprint');
    const call = app.match(/runQualifying\([^\n]*/)?.[0] ?? '';
    assert(same && differ && !/Date\.now/.test(call) && /qualifyingSeed\(raceSeed/.test(call),
      'MD27: misma semilla y formato, misma semilla de clasificación; GP y sprint distintas; App.tsx ya no usa la hora del ordenador', call.slice(0, 160));
  });

  await test('MD27.2: misma semilla, misma parrilla', () => {
    const repeat = gridOf(11) === gridOf(11) && gridOf(23, 'monaco', 'sprint') === gridOf(23, 'monaco', 'sprint');
    const pairs = [[1, 2], [3, 4], [5, 6], [7, 8], [9, 10]].filter(([a, b]) => gridOf(a) !== gridOf(b)).length;
    assert(repeat && pairs >= 4, 'MD27: con la misma semilla la clasificación da la misma parrilla; con semillas distintas, parrillas distintas', JSON.stringify({ repeat, pairs }));
  });

  await test('MD27.3: el recorrido del juego repite con la misma semilla', () => {
    const flow = seed => {
      const sim = new RaceSimulation('monza');
      sim.setFixedStep(0.05); sim.autoStartTyres = true; sim.seededPreparation = true; sim.lightsRandomDelay = 1.2;
      sim.setSeed(seed); sim.setRaceFormat('gp'); sim.setStartingGrid(null); sim.setCircuit('monza');
      const quali = Q.runQualifying(sim.qualifyingEntrants(), Q.qualifyingSeed(seed, 'gp'), { format: 'gp' });
      sim.setStartingGrid(quali.grid.map(s => s.driverId));
      sim.setPlayerCars([]);
      sim.startRaceSequence();
      for (let i = 0; i < 40000 && sim.lightState !== 'grid-ready'; i++) sim.update(0.05);
      sim.confirmRaceStart();
      let rolled = false;
      for (let i = 0; i < 200000 && (sim.lastLeaderLap ?? 0) <= 3; i++) {
        sim.update(0.05);
        if (sim.lightState === 'lights-out') sim.lightState = 'racing';
        // Una tirada del d20 por el camino (la que sale tras un Safety Car o un VSC).
        if (!rolled && (sim.lastLeaderLap ?? 0) >= 2) { sim.triggerD20LuckRoll('sc'); rolled = true; }
      }
      const snap = createSnapshot(sim);
      return { text: JSON.stringify(snap), luck: Boolean(snap.state.events.activeLuckEvent || snap.state.luck.log.length) };
    };
    const a = flow(2727), b = flow(2727);
    assert(a.text === b.text && a.luck, 'MD27: semilla, circuito, clasificación, parrilla y salida dos veces con la misma semilla y una tirada del d20: el mismo snapshot tras 3 vueltas',
      JSON.stringify({ igual: a.text === b.text, tirada: a.luck, largo: a.text.length }));
  });

  await test('MD27.4: sin reloj del ordenador ni azar sin semilla en el código de carrera', () => {
    const files = [];
    const walk = dir => { for (const e of readdirSync(dir, { withFileTypes: true })) { const p = join(dir, e.name); if (e.isDirectory()) walk(p); else if (/\.ts$/.test(e.name)) files.push(p.replace(/\\/g, '/')); } };
    walk('src/simulation');
    // El azar de reserva sin semilla: Random.ts (Math.random cuando no hay semilla) y la radio de equipo (su flujo, o Math.random sin semilla).
    const allowed = new Set(['src/simulation/Random.ts', 'src/simulation/race/teamOrders.ts']);
    const hits = [];
    for (const f of files) {
      const lines = src(f).split('\n');
      lines.forEach((line, i) => { const code = line.replace(/\/\/.*$/, ''); if (/Date\.now\(\)|Math\.random\(\)/.test(code) && !allowed.has(f)) hits.push(`${f}:${i + 1}`); });
    }
    const raceFiles = ['src/simulation/RaceSimulation.ts', ...files.filter(f => f.startsWith('src/simulation/race/'))];
    const doc = existsSync('docs/md27-azar.md') ? src('docs/md27-azar.md') : '';
    const documented = /teamOrders/.test(doc) && /Random\.ts/.test(doc);
    const raceHits = hits.filter(h => raceFiles.some(f => h.startsWith(f + ':')));
    assert(raceHits.length === 0 && documented, 'MD27: el código de carrera no usa Date.now() ni Math.random() salvo el azar de reserva sin semilla, documentado',
      JSON.stringify({ raceHits, otros: hits.filter(h => !raceHits.includes(h)).slice(0, 12), documented }));
  });

  await test('MD27.5: el Desafío repite la clasificación', () => {
    const round = s => Q.qualifyingSeed(challengeSeed(s, 'carrera-2026-3-gp'), 'gp');
    const ok = round('ABC123') === round('ABC123') && round('ABC123') !== round('XYZ789');
    assert(ok, 'MD27: en el Desafío, la misma semilla de partida y ronda da la misma semilla de clasificación (y otra partida, otra)', JSON.stringify({ a: round('ABC123'), b: round('XYZ789') }));
  });

  await test('MD27.6: documento de lo revisado', () => {
    const doc = existsSync('docs/md27-azar.md') ? src('docs/md27-azar.md') : '';
    const topics = ['repetir', 'multijugador', 'guardad', 'Desafío', 'clasificación', 'd20'].filter(t => !doc.toLowerCase().includes(t.toLowerCase()));
    assert(doc.length > 0 && topics.length === 0, 'MD27: docs/md27-azar.md explica qué se revisó (repetir una carrera, multijugador, partidas guardadas, Desafío) y qué se arregla', JSON.stringify({ existe: doc.length > 0, faltan: topics }));
  });
}
