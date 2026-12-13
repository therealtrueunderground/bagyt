import type { PlanProject as Project } from '@bagyt/project-domain';

type Room = Project['room'];
type Item = Project['items'][number];
export type Point = { x: number; y: number };
export type View = { left: number; top: number; scale: number };

/** Focus is a room coordinate in cm. All projections and hit tests use CSS px, never DPR. */
export function viewOf(room: Room, width: number, height: number, zoom = 100, focus?: Point): View {
  const margin = Math.max(0, Math.min(43, width * 0.12, height * 0.12));
  const fit = Math.max(0, Math.min(
    (width - 2 * margin) / room.width,
    (height - 2 * margin) / room.depth
  ));
  const scale = fit * (zoom / 100);
  function axis(size: number, span: number, center = span / 2) {
    // Keep a fully visible axis centred; otherwise pan just far enough to see its dimensions.
    if (zoom === 100 || span * scale <= size - 2 * margin || !Number.isFinite(center)) {
      return (size - span * scale) / 2;
    }
    return Math.min(margin, Math.max(size - margin - span * scale, size / 2 - center * scale));
  }
  return { scale, left: axis(width, room.width, focus?.x), top: axis(height, room.depth, focus?.y) };
}

/** Avoid unbounded backing buffers on ultra-wide or high density displays. */
export function pixels(width: number, height: number, density: number) {
  if (!(width > 0 && height > 0 && Number.isFinite(width + height))) return null;
  const ratio = Math.min(Number.isFinite(density) && density > 0 ? density : 1, 2.5,
    4096 / width, 4096 / height, Math.sqrt(4_000_000 / (width * height)));
  return {
    width: Math.max(1, Math.floor(width * ratio)),
    height: Math.max(1, Math.floor(height * ratio))
  };
}

export function footprint(item: Item, view: View) {
  return {
    x: view.left + item.x * view.scale,
    y: view.top + item.y * view.scale,
    width: item.width * view.scale,
    height: item.depth * view.scale
  };
}

/** Actual hits outrank expanded touch targets. Tie-break in reverse paint order. */
export function pick(items: readonly Item[], view: View, point: Point, touch: boolean) {
  if (!(view.scale > 0) || !Number.isFinite(point.x + point.y)) return null;
  let candidate: Item | null = null;
  let nearest = Infinity;
  for (let i = items.length - 1; i >= 0; --i) {
    const item = items[i]!;
    const { x, y, width, height } = footprint(item, view);
    const dx = Math.max(0, x - point.x, point.x - x - width);
    const dy = Math.max(0, y - point.y, point.y - y - height);
    if (dx === 0 && dy === 0) return item;
    if (!touch || dx > Math.max(0, 22 - width / 2) || dy > Math.max(0, 22 - height / 2)) continue;
    const distance = dx * dx + dy * dy;
    if (distance < nearest) {
      candidate = item;
      nearest = distance;
    }
  }
  return candidate;
}

export type Placement = 'grid' | 'unit' | 'edges';
type Edges = { x: number[]; y: number[] };
type Snapping = 'grid' | 'unit' | Edges;
export type Guides = { guideX?: number; guideY?: number; wallX?: number; wallY?: number };

/** Flag a push past the wall even if clamping leaves a stationary object.
 * Mere edge contact, subpixel jitter and grid alignment aren't violations. */
export function wallGuides(room: Room, item: Item, view: View, start: Point, cursor: Point): Guides {
  const dx = cursor.x - start.x, dy = cursor.y - start.y;
  const guides: Guides = {};
  if (!(view.scale > 0) || !Number.isFinite(dx + dy)) return guides;
  if (dx < -item.x * view.scale - 3) guides.wallX = 0;
  if (dx > (room.width - item.x - item.width) * view.scale + 3) guides.wallX = room.width;
  if (dy < -item.y * view.scale - 3) guides.wallY = 0;
  if (dy > (room.depth - item.y - item.depth) * view.scale + 3) guides.wallY = room.depth;
  return guides;
}

/** Capture visible reference edges once. Camera/room/document changes cancel the drag. */
export function referenceEdges(items: readonly Item[], moving: string, view: View,
  width: number, height: number): Edges {
  const edges: Edges = { x: [], y: [] };
  for (const other of items) {
    if (other.id === moving) continue;
    const box = footprint(other, view);
    const right = box.x + box.width, bottom = box.y + box.height;
    if (box.x > width || box.y > height || right < 0 || bottom < 0) continue;
    if (box.x >= 0) edges.x.push(other.x);
    if (right <= width) edges.x.push(other.x + other.width);
    if (box.y >= 0) edges.y.push(other.y);
    if (bottom <= height) edges.y.push(other.y + other.depth);
  }
  return edges;
}

function snap(origin: number, delta: number, span: number, extent: number,
  scale: number, constraint: 1 | 5 | number[]): { pos: number; guide?: number } {
  const step = typeof constraint === 'number' ? constraint : 1;
  // Preserve a manually set, off-grid coordinate along the untouched axis.
  if (Math.abs(delta) < step / 2) return { pos: origin };
  const value = origin + delta;
  const bound = extent - span;
  if (value >= bound || value <= 0) return { pos: value >= bound ? bound : 0 };
  let pos = Math.min(bound, Math.round(value / step) * step);
  if (typeof constraint === 'number') return { pos };

  // Zoom-independent attraction, capped in physical units for very large plans.
  let best = Math.min(20, 8 / scale);
  let guide: number | undefined;
  for (const target of constraint) {
    for (const candidate of [target, target - span]) {
      const distance = Math.abs(candidate - value);
      if (candidate < 0 || candidate > bound || distance > best) continue;
      if (distance === best && guide !== undefined && target >= guide) continue;
      best = distance;
      pos = candidate;
      guide = target;
    }
  }
  return { pos, guide };
}

/** Move from the original press, never compound frame-by-frame rounding errors. */
export function proposal(room: Room, item: Item, view: View, start: Point, cursor: Point,
  snapping: Snapping = 'grid'): (Point & Guides) | null {
  const dx = cursor.x - start.x;
  const dy = cursor.y - start.y;
  if (!Number.isFinite(dx + dy) || !(view.scale > 0) || dx * dx + dy * dy < 9) return null;
  const refs = snapping === 'grid' ? 5 : snapping === 'unit' ? 1 : snapping;
  const x = snap(item.x, dx / view.scale, item.width, room.width, view.scale,
    typeof refs === 'number' ? refs : refs.x);
  const y = snap(item.y, dy / view.scale, item.depth, room.depth, view.scale,
    typeof refs === 'number' ? refs : refs.y);
  if (x.pos === item.x && y.pos === item.y) return null;
  const next: Point & Guides = { x: x.pos, y: y.pos };
  if (x.guide !== undefined) next.guideX = x.guide;
  if (y.guide !== undefined) next.guideY = y.guide;
  return next;
}
