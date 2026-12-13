import { planObjects, type PlanProject as Project, type PlanObject as Item, type RouteResult } from '@bagyt/project-domain';
import { pick, pixels, proposal, referenceEdges, viewOf, wallGuides, type Guides, type Placement, type Point } from './geometry';
import type { paint as drawPlan } from './draw';

export interface PlanCanvasProps {
  /** Immutable domain snapshot; any replacement cancels uncommitted movement. */
  project: Project;
  selected: string | null;
  onSelect: (id: string | null) => void;
  onMove: (id: string, x: number, y: number) => void;
  /** Localized description. The host must also expose the item list and non-drag controls. */
  label: string;
  /** Show placement controls in the host language. No camera dependency. */
  language?: 'ru' | 'kk';
  route?: RouteResult | null;
  overlaps?: readonly [string, string][] | undefined;
  /** Desktop opts in with its UI language. Not part of the project. */
  desktopCamera?: 'ru' | 'kk';
}

export const zoomStops = [100, 125, 150, 200, 300, 400] as const;

interface Drag {
  pointer: number;
  item: Item;
  start: Point;
  snapping: 'grid' | 'unit' | ReturnType<typeof referenceEdges>;
}

/** One mount owns all DOM resources. Pointer events request paints, not React renders. */
export function mount(canvas: HTMLCanvasElement, initial: PlanCanvasProps, paint: typeof drawPlan,
  onZoom?: (percent: number) => void) {
  let props = initial;
  let objects = planObjects(props.project);
  let drag: Drag | null = null;
  let pan: { pointer: number; start: Point; focus: Point } | null = null;
  let stop = 0;
  let placement: Placement = 'grid';
  let preview: (Item & Guides) | null = null;
  let width = 0;
  let height = 0;
  let view = viewOf(props.project.room, width, height);
  let frame: number | null = null;
  let lost = false;
  let disposed = false;

  function invalidate() {
    // Thumbnails and family grants may sample only a finished, committed frame.
    delete canvas.dataset.planReady;
    if (frame !== null || lost || disposed || width <= 0 || height <= 0) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      if (lost || disposed || width <= 0 || height <= 0) return;
      const g = canvas.getContext('2d');
      if (!g || g.isContextLost?.()) return;
      paint(g, width, height, view, props.project, props.selected, preview, drag ? null : props.route, !!props.desktopCamera, props.overlaps);
      if (!drag && !pan && !preview) canvas.dataset.planReady = 'true';
    });
  }

  function focus(): Point | undefined {
    if (!stop || !(view.scale > 0)) return;
    return { x: (width / 2 - view.left) / view.scale, y: (height / 2 - view.top) / view.scale };
  }

  function projectView(center?: Point) {
    view = viewOf(props.project.room, width, height, zoomStops[stop], center);
    canvas.dataset.bounds = [view.left, view.top, view.scale].join(',');
    invalidate();
  }

  function release(commitPan = false) {
    const pointer = drag?.pointer ?? pan?.pointer;
    if (pan) {
      if (!commitPan) projectView(pan.focus);
      delete canvas.dataset.panning;
      pan = null;
    }
    drag = preview = null;
    canvas.dataset.dragging = 'false';
    if (pointer !== undefined) {
      if (canvas.hasPointerCapture(pointer)) canvas.releasePointerCapture(pointer);
      invalidate();
    }
  }

  function layout() {
    if (disposed) return;
    const rect = canvas.getBoundingClientRect();
    if (width !== rect.width || height !== rect.height) release();
    const center = focus();
    width = rect.width;
    height = rect.height;
    const buffer = pixels(width, height, window.devicePixelRatio);
    if (canvas.width !== buffer?.width) canvas.width = buffer?.width ?? 0;
    if (canvas.height !== buffer?.height) canvas.height = buffer?.height ?? 0;
    projectView(center);
  }

  function local(e: PointerEvent): Point {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  function down(e: PointerEvent) {
    if (lost || drag || pan || !e.isPrimary) return;
    if (e.button === 1 && e.pointerType === 'mouse' && props.desktopCamera) {
      const center = focus();
      if (!center || document.activeElement?.closest('input,textarea,select,[contenteditable],[role="textbox"]')) return;
      e.preventDefault();
      canvas.setPointerCapture(e.pointerId);
      pan = { pointer: e.pointerId, start: local(e), focus: center };
      canvas.dataset.panning = 'true';
      invalidate();
      return;
    }
    if (e.button !== 0) return;
    const start = local(e);
    // A rug is below furniture even while it is selected. A completely
    // covered rug is still editable through the outline and inspector.
    const active = props.project.items.find(i => i.id === props.selected);
    const hit = (active && pick([active], view, start, false)) ??
      pick(objects, view, start, e.pointerType === 'touch');
    if (hit) {
      canvas.setPointerCapture(e.pointerId);
      const snapping = placement === 'edges'
        ? referenceEdges(objects, hit.id, view, width, height)
        : placement;
      drag = { pointer: e.pointerId, start, item: hit, snapping };
      canvas.dataset.dragging = 'true';
      invalidate();
    }
    props.onSelect(hit?.id ?? null);
  }

  function move(e: PointerEvent) {
    if (pan) {
      if (e.pointerId !== pan.pointer) return;
      const point = local(e);
      projectView({
        x: pan.focus.x - (point.x - pan.start.x) / view.scale,
        y: pan.focus.y - (point.y - pan.start.y) / view.scale
      });
      return;
    }
    if (!drag) {
      if (!lost && e.pointerType === 'mouse') {
        const hit = String(Boolean(pick(objects, view, local(e), false)));
        if (hit !== canvas.dataset.hit) canvas.dataset.hit = hit;
      }
      return;
    }
    if (drag.pointer !== e.pointerId) return;
    const cursor = local(e);
    const next = proposal(props.project.room, drag.item, view, drag.start, cursor, drag.snapping);
    const walls = wallGuides(props.project.room, drag.item, view, drag.start, cursor);
    preview = next || walls.wallX !== undefined || walls.wallY !== undefined ? { ...drag.item, ...next, ...walls } : null;
    invalidate();
  }

  function up(e: PointerEvent) {
    if (pan?.pointer === e.pointerId) {
      move(e);
      release(true);
      return;
    }
    if (!drag || drag.pointer !== e.pointerId) return;
    const { start, item, snapping } = drag;
    const next = proposal(props.project.room, item, view, start, local(e), snapping);
    release();
    if (next) props.onMove(item.id, next.x, next.y);
  }

  function cancel(e: PointerEvent) {
    if (e.pointerId === drag?.pointer || e.pointerId === pan?.pointer) release();
  }

  function navigate(e: KeyboardEvent) {
    if (!props.desktopCamera || lost || drag || pan || e.target !== canvas || e.defaultPrevented ||
      e.isComposing || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    const center = focus();
    if (!center) return;
    const step = 48 / view.scale;
    switch (e.key) {
      case 'ArrowLeft': center.x -= step; break;
      case 'ArrowRight': center.x += step; break;
      case 'ArrowUp': center.y -= step; break;
      case 'ArrowDown': center.y += step; break;
      default: return;
    }
    e.preventDefault();
    projectView(center);
  }

  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  canvas.addEventListener('pointerdown', down, options);
  canvas.addEventListener('pointermove', move, options);
  canvas.addEventListener('pointerup', up, options);
  canvas.addEventListener('pointercancel', cancel, options);
  canvas.addEventListener('lostpointercapture', cancel, options);
  canvas.addEventListener('keydown', navigate, options);
  canvas.addEventListener('contextlost', () => { lost = true; release(); invalidate(); }, options);
  canvas.addEventListener('contextrestored', () => { lost = false; layout(); }, options);
  document.addEventListener('visibilitychange', () => release(), options);
  window.addEventListener('blur', () => release(), options);
  window.addEventListener('keydown', e => { if (e.key === 'Escape') release(); }, options);
  window.addEventListener('resize', layout, options);
  const observer = new ResizeObserver(layout);
  observer.observe(canvas);
  release();
  layout();
  return {
    setPlacement(next: Placement) {
      if (disposed || placement === next) return;
      release();
      placement = next;
    },
    zoom(action: 'in' | 'out' | 'fit') {
      if (!props.desktopCamera || lost || disposed) return;
      const next = action === 'fit' ? 0 : stop + (action === 'in' ? 1 : -1);
      if (next < 0 || next >= zoomStops.length || next === stop) return;
      release();
      const center = focus();
      stop = next;
      projectView(center);
      onZoom?.(zoomStops[stop]!);
    },
    update(next: PlanCanvasProps) {
      const reset = props.project.id !== next.project.id || !!props.desktopCamera !== !!next.desktopCamera ||
        props.project.room.width !== next.project.room.width || props.project.room.depth !== next.project.room.depth;
      if (reset || props.project !== next.project || (drag && drag.item.id !== next.selected)) release();
      const resized = props.project.room !== next.project.room;
      const changed = props.project !== next.project || props.selected !== next.selected ||
        props.route !== next.route || props.overlaps !== next.overlaps;
      if (props.project !== next.project) objects = planObjects(next.project);
      props = next;
      if (reset && stop) {
        stop = 0;
        onZoom?.(zoomStops[0]);
      }
      if (reset || resized) layout();
      else if (changed) invalidate();
    },
    dispose() {
      disposed = true;
      observer.disconnect();
      listeners.abort();
      release();
      delete canvas.dataset.planReady;
      if (frame !== null) cancelAnimationFrame(frame);
      canvas.width = canvas.height = 0;
    }
  };
}
