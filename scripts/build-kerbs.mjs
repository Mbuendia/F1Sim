#!/usr/bin/env node
// [MD22, 30/11/2026] Escribe los pianos de los 23 circuitos calculados con la forma real de cada curva
// (src/utils/cornerKerbs.ts) sobre el trazado del juego: los 21 del calendario en una tabla compacta
// (src/data/cornerKerbTable.ts) y los de Barcelona y Mónaco en su escenario. Los escenarios los llevan escritos (lo piden
// los tests de escenarios) y así no se calcula nada en el juego. Se vuelve a ejecutar si cambia un trazado o las reglas:
// node scripts/build-kerbs.mjs (el test kerbs-md22 comprueba que coinciden).
import { createServer } from 'vite';
import { readFileSync, writeFileSync } from 'node:fs';

const FILES = { barcelona: 'src/data/scenarioBarcelona.ts', monaco: 'src/data/scenarioMonaco.ts' };
const BEGIN = '  // [MD22] Pianos en las curvas (generado con scripts/build-kerbs.mjs): interior en el vértice, exterior a la salida.';
const END = '  // [MD22] Fin de los pianos generados.';

const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error' });
try {
  const { OFFICIAL_CIRCUITS } = await server.ssrLoadModule('/src/data/circuits.ts');
  const { buildTrackFromSvg } = await server.ssrLoadModule('/src/utils/svgTrackParser.ts');
  const { cornerKerbs } = await server.ssrLoadModule('/src/utils/cornerKerbs.ts');
  // Los 21 del calendario: tabla compacta («inicio-finL», en diezmilésimas de vuelta) que decodifica scenarioCalendar.ts.
  const table = {};
  for (const id of Object.keys(OFFICIAL_CIRCUITS).filter(id => !FILES[id]).sort()) {
    const circuit = OFFICIAL_CIRCUITS[id], track = buildTrackFromSvg(circuit);
    table[id] = cornerKerbs(track.points, track.lapLengthMeters, 'standard').map(k => `${Math.round(k.startT * 10000)}-${Math.round(k.endT * 10000)}${k.side === 'left' ? 'L' : 'R'}`).join(' ');
  }
  writeFileSync('src/data/cornerKerbTable.ts', `/**\n * [MD22, 30/11/2026] Pianos de los 21 circuitos del calendario, calculados con la forma real de cada curva\n * (src/utils/cornerKerbs.ts): interior en el vértice y exterior a la salida. Generado con scripts/build-kerbs.mjs; no se\n * edita a mano. Cada piano es «inicio-finL» (posiciones en diezmilésimas de vuelta y lado, L izquierda o R derecha).\n */\nexport const CORNER_KERB_TABLE: Record<string, string> = {\n${Object.entries(table).map(([id, t]) => "  '" + id + "': '" + t + "',").join('\n')}\n};\n`);
  console.log('tabla', Object.keys(table).length, 'circuitos');
  for (const [id, file] of Object.entries(FILES)) {
    const circuit = OFFICIAL_CIRCUITS[id], track = buildTrackFromSvg(circuit);
    const kerbs = cornerKerbs(track.points, track.lapLengthMeters, circuit.trackType === 'street' ? 'flat' : 'standard');
    const lines = kerbs.map(k => `    { startT: ${k.startT}, endT: ${k.endT}, side: '${k.side}', style: '${k.style}' }, // curva ${k.corner + 1}, ${k.kind}`);
    const block = `${BEGIN}\n  kerbs: [\n${lines.join('\n')}\n  ],\n${END}`;
    let src = readFileSync(file, 'utf8');
    const crlf = src.includes('\r\n');
    src = src.replace(/\r\n/g, '\n');
    if (src.includes(BEGIN)) src = src.slice(0, src.indexOf(BEGIN)) + block + src.slice(src.indexOf(END) + END.length);
    else {
      // La primera vez: sustituye el bloque `kerbs: [ … ],` escrito a mano.
      const start = src.indexOf('  kerbs: [');
      const end = src.indexOf('\n  ],', start) + '\n  ],'.length;
      if (start < 0 || end < start) throw new Error(`${file}: no encuentro kerbs`);
      src = src.slice(0, start) + block + src.slice(end);
    }
    writeFileSync(file, crlf ? src.replace(/\n/g, '\r\n') : src);
    console.log(id, kerbs.length, 'pianos');
  }
} finally {
  await server.close();
}
