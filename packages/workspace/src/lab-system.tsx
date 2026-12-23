import { useEffect, useLayoutEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useCommunityRegistry } from './community'
import {communityDependencies,type CommunityDependency} from './community-dependencies'
import {CommunityDependencyList} from './community-dependency-list'
import { activeComponents, type CommunityPackage } from './community-schema'
import { buildCommunityExample, placeCommunityExample } from './community-example'
import { labKey as key, localLabStorage as local, queueLab, saveLab, waitForLab } from './lab-bridge'
import { LAB_PART_TYPE, LabStage, useLabView } from './lab-stage'
import { StudioChrome, type StudioActions, type StudioChromeProps } from './studio-chrome'
import { StudioSplitter, useStudioDock } from './studio-dock'
import { ProjectTransfer } from './project-transfer'
import {
  circuit, clamp, decodeLibrary, facing, findKit, freeSlot, fx, joinError, kinds, limits, moveTo, newRule, operations,
  part, ports, predict, settings, template, trace, train, upstream, validData,
  type Kind, type Kit, type Library, type Part, type Problem, type Program, type Project, type Rule, type Step,
} from './lab-system-model'
import './lab-system.css'

type Locale = 'ru' | 'kk'
type Lab = 'engineering' | 'intelligence'
type Storage = { get(key: string): Promise<string | null>; set(key: string, value: string): Promise<void> }
type Props = {
  locale: Locale
  studioChrome?: StudioChromeProps
  complexity?: 'simple' | 'advanced'
  storage?: Storage
  onNavigate?: (lab: Lab | 'community') => void
  onGuideContext?: (value: { project?: string; projectId?: string; selectionKind?: string; selected?: string; goal?: string; issue?: string; taskId?: string; tools?: readonly string[] }) => void
}
type Text = (ru: string, kk: string) => string
const glyphs: Record<Kind, string> = {
  source: '▤', conveyor: '⇢', sensor: '⌁', sorter: '⑂', bin: '▣', battery: '±',
  switch: '◉', motor: 'M', lamp: '☼', compare: '≥', and: '∧', not: '¬',
  loop: '↻', classifier: 'A/B', chart: '▥',
}
const symbols = { gte: '≥', gt: '>', lte: '≤', lt: '<', eq: '=', neq: '≠' }
function labels(t: Text): Record<Kind, string> {
  return {
    source: t('Подача', 'Бергіш'), conveyor: t('Конвейер', 'Конвейер'),
    sensor: t('Датчик', 'Датчик'), sorter: t('Сортировщик', 'Сұрыптағыш'),
    bin: t('Контейнер', 'Жәшік'), motor: t('Двигатель', 'Қозғалтқыш'),
    battery: t('Батарея', 'Батарея'), switch: t('Ключ', 'Қосқыш'), lamp: t('Лампа', 'Шам'),
    compare: t('Сравнение', 'Салыстыру'), and: t('И', 'ЖӘНЕ'), not: t('НЕ', 'ЕМЕС'),
    loop: t('Цикл', 'Цикл'), classifier: t('Классификатор', 'Жіктеуіш'), chart: t('График', 'График'),
  }
}
function pinNames(t: Text): Record<string, string> {
  return {
    cycles: t('повторы', 'қайталау'), out: t('выход', 'шығыс'), in: t('вход', 'кіріс'),
    drive: t('привод', 'жетек'), value: t('измерение', 'өлшем'), test: t('условие', 'шарт'),
    yes: 'A', no: 'B', neg: '−', pos: '+', v: 'U', back: t('возврат', 'қайтарым'),
    light: t('свет', 'жарық'), result: t('результат', 'нәтиже'), x: 'x', a: 'a', b: 'b',
  }
}
function settingNames(t: Text): Record<string, string> {
  return {
    speed: t('Скорость ленты', 'Таспа жылдамдығы'), offset: t('Смещение датчика', 'Датчик ығысуы'),
    reverse: t('Поменять A и B', 'A мен B орнын ауыстыру'), count: t('Предел за проход', 'Бір өтудегі шек'),
    capacity: t('Вместимость', 'Сыйымдылық'), resistance: t('Сопротивление, Ом', 'Кедергі, Ом'),
    voltage: t('Напряжение, В', 'Кернеу, В'), closed: t('Замкнуть ключ', 'Қосқышты тұйықтау'),
    threshold: t('Порог ≥', 'Шек ≥'), times: t('Повторов', 'Қайталау саны'), scale: t('Масштаб', 'Масштаб'),
  }
}
function explain(t: Text): Record<Kind, string> {
  return {
    source: t('Подаёт ширины из выборки. Вход цикла может заменить число повторов программы.',
      'Таңдамадағы ендерді береді. Цикл кірісі бағдарламадағы қайталау санын алмастырады.'),
    conveyor: t('Скорость задаёт время пути: от 4 до 1 шага. Без внешнего сигнала работает встроенный привод.',
      'Жылдамдық жол уақытын 4-тен 1 қадамға дейін өзгертеді. Сыртқы сигнал болмаса, ішкі жетек жұмыс істейді.'),
    sensor: t('Измеряет ширину. Смещение имитирует ошибку калибровки. Выход числа можно подать на график.',
      'Енді өлшейді. Ығысу калибрлеу қатесін көрсетеді. Сандық шығысты графикке жалғауға болады.'),
    sorter: t('Без провода на входе условия работает программа Intelligence. Внешний сигнал заменяет её решение.',
      'Шартқа сым жалғанбаса, Intelligence бағдарламасы жұмыс істейді. Сыртқы сигнал оның шешімін алмастырады.'),
    bin: t('Когда места нет, подача останавливается. Сравни результат с прогнозом до запуска.',
      'Орын біткенде берілу тоқтайды. Нәтижені бастапқы болжамыңмен салыстыр.'),
    battery: t('Замкни путь от плюса через нагрузку обратно к минусу этой же батареи. Это идеальная учебная цепь.',
      'Оң полюстен жүктеме арқылы сол батареяның теріс полюсіне тұйық жол жаса. Бұл идеал оқу тізбегі.'),
    switch: t('Разомкни цепь и проверь, как изменился ток в нагрузке.',
      'Тізбекті ажыратып, жүктемедегі токтың қалай өзгергенін тексер.'),
    motor: t('При токе больше нуля привод передаёт сигнал ленте. В этой модели I = U / R.',
      'Ток нөлден асқанда жетек таспаға сигнал береді. Бұл модельде I = U / R.'),
    lamp: t('Для идеальной нагрузки I = U / R. Удвой сопротивление и сравни ток.',
      'Идеал жүктеме үшін I = U / R. Кедергіні екі есе арттырып, токты салыстыр.'),
    compare: t('Сравнивает показание датчика с порогом. Соедини результат со входом условия.',
      'Датчик көрсеткішін шекпен салыстырады. Нәтижені шарт кірісіне жалға.'),
    and: t('Оба сигнала должны быть истинными. Соедини выход с условием или приводом.',
      'Екі сигнал да ақиқат болуы тиіс. Шығысты шартқа не жетекке жалға.'),
    not: t('Меняет логический сигнал на противоположный.', 'Логикалық сигналды кері өзгертеді.'),
    loop: t('Соедини с подачей, чтобы повторить одну выборку несколько раз.',
      'Бір таңдама бірнеше рет қайталануы үшін бергішке жалға.'),
    classifier: t('Обучи модель в Intelligence. Этот блок выбирает ближайший центр по показанию датчика.',
      'Intelligence ішінде модельді үйрет. Бұл блок датчик мәніне ең жақын орталықты таңдайды.'),
    chart: t('Подключи числовой выход датчика. Здесь появятся измеренные значения.',
      'Датчиктің сандық шығысын жалға. Мұнда өлшенген мәндер көрінеді.'),
  }
}
function errors(t: Text): Record<Problem | 'ports' | 'taken' | 'cycle', string> {
  return {
    missing: t('Путь обрывается. Проверь выход и провода выделенного узла.', 'Жол үзілді. Түйіннің шығысы мен сымдарын тексер.'),
    stopped: t('Привод выключен. Проверь питание или сигнал управления.', 'Жетек сөнген. Қорек не басқару сигналын тексер.'),
    unread: t('Сначала пропусти предмет через связанный датчик.', 'Затты алдымен жалғанған датчиктен өткіз.'),
    untrained: t('Сначала обучи классификатор в Intelligence.', 'Алдымен Intelligence ішінде жіктеуішті үйрет.'),
    full: t('Контейнер заполнен. Измени вместимость или условие сортировки.', 'Жәшік толды. Сыйымдылықты не сұрыптау шартын өзгерт.'),
    empty: t('Добавь подачу или собери цепь с лампой либо двигателем.', 'Бергіш қос немесе шамы не қозғалтқышы бар тізбек құрастыр.'),
    orphan: t('Исправь замкнутый маршрут предмета.', 'Заттың тұйық бағытын түзет.'),
    disabled: t('Лента выключена. Включи её в свойствах конвейера.', 'Таспа сөнген. Конвейер қасиеттерінде оны іске қос.'),
    obstructed: t('На пути груза стоит другой узел. Перемести его или измени связь.', 'Жүк жолында басқа түйін бар. Оны жылжыт немесе байланысты өзгерт.'),
    misaligned: t('Лента не направлена к выходу. Разверни её или переставь следующий узел.', 'Таспа шығысқа бағытталмаған. Оны бұр немесе келесі түйінді жылжыт.'),
    ports: t('Несовместимые порты. Соедини одинаковые типы сигналов.', 'Порттар сәйкес емес. Бірдей сигнал түрлерін жалға.'),
    taken: t('Порт занят. Сначала отсоедини провод.', 'Порт бос емес. Алдымен сымды ажырат.'),
    cycle: t('Обратная связь без задержки не поддерживается.', 'Кідіріссіз кері байланысқа қолдау жоқ.'),
  }
}
function quantity(n: number) {
  return String(Math.round(n * 1000) / 1000)
}
function NumberBox({ label, value, min, max, onChange }: {
  label: string; value: number; min: number; max: number; onChange: (v: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  return <label>{label}
    <input type="number" min={min} max={max} step={1} value={draft ?? value}
      onChange={e => {
        const s = e.target.value
        setDraft(s)
        if (s !== '' && Number.isInteger(+s) && +s >= min && +s <= max) onChange(+s)
      }}
      onBlur={() => {
        if (draft !== null && draft !== '') onChange(clamp(Math.round(+draft), min, max))
        setDraft(null)
      }} />
  </label>
}
function Plot({ values, title, scale = 1, axis }: {
  values: number[]; title: string; scale?: number; axis?: number[]
}) {
  const high = Math.max(1, ...values), low = Math.min(0, ...values)
  const y = (v: number) => 118 - ((v - low) / (high - low)) * 102
  const plot=useRef<HTMLDivElement>(null)
  const [width,setWidth]=useState(240)
  useLayoutEffect(()=>{
    const host=plot.current!
    const measure=()=>{if(host.clientWidth)setWidth(Math.max(176,host.clientWidth*scale))}
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(measure)
    measure();observer?.observe(host)
    return ()=>observer?.disconnect()
  },[scale])
  // CSS-pixel axes stay legible even in the narrowest dock.
  const ticks=[low,(high+low)/2,high]
  const left=Math.max(26,...ticks.map(v=>quantity(v).length*8+8))
  const right=width-14
  const x=(i:number)=>left+i*(right-left)/Math.max(1,values.length-1)
  const tickCount=Math.max(2,Math.floor((right-left)/28))
  const visible=new Set(Array.from({length:tickCount},(_,i)=>Math.round(i*(values.length-1)/(tickCount-1))))
  return <figure className="bgl-plot">
    <figcaption>{title}</figcaption>
    <div ref={plot} style={{ overflowX: 'auto' }}>
      <svg viewBox={'0 0 '+width+' 146'} role="img" aria-label={title + ': ' + values.map(quantity).join(', ')}
        style={{ display: 'block', width: 100 * scale + '%', minWidth: 176 }}>
        {ticks.map(v => <g key={v}>
          <path d={'M'+left+' '+y(v)+'H'+right} stroke="currentColor" strokeOpacity=".19" />
          <text x={left-5} y={y(v) + 4} textAnchor="end">{quantity(v)}</text>
        </g>)}
        <path d={'M'+left+' 12V118 M'+left+' '+y(0)+'H'+right} stroke="currentColor" strokeOpacity=".5" />
        <polyline fill="none" stroke="var(--bgl-accent)" strokeWidth={2.6}
          points={values.map((v, i) => x(i) + ',' + y(v)).join(' ')} />
        {values.map((v, i) => <g key={i}>
          <circle cx={x(i)} cy={y(v)} r="3.4" fill="var(--bgl-accent)"><title>{(axis?.[i] ?? i + 1) + ': ' + quantity(v)}</title></circle>
          {visible.has(i) && <text x={x(i)} y="137" textAnchor="middle">{axis?.[i] ?? i + 1}</text>}
        </g>)}
      </svg>
    </div>
  </figure>
}
function Board({ t, p, selected, choose, label, history, flagged }: {
  t: Text; p: Project; selected: Part | undefined; choose: (n: Part) => void
  label: (n: Part) => string; history: Step[]; flagged: number[]
}) {
  const width = 156 * (1 + Math.max(3, ...p.parts.map(n => n.col)))
  const height = 104 * (1 + Math.max(1, ...p.parts.map(n => n.row)))
  const marker = useId().replace(/[^a-z0-9]/gi, '')
  const last = history[history.length - 1]
  return <div className="bgl-board" data-testid="lab-diagram" role="group" aria-label={t('Монтажная схема', 'Құрастыру сызбасы')}>
    <div className="bgl-grid" style={{ minWidth: width * .88, height }}>
      <svg viewBox={'0 0 ' + width + ' ' + height} preserveAspectRatio="none" aria-hidden="true">
        <defs><marker id={marker} markerWidth="5" markerHeight="5" refX="4.6" refY="2.5" orient="auto">
          <path d="M0 0L5 2.5L0 5Z" fill="currentColor" />
        </marker></defs>
        {p.wires.map((w, i) => {
          const a = p.parts.find(n => n.id === w.from)!, b = p.parts.find(n => n.id === w.to)!
          const type = ports[a.kind].output[w.output]
          const x1 = 156 * a.col + 139, y1 = 104 * a.row + (w.output === 'yes' ? 40 : w.output === 'no' ? 64 : 52)
          const x2 = 156 * b.col + 17, y2 = 104 * b.row + 52
          const d = b.col === a.col + 1
            ? 'M' + x1 + ' ' + y1 + ' C' + (x1+22) + ' ' + y1 + ' ' + (x2-22) + ' ' + y2 + ' ' + x2 + ' ' + y2
            : 'M' + x1 + ' ' + y1 + ' H' + (x1+9) + ' V' + (104 * a.row + (w.output === 'back' ? 96 : 8))
              + ' H' + (x2-9) + ' V' + y2 + ' H' + x2
          return <path key={i} d={d} className={'bgl-wire bgl-' + type} markerEnd={'url(#' + marker + ')'} />
        })}
      </svg>
      {p.parts.map(n => {
        const hit = last?.node === n.id
        const load = n.kind === 'motor' || n.kind === 'lamp'
        const current = load ? circuit(p, n).current : 0
        const tag = n.kind === 'bin' ? history.filter(s => s.bin === n.id).length + '/' + n.value
          : load ? quantity(current) + ' A' : n.kind === 'switch' ? (n.value ? '1' : '0')
          : n.kind === 'battery' ? n.value + ' V' : n.kind === 'compare' ? '≥ ' + n.value
          : hit ? 'x = ' + last.value : ''
        return <button type="button" className={'bgl-part' + (hit ? ' is-live' : '') + (flagged.includes(n.id) ? ' is-bad' : '')}
          key={n.id} aria-pressed={selected?.id === n.id} title={label(n)}
          style={{ left: ((n.col*156+17)/width)*100 + '%', top: n.row * 104 + 16, width: (122/width)*100 + '%' }}
          onClick={() => choose(n)}>
          <span><i>{glyphs[n.kind]}</i> #{n.id} <b>{flagged.includes(n.id) ? '!' : tag}</b></span>
          <strong>{label(n)}</strong>
        </button>
      })}
      {!p.parts.length && <p>{t('Начни с подачи и датчика или с батареи и лампы.', 'Бергіш пен датчиктен немесе батарея мен шамнан баста.')}</p>}
    </div>
  </div>
}
function Inspector({ t, p, n, edit, label, history, missing, move, rotate, duplicate, advanced, native }: {
  t: Text; p: Project; n: Part; edit: (patch: Partial<Project>) => void
  label: (part: Part) => string; history: Step[]; missing: boolean
  move:(id:number,col:number,row:number)=>void; rotate:()=>void; duplicate:()=>void; advanced:boolean; native?:boolean
}) {
  const spec = settings[n.kind]
  const [output, setOutput] = useState(Object.keys(ports[n.kind].output)[0] ?? '')
  const [dest, setDest] = useState('')
  const [error, setError] = useState('')
  const names = pinNames(t)
  const update = (fields: Partial<Part>) => edit({ parts: p.parts.map(it => it.id === n.id ? { ...it, ...fields } : it) })
  const targets = p.parts.filter(m => m.id !== n.id).flatMap(m =>
    Object.entries(ports[m.kind].input).map(([input, type]) => ({
      id: m.id, input, type, name: '#' + m.id + ' ' + label(m) + ' · ' + names[input],
    })))
  const choices = targets.filter(target => target.type === ports[n.kind].output[output])
  const link = () => {
    const target = choices.find(o => o.id + ':' + o.input === dest)
    if (!target) return
    const wire = { from: n.id, output, to: target.id, input: target.input }
    const problem = joinError(p, wire)
    setError(problem ? errors(t)[problem] : '')
    if (!problem) {
      edit({ wires: [...p.wires, wire] })
      setDest('')
    }
  }
  const byId = (id: number) => p.parts.find(m => m.id === id)!
  const monitor = n.kind === 'chart' && upstream(p, n, 'x')
  const series = monitor ? history.filter(s => s.event === 'read' && s.node === monitor.id).map(s => s.value) : []
  return <aside data-testid="lab-inspector" className="bgl-card bgl-inspector" tabIndex={-1} aria-label={t('Свойства узла', 'Түйін қасиеттері')}>
    <h3><small>{t('Свойства','Қасиеттер')}</small> #{n.id} · {labels(t)[n.kind]}</h3>
    {!advanced&&<p>{explain(t)[n.kind]}</p>}
    <div className="bgl-row">
      <button data-testid="lab-turn" onClick={rotate}>↻ {facing(p,n)*90}° · {t('Поворот','Бұру')}</button>
      <button data-testid="lab-duplicate" disabled={p.parts.length>=limits.parts} onClick={duplicate}>{t('Дубль','Көшірме')}</button>
    </div>
    {n.kind==='conveyor'&&<label className="bgl-check"><input type="checkbox" data-testid="lab-enabled" checked={n.enabled!==false}
      onChange={e=>update({enabled:e.target.checked})}/>{t('Лента включена','Таспа қосылған')}</label>}
    {n.kit && <div className="bgl-stack">
      <small>{n.kit.packageId} / {n.kit.componentId} · v{n.kit.version}</small>
      {missing && <>
        <p className="bgl-alert">{t('Пакет недоступен. Включи нужную версию или сохрани параметры как базовый блок.',
          'Пакет қолжетімсіз. Қажетті нұсқаны қос немесе параметрлерді негізгі блок ретінде сақта.')}</p>
        <button onClick={() => update({ kit: null })}>{t('Сделать базовым', 'Негізгі блок ету')}</button>
      </>}
    </div>}
    <label>{t('Подпись', 'Атауы')}
      <input maxLength={48} placeholder={label(n)} value={n.name} onChange={e => update({ name: e.target.value })}/>
    </label>
    {spec && (typeof spec.initial === 'boolean'
      ? <label className="bgl-check"><input type="checkbox" checked={!!n.value}
          onChange={e => update({ value: +e.target.checked })} />{settingNames(t)[spec.key]}</label>
      : <NumberBox label={settingNames(t)[spec.key]!} value={n.value} min={spec.min} max={spec.max} onChange={value => update({ value })} />)}
    {native&&<details className="bgl-footprint" open={advanced}>
      <summary>{t('Масштаб на сетке','Тордағы масштаб')} · {n.footprintPct??100}%</summary>
      <label title={t('Размер отображения без изменения физики и связей','Физика мен байланыстар өзгермейді')}>
        {t('Размер по X и Z','X және Z өлшемі')}
        <select data-testid="lab-scale" value={n.footprintPct??100}
          onChange={e=>update({footprintPct:+e.target.value})}>
          {Array.from({length:21},(_,i)=>100-i).map(v=><option key={v} value={v}>{v}%</option>)}
        </select>
      </label>
      <small>{t('Только вид. Физика и точки соединения не меняются.','Тек көрініс. Физика мен жалғау нүктелері өзгермейді.')}</small>
    </details>}
    {(n.kind === 'lamp' || n.kind === 'motor') && <output>
      U = {circuit(p, n).voltage} V · I = {quantity(circuit(p, n).current)} A
    </output>}
    {n.kind === 'chart' && (series.length ? <Plot title={t('Сигнал датчика', 'Датчик сигналы')} values={series} scale={n.value}/>
      : <small>{monitor ? t('Запусти линию для измерений.', 'Өлшеу үшін желіні іске қос.') : t('Нет сигнала', 'Сигнал жоқ')}</small>)}
    <div className="bgl-row" role="group" aria-label={t('Положение на схеме', 'Сызбадағы орын')}>
      {([
        [-1, 0, '←', t('Влево', 'Солға')], [0, -1, '↑', t('Вверх', 'Жоғары')],
        [0, 1, '↓', t('Вниз', 'Төмен')], [1, 0, '→', t('Вправо', 'Оңға')],
      ] as const).map(([dx, dy, symbol, title]) => {
        const col = n.col + dx, row = n.row + dy
        return <button key={symbol} aria-label={title} disabled={col < 0 || row < 0 || col >= limits.columns || row >= limits.rows}
          onClick={() => move(n.id,col,row)}>{symbol}</button>
      })}
    </div>
    <h4>{t('Соединения', 'Байланыстар')}</h4>
    {!!output && <>
      <label>{t('Откуда', 'Шығыс порты')}
        <select value={output} onChange={e => { setOutput(e.target.value); setDest(''); setError('') }}>
          {Object.keys(ports[n.kind].output).map(pin => <option key={pin} value={pin}>#{n.id} · {names[pin]}</option>)}
        </select>
      </label>
      <label>{t('Куда', 'Кіріс порты')}
        <select value={dest} onChange={e => { setDest(e.target.value); setError('') }}>
          <option value="">{choices.length ? t('Выбери вход', 'Кірісті таңда') : t('Нет подходящих входов', 'Сәйкес кіріс жоқ')}</option>
          {choices.map(c => <option key={c.id + c.input} value={c.id + ':' + c.input}>{c.name}</option>)}
        </select>
      </label>
      <button disabled={!dest} onClick={link}>{t('Соединить', 'Жалғау')}</button>
      {error && <p className="bgl-alert" role="alert">{error}</p>}
    </>}
    {p.wires.map((w, i) => (w.from === n.id || w.to === n.id) && <div className="bgl-link" key={i}>
      <small title={label(byId(w.from)) + ' → ' + label(byId(w.to))}>
        #{w.from} {names[w.output]} → #{w.to} {names[w.input]}
      </small>
      <button aria-label={t('Отсоединить', 'Ажырату') + ' #' + w.from + ' → #' + w.to + ' ' + names[w.input]}
        onClick={() => { edit({ wires: p.wires.filter(link => link !== w) }); setError('') }}>×</button>
    </div>)}
    <button className="bgl-delete" onClick={() => edit({
      parts: p.parts.filter(m => m.id !== n.id),
      wires: p.wires.filter(w => w.from !== n.id && w.to !== n.id),
    })}>{t('Удалить узел', 'Түйінді жою')}</button>
  </aside>
}
function DataEditor({ t, p, edit }: { t: Text; p: Project; edit: (patch: Partial<Project>) => void }) {
  const [buffer, setBuffer] = useState<string | null>(null)
  const current = buffer ?? p.data.join(', ')
  const values = current.trim() ? current.trim().split(/[,;\s]+/).map(Number) : []
  const valid = validData(values)
  return <div className="bgl-row bgl-source">
    <label>{t('Ширина предметов · 1–12 значений от 0 до 99', 'Зат ені · 0–99 аралығында 1–12 мән')}
      <input data-testid="lab-data" maxLength={80} value={current} aria-invalid={!valid}
        onChange={e => setBuffer(e.target.value)} />
    </label>
    <button disabled={!valid || buffer === null} onClick={() => { edit({ data: values }); setBuffer(null) }}>
      {t('Применить', 'Қолдану')}
    </button>
    <button onClick={() => {
      const data = Array.from({ length: 8 }, () => Math.floor(Math.random() * 11))
      edit({ data }); setBuffer(null)
    }}>{t('Новая выборка', 'Жаңа таңдама')}</button>
    {!valid && <small role="alert">{t('Нужны целые числа от 0 до 99.', '0-ден 99-ға дейінгі бүтін сандар қажет.')}</small>}
  </div>
}
function Intelligence({ t, p, edit, last, advanced }: {
  t: Text; p: Project; edit: (patch: Partial<Project>) => void; last: Step | undefined; advanced:boolean
}) {
  const program = p.program
  const patch = (fields: Partial<Program>) => edit({ program: { ...program, ...fields } })
  const updateRule = (i: number, fields: Partial<Rule>) =>
    patch({ rules: program.rules.map((it, j) => i === j ? { ...it, ...fields } : it) })
  const samples = p.samples
  const center = train(samples)
  const axis = Array.from({ length: 13 }, (_, i) => i)
  const sorted = [...p.data].sort((a, b) => a - b)
  const mean = p.data.reduce((a, n) => a + n, 0) / p.data.length
  const modifySample = (i: number, fields: Partial<(typeof samples)[number]>) =>
    edit({ samples: samples.map((s, j) => i === j ? { ...s, ...fields } : s), model: null })
  return <div className="bgl-stack">
    <section className="bgl-card bgl-stack">
      <h3>{t('Редактор программы', 'Бағдарлама редакторы')}</h3>
      {!advanced&&<p>{t('К каждому измерению применяются блоки сверху вниз. На шаге сравнения подсвечивается сработавший блок.',
        'Әр өлшемге блоктар жоғарыдан төмен қарай қолданылады. Салыстыру қадамында орындалған блок белгіленеді.')}</p>}
      <div className="bgl-row bgl-block">
        <strong>↻ {t('Повторить выборку', 'Таңдаманы қайталау')}</strong>
        <NumberBox label={t('Раз', 'Рет')} value={program.times} min={1} max={5} onChange={times => patch({ times })}/>
        <span>{t('Для каждого предмета: считать x', 'Әр зат үшін x мәнін оқы')}</span>
      </div>
      {program.rules.map((r, i) => <div key={i} className={'bgl-row bgl-block bgl-if' + (last?.rule === i ? ' is-current' : '')}>
        <strong>{i + 1}. {i === 0 ? t('Если', 'Егер') : ''}</strong>
        {i > 0 && <label>{t('Связка', 'Байланыс')}
          <select value={r.join} onChange={e => updateRule(i, { join: e.target.value as Rule['join'] })}>
            <option value="and">{t('И', 'ЖӘНЕ')}</option><option value="or">{t('ИЛИ', 'НЕМЕСЕ')}</option>
          </select>
        </label>}
        <label>{t('Признак', 'Белгі')}
          <select value={r.signal} onChange={e => updateRule(i, { signal: e.target.value as Rule['signal'] })}>
            <option value="x">x</option><option value="f">f(x)</option>
            <option value="ml">{t('Модель → A', 'Модель → A')}</option>
          </select>
        </label>
        {r.signal !== 'ml' && <>
          <label>{t('Знак', 'Таңба')}
            <select data-testid={'lab-op-' + i} value={r.op} onChange={e => updateRule(i, { op: e.target.value as Rule['op'] })}>
              {operations.map(op => <option key={op} value={op}>{symbols[op]}</option>)}
            </select>
          </label>
          <NumberBox label={t('Порог', 'Шек')} min={-120000} max={120000} value={r.threshold}
            onChange={threshold => updateRule(i, { threshold })}/>
        </>}
        <label className="bgl-check"><input type="checkbox" checked={r.flip} onChange={e => updateRule(i, { flip: e.target.checked })}/>
          {t('НЕ', 'ЕМЕС')}</label>
        {i > 0 && <button aria-label={t('Выше', 'Жоғары') + ' ' + (i + 1)} onClick={() => {
          const rules = [...program.rules]
          rules.splice(i, 1); rules.splice(i - 1, 0, r); patch({ rules })
        }}>↑</button>}
        {program.rules.length > 1 && <button aria-label={t('Убрать условие', 'Шартты жою') + ' ' + (i + 1)}
          onClick={() => patch({ rules: program.rules.filter((_, j) => i !== j) })}>×</button>}
      </div>)}
      <div className="bgl-row">
        <button disabled={program.rules.length >= limits.rules} onClick={() => patch({ rules: [...program.rules, newRule()] })}>
          + {t('Условие', 'Шарт')}
        </button>
        <label>{t('Тогда / иначе', 'Онда / әйтпесе')}
          <select value={program.reverse ? 'B' : 'A'} onChange={e => patch({ reverse: e.target.value === 'B' })}>
            <option value="A">A / B</option><option value="B">B / A</option>
          </select>
        </label>
      </div>
      {p.wires.some(w => w.input === 'test' || w.input === 'cycles') && <p className="bgl-alert">
        {t('У подключённых узлов внешнее условие или цикл имеет приоритет перед программой.',
          'Жалғанған түйіндерде сыртқы шарт немесе цикл бағдарламадан басым.')}
      </p>}
      {!p.parts.some(n => n.kind === 'sorter') && <p className="bgl-alert">
        {t('Сейчас на схеме нет сортировщика. Добавь его в Engineering или открой новую линию.',
          'Сызбада сұрыптағыш жоқ. Оны Engineering бөлімінде қос немесе жаңа желі аш.')}
      </p>}
    </section>
    <section className="bgl-card bgl-stack">
      <h3>{t('Функция и данные', 'Функция және деректер')}</h3>
      <p>{t('Как рассчитать площадь квадратной заготовки по её ширине? Проверь на графике и выбери f(x) в условии.',
        'Шаршы бөлшектің ауданын ені арқылы қалай есептеуге болады? Графиктен тексеріп, шарттан f(x) таңда.')}</p>
      <div className="bgl-row">
        <label>{t('Функция', 'Функция')}
          <select value={program.square ? 'square' : 'linear'} onChange={e => patch({ square: e.target.value === 'square' })}>
            <option value="linear">f(x) = ax + b</option><option value="square">f(x) = ax² + b</option>
          </select>
        </label>
        <NumberBox label="a" min={-10} max={10} value={program.a} onChange={a => patch({ a })}/>
        <NumberBox label="b" min={-50} max={50} value={program.b} onChange={b => patch({ b })}/>
      </div>
      <div className="bgl-charts">
        <Plot title={'f(x) = ' + program.a + (program.square ? 'x²' : 'x') + (program.b >= 0 ? ' + ' : ' − ') + Math.abs(program.b)}
          values={axis.map(x => fx(program, x))} axis={axis}/>
        <Plot title={t('Ширина по номеру предмета', 'Зат нөмірі бойынша ен')} values={p.data}/>
      </div>
      <output>{t('Среднее', 'Орташа')} {quantity(mean)} · min {sorted[0]} · max {sorted[sorted.length-1]}</output>
      <div className="bgl-table"><table>
        <thead><tr><th>x</th>{p.data.map((x, i) => <th key={i}>{x}</th>)}</tr></thead>
        <tbody><tr><th>f(x)</th>{p.data.map((x, i) => <td key={i}>{fx(program, x)}</td>)}</tr></tbody>
      </table></div>
    </section>
    <section className="bgl-card bgl-stack">
      <h3>{t('Классификация по ближайшему центру', 'Ең жақын орталық бойынша жіктеу')}</h3>
      <p>{t('Это синтетические примеры. Измени их метки, обучи модель и сравни прогноз с ручным правилом. При равенстве расстояний выбирается A.',
        'Бұл жасанды мысалдар. Белгілерін өзгертіп, модельді үйрет те, болжамды өз шартыңмен салыстыр. Қашықтық тең болса, A таңдалады.')}</p>
      <div className="bgl-samples">
        {samples.map((s, i) => <div key={i} className="bgl-row">
          <NumberBox label={'x' + (i+1)} value={s.x} min={0} max={99} onChange={x => modifySample(i, { x })}/>
          <button aria-label={t('Сменить класс', 'Санатты ауыстыру') + ' ' + (i+1)} aria-pressed={s.a}
            onClick={() => modifySample(i, { a: !s.a })}>{s.a ? 'A' : 'B'}</button>
        </div>)}
      </div>
      <div className="bgl-row">
        <button data-testid="lab-train" disabled={!center} onClick={() => edit({ model: center })}>
          {t('Обучить', 'Үйрету')}
        </button>
        <button disabled={!p.model} onClick={() => patch({ rules: [{ ...newRule(), signal: 'ml' }], reverse: false })}>
          {t('Заменить условия моделью', 'Шарттарды модельмен алмастыру')}
        </button>
      </div>
      {!center && <small>{t('Нужны два класса с разными средними.', 'Орташа мәндері әртүрлі екі санат керек.')}</small>}
      {p.model && <output data-testid="lab-prediction">
        Ā = {quantity(p.model.a)} · B̄ = {quantity(p.model.b)}<br/>
        {p.data.map(x => x + ' → ' + (predict(p.model!, x) ? 'A' : 'B')).join(' · ')}
      </output>}
    </section>
  </div>
}

type DockPage='console'|'diagnostics'|'library'|'timeline'|'projects'
type ContextPoint={id:number;x:number;y:number}
type MenuItem={label:string; action?:(()=>void)|undefined; shortcut?:string}
function SceneContext({point,items,close,label}:{
  point:ContextPoint; items:MenuItem[]; close:()=>void; label:string
}){
  const menu=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    const el=menu.current!
    const last=document.activeElement
    const rect=el.getBoundingClientRect()
    el.style.left=Math.max(4,Math.min(point.x,window.innerWidth-rect.width-5))+'px'
    el.style.top=Math.max(4,Math.min(point.y,window.innerHeight-rect.height-5))+'px'
    el.querySelector<HTMLButtonElement>('button:enabled')?.focus({preventScroll:true})
    const outside=(event:Event)=>{if(event.target instanceof Node&&!el.contains(event.target))close()}
    window.addEventListener('pointerdown',outside,true)
    window.addEventListener('resize',close)
    return ()=>{
      window.removeEventListener('pointerdown',outside,true)
      window.removeEventListener('resize',close)
      if(last instanceof HTMLElement && last.isConnected && el.contains(document.activeElement))last.focus({preventScroll:true})
    }
  },[point])
  return <div className="bgl-context" role="menu" aria-label={label} ref={menu}
    onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))close()}}
    onKeyDown={e=>{
      const all=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled'))
      const i=all.indexOf(document.activeElement as HTMLButtonElement)
      if(e.key==='Escape'){close()}
      else if(e.key==='ArrowDown')all[(i+1)%all.length]?.focus()
      else if(e.key==='ArrowUp')all[(i+all.length-1)%all.length]?.focus()
      else if(e.key==='Home')all[0]?.focus()
      else if(e.key==='End')all[all.length-1]?.focus()
      else return
      e.preventDefault();e.stopPropagation()
    }}>
    {items.map(({label,action,shortcut})=><button type="button" role="menuitem" tabIndex={-1} key={label}
      disabled={!action} onClick={()=>{close();action?.()}}>{label}{shortcut&&<kbd>{shortcut}</kbd>}</button>)}
  </div>
}

function SaveAsDialog({t,initial,onApply,close}:{
  t:Text; initial:string; onApply:(name:string)=>void; close:()=>void
}){
  const dialog=useRef<HTMLDialogElement>(null)
  const name=useRef<HTMLInputElement>(null)
  const [draft,setDraft]=useState(initial)
  const title=useId()
  useLayoutEffect(()=>{
    const el=dialog.current!
    el.showModal();name.current?.select()
    return ()=>el.close()
  },[])
  return <dialog ref={dialog} className="modal bgl-save-as" aria-labelledby={title}
    onCancel={e=>{e.preventDefault();close()}}>
    <form onSubmit={e=>{e.preventDefault();if(draft.trim()){onApply(draft.trim());close()}}}>
      <h2 id={title}>{t('Сохранить проект как…','Жобаны басқаша сақтау…')}</h2>
      <label>{t('Название новой копии','Жаңа көшірменің атауы')}
        <input ref={name} maxLength={80} value={draft} data-testid="lab-save-as-name" onChange={e=>setDraft(e.target.value)}/>
      </label>
      <div><button type="button" onClick={close}>{t('Отмена','Бас тарту')}</button>
      <button className="bgl-primary" type="submit" disabled={!draft.trim()}>{t('Сохранить копию','Көшірмені сақтау')}</button></div>
    </form>
  </dialog>
}

const recentKey='bagyt.studio.recent-lab-ids.v1'
function loadRecent():number[]{
  try{
    const value:unknown=JSON.parse(localStorage.getItem(recentKey)??'[]')
    return Array.isArray(value)?value.filter(id=>Number.isSafeInteger(id)&&id>0).slice(0,8):[]
  }catch{return []}
}

type Saved = Library
// A tab change remounts the route. Reconnect history once, only if the
// committed bytes and storage instance are identical; never persist clipboard.
const handoff=new WeakMap<Storage,{raw:string;past:Project[];future:Project[];selectedId:number;copy?:Part}>()
function Workbench({ locale, studioChrome, storage = local, onNavigate, onGuideContext, initial, complexity='advanced' }: Props & { initial: Lab }) {
  const t: Text = (ru, kk) => locale === 'ru' ? ru : kk
  const names = labels(t), messages = errors(t)
  const registry=useCommunityRegistry(storage),{installed}=registry
  const [repairNotice,setRepairNotice]=useState('')
  const repairBusy=useRef(false)
  const catalog = useMemo(()=>activeComponents(installed),[installed])
  const assemblies=installed.filter(item=>item.enabled&&item.manifest.layout)
  const advanced=complexity==='advanced'
  const [lab, setLab] = useState(initial)
  const [library, setLibrary] = useState<Saved | null>(null)
  const [status, setStatus] = useState<'load' | 'corrupt' | 'failed' | 'ready' | 'writing' | 'saved' | 'error' | 'conflict'>('load')
  const [retry, setRetry] = useState(0)
  const baseline = useRef<string | null>(null)
  const ticket = useRef(0)
  const workspace = useRef<HTMLElement>(null)
  const reveal = (selector:string) => {
    requestAnimationFrame(() => {
      const panel = workspace.current?.querySelector<HTMLElement>(selector)
      if (!panel) return
      panel.focus({preventScroll:true})
      panel.scrollIntoView({block:'start',inline:'nearest'})
    })
  }
  const [selectedId, setSelected] = useState(1)
  const past = useRef<Project[]>([]), future = useRef<Project[]>([])
  const [cursor, setCursor] = useState(0)
  const [transportPhase,setTransportPhase]=useState<'edit'|'running'|'paused'>('edit')
  const playing=transportPhase==='running'
  const timer=useRef<number|null>(null)
  function cancelTimer(){
    if(timer.current!==null)window.clearTimeout(timer.current)
    timer.current=null
  }
  function pauseTrace(){cancelTimer();setTransportPhase(mode=>mode==='running'?'paused':mode)}
  function stopTrace(){cancelTimer();setTransportPhase('edit');setCursor(0)}
  const [speed, setSpeed] = useState(300)
  const [showTools, setShowTools] = useState(false)
  const [side,setSide] = useState(true)
  const [diagram,setDiagram] = useState(false)
  const [notice,setNotice] = useState('')
  const [compareRun,setCompareRun] = useState<{id:number;a:number;b:number;count:number}|null>(null)
  const p = library?.projects.find(item => item.id === library.active)
  const native=!!studioChrome
  const view=useLabView()
  const dock=useStudioDock<DockPage>(native&&!!p,lab)
  const [context,setContext]=useState<ContextPoint|null>(null)
  const [copy,setCopy]=useState<Part>()
  const [dialog,setDialog]=useState<'import'|'export'|'copy'|null>(null)
  const [recent,setRecent]=useState<number[]>(()=>native?loadRecent():[])
  const [program,setProgram]=useState(initial==='intelligence')
  const [projectPanel,setProjectPanel]=useState<'all'|'recent'|'info'>('all')
  const panelId=useId()
  const objectTree=useRef<HTMLDivElement>(null)
  const label = (n: Part) => n.name || findKit(n, catalog)?.title[locale] || (n.kit ? n.kit.componentId : names[n.kind])
  const blocked = useMemo(() => p?.parts.filter(n => n.kit && !findKit(n, catalog)).map(n => n.id) ?? [], [p, catalog])
  const dependencies=useMemo(()=>p?communityDependencies(p.parts,installed).filter(row=>row.mode!=='available'):[],[p,installed])
  useLayoutEffect(()=>{
    if(!repairNotice||document.activeElement!==document.body)return
    workspace.current?.querySelector<HTMLButtonElement>(dependencies.length?
      'button[data-lab-recover-dependency]:enabled,button[data-lab-import-dependency]':'[data-testid=lab-run]:enabled')?.focus({preventScroll:true})
  },[repairNotice,dependencies])
  async function recoverDependency(dependency:CommunityDependency){
    if(!dependency.manifest||registry.phase!=='ready'||repairBusy.current)return
    repairBusy.current=true;setRepairNotice('')
    try{
      // Explicitly enable exactly these validated bytes, never toggle a
      // possibly stale row and never save/replace the working project.
      await registry.commit({type:'install',manifest:dependency.manifest})
      setRepairNotice(t('Точная версия подключена. Проект не изменён.','Дәл нұсқа қосылды. Жоба өзгерген жоқ.'))
    }catch{
      setRepairNotice(t('Версия не подключена. Обнови каталог и повтори. Сохранённые работы не изменены.',
        'Нұсқа қосылмады. Каталогты жаңартып, қайталап көр. Сақталған жұмыстар өзгерген жоқ.'))
    }finally{repairBusy.current=false}
  }
  const result = useMemo(() => p && !blocked.length ? trace(p) : null, [p, blocked])
  const total = result?.steps.length ?? 0
  const progress = clamp(cursor, 0, total)
  const history = result?.steps.slice(0, progress) ?? []
  const last = history[history.length - 1]
  const selected = p?.parts.find(n => n.id === selectedId) ?? p?.parts[0]
  useLayoutEffect(() => {
    // Only scroll this dock: selection may come from the scene or a keyboard command.
    const tree=objectTree.current
    if(!tree||!dock.tree||!dock.right||dock.maximized)return
    const row=tree.querySelector<HTMLElement>('button[aria-pressed="true"]')
    if(!row)return
    const bounds=tree.getBoundingClientRect(), item=row.getBoundingClientRect()
    if(item.top<bounds.top)tree.scrollTop+=Math.floor(item.top-bounds.top)
    else if(item.bottom>bounds.bottom)tree.scrollTop+=Math.ceil(item.bottom-bounds.bottom)
  },[p?.id,selected?.id,dock.right,dock.tree,dock.inspector,dock.maximized,dock.top.value])
  const issue = blocked.length ? t('Нужна установленная версия пакета.', 'Пакеттің орнатылған нұсқасы қажет.')
    : result?.error ? messages[result.error]+(result.pin?' · #'+result.fault+' / '+pinNames(t)[result.pin]:'')
      +(result.obstruction?' · #'+result.obstruction:'') : ''
  const choice = selected ? '#'+selected.id+' · '+names[selected.kind] : ''
  const target = lab === 'engineering' ? t('Собрать и проверить схему', 'Сызбаны құрастыру және тексеру')
    : t('Управлять сортировкой по данным', 'Деректер бойынша сұрыптауды басқару')
  const firstTitle = t('Сортировочная линия', 'Сұрыптау желісі')
  useEffect(() => {
    let current = true
    setStatus('load')
    setLibrary(null)
    stopTrace()
    past.current = []; future.current = []
    const load = async () => {
      await waitForLab()
      const raw = await storage.get(key)
      if (!current) return
      baseline.current = raw
      const data: Saved | null = raw === null
        ? { version: 1, active: 1, projects: [template('line', 1, firstTitle)] }
        : decodeLibrary(raw)
      if (!data) { setStatus('corrupt'); return }
      const resume=handoff.get(storage)
      handoff.delete(storage)
      if(native&&resume&&resume.raw===raw){
        past.current=resume.past;future.current=resume.future
        setSelected(resume.selectedId);setCopy(resume.copy)
      }
      setLibrary(data)
      const saved = data.positions?.[data.active]
      const position=typeof saved==='number'&&Number.isInteger(saved)?saved:0
      setCursor(position)
      setTransportPhase(position>0?'paused':'edit')
      setStatus('ready')
    }
    void load().catch(() => { if (current) setStatus('failed') })
    return () => { current = false }
    // A language switch must not replace the actively edited document.
  }, [storage, retry])
  useEffect(() => {
    if (p) onGuideContext?.({
      project:p.title, projectId:String(p.id), selectionKind:selected?.kind??'',
      selected: choice, goal: target, issue, taskId: lab + '.sort',
      tools: lab === 'engineering' ? [t('Соединить', 'Жалғау'), names.sensor, t('Цепь', 'Тізбек'), t('Шаг', 'Қадам')] : [names.loop, t('Условие', 'Шарт'), names.chart, names.classifier],
    })
  }, [onGuideContext, p?.title, p?.id, selected?.kind, choice, target, issue, lab, locale])
  useEffect(()=>{
    if(!native||!p)return
    const next=[p.id,...recent.filter(id=>id!==p.id)].slice(0,8)
    setRecent(next)
    try{localStorage.setItem(recentKey,JSON.stringify(next))}catch{/* Optional list; project writes use guarded storage. */}
  },[native,p?.id])
  useEffect(() => {
    if(!playing)return
    if(progress>=total){pauseTrace();return}
    timer.current=window.setTimeout(()=>{timer.current=null;setCursor(progress+1)},speed)
    return cancelTimer
  },[playing,progress,total,speed])
  useEffect(()=>{
    const hide=()=>{if(document.visibilityState==='hidden')pauseTrace()}
    document.addEventListener('visibilitychange',hide)
    return ()=>document.removeEventListener('visibilitychange',hide)
  },[])
  if (!p || !library || status === 'load') {
    return <>{studioChrome&&<StudioChrome {...studioChrome}/>}<section className="bgl" lang={locale} aria-live="polite">
      <p>{status === 'load' ? t('Открываем проект…', 'Жоба ашылуда…') : status === 'corrupt'
        ? t('Формат сохранения не поддерживается. Исходные данные не изменены.', 'Сақталған пішімге қолдау жоқ. Бастапқы деректер өзгертілмеді.')
        : t('Не удалось прочитать проекты. Мы не стали их перезаписывать.', 'Жобалар оқылмады. Деректер қайта жазылған жоқ.')}</p>
      {status !== 'load' && <button onClick={() => setRetry(n => n+1)}>{t('Повторить', 'Қайталау')}</button>}
    </section></>
  }
  const commit = (next: Saved) => {
    const raw = JSON.stringify(next)
    setLibrary(next)
    setStatus('writing')
    const stamp = ++ticket.current
    return queueLab(async () => {
      if (stamp !== ticket.current) return
      const outcome = await saveLab(storage,baseline.current,raw)
      if (outcome === 'saved') baseline.current = raw
      if (stamp === ticket.current) setStatus(outcome)
    }).catch(() => { if (stamp === ticket.current) setStatus('error') })
  }
  const save = () => commit({ ...library, positions: { ...library.positions, [p.id]: progress } })
  const change = (next: Project) => {
    stopTrace()
    setNotice(transportPhase!=='edit'?t('Опыт остановлен перед изменением схемы.','Сызбаны өзгертпес бұрын тәжірибе тоқтатылды.'):'')
    void commit({ ...library, positions: { ...library.positions, [p.id]: 0 },
      projects: library.projects.map(pr => pr.id === next.id ? next : pr) })
  }
  const edit = (patch: Partial<Project>) => {
    const next = { ...p, ...patch }
    if (JSON.stringify(p) === JSON.stringify(next)) return
    past.current = [...past.current.slice(-39), p]; future.current = []
    change(next)
  }
  const undo = (back: boolean) => {
    const from = back ? past : future, to = back ? future : past
    const prev = from.current.pop()
    if (prev) { to.current.push(p); change(prev) }
  }
  const open = (id: number, projects = library.projects, position=library.positions?.[id]??0) => {
    if(id===p.id)return
    setRepairNotice('')
    view.reset()
    setContext(null)
    past.current = []; future.current = []
    pauseTrace(); setSelected(1); setCompareRun(null); setNotice('');setDiagram(false)
    setCursor(position);setTransportPhase(position>0?'paused':'edit')
    void commit({ ...library, positions: { ...library.positions, [p.id]: progress, [id]:position }, active: id, projects })
  }
  const create = (type: 'line' | 'circuit' | 'empty' | 'copy',name?:string) => {
    if (library.projects.length >= limits.projects) return
    let id = 1
    while(library.projects.some(item=>item.id===id))id++
    const title = (type === 'line' ? firstTitle : type === 'circuit' ? t('Электрическая цепь', 'Электр тізбегі')
      : type === 'empty' ? t('Мой проект', 'Менің жобам') : t('Копия', 'Көшірме')) + ' ' + id
    const next = type === 'copy' ? { ...p, id, title:name||title } : template(type, id, title)
    setShowTools(type === 'empty'); setSide(true)
    open(id, [...library.projects, next],type==='copy'&&native?progress:0)
    if(native){dock.open(type==='empty'?'library':null);dock.showInspector();setProgram(type!=='empty'&&lab==='intelligence')}
  }
  const add = (kind: Kind, kit?: Kit, placement?:{col:number;row:number}) => {
    if (p.parts.length >= limits.parts) return
    let id = 1
    while(p.parts.some(item=>item.id===id))id++
    const cell = placement??freeSlot(p,kind)
    if(cell.col<0||cell.row<0||cell.col>=limits.columns||cell.row>=limits.rows){
      setNotice(t('Помести узел в границах сетки.','Түйінді тор шегіне орналастыр.'));return
    }
    if(p.parts.some(n=>n.col===cell.col&&n.row===cell.row)){
      setNotice(t('Клетка занята. Выбери свободное место.','Тор бос емес. Бос орынды таңда.'));return
    }
    edit({ parts: [...p.parts, part(kind, id, cell.col, cell.row, kit)] })
    setSelected(id)
    if(native){setNotice('');setProgram(false);dock.showInspector()}
    setSide(true)
  }
  const insert = (kit:CommunityPackage) => {
    try {
      const next=placeCommunityExample(p,buildCommunityExample(kit,p.id,locale))
      if(!next){
        setNotice(t('Для сборки не хватает свободного места или допустимых связей.','Құрастырма үшін бос орын немесе рұқсат етілген байланыс жеткіліксіз.'))
        return
      }
      edit(next);setSelected(next.parts[p.parts.length]!.id);setSide(true)
      if(native){setProgram(false);dock.showInspector()}
      setNotice(t('Добавлена копия сборки. Данные и программа проекта сохранены.','Құрастырма көшірмесі қосылды. Жоба деректері мен бағдарламасы сақталды.'))
    } catch {setNotice(t('Сборка несовместима с этой версией.','Құрастырма бұл нұсқамен үйлеспейді.'))}
  }
  const choose=(id:number)=>{setSelected(id);setNotice('');setSide(true)}
  const move=(id:number,col:number,row:number)=>{
    const moved=moveTo(p,id,col,row)
    if(typeof moved==='string'){
      setNotice(moved==='occupied'? t('Клетка занята. Выбери свободное место.','Тор бос емес. Бос орынды таңда.')
        : t('Узел должен оставаться на рабочем поле.','Түйін жұмыс өрісінде қалуы керек.'))
      return
    }
    edit(moved);choose(id)
  }
  const rotate=()=>{
    if(!selected)return
    edit({spatial:true,parts:p.parts.map(n=>n===selected?{...n,turn:(facing(p,n)+1)%4}:n)})
  }
  const clone=(source?:Part)=>{
    if(!source||p.parts.length>=limits.parts)return
    let id=1
    while(p.parts.some(n=>n.id===id))id++
    const cell=freeSlot(p,source.kind,source)
    edit({parts:[...p.parts,{...source,id,...cell}]})
    choose(id)
  }
  const duplicate=()=>clone(selected)
  const remove=()=>{if(selected)edit({parts:p.parts.filter(n=>n!==selected),
    wires:p.wires.filter(w=>w.from!==selected.id&&w.to!==selected.id)})}
  const linkNodes=(id:number,to:number)=>{
    const a=p.parts.find(n=>n.id===id),b=p.parts.find(n=>n.id===to)
    if(!a||!b)return
    let issue:'ports'|'taken'|'cycle'='ports'
    for(const output of Object.keys(ports[a.kind].output)){
      for(const input of Object.keys(ports[b.kind].input)){
        const connection={from:id,output,to,input}
        const error=joinError(p,connection)
        if(!error){
          if(p.wires.length>=128){setNotice(t('Достигнут предел связей.','Байланыс шегіне жеттің.'));return}
          edit({wires:[...p.wires,connection]})
          choose(id)
          setNotice('#'+id+' '+pinNames(t)[output]+' → #'+to+' '+pinNames(t)[input])
          return
        }
        if(error!=='ports')issue=error
      }
    }
    setNotice(messages[issue])
  }
  const keyAction=(e:KeyboardEvent<HTMLCanvasElement>)=>{
    if((lab!=='engineering'&&!native)||!selected)return
    const direction=({ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]} as const)[e.key as 'ArrowLeft'|'ArrowRight'|'ArrowUp'|'ArrowDown']
    if(direction){move(selected.id,selected.col+direction[0],selected.row+direction[1])}
    else if(e.code==='KeyR'&&!e.ctrlKey&&!e.metaKey)rotate()
    else if(e.code==='KeyD'&&(e.ctrlKey||e.metaKey))duplicate()
    else if(e.code==='KeyZ'&&(e.ctrlKey||e.metaKey))undo(!e.shiftKey)
    else if(e.key==='Delete')remove()
    else return
    e.preventDefault()
  }
  const navigate = async (next: Lab) => {
    if (next === lab) return
    pauseTrace()
    if (onNavigate) {
      await save()
      if (await storage.get(key).catch(() => null) !== JSON.stringify({ ...library,
        positions: { ...library.positions, [p.id]: progress } })) return
      onNavigate(next)
    } else setLab(next)
  }
  const canCreate = library.projects.length < limits.projects && (!native || (status!=='error'&&status!=='conflict'))
  const full = p.parts.length >= limits.parts
  const bins = history.filter(step => step.event === 'bin')
  const counts = (branch: 'A' | 'B') => bins.filter(step => step.branch === branch).length
  const hasSorter=p.parts.some(n=>n.kind==='sorter')
  const loads=p.parts.filter(n=>n.kind==='lamp'||n.kind==='motor')
  const reading=hasSorter?'A: '+counts('A')+' · B: '+counts('B')
    : loads.length ? loads.map(n=>'#'+n.id+' '+names[n.kind]+': '+quantity(circuit(p,n).current)+' A').join(' · ')
    : p.parts.some(n=>n.kind==='source')?t('Доставлено: ','Жеткізілді: ')+bins.length:''
  const traceText = (s: Step) => {
    const item = p.parts.find(n => n.id === s.node)!
    const suffix = s.event === 'rule' ? t('условие', 'шарт') + ' ' + ((s.rule ?? 0) + 1) + ': ' + (s.decision ? t('да', 'иә') : t('нет', 'жоқ'))
      : s.event === 'circuit' ? quantity(s.value) + ' A'
      : s.event === 'route' ? '→ ' + s.branch : 'x = ' + quantity(s.value)
    return (s.event === 'circuit' ? '' : s.pass + '.' + (s.index+1) + ' · ') + label(item) + ' · ' + suffix
  }
  const saveText = {
    ready: t('Автосохранение включено', 'Автосақтау қосылған'),
    writing: t('Сохраняем…', 'Сақталуда…'), saved: t('Сохранено', 'Сақталды'),
    error: t('Не сохранено. Проверь доступное место и повтори.', 'Сақталмады. Бос орынды тексеріп, қайтала.'),
    conflict: t('Хранилище изменилось в другом окне. Данные не перезаписаны.', 'Басқа терезеде өзгеріс бар. Деректер қайта жазылмады.'),
    failed: '', corrupt: '',
  }[status]
  const canRun = total > 0 && !blocked.length
  function showTraceFrame(frame:number){
    if(!canRun)return
    cancelTimer();setTransportPhase('paused');setCursor(frame)
  }
  function playTrace(){
    if(!canRun)return
    if(playing){pauseTrace();return}
    if(progress>=total)setCursor(0)
    setNotice('');setTransportPhase('running')
  }
  const shownPhase=!canRun||transportPhase==='edit'?'edit':progress>=total?'complete':transportPhase
  const flagged=result?.fault?[result.fault,...(result.obstruction?[result.obstruction]:[])]:blocked
  const showMenu=(id:number,x:number,y:number)=>{
    if(id)choose(id)
    setContext({id,x,y})
  }
  const picker=(
      <label className="bgl-picker"><span>{t('Мои проекты','Жобаларым')}</span>
        <select data-testid="lab-project" value={p.id} disabled={native&&(status==='error'||status==='conflict')} onChange={e => open(+e.target.value)}>
          {library.projects.map(item => <option key={item.id} value={item.id}>{item.title || '#' + item.id}</option>)}
        </select>
      </label>
  )
  const transport=<div className="bgl-transport" role="group" aria-label={t('Управление опытом','Тәжірибені басқару')}
       data-lab-transport={shownPhase} data-lab-trace-step={progress}>
        <button className="bgl-primary" title={playing?t("Приостановить","Кідірту"):t("Запустить опыт","Тәжірибені іске қосу")}
          aria-pressed={playing} data-testid="lab-run" disabled={!canRun} onClick={playTrace}>
          {native&&<i className={'bgl-glyph '+(playing?'pause':'play')} aria-hidden="true"/>}
          {playing?t('Пауза','Кідіріс'):shownPhase==='paused'?t('Продолжить','Жалғастыру'):t('Пуск','Іске қосу')}</button>
        <button disabled={!canRun||playing||progress>=total} data-testid="lab-step" onClick={()=>showTraceFrame(progress+1)}>{t('Шаг','Қадам')}</button>
        <button disabled={!canRun} data-testid="lab-finish" onClick={()=>showTraceFrame(total)}>{t('До конца','Соңына дейін')}</button>
        <button type="button" data-testid="lab-stop" disabled={shownPhase==='edit'}
          title={t('Остановить опыт','Тәжірибені тоқтату')} aria-label={t('Стоп','Тоқтату')} onClick={stopTrace}>
          {native?<i className="bgl-glyph stop" aria-hidden="true"/>:t('Стоп','Тоқтату')}</button>
        <button type="button" data-testid="lab-reset" disabled={!canRun||shownPhase==='edit'} onClick={()=>showTraceFrame(0)}>
         {t('Сбросить','Бастапқы күйге қайтару')}</button>
        {reading&&<output className="bgl-count" data-testid="lab-output">{reading}</output>}
        <p className="bgl-transport-policy">{t('Сброс оставляет схему на паузе в начале. Стоп возвращает к редактированию. Правка останавливает опыт.',
            'Қалпына келтіру сызбаны басында кідіртіп қалдырады. Тоқтату өңдеуге қайтарады. Түзету тәжірибені тоқтатады.')}</p>
      </div>
  const diagnostic=(issue||repairNotice)&&(
      <div className={issue?"bgl-row bgl-alert":"bgl-row bgl-note"} role="status" data-testid="lab-diagnostic">
        {issue&&<span>{issue}</span>}
        {repairNotice&&<span data-lab-repair-notice>{repairNotice}</span>}
        {dependencies.length>0&&<CommunityDependencyList rows={dependencies} locale={locale} ready={registry.phase==='ready'}
         recover={item=>void recoverDependency(item)} openImport={onNavigate?()=>onNavigate('community'):undefined}/>}
        {(native||lab === 'engineering') && (result?.fault || blocked[0]) && <button onClick={() => {setSide(true);setSelected((result?.fault ?? blocked[0])!);if(native){dock.showInspector();setProgram(false)}}}>
          {t('Выбрать узел', 'Түйінді таңдау')} #{result?.fault ?? blocked[0]}
        </button>}
      </div>
  )
  const palette=(
    <section className="bgl-shelf" aria-label={t('Компоненты','Компоненттер')}>
      <div className="bgl-row bgl-palette">
        {kinds.map(kind=><button disabled={full} data-testid={'lab-add-'+kind} key={kind} title={explain(t)[kind]}
          draggable={native&&!full} onDragStart={event=>{
            event.dataTransfer.effectAllowed='copy';event.dataTransfer.setData(LAB_PART_TYPE,kind)
          }} onClick={()=>add(kind)}><i>{glyphs[kind]}</i> {names[kind]}</button>)}
      </div>
      {!advanced&&<p>{t('Добавь подачу, ленту, датчик, сортировщик и два контейнера. В инструменте «Связь» выбирай источник и приёмник. Сначала подключается свободный выход A, затем B.',
        'Бергіш, таспа, датчик, сұрыптағыш және екі жәшік қос. «Байланыс» құралында көз бен қабылдағышты таңда. Алдымен бос A, одан кейін B шығысы жалғанады.')}</p>}
    </section>
  )
  const kits=catalog.length>0&&(
    <div className="bgl-row bgl-palette bgl-kits" data-testid="lab-kits">
      <strong>Community</strong>
      {assemblies.map(({manifest})=><button key={manifest.id+'@'+manifest.version} data-testid={'lab-assembly-'+manifest.id} data-version={manifest.version} disabled={full} onClick={()=>insert(manifest)}>
        + {t('Сборка','Құрастырма')}: {manifest.title[locale]} · v{manifest.version}
      </button>)}
      {catalog.map(kit=><button disabled={full} key={[kit.packageId,kit.version,kit.componentId].join(':')}
        title={kit.packageId+' · '+kit.version} onClick={()=>add(kit.primitive,kit)}>
        {kit.title[locale]} <small>v{kit.version}</small>
      </button>)}
    </div>
  )
  const objects=(
        <div role="group" data-testid="lab-board" aria-label={t('Объекты сцены','Көрініс нысандары')}>
          {p.parts.map(n=><button key={n.id} data-testid={'lab-node-'+n.id} aria-pressed={selected?.id===n.id}
            onDoubleClick={!native||diagram?undefined:()=>view.focus(n)}
            onContextMenu={!native?undefined:e=>{
              e.preventDefault()
              const box=e.currentTarget.getBoundingClientRect()
              showMenu(n.id,e.clientX||box.left+12,e.clientY||box.bottom)
            }}
            className={flagged.includes(n.id)?'fault':last?.node===n.id?'running':''} onClick={()=>choose(n.id)}>
            <span>#{n.id}</span>{native&&<i aria-hidden="true">{glyphs[n.kind]}</i>} {label(n)}{n.kind==='bin'?' · '+history.filter(s=>s.bin===n.id).length:''}
          </button>)}
          {!p.parts.length&&<p>{t('Пока нет компонентов.','Компоненттер әлі жоқ.')}</p>}
        </div>
  )
  const scene=(
      <div className="bgl-center">
        <div hidden={diagram}>
          <LabStage key={p.id} project={p} view={view} native={native}
            context={native?showMenu:undefined} place={native?(kind,col,row)=>add(kind,undefined,{col,row}):undefined}
            steps={result?.steps??[]} step={progress} playing={playing} speed={speed}
            locale={locale} invalid={flagged} selected={selected?.id} select={choose} move={(native||lab==='engineering')?move:undefined}
            connect={(native||lab==='engineering')?linkNodes:undefined} keys={keyAction} resetNotice={()=>setNotice('')}/>
        </div>
        {diagram&&<Board p={p} t={t} selected={selected} choose={n=>choose(n.id)} label={label} history={history} flagged={flagged}/>}
      </div>
  )
  const inspector=selected?<Inspector key={p.id+':'+selected.id} t={t} p={p} n={selected} native={native}
        label={label} edit={edit} history={history} missing={blocked.includes(selected.id)} move={move}
        rotate={rotate} duplicate={duplicate} advanced={advanced}/>:<aside className="bgl-empty" tabIndex={-1}>{t('Выбери компонент, чтобы настроить свойства и связи.','Қасиеттері мен байланыстарын баптау үшін компонент таңда.')}</aside>
  const editor=(
        <section className="bgl-program" tabIndex={-1} aria-label={t('Редактор программы','Бағдарлама редакторы')}>
          <Intelligence key={p.id} t={t} p={p} edit={edit} last={last} advanced={advanced}/>
        </section>
  )
  const timeline=(
    <div className="bgl-timeline">
        <label>{t('Темп', 'Қарқын')}
          <select value={speed} onChange={e => setSpeed(+e.target.value)}>
            <option value="600">0.5×</option><option value="300">1×</option><option value="100">3×</option>
          </select>
        </label>
      <div className="bgl-meter">
        <label>{t('Шаг', 'Қадам')} {progress} / {total}
          <input type="range" data-testid="lab-timeline" min={0} max={total} value={progress} disabled={!canRun}
            onChange={e=>showTraceFrame(+e.target.value)}/>
        </label>
        <span>{last ? traceText(last) : t('Запусти эксперимент или пройди по шагам.', 'Тәжірибені іске қос немесе қадаммен орында.')}</span>
      </div>
      {advanced&&last&&<output className="bgl-vars" data-testid="lab-variables">
        {last.event==='circuit'?'I='+quantity(last.value)+' A':'i='+(last.index+1)+' · '+t('проход','өту')+'='+last.pass+' · x='+last.value}
        {last.decision!==undefined?' · '+t('условие','шарт')+'='+String(last.decision):''}
        {last.branch?' → '+last.branch:''}
      </output>}
    </div>
  )
  const dataStrip=p.parts.some(n => n.kind === 'source')&&(
      <div className="bgl-data-strip">
        <DataEditor key={p.id} p={p} t={t} edit={edit}/>
        {hasSorter&&<button className="bgl-save-run" disabled={!bins.length} data-testid="lab-compare" onClick={()=>{
          setCompareRun({id:p.id,a:counts('A'),b:counts('B'),count:bins.length})
        }}>{t('Запомнить результат','Нәтижені сақтау')}</button>}
        {compareRun?.id===p.id&&<output data-testid="lab-reference">
          {t('Было','Бұрын')}: A: {compareRun.a} · B: {compareRun.b} · n={compareRun.count}
        </output>}
      </div>
  )
  const projects=(
    <div className="bgl-row bgl-projects">
      <label>{t('Название', 'Атауы')}
        <input data-testid="lab-name" value={p.title} maxLength={80} onChange={e => edit({ title: e.target.value })}/>
      </label>
      <button disabled={!canCreate} data-testid="lab-line" onClick={() => create('line')}>+ {t('Линия сортировки', 'Сұрыптау желісі')}</button>
      <button disabled={!canCreate} data-testid="lab-circuit" onClick={() => create('circuit')}>+ {t('Цепь', 'Тізбек')}</button>
      <button disabled={!canCreate} onClick={() => create('copy')}>{t('Копировать', 'Көшіру')}</button>
      {library.projects.length>=limits.projects && <small>{t('Достигнут предел проектов: 32.', 'Жоба шегіне жеттің: 32.')}</small>}
    </div>
  )
  const journal=<>{history.length>0?<ol start={Math.max(1,progress-59)}>
    {history.slice(-60).map((s,i)=><li key={i}>{traceText(s)}</li>)}</ol>
        : <p>{t('Нажми «Шаг» для первой записи.', 'Бірінші жазба үшін «Қадам» түймесін бас.')}</p>}
      {progress > 60 && <small>{t('Последние 60 шагов. Для просмотра предыдущих передвинь ползунок.', 'Соңғы 60 қадам. Алдыңғы қадамдарды көру үшін жүгірткіні жылжыт.')}</small>}
  </>
  const help=(
        <details className="bgl-shortcuts">
          <summary>{t('Управление и ограничения модели','Басқару және модель шектеулері')}</summary>
          <p>{t('Вращение: перетащи свободное поле. Панорама: Shift + перетаскивание. Клавиши на сцене: Alt + стрелки — вид, +/− — масштаб, Home — вся сцена. В Engineering: перетащи узел или перемести стрелками; R — поворот, Ctrl+D — копия, Delete — удалить, Ctrl+Z / Ctrl+Shift+Z — отмена / возврат.',
            'Бұру: бос алаңды сүйре. Көріністі жылжыту: Shift + сүйреу. Көріністе: Alt + көрсеткілер — көрініс, +/− — масштаб, Home — бүкіл көрініс. Engineering: түйінді сүйре не көрсеткілермен жылжыт; R — бұру, Ctrl+D — көшірме, Delete — жою, Ctrl+Z / Ctrl+Shift+Z — болдырмау / қайтару.')}</p>
          <p>{t('Учебная модель, не расчёт оборудования. Один груз за раз. Виртуальные направляющие соединяют центры; привод ограничивает разгон. По умолчанию лента направлена к выходу. Поворот вручную фиксирует направление. Вся сетка измеряется в условных клетках.',
            'Оқу моделі, жабдық есебі емес. Бір ретте бір жүк. Виртуалды бағыттағыштар орталықтарды қосады; жетек үдеуді шектейді. Таспа әдепкіде шығысқа бағытталған. Қолмен бұру бағытты бекітеді. Тор шартты ұяшықтармен өлшенеді.')}</p>
        </details>
  )

  if(studioChrome){
    const badSave=status==='error'||status==='conflict'
    const activePanel=dock.maximized?null:dock.panel
    const right=dock.right&&!dock.maximized
    const showPanel=(which:DockPage,selector?:string)=>{
      dock.open(which)
      if(selector)reveal(selector)
    }
    const toggle=(which:DockPage)=>dock.open(activePanel===which?null:which)
    const showProjects=(mode:'all'|'recent'|'info',focus?:string)=>{
      setProjectPanel(mode)
      showPanel('projects',focus??'.bgl-work-files')
    }
    const properties=()=>{
      dock.showInspector()
      setProgram(false)
      reveal('.bgl-inspector,.bgl-empty')
    }
    const leave=async (next:()=>void,transfer=false)=>{
      pauseTrace()
      const raw=JSON.stringify({...library,positions:{...library.positions,[p.id]:progress}})
      const stamp=ticket.current+1
      await save()
      const actual=await storage.get(key).catch(()=>null)
      if(!workspace.current||stamp!==ticket.current||actual!==raw||baseline.current!==raw)return
      if(transfer)handoff.set(storage,{raw,past:past.current,future:future.current,selectedId,copy})
      next()
    }
    const switchLab:StudioChromeProps['onWorkspace']=next=>{
      if(next!==lab)void leave(()=>studioChrome.onWorkspace(next),next!=='space')
    }
    const prepare=(mode:'import'|'export'|'copy')=>{pauseTrace();setDialog(mode)}
    const readCopy=(raw:string)=>{
      const result=decodeLibrary(raw)
      if(!result||result.projects.length!==1)throw Error('Expected one lab project')
      let id=1
      while(library.projects.some(n=>n.id===id))id++
      const list=[...library.projects,{...result.projects[0]!,id}]
      const position=result.positions?.[result.active]??0
      // Validate the resulting library before touching the open workspace.
      const merged={...library,projects:list,active:id,positions:{...library.positions,[p.id]:progress,[id]:position}}
      if(!canCreate||!decodeLibrary(JSON.stringify(merged)))throw Error('Project limit')
      return {id,list,position}
    }
    const maximize=()=>{
      dock.setMaximized(!dock.maximized)
      requestAnimationFrame(()=>workspace.current?.querySelector<HTMLElement>(
        diagram?'[data-testid=lab-diagram] button':'[data-testid=lab-viewport] canvas[tabindex]')?.focus({preventScroll:true}))
    }
    const actions:StudioActions={
      ...studioChrome.actions,
      new:canCreate?()=>create('empty'):undefined,
      open:()=>showProjects('all'),
      recent:()=>showProjects('recent'),
      save:()=>void save(),
      saveAs:canCreate?()=>prepare('copy'):undefined,
      import:canCreate?()=>prepare('import'):undefined,
      export:()=>prepare('export'),
      close:studioChrome.actions.close?()=>void leave(studioChrome.actions.close!):undefined,
      tutorials:studioChrome.actions.tutorials?()=>void leave(studioChrome.actions.tutorials!):undefined,
      undo:past.current.length?()=>undo(true):undefined,
      redo:future.current.length?()=>undo(false):undefined,
      copy:selected?()=>{setCopy(selected);setNotice(t('Скопирован узел','Түйін көшірілді')+' #'+selected.id)}:undefined,
      paste:copy&&!full?()=>clone(copy):undefined,
      duplicate:selected&&!full?duplicate:undefined,
      delete:selected?remove:undefined,
      zoomIn:!diagram&&view.camera.zoom<4?()=>view.zoom(1.25):undefined,
      zoomOut:!diagram&&view.camera.zoom>.42?()=>view.zoom(.8):undefined,
      camera:!diagram?view.fit:undefined,
      overlays:!diagram?()=>view.setLabels(!view.labels):undefined,
      grid:!diagram?()=>view.setGrid(!view.grid):undefined,
      panels:dock.toggleRight,
      maximize,restore:()=>{dock.restore();setProgram(lab==='intelligence');setDiagram(false)},
      projectSettings:()=>showProjects('all','[data-testid=lab-name]'),
      info:()=>showProjects('info'),
      properties,
      run:!playing&&canRun?playTrace:undefined,
      pause:playing?pauseTrace:undefined,
      step:!playing&&canRun&&progress<total?()=>showTraceFrame(progress+1):undefined,
      stop:shownPhase!=='edit'?stopTrace:undefined,
      reset:canRun&&shownPhase!=='edit'?()=>showTraceFrame(0):undefined,
      simulationSettings:()=>showPanel('timeline','.bgl-timeline select'),
    }
    const contextItems:MenuItem[]=context?.id&&selected?[
      {label:t('Свойства узла','Түйін қасиеттері')+' #'+selected.id,action:properties},
      {label:t('Фокус на узле','Түйінге назар аудару'),action:diagram?undefined:()=>view.focus(selected)},
      {label:t('Повернуть на 90°','90° бұру'),action:rotate,shortcut:'R'},
      {label:t('Копировать','Көшіру'),action:actions.copy,shortcut:'Ctrl+C'},
      {label:t('Вставить','Қою'),action:actions.paste,shortcut:'Ctrl+V'},
      {label:t('Дублировать','Көшірмесін жасау'),action:actions.duplicate,shortcut:'Ctrl+D'},
      {label:t('Удалить','Жою'),action:actions.delete,shortcut:'Del'},
    ]:[
      {label:t('Библиотека компонентов','Компоненттер кітапханасы'),action:()=>showPanel('library')},
      {label:t('Вставить','Қою'),action:actions.paste,shortcut:'Ctrl+V'},
      {label:t('Показать всю сцену','Бүкіл көріністі көрсету'),action:actions.camera,shortcut:'Ctrl+0'},
      {label:dock.maximized?t('Вернуть панели','Панельдерді қайтару'):t('Развернуть сцену','Көріністі кеңейту'),action:maximize,shortcut:'Ctrl+Space'},
    ]
    const list=projectPanel==='recent'?recent.flatMap(id=>library.projects.filter(item=>item.id===id)):library.projects
    const panelTitles:Record<DockPage,string>={
      console:t('Консоль','Консоль'),diagnostics:t('Диагностика','Диагностика'),
      library:t('Библиотека','Кітапхана'),timeline:t('Шкала времени','Уақыт шкаласы'),
      projects:t('Проекты','Жобалар'),
    }
    const dataTitle=projectPanel==='all'?panelTitles.projects:projectPanel==='recent'?
      t('Недавние проекты','Соңғы жобалар'):t('Сведения о проекте','Жоба туралы мәлімет')
    const panelContent={
      console:<div className="bgl-log">
        <h3>{t('Журнал опыта','Тәжірибе журналы')} · {progress}</h3>
        {notice&&<p>{notice}</p>}
        {journal}
      </div>,
      diagnostics:<div className="bgl-diagnostics">
        {badSave&&<p className="bgl-alert" role="alert">{saveText}</p>}
        {diagnostic||<p>{p.parts.length?t('Для текущей схемы модель не выявила ошибок.','Модель ағымдағы сызбада қате таппады.'):
          t('Сцена пустая. Добавь компонент из библиотеки.','Көрініс бос. Кітапханадан компонент қос.')}</p>}
        {notice&&<p>{notice}</p>}
        {help}
      </div>,
      library:<>
        {onNavigate&&<div className="bgl-row bgl-library-tools">
          <button type="button" data-testid="lab-extensions" disabled={badSave}
            onClick={()=>void leave(()=>onNavigate('community'))}>
            {t('Community · Подключить расширения','Community · Кеңейтімдерді қосу')}
          </button>
          <span>{t('Нажми на компонент или перетащи его на сцену.','Компонентті бас немесе көрініске сүйреп апар.')}</span>
        </div>}
        {palette}{kits}
      </>,
      timeline:<>{timeline}{dataStrip}</>,
      projects:<div className="bgl-work-files" tabIndex={-1}>
        <h3>{dataTitle}</h3>
        {projectPanel==='info'?<dl>
          <dt>{t('Проект','Жоба')}</dt><dd>#{p.id} · {p.title}</dd>
          <dt>{t('Объекты','Нысандар')}</dt><dd>{p.parts.length} / {limits.parts}</dd>
          <dt>{t('Связи','Байланыстар')}</dt><dd>{p.wires.length}</dd>
          <dt>{t('Шаг','Қадам')}</dt><dd>{progress} / {total}</dd>
          <dt>{t('Сетка','Тор')}</dt><dd>{limits.columns} × {limits.rows}</dd>
          <dt>{t('Расширения','Кеңейтімдер')}</dt><dd>{Array.from(new Set(p.parts.flatMap(part=>
            part.kit?[part.kit.packageId+' v'+part.kit.version]:[]))).join(', ')||t('Нет','Жоқ')}</dd>
        </dl>:<>
          <div className="bgl-row">{list.map(item=><button type="button" key={item.id} disabled={badSave}
            aria-pressed={item.id===p.id} data-lab-open={item.id}
            onClick={()=>{open(item.id);dock.open(null)}}>{item.title||'#'+item.id}</button>)}</div>
          {projectPanel==='all'&&projects}
        </>}
      </div>
    }
    const rightLabel=right?t('Скрыть панели','Панельдерді жасыру'):t('Показать панели','Панельдерді көрсету')
    const maximizeLabel=(dock.maximized?t('Вернуть панели','Панельдерді қайтару'):t('Развернуть сцену','Көріністі кеңейту'))+' · Ctrl+Space'
    const heading=t('Объекты','Нысандар')
    const propertyTitle=t('Свойства','Қасиеттер')
    const toggleProgram=()=>{setProgram(!program);dock.showInspector()}
    const message=badSave?saveText:notice||issue
    const statusLabel=last?traceText(last):selected?'#'+selected.id+' · X '+selected.col+' · Z '+selected.row+' · '+t('Шаг сетки: 1','Тор қадамы: 1'):target
    const toolsUnavailable=diagram?t('Открой 3D-сцену','3D көрінісін аш'):undefined

    return <div className="bgl-native" data-maximized={dock.maximized} data-compact={dock.compact} data-condensed={dock.condensed}
      data-lab={lab} lang={locale} onKeyDown={e=>{
        if(e.defaultPrevented||e.key!=='Escape'||(e.target as Element).closest('dialog,[role=menu],[role=menubar]'))return
        if(dock.maximized){e.preventDefault();maximize()}
        else if(activePanel){e.preventDefault();dock.open(null)}
      }}>
      <StudioChrome {...studioChrome} workspace={lab} title={p.title||'#'+p.id} actions={actions} onWorkspace={switchLab}
        checked={{...studioChrome.checked,overlays:view.labels,grid:view.grid,panels:right,maximize:dock.maximized}}
        unavailable={{...studioChrome.unavailable,
          undo:t('Нет предыдущего действия','Алдыңғы әрекет жоқ'),
          redo:t('Нет отменённых действий','Болдырылмаған әрекеттер жоқ'),
          paste:full?t('Достигнут предел узлов','Түйін саны шегіне жетті'):t('Сначала скопируй узел','Алдымен түйінді көшір'),
          ...(toolsUnavailable?{camera:toolsUnavailable,grid:toolsUnavailable,overlays:toolsUnavailable,
            zoomIn:toolsUnavailable,zoomOut:toolsUnavailable}:{})}}/>
      <section ref={workspace} className="bgl bgl-professional" data-complexity={complexity} aria-label={target}>
        <div className="bgl-instruments" role="group" aria-label={t('Инструменты проекта','Жоба құралдары')} hidden={dock.maximized}>
          {picker}
          <button type="button" data-testid="lab-save" title={t('Сохранить · Ctrl+S','Сақтау · Ctrl+S')} onClick={actions.save}
            aria-label={t('Сохранить','Сақтау')}><i className="bgl-glyph save" aria-hidden="true"/></button>
          <button type="button" title={t('Отменить · Ctrl+Z','Болдырмау · Ctrl+Z')}
            aria-label={t('Отменить','Болдырмау')} onClick={actions.undo} disabled={!actions.undo}>↶</button>
          <button type="button" title={t('Повторить · Ctrl+Shift+Z','Қайталау · Ctrl+Shift+Z')}
            aria-label={t('Повторить','Қайталау')} onClick={actions.redo} disabled={!actions.redo}>↷</button>
          <span className="bgl-separator"/>
          {transport}
          <span className="bgl-spacer"/>
          <button type="button" data-testid="lab-tools" aria-expanded={activePanel==='library'}
            title={t('Открыть библиотеку компонентов','Компоненттер кітапханасын ашу')}
            onClick={()=>toggle('library')}>+ {t('Компоненты','Компоненттер')}</button>
          <button type="button" data-testid="lab-diagram-toggle" aria-pressed={diagram}
            title={diagram?t('Показать 3D-сцену','3D көрінісін көрсету'):t('Показать схему связей','Байланыс сызбасын көрсету')}
            onClick={()=>setDiagram(!diagram)}>{diagram?t('3D-сцена','3D көрініс'):t('Схема','Сызба')}</button>
          <button type="button" data-testid="lab-panels" title={rightLabel} aria-label={rightLabel}
            aria-expanded={right} aria-controls={panelId+'-side'} onClick={dock.toggleRight}><i className="bgl-glyph panels" aria-hidden="true"/>
            {(!right||!advanced)&&<span>{program?t('Программа','Бағдарлама'):propertyTitle}</span>}
          </button>
          <button type="button" aria-label={maximizeLabel} title={maximizeLabel}
            data-testid="lab-maximize" onClick={maximize}><i className="bgl-glyph maximize" aria-hidden="true"/></button>
        </div>
        <div className="bgl-dock-area" ref={dock.host}>
          <div className="bgl-dock-main">
            {scene}
            {lab==='engineering'&&!diagram&&!dock.maximized&&!activePanel&&!p.parts.length&&
              <div className="bgl-scene-start">
                <strong>{t('С чего начнётся сортировка?','Сұрыптау неден басталады?')}</strong>
                {!advanced&&<p>{t('Добавь подачу, конвейер и приёмник. Затем соедини их по порядку.','Беру құрылғысын, конвейерді және қабылдағышты қос. Содан кейін оларды ретімен жалға.')}</p>}
                <button type="button" data-testid="lab-scene-start" onClick={()=>showPanel('library','[data-testid=lab-add-source]')}>
                  {t('Добавить компонент','Компонент қосу')}
                </button>
              </div>}
            {dock.maximized&&<button type="button" className="bgl-restore" data-testid="lab-restore"
              title={maximizeLabel} onClick={maximize}>⤢ {t('Вернуть панели','Панельдерді қайтару')}</button>}
            <aside id={panelId+'-side'} className="bgl-dock-side" hidden={!right}
              aria-label={t('Объекты и свойства','Нысандар мен қасиеттер')} style={{width:dock.side.value}}>
              <StudioSplitter edge="side" size={dock.side} controls={panelId+'-side'}
                label={t('Ширина инспектора','Инспектор ені')}/>
              <section className="bgl-dock-tree" style={{height:!dock.tree?'auto':dock.inspector?dock.top.value:undefined,
                flex:dock.tree&&!dock.inspector?'1 1 auto':'0 0 auto'}}>
                <button type="button" className="bgl-disclosure" data-testid="lab-tree-toggle"
                  aria-expanded={dock.tree} aria-controls={panelId+'-tree'} onClick={()=>dock.setTree(!dock.tree)}>
                  <span aria-hidden="true">{dock.tree?'▾':'▸'}</span>{heading}<small>{p.parts.length}/{limits.parts}</small>
                </button>
                <div ref={objectTree} className="bgl-tree" id={panelId+'-tree'} hidden={!dock.tree}>{objects}</div>
                {dock.tree&&dock.inspector&&<StudioSplitter edge="tree" size={dock.top} controls={panelId+'-tree'}
                  label={t('Высота дерева объектов','Нысандар ағашының биіктігі')}/>}
              </section>
              <section className="bgl-dock-inspector" data-expanded={dock.inspector}>
                <div className="bgl-inspector-heading">
                  <button type="button" className="bgl-disclosure" data-testid="lab-inspector-toggle"
                    aria-expanded={dock.inspector} aria-controls={panelId+'-inspector'} onClick={()=>dock.setInspector(!dock.inspector)}>
                    <span aria-hidden="true">{dock.inspector?'▾':'▸'}</span>{program?t('Программа','Бағдарлама'):propertyTitle}
                  </button>
                  {lab==='intelligence'&&<button type="button" data-testid="lab-program-toggle" onClick={toggleProgram}>
                    {program?propertyTitle:t('Программа','Бағдарлама')}</button>}
                </div>
                <div className="bgl-inspector-scroll" role="region" tabIndex={0}
                  aria-label={(program?t('Программа','Бағдарлама'):propertyTitle)+' · Page Up / Page Down'}
                  title="Page Up / Page Down" id={panelId+'-inspector'} hidden={!dock.inspector}>
                  {program?editor:inspector}
                </div>
              </section>
            </aside>
            {message&&activePanel!=='diagnostics'&&<button type="button" className="bgl-message"
              data-level={badSave||(!notice&&issue)?'warning':'notice'}
              onClick={()=>badSave||issue?showPanel('diagnostics'):setNotice('')}>
              <span role="status" data-testid={notice?'lab-notice':undefined}>{message}</span>
              <span aria-hidden="true">{badSave||issue?'↘︎':'×'}</span>
            </button>}
          </div>
          <section className="bgl-dock-bottom" id={panelId+'-bottom'} hidden={!activePanel}
            aria-label={activePanel?panelTitles[activePanel]:undefined} style={{height:dock.bottom.value}}>
            <StudioSplitter edge="bottom" size={dock.bottom} controls={panelId+'-bottom'}
              label={t('Высота нижней панели','Төменгі панельдің биіктігі')}/>
            {activePanel&&<div className="bgl-dock-scroll" key={activePanel} data-lab-panel={activePanel}>
              {panelContent[activePanel]}
            </div>}
            <button type="button" className="bgl-dock-close" title={t('Свернуть · Esc','Жию · Esc')}
              aria-label={t('Свернуть нижнюю панель','Төменгі панельді жию')} onClick={()=>dock.open(null)}>×</button>
          </section>
        </div>
        <footer className="bgl-statusbar" hidden={dock.maximized}>
          <div role="group" aria-label={t('Нижняя панель','Төменгі панель')}>
            {(Object.keys(panelTitles) as DockPage[]).map(id=><button type="button" key={id}
              data-testid={'lab-dock-'+id} aria-expanded={activePanel===id} aria-controls={panelId+'-bottom'}
              title={panelTitles[id]} onClick={()=>{if(id==='projects')setProjectPanel('all');toggle(id)}}>
              {panelTitles[id]}{id==='diagnostics'&&(issue||badSave)&&<b aria-hidden="true"> !</b>}
            </button>)}
          </div>
          {selected&&!right&&<button type="button" data-testid="lab-selection-properties" onClick={properties}>
            {'#'+selected.id+' · '+label(selected)+' · '+propertyTitle}
          </button>}
          {advanced&&<span title={statusLabel} className="bgl-status-caption">{statusLabel}</span>}
          {!diagram&&<span data-testid="lab-zoom" title={t('Масштаб камеры','Камера масштабы')}>{Math.round(view.camera.zoom*100)}%</span>}
          <span title={t('Шаг симуляции','Симуляция қадамы')}>{progress} / {total}</span>
          <span title={saveText} data-testid="lab-save-state" data-state={status} role="status">{saveText}</span>
        </footer>
        {context&&<SceneContext point={context} items={contextItems} label={t('Команды сцены','Көрініс пәрмендері')}
          close={()=>setContext(null)}/>}
        {dialog==='copy'&&<SaveAsDialog t={t} initial={(t('Копия','Көшірме')+' · '+p.title).slice(0,80)}
          onApply={name=>create('copy',name)} close={()=>setDialog(null)}/>}
      </section>
      {(dialog==='import'||dialog==='export')&&<ProjectTransfer<ReturnType<typeof readCopy>> lang={locale}
        document={dialog==='export'?JSON.stringify({version:1,active:p.id,projects:[p],positions:{[p.id]:progress}}):null}
        decode={readCopy} fileName={'bagyt-lab-'+p.id+'.json'} close={()=>setDialog(null)}
        onImport={({id,list,position})=>{open(id,list,position);dock.open(null);setDialog(null)}}/>}
    </div>
  }

  return <section ref={workspace} className="bgl bgl-studio" lang={locale} aria-label={target} data-complexity={complexity} data-lab={lab}>
    <header className="bgl-document">
      <div className="bgl-switch" role="group" aria-label={t('Лаборатория','Зертхана')}>
        <button data-testid="lab-engineering" aria-pressed={lab === 'engineering'} onClick={() => void navigate('engineering')}>
          {t('Инженерия', 'Инженерия')}
        </button>
        <button data-testid="lab-intelligence" aria-pressed={lab === 'intelligence'} onClick={() => void navigate('intelligence')}>
          {t('Алгоритмы', 'Алгоритмдер')}
        </button>
      </div>
      {picker}
      <div className="bgl-command">
      <button disabled={!canCreate} data-testid="lab-empty" title={t('Пустой проект','Бос жоба')} onClick={() => create('empty')}>+ {t('Новый', 'Жаңа')}</button>
      <button data-testid="lab-save" onClick={() => void save()}>{t('Сохранить', 'Сақтау')}</button>
        <button type="button" title={t('Отменить','Болдырмау')} aria-label={t('Отменить','Болдырмау')} disabled={!past.current.length} onClick={()=>undo(true)}>{t('Отмена','Болдырмау')}</button>
        <button type="button" title={t('Вернуть','Қайтару')} aria-label={t('Вернуть','Қайтару')} disabled={!future.current.length} onClick={()=>undo(false)}>{t('Вернуть','Қайтару')}</button>
      </div>
      <small data-testid="lab-save-state" data-state={status} role="status" className={status === 'error' || status === 'conflict' ? 'bgl-alert' : ''}>{saveText}</small>
    </header>
    {transport}
    <div className="bgl-row bgl-views">
      {lab==='engineering'&&<button data-testid="lab-tools" aria-expanded={showTools} onClick={()=>{
        setSide(true);setShowTools(!showTools)
        if (!showTools && window.matchMedia('(max-width:945px)').matches) reveal('.bgl-browser')
      }}>
        {showTools?t('Скрыть детали','Жасыру'):t('+ Компоненты','+ Компоненттер')}
      </button>}
      <button className="bgl-panel-jump" onClick={()=>{setSide(true);reveal('.bgl-inspector,.bgl-program,.bgl-empty')}}>
        {lab==='engineering'?t('Свойства','Қасиеттер'):t('К программе','Бағдарлама')}
      </button>
      <button data-testid="lab-diagram-toggle" aria-pressed={diagram} onClick={()=>setDiagram(!diagram)}>
        {diagram?t('К 3D-сцене','3D көрінісіне'):t('Схема связей','Байланыс сызбасы')}
      </button>
      <button data-testid="lab-panels" aria-expanded={side} onClick={()=>{setSide(!side);setShowTools(false)}}>
        {side?t('Скрыть панели','Панельдерді жасыру'):t('Показать панели','Панельдерді көрсету')}
      </button>
    </div>
      {diagnostic}
      {notice && <div className="bgl-note" role="status" data-testid="lab-notice">{notice}</div>}
    <div className={'bgl-editor '+(side?'with-panels ':'')+lab}>
      {side&&lab==='engineering'&&<div className="bgl-browser" tabIndex={-1}>
        {showTools&&palette}
        <aside className="bgl-tree" aria-label={t('Объекты','Нысандар')}>
        <h3>{t('Объекты','Нысандар')} · {p.parts.length}/{limits.parts}</h3>
          {objects}
        </aside>
        {kits}
      </div>}
      {scene}
      {side&&(lab==='engineering'?inspector:editor)}
    </div>
    {timeline}
    {dataStrip}
    {projects}
    <footer className="bgl-history">
      <details className="bgl-log">
        <summary>{t('Журнал опыта', 'Тәжірибе журналы')} · {progress}</summary>
        {journal}
      </details>
      {help}
    </footer>
  </section>
}

export function EngineeringLab(props: Props) {
  return <Workbench {...props} initial="engineering"/>
}
export function IntelligenceLab(props: Props) {
  return <Workbench {...props} initial="intelligence"/>
}
