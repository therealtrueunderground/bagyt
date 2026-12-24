/** Small things the working places share. */
import { useEffect, useRef, useState } from 'react'
import { SoundMark } from './home-live'
import { rememberSound, soundWanted } from './line-sound'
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
