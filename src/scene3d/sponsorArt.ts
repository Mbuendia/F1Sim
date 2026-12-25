import * as THREE from 'three';
import { SPONSOR_COLORS, type Sponsor } from './sponsors';

const sponsorTextures = new Map<Sponsor, THREE.CanvasTexture>();
/** Panel del patrocinador para las TecPro: su nombre sobre su color, que se repite a lo largo de la barrera. */
export function sponsorTexture(name: Sponsor): THREE.CanvasTexture {
  let tex = sponsorTextures.get(name);
  if (tex) return tex;
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  const { bg, fg } = SPONSOR_COLORS[name];
  ctx.fillStyle = bg; ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(0, 0, 512, 6); ctx.fillRect(0, 90, 512, 6);
  ctx.fillStyle = fg; ctx.font = "800 58px 'Barlow Condensed', 'Arial Black', sans-serif"; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(name.toUpperCase(), 256, 52, 480);
  tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  sponsorTextures.set(name, tex);
  return tex;
}
