#!/usr/bin/env node
// [AV4] Último paso del podio 3D: comprime las mallas del .glb que deja scripts/blender/podio-av4/podio.py con
// EXT_meshopt_compression, como los demás modelos, y escribe en el archivo de dónde sale. Va en la instalación.
// Los pilotos del podio son el de la previa (public/previa/piloto.glb, con sus animaciones de la ceremonia).
// Uso: blender -b -P scripts/blender/podio-av4/podio.py -- <salida>/podio.glb
//      node scripts/build-podio.mjs <salida>/podio.glb   → public/podio/podio.glb
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compressGlb, parseGlb, writeGlb } from './compress-models.mjs';

export const PODIUM_EXTRAS = {
  title: 'Podio, trofeos y botella de champán',
  author: 'F1Sim',
  changes: 'Modelado en Blender (scripts/blender/podio-av4/podio.py), sin archivos de fuera ni marcas reales: el balcón con sus tres escalones, el cartel del Gran Premio, la barandilla de cristal, los tres trofeos y la botella.',
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const from = process.argv[2];
  if (!from) { console.error('Uso: node scripts/build-podio.mjs <podio.glb de Blender>'); process.exit(1); }
  const raw = readFileSync(from);
  const { json, bin } = parseGlb(await compressGlb(raw));
  json.asset.extras = PODIUM_EXTRAS;
  const out = writeGlb(json, bin);
  mkdirSync('public/podio', { recursive: true });
  writeFileSync('public/podio/podio.glb', out);
  console.log(`podio.glb: ${Math.round(raw.length / 1024)} KB → ${Math.round(out.length / 1024)} KB`);
}
