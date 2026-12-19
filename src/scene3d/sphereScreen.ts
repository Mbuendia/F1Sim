/**
 * [LU7, 09/12/2026] La esfera de Las Vegas como cartel 360: su parte luminosa es una pantalla que se dibuja en la tarjeta
 * gráfica (sin texturas que subir en cada fotograma), con el reloj de verdad para que vaya suave a cualquier velocidad de
 * carrera. Lo pide el usuario al revisar LU5 y LU6 («que no sea solo una esfera de un color luminoso»).
 *
 * Sin nada que contar, un bucle de animaciones propias: el emoji de la Esfera con casco de piloto (los colores del líder) que
 * lo sigue con la mirada, la luna, medusas y tandas de anuncios de los patrocinadores inventados del juego (ninguna marca real). Según lo que pase en la carrera: Safety Car y
 * VSC en amarillo y bandera roja en rojo mientras duran, y al acabar, fuegos artificiales con el ganador (su código, su
 * número y los colores de su equipo). Entre una animación y otra, un fundido corto.
 */
import * as THREE from 'three';
import { SPONSOR_COLORS, type Sponsor } from './sponsors';

export type SphereScene = 'ojos' | 'luna' | 'medusas' | 'anuncios' | 'ganador' | 'safety-car' | 'vsc' | 'bandera-roja';

/** Bucle sin nada que contar: segundos de cada animación (entre las de dibujo, una tanda de anuncios). */
export const SPHERE_LOOP: readonly { scene: SphereScene; seconds: number }[] = [
  { scene: 'ojos', seconds: 25 }, { scene: 'anuncios', seconds: 15 }, { scene: 'luna', seconds: 25 },
  { scene: 'anuncios', seconds: 15 }, { scene: 'medusas', seconds: 25 }, { scene: 'anuncios', seconds: 15 },
];
const LOOP_SECONDS = SPHERE_LOOP.reduce((s, l) => s + l.seconds, 0);
/** Segundos con el ganador en la esfera desde la bandera a cuadros. */
export const WINNER_SECONDS = 90;
/** Patrocinadores (inventados, los del juego) de las tandas de anuncios: tres por tanda. */
export const SPHERE_SPONSORS: readonly Sponsor[] = ['Rolax', 'Pirulí', 'Kripto.con', 'Salesfuerza', 'Monstruo', 'Paramoint+', 'Visaje', 'Luis Vitón', 'Etihaz'];
/** Color de fondo y texto de cada aviso de carrera. */
export const SPHERE_COLORS: Readonly<Record<'safety-car' | 'vsc' | 'bandera-roja', { color: string; text: string }>> = {
  'safety-car': { color: '#ffd200', text: 'SAFETY CAR' },
  vsc: { color: '#ffe14d', text: 'VIRTUAL SAFETY CAR' },
  'bandera-roja': { color: '#e8141c', text: 'BANDERA ROJA' },
};
const SCENE_ID: Record<SphereScene, number> = { ojos: 0, luna: 1, medusas: 2, anuncios: 3, ganador: 4, 'safety-car': 5, vsc: 6, 'bandera-roja': 7 };
/** Filas del atlas de textos: los patrocinadores, los avisos, «GANADOR», la banda del casco del emoji y la línea del ganador. */
const ROWS = [...SPHERE_SPONSORS, SPHERE_COLORS['safety-car'].text, SPHERE_COLORS.vsc.text, SPHERE_COLORS['bandera-roja'].text, 'GANADOR', 'LAS VEGAS', ''];
const N = SPHERE_SPONSORS.length;
const ROW_WINNER = ROWS.length - 1;
const ATLAS_W = 1024, ROW_H = 64;
/** Segundos del fundido entre animaciones. */
const FADE = 0.8;

export interface SphereWinner { code: string; number: number; color: string; accent: string }
export interface SphereState { flag?: string | null; safetyCarDeployed?: boolean; finishedSec?: number | null; winner?: SphereWinner | null }

/** Qué enseña la esfera: bandera roja, luego Safety Car, VSC, el ganador y, si no, el bucle (`slot`, su tramo). */
export function sphereProgram(state: SphereState, t: number): { scene: SphereScene; slot: number } {
  if (state.flag === 'red') return { scene: 'bandera-roja', slot: -1 };
  if (state.flag === 'sc' || state.safetyCarDeployed) return { scene: 'safety-car', slot: -1 };
  if (state.flag === 'vsc') return { scene: 'vsc', slot: -1 };
  if (state.finishedSec != null && state.finishedSec >= 0 && state.finishedSec < WINNER_SECONDS) return { scene: 'ganador', slot: -1 };
  let at = ((t % LOOP_SECONDS) + LOOP_SECONDS) % LOOP_SECONDS;
  for (let i = 0; i < SPHERE_LOOP.length; i++) {
    if (at < SPHERE_LOOP[i].seconds) return { scene: SPHERE_LOOP[i].scene, slot: i };
    at -= SPHERE_LOOP[i].seconds;
  }
  return { scene: SPHERE_LOOP[0].scene, slot: 0 };
}

/** Lo que mira la esfera de cada fotograma (lo da Frame3D). */
export interface SphereFrame {
  cars: readonly { currentPosition: number; worldX: number; worldY: number; driver: { code: string; number: number }; team: { color: string; accentColor?: string } }[];
  safetyCar?: { isDeployed?: boolean } | null;
  flag?: string | null;
  fireworksSec?: number | null;
}

const VERTEX = /* glsl */ `
  uniform vec3 uCenter;
  varying vec3 vDir;
  varying float vWorldY;
  #include <fog_pars_vertex>
  void main() {
    vDir = position - uCenter;
    vec4 mvPosition = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      mvPosition = instanceMatrix * mvPosition;
    #endif
    vWorldY = (modelMatrix * mvPosition).y;
    mvPosition = modelViewMatrix * mvPosition;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;

const FRAGMENT = /* glsl */ `
  #include <common>
  #define ROWS ${ROWS.length}.0
  #define ROW_SC ${N}.0
  #define ROW_VSC ${N + 1}.0
  #define ROW_RED ${N + 2}.0
  #define ROW_GANADOR ${N + 3}.0
  #define ROW_CASCO ${N + 4}.0
  #define ROW_WINNER ${ROW_WINNER}.0
  // Latitud del centro de lo que se ve: el tercio de abajo de la esfera está bajo el suelo (se ve de -0,61 rad arriba).
  #define MID 0.2
  uniform float uTime;
  uniform float uMix;
  uniform float uSince;
  uniform float uBright;
  uniform float uFace;
  uniform float uLook;
  uniform float uGaze;
  uniform vec3 uHelmA;
  uniform vec3 uHelmB;
  uniform int uSceneA;
  uniform int uSceneB;
  uniform vec3 uColA;
  uniform vec3 uColB;
  uniform vec3 uColC;
  uniform vec3 uColD;
  uniform float uAdsA;
  uniform float uAdsC;
  uniform sampler2D uText;
  uniform vec3 uSpBg[${SPHERE_SPONSORS.length}];
  uniform vec3 uSpFg[${SPHERE_SPONSORS.length}];
  varying vec3 vDir;
  varying float vWorldY;
  #include <fog_pars_fragment>
  /** Radianes de la esfera que caben en un píxel (de la dirección, sin costuras): el detalle del texto que se lee. */
  float gPx;

  vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
  float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float hash11(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  float noise3(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
               mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { v += a * noise3(p); p *= 2.03; a *= 0.5; } return v; }
  float latOf(vec3 d) { return asin(clamp(d.y, -1.0, 1.0)); }
  /** Longitud que crece hacia la derecha de quien mira la esfera desde fuera. */
  float lonOf(vec3 d) { return -atan(d.z, d.x); }

  /** Texto de la fila row en una banda de latitudes [lat0, lat0 + h], repetido k veces alrededor: uno, de cara al líder
   *  (donde mira la cámara que lo sigue), corrido «shift» radianes. */
  float textBand(vec3 d, float row, float lat0, float h, float k, float shift) {
    float lat = latOf(d), v = (lat - lat0) / h;
    if (v < 0.0 || v > 1.0) return 0.0;
    float seg = 2.0 * PI / k;
    float s = mod(lonOf(d) + uFace + shift + 0.5 * seg, seg) - 0.5 * seg;
    float x = 0.5 + s * cos(lat) / (${ATLAS_W / ROW_H}.0 * h);
    if (x < 0.03 || x > 0.97) return 0.0;
    // Con el gradiente de la dirección y no el de la coordenada, que salta en las costuras (dejaba una raya fina).
    vec2 g = vec2(gPx / (${ATLAS_W / ROW_H}.0 * h), gPx / (h * ROWS));
    return textureGrad(uText, vec2(x, (row + 1.0 - v) / ROWS), vec2(g.x, 0.0), vec2(0.0, g.y)).r;
  }

  /** Envolvente suave: 1 entre a y b, 0 fuera, con rampas de f segundos. */
  float env(float t, float a, float b, float f) { return smoothstep(a, a + f, t) * (1.0 - smoothstep(b - f, b, t)); }
  /** Elipse llena de semiejes s alrededor de q = 0, con el borde suavizado a un píxel. */
  float blob(vec2 q, vec2 s) { float e = gPx / min(s.x, s.y); return 1.0 - smoothstep(1.0 - e, 1.0 + e, length(q / s)); }
  /** Trazo de semigrosor w a una distancia vertical y de su línea (con su pendiente, para que no adelgace al inclinarse). */
  float seg(float y, float slope, float w) { float t = abs(y) / sqrt(1.0 + slope * slope); return 1.0 - smoothstep(w - gPx, w + gPx, t); }
  /** Barra de puntas redondas a lo largo de x: semilargo l, semigrosor w. */
  float bar(vec2 q, float l, float w) { q.x = max(abs(q.x) - l, 0.0); return 1.0 - smoothstep(w - gPx, w + gPx, length(q)); }

  /** Casco de piloto con los colores del líder (uHelmA el casco, uHelmB la raya y el filete) y una banda blanca con
   *  «LAS VEGAS», como el emoji con casco de la Esfera en el Gran Premio: tapa lo de arriba y baja más por detrás.
   *  Devuelve cuánto tapa (0, nada: se ve la cara) y su color en hc. */
  float helmet(vec3 d, vec2 p, float q, vec3 f, vec3 r, out vec3 hc) {
    float lat = latOf(d);
    float back = 1.0 - q / max(cos(lat), 1e-3);
    float k = lat - (0.4 - 0.13 * back);
    // Sin pasar de 0,8: ni un casco blanco brilla como un foco (el resplandor empieza en 0,82).
    hc = uHelmA * (0.62 + 0.18 * smoothstep(-0.3, 0.9, q));
    float trim = smoothstep(-gPx, gPx, k - 0.2) * (1.0 - smoothstep(-gPx, gPx, k - 0.228));
    float stripe = 1.0 - smoothstep(0.055 - gPx, 0.055 + gPx, abs(p.x));
    hc = mix(hc, uHelmB * 0.8, max(trim, stripe));
    // Brillo de casco pulido, arriba a la izquierda de la cara.
    float shine = smoothstep(0.95, 0.995, dot(d, normalize(f * 0.55 + vec3(0.0, 0.8, 0.0) - r * 0.25)));
    hc = mix(hc, lin(vec3(0.95)), 0.35 * shine);
    // La banda blanca con el texto es el borde de abajo del casco.
    vec3 bc = mix(lin(vec3(0.9)), lin(vec3(0.06, 0.06, 0.1)), textBand(d, ROW_CASCO, lat - k + 0.018, 0.12, 3.0, 0.0));
    hc = mix(hc, bc, 1.0 - smoothstep(-gPx, gPx, k - 0.15));
    return smoothstep(-gPx, gPx, k);
  }

  /** El emoji de la Esfera en su estilo plano: amarillo, ojos grandes y redondos con la pupila negra, cejas gruesas, boca
   *  pequeña cerca del suelo (la barbilla queda bajo tierra) y casco de piloto. Mira al líder (la cara gira despacio y las
   *  pupilas se adelantan y miran a la pista), parpadea, guiña un ojo, se sorprende y se ríe, siempre suave. */
  vec3 face(vec3 d) {
    vec3 f = vec3(cos(uFace), 0.0, sin(uFace)), r = vec3(sin(uFace), 0.0, -cos(uFace));
    float q = dot(d, f);
    vec2 p = vec2(dot(d, r), d.y);
    vec3 c = lin(vec3(1.0, 0.86, 0.12)) * (0.8 + 0.2 * smoothstep(-0.3, 0.85, q));
    vec3 hc;
    float hat = helmet(d, p, q, f, r, hc);
    if (q < 0.1 || hat > 0.999) return mix(c, hc, hat);
    float te = mod(uTime, 12.0);
    float blink = max(env(te, 1.2, 1.46, 0.09), max(env(te, 5.3, 5.56, 0.09), env(te, 8.7, 8.96, 0.09)));
    float wink = env(te, 2.6, 3.9, 0.16);
    float wow = env(te, 6.1, 7.8, 0.22);
    float joy = env(te, 9.6, 11.6, 0.28);
    // Riendo, la cara bota un poco.
    p.y -= 0.01 * joy * abs(sin(uTime * 13.0));
    vec3 ink = lin(vec3(0.12, 0.07, 0.03));
    // Colorete al guiñar y al reír.
    float cheeks = blob(vec2(abs(p.x) - 0.37, p.y + 0.14), vec2(0.075, 0.045));
    c = mix(c, lin(vec3(1.0, 0.5, 0.36)), 0.55 * cheeks * max(joy, wink));
    vec2 look = vec2(uGaze * 0.8 + 0.1 * sin(uTime * 0.45), -0.3 + 0.6 * uLook);
    look /= max(1.0, length(look));
    for (int i = 0; i < 2; i++) {
      float side = i == 0 ? -1.0 : 1.0;
      float wk = i == 1 ? wink : 0.0;
      vec2 e = vec2(side * 0.235, 0.08);
      float R = 0.13 * (1.0 + 0.1 * wow - 0.04 * joy);
      float happy = max(joy, wk);
      float open = max(1.0 - max(blink, smoothstep(0.0, 0.6, happy)), 0.04);
      vec2 s = vec2(R, R * open);
      float fade = 1.0 - smoothstep(0.55, 0.9, happy);
      // Ojo: borde oscuro, blanco, pupila negra que mira y un brillo; al parpadear se aplasta hasta ser una raya.
      c = mix(c, ink, blob(p - e, s + 0.013) * fade);
      // El blanco se va al cerrarse: el ojo cerrado es una raya oscura, sin una línea blanca dentro.
      float white = blob(p - e, s) * fade * smoothstep(0.1, 0.35, open);
      c = mix(c, lin(vec3(0.9)), white);
      float pr = 0.062 * (1.0 - 0.38 * wow);
      vec2 pc = e + look * (R - pr - 0.012) * vec2(1.0, open);
      c = mix(c, lin(vec3(0.01)), white * blob(p - pc, vec2(pr, pr * open)));
      c = mix(c, lin(vec3(0.9)), white * blob(p - pc - vec2(-0.024, 0.026 * open), vec2(0.019, 0.019 * open)));
      // Ojo cerrado de felicidad (un arco) al guiñar y al reír.
      float dx = p.x - e.x, a = 0.82 * R;
      float arcY = e.y - 0.04 + 0.08 * (1.0 - dx * dx / (a * a));
      c = mix(c, ink, seg(p.y - arcY, -0.16 * dx / (a * a), 0.021) * step(abs(dx), a) * smoothstep(0.5, 0.9, happy));
      // Cejas gruesas: suben con la sorpresa y al reír; la del guiño baja e inclina y la otra sube un poco.
      float by = e.y + R + 0.07 + 0.045 * wow + 0.025 * joy - 0.03 * wk + (i == 0 ? 0.02 * wink : 0.0);
      float tilt = -side * 0.16 * wow + 0.12 * wk;
      c = mix(c, ink, bar(vec2(dx, p.y - by - tilt * dx), 0.085, 0.026));
    }
    // Boca pequeña: sonrisa (de medio lado al guiñar) que se abre en una risa con lengua y se encoge en «o» con la sorpresa.
    float x = p.x, W = 0.11, tw = 0.035 * wink / W, jo = smoothstep(0.0, 1.0, joy);
    float sy = -0.335 + 6.0 * x * x + tw * x;
    float smile = seg(p.y - sy, 12.0 * x + tw, 0.019) * step(abs(x), W);
    smile = max(smile, max(blob(p - vec2(-W, -0.335 + 6.0 * W * W - tw * W), vec2(0.019)), blob(p - vec2(W, -0.335 + 6.0 * W * W + tw * W), vec2(0.019))));
    // La risa: el labio de arriba pasa de la sonrisa a casi recto y la boca se abre hacia abajo.
    float mw = mix(W, 0.14, jo), top = mix(sy, -0.27 + 0.9 * x * x, jo), depth = 0.13 * jo * sqrt(max(0.0, 1.0 - x * x / (mw * mw)));
    float gape = step(abs(x), mw) * smoothstep(top - depth - gPx, top - depth + gPx, p.y) * (1.0 - smoothstep(top - gPx, top + gPx, p.y));
    float tongue = gape * blob(p - vec2(0.0, -0.27 - 0.13 * jo + 0.035), vec2(0.075, 0.05));
    float o = blob(p - vec2(0.0, -0.33), vec2(0.05, 0.066) * (0.3 + 0.7 * wow)) * smoothstep(0.0, 0.25, wow);
    c = mix(c, ink, smile * (1.0 - smoothstep(0.0, 0.3, joy)) * (1.0 - smoothstep(0.0, 0.3, wow)));
    c = mix(c, lin(vec3(0.4, 0.08, 0.06)), max(gape * smoothstep(0.0, 0.15, joy), o));
    c = mix(c, lin(vec3(0.96, 0.46, 0.5)), tongue * smoothstep(0.4, 0.8, joy));
    return mix(c, hc, hat);
  }

  float crater(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    float shade = 1.0;
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
      vec3 o = vec3(float(x), float(y), float(z));
      vec3 c = o + vec3(hash13(i + o), hash13(i + o + 11.1), hash13(i + o + 23.7)) - f;
      if (hash13(i + o + 9.1) < 0.45) continue;
      float r = 0.18 + 0.22 * hash13(i + o + 5.3), q = length(c) / r;
      if (q < 1.15) shade *= q < 0.85 ? 0.88 : 1.06;
    }
    return shade;
  }
  /** La luna, girando despacio. */
  vec3 moon(vec3 d) {
    float a = uTime * 0.05;
    vec3 q = vec3(cos(a) * d.x - sin(a) * d.z, d.y, sin(a) * d.x + cos(a) * d.z);
    vec3 c = mix(lin(vec3(0.52, 0.54, 0.6)), lin(vec3(0.86, 0.87, 0.9)), fbm(q * 3.0));
    c *= mix(0.55, 1.0, smoothstep(0.4, 0.6, fbm(q * 1.3 + 7.0)));
    return c * crater(q * 4.0) * lin(vec3(0.86, 0.93, 1.0));
  }

  /** Fondo del mar, azul intenso como en la Esfera, con medusas claras que suben latiendo: repartidas alrededor para que
   *  siempre se vean varias de frente. */
  vec3 jellies(vec3 d) {
    float lat = latOf(d), lon = lonOf(d);
    vec3 c = mix(lin(vec3(0.0, 0.1, 0.42)), lin(vec3(0.05, 0.45, 0.95)), smoothstep(-0.5, 1.2, d.y));
    c += lin(vec3(0.3, 0.6, 0.9)) * 0.25 * pow(0.5 + 0.5 * sin(lon * 9.0 + uTime * 0.25), 8.0) * smoothstep(-0.2, 1.0, d.y);
    for (int i = 0; i < 12; i++) {
      float fi = float(i);
      float jl = fi * (2.0 * PI / 12.0) + 0.3 * hash11(fi) + 0.2 * sin(uTime * 0.1 + fi);
      float jy = mod(fi * 0.61 + uTime * (0.045 + 0.02 * hash11(fi)), 2.2) - 0.75;
      float sz = 0.16 + 0.08 * hash11(fi * 7.3);
      vec2 p = vec2(atan(sin(lon - jl), cos(lon - jl)) * cos(lat), lat - jy) / sz;
      float pulse = 1.0 + 0.12 * sin(uTime * 2.0 + fi * 1.7);
      float r = length(vec2(p.x * pulse, p.y * 1.25));
      float bell = p.y > -0.1 ? 1.0 - smoothstep(0.85, 1.0, r) : 0.0;
      float rim = bell * smoothstep(0.5, 0.95, r);
      float tent = 0.0;
      if (p.y < 0.0 && p.y > -2.4 && abs(p.x) < 0.9) {
        for (int k = 0; k < 4; k++) {
          float tx = -0.48 + float(k) * 0.32 + 0.12 * sin(p.y * 4.0 + uTime * 1.5 + float(k) + fi);
          tent += (1.0 - smoothstep(0.02, 0.07, abs(p.x - tx))) * (1.0 + p.y / 2.4);
        }
      }
      vec3 jc = mix(lin(vec3(0.75, 0.92, 1.0)), lin(vec3(1.0, 0.62, 0.9)), step(0.7, hash11(fi * 3.1)));
      c += jc * (bell * 0.25 + rim * 0.45 + tent * 0.35);
    }
    return c;
  }

  /** Tres franjas de anuncios, cada una con su patrocinador, corriendo en sentidos contrarios. */
  vec3 adverts(vec3 d, float first) {
    float lat = latOf(d);
    int band = lat > 0.62 ? 0 : (lat > 0.1 ? 1 : 2);
    int idx = int(mod(first + float(band), ${SPHERE_SPONSORS.length}.0));
    vec3 c = uSpBg[idx] * (0.86 + 0.14 * sin(lonOf(d) * 2.0 - uTime * 0.8 + lat * 3.0));
    float mid = band == 0 ? 0.86 : (band == 1 ? 0.36 : -0.24), h = band == 1 ? 0.3 : (band == 0 ? 0.2 : 0.26);
    float m = textBand(d, float(idx), mid - h * 0.5, h, 2.0, uTime * (band == 1 ? 0.06 : -0.05));
    vec3 fg = uSpFg[idx];
    fg *= min(1.0, 0.78 / max(dot(fg, vec3(0.2126, 0.7152, 0.0722)), 1e-3));
    c = mix(c, fg, m);
    float edge = min(abs(lat - 0.62), abs(lat - 0.1));
    return c * mix(0.25, 1.0, smoothstep(0.0, 0.02, edge));
  }

  /** Bandera a cuadros ondeando por toda la esfera, como en la Esfera al acabar el Gran Premio (los bordes, a un píxel). */
  vec3 chequered(vec3 d) {
    float lat = latOf(d), lon = lonOf(d);
    float w = sin(lon * 3.0 + lat * 2.0 - uTime * 2.4);
    float n = 14.0 / (2.0 * PI);
    float a = (lon + 0.05 * sin(lat * 5.0 - uTime * 1.9)) * n, b = (lat + 0.07 * w) * n;
    float ea = gPx * n / max(cos(lat), 0.2), eb = gPx * n;
    float k = 0.5 + 0.5 * clamp(sin(PI * a) / (PI * ea), -1.0, 1.0) * clamp(sin(PI * b) / (PI * eb), -1.0, 1.0);
    return lin(vec3(mix(0.05, 0.86, k))) * (0.72 + 0.28 * (0.5 + 0.5 * w));
  }

  /** Fuegos artificiales con los colores del equipo ganador y una banda con su código y su número. */
  vec3 winner(vec3 d, vec3 ca, vec3 cb, float since) {
    vec3 c = lin(vec3(0.02, 0.02, 0.07));
    for (int i = 0; i < 7; i++) {
      float fi = float(i), period = 2.4 + 1.4 * hash11(fi), tt = uTime + fi * 0.73;
      float cycle = floor(tt / period), age = fract(tt / period) * period, seed = fi * 17.0 + cycle * 3.7;
      vec3 center = normalize(vec3(hash11(seed) * 2.0 - 1.0, 0.15 + 0.75 * hash11(seed + 1.0), hash11(seed + 2.0) * 2.0 - 1.0));
      float ang = acos(clamp(dot(d, center), -1.0, 1.0));
      float radius = 0.34 * (1.0 - exp(-age * 2.6));
      vec3 t1 = normalize(cross(center, vec3(0.0, 1.0, 0.0))), t2 = cross(center, t1);
      float a = atan(dot(d, t2), dot(d, t1));
      float rays = pow(abs(cos(a * 12.0 + seed)), 24.0);
      float trail = smoothstep(radius - 0.12, radius, ang) * (1.0 - smoothstep(radius, radius + 0.015, ang));
      float life = smoothstep(0.0, 0.08, age) * (1.0 - smoothstep(0.55, 1.0, age / period));
      float sparks = trail * rays * life;
      c += (mod(fi, 2.0) < 1.0 ? ca : cb) * sparks * 2.4 + vec3(1.0) * sparks * smoothstep(radius - 0.02, radius, ang) * 0.8;
    }
    float lat = latOf(d), lon = lonOf(d);
    if (abs(lat - MID) < 0.15) {
      c = ca * 0.95;
      c = mix(c, cb, textBand(d, ROW_WINNER, MID - 0.11, 0.22, 3.0, 0.0));
    } else if (abs(lat - MID) < 0.23) {
      float k = mod(floor((lon + uTime * 0.05) * 24.0 / PI) + floor(lat * 24.0 / PI), 2.0);
      c = lin(vec3(k * 0.85 + 0.04));
    }
    c = mix(c, lin(vec3(0.9)), textBand(d, ROW_GANADOR, MID + 0.3, 0.16, 3.0, 0.0));
    // Los primeros segundos, la bandera a cuadros; luego, los fuegos con el ganador.
    return since < 8.0 ? mix(chequered(d), c, smoothstep(7.0, 8.0, since)) : c;
  }

  /** Safety Car o VSC: amarillo que late, franjas de aviso y el texto en negro. */
  vec3 caution(vec3 d, vec3 ca, float row) {
    float lat = latOf(d), lon = lonOf(d);
    vec3 c = ca * (0.86 + 0.14 * sin(uTime * 6.0));
    float a = abs(lat - MID);
    if (a > 0.2 && a < 0.33) c = mix(ca, lin(vec3(0.05)), step(0.5, fract((lon * 10.0 + lat * 10.0) / PI + uTime * 0.4)));
    return mix(c, lin(vec3(0.03)), textBand(d, row, MID - 0.12, 0.24, 3.0, 0.0));
  }

  /** Bandera roja que ondea, con el aviso en blanco. */
  vec3 redFlag(vec3 d, vec3 ca) {
    float lat = latOf(d), lon = lonOf(d);
    vec3 c = ca * (0.62 + 0.38 * (0.5 + 0.5 * sin(lon * 4.0 - uTime * 2.2 + lat * 3.0)));
    return mix(c, lin(vec3(0.9)), textBand(d, ROW_RED, MID - 0.12, 0.24, 3.0, 0.0));
  }

  vec3 sceneColor(int s, vec3 d, vec3 ca, vec3 cb, float ads, float since) {
    if (s == 0) return face(d);
    if (s == 1) return moon(d);
    if (s == 2) return jellies(d);
    if (s == 3) return adverts(d, ads);
    if (s == 4) return winner(d, ca, cb, since);
    if (s == 7) return redFlag(d, ca);
    return caution(d, ca, s == 5 ? ROW_SC : ROW_VSC);
  }

  void main() {
    vec3 d = normalize(vDir);
    gPx = max(length(dFdx(d)), length(dFdy(d)));
    // El tercio de abajo está bajo el suelo, que no escribe profundidad: sin recortarlo, se veía a través.
    if (vWorldY < 0.0) discard;
    vec3 c = sceneColor(uSceneB, d, uColA, uColB, uAdsA, uSince);
    if (uMix < 1.0) c = mix(sceneColor(uSceneA, d, uColC, uColD, uAdsC, 1000.0), c, uMix);
    gl_FragColor = vec4(c * uBright, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

/** Dibuja los textos del atlas (blanco sobre negro, centrados en su fila) con un lienzo; sin DOM (pruebas), nada. */
function drawAtlas(rows: readonly string[]): Uint8Array | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_W; canvas.height = ROW_H * rows.length;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  rows.forEach((text, i) => {
    let size = 46;
    ctx.font = `800 ${size}px system-ui, "Segoe UI", Arial, sans-serif`;
    const w = ctx.measureText(text).width;
    if (w > ATLAS_W * 0.6) { size = Math.floor(size * ATLAS_W * 0.6 / w); ctx.font = `800 ${size}px system-ui, "Segoe UI", Arial, sans-serif`; }
    ctx.fillText(text, ATLAS_W / 2, i * ROW_H + ROW_H / 2 + 2);
  });
  const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data, out = new Uint8Array(canvas.width * canvas.height);
  for (let k = 0; k < out.length; k++) out[k] = rgba[k * 4];
  return out;
}

const color = (c: string) => new THREE.Color(c);

export class SphereScreen {
  readonly material: THREE.ShaderMaterial;
  /** Lo que enseña ahora (o hacia lo que funde). */
  scene: SphereScene = 'ojos';
  /** Línea del ganador (código y número) cuando acaba la carrera; vacía antes. */
  winnerText = '';
  /** [LU7] Para las capturas de revisión: fuerza una animación (null, la de la carrera). */
  forced: SphereScene | null = null;
  /** Dónde estaba el líder en el último fotograma (metros del juego). */
  leaderAt: { x: number; y: number } | null = null;
  private slot = -2;
  private changedAt = -Infinity;
  private face = 0;
  private lastSec = Number.NaN;
  private rows = [...ROWS];
  private readonly text: THREE.DataTexture;
  private readonly inverse = new THREE.Matrix4();
  private readonly tint = new THREE.Color();

  constructor() {
    const data = drawAtlas(this.rows);
    this.text = data ? new THREE.DataTexture(data, ATLAS_W, ROW_H * ROWS.length, THREE.RedFormat, THREE.UnsignedByteType) : new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat, THREE.UnsignedByteType);
    this.text.unpackAlignment = 1;
    if (data) { this.text.magFilter = THREE.LinearFilter; this.text.minFilter = THREE.LinearMipmapLinearFilter; this.text.generateMipmaps = true; }
    this.text.needsUpdate = true;
    const sponsors = SPHERE_SPONSORS.map(s => SPONSOR_COLORS[s]);
    this.material = new THREE.ShaderMaterial({
      name: 'esfera-pantalla',
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        uTime: { value: 0 }, uMix: { value: 1 }, uSince: { value: 1000 }, uBright: { value: 1 }, uFace: { value: 0 }, uLook: { value: -0.5 }, uGaze: { value: 0 },
        uSceneA: { value: 0 }, uSceneB: { value: 0 }, uAdsA: { value: 0 }, uAdsC: { value: 0 },
        uHelmA: { value: color('#2fc4e8') }, uHelmB: { value: color('#0d2f4f') },
        uColA: { value: color('#ffffff') }, uColB: { value: color('#000000') }, uColC: { value: color('#ffffff') }, uColD: { value: color('#000000') },
        uCenter: { value: new THREE.Vector3(0, 56, 0) },
        uSpBg: { value: sponsors.map(s => color(s.bg)) }, uSpFg: { value: sponsors.map(s => color(s.fg)) },
      }]),
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      fog: true,
    });
    // UniformsUtils.merge copia los valores: la textura del atlas va aparte, la misma siempre.
    this.material.uniforms.uText = { value: this.text };
  }

  /** Azimut de la cara (radianes, en el marco de la esfera: atan2(z, x)). */
  faceAzimuth(): number { return this.face; }

  /** Cada fotograma: qué enseña según la carrera, el fundido, hacia dónde mira la cara y el brillo (menos de día).
   *  `wallSec`, el reloj de verdad en segundos; `sphere`, el objeto de la esfera en la escena (su marco). */
  update(frame: SphereFrame, wallSec: number, night: boolean, sphere: { matrixWorld: THREE.Matrix4 } | null): void {
    const u = this.material.uniforms;
    u.uTime.value = wallSec % 3600;
    let leader: SphereFrame['cars'][number] | null = null;
    for (const car of frame.cars) if (car.currentPosition >= 1 && (!leader || car.currentPosition < leader.currentPosition)) leader = car;
    this.leaderAt = leader ? { x: leader.worldX, y: leader.worldY } : null;
    const finished = frame.fireworksSec ?? null;
    const winner: SphereWinner | null = finished != null && leader ? { code: leader.driver.code, number: leader.driver.number, color: leader.team.color, accent: leader.team.accentColor ?? '#ffffff' } : null;
    const program = sphereProgram({ flag: frame.flag ?? null, safetyCarDeployed: Boolean(frame.safetyCar?.isDeployed), finishedSec: finished, winner }, wallSec);
    const scene = this.forced ?? program.scene, slot = this.forced ? -3 : program.slot;
    if (scene !== this.scene || slot !== this.slot) {
      // Fundido: lo de ahora pasa a ser «de dónde viene»; la primera vez, sin fundido.
      u.uSceneA.value = SCENE_ID[this.scene]; u.uAdsC.value = u.uAdsA.value;
      (u.uColC.value as THREE.Color).copy(u.uColA.value); (u.uColD.value as THREE.Color).copy(u.uColB.value);
      this.changedAt = this.slot === -2 ? -Infinity : wallSec;
      this.scene = scene; this.slot = slot;
      u.uSceneB.value = SCENE_ID[scene];
      if (scene === 'anuncios') u.uAdsA.value = Math.max(0, slot) * 3 % SPHERE_SPONSORS.length;
      if (scene === 'safety-car' || scene === 'vsc' || scene === 'bandera-roja') {
        (u.uColA.value as THREE.Color).set(SPHERE_COLORS[scene].color);
        (u.uColB.value as THREE.Color).set(scene === 'bandera-roja' ? '#ffffff' : '#111111');
      }
    }
    if (scene === 'ganador') {
      const w = winner ?? (leader ? { code: leader.driver.code, number: leader.driver.number, color: leader.team.color, accent: leader.team.accentColor ?? '#ffffff' } : { code: '', number: 0, color: '#ffffff', accent: '#111111' });
      (u.uColA.value as THREE.Color).set(w.color); (u.uColB.value as THREE.Color).set(w.accent);
      const text = w.code ? `${w.code} · #${w.number}` : '';
      if (text !== this.winnerText) this.writeWinner(text);
    }
    u.uMix.value = Math.min(1, Math.max(0, (wallSec - this.changedAt) / FADE));
    u.uSince.value = Math.min(1000, Math.max(0, wallSec - this.changedAt));
    // La cara mira al líder, en el marco de la esfera: gira suave hacia él y los ojos se adelantan (uGaze); sin tiempo
    // entre medias (o al empezar), de golpe. Y baja la mirada hacia la pista.
    const dt = wallSec - this.lastSec;
    this.lastSec = wallSec;
    if (sphere && leader) {
      const c = u.uCenter.value as THREE.Vector3;
      const v = new THREE.Vector3(leader.worldX, 0, leader.worldY).applyMatrix4(this.inverse.copy(sphere.matrixWorld).invert());
      const target = Math.atan2(v.z - c.z, v.x - c.x), wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
      if (dt > 0 && dt < 2) this.face = wrap(this.face + wrap(target - this.face) * (1 - Math.exp(-dt / 0.9)));
      else this.face = target;
      u.uGaze.value = Math.max(-1, Math.min(1, -wrap(target - this.face) / 0.3));
      u.uLook.value = Math.max(-1, Math.min(0, Math.atan2(v.y - c.y, Math.hypot(v.x - c.x, v.z - c.z)) / (Math.PI / 4)));
    }
    u.uFace.value = this.face;
    // El casco del emoji lleva los colores del equipo del líder; si cambia el líder, cambian poco a poco.
    if (leader) {
      const k = dt > 0 && dt < 2 ? 1 - Math.exp(-dt / 0.6) : 1;
      (u.uHelmA.value as THREE.Color).lerp(this.tint.set(leader.team.color), k);
      (u.uHelmB.value as THREE.Color).lerp(this.tint.set(leader.team.accentColor ?? '#ffffff'), k);
    }
    u.uBright.value = night ? 1 : 0.8;
  }

  /** La línea del ganador en su fila del atlas: se sube una vez, al acabar la carrera. */
  private writeWinner(text: string): void {
    this.winnerText = text;
    this.rows[ROW_WINNER] = text;
    const data = drawAtlas(this.rows);
    if (!data || !(this.text.image.data instanceof Uint8Array) || this.text.image.data.length !== data.length) return;
    this.text.image.data.set(data);
    this.text.needsUpdate = true;
  }

  dispose(): void {
    this.text.dispose();
    this.material.dispose();
  }
}
