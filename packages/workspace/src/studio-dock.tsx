import { useEffect, useLayoutEffect, useRef, useState } from 'react'

type Edge = 'side' | 'tree' | 'bottom'
type Bounds = { min: number; max: number; initial: number }
type Size = Bounds & { value: number; set: (value: number | undefined) => void }
const bound = (value: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(value)))

type Preferences = {
  sizes: Partial<Record<Edge, number>>
  right: boolean | null
  tree: boolean
  inspector: boolean
}
const defaults: Preferences = { sizes: {}, right: null, tree: true, inspector: true }
const layoutKey = (profile: string) => 'bagyt.studio-layout.v1.' + profile

function readLayout(profile?: string): Preferences {
  if (!profile) return defaults
  try {
    const saved = JSON.parse(localStorage.getItem(layoutKey(profile)) ?? 'null')
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return defaults
    const sizes: Preferences['sizes'] = {}
    for (const edge of ['side', 'tree', 'bottom'] as const) {
      const value = saved.sizes?.[edge]
      if (Number.isInteger(value) && value >= 1 && value <= 16384) sizes[edge] = value
    }
    return {
      sizes,
      right: typeof saved.right === 'boolean' ? saved.right : null,
      tree: typeof saved.tree === 'boolean' ? saved.tree : true,
      inspector: typeof saved.inspector === 'boolean' ? saved.inspector : true,
    }
  } catch { return defaults }
}

/**
 * Observe the actual panel host, not the screen: a docked Guide and display
 * scaling can both change the available area without a window resize.
 * Resizing clamps the displayed value, not the user's preferred size.
 */
type Room = { share: number; least: number; most: number; scene?: number }
export function useStudioDock<T extends string>(enabled: boolean, profile?: string, room: Room = { share: .26, least: 104, most: 224 }) {
  const host = useRef<HTMLDivElement>(null)
  const [area, setArea] = useState({ width: 0, height: 0, tall: false })
  const [stored, setStored] = useState(() => ({ profile, preferences: readLayout(profile), dirty: false }))
  // A reused host can change workspace without remounting. Never write one profile into another.
  if (stored.profile !== profile) setStored({ profile, preferences: readLayout(profile), dirty: false })
  const { sizes, right: rightPreference, tree, inspector } = stored.preferences
  const change = (apply: (old: Preferences) => Preferences) =>
    setStored(old => ({ ...old, preferences: apply(old.preferences), dirty: true }))
  useEffect(() => {
    if (!enabled || !profile || profile !== stored.profile || !stored.dirty) return
    try {
      if (stored.preferences === defaults) localStorage.removeItem(layoutKey(profile))
      else localStorage.setItem(layoutKey(profile), JSON.stringify(stored.preferences))
    } catch { /* Docking still works for the session when storage is unavailable. */ }
  }, [enabled, profile, stored])
  const [panel, setPanel] = useState<T | null>(null)
  const [compactRight, setCompactRight] = useState(false)
  const setTree = (value: boolean | ((old: boolean) => boolean)) =>
    change(old => ({ ...old, tree: typeof value === 'function' ? value(old.tree) : value }))
  const setInspector = (value: boolean | ((old: boolean) => boolean)) =>
    change(old => ({ ...old, inspector: typeof value === 'function' ? value(old.inspector) : value }))
  const [maximized, setMaximized] = useState(false)
  useLayoutEffect(() => {
    if (!enabled || !host.current) return
    const element = host.current
    const measure = () => {
      const width = element.clientWidth, height = element.clientHeight
      // A status line that wraps takes a few pixels away. That must not close a panel in the middle of work.
      if (width && height) setArea(old => old.width === width && old.height === height ? old
        : { width, height, tall: height >= (old.tall && old.width === width ? 600 : 690) })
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
      set: value => change(old => ({ ...old, sizes: { ...old.sizes, [edge]: value === undefined ? undefined : bound(value, min, max) } })) }
  }
  const compact = area.width < 570, condensed = area.width < 1010
  const right = compact ? compactRight : (rightPreference ?? (area.width >= 1160 || (area.width >= 960 && area.tall)))
  const side = size('side', bound(area.width * .175, condensed ? 214 : 240, 288), 206,
    compact ? Math.min(420, area.width - 42) : Math.min(620, area.width * .49))
  const bottom = size('bottom', bound(area.height * .3, 144, 246), 90, area.height - (room.scene ?? 142))
  const upperHeight = area.height - (panel === null ? 0 : bottom.value)
  const top = size('tree', bound(upperHeight * room.share, room.least, room.most), 68, upperHeight - 98)
  const setRight = (value: boolean) => {
    if (compact) setCompactRight(value)
    else change(old => ({ ...old, right: value }))
  }
  const open = (next: T | null) => { setMaximized(false); setPanel(next) }
  const toggleRight = () => {
    setMaximized(false)
    setRight(maximized || !right)
  }
  const showInspector = () => { setMaximized(false); setRight(true); setInspector(true) }
  const restore = () => {
    change(() => defaults); setPanel(null); setMaximized(false); setCompactRight(false)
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
