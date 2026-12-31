/** [AV9] Lo que las texturas añaden al sombreado del suelo (groundShader.ts) en calidad media y alta. En la baja no se usa nada de esto. */
import { MARKS_SUM } from './roadMarks';

/** Asfalto: piedras de distinto tono, la trazada engomada con sus vetas, las marcas de rueda y las bolitas de goma a los lados. */
export const ROAD = /* glsl */`
    { float ce = smoothstep(75.0, 14.0, lejos), muy = smoothstep(20.0, 5.0, lejos), piedra = (aspRel.z - 0.88) / 0.12, sv = s - uVuelta * floor(s / uVuelta), px = fwidth(d) * 0.75;
    vec4 gv = veta(6.0, vec2(s, lat));
    float dentro = 1.0 - smoothstep(1.15, 2.75, abs(d) + 0.9 * (finas - 0.5) + 0.7 * (vetas - 0.5)), carga = min(1.0, 0.30 * uGoma + L.b * uGoma), rodada = exp(-pow((abs(d) - 0.82) / 0.42, 2.0));
    goma = clamp(carga * dentro * (0.62 + 0.48 * rodada) * (0.70 + 1.5 * (gv.w - 0.36)) * (0.78 + 0.62 * vetas), 0.0, 1.0);
    c *= mix(1.12, 0.94, dentro) * (1.0 - 0.60 * goma); c = mix(c, vec3(dot(c, vec3(0.3333))) * vec3(0.98, 0.99, 1.02), 0.5 * goma);
    float m = 0.0, q = 0.0; if (abs(d) < 3.8 && max(L.g, L.a) > 0.03) { ${MARKS_SUM} }
    m = min(1.0, m * (0.62 + 0.76 * gv.w)); c *= 1.0 - 0.74 * m; goma = max(goma, 0.9 * m);
    // Bolitas y tiras de goma que los coches echan a los lados de la trazada.
    float lado = smoothstep(2.3, 3.2, abs(d)) * (1.0 - smoothstep(4.2, 6.2, abs(d))) * smoothstep(0.35, 0.9, carga);
    if (lado > 0.0) { float bola = max(smoothstep(0.968, 0.985, veta(2.0, vec2(s, lat) * vec2(1.5, 2.4)).z), 0.8 * smoothstep(0.972, 0.99, veta(2.0, vec2(s, lat) * 3.7 + 0.4).z)) * smoothstep(0.36, 0.66, n2.g + 0.25 * (vetas - 0.5)); c *= 1.0 - lado * (0.62 * bola * ce + 0.10 * (1.0 - ce)); }
    // Unas piedras son claras y otras pardas; la goma las tapa y las alisa.
    c *= 1.0 + 0.34 * (piedra - 0.17) * ce * (1.0 - 0.75 * goma); c = mix(c, c * vec3(1.10, 1.0, 0.88), 0.5 * smoothstep(0.55, 0.95, fract(aspRel.z * 61.0)) * muy * (1.0 - goma));
    aspN.xz *= 1.0 - 0.72 * goma; aspRel.w = mix(aspRel.w, 0.5, 0.75 * goma); aspRel.z = mix(aspRel.z, 0.80 * gv.z, goma); }`;
/** Hierba por matas y briznas, con alguna calva de tierra; el borde de la pista, pelado y con polvo. */
export const GRASS = /* glsl */`
   { float ce = smoothstep(60.0, 12.0, lejos), medio = smoothstep(220.0, 40.0, lejos), alto = aspRel.w; vec4 ti = relieve(7.0, P);
   c *= mix(0.80 + 0.42 * mix(0.5, n1.r, smoothstep(160.0, 20.0, lejos)), 0.90, medio);
   c *= mix(1.0, 0.74 + 0.52 * (0.5 * n1.r + 0.5 * n5.b), medio * 0.8); c *= mix(1.0, 0.50 + 1.80 * alto, ce); c = mix(c, c * mix(vec3(0.86, 0.98, 0.80), vec3(1.34, 1.16, 0.84), smoothstep(0.74, 0.96, aspRel.z)), ce);
   float calva = smoothstep(0.66, 0.80, 0.55 * n2.g + 0.45 * n2.a + 0.08 * uSeco) * 0.60, pelado = 0.85 * smoothstep(1.15, 0.0, borde + 1.6 * (n2.g - 0.5) + 0.7 * (alto - 0.3)) * step(-0.5, borde), t = clamp(max(calva, pelado) * 1.25 - 0.55 * alto * ce, 0.0, 1.0);
   c = mix(c, mix(vec3(0.150, 0.116, 0.074), vec3(0.262, 0.212, 0.146), ti.w) * (0.82 + 0.40 * n1.r), t); aspN = mix(aspN, normalize(vec3(ti.x, 1.0, ti.y)), t); aspRel.w = 0.5; aspRel.z = mix(aspRel.z, ti.z, t); }`;
/** Grava: cada piedra con su tono, del gris al pardo. */
export const GRAVEL = /* glsl */`
   { float ce = smoothstep(70.0, 10.0, lejos), t = clamp((aspRel.z - 0.74) / 0.26, 0.0, 1.0); c *= mix(1.0, 0.72 + 0.62 * t, ce); c = mix(c, c * mix(vec3(0.90, 0.97, 1.10), vec3(1.14, 1.0, 0.82), fract(t * 3.7)), 0.8 * ce); }`;
/** Césped artificial en rollos (Lusail): briznas cortas e iguales, sin las ondas de la arena que tiene debajo. */
export const TURF = /* glsl */`
    vec4 fi = relieve(1.0, P * 1.6); v *= mix(1.0, 0.72 + 1.04 * fi.w, smoothstep(40.0, 8.0, lejos)); aspN = normalize(mix(aspN, vec3(fi.x * 0.4, 1.0, fi.y * 0.4), rollo)); aspRel.w = mix(aspRel.w, 0.5, rollo); aspRel.z = mix(aspRel.z, fi.z, rollo);`;
/** Hormigón: losa barrida, con juntas selladas, cantos comidos y manchas de humedad. */
export const SLAB = /* glsl */`
   { float ce = smoothstep(80.0, 14.0, lejos), j = max(q.x, q.y), sella = smoothstep(2.945, 2.965, j), canto = smoothstep(2.86, 2.95, j) * (1.0 - sella);
   c *= mix(1.0, 0.62 + 0.80 * aspRel.w, ce) * (1.0 - 0.42 * sella * ce) * (1.0 + 0.12 * canto * ce) * (1.0 - 0.26 * smoothstep(0.55, 0.80, n2.a * 0.6 + n3.a * 0.4)); c = mix(c, c * vec3(1.05, 1.0, 0.92), smoothstep(0.5, 0.75, n2.g)); }`;
