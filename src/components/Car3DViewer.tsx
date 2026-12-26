import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { buildCarModelSpec } from '../renderer/carModelSpec';
import { CAR_MODEL, activeCarYear, playerCarUpgrades } from '../renderer/carModel3d';
import { liveryFor } from '../data/liveries';
import type { LiveryHighlight } from '../data/liveryHighlight';
import { lookKeeper, type LoadProgress } from '../utils/carLoading';
import { compoundStyle } from '../utils/compounds';
import { CarLoader } from './CarLoader';
import styles from './Car3DViewer.module.css';

interface Car3DViewerProps {
  teamColor: string;
  accentColor: string;
  number: number;
  compound: string;
  label?: string;
  /** [R55] Equipo: decide los patrocinadores (ficticios) del modelo. */
  teamId?: string;
  /** [T4.9] Patrocinadores firmados en la partida (uno por superficie; vacío = sin rótulo). Sin esto, los de la librea. */
  sponsors?: string[];
  /** [TL3] Librea del año (carrera profesional); sin ella, la del equipo. */
  livery?: { primary: string; secondary: string; sponsors: string[] };
  /** [TL7] Año del coche; sin él, el de la partida en curso. */
  year?: number | null;
  /** [MD18] En el estudio del editor de liveries: llena su caja, el coche más cerca, reflejos del estudio hecho en Blender y una sombra suave en vez del disco. */
  studio?: boolean;
  /** [PW2] Avisa cuando el coche ya se ve (o queda la alternativa) y cuando vuelve a cargar: el editor pone o quita su aviso. */
  onReadyChange?: (ready: boolean) => void;
  /** [PW4] La marca del editor de livery: lo que cambia, a plena luz; lo demás, oscurecido (null: el coche entero). */
  highlight?: Pick<LiveryHighlight, 'mask' | 'parts' | 'key'> | null;
}

/** Lo que se pinta en el coche: colores, dorsal, compuesto, equipo, patrocinadores y librea del año. */
type Look = Pick<Car3DViewerProps, 'teamColor' | 'accentColor' | 'number' | 'compound' | 'teamId' | 'sponsors' | 'livery'>;

/**
 * [R55] Coche de geometría propia, con el dorsal sobre el morro y la cubierta del motor (textura generada, sin
 * tipografías ni marcas ajenas). [PW2] Ya no se enseña mientras carga el modelo: queda solo si el modelo falta o falla.
 */
function blockCar(look: Look): { group: THREE.Group; dispose: () => void } {
  const group = new THREE.Group();
  const disposables: { dispose: () => void }[] = [];
  const spec = buildCarModelSpec({ teamColor: look.teamColor, accentColor: look.accentColor, number: look.number, compound: look.compound });
  for (const part of spec.parts) {
    const [a, b, c] = part.size;
    const geometry = part.shape === 'box' ? new THREE.BoxGeometry(a, b, c)
      : part.shape === 'sphere' ? new THREE.SphereGeometry(a, 20, 14)
      : new THREE.CylinderGeometry(a, b, c, 28);
    const material = new THREE.MeshStandardMaterial({ color: part.color, metalness: 0.35, roughness: part.name.startsWith('rueda') ? 0.9 : 0.42 });
    const mesh = new THREE.Mesh(geometry, material);
    // El cilindro de three tiene el eje vertical: se tumba para que el eje de la rueda sea lateral.
    if (part.shape === 'cylinder') mesh.rotation.x = Math.PI / 2;
    mesh.position.set(...part.position);
    group.add(mesh);
    disposables.push(geometry, material);
  }
  const numberCanvas = document.createElement('canvas');
  numberCanvas.width = 128; numberCanvas.height = 128;
  const ctx = numberCanvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = look.accentColor;
    ctx.font = 'bold 96px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(look.number), 64, 70);
  }
  const texture = new THREE.CanvasTexture(numberCanvas);
  const numberMaterial = new THREE.MeshBasicMaterial({ map: texture, transparent: true });
  const numberGeometry = new THREE.PlaneGeometry(0.5, 0.5);
  for (const [x, y] of [[1.7, 0.405], [-1.2, 0.875]]) {
    const plate = new THREE.Mesh(numberGeometry, numberMaterial);
    plate.rotation.x = -Math.PI / 2;
    plate.rotation.z = -Math.PI / 2;
    plate.position.set(x, y, 0);
    group.add(plate);
  }
  disposables.push(texture, numberMaterial, numberGeometry);
  return { group, dispose: () => { for (const item of disposables) item.dispose(); } };
}

/**
 * [R46] Monoplaza 3D del paddock: gira solo y se puede arrastrar para girarlo.
 * [R55] El modelo 3D lleva la librea del equipo y las ruedas girando. Si el modelo falta o falla, queda el coche de
 * geometría propia.
 * [PW2, 10/12/2026]
 * - Mientras baja el modelo, la silueta en líneas se llena con lo bajado (CarLoader).
 * - El coche aparece con un fundido, ya pintado.
 * - La escena se monta una vez por año y modo.
 * - Cambiar la livery repinta el coche que ya está puesto, y lo elegido mientras carga sale al aparecer.
 */
const Car3DViewer: React.FC<Car3DViewerProps> = ({ teamColor, accentColor, number, compound, label = 'Monoplaza en 3D', teamId, sponsors, livery: yearLivery, year, studio = false, onReadyChange, highlight = null }) => {
  const hostRef = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<'cargando' | 'modelo' | 'geometria'>('cargando');
  const [progress, setProgress] = useState<LoadProgress | null>(null);
  const [loaderGone, setLoaderGone] = useState(false);
  const [keeper] = useState(() => lookKeeper<Look>());
  const readyRef = useRef(onReadyChange);
  readyRef.current = onReadyChange;
  // [PW4] La marca que toca ahora, y cómo ponerla en el coche puesto (la deja el modelo al llegar).
  const markRef = useRef(highlight);
  markRef.current = highlight;
  const applyMarkRef = useRef<((mark: typeof highlight) => void) | null>(null);
  const look: Look = { teamColor, accentColor, number, compound, teamId, sponsors, livery: yearLivery };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    setStage('cargando');
    setProgress(null);
    const width = host.clientWidth || 420, height = host.clientHeight || 190;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 100);
    camera.position.set(4.3, 2.0, 4.5);
    camera.lookAt(0, 0.45, 0);
    if (studio) {
      camera.position.set(5.6, 2.1, 5.8); camera.lookAt(0, 0.35, 0);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      import('../renderer/liveryPaint').then(({ studioEnvironment }) => { scene.environment = studioEnvironment(); scene.environmentIntensity = 0.6; }).catch(() => { /* sin entorno: las luces de siempre */ });
    }
    scene.add(new THREE.AmbientLight(0xffffff, 1.1));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(5, 8, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x88aaff, 0.9);
    rim.position.set(-6, 4, -5);
    scene.add(rim);

    // [MD18] En el estudio, una sombra suave bajo el coche (degradado) en vez del disco oscuro.
    const shadow = document.createElement('canvas'); shadow.width = shadow.height = 128;
    const sctx = shadow.getContext('2d');
    if (sctx) { const gr = sctx.createRadialGradient(64, 64, 4, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); sctx.fillStyle = gr; sctx.fillRect(0, 0, 128, 128); }
    const shadowTexture = new THREE.CanvasTexture(shadow);
    const ground = studio
      ? new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.2), new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false }))
      : new THREE.Mesh(new THREE.CircleGeometry(4.2, 48), new THREE.MeshBasicMaterial({ color: 0x0b0f1a, transparent: true, opacity: 0.55 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0.002;
    scene.add(ground);
    const disposables: { dispose: () => void }[] = [ground.geometry, ground.material as THREE.Material, shadowTexture];

    // Lo que se ve: nada hasta que llega el modelo (o la alternativa); al cambiar de uno a otro, conserva el giro.
    let active: THREE.Object3D | null = null;
    const show = (object: THREE.Object3D) => {
      object.rotation.y = active?.rotation.y ?? 0;
      if (active) scene.remove(active);
      scene.add(object);
      active = object;
    };
    let mixer: THREE.AnimationMixer | null = null;
    let cancelled = false;
    let releaseModel: (() => void) | null = null;
    let block: ReturnType<typeof blockCar> | null = null;
    const showBlockCar = (current: Look) => {
      const next = blockCar(current);
      show(next.group);
      block?.dispose();
      block = next;
    };
    import('../renderer/modelScene').then(async ({ loadCarModel, dressCar, disposeModel, loadUpgradeParts, mountUpgrades, markCar }) => {
      // [TL7] El coche del año (el de la partida si no se dice otro). [PW2] Con lo que lleva bajado, para la silueta.
      const gltf = await loadCarModel(import.meta.env.BASE_URL, year === undefined ? activeCarYear() : year, false, event => {
        if (!cancelled) setProgress({ loaded: event.loaded, total: event.lengthComputable && event.total > 0 ? event.total : null });
      });
      if (cancelled) { disposeModel(gltf.scene); return; }
      let undress: (() => void) | null = null;
      let withUpgrades = false;
      let dressed: Parameters<typeof markCar>[1] = null;
      // [PW2] Se pinta con lo último elegido y se repinta con cada cambio, sin volver a montar nada.
      keeper.attach(current => {
        // [PW4] Se repinta sin la marca y se vuelve a poner encima, con la livery nueva.
        markCar(gltf.scene, null, null);
        undress?.();
        const base = current.livery ?? (current.teamId ? liveryFor(current.teamId) : { primary: current.teamColor, secondary: current.accentColor, sponsors: [] as string[] });
        const livery = current.sponsors ? { ...base, sponsors: current.sponsors } : base;
        undress = dressCar(gltf.scene, livery, current.number, compoundStyle(current.compound).color);
        dressed = livery;
        if (markRef.current) markCar(gltf.scene, livery, markRef.current);
        // [TL4] El coche del equipo del jugador en el inicio lleva sus mejoras (el más evolucionado de los dos en cada pieza).
        const upgrades = playerCarUpgrades();
        if (!withUpgrades && upgrades && current.teamId === upgrades.teamId && year === undefined) {
          withUpgrades = true;
          loadUpgradeParts(import.meta.env.BASE_URL, activeCarYear()).then(parts => { if (!cancelled) mountUpgrades(gltf.scene, parts, upgrades.home, livery); });
        }
      });
      const clip = gltf.animations.find(animation => animation.name === CAR_MODEL.animation);
      if (clip) { mixer = new THREE.AnimationMixer(gltf.scene); mixer.clipAction(clip).play(); }
      applyMarkRef.current = mark => markCar(gltf.scene, mark ? dressed : null, mark ?? null);
      show(gltf.scene);
      releaseModel = () => { applyMarkRef.current = null; markCar(gltf.scene, null, null); undress?.(); disposeModel(gltf.scene); };
      setStage('modelo');
    }).catch(() => {
      // [R55] Sin modelo (no está el archivo o falla la carga): el coche de geometría propia, con lo elegido.
      if (cancelled) return;
      keeper.attach(look => showBlockCar(look));
      setStage('geometria');
    });

    let dragging = false, lastX = 0, spin = 0.35, frame = 0, previous = performance.now();
    const down = (event: PointerEvent) => { dragging = true; lastX = event.clientX; renderer.domElement.setPointerCapture(event.pointerId); };
    const move = (event: PointerEvent) => { if (dragging && active) { active.rotation.y += (event.clientX - lastX) * 0.012; lastX = event.clientX; } };
    const up = () => { dragging = false; };
    renderer.domElement.addEventListener('pointerdown', down);
    renderer.domElement.addEventListener('pointermove', move);
    renderer.domElement.addEventListener('pointerup', up);
    renderer.domElement.addEventListener('pointercancel', up);
    // [MD18] Si cambia el tamaño de su caja (girar el móvil, el editor), el lienzo y la cámara se ajustan.
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
      const w = host.clientWidth, h = host.clientHeight;
      if (w > 0 && h > 0) { renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    });
    resize?.observe(host);
    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.style.touchAction = 'none';

    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - previous) / 1000);
      previous = now;
      if (active) {
        if (!dragging) active.rotation.y += spin * dt;
        if (studio) ground.rotation.z = active.rotation.y;
        mixer?.update(dt);
        renderer.render(scene, camera);
      }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);

    return () => {
      cancelled = true;
      keeper.detach();
      releaseModel?.();
      block?.dispose();
      cancelAnimationFrame(frame);
      resize?.disconnect();
      renderer.domElement.removeEventListener('pointerdown', down);
      renderer.domElement.removeEventListener('pointermove', move);
      renderer.domElement.removeEventListener('pointerup', up);
      renderer.domElement.removeEventListener('pointercancel', up);
      for (const item of disposables) item.dispose();
      renderer.dispose();
      // Sin esto la memoria gráfica del visor seguía ocupada en la carrera.
      renderer.forceContextLoss();
      renderer.domElement.remove();
    };
  }, [year, studio]);

  // [PW2] Cada cambio de livery, dorsal o compuesto repinta el coche puesto; si aún carga, sale con lo último.
  // Los patrocinadores y la librea llegan como objetos nuevos en cada pintado: se comparan por su contenido.
  useEffect(() => { keeper.set(look); }, [teamColor, accentColor, number, compound, teamId, sponsors?.join('|'), yearLivery ? JSON.stringify(yearLivery) : '']);

  // [PW4] La marca del editor: se pone o se quita en el coche puesto (si aún carga, sale con él al llegar).
  useEffect(() => { applyMarkRef.current?.(highlight); }, [highlight?.key ?? '']);

  // [PW2] El coche aparece con un fundido (CSS) y la carga se va tras él; el editor quita su aviso.
  useEffect(() => {
    readyRef.current?.(stage !== 'cargando');
    if (stage === 'cargando') { setLoaderGone(false); return; }
    const timer = setTimeout(() => setLoaderGone(true), 600);
    return () => clearTimeout(timer);
  }, [stage]);

  return (
    <div className={styles.viewer} data-car-model={stage} data-studio={studio ? '' : undefined}>
      <div ref={hostRef} className={styles.host} role="img" aria-label={label} />
      {!loaderGone && <CarLoader progress={progress} year={year === undefined ? activeCarYear() : year} studio={studio} leaving={stage !== 'cargando'} />}
    </div>
  );
};

export default Car3DViewer;
