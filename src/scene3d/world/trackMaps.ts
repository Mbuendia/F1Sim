/** [MC] Dos texturas que el asfalto lee para saber dónde está: qué pasa a lo largo de la vuelta y a qué distancia queda el borde de la pista. */
import * as THREE from 'three';

export interface TP {
  x: number;
  y: number;
  angle: number;
  idealLineOffset?: number;
  speedLimitFactor?: number;
  rubberGrip?: number;
}
/** Lo que cambia a lo largo de la vuelta, en 2.048 tramos: R trazada (−1 a 1), G frenada, B goma, A aceleración. Sale del motor. */
export function lineData(points: readonly TP[], lap: number, laps = 12): Float32Array {
  const N = 2048;
  const d = new Float32Array(N * 4);
  const n = points.length;
  const step = lap / N;
  const v = new Float32Array(N);
  const cap = new Float32Array(N);
  const at = (i: number) => points[Math.floor(((i % N) + N) % N / N * n)];
  for (let i = 0; i < N; i++) {
    let turn = 0;
    const w = Math.max(1, Math.round(9 / step));
    for (let k = -w; k < w; k++) {
      const a = at(i + k).angle;
      const b = at(i + k + 1).angle;
      turn += Math.atan2(Math.sin(b - a), Math.cos(b - a));
    }
    const curv = Math.abs(turn) / (2 * w * step);
    cap[i] = Math.min(92, Math.sqrt(34 / Math.max(curv, 1e-4)));
  }
  v.set(cap);
  for (let r = 0; r < 2; r++) {
    for (let i = 0; i < N; i++) {
      const p = v[(i + N - 1) % N];
      v[i] = Math.min(v[i], Math.sqrt(p * p + 2 * Math.max(2.5, 13 - p * 0.13) * step));
    }
    for (let i = N - 1; i >= 0; i--) {
      const q = v[(i + 1) % N];
      v[i] = Math.min(v[i], Math.sqrt(q * q + 2 * 42 * step));
    }
  }
  for (let i = 0; i < N; i++) {
    const p = at(i);
    const a = (v[(i + 1) % N] ** 2 - v[i] ** 2) / (2 * step);
    d[i * 4] = p.idealLineOffset ?? 0;
    d[i * 4 + 1] = Math.min(1, Math.max(0, -a / 38));
    d[i * 4 + 2] = Math.min(1, 0.35 + 0.05 * laps + (p.rubberGrip ?? 0) * 0.5);
    d[i * 4 + 3] = Math.min(1, Math.max(0, (a - 4) / 9)) * (v[i] < 62 ? 1 : 0.3);
  }
  const smooth = (c: number, w: number) => {
    const o = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      let s = 0;
      for (let k = -w; k <= w; k++)
        s += d[(((i + k) % N) + N) % N * 4 + c];
      o[i] = s / (2 * w + 1);
    }
    for (let i = 0; i < N; i++)
      d[i * 4 + c] = o[i];
  };
  smooth(1, Math.round(12 / step));
  smooth(3, Math.round(15 / step));
  smooth(0, 2);
  return d;
}
/** Lo mismo, como textura. */
export function lineTexture(d: Float32Array): THREE.DataTexture {
  const N = d.length / 4;
  const half = new Uint16Array(N * 4);
  for (let i = 0; i < half.length; i++)
    half[i] = THREE.DataUtils.toHalfFloat(d[i]);
  const t = new THREE.DataTexture(half, N, 1, THREE.RGBAFormat, THREE.HalfFloatType);
  t.wrapS = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
/** Mapa de distancia al eje con signo (izquierda +), en ±64 m: para las franjas del césped, el borde pisado y la grava. */
export function distanceMap(points: readonly TP[], cell = 2): {
  texture: THREE.DataTexture;
  box: THREE.Vector4;
} {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of points) {
    x0 = Math.min(x0, p.x);
    x1 = Math.max(x1, p.x);
    y0 = Math.min(y0, p.y);
    y1 = Math.max(y1, p.y);
  }
  x0 -= 80;
  y0 -= 80;
  x1 += 80;
  y1 += 80;
  const c = Math.max(cell, Math.max(x1 - x0, y1 - y0) / 2048);
  const W = Math.ceil((x1 - x0) / c);
  const H = Math.ceil((y1 - y0) / c);
  const best = new Float32Array(W * H).fill(64);
  const sign = new Int8Array(W * H).fill(1);
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const L2 = dx * dx + dy * dy || 1e-6;
    const r = 64;
    for (let gy = Math.max(0, Math.floor((Math.min(a.y, b.y) - r - y0) / c)); gy <= Math.min(H - 1, Math.floor((Math.max(a.y, b.y) + r - y0) / c)); gy++)
      for (let gx = Math.max(0, Math.floor((Math.min(a.x, b.x) - r - x0) / c)); gx <= Math.min(W - 1, Math.floor((Math.max(a.x, b.x) + r - x0) / c)); gx++) {
        const px = x0 + (gx + 0.5) * c;
        const py = y0 + (gy + 0.5) * c;
        const u = Math.min(1, Math.max(0, ((px - a.x) * dx + (py - a.y) * dy) / L2));
        const d = Math.hypot(px - a.x - dx * u, py - a.y - dy * u);
        const k = gy * W + gx;
        if (d < best[k]) {
          best[k] = d;
          sign[k] = dx * (py - a.y) - dy * (px - a.x) >= 0 ? 1 : -1;
        }
      }
  }
  const data = new Uint16Array(W * H);
  for (let k = 0; k < data.length; k++)
    data[k] = THREE.DataUtils.toHalfFloat(best[k] * sign[k]);
  const texture = new THREE.DataTexture(data, W, H, THREE.RedFormat, THREE.HalfFloatType);
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.unpackAlignment = 1;
  texture.needsUpdate = true;
  return { texture, box: new THREE.Vector4(x0, y0, 1 / (W * c), 1 / (H * c)) };
}
