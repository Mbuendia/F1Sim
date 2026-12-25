/**
 * [MC1] Hungaroring: el valle en forma de cuenco. La gran grada nueva de la recta con su techo blanco, las lomas de girasol, maíz y
 * rastrojo con la gente sentada en la hierba, y arriba el pueblo de Mogyoród con su iglesia.
 */
import * as THREE from 'three';
import { barniz, propia } from './bigParts';
import { canopy } from './canopies';
import { bales, church, fields, strips } from './countryside';
import { beside, flags, massif, parking, signboards } from './extras';
import type { Site } from './sites';
import { grained, Workshop, type Part } from './workshop';

const LAP = 4381;

export function hungaroring(s: Site): Part {
  const w = new Workshop('hungaroring', s.sol, s.u, s.ground);
  w.mats.acero = propia(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.25, side: THREE.DoubleSide }), s.u, 0.4); w.mats.cristal = barniz({ vertexColors: true, roughness: 0.12, side: THREE.DoubleSide }, s.u, 0.1, 0.8); w.mats.luz = w.light(0.8, 3.6, '#fff0d8'); w.mats.teja = grained({ side: THREE.DoubleSide }, s.u, { grain: 1, night: 0.2 }); w.mats.cobre = grained({ side: THREE.DoubleSide }, s.u, { grain: 0.5, night: 0.2 });
  // La grada nueva: techo blanco de punta a punta, colgado de cerchas, con las cabinas de cristal detrás.
  canopy(w, s, 'principal', s.stands.filter(i => /^tribuna-principal-hun/.test(i.id)), { front: 22.5, back: 19.2, ahead: 5, behind: 6, bay: 8, sheet: '#f2f3f1', under: '#d9dcda', steel: '#eef0ee', fascia: '#eceeec', stripes: ['#477050', '#f4f4f0', '#c8102e'], boxes: ['#d5d9d8', '#b9bfc0'], above: true });
  // La iglesia del pueblo, en lo alto, y las parcelas de las lomas.
  church(w, s, { x: 190, y: -560, r: -Math.PI / 2 + 0.3, l: 27, w: 11.5, eave: 8.2, ridge: 14, tower: 21, wall: '#efe6cc', roof: '#8a4632', top: '#6d8f7c', cap: 'bulbo', side: 1 });
  const free = fields(w, s, strips(41, [-480, -480, 1960, 2090], 0.42, [250, 62], 9, (r, x, y) => (y < -300 && x < 900 ? null : r < 0.24 ? 'girasol' : r < 0.42 ? 'maiz' : r < 0.74 ? 'trigo' : null)), 78);
  bales(w, free.filter((q, i) => q.crop === 'trigo' && i % 5 === 0).slice(0, 190), ['#d8b866', '#cba958', '#dfc47a']);
  parking(w, s, [{ x: 330, y: 1390, r: 0.67, l: 230, w: 90 }, { x: 1180, y: 1500, r: -0.4, l: 200, w: 70 }, { x: 60, y: 900, r: 1.2, l: 200, w: 60 }], ['#e8e8e6', '#17191c', '#8d9499', '#b01e22', '#1f3f73', '#d9d9d4', '#6d6a58', '#efefec']);
  const tri = (cs: string[]) => (g: CanvasRenderingContext2D, W: number, H: number) => cs.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, i * H / 3, W, H / 3 + 1); });
  const row = [...beside(s, LAP, 420, 560, 14, 16, 1, 1.4, 11), ...beside(s, LAP, 420, 560, 14, 16, -1, 1.4, 11), ...beside(s, LAP, 1500, 1640, 20, 18, 1, 1.4, 11), ...beside(s, LAP, 3900, 4050, 18, 18, 1, 1.4, 11)];
  flags(w, 'hungria', row.filter((_, i) => i % 3 !== 2), [3.4, 2.2], 10.5, tri(['#cd2a3e', '#f6f4ee', '#436f4d'])); flags(w, 'finlandia', row.filter((_, i) => i % 3 === 2), [3.4, 2.2], 10.5, (g, W, H) => { g.fillStyle = '#f6f6f3'; g.fillRect(0, 0, W, H); g.fillStyle = '#1d3f85'; g.fillRect(W * 0.28, 0, W * 0.16, H); g.fillRect(0, H * 0.36, W, H * 0.28); });
  signboards(w, s, LAP, [[640, 1, 'HUNGARORING'], [1680, -1, 'MOGYORÓD'], [2700, 1, 'HUNGARORING'], [3560, -1, 'MAGYARORSZÁG']], { size: [9, 1.5], low: 1.9, off: 13, back: '#f4f4f0', ink: '#24422c', trim: '#c8102e' });
  // Las lomas de Gödöllő, bajas y con bosque, y al oeste las de Buda.
  const c = { cx: 740, cy: 800 };
  w.grupo.add(massif(s.u, { ...c, r: 8200, shape: [[-3.15, 210], [-2.7, 270], [-2.2, 180], [-1.6, 150], [-1.0, 190], [-0.4, 230], [0.2, 170], [0.8, 200], [1.4, 150], [2.0, 160], [2.6, 240], [3.15, 210]], rough: 30, broad: 2.4, seed: 5, tone: '#7d8b8a', haze: 0.62 }));
  w.grupo.add(massif(s.u, { ...c, r: 4600, shape: [[-3.15, 92], [-2.6, 110], [-2.0, 84], [-1.4, 104], [-0.8, 120], [-0.2, 92], [0.4, 108], [1.0, 88], [1.6, 100], [2.2, 78], [2.8, 104], [3.15, 92]], rough: 16, broad: 1.8, seed: 8, tone: '#5f6f44', haze: 0.36 }));
  return w.done();
}
