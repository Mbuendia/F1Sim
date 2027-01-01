/**
 * [DC5] El humo de una avería: sale por detrás del coche desde que falla hasta que la grúa se lo lleva, cada vez menos. El de motor es
 * espeso; el de la caja, la parte eléctrica o la hidráulica, poco; sin combustible no hay. Solo mira el motivo del abandono, así que
 * también lo ven los invitados de una sala. Va con el reloj de la carrera: la repetición puede volver a verlo.
 */
import * as THREE from 'three';
import { RECOVERY_STEPS, recoverySec } from '../simulation/Recovery';
import type { CarState } from '../types/f1';
import { sunAt } from '../renderer/lighting';
import type { RaceScene3D } from './RaceScene3D';

/** Cuánto humo echa según lo que se haya roto (0: nada). */
export function smokeOf(reason?: string | null): number { return /FALLO MOTOR/.test(reason ?? '') ? 1 : /CAJA DE CAMBIOS|MGU-K|HIDRÁULICA/.test(reason ?? '') ? 0.3 : 0; }
/** Cuánto queda a los `sec` segundos de romperse: tres segundos a tope, y va a menos hasta que la grúa se lo lleva. */
export function smokeLeft(sec: number): number { return sec < 0 || sec > GONE ? 0 : Math.exp(-Math.max(0, sec - 3) / 8) * Math.min(1, (GONE - sec) / 2); }
const GONE = RECOVERY_STEPS.find(s => s.phase === 'levanta')!.until + 2;

/** Nubes por segundo de carrera en cada calidad, y lo que dura cada una (s). En un móvil, la mitad. */
const RATE = { alto: 16, medio: 10, bajo: 5 }, LIFE = 6, /** Coches con humo a la vez, y segundos que se guardan para la repetición. */ CARS = 3, KEEP = 20;
const view4 = new THREE.Vector4();
const VERT = `
attribute vec4 puff; attribute vec2 born; uniform float uT, uPx; varying float vA, vSeed;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() { float t = uT - born.x, u = t / ${LIFE.toFixed(1)}; vA = 0.0; vSeed = puff.x;
  if (t < 0.0 || u > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
  // Sube deprisa, se frena y se lo lleva el viento.
  float up = 2.6 * (1.0 - exp(-0.55 * t)) + 0.28 * t; vec3 p = position + vec3(puff.y * (1.0 - exp(-0.7 * t)) + 0.5 * t, up * (0.8 + 0.4 * puff.w), puff.z * (1.0 - exp(-0.7 * t)) + 0.22 * t);
  vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
  gl_PointSize = min(700.0, (0.7 + (1.7 + 1.5 * born.y) * (1.0 - exp(-0.6 * t))) * uPx / max(0.5, -mv.z));
  vA = smoothstep(0.0, 0.05, u) * pow(1.0 - u, 1.4) * (0.25 + 0.75 * born.y); }`;
const FRAG = `
uniform float uLight; varying float vA, vSeed;
#include <common>
#include <logdepthbuf_pars_fragment>
float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1)) + vSeed * 17.0) * 43758.5); }
float r(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main() { if (vA <= 0.0) discard;
  #include <logdepthbuf_fragment>
  vec2 q = gl_PointCoord * 2.0 - 1.0; float n = r(q * 2.0 + 3.0) * 0.6 + r(q * 4.5) * 0.4, a = smoothstep(1.0, 0.1, length(q) + (n - 0.5) * 0.8) * vA * 0.5;
  gl_FragColor = vec4(vec3(0.6, 0.61, 0.63) * uLight * (0.78 + 0.34 * n - q.y * 0.18), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a); }`;

export interface SmokeLayer {
  frame(f: { cars: readonly CarState[]; timeSec: number; clouds: number }): void;
  /** La repetición lo enseña como estaba en otro momento (segundo de carrera); null: ahora. */ seek(timeSec: number | null): void;
  readonly points: THREE.Points; /** Nubes echadas por cada coche, para las pruebas. */ readonly made: ReadonlyMap<number, number>; dispose(): void;
}

export function mountSmoke(o: { scene: RaceScene3D; circuitId: string; still: boolean; small: boolean; heightAt(x: number, y: number): number }): SmokeLayer {
  const WIDE = 9, room = Math.ceil(RATE.alto * KEEP * CARS), data = new THREE.InterleavedBuffer(new Float32Array(room * WIDE).fill(-1e6), WIDE), g = new THREE.BufferGeometry(); data.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(data, 3, 0)); g.setAttribute('puff', new THREE.InterleavedBufferAttribute(data, 4, 3)); g.setAttribute('born', new THREE.InterleavedBufferAttribute(data, 2, 7));
  const u = { uT: { value: 0 }, uPx: { value: 800 }, uLight: { value: 1 } }, m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const points = new THREE.Points(g, m), made = new Map<number, number>(); points.name = 'averia-humo'; points.frustumCulled = false; points.renderOrder = 6;
  points.onBeforeRender = (renderer, _scene, camera) => { u.uPx.value = renderer.getCurrentViewport(view4).w / 2 * (camera as THREE.PerspectiveCamera).projectionMatrix.elements[5]; };
  o.scene.addPreRace(points, true);
  /** `at`: cuándo salió la última nube de cada coche; `x`, `y`: dónde estaba. */
  const live = new Map<number, { from: number; at: number; x: number; y: number; n: number }>(); let next = 0, until = -1e9, now = 0, warm = 4, asked: number | null = null, was = false;
  const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  const put = (id: number, x: number, y: number, a: number, born: number, k: number) => {
    const s = live.get(id)!, j = s.n++, side = (hash(id, j) - 0.5) * 0.9, back = -1.7 - 0.5 * hash(j, id), px = x + Math.cos(a) * back - Math.sin(a) * side, py = y + Math.sin(a) * back + Math.cos(a) * side;
    data.array.set([px, o.heightAt(px, py) + 0.55, py, hash(id, j + 0.3), (hash(id, j + 0.5) - 0.5) * 2.2, (hash(id, j + 0.7) - 0.5) * 2.2, hash(id, j + 0.9), born, k], next * WIDE); data.addUpdateRange(next * WIDE, WIDE); data.needsUpdate = true;
    next = (next + 1) % room; until = Math.max(until, born + LIFE); made.set(id, s.n);
  };
  return {
    points, made,
    frame(f) {
      const jump = f.timeSec < now - 0.5 || f.timeSec > now + 60, before = jump ? f.timeSec : now; let whole = jump; now = f.timeSec; data.clearUpdateRanges();
      if (jump) { live.clear(); data.array.fill(-1e6); data.needsUpdate = true; until = -1e9; }
      const rate = RATE[o.scene.level] * (o.small ? 0.5 : 1);
      for (const c of f.cars) {
        const much = c.status === 'out' && c.isRetiredVisible && !c.isInPitLane ? smokeOf(c.dnfReason) : 0; if (!much) { if (live.has(c.id) && !c.isRetiredVisible) live.delete(c.id); continue; }
        let s = live.get(c.id);
        // Al empezar, o al cargar una partida a medias, lo que ya llevaba echado.
        if (!s) { if (live.size >= CARS) continue; const from = now - recoverySec(c.retireTimer); live.set(c.id, s = { from, at: Math.max(from, now - LIFE), x: c.worldX, y: c.worldY, n: 0 }); }
        if (o.still) { if (!s.n || Math.hypot(c.worldX - s.x, c.worldY - s.y) > 0.5) { if (s.n) { data.array.fill(-1e6); live.forEach(x => { x.n = 0; }); whole = true; } for (let i = 0; i < Math.round(rate * 1.5 * much) + 2; i++) put(c.id, c.worldX, c.worldY, c.worldAngle, -LIFE * (i + 0.5) / (rate * 1.5 * much + 2), much); s.x = c.worldX; s.y = c.worldY; } continue; }
        for (let wait = 1 / rate; s.at + wait <= now;) {
          s.at += wait; const left = smokeLeft(s.at - s.from); if (left <= 0) continue;
          // Entre un fotograma y el siguiente, por donde iba pasando.
          const k = now > before ? Math.min(1, Math.max(0, (now - s.at) / (now - before))) : 0; put(c.id, c.worldX + (s.x - c.worldX) * k, c.worldY + (s.y - c.worldY) * k, c.worldAngle, s.at, much * left);
        }
        s.x = c.worldX; s.y = c.worldY;
      }
      if (whole) data.clearUpdateRanges();
      // Recién montado, unos fotogramas a la vista: así se compila ya.
      if (warm > 0) warm--; points.visible = warm > 0 || (o.still ? live.size > 0 : until > now);
      if (points.visible) { const sun = sunAt({ circuitId: o.circuitId, raceTimeSec: now, cloudCover: f.clouds }); u.uLight.value = sun.mode === 'focos' ? 0.34 : 0.62 + 0.38 * (1 - f.clouds); }
      u.uT.value = o.still ? 0 : now; asked = null;
    },
    seek(t) { if (t !== null && asked === null) was = points.visible; else if (t === null) points.visible = was; asked = t; if (o.still) return; u.uT.value = t ?? now; if (t !== null) points.visible = made.size > 0; },
    dispose() { points.removeFromParent(); g.dispose(); m.dispose(); live.clear(); },
  };
}
