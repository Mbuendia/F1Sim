// MD28 — Hoja de muestra de los iconos (docs/md28-hoja.png): cada icono a 14, 16, 18 y 20 px, en claro y en oscuro.
// Uso: node scripts/icon-sheet.mjs  (necesita Chrome; ruta en CHROME si no es la de siempre)
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

const dir = 'design/icons/svg';
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const names = fs.readdirSync(dir).filter(f => /^icon-\w+\.svg$/.test(f)).map(f => f.slice(5, -4)).sort();
const inner = n => fs.readFileSync(`${dir}/icon-${n}.svg`, 'utf8').match(/<g[^>]*>([\s\S]*)<\/g>/)[1]
  .replace(/\s(fill|stroke|stroke-width|stroke-linecap|stroke-linejoin|stroke-miterlimit)="[^"]*"/g, '');
const icon = (body, s) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const cell = n => `<div class="c"><div class="i">${[14, 16, 18, 20].map(s => icon(inner(n), s)).join('')}</div><div class="n">${n}</div></div>`;
const panel = (cls, label) => `<section class="${cls}"><h2>${label} · 14, 16, 18 y 20 px</h2><div class="g">${names.map(cell).join('')}</div></section>`;
const html = `<!doctype html><meta charset="utf-8"><style>
body{margin:0;padding:16px;background:#777;font:11px system-ui;display:flex;flex-direction:column;gap:16px}
section{padding:14px 16px;border-radius:10px}.claro{background:#f4f4f6;color:#15151a}.oscuro{background:#101016;color:#e8e8ee}
h2{font:600 13px system-ui;margin:0 0 10px;opacity:.7}.g{display:grid;grid-template-columns:repeat(9,1fr);gap:6px 10px}
.c{display:flex;flex-direction:column;gap:3px}.i{display:flex;align-items:flex-end;gap:6px}.n{opacity:.6;font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
</style><body>${panel('claro', 'Claro')}${panel('oscuro', 'Oscuro')}</body>`;
const page = resolve('scratch/md28-hoja.html');
fs.mkdirSync('scratch', { recursive: true });
fs.writeFileSync(page, html);
const rows = Math.ceil(names.length / 9);
execFileSync(CHROME, ['--headless=new', '--hide-scrollbars', '--force-device-scale-factor=2', `--window-size=1100,${60 + rows * 2 * 37}`,
  `--screenshot=${resolve('docs/md28-hoja.png')}`, `file:///${page.replace(/\\/g, '/')}`], { stdio: 'ignore' });
console.log(`${names.length} iconos → docs/md28-hoja.png`);
