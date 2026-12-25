/**
 * [LU5, 09/12/2026] Farolas de noche de la escena 3D, hechas en código con las medidas del modelo de Blender (lampSpecs.ts;
 * sin .glb nuevo: los modelos están en su límite de PF8). Todas las de un circuito en 3 llamadas de dibujo: cuerpos
 * (instanciados, con color por vértice), caras encendidas (instanciadas) y brillo de las cabezas (puntos del tamaño de
 * verdad: 1,4 m en la urbana y 0,9 m por foco en la torre). Sin halo grande ni conos en el aire (decisión del usuario en el
 * grill del Sprint 18). La luz que dejan en el suelo es continua, sin huecos (lampGround.ts; el usuario lo pide al revisar
 * LU5 y LU6): sustituye a los charcos sueltos de antes. De día, sin brillo, sin luz en el suelo y con la cabeza apagada.
 * Marco de cada farola: +X hacia la pista, +Y arriba y +Z de lado.
 */
import * as THREE from 'three';
import type { TrackDefinition } from '../data/barcelonaTrack';
import { HEAD_OFFSET, LAMP_COLOR, LAMP_SPECS, lampFacing, type LampPlace, type LampStyle } from './lampSpecs';
import { GROUND_LIGHT, GROUND_STRENGTH, buildGroundLight, clearGroundLight, groundTexture, type GroundLight } from './lampGround';

const W = (x: number, y: number, z = 0) => new THREE.Vector3(x, z, y);
const UP = new THREE.Vector3(0, 1, 0);
const COLORS = {
  hormigon: '#7c7a76', aceroUrbana: '#3b3f45', aceroTorre: '#8d9299', carcasa: '#16181b',
  luzUrbana: '#ffe2b8', luzTorre: '#eef4ff', caraUrbana: '#d8c8a8', caraTorre: '#c4ccd8',
};

/** Pieza con color por vértice, sin índices ni uv: así se juntan acero y hormigón en una sola malla. */
function tint(g: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const geo = g.index ? g.toNonIndexed() : g;
  const c = new THREE.Color(color), n = geo.attributes.position.count, arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  geo.deleteAttribute('uv');
  return geo;
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) {
    if (!parts.every(p => p.attributes[name])) continue;
    const size = parts[0].attributes[name].itemSize, arr = new Float32Array(parts.reduce((s, p) => s + p.attributes[name].count, 0) * size);
    let at = 0;
    for (const p of parts) { arr.set(p.attributes[name].array as ArrayLike<number>, at); at += p.attributes[name].count * size; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  return out;
}

/** Caja de (largo hacia la pista, alto, ancho) con su centro en (x, y, z), girada `tilt` sobre el eje de lado. */
function box(sx: number, sy: number, sz: number, x: number, y: number, z: number, color: string, tilt = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(sx, sy, sz);
  if (tilt) g.rotateZ(tilt);
  g.translate(x, y, z);
  return tint(g, color);
}

function cylinder(rTop: number, rBottom: number, h: number, y0: number, sides: number, color: string): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rTop, rBottom, h, sides);
  g.translate(0, y0 + h / 2, 0);
  return tint(g, color);
}

/** Geometría de un estilo en el marco de la farola: cuerpo, caras encendidas y dónde va el brillo (lo mide el test). */
export function lampGeometry(style: LampStyle): { body: THREE.BufferGeometry; faces: THREE.BufferGeometry; glows: THREE.Vector3[] } {
  if (style === 'urbana') {
    const s = LAMP_SPECS.urbana, H = s.poleHeight, steel = COLORS.aceroUrbana;
    // Brazo: sale vertical de lo alto del mástil y se curva hasta quedar casi horizontal sobre la pista (como en Blender).
    const curve = new THREE.CubicBezierCurve3(new THREE.Vector3(0, H - 0.4, 0), new THREE.Vector3(0, H + 0.45, 0),
      new THREE.Vector3(s.armReach * 0.42, H + s.armRise + 0.08, 0), new THREE.Vector3(s.armReach, H + s.armRise, 0));
    const hx = HEAD_OFFSET.urbana.out, hz = H + s.armRise - 0.02, tilt = 5 * Math.PI / 180;
    const body = merge([
      box(s.plinth, 0.6, s.plinth, 0, 0.3, 0, COLORS.hormigon),
      cylinder(s.poleTopRadius, s.poleBaseRadius, H, 0, 10, steel),
      tint(new THREE.TubeGeometry(curve, 14, 0.05, 6), steel),
      box(s.headLength, s.headThickness, s.headWidth, hx, hz, 0, steel, tilt),
    ]);
    const faces = merge([box(s.headLength * 0.82, 0.012, s.headWidth * 0.78, hx, hz - s.headThickness / 2 - 0.004, 0, COLORS.luzUrbana, tilt)]);
    return { body, faces, glows: [new THREE.Vector3(hx, HEAD_OFFSET.urbana.up, 0)] };
  }
  const s = LAMP_SPECS.torre, H = s.mastHeight, steel = COLORS.aceroTorre, Wd = s.headWidth;
  const tilt = -(90 - s.tiltDeg) * Math.PI / 180;   // la cara, hacia la pista y hacia abajo
  const parts = [
    cylinder(s.plinth / 2 * 0.85, s.plinth / 2, 0.8, 0, 16, COLORS.hormigon),
    cylinder(s.mastTopRadius, s.mastBaseRadius, H, 0, 8, steel),
    box(0.12, 0.1, Wd, 0.25, H - 0.15, 0, steel), box(0.12, 0.1, Wd, 0.25, H + 0.75, 0, steel),
    box(0.1, 1.05, 0.1, 0.25, H + 0.3, -Wd / 2, steel), box(0.1, 1.05, 0.1, 0.25, H + 0.3, Wd / 2, steel),
    box(0.9, 0.05, Wd + 0.3, 0.05, H - 0.75, 0, steel), box(0.04, 0.04, Wd + 0.3, -0.38, H - 0.2, 0, steel),
  ];
  const faceParts: THREE.BufferGeometry[] = [], glows: THREE.Vector3[] = [];
  const out = s.lampDepth / 2 + 0.006, nx = Math.cos(tilt), ny = Math.sin(tilt);
  for (let r = 0; r < s.rows; r++) for (let c = 0; c < s.cols; c++) {
    const z = -Wd / 2 + Wd / s.cols * (c + 0.5), y = H + 0.05 + r * 0.62, x = 0.48;
    parts.push(box(s.lampDepth, s.lampHeight, s.lampWidth, x, y, z, COLORS.carcasa, tilt));
    faceParts.push(box(0.01, s.lampHeight * 0.84, s.lampWidth * 0.86, x + nx * out, y + ny * out, z, COLORS.luzTorre, tilt));
    glows.push(new THREE.Vector3(x + nx * (out + 0.05), y + ny * (out + 0.05), z));
  }
  return { body: merge(parts), faces: merge(faceParts), glows };
}

/** Brillo de las cabezas: puntos con el tamaño de verdad en metros (y 2 píxeles como mínimo, para verlas de lejos). */
function glowMaterial(color: string, size: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { size: { value: size }, viewport: { value: 900 }, minPx: { value: 2 }, color: { value: new THREE.Color(color) } },
    vertexShader: `uniform float size; uniform float viewport; uniform float minPx;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = max(minPx, size * projectionMatrix[1][1] * 0.5 * viewport / max(0.1, -mv.z)); }`,
    fragmentShader: `uniform vec3 color;
      void main() { float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard;
        float a = 0.25 * pow(1.0 - r, 2.0) + 0.3 * smoothstep(0.4, 0.0, r); gl_FragColor = vec4(color, a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  });
}

export class NightLights {
  readonly group = new THREE.Group();
  private readonly lit: THREE.MeshStandardMaterial;
  private readonly glow: THREE.ShaderMaterial;
  /** Luz que dejan en el suelo, continua por toda la pista y el pit lane (sin pista, ninguna). */
  readonly ground: GroundLight | null;
  private readonly groundMap: THREE.DataTexture | null;
  /** Cámaras de televisión y las torres (por su número) que se esconden mientras están en antena: las que cruzan su imagen. */
  shots: { x: number; y: number; hide: number[] }[] = [];
  private shot = -1;
  private readonly frames: THREE.Matrix4[];
  private readonly spots: Float32Array;

  /** `lit`: las farolas que alumbran el suelo, si son más que las que se dibujan (las que tapaban una cámara de televisión). */
  constructor(pieces: LampPlace[], readonly style: LampStyle, track?: TrackDefinition | null, lit: LampPlace[] = pieces) {
    this.group.name = 'farolas';
    const geo = lampGeometry(style), n = pieces.length, urban = style === 'urbana';
    const frames = pieces.map(p => new THREE.Matrix4().compose(W(p.x, p.y, p.z ?? 0), new THREE.Quaternion().setFromAxisAngle(UP, -lampFacing(p)), new THREE.Vector3(1, 1, 1)));
    const instanced = (name: string, g: THREE.BufferGeometry, material: THREE.Material, matrices: THREE.Matrix4[]) => {
      const mesh = new THREE.InstancedMesh(g, material, matrices.length);
      matrices.forEach((m, k) => mesh.setMatrixAt(k, m));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.name = name;
      this.group.add(mesh);
      return mesh;
    };
    this.frames = frames;
    const body = instanced('farolas:cuerpo', geo.body, new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.6 }), frames);
    body.receiveShadow = true;
    this.lit = new THREE.MeshStandardMaterial({ color: '#1d1f22', emissive: urban ? COLORS.caraUrbana : COLORS.caraTorre, emissiveIntensity: 0, roughness: 0.3 });
    instanced('farolas:luz', geo.faces, this.lit, frames);
    this.ground = track ? buildGroundLight(track, lit, style) : null;
    this.groundMap = this.ground ? groundTexture(this.ground) : null;
    // Brillo: un punto por cabeza (la urbana) o por foco (la torre), ya en su sitio del mundo.
    const pos = new Float32Array(n * geo.glows.length * 3), v = new THREE.Vector3();
    frames.forEach((m, k) => geo.glows.forEach((g, j) => { v.copy(g).applyMatrix4(m); pos.set([v.x, v.y, v.z], (k * geo.glows.length + j) * 3); }));
    this.spots = pos.slice();
    const points = new THREE.BufferGeometry();
    points.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.glow = glowMaterial(urban ? COLORS.luzUrbana : COLORS.luzTorre, LAMP_SPECS[style].glow);
    const glow = new THREE.Points(points, this.glow);
    glow.name = 'farolas:brillo';
    glow.renderOrder = 6;
    this.group.add(glow);
    this.setNight(false);
  }

  /** La cámara desde la que se mira: si es una de televisión, sin las torres que se le cruzan; si no, todas en su sitio. */
  onAir(x: number, y: number): void {
    const i = this.shots.findIndex(s => Math.abs(s.x - x) < 0.5 && Math.abs(s.y - y) < 0.5);
    if (i === this.shot) return;
    const back = this.shots[this.shot]?.hide ?? [], gone = this.shots[i]?.hide ?? [], none = new THREE.Matrix4().makeScale(0, 0, 0);
    this.shot = i;
    const glow = (this.group.getObjectByName('farolas:brillo') as THREE.Points).geometry.getAttribute('position') as THREE.BufferAttribute, each = this.spots.length / Math.max(1, this.frames.length);
    for (const name of ['farolas:cuerpo', 'farolas:luz']) {
      const mesh = this.group.getObjectByName(name) as THREE.InstancedMesh;
      for (const k of back) mesh.setMatrixAt(k, this.frames[k]);
      for (const k of gone) mesh.setMatrixAt(k, none);
      mesh.instanceMatrix.needsUpdate = true;
    }
    for (const k of back) for (let j = k * each; j < (k + 1) * each; j++) (glow.array as Float32Array)[j] = this.spots[j];
    for (const k of gone) for (let j = k * each; j < (k + 1) * each; j += 3) (glow.array as Float32Array)[j + 1] = -1e4;
    glow.needsUpdate = true;
  }

  /** De noche, cabeza encendida, brillo y luz en el suelo; de día, todo apagado (el cuerpo se sigue viendo). */
  setNight(night: boolean): void {
    // La cara encendida queda por debajo del umbral del resplandor de calidad alta (0,82; su color, apagado a propósito):
    // más fuerte, hacía bolas blancas en las torres. Lo que brilla de más es el punto pequeño de cada cabeza.
    this.lit.emissiveIntensity = night ? 1 : 0;
    const glow = this.group.getObjectByName('farolas:brillo');
    if (glow) glow.visible = night;
    const g = this.ground;
    if (night && g && this.groundMap) {
      GROUND_LIGHT.lampMap.value = this.groundMap;
      GROUND_LIGHT.lampBox.value.set(g.x0, g.y0, 1 / (g.width * g.cell), 1 / (g.height * g.cell));
      GROUND_LIGHT.lampColor.value.set(LAMP_COLOR[this.style]);
      GROUND_LIGHT.lampTop.value = g.top;
      GROUND_LIGHT.lampStrength.value = GROUND_STRENGTH[this.style];
    } else GROUND_LIGHT.lampStrength.value = 0;
  }

  /** Alto del lienzo en píxeles: con él, el brillo mide lo mismo en metros a cualquier tamaño de pantalla. */
  setViewport(heightPx: number): void { this.glow.uniforms.viewport.value = heightPx; }

  dispose(): void {
    if (GROUND_LIGHT.lampMap.value === this.groundMap) clearGroundLight();
    this.groundMap?.dispose();
    this.group.traverse(o => {
      const m = o as THREE.Mesh;
      if (!m.geometry) return;
      m.geometry.dispose();
      for (const mat of ([] as THREE.Material[]).concat(m.material)) { (mat as THREE.MeshBasicMaterial).map?.dispose(); mat.dispose(); }
    });
  }
}
