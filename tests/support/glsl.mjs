// Ejecuta en Node el GLSL que el juego manda a la tarjeta gráfica: solo lo que usan los sombreados del suelo (números, vectores, mat2, if, texturas).
// Traduce el texto a JavaScript. `compile(código, entorno)` da una función que se llama con los valores de fuera y devuelve los que quedan al final.
const map1 = f => a => (typeof a === 'number' ? f(a) : a.map(f));
const zip = f => (a, b) => (typeof a === 'number' ? (typeof b === 'number' ? f(a, b) : b.map(y => f(a, y))) : typeof b === 'number' ? a.map(x => f(x, b)) : a.map((x, i) => f(x, b[i])));
const sum = a => a.reduce((s, x) => s + x, 0), flat = l => l.flatMap(x => (typeof x === 'number' ? [x] : x));
const mul0 = zip((a, b) => a * b), clamp1 = (x, a, b) => Math.min(b, Math.max(a, x));
const vec = n => (...l) => { const v = flat(l); return v.length === 1 ? Array(n).fill(v[0]) : v.slice(0, n); };
export const LIB = {
  add: zip((a, b) => a + b), sub: zip((a, b) => a - b), div: zip((a, b) => a / b), neg: map1(x => -x),
  // mat2 va por columnas: { m: [a, b, c, d] }.
  mul: (a, b) => (a?.m ? [a.m[0] * b[0] + a.m[2] * b[1], a.m[1] * b[0] + a.m[3] * b[1]] : mul0(a, b)),
  mat2: (...l) => ({ m: flat(l) }), vec2: vec(2), vec3: vec(3), vec4: vec(4), float: x => (typeof x === 'number' ? x : Number(x)), int: x => Math.trunc(x), ivec2: (...l) => vec(2)(...l).map(Math.trunc),
  abs: map1(Math.abs), floor: map1(Math.floor), sin: map1(Math.sin), cos: map1(Math.cos), sqrt: map1(Math.sqrt), exp: map1(Math.exp), fract: map1(x => x - Math.floor(x)),
  min: zip(Math.min), max: zip(Math.max), pow: zip((a, b) => a ** b), mod: zip((a, b) => a - b * Math.floor(a / b)), step: zip((e, x) => (x < e ? 0 : 1)),
  mix: (a, b, t) => LIB.add(mul0(a, LIB.sub(1, t)), mul0(b, t)), clamp: (x, a, b) => map1(v => clamp1(v, a, b))(x),
  smoothstep: (a, b, x) => { const f = (p, q, v) => { const t = clamp1((v - p) / (q - p), 0, 1); return t * t * (3 - 2 * t); }; return typeof x === 'number' ? f(a, b, x) : x.map(v => f(a, b, v)); },
  dot: (a, b) => sum(mul0(a, b)), length: a => Math.sqrt(sum(a.map(x => x * x))), normalize: a => { const l = LIB.length(a); return a.map(x => x / l); }, cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
};
const AXES = { x: 0, y: 1, z: 2, w: 3, r: 0, g: 1, b: 2, a: 3 }, TYPES = /^(float|int|bool|vec2|vec3|vec4|ivec2|mat2)$/, LEVEL = { '||': 1, '&&': 2, '==': 3, '!=': 3, '<': 4, '>': 4, '<=': 4, '>=': 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6 };

/** Quita comentarios y resuelve #define, #ifdef, #ifndef, #if N, #else y #endif. */
export function preprocess(text, defined = {}) {
  const names = { ...defined }, open = [], out = [], on = () => open.every(Boolean);
  for (const line of text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').split('\n')) {
    const [, word, rest = ''] = /^\s*#(\w+)\s*(.*)$/.exec(line) ?? [];
    if (word === 'ifdef') open.push(rest.trim() in names); else if (word === 'ifndef') open.push(!(rest.trim() in names)); else if (word === 'else') open.push(!open.pop()); else if (word === 'endif') open.pop();
    else if (word === 'define') { if (on()) { const [k, ...v] = rest.trim().split(/\s+/); names[k] = v.join(' ') || '1'; } }
    else if (!word && on()) out.push(line);
  }
  return out.join('\n').replace(/\b[A-Za-z_]\w*\b/g, w => (w in names && names[w] !== '1' ? names[w] : w));
}
/** JavaScript equivalente a un trozo de GLSL ya preprocesado. */
export function translate(text) {
  const T = text.match(/\d+\.\d*(?:[eE][-+]?\d+)?|\.\d+(?:[eE][-+]?\d+)?|\d+(?:[eE][-+]?\d+)?|[A-Za-z_]\w*|[-+*/]=|\+\+|--|[<>=!]=|&&|\|\||[-+*/%<>=!?:;,.(){}[\]]/g) ?? []; let i = 0;
  const eat = x => { if (T[i] !== x) throw new Error(`GLSL: esperaba ${x} y hay ${T.slice(Math.max(0, i - 6), i + 4).join(' ')}`); i++; }, OPS = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div' };
  const args = end => { const l = []; while (T[i] !== end) { l.push(expr()); if (T[i] === ',') i++; } eat(end); return l; };
  const unary = () => {
    if (T[i] === '-') { i++; return `neg(${unary()})`; } if (T[i] === '+') { i++; return unary(); } if (T[i] === '!') { i++; return `!${unary()}`; }
    let e; if (T[i] === '(') { i++; e = `(${expr()})`; eat(')'); } else { const t = T[i++]; if (/^[\d.]/.test(t)) e = String(Number(t)); else if (T[i] === '(') { i++; e = `${t}(${args(')').join(', ')})`; } else if (T[i] === '[' && T[i + 1] === ']') { i += 3; e = `[${args(')').join(', ')}]`; } else if (TYPES.test(t) && T[i] === '[') { while (T[i] !== '(') i++; i++; e = `[${args(')').join(', ')}]`; } else e = t; }
    for (;;) { if (T[i] === '.') { i++; const s = [...T[i++]].map(c => AXES[c]); e = s.length === 1 ? `${e}[${s[0]}]` : `[${s.map(k => `${e}[${k}]`).join(', ')}]`; } else if (T[i] === '[') { i++; e = `${e}[${expr()}]`; eat(']'); } else return e; }
  };
  const binary = min => { let a = unary(); while (LEVEL[T[i]] >= min) { const op = T[i++], b = binary(LEVEL[op] + 1); a = OPS[op] ? `${OPS[op]}(${a}, ${b})` : `(${a} ${op === '==' ? '===' : op === '!=' ? '!==' : op} ${b})`; } return a; };
  const expr = () => { const c = binary(1); if (T[i] !== '?') return c; i++; const a = expr(); eat(':'); return `(${c} ? ${a} : ${expr()})`; };
  const assign = () => {
    const name = T[i++], at = []; while (T[i] === '.' || T[i] === '[') { if (T[i++] === '.') at.push([...T[i++]].map(c => AXES[c])); else { at.push(expr()); eat(']'); } }
    if (T[i] === '++' || T[i] === '--') return `${name}${T[i++]}`;
    const op = T[i++], s = at[0], read = !s ? name : s.length === 1 ? `${name}[${s[0]}]` : `[${s.map(k => `${name}[${k}]`).join(', ')}]`; let v = expr(); if (op !== '=') v = `${OPS[op[0]]}(${read}, ${v})`;
    // Un vector se copia al asignarlo entero: `aspRel.w = …` no puede cambiar otra variable.
    return !s ? `${name} = copy(${v})` : s.length === 1 ? `${name}[${s[0]}] = ${v}` : `put(${name}, [${s}], ${v})`;
  };
  const list = () => { const l = []; do { if (T[i] === ',') i++; const n = T[i++]; if (T[i] === '[') { while (T[i] !== ']') i++; i++; } let v = '0'; if (T[i] === '=') { i++; v = expr(); } l.push(`${n} = copy(${v})`); } while (T[i] === ','); return `let ${l.join(', ')}`; };
  const block = () => { eat('{'); let s = '{'; while (T[i] !== '}') s += statement(); eat('}'); return `${s}}`; };
  const simple = () => { if (T[i] === 'const') i++; if (TYPES.test(T[i]) && /^[A-Za-z_]/.test(T[i + 1])) { i++; return list(); } return assign(); };
  const statement = () => {
    const t = T[i];
    if (t === '{') return block(); if (t === ';') { i++; return ';'; }
    if (t === 'if') { i++; eat('('); const c = expr(); eat(')'); let s = `if (${c}) ${statement()}`; if (T[i] === 'else') { i++; s += ` else ${statement()}`; } return s; }
    if (t === 'for') { i++; eat('('); const a = simple(); eat(';'); const c = expr(); eat(';'); const n = simple(); eat(')'); return `for (${a}; ${c}; ${n}) ${statement()}`; }
    if (t === 'return') { i++; const e = expr(); eat(';'); return `return ${e};`; } if (t === 'continue' || t === 'break') { i += 2; return `${t};`; }
    if (TYPES.test(t) && T[i + 2] === '(') { i++; const n = T[i++]; eat('('); const p = []; while (T[i] !== ')') { if (T[i] === ',') i++; i++; p.push(T[i++]); } eat(')'); return `function ${n}(${p.join(', ')}) ${block()}`; }
    const s = simple(); eat(';'); return `${s};`;
  };
  let js = ''; while (i < T.length) js += statement(); return js;
}
/** `heads`: funciones y constantes que van antes. `env`: lo de fuera que no cambia (texturas, fwidth…). `inputs` y `outputs`: nombres de lo que entra y lo que se devuelve. */
export function compile(heads, body, env, inputs, outputs) {
  const all = { ...LIB, copy: v => (Array.isArray(v) ? v.slice() : v), put: (o, at, v) => at.forEach((k, i) => { o[k] = typeof v === 'number' ? v : v[i]; }), ...env };
  return new Function(...Object.keys(all), `${translate(heads)}\nreturn ({ ${inputs.join(', ')} }) => { ${translate(body)}\n return { ${outputs.join(', ')} }; };`)(...Object.values(all));
}
