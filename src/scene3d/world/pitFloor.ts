/**
 * [MC] La planta del edificio de boxes, en triángulos (x, alto, y) a la altura de su suelo. Se le da al terreno como algo pintado
 * encima: donde la ladera subía por dentro de los garajes (Austin), la malla se baja lo justo.
 */
type Pt = { x: number; y: number };

export function pitFloor(building: { points: Pt[]; depth: number; front: number } | null | undefined, ground: (x: number, y: number) => number): number[] {
  const p = building?.points ?? [], out: number[] = [];
  if (!building || p.length < 2) return out;
  const half = building.depth / 2;
  const edge = p.map((q, i) => {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / l * building.front, ny = (b.x - a.x) / l * building.front;
    const front = [q.x + nx * half, q.y + ny * half], back = [q.x - nx * half, q.y - ny * half], z = ground(front[0], front[1]) + 0.02;
    return { front: [front[0], z, front[1]], back: [back[0], z, back[1]] };
  });
  for (let i = 1; i < edge.length; i++) { const a = edge[i - 1], b = edge[i]; out.push(...a.front, ...b.front, ...a.back, ...a.back, ...b.front, ...b.back); }
  return out;
}
