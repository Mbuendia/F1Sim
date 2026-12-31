/**
 * [GP2] Presentación del circuito al entrar al fin de semana: una toma de helicóptero sobre la escena 3D del juego en
 * cuatro capítulos (trazado, curvas, DRS y adelantamiento, neumáticos), con rótulos y pines encima. Empieza enseguida con
 * el dibujo 2D del trazado y pasa a la escena 3D cuando ha cargado; se queda en 2D si la carrera se ve en 2D o no hay
 * WebGL. Con «reducir movimiento», una toma fija por capítulo. Se carga aparte (lazy) y la escena, con import dinámico.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { ChevronRight } from '../icons';
import { OFFICIAL_CIRCUITS } from '../data/circuits';
import { buildTrackFromSvg } from '../utils/svgTrackParser';
import { compoundStyle } from '../utils/compounds';
import { circuitPresentation, type CircuitPresentationData } from '../simulation/CircuitPresentation';
import { CHAPTER_IDS, CHAPTER_LABEL, chapterAt, chapterAnchors, pointAt, presentationPlan, type ChapterId, type SafeArea } from '../simulation/PresentationPlan';
import { QUALITY_PROFILES, browserDevice, effectiveQuality, readQuality } from '../settings/quality';
import { browserSettingsStorage } from '../settings/graphics';
import type { RaceScene3D } from '../scene3d/RaceScene3D';
import type { Sun } from '../renderer/lighting';
import { CompoundBadge } from './CompoundBadge';
import s from './CircuitPresentation.module.css';
import { useBackStep } from '../utils/useBackButton';

export interface CircuitPresentationProps {
  round: number;
  location: string;
  gpName: string;
  circuitId: string;
  /** Vista de la carrera elegida en Ajustes: en 2D no se carga la escena 3D. */
  view: '3d' | '2d';
  /** Capítulo con el que empieza (por defecto, el primero). */
  chapter?: ChapterId;
  onClose: () => void;
  onNeverAgain: () => void;
}

type Kind = 'salida' | 'curva' | 'drs' | 'adel' | 'boxes' | 'carga';
interface Mark { key: string; kind: Kind; title: string; text: string; arrow?: string }

const MOBILE_QUERY = '(max-width: 767px)';
/** Lo que tapan los rótulos fijos en pantalla ancha (título arriba, banda de datos abajo) y la ficha de neumáticos. */
const WIDE_SAFE: SafeArea = { top: 0.24, bottom: 0.27, left: 0.07, right: 0.07 };
const WIDE_PANEL_RIGHT = 0.38;
const PHONE_SAFE: SafeArea = { top: 0.12, bottom: 0.12, left: 0.1, right: 0.1 };
/** Tamaño de pantalla con el que se colocan los rótulos antes de medirla (y al pintarla en el servidor). */
const DEFAULT_SIZE = { w: 1600, h: 900 };
/** Distancia del rótulo a su pin (px) y ancho máximo del rótulo (el de la hoja de estilos). */
const LABEL_OFFSET_PX = 26, LABEL_MAX_W = 320;

const decimal = (n: number, digits: number) => n.toFixed(digits).replace('.', ',');
const LIFE: { id: 'soft' | 'medium' | 'hard'; letter: string; name: string }[] = [
  { id: 'soft', letter: 'S', name: 'Blando' }, { id: 'medium', letter: 'M', name: 'Medio' }, { id: 'hard', letter: 'H', name: 'Duro' },
];

/** Los rótulos de un capítulo, en el orden de los puntos que señala el plan. */
function marksFor(chapter: ChapterId, data: CircuitPresentationData, clockwise: boolean): Mark[] {
  const arrow = (side: string) => (side === 'derecha' ? '→' : '←');
  if (chapter === 'trazado') return [{ key: 'salida', kind: 'salida', title: 'Salida y meta', text: `Sentido ${clockwise ? 'horario' : 'antihorario'} · ${data.laps} vueltas` }];
  if (chapter === 'curvas') return data.corners.map(k => ({ key: `curva-${k.number}`, kind: 'curva', title: k.title, text: k.text, arrow: arrow(k.side) }));
  if (chapter === 'drs') {
    return [...data.drs.map(z => ({ key: `drs-${z.id}`, kind: 'drs' as const, title: z.title, text: z.text })),
      ...(data.overtaking ? [{ key: 'adelantamiento', kind: 'adel' as const, title: data.overtaking.title, text: data.overtaking.text }] : [])];
  }
  const { loaded } = data.tyres;
  return [{ key: 'boxes', kind: 'boxes', title: 'Boxes', text: `Cada parada cuesta ${decimal(data.pitLossSec, 1)} s` },
    ...loaded.corners.map(n => ({ key: `carga-${n}`, kind: 'carga' as const, title: `Curva ${n}`, text: `Carga el ${loaded.axle} ${loaded.side}` }))];
}

interface Spot { key: string; x: number; y: number; visible: boolean }
interface Placed extends Spot { lx: number; ly: number; side: 'izq' | 'der' }
interface Rect { x: number; y: number; w: number; h: number }
type Choice = { side: 'izq' | 'der'; dy: number };

/** Tamaño aproximado de un rótulo (px): título en mayúsculas de 18 px y texto de 14 px, hasta 320 px de ancho. */
function labelSize(m: Mark): { w: number; h: number } {
  const title = m.title.length * 10.5 + (m.arrow ? 28 : 0), text = m.text.length * 6.6, inner = LABEL_MAX_W - 28;
  const lines = Math.max(1, Math.ceil(text / inner));
  return { w: Math.min(LABEL_MAX_W, Math.max(title, Math.min(text, inner)) + 28), h: 40 + lines * 18 };
}

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const STEPS = [0, 1, -1, 2, -2, 3, -3, 4, -4];

/**
 * Coloca cada rótulo junto a su pin sin montarse con otro rótulo ni tapar otro pin y dentro de `area`: prueba el lado con
 * más sitio, el otro y luego más arriba o más abajo. `memory` guarda la elección de cada rótulo para que no salte de un
 * fotograma a otro mientras siga valiendo.
 */
function placeLabels(spots: Spot[], sizes: Map<string, { w: number; h: number }>, area: Rect, memory?: Map<string, Choice>): Placed[] {
  const pins: (Rect & { key: string })[] = spots.filter(p => p.visible).map(p => ({ key: p.key, x: p.x - 13, y: p.y - 13, w: 26, h: 26 }));
  const taken: Rect[] = [], out = new Map<string, Placed>();
  const inside = (r: Rect) => r.x >= area.x && r.x + r.w <= area.x + area.w && r.y >= area.y && r.y + r.h <= area.y + area.h;
  for (const p of [...spots].sort((a, b) => a.y - b.y)) {
    const size = sizes.get(p.key) ?? { w: 240, h: 56 };
    const at = ({ side, dy }: Choice) => {
      const lx = p.x + (side === 'izq' ? -LABEL_OFFSET_PX : LABEL_OFFSET_PX), ly = p.y + dy * (size.h / 2 + 8);
      return { lx, ly, side, rect: { x: side === 'izq' ? lx - size.w : lx, y: ly - size.h / 2, w: size.w, h: size.h } };
    };
    const free = (c: Choice) => { const r = at(c).rect; return inside(r) && !taken.some(t => overlaps(t, r)) && !pins.some(q => q.key !== p.key && overlaps(q, r)); };
    const prefer: Choice['side'][] = p.x > area.x + area.w * 0.6 ? ['izq', 'der'] : ['der', 'izq'];
    const candidates: Choice[] = STEPS.flatMap(dy => prefer.map(side => ({ side, dy })));
    const last = memory?.get(p.key);
    const pick = (last && free(last) ? last : candidates.find(free)) ?? { side: prefer[0], dy: 0 };
    memory?.set(p.key, pick);
    const spot = at(pick);
    if (p.visible) taken.push(spot.rect);
    out.set(p.key, { ...p, lx: spot.lx, ly: spot.ly, side: spot.side });
  }
  return spots.map(p => out.get(p.key)!);
}

const pct = (v: number, total: number) => `${((v / total) * 100).toFixed(2)}%`;

export function CircuitPresentation({ round, location, gpName, circuitId, view, chapter: initial = 'trazado', onClose, onNeverAgain }: CircuitPresentationProps) {
  const spec = OFFICIAL_CIRCUITS[circuitId as keyof typeof OFFICIAL_CIRCUITS];
  const track = useMemo(() => buildTrackFromSvg(spec), [spec]);
  const data = useMemo(() => circuitPresentation(circuitId, track), [circuitId, track]);
  const anchors = useMemo(() => chapterAnchors(track, data), [track, data]);
  const reducedMotion = useMemo(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true, []);
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia?.(MOBILE_QUERY).matches === true);
  const [size, setSize] = useState(DEFAULT_SIZE);
  const [ready3d, setReady3d] = useState(false);
  const plan = useMemo(() => presentationPlan(track, data, { aspect: size.w / size.h, reducedMotion, safe: phone ? PHONE_SAFE : WIDE_SAFE, panelRight: phone ? 0 : WIDE_PANEL_RIGHT }),
    [track, data, size.w, size.h, reducedMotion, phone]);
  const startOf = (id: ChapterId) => plan.chapters.find(c => c.id === id)?.start ?? 0;
  const [chapterId, setChapterId] = useState<ChapterId>(initial);
  const [finished, setFinished] = useState(false);
  const [run, setRun] = useState(0);
  const timeRef = useRef(startOf(initial));
  const chapterRef = useRef<ChapterId>(initial);
  const rootRef = useRef<HTMLDivElement>(null);
  const layerRef = useRef<HTMLDivElement>(null);
  const sceneHostRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<{ scene: RaceScene3D; ground: (x: number, y: number) => number; sun: Sun; pixelRatio: number } | null>(null);
  const nodes = useRef(new Map<string, HTMLElement | SVGElement>());
  const node = (id: string) => (el: HTMLElement | SVGElement | null) => { if (el) nodes.current.set(id, el); else nodes.current.delete(id); };
  const is3d = ready3d && view === '3d';
  const clockwise = spec.direction === 'clockwise';
  const marks = marksFor(chapterId, data, clockwise);
  const chapterAnchorsNow = anchors[chapterId];
  /** Tamaño de los rótulos de cada capítulo, para colocarlos sin que se monten. */
  const sizes = useMemo(() => new Map(CHAPTER_IDS.flatMap(id => marksFor(id, data, clockwise).map(m => [m.key, labelSize(m)] as const))), [data, clockwise]);
  /** Parte de la capa donde caben los rótulos: en 3D y pantalla ancha, entre el título y la banda de datos, y sin la ficha de neumáticos. */
  const labelArea = (w: number, h: number, chapter: ChapterId, flatLayer: boolean): Rect => {
    if (flatLayer || phone) return { x: 0, y: 0, w, h };
    const right = chapter === 'neumaticos' ? w * WIDE_PANEL_RIGHT : 16;
    return { x: 16, y: h * 0.21, w: w - 16 - right, h: h * 0.58 };
  };
  const memoryRef = useRef(new Map<string, Choice>());

  // El foco entra en el diálogo y vuelve adonde estaba al cerrarlo; Escape cierra.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useBackStep(true, onClose);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    rootRef.current?.querySelector<HTMLElement>('[data-skip]')?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); closeRef.current(); } };
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener('keydown', onKey); before?.focus?.(); };
  }, []);

  useEffect(() => {
    const query = window.matchMedia?.(MOBILE_QUERY);
    if (!query) return;
    const change = () => setPhone(query.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);

  useEffect(() => {
    const el = layerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 10 && height > 10) setSize(prev => (Math.abs(prev.w - width) < 1 && Math.abs(prev.h - height) < 1 ? prev : { w: width, h: height }));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [is3d]);

  // La escena 3D del juego, con import dinámico; mientras carga (o si no se puede), el dibujo 2D.
  useEffect(() => {
    if (view !== '3d') return;
    let cancelled = false, created: RaceScene3D | null = null;
    const level = effectiveQuality(readQuality(browserSettingsStorage()), browserDevice());
    Promise.all([import('../scene3d/RaceScene3D'), import('../scene3d/relief'), import('../renderer/lighting')])
      .then(async ([module, relief, lighting]) => {
        created = module.RaceScene3D.create(QUALITY_PROFILES[level].antialias);
        if (!created || cancelled) { created?.destroy(); created = null; return; }
        created.setQuality(QUALITY_PROFILES[level]);
        await created.load(track, circuitId, import.meta.env.BASE_URL);
        if (cancelled) return;
        const shape = relief.reliefFor(circuitId);
        sceneRef.current = {
          scene: created, ground: (x, y) => (shape ? shape.groundHeight(x, y) : 0), sun: lighting.sunAt({ circuitId, raceTimeSec: 0, cloudCover: 0.15 }),
          pixelRatio: Math.min(window.devicePixelRatio || 1, QUALITY_PROFILES[level].pixelRatioMax),
        };
        setReady3d(true);
      })
      .catch(error => console.error('Presentación del circuito: la escena 3D no está disponible', error));
    return () => { cancelled = true; sceneRef.current = null; setReady3d(false); created?.destroy(); };
  }, [view, track, circuitId]);

  // El reloj de la presentación: el capítulo, la barra de progreso y, en 3D, la cámara y los rótulos en cada fotograma.
  useEffect(() => {
    let frame = 0, last = performance.now();
    const place3d = (t: number) => {
      const current = sceneRef.current, host = sceneHostRef.current, layer = layerRef.current;
      if (!current || !host || !layer) return;
      const w = Math.max(1, layer.clientWidth), h = Math.max(1, layer.clientHeight), { scene, ground } = current;
      const shot = plan.cameraAt(t);
      const view3 = { position: { ...shot.position, z: ground(shot.position.x, shot.position.y) + shot.position.z }, target: { ...shot.target, z: ground(shot.target.x, shot.target.y) }, fov: shot.fov };
      const canvas = scene.render({ cars: [], safetyCar: null, view: view3, sun: current.sun, shadowRadius: 600, raceTimeSec: 10 }, w, h, current.pixelRatio);
      if (canvas.parentElement !== host) host.appendChild(canvas);
      const chapter = chapterAt(plan, t).id;
      const spots = anchors[chapter].map(a => {
        const p = scene.project(a.x, a.y, ground(a.x, a.y), w, h);
        return { key: a.key, x: p.x, y: p.y, visible: p.visible && p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h };
      });
      for (const p of placeLabels(spots, sizes, labelArea(w, h, chapter, false), memoryRef.current)) {
        const pin = nodes.current.get(`pin:${p.key}`) as HTMLElement | undefined, label = nodes.current.get(`label:${p.key}`) as HTMLElement | undefined, line = nodes.current.get(`line:${p.key}`);
        const hidden = p.visible ? '' : 'hidden';
        if (pin) { pin.style.left = pct(p.x, w); pin.style.top = pct(p.y, h); pin.style.visibility = hidden; }
        if (label) { label.style.left = pct(p.lx, w); label.style.top = pct(p.ly, h); label.dataset.side = p.side; label.style.visibility = hidden; }
        if (line) { line.setAttribute('x1', String((p.x / w) * 100)); line.setAttribute('y1', String((p.y / h) * 100)); line.setAttribute('x2', String((p.lx / w) * 100)); line.setAttribute('y2', String((p.ly / h) * 100)); line.style.visibility = hidden; }
      }
    };
    const tick = (now: number) => {
      const t = Math.min(plan.duration, timeRef.current + Math.min(0.1, (now - last) / 1000));
      last = now; timeRef.current = t;
      const id = chapterAt(plan, t).id;
      if (id !== chapterRef.current) { chapterRef.current = id; setChapterId(id); }
      const bar = progressRef.current, done = Math.round((t / plan.duration) * 100);
      if (bar) { bar.style.setProperty('--p', `${done}%`); bar.setAttribute('aria-valuenow', String(done)); }
      if (is3d) place3d(t);
      if (t >= plan.duration) { setFinished(true); return; }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // labelArea depende de `phone`, que ya rehace el plan.
  }, [plan, anchors, is3d, run, sizes]);

  /** Lleva la presentación a un momento (los botones de capítulo, a su comienzo). */
  const seek = (t: number) => { timeRef.current = t; setFinished(false); setRun(r => r + 1); };

  // En 2D, los puntos se colocan sobre el dibujo del trazado (en 3D los coloca cada fotograma).
  const b = track.bounds, padX = (b.maxX - b.minX) * 0.06, padY = (b.maxY - b.minY) * 0.06;
  const box = { x: b.minX - padX, y: b.minY - padY, w: b.maxX - b.minX + 2 * padX, h: b.maxY - b.minY + 2 * padY };
  const flat = useMemo(() => {
    const scale = Math.min(size.w / box.w, size.h / box.h), ox = (size.w - box.w * scale) / 2, oy = (size.h - box.h * scale) / 2;
    const spots = chapterAnchorsNow.map(a => ({ key: a.key, x: ox + (a.x - box.x) * scale, y: oy + (a.y - box.y) * scale, visible: true }));
    return new Map(placeLabels(spots, sizes, { x: -size.w * 0.05, y: -size.h * 0.12, w: size.w * 1.1, h: size.h * 1.24 }).map(p => [p.key, p]));
  }, [chapterAnchorsNow, sizes, size.w, size.h, box.x, box.y, box.w, box.h]);
  const outline = useMemo(() => {
    const step = Math.max(1, Math.floor(track.points.length / 400));
    return `M${track.points.filter((_, i) => i % step === 0).map(p => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' L')} Z`;
  }, [track]);
  const zonePath = (from: number, to: number) => {
    const n = track.points.length, a = Math.floor(from * n), len = ((Math.floor(to * n) - a) % n + n) % n, pts = [];
    for (let i = 0; i <= len; i += 2) pts.push(track.points[(a + i) % n]);
    return `M${pts.map(p => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' L')}`;
  };
  const start = pointAt(track, 0);
  const at = (key: string) => flat.get(key);
  const hidden3d: CSSProperties = { left: '-200%', top: '-200%' };
  const lineBase = (key: string) => (is3d ? { x1: 0, y1: 0, x2: 0, y2: 0 } : { x1: (at(key)!.x / size.w) * 100, y1: (at(key)!.y / size.h) * 100, x2: (at(key)!.lx / size.w) * 100, y2: (at(key)!.ly / size.h) * 100 });
  const longest = Math.max(...LIFE.map(c => data.tyres.life[c.id]));
  const gp = /^Gran Premio (de |d'|del )?/.exec(gpName);
  const town = location.split(',')[0]?.trim() || location;
  const done = Math.round((timeRef.current / plan.duration) * 100);
  const loadedWheel = `${data.tyres.loaded.axle === 'delantero' ? 'front' : 'rear'}-${data.tyres.loaded.side === 'izquierdo' ? 'left' : 'right'}`;

  return (
    <div ref={rootRef} className={s.root} role="dialog" aria-modal="true" aria-labelledby="gp2-titulo" data-chapter={chapterId} data-mode={is3d ? '3d' : '2d'}>
      <div className={s.stage}>
        <div ref={sceneHostRef} className={s.scene} data-scene aria-hidden="true" />
        <div ref={layerRef} className={is3d ? s.layer3d : s.layer2d} data-layer>
          {!is3d && (
            <svg className={s.track} data-track viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
              <path className={s.trackEdge} d={outline} />
              <path className={s.trackLine} d={outline} />
              {chapterId === 'drs' && data.drs.map(z => <path key={z.id} className={s.trackDrs} d={zonePath(z.startT, z.endT)} />)}
              <circle className={s.trackStart} cx={start.x} cy={start.y} r={Math.max(box.w, box.h) * 0.008} />
            </svg>
          )}
          <svg className={s.lines} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {marks.map(m => <line key={m.key} ref={node(`line:${m.key}`)} className={s.line} vectorEffect="non-scaling-stroke" {...lineBase(m.key)} />)}
          </svg>
          {marks.map((m, i) => (
            <span key={`pin-${m.key}`} ref={node(`pin:${m.key}`)} className={s.pin} data-pin={m.key} data-kind={m.kind} data-n={i + 1}
              style={is3d ? hidden3d : { left: pct(at(m.key)!.x, size.w), top: pct(at(m.key)!.y, size.h) }} />
          ))}
          {marks.map((m, i) => (
            <div key={`label-${m.key}`} ref={node(`label:${m.key}`)} className={s.label} data-label={i + 1} data-kind={m.kind} data-side={is3d ? undefined : at(m.key)!.side}
              style={{ ...(is3d ? hidden3d : { left: pct(at(m.key)!.lx, size.w), top: pct(at(m.key)!.ly, size.h) }), animationDelay: `${200 + i * 220}ms` }}>
              <b>{m.arrow && <span className={s.arrow} aria-hidden="true">{m.arrow}</span>}{m.title}</b><small>{m.text}</small>
            </div>
          ))}
        </div>
      </div>

      <div className={s.top}>
        <span className={s.kicker}>Presentación</span>
        <div className={s.chapters} role="group" aria-label="Capítulos">
          {CHAPTER_IDS.map(id => (
            <button key={id} type="button" data-chapter={id} aria-current={id === chapterId ? 'step' : undefined} onClick={() => { const chapter = plan.chapters.find(c => c.id === id)!; seek(chapter.start); }}>
              {CHAPTER_LABEL[id]}
            </button>
          ))}
        </div>
        <span className={s.spacer} />
        <button type="button" className={s.skip} data-skip onClick={onClose}>{finished ? 'Cerrar' : 'Saltar'}<ChevronRight size={18} aria-hidden="true" /></button>
      </div>

      <div className={s.title}>
        <span>Ronda {round} · {location}</span>
        <h2 id="gp2-titulo" className={s.headline}>{gp ? <>{gp[0]}<em>{gpName.slice(gp[0].length)}</em></> : gpName}</h2>
      </div>

      {chapterId === 'neumaticos' && (
        <section className={s.tyres} aria-label="Neumáticos">
          <h3>Neumáticos en {town}</h3>
          <div className={s.stress}>
            <div><small>Presión</small><b data-level={data.tyres.pressure}>{data.tyres.pressure}</b></div>
            <div><small>Abrasión</small><b data-level={data.tyres.abrasion}>{data.tyres.abrasion}</b></div>
            <div><small>Agarre</small><b>{data.tyres.grip}</b></div>
          </div>
          <div className={s.life}>
            <p>Vida estimada (vueltas)</p>
            {LIFE.map(c => (
              <div key={c.id} className={s.lifeRow} style={{ '--k': compoundStyle(c.id).color, '--p': `${Math.round((data.tyres.life[c.id] / longest) * 100)}%` } as CSSProperties}>
                <CompoundBadge compound={c.id} size={26} />
                <span>{c.name}</span>
                <span className={s.bar} />
                <span className={s.lifeLaps}>{data.tyres.life[c.id]}</span>
              </div>
            ))}
          </div>
          <div className={s.carTyres}>
            <p>{data.tyres.text}</p>
            <svg viewBox="0 0 92 120" aria-hidden="true" data-wheel={loadedWheel}>
              <rect className={s.carBody} x="30" y="12" width="32" height="96" />
              <rect className={loadedWheel === 'front-left' ? s.wheelHot : s.wheel} x="8" y="18" width="16" height="28" />
              <rect className={loadedWheel === 'front-right' ? s.wheelHot : s.wheel} x="68" y="18" width="16" height="28" />
              <rect className={loadedWheel === 'rear-left' ? s.wheelHot : s.wheel} x="8" y="76" width="16" height="30" />
              <rect className={loadedWheel === 'rear-right' ? s.wheelHot : s.wheel} x="68" y="76" width="16" height="30" />
            </svg>
          </div>
          <span className={s.dim}>La degradación real de tu coche la mide la tanda larga de los libres.</span>
        </section>
      )}

      <div className={s.bottom}>
        <ol className={s.list}>
          {marks.map((m, i) => (
            <li key={m.key} data-item={i + 1} data-kind={m.kind}><i>{i + 1}</i><span><b>{m.arrow ? `${m.arrow} ` : ''}{m.title}</b><small>{m.text}</small></span></li>
          ))}
        </ol>
        <div className={s.band}>
          <div><span className={s.num}>{decimal(data.km, 3)}</span><small>km por vuelta</small></div>
          <div><span className={s.num}>{data.laps}</span><small>vueltas</small></div>
          <div><span className={s.num}>{data.turns}</span><small>curvas{data.right !== null && data.left !== null ? ` · ${data.right} der. · ${data.left} izq.` : ''}</small></div>
          <div><span className={s.num}>{data.drsZones}</span><small>zonas de DRS</small></div>
          <div><span className={s.num}>{decimal(data.pitLossSec, 1)} s</span><small>se pierden en boxes</small></div>
        </div>
        <div ref={progressRef} className={s.progress} role="progressbar" aria-label="Avance de la presentación" aria-valuemin={0} aria-valuemax={100} aria-valuenow={done}
          style={{ '--p': `${done}%` } as CSSProperties} />
        <div className={s.foot}>
          <span>Sale sola la primera vez de cada Gran Premio · se repite desde el fin de semana · también se quita en Ajustes</span>
          <button type="button" className={s.never} data-never onClick={onNeverAgain}>No volver a verla</button>
        </div>
      </div>
      <span className={s.srOnly} aria-live="polite">Capítulo: {CHAPTER_LABEL[chapterId]}</span>
    </div>
  );
}

export default CircuitPresentation;
