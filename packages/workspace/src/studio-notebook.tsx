import {useId,useMemo,useState,type ReactNode} from 'react'
import type {ObservationSheet} from './studio-observation'
import {observationLabel,observationValue} from './studio-observation-labels'
import {chartScale,lineColors,notebookCSV,notebookJSON,notebookSVG} from './studio-notebook-export'
import {ProjectTransfer} from './project-transfer'
import './studio-inspector.css'
export {notebookCSV} from './studio-notebook-export'

export type StudioNotebookEntry={
 id:string;at:string;title:string;prediction?:string;conclusion?:string;
 measures:readonly {label:string;value:number;unit:string}[];details?:ReactNode;
 evidence?:ObservationSheet;legacyModel?:string;
 series?:{origin:'recorded'|'derived';label:string;unit:string;xLabel:string;xUnit:string;points:readonly (readonly [number,number])[]}
}
type Language='ru'|'kk'
function Sheet({entry:e,language}:{entry:StudioNotebookEntry;language:Language}){
 const t=(ru:string,kk:string)=>language==='ru'?ru:kk,id=useId()
 const [expanded,setExpanded]=useState(false)
 const sheet=e.evidence
 if(!sheet)return <small data-studio-archive>{t('Архив: таблица не была записана.','Мұрағат: кесте жазылмаған.')} {e.legacyModel??t('Версия модели неизвестна.','Модель нұсқасы белгісіз.')}</small>
 return <div className="studio-sheet" data-studio-sheet={sheet.model}>
  <button type="button" aria-expanded={expanded} aria-controls={id} data-studio-sheet-toggle onClick={()=>setExpanded(!expanded)}>
   {expanded?'−': '+'} {t('Источник и таблица опыта','Дереккөз бен тәжірибе кестесі')}</button>
  <div id={id} hidden={!expanded}>
   <p>{t('Учебная модель','Оқу моделі')}: <strong>{observationLabel(sheet.module,language)}</strong> · {sheet.model}<br/>
    <time dateTime={e.at} title={e.at}>{new Date(e.at).toLocaleString(language==='ru'?'ru-KZ':'kk-KZ')}</time> · {t('Запись','Жазба')} {e.id}</p>
   <p>{t('Таблица приложена к записи. Здесь значения без экранного округления.',
    'Кесте жазбаға тіркелген. Мұндағы мәндер дөңгелектелмеген.')}</p>
   {(['parameters','results'] as const).map(k=><div key={k}>
    <strong>{k==='parameters'?t('Условия','Шарттар'):t('Результаты','Нәтижелер')}</strong>
    <dl data-studio-table={k}>{sheet.attachment[k].map(([label,value,unit])=><div key={label}><dt>{observationLabel(label,language)}</dt><dd>{observationValue(label,value,unit,language)}</dd></div>)}</dl>
   </div>)}
  </div>
 </div>
}
export function StudioNotebook({language,entries,title,downloadName='bagyt-observations.csv'}:{
 language:Language;entries:readonly StudioNotebookEntry[];title?:string;downloadName?:string
}){
 const t=(ru:string,kk:string)=>language==='ru'?ru:kk,id=useId()
 const [report,setReport]=useState<string|null>(null),[failed,setFailed]=useState(false)
 const [picked,setPicked]=useState<string[]|null>(null)
 const use=picked===null?entries.slice(-2):entries.filter(e=>picked.includes(e.id))
 const groups=new Map<string,StudioNotebookEntry[]>()
 for(const e of use){
  if(!e.series?.points.length)continue
  const key=[e.series.label,e.series.unit,e.series.xLabel,e.series.xUnit].join('\u001f')
  groups.set(key,[...(groups.get(key)??[]),e])
 }
 const fmt=useMemo(()=>new Intl.NumberFormat(language==='ru'?'ru-KZ':'kk-KZ',{maximumFractionDigits:4}),[language])
 const d=(v:string)=>{const val=new Date(v);return Number.isNaN(val.valueOf())?v:val.toLocaleString(language==='ru'?'ru-KZ':'kk-KZ')}
 function toggle(value:string){
  const old=use.map(e=>e.id)
  setPicked(old.includes(value)?old.filter(k=>k!==value):[...old.slice(-1),value])
 }
 function download(plot?:readonly StudioNotebookEntry[],index=0){
  setFailed(false)
  try{
   const text=plot?notebookSVG(plot,language):notebookCSV(use)
   const type=plot?'image/svg+xml':'text/csv;charset=utf-8'
   const url=URL.createObjectURL(new Blob([text],{type}))
   const a=document.createElement('a');a.href=url;a.download=plot?downloadName.replace(/\.csv$/,'-'+(index+1)+'.svg'):downloadName
   try{document.body.appendChild(a);a.click()}finally{a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),30000)}
  }catch{setFailed(true)}
 }
 return <section className="studio-notebook" aria-labelledby={id} data-studio-notebook>
  <header><h3 id={id}>{title??t('Журнал измерений','Өлшемдер журналы')}</h3>
   <div className="studio-export">
    <button type="button" data-studio-notebook-export disabled={!use.length} onClick={()=>download()}>{t('Экспорт CSV','CSV экспорттау')}</button>
    <button type="button" data-studio-notebook-json disabled={!use.length} onClick={()=>setReport(notebookJSON(use,language))}>{t('Отчёт JSON','JSON есебі')}</button>
   </div>
  </header>
  {failed&&<p role="alert">{t('Не удалось создать файл. Данные можно скопировать из отчёта JSON.','Файл жасалмады. Деректерді JSON есебінен көшіруге болады.')}</p>}
  {!!entries.length&&<small>{t('Выбери до двух записей. CSV и JSON включают их прогнозы и выводы.','Екі жазбаға дейін таңда. CSV мен JSON ішінде олардың болжамдары мен қорытындылары бар.')}</small>}
  {!entries.length&&<p>{t('Здесь появятся сохранённые наблюдения.','Сақталған бақылаулар осы жерде көрінеді.')}</p>}
  {!!entries.length&&<div className="studio-notebook-choices" role="group" aria-label={t('Наблюдения для сравнения','Салыстырылатын бақылаулар')}>
   {entries.map((e,i)=><button type="button" key={e.id} data-studio-notebook-item={i+1} aria-pressed={use.includes(e)} onClick={()=>toggle(e.id)}>
    {i+1} · {e.title}<small>{d(e.at)}</small></button>)}
  </div>}
  {Array.from(groups.values()).map((cur,i)=>{
   const series=cur[0]!.series!,scale=chartScale(cur)
   const px=(x:number)=>55+scale.x(x)*248,py=(y:number)=>14+scale.y(y)*68
   const tick=(x:number)=>Math.abs(x)>99999||(x!==0&&Math.abs(x)<.001)?x.toExponential(1):fmt.format(Number(x.toPrecision(4)))
   const measure=series.unit?series.label+' ('+series.unit+')':series.label
   return <figure key={i}><figcaption>{measure} · {series.xLabel} {series.xUnit}</figcaption>
    <svg viewBox="0 0 330 105" role="img" aria-label={measure+' · '+t('общая шкала','ортақ шкала')} data-studio-notebook-graph>
     <path d={'M55 14V82H303 M55 '+py(0)+'H303'} stroke="currentColor" opacity=".44" fill="none"/>
     <text x="2" y={py(scale.y1)+4}>{tick(scale.y1)}</text>{scale.y0!==scale.y1&&<text x="2" y="83">{tick(scale.y0)}</text>}
     <text x={px(scale.x0)} y="100">{tick(scale.x0)}</text>{scale.x1!==scale.x0&&<text x="303" textAnchor="end" y="100">{tick(scale.x1)}</text>}
     {cur.map((e,j)=><polyline key={e.id} points={e.series!.points.map(([x,y])=>px(x)+','+py(y)).join(' ')}
      fill="none" stroke={lineColors[j]} strokeWidth="2.6" strokeDasharray={j%2?'5 3':undefined}/>)}
     {cur.map((e,j)=>{const ps=e.series!.points;return ps.length===1?<circle key={e.id} cx={px(ps[0]![0])} cy={py(ps[0]![1])} r="3" fill={lineColors[j]}/>:null})}
    </svg>
    <ul aria-label={t('Ряды графика','График қатарлары')}>{cur.map((e,j)=><li key={e.id}>
     {j%2?t('Пунктир','Үзік сызық'):t('Сплошная','Тұтас сызық')} · {e.title} · {e.series?.origin==='recorded'?t('записанные точки','жазылған нүктелер'):t('расчёт по условиям','шарттар бойынша есеп')}</li>)}</ul>
    <button type="button" data-studio-notebook-svg={i+1} onClick={()=>download(cur,i)} aria-label={t('Скачать график SVG: ','SVG графигін жүктеу: ')+measure}>{t('График SVG','SVG графигі')}</button>
   </figure>
  })}
  <div className="studio-notebook-reports">
   {use.map(e=><article key={e.id}><h4>{e.title}</h4>
    {e.prediction&&<p>{t('Прогноз','Болжам')}: {e.prediction}</p>}
    {e.conclusion&&<p>{t('Вывод','Қорытынды')}: {e.conclusion}</p>}
    <dl>{e.measures.map((m,i)=><div key={i}><dt>{e.evidence?.module==='int-research'?observationLabel(m.label.replace(' · ','.'),language):m.label}</dt><dd>{fmt.format(m.value)} {m.unit}</dd></div>)}</dl>
    <Sheet entry={e} language={language}/>
    {e.details}
   </article>)}
  </div>
  {report&&<ProjectTransfer lang={language} document={report} close={()=>setReport(null)} decode={v=>v} onImport={()=>{}}
   fileName={downloadName.replace(/\.csv$/,'.json')} exportLabels={{
    title:t('Выбранные наблюдения','Таңдалған бақылаулар'),
    description:t('В отчёте только выбранные записи, их таблицы и графики. Это не резервная копия проекта.',
     'Есепте тек таңдалған жазбалар, олардың кестелері мен графиктері бар. Бұл жобаның сақтық көшірмесі емес.'),
    field:t('Отчёт JSON','JSON есебі'),
   }}/>}
 </section>
}
