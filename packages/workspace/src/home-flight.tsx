/** The space trial of the home page: how much fuel takes a rocket to the Moon, and what happens when it is not enough. */
import { useEffect, useRef, useState } from 'react'
import moon from './media/home/moon.webp'
import launch from './media/home/launch.webp'
import rocket from './media/home/rocket.webp'
import { MOON_SPEED, ORBIT_SPEED, flightEnd, speedFor } from './home-puzzles'
import type { MoonGlobe } from './moon-globe'
import { SnowCap } from './winter'

type Note = { tone?: 'ok' | 'no'; title?: string; text: string }
const decimal = (value: number) => value.toFixed(1).replace('.', ',')
const calm = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
const words = {
  ru: {
    space: 'Космос', question: 'Сколько топлива нужно до Луны?', fuel: 'Топливо от массы ракеты', go: 'Пуск', lesson: 'Открыть урок', moon: 'Луна', rocket: 'Ракета на стартовом столе',
    speed: 'Скорость', kms: 'км/с', orbit: 'орбита', need: 'До Луны нужна скорость 12,5 км/с.', flying: 'Разгоняемся…', landing: 'Топлива хватило. Садимся…', falling: 'Земля тянет ракету обратно…', circling: 'Летим вокруг Земли…',
    out: (v: string) => `Топливо кончилось: ${v}\u00a0км\u2060/\u2060с`, fall: 'Земля вернула ракету. Для орбиты нужно 9,4 км/с, для Луны 12,5.', round: (v: string) => `Вышли на орбиту Земли, а до Луны не хватило ${v} км/с.`,
    down: 'Сели на Луну', arrived: (fuel: number) => `${fuel}% массы ракеты ушло на топливо. На посадку у корабля свой запас.`,
  },
  kk: {
    space: 'Ғарыш', question: 'Айға жету үшін қанша отын керек?', fuel: 'Зымыран массасындағы отын', go: 'Ұшыру', lesson: 'Сабақты ашу', moon: 'Ай', rocket: 'Ұшыру алаңындағы зымыран',
    speed: 'Жылдамдық', kms: 'км/с', orbit: 'орбита', need: 'Айға жету үшін 12,5 км/с жылдамдық керек.', flying: 'Жылдамдық жинап жатырмыз…', landing: 'Отын жетті. Қонып жатырмыз…', falling: 'Жер зымыранды кері тартып жатыр…', circling: 'Жерді айналып ұшып жүрміз…',
    out: (v: string) => `Отын таусылды: ${v}\u00a0км\u2060/\u2060с`, fall: 'Жер зымыранды қайтарып алды. Орбитаға 9,4 км/с, Айға 12,5 км/с керек.', round: (v: string) => `Жер орбитасына шықтық, бірақ Айға ${v} км/с жетпей қалды.`,
    down: 'Айға қондық', arrived: (fuel: number) => `Зымыран массасының ${fuel}%-ы отын болды. Қонуға кеменің өз қоры бар.`,
  },
} as const

/** The end of the scale, a little past the Moon. */
const SCALE = 17
const smooth = (k: number) => { const q = Math.min(1, Math.max(0, k)); return q * q * (3 - 2 * q) }
/** Where on the edge of the Moon the ship stands, in degrees from the top. */
const SPOT = -38

export function FlightTrial({ lang }: { lang: 'ru' | 'kk' }) {
  const t = words[lang], sky = useRef<HTMLDivElement>(null), ship = useRef<HTMLDivElement>(null), disc = useRef<HTMLDivElement>(null), lander = useRef<HTMLDivElement>(null), bar = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null), globe = useRef<MoonGlobe | null>(null), frame = useRef(0)
  const [fuel, setFuel] = useState(85), [busy, setBusy] = useState(false), [note, setNote] = useState<Note | null>(null), [ready, setReady] = useState(false)
  useEffect(() => {
    // The globe is heavy, so it loads only when the tile is near.
    let live = true; const node = sky.current
    const near = new IntersectionObserver(e => {
      if (!e.some(x => x.isIntersecting)) return
      near.disconnect(); void import('./moon-globe').then(({ moonGlobe }) => { if (live && canvas.current) globe.current = moonGlobe(canvas.current, () => { if (live) setReady(true) }) }).catch(() => {})
    }, { rootMargin: '600px' })
    if (node) near.observe(node)
    return () => { live = false; near.disconnect(); cancelAnimationFrame(frame.current); globe.current?.dispose(); globe.current = null }
  }, [])
  const gauge = (v: number) => { const node = bar.current; if (!node) return; node.style.setProperty('--v', String(Math.min(1, v / SCALE))); node.querySelector('output')!.textContent = `${decimal(v)} ${t.kms}` }
  function rest() {
    const body = ship.current!, small = lander.current!
    body.style.transform = body.style.opacity = ''; body.dataset.burn = 'false'; body.dataset.lost = '0'; small.style.opacity = '0'; small.dataset.burn = small.dataset.dust = 'false'; globe.current?.hold(false)
  }
  function fly() {
    const speed = speedFor(fuel), end = flightEnd(speed), body = ship.current, small = lander.current, box = sky.current?.getBoundingClientRect(), ball = disc.current?.getBoundingClientRect()
    const say = () => setNote(end === 'moon' ? { tone: 'ok', title: t.down, text: t.arrived(fuel) } : { tone: 'no', title: t.out(decimal(speed)), text: end === 'orbit' ? t.round(decimal(MOON_SPEED - speed)) : t.fall })
    const finish = () => { setBusy(false); say() }
    cancelAnimationFrame(frame.current); gauge(0); if (!body || !small || !box || !ball) { finish(); return }
    rest()
    const stand = (up: number) => { const a = SPOT * Math.PI / 180, r = ball.width / 2; return [ball.left - box.left + r + Math.sin(a) * (r + up), ball.top - box.top + r - Math.cos(a) * (r + up)] as const }
    const put = (up: number) => { const [x, y] = stand(up); small.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%) rotate(${SPOT}deg)` }
    if (calm()) { gauge(speed); if (end === 'moon') { put(0); small.style.opacity = '1'; body.style.opacity = '0'; globe.current?.hold(true) } finish(); return }
    const from = body.getBoundingClientRect(), x0 = from.left + from.width / 2 - box.left, y0 = from.top + from.height / 2 - box.top, W = box.width, H = box.height
    const burnTime = 700 + 2100 * speed / MOON_SPEED, begin = performance.now(), [mx, top] = stand(ball.width * .42), my = end === 'moon' ? Math.max(H * .08, top) : H * .27
    setBusy(true); setNote({ text: t.flying }); let told = false
    const place = (x: number, y: number, turn: number, scale: number) => { body.style.transform = `translate(${x - x0}px, ${y - y0}px) rotate(${turn}deg) scale(${scale})` }
    const step = (now: number) => {
      const time = Math.max(0, now - begin), k = Math.min(1, time / burnTime), v = speed * k ** 1.35, after = time - burnTime; let over = false
      gauge(v); body.dataset.burn = String(k < 1); body.dataset.lost = v >= ORBIT_SPEED ? '2' : v >= 5 ? '1' : '0'
      // The climb is the same for everyone until the fuel ends: first straight up, then to the side.
      const climb = (q: number): readonly [number, number, number, number] => { const s = smooth(q) * .6 + q * .4, u = 1 - s, cx = x0 + W * .02, cy = my + H * .02; return [u * u * x0 + 2 * u * s * cx + s * s * mx, u * u * y0 + 2 * u * s * cy + s * s * my, 62 * s ** 1.7, 1 - .84 * s ** .8] }
      const share = Math.min(1, v / MOON_SPEED * (end === 'moon' ? MOON_SPEED / speed : 1)), [x, y, turn, scale] = climb(end === 'moon' ? share : share * .8)
      if (after > 0 && !told && end !== 'moon') { told = true; setNote({ tone: 'no', title: t.out(decimal(speed)), text: end === 'orbit' ? t.circling : t.falling }) }
      if (after <= 0) place(x, y, turn, scale)
      else if (end === 'moon') {
        // The last stage is left behind; the small ship brakes with its own engine and stands on the edge of the globe.
        const q = Math.min(1, after / 2300); if (!told) { told = true; setNote({ text: t.landing }); globe.current?.hold(true) }
        place(x, y, turn, scale); body.style.opacity = String(1 - smooth(after / 350)); small.style.opacity = String(smooth(after / 300)); put(ball.width * .42 * (1 - q) ** 1.7)
        small.dataset.burn = String(q < .97); small.dataset.dust = String(q > .72); over = after > 2700
      } else if (end === 'orbit') {
        // Round the Earth: away behind the right edge, back from the left one, and so on.
        const q = after / 3400, ahead = (x / W + q * 2.3) % 1.24, across = ahead - .12, loop = x / W + q * 2.3 > 1.12
        place((loop ? across : x / W + q * 2.3) * W, y + (loop ? H * .02 * Math.sin(across * 6) : 0), turn + (90 - turn) * smooth(q * 5), scale + .2 * smooth(q * 4)); over = q >= 1
      } else {
        const q = Math.min(1, after / 1900), fall = q * q
        place(x + W * .15 * q, y + (y0 + H * .1 - y) * fall - H * .035 * Math.sin(Math.min(1, q * 2.2) * Math.PI), turn + 150 * smooth(q), scale); body.style.opacity = String(1 - smooth((q - .82) / .18)); over = q >= 1
      }
      if (!over) { frame.current = requestAnimationFrame(step); return }
      finish(); if (end !== 'moon') { body.style.opacity = '0'; frame.current = requestAnimationFrame(() => { rest() }) }
    }
    frame.current = requestAnimationFrame(step)
  }
  return <article className="hl-tile hl-space" data-home-trial="flight">
    <div className="hl-sky" ref={sky}>
      <img className="hl-sky__ground" src={launch} alt="" loading="lazy"/>
      <div className="hl-sky__title"><h3>{t.space}</h3><p>{t.question}</p></div>
      <div className="hl-sky__moon" ref={disc} data-ready={ready} role="img" aria-label={t.moon}><img src={moon} alt="" loading="lazy"/><canvas ref={canvas} aria-hidden="true"/></div>
      <div className="hl-sky__lander" ref={lander} aria-hidden="true" data-burn="false" data-dust="false"><i/><svg viewBox="0 0 40 34" width="40" height="34">
        <path d="M11 23 4 32M29 23l7 9M15 24l-3 8M25 24l3 8" stroke="#d5dce3" strokeWidth="1.8" strokeLinecap="round"/><path d="M1.5 32.6h6M32.5 32.6h6" stroke="#e6a63f" strokeWidth="2.2" strokeLinecap="round"/>
        <path d="M9 15h22l2 4-2 5H9l-2-5z" fill="#d9942f"/><path d="M9 15h8l-2 9H9l-2-5z" fill="#f3c063"/><path d="M12 15c0-7 3-11 8-11s8 4 8 11z" fill="#e9edf1"/><path d="M12 15c0-7 3-11 8-11-3 2-4 6-4 11z" fill="#fff"/><circle cx="21" cy="10" r="2.5" fill="#1c3b5c"/><path d="M20 4V1" stroke="#d5dce3" strokeWidth="1.4"/></svg></div>
      <div className="hl-sky__ship" ref={ship} data-lost="0"><i aria-hidden="true"/><img src={rocket} alt={t.rocket} loading="lazy"/><img src={rocket} alt="" aria-hidden="true" loading="lazy"/><img src={rocket} alt="" aria-hidden="true" loading="lazy"/></div>
    </div>
    <div className="hl-tile__body">
      <label className="hl-slider" htmlFor="hl-fuel">{t.fuel}<output>{fuel}%</output></label>
      <input id="hl-fuel" type="range" min={70} max={97} value={fuel} disabled={busy} aria-valuetext={`${fuel}%`} onChange={e => setFuel(+e.currentTarget.value)}/>
      <div className="hl-speed" ref={bar} aria-hidden="true"><p>{t.speed}<output>0,0 {t.kms}</output></p>
        <div><i/>{([[ORBIT_SPEED, t.orbit], [MOON_SPEED, t.moon]] as const).map(([v, name]) => <span key={v} style={{ insetInlineStart: `${v / SCALE * 100}%` }}><em><b>{decimal(v)}</b> {name}</em></span>)}</div></div>
      <div className="hl-launch"><button type="button" className="hl-btn hl-btn--light" disabled={busy} data-home-launch onClick={fly}>{t.go}<SnowCap seed={8} size={.45}/></button>
        <p className="hl-note" role="status" data-tone={note?.tone}>{note?.title && <b>{note.title}</b>}{note?.text ?? t.need}</p></div>
      <a className="hl-more" href="#learn/moon-phases">{t.lesson} <span aria-hidden="true">→</span></a>
    </div>
  </article>
}
