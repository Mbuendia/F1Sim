/**
 * Lo que se acaba de cargar (el circuito entero, la gente del muro) no se pinta hasta que la tarjeta gráfica tiene listos sus
 * programas. Si se pinta antes, la página espera a cada uno: con el plan de carrera abierto eran parones de hasta 5 s. Se
 * preparan un poco por fotograma, con lo mismo que PF4 usa para cambiar de calidad (`prepareLook`), y mientras se ve el cielo.
 */
import * as THREE from 'three';
import { prepareLook, type Look } from './qualityChange';

/** Programas a la vez durante la carga: todavía no hay carrera que mover. */
const AT_ONCE = 6;
/** Pase lo que pase, a los 20 s se enseña (lo que falte se prepara al pintarlo, como antes). */
const LIMIT_MS = 20000;

interface Hidden { root: THREE.Object3D; held: boolean; steps: Generator<void, void> | null; lit: string; since: number; waiting: (() => void)[] }

export class Veil {
  private list: Hidden[] = [];
  constructor(private renderer: THREE.WebGLRenderer, private scene: THREE.Scene, private camera: THREE.Camera) {}

  /** Tapa algo. Con `held`, no empieza a prepararse hasta `release()`: aún se está cargando. */
  cover(root: THREE.Object3D, held = false): void {
    if (!this.covers(root)) this.list.push({ root, held, steps: null, lit: '', since: performance.now(), waiting: [] });
  }
  covers(root: THREE.Object3D): boolean { return this.list.some(h => h.root === root); }
  /** Ya está cargado: se prepara y, cuando se ve, se cumple la promesa. */
  release(root: THREE.Object3D): Promise<void> {
    const item = this.list.find(h => h.root === root);
    if (!item) return Promise.resolve();
    if (item.held) { item.held = false; item.since = performance.now(); }
    return new Promise(resolve => { item.waiting.push(resolve); });
  }
  /** Un paso, justo antes de pintar. Esconde lo que falta solo durante ese fotograma: lo que devuelve lo deja como estaba. */
  frame(look: () => Look, lit: string): () => void {
    const next = this.list.find(h => !h.held);
    if (next) {
      // Si a medias anochece o se encienden más farolas, se empieza otra vez.
      if (!next.steps || next.lit !== lit) { next.lit = lit; next.steps = prepareLook(this.renderer, this.scene, this.camera, { ...look(), root: next.root, atOnce: AT_ONCE }); }
      if (next.steps.next().done || performance.now() - next.since > LIMIT_MS) { this.list = this.list.filter(h => h !== next); for (const go of next.waiting) go(); }
    }
    const hidden = this.list.filter(h => h.root.visible);
    for (const h of hidden) h.root.visible = false;
    return () => { for (const h of hidden) h.root.visible = true; };
  }
  /** La escena se destruye: nadie se queda esperando. */
  clear(): void { for (const h of this.list) for (const go of h.waiting) go(); this.list = []; }
}
