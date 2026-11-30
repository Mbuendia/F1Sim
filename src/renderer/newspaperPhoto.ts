/**
 * [MD21, 30/11/2026] La foto de portada de El Pit Diario: tu coche (el modelo de siempre, con tu livery) de tres cuartos
 * en un plató oscuro, como la maqueta del periódico. Se hace una vez por livery y se guarda mientras dura la partida.
 */
import * as THREE from 'three';
import { dressCar, loadCarModel } from './modelScene';
import type { SceneCar } from './challengeScene3d';

const cache = new Map<string, Promise<string>>();
const WIDTH = 900, HEIGHT = 470;

export function renderNewsPhoto(base: string, car: SceneCar): Promise<string> {
  const key = JSON.stringify(car);
  let job = cache.get(key);
  if (!job) {
    job = shoot(base, car);
    cache.set(key, job);
    job.catch(() => cache.delete(key));
  }
  return job;
}

async function shoot(base: string, car: SceneCar): Promise<string> {
  const gltf = await loadCarModel(base, car.year);
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  try {
    renderer.setPixelRatio(1);
    renderer.setSize(WIDTH, HEIGHT, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#1c1c1f');
    scene.fog = new THREE.Fog('#1c1c1f', 7, 16);
    const root = gltf.scene;
    const release = dressCar(root, car.livery, car.number, '#1a1a1a');
    scene.add(root);
    // Suelo brillante del plató, luz principal, recorte rojo y relleno frío.
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: '#2a2a2e', roughness: 0.55, metalness: 0.2 }));
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);
    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x101010, 0.9));
    const key = new THREE.SpotLight(0xfff4e6, 60, 0, 0.6, 0.5, 1.4);
    key.position.set(3, 5, 4);
    scene.add(key, key.target);
    // El recorte rojo, alto y detrás: dibuja el borde del coche sin dejar una mancha en el suelo.
    const rim = new THREE.SpotLight(0xe10600, 16, 0, 0.32, 0.5, 1.4);
    rim.position.set(-2.5, 4.5, -4.5);
    rim.target.position.set(0, 0.6, 0);
    scene.add(rim, rim.target);
    const box = new THREE.Box3().setFromObject(root);
    const center = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const camera = new THREE.PerspectiveCamera(30, WIDTH / HEIGHT, 0.1, 60);
    const distance = Math.max(size.x, size.z) * 1.55;
    camera.position.set(center.x + distance * 0.62, center.y + size.y * 1.6, center.z + distance * 0.78);
    camera.lookAt(center.x, center.y + size.y * 0.1, center.z);
    renderer.render(scene, camera);
    const url = canvas.toDataURL('image/jpeg', 0.86);
    release();
    floor.geometry.dispose();
    (floor.material as THREE.Material).dispose();
    return url;
  } finally {
    renderer.dispose();
    renderer.forceContextLoss();
  }
}
