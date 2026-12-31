/**
 * [MC] El sombreado del suelo del circuito: asfalto con su árido, sus juntas y su goma, hierba segada, grava, arena, losa, pintura y agua.
 * Mojado es un valor (`uMojado`): oscurece, hace charcos y refleja, sin preparar ningún material nuevo.
 */
import * as THREE from 'three';
import { GRASS, GRAVEL, ROAD, SLAB, TURF } from './groundDetail';
import { MARKS_GLSL } from './roadMarks';
import { SURFACE_GLSL } from './surfaceMaps';

export const KIND = { nada: 0, asfalto: 1, asfalto2: 2, hierba: 3, grava: 4, arena: 5, cemento: 6, pintura: 7, agua: 8 };
/** Qué superficie es, por su color de hoy (en el juego lo diría quien la pinta). */
export function kindOf(r: number, g: number, b: number): number {
  const c = new THREE.Color(r, g, b);
  const h = { h: 0, s: 0, l: 0 };
  c.getHSL(h, THREE.SRGBColorSpace);
  const hue = h.h * 360;
  const hex = c.getHexString();
  if (hex === '272b35')
    return KIND.asfalto;
  if (hex === '2b6f9e')
    return KIND.agua;
  // La duna de Zandvoort (groundLook.ts) lleva hierba rala: se sombrea con los tonos de su ficha.
  if (hex === '7f7a4a' || (hue > 70 && hue < 160 && h.s > 0.15))
    return KIND.hierba;
  if (hue >= 25 && hue <= 70 && h.s > 0.1)
    return h.l > 0.6 ? KIND.grava : KIND.arena;
  if (h.s < 0.22 && h.l < 0.34)
    return h.l < 0.29 && hex !== '3b3f46' && hex !== '464a51' ? KIND.asfalto2 : KIND.cemento;
  if (h.s < 0.2)
    return h.l > 0.8 ? KIND.pintura : KIND.cemento;
  return KIND.pintura;
}
export const VERT_HEAD = 'attribute vec3 aRoad;\nvarying vec3 vRoad;\nvarying vec3 vAsp;\n';
export const VERT = '#include <project_vertex>\n  vAsp = (modelMatrix * vec4(transformed, 1.0)).xyz; vRoad = aRoad;';
export const U = `#define uSuelo 1.0
uniform float uMojado, uEspejo, uGoma, uMedia, uVuelta, uSeco, uNoche; uniform sampler2D uRuido, uLinea, uDist, uReflejo; uniform vec4 uCaja; uniform vec3 uSol, uSolColor, uCielo, uHorizonte; uniform mat4 uReflejoM; uniform vec2 uPantalla; uniform vec4 uFaros[14]; uniform vec3 uFaroColor; uniform float uFaroFuerza, uNubes, uTiempo; uniform vec3 uAsfalto, uHierbaA, uHierbaB; uniform vec2 uAsfMod; uniform float uCesped; uniform vec2 uDeriva;\nvarying vec3 vRoad;\nvarying vec3 vAsp;\n`;
/** El color. [AV9] `relief`: con las texturas de cada superficie (groundDetail.ts); sin ellas, en calidad baja. */
export const groundColor = (relief: boolean): string => `#include <color_fragment>
//RELIEVE
 float aspBrillo = 0.0, aspAgua = 0.0, aspLiso = 0.0, aspLinea = 0.0; vec3 aspOla = vec3(0.0, 1.0, 0.0); float kind = floor(vRoad.z + 0.5);
 if (uSuelo > 0.0 && kind > 0.5) {
  vec2 P = vAsp.xz; vec3 base = diffuseColor.rgb, c = base; float lejos = length(vAsp - cameraPosition);
  vec4 n1 = texture2D(uRuido, P * 0.61), n2 = texture2D(uRuido, P.yx * 0.083 + 0.37), n3 = mix(texture2D(uRuido, P * 0.0091 + 0.11), texture2D(uRuido, mat2(0.819, -0.574, 0.574, 0.819) * P * 0.00537 + 0.43), 0.5), n4 = texture2D(uRuido, mat2(0.454, 0.891, -0.891, 0.454) * P * 0.00083); n3 = clamp((n3 - 0.5) * mix(1.35, 0.34, smoothstep(400.0, 1500.0, lejos)) + 0.5, 0.0, 1.0);
  vec2 sol2 = normalize(uSol.xz + 1e-4); vec4 n5 = texture2D(uRuido, P * 2.3 + 0.21); float bulto = texture2D(uRuido, (P + sol2 * 0.012) * 2.3 + 0.21).b - n5.b, bultoG = texture2D(uRuido, (P + sol2 * 0.10) * 0.17 + 0.2).b - texture2D(uRuido, P * 0.17 + 0.2).b, cerca = smoothstep(16.0, 3.0, lejos);
  float dist = texture2D(uDist, (P - uCaja.xy) * uCaja.zw).r;
  // Entre dos tramos de pista el lado cambia de golpe: ahí no hay franjas ni borde pisado (salían rizos).
  dist = mix(99.0, dist, smoothstep(1.8, 1.25, fwidth(dist) / (fwidth(P.x) + fwidth(P.y) + 1e-4)));
  float borde = abs(dist) - uMedia;
  if (kind < 2.5) {
   // Asfalto: gris envejecido con árido, parches, juntas de extendido y, en la pista, trazada engomada y frenadas.
   float grano = mix(0.5, n1.r, smoothstep(90.0, 12.0, lejos));
   vec3 viejo = kind < 1.5 ? vec3(0.099, 0.096, 0.092) : vec3(0.128, 0.124, 0.118); viejo *= uAsfalto; viejo *= mix(vec3(1.0), dot(uFaroColor, vec3(0.3333)) / uFaroColor, 0.75 * uNoche);
   c = viejo * mix(1.0, 0.80 + 0.40 * n3.g, uAsfMod.x) * (0.90 + 0.20 * n2.a) * (0.72 + 0.56 * grano) * mix(1.0, 0.70 + 0.44 * n5.b + 0.16 * n5.r, cerca);
   c += 0.05 * smoothstep(0.78, 0.98, n5.r) * smoothstep(0.35, 0.7, n5.b) * smoothstep(26.0, 4.0, lejos);
   aspLiso = 0.35;
   if (kind < 1.5) {
    float s = vRoad.x, lat = vRoad.y; vec4 L = texture2D(uLinea, vec2(s / uVuelta, 0.5)); float d = lat - L.r * (uMedia - 1.1);
    float banda = exp(-d * d / 4.2), ancha = exp(-d * d / 22.0), vetas = texture2D(uRuido, vec2(s * 0.004, lat * 0.21)).g, finas = texture2D(uRuido, vec2(s * 0.011, lat * 0.93 + 0.3)).a;
    c *= mix(1.16, 1.0, ancha); c = mix(c, c * vec3(1.05, 1.02, 0.96), 1.0 - ancha);
    ${relief ? `float goma = 0.0;${ROAD}` : `float goma = banda * L.b * uGoma * (0.60 + 0.70 * vetas); c *= 1.0 - 0.66 * min(1.0, goma);
    float rueda = exp(-pow((abs(d) - 0.80) / 0.26, 2.0)), frena = L.g * smoothstep(0.42, 0.66, finas) + L.a * 0.55 * smoothstep(0.50, 0.70, vetas);
    c *= 1.0 - 0.60 * min(1.0, frena * rueda * 1.3) - 0.22 * L.g * banda * finas;`}
    float junta = smoothstep(${relief ? '0.05' : '0.07'}, 0.02, abs(abs(${relief ? 'lat + 0.05 * (n5.b - 0.5)' : 'lat'}) - uMedia * 0.36)) * smoothstep(0.35, 0.6, n2.g); c *= 1.0 - 0.30 * uAsfMod.y * junta;
    float corte = abs(fract(s / 173.0) - 0.5) * 173.0; c *= 1.0 - 0.28 * uAsfMod.y * smoothstep(0.12, 0.03, corte); c *= 1.0 + 0.10 * (step(0.5, fract(s / 346.0)) - 0.5);
    c *= mix(1.0, 0.80 + 0.35 * n2.g, smoothstep(0.9, 0.0, -borde));
    aspLinea = ancha; aspBrillo = 0.35 + 0.9 * min(1.0, goma); aspLiso = 0.35 + 0.35 * min(1.0, goma);
   } else aspBrillo = 0.3;
   c *= 1.0 + 0.55 * bulto * cerca;
   if (kind < 1.5) c *= mix(1.0, 0.50, smoothstep(600.0, 1500.0, lejos));
  } else if (kind < 3.5) {
   // Hierba: dos escalas de mancha, segada a franjas junto a la pista y con el borde pisado y polvoriento.
   float m = 0.42 * n3.g + 0.40 * mix(n2.g, 0.5, smoothstep(300.0, 900.0, lejos)) + 0.18 * mix(n4.g, 0.5, smoothstep(700.0, 1800.0, lejos) * 0.5); c = mix(uHierbaA, uHierbaB, m);
   c = mix(c, vec3(0.165, 0.155, 0.060), smoothstep(0.40, 0.78, 0.6 * n3.a + 0.4 * n4.a) * uSeco);
   float franja = smoothstep(-0.12, 0.12, sin(dist * 6.2832 / 9.0)); c *= 1.0 + 0.20 * (franja - 0.5) * smoothstep(46.0, 30.0, abs(dist));
${relief ? GRASS : `   float tallo = 0.5 * texture2D(uRuido, P * vec2(3.1, 1.2)).r + 0.5 * texture2D(uRuido, P.yx * vec2(2.7, 1.1) + 0.4).r; c *= 0.62 + 0.42 * mix(0.5, n1.r, smoothstep(160.0, 20.0, lejos)) + 0.52 * mix(0.5, tallo, smoothstep(45.0, 6.0, lejos)) - 0.08;
   float pisado = smoothstep(1.3, 0.05, borde + 1.2 * (n2.g - 0.5)) * step(-0.5, borde); c = mix(c, vec3(0.150, 0.118, 0.074) * (0.7 + 0.6 * n1.r), 0.62 * pisado);
   c *= 1.0 + 0.55 * (texture2D(uRuido, (P + sol2 * 0.06) * vec2(3.1, 1.2)).r - texture2D(uRuido, P * vec2(3.1, 1.2)).r) * smoothstep(24.0, 4.0, lejos);`}
   // Un talud casi vertical no se siega: muro de contención de paneles, con chorretones y hiedra que cuelga.
   vec3 cara = normalize(cross(dFdx(vAsp), dFdy(vAsp))); float pared = smoothstep(0.62, 0.45, abs(cara.y));
   if (pared > 0.0) {
    vec2 w = vec2(dot(P, normalize(vec2(-cara.z, cara.x) + 1e-5)), vAsp.y), j = abs(fract(w / vec2(4.0, 2.4)) - 0.5) * vec2(4.0, 2.4); float junta = max(smoothstep(1.955, 1.985, j.x), smoothstep(1.155, 1.185, j.y)) * smoothstep(160.0, 40.0, lejos);
    vec4 v1 = texture2D(uRuido, w * 0.11), v2 = texture2D(uRuido, w * vec2(0.23, 0.02)), v3 = texture2D(uRuido, w * 0.9); vec3 muro = vec3(0.262, 0.252, 0.232) * (0.80 + 0.36 * v1.g) * (0.76 + 0.40 * v2.r) * (0.90 + 0.20 * v3.r) * (1.0 - 0.42 * junta);
    float hiedra = 0.9 * smoothstep(0.55, 0.70, 0.30 * v1.a + 0.70 * texture2D(uRuido, w * vec2(0.034, 0.012) + 0.3).g + 0.16 * (v3.b - 0.5)); muro = mix(muro, mix(uHierbaA, uHierbaB, 0.3) * (0.42 + 0.75 * v3.r), hiedra); c = mix(c, muro, pared);
   }
  } else if (kind < 4.5) {
   // Grava: piedras de dos tamaños y surcos del rastrillo que siguen la pista.
   vec4 g1 = texture2D(uRuido, P * 0.17 + 0.2), g2 = texture2D(uRuido, P * 0.47); float piedra = mix(0.55, 0.52 * g1.b + 0.48 * g2.b, smoothstep(95.0, 10.0, lejos));
   c = mix(vec3(0.255, 0.212, 0.155), vec3(0.390, 0.335, 0.252), 0.5 * n2.g + 0.5 * n3.g) * (0.34 + 1.18 * piedra) * (0.84 + 0.32 * g2.r);
   c *= 1.0 + 0.08 * sin(dist * 6.2832 / 2.6 + 3.0 * n2.g) * smoothstep(70.0, 20.0, lejos); c *= 1.0 + 0.8 * bultoG * smoothstep(45.0, 6.0, lejos);${relief ? GRAVEL : ''}
  } else if (kind < 5.5) {
   // Arena: el tono del circuito, con ondas del viento y zonas más claras.
   float onda = sin((P.x * 0.8 + P.y * 0.6) * 1.9 + 7.0 * n2.g + 11.0 * n3.g); vec3 seca = mix(base, vec3(dot(base, vec3(0.30, 0.59, 0.11))) * vec3(1.10, 1.0, 0.86), 0.42); c = seca * (0.80 + 0.40 * n3.g) * (0.90 + 0.20 * n2.a) * (1.0 + 0.09 * onda * smoothstep(90.0, 12.0, lejos)) * (0.86 + 0.28 * mix(0.5, n1.r, smoothstep(60.0, 8.0, lejos)));
   c = mix(c, c * vec3(1.12, 1.05, 0.92), smoothstep(0.5, 0.8, n3.a));
   // Césped artificial en rollos junto a la pista (Lusail): para que el viento no meta arena.
   float rollo = step(0.0, borde) * smoothstep(uCesped, uCesped - 0.2, borde + 0.25 * (n1.r - 0.5)) * step(0.5, uCesped);
   if (rollo > 0.0) { float hebra = 0.5 * texture2D(uRuido, P * vec2(3.3, 1.3)).r + 0.5 * texture2D(uRuido, P.yx * vec2(2.9, 1.2) + 0.3).r, corte = smoothstep(0.05, 0.015, abs(fract(borde / 2.0) - 0.02)) * smoothstep(120.0, 30.0, lejos); vec3 v = mix(vec3(0.050, 0.108, 0.036), vec3(0.030, 0.058, 0.024), uNoche) * (0.80 + 0.40 * n2.g) * (0.72 + 0.56 * mix(0.5, hebra, smoothstep(45.0, 6.0, lejos))) * (1.0 - 0.35 * corte);${relief ? TURF : ''} c = mix(c, mix(v, c, 0.30 * smoothstep(0.52, 0.80, n3.g)), rollo); }
  } else if (kind < 6.5) {
   // Cemento o suelo de ciudad: losas de 6 m con sus juntas y manchas.
   vec2 q = abs(fract(P / 6.0) - 0.5) * 6.0; float junta = smoothstep(2.93, 2.985, max(q.x, q.y)) * smoothstep(140.0, 40.0, lejos);
   float losa = fract(sin(dot(floor(P / 6.0), vec2(12.9, 78.2))) * 4375.5); vec3 gris = mix(base, dot(base, vec3(0.3333)) * vec3(1.05, 1.0, 0.93), 0.78); c = gris * mix(2.10, 0.74, smoothstep(0.03, 0.28, dot(base, vec3(0.3333)))) * (0.86 + 0.28 * n3.g) * (0.90 + 0.20 * losa) * (0.88 + 0.24 * n2.a) * (0.86 + 0.28 * n1.r) * (1.0 - 0.35 * junta);${relief ? SLAB : ''}
  } else if (kind > 7.5) {
   vec2 o1 = texture2D(uRuido, P * 0.021 + uTiempo * vec2(0.0045, 0.0032)).ga - 0.5, o2 = texture2D(uRuido, P.yx * 0.093 - uTiempo * vec2(0.010, -0.007)).ga - 0.5, o3 = texture2D(uRuido, P * 0.37 + uTiempo * vec2(-0.02, 0.016)).ga - 0.5; vec2 ola = o1 * 0.05 * smoothstep(1400.0, 200.0, lejos) + o2 * 0.13 * smoothstep(420.0, 50.0, lejos) + o3 * 0.17 * smoothstep(150.0, 20.0, lejos); aspOla = normalize(vec3(ola.x, 1.0, ola.y));
   c = mix(vec3(0.008, 0.036, 0.050), vec3(0.018, 0.082, 0.088), clamp(0.5 + o1.x + 0.5 * o2.y, 0.0, 1.0)) * (1.0 - 0.6 * uNoche);
  } else {
   // Pintura y pianos: gastada, con goma encima.
   c = base * (0.72 + 0.34 * n2.g) * (0.86 + 0.22 * n1.r); c = mix(c, vec3(0.10), 0.35 * smoothstep(0.62, 0.86, n2.a)); aspBrillo = 0.25;
  }
  if (uNubes > 0.0) { float nb = texture2D(uRuido, P * 0.00125 + uDeriva).g * 0.65 + texture2D(uRuido, P.yx * 0.0031 - uDeriva * 1.7).a * 0.35; c *= 1.0 - 0.42 * uNubes * smoothstep(0.50, 0.66, nb) * (1.0 - 0.6 * smoothstep(700.0, 1600.0, lejos)); }
  if (uMojado > 0.0) {
   // Mojado: más oscuro, con charcos en lo bajo (bordes) y brillo de espejo.
   float poro = kind < 2.5 ? 1.0 : kind > 5.5 ? 0.85 : 0.45; c *= 1.0 - mix(0.52, 0.30, uNoche) * uMojado * poro;
   float charco = smoothstep(0.52 - 0.20 * uMojado, 0.80 - 0.20 * uMojado, 0.55 * n2.g + 0.45 * n3.a + (kind < 1.5 ? 0.10 * abs(vRoad.y) / uMedia : 0.0));
   aspAgua = (kind < 2.5 || kind > 5.5 ? 1.0 : 0.0) * uMojado * (0.34 + 0.66 * charco) * (1.0 - 0.30 * aspLinea); aspLiso = mix(aspLiso, 0.97, aspAgua);
  }
  c *= 0.74 + 0.52 * aspRel.w; diffuseColor.rgb = mix(base, c, uSuelo);
 }`;
/** Relieve y rugosidad del suelo: de cada superficie, su capa (surfaceMaps.ts). `aspN` es hacia dónde mira ese punto, en el mundo. */
export const RELIEF_HEAD = `${SURFACE_GLSL}${MARKS_GLSL}#define ASP_RELIEVE\n`;
export const RELIEF = `
 vec4 aspRel = vec4(0.0, 0.0, 0.9, 0.5); vec3 aspN = vec3(0.0, 1.0, 0.0);
#ifdef ASP_RELIEVE
 { float k = floor(vRoad.z + 0.5), capa = k < 2.5 ? 0.0 : k < 3.5 ? 1.0 : k < 4.5 ? 2.0 : k < 5.5 ? 3.0 : k < 6.5 ? 4.0 : 0.0, f = k < 0.5 || k > 7.5 ? 0.0 : k < 2.5 ? 0.48 : k < 3.5 ? 1.0 : k < 4.5 ? 1.0 : k < 5.5 ? 0.8 : k < 6.5 ? 0.6 : 0.3; f *= 1.0 - 0.85 * uMojado * (k < 2.5 || k > 5.5 ? 1.0 : 0.3);
   aspRel = relieve(capa, vAsp.xz); aspN = normalize(vec3(aspRel.x * f, 1.0, aspRel.y * f)); aspRel.w = mix(0.5, aspRel.w, f); }
#endif`;
/** Después del color: lo hondo, más oscuro; y la normal, la del relieve. */
export const NORMAL = '#include <normal_fragment_maps>\n if (uSuelo > 0.0) normal = normalize(normal + (viewMatrix * vec4(aspN.x, 0.0, aspN.z, 0.0)).xyz);';
export const ROUGH = '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor * aspRel.z / 0.88, 0.05, 1.0);';
export const SHINE = `
 if (uSuelo > 0.0 && (aspBrillo > 0.0 || aspAgua > 0.0)) {
  vec3 V = normalize(cameraPosition - vAsp); float sombra = clamp(dot(reflectedLight.directDiffuse, vec3(0.333)) / max(1e-4, dot(diffuseColor.rgb, vec3(0.333)) * dot(uSolColor, vec3(0.333)) * max(uSol.y, 0.05) * 0.3183), 0.0, 1.0);
  vec3 Hh = normalize(V + uSol); float F = 0.03 + 0.97 * pow(1.0 - max(V.y, 0.0), 5.0), e = mix(mix(7.0, 24.0, aspLiso), 900.0, aspAgua * aspAgua);
  outgoingLight += uSolColor * sombra * pow(max(dot(Hh, normalize(mix(aspN, vec3(0.0, 1.0, 0.0), aspAgua))), 0.0), e) * (e + 8.0) * 0.012 * F * mix(aspBrillo, 3.0, aspAgua) * uSuelo;
  float rasante = pow(1.0 - max(V.y, 0.0), 6.0); outgoingLight += uHorizonte * rasante * 0.16 * aspBrillo * (1.0 - aspAgua) * uSuelo;
  if (uFaroFuerza > 0.0) { vec3 br = vec3(0.0); float e2 = mix(26.0, 70.0, aspLiso), gr = 0.55 + 0.9 * texture2D(uRuido, vAsp.xz * 0.61).r; for (int i = 0; i < 14; i++) { if (uFaros[i].w <= 0.0) continue; vec3 L2 = uFaros[i].xyz - vAsp; float dl = length(L2); L2 /= dl; vec3 H2 = normalize(V + L2); br += (pow(max(H2.y, 0.0), e2) * (e2 + 8.0) + 0.6 * aspAgua * pow(max(H2.y, 0.0), 12.0) * 20.0) * 0.04 * (0.05 + 0.95 * pow(1.0 - max(dot(V, H2), 0.0), 5.0)) * max(L2.y, 0.0) * uFaros[i].w * 900.0 / (dl * dl + 60.0); } outgoingLight += uFaroColor * br * gr * uFaroFuerza * (0.55 + 0.75 * aspBrillo) * (1.0 - 0.45 * aspAgua) * uSuelo; }
  if (aspAgua > 0.0) {
   vec4 o1 = texture2D(uRuido, vAsp.xz * 0.35 + 0.13); vec3 R = reflect(-V, vec3(0.0, 1.0, 0.0)); vec3 cielo = mix(uHorizonte, uCielo, pow(max(R.y, 0.0), 0.55));
   if (uEspejo > 0.0) { vec4 q = uReflejoM * vec4(vAsp, 1.0); vec2 uv = q.xy / q.w + (o1.rg - 0.5) * vec2(0.012, 0.05) * (1.0 - 0.7 * aspAgua);
    vec3 r = vec3(0.0); float ab = (1.0 - aspAgua) * 0.035 + 0.004; r += texture2D(uReflejo, uv).rgb * 0.34; r += texture2D(uReflejo, uv + vec2(0.0, ab)).rgb * 0.22; r += texture2D(uReflejo, uv - vec2(0.0, ab)).rgb * 0.22; r += texture2D(uReflejo, uv + vec2(0.0, 2.2 * ab)).rgb * 0.11; r += texture2D(uReflejo, uv - vec2(0.0, 2.2 * ab)).rgb * 0.11; cielo = mix(cielo, r, uEspejo); }
   float Fa = 0.02 + 0.98 * pow(1.0 - max(V.y, 0.0), 5.0); outgoingLight = mix(outgoingLight, cielo, clamp(aspAgua * (0.05 + 0.95 * Fa), 0.0, 0.92));
  }
 }
 if (uSuelo > 0.0 && floor(vRoad.z + 0.5) > 7.5) {
  vec3 V = normalize(cameraPosition - vAsp), R = reflect(-V, aspOla), Hw = normalize(V + uSol); R.y = abs(R.y); float F = 0.02 + 0.98 * pow(1.0 - max(dot(V, aspOla), 0.0), 5.0);
  vec3 cielo = mix(uHorizonte, uCielo, pow(R.y, 0.55)); outgoingLight = mix(outgoingLight, cielo, clamp(F, 0.0, 0.85) * uSuelo) + uSolColor * (1.0 - 0.97 * uNoche) * pow(max(dot(aspOla, Hw), 0.0), 900.0) * 0.30 * uSuelo;
 }
#include <opaque_fragment>`;
