import type { PlanProject as Project } from './index'

/** Square centre in cm from the top-left corner. Half-centimetres are exact. */
export type RoutePoint = { x: number; y: number }
export type RouteResult = {
  status: 'found' | 'blocked-start' | 'blocked-end' | 'blocked-both' | 'no-path' | 'too-wide'
  clearanceCm: number
  start: RoutePoint
  end: RoutePoint
  /** One orthogonal witness, not necessarily the shortest path in centimetres. */
  points: RoutePoint[]
  lengthCm: number
}

/**
 * Axis-aligned square, no turning radius. Wall/obstacle contact is allowed;
 * positive-area overlap is not. The default journey goes from the lower-left
 * corner to the upper-right. Caller validates project geometry and item cap.
 */
export function squareRoute(
  {room, items}: Project,
  clearanceCm: number,
  start?: RoutePoint,
  end?: RoutePoint,
): RouteResult {
  if (!Number.isSafeInteger(clearanceCm) || clearanceCm < 1) throw new RangeError('Invalid square width')
  const h = clearanceCm / 2
  const dx = Math.min(h, room.width / 2), dy = Math.min(h, room.depth / 2)
  const a = start ?? { x: dx, y: room.depth - dy }
  const b = end ?? { x: room.width - dx, y: dy }
  for (const p of [a,b]) {
    if (![p.x,p.y].every(v => typeof v === 'number' && Number.isSafeInteger(2 * v))) {
      throw new RangeError('Route coordinates must be in half centimetres')
    }
  }
  const result: RouteResult = {
    status: 'no-path', clearanceCm, start: {...a}, end: {...b}, points: [], lengthCm: 0,
  }
  if (room.width < clearanceCm || room.depth < clearanceCm) return {...result, status:'too-wide'}

  // Moving a square is equivalent to moving its centre among open, expanded
  // rectangles, inside an inset, closed room. Rectangles may overlap.
  const right = room.width - h, bottom = room.depth - h
  const boxes = items.map(i => ({ l:i.x-h, r:i.x+i.width+h, t:i.y-h, b:i.y+i.depth+h }))
  const blocked = ({x,y}: RoutePoint) => x<h || x>right || y<h || y>bottom ||
    boxes.some(box => box.l<x && x<box.r && box.t<y && y<box.b)
  const badA = blocked(a), badB = blocked(b)
  if (badA || badB) return {...result, status:badA && badB ? 'blocked-both' : badA ? 'blocked-start' : 'blocked-end'}

  // The Cartesian grid contains every boundary, so the interior of an open
  // cell is either entirely free or entirely occupied. Any path in a free
  // cell can be pushed onto its sides. Unlike sampling every 10 cm, this
  // retains narrow and exact-fit passages, even between overlapping boxes.
  const axis = (limit:number, u:number, v:number, edges:number[]) =>
    [...new Set([h,limit,u,v,...edges.filter(x => x>h && x<limit)])].sort((x,y) => x-y)
  const xs = axis(right,a.x,b.x,boxes.flatMap(box => [box.l,box.r]))
  const ys = axis(bottom,a.y,b.y,boxes.flatMap(box => [box.t,box.b]))
  const w = xs.length, n = w * ys.length // At most (2 × 256 + 4)² vertices.
  const across = new Uint8Array(n), down = new Uint8Array(n)
  for (const box of boxes) {
    // Mark edges, not just vertices: a thin obstacle may span the entire
    // open segment between two legal boundary points. [l,r), [t,b) are
    // indices of nodes strictly inside the rectangle on each axis.
    const l = box.l < h ? 0 : xs.indexOf(box.l) + 1
    const r = box.r > right ? w : xs.indexOf(box.r)
    const t = box.t < h ? 0 : ys.indexOf(box.t) + 1
    const b = box.b > bottom ? ys.length : ys.indexOf(box.b)
    for (let row=t; row<b; row++) across.fill(1, row*w + Math.max(0,l-1), row*w + r)
    for (let row=Math.max(0,t-1); row<b; row++) down.fill(1, row*w + l, row*w + r)
  }

  const id = ({x,y}: RoutePoint) => ys.indexOf(y) * w + xs.indexOf(x)
  const first=id(a), last=id(b)
  const queue=new Int32Array(n), prev=new Int32Array(n).fill(-1)
  let read=0, write=0
  function visit(next:number, from:number) {
    if (prev[next] !== -1) return
    prev[next]=from
    queue[write++]=next
  }
  visit(first,first)
  while (read<write && prev[last]===-1) {
    const here=queue[read++]!, col=here%w
    if (col+1<w && !across[here]) visit(here+1,here)
    if (here>=w && !down[here-w]) visit(here-w,here)
    if (col>0 && !across[here-1]) visit(here-1,here)
    if (here+w<n && !down[here]) visit(here+w,here)
  }
  if (prev[last]===-1) return result

  // Discard collinear intermediate points; the UI only needs each turn.
  result.status='found'
  let direction=0
  for (let i=last; ; i=prev[i]!) {
    const step=i-prev[i]!
    if (step!==direction || i===first) {
      const point = { x:xs[i%w]!, y:ys[Math.floor(i/w)]! }
      const next = result.points.at(-1)
      if (next) result.lengthCm+=Math.abs(next.x-point.x)+Math.abs(next.y-point.y)
      result.points.push(point)
    }
    if (i===first) break
    direction=step
  }
  result.points.reverse()
  return result
}
