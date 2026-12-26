// [TL4, 19/11/2026] Pintura proyectada: la librea dibujada (data/liveryArt.ts) se pinta en dos lienzos de cada costado y
// uno de arriba, y la carrocería los lee según su posición en el coche (attribute carPos, que deja paintZones). Así las
// líneas finas y los cambios de color salen rectos, sin depender de los triángulos del modelo.
import * as THREE from 'three';
import type { ArtShape, FinishShape, LiveryArt } from '../data/liveryArt';
import { EMBLEMS, LOGOS } from './logos';

/** Medidas del coche que necesita la proyección (las deja paintZones en root.userData.carFrame). */
export interface CarFrame { x0: number; x1: number; xr: number; xf: number; top: number; half: number }

const SIDE_W = 2048, SIDE_H = 512, TOP_H = 512;
type LiveryTextures = { sideR: THREE.Texture; sideL: THREE.Texture; top: THREE.Texture; finish?: { sideR: THREE.Texture; sideL: THREE.Texture; top: THREE.Texture } };
const cache = new Map<string, LiveryTextures>();
/** Los lienzos de una sola escena. La carrera lleva los suyos: suelta la copia en cuanto están en la tarjeta (RaceScene3D) y, solo en el móvil, van a la mitad (su pantalla no da para más). */
export interface LiveryStore { textures: Map<string, LiveryTextures>; half: boolean }

const luminance = (hex: string) => {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
};

function drawShapes(ctx: CanvasRenderingContext2D, shapes: ArtShape[], X: (u: number) => number, Y: (y: number) => number, pxU: number, pxY: number, under: string, frame: CarFrame) {
  const base = frame.xf - frame.xr;
  for (const s of shapes) {
    if ('clip' in s) {
      // [MD18] El dibujo de una zona, recortado a ella.
      ctx.save(); ctx.beginPath(); s.clip.forEach(([u, y], i) => (i ? ctx.lineTo(X(u), Y(y)) : ctx.moveTo(X(u), Y(y)))); ctx.closePath(); ctx.clip();
      drawShapes(ctx, s.shapes, X, Y, pxU, pxY, under, frame);
      ctx.restore();
    } else if ('poly' in s) {
      ctx.fillStyle = s.color; ctx.beginPath(); s.poly.forEach(([u, y], i) => (i ? ctx.lineTo(X(u), Y(y)) : ctx.moveTo(X(u), Y(y)))); ctx.closePath(); ctx.fill();
    } else if ('line' in s) {
      ctx.strokeStyle = s.color; ctx.lineWidth = Math.max(1.5, s.width * pxY); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.beginPath(); s.line.forEach(([u, y], i) => (i ? ctx.lineTo(X(u), Y(y)) : ctx.moveTo(X(u), Y(y)))); ctx.stroke();
    } else if ('fade' in s) {
      const [u0, u1, y0, y1] = s.fade;
      const g = ctx.createLinearGradient(X(u0), 0, X(u1), 0);
      g.addColorStop(0, s.color); g.addColorStop(1, s.color + '00');
      ctx.fillStyle = g; ctx.fillRect(Math.min(X(u0), X(u1)), Y(y1), Math.abs(X(u1) - X(u0)), Y(y0) - Y(y1));
    } else {
      const w = s.w * pxU * base / base, h = s.h * pxY;
      const cx = X(s.at[0]), cy = Y(s.at[1]);
      ctx.save(); ctx.translate(cx - w / 2, cy - h / 2);
      if ('text' in s) {
        ctx.fillStyle = s.color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        let size = h; ctx.font = `${s.italic ? 'italic ' : ''}900 ${size}px "Arial Black", "Barlow", sans-serif`;
        const tw = ctx.measureText(s.text).width; ctx.translate(w / 2, h / 2 + h * 0.04); ctx.scale(Math.min(1.6, w / Math.max(1, tw)), 1);
        ctx.fillText(s.text, 0, 0);
      } else {
        const draw = 'logo' in s ? LOGOS[s.logo] : EMBLEMS[s.emblem];
        if (draw) draw(ctx, w, h, luminance(under) < 0.45);
        else if ('logo' in s) {
          // [TL5] Patrocinador sin logotipo dibujado (los que firma la gestión): su nombre, en letra clara u oscura.
          ctx.fillStyle = luminance(under) < 0.45 ? '#ffffff' : '#141414'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.font = `900 ${h * 0.8}px "Arial Black", "Barlow", sans-serif`;
          const tw = ctx.measureText(s.logo).width; ctx.translate(w / 2, h / 2); ctx.scale(Math.min(1.4, w / Math.max(1, tw)), 1); ctx.fillText(s.logo, 0, 0);
        }
      }
      ctx.restore();
    }
  }
}

/** Color que hay debajo de un logotipo (para que elija letra clara u oscura): el de la forma que lo contiene. */
function colorUnder(art: LiveryArt, u: number, y: number): string {
  let c = art.base;
  for (const s of art.side) {
    if (!('poly' in s)) continue;
    let inside = false; const p = s.poly;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      if ((p[i][1] > y) !== (p[j][1] > y) && u < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) inside = !inside;
    }
    if (inside) c = s.color;
  }
  return c;
}

function sideCanvas(art: LiveryArt, f: CarFrame, mirror: boolean): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = SIDE_W; c.height = SIDE_H;
  const ctx = c.getContext('2d')!;
  const len = f.x1 - f.x0, base = f.xf - f.xr;
  const nx = (u: number) => (f.xr + u * base - f.x0) / len;
  const X = (u: number) => (mirror ? 1 - nx(u) : nx(u)) * SIDE_W;
  const Y = (y: number) => (1 - y / f.top) * SIDE_H;
  ctx.fillStyle = art.base; ctx.fillRect(0, 0, SIDE_W, SIDE_H);
  const shapes = art.side.filter(s => !('logo' in s || 'emblem' in s || 'text' in s));
  drawShapes(ctx, shapes, X, Y, SIDE_W / len, SIDE_H / f.top, art.base, f);
  // Logotipos: en su sitio, pero sin reflejar (se leen bien desde los dos lados).
  for (const s of art.side) {
    if ('clip' in s || !('at' in s)) continue;
    drawShapes(ctx, [s], X, Y, SIDE_W / len, SIDE_H / f.top, colorUnder(art, s.at[0], s.at[1]), f);
  }
  return c;
}

function topCanvas(art: LiveryArt, f: CarFrame): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = SIDE_W; c.height = TOP_H;
  const ctx = c.getContext('2d')!;
  const len = f.x1 - f.x0, base = f.xf - f.xr;
  const X = (u: number) => (f.xr + u * base - f.x0) / len * SIDE_W;
  ctx.fillStyle = art.topBase ?? art.base; ctx.fillRect(0, 0, SIDE_W, TOP_H);
  for (const sign of [1, -1]) {
    const Z = (z: number) => (0.5 - (sign * z) / (2 * f.half)) * TOP_H;
    drawShapes(ctx, art.top, X, Z, SIDE_W / len, TOP_H / (2 * f.half), art.base, f);
  }
  return c;
}

/** [MD18] Lienzo de acabados: rugosidad en rojo, metal en verde, carbono en azul; transparente = el material del modelo. */
function finishCanvas(shapes: FinishShape[], f: CarFrame, view: 'right' | 'left' | 'top'): HTMLCanvasElement {
  const H = view === 'top' ? TOP_H : SIDE_H;
  const c = document.createElement('canvas'); c.width = SIDE_W; c.height = H;
  const ctx = c.getContext('2d')!;
  const len = f.x1 - f.x0, base = f.xf - f.xr;
  const nx = (u: number) => (f.xr + u * base - f.x0) / len;
  const X = (u: number) => (view === 'left' ? 1 - nx(u) : nx(u)) * SIDE_W;
  const paint = (Y: (y: number) => number) => {
    for (const s of shapes) {
      ctx.fillStyle = `rgb(${Math.round(s.roughness * 255)}, ${Math.round(s.metalness * 255)}, ${Math.round(s.carbon * 255)})`;
      ctx.beginPath(); s.poly.forEach(([u, y], i) => (i ? ctx.lineTo(X(u), Y(y)) : ctx.moveTo(X(u), Y(y)))); ctx.closePath(); ctx.fill();
    }
  };
  if (view === 'top') for (const sign of [1, -1]) paint(z => (0.5 - (sign * z) / (2 * f.half)) * TOP_H);
  else paint(y => (1 - y / f.top) * SIDE_H);
  return c;
}

function dataTexture(c: HTMLCanvasElement): THREE.Texture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

/** [MD18] Materiales hechos en Blender: el entorno de estudio (reflejos del cromado y del brillo) y la sarga de carbono. */
let envTexture: THREE.Texture | null = null, carbonTexture: THREE.Texture | null = null;
function finishMaps(): { env: THREE.Texture; carbon: THREE.Texture } {
  const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  if (!envTexture) {
    envTexture = new THREE.TextureLoader().load(`${base}estetica/estudio-entorno.webp`);
    envTexture.mapping = THREE.EquirectangularReflectionMapping; envTexture.colorSpace = THREE.SRGBColorSpace;
  }
  if (!carbonTexture) {
    carbonTexture = new THREE.TextureLoader().load(`${base}estetica/carbono-sarga.webp`);
    carbonTexture.wrapS = carbonTexture.wrapT = THREE.RepeatWrapping; carbonTexture.colorSpace = THREE.SRGBColorSpace; carbonTexture.anisotropy = 8;
  }
  return { env: envTexture, carbon: carbonTexture };
}

/** [MD18] Entorno de estudio hecho en Blender, para los materiales de tu coche y de sus piezas estéticas. */
export function studioEnvironment(): THREE.Texture { return finishMaps().env; }
/** [MD18] La sarga de carbono hecha en Blender. */
export function carbonWeave(): THREE.Texture { return finishMaps().carbon; }

function texture(c: HTMLCanvasElement): THREE.Texture {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

function halved(c: HTMLCanvasElement): HTMLCanvasElement {
  const h = document.createElement('canvas'); h.width = c.width / 2; h.height = c.height / 2;
  h.getContext('2d')!.drawImage(c, 0, 0, h.width, h.height); c.width = c.height = 0;
  return h;
}

/** Lienzos de una librea para un coche (se guardan: los comparten los coches del mismo equipo). */
export function liveryTextures(key: string, art: LiveryArt, f: CarFrame, own?: LiveryStore) {
  const kept = own?.textures ?? cache;
  const k = `${key}|${f.x0.toFixed(2)}|${f.x1.toFixed(2)}|${f.top.toFixed(2)}`;
  let t = kept.get(k);
  if (!t) {
    t = { sideR: texture(sideCanvas(art, f, false)), sideL: texture(sideCanvas(art, f, true)), top: texture(topCanvas(art, f)) };
    // [MD18] Con acabados, sus lienzos (proyectados igual que el dibujo).
    if (art.finish) t.finish = { sideR: dataTexture(finishCanvas(art.finish.side, f, 'right')), sideL: dataTexture(finishCanvas(art.finish.side, f, 'left')), top: dataTexture(finishCanvas(art.finish.top, f, 'top')) };
    if (own) for (const x of [t.sideR, t.sideL, t.top, ...(t.finish ? [t.finish.sideR, t.finish.sideL, t.finish.top] : [])]) { if (own.half) x.image = halved(x.image as HTMLCanvasElement); x.userData.once = true; }
    kept.set(k, t);
  }
  return t;
}

/**
 * [PW4, 10/12/2026] La marca del editor de livery (maqueta pw4-color): el mismo lienzo del coche con lo que no cambia
 * oscurecido y un contorno azul alrededor de lo que cambia. La máscara es el dibujo del coche en blanco (lo que cambia) y
 * negro (lo demás), proyectada igual que él, así que los bordes coinciden.
 */
const MARK_GLOW = '#5aa9ff', MARK_SHADE = 'rgba(6, 9, 14, 0.74)', MARK_RING = 13;
let marked: { key: string; tex: LiveryTextures } | null = null;

/** La máscara como transparencia: blanco, a plena luz; negro, fuera. */
function litAlpha(mask: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = mask.width; c.height = mask.height;
  const img = mask.getContext('2d')!.getImageData(0, 0, mask.width, mask.height), d = img.data;
  for (let i = 0; i < d.length; i += 4) { d[i + 3] = d[i]; d[i] = d[i + 1] = d[i + 2] = 255; }
  c.getContext('2d')!.putImageData(img, 0, 0);
  return c;
}

function markedCanvas(normal: HTMLCanvasElement, mask: HTMLCanvasElement): HTMLCanvasElement {
  const w = normal.width, h = normal.height, lit = litAlpha(mask);
  const layer = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const; };
  const [out, ctx] = layer();
  ctx.drawImage(normal, 0, 0);
  // Lo que no cambia, sin color y oscurecido: así un color oscuro que cambia sigue destacando por su tono.
  const [grey, g] = layer();
  g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'destination-out'; g.drawImage(lit, 0, 0);
  ctx.globalCompositeOperation = 'saturation'; ctx.drawImage(grey, 0, 0); ctx.globalCompositeOperation = 'source-over';
  const [shade, s] = layer();
  s.fillStyle = MARK_SHADE; s.fillRect(0, 0, w, h);
  s.globalCompositeOperation = 'destination-out'; s.drawImage(lit, 0, 0);
  ctx.drawImage(shade, 0, 0);
  // El contorno: lo que cambia, ensanchado unos píxeles hacia fuera, en azul y sin su interior.
  const [ring, r] = layer();
  for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; r.drawImage(lit, Math.cos(a) * MARK_RING, Math.sin(a) * MARK_RING); }
  r.globalCompositeOperation = 'source-in'; r.fillStyle = MARK_GLOW; r.fillRect(0, 0, w, h);
  r.globalCompositeOperation = 'destination-out'; r.drawImage(lit, 0, 0);
  ctx.drawImage(ring, 0, 0);
  return out;
}

/** [PW4] Lienzos de la marca de una livery (se guarda solo la última: cambia con cada color). */
export function highlightTextures(artKey: string, art: LiveryArt, key: string, mask: LiveryArt, f: CarFrame): LiveryTextures {
  const k = `${artKey}|${key}|${f.x0.toFixed(2)}|${f.x1.toFixed(2)}|${f.top.toFixed(2)}`;
  if (marked?.key === k) return marked.tex;
  const normal = liveryTextures(artKey, art, f);
  const image = (t: THREE.Texture) => t.image as HTMLCanvasElement;
  const tex: LiveryTextures = {
    sideR: texture(markedCanvas(image(normal.sideR), sideCanvas(mask, f, false))),
    sideL: texture(markedCanvas(image(normal.sideL), sideCanvas(mask, f, true))),
    top: texture(markedCanvas(image(normal.top), topCanvas(mask, f))),
    ...(normal.finish ? { finish: normal.finish } : {}),
  };
  if (marked) for (const t of [marked.tex.sideR, marked.tex.sideL, marked.tex.top]) t.dispose();
  marked = { key: k, tex };
  return tex;
}

/** Material de carrocería que lee la librea proyectada. */
export function projectedMaterial(src: THREE.Material, tex: LiveryTextures, f: CarFrame): THREE.Material {
  const m = (src as THREE.MeshStandardMaterial).clone();
  m.name = src.name;
  m.color = new THREE.Color('#ffffff');
  const frame = new THREE.Vector4(f.x0, f.x1 - f.x0, f.top, f.half);
  const fin = tex.finish;
  // [MD18] Acabados: el entorno de estudio hecho en Blender da los reflejos del cromado y del brillo.
  if (fin) { m.envMap = finishMaps().env; m.envMapIntensity = 1; }
  m.onBeforeCompile = shader => {
    if (fin) {
      shader.uniforms.lvFinR = { value: fin.sideR }; shader.uniforms.lvFinL = { value: fin.sideL }; shader.uniforms.lvFinT = { value: fin.top };
      shader.uniforms.lvCarbon = { value: finishMaps().carbon };
    }
    shader.uniforms.lvSideR = { value: tex.sideR };
    shader.uniforms.lvSideL = { value: tex.sideL };
    shader.uniforms.lvTop = { value: tex.top };
    shader.uniforms.lvFrame = { value: frame };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 carPos;\nattribute vec3 carNormal;\nvarying vec3 vCarPos;\nvarying vec3 vCarN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCarPos = carPos;\nvCarN = carNormal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D lvSideR;\nuniform sampler2D lvSideL;\nuniform sampler2D lvTop;\nuniform vec4 lvFrame;\nvarying vec3 vCarPos;\nvarying vec3 vCarN;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 lvN = normalize(vCarN);
        vec3 lvA = abs(lvN);
        float lvU = (vCarPos.x - lvFrame.x) / lvFrame.y;
        float lvV = clamp(vCarPos.y / lvFrame.z, 0.0, 1.0);
        vec4 lvS = vCarPos.z >= 0.0 ? texture2D(lvSideR, vec2(lvU, lvV)) : texture2D(lvSideL, vec2(1.0 - lvU, lvV));
        vec4 lvT = texture2D(lvTop, vec2(lvU, 0.5 + vCarPos.z / (2.0 * lvFrame.w)));
        float lvWs = pow(lvA.z, 4.0) + 0.6 * pow(lvA.x, 4.0);
        float lvWt = pow(lvA.y, 16.0);
        diffuseColor.rgb *= (lvS.rgb * lvWs + lvT.rgb * lvWt) / max(lvWs + lvWt, 1e-4);`);
    if (fin) {
      // [MD18] El acabado de cada zona: rugosidad y metal, y la sarga de carbono a la vista (proyectada en tres planos).
      shader.fragmentShader = shader.fragmentShader
        .replace('uniform vec4 lvFrame;', 'uniform vec4 lvFrame;\nuniform sampler2D lvFinR;\nuniform sampler2D lvFinL;\nuniform sampler2D lvFinT;\nuniform sampler2D lvCarbon;')
        .replace("diffuseColor.rgb *= (lvS.rgb * lvWs + lvT.rgb * lvWt) / max(lvWs + lvWt, 1e-4);", "diffuseColor.rgb *= (lvS.rgb * lvWs + lvT.rgb * lvWt) / max(lvWs + lvWt, 1e-4);\n        vec4 lvFS = vCarPos.z >= 0.0 ? texture2D(lvFinR, vec2(lvU, lvV)) : texture2D(lvFinL, vec2(1.0 - lvU, lvV));\n        vec4 lvFT = texture2D(lvFinT, vec2(lvU, 0.5 + vCarPos.z / (2.0 * lvFrame.w)));\n        vec4 lvF = (lvFS * lvWs + lvFT * lvWt) / max(lvWs + lvWt, 1e-4);\n        vec3 lvTw = pow(lvA, vec3(4.0)); lvTw /= max(lvTw.x + lvTw.y + lvTw.z, 1e-4);\n        vec3 lvCarbonRGB = texture2D(lvCarbon, vCarPos.zy * 9.0).rgb * lvTw.x + texture2D(lvCarbon, vCarPos.xz * 9.0).rgb * lvTw.y + texture2D(lvCarbon, vCarPos.xy * 9.0).rgb * lvTw.z;\n        diffuseColor.rgb = mix(diffuseColor.rgb, lvCarbonRGB, lvF.b * lvF.a);")
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, lvF.r, lvF.a);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, lvF.g, lvF.a);');
    }
  };
  m.customProgramCacheKey = () => (fin ? 'livery-proyectada-acabados' : 'livery-proyectada');
  return m;
}
