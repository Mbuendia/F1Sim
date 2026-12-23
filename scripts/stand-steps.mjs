#!/usr/bin/env node
// [RV1] Escribe src/scene3d/standSteps.ts: dónde se sienta la gente en cada modelo de grada, medido en su .glb con rayos de
// arriba abajo. Hay que pasarlo si cambia un modelo de grada o entra otro (repaso-3d-rv1 compara la tabla con los modelos).
// Uso: node scripts/stand-steps.mjs [archivo de salida]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { parseGlb, writeGlb } from './compress-models.mjs';

globalThis.self = globalThis;
const OUT = process.argv[2] ?? 'src/scene3d/standSteps.ts';
const MODELS = ['grada_comun', 'grada_roja', 'grada_pequena', 'grandstand', 'grada-principal-bcn', 'grada-bcn', 'grada-monza', 'grada-silverstone', 'grada-spa',
  'grada-spielberg', 'grada-bahrain', 'shanghai-tribuna', 'grada-cubierta-sh', 'grada-sombrillas', 'grada-lusail', 'grada-vela', 'grada-hungaroring', 'grada-austin'];
/** Materiales de techos y toldos: no son escalones. */
const ROOF = /roof|canop|tent|sail/i;
/** Modelos con caras del revés: su suelo cuenta mire hacia donde mire. */
const FLIPPED = new Set(['grada_comun']);
/** Entre filas (m, como mínimo), altura de la persona sentada y ancho de cada muestra a lo largo. */
const PITCH = 0.85, SIT = 0.45, STEP = 0.2;

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), median = list => [...list].sort((a, b) => a - b)[list.length >> 1], r3 = v => +v.toFixed(3);

/** El modelo sin sus imágenes (fuera del navegador no hay con qué abrirlas) y un rayo hacia abajo en un punto. */
async function open(id) {
  const file = ['kit', 'scenery'].map(dir => `public/models/${dir}/${id}.glb`).find(existsSync), { json, bin } = parseGlb(readFileSync(file));
  delete json.images; delete json.textures; delete json.samplers;
  for (const k of ['extensionsUsed', 'extensionsRequired']) json[k] = json[k]?.filter(e => e !== 'EXT_texture_webp');
  json.materials = json.materials?.map(m => ({ name: m.name }));
  const glb = writeGlb(json, bin), { scene } = await loader.parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.length), '');
  scene.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(scene), size = box.getSize(new THREE.Vector3()), meshes = [], ray = new THREE.Raycaster(), n = new THREE.Vector3();
  scene.traverse(o => { if (o.isMesh) { for (const m of [o.material].flat()) m.side = THREE.DoubleSide; meshes.push(o); } });
  /** Lo que toca el rayo, de arriba abajo: altura, hacia dónde mira y si es techo. */
  const down = (x, z) => {
    ray.set(new THREE.Vector3(x, box.max.y + 1, z), new THREE.Vector3(0, -1, 0));
    return ray.intersectObjects(meshes, false).map(h => ({ y: h.point.y - box.min.y, up: n.copy(h.face.normal).transformDirection(h.object.matrixWorld).y, roof: ROOF.test(h.object.material.name ?? '') }));
  };
  return { box, size, down };
}

/** Altura del suelo pisable a lo largo del fondo, cada 5 cm: la mediana de seis cortes con sitio para una persona (1,9 m). */
function profile(id, { box, size, down }) {
  const count = Math.ceil(size.z / 0.05), heights = [];
  for (let k = 0; k < count; k++) {
    const z = box.min.z + (k + 0.5) / count * size.z, found = [];
    for (const u of [0.17, 0.29, 0.41, 0.56, 0.68, 0.81]) {
      let above = Infinity;
      for (const h of down(box.min.x + u * size.x, z)) {
        if ((FLIPPED.has(id) ? Math.abs(h.up) : h.up) > 0.7 && !h.roof && above - h.y > 1.9 && h.y > 0.5) { found.push(h.y); break; }
        if (Math.abs(above - h.y) > 0.02) above = h.y;
      }
    }
    heights.push(found.length >= 4 ? median(found) : null);
  }
  return heights;
}

/** Las filas: una cada 85 cm como mínimo, en un escalón donde nada sobresale a 20 cm; si es más corto, donde menos. */
function rowsOf(heights, size) {
  const count = heights.length, step = size.z / count, w = Math.round(0.2 / step), rows = [];
  const blocked = k => {
    const near = heights.slice(Math.max(0, k - w), k + w + 1);
    if (near.some(h => h === null)) return 9;
    return Math.max(...near) - heights[k] + (Math.max(...heights.slice(k - 2, k + 3).map(h => Math.abs(h - heights[k]))) > 0.06 ? 0.2 : 0);
  };
  for (let k = w, last = -9; k < count - w; k++) {
    if (heights[k] === null || (k + 0.5) * step < last + PITCH) continue;
    let best = -1, how = 9;
    for (let j = k; j < Math.min(count - w, k + Math.round(0.45 / step)); j++) if (heights[j] !== null && blocked(j) < how - 0.03) { how = blocked(j); best = j; }
    if (best < 0 || how > 0.45) continue;
    const at = (best + 0.5) * step, prev = rows.at(-1);
    if (prev && heights[best] < prev[1] * size.y - 0.15) continue;
    rows.push([at / size.z, heights[best] / size.y]); last = at;
  }
  // Fuera lo que no son filas: un salto de más de 2 m al final, y los pasillos llanos de delante y de detrás.
  const rise = k => rows.at(k)[1] - rows.at(k - 1)[1];
  while (rows.length > 3 && rise(-1) * size.y > 2) rows.pop();
  while (rows.length > 3 && rows[1][1] - rows[0][1] < 0.004) rows.shift();
  while (rows.length > 3 && rise(-1) < 0.004) rows.pop();
  return rows;
}

/** Lo que suben las filas a lo largo de la grada (m por m): las de un arco van giradas dentro de su caja. */
function tiltOf(rows, { box, size, down }, flip) {
  const top = (x, z) => down(x, z).find(h => !h.roof && Math.abs(h.up) > 0.7)?.y ?? null;
  let sx = 0, sy = 0, sxx = 0, sxy = 0, n = 0;
  for (const [a] of rows.slice(2, -2)) {
    const z = flip ? box.max.z - a * size.z : box.min.z + a * size.z, base = top(box.min.x + size.x * 0.5 + 1.3, z);
    for (let u = -0.4; u <= 0.4; u += 0.05) {
      const v = top(box.min.x + size.x * (0.5 + u), z), x = u * size.x;
      if (v === null || base === null || Math.abs(v - base) > 1) continue;
      sx += x; sy += v - base; sxx += x * x; sxy += x * (v - base); n++;
    }
  }
  const tilt = n > 20 ? (n * sxy - sx * sy) / (n * sxx - sx * sx) : 0;
  return Math.abs(tilt) > 0.008 ? +tilt.toFixed(4) : 0;
}

/** Sin las filas de encima del muro de atrás: las que llegan tras un salto de más de tres escalones normales. */
function withoutBackWall(rows) {
  const rise = rows.slice(1).map((r, i) => r[1] - rows[i][1]), usual = median(rise);
  let cut = rows.length;
  for (let k = rows.length - 1; k >= rows.length - 3; k--) if (rise[k - 1] > 3 * usual) cut = k;
  return rows.slice(0, cut);
}

/** Por fila, los trozos (en partes del largo) donde nadie puede sentarse: bocas de acceso, pasillos y pilares. */
function gapsOf(rows, tilt, { box, size, down }) {
  const middle = (box.min.x + box.max.x) / 2, count = Math.floor((size.x - 2) / STEP), gaps = {};
  rows.forEach(([a, b], r) => {
    const z = box.min.z + a * size.z, list = [];
    for (let i = 0, open = null; i <= count; i++) {
      const x = -size.x / 2 + 1 + i * STEP, seat = b * size.y + tilt * x + SIT, floors = down(middle + x, z).filter(h => h.up > 0.7).map(h => h.y);
      const ok = floors.some(y => seat - y >= 0 && seat - y <= 1.2) && !floors.some(y => y > seat && y < seat + 1);
      if (!ok && open === null) open = x;
      if ((ok || i === count) && open !== null) { list.push([r3((open - 0.3) / size.x + 0.5), r3((x + 0.1) / size.x + 0.5)]); open = null; }
    }
    if (list.length) gaps[r] = list;
  });
  return Object.keys(gaps).length ? gaps : null;
}

const steps = {}, tilts = {}, gaps = {};
for (const id of MODELS) {
  const model = await open(id), heights = profile(id, model), first = heights.findIndex(h => h !== null), last = heights.findLastIndex(h => h !== null);
  // El frente es el lado bajo.
  const flip = heights[first] > heights[last], rows = rowsOf(flip ? heights.reverse() : heights, model.size), tilt = tiltOf(rows, model, flip);
  steps[id] = withoutBackWall(rows.map(([a, b]) => [r3(a), r3(b)]));
  if (tilt) tilts[id] = tilt;
  const holes = gapsOf(steps[id], tilt, model);
  if (holes) gaps[id] = holes;
  console.log(`${id}: ${steps[id].length} filas${tilt ? `, inclinación ${tilt}` : ''}${holes ? `, ${Object.keys(holes).length} con huecos` : ''}`);
}
const lines = (table, split) => JSON.stringify(table).replace(split, m => m + '\n  ');
writeFileSync(OUT, `/**
 * [RV1] Dónde se sienta la gente en cada modelo de grada, medido en el propio modelo.
 * Generado por scripts/stand-steps.mjs a partir de los .glb: no se edita a mano. Lo compara con ellos repaso-3d-rv1.
 */

/** Cada fila, de delante atrás: [distancia al frente, altura del escalón], en partes del fondo y del alto. */
export const STAND_STEPS: Record<string, readonly (readonly [number, number])[]> = ${lines(steps, /\]\],/g)};
/** Gradas cuyas filas van giradas respecto a su caja: metros de altura por metro de largo. */
export const STAND_TILT: Record<string, number> = ${JSON.stringify(tilts)};
/** Bocas de acceso, pasillos y pilares: por fila, de dónde a dónde (en partes del largo) no se sienta nadie. */
export const STAND_GAPS: Record<string, Record<number, readonly (readonly [number, number])[]>> = ${lines(gaps, /\]\]\},/g)};
`);
console.log(`${OUT}: ${(readFileSync(OUT).length / 1024).toFixed(1)} KB`);
