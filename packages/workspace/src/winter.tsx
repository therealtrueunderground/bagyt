/** The winter look of BAĞYT, one for the site, the application on the web and on a phone, and Studio. It decorates and never asks for anything. */
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { snowCap } from './snow-cap'
import { WINTER_KEY, winterChoice, winterWanted, type WinterChoice } from './winter-core'
import winterIcon from './media/winter/icon.webp'
import './winter.css'

const shelf = () => { try { return globalThis.localStorage } catch { return undefined } }
let choice: WinterChoice | undefined = winterChoice(shelf()), on = winterWanted(choice, new Date())
const heard = new Set<() => void>()
const show = () => {
  if (typeof document === 'undefined') return
  document.documentElement.toggleAttribute('data-winter', on)
  // The sign on the browser tab changes its clothes too.
  const tab = document.querySelector<HTMLLinkElement>('link[rel=icon]'); if (!tab) return
  tab.dataset.plain ??= tab.getAttribute('href') ?? ''; const next = on ? winterIcon : tab.dataset.plain; if (tab.getAttribute('href') !== next) { tab.type = on ? 'image/webp' : 'image/png'; tab.setAttribute('href', next) }
}
const settle = (next: WinterChoice | undefined) => { choice = next; on = winterWanted(next, new Date()); show(); heard.forEach(tell => tell()) }
show()
globalThis.addEventListener?.('storage', e => { if ((e as StorageEvent).key === WINTER_KEY) settle(winterChoice(shelf())) })

export function setWinter(next: boolean) { const value = next ? 'on' : 'off'; try { shelf()?.setItem(WINTER_KEY, value) } catch { /* It still changes until the page is closed. */ } settle(value) }
export const useWinter = () => useSyncExternalStore(tell => { heard.add(tell); return () => { heard.delete(tell) } }, () => on, () => false)

/** Both pictures are drawn by one small file that is loaded only in winter. */
function Picture({ kind, className, most }: { kind: 'garland' | 'snowfall'; className: string; most?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => { let stop: undefined | (() => void), live = true; void import('./winter-scene').then(scene => { if (live && canvas.current) stop = kind === 'garland' ? scene.garland(canvas.current) : scene.snowfall(canvas.current, most ? { most } : {}) }, () => undefined); return () => { live = false; stop?.() } }, [kind, most])
  return <canvas ref={canvas} className={className} aria-hidden="true"/>
}
/** Hangs under the header it is put in. */
export function Garland() { return useWinter() ? <Picture kind="garland" className="wn-garland"/> : null }
/** Night, snow and a drift for the section it is put in. The section needs `wn-night`. */
export function SnowField({ drift = false, most }: { drift?: boolean; most?: number }) {
  if (!useWinter()) return null
  return <><Picture kind="snowfall" className="wn-snow" {...(most ? { most } : {})}/>{drift && <svg className="wn-drift" viewBox="0 0 1440 90" preserveAspectRatio="none" aria-hidden="true">
    <path d="M0 52C150 18 330 22 520 46s330 26 520-4 300-24 400 2v46H0z" fill="#b9cbe4"/><path d="M0 64c190-30 360-22 560 0s380 14 560-10 240-14 320 0v36H0z" fill="#dfe9f5"/><path className="wn-drift-top" d="M0 76c220-22 420-14 640 0s400 6 560-8 180-8 240 0v22H0z"/></svg>}</>
}
/** Snow that lies on the upper edge of the box it is put in and hangs from it. The box needs `position: relative`. `under` hangs it from the lower edge. */
export function SnowCap({ seed, size = 1, under = false }: { seed: number; size?: number; under?: boolean }) {
  return useWinter() ? <Cap seed={seed} size={size} under={under}/> : null
}
function Cap({ seed, size, under }: { seed: number; size: number; under: boolean }) {
  const box = useRef<HTMLSpanElement>(null), [width, setWidth] = useState(0), cap = useMemo(() => width ? snowCap(width, seed, size) : null, [width, seed, size])
  useEffect(() => {
    const node = box.current; if (!node) return
    const watch = new ResizeObserver(() => setWidth(Math.round(node.clientWidth))); watch.observe(node); return () => watch.disconnect()
  }, [])
  return <span className="wn-cap" ref={box} data-under={under || undefined} aria-hidden="true">{cap && <svg width={cap.width} height={cap.height} viewBox={`0 0 ${cap.width} ${cap.height}`} preserveAspectRatio="none" style={{ marginBlockStart: -cap.base, ...(under && { clipPath: `inset(${cap.base}px 0 0)` }) }}>
    <path d={cap.body} fill="#a9c1ea"/><path d={cap.shade} fill="#dce7fa"/><path d={cap.light} fill="#fff"/></svg>}</span>
}
/** Bagyt AI in winter: Барс looks out of a snow globe. The button around it shakes it. */
export function SnowGlobe({ size, children }: { size: number; children: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null), box = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let globe: undefined | { stop: () => void; shake: (power?: number) => void }, live = true; const hand = box.current?.closest('button') ?? box.current, shake = () => globe?.shake()
    void import('./winter-scene').then(scene => { if (live && canvas.current) globe = scene.globeSnow(canvas.current) }, () => undefined); hand?.addEventListener('pointerenter', shake); hand?.addEventListener('pointerdown', shake)
    return () => { live = false; globe?.stop(); hand?.removeEventListener('pointerenter', shake); hand?.removeEventListener('pointerdown', shake) }
  }, [])
  return <span className="wn-globe" ref={box} style={{ inlineSize: size, blockSize: size }} aria-hidden="true"><span className="wn-globe__ball">{children}<canvas ref={canvas}/></span><i/></span>
}

const words = {
  ru: { name: 'Зимнее оформление', help: 'Снег, гирлянда и Барс в шапке. Уроки и проекты не меняются.', off: 'Убрать снег и гирлянду', on: 'Включить снег и гирлянду' },
  kk: { name: 'Қысқы безендіру', help: 'Қар, шамдар және тымақ киген Барс. Сабақтар мен жобалар өзгермейді.', off: 'Қар мен шамдарды өшіру', on: 'Қар мен шамдарды қосу' },
} as const
export function WinterSetting({ lang }: { lang: 'ru' | 'kk' }) {
  const active = useWinter(), id = useId(), t = words[lang]
  return <div className="wn-setting"><input id={id} type="checkbox" role="switch" checked={active} onChange={e => setWinter(e.currentTarget.checked)} aria-describedby={id + '-help'} data-winter-switch/><label htmlFor={id}><strong>{t.name}</strong><small id={id + '-help'}>{t.help}</small></label></div>
}
export function WinterButton({ lang }: { lang: 'ru' | 'kk' }) {
  const active = useWinter(), t = words[lang], name = active ? t.off : t.on
  return <button type="button" className="wn-button" aria-pressed={active} aria-label={t.name} title={name} onClick={() => setWinter(!active)} data-winter-switch>
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">{[0, 60, 120].map(a => <path key={a} transform={`rotate(${a} 12 12)`} d="M12 2.8v18.4M9.6 4.9 12 7.3l2.4-2.4M9.6 19.1l2.4-2.4 2.4 2.4"/>)}</svg></button>
}
