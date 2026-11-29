// MD15 — Equilibrio oculto (Sprint 17). Alcance aprobado por el usuario el 29/11/2026 («Sí, adelante»): sin nada a la
// vista del jugador, el pelotazo según el puesto del coche (5.º-6.º 4 %, 7.º-8.º 7 %, 9.º-10.º 11 %), el coche más rápido
// conserva el 80 % de su ventaja en vez del 85 % (Desafío y carrera profesional) y, en el Desafío, con un coche entre los 3
// peores solo es obligatorio el objetivo de constructores. Contrato:
//  1. El 9.º y el 10.º dan el pelotazo más veces que el 5.º y el 6.º.
//  2. El coche más rápido conserva menos ventaja que el resto y aun así suele seguir entre los 3 primeros.
//  3. Con un coche entre los 3 peores solo es obligatorio el de constructores; con otro coche, todo igual; con la misma
//     semilla, los mismos objetivos.
//  4. En 200 partidas de 40 años ningún equipo es el más rápido más de 8 años seguidos ni el más lento más de 8, y en al
//     menos el 95 % de las partidas todos llegan alguna vez entre los 5 primeros.
//  5. Ninguna pantalla lo menciona; MD14, TL2 y MD2 siguen pasando (sus módulos, en la suite).
//  6. En el juego, con un coche entre los 3 peores, la tarjeta de la junta muestra un solo objetivo obligatorio (captura
//     en docs/md15/ y su explicación).
// [Cambio del 29/11/2026, autorizado por el usuario («Opción A»)] Con las cifras de arriba no se cumplían el caso 4
// (rachas de 11 y 18 años) ni MD14.3 (2,7 %). El pelotazo pasa a 7 % / 9 % / 12 % y se añaden el cansancio de dinastía
// (desde el 4.º año seguido como el más rápido conserva el 40 %) y el rescate (desde el 4.º año seguido como el más lento,
// pelotazo seguro). Solo cambian las cifras del caso 1; el resto del contrato no cambia.
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

export default async function run({ server, assert, test }) {
  const S = await server.ssrLoadModule('/src/data/seasons.ts');
  const B = await server.ssrLoadModule('/src/simulation/ChallengeBoard.ts');
  const quiet = { legacy: {} };
  const ranked = f => Object.keys(f).sort((a, b) => f[b].carPerformance - f[a].carPerformance);
  const base = S.teamFormFor(2025), order = ranked(base);

  await test('MD15.1: el pelotazo es más probable cuanto más abajo', () => {
    const chances = [1, 4, 5, 6, 7, 8, 9, 10].map(p => S.jackpotChance(p));
    assert(chances[0] === 0 && chances[1] === 0 && S.jackpotChance(5) === 0.07 && S.jackpotChance(8) === 0.09 && S.jackpotChance(10) === 0.12, 'MD15: 7 % para el 5.º y el 6.º, 9 % para el 7.º y el 8.º, 12 % para el 9.º y el 10.º; nada del 1.º al 4.º', chances.join(' '));
    // Con muchas semillas: cuántas veces da el salto (+0,004) el 5.º-6.º frente al 9.º-10.º.
    const jump = (ids, runs = 2000) => { let n = 0; for (let s = 1; s <= runs; s++) { const f = S.evolveForm(base, 2027, quiet, s); for (const id of ids) if (f[id].carPerformance - base[id].carPerformance > S.EVOLUTION.JACKPOT * 0.6) n++; } return n; };
    const mid = jump(order.slice(4, 6)), low = jump(order.slice(8, 10));
    assert(low > mid, 'MD15: el 9.º y el 10.º dan el pelotazo más veces que el 5.º y el 6.º', `${low} > ${mid} (de 4.000)`);
  });

  await test('MD15.2: el de arriba se gasta, pero sigue arriba', () => {
    const leader = order[0], second = order[1];
    const mean = Object.values(base).reduce((s, t) => s + t.carPerformance, 0) / 10;
    let kept = 0, keptSecond = 0, top3 = 0;
    const runs = 300;
    for (let s = 1; s <= runs; s++) {
      const f = S.evolveForm(base, 2027, quiet, s);
      kept += (f[leader].carPerformance - mean) / (base[leader].carPerformance - mean);
      keptSecond += (f[second].carPerformance - mean) / (base[second].carPerformance - mean);
      if (ranked(f).slice(0, 3).includes(leader)) top3++;
    }
    assert(S.EVOLUTION.KEEP_LEADER < S.EVOLUTION.KEEP && kept / runs < keptSecond / runs, 'MD15: el coche más rápido conserva menos de su ventaja que el resto', `${(kept / runs).toFixed(2)} frente a ${(keptSecond / runs).toFixed(2)} del segundo`);
    assert(top3 / runs >= 0.65, 'MD15: y aun así suele seguir entre los 3 primeros', `${(top3 / runs * 100).toFixed(1)} %`);
  });

  await test('MD15.3: la junta, más blanda con un coche de los 3 peores', () => {
    const goals = id => B.seasonGoals(12345, 2025, id, base, 24);
    const bottom = order.slice(7), rest = order.slice(0, 7);
    const lenient = bottom.every(id => { const g = goals(id); return g[0].kind === 'constructores' && g[0].required && !g[1].required && !g[2].required; });
    assert(B.BOTTOM_LENIENT === 8 && lenient, 'MD15: con un coche entre los 3 peores solo es obligatorio el objetivo de constructores', bottom.join(','));
    const normal = rest.every(id => { const g = goals(id); return g[0].required && g[1].required !== g[2].required; });
    assert(normal, 'MD15: con otro coche, constructores y uno de los otros dos obligatorios, como siempre');
    assert(JSON.stringify(goals(order[9])) === JSON.stringify(goals(order[9])), 'MD15: con la misma semilla, los mismos objetivos');
  });

  await test('MD15.4: equilibrio a largo plazo', () => {
    let maxFirst = 0, maxLast = 0, allTop5 = 0;
    const games = 200, years = 40;
    for (let s = 1; s <= games; s++) {
      let f = base, prevFirst = null, prevLast = null, runF = 0, runL = 0;
      const top5 = new Set();
      for (let y = 2026; y < 2026 + years; y++) {
        f = S.evolveForm(f, y, quiet, s * 1000 + y);
        const r = ranked(f);
        r.slice(0, 5).forEach(id => top5.add(id));
        runF = r[0] === prevFirst ? runF + 1 : 1; prevFirst = r[0]; maxFirst = Math.max(maxFirst, runF);
        runL = r[9] === prevLast ? runL + 1 : 1; prevLast = r[9]; maxLast = Math.max(maxLast, runL);
      }
      if (top5.size === 10) allTop5++;
    }
    assert(maxFirst <= 8, 'MD15: ningún equipo es el más rápido más de 8 años seguidos', `racha más larga ${maxFirst}`);
    assert(maxLast <= 8, 'MD15: ninguno es el más lento más de 8 años seguidos', `racha más larga ${maxLast}`);
    assert(allTop5 / games >= 0.95, 'MD15: en al menos el 95 % de las partidas todos llegan alguna vez entre los 5 primeros', `${(allTop5 / games * 100).toFixed(1)} %`);
  });

  await test('MD15.5: invisible para el jugador', () => {
    const shown = readdirSync('src/components').filter(f => f.endsWith('.tsx')).filter(f => /equilibrio|pelotazo|BOTTOM_LENIENT|jackpotChance|KEEP_LEADER/i.test(src(`src/components/${f}`)));
    assert(shown.length === 0, 'MD15: ninguna pantalla menciona el equilibrio oculto', shown.join(','));
  });

  await test('MD15.6: probado en el juego', () => {
    const shot = 'docs/md15/junta-escritorio.png';
    assert(existsSync(shot) && statSync(shot).size > 20000 && /un solo objetivo obligatorio|solo es obligatorio/.test(existsSync('docs/md15-equilibrio-oculto.md') ? src('docs/md15-equilibrio-oculto.md') : ''), 'MD15: la tarjeta de la junta con un coche de los 3 peores, capturada y explicada');
  });
}
