import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import type { Language } from './model'
import { useTabView } from './use-tab-view'
import {
  assemble, conclusionLimit, forecastRange, initialLab, isLabReplay, isLabView, observe,
  points, questions, sensors, skyFloor, sockets, type Assembly, type LabReplay, type LabView,
  type Observation, type Port, type Ports, type Reading, type Sensor,
} from './flagship-lab-model'
import { defaultView, drawBench, projectBench, type View } from './flagship-lab-scene'
import './flagship-lab.css'

export { isLabReplay, type LabReplay } from './flagship-lab-model'

type Translate = (ru: string, kk: string) => string
type Mount = { ports: Ports; selected: Port }
type Gesture = {
  id: number; x: number; y: number; view: View; source?: Port; ports: Ports
}
type BoardProps = {
  t: Translate; setup: Observation; selected: Port
  select: (at: Port) => void; move: (from: Port, to: Port) => void
}

function Bench({ t, setup, selected, select, move }: BoardProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const [view, setView] = useState(defaultView)
  const [drop, setDrop] = useState<Port>()
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [unavailable, setUnavailable] = useState(false)
  const { ports } = setup

  useLayoutEffect(() => {
    const node = canvas.current!
    const resize = () => setSize({ w: node.clientWidth, h: node.clientHeight })
    const observer = new ResizeObserver(resize)
    observer.observe(node)
    resize()
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    const { w, h } = size
    if (!w || !h) return
    const node = canvas.current!, ctx = node.getContext('2d')
    if (!ctx) { setUnavailable(true); return }
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    if (node.width !== Math.round(w * ratio)) node.width = Math.round(w * ratio)
    if (node.height !== Math.round(h * ratio)) node.height = Math.round(h * ratio)
    ctx.setTransform(node.width / w, 0, 0, node.height / h, 0, 0)
    drawBench(ctx, w, h, view, setup, selected, drop)
  }, [size, view, setup, selected, drop])

  const cancel = () => {
    if (gesture.current) setView(gesture.current.view)
    gesture.current = null
    setDrop(undefined)
  }
  const pick = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return projectBench(r.width, r.height, view).hit(e.clientX - r.left, e.clientY - r.top, ports)
  }
  const press = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 || gesture.current) return
    e.currentTarget.focus({ preventScroll: true })
    e.currentTarget.setPointerCapture(e.pointerId)
    gesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY, source: pick(e), view, ports }
  }
  const drag = (e: PointerEvent<HTMLCanvasElement>, end = false) => {
    const g = gesture.current
    if (!g || g.id !== e.pointerId) return
    if (g.ports !== ports) { cancel(); return }
    const dx = e.clientX - g.x, dy = e.clientY - g.y
    if (Math.hypot(dx, dy) < 5) {
      if (end && g.source !== undefined) select(g.source)
    } else if (g.source !== undefined && ports[g.source]) {
      const to = pick(e)
      if (end && to !== undefined) move(g.source, to)
      else setDrop(to)
    } else {
      setView({ yaw: g.view.yaw + dx / 94, elevation: Math.max(.64, Math.min(1.44, g.view.elevation + dy / 170)) })
    }
    if (end) { gesture.current = null; setDrop(undefined) }
  }
  const rotate = (by: number) => setView(v => ({ ...v, yaw: v.yaw + by }))
  const help = t('Потяни за фон, чтобы повернуть стол. Перетащи прибор к другой букве.',
    'Үстелді бұру үшін артқы көріністі сүйре. Құралды басқа әріпке апар.')
  return <div className="bs-lab-bench">
    <canvas ref={canvas} data-lab-scene="" role="img" tabIndex={0}
      aria-label={t('Оптический стол, 3D. ', 'Оптикалық үстел, 3D. ') + help}
      onPointerDown={press} onPointerMove={e => drag(e)} onPointerUp={e => drag(e, true)}
      onPointerCancel={cancel} onLostPointerCapture={cancel}
      onKeyDown={e => {
        if (e.key === 'Escape' && gesture.current) { e.stopPropagation(); cancel() }
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault()
          rotate(e.key === 'ArrowLeft' ? -.3 : .3)
        }
      }}/>
    {unavailable ? <p>{t('Вид 3D недоступен. Используй список приборов.', '3D көрініс жоқ. Құралдар тізімін қолдан.')}</p> :
      <div className="bs-lab-toolbar">
        <button type="button" onClick={() => rotate(-.4)} aria-label={t('Повернуть влево', 'Солға бұру')}>↶</button>
        <button type="button" onClick={() => rotate(.4)} aria-label={t('Повернуть вправо', 'Оңға бұру')}>↷</button>
        <button type="button" onClick={() => setView(v => ({ ...v, elevation: v.elevation > 1 ? .79 : 1.44 }))}>
          {view.elevation > 1 ? t('Сбоку', 'Жанынан') : t('Сверху', 'Үстінен')}
        </button>
        <button type="button" onClick={() => setView(defaultView)}>{t('Вид 3D', '3D көрініс')}</button>
      </div>}
  </div>
}

function labels(t: Translate) {
  return {
    camera: t('Камера', 'Камера'), spectrometer: t('Спектрометр', 'Спектрометр'), clock: t('Часы', 'Сағат'),
    city: t('Город', 'Қала'), steppe: t('Степь', 'Дала'), mountain: t('Горы', 'Тау'),
    count: t('Сколько звёзд видно?', 'Неше жұлдыз көрінеді?'),
    color: t('Какой цвет ярче?', 'Қай түс жарығырақ?'),
    variation: t('Меняется ли блеск?', 'Жарығы өзгере ме?'),
    forecast: t('Прогноз', 'Болжам'), exposure: t('Выдержка', 'Экспозиция'),
    blue: t('Синий', 'Көк'), red: t('Красный', 'Қызыл'),
    gap: t('Не хватает данных', 'Дерек жеткіліксіз'),
    conclusion: t('Мой вывод', 'Менің қорытындым'),
    change: t('Разница', 'Айырмасы'),
  }
}

function measuredText(t: Translate, sample: Observation, reading: Reading) {
  if (sample.question === 'count') return t('Видно звёзд: ', 'Көрінген жұлдыздар саны: ') + reading.result
  if (sample.question === 'color') return !reading.complete ? labels(t).gap :
    t('Синий ярче. Разница: ', 'Көк түс жарығырақ. Айырмасы: ') + reading.result
  return !reading.complete ? labels(t).gap :
    t('Блеск меняется. Размах: ', 'Жарығы өзгереді. Ауқымы: ') + reading.result
}

function trace(t: Translate, sample: Observation, reading: Reading) {
  const values = reading.samples.map(v => v ?? '·')
  if (sample.question === 'color') return labels(t).blue + ': ' + values[0] + ' · ' + labels(t).red + ': ' + values[1]
  return values.join(' / ')
}

function signed(value: number) { return value > 0 ? '+' + value : String(value) }

function describe(t: Translate, sample: Observation) {
  const l = labels(t), reading = observe(sample)
  const devices = sample.ports.map((p, i) => p ? sockets[i] + ': ' + l[p.sensor] +
    (p.connected ? '' : t(' (откл.)', ' (ажыр.)')) : '').filter(Boolean).join(', ')
  return [l[sample.question], l[sample.point] + ' · ' + l.exposure + ': ' + sample.exposure, devices,
    sample.forecast === null ? '' : l.forecast + ': ' + sample.forecast,
    trace(t, sample, reading), measuredText(t, sample, reading)].filter(Boolean).join('\n')
}

function difference(t: Translate, before: Observation, after: Observation) {
  if (before.question !== after.question)
    return t('Вопросы разные. Для сравнения выбери прежний вопрос.', 'Сұрақтар әртүрлі. Салыстыру үшін бұрынғы сұрақты таңда.')
  const a = observe(before).result, b = observe(after).result
  if (a === null || b === null) return t('Есть пропуски. Разницу вычислить нельзя.', 'Деректер толық емес. Айырмасын есептеу мүмкін емес.')
  const delta = labels(t).change + ': ' + signed(b - a) + '. '
  if (before.point !== after.point && before.exposure !== after.exposure)
    return delta + t('Изменены и место, и выдержка. Повтори, изменив что-то одно.',
      'Орын да, экспозиция да өзгерді. Біреуін ғана өзгертіп, қайтала.')
  if (before.point === after.point && before.exposure === after.exposure)
    return delta + t('Условия те же. Перестановка гнёзд не меняет показания.', 'Жағдай бірдей. Ұяларды ауыстыру көрсеткішке әсер етпейді.')
  return delta + (a === b ? t('Порог изменился, а результат нет.', 'Шек өзгерді, ал нәтиже бірдей.') :
    t('Из-за нового порога видны другие звёзды.', 'Шек өзгергенде көрінетін жұлдыздар да өзгереді.'))
}

function Chart({ t, sample, reading }: { t: Translate; sample: Observation; reading: Reading }) {
  const l = labels(t), count = sample.question === 'count', color = sample.question === 'color'
  const values = count ? Array.from({ length: 8 }, (_, i) => observe({ ...sample, exposure: i + 1 }).stars.length) : reading.samples
  const axis = color ? [l.blue, l.red] : values.map((_, i) => String(i + 1))
  const caption = count ? t('Звёзды при разной выдержке', 'Әртүрлі экспозицияда көрінетін жұлдыздар') :
    color ? t('Свет звезды в двух полосах', 'Екі жолақтағы жұлдыз жарығы') :
      t('Блеск через равные промежутки', 'Бірдей уақыт аралығындағы жарық')
  return <div className="bs-lab-chart" data-lab-chart="">
    {count && <div className="bs-lab-sky" data-point={sample.point} aria-hidden="true">
      {reading.stars.map(([x, y, power]) => <i key={x} style={{ left: x + '%', top: y + '%', width: 2 + power * .52 }}/>)}
    </div>}
    <div role="img" aria-label={caption + '. ' + values.map((v, i) => axis[i] + ': ' + (v ?? l.gap)).join('; ')}>
      <div className="bs-lab-bars" aria-hidden="true">
        {values.map((value, i) => <span key={i} data-current={count && i + 1 === sample.exposure} data-red={color && i === 1}>
          <b>{value ?? '·'}</b>
          <i style={{ height: (value ?? 0) * (count ? 1 / 6 : .4) + 'rem' }}/>
          {axis[i]}
        </span>)}
      </div>
      <p>{caption}</p>
    </div>
  </div>
}

type Props = {
  language: Language
  onSave?: (title: string, notes: string, replay: LabReplay) => void
  initial?: LabReplay
}

export function FlagshipLab({ language, onSave, initial }: Props) {
  const t: Translate = (ru, kk) => language === 'ru' ? ru : kk
  const l = labels(t)
  const start: LabView = initial ? { version: 1, current: initial.current, reference: initial.reference, measured: true } : initialLab
  const [view, setView, temporary] = useTabView(initial ? undefined : 'observatory', start, isLabView)
  const { current, reference, measured } = view
  const { ports, question, exposure, point, forecast } = current
  const [selected, setSelected] = useState<Port>(() => Math.max(0, ports.findIndex(Boolean)) as Port)
  const [past, setPast] = useState<Mount[]>([])
  const [future, setFuture] = useState<Mount[]>([])
  const [conclusion, setConclusion] = useState(initial?.conclusion ?? '')
  const [validPrediction, setValidPrediction] = useState(true)
  const [low, high] = forecastRange[question]
  const chosen = ports[selected]
  const reading = observe(current)
  const ready = measured && !reading.missing
  const active: Mount = { ports, selected }
  const update = (change: Partial<Observation>) => setView(v => ({
    ...v, current: { ...v.current, ...change }, measured: false,
  }))
  const edit = (from: Port, command: Assembly) => {
    const next = assemble(ports, from, command)
    if (next === ports) return
    setPast([...past.slice(-19), active])
    setFuture([])
    setSelected(command.type === 'move' ? command.to : from)
    update({ ports: next })
  }
  const undo = (back: boolean) => {
    const previous = (back ? past : future).at(-1)
    if (!previous) return
    setPast(back ? past.slice(0, -1) : [...past, active])
    setFuture(back ? [...future, active] : future.slice(0, -1))
    setSelected(previous.selected)
    update({ ports: previous.ports })
  }
  const pick = (sensor: Sensor, connect = false) => {
    const i = ports.findIndex(p => p?.sensor === sensor) as Port | -1
    if (i === -1) {
      const free = ports.findIndex(p => !p) as Port
      edit(chosen ? free : selected, { type: 'install', sensor })
    } else if (connect && !ports[i]?.connected) edit(i, { type: 'toggle' })
    else setSelected(i)
  }
  const model = t('Учебная обсерватория', 'Оқу обсерваториясы')
  const hint = {
    count: t('Сколько звёзд увидит камера?', 'Камера неше жұлдызды көреді?'),
    color: t('Синий минус красный, в условных единицах', 'Көк жарықтан қызылды азайт, шартты бірлікпен'),
    variation: t('Наибольший блеск минус наименьший', 'Ең жоғары және ең төмен жарықтың айырмасы'),
  }[question]
  const replay: LabReplay = { version: 1, current, reference, conclusion }
  const save = () => {
    if (!ready || !onSave || !isLabReplay(replay)) return
    const notes = [model + ' · ' + t('условные данные', 'шартты деректер'),
      reference && 'I. ' + describe(t, reference),
      (reference ? 'II. ' : '') + describe(t, current),
      reference && difference(t, reference, current),
      conclusion && l.conclusion + ': ' + conclusion,
    ].filter(Boolean).join('\n\n')
    onSave(model + ' · ' + l[question], notes, replay)
  }
  return <section className="bs-lab" data-bs-lab="" aria-label={model}>
    <div className="bs-lab-head">
      <h2>{model}</h2>
      <label>{t('Вопрос', 'Сұрақ')}
        <select data-lab-question="" value={question} onChange={e => {
          setValidPrediction(true)
          update({ question: e.currentTarget.value as Observation['question'], forecast: null })
        }}>
          {questions.map(q => <option key={q} value={q}>{l[q]}</option>)}
        </select>
      </label>
    </div>
    <div className="bs-lab-grid">
      <div className="bs-lab-hardware">
        <Bench t={t} setup={current} selected={selected} select={setSelected}
          move={(from, to) => edit(from, { type: 'move', to })}/>
        <p className="bs-lab-sub">{t('Поверни стол за фон или перетащи прибор к другой букве.',
          'Үстелді бұру үшін артқы көріністі сүйре. Құралды басқа әріпке апар.')}</p>
        <div className="bs-lab-sensors" role="group" aria-label={t('Приборы', 'Құралдар')}>
          {sensors.map(sensor => {
            const i = ports.findIndex(p => p?.sensor === sensor)
            const device = ports[i]
            return <button type="button" key={sensor} data-lab-sensor={sensor} aria-pressed={selected === i}
              onClick={() => pick(sensor)}>
              {l[sensor]}
              <small>{device ? sockets[i] + ' · ' + (device.connected ? t('вкл.', 'қос.') : t('откл.', 'ажыр.')) :
                t('+ Добавить', '+ Қосу')}</small>
            </button>
          })}
        </div>
        <div className="bs-lab-device" aria-live="polite">
          <strong>{sockets[selected]} · {chosen ? l[chosen.sensor] : t('Свободно', 'Бос')}</strong>
          {chosen ? <>
            <button type="button" data-lab-connect="" onClick={() => edit(selected, { type: 'toggle' })}>
              {chosen.connected ? t('Отключить', 'Ажырату') : t('Подключить', 'Жалғау')}</button>
            <button type="button" data-lab-remove="" onClick={() => edit(selected, { type: 'remove' })}>
              {t('Снять', 'Алып тастау')}</button>
          </> : <span>{t('Выбери прибор выше.', 'Жоғарыдан құрал таңда.')}</span>}
        </div>
        <div className="bs-lab-row">
          <div className="bs-lab-move" role="group" aria-label={t('Переставить прибор', 'Құралды ауыстыру')}>
            <span>{t('Переставить', 'Ауыстыру')}</span>
            {sockets.map((letter, i) => <button type="button" key={letter} data-lab-move={letter}
              disabled={!chosen || i === selected} onClick={() => edit(selected, { type: 'move', to: i as Port })}
              aria-label={letter + ': ' + (ports[i] ? l[ports[i].sensor] : t('свободно', 'бос'))}>{letter}</button>)}
          </div>
          <div className="bs-lab-history">
            <button type="button" data-lab-undo="" disabled={!past.length} onClick={() => undo(true)}>{t('Отменить', 'Болдырмау')}</button>
            <button type="button" data-lab-redo="" disabled={!future.length} onClick={() => undo(false)}>{t('Вернуть', 'Қайталау')}</button>
          </div>
        </div>
        <details>
          <summary>{t('Что измеряют приборы?', 'Құралдар нені өлшейді?')}</summary>
          <p>{t('Камера различает точки на участке неба. Спектрометр разделяет свет самой яркой звезды на две полосы. Часы отмечают равные промежутки для серии кадров другой, переменной звезды.',
            'Камера аспандағы нүктелерді ажыратады. Спектрометр ең жарық жұлдыздың сәулесін екі жолаққа бөледі. Сағат басқа, айнымалы жұлдызды бірдей уақыт аралығымен түсіруге көмектеседі.')}</p>
          <p>{t('Все гнёзда равноправны. Если занятое гнездо выбрать для переноса, приборы поменяются местами.',
            'Ұялардың қызметі бірдей. Құралды бос емес ұяға апарсаң, екеуі орын ауыстырады.')}</p>
        </details>
      </div>
      <div className="bs-lab-labbook">
        <strong>{t('Место наблюдения', 'Бақылау орны')}</strong>
        <div className="bs-lab-sites" role="group" aria-label={t('Место наблюдения', 'Бақылау орны')}>
          {points.map(p => <button type="button" key={p} data-lab-point={p} aria-pressed={p === point}
            onClick={() => { if (p !== point) update({ point: p }) }}>{l[p]}</button>)}
        </div>
        <label className="bs-lab-range">
          <span>{l.exposure} · {t('условные шаги', 'шартты қадамдар')}</span><b>{exposure}</b>
          <input type="range" data-lab-exposure="" min="1" max="8" value={exposure}
            onChange={e => update({ exposure: e.currentTarget.valueAsNumber })}/>
        </label>
        <label className="bs-lab-forecast">
          <span><strong>{l.forecast}</strong> · {t('по желанию', 'міндетті емес')}
            <small>{hint} ({low}…{high})</small></span>
          <input key={question} type="number" data-lab-forecast="" min={low} max={high} step="1"
            defaultValue={forecast ?? ''} aria-invalid={!validPrediction} onChange={e => {
              const field = e.currentTarget
              setValidPrediction(field.validity.valid)
              update({ forecast: field.value && field.validity.valid ? field.valueAsNumber : null })
            }}/>
        </label>
        {!validPrediction && <p role="alert">{t('Введи целое число от ', 'Бүтін сан енгіз: ')}{low}…{high}</p>}
        {reading.missing ? <button type="button" className="bs-lab-primary" data-lab-needed={reading.missing}
          onClick={() => { if (reading.missing) pick(reading.missing, true) }}>
          {t('Подключить: ', 'Жалғау: ') + l[reading.missing]}</button> :
          <button type="button" className="bs-lab-primary" data-lab-measure="" disabled={!validPrediction}
            onClick={() => setView(v => ({ ...v, measured: true }))}>
            {ready ? t('Повторить замер', 'Қайта өлшеу') : t('Сделать замер', 'Өлшеу')}</button>}
        <div className="bs-lab-reading" data-lab-reading="" role="status" aria-atomic="true">
          {reading.missing ? t('Для этого опыта нужен прибор: ', 'Бұл тәжірибеге қажет құрал: ') + l[reading.missing] :
            ready ? <><strong>{measuredText(t, current, reading)}</strong>
              {forecast !== null && reading.result !== null &&
                <p>{t('Замер минус прогноз: ', 'Өлшем мен болжамның айырмасы: ')}{signed(reading.result - forecast)}</p>}
            </> : t('Пока нет замера для этих условий.', 'Бұл жағдайда әлі өлшем жасалған жоқ.')}
        </div>
        {ready && <>
          <Chart t={t} sample={current} reading={reading}/>
          <p className="bs-lab-sub">{t('Порог видимости ≈ ', 'Көріну шегі ≈ ')}{reading.floor.toFixed(2).replace('.', ',')}.{' '}
            {!reading.complete ? t('Точка вместо числа значит «ниже порога», не ноль. Увеличь выдержку или смени место.',
              'Санның орнындағы нүкте нөл емес, «шектен төмен» дегенді білдіреді. Экспозицияны ұзарт немесе орныңды ауыстыр.') :
              question === 'count' ? t('Засветка скрывает слабые звёзды. Как изменится число в другом месте при той же выдержке?',
                'Айналадағы жарық көмескі жұлдыздарды жасырады. Экспозицияны өзгертпей, басқа жерден қарасаң ше?') :
              question === 'color' ? t('Сравни высоту двух столбцов. По двум полосам нельзя восстановить весь спектр.',
                'Екі бағанның биіктігін салыстыр. Екі жолақ бүкіл спектрді көрсете алмайды.') :
                t('Найди два самых низких столбца. Сколько между ними шагов?',
                  'Ең аласа екі бағанды тап. Олардың арасы неше қадам?')}</p>
        </>}
        {reference && <div className="bs-lab-pair" data-lab-comparison="">
          <strong>{t('Первый замер', 'Бірінші өлшем')}</strong>
          <p>{l[reference.point]} · {l.exposure}: {reference.exposure} · {measuredText(t, reference, observe(reference))}</p>
          <p>{ready ? difference(t, reference, current) : t('Измени одно условие и сделай новый замер.',
            'Бір жағдайды өзгертіп, қайта өлше.')}</p>
        </div>}
        <button type="button" data-lab-compare="" disabled={!reference && !ready}
          onClick={() => setView(v => ({ ...v, reference: v.reference ? null : v.current }))}>
          {reference ? t('Убрать сравнение', 'Салыстыруды алып тастау') :
            t('Взять за основу сравнения', 'Салыстыруға негіз ету')}</button>
      </div>
    </div>
    <div className="bs-lab-finish">
      <label>{l.conclusion}
        <textarea data-lab-conclusion="" rows={2} maxLength={conclusionLimit} value={conclusion}
          readOnly={!!initial && !onSave} onChange={e => setConclusion(e.currentTarget.value)}
          placeholder={t('Что получилось не так, как ты ожидал? Почему?', 'Қандай нәтиже күтпеген жерден шықты? Неліктен?')}/>
      </label>
      {onSave && <button type="button" className="bs-lab-primary" data-lab-save=""
        disabled={!ready || !isLabReplay(replay)} onClick={save}>{t('Сохранить в проекты', 'Жобаларға сақтау')}</button>}
    </div>
    {temporary && <p>{t('После перезагрузки вкладки параметры не восстановятся.', 'Бетті жаңартсаң, баптаулар қалпына келмейді.')}</p>}
    <details>
      <summary>{t('Как устроена модель и где увидеть настоящие наблюдения', 'Модель қалай жұмыс істейді және нақты бақылауды қайдан көруге болады?')}</summary>
      <p>{t('Это вымышленное небо, а не фотография и не прогноз для конкретного места. В модели один и тот же участок из 24 звёзд. Порог равен засветке, делённой на корень из выдержки. Сигнал на пороге или выше различим. Движение, облака и пересвет не учитываются.',
        'Бұл ойдан құрастырылған аспан. Фотосурет те, нақты жерге арналған болжам да емес. Модельде 24 жұлдызы бар бір ғана аймақ көрсетіледі. Көріну шегі фон жарығын экспозицияның квадрат түбіріне бөлгенге тең. Шекке тең немесе одан жоғары сигнал көрінеді. Қозғалыс, бұлт және шамадан тыс жарық ескерілмейді.')}</p>
      <p>{t('Засветка в условных единицах: ', 'Фон жарығы шартты бірлікпен: ')}
        {points.map(p => l[p] + ' ' + skyFloor[p]).join(' · ')}.</p>
      <p>{t('Сравни точки модели с дугами на фото Параналя. Что изменилось за время съёмки? Для спектра посмотри, сколько цветов между двумя нашими полосами.',
        'Модельдегі нүктелерді Параналь фотосындағы доғалармен салыстыр. Түсірілім кезінде не өзгерді? Спектрден екі жолақтың арасында қанша түс барын қара.')}</p>
      <a href="https://www.eso.org/public/images/potw2040a/" target="_blank" rel="noopener noreferrer">ESO · {t('Следы звёзд', 'Жұлдыз іздері')}</a>
      <a href="https://science.nasa.gov/asset/webb/continuous-spectra-blackbody-curves-of-stars/" target="_blank" rel="noopener noreferrer">NASA · {t('Спектры звёзд', 'Жұлдыз спектрлері')}</a>
    </details>
  </section>
}
