/**
 * [MC] Lo que descarga el mundo de cada circuito (public/world/): sus datos de OpenStreetMap, uno por circuito, y las hojas de
 * fachadas, plantas y público, comunes a todos. En el juego se cargan antes de montar (`loadWorld`); en las pruebas, sin
 * navegador, los datos se leen del disco y las texturas se quedan en un píxel.
 */
import * as THREE from 'three';
import type { QualityLevel } from '../../settings/quality';
import { SPONSORS } from '../sponsors';
import type { Wood } from './woods';
import { sponsorTexture } from '../sponsorArt';

type P = [number, number];
/** Un edificio: vía de OpenStreetMap, planta, superficie, tipo, altura, plantas, si la altura es conocida, color, nombre y uso. */
export interface Dato { o: string; p: P[]; a: number; t: string; h?: number; l: number; k: number; r?: string; c?: string; n?: string; u?: string; /** Base forzada: va sobre el túnel. */ z?: number }
export interface Datos { edificios: Dato[]; costa: P[][]; arboles: [number, number, number][]; calles: { k: string; w: number; p: P[] }[]; verde: P[][]; /** Vía de cada jardín, en el mismo orden. */ verdeId: string[]; agua: P[][]; /** Bosques enteros, con su tipo de hoja y sus claros (Monza, Suzuka, Interlagos y Spa). */ bosque?: Wood[]; /** Viaductos de monorraíl (Las Vegas). */ via?: P[][] }

/** Circuitos que ya tienen su mundo. El resto sigue como estaba hasta que llegue su tanda. */
export const WORLD_IDS: readonly string[] = ['monaco', 'marina-bay', 'baku', 'jeddah', 'las-vegas', 'melbourne', 'zandvoort', 'mexico-city', 'austin', 'montreal', 'barcelona', 'yas-marina', 'monza', 'suzuka', 'miami', 'interlagos', 'spa', 'hungaroring', 'bahrain', 'shanghai', 'silverstone', 'lusail', 'spielberg'];
const RURAL = ['monza', 'suzuka', 'miami', 'interlagos', 'spa', 'hungaroring', 'bahrain', 'shanghai', 'silverstone', 'lusail', 'spielberg'];
export const hasWorld = (id: string): boolean => WORLD_IDS.includes(id);

const FACADES = ['a', 'b', 'c'] as const;
export const COMMON_FILES: readonly string[] = [...FACADES.map(k => `world/fachadas-${k}.webp`), 'world/plantas.webp', 'world/personas.webp'];
export const ownFiles = (id: string): string[] => [`world/${id}.json`];

const texts = new Map<string, string>();
/** Los datos de un circuito. Cada llamada da una copia: quien monta los retoca. */
export function worldData(id: string): Datos {
  let text = texts.get(id);
  if (text === undefined && import.meta.env.SSR) {
    // Pruebas en Node: sin importar node:fs, que no existe en el navegador.
    const fs = (globalThis as unknown as { process: { getBuiltinModule(id: 'fs'): { readFileSync(path: string, enc: 'utf8'): string } } }).process.getBuiltinModule('fs');
    text = fs.readFileSync(`public/world/${id}.json`, 'utf8');
    texts.set(id, text);
  }
  if (text === undefined) throw new Error(`Faltan los datos del mundo de ${id}`);
  const data = JSON.parse(text) as Datos;
  // En el campo, una casa sin plantas en el mapa no tiene cuatro (lo que se supone en la ciudad): las que le tocan por su tamaño.
  if (RURAL.includes(id)) for (const b of data.edificios) if (b.l === 4 && b.h === undefined && !b.k) { b.l = b.a < 90 ? 1 : 2; if (b.a < 90 && b.t === 'yes') b.t = 'shed'; else if (id === 'miami' && b.t === 'yes' && b.p[0][1] > 236) b.t = 'commercial'; }
  return data;
}

export interface WorldTextures { fachadas: Record<typeof FACADES[number], THREE.DataArrayTexture>; plantas: THREE.Texture; personas: THREE.Texture }
const PIECES = 32;
const pixel = (): WorldTextures => {
  const sheet = () => { const t = new THREE.DataArrayTexture(new Uint8Array(4 * PIECES).fill(200), 1, 1, PIECES); t.needsUpdate = true; return t; };
  const dot = () => { const t = new THREE.DataTexture(new Uint8Array([200, 200, 200, 255]), 1, 1); t.needsUpdate = true; return t; };
  return { fachadas: { a: sheet(), b: sheet(), c: sheet() }, plantas: dot(), personas: dot() };
};
let textures: WorldTextures | null = null;
let loading: Promise<void> | null = null;
/** Las fachadas ya subidas a la tarjeta sueltan su copia (72 MB en calidad alta); la siguiente escena las vuelve a leer. */
export function dropWorldCopies(uploaded: (t: THREE.Texture) => boolean): boolean {
  const sheets = textures ? Object.values(textures.fachadas) : [];
  if (!loading || !sheets.length || !sheets.every(uploaded)) return false;
  for (const t of sheets) t.image.data = null;
  loading = null;
  return true;
}
export const worldTextures = (): WorldTextures => (textures ??= pixel());

/** Las 32 piezas de una hoja de 8×4 como capas de una textura (así las vecinas no se mezclan al alejarse). */
async function sheetLayers(url: string, side: number, again: boolean): Promise<THREE.DataArrayTexture> {
  const image = await createImageBitmap(await (await fetchOk(url, again)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const cell = image.width / 8, canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  const g = canvas.getContext('2d', { willReadFrequently: true })!, out = new Uint8Array(side * side * 4 * PIECES);
  g.imageSmoothingQuality = 'high';
  for (let i = 0; i < PIECES; i++) {
    g.clearRect(0, 0, side, side);
    g.drawImage(image, (i % 8) * cell, Math.floor(i / 8) * cell, cell, cell, 0, 0, side, side);
    out.set(g.getImageData(0, 0, side, side).data, i * side * side * 4);
  }
  image.close();
  const t = new THREE.DataArrayTexture(out, side, side, PIECES);
  t.format = THREE.RGBAFormat;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}
/** Pide un archivo. Si falta, el servidor contesta con la portada del juego y un 200: tampoco vale. Al repetir, sin lo que guarde el navegador. */
async function fetchOk(url: string, again: boolean): Promise<Response> {
  const r = await fetch(url, again ? { cache: 'reload' } : undefined);
  if (!r.ok || /text\/html/i.test(r.headers.get('content-type') ?? '')) throw new Error(`${url}: ${r.ok ? 'no es el archivo' : r.status}`);
  return r;
}
const TRIES = 3, PAUSE_MS = 700;
/** Hasta tres intentos por archivo, con una pausa corta entre ellos. */
async function insist<T>(job: (again: boolean) => Promise<T>): Promise<T> {
  for (let i = 1; ; i++) {
    try { return await job(i > 1); } catch (error) { if (i >= TRIES) throw error; }
    await new Promise(resolve => setTimeout(resolve, PAUSE_MS));
  }
}
async function atlas(url: string, again: boolean): Promise<THREE.Texture> {
  // Una imagen no puede saltarse lo que guarde el navegador: al repetir, primero se renueva.
  if (again) await fetchOk(url, true);
  const t = await new THREE.TextureLoader().loadAsync(url);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

/** Descarga lo que hace falta para montar el mundo de un circuito. Lo común se descarga una vez, y más pequeño si la calidad es menor. */
export async function loadWorld(id: string, base: string, level: QualityLevel): Promise<void> {
  const data = texts.has(id) ? Promise.resolve() : insist(async again => { texts.set(id, await (await fetchOk(`${base}world/${id}.json`, again)).text()); });
  const side = level === 'alto' ? 512 : level === 'medio' ? 256 : 128;
  loading ??= Promise.all([...FACADES.map(k => insist(again => sheetLayers(`${base}world/fachadas-${k}.webp`, k === 'c' ? side / 2 : side, again))),
    insist(again => atlas(`${base}world/plantas.webp`, again)), insist(again => atlas(`${base}world/personas.webp`, again))])
    .then(([a, b, c, plantas, personas]) => { textures = { fachadas: { a, b, c } as WorldTextures['fachadas'], plantas, personas }; })
    .catch(error => { loading = null; throw error; });
  await Promise.all([data, loading]);
}

/** Los anuncios del juego (sus patrocinadores de parodia). Sin navegador, ninguno. */
export const worldSigns = (): THREE.Texture[] => (typeof document === 'undefined' ? [] : SPONSORS.map(sponsorTexture));
