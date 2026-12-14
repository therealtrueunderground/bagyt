import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent, RefObject } from 'react'
import {
  inspectDesign, LUNAR_BOARD, replayRun, resetRun, startRun, stepRun,
  type LunarDesign, type LunarMove, type LunarProject, type LunarRun,
} from './lunar-model'
import { lunarMiniature } from './lunar-render'
import './lunar-mission.css'

type Props = {
  lang: 'ru' | 'kk'
  project: LunarProject
  onChange: (project: LunarProject) => void
  onEdit?: () => void
  active?: boolean
}

const words = {
  ru: {
    route: 'Земля → Луна', board: 'Игровое поле', layout: 'Карта в тексте', here: 'Ты здесь',
    camera: 'Камера', top: 'Сверху', perspective: 'Под углом',
    start: 'Начать', pause: 'Пауза', resume: 'Продолжить', restart: 'Заново', edit: 'К сборке',
    ready: 'Доберись до светлого круга справа. Звёзды собирать не обязательно.',
    incomplete: 'Для игры нужны купол и панель. Добавь недостающие детали в сборке.',
    playing: 'Двигайся по одной клетке: стрелки, WASD или жест по полю.',
    paused: 'Игра на паузе', won: 'Ты на Луне!', empty: 'Заряд закончился до финиша.',
    blocked: 'Туда нельзя. Заряд не потрачен.', tip: 'Попробуй взять «+» или добавить запас в сборке.',
    up: 'Вверх', down: 'Вниз', left: 'Влево', right: 'Вправо',
    controls: 'Направление хода', cell: 'Клетка', wall: 'Преграда', free: 'Открыто',
    earth: 'Земля', moon: 'Луна', star: 'Звезда', plus: 'Заряд +5', edge: 'Край карты',
    charge: 'Заряд', score: 'Очки', stars: 'Звёзды', ticks: 'Ходы', cost: 'Ход −1',
    forecast: 'Сколько заряда останется на Луне?', optional: 'Необязательный прогноз',
    prediction: 'Прогноз', actual: 'Остаток', error: 'Разница', noFinish: 'До Луны не дошли. Сравнить прогноз пока нельзя.',
    chart: 'Заряд по ходам', first: 'Сделай первый ход, чтобы увидеть график.',
    history: 'Журнал ходов', action: 'Ход', review: 'Просмотр хода',
    compare: 'Две попытки', now: 'Сейчас', prior: 'Прошлая', result: 'Итог',
    done: 'Луна', depleted: 'Без заряда', open: 'В пути', pending: 'До старта',
    initialCharge: 'На старте', starValue: 'За звезду', pickups: 'Плюсы', difference: 'Изменение',
    again: 'После финиша или разрядки начни заново. Здесь можно будет сравнить две попытки.',
    compareHint: 'Как изменятся очки, если пройти тот же путь с другой сборкой?',
  },
  // kk_review_pending
  kk: {
    route: 'Жер → Ай', board: 'Ойын алаңы', layout: 'Картаның мәтіні', here: 'Сен осындасың',
    camera: 'Камера', top: 'Жоғарыдан', perspective: 'Қиғашынан',
    start: 'Бастау', pause: 'Кідірту', resume: 'Жалғастыру', restart: 'Қайта бастау', edit: 'Құрастыруға оралу',
    ready: 'Оң жақтағы жарық шеңберге жет. Жұлдыздарды жинау міндетті емес.',
    incomplete: 'Ойынға күмбез бен панель қажет. Жетіспейтін бөлшектерді қос.',
    playing: 'Бір торкөзге жылжу үшін көрсеткілерді не WASD пернелерін бас немесе экранды сипа.',
    paused: 'Ойын кідіртілді', won: 'Айға жеттің!', empty: 'Айға жетпей қуат таусылды.',
    blocked: 'Бұл жол жабық. Қуат жұмсалмады.', tip: '«+» белгісін алып көр немесе бастапқы қуатты арттыр.',
    up: 'Жоғары', down: 'Төмен', left: 'Солға', right: 'Оңға',
    controls: 'Қадам бағыты', cell: 'Торкөз', wall: 'Кедергі', free: 'Ашық',
    earth: 'Жер', moon: 'Ай', star: 'Жұлдыз', plus: 'Қуат +5', edge: 'Карта шеті',
    charge: 'Қуат', score: 'Ұпай', stars: 'Жұлдыз', ticks: 'Қадам', cost: 'Қадам −1',
    forecast: 'Айға жеткенде қанша қуат қалады?', optional: 'Болжам жасау міндетті емес',
    prediction: 'Болжам', actual: 'Қалдық', error: 'Айырма', noFinish: 'Айға жетпедің. Болжамды әзірге салыстыру мүмкін емес.',
    chart: 'Әр қадамдағы қуат', first: 'Графикті көру үшін алғашқы қадамды жаса.',
    history: 'Қадамдар журналы', action: 'Қадам', review: 'Қадамды қарау',
    compare: 'Екі талпыныс', now: 'Қазір', prior: 'Алдыңғы', result: 'Нәтиже',
    done: 'Ай', depleted: 'Қуат жоқ', open: 'Жолда', pending: 'Басталмады',
    initialCharge: 'Бастапқы қуат', starValue: 'Бір жұлдызға', pickups: 'Плюстер', difference: 'Өзгеріс',
    again: 'Айға жеткенде не қуат таусылғанда қайта баста. Екі талпынысты осы жерден салыстыра аласың.',
    compareHint: 'Бөлшектерді өзгертіп, сол жолмен өтсең, ұпай қалай өзгереді?',
  },
} as const
type Words = typeof words[Props['lang']]
type Point = { x: number; y: number }
type Sample = Pick<LunarRun, 'x' | 'y' | 'ticks' | 'charge' | 'stars' | 'score'>
type Camera = 'top' | 'perspective'
type Ink = CanvasRenderingContext2D
const arrows = { up: '↑', left: '←', down: '↓', right: '→' }
const directions = Object.keys(arrows) as LunarMove[]
const keys: Record<string, LunarMove> = {
  ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
  KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right',
}
const rows = LUNAR_BOARD.length
const columns = LUNAR_BOARD[0]!.length
const start = LUNAR_BOARD.join('').indexOf('E')
const entry = { x: start % columns, y: Math.floor(start / columns) }
const coord = ({ x, y }: Point) => String.fromCharCode(65 + x) + (y + 1)
const delta = (n: number) => (n > 0 ? '+' : '') + n

// Only accepted turns become samples. Never infer a second run from a changed design.
function samples(design: LunarDesign, run: LunarRun | null) {
  const result: Sample[] = []
  if (!inspectDesign(design).ready) return result
  let point = startRun(design)
  function record({ x, y, ticks, charge, score, stars }: LunarRun) {
    result.push({ x, y, ticks, charge, score, stars })
  }
  record(point)
  for (const move of run?.moves ?? []) {
    point = stepRun(design, point, move)
    record(point)
  }
  return result
}

function tileAt(x: number, y: number, run: LunarRun | null) {
  const tile = LUNAR_BOARD[y]?.[x]
  return tile && run?.collected.includes(y * columns + x) ? '.' : tile
}
function tileLabel(tile: string | undefined, t: Words) {
  switch (tile) {
    case 'E': return t.earth
    case 'M': return t.moon
    case '*': return t.star
    case '+': return t.plus
    case '#': return t.wall
    case '.': return t.free
    default: return t.edge
  }
}
function neighbor(move: LunarMove, run: LunarRun | null, t: Words) {
  const { x, y } = run ?? entry
  return tileLabel(tileAt(x + Number(move === 'right') - Number(move === 'left'),
    y + Number(move === 'down') - Number(move === 'up'), run), t)
}

// The projection changes only how the tabletop is drawn, never which cells connect.
const width = 1180, height = 640
function projectCell(x: number, y: number, camera: Camera) {
  const row = (y + .5) / rows
  const overhead = camera === 'top'
  const spread = overhead ? 74 : 58 / (1 - .32 * row)
  return {
    x: width / 2 + (x - (columns - 1) / 2) * spread,
    y: overhead ? 59 + 518 * row : 138 + 444 * row * .68 / (1 - .32 * row),
    size: spread,
  }
}
function disk(ctx: Ink, x: number, y: number, r: number, color: string | CanvasGradient) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}
function polygon(ctx: Ink, points: Point[], fill: string | CanvasGradient, stroke?: string) {
  ctx.beginPath()
  for (const p of points) ctx.lineTo(p.x, p.y)
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
  if (stroke) { ctx.strokeStyle = stroke; ctx.stroke() }
}
function planet(ctx: Ink, x: number, y: number, r: number, earth: boolean) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(r, r)
  const sky = ctx.createRadialGradient(0, 0, .9, 0, 0, 1.55)
  sky.addColorStop(0, earth ? '#4cc8ffaa' : '#c6d6f784')
  sky.addColorStop(1, '#7184ef00')
  disk(ctx, 0, 0, 1.55, sky)
  disk(ctx, 0, 0, 1, earth ? '#3889bd' : '#cad6e4')
  ctx.clip()
  if (earth) {
    ctx.fillStyle = '#5ac2b7'
    ctx.beginPath()
    ctx.moveTo(-1, -.42)
    ctx.bezierCurveTo(-.6, -.61, -.5, -.34, -.09, -.25)
    ctx.lineTo(.06, .05)
    ctx.lineTo(-.25, .24)
    ctx.lineTo(-.53, .81)
    ctx.lineTo(-.67, .38)
    ctx.lineTo(-.62, .12)
    ctx.lineTo(-.95, -.02)
    ctx.moveTo(.01, -.95)
    ctx.lineTo(-.17, -.58)
    ctx.lineTo(.36, -.32)
    ctx.lineTo(.58, -.41)
    ctx.lineTo(.5, -.2)
    ctx.lineTo(.81, .19)
    ctx.lineTo(1, -.39)
    ctx.fill()
    for (let i = 0; i < 6; i++) {
      const dy = -.72 + i * .24
      ctx.beginPath()
      ctx.moveTo(-1, dy)
      ctx.bezierCurveTo(-.4, dy + .3, .43, dy - .16, .94, dy - .42)
      ctx.quadraticCurveTo(.22, dy, -.26, dy + .08)
      ctx.fillStyle = '#daffff84'
      ctx.fill()
    }
  } else {
    for (let i = 1; i < 18; i++) {
      const dx = Math.cos(i * 5) * .81, dy = Math.sin(i * 4) * .65
      const s = .042 + (i % 4) * .036
      disk(ctx, dx, dy + .035, s, '#e0e8f4')
      disk(ctx, dx, dy, s, '#94aac2')
    }
  }
  const shade = ctx.createRadialGradient(earth ? .43 : -.45, -.45, .03, 0, 0, 1.05)
  shade.addColorStop(0, '#f0fcff40')
  shade.addColorStop(.32, '#07163200')
  shade.addColorStop(.91, '#050b239c')
  shade.addColorStop(.98, '#9af8ffcc')
  disk(ctx, 0, 0, 1, shade)
  ctx.restore()
}
function sky(ctx: Ink, camera: Camera) {
  const glow = ctx.createRadialGradient(580, 570, 0, 580, 570, 700)
  glow.addColorStop(0, '#164457')
  glow.addColorStop(.6, '#122944')
  glow.addColorStop(1, '#060f21')
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, height)
  for (let i = 0; i < 270; i++) {
    const px = ((i * 131 + i * i * 3) % width), py = (i * 223) % height
    disk(ctx, px, py, i % 13 === 0 ? 2.1 : 1, i % 5 === 0 ? '#ecf7ff' : '#badaff99')
  }
  const flat = camera === 'top'
  planet(ctx, flat ? 18 : 58, 128, flat ? 87 : 117, true)
  planet(ctx, flat ? 1146 : 1082, 101, flat ? 58 : 75, false)
}

function ornament(ctx: Ink, x: number, y: number, size: number, tile: string) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(size, size)
  ctx.lineWidth = .038
  if (tile === '#') {
    ctx.strokeStyle = '#ffb5ac'
    ctx.lineCap = 'round'
    ctx.lineWidth = .062
    ctx.beginPath()
    ctx.moveTo(-.12, -.12); ctx.lineTo(.12, .12)
    ctx.moveTo(.12, -.12); ctx.lineTo(-.12, .12)
    ctx.stroke()
  } else if (tile === '*') {
    const points = Array.from({length: 10}, (_, i) => {
      const a = Math.PI * i / 5, radius = i % 2 ? .14 : .315
      return { x: radius * Math.sin(a), y: -radius * Math.cos(a) }
    })
    const gold = ctx.createLinearGradient(0, -.29, 0, .28)
    gold.addColorStop(0, '#fffcc3'); gold.addColorStop(.5, '#ffcb46'); gold.addColorStop(1, '#ec7c27')
    polygon(ctx, points.map(p => ({ x: p.x, y: p.y + .065 })), '#a65029')
    polygon(ctx, points, gold, '#fff0a1')
  } else if (tile === '+') {
    disk(ctx, 0, 0, .29, '#024d50')
    ctx.strokeStyle = '#6dffcf'
    ctx.stroke()
    ctx.fillStyle = '#87ffcb'
    ctx.fillRect(-.18, -.055, .36, .11)
    ctx.fillRect(-.055, -.18, .11, .36)
  } else if (tile === 'E') {
    disk(ctx, 0, 0, .27, '#51b8ff')
    ctx.strokeStyle = '#adf7ff'
    ctx.stroke()
    disk(ctx, -.08, .055, .1, '#70e5b7')
    disk(ctx, .1, -.12, .09, '#70e5b7')
  } else if (tile === 'M') {
    disk(ctx, 0, 0, .315, '#f7f9ff')
    disk(ctx, -.09, .07, .084, '#9caeca')
    disk(ctx, .1, -.12, .066, '#b0c3d4')
    disk(ctx, .14, .085, .038, '#bccfe1')
  }
  ctx.restore()
}
function paintBoard(ctx: Ink, camera: Camera, run: LunarRun | null, track: Sample[]) {
  sky(ctx, camera)
  const current = run ?? entry
  for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) {
    const { x: cx, y: cy, size } = projectCell(x, y, camera)
    const tile = tileAt(x, y, run)!
    const wall = tile === '#', selected = x === current.x && y === current.y
    const rise = camera === 'top' ? 2 : wall ? 15 : 5
    const corner = (u: number, v: number) => {
      const p = projectCell(x + u, y + v, camera)
      return { x: p.x, y: p.y - (wall ? rise : 0) }
    }
    const face = [corner(-.38, -.46), corner(.38, -.46), corner(.46, -.36), corner(.46, .36),
      corner(.37, .46), corner(-.37, .46), corner(-.46, .36), corner(-.46, -.36)]
    polygon(ctx, face.map(p => ({ x: p.x, y: p.y + rise + 3 })), wall ? '#291d36' : '#08172a')
    const finish = tile === 'M'
    const color = selected ? '#287f93' : finish ? '#61748a' : wall ? '#442e49'
      : tile === '+' ? '#144b51' : tile === '*' ? '#424052' : (x + y) % 2 ? '#193651' : '#1f405b'
    ctx.lineWidth = selected || finish ? 3.8 : 1.5
    polygon(ctx, face, color, selected ? '#86ffec' : finish ? '#f6fbff' : wall ? '#a16c7a' : '#487089')
    if (!selected && tile !== '.') ornament(ctx, cx, cy - (wall ? rise : 0), size, tile)
  }
  if (track.length > 1) {
    ctx.beginPath()
    for (const point of track) {
      const p = projectCell(point.x, point.y, camera)
      ctx.lineTo(p.x, p.y)
    }
    ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    ctx.strokeStyle = '#70e8d67a'; ctx.stroke()
    for (const point of track) {
      const p = projectCell(point.x, point.y, camera)
      disk(ctx, p.x, p.y, 4.2, '#86f1d6')
    }
  }
  const marker = projectCell(current.x, current.y, camera)
  ctx.beginPath()
  ctx.ellipse(marker.x, marker.y, marker.size * .49, marker.size * .34, 0, 0, Math.PI * 2)
  ctx.fillStyle = '#102739'; ctx.fill()
  ctx.lineWidth = 4
  ctx.strokeStyle = '#b5fff2'; ctx.stroke()
}

function Board({ camera, run, track, design, active, field, label }: {
  field: RefObject<HTMLCanvasElement | null>; label: string
  camera: Camera; run: LunarRun | null; track: Sample[]; design: LunarDesign; active: boolean
}) {
  const token = useRef<HTMLCanvasElement>(null)
  const { x, y } = run ?? entry
  const point = projectCell(x, y, camera)
  useLayoutEffect(() => {
    if (!active || !field.current) return
    const ctx = field.current.getContext('2d')
    if (ctx) paintBoard(ctx, camera, run, track)
  }, [active, run, camera, track])
  useLayoutEffect(() => {
    if (!active || !token.current) return
    const ctx = token.current.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, 160, 160)
    ctx.drawImage(lunarMiniature(design, 160), 0, 0, 160, 160)
  }, [active, design])
  return <>
    <canvas width={width} height={height} className="lm-map" ref={field} data-testid="lunar-board"
      tabIndex={0} aria-label={label} role="img"/>
    <canvas width={160} height={160} ref={token} className="lm-token" aria-hidden="true"
      style={{left: point.x * 100 / width + '%', top: point.y * 100 / height + '%', width: point.size * 120 / width + '%'}}/>
  </>
}

function ChargeChart({ track, prior, t, active, cursor }: {
  track: Sample[]; prior: Sample[]; t: Words; active: boolean; cursor: number
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const node = canvas.current
    if (!active || !node) return
    const ctx = node.getContext('2d')
    if (!ctx) return
    function draw(c: Ink, w: number) {
      // Both attempts share a zero baseline and the very same horizontal scale.
      const last = Math.max(track.length - 1, prior.length - 1, 1)
      const max = Math.max(5, ...track.map(s => s.charge), ...prior.map(s => s.charge))
      const ceiling = Math.ceil(max / 5) * 5
      const px = (tick: number) => 28 + (w - 46) * tick / last
      const py = (charge: number) => 116 - charge * 100 / ceiling
      c.clearRect(0, 0, w, 144)
      c.font = '12px system-ui'; c.fillStyle = '#425672'; c.textAlign = 'right'
      for (const n of [0, Math.round(ceiling / 2), ceiling]) {
        c.strokeStyle = '#d2dfea'
        c.beginPath()
        c.moveTo(px(0), py(n)); c.lineTo(px(last), py(n))
        c.stroke()
        c.fillText(String(n), 21, py(n) + 4)
      }
      c.textAlign = 'center'
      c.fillText('0', px(0), 135)
      c.fillText(t.ticks, px(last / 2), 135)
      c.fillText(String(last), px(last), 135)
      for (const line of [prior, track]) {
        c.beginPath()
        c.strokeStyle = line === prior ? '#92532a' : '#026759'
        c.lineWidth = line === prior ? 2.2 : 2.8
        c.setLineDash(line === prior ? [5, 5] : [])
        c.lineJoin = 'round'
        for (const p of line) c.lineTo(px(p.ticks), py(p.charge))
        c.stroke()
        const end = line.at(-1)
        if (end) disk(c, px(end.ticks), py(end.charge), 3.6, c.strokeStyle)
      }
      if (track[cursor]) {
        const focus = track[cursor]
        disk(c, px(focus.ticks), py(focus.charge), 5, '#026759')
        disk(c, px(focus.ticks), py(focus.charge), 2.1, '#fff')
      }
    }
    const resize = () => {
      const w = node.clientWidth
      if (w < 1) return
      const ratio = Math.min(2, window.devicePixelRatio || 1)
      node.width = Math.round(w * ratio); node.height = Math.round(144 * ratio)
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      draw(ctx, w)
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(node)
    return () => observer.disconnect()
  }, [track, prior, t, active, cursor])
  return <canvas ref={canvas} className="lm-chart" data-testid="lunar-chart" role="img" aria-label={t.chart}/>
}

function History({ samples, moves, t, previous = false }: {
  samples: Sample[]; moves: LunarMove[]; t: Words; previous?: boolean
}) {
  return <details data-testid={previous ? 'lunar-prior-history' : 'lunar-history'}>
    <summary>{t.history}{previous ? ' · ' + t.prior : ''} ({moves.length})</summary>
    <div className="lm-scroll" tabIndex={0} role="region" aria-label={t.history}>
      <table>
        <thead><tr><th>{t.action}</th><th>{t.cell}</th><th>{t.charge}</th><th>{t.stars}</th><th>{t.score}</th></tr></thead>
        <tbody>{samples.map(p => {
          const move = moves[p.ticks - 1]
          return <tr key={p.ticks}>
            <th scope="row">{p.ticks} {move && <><span aria-hidden="true">{arrows[move]}</span><span className="visually-hidden">{t[move]}</span></>}</th>
            <td>{coord(p)}</td><td>{p.charge}</td><td>{p.stars}</td><td>{p.score}</td>
          </tr>
        })}</tbody>
      </table>
    </div>
  </details>
}

function Comparison({ project, t }: { project: LunarProject; t: Words }) {
  const { previous, run, forecast } = project
  if (!previous) return <p className="lm-note">{t.again}</p>
  const past = previous.run
  const before = inspectDesign(previous.design), after = inspectDesign(project.design)
  const complete = run && run.status !== 'playing'
  const result = (s: LunarRun | null) => !s ? t.pending : s.status === 'won' ? t.done : s.status === 'empty' ? t.depleted : t.open
  return <div data-testid="lunar-compare" data-prev-status={past.status} data-prev-score={past.score}
    data-prev-charge={past.charge} data-prev-stars={past.stars} data-prev-ticks={past.ticks}
    data-delta-charge={complete ? run.charge - past.charge : undefined}
    data-delta-score={complete ? run.score - past.score : undefined}>
    <table className="lm-comparison">
      <thead><tr><th>{t.compare}</th><th>{t.prior}</th><th>{t.now}</th></tr></thead>
      <tbody>
        <tr><th scope="row">{t.result}</th><td>{result(past)}</td><td>{result(run)}</td></tr>
        <tr><th scope="row">{t.initialCharge}</th><td>{before.charge}</td><td>{after.charge}</td></tr>
        <tr><th scope="row">{t.starValue}</th><td>{10 + before.bonus}</td><td>{10 + after.bonus}</td></tr>
        <tr><th scope="row">{t.prediction}</th><td>{previous.forecast ?? '·'}</td><td>{forecast ?? '·'}</td></tr>
        <tr><th scope="row">{t.ticks}</th><td>{past.ticks}</td><td>{run?.ticks ?? '·'}</td></tr>
        <tr><th scope="row">{t.pickups}</th><td>{past.collected.length - past.stars}</td><td>{run ? run.collected.length - run.stars : '·'}</td></tr>
        <tr><th scope="row">{t.stars}</th><td>{past.stars}</td><td>{run?.stars ?? '·'}</td></tr>
        <tr><th scope="row">{t.charge}</th><td>{past.charge}</td><td>{run?.charge ?? '·'}</td></tr>
        <tr><th scope="row">{t.score}</th><td>{past.score}</td><td>{run?.score ?? '·'}</td></tr>
      </tbody>
    </table>
    {complete && <p className="lm-diff">{t.difference}: {t.score} {delta(run.score - past.score)} · {t.charge} {delta(run.charge - past.charge)}</p>}
    <p className="lm-note">{t.compareHint}</p>
  </div>
}

export function LunarMission({ lang, project, onChange, onEdit, active = true, archival = false }: Props & {archival?:boolean}) {
  const t = words[lang]
  const { run, design, previous, forecast } = project
  const { ready, bonus, charge } = inspectDesign(design)
  const [camera, setCamera] = useState<Camera>('perspective')
  const [hold, setHold] = useState<LunarRun | null>(null)
  const [block, setBlock] = useState<{run: LunarRun; move: LunarMove} | null>(null)
  const [review, setReview] = useState<{run: LunarRun; tick: number} | null>(null)
  const field = useRef<HTMLCanvasElement>(null)
  const gesture = useRef<{id: number; x: number; y: number} | null>(null)
  const paused = !!run && run === hold
  const playable = !archival && active && run?.status === 'playing' && !paused
  const complete = run && run.status !== 'playing'
  const state = !ready ? 'incomplete' : !run ? 'ready' : paused ? 'paused' : run.status
  const track = useMemo(() => samples(design, run), [design, run])
  const prior = useMemo(() => previous ? samples(previous.design, previous.run) : [], [previous])
  const tick = review?.run === run ? review.tick : run?.ticks ?? 0
  const showing = complete && tick !== run.ticks ? replayRun(design, run.moves.slice(0, tick)) : run
  const trail = showing === run ? track : track.slice(0, tick + 1)
  const position = coord(showing ?? entry)
  const blocked = playable && block?.run === run ? block.move : null
  const forecastError = forecast != null && run?.status === 'won' ? run.charge - forecast : null

  function focus(align = false) {
    const board = field.current
    if (!board) return
    board.focus({ preventScroll: true })
    if (align) board.scrollIntoView({block: 'start'})
  }
  function begin() {
    if (!ready || !active) return
    setBlock(null)
    setHold(null)
    setReview(null)
    onChange({ ...(run ? resetRun(project) : project), run: startRun(design) })
    focus(true)
  }
  function pause() {
    if (!active || run?.status !== 'playing') return
    setBlock(null)
    setHold(paused ? null : run)
    if (paused) focus()
  }
  function move(direction: LunarMove) {
    if (!playable || !run) return
    const next = stepRun(design, run, direction)
    if (next === run) { setBlock({ run, move: direction }); return }
    setBlock(null)
    onChange({ ...project, run: next })
  }
  function key(event: KeyboardEvent<HTMLDivElement>) {
    if (archival || !active || event.altKey || event.ctrlKey || event.metaKey ||
        event.target instanceof HTMLInputElement || run?.status !== 'playing') return
    const direction = keys[event.code] ?? keys[event.key]
    if (!direction && event.code !== 'KeyP') return
    event.preventDefault()
    if (event.repeat) return
    if (direction) move(direction)
    else pause()
  }
  function swipeStart(e: PointerEvent<HTMLDivElement>) {
    if (!playable || !e.isPrimary || e.button !== 0) return
    gesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY }
    e.currentTarget.setPointerCapture(e.pointerId)
    focus()
  }
  function swipeEnd(e: PointerEvent<HTMLDivElement>) {
    const from = gesture.current
    if (!from || from.id !== e.pointerId) return
    gesture.current = null
    const dx = e.clientX - from.x, dy = e.clientY - from.y
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return
    move(Math.abs(dx) > Math.abs(dy) ? dx > 0 ? 'right' : 'left' : dy > 0 ? 'down' : 'up')
  }

  return <section className="lm" data-testid="lunar-mission" aria-label={t.route}
    data-status={state} data-camera={camera} data-x={run?.x ?? entry.x} data-y={run?.y ?? entry.y}
    data-ticks={run?.ticks ?? 0} data-score={run?.score ?? 0} data-stars={run?.stars ?? 0} data-charge={run?.charge ?? charge}>
    <div className="lm-layout">
      <div className="lm-play" onKeyDown={key}>
        <div className="lm-stage">
          <div className="lm-stage-top">
            <h2>{t.route}</h2>
            <button type="button" data-testid="lunar-camera" onClick={() => setCamera(camera === 'top' ? 'perspective' : 'top')}>
              {t.camera}: {t[camera]}
            </button>
          </div>
          <div className="lm-field" data-swipe={playable} onPointerDown={swipeStart} onPointerUp={swipeEnd}
            onPointerCancel={() => { gesture.current = null }}>
            <Board {...{camera, field, active, design}} run={showing} track={trail} label={t.board + ' · ' + position + '. ' + t[state]}/>
            {paused && <div className="lm-shade">{t.paused}</div>}
          </div>
          <div className="lm-hud">
            <span>{t.charge}<b>{showing?.charge ?? charge}</b></span>
            <span>{t.score}<b>{showing?.score ?? 0}</b></span>
            <span>{t.stars}<b>{showing?.stars ?? 0}</b></span>
            <span>{t.ticks}<b>{tick}</b></span>
          </div>
        </div>
        <div className="lm-console">
          <div className="lm-legend">
            <span>{t.cost}</span><span><b>+</b> {t.plus}</span>
            <span>★ {t.score} +{10 + bonus}</span><span>× {t.wall}</span>
          </div>
          <p className="lm-state" role="status" aria-atomic="true">
            {showing !== run ? t.review + ' ' + tick + ' / ' + run?.ticks : blocked ? t[blocked] + ': ' + t.blocked : t[state]}
            {run && <span className="visually-hidden"> {t.cell} {position}. {t.charge}: {showing?.charge}. {t.score}: {showing?.score}.</span>}
          </p>
          {complete && <div data-testid="lunar-outcome" className="lm-outcome"
              data-forecast={forecast ?? ''} data-error={forecastError ?? undefined}>
            <p>{t.initialCharge} {charge} − {run.ticks} + {5 * (run.collected.length - run.stars)} = <b>{run.charge}</b></p>
            {forecast != null && <p>{t.prediction}: {forecast} · {forecastError == null ? t.noFinish :
              t.actual + ': ' + run.charge + ' · ' + t.error + ': ' + delta(forecastError)}</p>}
            {run.status === 'empty' && <p>{t.tip}</p>}
            <label>{t.review} · {tick} / {run.ticks}
              <input type="range" data-testid="lunar-review" min={0} max={run.ticks} step={1} value={tick}
                onChange={e => setReview({run, tick: Number(e.currentTarget.value)})}/>
            </label>
          </div>}
          <div className="lm-controls">
            <div className="lm-actions">
              {!archival && ready && !run && <button type="button" className="lm-primary" data-testid="lunar-start" onClick={begin}>{t.start}</button>}
              {!archival && run?.status === 'playing' && <button type="button" data-testid="lunar-pause" onClick={pause}>{paused ? t.resume : t.pause}</button>}
              {!archival && run && <button type="button" className={complete ? 'lm-primary' : ''} data-testid="lunar-restart" onClick={begin}>{t.restart}</button>}
              {onEdit && (!run || complete) && <button type="button" data-testid="lunar-edit" onClick={onEdit}>{t.edit}</button>}
            </div>
            {!archival && run?.status === 'playing' && <div className="lm-pad" role="group" aria-label={t.controls}>
              {directions.map(dir =>
                <button key={dir} type="button" data-testid={'lunar-' + dir} data-lunar-move={dir} disabled={!playable}
                  aria-label={t[dir] + ': ' + neighbor(dir, run, t)} onClick={() => move(dir)}>{arrows[dir]}</button>)}
            </div>}
          </div>
          {!archival && ready && !run?.ticks && <label className="lm-forecast">
            <span>{t.forecast}<small>{t.optional} · 0–99</small></span>
            <input inputMode="numeric" type="text" pattern="[0-9]{0,2}" maxLength={2} placeholder="?"
              data-testid="lunar-forecast" value={forecast ?? ''}
              onChange={e => {
                const v = e.currentTarget.value
                if (/^[0-9]{0,2}$/.test(v)) onChange({ ...project, forecast: v === '' ? null : Number(v) })
              }}/>
          </label>}
          <details className="lm-alt-map">
            <summary>{t.layout} · {t.cell} {position}</summary>
            {LUNAR_BOARD.map((row, y) => <p key={y}>{[...row].map((_, x) =>
              coord({ x, y }) + ': ' + (coord({ x, y }) === position ? t.here : tileLabel(tileAt(x, y, showing), t))
            ).join(' · ')}</p>)}
          </details>
        </div>
      </div>
      <div className="lm-analysis">
        <h3>{t.chart}</h3>
        <div className="lm-key">
          <span>{t.now}</span>{previous && <span>{t.prior}</span>}
        </div>
        <ChargeChart {...{track, prior, t, active}} cursor={tick}/>
        {!run?.ticks && <p className="lm-note">{t.first}</p>}
        {run && <History samples={track} moves={run.moves} t={t}/>}
        {previous && <History samples={prior} moves={previous.run.moves} t={t} previous/>}
        <Comparison project={project} t={t}/>
      </div>
    </div>
  </section>
}
