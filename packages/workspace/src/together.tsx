import { useEffect, useRef, useState } from 'react'
import { Bars } from './bars'
import { verdict } from './home-puzzles'
import type { SortingLine } from './sorting-line'
import { lineSound, rememberSound, soundWanted, type SwitchableSound } from './line-sound'
import { waysFor } from './sorting-line-shape'
import './together.css'

type Name = { ru: string; kk: string }
type State = {
  round: number; people: number; solved: Name[]; tries: { threshold: number; count: number; right: boolean }[]
  running: { key: string; name: Name; threshold: number } | null; addresses: { address: string; code: number[][] }[]
}
const levels = Array.from({ length: 13 }, (_, i) => 20 + i * 5)
const post = (path: string, body: object = {}) => fetch('/api/together/' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => undefined)

function Code({ rows, label }: { rows: number[][]; label: string }) {
  const size = rows.length + 8
  return <svg className="tg-code" role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges">
    <rect width={size} height={size} fill="#fff"/>
    <path fill="#12202f" d={rows.map((row, r) => row.map((on, c) => on ? `M${c + 4} ${r + 4}h1v1h-1z` : '').join('')).join('')}/>
  </svg>
}

/** The big screen of a room: phones send a setting, everybody watches what it does to the line. */
export function TogetherScreen({ lang }: { lang: 'ru' | 'kk' }) {
  const t = (ru: string, kk: string) => lang === 'kk' ? kk : ru
  const [state, setState] = useState<State | null>(null), [offline, setOffline] = useState(false), [at, setAt] = useState(0)
  const [shown, setShown] = useState<{ name: Name; threshold: number } | null>(null), [scene, setScene] = useState(true)
  const canvas = useRef<HTMLCanvasElement>(null), line = useRef<SortingLine | null>(null), run = useRef<State['running']>(null)
  const noise = useRef<SwitchableSound | null>(null), [loud, setLoud] = useState(() => soundWanted(true))
  const hear = (on: boolean) => { if (on && !noise.current) noise.current = lineSound(); noise.current?.set(on) }
  const finish = useRef(() => {
    const now = run.current
    if (!now) return
    run.current = null
    setShown({ name: now.name, threshold: now.threshold })
    void post('done', { key: now.key })
  })
  useEffect(() => {
    let open = true
    void import('./sorting-line').then(({ sortingLine }) => { if (open && canvas.current) line.current = sortingLine(canvas.current, { onDone: () => finish.current(), sound: () => noise.current }, { cinema: !(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false), before: waysFor(80), limitWord: lang === 'kk' ? 'шек' : 'порог' }) })
      .catch(() => { if (open) setScene(false) })
    const events = new EventSource('/api/together')
    events.onmessage = event => { setState(JSON.parse(event.data) as State); setOffline(false) }
    events.onerror = () => setOffline(true)
    return () => { open = false; events.close(); line.current?.dispose(); line.current = null; noise.current?.close(); noise.current = null }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the scene is built once
  }, [])
  // Browsers allow sound only after a press, so the first press anywhere on the screen switches it on.
  useEffect(() => {
    if (!loud) return
    const first = () => hear(true)
    window.addEventListener('pointerdown', first, { once: true }); window.addEventListener('keydown', first, { once: true })
    return () => { window.removeEventListener('pointerdown', first); window.removeEventListener('keydown', first) }
  }, [loud])
  const running = state?.running, key = running?.key
  useEffect(() => {
    if (!running || run.current?.key === running.key) return
    run.current = running; setShown(null)
    // A new round may start while the old boxes still move: the line takes the next run when it is free.
    let timer = 0
    const begin = () => {
      if (run.current?.key !== running.key) return
      if (!line.current) { timer = window.setTimeout(() => finish.current(), 1500); return }
      line.current.run(running.threshold)
    }
    timer = window.setTimeout(begin, 350)
    return () => window.clearTimeout(timer)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- one effect for one run
  }, [key])
  useEffect(() => { setShown(null) }, [state?.round])

  const place = state?.addresses[at % Math.max(1, state.addresses.length)], most = Math.max(1, ...(state?.tries.map(row => row.count) ?? []))
  const result = shown && verdict(shown.threshold), found = state?.tries.filter(row => row.right).length ?? 0, every = levels.filter(level => verdict(level).hint === null).length
  const says = running ? <><b>{running.name[lang]}</b> {t(`ставит порог ${running.threshold} см`, `шекті ${running.threshold} см етіп қойды`)}</>
    : shown && result ? result.hint === null ? <><b>{shown.name[lang]}: {t('линия работает!', 'желі жұмыс істеп тұр!')}</b> {t('Все коробки на месте.', 'Барлық қорап орнында.')}</>
      : <><b>{t(`Верно ${result.right} из ${result.total}.`, `${result.total} қораптың ${result.right}-і дұрыс.`)}</b> {result.hint === 'high' ? t('Крупные попали в оранжевый: порог высокий.', 'Үлкендері қызғылт сарыға түсті: шек жоғары.') : t('Маленькие попали в зелёный: порог низкий.', 'Кішілері жасылға түсті: шек төмен.')}</>
    : state?.people ? t('Кто запустит первым?', 'Кім бірінші іске қосады?') : t('Наведи камеру на код.', 'Камераны кодқа бағытта.')
  if (offline && !state) return <main className="tg tg-none" id="main" lang={lang}>
    <Bars pose="point" size={200}/><h1>{t('Урок на общем экране', 'Ортақ экрандағы сабақ')}</h1>
    <p>{t('Он запускается на компьютере ведущего командой bagyt-lab together. Телефоны подключаются по Wi-Fi, интернет не нужен.', 'Ол жүргізушінің компьютерінде bagyt-lab together командасымен қосылады. Телефондар Wi-Fi арқылы қосылады, интернет керек емес.')}</p><a href="#home">{t('На главную', 'Басты бетке')}</a></main>
  return <main className="tg" id="main" lang={lang} data-together={state ? 'ready' : 'loading'} data-running={running ? '' : undefined}>
    <aside className="tg-join">
      <h1>{t('Почини линию со своего телефона', 'Желіні өз телефоныңнан жөнде')}</h1>
      {place ? <><Code rows={place.code} label={t('Код со ссылкой на задание', 'Тапсырма сілтемесі бар код')}/><p className="tg-address" data-together-address>{place.address.replace(/^http:\/\/|\/$/g, '')}</p>
        <p>{t('Телефон должен быть в той же сети Wi-Fi.', 'Телефон сол Wi-Fi желісінде болуы керек.')}{state!.addresses.length > 1 && <> <button type="button" onClick={() => setAt(at + 1)}>{t('Другой адрес', 'Басқа мекенжай')}</button></>}</p></>
        : <p role="alert">{state ? t('Сети нет. Включи Wi-Fi или точку доступа, код появится сам.', 'Желі жоқ. Wi-Fi не қатынау нүктесін қос, код өзі шығады.') : t('Готовлю экран…', 'Экран дайындалып жатыр…')}</p>}
      <dl><div><dt>{t('Подключились', 'Қосылды')}</dt><dd data-together-people>{state?.people ?? 0}</dd></div><div><dt>{t('Починили', 'Жөндеді')}</dt><dd data-together-solved>{state?.solved.length ?? 0}</dd></div></dl>
    </aside>
    <section className="tg-line" aria-label={t('Линия сортировки', 'Сұрыптау желісі')}>
      <canvas ref={canvas} role="img" aria-label={t('Коробки едут мимо датчика в два лотка', 'Қораптар датчиктен өтіп, екі науаға түседі')}/>
      {!scene && <p className="tg-plain">{t('Трёхмерная сцена здесь не открылась. Результаты видны ниже.', 'Мұнда үшөлшемді көрініс ашылмады. Нәтижелер төменде.')}</p>}
      <div className="tg-say"><Bars pose={running ? 'point' : result ? result.hint === null ? 'joy' : 'oops' : 'engineer'} size={190}/><p role="status" data-tone={result ? result.hint === null ? 'ok' : 'no' : undefined}>{says}</p></div>
    </section>
    <section className="tg-tries" aria-label={t('Какой порог пробовали', 'Қандай шекті сынады')}>
      <h2>{found === every ? t('Найдены все рабочие пороги: от 40 до 55 см', 'Барлық жарамды шек табылды: 40–55 см') : found ? t('Зелёный порог работает. Какие ещё подойдут?', 'Жасыл шек жарайды. Тағы қайсысы жарайды?') : t('Какой порог пробовали, см', 'Қандай шекті сынады, см')}</h2>
      <ol>{levels.map(level => { const row = state?.tries.find(item => item.threshold === level); return <li key={level} data-right={row?.right || undefined}>
        <span>{row?.count ?? ''}</span><i style={{ blockSize: (row ? 12 + row.count / most * 88 : 0) + '%' }}/><b>{level}</b></li> })}</ol>
    </section>
    <footer><p>{state?.solved.length ? t('Починили: ', 'Жөндегендер: ') + state.solved.slice(-8).map(name => name[lang]).join(', ') : ''}</p>
      <button type="button" data-together-again onClick={() => void post('again')}>{t('Начать заново', 'Қайта бастау')}</button>
      <button type="button" aria-pressed={loud} data-together-sound onClick={() => { const on = !loud; setLoud(on); rememberSound(on); hear(on) }}>{loud ? t('Звук включён', 'Дыбыс қосулы') : t('Звук выключен', 'Дыбыс өшірулі')}</button>
      <button type="button" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined)}>{t('Во весь экран', 'Толық экран')}</button></footer>
    {offline && <p className="tg-lost" role="alert">{t('Программа на компьютере остановлена. Запусти её снова.', 'Компьютердегі бағдарлама тоқтады. Оны қайта қос.')}</p>}
  </main>
}
