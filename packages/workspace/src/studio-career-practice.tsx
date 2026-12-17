import {useId,useLayoutEffect,useRef,useState} from 'react'
import {careerProbe,compareCareerMeasurement,readCareerStudy} from './studio-career-case'
import type {StudioStudyContext} from './studio-context-study'

type Lang='ru'|'kk'
type Verdict=ReturnType<typeof compareCareerMeasurement>
type Material=NonNullable<Awaited<ReturnType<typeof readCareerStudy>>>
export function StudioCareerPractice({language,context,onBack}:{language:Lang;context:StudioStudyContext;onBack:()=>void}){
 const t=(ru:string,kk:string)=>language==='ru'?ru:kk
 const id=useId(),heading=useRef<HTMLHeadingElement>(null)
 const [probe]=useState(()=>careerProbe(context)),control=probe.control
 const offset=(control.initial-control.min)/control.step
 const step=Math.abs(offset-Math.round(offset))<1e-8?control.step:'any'
 const [value,setValue]=useState(control.initial),[prediction,setPrediction]=useState<Verdict>()
 const [checked,setChecked]=useState(false)
 const [material,setMaterial]=useState<Material|'loading'|'missing'>()
 const base=probe.measure(control.initial),test=checked?probe.measure(value):null
 const result=test?compareCareerMeasurement(base,test):undefined
 const n=new Intl.NumberFormat(language,{maximumFractionDigits:6,useGrouping:false})
 const describe={less:t('Результат уменьшится','Нәтиже азаяды'),same:t('Результат не изменится','Нәтиже өзгермейді'),
  more:t('Результат увеличится','Нәтиже артады'),blocked:t('Сравнение недоступно','Салыстыру мүмкін емес')}
 const change=(next:number)=>{setValue(next);setPrediction(undefined);setChecked(false)}
 const show=(measure:typeof base)=>measure.value===null?t('недоступно','қолжетімсіз'):n.format(measure.value)+' '+probe.unit[language]
 useLayoutEffect(()=>{heading.current?.focus()},[])
 return <section data-studio-career={context.kind} className="studio-career-practice" aria-labelledby={id}>
  <h3 id={id} ref={heading} tabIndex={-1}>{t('Проба профессии','Мамандық сынағы')}: {probe.role[language]}</h3>
  <p>{probe.action[language]}</p>
  <p data-career-base={base.value??'unavailable'}>{t('Исходные условия','Бастапқы шарттар')}: {show(base)}.</p>
  <label>{control.label[language]}{' '}
   {control.choices?<select value={value} data-career-control onChange={e=>change(Number(e.currentTarget.value))}>
    {control.choices.map((caption,i)=><option key={i} value={i}>{caption[language]}</option>)}
   </select>:<><input type="range" data-career-control min={control.min} max={control.max} step={step} value={value}
    onChange={e=>change(e.currentTarget.valueAsNumber)}/><span>{n.format(value)}</span></>}
  </label>
  <fieldset><legend>{t('Что изменится после этой правки?','Бұл өзгерістен кейін не болады?')}</legend>
   {(Object.keys(describe) as Verdict[]).map(key=><label key={key}><input type="radio" name={id} checked={prediction===key}
    data-career-predict={key} onChange={()=>{setPrediction(key);setChecked(false)}}/>{describe[key]}</label>)}
  </fieldset>
  <button type="button" data-career-compare disabled={value===control.initial||!prediction} onClick={()=>setChecked(true)}>
   {t('Сравнить на копии условий','Шарттар көшірмесінде салыстыру')}
  </button>
  {test&&result&&<p role="status" data-career-outcome={result} data-career-match={String(result===prediction)} data-career-value={test.value??'unavailable'}>
   {t('После изменения','Өзгерістен кейін')}: {show(test)}.{' '}
   {result===prediction?t('Прогноз совпал.','Болжам сәйкес келді.'):t('Прогноз не совпал. Сравни исходное и новое значения.','Болжам сәйкес келмеді. Бастапқы және жаңа мәндерді салыстыр.')}
   {test.reason&&' '+test.reason[language]}
  </p>}
  <div className="studio-career-actions">
   <button type="button" data-career-open-material disabled={material==='loading'} onClick={async()=>{
    setMaterial('loading')
    try{setMaterial(await readCareerStudy(probe.lesson,language)??'missing')}catch{setMaterial('missing')}
   }}>{t('Что изучить дальше','Әрі қарай не оқу керек?')}</button>
   <button type="button" data-career-back onClick={onBack}>{t('К пояснению','Түсіндірмеге оралу')}</button>
  </div>
  {material==='loading'?<p role="status">{t('Открываю материал…','Материал ашылып жатыр…')}</p>:
   material==='missing'?<p role="status" data-career-material-unavailable>{t('Материал сейчас недоступен. Проба и твоя работа по-прежнему открыты.',
    'Материал қазір қолжетімсіз. Сынақ пен өз жұмысың ашық күйінде қалды.')}</p>:
    material&&<div data-career-material><h4>{material.title}</h4><p>{material.excerpt}</p>
     <a href={material.href} target="_blank" rel="noopener noreferrer">{t('Открыть урок отдельно','Сабақты бөлек ашу')}</a>
    </div>}
 </section>
}
