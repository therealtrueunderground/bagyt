/** Small things the working places share. */
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { SoundMark } from './home-live'
import { rememberSound, soundWanted } from './line-sound'
import type { Tip } from './shift-coach'
import { shiftSound, type ShiftSound } from './shift-sound'

export const calm = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
export const comma = (n: number, digits = 2) => String(+n.toFixed(digits)).replace('.', ',')
/** Russian counting: 1 минута, 2 минуты, 5 минут. */
export const many = (n: number, one: string, few: string, lots: string) => n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 > 20) ? few : lots

/** The sound starts with the shift, because the shift starts with a click. */
export function useSound() {
  const sound = useRef<ShiftSound | null>(null), [loud, setLoud] = useState(() => soundWanted(true)), on = useRef(loud)
  useEffect(() => { if (on.current) sound.current = shiftSound(); return () => { sound.current?.close(); sound.current = null } }, [])
  function flip() { const next = !loud; setLoud(next); on.current = next; rememberSound(next); if (next && !sound.current) sound.current = shiftSound(); sound.current?.set(next) }
  return { play: () => on.current ? sound.current : null, loud, flip }
}
export function SoundButton({ kk, loud, flip }: { kk: boolean; loud: boolean; flip: () => void }) {
  return <button type="button" className="hl-sound" aria-pressed={loud} aria-label={loud ? kk ? 'Дыбысты өшіру' : 'Выключить звук' : kk ? 'Дыбысты қосу' : 'Включить звук'} onClick={flip}><SoundMark on={loud}/></button>
}
/** Timers that never outlive the working place. */
export function useAlive() {
  const alive = useRef(true), timers = useRef<number[]>([])
  useEffect(() => { alive.current = true; return () => { alive.current = false; for (const id of timers.current) window.clearTimeout(id) } }, [])
  return { alive, after(ms: number, then: () => void) { timers.current.push(window.setTimeout(() => { if (alive.current) then() }, ms)) } }
}

const COACH = 'bagyt-shift-coach'
/** The goal, the one thing to do now and the reason for it. The controls of this step are marked on the desk while the tips are on. */
export function Coach({ kk, goal, tip }: { kk: boolean; goal: string; tip: Tip | null }) {
  const box = useRef<HTMLElement>(null), [on, setOn] = useState(() => { try { return localStorage.getItem(COACH) !== 'off' } catch { return true } }), at = on && tip ? tip.at : ''
  const find = () => at ? [...box.current?.parentElement?.querySelectorAll<HTMLElement>(at) ?? []] : []
  // The desk is redrawn all the time, so the marks are set again after every drawing.
  useLayoutEffect(() => {
    const marked = find(), desk = box.current?.parentElement; for (const node of marked) node.setAttribute('data-next', ''); desk?.toggleAttribute('data-coached', marked.length > 0)
    return () => { for (const node of marked) node.removeAttribute('data-next') }
  })
  function flip() { const next = !on; setOn(next); try { localStorage.setItem(COACH, next ? 'on' : 'off') } catch { /* It still changes until the page is closed. */ } }
  function show() {
    const [first] = find(), pinned = box.current; if (!first || !pinned) return
    // Below the pinned strip and scene, wherever they end at this width.
    const edge = matchMedia('(max-width: 60rem)').matches ? Math.min(pinned.getBoundingClientRect().height + parseFloat(getComputedStyle(pinned).top || '0'), innerHeight * .7) : 0, place = (first.closest('[data-coach-view]') ?? first).getBoundingClientRect()
    if (place.top < edge + 8 || place.bottom > innerHeight - 8) scrollBy({ top: place.top - edge - 20, behavior: calm() ? 'auto' : 'smooth' })
    const press = first.matches('button, input') ? first : first.querySelector<HTMLElement>('button:not(:disabled), input:not(:disabled)'); press?.focus({ preventScroll: true })
    if (!calm()) for (const node of find()) node.animate?.([{ outlineOffset: '2px' }, { outlineOffset: '12px' }, { outlineOffset: '2px' }], { duration: 520, iterations: 2 })
  }
  return <><p className="sc-goal"><b>{kk ? 'Мақсат' : 'Цель'}</b> {goal}</p><aside className="sc" ref={box} data-coach={on ? tip?.n ?? 'wait' : 'off'} aria-label={kk ? 'Не істеу керек' : 'Что делать'}>
    <div className="sc-now" role="status">{on && tip && <><span className="sc-n">{kk ? `Қадам ${tip.n}/${tip.of}` : `Шаг ${tip.n} из ${tip.of}`}</span><strong>{tip.act}</strong><span className="sc-why">{tip.why}</span></>}
      {on && !tip && <strong>{kk ? 'Не болып жатқанын қара' : 'Смотри, что происходит'}</strong>}</div>
    <div className="sc-go">{on && tip && <button type="button" data-coach-show onClick={show}>{kk ? 'Қайда?' : 'Показать где'}</button>}
      <button type="button" className="sc-flip" data-coach-flip aria-pressed={on} onClick={flip}>{on ? kk ? 'Өзім' : 'Я сам' : kk ? 'Қадамды айт' : 'Подсказать шаг'}</button></div>
  </aside></>
}
