import type {StudioWriteIntent} from './studio-document-core'
import {useEffect,useRef,useState,type PointerEvent} from 'react'
import {emptyStation,exampleStation,measureStation,snapshotStation,stationFilters,stationParts,stationPiece,
 type Station,type StationFilter,type StationPart,type StationPiece,type StationReadout} from './astronomy-station-domain'
import {StudioMeasurement,StudioNumberField} from './studio-inspector'
import {stationProperties} from './studio-properties'
import {useResearchStudy} from './studio-context-study'
import {StudioNotebook} from './studio-notebook'
import {StudioComponentShelf,type BuiltInPart} from './studio-component-shelf'
import type {LibrarySelection} from './studio-components'
import {stationApplyParts,stationComponentLibrary,stationLibraryKey,stationPartOrigin,stationPrototype,
 type StationPrototype} from './astronomy-station-components'
import './astronomy-station.css'
const names:Record<StationPart,[string,string,string]>={bench:['Стол','Үстел','#58758a'],optics:['Оптический блок','Оптика блогы','#4f96bc'],sample:['Цветной образец','Түсті үлгі','#d8ac68'],panel:['Панель питания','Қорек панелі','#568875'],screen:['Затеняющий экран','Көлеңкелеу қалқаны','#a97678']}
const filters:Record<StationFilter,[string,string]>={red:['Красный','Қызыл'],green:['Зелёный','Жасыл'],blue:['Синий','Көк']}
const sizes:Record<StationPart,[number,number,number]>={bench:[3,.4,1.4],optics:[.48,.68,.55],sample:[.38,.23,.4],panel:[.9,.14,.65],screen:[.18,1.5,1.5]}
const functions:Record<StationPart,readonly [string,string]>={
 bench:['Опора для неподвижного опыта.','Қозғалмайтын тәжірибеге арналған тірек.'],
 optics:['Приём условного цветового сигнала от выбранного образца.','Таңдалған үлгінің шартты түстік сигналын қабылдайды.'],
 sample:['Поверхность, от которой модель рассчитывает показание.','Модель көрсеткішті осы бет бойынша есептейді.'],
 panel:['Включает учебное измерение, если повёрнута к лампе.','Шамға бұрылғанда оқу өлшеуін іске қосады.'],
 screen:['Может затенить образец; сравни измерения с экраном и без него.','Үлгіге көлеңке түсіруі мүмкін. Қалқанмен және қалқансыз өлшеп салыстыр.'],
}
const stockParts:readonly BuiltInPart<StationPrototype>[]=stationParts.map(kind=>({
 id:kind,revision:1,title:[names[kind][0],names[kind][1]],description:functions[kind],
 payload:{kind,name:'',x:0,y:.55,z:0,angle:0,tilt:0,roll:0},
}))
const clamp=(x:number,l:number,r:number)=>Math.min(r,Math.max(l,x))
type Camera='top'|'axon'
function mapView(w:number,h:number,view:Camera,zoom:number){
 const unit=Math.min(w/23,h/(view==='top'?23:16))*zoom
 const project=(x:number,y:number,z:number)=>view==='top'?[w/2+x*unit,h/2+z*unit] as const:[w/2+(x-z)*unit*.76,h*.58+(x+z)*unit*.33-y*unit] as const
 return {project,unit}
}
function faces(p:StationPiece,project:ReturnType<typeof mapView>['project']){
 const [w,h,d]=sizes[p.kind].map(n=>n/2) as [number,number,number]
 const r=Math.PI/180,c=Math.cos(p.angle*r),s=Math.sin(p.angle*r),k=Math.cos(p.tilt*r),l=Math.sin(p.tilt*r),m=Math.cos(p.roll*r),n=Math.sin(p.roll*r)
 return [[-w,-h,-d],[w,-h,-d],[w,-h,d],[-w,-h,d],[-w,h,-d],[w,h,-d],[w,h,d],[-w,h,d]].map(([x,y,z])=>{
  const a=x!*m-y!*n,b=x!*n+y!*m,j=b*k-z!*l,f=b*l+z!*k
  return project(p.x+a*c-f*s,p.y+j,p.z+a*s+f*c)
 })
}
function Scene({pieces,selected,camera,zoom=1.65,readOnly=false,onSelect,onPlace,label,testId}:{pieces:StationPiece[];selected:string;camera:Camera;zoom?:number;readOnly?:boolean;onSelect:(id:string)=>void;onPlace:(id:string,x:number,z:number)=>void;label:string;testId?:string}){
 const canvas=useRef<HTMLCanvasElement>(null),drag=useRef<{id:string;x:number;z:number;origX:number;origZ:number}|null>(null)
 const [ghost,setGhost]=useState<{id:string;x:number;z:number}|null>(null)
 useEffect(()=>{
  const c=canvas.current,ctx=c?.getContext('2d')
  if(!c||!ctx)return
  const forced=matchMedia('(forced-colors: active)')
  const draw=()=>{
   const box=c.getBoundingClientRect(),w=box.width,h=box.height,dpr=Math.min(1.75,window.devicePixelRatio||1)
   if(w<10||h<10)return
   c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0)
   const {project}=mapView(w,h,camera,zoom)
   const line=(a:readonly[number,number],b:readonly[number,number])=>{ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1])}
   const colors=getComputedStyle(c),ink=colors.color,paper=colors.backgroundColor,high=forced.matches
   ctx.fillStyle=paper;ctx.fillRect(0,0,w,h);ctx.strokeStyle=ink;ctx.lineWidth=1;ctx.beginPath()
   ctx.globalAlpha=high?.33:.17
   for(let i=-10;i<=10;i++){line(project(i,0,-10),project(i,0,10));line(project(-10,0,i),project(10,0,i))}
   ctx.stroke();ctx.globalAlpha=1;ctx.lineWidth=high?2:1.25;ctx.beginPath()
   line(project(0,0,-10),project(0,0,10));line(project(-10,0,0),project(10,0,0));ctx.stroke()
   const render=pieces.map(p=>ghost?.id===p.id?{...p,x:ghost.x,z:ghost.z}:p).sort((a,b)=>(a.x+a.z)-(b.x+b.z))
   for(const p of render){
    const points=faces(p,project),color=names[p.kind][2]
    for(const [idx,poly] of [[0,[0,1,5,4]],[1,[1,2,6,5]],[2,[2,3,7,6]],[3,[3,0,4,7]],[4,[4,5,6,7]]] as const){
     if(camera==='top'&&idx!==4)continue
     ctx.beginPath()
     for(const [i,k] of poly.entries()){const pt=points[k]!;if(i===0)ctx.moveTo(...pt);else ctx.lineTo(...pt)}
     ctx.closePath();ctx.globalAlpha=high||idx===4?1:.72;ctx.fillStyle=high?paper:color;ctx.fill()
     ctx.globalAlpha=1;ctx.strokeStyle=high?ink:p.id===selected?'#174e9b':ink;ctx.lineWidth=p.id===selected?3:1;ctx.stroke()
    }
    if(p.id===selected){
     const [x,y]=project(p.x,p.y,p.z)
     ctx.fillStyle=paper;ctx.fillRect(x-4,y-4,8,8)
     ctx.strokeStyle=ink;ctx.lineWidth=1.5;ctx.strokeRect(x-4,y-4,8,8)
     ctx.beginPath();line([x-3,y],[x+3,y]);line([x,y-3],[x,y+3]);ctx.stroke()
    }
   }
  }
  draw()
  const ro=new ResizeObserver(draw);ro.observe(c);forced.addEventListener('change',draw)
  return ()=>{ro.disconnect();forced.removeEventListener('change',draw)}
 },[camera,pieces,selected,ghost,zoom])
 const point=(e:PointerEvent<HTMLCanvasElement>)=>{const bounds=e.currentTarget.getBoundingClientRect();return {x:e.clientX-bounds.left,y:e.clientY-bounds.top,w:bounds.width,h:bounds.height}}
 return <canvas ref={canvas} className="station-view" role="img" aria-label={label} data-station-view={readOnly?'preview':camera} data-testid={testId??(readOnly?"station-snapshot-preview":"station-canvas")} onPointerDown={e=>{
  if(readOnly||e.button!==0||!e.isPrimary)return
  const p=point(e),{project}=mapView(p.w,p.h,camera,zoom)
  const winner=pieces.map(o=>{const [x,y]=project(o.x,o.y,o.z);return {o,d:Math.hypot(x-p.x,y-p.y)}}).sort((a,b)=>a.d-b.d)[0]
  if(!winner||winner.d>20)return
  onSelect(winner.o.id)
  if(camera==='top'){e.currentTarget.setPointerCapture(e.pointerId);drag.current={id:winner.o.id,x:p.x,z:p.y,origX:winner.o.x,origZ:winner.o.z}}
 }} onPointerMove={e=>{
  if(!drag.current)return
  const p=point(e),d=drag.current,{unit}=mapView(p.w,p.h,camera,zoom)
  setGhost({id:d.id,x:clamp(Math.round((d.origX+(p.x-d.x)/unit)*100)/100,-10,10),z:clamp(Math.round((d.origZ+(p.y-d.z)/unit)*100)/100,-10,10)})
 }} onPointerUp={()=>{if(ghost)onPlace(ghost.id,ghost.x,ghost.z);drag.current=null;setGhost(null)}}
 onPointerCancel={()=>{drag.current=null;setGhost(null)}}/>
}
type History={undo:(()=>void)|undefined;redo:(()=>void)|undefined;finish:()=>void}
export function AstronomyStation({value,onChange,language,advanced,history,destination,locked=false}:{
 value?:Station|undefined;onChange:(value:Station,intent?:StudioWriteIntent)=>void;language:'ru'|'kk';advanced:boolean;history:History;destination:object;locked?:boolean
}){
 const fallback=useRef(emptyStation()),s=value??fallback.current
 const kk=language==='kk',t=(ru:string,kz:string)=>kk?kz:ru
 const [camera,setCamera]=useState<Camera>('axon'),[selection,setSelection]=useState(''),[run,setRun]=useState<StationReadout|null>(null)
 const root=useRef<HTMLElement>(null)
 const [notice,setNotice]=useState<{text:string;error?:true;target?:string}|null>(null)
 const fmt=new Intl.NumberFormat(kk?'kk-KZ':'ru-RU',{maximumFractionDigits:2})
 const study=useResearchStudy(language)
 const [opened,setOpened]=useState<string[]>([]),[zoom,setZoom]=useState(1.65)
 const selected=s.objects.find(p=>p.id===selection)
 const label=(p:StationPiece)=>p.name||names[p.kind][kk?1:0]
 const shown=(x:string)=>s.journal.find(o=>o.id===x)
 // An Undo in the shared toolbar changes the live scene, never the
 // stored scan; a measurement must be repeated if its conditions changed.
 useEffect(()=>{setRun(null)},[s.objects,s.setup])
 function apply(next:Station,intent:StudioWriteIntent=true){
  onChange(next,intent);setRun(null);setNotice(null)
 }
 function addParts(parts:readonly LibrarySelection<StationPrototype>[]){
  const items=parts.map((part,i)=>{
   if(!part.origin.id.startsWith('stock:'))return part
   const p=stationPiece(part.payload.kind,s.objects.length+i)
   return {...part,payload:{...part.payload,x:p.x,y:p.y,z:p.z}}
  })
  const next=stationApplyParts(s,items)
  if(!next)return false
  apply(next);setSelection(next.objects.at(-1)!.id)
  return true
 }
 function add(kind:StationPart){
  const part=stockParts.find(p=>p.id===kind)
  if(part)addParts([{payload:part.payload,origin:stationPartOrigin(kind),title:part.title[kk?1:0]}])
 }
 function edit(id:string,p:Partial<StationPiece>,intent?:StudioWriteIntent){
  if(s.objects.some(x=>x.id===id&&Object.entries(p).every(([k,v])=>x[k as keyof StationPiece]===v)))return
  apply({...s,objects:s.objects.map(x=>x.id===id?{...x,...p}:x)},intent)
 }
 function load(next:Station){apply({...next,journal:s.journal});setSelection(next.objects[1]?.id??'')}
 function why(v:StationReadout['status']){
  return ({
   empty:t('Выбери установленный оптический блок и образец.','Орнатылған оптика блогы мен үлгіні таңда.'),
   unpowered:t('Нет питания: добавь панель, поверни её к игровому свету или измени положение лампы.','Қорек жоқ: панель қос, оны ойын жарығына бұр немесе шам орнын өзгерт.'),
   shade:t('Образец в тени. Смести экран, поверни образец или измени направление света.','Үлгі көлеңкеде. Қалқанды жылжыт, үлгіні бұр немесе жарық бағытын өзгерт.'),
   distance:t('В макете образец слишком близко или далеко. Смести оптический блок.','Макетте үлгі тым жақын немесе алыс. Оптика блогын жылжыт.'),
   weak:t('Сигнал слабый. Сравни фильтры или увеличь условную выдержку.','Сигнал әлсіз. Сүзгілерді салыстыр немесе шартты экспозицияны арттыр.'),
   clear:t('Получен различимый сигнал в модели.','Модельде анық сигнал алынды.'),
  })[v]
 }
 function observe(){setRun(measureStation(s));setNotice(null)}
 function focusPart(target:string){
  root.current?.querySelector<HTMLElement>('[data-testid="'+target+'"]')?.focus()
 }
 function correction(status:StationReadout['status']):{target:string;label:string;select?:string}|undefined{
  if(status==='empty'){
   const type=s.setup.optic?'sample':'optics'
   const available=s.objects.some(p=>p.kind===type)
   return {target:available?(type==='sample'?'station-sample':'station-optic'):'station-add-'+type,
    label:type==='sample'?(available?t('Выбрать образец','Үлгіні таңдау'):t('К добавлению образца','Үлгі қосуға өту')):
     (available?t('Выбрать оптику','Оптиканы таңдау'):t('К добавлению оптики','Оптика қосуға өту'))}
  }
  if(status==='unpowered'&&!s.objects.some(p=>p.kind==='panel'))
   return {target:'station-add-panel',label:t('К панели питания','Қорек панеліне өту')}
  if(status==='unpowered'||status==='shade')return {target:'station-light',label:t('К углу света','Жарық бұрышына өту')}
  if(status==='distance')return {target:'station-x',select:s.setup.optic,label:t('К координатам оптики','Оптика координаттарына өту')}
  if(status==='weak')return {target:'station-filter',label:t('Сравнить фильтры','Сүзгілерді салыстыру')}
 }
 const fix=run&&correction(run.status)
 const measured=run&&(run.status==='clear'||run.status==='weak'||run.status==='shade')
 function openCorrection(action:NonNullable<typeof fix>){
  if(action.select&&selection!==action.select){setSelection(action.select);requestAnimationFrame(()=>focusPart(action.target));}
  else focusPart(action.target)
 }
 function explain(entry:'inspector'|'diagnostic',trigger:HTMLButtonElement){
  const active=selected??s.objects.find(o=>o.id===s.setup.sample)
  if(entry==='inspector'&&!active||entry==='diagnostic'&&!run)return
  study.open({kind:'station',name:active?label(active):t('Станция наблюдений','Бақылау станциясы'),entry,
   contextLabel:active?names[active.kind][kk?1:0]:t('Измерение станции','Станция өлшемі'),
   ...(entry==='diagnostic'&&run?{note:why(run.status)}:{}),
   snapshot:{objects:s.objects.map(o=>({...o})),setup:{...s.setup}},
  },trigger)
 }

 function copyReading(){
  if(!run)return
  try{
   const next=snapshotStation(s,s.prediction,s.conclusion)
   onChange(next,false);setOpened(ids=>[next.journal[0]!.id,...ids].slice(0,2))
   setNotice({text:t('Запись добавлена. Сохрани проект, чтобы открыть её позже.','Жазба қосылды. Кейін ашу үшін жобаны сақта.')})
  }catch{
   const missing=s.prediction.trim()?(s.conclusion.trim()?null:'conclusion'):'prediction'
   const full=s.journal.length>=20
   setNotice({error:true,text:full?t('В журнале уже 20 записей. Новый результат не добавлен.','Журналда 20 жазба бар. Жаңа нәтиже қосылмады.'):
    missing==='prediction'?t('Добавь прогноз. Результат пока не записан.','Болжам қос. Нәтиже әлі жазылған жоқ.'):
    missing==='conclusion'?t('Добавь вывод. Результат пока не записан.','Қорытынды қос. Нәтиже әлі жазылған жоқ.'):
    t('Не удалось записать результат. Журнал не изменился.','Нәтиже жазылмады. Журнал өзгерген жоқ.'),
    ...(!full&&missing?{target:'station-'+missing}:{})})
  }
 }
 return <section ref={root} className="astro-station" data-testid="station-workspace" inert={locked}>
   {study.overlay}
  <header className="station-intro">
   <div><h2>{t('Станция наблюдений','Бақылау станциясы')}</h2><p>{t('Собери неподвижную станцию на вымышленном планетоиде. Сравни, как свет, экраны и фильтр влияют на результат. Это модель музейного опыта, а не инженерные измерения.','Қиялдағы планетоидта қозғалмайтын станция жина. Жарық, қалқан және сүзгі нәтижеге қалай әсер ететінін салыстыр. Бұл инженерлік өлшеу емес, музей тәжірибесінің моделі.')}</p></div>
   <div className="astro-tool-actions">
    <button type="button" data-testid="station-example" onClick={()=>{if(!s.objects.length||window.confirm(t('Заменить текущую сцену примером? Журнал останется.','Ағымдағы көріністі үлгімен ауыстыру керек пе? Журнал қалады.')))load(exampleStation())}}>{t('Открыть пример','Үлгіні ашу')}</button>
    <button type="button" data-testid="station-empty" disabled={!s.objects.length} onClick={()=>{if(window.confirm(t('Очистить сцену? Журнал останется.','Көріністі тазарту керек пе? Журнал қалады.')))load(emptyStation())}}>{t('Пустая сцена','Бос көрініс')}</button>
   </div>
  </header>
  <div className="station-grid">
   <div className="station-stage">
    <div className="station-stage-actions">
     <div className="station-options">{stationParts.map(kind=><button key={kind} type="button" data-testid={'station-add-'+kind} disabled={s.objects.length>=30}
      onClick={()=>add(kind)}>+ {names[kind][kk?1:0]}</button>)}</div>
     <div className="station-options"><button type="button" aria-pressed={camera==='axon'} onClick={()=>setCamera('axon')}>{t('Объём','Көлем')}</button>
      <button type="button" aria-pressed={camera==='top'} data-testid="station-top" onClick={()=>setCamera('top')}>{t('Сверху · перенос','Үстінен · жылжыту')}</button>
      <button type="button" disabled={!history.undo} data-testid="station-undo" onClick={history.undo}>{t('Отменить','Болдырмау')}</button>
      <button type="button" disabled={!history.redo} data-testid="station-redo" onClick={history.redo}>{t('Повторить','Қайталау')}</button>
      <label className="station-zoom">{t('Масштаб','Масштаб')} <input aria-label={t('Масштаб','Масштаб')} type="range" min={.72} max={2.8} step={.01} value={zoom} onChange={e=>setZoom(e.currentTarget.valueAsNumber)}/></label></div>
    </div>
    <StudioComponentShelf language={language} scope="station" storageKey={stationLibraryKey} registry={stationComponentLibrary}
     stock={stockParts} selection={selected?stationPrototype(selected):null} onInsert={addParts} locked={locked} destination={destination} mayRevise={(old,next)=>old.kind===next.kind}
     compatibility={t('Станция наблюдений · учебный формат v1','Бақылау станциясы · v1 оқу пішімі')}
     preview={preset=><div className="station-component-preview"><Scene readOnly camera="axon" zoom={5.6}
      testId="station-component-preview" pieces={[{...preset,id:'preview',x:0,y:.65,z:0}]} selected="preview"
      onSelect={()=>{}} onPlace={()=>{}} label={t('Форма детали в рабочей модели','Жұмыс моделіндегі бөлшек пішіні')}/></div>}
     facts={preset=><dl>
      <dt>{t('Тип в модели','Модельдегі түрі')}</dt><dd>{names[preset.kind][kk?1:0]}</dd>
      <dt>{t('Габариты в макете','Макеттегі өлшемдер')}</dt><dd><StudioMeasurement language={language} values={sizes[preset.kind]} source={stationProperties.x.unit}/></dd>
      <dt>{t('Ориентация: поворот / наклон / крен','Бағдар: бұрылу / еңкею / қисаю')}</dt><dd>{(['angle','tilt','roll'] as const).map((key,i)=>
       <span key={key}>{i>0?' / ':''}<StudioMeasurement language={language} values={[preset[key]]} source={stationProperties[key].unit}/></span>)}</dd>
     </dl>}/>
    <Scene pieces={s.objects} selected={selection} camera={camera} zoom={zoom} onSelect={setSelection} onPlace={(id,x,z)=>edit(id,{x,z})}
     label={t('Координатная модель стационарных объектов. Позиции доступны в инспекторе.','Қозғалмайтын нысандардың координаталық моделі. Орындары инспекторда бар.')}/>
    <p className="station-hint"><b>{camera==='top'?'X · Z':'X · Y · Z'}</b> · {t('Положение в условных единицах макета; углы в градусах. Крест отмечает выбранный объект.','Орын макеттің шартты бірліктерімен, бұрыш градуспен. Айқыш таңдалған нысанды көрсетеді.')}</p>
   </div>
   <aside className="station-inspector">
    <h3>{t('Объекты и свойства','Нысандар мен қасиеттер')}</h3>
    <ol className="station-list">{s.objects.map(p=><li key={p.id}><button data-testid={'station-select-'+p.kind} type="button" aria-pressed={selection===p.id}
     onClick={()=>setSelection(p.id)}>{label(p)}</button></li>)}</ol>
    {selected?<div className="station-properties" key={selected.id}>
     {selected.origin&&<p data-testid="station-component-origin">{t('Редакция детали','Бөлшек нұсқасы')}: {selected.origin.id} · v{selected.origin.revision}</p>}
     <label>{t('Название','Атауы')}<input value={selected.name} maxLength={45} onBlur={history.finish} onChange={e=>edit(selected.id,{name:e.currentTarget.value},'station-name-'+selected.id)}/></label>
     <div>{(['x','y','z','angle','tilt','roll'] as const).map(k=>
      <StudioNumberField key={k} language={language} attribute="data-testid" value={selected[k]} {...stationProperties[k]}
       label={{x:'X',y:'Y',z:'Z',angle:t('Поворот','Бұрылу'),tilt:t('Наклон','Еңкею'),roll:t('Крен','Қисаю')}[k]}
       code={'station-'+k} onCommit={n=>edit(selected.id,{[k]:n})}/>)}</div>
     <button type="button" data-testid="station-study-object" aria-haspopup="dialog" onClick={e=>explain('inspector',e.currentTarget)}>
      {t('Как связанные детали влияют на сигнал?','Бөлшектер сигналға қалай әсер етеді?')}</button>
     <button type="button" data-testid="station-delete" onClick={()=>{apply({...s,objects:s.objects.filter(p=>p.id!==selection),
      setup:{...s.setup,optic:s.setup.optic===selection?'':s.setup.optic,sample:s.setup.sample===selection?'':s.setup.sample}});setSelection('')}}>{t('Удалить объект','Нысанды жою')}</button>
    </div>:<p>{t('Выбери объект или добавь компонент.','Нысанды таңда немесе компонент қос.')}</p>}
   </aside>
  </div>
  <div className="station-grid station-notes">
   <section className="station-controls">
    <h3>{t('Провести измерение','Өлшеу жүргізу')}</h3>
    <div className="station-control-fields">
     {(['optic','sample'] as const).map(k=><label key={k}>{k==='optic'?t('Оптический блок','Оптика блогы'):t('Образец','Үлгі')}
      <select data-testid={'station-'+k} value={s.setup[k]} onChange={e=>apply({...s,setup:{...s.setup,[k]:e.currentTarget.value}})}>
       <option value="">—</option>{s.objects.filter(p=>p.kind===(k==='optic'?'optics':'sample')).map(p=><option key={p.id} value={p.id}>{label(p)}</option>)}
      </select></label>)}
     <label>{t('Фильтр','Сүзгі')}<select data-testid="station-filter" value={s.setup.filter} onChange={e=>apply({...s,setup:{...s.setup,filter:e.currentTarget.value as StationFilter}})}>
      {stationFilters.map(f=><option value={f} key={f}>{filters[f][kk?1:0]}</option>)}</select></label>
     <label>{t('Выдержка · усл. шаги','Экспозиция · шартты қадам')} <output>{s.setup.exposure}</output><input data-testid="station-exposure" type="range" min={1} max={8}
       step={1} value={s.setup.exposure} onBlur={history.finish} onPointerUp={history.finish} onKeyUp={history.finish}
       onChange={e=>apply({...s,setup:{...s.setup,exposure:e.currentTarget.valueAsNumber}},'station-exposure')}/></label>
     <StudioNumberField language={language} attribute="data-testid" value={s.setup.angle} min={0} max={360} code="station-light" label={t('Угол света · °','Жарық бұрышы · °')}
      onCommit={angle=>{if(angle!==s.setup.angle)apply({...s,setup:{...s.setup,angle}})}}/>
    </div>
    <label className="station-writing">{t('Прогноз до измерения','Өлшеуге дейінгі болжам')}<textarea data-testid="station-prediction" maxLength={360} rows={2}
     value={s.prediction} onBlur={history.finish} onChange={e=>onChange({...s,prediction:e.currentTarget.value},'station-prediction')}/></label>
    <button type="button" className="astro-primary" data-testid="station-measure" onClick={observe}>{t('Измерить','Өлшеу')}</button>
    {run&&<div className="station-result" data-testid="station-result" data-result={run.status}>
     <div className="studio-feedback" data-studio-state={run.status==='clear'?'result':'error'} data-station-status>
      <p role="status">{why(run.status)}</p>
      {fix&&<button data-testid="station-fix" type="button" onClick={()=>openCorrection(fix)}>{fix.label}</button>}
     </div>
     {measured?<dl className="station-readout" data-station-reading>
      <div><dt>{t('Сигнал','Сигнал')}</dt><dd data-station-signal={run.signal}>{fmt.format(run.signal)}/100</dd></div>
      <div><dt>{t('Качество','Сапа')}</dt><dd>{fmt.format(run.quality)}/100</dd></div>
      {advanced&&<div><dt>{t('Расстояние в макете','Макеттегі қашықтық')}</dt><dd>{fmt.format(run.distance)}</dd></div>}
     </dl>:<p data-station-no-reading>{t('Показание не получено.','Көрсеткіш алынбады.')}</p>}
     <button type="button" data-testid="station-study-result" aria-haspopup="dialog" onClick={e=>explain('diagnostic',e.currentTarget)}>
      {t('Разобрать текущее показание','Ағымдағы көрсеткішті талдау')}</button>
     <label className="station-writing">{t('Что изменилось и почему?','Не өзгерді және неге?')}<textarea data-testid="station-conclusion" maxLength={480} rows={2}
      value={s.conclusion} onBlur={history.finish} onChange={e=>onChange({...s,conclusion:e.currentTarget.value},'station-conclusion')}/></label>
     <button type="button" data-testid="station-record" onClick={copyReading}>{t('Записать результат','Нәтижені жазу')}</button>
     {notice&&<div className="studio-feedback" data-studio-state={notice.error?'error':'result'} data-station-record-note>
      <p role="status">{notice.text}</p>
      {notice.target&&<button type="button" onClick={()=>focusPart(notice.target!)}>{t('К полю','Өріске өту')}</button>}
     </div>}
    </div>}
   </section>
   <aside className="station-journal">
    <h3>{t('Сравнение опытов','Тәжірибелерді салыстыру')} · {s.journal.length}/20</h3>
    <p>{t('Выбери до двух записей. Повтор загружает копию условий, а исходная запись остаётся прежней.','Екі жазбаға дейін таңда. Қайталау шарттардың көшірмесін жүктейді, бастапқы жазба өзгермейді.')}</p>
    <ol className="station-list">{s.journal.map((r,i)=><li key={r.id}><button data-testid="station-snapshot" type="button" aria-pressed={opened.includes(r.id)}
     onClick={()=>setOpened(ids=>ids.includes(r.id)?ids.filter(id=>id!==r.id):[r.id,...ids].slice(0,2))}>
     №{s.journal.length-i} · {r.setup.exposure}× · {filters[r.setup.filter][kk?1:0]} · {r.observation.signal}/100</button></li>)}</ol>
    {opened.map(id=>{const r=shown(id);return r&&<article key={id} data-testid="station-opened">
     <time dateTime={r.at}>{r.at.replace('T',' ').slice(0,16)} UTC</time>
     <Scene readOnly pieces={r.objects} selected={r.setup.sample} camera="axon" zoom={2.6}
      label={t('Сохранённая конфигурация неподвижной станции','Қозғалмайтын станцияның сақталған конфигурациясы')}
      onSelect={()=>{}} onPlace={()=>{}}/>
     <p>{why(r.observation.status)} {fmt.format(r.observation.signal)}/100.</p><p><b>{t('Прогноз','Болжам')}:</b> {r.prediction}</p>
     <p><b>{t('Вывод','Қорытынды')}:</b> {r.conclusion}</p>
     <button type="button" data-testid="station-repeat" onClick={()=>load({...s,objects:r.objects.map(p=>({...p})),setup:{...r.setup},prediction:r.prediction,conclusion:''})}>
      {t('Повторить из копии условий','Шарттардың көшірмесінен қайталау')}</button>
    </article>})}
    {s.journal.length>0&&<details><summary>{t('Таблица и CSV','Кесте және CSV')}</summary>
     <StudioNotebook language={language} downloadName="bagyt-station.csv" entries={[...s.journal].reverse().map((r,i)=>({
      id:r.id,at:r.at,evidence:r.evidence,title:t('Опыт','Тәжірибе')+' '+(i+1),prediction:r.prediction,conclusion:r.conclusion,
      measures:[{label:t('Сигнал','Сигнал'),value:r.observation.signal,unit:'/100'},
       {label:t('Качество','Сапа'),value:r.observation.quality,unit:'/100'},
       {label:t('Выдержка','Экспозиция'),value:r.setup.exposure,unit:t('усл. шаг','шартты қадам')}],
     }))}/>
    </details>}
   </aside>
  </div>
 </section>
}
