import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { MENU_CAR_MODEL } from '../scene3d/partVisuals';
import { playerCarLook, playerCarUpgrades } from '../renderer/carModel3d';
import { TEAMS } from '../data/teams';
import { liveryFor } from '../data/liveries';
import { compoundStyle } from '../utils/compounds';
import { BASE_LEVELS, isUpgradeProject, nextLevels, upgradeNodeNames } from '../simulation/upgradeParts';
import type { CarPart } from '../scene3d/partVisuals';
import m from './Management.module.css';

/** ¿El objeto es la pieza, o cuelga de ella (las ruedas son hijas de «ruedas»)? */
const inPart = (o: THREE.Object3D, parts: readonly string[]) => {
  for (let x: THREE.Object3D | null = o; x; x = x.parent) if (parts.includes(x.name)) return true;
  return false;
};

/**
 * [UX10] Coche del menú en 3D, girando despacio (se puede arrastrar), con las piezas de `highlight` resaltadas. Se carga
 * aparte (con import()) solo cuando se pide ver la pieza. [Móvil P2, 27/12/2026] Lleva tu livery guardada (antes, todo gris):
 * la pieza late en azul, como la marca del editor de livery, y la mejora que se monta va en el color de acento.
 */
const GLOW = '#5aa9ff';
export default function PartViewer({ highlight, label, accent = '#00bfa0', project, current = false, className }: {
  highlight: CarPart[]; label: string; accent?: string; project?: string;
  /** [PW8] Enseñar el nivel que lleva el coche (Piezas) en lugar del siguiente (lo que se está desarrollando). */
  current?: boolean;
  /** [PW8] Tamaño del visor (por defecto, el de la decisión). */
  className?: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const width = host.clientWidth || 320, height = host.clientHeight || 180;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, width / height, 0.1, 100);
    camera.position.set(5.2, 2.6, 5.2);
    camera.lookAt(0, 0.35, 0);
    scene.add(new THREE.AmbientLight(0xffffff, 1.0));
    const key = new THREE.DirectionalLight(0xffffff, 2.0); key.position.set(5, 8, 4); scene.add(key);
    const rim = new THREE.DirectionalLight(0x88aaff, 0.8); rim.position.set(-6, 4, -5); scene.add(rim);

    const glowing: THREE.MeshStandardMaterial[] = [];
    let undress: (() => void) | null = null, release: ((root: THREE.Object3D) => void) | null = null;
    const lit = new THREE.MeshStandardMaterial({ color: new THREE.Color(accent), emissive: new THREE.Color(accent), emissiveIntensity: 0.45, metalness: 0.2, roughness: 0.35 });
    let root: THREE.Object3D | null = null;
    let cancelled = false;
    host.dataset.partModel = 'cargando';
    import('../renderer/modelScene').then(async ({ loadModel, disposeModel, dressCar, paintZones }) => {
      release = disposeModel;
      const gltf = await loadModel(`${import.meta.env.BASE_URL}${MENU_CAR_MODEL}`);
      if (cancelled) { disposeModel(gltf.scene); return; }
      await paintZones(gltf.scene);
      if (cancelled) { disposeModel(gltf.scene); return; }
      const look = playerCarLook(), team = Object.values(TEAMS)[0];
      undress = dressCar(gltf.scene, look?.livery ?? liveryFor(playerCarUpgrades()?.teamId ?? team.id), look?.number ?? 1, compoundStyle('medium').color);
      // La pieza, con sus propios materiales para poder iluminarla. Los de la carrocería dibujada ya son de cada malla (y no
      // se pueden clonar: perderían el dibujo).
      gltf.scene.traverse(o => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh || !inPart(mesh, highlight)) return;
        const own = (m: THREE.Material) => {
          const mat = (Object.hasOwn(m, 'onBeforeCompile') ? m : m.clone()) as THREE.MeshStandardMaterial;
          if (mat.emissive) { mat.emissive.set(GLOW); mat.emissiveIntensity = 0.45; glowing.push(mat); }
          return mat;
        };
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map(own) : own(mesh.material);
      });
      root = gltf.scene;
      scene.add(root);
      host.dataset.partModel = 'listo';
      // [TL4] Una mejora con pieza a la vista: se ve, resaltada, la versión siguiente (la que se montará). El coche del menú
      // es el de 2025: sus piezas son las de ese coche.
      if (project && isUpgradeProject(project)) {
        const { loadUpgradeParts } = await import('../renderer/modelScene');
        const parts = await loadUpgradeParts(import.meta.env.BASE_URL, 2025);
        if (cancelled || !parts || !root) return;
        const now = playerCarUpgrades()?.home ?? BASE_LEVELS;
        const next = nextLevels(now, project);
        const level = current ? now[project] : next[project];
        const names = new Set(upgradeNodeNames({ ...BASE_LEVELS, [project]: level }));
        const group = new THREE.Group();
        group.name = 'mejoras';
        parts.traverse(o => { if (names.has(o.name)) group.add(o.clone(true)); });
        group.traverse(o => { const mesh = o as THREE.Mesh; if (mesh.isMesh) mesh.material = lit; });
        root.add(group);
        host.dataset.upgradeLevel = String(level);
      }
    }).catch(() => { host.dataset.partModel = 'sin-modelo'; });

    let dragging = false, lastX = 0, frame = 0, previous = performance.now();
    const down = (e: PointerEvent) => { dragging = true; lastX = e.clientX; renderer.domElement.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => { if (dragging && root) { root.rotation.y += (e.clientX - lastX) * 0.012; lastX = e.clientX; } };
    const up = () => { dragging = false; };
    renderer.domElement.addEventListener('pointerdown', down);
    renderer.domElement.addEventListener('pointermove', move);
    renderer.domElement.addEventListener('pointerup', up);
    renderer.domElement.addEventListener('pointercancel', up);
    renderer.domElement.style.touchAction = 'none';
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - previous) / 1000); previous = now;
      if (root && !dragging && !reduce) root.rotation.y += 0.3 * dt;
      if (!reduce) for (const mat of glowing) mat.emissiveIntensity = 0.45 + 0.25 * Math.sin(now / 350);
      renderer.render(scene, camera);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      if (root) { root.getObjectByName('mejoras')?.removeFromParent(); undress?.(); release?.(root); }
      lit.dispose();
      renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
    };
  }, [highlight.join('|'), accent, project, current]);
  return <div ref={hostRef} className={className ?? m.decisionImage} role="img" aria-label={label} data-part-viewer={highlight.join(' ')} />;
}
