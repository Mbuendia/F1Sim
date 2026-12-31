// AV9 — Lo que comparten los tests de las texturas: la carrera montada en Node con el mundo de public/, y el color del suelo calculado
// con el mismo código que recibe la tarjeta gráfica (glsl.mjs).
import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { compile, preprocess } from './glsl.mjs';
import { graphicsCard } from './webgl.mjs';

/** Un navegador de mentira: tarjeta, imágenes y los archivos de `public/world/`. Lo demás (modelos) no llega. */
export function browser() {
  const card = graphicsCard().install(), doc = globalThis.document;
  doc.createElementNS = (_, tag) => { if (tag !== 'img') return doc.createElement(tag); const on = {}; return { width: 4, height: 4, style: {}, addEventListener(t, f) { on[t] = f; }, removeEventListener() {}, set src(_v) { setTimeout(() => on.load?.call(this), 0); } }; };
  globalThis.createImageBitmap = async () => ({ width: 8, height: 4, close() {} });
  globalThis.fetch = async u => { const s = String(u?.url ?? u), f = `public/${s.replace(/^\/[^/]+\//, '').split('?')[0]}`; if (!f.startsWith('public/world/') || !existsSync(f)) throw new Error(`sin red: ${s}`); return new Response(readFileSync(f)); };
  return card;
}
/** Hilos de mentira: calculan de verdad y apuntan lo que se les pide. `fail`: el hilo no arranca. */
export function fakeWorkers(bake, { fail = false } = {}) {
  const log = { made: 0, asked: [], stopped: 0, last: null };
  globalThis.Worker = class { constructor() { log.made++; log.last = this; } postMessage(m) { log.asked.push(m); setTimeout(() => { if (this.off) return; if (fail) this.onerror?.({ preventDefault() {}, message: 'sin hilo' }); else this.onmessage?.({ data: bake(m) }); }, 0); } terminate() { this.off = true; log.stopped++; } };
  return log;
}

const wrap = (i, n) => ((i % n) + n) % n;
/** Lee una textura como la tarjeta: con mezcla entre puntos vecinos. `get(x, y)` da el valor de un punto. */
const smooth = (w, h, get, edge) => ([u, v]) => { const x = u * w - 0.5, y = v * h - 0.5, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, at = (p, q) => (edge ? get(Math.min(w - 1, Math.max(0, p)), Math.min(h - 1, Math.max(0, q))) : get(wrap(p, w), wrap(q, h))); const A = at(i, j), B = at(i + 1, j), C = at(i, j + 1), D = at(i + 1, j + 1); return A.map((_, k) => (A[k] * (1 - a) + B[k] * a) * (1 - b) + (C[k] * (1 - a) + D[k] * a) * b); };
const bytes = (d, w, layer = 0, h = w) => (x, y) => { const k = ((layer * h + y) * w + x) * 4; return [d[k] / 255, d[k + 1] / 255, d[k + 2] / 255, d[k + 3] / 255]; };
const H = THREE.DataUtils.fromHalfFloat;

/** El color que pinta el suelo en un punto. `relief`: con las texturas (calidad media y alta) o sin ellas (baja). */
export function groundPainter(shader, own, baked, side) {
  const noise = own.uRuido.value.image, line = own.uLinea.value.image, dist = own.uDist.value.image, marks = own.uMarcas?.value.image, v = x => { const q = x.value; return q?.isColor ? [q.r, q.g, q.b] : q?.isVector4 ? [q.x, q.y, q.z, q.w] : q?.isVector3 ? [q.x, q.y, q.z] : q?.isVector2 ? [q.x, q.y] : q; };
  const tex = {
    uRuido: smooth(noise.width, noise.height, bytes(noise.data, noise.width)), uLinea: ([u]) => smooth(line.width, 1, x => [0, 1, 2, 3].map(k => H(line.data[x * 4 + k])))([u, 0.5]),
    uDist: smooth(dist.width, dist.height, (x, y) => [H(dist.data[y * dist.width + x]), 0, 0, 1], true),
  };
  const layers = baked ? Array.from({ length: baked.length / (side * side * 4) }, (_, k) => smooth(side, side, bytes(baked, side, k))) : [];
  const env = { texture2D: (t, uv) => t(uv), texture: (t, p) => t[Math.round(p[2])]([p[0], p[1]]), texelFetch: (t, [x, y]) => (x < 0 || y < 0 || x >= t.width || y >= t.height ? [0, 0, 0, 0] : [0, 1, 2, 3].map(k => t.data[(y * t.width + x) * 4 + k])),
    fwidth: x => (typeof x === 'number' ? 0.01 : x.map(() => 0.01)), dFdx: x => (typeof x === 'number' ? 0.01 : x.map((_, i) => (i ? 0 : 0.01))), dFdy: x => (typeof x === 'number' ? 0.01 : x.map((_, i) => (i === 2 ? 0.01 : 0))), ...tex, uRelieve: layers, uMarcas: marks };
  for (const [k, u] of Object.entries(own)) if (!(k in env)) env[k] = v(u);
  const build = relief => { const defs = relief ? { ASP_RELIEVE: '1' } : {}, head = preprocess((relief ? shader.RELIEF_HEAD : '').replace(/^\s*(uniform|varying|#define).*$/gm, ''), defs), body = preprocess(shader.groundColor(relief).replace('#include <color_fragment>', '').replace('//RELIEVE', shader.RELIEF), { ...defs, uSuelo: '1.0' }); return compile(head, body, env, ['vRoad', 'vAsp', 'cameraPosition', 'diffuseColor'], ['diffuseColor']); };
  const made = {};
  return (relief, { kind, s = 0, lat = 0, x, y, from = 25, base = [0.25, 0.25, 0.25] }) => (made[relief] ??= build(relief))({ vRoad: [s, lat, kind], vAsp: [x, 0, y], cameraPosition: [x, from, y], diffuseColor: [...base, 1] }).diffuseColor.slice(0, 3);
}
