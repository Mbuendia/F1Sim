// DC8.6 — Las luchas de carreras de verdad (el contrato, en luchas-dc8.mjs). Ocho vueltas en seis circuitos con semilla fija, desde la vuelta 2: el
// 85 % de los recuadros o más acaba en paralelo o adelantando; se ve el 80 % de los adelantamientos o más a ×1 y el 75 % a ×2; el 60 % o más, con 1
// segundo de antelación a ×1; y el 65 % del tiempo o más no hay ninguno.
import { openFights, ready, PACE } from '../support/luchas.mjs';

const RACES = [['austin', 101], ['montreal', 101], ['las-vegas', 101], ['suzuka', 202], ['monza', 202], ['monaco', 202]];

export default async function run({ server, assert, test }) {
  if (!ready()) return test('DC8.6: carreras de verdad', () => assert(false, 'DC8: existe el detector de luchas (src/simulation/Fights.ts)'));
  const { real, trackOf, FightWatch } = await openFights(server), sum = { 1: { n: 0, good: 0, swaps: 0, seen: 0, early: 0, time: 0, none: 0, short: 0 }, 2: { n: 0, good: 0, swaps: 0, seen: 0, early: 0, time: 0, none: 0, short: 0 } }, lines = [];

  await test('DC8.6: carreras de verdad', async () => {
    for (const [circuit, seed] of RACES) {
      const runs = [1, 2].map(speed => ({ speed, watch: new FightWatch(trackOf(circuit)), lives: new Map(), time: 0, none: 0 })); let last = null;
      const { swaps } = await real({ circuit, laps: 8, seed }, ({ t, fast, slow, sim }) => {
        const dt = last === null ? 0 : t - last; last = t; if (Math.max(...sim.cars.map(c => c.progress)) < 1) return;
        for (const r of runs) {
          const open = r.watch.step({ fast, slow: { ...slow, speed: r.speed }, dt: dt / PACE[r.speed], max: 3, own: new Set(), followed: null, busy: false }); r.time += dt; if (!open.length) r.none += dt;
          // `on`: desde cuándo sale cada pareja (en un grupo, el recuadro puede pasar a la pelea de al lado).
          for (const f of open) { const l = r.lives.get(f.id) ?? r.lives.set(f.id, { from: t, on: [], best: 0 }).get(f.id), pair = [f.attacker, f.target].sort((a, b) => a - b).join(); l.to = t; if (l.on.at(-1)?.pair !== pair) l.on.push({ pair, from: t }); l.on.at(-1).to = t; if (f.state !== 'ataca') l.best = 1; }
        }
      });
      for (const r of runs) {
        const s = sum[r.speed], lives = [...r.lives.values()], pace = PACE[r.speed]; s.n += lives.length; s.good += lives.filter(l => l.best).length; s.time += r.time; s.none += r.none; s.short += lives.filter(l => l.to < last - 1 && (l.to - l.from) / pace < 3.9).length;
        for (const w of swaps) { const pair = [w.up, w.down].sort((a, b) => a - b).join(), l = lives.flatMap(x => x.on).find(x => x.pair === pair && x.from <= w.t + 0.15 && x.to >= w.t); s.swaps++; if (l) { s.seen++; if ((w.t - l.from) / pace >= 1) s.early++; } }
        if (r.speed === 1) lines.push(`${circuit} ${lives.length} recuadros y ${swaps.length} adelantamientos`);
      }
    }
    const pc = (a, b) => 100 * a / Math.max(1, b), a = sum[1], b = sum[2], said = [1, 2].map(k => { const s = sum[k]; return `×${k}: buenos ${pc(s.good, s.n).toFixed(0)} %, vistos ${pc(s.seen, s.swaps).toFixed(0)} %, con 1 s ${pc(s.early, s.swaps).toFixed(0)} %, sin ninguno ${pc(s.none, s.time).toFixed(0)} %`; }).join(' · ');
    assert(a.n >= 30 && a.swaps >= 30, 'DC8: hay luchas de sobra para juzgar', lines.join(', '));
    assert(pc(a.good, a.n) >= 85 && pc(b.good, b.n) >= 85, 'DC8: el 85 % de los recuadros o más acaba en paralelo o adelantando', said);
    assert(pc(a.seen, a.swaps) >= 80 && pc(b.seen, b.swaps) >= 75, 'DC8: se ve el 80 % de los adelantamientos o más a ×1 y el 75 % a ×2', said);
    assert(pc(a.early, a.swaps) >= 60, 'DC8: el 60 % o más, con 1 segundo de antelación a ×1', said);
    assert(pc(a.none, a.time) >= 65 && pc(b.none, b.time) >= 65, 'DC8: el 65 % del tiempo o más no hay ninguno, a ×1 y a ×2', said);
    assert(!a.short && !b.short, 'DC8: y todos duran 4 segundos o más', `${a.short} y ${b.short}`);
  });
}
