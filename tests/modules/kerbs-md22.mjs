// MD22 — Pianos en las curvas, no en las rectas (Sprint 17). Contrato aprobado por el usuario el 30/11/2026 («Sí, adelante», opción A):
//  1. En los 23 circuitos ningún piano está entero en una recta; solo la prolongación por fuera de una salida, con largo máximo.
//  2. Cada curva clara (radio mínimo por debajo de KERB_RULES.clearRadiusM y giro de al menos clearTurnDeg) tiene su piano
//     interior en el vértice y su exterior a la salida.
//  3. El interior por dentro y el exterior por fuera según hacia dónde gira; en las chicanes alternan.
//  4. Mapa y carrera usan los mismos pianos, siempre los mismos con el mismo trazado, y siguen pasando los tests que ya
//     miran los pianos (escenarios de Barcelona y Mónaco, piezas del kit).
//  5. Una carrera con la misma semilla da el mismo orden y los mismos tiempos.
//  6. Capturas de antes y después (Monza, Silverstone, Mónaco y Las Vegas) en el mapa y en la carrera 3D, en docs/md22/.
import { readFileSync, existsSync, statSync } from 'node:fs';

const src = f => readFileSync(f, 'utf8').replace(/\r\n/g, '\n');

export default async function run({ server, assert, test }) {
  const K = await server.ssrLoadModule('/src/utils/cornerKerbs.ts');
  const { OFFICIAL_CIRCUITS } = await server.ssrLoadModule('/src/data/circuits.ts');
  const { buildTrackFromSvg } = await server.ssrLoadModule('/src/utils/svgTrackParser.ts');
  const { getScenario } = await server.ssrLoadModule('/src/data/scenarioRegistry.ts');
  const { buildScenarioGeometry } = await server.ssrLoadModule('/src/utils/scenarioGeometry.ts');
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const ids = Object.keys(OFFICIAL_CIRCUITS);
  const R = K.KERB_RULES;
  // Por circuito: trazado, curvas, curvatura y los pianos que usa el escenario (con su tipo, de la regla).
  const data = ids.map(id => {
    const circuit = OFFICIAL_CIRCUITS[id], track = buildTrackFromSvg(circuit), n = track.points.length, step = track.lapLengthMeters / n;
    const style = circuit.trackType === 'street' ? 'flat' : 'standard';
    const rule = K.cornerKerbs(track.points, track.lapLengthMeters, style);
    const scenario = getScenario(id);
    const used = scenario.kerbs;
    return { id, track, n, step, rule, used, scenario, corners: K.findCorners(track.points, track.lapLengthMeters), kap: K.signedCurvature(track.points, track.lapLengthMeters) };
  });
  const idx = (t, n) => Math.round(t * n) % n;
  const range = (a, b, n) => { const out = []; for (let i = a; ; i = (i + 1) % n) { out.push(i); if (i === b || out.length > n) break; } return out; };

  await test('MD22.1: ningún piano en una recta', () => {
    const bad = [];
    for (const d of data) {
      const inCorner = new Uint8Array(d.n);
      d.corners.forEach(c => range(c.start, c.end, d.n).forEach(i => { inCorner[i] = 1; }));
      d.rule.forEach(k => {
        const pts = range(idx(k.startT, d.n), idx(k.endT, d.n), d.n);
        const curved = pts.filter(i => inCorner[i]).length, straight = (pts.length - curved) * d.step;
        if (curved === 0) bad.push(`${d.id}: piano entero en recta en ${k.startT}`);
        if (k.kind === 'interior' && straight > R.apexHalfMaxM * 2) bad.push(`${d.id}: interior en ${k.startT} con ${Math.round(straight)} m de recta`);
        if (k.kind === 'exterior' && straight > R.exitRunMaxM + R.mergeGapM + 3 * d.step) bad.push(`${d.id}: exterior en ${k.startT} con ${Math.round(straight)} m de recta`);
      });
    }
    const all = data.length === 23 && data.every(d => d.used.length > 0);
    assert(all && !bad.length, 'MD22: en los 23 circuitos todos los pianos están en una curva; lo único que pisa una recta es la salida por fuera, con su largo máximo',
      JSON.stringify({ circuits: data.length, bad: bad.slice(0, 10), pianos: data.map(d => `${d.id}:${d.used.length}`) }));
  });

  await test('MD22.2: cada curva clara tiene sus dos pianos', () => {
    const missing = [];
    let clear = 0;
    for (const d of data) {
      d.corners.forEach((c, i) => {
        if (!(c.minRadiusM < R.clearRadiusM && c.turnDeg >= R.clearTurnDeg)) return;
        clear++;
        const mine = d.rule.filter(k => k.corner === i);
        const inner = mine.find(k => k.kind === 'interior'), outer = mine.find(k => k.kind === 'exterior');
        const covers = (k, at) => range(idx(k.startT, d.n), idx(k.endT, d.n), d.n).includes(at);
        if (!inner || !covers(inner, c.apex)) missing.push(`${d.id} curva ${i + 1}: sin interior en el vértice`);
        if (!outer || !covers(outer, c.end)) missing.push(`${d.id} curva ${i + 1}: sin exterior a la salida`);
      });
    }
    assert(clear > 200 && !missing.length, 'MD22: cada curva clara de los 23 circuitos tiene su piano interior en el vértice y su piano exterior a la salida',
      JSON.stringify({ clear, missing: missing.slice(0, 10) }));
  });

  await test('MD22.3: el lado de cada piano', () => {
    const wrong = [];
    for (const d of data) {
      d.rule.forEach(k => {
        const c = d.corners[k.corner];
        // El vértice gira hacia la izquierda (curvatura positiva) o hacia la derecha: el interior va hacia ese lado.
        const inside = d.kap[c.apex] > 0 ? 'left' : 'right';
        const want = k.kind === 'interior' ? inside : inside === 'left' ? 'right' : 'left';
        if (k.side !== want) wrong.push(`${d.id} curva ${k.corner + 1} ${k.kind}`);
      });
    }
    // El lado «left» es el de la normal (ángulo + 90°), el mismo que usa el dibujo de los pianos.
    const geo = src('src/utils/scenarioGeometry.ts');
    const convention = /const nx = Math\.cos\(pt\.angle \+ Math\.PI \/ 2\) \* sign;/.test(geo) && /if \(side === 'left' \|\| side === 'both'\) buildSide\(1\);/.test(geo);
    // Chicanes: dos curvas seguidas que giran al revés llevan los interiores en lados distintos (la primera de Monza).
    const monza = data.find(d => d.id === 'monza');
    const chicanes = data.flatMap(d => d.corners.slice(1).map((c, i) => ({ d, a: d.corners[i], b: c, ia: i, ib: i + 1 })))
      .filter(({ d, a, b }) => a.side !== b.side && ((b.start - a.end + d.n) % d.n) * d.step < 40);
    const alternate = chicanes.length > 20 && chicanes.every(({ d, ia, ib }) => {
      const sa = d.rule.find(k => k.corner === ia && k.kind === 'interior').side, sb = d.rule.find(k => k.corner === ib && k.kind === 'interior').side;
      return sa !== sb;
    }) && monza.corners[0].side !== monza.corners[1].side;
    assert(!wrong.length && convention && alternate, 'MD22: el piano interior va por dentro y el exterior por fuera según hacia dónde gira la curva, y en las chicanes alternan',
      JSON.stringify({ wrong: wrong.slice(0, 10), convention, chicanes: chicanes.length, alternate }));
  });

  await test('MD22.4: los mismos en el mapa y en la carrera', () => {
    // Los 23 escenarios llevan escritos los pianos de la regla (los 21 del calendario en su tabla compacta).
    const strip = list => list.map(({ startT, endT, side, style }) => ({ startT, endT, side, style }));
    const calendar = data.filter(d => !['barcelona', 'monaco'].includes(d.id)).every(d => same(strip(d.scenario.kerbs), strip(d.rule)));
    const written = ['barcelona', 'monaco'].every(id => { const d = data.find(x => x.id === id); return same(strip(d.scenario.kerbs), strip(d.rule)); });
    // La geometría (la que dibujan el mapa y la carrera 3D) sale de esos pianos, siempre igual.
    const geoOk = data.every(d => {
      const a = buildScenarioGeometry(d.track, d.scenario).kerbSegments, b = buildScenarioGeometry(d.track, d.scenario).kerbSegments;
      return a.length === d.used.length && same(a, b) && a.every((seg, i) => seg.side === d.used[i].side);
    });
    const sameSource = /buildScenarioGeometry\(track, getScenario\(circuitId\)\)\.kerbSegments\) along\(seg\.points, 'pianos', kerbTile\)/.test(src('src/scene3d/kitPlacement.ts'))
      && /const scenario = buildScenarioGeometry\(track, getScenario\(circuitId\)\);/.test(src('src/renderer/trackLayers.ts'));
    const catalog = src('tests/catalog.mjs');
    const neighbours = ['scenarios', 'circuit-kit-ck2', 'scenery-3d', 'track-gl-g8', 'kerbs-md22'].every(id => catalog.includes(`"id": "${id}"`));
    assert(calendar && written && geoOk && sameSource && neighbours, 'MD22: el mapa 2D y la carrera 3D dibujan los mismos pianos, siempre iguales con el mismo trazado; los 23 escenarios llevan escritos los de la regla y los tests de escenarios y del kit siguen en la suite',
      JSON.stringify({ calendar, written, geoOk, sameSource, neighbours }));
  });

  await test('MD22.5: la carrera no cambia', async () => {
    // La carrera no lee los pianos: solo el dibujo. Ningún archivo del motor ni de la simulación los usa.
    const raceFiles = ['src/simulation/RaceSimulation.ts', 'src/simulation/race/carStep.ts', 'src/simulation/race/wall.ts', 'src/engine/EngineHost.ts']
      .filter(f => existsSync(f)).every(f => !/kerbs|kerbRule|cornerKerbs|kerbSegments/.test(src(f)));
    // Una carrera sprint en Monza con la semilla, entera: dos veces exactamente lo mismo.
    const { RaceSimulation } = await server.ssrLoadModule('/src/simulation/RaceSimulation.ts');
    const auto = await server.ssrLoadModule('/src/simulation/AutoRace.ts');
    const race = () => {
      const sim = new RaceSimulation('monza');
      sim.seededPreparation = true; sim.setSeed(2222); sim.setRaceFormat('sprint'); sim.setCircuit('monza');
      let guard = 0; auto.startAutoRace(sim, []);
      while (!auto.advanceAutoRace(sim, 1e9, 2000) && guard++ < 40);
      // [MD25, autorizado por el usuario el 03/12/2026 («Sí, actualízalos»)] Con la semilla 2222 ahora un coche abandona (fallo de MGU-K): los retirados
      // cuentan con su estado y sin tiempo; los que acaban, con su tiempo (y sin NaN).
      return [...sim.cars].sort((x, y) => x.currentPosition - y.currentPosition).map(c => `${c.driver.code}:${c.status}:${c.status === 'finished' ? Math.round((c.finishTimeSec ?? NaN) * 1000) : '-'}`).join();
    };
    const ra = race(), rb = race();
    assert(raceFiles && ra === rb && ra.length > 20 && !ra.includes('NaN'), 'MD22: la carrera no usa los pianos (son decorado): con la misma semilla da exactamente el mismo orden y los mismos tiempos',
      JSON.stringify({ raceFiles, same: ra === rb, sample: ra.slice(0, 120) }));
  });

  await test('MD22.6: capturas de antes y después', () => {
    const shots = ['monza', 'silverstone', 'monaco', 'las-vegas'].flatMap(id => ['mapa', '3d'].flatMap(v => ['antes', 'despues'].map(t => `docs/md22/${id}-${v}-${t}.png`)));
    const shotsOk = shots.every(f => existsSync(f) && statSync(f).size > 20000);
    const doc = existsSync('docs/md22-pianos-en-curvas.md') && /Probado en el juego/.test(src('docs/md22-pianos-en-curvas.md'));
    assert(shotsOk && doc, 'MD22: capturas de antes y después de Monza, Silverstone, Mónaco y Las Vegas en el mapa y en la carrera 3D (docs/md22/), con su explicación',
      JSON.stringify({ doc, missing: shots.filter(f => !existsSync(f)) }));
  });
}
