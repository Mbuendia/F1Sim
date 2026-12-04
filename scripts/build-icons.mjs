// MD28 — Genera src/icons a partir de los SVG exportados de VectorCraft (design/icons/svg/icon-<Nombre>.svg, un artboard de
// 24×24 por icono; fuente: design/icons/iconos.vectorcraft).
// Uso: node scripts/build-icons.mjs  (con --check solo comprueba que src/icons está al día, sin escribir)
// Cada icono es un componente React con las props de siempre (size, color, strokeWidth, className, fill, aria-*...): el
// trazo y el relleno van en el <svg> raíz, así que se quitan de cada forma. Un archivo por icono y un índice que los
// reexporta, para que cada pantalla lleve en su trozo del paquete solo los iconos que usa.
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync, rmSync } from 'node:fs';

const SRC = 'design/icons/svg', OUT = 'src/icons';
const PAINT = /\s(fill|stroke|stroke-width|stroke-linecap|stroke-linejoin|stroke-miterlimit)="[^"]*"/g;
const HEAD = '// Generado por scripts/build-icons.mjs a partir de design/icons (VectorCraft). No editar a mano.\n';

const icons = readdirSync(SRC).filter(f => /^icon-[A-Za-z0-9]+\.svg$/.test(f)).sort().map(f => {
  const name = f.slice(5, -4);
  const svg = readFileSync(`${SRC}/${f}`, 'utf8');
  if (!/viewBox="0 0 24 24"/.test(svg)) throw new Error(`${f}: el artboard debe ser de 24×24`);
  if (/<(text|image|use|g\b[^>]*transform)/.test(svg)) throw new Error(`${f}: solo formas simples, sin texto, imágenes ni transformaciones`);
  const shapes = [...svg.matchAll(/<(path|line|polyline|polygon|circle|ellipse|rect)\b([^>]*?)\/>/g)]
    .map(([, tag, attrs]) => `<${tag}${attrs.replace(PAINT, '').replace(/\s+/g, ' ').trimEnd()} />`);
  if (!shapes.length) throw new Error(`${f}: sin formas`);
  return { name, shapes };
});

const out = new Map();
out.set('base.tsx', `${HEAD}import { forwardRef, type ReactNode, type SVGProps } from 'react';

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'ref'> {
  size?: number | string;
  color?: string;
  strokeWidth?: number | string;
}

/** Componente de icono: rejilla de 24, trazo redondeado de 2 en currentColor; sin nombre accesible, oculto a los lectores de pantalla. */
export function makeIcon(name: string, shapes: ReactNode) {
  const C = forwardRef<SVGSVGElement, IconProps>(({ size = 24, color = 'currentColor', strokeWidth = 2, className, ...rest }, ref) => {
    const labelled = rest['aria-label'] != null || rest['aria-labelledby'] != null;
    return (
      <svg
        ref={ref}
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={['f1-icon', \`f1-icon-\${name}\`, className].filter(Boolean).join(' ')}
        aria-hidden={labelled ? undefined : true}
        role={labelled ? 'img' : undefined}
        {...rest}
      >
        {shapes}
      </svg>
    );
  });
  C.displayName = name;
  return C;
}

export type Icon = ReturnType<typeof makeIcon>;
`);
for (const i of icons)
  out.set(`${i.name}.tsx`, `${HEAD}import { makeIcon } from './base';\n\nexport const ${i.name} = /* @__PURE__ */ makeIcon('${i.name}', <>\n  ${i.shapes.join('\n  ')}\n</>);\n`);
out.set('index.ts', `${HEAD}export { makeIcon, type IconProps, type Icon } from './base';\n${icons.map(i => `export { ${i.name} } from './${i.name}';`).join('\n')}\n\nexport const ICON_NAMES = [${icons.map(i => `'${i.name}'`).join(', ')}] as const;\n`);

const crlf = s => s.replace(/\r?\n/g, '\r\n');
const existing = existsSync(OUT) ? readdirSync(OUT).filter(f => /\.tsx?$/.test(f)) : [];
const stale = existing.filter(f => !out.has(f));
if (process.argv.includes('--check')) {
  const differ = [...out].filter(([f, s]) => !existsSync(`${OUT}/${f}`) || readFileSync(`${OUT}/${f}`, 'utf8') !== crlf(s)).map(([f]) => f);
  const ok = differ.length === 0 && stale.length === 0;
  console.log(ok ? `${OUT} al día (${icons.length} iconos)` : `${OUT} no coincide con design/icons (${[...differ, ...stale].slice(0, 5).join(', ')}): ejecuta node scripts/build-icons.mjs`);
  process.exit(ok ? 0 : 1);
}
mkdirSync(OUT, { recursive: true });
for (const f of stale) rmSync(`${OUT}/${f}`);
for (const [f, s] of out) writeFileSync(`${OUT}/${f}`, crlf(s));
console.log(`${icons.length} iconos → ${OUT}`);
