/** The winter look: when it comes by itself, and what a person decided. No DOM here except the storage it is given. */
export const WINTER_KEY = 'bagyt-winter'
export type WinterChoice = 'on' | 'off'
type Shelf = Pick<Storage, 'getItem' | 'setItem'>

/** December and January. The rest of the year it waits in the settings. */
export const winterSeason = (now: Date) => now.getMonth() === 11 || now.getMonth() === 0
export function winterChoice(shelf: Shelf | undefined): WinterChoice | undefined {
  try { const value = shelf?.getItem(WINTER_KEY); return value === 'on' || value === 'off' ? value : undefined } catch { return undefined }
}
export const winterWanted = (choice: WinterChoice | undefined, now: Date) => choice ? choice === 'on' : winterSeason(now)

/** One wire between nails: every bulb has a place on it, 0..1 along its span decides how low it hangs. */
export type Bulb = { x: number; y: number; hue: number }
export function bulbsOn(width: number, { step = 46, sag = 15, span = 250, top = 2 } = {}): Bulb[] {
  if (!(width > 0)) return []
  const spans = Math.max(1, Math.round(width / span)), long = width / spans, each = Math.max(2, Math.round(long / step))
  return Array.from({ length: spans * each }, (_, i) => { const at = (i % each + .5) / each, n = Math.floor(i / each); return { x: (n + at) * long, y: top + sag * 4 * at * (1 - at), hue: i % 4 } })
}
