// [Sprint 19, maquetas, 10/12/2026] El coche de perfil es la captura del coche del juego en Blender, el de fibra de carbono
// (scripts/blender/pw-lateral.py). El usuario: «Las siluetas de los coches no es correcta pon el coche en 3D de blender
// ponlo en lateral y hazle una captura para usarlo de base, puedes usar el que es de carbono».
// Capas, en coche/ (2400 × 540, el coche siempre en el mismo sitio):
//   carbono.webp  la base: el coche de carbono con luces de estudio;
//   luz.webp      el mismo coche en blanco: su luz y sus sombras tiñen la pintura (multiplicar) y le dan brillo (trama);
//   mascara-*.png dónde pinta el juego, sacado con su propio código (paintZones de renderer/modelScene.ts) y la misma
//                 cámara: cuerpo (el dibujo proyectado), alerones y placas; blanco sobre transparente, se suman;
//   lineas.png    los contornos del coche (Freestyle), para la pantalla de carga.
// Encima van las plantillas del juego (copia de LIVERY_TEMPLATES, src/data/playerLivery.ts) y sus zonas (ZONE_REGIONS,
// src/data/liveryZones.ts) con las medidas del juego: u a lo largo (0 = eje trasero, 1 = eje delantero) e y en metros.
(function () {
  const DIR = 'coche/';
  // medidas.json de la captura: píxeles por metro, los dos ejes y el suelo.
  const M = { w: 2400, h: 540, ppm: 406.78, xr: 372.1, xf: 1763.9, suelo: 471.2 };
  const VB = [35, 24, 2330, 462];          // el coche (x 45-2354, y 34-475) con un margen pequeño
  const X = u => M.xr + u * (M.xf - M.xr);
  const Y = y => M.suelo - y * M.ppm;
  const pt = ([u, y]) => X(u).toFixed(1) + ',' + Y(y).toFixed(1);
  const pts = list => list.map(pt).join(' ');

  const P = (color, ...poly) => ({ poly, color });
  const L = (color, width, ...line) => ({ line, width, color });
  const BELOW = (c, front = 0.24, rear = 0.34) => P(c, [-0.3, 0], [1.5, 0], [1.5, front * 0.7], [0.75, front], [0.3, (front + rear) / 2], [-0.3, rear]);
  // Copia de las plantillas del juego: el dibujo de lado y los colores de [alerones, placas].
  const PLANTILLAS = {
    flecha: { side: (p, s, a) => [BELOW(s), P(s, [0.62, 0.48], [1.5, 0.34], [1.5, 0.6], [0.62, 0.86]), L(a, 0.015, [1.32, 0.42], [0.75, 0.5], [0.25, 0.52])], wings: (p, s) => [s, s] },
    ola: { side: (p, s, a) => [P(p, [0.72, 0.5], [1.5, 0.33], [1.5, 0.62], [0.72, 0.82]), P(p, [0.44, 0.3], [0.34, 0.3], [0.17, 0.56], [-0.3, 0.56], [-0.3, 1.1], [0.08, 1.1], [0.27, 0.66]), L(a, 0.012, [0.44, 0.3], [0.75, 0.5])], wings: (p, s) => [s, p] },
    toma: { side: (p, s, a) => [P(a, [0.36, 0.74], [0.5, 0.74], [0.5, 1.1], [0.36, 1.1]), P(a, [1.3, 0], [1.5, 0], [1.5, 0.7], [1.3, 0.7]), L(s, 0.012, [0.28, 0.55], [0.75, 0.55]), L(s, 0.012, [0.75, 0.5], [1.3, 0.38])], wings: p => [p, p] },
    clasica: { side: (p, s, a) => [BELOW(s, 0.26, 0.4), P(a, [0.52, 1.05], [0.36, 1.05], [0.26, 0.62], [0.43, 0.62])], wings: (p, s) => [s, p] },
    mitades: { side: (p, s) => [P(p, [0.66, 0], [1.5, 0], [1.5, 1.1], [0.42, 1.1], [0.58, 0.5]), BELOW(s, 0.2, 0.3)], wings: (p, s) => [s, s] },
    panel: { side: (p, s, a) => [BELOW(s), P(a, [0.2, 0.26], [0.64, 0.26], [0.64, 0.54], [0.2, 0.54]), P(a, [0.75, 0.32], [1.5, 0.28], [1.5, 0.62], [0.75, 0.7])], wings: (p, s, a) => [s, a] },
    bloques: { side: (p, s, a) => [P(s, [-0.3, 0.25], [0.68, 0.25], [0.68, 1.1], [-0.3, 1.1]), BELOW(s, 0.2, 0.3), L(a, 0.012, [1.42, 0.38], [0.68, 0.5])], wings: (p, s, a) => [s, a] },
    // Solo de maqueta: el coche de un color, para enseñar una zona.
    liso: { side: () => [], wings: p => [p, p] },
  };
  // Zonas del editor (ZONE_REGIONS, de lado). Los alerones son piezas aparte: sus máscaras.
  const ZONAS = {
    morro: [[0.8, 0], [1.6, 0], [1.6, 1.3], [0.8, 1.3]],
    pontones: [[0.2, 0], [0.8, 0], [0.8, 0.56], [0.2, 0.56]],
    tapa: [[-0.4, 0], [0.2, 0], [0.2, 0.56], [0.62, 0.56], [0.62, 1.3], [-0.4, 1.3]],
  };
  // Huecos de los patrocinadores como en el juego: (u, y, ancho, alto en metros); las placas van en su pegatina (px).
  const HUECOS = { ponton: [0.4, 0.4, 1.0, 0.2], tapa: [0.33, 0.76, 0.85, 0.16], morro: [1.0, 0.42, 0.42, 0.09] };
  const PLACAS = [108.9, 159.8, 212.8, 210.7];
  // La punta del morro que se ve de lado (pegatina decal_nosecone): el hueco del morro del juego (u 1,0) queda detrás de
  // la rueda delantera en esta vista.
  const PUNTA = [1944.7, 331.5, 2071.8, 359.3];

  let n = 0, ready = false;
  function defs() {
    if (ready) return;
    ready = true;
    const holder = document.createElement('div');
    const mask = k => `<mask id="cm-${k}" maskUnits="userSpaceOnUse" x="0" y="0" width="${M.w}" height="${M.h}"><image href="${DIR}mascara-${k}.png" width="${M.w}" height="${M.h}"/></mask>`;
    const curve = (slope, icpt) => ['R', 'G', 'B'].map(c => `<feFunc${c} type="linear" slope="${slope}" intercept="${icpt}"/>`).join('');
    holder.innerHTML = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
      ${mask('cuerpo')}${mask('alerones')}${mask('placas')}
      <filter id="cf-luz" color-interpolation-filters="sRGB"><feComponentTransfer>${curve(1.22, 0)}</feComponentTransfer></filter>
      <filter id="cf-brillo" color-interpolation-filters="sRGB"><feComponentTransfer>${curve(5, -4)}</feComponentTransfer></filter>
      <filter id="cf-oscuro" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0.28 0 0 0 0  0 0.28 0 0 0  0 0 0.3 0 0  0 0 0 1 0"/></filter>
      <filter id="cf-contorno" x="-4%" y="-20%" width="108%" height="140%">
        <feMorphology in="SourceAlpha" operator="dilate" radius="7" result="d"/>
        <feComposite in="d" in2="SourceAlpha" operator="out" result="o"/>
        <feFlood flood-color="#8fd0ff"/><feComposite in2="o" operator="in" result="line"/>
        <feGaussianBlur in="line" stdDeviation="11" result="glow"/>
        <feMerge><feMergeNode in="glow"/><feMergeNode in="glow"/><feMergeNode in="line"/></feMerge>
      </filter>
    </defs></svg>`;
    document.body.prepend(holder.firstChild);
  }

  const img = (file, extra = '') => `<image href="${DIR}${file}" width="${M.w}" height="${M.h}" ${extra}/>`;
  // Luz y brillo de Blender encima del color: dentro de cada grupo con máscara, así solo tiñen lo pintado.
  const luz = () => img('luz.webp', 'filter="url(#cf-luz)" style="mix-blend-mode:multiply"') + img('luz.webp', 'filter="url(#cf-brillo)" style="mix-blend-mode:screen"');

  function dibujo(shapes, minLine) {
    return shapes.map(s => s.poly
      ? `<polygon points="${pts(s.poly)}" fill="${s.color}"/>`
      : `<polyline points="${pts(s.line)}" fill="none" stroke="${s.color}" stroke-width="${Math.max(s.width * M.ppm, minLine).toFixed(1)}" stroke-linejoin="round" stroke-linecap="round"/>`).join('');
  }

  // Dibujo de una zona (rayas y degradado como patternShapes del juego; panal, el nuevo de PW3).
  function patron(tipo, region, color, id) {
    const us = region.map(p => p[0]), ys = region.map(p => p[1]);
    const u0 = Math.min(...us), u1 = Math.max(...us), y0 = Math.min(...ys), y1 = Math.max(...ys);
    if (tipo === 'rayas') {
      const w = 0.045, gap = 0.12, slope = 0.25, h = y1 - y0, out = [];
      for (let u = u0 - h * slope; u < u1; u += gap) out.push(P(color, [u, y0], [u + w, y0], [u + w + h * slope, y1], [u + h * slope, y1]));
      return dibujo(out, 0);
    }
    if (tipo === 'degradado') {
      return `<linearGradient id="${id}g" gradientUnits="userSpaceOnUse" x1="${X(u1)}" x2="${X(u0 + (u1 - u0) * 0.15)}" y1="0" y2="0"><stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient>
        <rect x="${X(u0)}" y="${Y(y1)}" width="${X(u1) - X(u0)}" height="${(y1 - y0) * M.ppm}" fill="url(#${id}g)"/>`;
    }
    if (tipo === 'panal') {
      return `<pattern id="${id}h" patternUnits="userSpaceOnUse" width="104" height="180"><path d="M52 0 L104 30 L104 90 L52 120 L0 90 L0 30 Z M52 120 V180" fill="none" stroke="${color}" stroke-width="13"/></pattern>
        <rect x="${X(u0)}" y="${Y(y1)}" width="${X(u1) - X(u0)}" height="${(y1 - y0) * M.ppm}" fill="url(#${id}h)"/>`;
    }
    return '';
  }

  function zonaSVG(z) {
    const region = ZONAS[z.id], id = 'cz' + (++n);
    return `<clipPath id="${id}"><polygon points="${pts(region)}"/></clipPath>
      <g clip-path="url(#${id})"><polygon points="${pts(region)}" fill="${z.base}"/>${patron(z.patron || 'liso', region, z.marca || '#ffffff', id)}</g>`;
  }

  function cajaHueco(slot) {
    if (slot === 'placas') return [(PLACAS[0] + PLACAS[2]) / 2, (PLACAS[1] + PLACAS[3]) / 2, PLACAS[2] - PLACAS[0], PLACAS[3] - PLACAS[1]];
    const [u, y, w, h] = HUECOS[slot];
    return [X(u), Y(y), w * M.ppm, h * M.ppm];
  }
  function logosSVG(logos, capa) {
    return Object.entries(logos).filter(([slot, l]) => l && (slot === 'placas') === (capa === 'placas')).map(([slot, l]) => {
      const [cx, cy, w, h] = cajaHueco(slot);
      return `<text x="${cx.toFixed(1)}" y="${(cy + h * 0.36).toFixed(1)}" text-anchor="middle" font-family="F-Uno Titular, Barlow Condensed" font-weight="800" font-size="${(h * 0.98).toFixed(1)}" textLength="${(w * 0.92).toFixed(1)}" lengthAdjust="spacingAndGlyphs" fill="${l.color || '#ffffff'}">${l.texto}</text>`;
    }).join('');
  }

  /** Lo de dentro del coche (sin la etiqueta svg). opts: { p, s, a, plantilla, alas: [alerones, placas], zona, logos, sinPintura, ancho } */
  function capas(o) {
    defs();
    const { p = '#d7263d', s = '#f4f4f4', a = '#111111', plantilla = 'flecha', ancho = 220 } = o;
    const t = PLANTILLAS[plantilla] || PLANTILLAS.flecha;
    const [aler, placas] = o.alas || t.wings(p, s, a);
    const minLine = 1.4 * VB[2] / ancho;   // los filetes finos, como poco 1,4 px en pantalla
    const base = img('carbono.webp');
    if (o.sinPintura) return base;
    return base
      + `<g mask="url(#cm-cuerpo)"><rect width="${M.w}" height="${M.h}" fill="${p}"/>${dibujo(t.side(p, s, a), minLine)}${o.zona ? zonaSVG(o.zona) : ''}${o.logos ? logosSVG(o.logos, 'cuerpo') : ''}${luz()}</g>`
      + `<g mask="url(#cm-alerones)"><rect width="${M.w}" height="${M.h}" fill="${aler}"/>${luz()}</g>`
      + `<g mask="url(#cm-placas)"><rect width="${M.w}" height="${M.h}" fill="${placas}"/>${o.logos ? logosSVG(o.logos, 'placas') : ''}${luz()}</g>`;
  }
  const etiqueta = (ancho, extra = '') => `<svg viewBox="${VB.join(' ')}" width="${ancho}" height="${Math.round(ancho * VB[3] / VB[2])}" role="img" aria-label="Coche de perfil" ${extra}>`;

  /** Coche de perfil con su livery. */
  window.cocheSVG = function (opts) {
    const o = opts || {};
    const ancho = o.ancho || 220;
    return etiqueta(ancho) + capas(o) + '</svg>';
  };

  /**
   * El coche oscurecido con una parte a plena luz y su contorno brillante (PW4). region: { zona: 'morro' | 'pontones' |
   * 'tapa' } o { color: '<uno de p, s, a>' } (lo que la plantilla pinta de ese color, alerones y placas incluidos).
   */
  window.cocheResaltado = function (opts, region) {
    const o = opts || {}, id = 'cr' + (++n), ancho = o.ancho || 1000;
    let clip = '', zonas = '';
    if (region.zona) {
      clip = `<polygon points="${pts(ZONAS[region.zona])}"/>`;
      zonas = `<g clip-path="url(#${id}c)">${img('mascara-cuerpo.png')}</g>`;
    } else {
      const { p = '#d7263d', s = '#f4f4f4', a = '#111111', plantilla = 'flecha' } = o;
      const t = PLANTILLAS[plantilla] || PLANTILLAS.flecha;
      const formas = t.side(p, s, a).filter(f => f.poly && f.color === region.color);
      clip = formas.map(f => `<polygon points="${pts(f.poly)}"/>`).join('');
      const [aler, placas] = o.alas || t.wings(p, s, a);
      zonas = (clip ? `<g clip-path="url(#${id}c)">${img('mascara-cuerpo.png')}</g>` : '')
        + (aler === region.color ? img('mascara-alerones.png') : '') + (placas === region.color ? img('mascara-placas.png') : '');
    }
    const coche = capas(o);
    return etiqueta(ancho, 'class="resaltado"') + `<defs><clipPath id="${id}c">${clip}</clipPath>
        <mask id="${id}m" maskUnits="userSpaceOnUse" x="0" y="0" width="${M.w}" height="${M.h}">${zonas}</mask></defs>
      <g filter="url(#cf-oscuro)">${coche}</g><g mask="url(#${id}m)">${coche}</g><g filter="url(#cf-contorno)">${zonas}</g></svg>`;
  };

  /** Medidas para dibujar encima (insignias, recuadros): todo en el espacio de la captura. */
  window.cocheMedidas = { X, Y, M, VB, HUECOS, PLACAS, PUNTA, caja: cajaHueco, dir: DIR };
})();
