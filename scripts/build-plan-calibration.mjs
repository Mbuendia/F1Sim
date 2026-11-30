#!/usr/bin/env node
// [MD24, 30/11/2026] Mide en el motor las bases de cada circuito para el plan de carrera del jugador
// (src/simulation/PlanCalibration.ts): con carreras en solitario (StrategyBench.calibrate, ES12) de los coches que salen
// P1, P10 y P20, la base del ritmo (lo que queda tras la regla común), la salida parada (base y lo que suma cada puesto
// más atrás) y la vuelta de salida fría (media); y del trazado, el peso de las curvas rápidas en el agarre del chasis.
// Escribe src/data/planCalibration.ts. Unos 4 minutos. Uso: node scripts/build-plan-calibration.mjs
import { createServer } from 'vite';
import { writeFileSync } from 'node:fs';

const GRIDS = [1, 5, 10, 15, 20];
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
try {
  const SB = await server.ssrLoadModule('/src/simulation/StrategyBench.ts');
  const O = await server.ssrLoadModule('/src/simulation/StrategyOptimizer.ts');
  const P = await server.ssrLoadModule('/src/simulation/PlanCalibration.ts');
  const { RaceSimulation } = await server.ssrLoadModule('/src/simulation/RaceSimulation.ts');
  const { resolveTechnical } = await server.ssrLoadModule('/src/data/teamProfiles.ts');
  const { OFFICIAL_CIRCUITS } = await server.ssrLoadModule('/src/data/circuits.ts');
  const { TYRE_CURVES } = await server.ssrLoadModule('/src/data/tyreCurves.ts');
  const table = {};
  for (const id of Object.keys(OFFICIAL_CIRCUITS).sort()) {
    const totalLaps = OFFICIAL_CIRCUITS[id].totalLaps, lap = TYRE_CURVES[id].compounds.medium.bestLapSec;
    const st = O.optimizeStrategy({ circuitId: id, totalLaps, gridPosition: 10 }).strategies[4] ?? O.optimizeStrategy({ circuitId: id, totalLaps, gridPosition: 10 }).best;
    const plan = { compound: st.stints[0].compound, stops: st.stopLaps.map((l, i) => ({ lap: l, compound: st.stints[i + 1].compound })) };
    const sim = new RaceSimulation(id);
    const pts = sim.activeTrack.points;
    const fastShare = pts.reduce((s, p) => s + P.fastWeightAt(p.speedLimitFactor ?? 1), 0) / pts.length;
    const runs = GRIDS.map(g => {
      const car = sim.cars[g - 1], tech = resolveTechnical(car.team.id, id), d = car.driver;
      const pc = { fastCornerGrip: tech.fastCornerGrip, slowCornerGrip: tech.slowCornerGrip, iceKw: tech.iceKw, talentRating: d.talentRating, palmaresScore: d.palmaresScore, consistency: d.consistency };
      const terms = -P.PACE_FIT.grip * Math.log(P.circuitGrip(pc, fastShare)) - P.PACE_FIT.driver * P.driverSkill(pc) - P.PACE_FIT.power * (pc.iceKw / P.PACE_FIT.powerRefKw);
      return { g, terms, ...SB.calibrate(id, plan, g) };
    });
    const r3 = v => Math.round(v * 1000) / 1000;
    const paceBase = runs.reduce((s, r) => s + r.paceOffsetSec - lap * r.terms, 0) / runs.length;
    const first = runs[0], last = runs[runs.length - 1];
    const startPerPlace = (last.startLossSec - first.startLossSec) / (last.g - first.g);
    const startBase = runs.reduce((s, r) => s + r.startLossSec - startPerPlace * (r.g - 1), 0) / runs.length;
    const outLapSec = runs.reduce((s, r) => s + r.outLapSec, 0) / runs.length;
    table[id] = { paceBase: r3(paceBase), fastShare: r3(fastShare), startBase: r3(startBase), startPerPlace: r3(startPerPlace), outLapSec: r3(outLapSec) };
    console.log(id.padEnd(13), JSON.stringify(table[id]));
  }
  const body = Object.entries(table).map(([id, t]) => `  '${id}': { paceBase: ${t.paceBase}, fastShare: ${t.fastShare}, startBase: ${t.startBase}, startPerPlace: ${t.startPerPlace}, outLapSec: ${t.outLapSec} },`).join('\n');
  writeFileSync('src/data/planCalibration.ts', `/**
 * [MD24, 30/11/2026] Bases de cada circuito para el plan de carrera con tu coche (src/simulation/PlanCalibration.ts),
 * medidas en el motor con carreras en solitario de los coches que salen P1, P5, P10, P15 y P20 (scripts/build-plan-calibration.mjs;
 * no se edita a mano): la base del ritmo (s por vuelta), el peso de las curvas rápidas en el agarre del chasis, la salida
 * parada (s, base y lo que suma cada puesto más atrás) y la vuelta de salida de boxes con el neumático frío (s por parada).
 */
export interface CircuitPlanBase { paceBase: number; fastShare: number; startBase: number; startPerPlace: number; outLapSec: number }

export const PLAN_CALIBRATION: Record<string, CircuitPlanBase> = {
${body}
};
`);
} finally {
  await server.close();
}
