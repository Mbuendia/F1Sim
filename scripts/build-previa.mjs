#!/usr/bin/env node
// [GP5] Último paso del paquete de la previa: poda las pistas de animación que no se mueven, comprime las mallas de los
// .glb que dejan scripts/blender/previa.py (invitados) y los scripts de scripts/blender/previa-gp5/ (mono.py y persona.py
// modelan los personajes estudiados, exportar.py los deja listos para el juego y cosas.py hace las cosas de la parrilla)
// con EXT_meshopt_compression, como los demás modelos, y escribe en cada archivo de dónde sale y qué se cambió.
// Uso: node scripts/build-previa.mjs <carpeta con los .glb de Blender>   → public/previa/
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compressGlb, parseGlb, writeGlb } from './compress-models.mjs';

const ROCKETBOX = {
  author: 'Microsoft Rocketbox (https://github.com/microsoft/Microsoft-Rocketbox)',
  license: 'MIT (https://github.com/microsoft/Microsoft-Rocketbox/blob/master/LICENSE)',
  source: 'https://github.com/microsoft/Microsoft-Rocketbox',
};
const CHANGES = 'Modificado para F1Sim (previa de la carrera): malla reducida a unos 3.600 a 4.500 triángulos, texturas a 256 px en WebP y animaciones de Rocketbox pasadas a la postura de este personaje, sin avance, cortadas y a 10 fotogramas por segundo, con nombres del juego (quieto, andar, hablar, animar, foto).';
const STUDIED = 'Modificado para F1Sim (previa de la carrera, estudios de personajes de GP5): ropa modelada en Blender sobre el cuerpo de Rocketbox y horneada con el cuerpo en una sola textura WebP (más una máscara de 256 px con las zonas que el juego pinta con los colores del equipo), cabeza y pelo de Rocketbox, malla reducida, y animaciones de Rocketbox pasadas a este personaje, sin avance, cortadas y a 10 fotogramas por segundo, con las manos y los brazos fijos donde sujetan algo.';
const EXTRAS = {
  piloto: { title: 'Piloto con el mono puesto', changes: `${STUDIED} Mono de carreras con parches de patrocinadores de parodia, gorra y botas. [AV4] También sale en el podio: con las animaciones de Rocketbox de saludar, aplaudir y celebrar.` },
  'piloto-chaleco': { title: 'Piloto con el mono bajado y el chaleco', changes: `${STUDIED} Mono atado a la cintura, camiseta ignífuga y chaleco de refrigeración.` },
  mecanico: { title: 'Mecánico del equipo (sin casco)', changes: `${STUDIED} Chaqueta del equipo, camiseta y cascos de radio.` },
  ingeniero: { title: 'Ingeniero de pista', changes: `${STUDIED} Camisa del equipo, cascos de radio sobre las orejas, acreditación y tableta en la mano.` },
  rubia: { title: 'Entrevistadora de televisión', changes: `${STUDIED} Micro de mano con el cubo de la cadena y posturas de entrevista al piloto y al ingeniero.` },
  canoso: { title: 'Entrevistador de televisión (canoso)', changes: `${STUDIED} Micro de mano con el cubo de la cadena y posturas de entrevista al piloto y al ingeniero.` },
  camara: { title: 'Cámara de televisión', changes: `${STUDIED} Cámara de hombro modelada en Blender, sujeta con las dos manos.` },
};

/**
 * Quita de las animaciones las pistas que no se mueven de la postura de reposo del hueso (Blender las exporta todas para
 * no perder las posturas fijas, como el brazo que sujeta la cámara) y rehace el BIN solo con lo que se usa.
 */
export function pruneAnimations(buf) {
  const { json, bin } = parseGlb(buf);
  const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const floats = acc => {
    const view = json.bufferViews[acc.bufferView], n = { SCALAR: 1, VEC3: 3, VEC4: 4 }[acc.type];
    const stride = view.byteStride ?? n * 4, base = (view.byteOffset ?? 0) + (acc.byteOffset ?? 0), out = [];
    for (let i = 0; i < acc.count; i++) for (let c = 0; c < n; c++) out.push(dv.getFloat32(base + i * stride + c * 4, true));
    return { out, n };
  };
  const REST = { translation: [0, 0, 0], rotation: [0, 0, 0, 1], scale: [1, 1, 1] };
  const moves = (channel, sampler) => {
    const path = channel.target.path;
    if (!REST[path] || sampler.interpolation === 'CUBICSPLINE') return true;
    const rest = json.nodes[channel.target.node][path] ?? REST[path];
    const { out, n } = floats(json.accessors[sampler.output]);
    for (let i = 0; i < out.length; i += n) {
      if (path === 'rotation') {
        const dot = out[i] * rest[0] + out[i + 1] * rest[1] + out[i + 2] * rest[2] + out[i + 3] * rest[3];
        if (1 - Math.abs(dot) > 1e-6) return true;
      } else if (rest.some((r, c) => Math.abs(out[i + c] - r) > 1e-4 * Math.max(1, Math.abs(r)))) return true;
    }
    return false;
  };
  for (const anim of json.animations ?? []) {
    anim.channels = anim.channels.filter(ch => moves(ch, anim.samplers[ch.sampler]));
    const used = [...new Set(anim.channels.map(ch => ch.sampler))];
    const map = new Map(used.map((s, i) => [s, i]));
    anim.samplers = used.map(s => anim.samplers[s]);
    for (const ch of anim.channels) ch.sampler = map.get(ch.sampler);
  }
  // Accesores y vistas en uso, renumerados.
  const accUsed = new Set();
  for (const mesh of json.meshes ?? []) for (const prim of mesh.primitives) {
    Object.values(prim.attributes).forEach(i => accUsed.add(i));
    for (const target of prim.targets ?? []) Object.values(target).forEach(i => accUsed.add(i));
    if (prim.indices !== undefined) accUsed.add(prim.indices);
  }
  for (const skin of json.skins ?? []) if (skin.inverseBindMatrices !== undefined) accUsed.add(skin.inverseBindMatrices);
  for (const anim of json.animations ?? []) for (const s of anim.samplers) { accUsed.add(s.input); accUsed.add(s.output); }
  const accMap = new Map([...accUsed].sort((a, b) => a - b).map((a, i) => [a, i]));
  const viewUsed = new Set([...accMap.keys()].map(a => json.accessors[a].bufferView).filter(v => v !== undefined));
  for (const image of json.images ?? []) if (image.bufferView !== undefined) viewUsed.add(image.bufferView);
  const parts = [], viewMap = new Map(), views = [];
  let offset = 0;
  for (const v of [...viewUsed].sort((a, b) => a - b)) {
    const view = json.bufferViews[v], data = bin.subarray(view.byteOffset ?? 0, (view.byteOffset ?? 0) + view.byteLength);
    const padded = (data.length + 3) & ~3;
    viewMap.set(v, views.length); views.push({ ...view, buffer: 0, byteOffset: offset });
    parts.push(data, Buffer.alloc(padded - data.length)); offset += padded;
  }
  json.accessors = [...accMap.keys()].map(a => ({ ...json.accessors[a], bufferView: viewMap.get(json.accessors[a].bufferView) }));
  json.bufferViews = views;
  json.buffers = [{ byteLength: offset }];
  const remap = i => accMap.get(i);
  for (const mesh of json.meshes ?? []) for (const prim of mesh.primitives) {
    for (const k of Object.keys(prim.attributes)) prim.attributes[k] = remap(prim.attributes[k]);
    for (const target of prim.targets ?? []) for (const k of Object.keys(target)) target[k] = remap(target[k]);
    if (prim.indices !== undefined) prim.indices = remap(prim.indices);
  }
  for (const skin of json.skins ?? []) if (skin.inverseBindMatrices !== undefined) skin.inverseBindMatrices = remap(skin.inverseBindMatrices);
  for (const anim of json.animations ?? []) for (const s of anim.samplers) { s.input = remap(s.input); s.output = remap(s.output); }
  for (const image of json.images ?? []) if (image.bufferView !== undefined) image.bufferView = viewMap.get(image.bufferView);
  return writeGlb(json, Buffer.concat(parts));
}

/**
 * Pesos del esqueleto a 8 bits y coordenadas de textura (si van de 0 a 1) a 16 bits, normalizados (glTF base, sin
 * extensiones): la mitad de bytes por vértice en las personas. Lo que queda sin usar lo quita `pruneAnimations`.
 */
export function quantizeSkin(buf) {
  const { json, bin } = parseGlb(buf);
  const dv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const extra = [];
  let offset = (bin.length + 3) & ~3;
  const read = acc => {
    const view = json.bufferViews[acc.bufferView], n = { VEC2: 2, VEC4: 4 }[acc.type];
    const stride = view.byteStride ?? n * 4, base = (view.byteOffset ?? 0) + (acc.byteOffset ?? 0);
    return Array.from({ length: acc.count }, (_, i) => Array.from({ length: n }, (_, c) => dv.getFloat32(base + i * stride + c * 4, true)));
  };
  const add = (data, acc, componentType) => {
    const padded = (data.length + 3) & ~3;
    json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: data.length, target: 34962 });
    extra.push(data, Buffer.alloc(padded - data.length)); offset += padded;
    json.accessors.push({ bufferView: json.bufferViews.length - 1, componentType, normalized: true, count: acc.count, type: acc.type });
    return json.accessors.length - 1;
  };
  const done = new Map();
  for (const mesh of json.meshes ?? []) for (const prim of mesh.primitives) for (const [semantic, index] of Object.entries(prim.attributes)) {
    const acc = json.accessors[index];
    if (acc.componentType !== 5126 || acc.sparse) continue;
    if (done.has(index)) { prim.attributes[semantic] = done.get(index); continue; }
    if (semantic.startsWith('WEIGHTS_')) {
      const out = Buffer.alloc(acc.count * 4);
      read(acc).forEach((w, i) => {
        const sum = w.reduce((s, x) => s + Math.max(0, x), 0) || 1;
        const q = w.map(x => Math.round((Math.max(0, x) / sum) * 255));
        const big = q.indexOf(Math.max(...q)); q[big] += 255 - q.reduce((s, x) => s + x, 0);
        q.forEach((x, c) => out.writeUInt8(Math.max(0, Math.min(255, x)), i * 4 + c));
      });
      done.set(index, prim.attributes[semantic] = add(out, acc, 5121));
    } else if (semantic.startsWith('TEXCOORD_')) {
      const uv = read(acc);
      if (!uv.every(p => p.every(x => x >= -1e-6 && x <= 1 + 1e-6))) continue;
      const out = Buffer.alloc(acc.count * 4);
      uv.forEach((p, i) => p.forEach((x, c) => out.writeUInt16LE(Math.round(Math.max(0, Math.min(1, x)) * 65535), i * 4 + c * 2)));
      done.set(index, prim.attributes[semantic] = add(out, acc, 5123));
    }
  }
  const padBin = Buffer.concat([bin, Buffer.alloc(((bin.length + 3) & ~3) - bin.length)]);
  return writeGlb(json, Buffer.concat([padBin, ...extra]));
}

/** Lo que hace este paso con cada .glb antes de escribir su procedencia. */
export async function packPreRaceGlb(raw) {
  return compressGlb(pruneAnimations(quantizeSkin(raw)));
}

function extrasOf(name) {
  if (name === 'parrilla') return { title: 'Cosas de la parrilla y de los boxes', author: 'F1Sim', changes: 'Modelado en Blender (scripts/blender/previa-gp5/cosas.py): mantas de las cuatro ruedas con su rótulo y su caja de control, aire acondicionado con su tubo, generador, carro de ruedas de repuesto, pistola de ruedas, botella de nitrógeno, carro del ingeniero con pantallas, paraguas, cartel del piloto, cordón del equipo, carro de herramientas, soporte de ruedas, pantalla del box y figura del público.' };
  const known = EXTRAS[name];
  return { title: known?.title ?? `Invitado de la parrilla (${name})`, ...ROCKETBOX, changes: known?.changes ?? CHANGES };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const from = process.argv[2];
  if (!from) { console.error('Uso: node scripts/build-previa.mjs <carpeta con los .glb>'); process.exit(1); }
  const to = 'public/previa';
  mkdirSync(to, { recursive: true });
  for (const file of readdirSync(from).filter(f => f.endsWith('.glb')).sort()) {
    const name = file.replace(/\.glb$/, '');
    const raw = readFileSync(join(from, file));
    const packed = await packPreRaceGlb(raw);
    const { json, bin } = parseGlb(packed);
    json.asset.extras = extrasOf(name);
    const out = writeGlb(json, bin);
    writeFileSync(join(to, file), out);
    console.log(`${file}: ${Math.round(raw.length / 1024)} KB → ${Math.round(out.length / 1024)} KB`);
  }
}
