import {useId,useMemo,useState,type ReactNode} from 'react'
import type {ObservationSheet} from './studio-observation'
import {observationLabel,observationValue} from './studio-observation-labels'
import {chartScale,notebookCSV,notebookJSON,notebookSVG} from './studio-notebook-export'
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
const pointsPerPage=12
const axisTitle=(label:string,unit:string)=>unit?label+' ('+unit+')':label

function SeriesValues({entry,language}:{entry:StudioNotebookEntry;language:Language}){
 const t=(ru:string,kk:string)=>language==='ru'?ru:kk
 const [page,setPage]=useState(0)
 const s=entry.series
 if(!s)return null
 const final=Math.max(0,Math.ceil(s.points.length/pointsPerPage)-1),current=Math.min(page,final)
 const at=current*pointsPerPage,visible=s.points.slice(at,at+pointsPerPage)
 const near=new Intl.NumberFormat(language==='ru'?'ru-KZ':'kk-KZ').formatToParts(1.1)
 const decimal=near.find(token=>token.type==='decimal')?.value??'.'
 const exact=(n:number)=>Number.isFinite(n)?String(n).replace('.',decimal):'—'
 return <section className="studio-point-values">
  <h5>{entry.title}</h5>
  <table>
   <caption className="visually-hidden">{t('Точные значения точек','Нүктелердің дәл мәндері')} · {entry.title}</caption>
   <thead><tr>{([['X',s.xLabel,s.xUnit],['Y',s.label,s.unit]] as const).map(([key,label,unit])=>
    <th scope="col" key={key} aria-label={key+' · '+axisTitle(label,unit)}>
     <span className="studio-axis-long" aria-hidden="true">{axisTitle(label,unit)}</span>
     <span className="studio-axis-short" aria-hidden="true">{key}</span>
    </th>)}</tr></thead>
   <tbody>{visible.map(([x,y],i)=><tr key={at+i} data-studio-plot-point={at+i+1}><td>{exact(x)}</td><td>{exact(y)}</td></tr>)}</tbody>
  </table>
  {final>0&&<div className="studio-point-pages">
   <button type="button" data-studio-plot-page="prev" disabled={!current} onClick={()=>setPage(current-1)}>{t('Назад','Артқа')}</button>
   <output aria-live="polite">{at+1}–{at+visible.length} / {s.points.length}</output>
   <button type="button" data-studio-plot-page="next" disabled={current===final} onClick={()=>setPage(current+1)}>{t('Дальше','Келесі')}</button>
  </div>}
 </section>
}

function NotebookChart({entries,language,download}:{entries:readonly StudioNotebookEntry[];language:Language;download:()=>void}){
 const t=(ru:string,kk:string)=>language==='ru'?ru:kk
 const id=useId(),[open,setOpen]=useState(false)
 const series=entries[0]!.series!,scale=chartScale(entries)
 const px=(x:number)=>12+scale.x(x)*286,py=(y:number)=>10+scale.y(y)*80
 const fmt=new Intl.NumberFormat(language==='ru'?'ru-KZ':'kk-KZ',{maximumSignificantDigits:6})
 const range=(lo:number,hi:number)=>lo===hi?fmt.format(lo):fmt.format(lo)+' … '+fmt.format(hi)
 const measure=axisTitle(series.label,series.unit),coordinate=axisTitle(series.xLabel,series.xUnit)
 return <figure className="studio-observation-plot" aria-labelledby={id}>
  <figcaption id={id}><strong>{measure}</strong><span>{t('По оси X','X осі')}: {coordinate}</span></figcaption>
  <svg viewBox="0 0 310 101" role="img" aria-label={measure+' · '+t('общая шкала','ортақ шкала')} aria-describedby={id+'-key'} data-studio-notebook-graph>
   <path d="M12 10H298V90H12Z" className="studio-plot-grid" fill="none"/>
   <path d={'M12 '+py(0)+'H298'} className="studio-plot-axis" fill="none"/>
   {entries.map((entry,i)=>{
    const points=entry.series!.points,[x,y]=points.at(-1)!
    return <g key={entry.id} data-studio-plot-series={i+1}>
     <polyline points={points.map(([x,y])=>px(x)+','+py(y)).join(' ')}
      fill="none" vectorEffect="non-scaling-stroke" strokeWidth="2.6" strokeDasharray={i?'5 4':undefined}/>
     {i?<rect x={px(x)-3.5} y={py(y)-3.5} width="7" height="7"/>:<circle cx={px(x)} cy={py(y)} r="3.6"/>}
    </g>
   })}
  </svg>
  <dl className="studio-plot-scales" aria-label={t('Диапазоны осей','Осьтер ауқымдары')}>
   <div><dt>X · {coordinate}</dt><dd>{range(scale.x0,scale.x1)}</dd></div>
   <div><dt>Y · {measure}</dt><dd>{range(scale.y0,scale.y1)}</dd></div>
  </dl>
  <ul id={id+'-key'} className="studio-plot-key" aria-label={t('Ряды графика','График қатарлары')}>{entries.map((entry,i)=><li key={entry.id}>
   <span aria-hidden="true" className="studio-plot-swatch" data-studio-plot-series={i+1}/>
   <span><strong>{entry.title}</strong><small>{i?t('Пунктир и квадрат','Үзік сызық пен шаршы'):t('Сплошная и круг','Тұтас сызық пен дөңгелек')} · {entry.series!.origin==='recorded'?t('записанные точки','жазылған нүктелер'):t('расчёт по условиям','шарттар бойынша есеп')}</small></span>
  </li>)}</ul>
  <div className="studio-plot-actions">
   <details onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary data-studio-plot-values>{t('Значения точек','Нүктелердің мәндері')}</summary>
    {open&&<div className="studio-exact-table">
     <p className="studio-table-axis-key">
      <span><b>X</b> · {coordinate}</span>
      <span><b>Y</b> · {measure}</span>
     </p>
     {entries.map(entry=><SeriesValues key={entry.id} entry={entry} language={language}/>)}
    </div>}
   </details>
   <button type="button" data-studio-notebook-svg onClick={download} aria-label={t('Скачать график SVG: ','SVG графигін жүктеу: ')+measure}>{t('График SVG','SVG графигі')}</button>
  </div>
 </figure>
}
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
  {failed&&<div role="alert" className="studio-feedback" data-studio-state="error">
   <strong>{t('Файл не создан','Файл жасалмады')}</strong>
   <p>{t('Наблюдения не изменены. Можно скопировать данные из отчёта JSON.','Бақылаулар өзгерген жоқ. Деректерді JSON есебінен көшіруге болады.')}</p>
   <button type="button" data-studio-export-recover disabled={!use.length} onClick={()=>{setFailed(false);setReport(notebookJSON(use,language))}}>{t('Открыть отчёт JSON','JSON есебін ашу')}</button>
  </div>}
  {!!entries.length&&<small>{t('Выбери до двух записей. CSV и JSON включают их прогнозы и выводы.','Екі жазбаға дейін таңда. CSV мен JSON ішінде олардың болжамдары мен қорытындылары бар.')}</small>}
  {!entries.length&&<div className="studio-feedback" data-studio-state="empty">
   <strong>{t('В журнале пока нет наблюдений','Журналда әзірге бақылау жоқ')}</strong>
   <p>{t('Сделай измерение и запиши результат в инструменте. Запись появится здесь для сравнения.','Өлшеу жасап, нәтижені құралда жаз. Жазба осы жерде салыстыру үшін көрсетіледі.')}</p>
  </div>}
  {!!entries.length&&<div className="studio-notebook-choices" role="group" aria-label={t('Наблюдения для сравнения','Салыстырылатын бақылаулар')}>
   {entries.map((e,i)=><button type="button" key={e.id} data-studio-notebook-item={i+1} aria-pressed={use.includes(e)} onClick={()=>toggle(e.id)}>
    {i+1} · {e.title}<small>{d(e.at)}</small></button>)}
  </div>}
  {!!entries.length&&!use.length&&<div role="status" className="studio-feedback" data-studio-state="empty-selection">
   <strong>{t('Записи не выбраны','Жазбалар таңдалмады')}</strong>
   <p>{t('Выбери одну или две записи выше. Они останутся в журнале независимо от выбора.','Жоғарыдан бір не екі жазбаны таңда. Таңдауыңа қарамастан, олар журналда қалады.')}</p>
  </div>}
  {!!use.length&&!groups.size&&<p className="studio-feedback" data-studio-state="no-series">{t('Для выбранных наблюдений нет ряда точек. Значения и выводы сохранены ниже.','Таңдалған бақылауларда нүктелер қатары жоқ. Мәндер мен қорытындылар төменде сақталған.')}</p>}
  {Array.from(groups.entries()).map(([key,cur],i)=><NotebookChart key={key} entries={cur} language={language} download={()=>download(cur,i)}/>)}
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

