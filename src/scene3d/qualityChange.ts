/**
 * [PF4] Cambiar de calidad en plena carrera sin parar la pantalla. Si cambian las sombras, las luces o el lienzo en el que
 * se pinta, casi todos los materiales necesitan otro programa de la tarjeta gráfica. three.js los crea al dibujarlos, y así
 * se compilan de uno en uno con la pantalla parada (de 1 a 5 s). Aquí se preparan antes, en segundo plano y un paso por
 * fotograma, mientras la carrera se sigue pintando como estaba.
 */
import * as THREE from 'three';

/** Lo que decide los programas: las luces encendidas, si hay sombras y dónde se pinta (null: directamente en la pantalla). */
export interface Look { lights: THREE.Light[]; shadows: boolean; target: THREE.WebGLRenderTarget | null }

/** Programas compilándose a la vez, como mucho: con todos de golpe el procesador se satura y la carrera da tirones de 0,8 s. */
const AT_ONCE = 2;
/** Tiempo de cada fotograma para repasar materiales y encargar programas (ms). */
const SLICE_MS = 3;

interface Program { usedTimes: number; isReady(): boolean }
/** Un material, un objeto que lo lleva y la cara que se pinta. `kind`: lo que cambia el programa sin ser del material. */
interface Piece { mesh: THREE.Mesh; material: THREE.Material; side: THREE.Side; kind: string }

/** Los transparentes de doble cara se pintan en dos veces, cada cara con su programa. */
const sidesOf = (m: THREE.Material): THREE.Side[] => (m.transparent && m.side === THREE.DoubleSide && !m.forceSinglePass ? [THREE.BackSide, THREE.FrontSide] : [m.side]);

/** Prepara `scene` para pintarse con el aspecto `next`: un paso por llamada, y al terminar no queda nada por compilar. */
export function* prepareLook(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, next: Look): Generator<void, void> {
  const stage = new THREE.Scene(), seen = new Set<string>(), known = new Set<THREE.Material>();
  stage.matrixWorldAutoUpdate = false;
  stage.children = next.lights;
  let compiling: { piece: Piece; program: Program }[] = [];

  /** El programa que usa un material. Si no se ha pintado nunca, su clase: los coches de cerca son 2.700 materiales de 30 clases. */
  const programOf = (m: THREE.Material) => (renderer.properties.get(m) as { currentProgram?: { id: number } }).currentProgram?.id ?? [m.type, m.name || m.uuid, m.customProgramCacheKey()].join();

  /** Lo que hay que preparar de un objeto: nada si otro con el mismo programa ya ha pasado, porque encontrará hecho el nuevo. */
  const piecesOf = (mesh: THREE.Mesh): Piece[] => {
    const { type, isInstancedMesh, instanceColor, isSkinnedMesh } = mesh as unknown as THREE.InstancedMesh & THREE.SkinnedMesh, pieces: Piece[] = [];
    for (const material of [mesh.material].flat()) {
      known.add(material);
      for (const side of sidesOf(material)) {
        const kind = [side, material.toneMapped, type, isInstancedMesh, Boolean(instanceColor), isSkinnedMesh].join(), id = programOf(material) + kind;
        if (!seen.has(id)) pieces.push({ mesh, material, side, kind });
        seen.add(id);
      }
    }
    return pieces;
  };

  /** Hace `work` con la pieza suelta y como si el aspecto nuevo ya estuviera puesto; después, todo vuelve a su sitio. */
  const asNext = ({ mesh, material, side }: Piece, work: () => void) => {
    const { shadowMap } = renderer, was = { material: mesh.material, children: mesh.children, side: material.side, enabled: shadowMap.enabled, autoUpdate: shadowMap.autoUpdate };
    // Con needsUpdate, three.js vuelve a elegir programa al dibujar. Sin él, seguiría pintando con el nuevo a medio compilar.
    const turn = (to: THREE.Side) => { material.side = to; material.needsUpdate = true; };
    stage.fog = scene.fog; stage.environment = scene.environment;
    mesh.material = material; mesh.children = []; turn(side);
    shadowMap.enabled = next.shadows; shadowMap.autoUpdate = false;
    renderer.setRenderTarget(next.target);
    try { work(); } finally {
      renderer.setRenderTarget(null);
      shadowMap.enabled = was.enabled; shadowMap.autoUpdate = was.autoUpdate;
      mesh.material = was.material; mesh.children = was.children; turn(was.side);
    }
  };

  /** Encarga el programa de una pieza, si no existe ya. */
  const order = (piece: Piece) => {
    const programs = renderer.info.programs as unknown as Program[], before = programs.length;
    asNext(piece, () => renderer.compile(piece.mesh, camera, stage));
    seen.add(programOf(piece.material) + piece.kind);
    for (const program of programs.slice(before)) compiling.push({ piece, program });
  };

  /** El primer dibujo con un programa también cuesta: se hace en un punto de la esquina, que el fotograma tapa enseguida. */
  const firstDraw = (piece: Piece) => asNext(piece, () => {
    const { mesh } = piece, { visible, frustumCulled, layers } = mesh, { autoClear } = renderer;
    mesh.visible = true; mesh.frustumCulled = false; mesh.layers = camera.layers; renderer.autoClear = false;
    renderer.setScissor(0, 0, 1, 1); renderer.setScissorTest(true);
    stage.children = [...next.lights, mesh];
    try { renderer.render(stage, camera); } finally {
      stage.children = next.lights; renderer.setScissorTest(false);
      mesh.visible = visible; mesh.frustumCulled = frustumCulled; mesh.layers = layers; renderer.autoClear = autoClear;
    }
  });

  // Lo que aparece a medias se recoge en otra vuelta; tres como mucho, porque el nivel tiene que entrar.
  for (let turn = 0; turn < 3; turn++) {
    const meshes: THREE.Mesh[] = [], pieces: Piece[] = [];
    scene.traverse(o => { const mesh = o as THREE.Mesh; if (mesh.material && [mesh.material].flat().some(m => !known.has(m))) meshes.push(mesh); });
    while (meshes.length || pieces.length || compiling.length) {
      // Sin los que se han borrado a medias (un coche que se rehace): esos no terminan nunca.
      compiling = compiling.filter(c => c.program.usedTimes > 0);
      const done = compiling.find(c => c.program.isReady());
      if (done) { compiling = compiling.filter(c => c !== done); firstDraw(done.piece); }
      else for (const from = performance.now(); performance.now() - from < SLICE_MS;) {
        if (pieces.length && compiling.length < AT_ONCE) order(pieces.shift()!);
        else if (meshes.length) pieces.push(...piecesOf(meshes.pop()!));
        else break;
      }
      yield;
    }
  }
}
