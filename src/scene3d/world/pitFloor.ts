/**
 * [MC] La planta del edificio de boxes, en triángulos (x, alto, y) a la altura de su suelo. Se le da al terreno como algo pintado
 * encima: donde la ladera subía por dentro de los garajes (Austin), la malla se baja lo justo.
 */
type Pt = { x: number; y: number };

/** Radio mínimo de la línea del edificio: medio edificio y esto (m). Con menos, los garajes se doblan sobre sí mismos por detrás. */
const BEND_M = 1.5;
/** La línea del edificio sin nudos ni esquinas: donde el carril gira más cerrado que el fondo del edificio, los puntos se amontonaban o iban y
 *  venían, y el garaje salía plegado. Se redondea solo ahí; al redondear, la fachada se aparta del carril. */
export function pitLine<T extends { points: Pt[]; depth: number }>(building: T): T {
  const p = building.points.map(q => ({ x: q.x, y: q.y })), least = building.depth / 2 + BEND_M; let moved = false;
  for (let turn = 0; turn < 4000; turn++) {
    const tight = new Set<number>();
    for (let i = 1; i + 1 < p.length; i++) {
      const a = p[i - 1], b = p[i], c = p[i + 1], ux = b.x - a.x, uy = b.y - a.y, vx = c.x - b.x, vy = c.y - b.y, bend = Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy));
      if (bend > 0.03 && bend * least > (Math.hypot(ux, uy) + Math.hypot(vx, vy)) / 2) for (let k = Math.max(1, i - 2); k <= Math.min(p.length - 2, i + 2); k++) tight.add(k);
    }
    if (!tight.size) break;
    const from = p.map(q => ({ ...q })); moved = true;
    for (const i of tight) { p[i].x += ((from[i - 1].x + from[i + 1].x) / 2 - from[i].x) * 0.6; p[i].y += ((from[i - 1].y + from[i + 1].y) / 2 - from[i].y) * 0.6; }
  }
  return moved ? { ...building, points: p } : building;
}
const within = (x: number, y: number, P: readonly Pt[]) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i].y > y) !== (P[j].y > y) && x < (P[j].x - P[i].x) * (y - P[i].y) / (P[j].y - P[i].y) + P[i].x) c = !c; return c; };
type Lane = { fastLane: readonly Pt[]; fastLaneWidth: number; serviceArea?: readonly Pt[] };
/** Metros de solera delante de cada garaje: hasta la zona de trabajo, el carril o, donde los dos se juntan, el borde de la pista; si por ahí no se llega, null. */
export function apron(pit: Lane, track: { points: readonly Pt[]; trackWidthMeters?: number }): (x: number, y: number, dx: number, dy: number) => number | null {
  const area = pit.serviceArea ?? [], roads = [{ path: pit.fastLane, half: pit.fastLaneWidth / 2 - 0.05 }, { path: [...track.points, track.points[0]], half: (track.trackWidthMeters || 12) / 2 }];
  return (x, y, dx, dy) => {
    const near = roads.flatMap(({ path, half }) => path.flatMap((q, i) => (i && Math.hypot(q.x - x, q.y - y) < APRON_M + 20 ? [{ a: path[i - 1], q, half }] : [])));
    for (let d = 0; d < APRON_M; d += 0.1) {
      const X = x + dx * d, Y = y + dy * d;
      if ((area.length > 2 && within(X, Y, area)) || near.some(({ a, q, half }) => { const ux = q.x - a.x, uy = q.y - a.y, t = Math.max(0, Math.min(1, ((X - a.x) * ux + (Y - a.y) * uy) / (ux * ux + uy * uy || 1))); return Math.hypot(a.x + ux * t - X, a.y + uy * t - Y) < half; })) return d;
    }
    return null;
  };
}
/** Lo más que se alarga la solera, y lo que mide donde el carril no queda delante (m). */
const APRON_M = 26;
export const APRON_FREE_M = 5;

export function pitFloor(building: { points: Pt[]; depth: number; front: number } | null | undefined, ground: (x: number, y: number) => number, reach: ReturnType<typeof apron> | null = null): number[] {
  const p = building ? pitLine(building).points : [], out: number[] = [];
  if (!building || p.length < 2) return out;
  const half = building.depth / 2;
  const edge = p.map((q, i) => {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / l * building.front, ny = (b.x - a.x) / l * building.front;
    const front = [q.x + nx * half, q.y + ny * half], back = [q.x - nx * half, q.y - ny * half], z = ground(front[0], front[1]) - 0.1;
    const far = reach ? (reach(front[0], front[1], nx, ny) ?? APRON_FREE_M) + 0.2 : 0, rows = Math.ceil(far / 1.5);
    return { front: [front[0], z, front[1]], back: [back[0], z, back[1]], out: Array.from({ length: rows + 1 }, (_, k) => { const x = front[0] + nx * far * k / Math.max(1, rows), y = front[1] + ny * far * k / Math.max(1, rows); return [x, ground(x, y) - 0.05, y]; }) };
  });
  for (let i = 1; i < edge.length; i++) { const a = edge[i - 1], b = edge[i]; out.push(...a.front, ...b.front, ...a.back, ...a.back, ...b.front, ...b.back);
    for (let k = 1; k < Math.max(a.out.length, b.out.length); k++) { const at = (e: typeof a, j: number) => e.out[Math.min(j, e.out.length - 1)]; out.push(...at(a, k - 1), ...at(b, k - 1), ...at(a, k), ...at(a, k), ...at(b, k - 1), ...at(b, k)); } }
  return out;
}
