/**
 * [MC] Los barrios que el mapa no trae: la ciudad sigue más allá de los datos con las alturas, las parcelas y el rumbo de calles de
 * cada sitio (villas blancas en Yeda, casas de una planta y hoteles en Las Vegas, el centro de rascacielos de Melbourne…).
 */
import type { Dato } from './data';
import { CAMPUS } from './paved';
import { dice, Field, noise, within, type P, type Q } from './workshop';

const rect = (x: number, y: number, h: number, l: number, w: number): P[] => { const c = Math.cos(h), s = Math.sin(h); return ([[-l, -w], [l, -w], [l, w], [-l, w]] as P[]).map(([p, q]) => [x + p / 2 * c - q / 2 * s, y + p / 2 * s + q / 2 * c]); };
/** Edificios del mapa que aquí se levantan aparte, con su forma de verdad. */
export const OWN: Record<string, RegExp> = {
  baku: /Qız Qalası|Hökumət Evi|Xalçası Muzeyi|Crescent Hotel/, jeddah: /Concert Zone/, 'las-vegas': /^Sphere$|Eiffel Tower|Paris Balloon|Arc de Triomphe|The Campanile/, melbourne: /^$/, zandvoort: /^$/,
  'mexico-city': /Palacio de los Deportes|^Tridente$|^Metro (Ciudad|Puebla)/, austin: /Germania/, montreal: /^Biosphère$|Pavillon du Canada|^way\/26698931$/, barcelona: /VIP Rooftop/, 'yas-marina': /^W Abu Dhabi|^way\/139010069$/,
  monza: /Vecchie rimesse|^Podio$/, spa: /l'Eau Rouge$|Ancienne douane|Hôtel de la Source/, suzuka: /^(Q[12]|S|V[12]|VIP|G|A1|B[12]|C|E|D5|D１～D4|ロッキーコースター|西コントロールタワー)$/, interlagos: /^way\/(138433083|13854232[2-6])$/, miami: /^relation\/2278785$/,
  hungaroring: /^$/, bahrain: /Sakhir Tower/, shanghai: /^$/, silverstone: /^way\/(227332429|227342443|360603862)$/, lusail: /^way\/(1316236404|1316739891)$/, spielberg: /^way\/19(4684176|3996994)$/,
};
/** Si un edificio del mapa se levanta aparte: por su nombre o por su vía. Los que no tienen nombre se quedan. */
export const ownBuilding = (id: string, b: Pick<Dato, 'n' | 'o'>): boolean => OWN[id].test(b.n || '-') || OWN[id].test(b.o);
/** La línea 9 del metro de México, por su viaducto. */
export const METRO_LINE: P[] = [[-900, -20], [-368, -57], [-196, -66], [-52, -91], [60, -107], [139, -112], [227, -111], [273, -104], [337, -95], [561, -57], [713, -30], [876, -2], [1055, 30], [1242, 62], [1428, 95], [1649, 134], [1813, 162], [1946, 184], [2012, 187], [2085, 171], [2179, 118], [2313, -2], [2429, -138], [2581, -374], [2737, -612], [2858, -788]];
const along = (p: readonly P[], r: number): [number, number, number][] => p.flatMap((a, i) => { const b = p[i + 1]; if (!b) return []; const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / r); return Array.from({ length: n }, (_, k) => [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n, r] as [number, number, number]); });

export interface Town { blocks: Dato[]; streets: { w: number; p: P[] }[]; gardens: P[][]; trees: Q[] }
/** Lo que ocupan los monumentos propios: ahí no va ninguna casa (x, y, radio). */
const TAKEN: Record<string, [number, number, number][]> = {
  baku: [[758, 2394, 34], [796, 2399, 34], [834, 2404, 34], [2222, 542, 40], [2267, 540, 42], [2312, 538, 40], [722, 1688, 18], [39, 2684, 112], [-28, 3507, 22]], jeddah: [[406, 1690, 42]], 'las-vegas': [[1645, 1286, 34], [1077, 930, 26], [1741, 1235, 11], [644, 1211, 9], [-2229, -197, 32], [3560, 1620, 105]], melbourne: [[1189, -633, 48], [792, -1640, 18]],
  'mexico-city': [[-114, 311, 92], [1430, 570, 74], ...along(METRO_LINE, 16)], austin: [[704, 1234, 11], [666, 1212, 20], [620, 1186, 40]], montreal: [[-864, 1800, 150], [87, 223, 44], [524, 1192, 44], [508, 1281, 24]], barcelona: [[1017, 736, 11]], 'yas-marina': [[470, 2222, 96]], zandvoort: [[-164, 2316, 30], [-568, 2328, 15]], spielberg: [[834, 293, 17]], silverstone: [[60, -640, 24]], hungaroring: [[190, -560, 22]],
};
export const taken = (id: string, p: readonly P[]): boolean => (TAKEN[id] ?? []).some(([x, y, r]) => within(p, x, y) || p.some((a, i) => { const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / l / l)); return Math.hypot(a[0] + (b[0] - a[0]) * t - x, a[1] + (b[1] - a[1]) * t - y) < r; }));

export function districts(id: string, axis: readonly Q[], water: readonly P[][], real: readonly Dato[], coast: readonly P[][], half: number): Town {
  const out: Dato[] = [], streets: { w: number; p: P[] }[] = [], cells = new Set<string>();
  for (const b of real) for (const [x, y] of b.p) cells.add(`${Math.floor(x / 45)},${Math.floor(y / 45)}`);
  const built = (x: number, y: number) => { const i = Math.floor(x / 45), j = Math.floor(y / 45); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (cells.has(`${i + a},${j + b}`)) return true; return false; };
  // Distancia a la pista en una rejilla de 12 m: se pregunta decenas de miles de veces.
  const reach = 1800, xs = axis.map(q => q.x), ys = axis.map(q => q.y), far = new Field(Math.min(...xs) - reach, Math.min(...ys) - reach, Math.max(...xs) + reach, Math.max(...ys) + reach, 12);
  far.line([...axis.filter((_, k) => k % 4 === 0), axis[0]]); far.spread();
  const near = (x: number, y: number) => { const q = far.at(x, y); if (q > 90) return q; let d = Infinity; for (let k = 0; k < axis.length; k += 4) d = Math.min(d, (axis[k].x - x) ** 2 + (axis[k].y - y) ** 2); return Math.sqrt(d); };
  const wet = (x: number, y: number, r: number) => water.some(w => [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([u, v]) => within(w, x + u, y + v)));
  const put = (x: number, y: number, g: number, l: number, w: number, n: number, t: string, o: string, name?: string, h?: number, c?: string) => out.push({ o, p: rect(x, y, g, l, w), a: l * w, t, l: n, h, k: 0, ...(name ? { n: name } : {}), ...(c ? { c } : {}) });
  // En los autódromos, el barrio no entra en lo que rodea la pista.
  const rings: P[][] = id === 'miami' ? [CAMPUS, [[1690, -1000], [1835, -1000], [1835, 2200], [1690, 2200]], [[-900, 820], [2500, 670], [2500, 730], [1440, 765], [1065, 885], [-900, 885]], [[-10, -1000], [64, -1000], [64, 2200], [-10, 2200]]] : ['interlagos', 'suzuka'].includes(id) ? [axis.filter((_, k) => k % 6 === 0).map(q => [q.x, q.y] as P)] : [];
  /** Un barrio en cuadrícula girada: `make` da largo, ancho, plantas y uso según la distancia a la pista. */
  const district = (name: string, seed: number, box: [number, number, number, number], cell: number, heading: number, from: number, to: number, share: (d: number) => number, make: (r: () => number, d: number) => [number, number, number, string], shore = 25, street = 8) => {
    const lanes = new Map<string, number[]>(), lane = (k: string, a: number) => (lanes.get(k) ?? lanes.set(k, []).get(k)!).push(a);
    const r = dice(seed), cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2, R = Math.hypot(box[2] - box[0], box[3] - box[1]) / 2, N = Math.ceil(R / cell), c = Math.cos(heading), s = Math.sin(heading);
    for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) {
      const u = (i + (Math.floor(i / 4) % 2) * 0.12) * cell + Math.floor(i / 4) * cell * 0.35, v = j * cell + Math.floor(j / 3) * cell * 0.35, x = cx + u * c - v * s, y = cy + u * s + v * c, a = r(), b = r();
      if (x < box[0] || x > box[2] || y < box[1] || y > box[3]) continue;
      const d = near(x, y);
      if (d < from || d > to || a > share(d) || built(x, y) || wet(x, y, shore) || rings.some(p => within(p, x, y))) continue;
      const [l, w, n, t] = make(r, d);
      lane(`u${Math.floor(i / 4)}`, v); lane(`v${Math.floor(j / 3)}`, u);
      put(x + (b - 0.5) * cell * 0.08, y, heading + (r() < 0.3 ? Math.PI / 2 : 0), l, w, n, t, `${name}-${i}-${j}`);
    }
    // Una calle en cada hueco de la cuadrícula, solo donde hay casas a los dos lados.
    const at = (u: number, v: number): P => [cx + u * c - v * s, cy + u * s + v * c];
    for (const [k, list] of lanes) {
      const g = +k.slice(1), fix = k[0] === 'u' ? g * 4 * cell + g * cell * 0.35 - cell * 0.67 : g * 3 * cell + g * cell * 0.35 - cell * 0.67; list.sort((a, b) => a - b);
      for (let a = 0, b = 0; b < list.length; b++) if (b + 1 === list.length || list[b + 1] - list[b] > cell * 3.2) { const p: P[] = []; for (let q = list[a] - cell * 0.7; q <= list[b] + cell * 0.7; q += cell / 2) { const e = k[0] === 'u' ? at(fix, q) : at(q, fix); if (near(e[0], e[1]) > from * 0.75 && !wet(e[0], e[1], 8)) p.push(e); else { if (p.length > 2) streets.push({ w: street, p: p.splice(0) }); p.length = 0; } } if (p.length > 2) streets.push({ w: street, p }); a = b + 1; }
    }
  };
  if (id === 'baku') {
    district('nw', 5, [-1500, -1900, 3300, 2500], 47, -0.70, 95, 1250, d => 0.86 - d / 2100, (r, d) => { const t = r(); return t < 0.05 && d > 260 ? [30, 24, 16 + Math.floor(r() * 12), 'office'] : [27 + r() * 15, 15 + r() * 8, 4 + Math.floor(r() * 5), t < 0.75 ? 'apartments' : 'retail']; });
    for (const [x, y, n] of [[2238, -6, 32], [645, -1656, 42], [1102, 720, 17], [2490, 180, 40], [1010, -420, 24], [-420, 1240, 21], [2620, -160, 28]]) put(x, y, -0.7, 38, 34, n, 'office', `torre-${x}`);
  }
  if (id === 'jeddah') {
    const lane = (x: number, y: number) => noise(x / 210, y / 210);
    district('villas', 7, [-1300, -1900, 4300, 1500], 33, -0.62, 48, 620, (d) => 0.80 - d / 2600, r => [17 + r() * 8, 14 + r() * 6, 2 + Math.floor(r() * 2), 'house'], 25, 9);
    district('bloques', 9, [-1700, -2400, 4800, 1500], 58, -0.62, 420, 1500, d => 0.62 - d / 3400, r => [26 + r() * 12, 20 + r() * 10, 4 + Math.floor(r() * 6), 'apartments']);
    for (const [x, y, n, l] of [[60, 1230, 24, 34], [262, 1060, 38, 32], [705, 985, 30, 36], [905, 770, 46, 34], [1120, 690, 27, 44], [1350, 520, 34, 32], [1530, 330, 52, 36], [1745, 250, 29, 40], [-150, 1330, 33, 34], [1880, 20, 41, 34], [2560, -70, 26, 48], [3080, -330, 44, 36], [3370, -560, 31, 38], [820, 480, 20, 42], [430, 760, 26, 34], [3700, -800, 48, 36], [4300, -1300, 38, 40]]) if (near(x, y) > 70 && lane(x, y) >= 0) put(x, y, -0.62, l, l * 0.8, n, 'office', `corniche-${x}`);
    put(2130, -190, -0.62, 330, 170, 3, 'retail', 'way/red-sea-mall', 'Red Sea Mall', 24);
  }
  if (id === 'las-vegas') {
    for (const [x, y, g, l, w, h, name] of [[677, 1476, 0.0, 150, 30, 97, 'Hotel dorado del volcán'], [2790, 1090, 0.0, 170, 46, 89, 'Hotel verde'], [-241, 1328, 0.3, 74, 36, 189, 'Torre dorada'], [-804, 870, 0.3, 130, 34, 205, 'Hotel rojo'], [-190, 560, 0.4, 120, 30, 192, 'Hotel de bronce norte'], [2870, 1500, 0.0, 90, 46, 150, 'Hotel de los rascacielos'], [3030, 1420, 0.0, 26, 26, 128, 'Hotel de los rascacielos 2'], [2960, 1600, 0.0, 28, 28, 112, 'Hotel de los rascacielos 3'], [3560, 1180, 0.2, 150, 32, 81, 'Hotel blanco'], [-1290, 720, 0.25, 90, 34, 191, 'Torre azul'], [3900, 1650, 0.0, 170, 34, 132, 'Hotel dorado del sur']] as [number, number, number, number, number, number, string][]) put(x, y, g, l, w, Math.round(h / 3.4), 'hotel', `hotel-${x}`, name, h);
    district('valle', 13, [-1900, -1900, 4200, 3300], 52, 0, 130, 1500, d => 0.52 - d / 4200, r => { const t = r(); return t < 0.03 ? [44, 20, 10 + Math.floor(r() * 9), 'hotel'] : t < 0.3 ? [40 + r() * 8, 26, 1, 'retail'] : [30 + r() * 12, 13 + r() * 5, 2, 'apartments']; });
  }
  if (id === 'melbourne') {
    const r = dice(17), g = -0.33;
    for (const [x, y, l, w, h, name] of [[414.7, -1622.5, 36, 32, 297, 'Torre de la corona dorada'], [256.8, -1377.4, 40, 34, 317, 'Torre de la estrella'], [582, -1389, 34, 34, 254, 'Torre Prima'], [-192, -1933, 46, 36, 251, 'Rialto'], [844, -2447, 40, 40, 243, 'Torre de la aguja'], [950, -2300, 42, 42, 236, 'Ciento uno'], [184, -3136, 40, 34, 270, 'Torre azul del norte'], [272, -3280, 32, 30, 237, 'Torre blanca']] as [number, number, number, number, number, string][]) put(x, y, g, l, w, Math.round(h / 3.8), 'office', `cbd-${name}`, name, h);
    for (let i = 0; i < 210; i++) { const u = r(), x = -420 + r() * 1560, y = -3420 + r() * 1650; put(x, y, g, 26 + r() * 20, 24 + r() * 16, Math.round(16 + u * u * 52), 'office', `centro-${i}`); }
    for (let i = 0; i < 46; i++) { const x = -520 + r() * 1300, y = -1740 + r() * 560; put(x, y, g + 0.1, 26 + r() * 14, 24 + r() * 10, Math.round(14 + r() * 38), 'apartments', `ribera-${i}`); }
    district('avenida', 19, [1690, -900, 2350, 2700], 62, 0.12, 60, 900, () => 0.7, q => [34 + q() * 14, 24 + q() * 8, 7 + Math.floor(q() * 15), 'office']);
    district('casas', 23, [-1700, -1150, 3100, 3700], 27, 0.22, 55, 980, d => 0.78 - d / 1900, q => [16 + q() * 5, 10 + q() * 3, 1 + Math.floor(q() * 2), 'house'], 25, 7);
  }
  if (id === 'zandvoort') {
    put(-596, 1898, 0.35, 34, 20, 18, 'hotel', 'way/palace', 'Hotel de la playa', 62);
    for (let i = 0; i < 11; i++) { const y = 1290 + i * 92; if (i === 6 || i === 7) continue; put(-318 - i * 35.5, y, 1.94, 62, 13, 5 + (i * 7) % 4, 'apartments', `bulevar-${i}`); }
    district('pueblo', 29, [-1000, 1330, 760, 3000], 23, 0.36, 90, 1700, () => 0.80, r => { const t = r(); return t < 0.05 ? [30, 13, 4, 'apartments'] : [12 + r() * 5, 8.5 + r() * 2, 2, 'house']; }, 95, 6);
  }
  if (id === 'mexico-city') {
    // Las colonias de alrededor: casas de una a tres plantas, pared con pared, de colores, y algún bloque.
    const paint = ['#d98a4a', '#c94f5e', '#3f86a8', '#e8c15a', '#e9e2d2', '#7fa86a', '#d9a0a8', '#cfc6b4', '#b9b2a4', '#e6d2b0'], r = dice(43), from = out.length;
    district('colonia', 37, [-1500, -1500, 3200, 2800], 21, 0.17, 230, 1350, d => 0.90 - d / 4200, q => { const t = q(); return t < 0.03 ? [34, 15, 5 + Math.floor(q() * 4), 'apartments'] : t < 0.08 ? [30, 17, 2, 'retail'] : [15 + q() * 5, 11 + q() * 5, 1 + Math.floor(q() * 2.6), 'house']; }, 25, 6);
    for (let i = from; i < out.length; i++) if (out[i].t === 'house') out[i].c = paint[Math.floor(r() * paint.length)];
  }
  if (id === 'interlagos') {
    // Los barrios que suben por las lomas: casas de ladrillo visto y de colores, una pegada a otra, y las torres de pisos de más allá del lago.
    const paint = ['#b5613f', '#a9573a', '#b8694a', '#c98a5e', '#d9cdb8', '#e6d2b0', '#8fa6b0', '#cfa7a0', '#b5613f', '#e9e4d6'], r = dice(71), from = out.length;
    district('bairro', 67, [-1250, -1250, 2350, 2900], 19, 0.35, 190, 1150, d => 0.86 - d / 4600, q => { const t = q(); return t < 0.035 ? [22, 16, 9 + Math.floor(q() * 9), 'apartments'] : t < 0.08 ? [32, 18, 2, 'retail'] : [12 + q() * 5, 9 + q() * 5, 1 + Math.floor(q() * 2.8), 'house']; }, 25, 6);
    for (let i = from; i < out.length; i++) if (out[i].t === 'house') out[i].c = paint[Math.floor(r() * paint.length)];
  }
  if (id === 'miami') {
    // Miami Gardens: calles rectas de casas de una planta, de colores claros, con su césped.
    const paint = ['#f6e3d0', '#f4efe4', '#dcebe6', '#f7e8c4', '#f3d7d2', '#e4e8ea', '#efe1c8'], r = dice(97), from = out.length;
    district('gardens', 73, [-850, -850, 2650, 2050], 28, 0, 150, 1250, d => 0.74 - d / 4200, q => (q() < 0.04 ? [38, 22, 2, 'retail'] : [15 + q() * 6, 11 + q() * 3, 1, 'house']), 16, 7);
    for (let i = from; i < out.length; i++) out[i].c = paint[Math.floor(r() * paint.length)];
  }
  if (id === 'suzuka') {
    // El barrio de casas de teja oscura entre los arrozales.
    const paint = ['#e6dfd0', '#d6cbb8', '#efeae0', '#c9bfae', '#dfe1e0'], r = dice(83), from = out.length;
    district('machi', 59, [-500, 1050, 1500, 1900], 27, 0.18, 260, 1200, d => 0.42 - d / 5000, q => (q() < 0.05 ? [30, 16, 2, 'retail'] : [11 + q() * 3, 8 + q() * 1.6, 2, 'kawara']), 25, 6);
    for (let i = from; i < out.length; i++) out[i].c = paint[Math.floor(r() * paint.length)];
  }
  if (id === 'hungaroring') {
    // Mogyoród: casas bajas ocres y crema en lo alto, al norte.
    const paint = ['#ecd9ae', '#f0e6cf', '#e0c08a', '#efe2c0', '#d9c7a4', '#e9d3c0'], r = dice(101), from = out.length;
    district('mogyorod', 87, [-650, -1900, 1150, -380], 28, 0.28, 330, 1800, d => 0.74 - d / 5200, q => [12 + q() * 5, 9 + q() * 2, 1 + Math.floor(q() * 1.7), 'house'], 20, 6);
    for (let i = from; i < out.length; i++) out[i].c = paint[Math.floor(r() * paint.length)];
  }
  if (id === 'silverstone') {
    // El pueblo, al norte: casitas de piedra dorada y de ladrillo; y granjas entre los campos.
    const paint = ['#b9a27c', '#a8604a', '#c2ab86', '#9a5a45', '#d9d0bc', '#b08e6a'], r = dice(107), from = out.length;
    district('village', 91, [-750, -1900, 1050, -480], 30, 0.22, 420, 1800, d => 0.60 - d / 5200, q => (q() < 0.2 ? [24, 8, 2, 'house'] : [10 + q() * 4, 7.5 + q() * 2, 2, 'house']), 20, 6);
    for (let i = 0; i < 26; i++) { const x = -900 + r() * 3400, y = -400 + r() * 3300; if (near(x, y) > 330 && !built(x, y) && !wet(x, y, 15)) { const g = r() * 3; put(x, y, g, 16, 9, 2, 'house', `farm-${i}`); put(x + Math.cos(g) * 30, y + Math.sin(g) * 30, g + 1.57, 28, 13, 1, 'shed', `barn-${i}`); } }
    for (let i = from; i < out.length; i++) if (out[i].t === 'house') out[i].c = paint[Math.floor(r() * paint.length)];
  }
  if (id === 'shanghai') {
    // Bloques de pisos en filas mirando al sur y naves de talleres, más allá de los campos.
    district('xincun', 93, [-1700, -1700, 3300, 3100], 62, -0.06, 640, 1800, d => 0.10 + d / 5200, q => (q() < 0.4 ? [44, 26, 2, 'industrial'] : [46 + q() * 14, 13, 6 + Math.floor(q() * 14), 'apartments']), 30, 9);
  }
  if (id === 'spielberg') {
    // El pueblo de Spielberg, al sur, y las granjas sueltas de los prados.
    district('dorf', 89, [-350, 1580, 1550, 2550], 34, 0.12, 330, 1500, d => 0.62 - d / 4200, q => (q() < 0.12 ? [27, 13, 2, 'house'] : [13 + q() * 4, 10 + q() * 2, 2, 'house']), 20, 6);
    const r = dice(103); for (let i = 0; i < 34; i++) { const x = -900 + r() * 3200, y = -900 + r() * 2500; if (near(x, y) > 210 && !built(x, y) && !wet(x, y, 15)) { const g = r() * 3; put(x, y, g, 24 + r() * 8, 11 + r() * 3, 2, 'house', `hof-${i}`); put(x + Math.cos(g + 1.57) * 24, y + Math.sin(g + 1.57) * 24, g + 1.57, 15, 10, 2, 'house', `stadl-${i}`); } }
  }
  if (id === 'austin') { const r = dice(47); for (let i = 0; i < 46; i++) { const x = -500 + r() * 3000, y = -400 + r() * 3000; if (near(x, y) > 330 && !built(x, y) && !wet(x, y, 20)) put(x, y, r() * 3, 15 + r() * 7, 10 + r() * 3, 1 + Math.floor(r() * 1.4), 'house', `rancho-${i}`); } }
  if (id === 'montreal') {
    // El centro, en su sitio al otro lado del río, y el barrio de Saint-Lambert en esta orilla.
    const r = dice(59), g = -0.98;
    for (const [x, y, h, l, c] of [[-2820, 1620, 188, 46, '#aeb8bd'], [-2626, 1999, 205, 44, '#c9b9a0'], [-2930, 2087, 199, 42, '#8d8a86'], [-2259, 1721, 190, 38, '#4d453e'], [-2700, 1780, 167, 40, '#9aa7b0'], [-3010, 1840, 158, 40, '#b8bcbd'], [-2560, 2180, 160, 38, '#8fa3b3'], [-2430, 1960, 140, 40, '#bfb7a8'], [-3100, 2230, 152, 36, '#7f8f9b']] as [number, number, number, number, string][]) put(x, y, g, l, l, Math.round(h / 3.9), 'office', `torre-${x}`, 'Torre del centro', h, c);
    for (let i = 0; i < 150; i++) { const x = -3500 + r() * 1350, y = 1150 + r() * 1750; put(x, y, g, 24 + r() * 18, 22 + r() * 14, Math.round(8 + r() * r() * 30), r() < 0.7 ? 'office' : 'apartments', `centro-${i}`); }
    for (let i = 0; i < 520; i++) { const x = -2700 + r() * 1500, y = -2300 + r() * 3900; if (x > -1180 + (y - 500) * -0.12) continue; put(x, y, g, 22 + r() * 14, 14 + r() * 6, 3 + Math.floor(r() * 4), 'apartments', `viejo-${i}`); }
    district('sl', 61, [1150, -700, 3000, 3300], 27, 1.36, 330, 1900, d => 0.72 - d / 5200, q => (q() < 0.06 ? [36, 16, 4 + Math.floor(q() * 5), 'apartments'] : [13 + q() * 4, 10 + q() * 3, 2, 'house']), 30, 7);
  }
  if (id === 'barcelona') {
    // Polígonos industriales al este y al sur, el pueblo de Montmeló y masías sueltas.
    const nave = (q: () => number): [number, number, number, string] => [46 + q() * 26, 30 + q() * 12, 2, 'industrial'];
    district('poligono', 67, [1330, -500, 2600, 2300], 84, 2.13, 260, 1500, d => 0.72 - d / 4200, nave, 20, 10); district('sur', 71, [-300, 1650, 1700, 2600], 84, 2.13, 250, 1400, () => 0.62, nave, 20, 10);
    district('montmelo', 73, [-1150, 2150, 700, 3300], 24, 0.42, 600, 2600, () => 0.84, q => { const t = q(); return t < 0.35 ? [26, 14, 4 + Math.floor(q() * 2), 'apartments'] : [12 + q() * 4, 10, 2 + Math.floor(q() * 2), 'house']; }, 20, 7);
    const r = dice(79); for (let i = 0; i < 40; i++) { const x = -1400 + r() * 2300, y = -1300 + r() * 2900; if (near(x, y) > 290 && !built(x, y)) put(x, y, r() * 3, 18 + r() * 8, 12 + r() * 4, 2, 'house', `masia-${i}`); }
  }
  // Jardines del paseo marítimo: cuadros de césped con árboles entre la costa y la pista.
  const gardens: P[][] = [], trees: Q[] = [], r = dice(61);
  const lawns = (line: P[], bands: [number, number][], long: number, gap: number, some: number) => {
    let rest = 6;
    for (let i = 0; i + 1 < line.length; i++) {
      const [a, b] = [line[i], line[i + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, c = (b[0] - a[0]) / l, s = (b[1] - a[1]) / l, k = wet(a[0] + c * l / 2 - s * 9, a[1] + s * l / 2 + c * 9, 0) ? -1 : 1;
      for (; rest < l; rest += long + gap) for (const [d0, d1] of bands) {
        const at = (u: number, v: number): P => [a[0] + c * (rest + u) - s * v * k, a[1] + s * (rest + u) + c * v * k], q = [at(0, d0), at(long, d0), at(long, d1), at(0, d1)];
        if (q.some(([x, y]) => near(x, y) < half + 21 || built(x, y) || wet(x, y, 4))) continue;
        gardens.push(q); for (let t = 0; t < some; t++) { const e = at(3 + r() * (long - 6), d0 + 2 + r() * (d1 - d0 - 4)); trees.push({ x: e[0], y: e[1] }); }
      }
      rest -= l;
    }
  };
  // El parque del paseo de Bakú: parterres en cuadrícula entre la pista y el mar.
  const shore = new Field(Math.min(...xs) - reach, Math.min(...ys) - reach, Math.max(...xs) + reach, Math.max(...ys) + reach, 20); if (id === 'baku') { for (const w of water) shore.area(w); shore.spread(); }
  const seaside = (x: number, y: number) => shore.at(x, y) < 260;
  if (id === 'baku') for (let i = -30; i <= 30; i++) for (let j = -30; j <= 30; j++) { const g = -0.78, c = Math.cos(g), s = Math.sin(g), x = 1500 + i * 50 * c - j * 44 * s, y = 1450 + i * 50 * s + j * 44 * c, q = rect(x, y, g, 41, 34); if ((i * 7 + j * 5) % 9 === 0 || near(x, y) < half + 34 || real.some(b => Math.abs(b.p[0][0] - x) < 220 && Math.abs(b.p[0][1] - y) < 220 && (b.p.some(([a, k]) => within(q, a, k)) || q.some(([a, k]) => within(b.p, a, k)) || within(b.p, x, y))) || q.some(([a, b]) => near(a, b) < half + 20 || wet(a, b, 9)) || !seaside(x, y)) continue; gardens.push(q); for (let t = 0; t < 5; t++) { const u = (r() - 0.5) * 34, v = (r() - 0.5) * 27; trees.push({ x: x + u * c - v * s, y: y + u * s + v * c }); } }
  if (id === 'jeddah') lawns(coast[0].filter(q => q[0] > 420 && q[0] < 2750), [[20, 34], [40, 58]], 30, 9, 2);
  if (id === 'melbourne') for (let i = 0; i < 9000 && trees.length < 1500; i++) { const x = -350 + r() * 2300, y = -250 + r() * 2500, d = near(x, y); if (d > half + 20 && d < 330 && noise(x / 70, y / 70) > 0.45 && !built(x, y) && !wet(x, y, 6)) trees.push({ x, y }); }
  return { blocks: out.filter(b => !taken(id, b.p) && b.p.every(([x, y]) => near(x, y) > half + 22)), streets, gardens, trees };
}
