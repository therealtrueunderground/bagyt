/** Canvas pictures of the winter look: a garland that swings and snow that gives way to the pointer. Nothing here takes a click away from the page. */
import { bulbsOn, type Bulb } from './winter-core'

const TAU = Math.PI * 2, mix = (a: number, b: number, p: number) => a + (b - a) * p, clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const calmMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
const COLORS = [[255, 178, 61], [240, 62, 44], [66, 138, 255], [43, 196, 128]] as const
const busy = 'a, button, input, select, textarea, label, summary, canvas, video, [role=button], [role=separator], [contenteditable]'

/**
 * Draws while the element is on the screen and the tab is open. `frame` answers how many milliseconds may pass before
 * the next picture: decoration that stands almost still must not cost a phone its battery or a lesson its smoothness.
 */
function living(canvas: HTMLCanvasElement, size: (width: number, height: number) => void, frame: (g: CanvasRenderingContext2D, dt: number, now: number, width: number, height: number) => number) {
  const g = canvas.getContext('2d'); if (!g) return { stop: () => undefined, wake: () => undefined }
  let width = 0, height = 0, last = 0, handle = 0, rest: ReturnType<typeof setTimeout> | undefined, seen = true
  const calm = calmMotion()
  const paint = (dt: number, now: number) => { const k = canvas.width / Math.max(1, width); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, width, height); return frame(g, dt, now, width, height) }
  const tick = (now: number) => { handle = 0; if (!seen || document.hidden) return; const dt = Math.min(.05, last ? (now - last) / 1000 : .016); last = now; const wait = paint(dt, now / 1000); if (wait > 0) rest = setTimeout(() => { rest = undefined; if (!handle) handle = requestAnimationFrame(tick) }, wait); else handle = requestAnimationFrame(tick) }
  const wake = () => { if (calm || handle || !seen || document.hidden) return; clearTimeout(rest); rest = undefined; handle = requestAnimationFrame(tick) }
  const fit = () => { const box = canvas.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1); if (Math.abs(box.width - width) < .5 && Math.abs(box.height - height) < .5) return; width = box.width; height = box.height; canvas.width = Math.round(width * k); canvas.height = Math.round(height * k); size(width, height); if (width && height) paint(0, calm ? 3.2 : performance.now() / 1000) }
  // An old browser may have neither observer: then the picture follows the window and is always drawn.
  const grown = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : undefined, shown = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => { seen = !!entries[entries.length - 1]?.isIntersecting; wake() }) : undefined
  grown?.observe(canvas); if (!grown) addEventListener('resize', fit); shown?.observe(canvas); document.addEventListener('visibilitychange', wake); fit(); wake()
  return { wake, stop: () => { cancelAnimationFrame(handle); clearTimeout(rest); grown?.disconnect(); removeEventListener('resize', fit); shown?.disconnect(); document.removeEventListener('visibilitychange', wake) } }
}

/** A model is at work on this page and needs the device more: decoration keeps still until somebody touches it. */
function modelAtWork(canvas: HTMLCanvasElement) { const main = canvas.closest('.app-frame')?.querySelector('.v1-main'); return !!main && !main.querySelector('.wn-snow') && !!main.querySelector('canvas') }

/** The light around a lamp, the lamp switched off and the lamp switched on: drawn once, because gradients are dear. */
function lamp([r, v, l]: readonly [number, number, number]) {
  const sheet = (draw: (g: CanvasRenderingContext2D) => void) => { const c = document.createElement('canvas'); c.width = c.height = 180; const g = c.getContext('2d')!; g.scale(3, 3); g.translate(30, 13); draw(g); return c }
  const glass = (power: number) => sheet(g => {
    const tone = (q: number, white = 0) => `rgb(${[r, v, l].map(c => Math.round(clamp(mix(c * q, 255, white), 0, 255))).join(' ')})`
    const body = g.createRadialGradient(-2.4, 14, .5, 0, 17, 13); body.addColorStop(0, tone(mix(.62, 1, power), .75 * power)); body.addColorStop(.42, tone(mix(.46, 1, power), .16 * power)); body.addColorStop(1, tone(mix(.30, .74, power)))
    g.fillStyle = body; g.beginPath(); g.moveTo(-3.6, 7.5); g.bezierCurveTo(-9.6, 13, -8.4, 22.5, 0, 28.5); g.bezierCurveTo(8.4, 22.5, 9.6, 13, 3.6, 7.5); g.closePath(); g.fill()
    g.fillStyle = 'rgb(255 255 255 / .62)'; g.beginPath(); g.ellipse(-3.1, 14.4, 1.35, 3.6, .38, 0, 7); g.fill()
    g.fillStyle = '#17402f'; g.beginPath(); g.roundRect(-4.2, 0, 8.4, 8.4, 2); g.fill(); g.fillStyle = 'rgb(255 255 255 / .2)'; g.fillRect(-2.6, 1.4, 1.5, 5.8)
  })
  const halo = sheet(g => { const light = g.createRadialGradient(0, 17, 2, 0, 17, 22); light.addColorStop(0, `rgb(${r} ${v} ${l})`); light.addColorStop(.5, `rgb(${r} ${v} ${l} / .42)`); light.addColorStop(1, `rgb(${r} ${v} ${l} / 0)`); g.fillStyle = light; g.fillRect(-30, -13, 60, 60) })
  return [halo, glass(0), glass(1)] as const
}
let lamps: ReturnType<typeof lamp>[] | undefined

export function garland(canvas: HTMLCanvasElement) {
  type Hung = Bulb & { lift: number; rise: number; turn: number; spin: number; off: boolean; glow: number }
  let bulbs: Hung[] = [], wave = -1, waved = 0, phase = 3.2
  const small = () => canvas.clientWidth < 700
  const size = (width: number) => { const old = bulbs; bulbs = bulbsOn(width, small() ? { step: 34, sag: 9, span: 190 } : {}).map((b, i) => ({ ...b, lift: 0, rise: 0, turn: old[i]?.turn ?? 0, spin: 0, off: old[i]?.off ?? false, glow: 1 })) }
  const lit = (i: number, now: number) => {
    const pace = now * .55, twinkle = .86 + .14 * Math.sin(pace * TAU / 2 + (i % 4) * 1.57); const run = wave < 0 ? 0 : Math.max(0, 1 - Math.abs(wave - i) / 3)
    return Math.max(twinkle, run * 1.5)
  }
  const wire = (g: CanvasRenderingContext2D, width: number) => {
    if (!bulbs.length) return
    const k = small() ? .8 : 1, spans = Math.max(1, Math.round(width / (small() ? 190 : 250))), each = bulbs.length / spans; g.lineWidth = 2 * k; g.strokeStyle = '#1c4a3a'; g.lineCap = 'round'
    for (let s = 0; s < spans; s++) { const mine = bulbs.slice(s * each, (s + 1) * each), long = width / spans; g.beginPath(); g.moveTo(s * long, 0); mine.forEach((b, i) => { const after = mine[i + 1], y = b.y + b.lift; if (after) g.quadraticCurveTo(b.x, y, (b.x + after.x) / 2, (y + after.y + after.lift) / 2); else g.quadraticCurveTo(b.x, y, (s + 1) * long, 0) }); g.stroke() }
  }
  const frame = (g: CanvasRenderingContext2D, dt: number, now: number, width: number) => {
    const k = small() ? .8 : 1, even = modelAtWork(canvas); if (!even) phase += dt
    if (wave >= 0) { wave += dt * 26; bulbs.forEach((b, i) => { if (i < wave) b.off = false }); if (wave > bulbs.length + 4) wave = -1 } else if (bulbs.length && bulbs.every(b => b.off) && now - waved > 1) { wave = -3; waved = now }
    bulbs.forEach((b, i) => {
      const a = bulbs[i - 1]?.lift ?? 0, c = bulbs[i + 1]?.lift ?? 0
      b.rise += (-90 * b.lift + 260 * ((a + c) / 2 - b.lift) - 3.2 * b.rise) * dt; b.lift = clamp(b.lift + b.rise * dt, -7, 9)
      b.spin += (-70 * b.turn - 2.1 * b.spin + 1.1 * Math.sin(phase * 1.1 + b.x * .012)) * dt; b.turn = clamp(b.turn + b.spin * dt, -1.1, 1.1); b.glow += ((b.off ? 0 : 1) - b.glow) * Math.min(1, dt * 14 || 1)
    })
    wire(g, width)
    lamps ??= COLORS.map(lamp)
    bulbs.forEach((b, i) => {
      const power = b.glow * lit(i, phase), [halo, dark, bright] = lamps![b.hue]!
      g.save(); g.translate(b.x, b.y + b.lift); g.rotate(b.turn); g.scale(k, k)
      if (power > .05) { g.globalAlpha = Math.min(1, .62 * power); g.drawImage(halo, -30, -13, 60, 60) }
      g.globalAlpha = 1; g.drawImage(dark, -30, -13, 60, 60); if (power > .02) { g.globalAlpha = Math.min(1, power); g.drawImage(bright, -30, -13, 60, 60) }
      g.restore()
    })
    // A slow twinkle needs a dozen pictures a second, a touched wire needs all of them.
    return wave >= 0 || bulbs.some(b => Math.abs(b.spin) > .12 || Math.abs(b.rise) > 1 || Math.abs(b.glow - (b.off ? 0 : 1)) > .02) ? 0 : even ? 2500 : 66
  }
  const { stop, wake } = living(canvas, size, frame); let px = 0, py = 0, at = 0
  const near = (x: number, y: number) => { const box = canvas.getBoundingClientRect(), k = small() ? .8 : 1; return bulbs.findIndex(b => Math.hypot(b.x - (x - box.left), b.y + 18 * k - (y - box.top)) < 15) }
  const free = (x: number, y: number) => { canvas.style.pointerEvents = 'none'; const under = document.elementFromPoint(x, y); return !!under && !under.closest(busy) }
  const move = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect(), y = e.clientY - box.top, x = e.clientX - box.left, now = performance.now(), dt = Math.max(8, now - at), vx = (e.clientX - px) / dt, vy = (e.clientY - py) / dt; px = e.clientX; py = e.clientY; at = now
    if (y < -20 || y > box.height + 24) { canvas.style.pointerEvents = 'none'; return }
    if (!calmMotion()) for (const b of bulbs) { const pull = Math.max(0, 1 - Math.hypot(b.x - x, (b.y + 16 - y) * .8) / 44); if (pull) { b.spin -= clamp(vx, -2, 2) * pull * 3.4; b.rise += clamp(vy, -2, 2) * pull * 46 } }
    wake()
    const hit = e.pointerType === 'mouse' && near(e.clientX, e.clientY) >= 0 && free(e.clientX, e.clientY); canvas.style.pointerEvents = hit ? 'auto' : 'none'; canvas.style.cursor = hit ? 'pointer' : ''
  }
  /** A tap on a bulb switches it. A link or a button under it always wins. */
  const tap = (e: PointerEvent) => { const i = near(e.clientX, e.clientY), b = bulbs[i]; if (!b || e.button || e.target !== canvas && !free(e.clientX, e.clientY)) return; b.off = !b.off; b.spin += (e.clientX % 2 ? 1 : -1) * 5; b.rise += 40; wake(); if (calmMotion()) { const g = canvas.getContext('2d'); if (g) { b.glow = b.off ? 0 : 1; g.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight); frame(g, 0, 3.2, canvas.clientWidth) } } }
  addEventListener('pointermove', move, { passive: true }); addEventListener('pointerdown', tap, { passive: true })
  return () => { stop(); removeEventListener('pointermove', move); removeEventListener('pointerdown', tap) }
}

/** Six arms with twigs: drawn once, then only copied. */
function star(kind: number) {
  const c = document.createElement('canvas'), n = 64; c.width = c.height = n; const g = c.getContext('2d')!; g.translate(n / 2, n / 2); g.strokeStyle = '#fff'; g.lineCap = 'round'
  for (let i = 0; i < 6; i++) { g.save(); g.rotate(i * TAU / 6); g.lineWidth = 3.4; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -28); g.stroke(); g.lineWidth = 2.6; for (const [y, l] of kind ? [[-11, 7], [-19, 9]] as const : [[-9, 5], [-16, 9], [-23, 5]] as const) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, y); g.lineTo(s * l * .87, y - l * .5); g.stroke() } g.restore() } return c
}
let stars: HTMLCanvasElement[] | undefined

/** Falling snow for a dark place. The pointer is a warm breath: flakes go round it. */
export function snowfall(canvas: HTMLCanvasElement, { most = 110 } = {}) {
  /** Where people read: behind the words snow almost disappears. */
  let words: { l: number; t: number; r: number; b: number }[] = [], checked = -9
  const readWords = () => {
    const home = canvas.parentElement, box = canvas.getBoundingClientRect(); if (!home) return
    words = [...home.querySelectorAll('h1, h2, h3, p, label, a, button, time, strong, small, output, span')].filter(e => !e.closest('[aria-hidden=true]') && !!e.textContent?.trim() && ![...e.children].some(c => c.textContent === e.textContent)).slice(0, 60).map(e => { const range = document.createRange(); range.selectNodeContents(e); const q = range.getBoundingClientRect(); return { l: q.left - box.left - 10, t: q.top - box.top - 7, r: q.right - box.left + 10, b: q.bottom - box.top + 7 } }).filter(q => q.r - q.l > 22)
  }
  type Flake = { x: number; y: number; z: number; vx: number; vy: number; turn: number; spin: number; kind: number; sway: number; quiet: number }
  let flakes: Flake[] = [], px = -999, py = -999, vx = 0, at = 0, breeze = 0; stars ??= [star(0), star(1)]
  const born = (width: number, height: number, top = false): Flake => { const z = .35 + Math.random() ** 1.8 * 1.15; return { x: Math.random() * (width + 80) - 40, y: top ? -12 : Math.random() * height, z, vx: 0, vy: 16 + 26 * z, turn: Math.random() * 7, spin: (Math.random() - .5) * 1.4, kind: z > 1 && Math.random() < .5 ? 1 + Math.round(Math.random()) : 0, sway: Math.random() * 7, quiet: 1 } }
  const size = (width: number, height: number) => { const n = Math.round(clamp(width * height / 5600, 14, most)); flakes = Array.from({ length: n }, (_, i) => flakes[i] ?? born(width, height)); for (const f of flakes) { f.x = Math.min(f.x, width + 30); f.y = Math.min(f.y, height) } }
  const { stop } = living(canvas, size, (g, dt, now, width, height) => {
    if (now - checked > 1.5 || !dt) { checked = now; readWords() }
    breeze += (vx * 34 - breeze) * Math.min(1, dt * 2); vx *= Math.exp(-dt * 3); const wind = 9 + 7 * Math.sin(now * .37) + breeze
    flakes.forEach((f, i) => {
      if (dt) { const dx = f.x - px, dy = f.y - py, d = Math.hypot(dx, dy) || 1, push = Math.max(0, 1 - d / 90) * 240; f.vx += (wind * f.z + 9 * Math.sin(now * 1.1 + f.sway) - f.vx) * Math.min(1, dt * 1.6) + dx / d * push * dt * 3; f.vy += (16 + 26 * f.z - f.vy) * Math.min(1, dt * 1.6) + dy / d * push * dt * 3; f.x += f.vx * dt; f.y += f.vy * dt; f.turn += f.spin * dt; if (f.y > height + 14 || f.x > width + 46 || f.x < -46 || f.y < -60) flakes[i] = f = born(width, height, f.y > height || f.y < -20) }
      const r = 1 + 2.1 * f.z; const hidden = words.some(q => f.x > q.l && f.x < q.r && f.y > q.t && f.y < q.b) ? .1 : 1; f.quiet = dt ? f.quiet + (hidden - f.quiet) * Math.min(1, dt * 7) : hidden; g.globalAlpha = clamp(.28 + .5 * f.z, 0, .9) * f.quiet; if (f.kind) { g.save(); g.translate(f.x, f.y); g.rotate(f.turn); g.drawImage(stars![f.kind - 1]!, -r * 2.5, -r * 2.5, r * 5, r * 5); g.restore() } else { g.fillStyle = '#fff'; g.beginPath(); g.arc(f.x, f.y, r * .8, 0, 7); g.fill() }
    }); g.globalAlpha = 1
    // By itself snow falls slowly: every second picture is enough until somebody waves at it.
    return performance.now() - at < 1200 || Math.abs(breeze) > 2 ? 0 : 24
  })
  const move = (e: PointerEvent) => { const box = canvas.getBoundingClientRect(), now = performance.now(), x = e.clientX - box.left; if (at && now - at < 120) vx = clamp((x - px) / Math.max(8, now - at), -3, 3); px = x; py = e.clientY - box.top; at = now }, leave = () => { px = py = -999 }
  addEventListener('pointermove', move, { passive: true }); document.documentElement.addEventListener('pointerleave', leave)
  return () => { stop(); removeEventListener('pointermove', move); document.documentElement.removeEventListener('pointerleave', leave) }
}

/** Snow inside a round glass. `shake` lifts it all from the bottom. */
export function globeSnow(canvas: HTMLCanvasElement, count = 34) {
  type Grain = { x: number; y: number; vx: number; vy: number; r: number }
  const grains: Grain[] = Array.from({ length: count }, (_, i) => { const a = .25 + i / count * (Math.PI - .5); return { x: Math.cos(a) * .82, y: Math.sin(a) * .82 + .02, vx: 0, vy: 0, r: .028 + .03 * Math.random() } }); let whirl = 0, idle = 2.5
  const step = (dt: number, now: number) => { whirl *= Math.exp(-dt * .9); idle -= dt; if (idle < 0) { idle = 12 + Math.random() * 8; if (!modelAtWork(canvas)) whirl = Math.max(whirl, 1.2) } for (const p of grains) { const q = Math.hypot(p.x, p.y), flow = whirl * (1 - q * .4); p.vx += (-p.y * flow * 1.9 + .3 * whirl * Math.sin(now * 5 + p.r * 900) - p.vx) * Math.min(1, dt * 4); p.vy += (p.x * flow * 1.9 - whirl * .75 * Math.cos(p.x * 4 + now) + .22 + p.r * 2.4 - p.vy) * Math.min(1, dt * 4); p.x += p.vx * dt; p.y += p.vy * dt; const d = Math.hypot(p.x, p.y); if (d > .86) { p.x *= .86 / d; p.y *= .86 / d; if (whirl < .5) { p.vx *= .5; p.vy *= .3 } } } }
  const { stop, wake } = living(canvas, () => undefined, (g, dt, now, width) => { if (dt) step(dt, now); const half = width / 2; g.fillStyle = '#fff'; for (const p of grains) { g.globalAlpha = .92; g.beginPath(); g.arc(half + p.x * half, half + p.y * half, Math.max(.7, p.r * half), 0, 7); g.fill() } g.globalAlpha = 1
    // Everything lies on the bottom: sleep until the next breath of wind.
    if (whirl > .06 || grains.some(p => Math.hypot(p.vx, p.vy) > .03 && Math.hypot(p.x, p.y) < .84)) return whirl > 1.3 ? 0 : 24; const quiet = idle; idle = 0; return quiet * 1000 })
  return { stop, shake: (power = 3.2) => { if (!calmMotion()) { whirl = Math.min(4.6, whirl + power); idle = 9; wake() } } }
}
