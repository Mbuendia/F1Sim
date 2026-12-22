/** [AV5] Bandera de tela de verdad: una rejilla de puntos unida por hilos, cogida al palo, con peso, viento y aire. */
import * as THREE from 'three';
export class FlagCloth {
  readonly mesh: THREE.Mesh; private readonly p: Float32Array; private readonly q: Float32Array; private readonly hilos: [number, number, number][] = []; private reloj = 0; private resto = 0;
  constructor(readonly ancho: number, readonly alto: number, map: THREE.Texture | null, private readonly nx = 16, private readonly ny = 10) {
    const g = new THREE.PlaneGeometry(ancho, alto, nx, ny); this.p = new Float32Array(g.attributes.position.count * 3); this.q = new Float32Array(this.p.length);
    const id = (i: number, j: number) => j * (nx + 1) + i, dx = ancho / nx, dy = alto / ny;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      if (i < nx) this.hilos.push([id(i, j), id(i + 1, j), dx]); if (j < ny) this.hilos.push([id(i, j), id(i, j + 1), dy]);
      if (i < nx && j < ny) { const d = Math.hypot(dx, dy); this.hilos.push([id(i, j), id(i + 1, j + 1), d], [id(i + 1, j), id(i, j + 1), d]); }
      if (i < nx - 1) this.hilos.push([id(i, j), id(i + 2, j), dx * 2]);
    }
    this.mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide })); this.mesh.castShadow = true; this.mesh.frustumCulled = false;
  }
  /** Extiende la tela desde el palo (de `arriba` a `abajo`) hacia `vuelo`, quieta. */
  spread(arriba: THREE.Vector3, abajo: THREE.Vector3, vuelo: THREE.Vector3) {
    for (let j = 0; j <= this.ny; j++) for (let i = 0; i <= this.nx; i++) { const k = (j * (this.nx + 1) + i) * 3, a = arriba.clone().lerp(abajo, j / this.ny).addScaledVector(vuelo, i / this.nx * this.ancho * 0.96); this.p.set([a.x, a.y, a.z], k); }
    this.q.set(this.p); this.resto = 0;
  }
  step(dt: number, arriba: THREE.Vector3, abajo: THREE.Vector3, viento: THREE.Vector3) {
    const h = 1 / 120, { p, q, nx, ny } = this; this.resto = Math.min(0.1, this.resto + dt);
    const fijo = (j: number) => { const k = j * (nx + 1) * 3, t = j / ny; p[k] = arriba.x + (abajo.x - arriba.x) * t; p[k + 1] = arriba.y + (abajo.y - arriba.y) * t; p[k + 2] = arriba.z + (abajo.z - arriba.z) * t; };
    while (this.resto >= h) {
      this.resto -= h; this.reloj += h; const T = this.reloj;
      for (let j = 0; j <= ny; j++) for (let i = 1; i <= nx; i++) {
        const c = j * (nx + 1) + i, k = c * 3, l = (c - 1) * 3, m = (j < ny ? c + nx + 1 : c - nx - 1) * 3, s = j < ny ? 1 : -1;
        // El aire empuja según lo de cara que le da cada trozo de tela, con rachas que corren por ella.
        const ax = p[k] - p[l], ay = p[k + 1] - p[l + 1], az = p[k + 2] - p[l + 2], bx = (p[m] - p[k]) * s, by = (p[m + 1] - p[k + 1]) * s, bz = (p[m + 2] - p[k + 2]) * s;
        let nX = ay * bz - az * by, nY = az * bx - ax * bz, nZ = ax * by - ay * bx; const n = Math.hypot(nX, nY, nZ) || 1; nX /= n; nY /= n; nZ /= n;
        const r = 1 + 0.45 * Math.sin(T * 7.3 - i * 0.7 + j * 0.35) + 0.25 * Math.sin(T * 12.1 - i * 1.1 - j * 0.5), vx = (p[k] - q[k]) / h, vy = (p[k + 1] - q[k + 1]) / h, vz = (p[k + 2] - q[k + 2]) / h;
        const f = ((viento.x * r - vx) * nX + (viento.y + Math.sin(T * 9 - i) * 0.7 - vy) * nY + (viento.z * r - vz) * nZ) * 5.5;
        const x = p[k], y = p[k + 1], z = p[k + 2];
        p[k] += (x - q[k]) * 0.994 + (f * nX) * h * h; p[k + 1] += (y - q[k + 1]) * 0.994 + (f * nY - 6.5) * h * h; p[k + 2] += (z - q[k + 2]) * 0.994 + (f * nZ) * h * h; q[k] = x; q[k + 1] = y; q[k + 2] = z;
      }
      for (let j = 0; j <= ny; j++) fijo(j);
      for (let v = 0; v < 5; v++) for (const [a, b, l] of this.hilos) {
        const i = a * 3, j = b * 3, dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2], d = Math.hypot(dx, dy, dz) || 1e-6, fa = a % (nx + 1) === 0, fb = b % (nx + 1) === 0;
        if (fa && fb) continue; const e = (d - l) / d * (fa || fb ? 1 : 0.5); if (!fa) { p[i] += dx * e; p[i + 1] += dy * e; p[i + 2] += dz * e; } if (!fb) { p[j] -= dx * e; p[j + 1] -= dy * e; p[j + 2] -= dz * e; }
      }
    }
    for (let j = 0; j <= ny; j++) fijo(j);
    this.draw();
  }
  draw() { const a = this.mesh.geometry.attributes.position as THREE.BufferAttribute; (a.array as Float32Array).set(this.p); a.needsUpdate = true; this.mesh.geometry.computeVertexNormals(); }
}
