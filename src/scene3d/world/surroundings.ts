// [MC] lo que rodea a los edificios. Mar y costa de verdad, montaña, calles, aceras, jardines, árboles y
// farolas de OpenStreetMap. Las calles van en una máscara que lee el propio suelo, así siguen el terreno sin pegotes.
import * as THREE from 'three';
import type { QualityLevel } from '../../settings/quality';
import type { CircuitCharacter, PlantKind } from './character';
import { CAMPUS, PAVED } from './paved';
import { WOOD_KINDS, woodsOf } from './woods';
import { worldTextures, type Datos } from './data';
import { basins, basinSize, farTone } from './coast';
import type { Solids } from './solids';
type P = [
  number,
  number
];
const en = (p: P[], x: number, y: number) => {
  let ok = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0])
      ok = !ok;
  return ok;
};
const suave = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const azar = (n: number) => {
  let a = (n * 2654435761) | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
const ruido = (x: number, y: number) => {
  const h = (i: number, j: number) => {
    const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const i = Math.floor(x);
  const j = Math.floor(y);
  const u = suave(0, 1, x - i);
  const v = suave(0, 1, y - j);
  return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
};
/** Sin navegador (pruebas) no hay lienzo: uno que acepta cualquier trazo y no pinta nada. */
const SIN_LIENZO: any = new Proxy(function () { }, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : SIN_LIENZO), set: () => true, apply: () => SIN_LIENZO });
export const REGION: Record<string, [
  number,
  number,
  number,
  number
]> = { monaco: [-450, -560, 1650, 1800], 'marina-bay': [-500, -400, 2050, 1950], baku: [-400, -400, 2550, 2550], jeddah: [-450, -400, 3150, 2100], 'las-vegas': [-350, -400, 2750, 2050], melbourne: [-450, -350, 2150, 2450], zandvoort: [-500, -450, 1750, 1500], 'mexico-city': [-400, -300, 2050, 1750], austin: [-250, -250, 2130, 2080], montreal: [-450, -300, 1300, 2600], barcelona: [-300, -300, 1700, 1900], 'yas-marina': [-350, -500, 1500, 2450], monza: [-150, -150, 1800, 2750], suzuka: [-250, -250, 2550, 1700], miami: [-250, -300, 2150, 1250], interlagos: [-250, -250, 1300, 1700], spa: [-250, -250, 1900, 2700], hungaroring: [-250, -250, 1730, 1860], bahrain: [-250, -250, 1850, 1430], shanghai: [-250, -250, 1840, 1750], silverstone: [-250, -250, 1690, 2360], lusail: [-250, -250, 1950, 1580], spielberg: [-250, -250, 1630, 1650] };
/** Circuitos de calle: lo que no es calle ni jardín está pavimentado. En los demás manda el suelo de su ficha. */
export const URBANO: readonly string[] = ['monaco', 'marina-bay', 'baku', 'jeddah', 'las-vegas'];
/** Contorno del mar abierto de Mónaco: la costa de verdad entre la Roca y el Larvotto, cerrada mar adentro. */
export function marAbierto(id: string, d: Datos): P[] | null {
  if (id !== 'monaco')
    return null;
  const t = (a: P, b: P) => d.costa.find(c => Math.hypot(c[0][0] - a[0], c[0][1] - a[1]) < 6 && Math.hypot(c[c.length - 1][0] - b[0], c[c.length - 1][1] - b[1]) < 6) ?? [];
  const cad = [t([331, 1511], [738, 1243]), t([738, 1243], [756, 1219]), t([756, 1219], [773, 1130]), t([773, 1130], [1060, 710]), t([1060, 710], [288, 692]), t([288, 692], [919, 724]), t([919, 724], [874, 577]), t([874, 577], [951, 232]), t([951, 232], [1152, -107])].flat();
  return [...cad, [1500, -700], [2300, -1500], [9000, -4200], [9000, 9000], [-3200, 9000], [-1500, 2900], [-520, 2150]];
}
/** Altura del monte (y si estamos en él): sube tierra adentro desde la última fila de casas. */
export function monte(id: string, d: Datos, casas: P[][], ground: (x: number, y: number) => number, mar: P[] | null) {
  if (id !== 'monaco')
    return { s: () => -1, h: ground };
  const n: P = [-0.806, -0.592];
  const s0 = casas.flat().map(q => q[0] * n[0] + q[1] * n[1]).sort((a, b) => a - b);
  const corte = s0[Math.floor(s0.length * 0.985)] + 10;
  const [X0, Y0, X1, Y1] = REGION[id];
  const s = (x: number, y: number) => x * n[0] + y * n[1] - corte;
  const h = (x: number, y: number) => {
    const v = s(x, y);
    const g = ground(Math.min(X1, Math.max(X0, x)), Math.min(Y1, Math.max(Y0, y)));
    if (v <= 0)
      return g;
    const a = x * 0.592 - y * 0.806;
    const lomas = ruido(a / 620 + 3, v / 700) * 0.6 + ruido(a / 260, v / 260 + 9) * 0.28 + ruido(a / 90 + 5, v / 90) * 0.12;
    const alto = 0.34 * Math.min(v, 380) + 0.62 * Math.max(0, Math.min(v, 1150) - 380) + 0.05 * Math.max(0, v - 1150);
    return g + alto * (0.55 + 0.9 * lomas) * suave(0, 60, v) + (v > 300 ? 26 * (ruido(a / 45, v / 45) - 0.5) : 0);
  };
  void mar;
  return { s, h };
}
/** La Roca de Mónaco: una mesa de 46 m con cortados, entre el puerto y Fontvieille. */
/** La Roca baja en rampa hacia la pista en vez de cortarse a pico. */
let freno: (x: number, y: number) => number = () => 1;
export const ponFreno = (f: typeof freno) => {
  freno = f;
};
export const roca = (id: string, x: number, y: number) => {
  if (id !== 'monaco')
    return 0;
  if (mesa) {
    const d = mesa(x, y);
    if (d <= 0)
      return 0;
    const h = 48 * suave(0, 27, d + 7 * (ruido(x / 19, y / 19) - 0.5));
    return h > 0.01 ? h * freno(x, y) : 0;
  }
  const ax = 345;
  const ay = 1268;
  const bx = 690;
  const by = 1212;
  const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
  const d = Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) + 9 * (ruido(x / 23, y / 23) - 0.5);
  const h = 46 * suave(92, 62, d);
  return h > 0.01 ? h * freno(x, y) : 0;
};
let mesa: ((x: number, y: number) => number) | null = null;
export const ponMesa = (f: typeof mesa) => {
  mesa = f;
};
export function* entorno(e: {
  sol: Solids;
  ficha: CircuitCharacter;
  detalle: QualityLevel;
  region: [number, number, number, number];
  track: any;
  id: string;
  ground: (x: number, y: number) => number;
  u: any;
  ed: any;
  sc: any;
  items: any[];
  d: Datos;
  mar: P[] | null;
  monte: {
    s: (x: number, y: number) => number;
    h: (x: number, y: number) => number;
  };
  nivel: number | null;
  puerto: P[] | null;
  vetado: (x: number, y: number) => boolean;
  /** Metros hasta la barrera, valla o cartel más cercano (más de 5, infinito). */
  valla: (x: number, y: number) => number;
  /** Si una copa (radio y alturas) se pone delante de una cámara de televisión. */
  tapa: (x: number, y: number, r: number, z0: number, z1: number) => boolean;
  carril?: {
    x: number;
    y: number;
  }[];
  ancho?: number;
  servicio?: {
    x: number;
    y: number;
  }[];
  boxes?: {
    x: number;
    y: number;
  }[];
  ladera?: any;
  cesped?: P[][];
  /** Sitios de los árboles del kit y de las matas del terreno. */
  arboles?: { x: number; y: number }[];
  /** Calles de los barrios que el mapa no trae. */
  barrios?: { w: number; p: P[] }[];
  matas?: { x: number; y: number }[];
}) {
  const { id, track, u, ed, d, mar, sol } = e;
  const esM = id === 'monaco';
  const [X0, Y0, X1, Y1] = e.region;
  const half = (track.trackWidthMeters || 12) / 2;
  const eje = track.points as {
    x: number;
    y: number;
  }[];
  const grupo = new THREE.Group();
  grupo.name = 'mundo-entorno';
  const rejE = new Map<string, {
    x: number;
    y: number;
  }[]>();
  for (const q of eje) {
    const k = `${Math.floor(q.x / 40)},${Math.floor(q.y / 40)}`;
    (rejE.get(k) ?? rejE.set(k, []).get(k)!).push(q);
  }
  const aPista = (x: number, y: number) => {
    let m = 1600;
    const i = Math.floor(x / 40);
    const j = Math.floor(y / 40);
    for (let p = -1; p <= 1; p++)
      for (let q = -1; q <= 1; q++)
        for (const o of rejE.get(`${i + p},${j + q}`) ?? [])
          m = Math.min(m, (o.x - x) ** 2 + (o.y - y) ** 2);
    return Math.sqrt(m);
  };
  // ── Máscaras del suelo: calle, acera y jardín; mar, luz de farolas y sombra al pie de las casas. ──
  const L = e.detalle === 'alto' ? 2048 : 1024;
  const lienzo = (): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } => {
    if (typeof document === 'undefined')
      return { c: SIN_LIENZO, g: SIN_LIENZO };
    const c = document.createElement('canvas');
    c.width = c.height = L;
    const g = c.getContext('2d')!;
    g.fillStyle = '#000';
    g.fillRect(0, 0, L, L);
    g.setTransform(L / (X1 - X0), 0, 0, L / (Y1 - Y0), -X0 * L / (X1 - X0), -Y0 * L / (Y1 - Y0));
    g.lineJoin = g.lineCap = 'round';
    return { c, g };
  };
  const pega = (g: CanvasRenderingContext2D, px: number, fn: (h: CanvasRenderingContext2D) => void) => {
    const t = lienzo();
    t.g.globalCompositeOperation = 'lighter';
    fn(t.g);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'lighter';
    g.filter = px ? `blur(${px}px)` : 'none';
    g.drawImage(t.c, 0, 0);
    g.restore();
  }; // un solo desenfoque por capa, no uno por pieza
  const A = lienzo();
  const B = lienzo();
  const C = lienzo();
  const traza = (g: CanvasRenderingContext2D, p: P[], cierra = false) => {
    g.beginPath();
    p.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])));
    if (cierra)
      g.closePath();
  };
  const pista = (g: CanvasRenderingContext2D, w: number) => {
    g.globalCompositeOperation = 'source-over';
    g.filter = 'none';
    g.strokeStyle = '#000';
    g.lineWidth = w;
    g.beginPath();
    eje.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
    g.closePath();
    g.stroke();
    if (e.carril) {
      g.lineWidth = w > 0 ? (e.ancho ?? 4) + (e.servicio ? 0.4 : 4) : 0;
      g.beginPath();
      e.carril.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
      g.stroke();
      if (e.servicio) {
        g.fillStyle = '#000';
        g.beginPath();
        e.servicio.forEach((q: any, i: number) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
        g.closePath();
        g.fill();
      }
      else if (e.boxes) {
        g.lineWidth = 34;
        g.beginPath();
        e.boxes.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
        g.stroke();
      }
    }
  };
  // Donde el mapa no trae las calles de barrio: asfalto alrededor de cada manzana y su acera pegada a la fachada.
  const barrio = !esM && id !== 'marina-bay';
  if (barrio)
    pega(A.g, 1, g => {
      g.globalCompositeOperation = 'source-over';
      g.lineJoin = g.lineCap = 'round';
      if (URBANO.includes(id)) {
        g.strokeStyle = '#0f0';
        g.lineWidth = 2 * half + 74;
        g.beginPath();
        eje.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)));
        g.closePath();
        g.stroke();
      }
      if (id === 'miami') {
        // Fuera del recinto, césped; dentro, el gran aparcamiento con sus islas de hierba al pie de cada palmera.
        g.fillStyle = '#00f'; g.beginPath(); g.rect(-6000, -6000, 14000, 14000); CAMPUS.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath(); g.fill('evenodd');
        for (const q of d.arboles) { g.beginPath(); g.arc(q[0], q[1], 5.5, 0, 7); g.fill(); }
      }
      for (const [c, w] of (URBANO.includes(id) ? [['#0f0', 58]] : id === 'interlagos' ? [['#0f0', 20]] : []) as [string, number][]) {
        g.strokeStyle = c;
        g.lineWidth = w;
        g.beginPath();
        for (const x of ed.buenos) {
          if (x.b.a < 90 || /roof|kiosk/.test(x.b.t)) continue;
          x.p.forEach((q: P, i: number) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])));
          g.closePath();
        }
        g.stroke();
      }
      for (const [c, w] of [['#0f0', 5], ['#f00', 0]] as [string, number][]) {
        g.strokeStyle = c;
        for (const s of e.barrios ?? []) {
          g.lineWidth = s.w + w;
          traza(g, s.p);
          g.stroke();
        }
      }
      g.fillStyle = '#000';
      for (const v of d.verde) {
        traza(g, v, true);
        g.fill();
      }
    });
  yield;
  if (PAVED[id])
    pega(A.g, 1, g => {
      g.globalCompositeOperation = 'source-over';
      for (const p of PAVED[id]) {
        traza(g, p, true);
        g.strokeStyle = '#0f0';
        g.lineWidth = 5;
        g.stroke();
        g.fillStyle = '#f00';
        g.fill();
      }
    });
  const aceras = d.calles.filter(c => c.w > 4);
  const sendas = d.calles.filter(c => c.w <= 4);
  pega(A.g, 1, g => {
    g.fillStyle = '#00f';
    for (const v of d.verde) {
      traza(g, v, true);
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  });
  pega(A.g, 1, g => {
    g.globalCompositeOperation = 'lighten';
    g.strokeStyle = '#0f0';
    for (const c of aceras) {
      g.lineWidth = c.w + 5;
      traza(g, c.p);
      g.stroke();
    }
    for (const c of sendas) {
      g.lineWidth = c.w + 0.6;
      traza(g, c.p);
      g.stroke();
    }
    g.strokeStyle = '#f00';
    for (const c of aceras) {
      g.lineWidth = c.w;
      traza(g, c.p);
      g.stroke();
    }
  });
  yield;
  pista(A.g, 2 * half + 13);
  if (mar)
    pega(B.g, 1, g => {
      g.fillStyle = '#f00';
      traza(g, mar, true);
      g.fill();
    });
  yield;
  pega(B.g, 4, g => {
    g.globalCompositeOperation = 'lighten';
    g.fillStyle = '#00f';
    g.beginPath();
    for (const x of ed.buenos) {
      x.p.forEach((q: P, i: number) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])));
      g.closePath();
    }
    g.fill();
  });
  // Bajo los árboles, el suelo en sombra.
  if (d.bosque?.length && !esM)
    pega(B.g, 3, g => { g.globalCompositeOperation = 'source-over'; g.fillStyle = 'rgb(0,0,88)'; woodsOf(id, d.bosque, eje, half, 'bajo').paint(g); g.strokeStyle = '#000'; g.lineWidth = 2 * half + 26; g.beginPath(); eje.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); g.closePath(); g.stroke(); });
  B.g.globalCompositeOperation = 'lighter';
  C.g.fillStyle = '#f00';
  C.g.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
  yield;
  pista(C.g, 2 * half + 13);
  C.g.globalCompositeOperation = 'source-over';
  const lagos = (e.sc.water as {
    x: number;
    y: number;
  }[][]).map(w => ({ p: w.map(q => [q.x, q.y] as P), x0: Math.min(...w.map(q => q.x)), x1: Math.max(...w.map(q => q.x)), y0: Math.min(...w.map(q => q.y)), y1: Math.max(...w.map(q => q.y)) }));
  const farolas: {
    x: number;
    y: number;
    a: number;
  }[] = [];
  const libre = (x: number, y: number, r = 0.6) => aPista(x, y) > half + 7 && !ed.ocupado(x, y, r) && !(mar && en(mar, x, y)) && !lagos.some(w => x > w.x0 && x < w.x1 && y > w.y0 && y < w.y1 && en(w.p, x, y)) && e.monte.s(x, y) < 0;
  for (const c of aceras) {
    yield;
    let resto = 9;
    let lado = 1;
    for (let i = 0; i + 1 < c.p.length; i++) {
      const [p, q] = [c.p[i], c.p[i + 1]];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      let s = resto;
      for (; s < l; s += 25) {
        const nx = -(q[1] - p[1]) / l;
        const ny = (q[0] - p[0]) / l;
        const w = c.w / 2 + 0.7;
        const x = p[0] + (q[0] - p[0]) * s / l + nx * w * lado;
        const y = p[1] + (q[1] - p[1]) * s / l + ny * w * lado;
        if (libre(x, y) && !e.vetado(x, y) && !farolas.some(f => Math.hypot(f.x - x, f.y - y) < 14))
          farolas.push({ x, y, a: Math.atan2(-ny * lado, -nx * lado) });
        lado = -lado;
      }
      resto = s - l;
    }
  }
  if (!mar) {
    pega(B.g, 0, g => {
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = '#f00';
      g.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
    });
    B.g.save();
    B.g.globalCompositeOperation = 'multiply';
    B.g.strokeStyle = '#0ff';
    B.g.lineWidth = 2 * half + 16;
    B.g.beginPath();
    eje.forEach((q, i) => (i ? B.g.lineTo(q.x, q.y) : B.g.moveTo(q.x, q.y)));
    B.g.closePath();
    B.g.stroke();
    // El carril de boxes y su zona de trabajo, con su asfalto: el pavimento de la calle no los pisa.
    if (e.carril) {
      B.g.lineWidth = (e.ancho ?? 4) + 0.4;
      B.g.beginPath();
      e.carril.forEach((q, i) => (i ? B.g.lineTo(q.x, q.y) : B.g.moveTo(q.x, q.y)));
      B.g.stroke();
      B.g.fillStyle = '#0ff';
      B.g.beginPath();
      (e.servicio ?? []).forEach((q: any, i: number) => (i ? B.g.lineTo(q.x, q.y) : B.g.moveTo(q.x, q.y)));
      B.g.closePath();
      B.g.fill();
    }
    B.g.restore();
  }
  B.g.filter = 'none';
  for (const f of farolas) {
    yield;
    const x = f.x + Math.cos(f.a) * 1.6;
    const y = f.y + Math.sin(f.a) * 1.6;
    const r = 17;
    const g = B.g.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(0,205,0,1)');
    g.addColorStop(0.25, 'rgba(0,120,0,1)');
    g.addColorStop(0.6, 'rgba(0,30,0,1)');
    g.addColorStop(1, 'rgba(0,0,0,1)');
    B.g.fillStyle = g;
    B.g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  const tex = (c: HTMLCanvasElement) => {
    const t = typeof document === 'undefined' ? new THREE.Texture() : new THREE.CanvasTexture(c);
    t.flipY = false;
    t.userData.once = true;
    t.anisotropy = 8;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    return t;
  };
  const uf = { uEnt: { value: 1 }, uMarA: { value: mar ? 1 : 0 }, uUrb: { value: mar || !URBANO.includes(id) ? 0 : 1 }, uUrbC: { value: id === 'marina-bay' ? new THREE.Color(0.150, 0.144, 0.134) : new THREE.Color(e.ficha.ground.paving).multiplyScalar(0.62) }, uCajaE: { value: new THREE.Vector4(X0, Y0, 1 / (X1 - X0), 1 / (Y1 - Y0)) }, uFarol: { value: barrio && URBANO.includes(id) ? 1 : 0 }, uLejos: { value: barrio ? new THREE.Vector4(...farTone(id, e.ficha).toArray(), 1) : new THREE.Vector4() }, uMasA: { value: tex(A.c) }, uMasB: { value: tex(B.c) }, uMasC: { value: tex(C.c) }, uPav: { value: esM ? 1 : 0 }, uPieza: ed.uf.uFA, uLuzCalle: { value: new THREE.Color(e.ficha.facades.street) } };
  /** El suelo del juego, con las calles, aceras y jardines del mapa pintados encima. Va después del de `WorldLook`. */
  const suelo = (m: THREE.Material) => {
      if (m.userData.mundoSuelo)
        return;
      m.userData.mundoSuelo = true;
      const antes = m.onBeforeCompile;
      const k0 = m.customProgramCacheKey.bind(m);
      m.onBeforeCompile = function (sh, r) {
        antes.call(this, sh, r);
        Object.assign(sh.uniforms, uf);
        sh.fragmentShader = 'precision highp sampler2DArray;\nuniform sampler2DArray uPieza; uniform float uEnt, uMarA, uUrb, uFarol; uniform vec3 uUrbC; uniform vec4 uCajaE, uLejos; uniform sampler2D uMasA, uMasB, uMasC; uniform float uPav; uniform vec3 uLuzCalle; vec3 aaaLuz = vec3(0.0);\n' + sh.fragmentShader.replace('#include <alphamap_fragment>', `#include <alphamap_fragment>
 { vec2 muv = (vAsp.xz - uCajaE.xy) * uCajaE.zw; vec2 du = max(abs(muv - 0.5) - 0.5, 0.0); float dentroE = du.x + du.y > 0.0 ? 0.0 : uEnt; vec3 ma = texture2D(uMasA, muv).rgb, mb = texture2D(uMasB, muv).rgb; vec4 r1 = texture2D(uRuido, vAsp.xz * 0.61), r2 = texture2D(uRuido, vAsp.zx * 0.043 + 0.3);
   vec3 ejeX = dFdx(vAsp), ejeY = dFdy(vAsp), N = normalize(cross(ejeX, ejeY)); float dl = length(cameraPosition - vAsp), w = clamp((length(ejeX.xz) + length(ejeY.xz)) * 0.5, 0.05, 0.5), calle = smoothstep(0.5 - w, 0.5 + w, ma.r), acera = smoothstep(0.5 - w, 0.5 + w, ma.g) * (1.0 - calle), jardin = smoothstep(0.5 - w, 0.5 + w, ma.b) * (1.0 - calle) * (1.0 - acera);
   vec2 qm = vec2(vAsp.x * -N.z + vAsp.z * N.x, vAsp.y) / 3.3, fm = fract(qm); vec4 pm = textureLod(uPieza, vec3(fm.x, 1.0 - fm.y, 30.0), clamp(log2(max(dl, 1.0) * 0.25), 0.0, 7.0)); vec3 cc = diffuseColor.rgb; vec2 lo = abs(fract(vAsp.xz / 0.9) - 0.5); float jl = smoothstep(0.455, 0.485, max(lo.x, lo.y)) * smoothstep(45.0, 8.0, dl), bord = smoothstep(0.70, 0.52, ma.g) * acera;
   cc = mix(cc, uUrbC * (0.75 + 0.5 * r2.g) * (0.88 + 0.24 * r1.r) * (1.0 - 0.3 * jl), uUrb * smoothstep(0.35, 0.65, mb.r)); cc = mix(cc, mix(vec3(0.120, 0.118, 0.115), vec3(0.235, 0.222, 0.198), smoothstep(13.0, 26.0, vAsp.y)) * (0.78 + 0.44 * r2.g) * (0.88 + 0.24 * r1.r) * (1.0 - 0.25 * jl * smoothstep(13.0, 26.0, vAsp.y)), uPav * smoothstep(0.35, 0.65, texture2D(uMasC, muv).r)); cc = mix(cc, vec3(0.092, 0.090, 0.088) * (0.75 + 0.5 * r1.r) * (0.8 + 0.4 * r2.g), calle); cc = mix(cc, mix(vec3(0.30, 0.275, 0.24), vec3(0.20, 0.19, 0.175), uNoche) * (0.8 + 0.4 * r2.g) * (0.9 + 0.2 * r1.r) * (1.0 - 0.35 * jl), acera); cc = mix(cc, cc * 1.35, bord * 0.6); cc = mix(cc, mix(vec3(0.045, 0.085, 0.022), vec3(0.11, 0.165, 0.05), 0.6 * r2.g + 0.4 * r1.r), jardin);
   cc = mix(cc, vec3(0.60, 0.53, 0.41) * pm.r * pm.g * (0.72 + 0.5 * r2.g), uMarA * step(abs(N.y), mix(0.62, 0.84, uPav))); cc *= 1.0 - 0.50 * smoothstep(0.03, 0.55, mb.b); aaaLuz = (uLuzCalle * mb.g + vec3(0.075, 0.070, 0.066) * uUrb * mb.r + uFarol * mb.r * mix(uLuzCalle, vec3(1.0, 0.92, 0.80), step(0.35, fract(sin(dot(floor(vAsp.xz / 37.0), vec2(12.9, 78.2))) * 4375.5))) * 0.42 * smoothstep(0.50, 0.0, length(fract(vAsp.xz / 37.0) - 0.5 - 0.32 * (fract(sin(vec2(dot(floor(vAsp.xz / 37.0), vec2(7.3, 51.7)), dot(floor(vAsp.xz / 37.0), vec2(63.1, 5.9)))) * 1375.5) - 0.5))) * step(0.45, fract(sin(dot(floor(vAsp.xz / 37.0), vec2(39.3, 11.1))) * 2375.5))) * uNoche * dentroE; diffuseColor.rgb = mix(mix(diffuseColor.rgb, uLejos.rgb * (0.7 + 0.6 * texture2D(uRuido, vAsp.xz * 0.0031).g) * (0.8 + 0.4 * r2.g), uLejos.w), cc, dentroE * mix(1.0, smoothstep(0.0, 0.07, 0.5 - max(abs(muv.x - 0.5), abs(muv.y - 0.5))), uLejos.w * (1.0 - uUrb)));
   if (uEnt * uMarA > 0.5 && (dentroE < 0.5 || mb.r > 0.5 || vRoad.z > 7.5)) discard; }`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * aaaLuz * 3.2;');
      };
      m.customProgramCacheKey = () => k0() + '|mundoS';
      m.needsUpdate = true;
    };
  // ── Mar, muelles y montaña ──
  yield;
  if (mar && e.nivel !== null) {
    const agua = new THREE.Mesh(new THREE.PlaneGeometry(18000, 18000).rotateX(-Math.PI / 2), materialMar(u, uf));
    agua.position.set(3000, e.nivel, 2500);
    agua.renderOrder = -12;
    agua.name = 'mundo-mar';
    grupo.add(agua);
    const pos: number[] = [];
    const nor: number[] = [];
    const uv: number[] = [];
    const co: number[] = [];
    const cel: number[] = [];
    const ac: number[] = [];
    const ta: number[] = [];
    const C = new THREE.Color('#d8ccb4');
    for (let i = 0; i < mar.length - 8; i++) {
      const p = mar[i];
      const q = mar[i + 1];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const k = Math.max(1, Math.ceil(l / 6));
      if (l < 0.3 || l > 300)
        continue;
      const tope = (a: P) => (e.puerto && en(e.puerto, a[0], a[1]) ? e.nivel! + 0.78 : Math.max(e.nivel! + 0.9, e.ground(a[0], a[1]) + 0.2));
      for (let j = 0; j < k; j++) {
        const f = (t: number): P => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
        const a0 = f(j / k);
        const b0 = f((j + 1) / k);
        const ha = tope(a0);
        const hb = tope(b0);
        const y = e.nivel - 2;
        const n = [-(q[1] - p[1]) / l, 0, (q[0] - p[0]) / l];
        const V = [[a0[0], y, a0[1], 0, 0], [b0[0], y, b0[1], 1, 0], [b0[0], hb, b0[1], 1, 1], [a0[0], ha, a0[1], 0, 1]];
        if (Math.min(aPista(a0[0], a0[1]), aPista(b0[0], b0[1])) < half + 9)
          continue;
        for (const t of [[0, 1, 2], [0, 2, 3]])
          for (const v of t) {
            const w = V[v];
            pos.push(w[0], w[1], w[2]);
            nor.push(n[0], n[1], n[2]);
            uv.push((w[3] + j) * l / k / 3.3, (w[1] - y) / 3.3);
            co.push(C.r, C.g, C.b);
            cel.push(30, -1, -1, y - 2);
            ac.push(0, 0, 0);
            ta.push(3.3, 3.3, 0);
          }
      }
    }
    const g = new THREE.BufferGeometry();
    for (const [n, v, k] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', co, 3], ['aCel', cel, 4], ['aAcento', ac, 3], ['aTam', ta, 3]] as [
      string,
      number[],
      number
    ][])
      g.setAttribute(n, new THREE.Float32BufferAttribute(v, k));
    const muelle = new THREE.Mesh(g, ed.materiales.matMuelle);
    muelle.name = 'mundo-muelle';
    muelle.receiveShadow = true;
    grupo.add(muelle);
    // Muelles: el suelo de los espigones donde el juego pintaba agua, recortado por la costa de verdad; y la Roca encima.
    if (e.puerto) {
      const sh = new THREE.ShapeGeometry(new THREE.Shape(e.puerto.map(q => new THREE.Vector2(q[0], q[1])))).rotateX(Math.PI / 2);
      const m = new THREE.Mesh(sh, materialMuelle(u, uf));
      m.position.y = e.nivel + 0.78;
      m.receiveShadow = true;
      m.name = 'mundo-espigones';
      grupo.add(m);
    }
    {
      const n = e.detalle === 'bajo' ? 84 : e.detalle === 'medio' ? 130 : 180;
      const k = Math.round(n * 0.53);
      const gr = new THREE.PlaneGeometry(860, 460, n, k).rotateX(-Math.PI / 2).translate(370, 0, 1312);
      const pp = gr.attributes.position;
      for (let i = 0; i < pp.count; i++) {
        const h = roca(id, pp.getX(i), pp.getZ(i));
        pp.setY(i, h > 0.05 ? e.nivel + 0.6 + h + (h < 45 && h > 4 ? 5 * (ruido(pp.getX(i) / 7, pp.getZ(i) / 7) - 0.5) : 0) : e.nivel - 6);
      }
      gr.computeVertexNormals();
      const m = new THREE.Mesh(gr, materialMonte(u, uf));
      m.name = 'mundo-roca';
      m.castShadow = m.receiveShadow = true;
      grupo.add(m);
    }
    if (e.ladera)
      grupo.add(e.ladera(materialCiudad(u, uf)));
    const N = e.detalle === 'bajo' ? 84 : e.detalle === 'medio' ? 130 : 170;
    const lado = 11000;
    const geo = new THREE.PlaneGeometry(lado, lado, N, N).rotateX(-Math.PI / 2);
    const pp = geo.attributes.position;
    for (let i = 0; i < pp.count; i++) {
      const f = (v: number) => Math.sign(v) * Math.pow(Math.abs(v) / (lado / 2), 1.55) * lado / 2;
      const x = f(pp.getX(i)) + 250;
      const y = f(pp.getZ(i)) + 250;
      const v = e.monte.s(x, y);
      pp.setXYZ(i, x, en(mar, x, y) ? e.nivel - 40 : v > 0 ? e.monte.h(x, y) : e.monte.h(x, y) - (esM && aPista(x, y) < 420 ? 60 : 5), y);
    }
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, materialMonte(u));
    m.name = 'mundo-monte';
    m.renderOrder = -11.5;
    grupo.add(m);
  }
  // La bahía de Singapur: el agua del circuito, con las luces de la ciudad reflejadas; se recorta junto a la pista.
  if (!mar)
    for (const w of id === 'marina-bay' ? lagos.filter(q => q.p.length >= 60) : basins(e.sc.water).filter(q => basinSize(q) > 400).map(q => ({ p: q.map(v => [v.x, v.y] as P) }))) {
      const sh = new THREE.ShapeGeometry(new THREE.Shape(w.p.map(q => new THREE.Vector2(q[0], q[1])))).rotateX(Math.PI / 2);
      const m = materialMar(u, uf, barrio, ['shanghai', 'silverstone', 'hungaroring', 'spielberg'].includes(id));
      m.side = THREE.DoubleSide;
      const x = new THREE.Mesh(sh, m);
      x.position.y = 0.09;
      x.name = 'mundo-bahia';
      x.renderOrder = -10;
      grupo.add(x);
    }
  // ── Vegetación ──
  yield;
  const mat = materialPlanta(worldTextures().plantas, u);
  const rnd = azar(id.length * 977);
  const sitio: Record<string, {
    x: number;
    y: number;
    z: number;
    h: number;
  }[]> = { palma: [], frondoso: [], pino: [], cipres: [], seto: [], datil: [], abanico: [], platano: [], cana: [], roble: [], chopo: [], abeto: [], lejos: [], lejosP: [] };
  const g0 = e.monte.h;
  // La mata se apunta con su tronco y su copa: lo que tapa una cámara o estorba en un carril.
  const COPA: Record<string, [number, number, number]> = { palma: [2.4, 7, 9.6], frondoso: [2.6, 2.9, 7.9], pino: [3.3, 7.2, 9.6], cipres: [0.9, 0.4, 9.4], seto: [0.9, 0, 1.5], datil: [2.6, 5.6, 9.4], abanico: [1.5, 12.6, 16.4], platano: [4.0, 4.2, 12.2], roble: [4.1, 4.3, 12.2], chopo: [2.4, 3.8, 13.6], abeto: [1.8, 1.4, 12.2] };
  /** Lo que se ve de cada mata, con sus hojas: radio, pie y alto de la copa. */
  const VISTA: Record<string, [number, number, number]> = { palma: [4, 5.2, 10.6], frondoso: [4, 1.4, 9.4], pino: [4.9, 6, 10.8], cipres: [1.1, 0.3, 9.7], seto: [1.7, 0, 2.3], datil: [4.4, 4.6, 10.6], abanico: [2, 11.8, 17], platano: [5.6, 3.0, 13.4], roble: [5.5, 3.2, 13.2], chopo: [3.6, 2.8, 14.4], abeto: [2.9, 0.9, 12.7] };
  /** En calidad media y baja, menos plantas: siempre las mismas, elegidas por su sitio. */
  const reparto = e.detalle === 'alto' ? 1 : e.detalle === 'medio' ? 0.6 : 0.35;
  /** Las palmeras y las copas de siempre del juego, con las del circuito. */
  const PALMA = (['datil', 'abanico', 'palma'] as const).find(k => e.ficha.plants.mix[k]) ?? 'palma', ARBOL = (Object.entries(e.ficha.plants.mix).filter(q => q[0] !== 'seto' && q[0] !== 'cana').sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'pino') as PlantKind;
  const pon = (k: string, x: number, y: number, h: number) => {
    if (ruido(x * 7.3, y * 7.3) * 0.999 > reparto && reparto < 1)
      return;
    // En un parque segado no hay matas sueltas, solo bajo los árboles del bosque; sobre el asfalto de un recinto, tampoco.
    if (k === 'seto' && (((prado < 1 || id === 'shanghai') && !bosque.inside(x, y)) || (id === 'miami' && en(CAMPUS, x, y))))
      return;
    if (k !== 'cana' && e.valla(x, y) < (k === 'seto' ? 1.85 * h + 0.2 : 0.7))
      return;
    const z = g0(x, y) - 0.1;
    // Ni en la pared de un talud ni en su mismo borde.
    if (Math.max(Math.abs(g0(x + 2.5, y) - z), Math.abs(g0(x - 2.5, y) - z), Math.abs(g0(x, y + 2.5) - z), Math.abs(g0(x, y - 2.5) - z)) > 3)
      return;
    const q = VISTA[k];
    if (q && (e.tapa(x, y, q[0] * h, z + q[1] * h, z + q[2] * h) || (q[1] > 1 && e.tapa(x, y, 0.8, z, z + q[1] * h))))
      return;
    sitio[k].push({ x, y, z, h });
    const c = COPA[k];
    if (!c)
      return;
    sol.round('planta', x, y, c[0] * h, z + c[1] * h, z + c[2] * h);
    if (c[1] > 1)
      sol.round('tronco', x, y, 0.22 * h, z, z + c[1] * h);
  };
  const mezcla = Object.entries(e.ficha.plants.mix) as [PlantKind, number][];
  const total = mezcla.reduce((s, q) => s + q[1], 0) || 1;
  /** Una planta de las del circuito; `alta`, sin setos. */
  const tipo = (r: number, alta = false): PlantKind => {
    const l = alta ? mezcla.filter(q => q[0] !== 'seto' && q[0] !== 'cana') : mezcla;
    let v = r * (alta ? l.reduce((s, q) => s + q[1], 0) || 1 : total);
    for (const [k, p] of l)
      if ((v -= p) <= 0)
        return k;
    return l[0]?.[0] ?? 'seto';
  };
  const bueno = (x: number, y: number) => libre(x, y, 1.1) && !ed.pisa(x, y) && !e.vetado(x, y);
  for (const [x, y, palma] of d.arboles)
    if (bueno(x, y)) {
      const r = rnd();
      pon(palma ? PALMA : tipo(r, true), x, y, 0.8 + 0.45 * rnd());
    }
  // Los bosques del mapa, enteros. Donde los hay, fuera de ellos es prado: ni arboledas ni setos de relleno.
  const bosque = woodsOf(id, d.bosque, eje, half, e.detalle), prado = bosque.trees.length ? 0.1 : 1;
  for (const t of bosque.trees) {
    yield;
    if (!libre(t.x, t.y, 1.6) || (t.d < 420 && (ed.pisa(t.x, t.y) || e.vetado(t.x, t.y) || e.valla(t.x, t.y) < 1.2)))
      continue;
    const z = g0(t.x, t.y) - 0.15, [a, b, c] = VISTA[t.k];
    if (t.d < 420 && (e.tapa(t.x, t.y, a * t.h, z + b * t.h, z + c * t.h) || e.tapa(t.x, t.y, 0.8, z, z + b * t.h)))
      continue;
    sitio[t.k].push({ x: t.x, y: t.y, z, h: t.h });
    if (t.d > 260)
      continue;
    sol.round('planta', t.x, t.y, COPA[t.k][0] * t.h, z + COPA[t.k][1] * t.h, z + COPA[t.k][2] * t.h);
    sol.round('tronco', t.x, t.y, 0.3 * t.h, z, z + COPA[t.k][1] * t.h);
  }
  for (const v of d.verde) {
    yield;
    const xs = v.map(q => q[0]);
    const ys = v.map(q => q[1]);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const y0 = Math.min(...ys);
    const y1 = Math.max(...ys);
    const n = Math.min(120, (x1 - x0) * (y1 - y0) / 60) * prado;
    for (let i = 0; i < n; i++) {
      const x = x0 + rnd() * (x1 - x0);
      const y = y0 + rnd() * (y1 - y0);
      if (en(v, x, y) && bueno(x, y)) {
        const r = rnd();
        pon(r > 0.78 ? 'seto' : tipo(r / 0.78), x, y, 0.75 + 0.5 * rnd());
      }
    }
  }
  yield;
  for (const c of [...aceras, ...(e.barrios ?? []).filter(b => aPista(b.p[0][0], b.p[0][1]) < 620)])
    for (let i = 0; i + 1 < c.p.length; i++) {
      const [p, q] = [c.p[i], c.p[i + 1]];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      for (let s = rnd() * 12; s < l; s += 11 + rnd() * 6)
        for (const lado of [-1, 1]) {
          if (rnd() > e.ficha.plants.streets || (esM && aPista(p[0], p[1]) < 60))
            continue;
          const w = (c.w / 2 + 1.5) * lado;
          const x = p[0] + (q[0] - p[0]) * s / l - (q[1] - p[1]) / l * w;
          const y = p[1] + (q[1] - p[1]) * s / l + (q[0] - p[0]) / l * w;
          if (bueno(x, y))
            pon(tipo(rnd(), true), x, y, 0.6 + 0.3 * rnd());
        }
    }
  // Junto a la pista, donde hay sitio detrás de la barrera, y en los claros sin casa: arbustos y copas que tapan el suelo pelado.
  if (!esM)
    for (let i = 0; i < eje.length; i += Math.max(1, Math.round(5 * eje.length / (track.lapLengthMeters || 4000)))) {
      const q = eje[i] as any;
      for (const lado of [-1, 1])
        for (const dd of [half + 9, half + 15, half + 23, half + 34]) {
          if (rnd() > e.ficha.plants.verge * (dd < half + 12 ? 0.84 : 1))
            continue;
          const an = q.angle + Math.PI / 2;
          const w = (dd + rnd() * 4) * lado;
          const x = q.x + Math.cos(an) * w;
          const y = q.y + Math.sin(an) * w;
          if (!bueno(x, y) || (prado < 1 && rnd() > prado && !bosque.inside(x, y)))
            continue;
          const r = rnd();
          const k = r < (dd < half + 12 ? 0.6 : 0.25) ? 'seto' : tipo(rnd());
          pon(k, x, y, 0.7 + 0.45 * rnd());
        }
    }
  const ownWorld = !esM && id !== 'marina-bay';
  if (!esM)
    for (const it of e.items)
      if (prado === 1 && (it.model === 'palm' || it.model === 'tree' || it.model === 'pine') && (e.ficha.plants.kept === undefined || rnd() < e.ficha.plants.kept) && !ed.ocupado(it.x, it.y, 1) && !e.vetado(it.x, it.y) && aPista(it.x, it.y) > half + 5)
        pon(it.model === 'palm' ? PALMA : ownWorld ? ARBOL : 'pino', it.x, it.y, it.model === 'palm' ? it.height / (PALMA === 'abanico' ? 16 : 10.5) : 0.95);
  // Los árboles del kit, en su sitio y con las especies del circuito.
  yield;
  for (const p of e.arboles ?? [])
    if (prado === 1 && !ed.ocupado(p.x, p.y, 1) && !e.vetado(p.x, p.y) && aPista(p.x, p.y) > half + 5)
      pon(tipo(rnd(), true), p.x, p.y, 0.8 + 0.4 * rnd());
  // Matas sueltas del terreno (barrón de las dunas).
  for (const p of e.matas ?? [])
    if (libre(p.x, p.y, 0.4) && !e.vetado(p.x, p.y))
      pon('cana', p.x, p.y, 0.8 + 0.7 * rnd());
  if (mar)
    for (let i = 0; i < 9000 * reparto; i++) {
      const x = -2600 + rnd() * 4600;
      const y = -2600 + rnd() * 5200;
      const v = e.monte.s(x, y);
      if (v < (esM ? 0 : -180) || v > 1900 || en(mar, x, y) || ed.ocupado(x, y, 2))
        continue;
      if (v < 0 && !bueno(x, y))
        continue;
      if (rnd() > 0.35 + 0.65 * ruido(x / 130, y / 130))
        continue;
      pon(rnd() < 0.45 ? 'lejosP' : 'lejos', x, y, 0.8 + 0.7 * rnd());
    }
  const lod: {
    cerca: THREE.Object3D;
    lejos: THREE.Object3D;
    x: number;
    z: number;
    r: number;
    /** Sin versión lejana: de lejos no se pinta. */
    solo?: boolean;
  }[] = [];
  const LEJOS: Record<string, [
    string,
    number,
    number
  ]> = { datil: ['palmaL', 1.15, 0.92], abanico: ['abanicoL', 1, 1], platano: ['lejos', 1.12, 1.32], frondoso: ['lejos', 0.68, 0.84], seto: ['lejos', 0.26, 0.17], pino: ['lejosP', 0.80, 0.94], palma: ['palmaL', 1, 1], roble: ['lejosR', 1, 1], chopo: ['lejosC', 1, 1], abeto: ['lejosA', 1, 1] };
  const formas = plantas();
  const M = new THREE.Object3D();
  const tono = new THREE.Color();
  const tinte = new THREE.Color(e.ficha.plants.tint), otros = (e.ficha.plants.hues ?? []).map(c => new THREE.Color(...c)), BARRON = new THREE.Color(2.5, 3.0, 1.35);
  let tri = 0;
  type Mata = (typeof sitio)[string][number];
  const pinta = (s: Mata, k: string) => tono.setRGB(0.80 + 0.35 * rnd(), 0.86 + 0.25 * rnd(), 0.75 + 0.3 * rnd()).multiply(k === 'cana' ? BARRON : otros.length && k !== 'seto' && !/palma|datil|abanico/.test(k) ? otros[Math.floor(ruido(s.x * 3.1, s.y * 3.1) * otros.length * 0.999)] : tinte);
  const planta = (s: Mata, ex = 1, ey = 1) => {
    M.position.set(s.x, s.z, s.y);
    M.rotation.set(0, rnd() * 6.283, 0);
    M.scale.set(s.h * (0.92 + 0.16 * rnd()) * ex, s.h * ey, s.h * (0.92 + 0.16 * rnd()) * ex);
    M.updateMatrix();
    return M.matrix;
  };
  // Con muchas especies y miles de árboles: lo que crece a más de 110 m de la pista (en media y baja, todo) va en su versión simple y junto por zonas grandes.
  const simples = new Map<string, { s: Mata; k: string; ex: number; ey: number }[]>();
  if (barrio) {
    LEJOS.cipres = ['lejosP', 0.24, 0.78];
    const aEje = (x: number, y: number) => { let d = Infinity; for (let i = 0; i < eje.length; i += 6) d = Math.min(d, (eje[i].x - x) ** 2 + (eje[i].y - y) ** 2); return Math.sqrt(d); };
    const alto = e.detalle === 'alto', bajo = e.detalle === 'bajo';
    for (const k of Object.keys(sitio)) {
      if (k === 'cana' && !alto) sitio[k] = sitio[k].filter(() => rnd() < (bajo ? 0.45 : 0.72));
      const l = LEJOS[k];
      if (!l) continue;
      sitio[k] = sitio[k].filter(s => {
        const d = aEje(s.x, s.y), arbolado = WOOD_KINDS.includes(k as PlantKind) && prado < 1, lado = arbolado ? 1500 : 900;
        if (alto && d < (arbolado ? 58 : 110)) return true;
        if (bajo && !arbolado && d > 150 && rnd() < 0.6) return false;
        // A más de 330 m la palmera son siete hojas y un tronco de tres caras; en media, además, una de cada dos.
        const lejana = l[0] === 'palmaL' && d > 330;
        if (lejana && !alto && !bajo && d > 500 && rnd() < 0.5) return false;
        const q = `${lejana ? 'palmaF' : l[0]}:${Math.floor(s.x / lado)},${Math.floor(s.y / lado)}`;
        (simples.get(q) ?? simples.set(q, []).get(q)!).push({ s, k, ex: l[1], ey: l[2] });
        return false;
      });
    }
  }
  for (const [q, l] of simples) {
    yield;
    const forma = q.slice(0, q.indexOf(':')), im = new THREE.InstancedMesh(formas[forma], mat, l.length);
    l.forEach(({ s, k, ex, ey }, i) => { im.setMatrixAt(i, planta(s, ex, ey)); im.setColorAt(i, pinta(s, k)); });
    im.computeBoundingSphere();
    im.name = `mundo-planta-simple:${forma}`;
    grupo.add(im);
    tri += formas[forma].attributes.position.count / 3 * l.length;
  }
  for (const [k, lista] of Object.entries(sitio)) {
    yield;
    const trozos = new Map<string, typeof lista>();
    const lado = k.startsWith('lejos') ? 6000 : k === 'cana' ? 210 : 420;
    for (const s of lista) {
      const q = `${Math.floor(s.x / lado)},${Math.floor(s.y / lado)}`;
      (trozos.get(q) ?? trozos.set(q, []).get(q)!).push(s);
    }
    for (const l of trozos.values()) {
      const im = new THREE.InstancedMesh(formas[k], mat, l.length);
      l.forEach((s, i) => {
        im.setMatrixAt(i, planta(s));
        im.setColorAt(i, pinta(s, k));
      });
      im.computeBoundingSphere();
      im.castShadow = !k.startsWith('lejos') && k !== 'cana';
      im.receiveShadow = !k.startsWith('lejos');
      im.name = `mundo-planta:${k}`;
      grupo.add(im);
      tri += formas[k].attributes.position.count / 3 * l.length;
      // De lejos, la misma mata en versión simple: a más de 260 m no se distingue.
      const [fl, ex, ey] = LEJOS[k] ?? ['', 1, 1];
      if (k === 'cana') lod.push({ cerca: im, lejos: new THREE.Object3D(), x: im.boundingSphere!.center.x, z: im.boundingSphere!.center.z, r: im.boundingSphere!.radius, solo: true });
      if (fl) {
        const b = new THREE.InstancedMesh(formas[fl], mat, l.length);
        const q = new THREE.Matrix4();
        const e2 = new THREE.Matrix4().makeScale(ex, ey, ex);
        l.forEach((_, i) => {
          im.getMatrixAt(i, q);
          b.setMatrixAt(i, q.multiply(e2));
        });
        b.instanceColor = im.instanceColor;
        b.computeBoundingSphere();
        b.castShadow = false;
        b.receiveShadow = false;
        b.visible = e.detalle !== 'alto';
        im.visible = !b.visible;
        b.name = `mundo-planta-lejos:${k}`;
        grupo.add(b);
        const c = im.boundingSphere!;
        lod.push({ cerca: im, lejos: b, x: c.center.x, z: c.center.z, r: c.radius });
      }
    }
  }
  // ── Farolas de calle ──
  const poste = une([[new THREE.CylinderGeometry(0.045, 0.085, 5.6, 8).translate(0, 2.8, 0), '#23272b'], [new THREE.CylinderGeometry(0.16, 0.20, 0.5, 10).translate(0, 0.25, 0), '#23272b'], [new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6).rotateZ(Math.PI / 2 - 0.18).translate(0.72, 5.68, 0), '#23272b'], [new THREE.CylinderGeometry(0.10, 0.24, 0.16, 12).translate(1.5, 5.78, 0), '#23272b']]);
  const mp = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.5 });
  const mc = new THREE.MeshBasicMaterial({ color: '#efe6d2', toneMapped: false });
  const postes = new THREE.InstancedMesh(poste, mp, farolas.length);
  const focos = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 10, 6, 0, 6.3, Math.PI / 2, Math.PI / 2).translate(1.5, 5.72, 0), mc, farolas.length);
  farolas.forEach((f, i) => {
    M.position.set(f.x, e.ground(f.x, f.y), f.y);
    M.rotation.set(0, -f.a, 0);
    M.scale.setScalar(1);
    M.updateMatrix();
    postes.setMatrixAt(i, M.matrix);
    focos.setMatrixAt(i, M.matrix);
    sol.round('farola', f.x, f.y, 0.2, M.position.y, M.position.y + 5.8);
  });
  postes.name = 'mundo-farolas';
  focos.name = 'mundo-focos';
  postes.castShadow = true;
  for (const x of [postes, focos]) {
    x.computeBoundingSphere();
    grupo.add(x);
  }
  return { grupo, suelo, mascaras: uf as Record<string, THREE.IUniform>, mira(c: THREE.Vector3) {
      for (const o of lod) {
        const d = Math.hypot(o.x - c.x, o.z - c.z) - o.r * 0.6;
        const le = o.solo ? d > 150 : e.detalle !== 'alto' || d > 230 || c.y > 330;
        o.cerca.visible = !le;
        o.lejos.visible = le;
      }
    }, info: { farolas: farolas.length, plantas: Object.fromEntries(Object.entries(sitio).map(([k, v]) => [k, v.length])), triPlantas: Math.round(tri) }, luz(noche: boolean) {
      mc.color.set(noche ? '#ffd9a0' : '#e9e4d8').multiplyScalar(noche ? 5 : 1);
    } };
}
function une(partes: [
  THREE.BufferGeometry,
  string
][]) {
  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  for (const [g0, h] of partes) {
    const g = g0.index ? g0.toNonIndexed() : g0;
    c.set(h);
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++)
      col.push(c.r, c.g, c.b);
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  o.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return o;
}
/** Las siete plantas: tronco de verdad y ramas con hojas; la luz sale del centro de la copa, para que se vean redondas. */
function plantas(): Record<string, THREE.BufferGeometry> {
  const crea = (fn: (h: {
    carta: (c: number[], u: number[], v: number[], celda: number, centro: number[], w?: number, tr?: number[]) => void;
    tronco: (h: number, r0: number, r1: number, cx?: number) => void;
    r: () => number;
  }) => void, semilla: number) => {
    const pos: number[] = [];
    const nor: number[] = [];
    const uv: number[] = [];
    const sol: number[] = [];
    const r = azar(semilla);
    const celdaUV = (c: number, u: number, v: number) => [(c % 4 + 0.01 + 0.98 * u) / 4, 1 - (Math.floor(c / 4) + 1 - (0.01 + 0.98 * v)) / 3];
    const punto = (p: number[], n: number[], t: number[], s: number) => {
      const l = Math.hypot(...n) || 1;
      pos.push(...p);
      nor.push(n[0] / l, n[1] / l, n[2] / l);
      uv.push(...t);
      sol.push(s);
    };
    fn({ r, carta(c, U, V, celda, centro, w = 1, tr = [0, 1]) {
        celda = Math.floor(celda);
        const q = [[-1, 0], [1, 0], [1, 1], [-1, 1]].map(([a, b]) => ({ p: [0, 1, 2].map(k => c[k] + U[k] * a + V[k] * b), t: celdaUV(celda, a * 0.5 + 0.5, tr[0] + (tr[1] - tr[0]) * b) }));
        for (const k of [0, 1, 2, 0, 2, 3]) {
          const p = q[k].p;
          punto(p, [p[0] - centro[0], (p[1] - centro[1]) * 0.9 + 0.35, p[2] - centro[2]], q[k].t, w);
        }
      },
      tronco(h, r0, r1, cx = 0, N = 7, T = 4) {
        for (let j = 0; j < T; j++)
          for (let i = 0; i < N; i++) {
            const f = (a: number, t: number) => {
              const R = r0 + (r1 - r0) * t;
              const an = a / N * 6.2832;
              return { p: [Math.cos(an) * R + cx * t * t, h * t, Math.sin(an) * R], n: [Math.cos(an), 0.05, Math.sin(an)], t: celdaUV(4, (a / N) * 0.6, (t * h / 3) % 1 * 0.9) };
            };
            const q = [f(i, j / T), f(i + 1, j / T), f(i + 1, (j + 1) / T), f(i, (j + 1) / T)];
            q[2].t = celdaUV(4, (i + 1) / N * 0.6, 0.9 * (j + 1) / T);
            q[3].t = celdaUV(4, i / N * 0.6, 0.9 * (j + 1) / T);
            q[0].t = celdaUV(4, i / N * 0.6, 0.9 * j / T);
            q[1].t = celdaUV(4, (i + 1) / N * 0.6, 0.9 * j / T);
            for (const k of [0, 2, 1, 0, 3, 2])
              punto(q[k].p, q[k].n, q[k].t, 0);
          }
      } });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aHoja', new THREE.Float32BufferAttribute(sol, 1));
    return g;
  };
  const copa = (n: number, celda: number, cy: number, rx: number, ry: number, t: number, tr: [
    number,
    number,
    number
  ]) => ({ r, carta, tronco }: any) => {
    tronco(...tr);
    for (let i = 0; i < n; i++) {
      const y = 1 - 2 * (i + 0.5) / n;
      const an = i * 2.39996;
      const k = Math.sqrt(1 - y * y);
      const R = 0.62 + 0.38 * r();
      const c = [Math.cos(an) * k * rx * R, cy + y * ry * R, Math.sin(an) * k * rx * R];
      const a1 = r() * 6.283;
      const in1 = (r() - 0.5) * 1.6;
      const s = t * (0.75 + 0.5 * r());
      const U = [Math.cos(a1) * s, Math.sin(in1) * s * 0.4, Math.sin(a1) * s];
      const V = [-Math.sin(a1) * Math.sin(in1) * 2 * s, Math.cos(in1) * 2 * s, Math.cos(a1) * Math.sin(in1) * 2 * s];
      carta([c[0] - V[0] / 2, c[1] - V[1] / 2, c[2] - V[2] / 2], U, V, i % 3 && celda === 0 ? 7 : celda, [0, cy - ry * 0.25, 0], 0.45 + 0.55 * R);
    }
  };
  const cruz = (celda: number, h: number, w: number) => ({ carta }: any) => {
    for (const an of [0.4, 0.4 + Math.PI / 2])
      carta([0, 0, 0], [Math.cos(an) * w, 0, Math.sin(an) * w], [0, h, 0], celda, [0, h * 0.45, 0]);
  };
  return {
    palma: crea(({ r, carta, tronco }: any) => {
      const H = 8.6;
      tronco(H, 0.24, 0.16, 0.5);
      for (let i = 0; i < 24; i++) {
        const an = i * 2.39996;
        const sube = 0.95 - 1.25 * (i / 24);
        const L = 3.3 + r() * 0.7;
        const seg = 4;
        let p = [0.5, H - 0.05, 0];
        let el = sube;
        for (let k = 0; k < seg; k++) {
          const l = L / seg;
          const dir = [Math.cos(an) * Math.cos(el), Math.sin(el), Math.sin(an) * Math.cos(el)];
          const w = 0.72;
          const U = [-Math.sin(an) * w, 0, Math.cos(an) * w];
          const n = pos4(k, seg);
          tira(carta, p, U, [dir[0] * l, dir[1] * l, dir[2] * l], n, [0.5, H - 1.6, 0]);
          p = [p[0] + dir[0] * l, p[1] + dir[1] * l, p[2] + dir[2] * l];
          el -= 0.36 + 0.12 * r();
        }
      }
    }, 3),
    palmaL: crea(({ r, carta, tronco }: any) => {
      tronco(8.6, 0.2, 0.16, 0.5);
      for (let i = 0; i < 11; i++) {
        const an = i * 2.39996;
        const el = 0.7 - 1.0 * (i / 11);
        const L = 3.2;
        const w = 0.9;
        carta([0.5, 8.55, 0], [-Math.sin(an) * w, 0, Math.cos(an) * w], [Math.cos(an) * Math.cos(el - 0.35) * L, Math.sin(el - 0.35) * L, Math.sin(an) * Math.cos(el - 0.35) * L], 2, [0.5, 7, 0], 0.85);
      }
      void r;
    }, 4),
    palmaF: crea(({ carta, tronco }: any) => {
      tronco(8.6, 0.2, 0.16, 0.5, 3, 1);
      for (let i = 0; i < 7; i++) {
        const an = i * 2.39996, el = 0.42 - 0.95 * (i / 7), w = 1.15, L = 3.2;
        carta([0.5, 8.55, 0], [-Math.sin(an) * w, 0, Math.cos(an) * w], [Math.cos(an) * Math.cos(el) * L, Math.sin(el) * L, Math.sin(an) * Math.cos(el) * L], 2, [0.5, 7, 0], 0.85);
      }
    }, 4),
    frondoso: crea(copa(58, 0, 5.4, 3.0, 2.5, 1.15, [3.6, 0.22, 0.12]), 11), pino: crea(copa(50, 1, 8.4, 3.9, 1.25, 1.2, [7.8, 0.26, 0.14]), 17), cipres: crea(({ carta, tronco }: any) => {
      tronco(1.2, 0.16, 0.12);
      for (let i = 0; i < 6; i++) {
        const an = i * Math.PI / 6;
        const s = 1.05;
        carta([0, 0.4, 0], [Math.cos(an) * s, 0, Math.sin(an) * s], [0, 9.2, 0], 3, [0, 3, 0], 0.9);
      }
    }, 5),
    // Roble u olmo de bosque, chopo de copa alta y abeto rojo de ramas caídas.
    roble: crea(copa(70, 0, 8.1, 4.6, 3.9, 1.6, [5.0, 0.42, 0.24]), 51), chopo: crea(copa(54, 0, 8.7, 2.7, 4.8, 1.35, [4.4, 0.27, 0.16]), 53),
    abeto: crea(({ r, carta, tronco }: any) => {
      tronco(11.4, 0.24, 0.05);
      for (let i = 0; i < 52; i++) {
        const v = i / 51, y = 1.7 + 9.9 * Math.pow(v, 0.94), an = i * 2.39996, L = 2.75 * Math.pow(1 - v, 0.82) + 0.35 + 0.25 * r(), el = -0.42 + 0.5 * v + 0.16 * (r() - 0.5), w = 0.30 * L + 0.32, giro = (r() - 0.5) * 0.9;
        carta([Math.cos(an) * 0.05, y, Math.sin(an) * 0.05], [-Math.sin(an) * w * Math.cos(giro), Math.sin(giro) * w, Math.cos(an) * w * Math.cos(giro)], [Math.cos(an) * Math.cos(el) * L, Math.sin(el) * L, Math.sin(an) * Math.cos(el) * L], 9, [0, y - 1.4, 0], 0.55 + 0.4 * v);
      }
      for (const an of [0.2, 0.2 + Math.PI / 3, 0.2 + 2 * Math.PI / 3]) carta([0, 0.5, 0], [Math.cos(an) * 2.35, 0, Math.sin(an) * 2.35], [0, 11.9, 0], 8, [0, 4, 0], 0.62);
    }, 57),
    lejosR: crea(cruz(10, 12.7, 5.7), 61), lejosC: crea(cruz(11, 14.1, 5.1), 62), lejosA: crea(cruz(8, 12.6, 3.1), 63), /* Más ancho abajo y con la panza en el suelo: si no, parecía flotar. */ seto: crea(copa(17, 0, 0.5, 1.12, 0.66, 0.74, [0.3, 0.05, 0.05]), 23),
    // Plátano u olmo de paseo: copa ancha y alta sobre un tronco grueso.
    platano: crea(copa(86, 0, 8.3, 4.5, 3.8, 1.55, [5.4, 0.36, 0.22]), 31),
    // Datilera: tronco grueso y dos coronas de hojas, la de abajo caída.
    datil: crea(({ r, carta, tronco }: any) => {
      const H = 7.6;
      tronco(H, 0.33, 0.27, 0.15);
      for (let i = 0; i < 40; i++) {
        const an = i * 2.39996, sube = 1.15 - 1.75 * (i / 40), L = 3.5 + r() * 0.7, seg = 4;
        let p = [0.15 + Math.cos(an) * 0.2, H, Math.sin(an) * 0.2], el = sube;
        for (let k = 0; k < seg; k++) {
          const l = L / seg, dir = [Math.cos(an) * Math.cos(el), Math.sin(el), Math.sin(an) * Math.cos(el)], w = 0.62;
          tira(carta, p, [-Math.sin(an) * w, 0.12, Math.cos(an) * w], [dir[0] * l, dir[1] * l, dir[2] * l], pos4(k, seg), [0.15, H - 1.8, 0]);
          p = [p[0] + dir[0] * l, p[1] + dir[1] * l, p[2] + dir[2] * l];
          el -= 0.30 + 0.12 * r();
        }
      }
    }, 41),
    // Palmera de abanico: muy alta y fina, con la cabeza redonda y la falda de hojas secas.
    abanico: crea(({ r, carta, tronco }: any) => {
      const H = 14.6;
      tronco(H, 0.27, 0.17, 0.35);
      for (let i = 0; i < 34; i++) {
        const an = i * 2.39996, el = 1.35 - 2.0 * (i / 34), L = 1.75 + 0.4 * r(), w = 0.72, d = [Math.cos(an) * Math.cos(el), Math.sin(el), Math.sin(an) * Math.cos(el)];
        carta([0.35 + d[0] * 0.25, H + d[1] * 0.25, d[2] * 0.25], [-Math.sin(an) * w, 0, Math.cos(an) * w], [d[0] * L, d[1] * L, d[2] * L], 2, [0.35, H - 0.6, 0], 0.95);
      }
      for (let i = 0; i < 16; i++) { const an = i * 0.3927 + r() * 0.2, h = 0.4 + 0.9 * r(); carta([0.33 + Math.cos(an) * 0.16, H - 0.25, Math.sin(an) * 0.16], [-Math.sin(an) * 0.42, 0, Math.cos(an) * 0.42], [Math.cos(an) * 0.42, -1.3 - h, Math.sin(an) * 0.42], 2, [0.35, H + 3, 0], 0.28); }
    }, 43),
    abanicoL: crea(({ carta, tronco }: any) => {
      tronco(14.6, 0.24, 0.17, 0.35);
      for (let i = 0; i < 11; i++) { const an = i * 2.39996, el = 1.2 - 2.0 * (i / 11), L = 1.95, w = 0.95; carta([0.35, 14.6, 0], [-Math.sin(an) * w, 0, Math.cos(an) * w], [Math.cos(an) * Math.cos(el) * L, Math.sin(el) * L, Math.sin(an) * Math.cos(el) * L], 2, [0.35, 13.6, 0], 0.85); }
    }, 44),
    // Barrón: una mata de hojas finas que se abre con el viento.
    cana: hierba(), lejos: crea(cruz(5, 9.5, 4.6), 1), lejosP: crea(cruz(6, 10.5, 5.2), 2)
  };
}
/** Mata de barrón: hojas sueltas de dos tramos. Toman el tono de la corteza de la hoja de plantas y lo tiñe cada copia. */
function hierba(): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], hoja: number[] = [], r = azar(77), T = [(0.45) / 4, 1 - 1.45 / 3];
  for (let i = 0; i < 30; i++) {
    const a = i * 2.39996, b = 0.05 + 0.24 * Math.sqrt(i / 30), h = 0.62 + 0.5 * r(), ab = 0.18 + 0.42 * r(), w = 0.018 + 0.012 * r(), c = Math.cos(a), s = Math.sin(a);
    const p0 = [c * b, -0.05, s * b], p1 = [c * (b + ab * 0.35), h * 0.62, s * (b + ab * 0.35)], p2 = [c * (b + ab), h, s * (b + ab)], u = [-s * w, 0, c * w];
    const q = (p: number[], k: number) => [p[0] + u[0] * k, p[1], p[2] + u[2] * k];
    for (const t of [[q(p0, -1), q(p0, 1), q(p1, 0.8)], [q(p0, -1), q(p1, 0.8), q(p1, -0.8)], [q(p1, -0.8), q(p1, 0.8), p2]]) for (const p of t) { pos.push(...p); nor.push(c * 0.35, 0.94, s * 0.35); uv.push(T[0], T[1]); hoja.push(0.35 + 0.65 * Math.max(0, p[1]) / 1.1); }
  }
  const g = new THREE.BufferGeometry();
  for (const [n, v, k] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['aHoja', hoja, 1]] as [string, number[], number][]) g.setAttribute(n, new THREE.Float32BufferAttribute(v, k));
  return g;
}
const pos4 = (k: number, n: number) => [k / n, (k + 1) / n];
/** Un tramo de hoja de palma: la parte de la hoja entre dos alturas de su dibujo. */
function tira(carta: any, p: number[], U: number[], V: number[], tr: number[], centro: number[]) {
  carta(p, U, V, 2, centro, 0.6 + 0.4 * tr[1], tr);
}
function materialPlanta(map: THREE.Texture, u: any) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.78 });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uTiempo: u.uTiempo, uSol: u.uSol, uSolColor: u.uSolColor, uNoche: u.uNoche });
    sh.vertexShader = 'attribute float aHoja; uniform float uTiempo; varying float vHoja; varying vec3 vPp;\n' + sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\n vColor.rgb = mix(vec3(0.88), vColor.rgb, step(0.001, aHoja));\n#endif').replace('#include <begin_vertex>', '#include <begin_vertex>\n vHoja = aHoja; { vec3 o = vec3(instanceMatrix[3].xyz); float f = uTiempo * 1.3 + o.x * 0.21 + o.z * 0.17; transformed.xz += vec2(sin(f), cos(f * 0.83)) * 0.010 * transformed.y * aHoja; }').replace('#include <project_vertex>', '#include <project_vertex>\n vPp = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'uniform vec3 uSol, uSolColor; uniform float uNoche; varying float vHoja; varying vec3 vPp;\n' + sh.fragmentShader.replace('#include <alphatest_fragment>', '{ vec2 q = vMapUv * vec2(2048.0, 1536.0); float mip = max(0.0, 0.5 * log2(max(dot(dFdx(q), dFdx(q)), dot(dFdy(q), dFdy(q))))); diffuseColor.a *= 1.0 + 0.28 * mip; }\n#include <alphatest_fragment>\n if (vHoja > 0.0) diffuseColor.rgb *= mix(0.42, 1.12, vHoja);')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n // Una hoja no es plástico: a contraluz el brillo rasante dejaba las copas blancas, como nevadas.\n material.specularF90 = 0.10;').replace('#include <emissivemap_fragment>', 'if (vHoja > 0.0) { float tr = pow(max(dot(normalize(vPp - cameraPosition), uSol), 0.0), 3.0); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.1, 1.15, 0.5) * uSolColor * (0.10 + 0.35 * tr) * 0.32 * (1.0 - uNoche); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.74, 0.46) * uNoche * 0.42 * exp(-max(0.0, vNormal.y) * 1.2); }');
  };
  return m;
}
function materialMar(u: any, uf?: any, abierto = false, turbia = false) {
  const m = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  m.customProgramCacheKey = () => 'mar' + (uf ? 1 : 0) + (abierto ? 'a' : '') + (turbia ? 't' : '');
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uRuido: u.uRuido, uTiempo: u.uTiempo, uSol: u.uSol, uSolColor: u.uSolColor, uCielo: u.uCielo, uHorizonte: u.uHorizonte, uNoche: u.uNoche });
    if (uf)
      Object.assign(sh.uniforms, { uMasB: uf.uMasB, uCajaE: uf.uCajaE, uPav: uf.uPav });
    sh.vertexShader = 'varying vec3 vPm;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vPm = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = (uf ? '#define BAHIA\nuniform sampler2D uMasB; uniform vec4 uCajaE; uniform float uPav;\n' : '') + 'float hm(float n) { return fract(sin(n * 91.7) * 4375.5); }\nuniform sampler2D uRuido; uniform float uTiempo, uNoche; uniform vec3 uSol, uSolColor, uCielo, uHorizonte; varying vec3 vPm;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `{ vec2 p = vPm.xz; float d = length(vPm - cameraPosition); vec2 o0 = texture2D(uRuido, p * 0.0047 + uTiempo * vec2(0.0012, 0.0009)).ga - 0.5, o1 = texture2D(uRuido, p * 0.021 + uTiempo * vec2(0.0045, 0.0032)).ga - 0.5, o2 = texture2D(uRuido, p.yx * 0.093 - uTiempo * vec2(0.010, -0.007)).ga - 0.5, o3 = texture2D(uRuido, p * 0.37 + uTiempo * vec2(-0.02, 0.016)).ga - 0.5;
   vec2 ola = o0 * 0.05 + o1 * 0.09 * smoothstep(1800.0, 200.0, d) + o2 * 0.15 * smoothstep(420.0, 50.0, d) + o3 * 0.16 * smoothstep(150.0, 20.0, d); vec3 N = normalize(vec3(ola.x, 1.0, ola.y)), V = normalize(cameraPosition - vPm), R = reflect(-V, N), H = normalize(V + uSol); R.y = abs(R.y); float F = 0.02 + 0.98 * pow(1.0 - max(dot(V, N), 0.0), 5.0);
   vec3 hondo = mix(${turbia ? 'vec3(0.036, 0.047, 0.030), vec3(0.066, 0.078, 0.048)' : 'vec3(0.006, 0.040, 0.072), vec3(0.014, 0.105, 0.128)'}, clamp(0.5 + 1.2 * o0.x + 0.5 * o1.y, 0.0, 1.0)), cielo = mix(uHorizonte, uCielo, pow(R.y, 0.5)); hondo *= mix(1.0, 0.07, uNoche); outgoingLight = mix(hondo, cielo * 0.92, clamp(F, 0.0, 0.72)); outgoingLight += uSolColor * (pow(max(dot(N, H), 0.0), 700.0) * 0.5 + pow(max(dot(N, H), 0.0), 90.0) * 0.02) * (1.0 - uNoche);
#ifdef BAHIA
   vec2 mz = (vPm.xz - uCajaE.xy) * uCajaE.zw; if (all(greaterThan(mz, vec2(0.0))) && all(lessThan(mz, vec2(1.0))) && texture2D(uMasB, mz).r < mix(0.5, 0.04, uPav)) discard;
#endif
   if (uNoche > 0.5) { float az = atan(R.z, R.x) * 26.0, k = floor(az), f = fract(az), al = 0.06 + 0.34 * hm(k) * hm(k + 7.0); vec3 lz = hm(k + 3.0) < 0.6 ? vec3(1.0, 0.72, 0.42) : hm(k + 5.0) < 0.6 ? vec3(0.75, 0.86, 1.0) : hm(k + 9.0) < 0.5 ? vec3(0.65, 0.35, 1.0) : vec3(0.25, 0.75, 1.0); outgoingLight += lz * smoothstep(0.0, 0.25, f) * smoothstep(1.0, 0.75, f) * smoothstep(al, al * 0.25, R.y) * step(0.25, hm(k + 1.0)) * (0.10 + 0.55 * F)${abierto ? ' * smoothstep(900.0, 250.0, d)' : ''}; outgoingLight += vec3(0.010, 0.012, 0.018); } }\n#include <opaque_fragment>`);
  };
  return m;
}
function materialMuelle(u: any, uf: any) {
  const m = new THREE.MeshLambertMaterial({ color: '#ffffff', side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uRuido: u.uRuido, uMasB: uf.uMasB, uCajaE: uf.uCajaE });
    sh.vertexShader = 'varying vec3 vPm;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vPm = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'uniform sampler2D uRuido, uMasB; uniform vec4 uCajaE; varying vec3 vPm;\n' + sh.fragmentShader.replace('#include <color_fragment>', `{ vec2 l = abs(fract(vPm.xz / 5.0) - 0.5); vec3 b = texture2D(uMasB, (vPm.xz - uCajaE.xy) * uCajaE.zw).rgb; diffuseColor.rgb = vec3(0.34, 0.32, 0.285) * (0.78 + 0.44 * texture2D(uRuido, vPm.xz * 0.05).g) * (0.88 + 0.24 * texture2D(uRuido, vPm.xz * 0.6).r) * (1.0 - 0.3 * smoothstep(0.485, 0.496, max(l.x, l.y))) * (1.0 - 0.45 * smoothstep(0.03, 0.5, b.b)); if (b.r > 0.5) discard; }`).replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);');
  };
  return m;
}
function materialMonte(u: any, uf?: any) {
  const m = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  m.customProgramCacheKey = () => 'monte' + (uf ? 1 : 0);
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uRuido: u.uRuido, uNoche: u.uNoche });
    sh.vertexShader = 'varying vec3 vPm, vNm;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vPm = (modelMatrix * vec4(transformed, 1.0)).xyz; vNm = normal;');
    sh.fragmentShader = 'uniform sampler2D uRuido; uniform float uNoche; varying vec3 vPm, vNm;\n' + sh.fragmentShader.replace('#include <color_fragment>', `{ vec4 a = texture2D(uRuido, vPm.xz * 0.0021), b = texture2D(uRuido, vPm.zx * 0.013 + 0.3), c = texture2D(uRuido, vPm.xz * 0.07); float roca = smoothstep(0.80, 0.55, normalize(vNm).y + 0.32 * (b.g - 0.5) + 0.12 * (c.a - 0.5)) ; roca = max(roca, smoothstep(0.62, 0.80, a.g * 0.6 + b.a * 0.4) * 0.8); vec3 verde = mix(vec3(0.036, 0.060, 0.022), vec3(0.115, 0.130, 0.055), 0.55 * b.g + 0.45 * c.g); vec3 piedra = mix(vec3(0.34, 0.31, 0.26), vec3(0.52, 0.485, 0.42), 0.5 * c.g + 0.5 * b.a); piedra *= 0.82 + 0.36 * texture2D(uRuido, vec2(vPm.x + vPm.z, vPm.y * 6.0) * 0.006).g; diffuseColor.rgb = mix(verde, piedra, roca * 0.85);
#ifdef MESA
{ float pl = smoothstep(0.90, 0.97, normalize(vNm).y) * smoothstep(30.0, 42.0, vPm.y); vec2 q = (vPm.xz - uCajaE.xy) * uCajaE.zw; vec3 a = texture2D(uMasA, q).rgb; float ab = texture2D(uMasB, q).b, ja = smoothstep(0.35, 0.65, a.b) * (1.0 - smoothstep(0.35, 0.65, a.g)); vec3 pv = mix(vec3(0.30, 0.265, 0.215), vec3(0.15, 0.145, 0.138), smoothstep(0.35, 0.65, a.r)) * (0.8 + 0.4 * c.g) * (1.0 - 0.45 * smoothstep(0.03, 0.55, ab)); diffuseColor.rgb = mix(diffuseColor.rgb, pv, pl * (1.0 - ja)); }
#endif
}`);
    if (uf) {
      Object.assign(sh.uniforms, { uMasA: uf.uMasA, uMasB: uf.uMasB, uCajaE: uf.uCajaE });
      sh.fragmentShader = '#define MESA\nuniform sampler2D uMasA, uMasB; uniform vec4 uCajaE;\n' + sh.fragmentShader;
    }
  };
  return m;
}
/** El suelo de la ciudad en la ladera: calles, aceras y jardines del mapa; muro de mampostería donde es empinado. */
function materialCiudad(u: any, uf: any) {
  const m = new THREE.MeshLambertMaterial({ color: '#ffffff', side: THREE.DoubleSide });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { uRuido: u.uRuido, uMasA: uf.uMasA, uMasB: uf.uMasB, uCajaE: uf.uCajaE });
    sh.vertexShader = 'varying vec3 vPm, vNm;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vPm = (modelMatrix * vec4(transformed, 1.0)).xyz; vNm = normal;');
    sh.fragmentShader = 'uniform sampler2D uRuido, uMasA, uMasB; uniform vec4 uCajaE; varying vec3 vPm, vNm;\n' + sh.fragmentShader.replace('#include <color_fragment>', `{ vec2 q = (vPm.xz - uCajaE.xy) * uCajaE.zw; vec3 a = texture2D(uMasA, q).rgb, b = texture2D(uMasB, q).rgb; vec4 r1 = texture2D(uRuido, vPm.xz * 0.61), r2 = texture2D(uRuido, vPm.zx * 0.043 + 0.3); if (b.r > 0.5) discard; float calle = smoothstep(0.35, 0.65, a.r), acera = smoothstep(0.35, 0.65, a.g) * (1.0 - calle), jardin = smoothstep(0.35, 0.65, a.b) * (1.0 - calle) * (1.0 - acera);
   vec3 c = vec3(0.235, 0.222, 0.198); float lejos = smoothstep(430.0, 640.0, distance(vPm.xz, vec2(560.0, 700.0))) * smoothstep(0.40, 0.56, r2.r * 0.6 + r2.b * 0.4 + 0.12); c = mix(c, mix(vec3(0.045, 0.080, 0.026), vec3(0.10, 0.125, 0.05), r1.g), lejos * 0.9); c = mix(c, vec3(0.092, 0.090, 0.088), calle); c = mix(c, vec3(0.30, 0.275, 0.24), acera); c = mix(c, vec3(0.075, 0.115, 0.036), jardin); c = mix(c, vec3(0.40, 0.35, 0.27) * (0.7 + 0.6 * texture2D(uRuido, vec2(vPm.x + vPm.z, vPm.y * 5.0) * 0.05).g), smoothstep(0.86, 0.76, vNm.y) * (1.0 - jardin)); diffuseColor.rgb = c * (0.78 + 0.44 * r2.g) * (0.88 + 0.24 * r1.r) * (1.0 - 0.45 * smoothstep(0.03, 0.55, b.b)); }`);
  };
  return m;
}
