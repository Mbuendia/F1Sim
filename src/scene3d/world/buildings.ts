// Muestra AAA, opción 2: cada edificio real con su planta, su altura, su estilo y sus piezas de fachada hechas en Blender.
// Cada pared es un solo rectángulo; qué pieza va en cada vano y planta lo dice una textura de casillas (un texel por vano),
// así que miles de ventanas distintas cuestan una sola malla por zona. Lo que sobresale (balcones, barandillas, toldos,
// cornisas, tejados) es geometría de verdad en los edificios cercanos a la pista.
import * as THREE from 'three';
import type { QualityLevel } from '../../settings/quality';
import type { CircuitCharacter, FacadeStyle } from './character';
import { worldTextures, type Dato } from './data';
import type { Solids } from './solids';
import { SURFACE_GLSL } from './surfaceMaps';
type P = [
  number,
  number
];
type Estilo = FacadeStyle;
interface Caso {
  estilo: Estilo;
  muro: string;
  acento: string;
  techo: 'plano' | 'mansarda' | 'teja';
  tejado: string;
  planta: number;
  baja: number;
  vano: number;
  alturaBaranda?: 'hierro' | 'vidrio' | 'obra';
}
const CAPA = { liso: 0, abierta: 1, cerrada: 2, balconcillo: 3, puerta: 4, belle: 5, corredera: 6, persianas: 7, tienda: 8, portal: 9, garaje: 10, cafe: 11, sillares: 12, atico: 13, mansarda: 14, tejas: 15, cortina: 16, lamas: 17, hotel: 18, oficina: 19, celosia: 20, colonial: 21, arcada: 22, comercio: 23, rejilla: 24, paneles: 25, shop: 26, soportal: 27, cubierta: 28, chapa: 29, mamposteria: 30, arcos: 31 };
const azar = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 13;
  h = Math.imul(h, 0x5bd1e995);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
};
const serie = (s: string) => {
  let a = Math.floor(azar(s) * 4294967296);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const lin = (hex: string) => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b] as [
    number,
    number,
    number
  ];
};
// ── Paletas ──
const OCRES = ['#e9cfa6', '#f0dcb8', '#f3e6cc', '#e8c19a', '#f4eddf', '#dcc096', '#eccbb8', '#f1d9c9', '#e3dfce', '#efd0a0', '#e6b996', '#f6efe2'];
const MODERNOS = ['#f1eee6', '#e6e0d4', '#dacfbd', '#efe6d6', '#cfc6b8', '#f4f2ec', '#d9c4ab', '#e8ddd0'];
const CONTRAS = ['#3f6b55', '#5d7f6b', '#71909c', '#8a9a8f', '#7a4b35', '#dedad0', '#4c6a84', '#2f5648', '#93a69b'];
const TOLDOS = ['#8c2f2b', '#1f4b3c', '#22395c', '#c9a24a', '#e9e2d2', '#7a2740', '#2f5f73'];
/** Los que tienen nombre propio llevan su aspecto; el resto sale de su tipo, sus plantas y su semilla. */
const NOMBRES: [
  RegExp,
  Partial<Caso>
][] = [
  [/^Wynn|Encore|Crescent City Tower/i, { estilo: 'cristal', muro: '#8a5f3a' }], [/Boulevard At Paris/i, { estilo: 'belle', muro: '#dccaa4', techo: 'mansarda' }], [/Bellagio/i, { estilo: 'hotel', muro: '#e4d2ac' }], [/^(Palace|Augustus|Octavius|Forum|Nobu) Tower|Caesars Palace/i, { estilo: 'hotel', muro: '#ece5d4' }], [/Venetian|Palazzo Tower|Venezia Tower/i, { estilo: 'hotel', muro: '#ead6ab' }],
  [/Four Seasons|Hilton|Marriott/i, { estilo: 'hotel', muro: '#dccaa6' }], [/Park Bulvar|Sail Tower|Diamond Tower|Eureka|Aurora/i, { estilo: 'cristal' }],
  [/Marina Bay Sands Tower/i, { estilo: 'hotel', muro: '#e6e3dc', planta: 3.5, baja: 7 }],
  [/Oc[ée]anographique/i, { estilo: 'piedra', muro: '#e9dfc9', techo: 'plano' }], [/D[ée]vote|[ÉE]glise|Cath[ée]drale|Chapelle/i, { estilo: 'iglesia', muro: '#efe4cd' }], [/Casino|Op[ée]ra/i, { estilo: 'belle', muro: '#f3e3c0', techo: 'mansarda' }], [/Hermitage|H[ôo]tel de Paris|Balmoral/i, { estilo: 'belle', muro: '#f4ecd9', techo: 'mansarda' }],
  [/Mirabeau/i, { estilo: 'moderno', muro: '#efe9dc', alturaBaranda: 'obra' }], [/Schuylkill/i, { estilo: 'moderno', muro: '#e9e2d3', alturaBaranda: 'vidrio' }], [/Sun Tower/i, { estilo: 'moderno', muro: '#d8b48c' }], [/Park Palace/i, { estilo: 'moderno', muro: '#c9a98a', alturaBaranda: 'vidrio' }], [/Fairmont|Loews/i, { estilo: 'hotelm', muro: '#f2efe7' }], [/Rainier III|Auditorium/i, { estilo: 'servicio', muro: '#d9d2c4' }],
  [/Fullerton/i, { estilo: 'colonial', muro: '#d9d4c8' }], [/Supreme Court|City Hall|National Gallery|Victoria|Civilisations|Parliament|Arts House/i, { estilo: 'colonial', muro: '#e6e0d2' }], [/Saint Andrew|Cathedral|Church|Chijmes/i, { estilo: 'iglesia', muro: '#f6f4ee' }],
  [/Mandarin Oriental|Pan Pacific|PARKROYAL|Swiss|Fairmont Singapore|Ritz|Conrad|Hotel/i, { estilo: 'hotel' }], [/Raffles City|Raffles Place/i, { estilo: 'celosia', muro: '#e9e9e6' }], [/Suntec/i, { estilo: 'oficina', muro: '#d8c9b6' }], [/Millenia|Centennial/i, { estilo: 'oficina', muro: '#cfc3b2' }], [/Marina Square|Millenia Walk|Suntec City Mall/i, { estilo: 'comercio' }], [/Ocean|Republic|One Raffles|UOB|OCBC|Land Tower|Financial/i, { estilo: 'cristal' }],
];
function caso(id: string, b: Dato, f: CircuitCharacter['facades']): Caso {
  if (b.c && !/^#[0-9a-f]{6}$|^[a-z]+$/i.test(b.c))
    delete b.c;
  const s = (k: string) => azar(b.o + k);
  const de = <T,>(l: T[], k: string) => l[Math.floor(s(k) * l.length) % l.length];
  const own = NOMBRES.find(([r]) => b.n && r.test(b.n))?.[1] ?? {};
  let c: Caso;
  if (id === 'monaco' && b.c) {
    const q = new THREE.Color(b.c);
    const h = { h: 0, s: 0, l: 0 };
    q.getHSL(h);
    b.c = '#' + q.setHSL(h.h, Math.min(h.s, 0.42), Math.min(0.82, Math.max(h.l, 0.66))).getHexString();
  }
  if (id === 'monaco') {
    const serv = /garage|parking|industrial|warehouse|roof|service|kiosk|train_station|toilets/.test(b.t);
    const rel = /church|chapel|cathedral/.test(b.t) || b.u === 'place_of_worship';
    const pub = /public|school|hospital|castle|government|museum/.test(b.t + (b.u ?? ''));
    const estilo: Estilo = rel ? 'iglesia' : pub ? 'piedra' : serv ? 'servicio' : /hotel/.test(b.t + (b.u ?? '')) ? (b.l > 8 ? 'hotelm' : 'belle') : b.l >= 8 || b.a > 1500 ? 'moderno' : b.l <= 3 && b.a < 420 ? 'villa' : s('e') < 0.42 ? 'belle' : s('e') < 0.9 ? 'condamine' : 'moderno';
    const viejo = estilo === 'belle' || estilo === 'condamine' || estilo === 'villa';
    c = { estilo, muro: b.c ?? de(viejo ? OCRES : MODERNOS, 'm'), acento: de(CONTRAS, 'c'), techo: estilo === 'villa' || (estilo === 'condamine' && s('t') < 0.62) ? 'teja' : estilo === 'belle' && s('t') < 0.55 ? 'mansarda' : 'plano', tejado: de(['#c0663f', '#b45a38', '#c97a52', '#a9583c'], 't2'), planta: viejo ? 3.3 : 3.0, baja: viejo ? 4.3 : 3.9, vano: viejo ? 3.0 + s('v') * 0.5 : 3.5 + s('v') * 0.7, alturaBaranda: de(['vidrio', 'obra', 'hierro'], 'b') };
  }
  else {
    const alto = b.h ?? b.l * 3.8;
    const rel = /church|cathedral|mosque|temple/.test(b.t);
    const estilo: Estilo = rel ? 'iglesia' : /roof|parking|train_station|industrial|warehouse|hangar|garage|^shed$/.test(b.t) ? 'nave' : /hotel/.test(b.t + (b.u ?? '')) ? 'hotel' : /retail|commercial/.test(b.t) && alto < 32 ? 'comercio' : alto > 90 ? de(f.high, 'e') : alto > 34 ? de<Estilo>([...f.high, 'oficina', 'hotel'], 'e') : b.a < 420 ? de(f.low, 'e') : /civic|public|government/.test(b.t) ? f.old[0] : de<Estilo>(['oficina', ...f.old, 'comercio'], 'e');
    const viejo = ['belle', 'condamine', 'villa', 'piedra', 'colonial', 'shop'].includes(estilo);
    const casa = estilo === 'villa' || estilo === 'condamine' || estilo === 'shop';
    c = { estilo, muro: b.c ?? de(viejo ? f.walls : f.modern, 'm'), acento: de(f.accents, 'c'), techo: (casa || estilo === 'belle' || estilo === 'iglesia') && s('t') < f.tiled ? 'teja' : estilo === 'belle' ? 'mansarda' : 'plano', tejado: b.r && /^#[0-9a-f]{6}$/i.test(b.r) ? b.r : de(f.roofs, 't2'), planta: casa ? 3.2 : alto > 34 ? 3.9 : 3.8, baja: casa ? 3.6 : alto > 34 ? 6.0 : 4.6, vano: 3.3 + s('v') * 0.7, alturaBaranda: 'vidrio' };
    // Casetas: bajas y con su tejadillo de chapa a dos aguas, no un cubo.
    if (b.t === 'shed') c = { ...c, muro: de(f.walls, 'm'), techo: 'teja', tejado: de(['#5f686e', '#7c4038', '#4f6258'], 't2'), planta: 2.8, baja: 2.8 };
  }
  return { ...c, ...own };
}
// ── Geometría plana ──
const area = (p: P[]) => p.reduce((s, q, i) => {
  const n = p[(i + 1) % p.length];
  return s + q[0] * n[1] - n[0] * q[1];
}, 0) / 2;
const dentro = (p: P[], x: number, y: number) => {
  let ok = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0])
      ok = !ok;
  return ok;
};
/** Quita puntos repetidos y casi alineados y deja el contorno en el sentido en que la fachada se lee de izquierda a derecha. */
function limpia(p: P[]): P[] {
  let q = p.filter((a, i) => {
    const b = p[(i + 1) % p.length];
    return Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.35;
  });
  for (let vuelta = 0; vuelta < 2; vuelta++)
    q = q.filter((b, i) => {
      const a = q[(i - 1 + q.length) % q.length];
      const c = q[(i + 1) % q.length];
      const l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1;
      return Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / l > 0.18;
    });
  return area(q) > 0 ? q.reverse() : q;
}
/** Contorno desplazado `d` metros hacia fuera (negativo: hacia dentro), con las esquinas a inglete. */
function desplaza(p: P[], d: number): P[] {
  return p.map((b, i) => {
    const a = p[(i - 1 + p.length) % p.length];
    const c = p[(i + 1) % p.length];
    const n = (u: P, v: P): P => {
      const l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1;
      return [-(v[1] - u[1]) / l, (v[0] - u[0]) / l];
    };
    const n1 = n(a, b);
    const n2 = n(b, c);
    const k = Math.max(0.35, 1 + n1[0] * n2[0] + n1[1] * n2[1]);
    return [b[0] + (n1[0] + n2[0]) / k * d, b[1] + (n1[1] + n2[1]) / k * d];
  });
}
/** ¿Sirve el contorno metido? Cada lado tiene que seguir mirando a su sitio y no quedar en nada. */
const vale = (p: P[], q: P[]) => area(q) < -4 && p.every((a, i) => {
  const j = (i + 1) % p.length;
  const b = p[j];
  const c = q[i];
  const d = q[j];
  return (b[0] - a[0]) * (d[0] - c[0]) + (b[1] - a[1]) * (d[1] - c[1]) > -0.02;
});
/** Malla en construcción de una zona. */
class Malla {
  v: number[] = [];
  n: number[] = [];
  uv: number[] = [];
  c: number[] = [];
  cel: number[] = [];
  ac: number[] = [];
  tam: number[] = [];
  constructor(readonly rica = false) {
  }
  tri(a: number[], b: number[], c: number[], col: number[], ua: number[] = [0, 0], ub = ua, uc = ua, cel?: number[], ac?: number[], tam?: number[]) {
    const x1 = b[0] - a[0];
    const y1 = b[1] - a[1];
    const z1 = b[2] - a[2];
    const x2 = c[0] - a[0];
    const y2 = c[1] - a[1];
    const z2 = c[2] - a[2];
    let nx = y1 * z2 - z1 * y2;
    let ny = z1 * x2 - x1 * z2;
    let nz = x1 * y2 - y1 * x2;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-6)
      return;
    nx /= l;
    ny /= l;
    nz /= l;
    this.v.push(...a, ...b, ...c);
    for (let k = 0; k < 3; k++) {
      this.n.push(nx, ny, nz);
      this.c.push(...col);
      if (this.rica) {
        this.cel.push(...cel!);
        this.ac.push(...ac!);
        this.tam.push(...tam!);
      }
    }
    this.uv.push(...ua, ...ub, ...uc);
  }
  quad(a: number[], b: number[], c: number[], d: number[], col: number[], u0 = 0, v0 = 0, u1 = 0, v1 = 0, cel?: number[], ac?: number[], tam?: number[]) {
    this.tri(a, b, c, col, [u0, v0], [u1, v0], [u1, v1], cel, ac, tam);
    this.tri(a, c, d, col, [u0, v0], [u1, v1], [u0, v1], cel, ac, tam);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    const f = (n: string, a: number[], k: number) => a.length && g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
    f('position', this.v, 3);
    f('normal', this.n, 3);
    f('uv', this.uv, 2);
    f('color', this.c, 3);
    f('aCel', this.cel, 4);
    f('aAcento', this.ac, 3);
    f('aTam', this.tam, 3);
    return g;
  }
}
/** Cubierta de medio metro con su canto de color y postes cada seis metros, metidos hacia dentro. */
function marquesina(m: Malla, p: P[], suelo: number, h: number, canto: number[]): void {
  const V = (q: P, z: number) => [q[0], z, q[1]], blanco = lin('#e4e5e3'), gris = lin('#b9bcbc'), poste = lin('#d2d5d6'), z1 = suelo + h, z0 = z1 - 0.5;
  for (const t of THREE.ShapeUtils.triangulateShape(p.map(v => new THREE.Vector2(v[0], v[1])), [])) {
    const T = t.map(i => p[i]), [A, B, C] = area(T) > 0 ? [T[0], T[2], T[1]] : T;
    m.tri(V(A, z1), V(B, z1), V(C, z1), blanco);
    m.tri(V(A, z0), V(C, z0), V(B, z0), gris);
  }
  const dentroDe = desplaza(p, -0.9), pies = vale(p, dentroDe) ? dentroDe : p;
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length];
    m.quad(V(a, z0), V(b, z0), V(b, z0 + 0.32), V(a, z0 + 0.32), canto);
    m.quad(V(a, z0 + 0.32), V(b, z0 + 0.32), V(b, z1), V(a, z1), blanco);
    const c = pies[i], d = pies[(i + 1) % p.length], l = Math.hypot(d[0] - c[0], d[1] - c[1]), n = Math.max(1, Math.round(l / 6));
    if (l < 1.5) return;
    for (let k = 0; k < n; k++) {
      const x = c[0] + (d[0] - c[0]) * k / n, y = c[1] + (d[1] - c[1]) * k / n, r = 0.13, q: P[] = [[x - r, y - r], [x - r, y + r], [x + r, y + r], [x + r, y - r]];
      for (let j = 0; j < 4; j++) m.quad(V(q[j], suelo - 1.5), V(q[(j + 1) % 4], suelo - 1.5), V(q[(j + 1) % 4], z0), V(q[j], z0), poste);
    }
  });
}
class Zona {
  muros = new Malla(true);
  obra = new Malla();
  reja = new Malla();
  vidrio = new Malla();
  toldo = new Malla();
}
export interface Entorno {
  sol: Solids;
  ficha: CircuitCharacter;
  nivel: QualityLevel;
  track: any;
  id: string;
  ground: (x: number, y: number) => number;
  prohibido: {
    x: number;
    y: number;
    r: number;
  }[];
  mar: {
    x: number;
    y: number;
  }[][];
  cajas: {
    x: number;
    y: number;
    heading: number;
    length: number;
    width: number;
  }[];
  extra?: Dato[];
  relleno?: Dato[];
  u: Record<string, {
    value: any;
  }>;
}
const ANCHO = 1024;
const ZONA = 680;
export function* edificios(datos: Dato[], e: Entorno) {
  /** Hasta dónde llega el detalle de fachada (balcones, toldos, molduras) en cada calidad. */
  const lejania = e.nivel === 'alto' ? 1 : e.nivel === 'medio' ? 0.45 : 0;
  const half = (e.track.trackWidthMeters || 12) / 2;
  const eje = e.track.points as {
    x: number;
    y: number;
  }[];
  const celdas: number[] = Array.from({ length: 64 }, (_, i) => [i % 32, i < 32 ? 0 : 200, (i * 37) % 255, 255]).flat();
  const zonas = new Map<string, Zona>();
  const suelto = new Zona(); // rejas, vidrios y toldos: pocos, en una sola malla para todo el circuito
  const info = { puestos: 0, fuera: 0, vanos: 0, relleno: 0, estilos: {} as Record<string, number>, triangulos: 0 };
  const aPista = (x: number, y: number) => {
    let d = Infinity;
    for (let i = 0; i < eje.length; i += 2) {
      const q = (eje[i].x - x) ** 2 + (eje[i].y - y) ** 2;
      if (q < d)
        d = q;
    }
    return Math.sqrt(d);
  };
  const bordes = (p: P[], paso = 3) => {
    const out: P[] = [];
    p.forEach((a, i) => {
      const b = p[(i + 1) % p.length];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(1, Math.ceil(l / paso));
      for (let k = 0; k < n; k++)
        out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
    });
    return out;
  };
  // Lo que no se puede pisar, en cuadros de 8 m (el kit de Marina Bay son 80.000 puntos).
  const veda = new Map<string, {
    x: number;
    y: number;
    r: number;
  }[]>();
  for (const o of e.prohibido) {
    const k = `${Math.floor(o.x / 8)},${Math.floor(o.y / 8)}`;
    const l = veda.get(k) ?? veda.set(k, []).get(k)!;
    if (!l.some(q => q.r >= o.r && Math.hypot(q.x - o.x, q.y - o.y) < 0.7))
      l.push(o);
  }
  const pisa = (x: number, y: number) => {
    const i = Math.floor(x / 8);
    const j = Math.floor(y / 8);
    for (let a = -3; a <= 3; a++)
      for (let b = -3; b <= 3; b++)
        for (const o of veda.get(`${i + a},${j + b}`) ?? [])
          if (Math.hypot(x - o.x, y - o.y) < o.r)
            return true;
    return false;
  };
  const encierra = (p: P[]) => {
    const xs = p.map(q => q[0]);
    const ys = p.map(q => q[1]);
    for (let i = Math.floor(Math.min(...xs) / 8); i <= Math.floor(Math.max(...xs) / 8); i++)
      for (let j = Math.floor(Math.min(...ys) / 8); j <= Math.floor(Math.max(...ys) / 8); j++)
        for (const o of veda.get(`${i},${j}`) ?? [])
          if (dentro(p, o.x, o.y))
            return true;
    return false;
  };
  // Se quedan fuera los que pisan pista, boxes, gradas, barreras, monumentos o agua.
  // [MC7] En calidad baja, la mitad de las casas bajas a más de 260 m, y solo en las ciudades enormes.
  const sobran = e.nivel === 'bajo' && (e.relleno?.length ?? 0) > 6000;
  const buenos = datos.map(b => ({ b, p: limpia(b.p) })).filter(({ b, p }) => {
    if (p.length < 3)
      return false;
    if (b.z !== undefined)
      return true;
    const bs = bordes(p);
    const cx = p.reduce((s, q) => s + q[0], 0) / p.length;
    const cy = p.reduce((s, q) => s + q[1], 0) / p.length;
    const mal = bs.some(q => aPista(q[0], q[1]) < half + 3.2) || eje.some((q, i) => i % 4 === 0 && dentro(p, q.x, q.y)) || encierra(p) || bs.some(q => pisa(q[0], q[1])) || e.mar.some(m => dentro(m.map(q => [q.x, q.y] as P), cx, cy)) || e.cajas.some(k => {
      const c = Math.cos(k.heading);
      const s = Math.sin(k.heading);
      const en = (x: number, y: number) => Math.abs((x - k.x) * c + (y - k.y) * s) < k.length / 2 && Math.abs(-(x - k.x) * s + (y - k.y) * c) < k.width / 2;
      return en(cx, cy) || bs.some(q => en(q[0], q[1])) || dentro(p, k.x, k.y);
    });
    if (mal)
      info.fuera++;
    return !mal;
  });
  for (const b of e.extra ?? [])
    buenos.push({ b, p: limpia(b.p) });
  const rejilla = new Map<string, {
    b: Dato;
    p: P[];
  }[]>();
  for (const x of buenos) {
    const xs = x.p.map(q => q[0]);
    const ys = x.p.map(q => q[1]);
    for (let i = Math.floor(Math.min(...xs) / 40); i <= Math.floor(Math.max(...xs) / 40); i++)
      for (let j = Math.floor(Math.min(...ys) / 40); j <= Math.floor(Math.max(...ys) / 40); j++) {
        const k = `${i},${j}`;
        (rejilla.get(k) ?? rejilla.set(k, []).get(k)!).push(x);
      }
  }
  // Relleno de la ciudad donde los datos dejan un hueco: solo si no toca a ningún edificio real.
  const mete = (x: {
    b: Dato;
    p: P[];
  }) => {
    const xs = x.p.map(q => q[0]);
    const ys = x.p.map(q => q[1]);
    for (let i = Math.floor(Math.min(...xs) / 40); i <= Math.floor(Math.max(...xs) / 40); i++)
      for (let j = Math.floor(Math.min(...ys) / 40); j <= Math.floor(Math.max(...ys) / 40); j++) {
        const k = `${i},${j}`;
        (rejilla.get(k) ?? rejilla.set(k, []).get(k)!).push(x);
      }
  };
  const ocupado = (x: number, y: number, r = 0) => {
    for (const [u, v] of r ? [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]] : [[0, 0]])
      for (const o of rejilla.get(`${Math.floor((x + u) / 40)},${Math.floor((y + v) / 40)}`) ?? [])
        if (dentro(o.p, x + u, y + v))
          return true;
    return false;
  };
  for (const b of e.relleno ?? []) {
    yield;
    const p = limpia(b.p);
    if (sobran && b.l <= 4 && p.length && aPista(p[0][0], p[0][1]) > 260 && azar(b.o + 'baja') < 0.68)
      continue;
    if (p.length < 3 || bordes(desplaza(p, 2.5), 3).some(q => ocupado(q[0], q[1])) || ocupado(p[0][0], p[0][1]))
      continue;
    const xs = p.map(q => q[0]);
    const ys = p.map(q => q[1]);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
    const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    if (ocupado(cx, cy, 5))
      continue;
    const x = { b, p };
    buenos.push(x);
    mete(x);
    info.relleno++;
  }
  const vecino = (yo: Dato, x: number, y: number) => (rejilla.get(`${Math.floor(x / 40)},${Math.floor(y / 40)}`) ?? []).find(o => o.b !== yo && dentro(o.p, x, y));
  for (const { b, p } of buenos) {
    yield;
    const c = caso(e.id, b, e.ficha.facades);
    const rnd = serie(b.o);
    const N = p.length;
    const cx = p.reduce((s, q) => s + q[0], 0) / N;
    const cy = p.reduce((s, q) => s + q[1], 0) / N;
    const kz = `${Math.floor(cx / ZONA)},${Math.floor(cy / ZONA)}`;
    const zona = zonas.get(kz) ?? zonas.set(kz, new Zona()).get(kz)!;
    const z = { muros: zona.muros, obra: zona.obra, reja: suelto.reja, vidrio: suelto.vidrio, toldo: suelto.toldo };
    info.puestos++;
    info.estilos[c.estilo] = (info.estilos[c.estilo] ?? 0) + 1;
    const g = p.map(q => b.z ?? e.ground(q[0], q[1]));
    const gmin = Math.min(...g);
    const orden = [...g].sort((x, y) => x - y);
    const z0 = orden[Math.floor(orden.length / 2)] + 0.05;
    const cerca = lejania ? Math.min(...bordes(p, 6).map(q => aPista(q[0], q[1]))) / lejania : Infinity;
    const detalle = cerca < 130;
    const tono = 0.93 + 0.14 * rnd();
    const muro = lin(c.muro).map(v => v * tono);
    const acento = lin(c.acento);
    const claro = muro.map(v => Math.min(1, v * 1.06 + 0.05));
    const plantas = Math.max(1, b.l);
    const alto = b.h && b.h > 4 ? b.h : c.baja + (plantas - 1) * c.planta;
    const pisos = plantas <= 1 ? 0 : Math.max(1, Math.round((alto - c.baja) / c.planta));
    const hp = pisos ? (alto - c.baja) / pisos : 0;
    const baja = pisos ? c.baja : alto;
    const top = z0 + alto;
    // El que va sobre el túnel se apunta empezando por su esquina más cercana a la pista: es donde cuenta lo que deja libre debajo.
    const k0 = b.z === undefined ? 0 : p.reduce((m, q, i) => (aPista(q[0], q[1]) < aPista(p[m][0], p[m][1]) ? i : m), 0);
    // «roof» en el mapa es una cubierta sin paredes: marquesina de gasolinera, de parada o de paso.
    if (b.t === 'roof' && (plantas <= 2 || /outdoor/i.test(b.n ?? '')) && b.a < 2300 && b.z === undefined && b.o !== 'way/161769674') {
      const libre = b.h ? Math.min(14, Math.max(4.4, b.h)) : 5.2, pie = Math.max(...g);
      marquesina(z.obra, p, pie, libre, acento);
      e.sol.add('edificio', p.map(q => ({ x: q[0], y: q[1] })), pie + libre - 0.6, pie + libre + 0.1, b.o);
      continue;
    }
    e.sol.add('edificio', p.map((_, i) => p[(i + k0) % p.length]).map(q => ({ x: q[0], y: q[1] })), b.z ?? gmin - 0.5, top + 1.2, b.o);
    if (b.t === 'kawara') continue; // Las casas japonesas las levanta Suzuka.
    const torre = c.estilo === 'cristal' || c.estilo === 'lamas' ? 1 : 0;
    const tinte = torre ? lin(['#7fa3b5', '#8fb0a8', '#9aa9bd', '#b7a68c', '#6f8ea6'][Math.floor(rnd() * 5)]) : acento;
    const V = (q: P, h: number) => [q[0], h, q[1]];
    const celda = (capa: number, luz: number, r = rnd()) => {
      celdas.push(capa, luz, Math.floor(r * 255), 255);
      info.vanos++;
    };
    const encendida = (prob: number) => (rnd() < prob ? 60 + Math.floor(rnd() * 195) : 0);
    /** Una pared (o un paño suyo) con sus casillas ya escritas. */
    const pano = (a: P, d: P, h0: number, h1: number, nx: number, ny: number, vy: number, start: number, alt = hp, col = muro) => z.muros.quad(V(a, h0), V(d, h0), V(d, h1), V(a, h1), col, 0, 0, nx, vy, [start, nx, ny, z0], tinte, [Math.hypot(d[0] - a[0], d[1] - a[1]) / nx, alt, torre]);
    const ventanas = Math.floor(rnd() * 997);
    const pat = [2, 3, 3, 4][Math.floor(rnd() * 4)];
    const des = Math.floor(rnd() * 3);
    const prob = e.id === 'monaco' ? 0.4 : torre || c.estilo === 'oficina' || c.estilo === 'celosia' ? 0.52 : 0.42;
    const tl = lin(TOLDOS[Math.floor(rnd() * TOLDOS.length)]);
    const huecos: {
      a: P;
      d: P;
      n: P;
      L: number;
      nx: number;
      grupos: [
        number,
        number
      ][];
    }[] = [];
    for (let i = 0; i < N; i++) {
      const a = p[i];
      const d = p[(i + 1) % N];
      const L = Math.hypot(d[0] - a[0], d[1] - a[1]);
      const n: P = [-(d[1] - a[1]) / L, (d[0] - a[0]) / L];
      const mx = (a[0] + d[0]) / 2;
      const my = (a[1] + d[1]) / 2;
      const junto = vecino(b, mx + n[0] * 0.9, my + n[1] * 0.9);
      const nx = Math.max(1, Math.round(L / c.vano));
      const ciega = L < 1.9;
      const gw = b.z ?? Math.min(g[i], g[(i + 1) % N], e.ground(mx, my));
      // Zócalo de sillería hasta el terreno (en Mónaco la calle baja a lo largo de la fachada).
      if (gw < z0 - 0.02) {
        const h = z0 - gw + 1.2;
        const ny = Math.max(1, Math.ceil(h / 3.3));
        const s0 = celdas.length / 4;
        for (let k = 0; k < nx * ny; k++)
          celda(e.id === 'monaco' && h > 4 ? CAPA.mamposteria : CAPA.sillares, 0);
        pano(a, d, z0 - h, z0, nx, ny, h / 3.3, s0, 3.3, e.id === 'monaco' ? lin('#d9ccb2') : lin('#c9c6c0'));
      }
      const medianera = junto && !ciega;
      const tapado = junto ? (junto.b.h ?? junto.b.l * 3.3) : 0;
      const col = (x: number) => ((x + des) % pat + pat) % pat;
      const borde = (x: number) => x === 0 || x === nx - 1;
      // Planta baja.
      const s0 = celdas.length / 4;
      const puertaEn = Math.floor(nx * (0.3 + 0.4 * rnd()));
      const tiendas: number[] = [];
      for (let x = 0; x < nx; x++) {
        let k = CAPA.liso;
        if (ciega)
          k = c.estilo === 'cristal' ? CAPA.cortina : c.estilo === 'lamas' ? CAPA.lamas : CAPA.liso;
        else if (medianera)
          k = CAPA.liso;
        else
          switch (c.estilo) {
            case 'belle':
              k = x === puertaEn ? CAPA.portal : nx > 3 && borde(x) ? CAPA.sillares : rnd() < 0.7 ? CAPA.cafe : CAPA.tienda;
              break;
            case 'condamine':
              k = x === puertaEn ? CAPA.portal : rnd() < 0.7 ? CAPA.tienda : rnd() < 0.5 ? CAPA.garaje : CAPA.cafe;
              break;
            case 'moderno':
            case 'hotelm':
              k = x === puertaEn ? CAPA.comercio : rnd() < 0.55 ? CAPA.comercio : rnd() < 0.4 ? CAPA.garaje : CAPA.sillares;
              break;
            case 'villa':
              k = x === puertaEn ? CAPA.portal : CAPA.abierta;
              break;
            case 'piedra':
              k = x === puertaEn ? CAPA.portal : CAPA.arcada;
              break;
            case 'iglesia':
              k = x === Math.floor(nx / 2) && nx > 1 ? CAPA.portal : CAPA.sillares;
              break;
            case 'servicio':
              k = rnd() < 0.5 ? CAPA.garaje : CAPA.paneles;
              break;
            case 'colonial':
              k = CAPA.arcada;
              break;
            case 'shop':
              k = CAPA.soportal;
              break;
            case 'nave':
              k = rnd() < 0.2 ? CAPA.garaje : CAPA.paneles;
              break;
            case 'hotel':
              k = x % 4 === 0 ? CAPA.sillares : CAPA.comercio;
              break;
            default: k = CAPA.comercio;
          }
        if (k === CAPA.tienda || (k === CAPA.cafe && rnd() < 0.5) || (k === CAPA.comercio && !torre && rnd() < 0.3))
          tiendas.push(x);
        const luz = k === CAPA.tienda || k === CAPA.comercio || k === CAPA.cafe || k === CAPA.soportal || k === CAPA.arcada ? encendida(0.86) : encendida(0.3);
        celda(k, luz);
      }
      pano(a, d, z0, z0 + baja, nx, 1, 1, s0, baja);
      // Plantas altas.
      const grupos: [
        number,
        number
      ][] = [];
      if (pisos) {
        const s1 = celdas.length / 4;
        const moderna = c.estilo === 'moderno' || c.estilo === 'hotelm';
        const fila = Array.from({ length: nx }, (_, x) => {
          if (ciega)
            return torre ? (c.estilo === 'cristal' ? CAPA.cortina : CAPA.lamas) : CAPA.liso;
          if (moderna)
            return nx <= 2 && (ventanas + i) % 2 ? CAPA.persianas : nx > 4 && col(x) === 0 ? CAPA.persianas : CAPA.corredera;
          return -1;
        });
        for (let y = 0; y < pisos; y++)
          for (let x = 0; x < nx; x++) {
            const ultimo = y === pisos - 1;
            const primero = y === 0;
            let k = fila[x];
            if (medianera && baja + (y + 1) * hp < tapado + 1)
              k = CAPA.liso;
            else if (medianera && !torre)
              k = rnd() < 0.16 ? CAPA.cerrada : CAPA.liso;
            else if (k < 0)
              switch (c.estilo) {
                case 'belle':
                  k = ultimo && pisos > 2 ? CAPA.atico : primero || col(x) === 0 ? CAPA.puerta : ventanas % 3 ? CAPA.belle : CAPA.balconcillo;
                  break;
                case 'condamine':
                  k = ultimo && pisos > 3 && ventanas % 2 ? CAPA.atico : col(x) === 1 && !primero ? CAPA.balconcillo : rnd() < 0.27 ? CAPA.cerrada : CAPA.abierta;
                  break;
                case 'villa':
                  k = rnd() < 0.3 ? CAPA.cerrada : CAPA.abierta;
                  break;
                case 'piedra':
                  k = ultimo && pisos > 1 ? CAPA.atico : CAPA.colonial;
                  break;
                case 'colonial':
                  k = ultimo && pisos > 2 ? CAPA.atico : CAPA.colonial;
                  break;
                case 'iglesia':
                  k = x % 2 ? CAPA.arcos : CAPA.sillares;
                  break;
                case 'servicio':
                  k = y % 2 ? CAPA.oficina : CAPA.paneles;
                  break;
                case 'shop':
                  k = CAPA.shop;
                  break;
                case 'nave':
                  k = ultimo ? CAPA.rejilla : CAPA.chapa;
                  break;
                case 'comercio':
                  k = ultimo ? CAPA.paneles : col(x) === 0 ? CAPA.paneles : CAPA.cortina;
                  break;
                case 'hotel':
                  k = ultimo && pisos > 6 ? CAPA.rejilla : CAPA.hotel;
                  break;
                default: {
                  const maq = (pisos > 12 && ultimo) || (pisos > 26 && y % 17 === 14);
                  k = maq ? CAPA.rejilla : c.estilo === 'cristal' ? CAPA.cortina : c.estilo === 'lamas' ? CAPA.lamas : c.estilo === 'celosia' ? CAPA.celosia : CAPA.oficina;
                }
              }
            celda(k, encendida(prob));
          }
        pano(a, d, z0 + baja, top, nx, pisos, pisos, s1);
        if (!medianera && !ciega) {
          let ini = -1;
          for (let x = 0; x <= nx; x++) {
            const si = x < nx && fila[x] === CAPA.corredera;
            if (si && ini < 0)
              ini = x;
            if (!si && ini >= 0) {
              grupos.push([ini, x]);
              ini = -1;
            }
          }
        }
      }
      if (!medianera && !ciega)
        huecos.push({ a, d, n, L, nx, grupos });
      // Toldos de las tiendas, con caída y faldón.
      if (cerca < 95 && !medianera)
        for (const x of tiendas) {
          const at = (u: number, f: number): P => [a[0] + (d[0] - a[0]) * u / nx + n[0] * f, a[1] + (d[1] - a[1]) * u / nx + n[1] * f];
          const w = L / nx;
          const h = z0 + baja * 0.76;
          const f = 1.25;
          const A = at(x + 0.06, 0.04);
          const B = at(x + 0.94, 0.04);
          const C = at(x + 0.94, f);
          const D = at(x + 0.06, f);
          const r = w * 2.2;
          z.toldo.quad(V(D, h - 0.55), V(C, h - 0.55), V(B, h), V(A, h), tl, 0, 0, r, 1);
          z.toldo.quad(V(D, h - 0.80), V(C, h - 0.80), V(C, h - 0.55), V(D, h - 0.55), tl, 0, 0, r, 0.2);
          z.toldo.tri(V(A, h - 0.55), V(D, h - 0.55), V(A, h), tl);
          z.toldo.tri(V(C, h - 0.55), V(B, h - 0.55), V(B, h), tl);
        }
    }
    // Balcones: losa, frente y separaciones en los modernos; losa y hierro bajo cada puerta en los antiguos.
    const losa = (q: P[], h: number, e2: number, col: number[]) => {
      const [A, B, C, D] = q;
      z.obra.quad(V(D, h), V(C, h), V(B, h), V(A, h), col);
      z.obra.quad(V(A, h - e2), V(B, h - e2), V(C, h - e2), V(D, h - e2), col.map(v => v * 0.9));
      for (const [s, t] of [[D, C], [A, D], [C, B]] as [
        P,
        P
      ][])
        z.obra.quad(V(s, h - e2), V(t, h - e2), V(t, h), V(s, h), col);
    };
    const baranda = (s: P, t: P, h: number, tipo: Caso['alturaBaranda']) => {
      const w = Math.hypot(t[0] - s[0], t[1] - s[1]);
      const ux = (t[0] - s[0]) / w;
      const uy = (t[1] - s[1]) / w;
      const nn: P = [-uy * 0.03, ux * 0.03];
      const o = (q: P, k: number): P => [q[0] + nn[0] * k, q[1] + nn[1] * k];
      if (tipo === 'obra') {
        z.obra.quad(V(s, h), V(t, h), V(t, h + 0.95), V(s, h + 0.95), claro);
        z.obra.quad(V(o(t, -4), h), V(o(s, -4), h), V(o(s, -4), h + 0.95), V(o(t, -4), h + 0.95), claro);
        z.obra.quad(V(s, h + 0.95), V(t, h + 0.95), V(o(t, -4), h + 0.95), V(o(s, -4), h + 0.95), claro);
      }
      else {
        if (tipo === 'vidrio')
          z.vidrio.quad(V(s, h + 0.05), V(t, h + 0.05), V(t, h + 1.0), V(s, h + 1.0), [1, 1, 1]);
        else
          z.reja.quad(V(s, h), V(t, h), V(t, h + 1.02), V(s, h + 1.02), [1, 1, 1], 0, 0, w, 1);
        const m = tipo === 'vidrio' ? [0.55, 0.56, 0.57] : [0.02, 0.02, 0.022];
        z.obra.quad(V(o(s, 1), h + 1.0), V(o(t, 1), h + 1.0), V(o(t, 1), h + 1.06), V(o(s, 1), h + 1.06), m);
        z.obra.quad(V(o(s, 1), h + 1.06), V(o(t, 1), h + 1.06), V(o(t, -1), h + 1.06), V(o(s, -1), h + 1.06), m);
      }
    };
    if (cerca < 170 && (c.estilo === 'moderno' || c.estilo === 'hotelm')) {
      const vuelo = 1.1 + 0.5 * azar(b.o + 'w');
      for (const w of huecos)
        for (const [x0, x1] of w.grupos)
          for (let y = 0; y < pisos; y++) {
            const h = z0 + baja + y * hp + 0.02;
            const at = (u: number, f: number): P => [w.a[0] + (w.d[0] - w.a[0]) * u / w.nx + w.n[0] * f, w.a[1] + (w.d[1] - w.a[1]) * u / w.nx + w.n[1] * f];
            const m0 = x0 === 0 ? 0.04 : 0.0;
            const A = at(x0 + m0, 0);
            const B = at(x1 - (x1 === w.nx ? 0.04 : 0), 0);
            const C = at(x1 - (x1 === w.nx ? 0.04 : 0), vuelo);
            const D = at(x0 + m0, vuelo);
            losa([A, B, C, D], h, 0.2, claro);
            baranda(D, C, h, c.alturaBaranda);
            baranda(A, D, h, c.alturaBaranda);
            baranda(C, B, h, c.alturaBaranda);
            if (cerca < 80)
              for (let x = x0 + 2; x < x1; x += 2) {
                const q0 = at(x, 0);
                const q1 = at(x, vuelo * 0.96);
                z.obra.quad(V(q0, h), V(q1, h), V(q1, h + hp - 0.22), V(q0, h + hp - 0.22), claro);
                z.obra.quad(V(q1, h), V(q0, h), V(q0, h + hp - 0.22), V(q1, h + hp - 0.22), claro);
              }
          }
    }
    if (cerca < 150 && c.estilo === 'belle' && pisos)
      for (const w of huecos)
        for (let y = 0; y < pisos - (pisos > 2 ? 1 : 0); y++)
          for (let x = 0; x < w.nx; x++) {
            const primero = y === 0;
            const co = ((x + des) % pat + pat) % pat;
            if (!primero && co !== 0)
              continue;
            const h = z0 + baja + y * hp + 0.03;
            const junta = primero && ventanas % 2 === 0;
            const at = (u: number, f: number): P => [w.a[0] + (w.d[0] - w.a[0]) * u / w.nx + w.n[0] * f, w.a[1] + (w.d[1] - w.a[1]) * u / w.nx + w.n[1] * f];
            const a0 = junta ? 0 : 0.14;
            const A = at(x + a0, 0);
            const B = at(x + 1 - a0, 0);
            const C = at(x + 1 - a0, 0.72);
            const D = at(x + a0, 0.72);
            losa([A, B, C, D], h, 0.16, claro);
            baranda(D, C, h, 'hierro');
            if (!junta || x === 0)
              baranda(A, D, h, 'hierro');
            if (!junta || x === w.nx - 1)
              baranda(C, B, h, 'hierro');
          }
    // Molduras: imposta sobre la planta baja y cornisa o remate arriba, a inglete en las esquinas.
    const perfil = (lista: [
      number,
      number
    ][], base: number, col: number[]) => {
      const rs = lista.map(([f, h]) => ({ q: desplaza(p, f), h: base + h }));
      for (let k = 0; k + 1 < rs.length; k++)
        for (let i = 0; i < N; i++) {
          const j = (i + 1) % N;
          z.obra.quad(V(rs[k].q[i], rs[k].h), V(rs[k].q[j], rs[k].h), V(rs[k + 1].q[j], rs[k + 1].h), V(rs[k + 1].q[i], rs[k + 1].h), col);
        }
    };
    const clasico = ['belle', 'condamine', 'piedra', 'colonial', 'villa', 'shop', 'iglesia'].includes(c.estilo);
    if (detalle && clasico && pisos)
      perfil([[0, -0.22], [0.09, -0.16], [0.09, -0.02], [0.17, 0.02], [0.17, 0.12], [0, 0.16]], z0 + baja, claro);
    // [MC7] Lo bajo y lejano, sin cornisa, pretil ni casetas: no se ve, y en México son once mil casas.
    const pretil = c.techo === 'plano' ? (torre ? 1.6 : 1.0) : 0;
    const lejos = alto < 25 && aPista(cx, cy) > (e.nivel === 'alto' ? 420 : e.nivel === 'medio' ? 200 : 80);
    if (clasico && !lejos)
      perfil(detalle ? [[0, -0.55], [0.10, -0.50], [0.10, -0.34], [0.26, -0.22], [0.42, -0.06], [0.42, 0.08], [0, 0.14]] : [[0, -0.4], [0.35, -0.1], [0.35, 0.08], [0, 0.1]], top, claro);
    if (pretil && !lejos) {
      const ob = torre ? [0.42, 0.45, 0.47] : clasico ? claro : muro;
      perfil([[0.02, clasico ? 0.1 : 0], [0.02, pretil], [-0.28, pretil], [-0.28, -0.05]], top, ob);
    }
    // Tejado.
    const cel0 = (capa: number) => {
      const s = celdas.length / 4;
      celda(capa, 0);
      return s;
    };
    const plano = (q: P[], h: number, capa: number, col: number[]) => {
      const s = cel0(capa);
      for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(q.map(v => new THREE.Vector2(v[0], v[1])), [])) {
        const T = [q[i], q[j], q[k]];
        const uv = T.map(v => [v[0] / 3.3 - Math.floor(cx / 3.3) + 500, v[1] / 3.3 - Math.floor(cy / 3.3) + 500]);
        const or = area(T as P[]) > 0;
        const [A, B, C] = or ? [0, 2, 1] : [0, 1, 2];
        z.muros.tri(V(T[A], h), V(T[B], h), V(T[C], h), col, uv[A], uv[B], uv[C], [s, -1, -1, z0], tinte, [3.3, 3.3, 0]);
      }
    };
    const falda = (q0: P[], h0: number, q1: P[], h1: number, capa: number, col: number[], paso: number) => {
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N;
        const L = Math.hypot(q0[j][0] - q0[i][0], q0[j][1] - q0[i][1]);
        if (L < 0.05)
          continue;
        const m = Math.hypot(h1 - h0, Math.hypot(q1[i][0] - q0[i][0], q1[i][1] - q0[i][1]));
        const nx = Math.max(1, Math.round(L / paso));
        const ny = Math.max(1, capa === CAPA.mansarda ? 1 : Math.ceil(m / 3.3));
        const s = celdas.length / 4;
        for (let k = 0; k < nx * ny; k++)
          celda(L < 2.4 && capa === CAPA.mansarda ? CAPA.liso : capa, encendida(0.3));
        const ex: P = [(q0[j][0] - q0[i][0]) / L, (q0[j][1] - q0[i][1]) / L];
        const us = [q0[i], q0[j], q1[j], q1[i]].map(v => ((v[0] - q0[i][0]) * ex[0] + (v[1] - q0[i][1]) * ex[1]) / L * nx);
        const vt = capa === CAPA.mansarda ? 1 : m / 3.3;
        const f = [V(q0[i], h0), V(q0[j], h0), V(q1[j], h1), V(q1[i], h1)];
        const cl = [s, nx, ny, z0];
        const tm = [L / nx, capa === CAPA.mansarda ? m : 3.3, 0];
        z.muros.tri(f[0], f[1], f[2], col, [us[0], 0], [us[1], 0], [us[2], vt], cl, tinte, tm);
        z.muros.tri(f[0], f[2], f[3], col, [us[0], 0], [us[2], vt], [us[3], vt], cl, tinte, tm);
      }
    };
    let techo = c.techo;
    if (techo === 'mansarda') {
      const q = desplaza(p, -1.25);
      if (vale(p, q)) {
        falda(desplaza(p, -0.12), top + 0.1, q, top + 3.2, CAPA.mansarda, lin('#77808a'), 3.4);
        plano(q, top + 3.2, CAPA.chapa, lin('#8d959b'));
      }
      else
        techo = 'plano';
    }
    if (techo === 'teja') {
      const al = desplaza(p, 0.55);
      let D = 9;
      let q = desplaza(p, -D);
      while (D > 1.2 && !vale(p, q)) {
        D -= 0.35;
        q = desplaza(p, -D);
      }
      if (vale(p, q)) {
        const t = lin(c.tejado);
        falda(al, top + 0.02, q, top + 0.02 + (D + 0.55) * 0.42, CAPA.tejas, t, 3.3);
        plano(q, top + 0.02 + (D + 0.55) * 0.42, CAPA.tejas, t);
      }
      else
        techo = 'plano';
    }
    if (techo === 'plano') {
      plano(desplaza(p, -0.05), top, CAPA.cubierta, lin(e.id === 'monaco' ? (azar(b.o + 'q') < 0.4 ? '#c98e6d' : '#cfc7b8') : '#a9adae'));
      // Casetones de ascensor, maquinaria y chimeneas, siempre dentro de la planta.
      let li = 0;
      let lm = 0;
      for (let i = 0; i < N; i++) {
        const d = p[(i + 1) % N];
        const l = Math.hypot(d[0] - p[i][0], d[1] - p[i][1]);
        if (l > lm) {
          lm = l;
          li = i;
        }
      }
      const d = p[(li + 1) % N];
      const ex: P = [(d[0] - p[li][0]) / lm, (d[1] - p[li][1]) / lm];
      const ey: P = [-ex[1], ex[0]];
      const caja = (x: number, y: number, w: number, f: number, h: number, capa: number, col: number[]) => {
        const q: P[] = [[-w, -f], [-w, f], [w, f], [w, -f]].map(([u, v]) => [x + ex[0] * u / 2 + ey[0] * v / 2, y + ex[1] * u / 2 + ey[1] * v / 2] as P);
        const r = area(q) > 0 ? q.slice().reverse() : q;
        if (!r.every(v => dentro(p, v[0], v[1])))
          return false;
        if (lejos) return true;
        for (let i = 0; i < 4; i++) {
          const A = r[i];
          const B = r[(i + 1) % 4];
          const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
          const nx = Math.max(1, Math.round(L / 3.3));
          const s = celdas.length / 4;
          for (let k = 0; k < nx; k++)
            celda(capa === CAPA.liso && i === 0 && k === 0 ? CAPA.puerta : capa, 0);
          pano(A, B, top, top + h, nx, 1, h / 3.3, s, 3.3, col);
        }
        plano(r, top + h, CAPA.cubierta, lin('#b9b6ae'));
        if (e.nivel === 'bajo' || aPista(x, y) > 160)
          return true;
        if (capa === CAPA.liso) {
          // Caseta del ascensor: losa que vuela un palmo, con su canto.
          const s = desplaza(r, 0.28);
          for (let i = 0; i < 4; i++) {
            const j = (i + 1) % 4;
            z.obra.quad(V(s[i], top + h - 0.04), V(s[j], top + h - 0.04), V(s[j], top + h + 0.2), V(s[i], top + h + 0.2), claro);
            z.obra.quad(V(r[i], top + h - 0.04), V(r[j], top + h - 0.04), V(s[j], top + h - 0.04), V(s[i], top + h - 0.04), claro.map(v => v * 0.6));
          }
          z.obra.quad(V(s[0], top + h + 0.2), V(s[1], top + h + 0.2), V(s[2], top + h + 0.2), V(s[3], top + h + 0.2), lin('#a9a69e'));
          return true;
        }
        // Climatizadora: un ventilador por cada metro y medio, con su aro.
        const nv = Math.max(1, Math.round(w / 1.5));
        const R = Math.min(0.55, f * 0.4, w / nv * 0.42);
        for (let i = 0; i < nv; i++) {
          const u = ((i + 0.5) / nv - 0.5) * w;
          const c0: P = [x + ex[0] * u, y + ex[1] * u];
          const en = (k: number, rr: number): P => [c0[0] + Math.cos(k * Math.PI / 5) * rr, c0[1] + Math.sin(k * Math.PI / 5) * rr];
          for (let k = 0; k < 10; k++) {
            z.obra.quad(V(en(k + 1, R), top + h + 0.14), V(en(k, R), top + h + 0.14), V(en(k, R * 0.86), top + h + 0.14), V(en(k + 1, R * 0.86), top + h + 0.14), lin('#d6d8d8'));
            z.obra.quad(V(en(k + 1, R), top + h), V(en(k, R), top + h), V(en(k, R), top + h + 0.14), V(en(k + 1, R), top + h + 0.14), lin('#c3c6c6'));
            z.obra.tri(V(c0, top + h + 0.05), V(en(k + 1, R * 0.86), top + h + 0.05), V(en(k, R * 0.86), top + h + 0.05), lin(k % 2 ? '#22262a' : '#3a4045'));
          }
        }
        return true;
      };
      const cuantos = b.a > 1200 ? 6 : b.a > 350 ? 4 : 2;
      for (let k = 0, ok = 0; k < cuantos * 5 && ok < cuantos; k++) {
        const r = 0.62 * Math.sqrt(b.a);
        const x = cx + (rnd() - 0.5) * r;
        const y = cy + (rnd() - 0.5) * r;
        const tipo = ok % 3;
        if (caja(x, y, tipo === 0 ? 3.5 + rnd() * 2 : 1.6 + rnd() * 2.5, tipo === 0 ? 3 + rnd() * 1.5 : 1.2 + rnd(), tipo === 0 ? 2.7 : 1.1 + rnd() * 0.7, tipo === 0 ? CAPA.liso : CAPA.rejilla, tipo === 0 ? claro : lin('#c3c6c6')))
          ok++;
      }
    }
  }
  // ── Texturas ──
  const casillas = Math.ceil(celdas.length / 4 / ANCHO);
  const buf = new Uint8Array(ANCHO * casillas * 4);
  buf.set(celdas);
  const tCel = new THREE.DataTexture(buf, ANCHO, casillas, THREE.RGBAFormat);
  tCel.needsUpdate = true;
  const { a: tA, b: tB, c: tC } = worldTextures().fachadas;
  const uf = { uFA: { value: tA }, uFB: { value: tB }, uFC: { value: tC }, uCel: { value: tCel }, uPiedra: { value: new THREE.Color(e.ficha.facades.stone) }, uCalle: { value: new THREE.Color(e.ficha.facades.street) }, uDetalle: { value: e.nivel === 'alto' ? 1 : 0 }, uLuces: { value: 1 }, uGala: { value: e.id === 'las-vegas' ? 1 : 0 } };
  const matMuro = materialFachada(uf, e.u);
  const matMuelle = materialFachada(uf, e.u);
  matMuelle.side = THREE.DoubleSide;
  const matObra = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });
  const matReja = new THREE.MeshStandardMaterial({ map: reja(), alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.5, metalness: 0.4, color: 0x17181a });
  const matVidrio = new THREE.MeshStandardMaterial({ color: 0x9fb9bd, transparent: true, opacity: 0.34, side: THREE.DoubleSide, roughness: 0.08, metalness: 0.1, depthWrite: false });
  const matToldo = new THREE.MeshStandardMaterial({ vertexColors: true, map: rayas(), side: THREE.DoubleSide, roughness: 0.9 });
  const grupo = new THREE.Group();
  grupo.name = 'mundo-edificios';
  yield;
  for (const [k, z] of [...zonas, ['todo', suelto]] as [string, Zona][])
    for (const [n, m, mat] of [['muros', z.muros, matMuro], ['obra', z.obra, matObra], ['reja', z.reja, matReja], ['vidrio', z.vidrio, matVidrio], ['toldo', z.toldo, matToldo]] as [
      string,
      Malla,
      THREE.Material
    ][]) {
      if (!m.v.length)
        continue;
      const mesh = new THREE.Mesh(m.geo(), mat);
      mesh.name = `mundo-${n}:${k}`;
      mesh.castShadow = n !== 'vidrio' && n !== 'reja';
      mesh.receiveShadow = true;
      grupo.add(mesh);
      info.triangulos += m.v.length / 9;
    }
  return { grupo, info, uf, buenos, ocupado, pisa, materiales: { matMuro, matMuelle, matObra, matReja, matVidrio, matToldo } };
}
/** Barandilla de hierro (1 m de lado): barrotes, pasamanos y anillos. */
function reja(): THREE.Texture {
  if (typeof document === 'undefined')
    return new THREE.Texture();
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 256, 256);
  g.strokeStyle = g.fillStyle = '#fff';
  for (let k = 0; k < 9; k++)
    g.fillRect(k * 28.44 + 11, 0, 6, 256);
  g.fillRect(0, 0, 256, 10);
  g.fillRect(0, 48, 256, 6);
  g.fillRect(0, 238, 256, 8);
  g.lineWidth = 4;
  for (let k = 0; k < 9; k++) {
    g.beginPath();
    g.arc(k * 28.44 + 28.2, 29, 10, 0, 7);
    g.stroke();
    g.beginPath();
    g.arc(k * 28.44 + 28.2, 150, 11, 0, 7);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
function rayas(): THREE.Texture {
  if (typeof document === 'undefined')
    return new THREE.Texture();
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 8;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 64, 8);
  g.fillStyle = '#d8d2c6';
  g.fillRect(0, 0, 64, 8);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 32, 8);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function materialFachada(uf: Record<string, {
  value: any;
}>, u: Record<string, {
  value: any;
}>) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uf, u.uRelieve ? { uRelieve: u.uRelieve } : {}, { uRuido: u.uRuido, uCielo: u.uCielo, uHorizonte: u.uHorizonte, uNoche: u.uNoche });
    sh.vertexShader = `attribute vec4 aCel; attribute vec3 aAcento, aTam; flat varying vec4 vCel; flat varying vec3 vAc, vTam; varying vec2 vCuv; varying vec3 vPw, vNw;\n` + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vCel = aCel; vAc = aAcento; vTam = aTam; vCuv = uv; vPw = (modelMatrix * vec4(transformed, 1.0)).xyz; vNw = normalize(mat3(modelMatrix) * normal);');
    sh.fragmentShader = `precision highp sampler2DArray;
uniform sampler2DArray uFA, uFB, uFC; uniform sampler2D uCel, uRuido; uniform vec3 uPiedra, uCalle, uCielo, uHorizonte; uniform float uNoche, uDetalle, uLuces;
flat varying vec4 vCel; flat varying vec3 vAc, vTam; varying vec2 vCuv; varying vec3 vPw, vNw;
uniform float uGala;
${u.uRelieve ? SURFACE_GLSL : 'vec4 relieve(float c, vec2 p) { return vec4(0.0, 0.0, 0.82, 0.5); }'}
vec4 fRel = vec4(0.0);
float fVid = 0.0, fAo = 1.0, fMet = 0.0; vec3 fNor = vec3(0.0), fEmi = vec3(0.0);
float h1(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
` + sh.fragmentShader
      .replace('#include <color_fragment>', `{
 vec3 N = normalize(vNw), T = abs(N.y) > 0.95 ? vec3(1.0, 0.0, 0.0) : normalize(cross(vec3(0.0, 1.0, 0.0), N)), Bt = cross(N, T), V = normalize(cameraPosition - vPw);
 vec3 vt = vec3(dot(V, T), dot(V, Bt), dot(V, N)); vec2 dx = dFdx(vCuv), dy = dFdy(vCuv), cel = floor(vCuv), f; float dist = length(cameraPosition - vPw), px = 1.0 / max(1e-5, max(length(dx), length(dy)));
 if (vCel.y > 0.0) cel = clamp(cel, vec2(0.0), vCel.yz - 1.0); f = vCuv - cel; if (vCel.y < 0.0) f = fract(vCuv);
 int idx = int(vCel.x + 0.5) + (vCel.y > 0.0 ? int(cel.y + 0.5) * int(vCel.y + 0.5) + int(cel.x + 0.5) : 0); vec4 t = floor(texelFetch(uCel, ivec2(idx % ${ANCHO}, idx / ${ANCHO}), 0) * 255.0 + 0.5); float L = t.r, az = t.b / 255.0;
 vec2 q = f; vec2 gx = dx * vec2(1.0, -1.0), gy = dy * vec2(1.0, -1.0);
 // De cerca el hueco es hondo de verdad: se busca dónde corta la mirada al relieve de la pieza.
 if (dist < 60.0 && px > 60.0 && uDetalle > 0.5 && vCel.y > 0.0) { vec2 k = clamp(vt.xy / max(vt.z, 0.22), -3.5, 3.5) / vTam.xy; float d0 = -0.16, paso = 0.075, prev = d0, dp = 0.0; for (int i = 0; i < 10; i++) { float d = d0 + paso * float(i); vec2 r = clamp(f - k * d, 0.003, 0.997); float s = textureGrad(uFB, vec3(r.x, 1.0 - r.y, L), gx, gy).b * 1.5 - 0.5; if (s <= d) { float a = d - s, b = dp - prev; q = clamp(f - k * mix(prev, d, clamp(b / max(1e-4, a + b), 0.0, 1.0)), 0.003, 0.997); break; } prev = d; dp = s; q = r; } q = mix(q, f, smoothstep(40.0, 60.0, dist)); }
 vec3 uvw = vec3(q.x, 1.0 - q.y, L); vec4 A = textureGrad(uFA, uvw, gx, gy), B = textureGrad(uFB, uvw, gx, gy), C = textureGrad(uFC, uvw, gx, gy);
 fVid = C.r; fMet = A.b; fAo = A.g; vec3 muro = vColor.rgb; bool propio = L == 14.0 || L == 15.0 || L == 28.0 || L == 29.0 || L == 30.0 || L == 24.0;
 vec3 base = mix(muro, propio ? muro * 1.18 : uPiedra, C.b); base = mix(base, vAc * 1.15, C.g); vec3 col = base * A.r;
 if ((L == 8.0 || L == 23.0) && q.y > 0.72 && A.b > 0.9 && C.r < 0.3) { float qr = fract(az * 7.0); vec3 rot = qr < 0.30 ? vec3(0.80, 0.77, 0.70) : qr < 0.45 ? vec3(0.030, 0.085, 0.060) : qr < 0.60 ? vec3(0.035, 0.055, 0.110) : qr < 0.72 ? vec3(0.240, 0.032, 0.030) : qr < 0.86 ? vec3(0.030, 0.030, 0.033) : vec3(0.48, 0.33, 0.10); vec2 le = vec2(fract(q.x * 9.0 + az * 3.0), (q.y - 0.735) / 0.14); float letra = step(0.22, q.x) * step(q.x, 0.78) * step(0.30, le.y) * step(le.y, 0.72) * step(0.18, le.x) * step(le.x, 0.80) * step(0.25, h1(vec2(floor(q.x * 9.0 + az * 3.0), az * 91.0))); rot = mix(rot, dot(rot, vec3(0.33)) > 0.3 ? vec3(0.06) : vec3(0.85, 0.78, 0.62), letra); col = rot; fEmi += (rot * 0.5 + vec3(1.0, 0.86, 0.62) * letra * 1.6) * uNoche * uLuces; }
 // Vida de la fachada: manchas suaves, chorretones y la base más sucia.
 float man = texture2D(uRuido, vec2(dot(vPw, T), vPw.y) * 0.031 + az * 0.0).g, cho = texture2D(uRuido, vec2(dot(vPw, T) * 0.23, vPw.y * 0.011)).r; col *= mix(1.0, 0.80 + 0.34 * man, 0.75) * mix(1.0, 0.86 + 0.24 * cho, abs(N.y) < 0.5 ? 0.7 : 0.2);
 if (abs(N.y) < 0.5) col *= mix(0.80, 1.0, smoothstep(0.0, 1.6, vPw.y - vCel.w));
 // El grano del revoco o de la piedra: relieve fino y rugosidad.
 fRel = relieve(4.0, abs(N.y) > 0.7 ? vPw.xz : vec2(dot(vPw, T), vPw.y)); col *= 0.88 + 0.24 * fRel.w;
 vec2 nn = B.rg * 2.0 - 1.0; nn *= abs(nn.x) + abs(nn.y) < 0.02 ? 0.0 : 1.0; nn += fRel.xy * 0.27 * (1.0 - fVid); fNor = normalize(T * nn.x + Bt * nn.y + N * sqrt(max(0.05, 1.0 - dot(nn, nn))));
 if (fVid > 0.02) {
  // Vidrio: habitación en profundidad, cortinas y reflejo del cielo con cada hoja un pelo girada.
  float nit = smoothstep(1.2, 4.5, px), luz = mix(0.42, t.g / 255.0, max(nit, 0.35)), hoja = floor(q.x * 3.0) + cel.x * 3.0; vec2 gi = (vec2(h1(vec2(hoja, cel.y + 7.0)), h1(vec2(cel.y, hoja + 3.0))) - 0.5) * (vTam.z > 0.5 ? 0.045 : 0.03) * nit; vec3 R = reflect(-V, normalize(N + T * gi.x + Bt * gi.y)); float nv = max(vt.z, 0.0);
  vec3 cielo = mix(uHorizonte, uCielo, pow(clamp(R.y, 0.0, 1.0), 0.5)); float nub = texture2D(uRuido, R.xz / max(R.y, 0.12) * 0.06).g; cielo = mix(cielo, vec3(0.86), 0.5 * smoothstep(0.48, 0.75, nub) * (1.0 - uNoche)); float az2 = atan(R.z, R.x), perf = 0.05 + 0.34 * texture2D(uRuido, vec2(az2 * 0.55, 0.13)).g * texture2D(uRuido, vec2(floor(az2 * 26.0) * 0.137, 0.71)).r; vec3 ciudad = mix(uHorizonte * vec3(0.36, 0.34, 0.32), vec3(0.020, 0.018, 0.022) + step(0.72, h1(floor(vec2(az2 * 90.0, R.y * 80.0)))) * vec3(0.30, 0.21, 0.11), uNoche); vec3 ref = mix(ciudad, cielo, smoothstep(perf, perf + 0.03, R.y));
  float F = (vTam.z > 0.5 ? 0.30 : 0.055) + (vTam.z > 0.5 ? 0.70 : 0.90) * pow(1.0 - nv, 5.0); vec3 tin = vTam.z > 0.5 ? mix(vec3(1.0), vAc * 1.5, 0.55) : vec3(1.0);
  vec3 sala; { vec3 D = vec3(-vt.xy, -max(vt.z, 0.05)), p0 = vec3(q * vTam.xy, 0.0); float fo = 3.2 + 2.5 * az; vec3 tt = vec3((D.x > 0.0 ? vTam.x - p0.x : -p0.x) / (abs(D.x) < 1e-4 ? 1e-4 : D.x), (D.y > 0.0 ? vTam.y - p0.y : -p0.y) / (abs(D.y) < 1e-4 ? 1e-4 : D.y), fo / -D.z); float tm = min(tt.x, min(tt.y, tt.z)); vec3 hp = p0 + D * tm; float hond = clamp(-hp.z / fo, 0.0, 1.0); vec3 pared = mix(vec3(0.62, 0.54, 0.44), vec3(0.50, 0.55, 0.58), fract(az * 5.3)); vec3 cs = tm == tt.y ? (D.y > 0.0 ? vec3(0.80) + 1.6 * step(abs(hp.x / vTam.x - 0.5), 0.10) * step(abs(hond - 0.5), 0.22) : vec3(0.26, 0.20, 0.15)) : pared * (tm == tt.z ? 0.9 : 0.7); if (tm == tt.z) { vec2 mu = hp.xy / vTam.xy; cs *= mu.y < 0.36 && abs(mu.x - 0.3 - 0.4 * az) < 0.24 ? 0.35 : abs(mu.x - 0.6 + 0.3 * az) < 0.10 && abs(mu.y - 0.62) < 0.12 ? 0.5 : 1.0; }
   sala = cs * mix(1.0, 0.55, hond); sala = mix(vec3(0.40, 0.36, 0.31), sala, smoothstep(10.0, 34.0, px)); }
  float cor = L == 8.0 || L == 23.0 || L == 11.0 || L == 22.0 || L == 27.0 ? 0.5 : fract(az * 11.0); float cort = cor < 0.42 && vTam.z < 0.5 ? 1.0 - smoothstep(0.0, 0.02, abs(abs(q.x - 0.5) - 0.5) - 0.26 - 0.16 * cor) : 0.0; cort *= 0.86 + 0.14 * sin(q.x * vTam.x * 60.0); if (cor > 0.80) cort = step(0.45 + 0.4 * fract(az * 17.0), q.y); cort = mix(0.3, cort, nit);
  vec3 calida = mix(vec3(1.0, 0.70, 0.38), vec3(0.92, 0.95, 1.0), vTam.z > 0.5 ? step(0.35, fract(az * 3.7)) : step(0.82, fract(az * 3.7))); vec3 dia = mix(sala * 0.10, vec3(0.62, 0.58, 0.50) * 0.42, cort) * uHorizonte * 1.3, noc = mix(sala, vec3(0.85, 0.72, 0.52) * 0.75, cort) * calida * luz * luz * 1.7 * uLuces + vec3(0.006, 0.007, 0.010);
  fEmi += fVid * (mix(dia, noc, uNoche) * tin * (1.0 - F) + ref * F * tin); col *= 1.0 - fVid;
 }
 // De noche la calle ilumina los pisos bajos.
 float alt = max(0.0, vPw.y - vCel.w), tono = h1(vAc.xy * 91.0 + vAc.z * 37.0 + vTam.x * 13.0); vec3 calle = mix(uCalle, vec3(1.0, 0.95, 0.86), smoothstep(0.25, 0.75, tono)); fEmi += col * calle * uNoche * (0.34 * exp(-alt / 6.5) + 0.05 + 0.16 * step(0.72, tono) * exp(-alt / 40.0)) * fAo; if (uGala > 0.5) { float g = fract(tono * 7.3); vec3 gala = g < 0.40 ? vec3(1.0, 0.66, 0.30) : g < 0.55 ? vec3(1.0, 0.26, 0.52) : g < 0.70 ? vec3(0.42, 0.40, 1.0) : g < 0.82 ? vec3(0.20, 0.72, 1.0) : vec3(1.0, 0.90, 0.74); fEmi += col * gala * uNoche * (0.55 * exp(-alt / 34.0) + 0.16) * (1.0 - fVid) * fAo; }
 diffuseColor.rgb = col; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(mix(0.92, 0.42, fMet) * fRel.z / 0.82, 0.2, 1.0), 0.10, fVid);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.25 * step(0.7, fMet) * (1.0 - fVid);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize((viewMatrix * vec4(fNor, 0.0)).xyz);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += fEmi;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= fAo; reflectedLight.directDiffuse *= mix(1.0, fAo, 0.55);');
  };
  return m;
}
