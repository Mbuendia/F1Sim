/**
 * [MD21, 30/11/2026] El periódico que entra girando, como en las películas: una hoja con la portada dibujada (cabecera,
 * etiqueta, titular, entradilla, foto y columnas) y tres hojas detrás, que llegan desde el fondo dando vueltas y se
 * quedan de frente. Dura NEWS_SPIN_SECONDS; luego la pantalla pasa a la portada en texto (legible y accesible). Al
 * acabar se libera todo, también el contexto WebGL.
 */
import * as THREE from 'three';
import type { NewsIssue } from '../simulation/Newspaper';

export const NEWS_SPIN_SECONDS = 1.9;
const PAGE_W = 1024, PAGE_H = 1448;

/** Lee los colores y las letras del sistema visual (src/index.css) para que la hoja sea igual que la portada en texto. */
function systemStyle() {
  const css = typeof getComputedStyle !== 'undefined' ? getComputedStyle(document.documentElement) : null;
  const v = (name: string, fallback: string) => css?.getPropertyValue(name).trim() || fallback;
  return { papel: v('--papel', '#efe9dc'), tinta: v('--tinta', '#161412'), tinta2: v('--tinta-2', '#4a4540'), accion: v('--accion', '#e10600'), prensa: v('--font-prensa', 'Georgia, serif'), titular: v('--font-titular', 'sans-serif'), datos: v('--font-datos', 'sans-serif') };
}

function wrap(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, width: number, lineHeight: number, maxLines: number): number {
  const words = text.split(/\s+/);
  let line = '', lines = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > width && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      line = word;
      if (++lines >= maxLines) return y + lines * lineHeight;
    } else line = test;
  }
  if (line) { ctx.fillText(line, x, y + lines * lineHeight); lines++; }
  return y + lines * lineHeight;
}

/** La portada dibujada en un lienzo (la textura de la hoja). */
export function drawFrontPage(issue: NewsIssue, photo?: HTMLImageElement): HTMLCanvasElement {
  const st = systemStyle();
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_W; canvas.height = PAGE_H;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = st.papel; ctx.fillRect(0, 0, PAGE_W, PAGE_H);
  const M = 70;
  ctx.fillStyle = st.tinta2; ctx.font = `600 22px ${st.datos}`; ctx.textBaseline = 'top';
  ctx.fillText(`AÑO ${issue.year} · NÚMERO ${issue.number}`, M, 50);
  ctx.textAlign = 'right'; ctx.fillText('1,50 € · CON LA PEGATINA DE REGALO', PAGE_W - M, 50); ctx.textAlign = 'left';
  ctx.fillStyle = st.tinta; ctx.fillRect(M, 88, PAGE_W - 2 * M, 2);
  // Cabecera: EL PIT DIARIO, con PIT en rojo.
  ctx.font = `bold 118px ${st.prensa}`; ctx.textAlign = 'center';
  const parts = [['EL ', st.tinta], ['PIT', st.accion], [' DIARIO', st.tinta]] as const;
  const total = parts.reduce((w, [t]) => w + ctx.measureText(t).width, 0);
  let x = (PAGE_W - total) / 2; ctx.textAlign = 'left';
  for (const [t, c] of parts) { ctx.fillStyle = c; ctx.fillText(t, x, 104); x += ctx.measureText(t).width; }
  ctx.fillStyle = st.tinta2; ctx.font = `italic 26px ${st.prensa}`; ctx.textAlign = 'center';
  ctx.fillText('El periódico que nunca entra en boxes', PAGE_W / 2, 236); ctx.textAlign = 'left';
  ctx.fillStyle = st.tinta; ctx.fillRect(M, 280, PAGE_W - 2 * M, 2);
  // Etiqueta, titular y entradilla.
  ctx.font = `800 28px ${st.datos}`;
  const kicker = issue.kicker.toUpperCase(), kw = ctx.measureText(kicker).width + 28;
  ctx.fillStyle = st.accion; ctx.fillRect(M, 304, kw, 42);
  ctx.fillStyle = st.papel; ctx.fillText(kicker, M + 14, 312);
  ctx.fillStyle = st.tinta; ctx.font = `800 92px ${st.titular}`;
  let y = wrap(ctx, issue.headline.toUpperCase(), M, 362, PAGE_W - 2 * M, 92, 2);
  ctx.fillStyle = st.tinta2; ctx.font = `30px ${st.prensa}`;
  y = wrap(ctx, issue.standfirst, M, y + 14, PAGE_W - 2 * M, 38, 3) + 18;
  // La foto.
  const ph = 380;
  ctx.fillStyle = '#1c1c1f';
  ctx.fillRect(M, y, PAGE_W - 2 * M, ph);
  if (photo) {
    const scale = Math.max((PAGE_W - 2 * M) / photo.width, ph / photo.height);
    const w = photo.width * scale, h = photo.height * scale;
    ctx.save(); ctx.beginPath(); ctx.rect(M, y, PAGE_W - 2 * M, ph); ctx.clip();
    ctx.drawImage(photo, M + (PAGE_W - 2 * M - w) / 2, y + (ph - h) / 2, w, h);
    ctx.restore();
  }
  y += ph + 26;
  // Tres columnas: títulos y líneas de texto.
  const colW = (PAGE_W - 2 * M - 2 * 30) / 3;
  issue.columns.forEach((col, i) => {
    const cx = M + i * (colW + 30);
    ctx.fillStyle = st.tinta; ctx.fillRect(cx, y, colW, 2);
    ctx.font = `700 26px ${st.datos}`;
    const after = wrap(ctx, col.title.toUpperCase(), cx, y + 12, colW, 28, 2);
    ctx.fillStyle = st.tinta2; ctx.font = `21px ${st.prensa}`;
    wrap(ctx, col.text, cx, after + 8, colW, 27, 8);
  });
  ctx.fillStyle = st.tinta; ctx.fillRect(M, PAGE_H - 92, PAGE_W - 2 * M, 2);
  ctx.font = `600 22px ${st.datos}`;
  ctx.fillText(issue.ticker.toUpperCase().slice(0, 70), M, PAGE_H - 74);
  ctx.textAlign = 'right'; ctx.fillText(issue.next.toUpperCase(), PAGE_W - M, PAGE_H - 74); ctx.textAlign = 'left';
  return canvas;
}

const easeOut = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

/** Giro del periódico en el instante t (s): vueltas, distancia y caída; en NEWS_SPIN_SECONDS, de frente y quieto. */
export function spinAt(t: number): { turn: number; depth: number; tilt: number } {
  const left = 1 - easeOut(t / NEWS_SPIN_SECONDS);
  return { turn: left * Math.PI * 5, depth: left * 9, tilt: left * 0.5 };
}

export function mountNewspaperSpin(host: HTMLElement, page: HTMLCanvasElement, onDone: () => void): () => void {
  const width = host.clientWidth || 800, height = host.clientHeight || 600;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(width, height);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(-2, 3, 5);
  scene.add(key);
  const aspect = PAGE_W / PAGE_H, H = 1.414, W = H * aspect;
  const texture = new THREE.CanvasTexture(page);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  const paper = new THREE.Group();
  const geometry = new THREE.PlaneGeometry(W, H, 24, 1);
  // Una curva suave en la hoja de delante, como el periódico de la maqueta.
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setZ(i, 0.03 * Math.sin((pos.getX(i) / W + 0.5) * Math.PI));
  geometry.computeVertexNormals();
  const front = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: texture, roughness: 0.9, side: THREE.DoubleSide }));
  paper.add(front);
  const sheets = [0, 1, 2].map(k => {
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ color: ['#e6dfcf', '#dcd3c0', '#d2c8b3'][k], roughness: 0.95, side: THREE.DoubleSide }));
    sheet.position.set(0.012 * (k + 1), -0.01 * (k + 1), -0.008 * (k + 1));
    paper.add(sheet);
    return sheet;
  });
  scene.add(paper);
  const camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 50);
  // Distancia para que la hoja ocupe el 92 % del alto (o del ancho, en pantallas estrechas).
  const fitH = (H / 0.92) / (2 * Math.tan(THREE.MathUtils.degToRad(15)));
  const fitW = (W / 0.92) / (2 * Math.tan(THREE.MathUtils.degToRad(15)) * (width / height));
  camera.position.set(0, 0, Math.max(fitH, fitW));
  let frame = 0, disposed = false;
  const start = performance.now();
  const tick = () => {
    if (disposed) return;
    const t = (performance.now() - start) / 1000;
    const s = spinAt(t);
    paper.rotation.set(-s.tilt, s.tilt * 0.6, s.turn);
    paper.position.z = -s.depth;
    renderer.render(scene, camera);
    if (t >= NEWS_SPIN_SECONDS + 0.25) { onDone(); return; }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    geometry.dispose(); texture.dispose();
    (front.material as THREE.Material).dispose();
    sheets.forEach(sh => { sh.geometry.dispose(); (sh.material as THREE.Material).dispose(); });
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
  };
}
