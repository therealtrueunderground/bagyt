/** A cap of snow with icicles for an edge of any width. It is drawn by arithmetic, so no two cards wear the same one. */
export type Cap = { width: number; height: number; base: number; body: string; shade: string; light: string }
const round = (n: number) => Math.round(n * 10) / 10

/** `size` 1 fits a large card, .5 a button. The snow lies above `base` and hangs below it. */
export function snowCap(width: number, seed: number, size = 1): Cap {
  let s = (Math.imul(seed + 11, 48271) >>> 0) % 0x7fffffff || 7
  const next = () => { s = s * 48271 % 0x7fffffff; return s / 0x7fffffff }
  for (let i = 0; i < 4; i++) next()
  const hump = 15 * size, deep = 6.5 * size, longest = 18 * size, base = Math.ceil(hump + 3), w = Math.max(24, width)
  // Soft hills: the places and the heights are random, the ends always come down to the edge.
  const hills: [number, number, number][] = [], drops: [number, number, number][] = []
  for (let x = -10 * size; x < w + 30 * size;) { const half = (26 + next() * 46) * size; hills.push([x + half * .7, half, (.42 + next() * .58) * hump]); x += half * (1.05 + next() * .5) }
  // Icicles come in groups of one to four; between the groups the edge is quiet.
  for (let x = (12 + next() * 46) * size; x < w - 10 * size; x += (58 + next() * 105) * size) {
    const many = 1 + Math.floor(next() * 3.6), tall = .45 + next() * .55
    for (let i = 0; i < many && x < w - 8 * size; i++) { const half = (2.5 + next() * 1.9) * size; drops.push([x, half, longest * tall * (.35 + next() * .65)]); x += half * 2 + (1.6 + next() * 4) * size }
  }
  const wave = [next() * 6, next() * 6, 34 + next() * 14, 15 + next() * 6] as const
  const end = (x: number) => { const k = Math.min(1, Math.max(0, Math.min(x, w - x) / (13 * size))); return Math.sqrt(1 - (1 - k) ** 2) }
  const top = (x: number) => { let far = 0; for (const [c, half, h] of hills) { const u = Math.abs(x - c) / half; if (u < 1) far += h * (.5 + .5 * Math.cos(Math.PI * u)) } return base - (Math.min(hump, far * .82) + 2.4 * size) * end(x) }
  const under = (x: number, share: number) => {
    let y = deep * (.62 + .24 * Math.sin(x / (wave[2] * size) * 2 + wave[0]) + .14 * Math.sin(x / (wave[3] * size) * 2 + wave[1]))
    for (const [c, half, l] of drops) { const u = Math.abs(x - c) / half; if (u < 1) y += l * share * (1 - u ** 3.2) ** .62; else if (u < 2.1) y += 1.7 * size * share * (1 - (u - 1) / 1.1) ** 2; if (u < 1) y += 1.7 * size * share }
    return base + y * end(x)
  }
  // The rim on top is a little blue: on a white page white snow would have no upper edge.
  const line = (share: number, lift: number, sink = 0) => {
    const step = .8, up: string[] = [], down: string[] = []
    for (let x = 0; x <= w; x += step) { const y = top(x) + sink * end(x); up.push(`${round(x)} ${round(y)}`); down.push(`${round(x)} ${round(Math.max(y, under(x, share) - lift * end(x)))}`) }
    return `M${up.join('L')}L${down.reverse().join('L')}z`
  }
  return { width: w, height: Math.ceil(base + deep + longest + 4 * size), base, body: line(1, 0), shade: line(.9, 1.5 * size, .7 + .4 * size), light: line(.5, 3.6 * size, 1.3 + 1.5 * size) }
}
