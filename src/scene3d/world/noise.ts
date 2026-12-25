/** [MC] Ruido suave que se repite, con el que se manchan el asfalto, la piedra y el agua. Una sola textura para todo. */
import * as THREE from 'three';

let shared: THREE.DataTexture | null = null;
export const noiseTexture = (): THREE.DataTexture => (shared ??= bakeNoise());
function bakeNoise(size = 512, aniso = 8): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  const H = (x: number, y: number, s: number) => {
    let h = (x * 374761393 + y * 668265263 + s * 1274126177) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const value = (x: number, y: number, cells: number, s: number) => {
    const fx = x * cells;
    const fy = y * cells;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const u = fx - ix;
    const v = fy - iy;
    const a = u * u * (3 - 2 * u);
    const b = v * v * (3 - 2 * v);
    const w = (p: number) => ((p % cells) + cells) % cells;
    return (H(w(ix), w(iy), s) * (1 - a) + H(w(ix + 1), w(iy), s) * a) * (1 - b) + (H(w(ix), w(iy + 1), s) * (1 - a) + H(w(ix + 1), w(iy + 1), s) * a) * b;
  };
  const fbm = (x: number, y: number, c: number, s: number) => (value(x, y, c, s) * 0.5 + value(x, y, c * 2, s + 1) * 0.27 + value(x, y, c * 4, s + 2) * 0.15 + value(x, y, c * 8, s + 3) * 0.08);
  const C = 40;
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = i / size;
      const y = j / size;
      const k = (j * size + i) * 4;
      let d1 = 9;
      let d2 = 9;
      const cx = Math.floor(x * C);
      const cy = Math.floor(y * C);
      for (let q = -1; q <= 1; q++)
        for (let p = -1; p <= 1; p++) {
          const gx = cx + p;
          const gy = cy + q;
          const wx = (gx + C) % C;
          const wy = (gy + C) % C;
          const dx = gx + H(wx, wy, 7) - x * C;
          const dy = gy + H(wx, wy, 8) - y * C;
          const d = Math.hypot(dx, dy);
          if (d < d1) {
            d2 = d1;
            d1 = d;
          }
          else if (d < d2)
            d2 = d;
        }
      data[k] = 255 * (0.62 * H(i, j, 3) + 0.38 * value(x, y, 128, 11));
      data[k + 1] = 255 * Math.min(1, Math.max(0, (fbm(x, y, 6, 21) - 0.5) * 1.7 + 0.5));
      data[k + 2] = 255 * Math.min(1, (d2 - d1) * 1.5);
      data[k + 3] = 255 * Math.min(1, Math.max(0, (fbm(x, y, 10, 41) - 0.5) * 1.7 + 0.5));
    }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = aniso;
  t.needsUpdate = true;
  return t;
}
