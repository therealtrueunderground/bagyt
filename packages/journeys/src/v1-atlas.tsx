import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import * as Tabs from '@radix-ui/react-tabs'
import type { Language, ReadingMode } from './model'
import { curriculumV1, relatedV1, searchV1, v1Node } from './v1-graph'
import type { V1NodeId, V1Result, V1Tool } from './v1-graph'
import { useTopicDepth } from './v1-topic-depth'
import { copy, examples } from './v1-atlas-content'
import { notes } from './v1-atlas-notes'
import { SpaceReading, paranalPhoto, spaceBranch, spaceOutside } from './v1-space-atlas'
import { fieldBrief } from './discovery'
import { apollo17 } from '../../../ui/media/apollo17'
import canyon from '../../../ui/media/charyn.jpg'
import { describeEarth, type EarthMode, type EarthState } from './earth-model'
import type { EarthEvidenceSnapshot } from './earth-evidence-state'
import type { LabReplay } from './flagship-lab-model'
import { EarthRole, earthOutside } from './v1-earth-role'
import { SourceComparison } from './v1-source-comparison'
import { CharynHistory, type HistoryHandoff } from './v1-charyn-history'
import { WeatherRole } from './v1-weather-role'
import './v1-atlas.css'

const lenses = ['interest', 'phenomenon', 'subject', 'concept', 'profession', 'template'] as const
type Lens = typeof lenses[number]
const trials = ['light', 'guide'] as const
type Pair = Record<Language, string>
type FieldNote = {role: V1NodeId, text: Pair}
const earthRoles = ['profession:space-weather','profession:space-geologist','profession:space-sensing'] as const
function fieldNoteAt(target: string): FieldNote | undefined {
  const entry = window.history.state?.bagytEarthFindingV1
  if (entry?.target !== target || !earthRoles.some(role=>role===entry.note?.role)) return
  const text = entry.note.text
  if (text && ['ru','kk'].every(lang=>typeof text[lang]==='string' && text[lang].length>0 && text[lang].length<=600))
    return entry.note as FieldNote
}
const earthRoutes: Partial<Record<V1NodeId, EarthMode>> = {
  'phenomenon:space-earth': 'surface',
  'concept:space-seasons': 'motion',
  'action:space-weather': 'atmosphere',
  'action:space-geologist': 'interior',
  'concept:space-strata': 'interior',
  'action:space-sensing': 'surface',
  'concept:space-pixels': 'surface',
}
const ExploreEarth = lazy(() => import('./explore-earth').then(m => ({default: m.ExploreEarth})))
const Flagship = lazy(() => import('./flagship').then(m => ({default: m.Flagship})))

export interface V1AtlasProps {
  mobile?: boolean
  videoPlayback?: boolean
  lang: Language
  mode: ReadingMode
  selected: string
  freshEntry?: boolean
  earthLaunch?: EarthState
  disabled?: boolean
  onSelect: (id: string) => void
  onStart: (tool: V1Tool) => void
  onSpaceWorkshop?: (source:'earth'|'observatory')=>void
  onProbe?: (tool: typeof trials[number], depth: ReadingMode) => ReactNode
  initialMoon?: boolean
  onEarthPractice?: (()=>void)|undefined
  onEarthProject?: (report: {title: string, state: EarthState, evidence?: EarthEvidenceSnapshot, stops: readonly (Pair & {title: string})[]}) => void
  onCharynProject?: (report: HistoryHandoff) => void
  onFlagshipProject?: (title:string, notes:string, replay:LabReplay) => void
  flagshipReplay?: {initial:LabReplay; back:()=>void}
  charynReplay?: {record: HistoryHandoff['record']; back: () => void}
  replay?: {state: EarthState, evidence?: EarthEvidenceSnapshot, back: () => void}
}

function Evidence({lang, group}: {lang: Language, group: keyof typeof examples.ru}) {
  const data = examples[lang][group]
  return <section className="va-source" data-atlas-source={group} aria-label={data.title}>
    <span className="va-kicker">{copy[lang].sample}</span>
    <table>
      <caption>{data.title}</caption>
      <thead><tr>{data.columns.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>{data.rows.map(([key, ...cells]) => <tr key={key}>
        <th scope="row">{key}</th>
        {cells.map((cell, i) => <td key={i}>{cell}</td>)}
      </tr>)}</tbody>
    </table>
    <p>{data.ask}</p>
    <details>
      <summary>{copy[lang].check}</summary>
      <p>{data.why}</p>
    </details>
  </section>
}

function gradeTitle(grades: readonly number[], lang: Language) {
  return grades.join(', ') + (lang === 'kk' ? (grades.length === 1 ? '-сынып' : '-сыныптар') : grades.length === 1 ? ' класс' : ' классы')
}

function subjectLabel(item: V1Result, grade: number, lang: Language) {
  if (!grade || !item.id.startsWith('subject:')) return item.title
  const names = curriculumV1(item.id, lang).filter(b => b.grade === grade).map(b => b.subject)
  return [...new Set(names)].join(' · ') || item.title
}

function School({lang, id, grade, select}: {lang: Language, id: string, grade: number, select: PickRow}) {
  const t = copy[lang]
  const bindings = curriculumV1(id, lang).filter(b => !grade || b.grade === grade)
  if (!bindings.length) return null
  return <details className="va-school" open={grade !== 0}>
    <summary>{t.curriculum} · {gradeTitle([...new Set(bindings.map(b => b.grade))], lang)}</summary>
    {bindings.map((b, i) => <p key={i} data-curriculum={b.status} data-verification={b.verification}>
      <strong>{b.subject} · {gradeTitle([b.grade], lang)}</strong><br/>
      <span>{b.code} · {b.objective}</span><br/>
      <strong>{t.proposed}:</strong> {b.application}
      <small><a href={b.source} target="_blank" rel="noopener noreferrer">{b.revision} · {b.locator}</a></small>
      {b.concept !== id && <button type="button" className="va-topic" data-atlas-topic={b.concept}
        onClick={() => select(b.concept)}>{v1Node(b.concept, lang)?.title} <span aria-hidden="true">→</span></button>}
    </p>)}
    {bindings.some(b => b.status === 'proposed') && <small>{t.estimate}</small>}
  </details>
}

// Feature a real object, not whichever item sorts first in the current language.
// Filtered results and school indexes stay compact, without a promotional tile.
const feature: Partial<Record<Lens, V1NodeId>> = {
  interest: 'interest:space', phenomenon: 'phenomenon:evidence-charyn', profession: 'profession:space-sky'
}

function exhibit(id:V1NodeId, lang:Language) {
  if (id === 'interest:space') return {...apollo17, alt:apollo17.alt[lang],
    prompt:lang==='ru'?'Что осталось за краем снимка?':'Суретке не сыймай қалды?'}
  if (id === 'profession:space-sky') return {...paranalPhoto, alt:paranalPhoto.alt[lang],
    prompt:lang==='ru'?'Как снять звёзды, чтобы вместо точек получились дуги?':'Жұлдыздар нүкте емес, доға болып көрінуі үшін қалай суретке түсіру керек?'}
  if (id === 'phenomenon:evidence-charyn') {
    const brief = fieldBrief(lang,'guide')!
    return {src:canyon, width:1280, height:960, alt:brief.alt, source:brief.attributionUrl,
      credit:'kalpaktravel', license:'CC BY 2.0', licenseUrl:brief.licenseUrl,
      prompt:lang==='ru'?'Можно ли по фотографии узнать, когда создали парк?':'Суретке қарап саябақтың қашан құрылғанын білуге бола ма?'}
  }
}

function Credit({photo}: {photo: NonNullable<ReturnType<typeof exhibit>>}) {
  return <small className="va-credit">
    <a href={photo.source} target="_blank" rel="noopener noreferrer">{photo.credit}</a>
    {'license' in photo && <> · <a href={photo.licenseUrl} target="_blank" rel="noopener noreferrer">{photo.license}</a></>}
  </small>
}

function neighbor(row: V1Result, lens: Lens, lang: Language) {
  const links = relatedV1(row.id, lang)
  const next: Record<Lens, string> = {
    interest: 'phenomenon', profession: 'action', phenomenon: 'concept',
    subject: 'concept', concept: 'subject', template: 'concept'
  }
  return links.find(link => link.id.startsWith(next[lens] + ':')) ?? links[0]
}

type PickRow = (id: string) => void

// Primer ActionList: native item action with a short accessible label, separate
// description and trailing visual. Adapted, not a second menu/listbox implementation.
// https://github.com/primer/react/blob/main/packages/react/src/ActionList/Item.tsx
function Row({item, description, meta, related, select}: {
  item: V1Result, description: string, meta?: string, related?: boolean, select: PickRow
}) {
  const uid = useId()
  return <li data-topic={item.group}>
    <button type="button" className="va-row"
      data-atlas-open={related ? undefined : item.id} data-atlas-link={related ? item.id : undefined}
      aria-labelledby={uid} aria-describedby={uid+'-desc'} onClick={() => select(item.id)}>
      <span className="va-row-main">
        <strong id={uid}>{item.title}</strong>
        <span id={uid+'-desc'}>
          {meta && <small>{meta}</small>}{description}
        </span>
      </span>
      <span aria-hidden="true" className="va-arrow">→</span>
    </button>
  </li>
}

interface CatalogProps extends Pick<V1AtlasProps, 'lang' | 'mode' | 'onSelect' | 'mobile'> {
  lens: Lens
  query: string
  onQuery: (value: string) => void
  grade: number
  onGrade: (grade: number) => void
  enter: (id:string, from?:string) => void
}

function Catalog({lang, mode, mobile, lens, grade, onGrade, onSelect, enter, query, onQuery}: CatalogProps) {
  const t = copy[lang]
  const filterInput = useRef<HTMLInputElement>(null)
  const group = searchV1('', lang).filter(item => item.id.startsWith(lens + ':'))
  const school = lens === 'concept' || lens === 'subject'
  const years = [...new Set(group.flatMap(row => row.grades))].sort((a,b) => a-b)
  const filter = school && years.includes(grade) ? grade : 0
  const matches = query.trim() ? searchV1(query, lang).filter(item => item.id.startsWith(lens + ':')) : group
  const rows = matches.filter(item => !filter || item.grades.includes(filter))
  if (!query.trim()) rows.sort((a,b) => a.title.localeCompare(b.title, lang))
  const featured = feature[lens]
  const photo = !query.trim() && featured ? exhibit(featured,lang) : undefined
  const lead = photo && rows.find(item => item.id === featured)
  const adjacent = lead && neighbor(lead, lens, lang)
  // One filter and list. The handset uses its native picker so the first
  // result stays near the top, even with long Kazakh category names.
  const directory = <>
    <div className="va-refine">
    <div className="va-filter">
      <input ref={filterInput} type="search" placeholder={t.filter + ' · ' + t[lens]} aria-label={t.filter + ' · ' + t[lens]}
        data-atlas-filter="" value={query} onChange={e=>onQuery(e.target.value)} autoComplete="off" maxLength={120}/>
      {query && <button type="button" onClick={()=>{onQuery('');filterInput.current?.focus()}}>{t.reset}</button>}
    </div>
    <p className="va-total">{lang==='ru'?'Найдено':'Нәтиже саны'}: <bdi>{rows.length}</bdi></p>
    </div>
    {school && years.length > 0 && <div className="va-grade">
      <label>{t.grade}
        <select data-atlas-grade value={filter} onChange={e => onGrade(Number(e.target.value))}>
          <option value={0}>{t.all}</option>
          {years.map(n => <option value={n} key={n}>{gradeTitle([n], lang)}</option>)}
        </select>
      </label>
      <span>{t.estimate}</span>
    </div>}
    {!rows.length && <p role="status">{t.empty}</p>}
    <div className={lead ? 'va-spread' : 'va-directory'}>
      {lead && photo && <section data-topic={lead.group} className="va-lead">
        <button type="button" className="va-lead-open" data-atlas-open={lead.id} onClick={() => enter(lead.id)}
          aria-label={lead.title} aria-describedby="va-lead-question">
          {lead.id==='interest:space'
            ? <span className="va-archive-plate" data-atlas-matte="apollo17">
              <img src={photo.src} alt={photo.alt} width={photo.width} height={photo.height}/>
            </span>
            : <img src={photo.src} alt={photo.alt} width={photo.width} height={photo.height}/>}
          <span className="va-lead-caption">
            <span className="bagyt-index-label">{lead.id==='interest:space' ? 'Apollo 17' : (lang==='ru'?'В фокусе':'Назарда')}</span>
            <strong>{lead.title} <span aria-hidden="true">→</span></strong>
            <span id="va-lead-question">{photo.prompt}</span>
          </span>
        </button>
        {adjacent && <button type="button" data-atlas-via={adjacent.id}
          onClick={() => enter(adjacent.id,lead.id)}>
          <span className="bagyt-index-label">{adjacent.id==='phenomenon:space-earth'?
            (lang==='ru'?'Живая модель':'Интерактивті модель'):adjacent.kind}</span>
          <strong>{adjacent.title} <span aria-hidden="true">→</span></strong>
        </button>}
        {lead.id==='interest:space'
          ? <div className="va-archive-source"><Credit photo={photo}/>
            <a href={photo.src} data-atlas-original-photo target="_blank" rel="noopener noreferrer">
              {lang==='ru'?'Оригинал фото':'Суреттің түпнұсқасы'}
            </a></div>
          : <Credit photo={photo}/>}
      </section>}
      <ul className="va-list">
        {rows.filter(item => item !== lead).map(item => {
          // A graph connection does not establish a grade. For example, the
          // 8th-grade reading objective points to a source, not a history syllabus.
          const bindings = school ? curriculumV1(item.id, lang).filter(b => !filter || b.grade === filter) : []
          const labels = bindings.map(b => lens === 'subject' ? v1Node(b.concept, lang)?.title : b.subject)
          const link = neighbor(item, lens, lang)
          return <Row key={item.id} item={{...item, title:subjectLabel(item, filter, lang)}} select={enter}
            meta={bindings.length ? gradeTitle([...new Set(bindings.map(b => b.grade))], lang) : undefined}
            description={item.id === 'interest:space' ? item.detail : bindings.length ? [...new Set(labels)].join(' · ') :
              !link ? item.detail : mode === 'studio' ? link.why : link.title}/>
        })}
      </ul>
    </div>
  </>
  return <>
    <header className="va-heading">
      <div>
        <p className="bagyt-index-label">{lang==='ru'?'Карта знаний':'Білім картасы'}</p>
        <h1>Атлас</h1>
        <p className="va-prompt">{lang==='ru'?'Найди вопрос, открой явление и попробуй его исследовать.':
          'Сұрақ таңда, құбылыспен таныс та, оны зерттеп көр.'}</p>
      </div>
      {mobile && <label className="va-picker">
        <span>{lang==='ru'?'Раздел Атласа':'Атлас бөлімі'}</span>
        <select data-mobile-lens="" value={lens}
          onChange={event => onSelect('catalog:' + event.currentTarget.value)}>
          {lenses.map(key => <option key={key} value={key}>{t[key]}</option>)}
        </select>
      </label>}
    </header>
    {mobile ? <div className="va-index">{directory}</div> :
      <Tabs.Root value={lens} onValueChange={value => onSelect('catalog:' + value)}>
        <Tabs.List aria-label={t.catalog} className="va-tabs">
          {lenses.map(key => <Tabs.Trigger key={key} value={key} data-atlas-catalog={key}>
            {t[key]}
          </Tabs.Trigger>)}
        </Tabs.List>
        {lenses.map(key => <Tabs.Content key={key} value={key} tabIndex={-1} className="va-index">
          {key === lens && directory}
        </Tabs.Content>)}
      </Tabs.Root>}
  </>
}

function lensFromId(id: string): Lens {
  const kind = id.split(':')[0]
  if (kind === 'action') return 'profession'
  if (kind === 'tool') return 'template'
  if (kind === 'probe') return 'phenomenon'
  return lenses.find(lens => kind === lens) ?? 'interest'
}

// Only a deliberate handoff creates a report. A professional observation
// and a model result have different sources, so keep them independently editable.
// kk_review_pending.
function earthReport(state: EarthState, lang: Language, note?: FieldNote, comparison?: Pair, evidence?: EarthEvidenceSnapshot) {
  const topics = {
    surface: {ru:'Поверхность Земли', kk:'Жер беті'},
    interior: {ru:'Слои Земли', kk:'Жер қабаттары'},
    motion: {ru:'Длина дня', kk:'Күннің ұзақтығы'},
    atmosphere: {ru:'Атмосфера', kk:'Атмосфера'},
  }
  const topic = topics[state.mode][lang]
  const description = comparison ?? {ru:describeEarth(state,'ru'), kk:describeEarth(state,'kk')}
  const stops = [{title:topic, ...description}]
  const role = note && v1Node(note.role, lang)
  if (role && note) stops.push({title:role.title, ...note.text})
  return {title:topic, state, evidence, stops}
}

export function V1Atlas({lang, mode: preset, mobile, videoPlayback, selected, freshEntry, earthLaunch, disabled, onSelect, onStart, onSpaceWorkshop, onProbe, onEarthProject, initialMoon=false, onEarthPractice, replay, onCharynProject, charynReplay, onFlagshipProject, flagshipReplay}: V1AtlasProps) {
  const t = copy[lang]
  const node = v1Node(selected, lang)
  const {mode, controls} = useTopicDepth(node, lang, preset, follow)
  const lens = lenses.find(key => 'catalog:' + key === selected)
  const [grade, setGrade] = useState(0)
  const [filter, setFilter] = useState({lens:'',query:''})
  const title = useRef<HTMLHeadingElement>(null)
  const links = useRef<HTMLHeadingElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const previous = useRef(selected)
  // Navigation state is local to this visit. No click history is persisted.
  const [trail, setTrail] = useState<{target: string, origin: Lens, first: string, back: string[], note?: FieldNote}>()
  const current = trail?.target === selected ? trail : undefined
  const origin = current?.origin ?? lensFromId(selected)
  const last = current?.back.at(-1)
  const returnFocus = useRef('')
  useEffect(() => {
    if (previous.current === selected) return
    previous.current = selected
    if (node) {
      title.current?.focus({preventScroll:true})
      root.current?.scrollIntoView({block:'start'})
    } else if (returnFocus.current) {
      const list = root.current
      const button = list?.querySelector<HTMLButtonElement>('[data-atlas-open="'+returnFocus.current+'"]') ??
        list?.querySelector<HTMLElement>('[role=tab][aria-selected=true], [data-mobile-lens]')
      returnFocus.current = ''
      button?.focus({preventScroll:true})
      button?.scrollIntoView({block:'nearest'})
    }
  }, [selected, node])

  function follow(id: string, note?: FieldNote) {
    setTrail({target: id, origin, first: current?.first ?? selected, back: [...(current?.back ?? []), selected].slice(-16), note})
    onSelect(id)
    if (note) {
      try {
        window.history.replaceState({...window.history.state,bagytEarthFindingV1:{target:id,note}},'')
      } catch { /* The current investigation still works without a navigation receipt. */ }
    }
  }
  function exploreAs(id: V1NodeId, text?: Pair) {
    follow(id, node && text ? {role:node.id, text} : undefined)
  }
  const note = replay || freshEntry ? undefined : current?.note ?? fieldNoteAt(selected)
  const record = onEarthProject && !disabled
    ? (state: EarthState, pair?: Pair, evidence?: EarthEvidenceSnapshot) => onEarthProject(earthReport(state,lang,note,pair,evidence))
    : undefined

  const earth = node && earthRoutes[node.id]
  const reading = node?.id === 'concept:guide-reading'
  const charyn = node?.id === 'phenomenon:evidence-charyn'
  const weather = node?.id === 'profession:space-weather'
  const profession = node?.id === 'profession:space-geologist' || node?.id === 'profession:space-sensing' ? node.id : undefined
  const explorer = node?.id === 'interest:space' || earth !== undefined || reading || charyn || weather || !!profession
  const exercise = !explorer && (node?.tool === 'light' || node?.tool === 'guide') ? node.tool : null
  const branch = node && spaceBranch(node.id)
  const space = branch || earth || weather || profession ? v1Node('interest:space', lang) : undefined
  const hub = branch === 'hub'
  const paths = node ? relatedV1(selected, lang) : []
  const assignment = node?.id === 'profession:evidence' || node?.id === 'profession:evidence-curator'
    ? paths.find(link => link.id === 'phenomenon:evidence-charyn') : undefined
  const taskPhoto = assignment && exhibit(assignment.id,lang)
  const roles = hub || selected === 'phenomenon:space-earth' ? paths.filter(link =>
    link.relation === 'careers' || link.relation === 'investigates') : []
  // Professional trials already offer their action with the user's finding.
  // A second link to the same action would discard that observation.
  const related = paths.filter(link => link !== assignment && link.id !== space?.id && !roles.includes(link) &&
    !((weather || profession) && link.relation === 'performs'))
  // A profession is not itself a course objective. Trace a concrete action to
  // the concepts it uses; don't infer grades, qualifications or new edges.
  const action = node?.id.startsWith('profession:') ? paths.find(link=>link.relation==='performs') : undefined
  const skills = action ? relatedV1(action.id,lang).filter(link=>link.relation==='uses') : []
  const finding = node && <div className="va-finding" data-finding={node.id}>
    <span className="va-kicker">{t.finding}</span>
    <p>{notes[node.id][lang]}</p>
  </div>
  const outside = earthOutside(selected, lang) ?? (earth ? (lang === 'ru' ? 'Отметь длину тени неподвижного столба в одно и то же время в разные недели. Что ещё должно остаться одинаковым?' :
    'Қозғалмайтын бағанның көлеңкесін әр аптада бір мезгілде өлше. Тағы не өзгермей қалуы керек?') :
    charyn ? (lang === 'ru' ? 'Найди в книге фотографию с датой. Что она обозначает: съёмку, событие или год издания книги? Где это можно уточнить?' :
      'Кітаптан жылы жазылған фотосурет тап. Бұл сурет түсірілген жыл ма, оқиға болған жыл ма, әлде кітап шыққан жыл ма? Оны қайдан нақтылауға болады?') :
    reading ? (lang === 'ru' ? 'Возьми короткий текст из книги. Сделай пересказ для занятого читателя. Затем выбери одну деталь оригинала, которой можно подтвердить твой вывод.' :
      'Кітаптан қысқа мәтін ал. Уақыты аз оқырманға арнап оны ықшамда. Сосын түпнұсқадан өз ойыңды дәлелдейтін бір бөлшекті таңда.') :
    branch && branch !== 'signal' ? spaceOutside[branch][mode][lang] :
    node && t[mode][node.id.endsWith(':print-art')||node.id==='concept:print-contrast'?'art':node.group])
  const tool = explorer ? null : node?.tool
  const focusGrade = current?.first === selected && (origin === 'subject' || origin === 'concept') ? grade : 0
  const [tried, setTried] = useState<readonly (typeof trials[number])[]>([])
  useEffect(() => {
    if (exercise) setTried(seen => seen.includes(exercise) ? seen : [...seen, exercise])
  }, [exercise])
  return <div className="v1-atlas" data-atlas-mode={preset} data-atlas-depth={mode} ref={root}>
    {!node && <>
      {selected && !lens && <p role="status">{t.unknown}</p>}
      <Catalog lang={lang} mode={mode} mobile={mobile} lens={lens ?? 'interest'} grade={grade} onGrade={setGrade}
        query={filter.lens===(lens ?? 'interest')?filter.query:''}
        onQuery={query=>setFilter({lens:lens ?? 'interest',query})}
        onSelect={id=>{ setFilter({lens:'',query:''}); onSelect(id) }} enter={(id,from) => {
          setTrail({target:id, origin:lens ?? 'interest', first:from ?? id, back:[]})
          onSelect(id)
        }}/>
    </>}
    {/* Mount only on first use. Keep drafts alive across catalog detours, hidden
        from keyboard and screen reader navigation on other branches. */}
    <article className="va-page" data-atlas-node={node?.id} data-topic={node?.group} data-atlas-explore={explorer||undefined}
      data-atlas-earth={replay?.state.mode ?? earth} hidden={!node}>
      {node && <header className="va-intro">
        <div className="va-meta">
          {last && current && <button type="button" data-atlas-back onClick={() => {
            setTrail({...current, target:last, back:current.back.slice(0,-1), note:undefined})
            onSelect(last)
          }}>← {t.back}</button>}
          <button type="button" data-atlas-return onClick={() => {
            returnFocus.current = current?.first ?? node.id
            setTrail(undefined)
            onSelect('catalog:' + origin)
          }}>{last ? 'Атлас · ' : '← '}{t[origin]}</button>
          {space && !hub && <button type="button" data-space-home onClick={() => follow(space.id)}>
            {space.title}<span> · {lang === 'ru' ? 'все направления' : 'барлық бағыт'}</span>
          </button>}
          <button type="button" className="va-jump" onClick={() => {
            links.current?.focus({preventScroll:true})
            links.current?.scrollIntoView({block:'start'})
          }}>{hub ? (lang === 'ru' ? 'Выбрать направление' : 'Бағыт таңдау') : t.links} <span aria-hidden="true">↓</span></button>
        </div>
        <span className="va-kicker">{node.kind}</span>
        <h1 ref={title} tabIndex={-1}>{subjectLabel(node, focusGrade, lang)}</h1>
        <p>{mode === 'guided' && exercise && node.id.startsWith('phenomenon:') ? t.first[exercise] : node.detail}</p>
        {['concept:print-contrast','interest:print-art','profession:print-art','action:print-art','phenomenon:print-art'].includes(node.id)&&
          <a className="v1-btn va-topic" data-atlas-cover href="#create/cover">{lang==='ru'?'Проверить на своей обложке':'Өз мұқабамда тексеру'}</a>}
        {controls}
        {assignment && taskPhoto && <div className="va-assignment">
          <button type="button" data-atlas-link={assignment.id} onClick={()=>follow(assignment.id)}>
            <img src={taskPhoto.src} alt={taskPhoto.alt} width={taskPhoto.width} height={taskPhoto.height}/>
            <span><strong>{assignment.title}</strong>{assignment.why} <span aria-hidden="true">→</span></span>
          </button>
          <Credit photo={taskPhoto}/>
        </div>}
      </header>}
      <div className="va-try">
        {onProbe && trials.map(trial => (trial === exercise || tried.includes(trial)) &&
          <div key={trial} hidden={exercise !== trial}>{onProbe(trial, mode)}</div>)}
        {hub && <Suspense fallback={<p role="status">{lang==='ru'?'Открываем Космос…':'Ғарыш бөлімі ашылып жатыр…'}</p>}>
          <Flagship initialMoon={initialMoon} language={lang} videoPlayback={videoPlayback} mobile={mobile} onEarth={()=>follow('phenomenon:space-earth')}
            onSave={disabled?undefined:onFlagshipProject} replay={flagshipReplay}/>
        </Suspense>}
        {branch && branch !== 'signal' && !hub && <SpaceReading key={branch} branch={branch} lang={lang} mode={mode}/>}
        {earth && <Suspense fallback={<p role="status">{lang === 'ru' ? 'Открываем карту Земли…' : 'Жер картасы ашылып жатыр…'}</p>}>
          {note && <details className="va-research-note" data-earth-finding={note.role}>
            <summary>{lang === 'ru' ? 'Моё наблюдение' : 'Менің бақылауым'} · {v1Node(note.role,lang)?.title}</summary>
            <p>{note.text[lang]}</p>
          </details>}
          {replay && <div className="va-research-note" data-earth-replay>
            <button className="va-topic" type="button" onClick={replay.back}>← {lang === 'ru' ? 'Вернуться к аудиогиду' : 'Аудиогидке оралу'}</button>
            <p>{lang === 'ru' ? 'Это вид из проекта. Новые опыты не меняют исходный аудиогид.' : 'Бұл жобада сақталған көрініс. Жаңа тәжірибелер бастапқы аудиогидті өзгертпейді.'}</p>
          </div>}
          <ExploreEarth key={selected+(replay?':replay':'')} lang={lang} initial={earth} depth={mode} videoPlayback={videoPlayback}
            topic={selected} fresh={freshEntry} initialState={earthLaunch} start={replay?.state} replayEvidence={replay?.evidence} onCapture={record} onCutTurn={onEarthPractice}
            onEvidence={record ? (pair,state,evidence)=>record(state,pair,evidence) : undefined}/>
        </Suspense>}
        {onSpaceWorkshop&&((earth&&!replay)||(hub&&!flagshipReplay))&&<div className="va-research-note" data-atlas-flight-handoff>
          <p>{lang==='ru'?'Почему при подъёме меняются горизонт и цвет неба? Проверь в отдельном проекте Мастерской. Сохранённые наблюдения останутся без изменений.':'Биіктегенде көкжиек пен аспан түсі неге өзгереді? Шеберханада бөлек жобада тексер. Сақталған бақылаулар өзгермейді.'}</p>
          <button type="button" className="va-topic" data-atlas-start-flight disabled={disabled} onClick={()=>onSpaceWorkshop(hub?'observatory':'earth')}>
            {lang==='ru'?'Исследовать в полёте':'Ұшу кезінде зерттеу'} →
          </button>
        </div>}
        {reading && <SourceComparison lang={lang}/>}
        {charyn && <CharynHistory key={charynReplay?'saved':'open'} lang={lang} mode={mode}
          fresh={freshEntry} initial={last==='profession:evidence-curator'?'curator':'historian'}
          onCreate={disabled?undefined:onCharynProject} replay={charynReplay}/>}
        {weather && <WeatherRole lang={lang} fresh={freshEntry} onExplore={exploreAs}/>}
        {profession && <EarthRole key={profession} id={profession} lang={lang} fresh={freshEntry} onExplore={exploreAs}/>}
        {roles.length > 0 && <section className="va-roles" data-role-paths aria-labelledby="va-roles-heading">
          <h2 id="va-roles-heading">{lang === 'ru' ? 'Кто изучает Землю?' : 'Жерді кім зерттейді?'}</h2>
          <ul className="va-list">{roles.map(role => <Row key={role.id} item={role}
            description={role.why} select={follow} related/>)}</ul>
        </section>}
        {node && !explorer && (!branch || branch === 'signal') && node.group !== 'light' && node.group !== 'guide' &&
          <Evidence key={node.id} lang={lang} group={node.id.endsWith(':print-art')||node.id==='concept:print-contrast'?'art':node.group}/>}
      </div>
      {node && <div className="va-intro va-lesson">
        {finding}
        <School key={node.id} id={node.id} lang={lang} select={follow} grade={focusGrade}/>
        {tool && <button className="v1-btn" type="button" data-atlas-blank={tool} disabled={disabled}
          onClick={() => onStart(tool)}>{t.start[tool]}</button>}
      </div>}
      {node && <section className="va-links" aria-labelledby="va-related">
        <h2 id="va-related" ref={links} tabIndex={-1}>{hub ? (lang === 'ru' ? 'Что тебе интересно?' : 'Саған не қызық?') :
          action ? (lang==='ru'?'Что можно попробовать?':'Нені байқап көруге болады?') : t.related}</h2>
        <ul className="va-list">{related.map(link =>
          <Row key={link.id} item={hub ? {...link, title:link.why} : link} description={hub ? link.title : link.why}
            meta={hub ? undefined : link.kind} select={follow} related/>
        )}</ul>
        {skills.length > 0 && <>
          <h2>{lang==='ru'?'Какие знания пригодятся?':'Қандай білім қажет?'}</h2>
          <ul className="va-list" data-role-skills={action?.id}>{skills.map(skill=>
            <Row key={skill.id} item={skill} description={skill.why} select={follow} related/>)}</ul>
        </>}
        <aside className="va-outside"><h2>{t.outside}</h2><p>{outside}</p></aside>
      </section>}
    </article>
  </div>
}
