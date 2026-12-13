import {useId, useState} from 'react'
import type {Language,ReadingMode} from './model'
import {relatedV1,type V1Result} from './v1-graph'

// Settings here are choices, not an assessment. Never infer them from age,
// errors or navigation. Only explicit depth overrides live in this tab.
// kk_review_pending
const levels = ['guided','compare','studio'] as const
const text = {
  ru:{guided:'Наглядно',compare:'Разобраться',studio:'Углубиться',label:'Объяснение',
    base:'Как на главной',area:'В этом разделе',help:'С чего начать?',hide:'Дальше самостоятельно',
    scope:'Выбор действует только для этой области в текущей вкладке.'},
  kk:{guided:'Көрнекі түрде',compare:'Түсініп көрейік',studio:'Тереңірек',label:'Түсіндіру',
    base:'Басты беттегідей',area:'Осы бөлімде',help:'Неден бастаймын?',hide:'Әрі қарай өзім',
    scope:'Бұл таңдау осы қойындыдағы бір бағытқа ғана қатысты.'}
} as const

function level(value: unknown): ReadingMode|'auto' {
  return levels.find(item=>item===value) ?? 'auto'
}

function read(key:string) {
  try {return level(sessionStorage.getItem(key))}
  catch {return 'auto' as const}
}

// A request for a starting example is separate from the depth selector.
// Use an adjacent real use case, not a second hand-written catalogue.
function StartingPoint({node,mode,lang,follow}:{node:V1Result,mode:ReadingMode,lang:Language,follow:(id:string)=>void}) {
  const [show,setShow]=useState(false)
  const id=useId()
  const t=text[lang]
  const paths=relatedV1(node.id,lang)
  // On an Earth field assignment only its own action can carry the finding.
  const fieldRole=paths.some(link=>link.relation==='investigates' && link.id==='phenomenon:space-earth')
  const links=fieldRole ? paths.filter(link=>link.relation!=='performs') : paths
  const order=mode==='guided'?['phenomenon','action','interest']:
    mode==='compare'?['concept','subject','action']:['profession','action','template']
  const example=order.map(prefix=>links.find(link=>link.id.startsWith(prefix+':'))).find(Boolean) ?? links[0]
  if (!example) return null
  return <>
    <button type="button" className="va-topic" data-topic-help aria-expanded={show} aria-controls={id}
      onClick={()=>setShow(!show)}>{show?t.hide:t.help}</button>
    <div id={id} aria-live="polite">{show && <div data-topic-example={example.id}>
      <p>{mode==='guided'?example.why:example.detail}</p>
      {mode==='studio' && <p>{example.why}</p>}
      <button type="button" className="va-topic" data-topic-follow={example.id}
        onClick={()=>follow(example.id)}>{example.title} <span aria-hidden="true">→</span></button>
    </div>}</div>
  </>
}

export function useTopicDepth(node:V1Result|undefined,lang:Language,preset:ReadingMode,follow:(id:string)=>void) {
  const [memory,setMemory]=useState<Partial<Record<string,ReturnType<typeof level>>>>({})
  if (!node) return {mode:preset,controls:null}
  // Print economics and visual composition share an activity, not a discipline.
  const domain=node.id.endsWith(':print-art')||node.id==='concept:print-contrast'?'art':node.group
  const key='bagyt:topic-depth:v1:'+domain
  const chosen=memory[key]??read(key)
  const mode=chosen==='auto'?preset:chosen
  const t=text[lang]
  function change(value:string) {
    const next=level(value)
    setMemory(current=>({...current,[key]:next}))
    try {
      if(next==='auto')sessionStorage.removeItem(key)
      else sessionStorage.setItem(key,next)
    }catch { /* Navigation within this Atlas remains usable even without storage. */ }
  }
  const controls=<details key={'depth:'+node.id} className="va-depth" data-topic-options={domain}
      data-i18n-status={lang==='kk'?'kk_review_pending':undefined}>
    <summary>{t.label} · {t[mode]}</summary>
    <label>{t.area}
      <select data-topic-depth value={chosen} onChange={e=>change(e.currentTarget.value)}>
        <option value="auto">{t.base} · {t[preset]}</option>
        {levels.map(item=><option key={item} value={item}>{t[item]}</option>)}
      </select>
    </label>
    <small>{t.scope}</small>
    <StartingPoint node={node} mode={mode} lang={lang} follow={follow}/>
  </details>
  return {mode,controls}
}
