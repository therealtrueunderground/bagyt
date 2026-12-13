import type { PlanObject as Item, PlanProject as Project, RouteResult } from '@bagyt/project-domain';
import { floorIntersection, planRugs } from '@bagyt/project-domain';
import { footprint, type Guides, type View } from './geometry';
import { furniture } from './materials';

type Ink = CanvasRenderingContext2D;
const ink = '#20263d';
const pine = '#225950';

function dimension(g: Ink, span: number, cm: number) {
  const text = cm + ' см';
  const pad = g.measureText(text).width / 2 + 6;
  if (span < pad * 2 + 8) return;
  g.strokeStyle = '#465062';
  g.lineWidth = 1;
  g.beginPath();
  for (const edge of [0, span]) {
    g.moveTo(edge, -4);
    g.lineTo(edge, 4);
    g.moveTo(edge, 0);
    g.lineTo(span / 2 + (edge ? pad : -pad), 0);
  }
  g.stroke();
  g.fillStyle = ink;
  g.fillText(text, span / 2, 0);
}

function room(g: Ink, view: View, project: Project, workbench: boolean, edge: number) {
  const { left, top, scale } = view;
  const w = project.room.width * scale;
  const h = project.room.depth * scale;
  g.save();
  g.translate(left, top);
  g.save();
  g.translate(0, -21);
  dimension(g, w, project.room.width);
  g.restore();
  g.save();
  g.translate(-21, h);
  g.rotate(-Math.PI / 2);
  dimension(g, h, project.room.depth);
  g.restore();
  g.fillStyle = '#59473621';
  g.fillRect(-1, 3, w + 10, h + 10);
  g.fillStyle = '#353d4f';
  g.fillRect(-5, -5, w + 10, h + 10);
  g.strokeStyle = '#e4d8bb';
  g.lineWidth = 1;
  g.strokeRect(-2, -2, w + 4, h + 4);
  g.save();
  g.beginPath();
  g.rect(0, 0, w, h);
  g.clip();
  const floor = g.createLinearGradient(0, 0, w, h);
  floor.addColorStop(0, workbench ? '#dbe6fb' : '#ede1cb');
  floor.addColorStop(.55, workbench ? '#f1f6ff' : '#faefd9');
  floor.addColorStop(1, workbench ? '#ccd9ef' : '#e5d2b1');
  g.fillStyle = floor;
  g.fillRect(0, 0, w, h);
  // Staggered floorboards are decorative, independent of the measurement grid.
  const board = Math.max(10, h / 22);
  for (let n = 0; n < 22; ++n) {
    const y = n * board;
    g.fillStyle = n % 3 === 0 ? '#b7925b0d' : '#fff5e22a';
    g.fillRect(0, y, w, board);
    g.fillStyle = '#78522f14';
    g.fillRect(0, y, w, .8);
    for (let x = (n * 3 % 7) * board; x < w; x += board * 9) g.fillRect(x, y, .8, board);
  }
  g.save();
  g.transform(1, 0, -.42, 1, 0, 0);
  const light = g.createLinearGradient(0, 0, 0, h);
  light.addColorStop(0, '#fffcf2bc');
  light.addColorStop(1, '#fffcf203');
  g.fillStyle = light;
  for (const x of [.12, .31, .5]) g.fillRect(w * x, 0, w * .17, h);
  g.restore();
  const grid = Math.max(1, Math.ceil(24 / (100 * scale))) * 100 * scale;
  g.beginPath();
  for (let x = grid; x < w; x += grid) { g.moveTo(x, 0); g.lineTo(x, h); }
  for (let y = grid; y < h; y += grid) { g.moveTo(0, y); g.lineTo(w, y); }
  g.setLineDash([2, 4]);
  g.strokeStyle = '#243c4840';
  g.stroke();
  g.restore();
  // Highlight only the unoccupied strip. This is not a pathfinding guarantee.
  if (project.items.length) {
    const x = edge * scale;
    g.fillStyle = '#28725b20';
    g.fillRect(x, 0, w - x, h);
    g.strokeStyle = '#2259509e';
    g.setLineDash([4, 4]);
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, h);
    g.stroke();
    g.setLineDash([]);
    g.translate(x, h + 24);
    dimension(g, w - x, project.room.width - edge);
  }
  g.restore();
}

function alignment(g: Ink, view: View, guides: Guides, room: Project['room']) {
  if (guides.guideX === undefined && guides.guideY === undefined) return;
  g.save();
  g.beginPath();
  if (guides.guideX !== undefined) {
    const x = view.left + guides.guideX * view.scale;
    g.moveTo(x, view.top);
    g.lineTo(x, view.top + room.depth * view.scale);
  }
  if (guides.guideY !== undefined) {
    const y = view.top + guides.guideY * view.scale;
    g.moveTo(view.left, y);
    g.lineTo(view.left + room.width * view.scale, y);
  }
  g.strokeStyle = '#fff';
  g.lineWidth = 3;
  g.stroke();
  g.strokeStyle = '#214dcc';
  g.lineWidth = 1.6;
  g.setLineDash([8, 3]);
  g.stroke();
  g.restore();
}

/** Mark shared floor, not a whole piece of furniture. The cross and white
 * outline keep the warning legible on wood, dark plants and narrow contacts. */
function intersections(g: Ink, view: View, project: Project, focused: Item | undefined,
  pairs: readonly [string,string][]) {
  if (!focused && !pairs.length) return;
  let remaining = 64; // Dense imports can have 32,640 pairs; prioritise the selection.
  g.save();
  g.beginPath();
  function mark(a: Item, b: Item) {
    const box = floorIntersection(a,b);
    if (!box) return;
    const x = view.left + box.x * view.scale, y = view.top + box.y * view.scale;
    const w = box.width * view.scale, h = box.depth * view.scale;
    g.rect(x,y,w,h);
    g.moveTo(x,y); g.lineTo(x+w,y+h);
    g.moveTo(x+w,y); g.lineTo(x,y+h);
    remaining--;
  }
  // The moving footprint supersedes its old position, including on the first
  // drag frame before the analysis worker has responded.
  if (focused && focused.kind !== 'rug') for (const other of project.items) {
    if (other.id !== focused.id) mark(focused, other);
    if (!remaining) break;
  }
  if (remaining && pairs.length) {
    const items = new Map(project.items.map(item => [item.id,item]));
    for (const [a,b] of pairs) {
      if (a === focused?.id || b === focused?.id) continue;
      mark(items.get(a)!,items.get(b)!);
      if (!remaining) break;
    }
  }
  if (remaining < 64) {
    g.fillStyle = '#c5334844'; g.fill();
    g.strokeStyle = '#fffaf4'; g.lineWidth = 4; g.stroke();
    g.strokeStyle = '#a32036'; g.lineWidth = 2; g.stroke();
  }
  g.restore();
}

function wallStop(g: Ink, view: View, item: Item & Guides) {
  if (item.wallX === undefined && item.wallY === undefined) return;
  const { x, y, width, height } = footprint(item,view);
  g.save();
  g.beginPath();
  if (item.wallX !== undefined) {
    const edge = view.left + item.wallX * view.scale;
    g.moveTo(edge,y); g.lineTo(edge,y+height);
  }
  if (item.wallY !== undefined) {
    const edge = view.top + item.wallY * view.scale;
    g.moveTo(x,edge); g.lineTo(x+width,edge);
  }
  g.strokeStyle = '#fffaf4'; g.lineWidth = 7; g.stroke();
  g.strokeStyle = '#a32036'; g.lineWidth = 4; g.stroke();
  g.restore();
}

function selection(g: Ink, view: View, item: Item, moving: boolean, viewport: number, height: number) {
  const { x, y, width: w, height: h } = footprint(item, view);
  g.save();
  g.strokeStyle = '#fffdf4';
  g.lineWidth = 4;
  g.strokeRect(x - 4, y - 4, w + 8, h + 8);
  g.lineWidth = 2;
  g.strokeStyle = pine;
  g.strokeRect(x - 4, y - 4, w + 8, h + 8);
  for (const a of [x - 4, x + w + 4]) {
    for (const b of [y - 4, y + h + 4]) {
      g.fillStyle = pine;
      g.fillRect(a - 3, b - 3, 6, 6);
    }
  }
  if (moving) {
    const position = item.x + ', ' + item.y + ' см';
    const details = position + '  ·  ' + item.width + ' × ' + item.depth + ' см';
    const text = g.measureText(details).width + 20 <= viewport ? details : position;
    const width = g.measureText(text).width + 16;
    const mid = Math.min(Math.max(width/2, x + w/2), viewport - width/2);
    const top = Math.min(Math.max(2, y - 32), height - 23);
    g.fillStyle = ink;
    g.beginPath();
    g.roundRect(mid - width/2, top, width, 21, 5);
    g.fill();
    g.fillStyle = '#fffdf4';
    g.fillText(text, mid, top + 11);
  }
  g.restore();
}

function paintRoute(g: Ink, view: View, route: RouteResult) {
 const {left,top,scale}=view;
 const color='#145b67';
 g.save();
 if(route.status==='found'&&route.points.length){
  g.lineJoin='round';g.lineCap='round';
  g.beginPath();
  const start=route.points[0]!;
  g.moveTo(left+start.x*scale,top+start.y*scale);
  for(const point of route.points.slice(1))g.lineTo(left+point.x*scale,top+point.y*scale);
  g.lineWidth=7;g.strokeStyle='#fffdf4';g.stroke();
  g.lineWidth=3;g.strokeStyle=color;g.setLineDash([7,5]);g.stroke();
  g.setLineDash([]);
 }
 for(const [index,p] of [route.start,route.end].entries()){
  const x=left+p.x*scale,y=top+p.y*scale;
  g.beginPath();g.arc(x,y,10,0,2*Math.PI);
  g.fillStyle=route.status==='blocked-both'||route.status===(index===0?'blocked-start':'blocked-end')?'#962f3f':color;
  g.strokeStyle='#fffdf4';g.lineWidth=2;g.fill();g.stroke();
  g.fillStyle='#fffdf4';g.fillText(index===0?'A':'B',x,y);
 }
 g.restore();
}

function paintBackground(g: Ink, width: number, height: number, view: View,
  project: Project, omitted: string | null, workbench: boolean, edge: number, preview?: Item | null) {
  g.fillStyle = workbench ? '#a9b9d4' : '#f4efe4';
  g.fillRect(0, 0, width, height);
  g.fillStyle = '#303a4b23';
  for (let y = 9; y < height; y += 17) {
    for (let x = 9; x < width; x += 17) g.fillRect(x, y, 1.3, 1.3);
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '600 12px system-ui,sans-serif';
  room(g, view, project, workbench, edge);
  // Floor coverings stay under the obstacles even in a drag preview.
  for (const rug of planRugs(project) ?? []) {
    furniture(g, view, rug.id === preview?.id ? preview : rug, false);
  }
  for (const item of project.items) {
    if (item.id !== omitted) furniture(g, view, item.id === preview?.id ? preview : item, false);
  }
}

type DragLayer = {canvas:HTMLCanvasElement; project:Project; view:View; workbench:boolean; id:string};
const dragLayers = new WeakMap<Ink,DragLayer>();

export function paint(g: Ink, width: number, height: number, view: View,
  project: Project, selected: string | null, preview: (Item & Guides) | null, route?: RouteResult | null,
  workbench=false, overlaps: readonly [string,string][] = []) {
  g.save();
  const pixels = g.canvas;
  g.setTransform(pixels.width / width, 0, 0, pixels.height / height, 0, 0);
  const focused = preview?.id === selected ? preview : project.items.find(item => item.id === selected)
    ?? (selected && planRugs(project)?.find(rug => rug.id === selected) || undefined);
  let edge = 0;
  let stableEdge = 0;
  for (const item of project.items) {
    const shown = item.id === preview?.id ? preview : item;
    edge = Math.max(edge,shown.x + shown.width);
    stableEdge = Math.max(stableEdge,item.x + item.width);
  }
  // Above the measured 60-object case, repaint only the moving object on
  // dense scenes. Avoid an extra buffer at idle or above ≈12 MiB uncompressed.
  // The right-strip overlay lives under the objects; never cache a stale preview.
  if (preview && preview.kind !== 'rug' && focused === preview && edge === stableEdge &&
      project.items.length >= 96 && pixels.width * pixels.height <= 3_000_000) {
    let layer = dragLayers.get(g);
    if (layer?.project !== project || layer.view !== view || layer.id !== preview.id ||
        layer.workbench !== workbench || layer.canvas.width !== pixels.width ||
        layer.canvas.height !== pixels.height || layer.canvas.getContext('2d')?.isContextLost?.()) {
      dragLayers.delete(g);
      const canvas = pixels.ownerDocument.createElement('canvas');
      canvas.width = pixels.width;
      canvas.height = pixels.height;
      const ctx = canvas.getContext('2d',{alpha:false});
      if (ctx && !ctx.isContextLost?.()) {
        ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
        paintBackground(ctx,width,height,view,project,preview.id,workbench,edge);
        layer = {canvas,project,view,workbench,id:preview.id};
        dragLayers.set(g,layer);
      } else layer = undefined;
    }
    if (layer) {
      // Copy at an integer pixel ratio without resampling the static board.
      g.setTransform(1,0,0,1,0,0);
      g.drawImage(layer.canvas,0,0);
      g.setTransform(pixels.width / width, 0, 0, pixels.height / height, 0, 0);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '600 12px system-ui,sans-serif';
    } else paintBackground(g,width,height,view,project,selected,workbench,edge);
  } else {
    dragLayers.delete(g);
    paintBackground(g,width,height,view,project,selected,workbench,edge,preview);
  }
  if (focused && focused.kind !== 'rug') furniture(g, view, focused, !!preview);
  if (preview) alignment(g, view, preview, project.room);
  intersections(g,view,project,focused,overlaps);
  if (focused) selection(g, view, focused, !!preview, width, height);
  if (preview) wallStop(g,view,preview);
  if(route&&route.status!=='too-wide')paintRoute(g,view,route);
  g.restore();
}
