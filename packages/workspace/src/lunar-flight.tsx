import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent, RefObject } from 'react'
import {
  advanceFlight, FLIGHT_BOUNDS, FLIGHT_GOALS, FLIGHT_REQUIRED, flightSamples,
  inspectDesign, replayFlight, resetFlight, startFlight,
  type FlightInput, type FlightState, type LunarProject,
} from './lunar-model'
import { FlightCredits, LunarFlightView } from './lunar-flight-view'
import './lunar-flight.css'

type Props = {
  lang: 'ru' | 'kk'
  project: LunarProject
  active?: boolean
  platform?: 'web' | 'desktop' | 'mobile'
  onChange: (next: LunarProject) => void
  onEdit?: () => void
  onLearn?: () => void
  flushRef?: RefObject<(() => LunarProject) | null>
}

const words = {
  ru: {
    title: 'Земля → Луна', learn: 'Как работают координаты?', start: 'Начать полёт', edit: 'К сборке', pause: 'Пауза',
    resume: 'Продолжить', restart: 'Заново', forward: 'Вперёд', back: 'Назад', boost: 'Рывок',
    controls: 'Управление', stick: 'Влево, вправо, вверх и вниз', source: 'Изображения и авторы',
    incomplete: 'Добавь купол и панель в конструкторе.',
    ready: 'Собери три звезды в золотых кольцах. Финиш — голубое кольцо у Луны.',
    playing: 'Удерживай «Вперёд». Меняй направление джойстиком или тяни по сцене.',
    paused: 'Пауза', won: 'Ты на Луне!', empty: 'Заряд закончился',
    short: 'Не хватает звёзд. Можно вернуться назад.',
    keys: 'W / S — вперёд и назад. Стрелки — в стороны, вверх и вниз. Shift — рывок. P — пауза.',
    help: 'Можно остановиться и осмотреться: без движения заряд не тратится. В свободной камере перетаскивание меняет только ракурс.',
    rules: 'Звёзды приносят очки. Касание красного препятствия отнимает 3 единицы один раз. Рывок быстрее, но расходует вдвое больше заряда за секунду.',
    charge: 'Заряд', score: 'Очки', goals: 'Звёзды', hits: 'Касания', elapsed: 'В движении', sec: 'с',
    forecast: 'Сколько заряда останется на Луне?', optional: 'Прогноз по желанию', predicted: 'Прогноз',
    diff: 'Разница', noFinish: 'Сравнить прогноз можно после финиша.', bonus: 'За звезду', initial: 'На старте',
    chart: 'Заряд во времени', history: 'Журнал полёта', now: 'Сейчас', prior: 'Прошлый',
    result: 'Результат', playingResult: 'В пути', emptyResult: 'Без заряда', wonResult: 'Луна',
    compare: 'Два полёта', retry: 'Измени сборку или пройди другой путь и сравни результаты.',
    review: 'Просмотр записи', live: 'К итогу', intro: 'Здесь появятся измерения твоего полёта.',
    spent: 'Потрачено', position: 'Положение в игре', field: 'Игровая сцена', expand: 'На весь экран', collapse: 'Свернуть', pose: 'Повернуть модель',
    yaw: 'Поворот', pitch: 'Наклон', roll: 'Крен', reset: 'Сбросить', poseHelp: 'Меняется только вид аппарата. Направление движения задаёшь отдельно.',
    historyNote: 'По времени управления с шагом в полсекунды и в момент остановки.',
  },
  // kk_review_pending
  kk: {
    title: 'Жер → Ай', learn: 'Координаталар қалай жұмыс істейді?', start: 'Ұшуды бастау', edit: 'Құрастыруға оралу', pause: 'Кідірту',
    resume: 'Жалғастыру', restart: 'Қайта бастау', forward: 'Алға', back: 'Артқа', boost: 'Серпін',
    controls: 'Басқару', stick: 'Солға, оңға, жоғары және төмен', source: 'Суреттер мен авторлар',
    incomplete: 'Құрастырғышта күмбез бен панель қос.',
    ready: 'Алтын сақиналардан үш жұлдыз жина. Мәре — Ай жанындағы көгілдір сақина.',
    playing: '«Алға» түймесін басып тұр. Бағытты джойстикпен не экранды сипап өзгерт.',
    paused: 'Ойын кідіртілді', won: 'Айға жеттің!', empty: 'Қуат таусылды',
    short: 'Жұлдыздар жетпейді. Артқа оралуға болады.',
    keys: 'W / S — алға және артқа. Көрсеткілер — екі жаққа, жоғары және төмен. Shift — серпін. P — кідірту.',
    help: 'Тоқтап, айналаға қарауға болады: қозғалыс болмаса, қуат жұмсалмайды. Еркін камерада экранды сипағанда тек көру бұрышы өзгереді.',
    rules: 'Жұлдыз жинасаң, ұпай аласың. Қызыл кедергіге тисең, бір рет 3 қуат жоғалтасың. Серпін жылдамырақ, бірақ секундына екі есе көп қуат жұмсайды.',
    charge: 'Қуат', score: 'Ұпай', goals: 'Жұлдыз', hits: 'Жанасу', elapsed: 'Қозғалыс уақыты', sec: 'с',
    forecast: 'Айға жеткенде қанша қуат қалады?', optional: 'Болжам жасау міндетті емес', predicted: 'Болжам',
    diff: 'Айырма', noFinish: 'Болжамды Айға жеткен соң салыстыра аласың.', bonus: 'Бір жұлдызға', initial: 'Бастапқы қуат',
    chart: 'Уақыт пен қуат', history: 'Ұшу журналы', now: 'Қазір', prior: 'Алдыңғы',
    result: 'Нәтиже', playingResult: 'Жолда', emptyResult: 'Қуат жоқ', wonResult: 'Ай',
    compare: 'Екі ұшу', retry: 'Бөлшектерді өзгерт немесе басқа жолмен жүріп, нәтижені салыстыр.',
    review: 'Жазбаны қарау', live: 'Нәтижеге оралу', intro: 'Ұшу көрсеткіштері осы жерде пайда болады.',
    spent: 'Жұмсалғаны', position: 'Ойындағы орын', field: 'Ойын алаңы', expand: 'Толық экран', collapse: 'Кішірейту', pose: 'Үлгіні бұру',
    yaw: 'Бұрылыс', pitch: 'Еңіс', roll: 'Қисаю', reset: 'Бастапқы қалып', poseHelp: 'Аппараттың көрінісі ғана өзгереді. Қозғалыс бағытын бөлек таңдайсың.',
    historyNote: 'Басқару кезінде жарты секунд сайын және тоқтаған сәттегі деректер.',
  },
} as const
type Copy = typeof words[Props['lang']]
type Axis = Partial<FlightInput>
const actions: Record<string, Axis> = {
  KeyW: { z: 1 }, KeyS: { z: -1 }, KeyA: { x: -1 }, KeyD: { x: 1 },
  KeyE: { y: 1 }, KeyQ: { y: -1 }, Space: { z: 1 },
  ArrowRight: { x: 1 }, ArrowLeft: { x: -1 }, ArrowUp: { y: 1 }, ArrowDown: { y: -1 },
  ShiftLeft: { boost: true }, ShiftRight: { boost: true },
}
const buttons = { forward: { z: 1 }, back: { z: -1 }, boost: { boost: true } }
const clamp = (v: number) => Math.max(-1, Math.min(1, v))
const round = (v: number) => Math.round(v * 1000) / 1000
const n = (v: number) => (Math.round(v * 10) / 10).toString().replace('.', ',')
const diff = (v: number) => (Math.round(v * 10) > 0 ? '+' : '') + n(v)

// Pointer travel is calibrated to the displayed control, never a device's pixels.
type Grip = { id: number; x: number; y: number; radius: number }
function stick(grip: Grip, e: PointerEvent) {
  const dx = (e.clientX - grip.x) / grip.radius, dy = (grip.y - e.clientY) / grip.radius
  const length = Math.hypot(dx, dy)
  const scale = length < .1 ? 0 : Math.min(1, (length - .1) / .9) / length
  return { x: dx * scale, y: dy * scale }
}

// The frame loop owns a transient snapshot. Commit at most every 250 ms
// during a hold; always drain the last frame on release, blur, save or finish.
function useFlight({ project, onChange, active = true, flushRef }: Props) {
  const draft = useRef(project)
  const sent = useRef(project)
  const animation = useRef({ id: 0, at: 0, published: 0 })
  const held = useRef(new Map<string, Axis>())
  const grip = useRef<Grip | null>(null)
  const [axis, setAxis] = useState<FlightInput>({ x: 0, y: 0, z: 0 })
  const input = useRef(axis)
  const [flight, show] = useState(project.flight ?? null)
  const [paused, setPaused] = useState(!!flight?.elapsed && flight.status === 'playing')
  const frozen = useRef(paused)
  const viewport = useRef<HTMLDivElement>(null)
  function publish() {
    if (sent.current !== draft.current) {
      sent.current = draft.current
      animation.current.published = performance.now()
      onChange(draft.current)
    }
    return draft.current
  }
  function stop() {
    cancelAnimationFrame(animation.current.id)
    animation.current.id = 0
    held.current.clear()
    grip.current = null
    input.current = { x: 0, y: 0, z: 0 }
    setAxis(input.current)
  }
  function advance(now: number) {
    const loop = animation.current
    const elapsed = (now - loop.at) / 1000
    if (elapsed <= 0) return
    loop.at = now
    const p = draft.current
    if (elapsed > .25 || frozen.current || p.flight?.status !== 'playing') return
    const next = advanceFlight(p.design, p.flight, input.current, Math.min(.1, elapsed))
    if (next === p.flight) return
    draft.current = { ...p, flight: next }
    show(next)
    if (next.status !== 'playing') stop()
    if (next.status !== 'playing' || now - loop.published >= 250) publish()
  }
  function frame(now: number) {
    if (!animation.current.id) return
    advance(now)
    if (animation.current.id) animation.current.id = requestAnimationFrame(frame)
  }
  function source(id: string, value?: Axis) {
    if (!active || frozen.current || draft.current.flight?.status !== 'playing') return
    const sources = held.current
    if (!value && !sources.has(id)) return
    const now = performance.now()
    if (animation.current.id) advance(now)
    if (draft.current.flight?.status !== 'playing') return
    if (value) sources.set(id, value)
    else sources.delete(id)
    const next: FlightInput = { x: 0, y: 0, z: 0, boost: false }
    for (const v of sources.values()) {
      next.x += v.x ?? 0; next.y += v.y ?? 0; next.z += v.z ?? 0
      next.boost ||= !!v.boost
    }
    next.x = clamp(next.x); next.y = clamp(next.y); next.z = clamp(next.z)
    input.current = next
    setAxis(next)
    if (!next.x && !next.y && !next.z) {
      cancelAnimationFrame(animation.current.id)
      animation.current.id = 0
      publish()
    } else if (!animation.current.id) {
      animation.current.at = now
      animation.current.id = requestAnimationFrame(frame)
    }
  }
  function clear() {
    if (animation.current.id) advance(performance.now())
    stop()
    publish()
  }
  function pause(value = !frozen.current) {
    if (draft.current.flight?.status !== 'playing') return
    clear()
    frozen.current = value
    setPaused(value)
    if (!value) viewport.current?.focus({ preventScroll: true })
  }
  function begin() {
    if (!active || !inspectDesign(project.design).ready) return
    stop()
    const next = startFlight(project.design)
    draft.current = { ...(draft.current.flight ? resetFlight(draft.current) : draft.current), flight: next }
    frozen.current = false
    setPaused(false)
    show(next)
    publish()
    viewport.current?.focus({ preventScroll: true })
    viewport.current?.scrollIntoView({ block: 'start' })
  }
  function setForecast(value: string) {
    if (!/^[0-9]{0,2}$/.test(value) || draft.current.flight?.elapsed) return
    draft.current = { ...draft.current, flightForecast: value === '' ? null : Number(value) }
    publish()
  }
  function key(e: KeyboardEvent<HTMLDivElement>) {
    if (e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement ||
        draft.current.flight?.status !== 'playing' || e.defaultPrevented) return
    if (e.code === 'Space' && e.target instanceof HTMLButtonElement) return
    if (!actions[e.code] && e.code !== 'KeyP') return
    e.preventDefault()
    if (e.repeat) return
    if (e.code === 'KeyP') pause()
    else source(e.code, actions[e.code])
  }
  function drag(e: PointerEvent<HTMLDivElement>, joystick: boolean) {
    if (!joystick && !(e.target as Element).closest('canvas[data-flight-canvas][data-camera=chase]')) return
    if (grip.current || e.button !== 0 || paused || flight?.status !== 'playing') return
    const el = e.currentTarget, rect = el.getBoundingClientRect()
    const size = Math.min(rect.width, rect.height)
    grip.current = { id: e.pointerId, x: joystick ? rect.left + rect.width / 2 : e.clientX,
      y: joystick ? rect.top + rect.height / 2 : e.clientY, radius: joystick ? size * .38 : Math.max(34, size * .23) }
    el.setPointerCapture(e.pointerId)
    source('touch' + e.pointerId, stick(grip.current, e))
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (grip.current?.id === e.pointerId) source('touch' + e.pointerId, stick(grip.current, e))
  }
  function release(e: PointerEvent) {
    if (grip.current?.id === e.pointerId) grip.current = null
    source('touch' + e.pointerId)
  }
  useLayoutEffect(() => {
    if (project === sent.current) return
    stop()
    draft.current = sent.current = project
    show(project.flight ?? null)
    frozen.current = !!project.flight?.elapsed && project.flight.status === 'playing'
    setPaused(frozen.current)
  }, [project])
  useLayoutEffect(() => {
    if (!flushRef) return
    flushRef.current = () => {
      if (animation.current.id) advance(performance.now())
      return publish()
    }
    return () => { flushRef.current = null }
  }, [flushRef])
  useLayoutEffect(() => {
    if (!active) { pause(true); return }
    const up = (e: globalThis.KeyboardEvent) => source(e.code)
    const blur = () => pause(true)
    const hidden = () => { if (document.hidden) blur() }
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      cancelAnimationFrame(animation.current.id)
      animation.current.id = 0
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', blur)
      document.removeEventListener('visibilitychange', hidden)
    }
  }, [active])
  return { flight, paused, axis, viewport, begin, pause, setForecast, key, clear, source, drag, move,
    releaseProps: { onPointerCancel: release, onPointerUp: release, onLostPointerCapture: release } }
}

type Samples = ReturnType<typeof flightSamples>

function ChargeTrace({ current, prior, t }: { current: Samples; prior: Samples; t: Copy }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const node = ref.current
    const ctx = node?.getContext('2d')
    if (!node || !ctx) return
    const draw = () => {
      const w = node.clientWidth
      if (!w) return
      const scale = Math.min(window.devicePixelRatio || 1, 2)
      node.width = Math.round(w * scale)
      node.height = Math.round(144 * scale)
      ctx.setTransform(scale, 0, 0, scale, 0, 0)
      const duration = Math.max(1, current.at(-1)?.elapsed ?? 0, prior.at(-1)?.elapsed ?? 0)
      const top = Math.max(1, current[0]?.charge ?? 0, prior[0]?.charge ?? 0)
      const x = (v: number) => 26 + (w - 48) * v / duration
      const y = (v: number) => 116 - 102 * v / top
      ctx.font = '12px system-ui'
      ctx.fillStyle = '#4b6074'
      ctx.textAlign = 'right'
      ctx.strokeStyle = '#d7e3ec'
      for (const amount of [0, Math.round(top / 2), top]) {
        ctx.fillText(String(amount), 20, y(amount) + 4)
        ctx.beginPath(); ctx.moveTo(x(0), y(amount)); ctx.lineTo(x(duration), y(amount)); ctx.stroke()
      }
      ctx.textAlign = 'center'
      ctx.fillText('0', x(0), 136)
      ctx.fillText(n(duration) + ' ' + t.sec, x(duration), 136)
      for (const line of [prior, current]) {
        const last = line.at(-1)
        if (!last) continue
        ctx.strokeStyle = line === prior ? '#9a501f' : '#006c60'
        ctx.setLineDash(line === prior ? [5, 4] : [])
        ctx.lineWidth = 2.5
        ctx.beginPath()
        for (const sample of line) ctx.lineTo(x(sample.elapsed), y(sample.charge))
        ctx.stroke()
        ctx.beginPath()
        ctx.arc(x(last.elapsed), y(last.charge), 3.7, 0, 2 * Math.PI)
        ctx.fillStyle = ctx.strokeStyle
        ctx.fill()
      }
    }
    draw()
    const observer = new ResizeObserver(draw)
    observer.observe(node)
    return () => observer.disconnect()
  }, [current, prior, t])
  return <canvas data-testid="flight-chart" className="lf-chart" ref={ref} aria-label={t.chart} role="img"/>
}

function History({ data, t, past = false }: { data: Samples; t: Copy; past?: boolean }) {
  return <details data-testid={past ? 'flight-prior-history' : 'flight-history'}>
    <summary>{t.history}{past ? ' · ' + t.prior : ''}</summary>
    <p>{t.historyNote}</p>
    <div className="lf-scroll" role="region" tabIndex={0} aria-label={t.history}>
      <table><thead><tr><th>{t.sec}</th><th>{t.charge}</th><th>{t.goals}</th><th>{t.hits}</th><th>{t.score}</th></tr></thead>
        <tbody>{data.map(s => <tr key={s.elapsed}>
          <th scope="row">{n(s.elapsed)}</th><td>{n(s.charge)}</td><td>{s.goals}</td><td>{s.hits}</td><td>{s.score}</td>
        </tr>)}</tbody>
      </table>
    </div>
  </details>
}

const Recordings = memo(function Recordings({ project, t }: { project: LunarProject; t: Copy }) {
  const { flight, design, previousFlight: before, flightForecast } = project
  const current = useMemo(() => flight ? flightSamples(design, flight) : [], [design, flight])
  const prior = useMemo(() => before ? flightSamples(before.design, before.flight) : [], [before])
  const old = before?.flight
  const result = (s: FlightState) => s.status === 'won' ? t.wonResult : s.status === 'empty' ? t.emptyResult : t.playingResult
  return <div className="lf-record">
    <h3>{t.chart}</h3>
    {!flight?.elapsed && !old ? <p>{t.intro}</p> : <>
      <div className="lf-legend"><span>{t.now}</span>{old && <span>{t.prior}</span>}</div>
      <ChargeTrace current={current} prior={prior} t={t}/>
    </>}
    {flight && <History data={current} t={t}/>}
    {old && <History data={prior} t={t} past/>}
    {before && old && flight && <div data-testid="flight-compare" data-prev-status={old.status}
      data-prev-charge={round(old.charge)} data-prev-score={old.score} data-delta-charge={round(flight.charge - old.charge)}
      data-delta-score={flight.score - old.score}>
      <table className="lf-comparison">
        <thead><tr><th>{t.compare}</th><th>{t.prior}</th><th>{t.now}</th></tr></thead>
        <tbody>
          <tr><th scope="row">{t.result}</th><td>{result(old)}</td><td>{result(flight)}</td></tr>
          <tr><th scope="row">{t.initial}</th><td>{prior[0]?.charge}</td><td>{current[0]?.charge}</td></tr>
          <tr><th scope="row">{t.bonus}</th><td>{10 + inspectDesign(before.design).bonus}</td><td>{10 + inspectDesign(design).bonus}</td></tr>
          <tr><th scope="row">{t.predicted}</th><td>{before.forecast ?? '·'}</td><td>{flightForecast ?? '·'}</td></tr>
          <tr><th scope="row">{t.elapsed}, {t.sec}</th><td>{n(old.elapsed)}</td><td>{n(flight.elapsed)}</td></tr>
          <tr><th scope="row">{t.goals}</th><td>{old.goals.length}</td><td>{flight.goals.length}</td></tr>
          <tr><th scope="row">{t.hits}</th><td>{old.hits.length}</td><td>{flight.hits.length}</td></tr>
          <tr><th scope="row">{t.charge}</th><td>{n(old.charge)}</td><td>{n(flight.charge)}</td></tr>
          <tr><th scope="row">{t.score}</th><td>{old.score}</td><td>{flight.score}</td></tr>
        </tbody>
      </table>
      {flight.status !== 'playing' && <p className="lf-difference">{t.diff}: {t.score} {diff(flight.score - old.score)} · {t.charge} {diff(flight.charge - old.charge)}</p>}
    </div>}
    {flight && flight.status !== 'playing' && <p>{t.retry}</p>}
  </div>
})

const neutral = { yaw: 0, pitch: 0, roll: 0 }
const angles = ['yaw', 'pitch', 'roll'] as const

export function LunarFlight(props: Props) {
  const { lang, project, active = true, onEdit } = props
  const { design, flightForecast: forecast } = project
  const t = words[lang]
  const control = useFlight(props)
  const { flight, axis, paused } = control
  const [review, setReview] = useState<{ flight: FlightState; time: number } | null>(null)
  const [wide, setWide] = useState(false)
  const [pose, setPose] = useState(neutral)
  const [rotate, setRotate] = useState(false)
  const deck = useRef<HTMLDivElement>(null)
  const expandButton = useRef<HTMLButtonElement>(null)
  const { ready, charge, bonus } = inspectDesign(design)
  const running = flight?.status === 'playing'
  const state = !ready ? 'incomplete' : !flight ? 'ready' : running && paused ? 'paused' : flight.status
  const ended = flight && !running
  const viewing = ended && review?.flight === flight && review.time < flight.elapsed
  const shown = viewing ? replayFlight(design, flight, review.time) : flight
  const error = flight?.status === 'won' && forecast != null ? flight.charge - forecast : null
  const needsStars = running && !paused && flight.z >= FLIGHT_BOUNDS.z - .1 && flight.goals.length < FLIGHT_REQUIRED
  const poseRadians = useMemo(() => ({
    yaw: pose.yaw * Math.PI / 180, pitch: pose.pitch * Math.PI / 180, roll: pose.roll * Math.PI / 180,
  }), [pose])
  function toggleWide() {
    control.clear()
    setWide(!wide)
    if (wide) expandButton.current?.focus({ preventScroll: true })
    else control.viewport.current?.focus({ preventScroll: true })
  }
  useLayoutEffect(() => { if (!active) setWide(false) }, [active])
  function key(e: KeyboardEvent<HTMLDivElement>) {
    if (wide && e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation(); toggleWide(); return
    }
    if (wide && e.key === 'Tab') {
      const list = deck.current?.querySelectorAll<HTMLElement>('button:enabled, [tabindex="0"], input:enabled')
      const first = list?.[0], last = list?.[list.length - 1]
      if (first && last && ((e.shiftKey && document.activeElement === first) || (!e.shiftKey && document.activeElement === last))) {
        e.preventDefault()
        ;(e.shiftKey ? last : first).focus()
      }
      return
    }
    control.key(e)
  }
  return <section className="lf" data-testid="lunar-flight" aria-label={t.title} data-status={state}
    data-x={round(flight?.x ?? 0)} data-y={round(flight?.y ?? 0)} data-z={round(flight?.z ?? 0)}
    data-charge={round(flight?.charge ?? charge)} data-goals={flight?.goals.length ?? 0} data-hits={flight?.hits.length ?? 0}
    data-score={flight?.score ?? 0} data-elapsed={round(flight?.elapsed ?? 0)} data-boost={!!axis.boost} data-wide={wide}>
    <div className="lf-layout">
      <div ref={deck} className="lf-deck" role={wide ? 'dialog' : 'region'} aria-modal={wide || undefined}
        aria-label={t.title} onKeyDown={key}>
        <div className="lf-stage">
          <div ref={control.viewport} data-testid="flight-viewport" className="lf-viewport" tabIndex={0}
            aria-label={t.field + '. ' + t.keys} onPointerDown={e => control.drag(e, false)}
            onPointerMove={control.move} {...control.releaseProps}>
            <LunarFlightView {...{lang, design, active}} flight={shown} pose={poseRadians} onCameraChange={control.clear}/>
            <button type="button" className="lf-pose-toggle" aria-expanded={rotate} data-testid="flight-pose-toggle"
              onClick={() => { control.clear(); setRotate(!rotate) }}>{t.pose}</button>
            {paused && running && <strong className="lf-paused">{t.paused}</strong>}
          </div>
          <div className="lf-hud" data-testid="flight-hud">
            <span>{t.charge}<b>{n(shown?.charge ?? charge)}</b></span>
            <span>{t.goals}<b>{shown?.goals.length ?? 0} / {FLIGHT_GOALS.length}</b></span>
            <span>{t.score}<b>{shown?.score ?? 0}</b></span>
            <span>{t.elapsed}<b>{n(shown?.elapsed ?? 0)} {t.sec}</b></span>
          </div>
        </div>
        <div className="lf-console">
          {rotate && <div className="lf-pose">
            {angles.map(a => <label key={a}><span>{t[a]} · {pose[a]}°</span>
              <input type="range" min={-180} max={180} step={1} value={pose[a]} data-testid={'flight-' + a}
                onChange={e => setPose({ ...pose, [a]: Number(e.currentTarget.value) })}/>
            </label>)}
            <button type="button" onClick={() => setPose(neutral)}>{t.reset}</button>
            <p>{t.poseHelp}</p>
          </div>}
          {running && <div className="lf-drive" data-paused={paused}>
            <div role="group" className="lf-stick" data-testid="flight-joystick" tabIndex={0}
              aria-label={t.stick} onPointerDown={e => control.drag(e, true)} onPointerMove={control.move} {...control.releaseProps}>
              <i style={{ left: (50 + 36 * axis.x) + '%', top: (50 - 36 * axis.y) + '%' }}/>
            </div>
            <div className="lf-keys">{(Object.keys(buttons) as (keyof typeof buttons)[]).map(name =>
              <button key={name} data-testid={'flight-' + name} type="button" disabled={paused} {...control.releaseProps}
                data-held={name === 'boost' ? !!axis.boost : name === 'forward' ? axis.z > 0 : axis.z < 0}
                onPointerDown={e => {
                  if (e.button !== 0) return
                  e.currentTarget.setPointerCapture(e.pointerId)
                  control.source('touch' + e.pointerId, buttons[name])
                }}
                onKeyDown={e => {
                  if (e.code !== 'Space' && e.code !== 'Enter') return
                  e.preventDefault()
                  if (!e.repeat) control.source(e.code, buttons[name])
                }}>
                {t[name]}
              </button>)}
            </div>
          </div>}
          <div className="lf-actions">
            {!flight && ready && <button type="button" data-testid="flight-start" className="lf-primary" onClick={control.begin}>{t.start}</button>}
            {running && <button type="button" data-testid="flight-pause" className={paused ? 'lf-primary' : ''}
              onClick={() => control.pause()}>{paused ? t.resume : t.pause}</button>}
            {flight && <button type="button" data-testid="flight-restart" className={ended ? 'lf-primary' : ''}
              onClick={control.begin}>{t.restart}</button>}
            {!running && onEdit && !wide && <button type="button" data-testid="flight-edit" onClick={onEdit}>{t.edit}</button>}
            <button ref={expandButton} type="button" data-testid="flight-expand" aria-pressed={wide}
              onClick={toggleWide}>{wide ? t.collapse : t.expand}</button>
          </div>
          <div className="lf-instructions">
            <p className="lf-state" role="status">{viewing ? t.review : needsStars ? t.short : t[state]}</p>
            {running && !paused && <p>{t.keys}</p>}
            {ready && !flight?.elapsed && <label className="lf-forecast">
              <span>{t.forecast}<small>{t.optional} · 0–99</small></span>
              <input type="text" inputMode="numeric" maxLength={2} pattern="[0-9]{0,2}" placeholder="?"
                data-testid="flight-forecast" value={forecast ?? ''} onChange={e => control.setForecast(e.currentTarget.value)}/>
            </label>}
            {ended && <div className="lf-outcome" data-testid="flight-outcome" data-error={error == null ? undefined : round(error)}>
              <p>{t.initial}: {charge} · {t.spent}: {n(charge - flight.charge)} · {t.charge}: {n(flight.charge)}</p>
              <p>{t.goals}: {flight.goals.length} × {10 + bonus} = {flight.score} · {t.hits}: {flight.hits.length}</p>
              {forecast != null && <p>{t.predicted}: {forecast} · {error == null ? t.noFinish : t.diff + ': ' + diff(error)}</p>}
              <label>{t.review} · {n(shown!.elapsed)} / {n(flight.elapsed)} {t.sec}
                <input type="range" min={0} max={flight.trace.length / 2} step={1} value={shown!.trace.length / 2}
                  data-testid="flight-review" onChange={e => setReview({ flight, time: Number(e.currentTarget.value) / 60 })}/>
              </label>
              {viewing && <button type="button" onClick={() => setReview(null)}>{t.live}</button>}
            </div>}
          </div>
        </div>
      </div>
      <div className="lf-notes">
        <h2>{t.title}</h2>
        <p>{t.ready}</p>
        <p>{t.bonus}: <b>{10 + bonus}</b></p>
        <Recordings project={project} t={t}/>
        <details><summary>{t.controls}</summary><p>{t.keys}</p><p>{t.help}</p><p>{t.rules}</p>
          <p>{t.position}: X {n(shown?.x ?? 0)} · Y {n(shown?.y ?? 0)} · Z {n(shown?.z ?? 0)}</p>
        </details>
        {props.onLearn && <button type="button" data-testid="flight-learn" onClick={props.onLearn}>{t.learn}</button>}
        <details><summary>{t.source}</summary><FlightCredits lang={lang} externalCredits={props.platform === 'web'}/></details>
      </div>
    </div>
  </section>
}
