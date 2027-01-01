// [DC5] Carreras enteras con accidentes, para los dos módulos del punto 6 del contrato de accidentes-dc5.mjs (uno por nivel: tardan).
export const RACES = ['monza', 'monaco', 'spa', 'interlagos', 'jeddah', 'barcelona'].flatMap(id => [5, 10].map(laps => ({ id, laps })));

/** Una carrera entera, de la formación a la meta. `from`: una carrera guardada con la que seguir; `saveAt`: cuándo guardarla (con un error a la espera). */
export async function wholeRace(load, { id, laps, level, seed, saveAt = null, from = null }) {
  const { RaceSimulation } = await load('/src/simulation/RaceSimulation.ts'), { createSnapshot, restoreSnapshot } = await load('/src/simulation/Snapshot.ts');
  const sim = new RaceSimulation(id); sim.setSeed(seed); sim.setFixedStep(0.05); sim.autoStartTyres = true; sim.seededPreparation = true; sim.accidentsFor = () => level; sim.totalLaps = laps; sim.initRace();
  if (from) restoreSnapshot(sim, JSON.parse(from)); else { sim.lightState = 'racing'; sim.isPaused = false; }
  let steps = 0, held = 0, saved = null; const errors = [], report = sim.reportIncident.bind(sim), wide = sim.runWide.bind(sim);
  sim.reportIncident = (car, kind, ...more) => { errors.push({ kind, flag: sim.raceFlagState, lap: car.currentLap }); return report(car, kind, ...more); };
  sim.runWide = (car, reason, ...more) => { errors.push({ kind: reason ?? 'salida', flag: sim.raceFlagState, lap: car.currentLap }); return wide(car, reason, ...more); };
  for (; steps < 72000 && !sim.isFinished; steps++) { sim.update(0.05); if (sim.raceFlagState !== 'green') held++; if (saveAt !== null && saved === null && sim.leaderLap >= saveAt && sim.pendingErrors.length) saved = JSON.stringify(createSnapshot(sim)); }
  return { finished: sim.cars.filter(c => c.status === 'finished').length, out: sim.cars.filter(c => c.status === 'out').length, held: held / Math.max(1, steps), done: sim.isFinished, errors, saved, print: JSON.stringify([sim.raceTimeSec.toFixed(3), sim.cars.map(c => [c.id, c.currentPosition, c.status, +c.progress.toFixed(5)])]) };
}
/** Las doce carreras de un nivel: cuántos llegan y cuánto tiempo van neutralizadas. */
export async function levelRaces(load, level, seed) {
  const list = []; for (const [k, race] of RACES.entries()) list.push({ ...race, ...await wholeRace(load, { ...race, level, seed: seed + k * 77 }) }); return { list, held: list.reduce((a, r) => a + r.held, 0) / list.length, text: list.map(r => `${r.id} ${r.laps}: ${r.finished} en meta, ${(r.held * 100).toFixed(0)} %`).join(' · ') };
}
