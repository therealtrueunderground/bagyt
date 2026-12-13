import { useRef, useState } from 'react'
import type { ExploreProps } from './index'
import { copy, entries, entryForQuery, modes, paths, routeOrder, scaleExample, searchTerms } from './copy'
import type { Entry, Path } from './copy'
import { isKnownArtifact, matches } from './model'
import type { Language } from './model'
import { parseFocus, related, startingPoint } from './connections'
import type { Focus } from './connections'
import './discovery.css'

const messages = {
  ru: {
    resume:'Продолжить',back:'Назад',topic:'Связи',ways:'Другой взгляд',next:'Попробуй ещё',follow:'Куда дальше?',
    modes:'Как работать',tools:['Рассказать','Наблюдать','Издать'],
    outside:'Вне экрана', inspect:'Что проверить', result:'Что получится',
    example:'Пример из программы РК',source:'Источник, 2022 (PDF, русский)', places:'Чарынский каньон · Казахстан',
    foot:'Фото: kalpaktravel, 2019.', changes:'Wikimedia уменьшила снимок. Кадр зависит от экрана.',
    alt:'Скалы Чарынского каньона. Вдоль извилистой дороги видны тёмные пятна.',
    direction:'Направление',jump:'Все',skip:'К выбранному занятию',empty:'Такого направления пока нет. Попробуй другой запрос.',
    field:{
      guide:'Как за 20 секунд описать каменные башни на двух языках тому, кто здесь не был?',
      print:'Группе нужен путеводитель по каньону. Что выгоднее: напечатать сразу 30 штук или два раза по 15?',
      nature:'Вдоль дороги видны тёмные пятна. Как проверить, что это растения, а не камни или тени?'
    },
    actions: {
      guide:'Покажи снимок другу. Что он заметил в нём только после твоего рассказа?',
      nature:'Посмотри на ближайшее дерево. Опиши край листа, не называя вид. Сможет ли кто-то найти его?',
      print:'Возьми два отпечатанных издания. Какие расходы у них общие, а какие зависят от количества копий?',
      workshop:'Измерь дверной проём и перенеси его на бумагу. Что изменится, если взять другой масштаб?',
      evidence:'Найди старое приглашение. По чему ещё можно узнать, состоялось ли событие?',
      light:'Сравни две тени на стене. Что изменится, если поднести ладонь ближе к лампе?'
    }
  },
  kk: {
    resume:'Жалғастыру',back:'Артқа',topic:'Байланыстар',ways:'Басқа қырынан',next:'Тағы байқап көр',follow:'Енді қайда?',
    modes:'Жұмыс тәсілі',tools:['Әңгімелеу','Бақылау','Басып шығару'],
    outside:'Экраннан тыс',inspect:'Нені тексересің?',result:'Нәтиже',
    example:'ҚР бағдарламасынан мысал',source:'Дереккөз, 2022 (PDF, орысша)',places:'Шарын шатқалы · Қазақстан',
    foot:'Фото: kalpaktravel, 2019.',changes:'Суретті Wikimedia кішірейтті. Көрінетін бөлігі экранға қарай өзгереді.',
    alt:'Шарын шатқалының жартастары. Ирек жолдың жиегінде қара дақтар көрінеді.',
    direction:'Бағыт',jump:'Барлығы',skip:'Таңдалған іске өту',empty:'Әзірге мұндай бағыт жоқ. Басқа сөзбен іздеп көр.',
    field:{
      guide:'Бұл жерді көрмеген адамға тас мұнараларды 20 секундта екі тілде қалай сипаттайсың?',
      print:'Топқа Шарын туралы жолсілтеме керек. Бірден 30 дана басқан тиімді ме, әлде екі рет 15 данадан ба?',
      nature:'Жол жиегінде қара дақтар көрінеді. Олардың тас не көлеңке емес, өсімдік екенін қалай тексересің?'
    },
    actions:{
      guide:'Суретті досыңа көрсет. Ол сенің әңгімеңді естігеннен кейін ғана нені байқады?',
      nature:'Жақын маңдағы ағаштың атын атамай, жапырағының жиегін сипатта. Оны біреу таба ала ма?',
      print:'Екі басылымды салыстыр. Қай шығын екеуіне де ортақ, ал қайсысы дана санына байланысты?',
      workshop:'Есіктің енін өлшеп, қағазға түсір. Басқа масштаб алсаң, не өзгереді?',
      evidence:'Ескі шақыру қағазын тап. Оқиғаның болғанын тағы қандай дерек растай алады?',
      light:'Қабырғадағы екі көлеңкені салыстыр. Алақаныңды шамға жақындатсаң, не өзгереді?'
    }
  }
}

export function ComparePair({lang, choices, open}: {lang:Language; open:(path:Path)=>void; choices:Path[]}) {
  const t = copy[lang]
  const [pair, setPair] = useState<[Path,Path] | null>(null)
  const left = choices[0]
  const right = choices[1]
  if (!left || !right) return null
  // Reconcile a narrowed search without losing the previous pair on clearing it.
  const selected: [Path,Path] = pair && pair.every(p => choices.includes(p)) ? pair : [left,right]
  function choose(index: number, path: Path) {
    // Choosing the other side swaps the columns; never compare a project with itself.
    const [a,b] = selected
    setPair(index === 0 ? [path, path === b ? a : b] : [path === a ? b : a, path])
  }
  return <details className="bj-compare">
    <summary>{t.compareWork}</summary>
    <div>
      {selected.map((id,index) => {
        const route = t.routes[id]
        return <div className="bj-comparison" key={index} data-compare={id}>
          <select aria-label={index === 0 ? t.left : t.right} value={id}
            onChange={e => choose(index,e.currentTarget.value as Path)}>
            {choices.map(path => <option key={path} value={path}>{t.routes[path].tool}</option>)}
          </select>
          <dl aria-live="polite">
            <dt>{t.result}</dt><dd>{route.output}</dd>
            <dt>{t.starts.subject.name}</dt><dd>{route.topic}</dd>
            <dt>{t.starts.profession.name}</dt><dd>{t.starts.profession.links[id].title}</dd>
            <dt>{t.decide}</dt><dd>{route.decision}</dd>
          </dl>
          <button type="button" className="btn secondary" data-open={id} onClick={() => open(id)}>{route.action}</button>
        </div>
      })}
    </div>
  </details>
}

export function Scale({lang}: {lang: Language}) {
  const [scale,setScale] = useState(50)
  const t = copy[lang]
  return <div className="bj-extras">
      <details>
        <summary>{t.explainScale}</summary>
        <div className="bj-scale" role="group" aria-label={t.scale}>
          {[25,50,100].map(n => <button key={n} type="button" aria-pressed={n === scale} onClick={() => setScale(n)}>1:{n}</button>)}
          <output>120 {t.cm} → {(120 / scale).toLocaleString(lang)} {t.cm} {t.cmOnPaper}</output>
        </div>
        <div className="bj-scale-strip" aria-hidden="true"><span style={{width:(2500 / scale)+'%'}}/></div>
        <p>{t.plan}</p>
      </details>
    </div>
}

const fieldRoutes: Focus[] = [
  {entry:'profession',path:'guide'}, {entry:'topic',path:'nature'}, {entry:'goal',path:'print'}
]

export function fieldBrief(lang: Language, path: string) {
  if (path !== 'guide' && path !== 'nature' && path !== 'print') return
  const m = messages[lang]
  return {
    title:m.places, question:m.field[path], alt:m.alt, credit:m.foot+' '+m.changes,
    attributionUrl:'https://commons.wikimedia.org/wiki/File:Kazakhstan,_Charyn_Canyon.jpg',
    licenseUrl:'https://creativecommons.org/licenses/by/2.0/'
  }
}

function FieldNote({lang,path,choose,sourceImage}: {lang:Language; path:Path; choose?:(next:Focus)=>void; sourceImage:string}) {
  const brief = fieldBrief(lang,path)
  if (!brief) return null
  const m = messages[lang]
  return <figure className="learn-source" data-source-place="charyn">
    <img src={sourceImage} alt={brief.alt} width="1280" height="960" referrerPolicy="no-referrer"/>
    <figcaption>
      <b>{brief.title}</b>
      <p>{brief.question}</p>
      {choose && <div role="group" aria-label={m.places} className="learn-switch">
        {fieldRoutes.map((node,i)=><button type="button" key={node.path} aria-pressed={node.path===path}
          data-place={node.path} onClick={()=>choose(node)}>{m.tools[i]}</button>)}
      </div>}
      <small>{brief.credit}{' '}
        <a href={brief.attributionUrl} target="_blank" rel="noreferrer noopener" referrerPolicy="no-referrer">Wikimedia Commons</a>
        {' · '}<a href={brief.licenseUrl} target="_blank" rel="noreferrer noopener" referrerPolicy="no-referrer">CC BY 2.0</a>.
      </small>
    </figcaption>
  </figure>
}

function readEntry(): Focus | undefined {
  // An exact, public topic id is the only data accepted from the marketing site.
  if (typeof window === 'undefined') return
  return parseFocus(window.history.state?.bagytTopic, entries, paths) ??
    parseFocus(new URLSearchParams(window.location.search).get('topic'), entries, paths)
}

function remember({entry,path}: Focus) {
  // Restore the current node on Back. No search terms, prior steps, or
  // private projects go into the URL, persistent storage, or telemetry.
  try {window.history.replaceState({...window.history.state,bagytTopic:entry+':'+path},'')} catch { /* blocked history still allows navigation */ }
}

export function LearningSpace({lang, view, mode, setMode, open, onPortfolio, resumeProject, savedArtifact, sourceImage}: ExploreProps) {
  const library = view === 'library'
  const [selection, select] = useState<Focus|undefined>(() => library ? undefined : readEntry())
  const [trail, record] = useState<Focus[]>([])
  const [query, search] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const results = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const t = copy[lang], m = messages[lang]
  const guided = mode === 'guided'
  const base = selection ?? startingPoint(mode)
  const entry = library ? 'goal' : entryForQuery(query) ?? base.entry
  const choices = routeOrder[entry].filter(key => matches(query,searchTerms.get(key) ?? ''))
  const path = choices.includes(base.path) ? base.path : choices[0]
  const active = path && {entry,path}
  const label = (key: Entry) => guided ? t.starts[key].easy : t.starts[key].name
  const latest = trail.at(-1)
  const existing = isKnownArtifact(savedArtifact) ? savedArtifact : undefined
  const current = path && t.starts[entry].links[path]
  const route = path && t.routes[path]
  const name = (p:Path) => library ? t.routes[p].tool : t.starts[entry].links[p].title

  function go(next:Focus, back = false) {
    if (back) record(steps=>steps.slice(0,-1))
    else if (active && (active.path !== next.path || active.entry !== next.entry))
      record(steps=>[...steps.slice(-11),active])
    search('')
    select(next)
    if (!library) remember(next)
    requestAnimationFrame(()=>heading.current?.focus())
  }

  function visit(p: Path) {
    if (!library) remember({path:p,entry})
    open(p)
  }

  const nextLinks = (['profession','subject','topic','goal','interest'] as const).filter(e=>e!==entry)
  return <div className="learning-space" lang={lang} data-reading={mode} data-library={library || undefined} data-searching={!!query||undefined}>
    <div className="learn-toolbar">
      <div role="search" className="bj-search learn-search" aria-label={t.find}>
        <label className="visually-hidden" htmlFor="bj-query">{t.find}</label>
        <input type="search" ref={input} id="bj-query" value={query} maxLength={96} autoComplete="off"
          placeholder={t.search+' · '+t.examples} aria-controls="bj-results"
          onChange={e=>search(e.currentTarget.value)}
          onKeyDown={e=>{
            if (e.nativeEvent.isComposing) return
            if (e.key==='Enter'&&active) go(active)
            if (e.key==='Escape') search('')
          }}/>
        {query && <button type="button" aria-label={t.clear} onClick={()=>{search('');input.current?.focus()}}>×</button>}
      </div>
      <div className="learn-modes" role="group" aria-label={m.modes}>
        {modes.map(key=><button type="button" key={key} data-mode={key} aria-pressed={key===mode}
          onClick={()=>setMode(key)}>{t.modes[key]}</button>)}
      </div>
    </div>
    <div className="learn-workspace">
      <nav aria-label={library?t.library:t.start} className="learn-nav">
        {!library && <div className="learn-directory">
          <label htmlFor="learn-entry">{m.direction}</label>
          <select id="learn-entry" data-entry-select="" value={entry} aria-label={t.start}
            onChange={e=>go({entry:e.currentTarget.value as Entry,path:path??base.path})}>
            {entries.map(k=><option key={k} value={k}>{label(k)}</option>)}
          </select>
          {choices.length>1 && !query && <button type="button" className="learn-jump" aria-controls="bj-results"
            onClick={()=>results.current?.querySelector<HTMLButtonElement>('[data-node]')?.focus()}>
            {m.jump} ({choices.length}) ↓
          </button>}
        </div>}
        {library && <h2>{t.library}</h2>}
        <span className="visually-hidden" role="status">{t.found}: {choices.length}</span>
        <div id="bj-results" ref={results} data-start={entry}>
          {active && <button type="button" className="learn-skip" onClick={()=>heading.current?.focus()}>{m.skip}</button>}
          {choices.map(p=><div className="learn-row" key={p} data-selected={p===path||undefined}>
            <button type="button" data-node={entry+':'+p} aria-current={p===path?'true':undefined}
              onClick={()=>go({entry,path:p})}>{name(p)}</button>
            {p!==path && <button type="button" data-journey={p} data-tool={library?p:undefined} className="learn-direct"
              aria-label={t.routes[p].action} title={t.routes[p].action} onClick={()=>visit(p)}>↗</button>}
          </div>)}
        </div>
        {(onPortfolio || resumeProject) && <div className="learn-personal">
          {resumeProject && <button type="button" data-resume="" onClick={resumeProject.open}>
            <span>{m.resume}</span><bdi>{resumeProject.title}</bdi>
          </button>}
          {onPortfolio && <button type="button" onClick={onPortfolio}>{t.portfolio} →</button>}
        </div>}
      </nav>
      {path && current && route ? <section className="learn-focus" data-focus-node={entry+':'+path} aria-labelledby="learn-question">
        <div className="learn-context">
          {latest && <button type="button" className="learn-back" onClick={()=>go(latest,true)}>← {m.back}</button>}
          <span>{route.topic}</span>
        </div>
        <div className="learn-feature">
          <div className="learn-intent">
            <h1 id="learn-question" ref={heading} tabIndex={-1}>{name(path)}</h1>
            <p>{guided ? current.try : library ? route.goal : current.why}</p>
            <button className="learn-open" type="button" data-journey={path} data-tool={library?path:undefined}
              onClick={()=>visit(path)}>{route.action} <span aria-hidden="true">→</span></button>
            {path==='evidence' && existing && <p>{existing.confirmed?t.inProject:t.draftInProject}</p>}
            {!guided && <dl>
              <dt>{mode==='studio'?t.starts.profession.name:m.result}</dt>
              <dd>{mode==='studio'?t.starts.profession.links[path].title:route.output}</dd>
              <dt>{mode==='studio'?m.inspect:t.decide}</dt>
              <dd>{mode==='studio'?t.challenge[path]:route.decision}</dd>
            </dl>}
          </div>
          {sourceImage && <FieldNote lang={lang} path={path} sourceImage={sourceImage} choose={library||guided?undefined:go}/>}
        </div>
        {path==='workshop' && !library && <aside className="learn-scale">
          <Scale lang={lang}/>
          {!guided && <p>{m.example}: {scaleExample[lang]} · {scaleExample.objective} ·{' '}
            <a href={scaleExample.source} target="_blank" rel="noreferrer noopener" referrerPolicy="no-referrer">{m.source}</a></p>}
        </aside>}
        {mode==='compare' && choices.length>1 &&
          <ComparePair lang={lang} open={visit}
            choices={[path,...choices.filter(p=>p!==path)]}/>}
        {!library && <div className="learn-connections">
          <section>
            <h2>{guided?m.follow:m.topic}</h2>
            {nextLinks.slice(0,guided?2:4).map(key=>
              <button key={key} type="button" data-follow={key+':'+path} onClick={()=>go({entry:key,path})}>
                <small>{label(key)}</small>
                <strong>{t.starts[key].links[path].title}</strong><span aria-hidden="true">→</span>
              </button>)}
          </section>
          <section>
            <h2>{guided?m.next:m.ways}</h2>
            {related(path,lang).slice(0,guided?1:undefined).map(item=>
              <button key={item.path} type="button" data-follow={'interest:'+item.path}
                onClick={()=>go({entry:'interest',path:item.path})}>
                <strong>{t.routes[item.path].tool}</strong>
                <span aria-hidden="true">→</span>
                <span className="learn-reason">{guided?t.starts.interest.links[item.path].try:item.reason}</span>
              </button>)}
          </section>
        </div>}
        <aside className="learn-outside">
          <h2>{m.outside}</h2><p>{m.actions[path]}</p>
          {library && <button type="button" onClick={()=>open('explore')}>{t.browse} →</button>}
        </aside>
      </section> : <section className="learn-empty">
        <h1 role="status">{m.empty}</h1>
        <button type="button" onClick={()=>{search('');input.current?.focus()}}>{t.clear}</button>
      </section>}
    </div>
  </div>
}
