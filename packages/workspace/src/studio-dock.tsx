import { useLayoutEffect, useRef, useState } from 'react'

type Edge = 'side' | 'tree' | 'bottom'
type Bounds = { min: number; max: number; initial: number }
type Size = Bounds & { value: number; set: (value: number | undefined) => void }
const bound = (value: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(value)))

/**
 * Observe the actual panel host, not the screen: a docked Guide and display
 * scaling can both change the available area without a window resize.
 * Resizing clamps the displayed value, not the user's preferred size.
 */
export function useStudioDock<T extends string>(enabled: boolean) {
  const host = useRef<HTMLDivElement>(null)
  const [area, setArea] = useState({ width: 0, height: 0 })
  const [sizes, setSizes] = useState<Partial<Record<Edge, number>>>({})
  const [panel, setPanel] = useState<T | null>(null)
  const [rightPreference, setRight] = useState<boolean | null>(null)
  const [tree, setTree] = useState(true)
  const [inspector, setInspector] = useState(true)
  const [maximized, setMaximized] = useState(false)
  useLayoutEffect(() => {
    if (!enabled || !host.current) return
    const element = host.current
    const measure = () => {
      const width = element.clientWidth, height = element.clientHeight
      if (width && height) setArea(old => old.width === width && old.height === height ? old : { width, height })
    }
    measure()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(element)
    window.addEventListener('resize', measure)
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure) }
  }, [enabled])

  function size(edge: Edge, preferred: number, minimum: number, maximum: number): Size {
    const max = Math.max(1, Math.floor(maximum)), min = Math.min(max, minimum)
    const initial = bound(preferred, min, max)
    return { min, max, initial, value: bound(sizes[edge] ?? initial, min, max),
      set: value => setSizes(old => ({ ...old, [edge]: value === undefined ? undefined : bound(value, min, max) })) }
  }
  const compact = area.width < 570, condensed = area.width < 1010
  const right = rightPreference ?? (area.width >= 1160 || (area.width >= 960 && area.height >= 690))
  const side = size('side', bound(area.width * .175, condensed ? 214 : 240, 288), 206,
    compact ? Math.min(420, area.width - 42) : Math.min(620, area.width * .49))
  const bottom = size('bottom', bound(area.height * .3, 144, 246), 90, area.height - 142)
  const upperHeight = area.height - (panel === null ? 0 : bottom.value)
  const top = size('tree', bound(upperHeight * .26, 104, 224), 68, upperHeight - 98)
  const open = (next: T | null) => { setMaximized(false); setPanel(next) }
  const toggleRight = () => {
    setMaximized(false)
    setRight(maximized || !right)
  }
  const showInspector = () => { setMaximized(false); setRight(true); setInspector(true) }
  const restore = () => {
    setSizes({}); setPanel(null); setMaximized(false); setTree(true); setInspector(true); setRight(null)
  }
  return { host, compact, condensed, side, bottom, top, panel, open, restore,
    right, toggleRight, tree, setTree, inspector, setInspector, showInspector,
    maximized, setMaximized }
}

/** Keyboard and pointer operate on the same pixel range. Escape cancels a drag. */
export function StudioSplitter({ edge, size, label, controls }: {
  edge: Edge; size: Size; label: string; controls: string
}) {
  const drag = useRef<{ pointer: number; origin: number; size: number } | null>(null)
  const vertical = edge === 'side', direction = edge === 'tree' ? 1 : -1
  const axis = (event: { clientX: number; clientY: number }) => vertical ? event.clientX : event.clientY
  return <div className={'studio-splitter is-' + edge} role="separator" tabIndex={0}
    data-testid={'lab-resize-' + edge} aria-controls={controls} aria-label={label} title={label}
    aria-orientation={vertical ? 'vertical' : 'horizontal'} aria-valuemin={size.min}
    aria-valuemax={size.max} aria-valuenow={size.value} aria-valuetext={size.value + ' px'}
    onPointerDown={event => {
      if (!event.isPrimary || event.button !== 0) return
      event.preventDefault()
      event.currentTarget.focus({ preventScroll: true })
      event.currentTarget.setPointerCapture(event.pointerId)
      drag.current = { pointer: event.pointerId, origin: axis(event), size: size.value }
    }}
    onPointerMove={event => {
      const start = drag.current
      if (start?.pointer === event.pointerId) size.set(start.size + direction * (axis(event) - start.origin))
    }}
    onPointerCancel={() => { if (drag.current) size.set(drag.current.size); drag.current = null }}
    onLostPointerCapture={() => { drag.current = null }}
    onDoubleClick={() => size.set(undefined)}
    onKeyDown={event => {
      const jump = event.shiftKey ? 32 : 8
      if (event.key === 'Escape' && drag.current) {
        size.set(drag.current.size)
        event.currentTarget.releasePointerCapture(drag.current.pointer)
        drag.current = null
      } else if (event.key === 'Home') size.set(size.min)
      else if (event.key === 'End') size.set(size.max)
      else if (event.key === 'Enter') size.set(undefined)
      else if (event.key === (vertical ? 'ArrowLeft' : 'ArrowUp')) size.set(size.value - direction * jump)
      else if (event.key === (vertical ? 'ArrowRight' : 'ArrowDown')) size.set(size.value + direction * jump)
      else return
      event.preventDefault()
    }}/>
}
