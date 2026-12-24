import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import canyon from './media/home/charyn.webp'
import moon from './media/home/moon.webp'
import launch from './media/home/launch.webp'
import rocket from './media/home/rocket.webp'
import book from './media/home/book.webp'
import { CourseCatalog } from './course-catalog'
import { TodayLink } from './today'
import { ShiftBoard } from './shift-board'
import { Bars } from './bars'
import { MOON_SPEED, determinant, speedFor, verdict, type Vec2, type Verdict } from './home-puzzles'
import type { SortingLine } from './sorting-line'
import { lineSound, rememberSound, soundWanted, type SwitchableSound } from './line-sound'
import { waysFor } from './sorting-line-shape'
import { SnowField } from './winter'
import './home-live.css'

type Lang = 'ru' | 'kk'
type Note = { tone?: 'ok' | 'no'; title?: string; text: string }
const decimal = (value: number) => value.toFixed(1).replace('.', ',').replace('-', '−')
const calm = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

const words = {
  ru: {
    heading: 'Почини линию сортировки',
    lead: 'Крупные коробки должны ехать в зелёный лоток, а падают в оранжевый. Найди верный порог датчика.',
    threshold: 'Порог датчика', cm: 'см', run: 'Запустить', others: 'Другое задание', lab: 'Выйти на смену наладчиком',
    scene: 'Трёхмерная линия: подача, конвейер, датчик и два лотка. Её можно вращать мышью.',
    noScene: '3D здесь недоступно, но задание работает: меняй порог и запускай.',
    soundOn: 'Включить звук линии', soundOff: 'Выключить звук линии', limit: 'порог',
    sensed: (cm: number, tray: 'A' | 'B') => `Датчик: ${cm} см, ${tray === 'A' ? 'в зелёный' : 'в оранжевый'}`,
    high: 'Крупные попали в оранжевый. Порог слишком высокий.', low: 'Мелкие попали в зелёный. Порог слишком низкий.',
    score: (right: number, total: number) => `Верно ${right} из ${total}`, works: 'Линия работает', all: 'Все коробки в своих лотках.',
    trials: 'Попробуй прямо здесь', lesson: 'Открыть урок', open: 'Открыть лабораторию матриц', source: 'Проверить источники',
    space: 'Космос', fuelQuestion: 'Сколько топлива нужно до Луны?', fuel: 'Топливо от массы ракеты', go: 'Пуск',
    need: 'До Луны нужна скорость 12,5 км/с.', flying: 'Летим…', speed: (v: string) => `${v} км/с, нужно 12,5`,
    arrived: 'Долетели. Почти вся ракета это топливо, поэтому её делят на ступени.', short: 'Не хватило. Добавь топлива.',
    algebra: 'Линейная алгебра', drag: 'Потяни за конец любой стрелки.', matrix: 'Матрица', area: 'Площадь',
    arrow: 'Стрелка', keys: 'Двигай стрелками на клавиатуре',
    reading: 'Чтение', quote: 'Спор закончился молчанием: каждый считал, что уступил первым.', which: 'Какой пересказ сохранил смысл?',
    retell: ['Они помирились', 'Каждый думает, что сделал шаг навстречу', 'Один победил'],
    retellNo: 'Смысл потерян. Перечитай слова после двоеточия.', retellYes: 'Да. Поэтому оба и молчат: каждый ждёт ответа.',
    editor: 'Редактор музея', caption: 'Какая подпись к фото не требует проверки рекордов?',
    captions: ['Самый древний каньон мира', 'Глубже Гранд-Каньона', 'Каньон реки Чарын, Казахстан'],
    captionNo: 'Рекорд нужно доказать источником.', captionYes: 'Да. Место проверяется по карте, а рекорды нет.',
    canyon: 'Чарынский каньон, фотография', moon: 'Луна', rocket: 'Ракета на стартовом столе',
    resume: 'Продолжить проект', question: 'К последнему вопросу', interest: 'К последнему интересу', mine: 'Мои записи',
    more: 'Ещё можно', cover: 'Сделать обложку', year: 'Какую дату написать на табличке Чарына?', phases: 'Почему Луна меняет форму?',
    roles: 'Посмотреть профессии', topics: 'Выбрать тему в Атласе', workshop: 'Начать свою работу',
  },
  kk: {
    heading: 'Сұрыптау желісін жөнде',
    lead: 'Үлкен қораптар жасыл науаға түсуі керек, бірақ қызғылт сарыға түсіп жатыр. Датчиктің дұрыс шегін тап.',
    threshold: 'Датчик шегі', cm: 'см', run: 'Іске қосу', others: 'Басқа тапсырма', lab: 'Баптаушы ауысымына шығу',
    scene: 'Үшөлшемді желі: бергіш, конвейер, датчик және екі науа. Оны тінтуірмен бұруға болады.',
    noScene: 'Мұнда 3D қолжетімсіз, бірақ тапсырма жұмыс істейді: шекті өзгертіп, іске қос.',
    soundOn: 'Желінің дыбысын қосу', soundOff: 'Желінің дыбысын өшіру', limit: 'шек',
    sensed: (cm: number, tray: 'A' | 'B') => `Датчик: ${cm} см, ${tray === 'A' ? 'жасылға' : 'қызғылт сарыға'}`,
    high: 'Үлкендері қызғылт сарыға түсті. Шек тым жоғары.', low: 'Кішілері жасылға түсті. Шек тым төмен.',
    score: (right: number, total: number) => `Дұрысы: ${total} ішінен ${right}`, works: 'Желі жұмыс істейді', all: 'Барлық қорап өз науасында.',
    trials: 'Осы жерде байқап көр', lesson: 'Сабақты ашу', open: 'Матрица зертханасын ашу', source: 'Дереккөздерді тексеру',
    space: 'Ғарыш', fuelQuestion: 'Айға жету үшін қанша отын керек?', fuel: 'Зымыран массасындағы отын', go: 'Ұшыру',
    need: 'Айға жету үшін 12,5 км/с жылдамдық керек.', flying: 'Ұшып барамыз…', speed: (v: string) => `${v} км/с, керегі 12,5`,
    arrived: 'Жеттік. Зымыранның басым бөлігі отын, сондықтан оны сатыларға бөледі.', short: 'Жетпей қалды. Отын қос.',
    algebra: 'Сызықтық алгебра', drag: 'Кез келген жебенің ұшынан тарт.', matrix: 'Матрица', area: 'Аудан',
    arrow: 'Жебе', keys: 'Пернетақтадағы көрсеткілермен жылжыт',
    reading: 'Оқу', quote: 'Дау үнсіздікпен аяқталды: әрқайсысы алдымен өзі көнді деп ойлады.', which: 'Қай мазмұндама мағынаны сақтады?',
    retell: ['Олар татуласты', 'Әрқайсысы алғашқы қадамды өзі жасадым деп ойлайды', 'Біреуі жеңді'],
    retellNo: 'Мағына жоғалды. Қос нүктеден кейінгі сөздерді қайта оқы.', retellYes: 'Иә. Сондықтан екеуі де үнсіз: әрқайсысы жауап күтіп отыр.',
    editor: 'Музей редакторы', caption: 'Суреттің қай жазуы рекордты тексеруді қажет етпейді?',
    captions: ['Әлемдегі ең көне шатқал', 'Гранд-Каньоннан терең', 'Шарын өзенінің шатқалы, Қазақстан'],
    captionNo: 'Рекордты дереккөзбен дәлелдеу керек.', captionYes: 'Иә. Орнын картадан тексеруге болады, ал рекордты олай тексере алмайсың.',
    canyon: 'Шарын шатқалының фотосуреті', moon: 'Ай', rocket: 'Ұшыру алаңындағы зымыран',
    resume: 'Жобаны жалғастыру', question: 'Соңғы сұрағыма оралу', interest: 'Соңғы қызыққан тақырыбыма оралу', mine: 'Менің жазбаларым',
    more: 'Тағы не істеуге болады', cover: 'Мұқаба жасау', year: 'Шарын тақтайшасына қай жылды жазамыз?', phases: 'Айдың пішіні неге өзгереді?',
    roles: 'Мамандықтарды қарау', topics: 'Атластан тақырып таңдау', workshop: 'Өз жұмысыңды бастау',
  },
} as const

/** A horn that is open or crossed out. */
export function SoundMark({ on }: { on: boolean }) {
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 9.5v5h3.4L12 18.6V5.4L7.4 9.5z" fill="currentColor"/>{on ? <path d="M15.4 9a4.2 4.2 0 0 1 0 6M18 6.4a8 8 0 0 1 0 11.2"/> : <path d="m16 9.6 4.8 4.8m0-4.8L16 14.4"/>}</svg>
}
const Go = () => <span aria-hidden="true">→</span>
function Message({ note }: { note: Note }) {
  return <p className="hl-note" role="status" data-tone={note.tone}>{note.title && <b>{note.title}</b>}{note.text}</p>
}

function SortingTrial({ lang }: { lang: Lang }) {
  const t = words[lang]
  const canvas = useRef<HTMLCanvasElement>(null), play = useRef<HTMLDivElement>(null), line = useRef<SortingLine | null>(null), latest = useRef(t)
  latest.current = t
  const [threshold, setThreshold] = useState(80), [busy, setBusy] = useState(false), [solved, setSolved] = useState(false)
  const [scene, setScene] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [note, setNote] = useState<Note>({ text: '' })
  const settle = useRef((result: Verdict) => {
    const w = latest.current
    setBusy(false)
    if (!result.hint) setSolved(true)
    setNote(result.hint ? { tone: 'no', title: w.score(result.right, result.total), text: w[result.hint] } : { tone: 'ok', title: w.works, text: w.all })
  })
  const noise = useRef<SwitchableSound | null>(null), [loud, setLoud] = useState(() => soundWanted(false))
  useEffect(() => {
    let live = true
    void import('./sorting-line').then(({ sortingLine }) => {
      if (!live || !canvas.current) return
      // The trouble is visible before the first press: every box already lies in the wrong tray.
      line.current = sortingLine(canvas.current, {
        onSense: (cm, tray) => setNote({ text: latest.current.sensed(cm, tray) }), onDone: result => settle.current(result), sound: () => noise.current,
      }, { before: waysFor(80), limitWord: latest.current.limit })
      setScene('ready')
    }).catch(() => { if (live) setScene('failed') })
    return () => { live = false; line.current?.dispose(); line.current = null; noise.current?.close(); noise.current = null }
  }, [])
  useEffect(() => { line.current?.tell(threshold) }, [threshold, scene])
  function hear(on: boolean) {
    if (on && !noise.current) noise.current = lineSound()
    noise.current?.set(on)
  }
  function run() {
    // On a phone the answer appears below the button: bring it above the bottom bar, the line stays in sight.
    play.current?.scrollIntoView({ block: 'nearest', behavior: calm() ? 'auto' : 'smooth' })
    // Without a scene, or with reduced motion, the same rule answers at once.
    if (!line.current || calm()) { line.current?.rest(waysFor(threshold), threshold); settle.current(verdict(threshold)); return }
    if (loud) hear(true)
    setBusy(true); setNote({ text: '' }); line.current.run(threshold)
  }
  return <section className="hl-hero wn-night" aria-labelledby="hl-title" data-home-trial="sorting"><SnowField drift/>
    <div className="hl-hero__text"><h1 id="hl-title">{t.heading}</h1><p>{t.lead}</p></div>
    <div className="hl-hero__scene" data-scene={scene}>
      <canvas ref={canvas} role="img" aria-label={t.scene}/>
      {scene === 'failed' && <p>{t.noScene}</p>}
      {scene === 'ready' && <button type="button" className="hl-sound" aria-pressed={loud} aria-label={loud ? t.soundOff : t.soundOn} title={loud ? t.soundOff : t.soundOn}
        onClick={() => { const on = !loud; setLoud(on); rememberSound(on); hear(on) }}><SoundMark on={loud}/></button>}
      <Bars className="hl-hero__bars" size={208} pose={note.tone === 'ok' ? 'joy' : note.tone === 'no' ? 'oops' : 'engineer'}/>
    </div>
    <div className="hl-hero__play" ref={play}>
      <label className="hl-slider" htmlFor="hl-threshold">{t.threshold}<output>{threshold} {t.cm}</output></label>
      <input id="hl-threshold" type="range" min={20} max={80} step={5} value={threshold} disabled={busy}
        aria-valuetext={`${threshold} ${t.cm}`} onChange={e => setThreshold(+e.currentTarget.value)}/>
      <div className="hl-actions">
        <button type="button" className={solved ? 'hl-btn hl-btn--quiet' : 'hl-btn'} disabled={busy} data-home-run onClick={run}>{t.run}</button>
        {solved ? <a className="hl-btn" href="#shift/line" data-home-lab>{t.lab}</a>
          : <button type="button" className="hl-btn hl-btn--quiet" onClick={() => document.getElementById('hl-trials')?.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth' })}>{t.others}</button>}
      </div>
      <Message note={note}/>
    </div>
  </section>
}

function FlightTrial({ lang }: { lang: Lang }) {
  const t = words[lang]
  const sky = useRef<HTMLDivElement>(null), ship = useRef<HTMLDivElement>(null), frame = useRef(0)
  const [fuel, setFuel] = useState(85), [busy, setBusy] = useState(false), [note, setNote] = useState<Note | null>(null)
  useEffect(() => () => cancelAnimationFrame(frame.current), [])
  function fly() {
    const body = ship.current, target = sky.current?.querySelector('[data-moon]')
    const speed = speedFor(fuel), won = speed >= MOON_SPEED
    const finish = () => {
      setBusy(false)
      setNote({ tone: won ? 'ok' : 'no', title: t.speed(decimal(speed)), text: won ? t.arrived : t.short })
    }
    if (!body || !target || calm()) { finish(); return }
    body.style.transform = ''
    const from = body.getBoundingClientRect(), to = target.getBoundingClientRect()
    const dx = to.left + to.width / 2 - from.left - from.width / 2, dy = to.top + to.height / 2 - from.top - from.height / 2
    // A short burn climbs in proportion to its speed, then falls back to the pad.
    const reach = won ? 1 : Math.min(.8, speed / MOON_SPEED * .78), length = won ? 2600 : 2900, begin = performance.now()
    setBusy(true); setNote({ text: t.flying })
    const step = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - begin) / length))
      const rise = won ? k * k * (3 - 2 * k) : k < .55 ? Math.sin(k / .55 * Math.PI / 2) : Math.cos((k - .55) / .45 * Math.PI / 2)
      const q = rise * reach, angle = won ? Math.min(38, q * 52) : k > .55 ? (k - .55) * (1 - k) * 180 : 0
      body.style.transform = `translate(${dx * q * q}px, ${dy * q}px) rotate(${angle}deg) scale(${won ? 1 - .86 * q : 1 - .3 * q})`
      body.dataset.burn = String(won ? k < .96 : k < .5)
      if (k < 1) { frame.current = requestAnimationFrame(step); return }
      finish()
      if (won) frame.current = window.setTimeout(() => { body.style.transform = '' }, 1800)
    }
    frame.current = requestAnimationFrame(step)
  }
  return <article className="hl-tile hl-space" data-home-trial="flight">
    <div className="hl-sky" ref={sky}>
      <img className="hl-sky__ground" src={launch} alt="" loading="lazy"/>
      <div className="hl-sky__title"><h3>{t.space}</h3><p>{t.fuelQuestion}</p></div>
      <img className="hl-sky__moon" data-moon src={moon} alt={t.moon} loading="lazy"/>
      <div className="hl-sky__ship" ref={ship}><i aria-hidden="true"/><img src={rocket} alt={t.rocket} loading="lazy"/></div>
    </div>
    <div className="hl-tile__body">
      <label className="hl-slider" htmlFor="hl-fuel">{t.fuel}<output>{fuel}%</output></label>
      <input id="hl-fuel" type="range" min={70} max={97} value={fuel} disabled={busy} aria-valuetext={`${fuel}%`} onChange={e => setFuel(+e.currentTarget.value)}/>
      <div className="hl-launch"><button type="button" className="hl-btn hl-btn--light" disabled={busy} data-home-launch onClick={fly}>{t.go}</button>
        <Message note={note ?? { text: t.need }}/></div>
      <a className="hl-more" href="#learn/moon-phases">{t.lesson} <Go/></a>
    </div>
  </article>
}

const bounds = (x: number, y: number): Vec2 => [Math.max(-2.4, Math.min(2.4, x)), Math.max(-1.1, Math.min(2.6, y))]
function MatrixTrial({ lang }: { lang: Lang }) {
  const t = words[lang]
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [arrows, setArrows] = useState<readonly [Vec2, Vec2]>([[1.5, .5], [-.4, 1.2]])
  const [a, b] = arrows, area = determinant(a, b)
  const unit = Math.min(78, size.width / 6), ox = size.width * .47, oy = size.height * .62
  const set = (index: 0 | 1, next: Vec2) => setArrows(old => index ? [old[0], next] : [next, old[1]])
  useEffect(() => {
    const node = box.current
    if (!node) return
    const measure = () => setSize({ width: node.clientWidth, height: node.clientHeight })
    const observer = new ResizeObserver(measure)
    measure(); observer.observe(node)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    const node = canvas.current, c = node?.getContext('2d')
    if (!node || !c || !size.width) return
    const ratio = Math.min(2, devicePixelRatio || 1), style = getComputedStyle(node), ink = (name: string) => style.getPropertyValue(name).trim()
    node.width = size.width * ratio; node.height = size.height * ratio
    c.setTransform(ratio, 0, 0, ratio, 0, 0); c.clearRect(0, 0, size.width, size.height)
    const at = (x: number, y: number) => [ox + x * unit, oy - y * unit] as const
    const stroke = (p: Vec2, q: Vec2, colour: string, width: number) => {
      c.strokeStyle = colour; c.lineWidth = width; c.beginPath(); c.moveTo(...at(...p)); c.lineTo(...at(...q)); c.stroke()
    }
    const mix = (u: number, v: number): Vec2 => [a[0] * u + b[0] * v, a[1] * u + b[1] * v]
    for (let i = -14; i <= 14; i++) {
      stroke(mix(i, -14), mix(i, 14), ink('--b-green-200'), 1); stroke(mix(-14, i), mix(14, i), ink('--b-green-200'), 1)
    }
    c.globalAlpha = .25; c.fillStyle = ink(area < 0 ? '--b-orange-600' : '--b-green-600'); c.beginPath()
    c.moveTo(...at(0, 0)); c.lineTo(...at(...a)); c.lineTo(...at(...mix(1, 1))); c.lineTo(...at(...b)); c.fill(); c.globalAlpha = 1
    stroke([0, 0], a, ink('--b-blue-600'), 5); stroke([0, 0], b, ink('--b-orange-600'), 5)
  }, [size, a, b, area, ox, oy, unit])
  const drag = (index: 0 | 1) => (event: PointerEvent<HTMLButtonElement>) => {
    const frame = box.current
    if (!frame || !event.currentTarget.hasPointerCapture(event.pointerId)) return
    const rect = frame.getBoundingClientRect()
    set(index, bounds((event.clientX - rect.left - ox) / unit, (oy - event.clientY + rect.top) / unit))
  }
  return <article className="hl-tile hl-matrix" data-home-trial="matrix">
    <div className="hl-matrix__plane" ref={box}><canvas ref={canvas} aria-hidden="true"/>
      {size.width > 0 && arrows.map((v, i) => <button key={i} type="button" data-arrow={i} title={t.keys}
        aria-label={`${t.arrow} ${i + 1}: ${decimal(v[0])}; ${decimal(v[1])}. ${t.keys}`}
        style={{ left: ox + v[0] * unit, top: oy - v[1] * unit }}
        onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)} onPointerMove={drag(i as 0 | 1)}
        onKeyDown={e => {
          const move = ({ ArrowLeft: [-.1, 0], ArrowRight: [.1, 0], ArrowUp: [0, .1], ArrowDown: [0, -.1] } as Record<string, Vec2>)[e.key]
          if (move) { e.preventDefault(); set(i as 0 | 1, bounds(v[0] + move[0], v[1] + move[1])) }
        }}/>)}
    </div>
    <div className="hl-tile__head"><h3>{t.algebra}</h3><p>{t.drag}</p></div>
    <div className="hl-tile__body">
      <div className="hl-matrix__numbers">
        <div className="hl-matrix__cells" role="img" aria-label={`${t.matrix}: ${[a[0], b[0], a[1], b[1]].map(decimal).join('; ')}`}>
          {[a[0], b[0], a[1], b[1]].map((n, i) => <span key={i}>{decimal(n)}</span>)}</div>
        <div><small>{t.area}</small><b data-home-area>{Math.abs(area) < .05 ? '0' : '×' + decimal(Math.abs(area))}</b></div>
      </div>
      <a className="hl-more" href="#studio/intelligence/data">{t.open} <Go/></a>
    </div>
  </article>
}

function Choice({ name, options, right, ask, yes, no }: { name: string; options: readonly string[]; right: number; ask?: string; yes: string; no: string }) {
  const [tried, setTried] = useState<readonly number[]>([])
  const last = tried.at(-1), solved = tried.includes(right)
  return <><div className="hl-options" role="group" aria-label={ask ?? name}>
    {options.map((text, i) => <button key={text} type="button" data-choice={i} data-state={tried.includes(i) ? (i === right ? 'yes' : 'no') : undefined}
      aria-pressed={tried.includes(i)} onClick={() => setTried(old => [...old.filter(x => x !== i), i])}>{text}</button>)}
  </div><p className="hl-say" role="status">{last === undefined ? ask : solved && last === right ? yes : no}</p></>
}

export function LiveHome({ lang, platform, onExplore, onContinue, resume, pathResume, children }: {
  lang: Lang; platform: 'web' | 'desktop' | 'mobile'; onExplore: (id: string) => void; children?: ReactNode
  onContinue: (lesson: string, point?: string) => void
  resume?: { title: string; open: () => void } | null; pathResume?: { question: boolean; interest: boolean } | null
}) {
  const t = words[lang]
  return <div className="hl" data-platform={platform}>
    {(resume || pathResume?.question || pathResume?.interest) && <nav className="hl-resume" aria-label={t.mine}>
      {resume && <button type="button" onClick={resume.open}><span>{t.resume}: <bdi>{resume.title}</bdi></span> <Go/></button>}
      {pathResume?.question && <a href="#path/question" data-home-path-resume="question">{t.question} <Go/></a>}
      {pathResume?.interest && <a href="#path/interest" data-home-path-resume="interest">{t.interest} <Go/></a>}
    </nav>}
    <SortingTrial lang={lang}/>
    <TodayLink locale={lang}/>
    <ShiftBoard lang={lang}/>
    <section className="hl-section" id="hl-trials" aria-labelledby="hl-trials-title"><h2 id="hl-trials-title">{t.trials}</h2>
      <div className="hl-tiles">
        <FlightTrial lang={lang}/>
        <MatrixTrial lang={lang}/>
        <article className="hl-tile hl-reading" data-home-trial="retell"><img src={book} alt="" loading="lazy"/>
          <div className="hl-tile__body"><h3>{t.reading}</h3><blockquote>{t.quote}</blockquote>
            <Choice name={t.reading} options={t.retell} right={1} ask={t.which} yes={t.retellYes} no={t.retellNo}/>
            <a className="hl-more" href="#learn/reading-evidence">{t.lesson} <Go/></a></div></article>
        <article className="hl-tile hl-museum" data-home-trial="caption"><img src={canyon} alt={t.canyon} loading="lazy"/>
          <div className="hl-tile__body"><h3>{t.editor}</h3><p>{t.caption}</p>
            <Choice name={t.caption} options={t.captions} right={2} yes={t.captionYes} no={t.captionNo}/>
            <a className="hl-more" href="#atlas/charyn">{t.source} <Go/></a></div></article>
      </div>
    </section>
    <CourseCatalog lang={lang} onContinue={onContinue}/>
    <section className="hl-section hl-further" aria-labelledby="hl-further-title"><h2 id="hl-further-title">{t.more}</h2>
      <ul>
        <li><a href="#create/cover" data-create-entry="cover">{t.cover} <Go/></a></li>
        <li><a href="#atlas/charyn" data-entry-trial="charyn">{t.year} <Go/></a></li>
        <li><a href="#atlas/moon" data-entry-trial="moon">{t.phases} <Go/></a></li>
        <li><button type="button" onClick={() => onExplore('catalog:profession')}>{t.roles} <Go/></button></li>
        <li><button type="button" onClick={() => onExplore('catalog:interest')}>{t.topics} <Go/></button></li>
        <li><a href="#workshop">{t.workshop} <Go/></a></li>
      </ul>
    </section>
    {children}
  </div>
}
