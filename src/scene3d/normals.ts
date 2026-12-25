import type { BufferAttribute, BufferGeometry } from 'three';

/**
 * [RV2] Normales de una malla, sin huecos. Un triángulo sin superficie las deja a cero, el sombreado saca de ahí un valor que no es
 * un número y de noche el resplandor lo reparte por toda la imagen: la pantalla se quedaba negra al pasar por ese punto. Esos
 * vértices miran hacia arriba.
 */
export function solidNormals(geometry: BufferGeometry): void {
  geometry.computeVertexNormals();
  const n = geometry.attributes.normal as BufferAttribute | undefined;
  if (n) for (let i = 0; i < n.count; i++) if (!(Math.abs(n.getX(i)) + Math.abs(n.getY(i)) + Math.abs(n.getZ(i)) > 0.01)) n.setXYZ(i, 0, 1, 0);
}
