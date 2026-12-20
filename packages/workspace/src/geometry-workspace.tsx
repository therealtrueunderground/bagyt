import {guideRecords} from './guide-observations'
import {StudioRecovery} from './studio-recovery'
import {StudioCommandStrip,type StudioToolCommand} from './studio-commands'
import type {StudioActions} from './studio-command-contract'
import {useEffect,useRef,useState} from 'react'
import type {PointerEvent} from 'react'
import {geometryJournalLimit,isGeometry,geometryMeasurement,gridCalibration,upgradeGeometry,trialOf,carryGeometry,type GeometryPoint,type GeometryProject} from './geometry-domain'
import type {ResearchWorkspaceProps} from './research-workspace-contract'
import {StudioChrome} from './studio-chrome'
import {ProjectTransfer} from './project-transfer'
import {useStudioDocument} from './studio-document'
import {StudioNumberField} from './studio-inspector'
import {geometryProperties as prop,unitName} from './studio-properties'
import {StudioNotebook,type StudioNotebookEntry} from './studio-notebook'
import {useStudioResource} from './studio-module-host'
import './geometry-workspace.css'

const bound=(v:number)=>Math.max(prop.coordinate.min,Math.min(prop.coordinate.max,Math.round(v*1000)/1000))
const pixel=(p:GeometryPoint)=>({x:360+p.x*20,y:360-p.y*20})
export function GeometryWorkspace(p:ResearchWorkspaceProps<GeometryProject>){
 const t=(ru:string,kk:string)=>p.language==='ru'?ru:kk
 const work=useStudioDocument(p.initial,isGeometry,{persist:p.save,dirty:p.setDirty,...(p.slot?{recovery:{slot:p.slot,tool:'motion-lab'}}:{}),carry:carryGeometry})
 const {value:doc,old:previous,next:later}=work.state
 const [drag,setDrag]=useState<{key:'a'|'b';point:GeometryPoint}|null>(null)
 const [selection,select]=useState<'a'|'b'>('b'),[transfer,setTransfer]=useState<string|null>(null)
 const [error,setError]=useState(false),[prediction,setPrediction]=useState(''),[conclusion,setConclusion]=useState('')
 const inspector=useRef<HTMLDivElement>(null),journalPanel=useRef<HTMLDetailsElement>(null)
 const active=useRef<{id:number;key:'a'|'b';point:GeometryPoint}|null>(null),svg=useRef<SVGSVGElement>(null)
 useStudioResource({suspend:()=>{
  if(active.current&&svg.current?.hasPointerCapture(active.current.id))svg.current.releasePointerCapture(active.current.id)
  active.current=null;setDrag(null)
 },dispose:()=>{active.current=null}})
 const state:GeometryProject=drag?{...doc,[drag.key]:drag.point}:doc
 const calibration=doc.version===2?doc.calibration:gridCalibration()
 const unitLabel=(unit:'grid'|'cm')=>unitName(unit==='cm'?'centimetre':'grid',p.language)
 const v=geometryMeasurement(state,calibration),unit=unitLabel(v.unit)
 const A=pixel(state.a),B=pixel(state.b)
 const ft=new Intl.NumberFormat(p.language==='ru'?'ru-KZ':'kk-KZ',{maximumFractionDigits:3})
 const info=(x:number|null)=>x===null?'—':ft.format(x)
 const journal=doc.journal??[]
 const entries:StudioNotebookEntry[]=journal.map((e,i)=>{
  const v=geometryMeasurement(e.setup,e.model==='cartesian-projection-v2'?e.calibration:undefined),unit=unitLabel(v.unit),axis=e.setup.axis.toUpperCase()
  return {id:e.id,at:e.at,evidence:e.evidence,legacyModel:e.model,title:t('Опыт','Тәжірибе')+' '+(i+1)+' · '+axis,
   prediction:e.prediction,conclusion:e.conclusion,measures:[
    {label:t('Длина','Ұзындық'),value:v.d,unit},{label:t('Знаковая проекция','Таңбалы проекция'),value:v.projection,unit},
    ...(v.angle===null?[]:[{label:t('Угол','Бұрыш'),value:v.angle,unit:'°'}])],
   series:{origin:'derived',label:t('Проекция','Проекция')+' '+axis,unit,xLabel:t('Доля вектора','Вектор үлесі'),xUnit:'×',
    points:[[0,0],[1,v.projection]]}}
 })
 function record(){
  const now=upgradeGeometry(work.value())
  if(!conclusion.trim()||(now.journal?.length??0)>=geometryJournalLimit)return
  const trial=trialOf(now,crypto.randomUUID(),new Date().toISOString(),prediction,conclusion)
  try{work.write({...now,journal:[...(now.journal??[]),trial]},false);setPrediction('');setConclusion('');setError(false)}catch{setError(true)}
 }

 useEffect(()=>{p.onContext?.({localSlot:p.slot,project:p.title,research:{tool:'vector',records:guideRecords(journal.length,journal.at(-1)?.evidence)},selected:selection.toUpperCase(),goal:t('Сравнить вектор и его проекции','Векторды және проекцияларын салыстыру'),tools:['2D','XYZ']})},[p.title,p.language,p.onContext,p.slot,selection,doc.journal])
 function edit(next:GeometryProject){
  try{if(work.write(next))setError(false)}catch{setError(true)}
 }
 function undo(redo=false){work.undo(redo)}
 function save(){if(!p.saveBusy&&!work.save(upgradeGeometry(work.value())))setError(true)}
 function dump(){
  const val=p.onExport(work.value())
  if(val)setTransfer(val);else setError(true)
 }
 function pointer(e:PointerEvent<SVGSVGElement>){
  const a=active.current, m=svg.current?.getScreenCTM()
  if(!a||a.id!==e.pointerId||!m)return
  const loc=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse())
  a.point={x:bound((loc.x-360)/20),y:bound((360-loc.y)/20)}
  setDrag({key:a.key,point:a.point})
 }
 const actions:StudioActions={
  ...p.chrome?.actions,new:p.newProject,open:p.openProjects,save:p.saveBusy||work.pending?undefined:save,export:dump,import:p.onImport,
  undo:previous.length?()=>undo():undefined,redo:later.length?()=>undo(true):undefined,
 }
 const pointCommand=(point:'a'|'b'):StudioToolCommand=>({
  id:'point-'+point,label:['Координаты точки '+point.toUpperCase(),'Нүкте координатасы '+point.toUpperCase()],
  detail:['Инспектор · X и Y','Инспектор · X және Y'],active:selection===point,
  run:()=>inspector.current?.querySelector<HTMLInputElement>('[data-geo-coordinate='+point+'x]')?.focus(),
 })
 const tools:StudioToolCommand[]=[pointCommand('a'),pointCommand('b'),{
  id:'observations',label:['Журнал проекций','Проекциялар журналы'],detail:['Сравнить измерения и выводы','Өлшемдер мен қорытындыларды салыстыру'],
  run:()=>{const panel=journalPanel.current;if(panel){panel.open=true;panel.querySelector('summary')?.focus()}},
 }]
 return <>
 {p.chrome&&<StudioChrome {...p.chrome} title={p.title} status={p.saveStatus} actions={actions}/>}
 <section className="geo-module" data-geo-workspace data-geo-version={doc.version} lang={p.language} aria-labelledby="geo-title">
  <header><div><small>BAĞYT / STUDIO / 2D</small><h1 id="geo-title">{p.title}</h1></div>
   <div><StudioCommandStrip language={p.language} actions={actions} tools={tools} historyAttrs={['data-geo-undo','data-geo-redo']}/><button onClick={p.newProject}>{t('Новый','Жаңа')}</button><button onClick={p.openProjects}>{t('Проекты','Жобалар')}</button>
    <button onClick={save} disabled={p.saveBusy||work.pending} data-geo-save>{t('Сохранить','Сақтау')}</button>
    <button onClick={dump}>{t('Экспорт','Экспорт')}</button>
    {p.lesson&&<button onClick={p.lesson}>{t('К уроку','Сабаққа')}</button>}
   </div></header>
  <StudioRecovery language={p.language} source={work.recovery}
   copy={value=>{const raw=p.onExport(value);if(raw)setTransfer(raw);else setError(true)}}/>
  <div className="geo-work" inert={work.pending}>
   <svg viewBox="0 0 720 720" ref={svg} role="img" aria-label={t('Координатная плоскость с вектором AB. Координаты также доступны в полях.','AB векторы бар координаталық жазықтық. Координаттарды өрістерден де өзгертуге болады.')}
    onPointerMove={pointer} onPointerUp={e=>{
     if(active.current?.id===e.pointerId){
      pointer(e);edit({...work.value(),[active.current.key]:active.current.point});active.current=null;setDrag(null)
     }
    }} onPointerCancel={()=>{active.current=null;setDrag(null)}}>
    <defs><pattern id="vector-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#d7e0e7" strokeWidth="1"/></pattern>
     <marker id="vector-arrow" viewBox="0 0 12 12" refX="10" refY="6" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L12 6L0 12Z" fill="#165d9c"/></marker></defs>
    <path d="M0 0H720V720H0Z" fill="url(#vector-grid)"/>
    <path d="M20 360H700M360 20V700" stroke="#657484" strokeWidth="2"/><text x="683" y="350">x</text><text x="373" y="36">y</text>
    <path d={state.axis==='x'?'M'+A.x+' '+A.y+'H'+B.x+'V'+B.y:'M'+A.x+' '+A.y+'V'+B.y+'H'+B.x} fill="none" stroke="#866223" strokeWidth="2.5" strokeDasharray="5 7"/>
    <path d={'M'+A.x+' '+A.y+'L'+B.x+' '+B.y} fill="none" stroke="#165d9c" strokeWidth="4" markerEnd="url(#vector-arrow)"/>
    {(['a','b'] as const).map(k=>{
     const {x,y}=k==='a'?A:B
     return <g key={k} onPointerDown={e=>{
      if(e.button!==0||!svg.current)return
      select(k);active.current={key:k,point:state[k],id:e.pointerId};svg.current.setPointerCapture(e.pointerId)
     }}><circle cx={x} cy={y} r="21" fill="transparent" className="geo-handle"/><circle cx={x} cy={y} r="7" fill={selection===k?'#154f8b':'white'} stroke="#154f8b" strokeWidth="3" pointerEvents="none"/>
      <text x={x+12} y={y-10} pointerEvents="none">{k.toUpperCase()}</text></g>
    })}
   </svg>
   <div className="geo-inspector" ref={inspector}>
    <h2>{t('Опорные точки','Тірек нүктелері')}</h2>
    <p>{t('Перетащи точку или введи координаты. Сравни длину вектора с длиной проекции.','Нүктені сүйре немесе координаттарын енгіз. Вектор мен проекция ұзындықтарын салыстыр.')}</p>
    {(['a','b'] as const).map(k=><fieldset key={k}>
     <legend>{k.toUpperCase()}</legend>
     {(['x','y'] as const).map(c=><StudioNumberField key={c} language={p.language} label={k.toUpperCase()+' · '+c.toUpperCase()}
      code={k+c} attribute="data-geo-coordinate" value={doc[k][c]} {...prop.coordinate} showUnit
      onFocus={()=>select(k)} onCommit={x=>edit({...doc,[k]:{...doc[k],[c]:x}})}/>)}
    </fieldset>)}
    <label>{t('Ось измерения','Өлшеу осі')} <select data-geo-axis value={doc.axis} onChange={e=>edit({...doc,axis:e.target.value==='x'?'x':'y'})}><option value="x">X</option><option value="y">Y</option></select></label>
    <fieldset className="geo-calibration" data-geo-calibration>
     <legend>{t('Масштаб измерений','Өлшем масштабы')}</legend>
     <label>{t('Единицы результата','Нәтиже бірлігі')} <select data-geo-unit value={calibration.unit} onChange={event=>{
      const next=upgradeGeometry(work.value())
      edit({...next,calibration:event.target.value==='cm'?{...gridCalibration(),unit:'cm',scale:1}:gridCalibration()})
     }}><option value="grid">{t('Клетки сетки','Тор ұяшықтары')}</option><option value="cm">{t('Сантиметры','Сантиметр')}</option></select></label>
     {calibration.unit==='cm'&&<StudioNumberField language={p.language} label={t('Сантиметров в клетке','Бір ұяшықтағы сантиметр')}
      code="scale" attribute="data-geo-scale" value={calibration.scale} {...prop.calibration}
      onCommit={scale=>{const next=upgradeGeometry(work.value());edit({...next,calibration:{...next.calibration,scale}})}}/>}
     <p>{t('Координаты остаются в клетках. Масштаб меняет длину и проекцию, но не угол и не прежние опыты.','Координаттар ұяшықпен беріледі. Масштаб ұзындық пен проекцияны өзгертеді, ал бұрыш пен бұрынғы тәжірибелер өзгермейді.')}</p>
    </fieldset>
    <dl><div><dt>{t('Длина AB','AB ұзындығы')} · {unit}</dt><dd data-geo-distance>{info(v.d)}</dd></div>
     <div><dt>{t('Знаковая проекция','Таңбалы проекция')} · {unit}</dt><dd data-geo-projection>{info(v.projection)}</dd></div>
     {p.complexity==='advanced'&&<><div><dt>Δx / Δy</dt><dd>{info(v.dx)} / {info(v.dy)}</dd></div><div><dt>{t('Угол, °','Бұрыш, °')}</dt><dd>{info(v.angle)}</dd></div></>}
    </dl>
    <details><summary>{t('Как считаются измерения','Өлшем қалай есептеледі')}</summary>
     <p>{t('Δx = xB − xA, Δy = yB − yA. Длина √(Δx² + Δy²); угол от положительного направления X. Нулевой вектор не имеет направления.','Δx = xB − xA, Δy = yB − yA. Ұзындығы √(Δx² + Δy²); бұрыш X осінің оң бағытымен өлшенеді. Нөл вектордың бағыты жоқ.')}</p></details>
   </div>
  </div>
  <details className="geo-notebook" inert={work.pending} ref={journalPanel} data-geo-journal>
   <summary>{t('Исследование и журнал','Зерттеу және журнал')} · {journal.length}/{geometryJournalLimit}</summary>
   <p>{t('Запиши, что должно произойти с проекцией. Измени координату или ось, а затем сравни два опыта.','Проекция қалай өзгеретінін жаз. Координатаны немесе осьті өзгертіп, екі тәжірибені салыстыр.')}</p>
   <div className="geo-journal-fields">
    <label>{t('Мой прогноз','Менің болжамым')}<input data-geo-prediction maxLength={240} value={prediction} onChange={e=>setPrediction(e.target.value)}/></label>
    <label>{t('Мой вывод','Менің қорытындым')}<textarea data-geo-conclusion rows={2} maxLength={420} value={conclusion} onChange={e=>setConclusion(e.target.value)}/></label>
    <button type="button" data-geo-record disabled={!conclusion.trim()||journal.length>=geometryJournalLimit} onClick={record}>{t('Записать опыт','Тәжірибені жазу')}</button>
   </div>
   <StudioNotebook language={p.language} entries={entries} downloadName="bagyt-projections.csv"/>
   {!!journal.length&&<ul className="geo-repeat-list">{journal.map((e,i)=><li key={e.id}><button type="button" data-geo-repeat={i+1}
    onClick={()=>{
     const now=work.value()
     if(e.model==='cartesian-projection-v2'||now.version===2)
      edit({...upgradeGeometry(now),...e.setup,calibration:e.model==='cartesian-projection-v2'?e.calibration:gridCalibration()})
     else edit({...now,...e.setup})
    }}>{t('Повторить опыт','Тәжірибені қайталау')} {i+1}</button></li>)}</ul>}
  </details>
  <footer><button type="button" onClick={p.settings}>{t('Режим и язык','Режим және тіл')}</button> <button type="button" onClick={p.openLegacy}>{t('К инженерным схемам','Инженерлік сызбаларға')}</button>
   <span role="status" data-geo-save-state>{p.saveStatus}</span>
   {error&&<span role="alert">{t('Не удалось применить изменение. Проверь ввод или сохрани копию.','Өзгеріс қолданылмады. Енгізуді тексер немесе көшірмені сақта.')}</span>}</footer>
  {transfer&&<ProjectTransfer lang={p.language} document={transfer} close={()=>setTransfer(null)} decode={v=>v} fileName="bagyt-vector.json" onImport={()=>{}}/>}
 </section>
 </>
}

