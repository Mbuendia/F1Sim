// Tarjeta gráfica simulada: la escena 3D de verdad (RaceScene3D, con su three.js) pinta en Node, sin navegador.
// Imita lo que provoca los tirones. Cada programa tarda `compileFrames` fotogramas en compilarse en segundo plano, y quien
// le pregunta algo o dibuja con él antes de tiempo se queda esperando: la espera se apunta en el fotograma (`waits`).
// Solo hay lienzos y WebGL 2: no carga imágenes ni modelos.

const FIXED = { COLOR_BUFFER_BIT: 0x4000, DEPTH_BUFFER_BIT: 0x100, STENCIL_BUFFER_BIT: 0x400, TEXTURE0: 0x84c0, COLOR_ATTACHMENT0: 0x8ce0, TEXTURE_CUBE_MAP_POSITIVE_X: 0x8515 };
/** KHR_parallel_shader_compile: la única pregunta sobre un programa que no espera. */
const COMPLETION_STATUS = 0x91b1;
const LIMITS = {
  VERSION: 'WebGL 2.0 (simulada)', SCISSOR_BOX: [0, 0, 300, 150], VIEWPORT: [0, 0, 300, 150], MAX_VERTEX_ATTRIBS: 16, MAX_TEXTURE_IMAGE_UNITS: 16, MAX_VERTEX_TEXTURE_IMAGE_UNITS: 16,
  MAX_COMBINED_TEXTURE_IMAGE_UNITS: 32, MAX_TEXTURE_SIZE: 8192, MAX_CUBE_MAP_TEXTURE_SIZE: 8192, MAX_VERTEX_UNIFORM_VECTORS: 4096, MAX_FRAGMENT_UNIFORM_VECTORS: 1024, MAX_VARYING_VECTORS: 30,
  MAX_SAMPLES: 4, MAX_UNIFORM_BUFFER_BINDINGS: 24,
};
const codes = new Map();
const constant = name => FIXED[name] ?? codes.get(name) ?? codes.set(name, 0x10000 + codes.size).get(name);
const limits = new Map(Object.entries(LIMITS).map(([name, value]) => [constant(name), value]));
/** El mismo texto, el mismo número: así se comparan los programas de dos escenas distintas. */
const sources = new Map();
const sourceId = text => sources.get(text) ?? sources.set(text, sources.size + 1).get(text);

/** Contexto 2D que acepta cualquier dibujo (las texturas pintadas de la escena). */
function context2d(canvas) {
  const gradient = () => ({ addColorStop() {} }), image = (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) });
  const own = { canvas, measureText: text => ({ width: String(text).length * 6 }), createLinearGradient: gradient, createRadialGradient: gradient, createPattern: () => ({}), createImageData: image, getImageData: (x, y, w, h) => image(w, h) };
  return new Proxy(own, { get: (target, key) => (key in target ? target[key] : () => undefined) });
}

/**
 * Una tarjeta. `install()` pone el `document` de mentira: las escenas que se creen después pintan en ella. Antes de cada
 * fotograma, `nextFrame()`; lo que ha pasado queda en `frame`: esperas, programas encargados, estrenos y dibujos.
 */
export function graphicsCard({ compileFrames = 5 } = {}) {
  let clock = 0, target = null, scissorOn = false, view = LIMITS.VIEWPORT, box = LIMITS.SCISSOR_BOX, program = null;
  const programs = [], empty = () => ({ waits: [], links: 0, first: [], draws: [] });
  const ready = p => p.done || clock >= p.readyAt;
  const wait = p => { if (!p || ready(p)) return; card.frame.waits.push(p.name); p.done = true; };
  const draw = (count, instances = 1) => {
    wait(program);
    const corner = scissorOn && box[2] * box[3] <= 1;
    if (!program.drawn) { program.drawn = true; card.frame.first.push(program); }
    card.frame.draws.push({ program, corner, screen: !target, key: `${target ? 'lienzo' : 'pantalla'} ${view[2]}×${view[3]} programa ${sourceId(program.source)} ${count}×${instances}` });
  };
  const gl = new Proxy({
    canvas: null, drawingBufferWidth: 300, drawingBufferHeight: 150,
    getContextAttributes: () => ({ alpha: false, antialias: true }), isContextLost: () => false, getError: () => 0, getSupportedExtensions: () => [],
    getExtension: name => (name === 'KHR_parallel_shader_compile' ? { COMPLETION_STATUS_KHR: COMPLETION_STATUS } : /color_buffer|float_linear|anisotropic/.test(name) ? {} : null),
    getParameter: name => limits.get(name) ?? 0, getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }), checkFramebufferStatus: () => constant('FRAMEBUFFER_COMPLETE'),
    createShader: () => ({ source: '', program: null }), shaderSource: (shader, text) => { shader.source = text; },
    getShaderInfoLog: shader => { wait(shader.program); return ''; }, getShaderParameter: shader => { wait(shader.program); return true; },
    createProgram: () => ({ shaders: [], name: '', source: '', readyAt: Infinity, done: false, drawn: false }),
    attachShader: (p, shader) => { p.shaders.push(shader); shader.program = p; },
    linkProgram: p => {
      p.source = p.shaders.map(s => s.source).join('\n');
      p.name = /#define SHADER_NAME (\S+)/.exec(p.source)?.[1] ?? /#define SHADER_TYPE (\S+)/.exec(p.source)?.[1] ?? 'sin nombre';
      p.readyAt = clock + compileFrames; programs.push(p); card.frame.links++;
      card.mostAtOnce = Math.max(card.mostAtOnce, programs.filter(x => !ready(x)).length);
    },
    deleteProgram: p => { if (p) p.deleted = true; },
    getProgramParameter: (p, what) => (p.deleted ? null : what === COMPLETION_STATUS ? ready(p) : (wait(p), what === constant('LINK_STATUS') ? true : 0)),
    getProgramInfoLog: p => { wait(p); return ''; }, getUniformLocation: p => { wait(p); return {}; }, getAttribLocation: p => { wait(p); return 0; },
    useProgram: p => { program = p; },
    bindFramebuffer: (where, buffer) => { if (where !== constant('READ_FRAMEBUFFER')) target = buffer; },
    viewport: (...v) => { view = v; }, scissor: (...v) => { box = v; },
    enable: what => { if (what === constant('SCISSOR_TEST')) scissorOn = true; }, disable: what => { if (what === constant('SCISSOR_TEST')) scissorOn = false; },
    drawElements: (mode, count) => draw(count), drawArrays: (mode, first, count) => draw(count),
    drawElementsInstanced: (mode, count, type, offset, instances) => draw(count, instances), drawArraysInstanced: (mode, first, count, instances) => draw(count, instances),
  }, {
    get: (own, key) => {
      if (key in own || typeof key !== 'string') return own[key];
      if (/^[A-Z][A-Z0-9_]*$/.test(key)) return constant(key);
      return (own[key] = key.startsWith('create') ? () => ({}) : () => null);
    },
  });
  const canvas = () => {
    const heard = new Map(), self = {
      width: 300, height: 150, style: {}, setAttribute() {},
      getContext: kind => { if (kind === '2d') return (self.flat ??= context2d(self)); if (kind !== 'webgl2') return null; gl.canvas = card.screen = self; return gl; },
      addEventListener: (type, listener) => heard.set(type, [...(heard.get(type) ?? []), listener]), removeEventListener: (type, listener) => heard.set(type, (heard.get(type) ?? []).filter(l => l !== listener)),
      dispatch: type => { for (const listener of heard.get(type) ?? []) listener({ type, preventDefault() {} }); },
    };
    return self;
  };
  const element = tag => (tag === 'canvas' ? canvas() : { style: {}, setAttribute() {}, addEventListener() {}, removeEventListener() {}, appendChild() {}, remove() {} });
  const card = {
    frame: empty(),
    /** Los programas que han llegado a compilarse a la vez, como mucho. */
    mostAtOnce: 0,
    /** El lienzo de la escena (para quitarle y devolverle el contexto). */
    screen: null,
    install() { globalThis.document = { createElement: element, createElementNS: (space, tag) => element(tag), body: element('body'), documentElement: element('html') }; return card; },
    nextFrame() { clock++; card.frame = empty(); },
    /** Lo que se ve en el fotograma, sin los dibujos de prueba en un punto de la esquina. En orden fijo, para comparar dos escenas. */
    picture: () => card.frame.draws.filter(d => !d.corner).map(d => d.key).sort().join('\n'),
  };
  return card;
}
