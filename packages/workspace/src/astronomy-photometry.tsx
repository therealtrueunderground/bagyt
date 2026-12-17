import {useRef,useState} from 'react'
import {StudioInspector,type StudioBinding} from './studio-inspector'
import {StudioNotebook,type StudioNotebookEntry} from './studio-notebook'
import type {StudioWriteIntent} from './studio-document-core'
import {emptyPhotometry,lightLimits,maxPhotometryTrials,photometryRead,photometrySources,recordLight,type Photometry} from './astronomy-photometry-domain'
import './astronomy-photometry.css'

export function AstronomyPhotometry({value,language,onChange,finishEdit,locked=false}:{
 value?:Photometry|undefined;language:'ru'|'kk';onChange:(v:Photometry,intent?:StudioWriteIntent)=>void;finishEdit:()=>void;locked?:boolean
}){
 const initial=useRef(emptyPhotometry()),p=value??initial.current,t=(ru:string,kk:string)=>language==='ru'?ru:kk
 const [notice,setNotice]=useState('')
 const f=new Intl.NumberFormat(language==='ru'?'ru-KZ':'kk-KZ',{maximumFractionDigits:4})
 const m=photometryRead(p.setup),s=p.setup
 function update(next:Photometry,intent?:StudioWriteIntent){onChange(next,intent);setNotice('')}
 const readings=(v:Photometry['setup'])=>{
  const m=photometryRead(v)
  return [
   {label:'A · r/r₀',value:v.a.distance,unit:'×'},{label:'A · L/L₀',value:v.a.luminosity,unit:'×'},
   {label:'B · r/r₀',value:v.b.distance,unit:'×'},{label:'B · L/L₀',value:v.b.luminosity,unit:'×'},
   {label:t('Фон','Фон'),value:v.background,unit:'F₀'},
   {label:t('Сигнал A / B с фоном','Фонмен A / B сигналы'),value:m.rawRatio,unit:'×'},
   {label:t('Поток A / B без фона','Фонсыз A / B ағыны'),value:m.sourceRatio,unit:'×'},
  ]
 }
 const entries:StudioNotebookEntry[]=p.trials.map(x=>({id:x.id,at:x.at,evidence:x.evidence,title:x.question,prediction:x.prediction,conclusion:x.conclusion,
  measures:readings(x.setup),
  series:{origin:'derived',label:x.setup.subtract?t('Отношение потоков A / B без фона','Фонсыз A / B ағындарының қатынасы'):
    t('Отношение сигналов A / B с фоном','Фонмен A / B сигналдарының қатынасы'),
   unit:'×',xLabel:t('Расстояние B','B қашықтығы'),xUnit:'r₀',points:Array.from({length:20},(_,i)=>{
    const distance=i+1
    return [distance,photometryRead({...x.setup,b:{...x.setup.b,distance}}).ratio] as const
   })}}))
 const conditions=(slot:'a'|'b'):StudioBinding[]=>([
  ['distance',t('Расстояние r/r₀','Қашықтық r/r₀')],['luminosity',t('Светимость L/L₀','Жарқырау қуаты L/L₀')],
 ] as const).map(([id,label])=>({kind:'number',id:'photo-'+slot+'-'+id,label,value:s[slot][id],...lightLimits[id],
  apply:n=>update({...p,setup:{...s,[slot]:{...s[slot],[id]:n}}})}))
 function archive(){
  try{
   const next=recordLight(p,crypto.randomUUID(),new Date().toISOString())
   update(next,false);setNotice(t('Сравнение в журнале. Сохрани проект, чтобы открыть его позже.','Салыстыру журналда. Кейін ашу үшін жобаны сақта.'))
  }catch(error){
   setNotice((error as Error).message==='same'?t('A и B одинаковы. Измени расстояние или светимость хотя бы одного источника.','A мен B бірдей. Кемінде бір көздің қашықтығын не жарқырау қуатын өзгерт.'):
    (error as Error).message==='limit'?t('Журнал заполнен. Для новой серии создай отдельный проект.','Журнал толы. Жаңа серия үшін бөлек жоба құр.'):
    t('Сначала запиши вопрос, прогноз и вывод.','Алдымен сұрақ, болжам және қорытынды жаз.'))
  }
 }
 return <section className="astro-photometry" data-testid="photometry-workspace" inert={locked} aria-labelledby="photometry-title">
  <header>
   <p className="photo-kicker">{t('Наблюдения / Фотометрия','Бақылау / Фотометрия')}</p>
   <h2 id="photometry-title">{t('Почему одна звезда кажется ярче другой?','Неліктен бір жұлдыз екіншісінен жарығырақ көрінеді?')}</h2>
   <p>{t('Сравни два вымышленных источника. Оставь светимость одной и той же, измени расстояние и проверь, во сколько раз меняется поток света. Затем попробуй заставить две разные звезды дать одно показание.',
    'Ойдан шығарылған екі жарық көзін салыстыр. Жарқырау қуатын сол күйде қалдырып, қашықтықты өзгерт те, жарық ағыны неше есе өзгеретінін тексер. Содан кейін екі бөлек жұлдыздан бірдей көрсеткіш алып көр.')}</p>
  </header>
  <div className="photo-grid">
   <section className="photo-conditions">
    <h3>{t('Условия наблюдения','Бақылау шарттары')}</h3>
    <div className="photo-pair">
     <StudioInspector label={t('Источник A','A көзі')} fields={conditions('a')} language={language}/>
     <StudioInspector label={t('Источник B','B көзі')} fields={conditions('b')} language={language}/>
    </div>
    <StudioInspector label={t('Идеальный датчик','Идеал датчик')} language={language} fields={[
     {kind:'number',id:'photo-background',label:t('Фоновый сигнал F/F₀','Фон сигналы F/F₀'),value:s.background,...lightLimits.background,
      apply:background=>update({...p,setup:{...s,background}})},
     {kind:'flag',id:'photo-subtract',label:t('Вычесть известный фон','Белгілі фонды шегеру'),value:s.subtract,
      apply:subtract=>update({...p,setup:{...s,subtract}})},
    ]}/>
   </section>
   <section className="photo-readings">
    <h3>{t('Показания','Көрсеткіштер')}</h3>
    <table><caption>{s.subtract?t('Только свет источника · в долях F₀','Тек көздің жарығы · F₀ үлесі'):
     t('Свет источника вместе с фоном · в долях F₀','Көз жарығы фонмен бірге · F₀ үлесі')}</caption>
     <thead><tr><th scope="col">{t('Источник','Көз')}</th><th scope="col">{t('Показание F/F₀','Көрсеткіш F/F₀')}</th></tr></thead>
     <tbody>{(['a','b'] as const).map(k=>{
      const signal=s.subtract?m[k].clean:m[k].raw
      return <tr key={k}><th scope="row">{k.toUpperCase()}</th><td data-testid={'photometry-value-'+k} data-value={signal}>{f.format(signal)}</td></tr>
     })}</tbody>
    </table>
    <p className="photo-ratio">{t('Отношение A / B','A / B қатынасы')} <output data-testid="photometry-ratio" data-value={m.ratio}>{f.format(m.ratio)}</output></p>
    <p>{t('Для одинаковой светимости удвоение расстояния даёт в 4 раза меньший поток без фона. Если ты изменил сразу расстояние и светимость, одной цифры недостаточно, чтобы определить причину.',
     'Жарқырау қуаты бірдей болса, қашықтықты екі есе арттырғанда фонсыз ағын 4 есе азаяды. Қашықтықты да, жарқырау қуатын да өзгертсең, себебін бір саннан анықтай алмайсың.')}</p>
   </section>
  </div>
  <details className="photo-method"><summary>{t('Модель, реальные применения и ограничения','Модель, нақты қолданыс және шектеулер')}</summary>
   <p><code>F = L/(4πr²)</code> · {t('Свет точечного изотропного источника распределяется по сфере. Здесь r/r₀ и L/L₀ безразмерны, F₀ = L₀/(4πr₀²); датчик прибавляет один и тот же известный фон. Допущения: нет поглощения, шума, рассеяния и насыщения. Это модель относительного потока, не звёздная величина и не реальные данные.',
    'Нүктелік изотропты көздің жарығы сфера бетіне таралады. Мұнда r/r₀ және L/L₀ өлшемсіз, F₀ = L₀/(4πr₀²); датчик бірдей белгілі фонды қосады. Жұтылу, шу, шашырау мен қанығу жоқ. Бұл салыстырмалы ағын моделі, жұлдыздық шама да, нақты дерек те емес.')}</p>
   <p>{t('Астрономы оценивают расстояния по потоку только если знают собственную светимость или калибруют её. Сравни модель с описанием стандартных свечей.',
    'Астрономдар көздің жарқырау қуатын білсе не оны калибрлесе ғана ағыннан қашықтықты бағалайды. Модельді стандартты шырақтардың сипаттамасымен салыстыр.')}{' '}
    <a href={photometrySources.nasa} target="_blank" rel="noopener noreferrer">NASA</a> · <a href={photometrySources.unl} target="_blank" rel="noopener noreferrer">University of Nebraska</a></p>
  </details>
  <section className="photo-journal">
   <h3>{t('Твоя проверка','Өз тексерісің')}</h3>
   <p>{t('Например: можно ли получить одинаковый поток, если B вдвое дальше? Предскажи светимость B, проведи измерение и сравни с прогнозом.',
    'Мысалы: B екі есе алыста болса да, ағын бірдей бола ма? B жарқырау қуатын болжа, өлше де болжаммен салыстыр.')}</p>
   <div className="photo-notes">
    {(['question','prediction','conclusion'] as const).map((key,i)=><label key={key}>{[
     t('Мой вопрос','Менің сұрағым'),t('Прогноз','Болжам'),t('Вывод и оговорки','Қорытынды мен шектеулер')][i]}
     <textarea rows={2} data-testid={'photometry-'+key} maxLength={[160,240,420][i]} value={p[key]} onBlur={finishEdit}
      onChange={event=>update({...p,[key]:event.currentTarget.value},'photometry-'+key)}/></label>)}
   </div>
   <button type="button" className="astro-primary" data-testid="photometry-record" onClick={archive}>{t('Записать сравнение','Салыстыруды жазу')}</button>
   {notice&&<p role="status" data-testid="photometry-notice">{notice}</p>}
   {entries.length>0&&<p>{t('На графике меняется только расстояние B. У каждого опыта свои сохранённые светимость, фон и условие A.',
    'Графикте тек B қашықтығы өзгереді. Әр тәжірибенің өз сақталған жарқырау қуаты, фоны және A шарты бар.')}</p>}
   <StudioNotebook language={language} entries={entries} downloadName="bagyt-photometry.csv"/>
   {p.trials.length>0&&<ol className="photo-repeats">{p.trials.map((x,i)=><li key={x.id}><button type="button" data-testid={'photometry-repeat-'+(i+1)}
    onClick={()=>update({...p,setup:x.setup,question:x.question,prediction:x.prediction,conclusion:''})}>{t('Повторить условия','Шарттарды қайталау')} · {x.question}</button></li>)}</ol>}
  </section>
 </section>
}
