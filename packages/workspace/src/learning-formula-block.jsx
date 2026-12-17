import React,{useState} from 'react'
import {textFor} from './learning-model.mjs'

export function FormulaBlock({step,locale,canOpen,open}){
 const [busy,setBusy]=useState(false),[failed,setFailed]=useState(false)
 const t=(ru,kk)=>locale==='kk'?kk:ru,l=value=>textFor(value,locale)
 const f=new Intl.NumberFormat(locale==='kk'?'kk-KZ':'ru-KZ',{maximumFractionDigits:6})
 const math=step.example,photo=math.kind==='photometry-pair'
 const input=photo?[
  ['A · r/r₀',f.format(math.distanceA)],['B · r/r₀',f.format(math.distanceB)],
  ['A, B · L/L₀',f.format(math.luminosity)],[t('Фон, в долях F₀','Фон, F₀ үлесі'),f.format(math.background)]
 ]:[
  [t('Полный набор, без единиц','Толық жинақ, өлшемсіз'),math.values.map(v=>f.format(v)).join(' · ')],
  [t('Размер выборки','Іріктеме көлемі'),String(math.size)],[t('Ключ выборки','Іріктеме кілті'),String(math.seed)]
 ]
 return <div className="learning-formula" data-learning-formula={step.id} aria-labelledby={'formula-'+step.id}>
  <h3 id={'formula-'+step.id}>{l(step.title)}</h3>
  <p>{l(step.prompt)}</p>
  <p className="learning-formula-expression"><code data-formula-expression>{step.expression}</code></p>
  <table className="learning-formula-terms">
   <caption>{t('Обозначения, смысл и единицы','Белгілер, мағынасы және бірліктері')}</caption>
   <thead><tr><th scope="col">{t('Знак','Белгі')}</th><th scope="col">{t('Что означает','Нені білдіреді')}</th><th scope="col">{t('Единица','Бірлік')}</th></tr></thead>
   <tbody>{step.terms.map(term=><tr key={term.symbol}>
    <th scope="row"><code>{term.symbol}</code></th><td>{l(term.meaning)}</td><td data-formula-unit>{l(term.unit)}</td>
   </tr>)}</tbody>
  </table>
  <h4>{t('Допущения','Жорамалдар')}</h4><ul>{step.assumptions.map((a,i)=><li key={i}>{l(a)}</li>)}</ul>
  <h4>{t('Исходные данные примера','Мысалдың бастапқы деректері')}</h4>
  <dl className="learning-formula-inputs" data-formula-inputs>{input.map(([name,value])=><div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
  <p data-formula-calculation>{l(step.calculation)}</p>
  <p className="learning-formula-result">
   {photo?t('Ожидаемое отношение A/B без фона','Фонсыз күтілетін A/B қатынасы'):t('Ожидаемое среднее полного набора','Толық жинақтың күтілетін орташа мәні')}: <output data-formula-result={math.expected}>{f.format(math.expected)}</output>
  </p>
  <p><a href={step.href} referrerPolicy="no-referrer">{t('Источник метода','Әдіс дереккөзі')}: {l(step.credit)}</a></p>
  <button type="button" className="bagyt-learning__model" data-formula-open-project disabled={!canOpen||busy} onClick={async()=>{
   if(!canOpen||busy)return
   setFailed(false);setBusy(true)
   try { if(!await open())setFailed(true) }catch{setFailed(true)} finally{setBusy(false)}
  }}>{busy?t('Открываю опыт…','Тәжірибе ашылып жатыр…'):t('Создать отдельный опыт с этими данными','Осы деректермен бөлек тәжірибе құру')}</button>
  {(!canOpen||failed)&&<p role="status" data-formula-project-unavailable>{t(
   'Связанный проект здесь недоступен. Исходные данные, расчёт и задания можно изучить в уроке.',
   'Байланысты жоба осы жерде қолжетімсіз. Бастапқы деректерді, есептеуді және тапсырмаларды сабақта қарай аласың.')}</p>}
 </div>
}
