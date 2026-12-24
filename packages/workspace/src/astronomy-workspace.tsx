import {guideRecords} from './guide-observations'
import {StudioComponentShelf} from './studio-component-shelf'
import {applyObservationConditions,observationLibraryKey,observationRegistry,previewLight,previewMoon,previewSpectrum,selectedConditions,
 stockObservations,type ObservationConditions,type ObservationPlacementIssue} from './astronomy-observation-components'
import {componentRef,type LibrarySelection} from './studio-components'
import {AstronomyPhotometry} from './astronomy-photometry'
import {emptyPhotometry} from './astronomy-photometry-domain'
import {StudioRecovery} from './studio-recovery'
import {useStudioPlayback} from './studio-playback'
import {useCallback,useEffect,useRef,useState,type ReactNode} from 'react'
import {AstronomySources,ASTRO_RECORD_LIMIT,moonLight,readMoon,recordAstronomy,isAstronomy,moonSeriesPoint,readMoonSeries,moonSeriesSteps,type MoonSeriesPoint,type AstronomyProject,type MoonCondition,type MoonPhase,type ObservationKind} from './astronomy-domain'
import {AstronomyMission,SpectrumTrack} from './astronomy-mission'
import {AstronomyStation} from './astronomy-station'
import {emptyMission} from './astronomy-mission-domain'
import {emptyStation} from './astronomy-station-domain'
import {StudioCommandStrip,type StudioToolCommand} from './studio-commands'
import {useStudioDocument} from './studio-document'
import type {StudioWriteIntent} from './studio-document-core'
import type {StudioActions} from './studio-command-contract'
import {StudioNotebook} from './studio-notebook'
import {StudioChrome} from './studio-chrome'
import {ProjectTransfer} from './project-transfer'
import type {ResearchWorkspaceProps} from './research-workspace-contract'
import {astronomyProperties} from './studio-properties'
import {dayName} from './day-name'
import './astronomy-workspace.css'

const phases:Record<MoonPhase,[string,string]>={
 new:['Новолуние','Жаңа Ай'], 'waxing-crescent':['Растущий серп','Өсіп келе жатқан орақ'], 'first-quarter':['Первая четверть','Бірінші ширек'],
 'waxing-gibbous':['Растущая выпуклая Луна','Өсіп келе жатқан дөңес Ай'], full:['Полнолуние','Толған Ай'],
 'waning-gibbous':['Убывающая выпуклая Луна','Кеміп келе жатқан дөңес Ай'], 'last-quarter':['Последняя четверть','Соңғы ширек'],
 'waning-crescent':['Убывающий серп','Кеміп келе жатқан орақ'],
}
const colors={a:'#65c6e8',b:'#f4c180'}
type Paint=(ctx:CanvasRenderingContext2D,w:number,h:number)=>void
function Diagram({paint,testId,description}:{paint:Paint;testId:string;description:string}){
 const canvas=useRef<HTMLCanvasElement>(null)
 useEffect(()=>{
  const el=canvas.current,ctx=el?.getContext('2d')
  if(!el||!ctx)return
  const draw=()=>{
   const rect=el.getBoundingClientRect()
   const dpr=Math.min(1.8,window.devicePixelRatio||1)
   const width=Math.round(rect.width*dpr),height=Math.round(rect.height*dpr)
   if(width<3||height<3)return
   el.width=width;el.height=height
   ctx.setTransform(dpr,0,0,dpr,0,0)
   paint(ctx,rect.width,rect.height)
  }
  draw()
  if(typeof ResizeObserver==='undefined')return
  const obs=new ResizeObserver(draw);obs.observe(el)
  return ()=>obs.disconnect()
 },[paint])
 return <canvas ref={canvas} data-testid={testId} role="img" aria-label={description}/>
}
const disk=(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,fill:string|CanvasGradient)=>{
 ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill()
}
function MoonDisk({value,slot,description}:{value:MoonCondition;slot:string;description:string}){
 const {angle,latitude}=value
 const paint=useCallback((ctx:CanvasRenderingContext2D,w:number,h:number)=>{
  const size=176,r=85
  const canvas=ctx.canvas.ownerDocument.createElement('canvas')
  canvas.width=size;canvas.height=size
  const draw=canvas.getContext('2d')
  if(!draw)return
  const img=draw.createImageData(size,size),[sx,sy,sz]=moonLight({angle,latitude})
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const u=(x-size/2+.5)/r,v=(y-size/2+.5)/r
   const depth=1-u*u-v*v
   if(depth<0)continue
   const z=Math.sqrt(depth),lighting=u*sx+v*sy+z*sz
   const bright=lighting>0?178+66*Math.pow(lighting,.38):31+12*z
   const index=(y*size+x)*4
   img.data[index]=bright;img.data[index+1]=bright+(lighting>0?1:5);img.data[index+2]=bright+(lighting>0?4:12);img.data[index+3]=255
  }
  draw.putImageData(img,0,0)
  const fitted=Math.min(w,h)*.88
  ctx.drawImage(canvas,(w-fitted)/2,(h-fitted)/2,fitted,fitted)
 },[angle,latitude])
 return <Diagram paint={paint} testId={'astronomy-disc-'+slot} description={description}/>
}
function ObservationPreview({value,language}:{value:ObservationConditions;language:'ru'|'kk'}){
 const kk=language==='kk',fmt=new Intl.NumberFormat(kk?'kk-KZ':'ru-RU',{maximumFractionDigits:4});
 const t=(ru:string,kz:string)=>kk?kz:ru;
 if(value.kind==='moon'){
  const result=previewMoon(value.settings)
  return <div className="astro-preset-pair" data-astro-preview="moon">{([['a',0],['b',1]] as const).map(([k,i])=><figure key={k}>
   <figcaption>{k.toUpperCase()} · {fmt.format(value.settings[k].angle)}° · {fmt.format(result[i].fraction*100)}%</figcaption>
   <MoonDisk value={value.settings[k]} slot={'preset-'+k} description={kk?'Шартты бұрыштағы жарық диск':'Освещённый диск при записанном условном угле'}/>
  </figure>)}</div>
 }
 if(value.kind==='photometry'){
  const s=value.settings,read=previewLight(s),shown=(k:'a'|'b')=>s.subtract?read[k].clean:read[k].raw
  const ceiling=Math.max(shown('a'),shown('b'))
  return <figure className="astro-preset-readings" data-astro-preview="photometry">
   <figcaption>{t('Поток в условиях A и B','A және B шарттарындағы жарық ағыны')}</figcaption>
   <p>{t('Фоновый свет','Фондық жарық')}: {fmt.format(s.background)} F₀ · {s.subtract?t('фон вычтен','фон шегерілді'):t('с фоном','фонмен бірге')}</p>
   <p>{t('Общая шкала A и B','A мен B ортақ шкаласы')}: <span>0–{fmt.format(ceiling)} F₀</span></p>
   <dl className="astro-preset-flux">
    {(['a','b'] as const).map(k=><div key={k} data-astro-flux={k}>
     <dt>{k.toUpperCase()} · {fmt.format(s[k].distance)} r₀</dt>
     <dd><span data-preview-flux={shown(k)}>{fmt.format(shown(k))} F₀</span>
      <span className="astro-flux-track" aria-hidden="true"><span style={{inlineSize:100*shown(k)/ceiling+'%'}}/></span>
     </dd>
    </div>)}
   </dl>
   <p>{t('Расчётное A/B','Есептелген A/B')} = <strong data-preview-light-ratio={read.ratio}>{fmt.format(read.ratio)}</strong>×</p>
  </figure>
 }
 const readings=previewSpectrum(value.settings)
 return <figure className="astro-preset-readings" data-astro-preview="spectrum">
  <figcaption>{t('Две полосы каждого источника','Әр көздің екі түс жолағы')}</figcaption>
  <p>{t('Ресурс плана','Жоспар ресурсы')}: {value.settings.budget} · {t('Выдержка примера','Мысал экспозициясы')}: 1.</p>
  <p>{t('Только расчётный пример. Измерения не записываются, ресурс не расходуется.','Бұл есептік мысал. Өлшем жазылмайды, ресурс жұмсалмайды.')}</p>
  <div className="mission-scale" aria-hidden="true"><span>0</span><span>50</span><span>100</span></div>
  {value.settings.sources.map(source=><section className="astro-spectrum-source" key={source} data-preview-source={source}>
   <h5>{source}</h5>
   {readings.filter(r=>r.source===source).map(r=><div key={r.band} className="mission-row" data-band={r.band}>
    <div><b>{r.band==='blue'?t('Синяя','Көк'):t('Красная','Қызыл')}</b> <span data-preview-signal={r.value} data-preview-error={r.error}>{fmt.format(r.value)} ± {fmt.format(r.error)}</span></div>
    <SpectrumTrack value={r.value} error={r.error}/>
   </div>)}
  </section>)}
 </figure>
}
const axis=(ctx:CanvasRenderingContext2D,x:number,y:number,x2:number,y2:number)=>{
 ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);ctx.stroke()
}
function Orbit({a,b,description}:{a:MoonCondition;b:MoonCondition;description:string}){
 const paint=useCallback((ctx:CanvasRenderingContext2D,w:number,h:number)=>{
  const cx=w*.44,cy=h*.50,r=Math.min(w*.28,h*.34)
  ctx.strokeStyle='#3f5873';ctx.lineWidth=1;ctx.setLineDash([3,6])
  ctx.beginPath();ctx.arc(cx,cy,r,0,Math.PI*2);ctx.stroke()
  axis(ctx,Math.max(4,cx-r*1.17),cy,Math.min(w-4,cx+r*1.21),cy)
  ctx.setLineDash([])
  const earth=ctx.createLinearGradient(cx-12,cy+9,cx+13,cy-11)
  earth.addColorStop(0,'#28527d');earth.addColorStop(1,'#83c6ed')
  disk(ctx,cx,cy,Math.max(10,r*.105),earth)
  ctx.strokeStyle='#f4c180';ctx.lineWidth=1.3
  const arrowRight=w-Math.max(19,w*.06),arrowLeft=cx+r+17
  if(arrowRight-arrowLeft>15)for(const yy of [cy-16,cy,cy+16]){
   axis(ctx,arrowRight,yy,arrowLeft,yy);axis(ctx,arrowLeft,yy,arrowLeft+7,yy-4);axis(ctx,arrowLeft,yy,arrowLeft+7,yy+4)
  }
  for(const [key,p] of [['a',a],['b',b]] as const){
   const d=p.angle*Math.PI/180,x=cx+Math.cos(d)*r,y=cy-Math.sin(d)*r
   ctx.strokeStyle=colors[key];ctx.globalAlpha=.55;axis(ctx,cx,cy,x,y);ctx.globalAlpha=1
   disk(ctx,x,y,8,colors[key])
   ctx.font='700 12px system-ui';ctx.textAlign='center';ctx.fillStyle=colors[key]
   const alternate=key==='b'&&Math.abs(a.angle%360-b.angle%360)<8
   ctx.fillText(key.toUpperCase(),x+(alternate?16:0),y+(y>cy?25:-13))
  }
 },[a,b])
 return <Diagram paint={paint} testId="astronomy-orbit" description={description}/>
}
function MoonAxes({language,series=false}:{language:'ru'|'kk';series?:boolean}){
 const kk=language==='kk'
 return <dl className="astro-plot-axes">
  <div><dt>X · {series?(kk?'Қадам':'Шаг'):(kk?'Шартты бұрыш':'Условный угол')}</dt><dd>{series?'0 … '+moonSeriesSteps:'0° … 360°'}</dd></div>
  <div><dt>Y · {kk?'Жарық үлесі':'Освещённая доля'}</dt><dd>0% … 100%</dd></div>
 </dl>
}
function Curve({a,b,language}:{a:MoonCondition;b:MoonCondition;language:'ru'|'kk'}){
 const t=(ru:string,kk:string)=>language==='ru'?ru:kk
 const x=(angle:number)=>12+336*angle/360,y=(fraction:number)=>98-86*fraction
 const mark=(p:MoonCondition)=>[x(p.angle),y(readMoon(p).fraction)] as const
 const [ax,ay]=mark(a),[bx,by]=mark(b)
 const samples=(p:MoonCondition)=>Array.from({length:121},(_,i)=>x(i*3)+','+y(readMoon({angle:i*3,latitude:p.latitude}).fraction)).join(' ')
 return <figure className="astro-plot">
  <svg viewBox="0 0 360 110" role="img" className="astro-series-chart" data-testid="astronomy-chart"
   aria-label={t('Освещённая доля в модели, кривые условий A и B','Үлгідегі жарық үлесі, A мен B шарттарының қисықтары')}>
   <path d="M 12 12H348V98H12Z M12 55H348 M96 12V98 M180 12V98 M264 12V98" className="astro-plot-grid"/>
   <polyline className="astro-plot-a" points={samples(a)} data-astro-curve="a"/>
   <polyline className="astro-plot-b" points={samples(b)} data-astro-curve="b" strokeDasharray="5 4"/>
   <circle className="astro-plot-a astro-plot-marker" cx={ax} cy={ay} r="5.4"/>
   <rect className="astro-plot-b astro-plot-marker" x={bx-3.7} y={by-3.7} width="7.4" height="7.4"/>
  </svg>
  <MoonAxes language={language}/>
  <figcaption>
   <p className="astro-plot-key"><span>A · {t('сплошная и круг','тұтас сызық пен дөңгелек')}</span><span>B · {t('пунктир и квадрат','үзік сызық пен шаршы')}</span></p>
   {Math.abs(a.latitude)===Math.abs(b.latitude)&&<p className="astro-curve-note" data-astro-coincident>
    {t('При этих широтах линии совпадают. Круг и квадрат отмечают выбранные углы A и B.','Бұл ендіктерде сызықтар беттеседі. Дөңгелек пен шаршы таңдалған A және B бұрыштарын көрсетеді.')}</p>}
  </figcaption>
 </figure>
}
function MoonSeriesTable({points,language}:{points:MoonSeriesPoint[];language:'ru'|'kk'}){
 const t=(ru:string,kk:string)=>language==='ru'?ru:kk
 const fmt=new Intl.NumberFormat(language==='ru'?'ru-RU':'kk-KZ',{maximumFractionDigits:2})
 return <div className="astro-series-readings">
  {points.length>1&&<figure className="astro-plot">
   <svg viewBox="0 0 360 110" role="img" className="astro-series-chart" data-testid="astronomy-steps-chart"
    aria-label={t('Записанная освещённая доля на каждом шаге. Числа доступны в таблице.','Әр қадамда жазылған жарық үлесі. Мәндер кестеде берілген.')}>
    <path d="M12 12H348V98H12Z M12 55H348" className="astro-plot-grid"/>
    <polyline points={points.map(point=>(12+336*point.step/moonSeriesSteps)+','+(98-86*point.fraction)).join(' ')} className="astro-plot-a"/>
    <circle className="astro-plot-a astro-plot-marker" cx={12+336*points.at(-1)!.step/moonSeriesSteps} cy={98-86*points.at(-1)!.fraction} r="4"/>
   </svg>
   <MoonAxes language={language} series/>
  </figure>}
  <details><summary>{t('Измеренные угол и доля по шагам','Қадам бойынша өлшенген бұрыш пен үлес')}</summary>
   <table><thead><tr>{([
    ['№',t('Шаг','Қадам')],['°',t('Угол, °','Бұрыш, °')],['%',t('Доля, %','Үлес, %')],
   ] as const).map(([symbol,label])=><th scope="col" key={symbol} aria-label={label}>
    <span className="astro-table-long" aria-hidden="true">{label}</span>
    <span className="astro-table-short" aria-hidden="true">{symbol}</span>
   </th>)}</tr></thead>
    <tbody>{points.map(point=><tr key={point.step}><th scope="row">{point.step}</th>
     <td>{fmt.format(point.angle)}</td><td>{fmt.format(point.fraction*100)}</td></tr>)}</tbody>
   </table>
  </details>
 </div>
}
export function AstronomyWorkspace(props:ResearchWorkspaceProps<AstronomyProject>){
 const {language,complexity}=props,kk=language==='kk',advanced=complexity==='advanced'
 const t=(ru:string,kz:string)=>kk?kz:ru
 const [notice,setNotice]=useState(''),[showSources,setShowSources]=useState(false)
 const [tool,setTool]=useState<'moon'|'station'|'mission'|'photometry'>(props.entryTool??'moon')
 const [conditionIssue,setConditionIssue]=useState<ObservationPlacementIssue|null>(null)
 const kind:ObservationKind|null=tool==='mission'?'spectrum':tool==='station'?null:tool
 const [chosen,setChosen]=useState<string|null>(null),[transfer,setTransfer]=useState<string|null>(null)
 const work=useStudioDocument(props.initial,isAstronomy,{persist:props.save,dirty:props.setDirty,...(props.slot?{recovery:{slot:props.slot,tool:'astro-research'}}:{}),
  carry:(old,live)=>({...old,records:live.records,
   ...(live.station?.journal.length?{station:{...(old.station??emptyStation()),journal:live.station.journal}}:{}),
   ...(live.mission?.history.length?{mission:{...(old.mission??emptyMission()),history:live.mission.history}}:{}),
   ...(live.photometry?.trials.length?{photometry:{...(old.photometry??emptyPhotometry()),trials:live.photometry.trials}}:{})})})
 const {value:project,dirty:altered}=work.state
 const observationTemplate=kind==='moon'?project.moonTemplate:kind==='photometry'?project.photometry?.template:
  kind==='spectrum'?project.mission?.plan.template:undefined
 const notebook=useRef<HTMLElement>(null),stage=useRef<HTMLElement>(null)
 const series=useStudioPlayback<{a:MoonCondition;b:MoonCondition;step:number},MoonSeriesPoint>({
  prepare:()=>{
   const {a,b}=work.value()
   if(a.angle===b.angle)throw Error('same-angle')
   if(a.latitude!==b.latitude)throw Error('different-latitudes')
   return {a:{...a},b:{...b},step:0}
  },
  advance:model=>{
   const frame=moonSeriesPoint(model.a,model.b,++model.step)
   return {frame,done:model.step===moonSeriesSteps}
  },interval:240,
 })
 const seriesPhase=series.state.phase,seriesLocked=seriesPhase==='running'||seriesPhase==='paused'
 const record=project.records.find(x=>x.id===chosen)
 const savedSeries=record?readMoonSeries(record.a,record.b,record.series):null
 const model=series.current(),points=model?[moonSeriesPoint(model.a,model.b,0),...series.state.frames]:[]
 const position=(record?savedSeries:points)?.at(-1)
 function beginSeries(){if(!record){setNotice('');series.play()}}
 function stepSeries(){if(!record){setNotice('');series.step()}}
 function resetSeries(){if(!record){setNotice('');series.reset()}}
 const a=record?.a??project.a,b=record?.b??project.b,ra=readMoon(a),rb=readMoon(b)
 const locale=kk?'kk-KZ':'ru-RU'
 const percent=(fraction:number)=>new Intl.NumberFormat(locale,{style:'percent',maximumFractionDigits:advanced?2:0}).format(fraction)
 const angle=(value:number)=>new Intl.NumberFormat(locale,{maximumFractionDigits:1}).format(value)+'°'
 const date=(input:string)=>dayName(new Date(input),kk?'kk':'ru',true)+', '+new Date(input).toISOString().slice(11,16)+' UTC'
 const phase=(value:MoonPhase)=>phases[value][kk?1:0]
 const timeKind=t('Условный угол Луны на орбите','Айдың орбитадағы шартты бұрышы')
 const activeJournal=tool==='moon'?project.records:tool==='station'?project.station?.journal:
  tool==='mission'?project.mission?.history:project.photometry?.trials
 const observed=tool==='moon'&&record?record:tool==='photometry'?activeJournal?.at(-1):activeJournal?.[0]
 useEffect(()=>{props.onContext?.({localSlot:props.slot,section:'astronomy',
  research:{tool,records:guideRecords(activeJournal?.length??0,observed?.evidence,tool==='moon'&&!!record)},goal:tool==='photometry'?t('Сравнить потоки света и расстояния','Жарық ағыны мен қашықтықты салыстыру'):
    tool==='station'?t('Собрать и испытать неподвижную оптическую станцию','Қозғалмайтын оптика станциясын құрастыру және сынау'):
    tool==='mission'?t('Различить учебные источники по спектру','Оқу көздерін спектрі бойынша ажырату'):
     t('Сравнить фазы Луны','Ай фазаларын салыстыру'),
  tools:tool==='moon'?['A','B','θ']:tool==='photometry'?['F/F₀','r/r₀']:tool==='station'?['XYZ']:['A','B','RGB']})},[language,props.onContext,props.slot,tool,activeJournal?.length,observed?.evidence,record])
 function update(next:AstronomyProject,intent:StudioWriteIntent=true){
  try{work.write(next,intent);setNotice('')}
  catch{setNotice(t('Изменение недопустимо. Последние условия сохранены в работе.','Өзгеріс жарамсыз. Алдыңғы шарттар жұмыста қалды.'))}
 }
 const conditionProblems:Record<ObservationPlacementIssue,string>={
  invalid:t('Настройки не прошли проверку. Работа осталась прежней.','Баптаулар тексерістен өтпеді. Жұмыс өзгермеді.'),
  duplicate:t('Два компонента задают условия одного опыта. Ни одно условие не заменено.',
   'Екі компонент бір тәжірибенің шарттарын береді. Ешбір шарт ауыстырылмады.'),
  'active-spectrum':t('В рабочем спектре уже есть измерения. Сохрани наблюдение или начни новую серию перед заменой плана.',
   'Жұмыс спектрінде өлшемдер бар. Жоспарды ауыстыру алдында бақылауды сақта не жаңа серияны баста.'),
 }
 function placeConditions(parts:readonly LibrarySelection<ObservationConditions>[]){
  if(work.pending||series.locked())return false
  const applied=applyObservationConditions(work.value(),parts)
  if(applied.issue){setConditionIssue(applied.issue);return false}
  if(parts.some(p=>p.payload.kind==='moon')){series.stop();setChosen(null)}
  update(applied.next);setConditionIssue(null);setTool(applied.focus==='spectrum'?'mission':applied.focus)
  return true
 }
 function storeProject(){
  if(props.saveBusy)return
  if(!work.save(undefined,()=>setNotice(work.current().dirty?
   t('Сохранена предыдущая версия; новые правки ещё не записаны.','Алдыңғы нұсқа сақталды; жаңа өзгерістер әлі жазылмады.'):
   t('Проект сохранён.','Жоба сақталды.'))))
   setNotice(t('Сохранить сейчас не удалось. Текущая работа не закрыта.','Қазір сақтау мүмкін болмады. Ағымдағы жұмыс жабылған жоқ.'))
 }
 function editHistory(redo=false){
  if(!series.locked()&&work.undo(redo)){series.stop();setChosen(null);setNotice('')}
 }
 function showRecord(id:string){
  series.stop();setChosen(id)
  requestAnimationFrame(()=>stage.current?.querySelector<HTMLButtonElement>('[data-testid=astronomy-live]')?.focus())
 }
 function resumeDraft(){
  setChosen(null);setNotice('')
  requestAnimationFrame(()=>notebook.current?.querySelector<HTMLInputElement>('[data-testid=astronomy-question]')?.focus())
 }
 function saveObservation(){
  if(series.locked())return
  try{
   const next=recordAstronomy(work.value(),undefined,undefined,seriesPhase==='complete'?{version:1,points}:undefined)
   update(next,false);showRecord(next.records[0]!.id)
   setNotice(t('Снимок и вывод добавлены. Нажми «Сохранить проект», чтобы открыть их снова.','Өлшем мен қорытынды журналға қосылды. Оларды қайта ашу үшін «Жобаны сақтау» түймесін бас.'))
  }catch(err){
   const key=(err as Error).message
   setNotice(key==='same-condition'?t('Измени условие B, чтобы сравнить его с A.','A-мен салыстыру үшін B шартын өзгерт.'):
    key==='record-limit'?t('Журнал заполнен. Новый проект оставит эти записи на месте.','Журнал толы. Жаңа жоба бұл жазбаларды орнында қалдырады.'):
    key==='invalid-series'?t('Параметры ряда изменились. Повтори расчёт, затем запиши снимок.','Қатардың параметрлері өзгерді. Есептеуді қайталап, өлшемді жаз.'):
     t('Заполни вопрос, прогноз и вывод.','Сұрақты, болжамды және қорытындыны толтыр.'))
  }
 }
 function exportCopy(){
  const json=props.onExport(work.value())
  if(json!==null)setTransfer(json)
  else setNotice(t('Не удалось подготовить копию.','Көшірме дайындалмады.'))
 }
 const commit=()=>storeProject()
 const showModel=()=>{setShowSources(open=>!open)}
 const lesson=tool==='photometry'&&props.entryTool!=='photometry'&&props.openLesson?
  ()=>props.openLesson?.('stellar-distance'):props.lesson
 const actions:StudioActions={...props.chrome?.actions,new:props.newProject,open:props.openProjects,
  save:props.saveBusy||work.pending?undefined:commit,export:exportCopy,import:props.onImport,preferences:props.settings,
  docs:tool==='moon'?showModel:undefined,tutorials:lesson,
  run:tool==='moon'&&!record&&seriesPhase!=='running'?beginSeries:undefined,
  pause:tool==='moon'&&seriesPhase==='running'?series.pause:undefined,
  step:tool==='moon'&&!record&&seriesPhase!=='running'&&seriesPhase!=='complete'?stepSeries:undefined,
  stop:tool==='moon'&&seriesPhase!=='edit'?series.stop:undefined,reset:tool==='moon'&&!record&&seriesPhase!=='edit'?resetSeries:undefined,
  undo:!seriesLocked&&work.state.old.length?()=>editHistory():undefined,redo:!seriesLocked&&work.state.next.length?()=>editHistory(true):undefined}
 const toolSpecs=[
  ['moon',['Фазы Луны','Ай фазалары'],['Сравнить углы и освещённость','Бұрыштар мен жарық үлесін салыстыру']],
  ['station',['Станция наблюдений','Бақылау станциясы'],['Собрать оптический макет','Оптикалық макет жинау']],
  ['mission',['Спектральная миссия','Спектрлік зерттеу'],['Сравнить полосы и неопределённость','Жолақтар мен белгісіздікті салыстыру']],
  ['photometry',['Фотометрия звёзд','Жұлдыз фотометриясы'],['Проверить яркость, расстояние и влияние фона','Жарықты, қашықтықты және фон әсерін тексеру']],
 ] as const
 const toolCommands:StudioToolCommand[]=toolSpecs.map(([id,label,detail])=>({id,label,detail,active:tool===id,
  run:()=>{
   const before=document.activeElement
   if(id!=='moon')series.pause()
   setTool(id)
   requestAnimationFrame(()=>{
    if(document.activeElement===before||document.activeElement===document.body)
     document.querySelector<HTMLButtonElement>('[data-testid=astronomy-'+id+'-tab]')?.focus()
   })
  }}))
 const status=notice||(props.saveBusy?t('Сохранение…','Сақталып жатыр…'):altered?t('Не сохранено','Сақталмаған'):props.saveStatus)
 const toolTitle=toolCommands.find(item=>item.id===tool)!.label[kk?1:0]
 function conditionControls(slot:'a'|'b',value:MoonCondition){
  const edit=(next:Partial<MoonCondition>,intent?:StudioWriteIntent)=>{
   if(series.locked())return
   if(series.phase()!=='edit'||series.state.error)series.stop()
   update({...work.value(),[slot]:{...work.value()[slot],...next}},intent)
  }
  const finish=work.finishGroup
  return <fieldset className="astro-condition" data-slot={slot} disabled={seriesLocked}>
   <legend><b>{slot.toUpperCase()}</b> {slot==='a'?t('Исходное условие','Бастапқы шарт'):t('Для сравнения','Салыстыру шарты')}</legend>
   <label htmlFor={'astro-angle-'+slot}>{timeKind} <output htmlFor={'astro-angle-'+slot}>{angle(value.angle)}</output></label>
   <input id={'astro-angle-'+slot} data-testid={'astronomy-angle-'+slot} type="range" min={astronomyProperties.angle.min} max={astronomyProperties.angle.max} step={astronomyProperties.angle.step} value={value.angle} onBlur={finish} onPointerUp={finish} onKeyUp={finish} onChange={e=>edit({angle:e.currentTarget.valueAsNumber},'moon-angle-'+slot)}/>
   <div className="astro-anchors">{[0,90,180,270].map(n=><button key={n} type="button" aria-pressed={value.angle===n}
    data-testid={'astronomy-angle-'+slot+'-'+n} onClick={()=>edit({angle:n})}>{n}°</button>)}</div>
   {(advanced||value.latitude!==0||a.latitude!==b.latitude)&&<label className="astro-lat"><span>{t('Широта Луны в модели','Модельдегі Ай ендігі')}</span><output>{angle(value.latitude)}</output>
    <input data-testid={'astronomy-latitude-'+slot} type="range" min={astronomyProperties.latitude.min} max={astronomyProperties.latitude.max} step={astronomyProperties.latitude.step} value={value.latitude} onBlur={finish} onPointerUp={finish} onKeyUp={finish} onChange={e=>edit({latitude:e.currentTarget.valueAsNumber},'moon-latitude-'+slot)}/>
   </label>}
  </fieldset>
 }
 function tile(slot:'a'|'b',value:MoonCondition,p:typeof ra):ReactNode{
  return <figure className="astro-moon" data-slot={slot}>
   <figcaption><span>{slot.toUpperCase()}</span> <strong>{percent(p.fraction)}</strong></figcaption>
   <MoonDisk slot={slot} value={value} description={t('Видимый диск Луны, освещено ','Айдың көрінетін дискі, жарық үлесі ')+percent(p.fraction)}/>
   <p data-testid={'astronomy-fraction-'+slot} data-value={p.fraction.toFixed(6)}>{phase(p.phase)}</p>
  </figure>
 }
 return <div className="astro-workspace" data-testid="astronomy-workspace" lang={language}>
  {props.chrome&&<StudioChrome {...props.chrome} workspace="space" title={props.title} status={status} actions={actions}/>}
  <div className="astro-scroll">
   <header className="astro-toolbar">
    <div><small>{t('Астрономическая лаборатория','Астрономия зертханасы')}</small><h1>{toolTitle}</h1></div>
    <div className="astro-tool-actions">
     <StudioCommandStrip language={language} actions={actions} tools={toolCommands}/>
     {tool==='moon'&&<button type="button" className="astro-mobile-only" onClick={()=>notebook.current?.focus()}>
      {t('К журналу','Журналға өту')}</button>}
     {lesson&&<button type="button" onClick={lesson} data-testid="astronomy-tool-lesson">{t('Урок','Сабақ')}</button>}
     <button type="button" onClick={props.openLegacy}>{t('Атлас космоса','Ғарыш атласы')}</button>
     <button type="button" data-testid="astronomy-save" className="astro-primary" disabled={props.saveBusy||work.pending} onClick={commit}>{t('Сохранить проект','Жобаны сақтау')}</button>
    </div>
   </header>
   <StudioRecovery language={language} source={work.recovery} copy={value=>{
    const raw=props.onExport(value);if(raw)setTransfer(raw);else setNotice(t('Не удалось подготовить копию.','Көшірме дайындалмады.'))
   }}/>
   <nav className="astro-tool-tabs" aria-label={t('Инструменты астрономии','Астрономия құралдары')}>
    {toolCommands.map(command=><button key={command.id} type="button" aria-pressed={command.active}
     data-testid={'astronomy-'+command.id+'-tab'} onClick={command.run}>{command.label[kk?1:0]}</button>)}
   </nav>
   {kind&&<div className="astro-condition-workbench">
    {observationTemplate&&<p data-astro-template-origin>{t('Основа условий','Шарттардың негізі')}: {componentRef(observationTemplate)}</p>}
    <StudioComponentShelf language={language} scope="observations" storageKey={observationLibraryKey} registry={observationRegistry}
     stock={stockObservations} selection={selectedConditions(project,kind)} onInsert={placeConditions} locked={work.pending||seriesLocked} destination={project}
     mayRevise={(old,next)=>old.kind===next.kind} mayRequire={(part,other)=>part.kind!==other.kind}
     compatibility={t('Астрономическая лаборатория · локальные учебные условия','Астрономия зертханасы · жергілікті оқу шарттары')}
     insertLabel={t('Применить копию условий','Шарттар көшірмесін қолдану')}
     insertedMessage={t('Условия изменены в черновике. Журналы и тексты не заменены.','Нобайдағы шарттар өзгерді. Журналдар мен мәтіндер ауыстырылмады.')}
     placementReason={part=>part.kind==='spectrum'&&project.mission?.data.length?conditionProblems['active-spectrum']:null}
     preview={value=><ObservationPreview value={value} language={language}/>}
     facts={()=> <p>{t('Применение меняет только учебные параметры. Прогноз, выводы и записи не входят в файл.',
      'Қолдану тек оқу параметрлерін өзгертеді. Болжам, қорытынды және жазбалар файлға кірмейді.')}</p>}
     noSelection={t('Для спектра выбери два или три условных источника. Для других опытов нужны допустимые числа.',
      'Спектр үшін екі не үш шартты көзді таңда. Басқа тәжірибелерге жарамды сандар қажет.')}/>
    {conditionIssue&&<p role="alert" data-astro-template-error>{conditionProblems[conditionIssue]}</p>}
   </div>}
   {tool==='photometry'?<AstronomyPhotometry value={project.photometry} language={language} locked={work.pending}
    finishEdit={work.finishGroup} onChange={(photometry,intent)=>update({...work.value(),photometry},intent)}/>:
    tool==='mission'?<AstronomyMission value={project.mission} station={project.station}
    onChange={(mission,intent)=>update({...work.value(),mission},intent)} finishEdit={work.finishGroup} language={language} advanced={advanced} locked={work.pending}/>:
    tool==='station'?<AstronomyStation value={project.station} language={language} advanced={advanced} destination={project}
     onChange={(station,intent)=>update({...work.value(),station},intent)} history={{undo:actions.undo,redo:actions.redo,finish:work.finishGroup}} locked={work.pending}/>:<div className="astro-grid" inert={work.pending}>
    <section className="astro-bench" ref={stage} aria-label={t('Сравнение фаз','Фазаларды салыстыру')}>
     {record&&<div className="astro-reading-banner"><span>{t('Снимок от ','Жазба: ')}<time dateTime={record.at}>{date(record.at)}</time></span>
      <button type="button" data-testid="astronomy-live" onClick={resumeDraft}>{t('Вернуться к сравнению','Салыстыруға оралу')}</button></div>}
     <div className="astro-optics">
      <section className="astro-orbit" aria-label={t('Взаимное положение объектов','Денелердің өзара орналасуы')}>
       <div className="astro-legend">{t('Вид сверху · стрелки от Солнца','Үстінен көрініс · бағыттар Күннен тарайды')}</div>
       <Orbit a={a} b={b} description={t('Земля внутри условной орбиты Луны. Свет идёт справа.','Жер Айдың шартты орбитасының ортасында. Жарық оң жақтан түседі.')}/>
       <div className="astro-scale">{t('Расстояния и размеры не в масштабе','Қашықтық пен өлшемдер масштабқа сай емес')}</div>
      </section>
      <section className="astro-discs" aria-label={t('Вид Луны с Земли','Жерден көрінетін Ай')}>
       <div className="astro-legend">{t('Вид с Земли · доля освещённого диска','Жерден көрініс · жарық дискінің үлесі')}</div>
       <div>{tile('a',a,ra)}{tile('b',b,rb)}</div>
      </section>
     </div>
     {advanced&&<section className="astro-curve">
      <h2>{t('Освещённая доля по углу','Жарық үлесінің бұрышқа тәуелділігі')}</h2>
      <Curve a={a} b={b} language={language}/>
      <div className="astro-model-values">
       {([['A',a,ra],['B',b,rb]] as const).map(([name,condition,disk])=><section key={name} aria-label={t('Условие ','Шарт ')+name}>
        <h3>{name} · {phase(disk.phase)}</h3>
        <dl>
         <div><dt>{t('Угол','Бұрыш')}</dt><dd>{angle(condition.angle)}</dd></div>
         <div><dt>{t('Широта','Ендік')}</dt><dd>{angle(condition.latitude)}</dd></div>
         <div><dt>{t('От Солнца','Күннен бұрыш')}</dt><dd>{angle(disk.solarElongation)}</dd></div>
         <div><dt>{t('Освещённая доля','Жарық үлесі')}</dt><dd>{percent(disk.fraction)}</dd></div>
        </dl>
       </section>)}
      </div>
     </section>}
     <section className="astro-series" aria-labelledby="astro-series-title" data-testid="astronomy-series" data-series-state={record?'archived':seriesPhase}>
      <h2 id="astro-series-title">{t('Ряд фаз между углами A и B','A мен B бұрыштарының арасындағы фазалар қатары')}</h2>
      <p>{t('Шаг означает долю выбранного углового интервала, не сутки. Широта одинакова; это геометрическая модель, не календарь и не расчёт движения аппарата.',
        'Қадам таңдалған бұрыш аралығының бір бөлігі, тәулік емес. Ендік бірдей; бұл геометриялық модель, күнтізбе не аппарат қозғалысының есебі емес.')}</p>
      {!record&&<div className="astro-anchors" role="group" aria-label={t('Управление рядом фаз','Фазалар қатарын басқару')}>
       <button type="button" data-testid="astronomy-series-run" disabled={seriesPhase==='running'} onClick={beginSeries}>
        {seriesPhase==='paused'?t('Продолжить','Жалғастыру'):t('Запустить','Іске қосу')}</button>
       <button type="button" data-testid="astronomy-series-pause" disabled={seriesPhase!=='running'} onClick={series.pause}>{t('Пауза','Кідірту')}</button>
       <button type="button" data-testid="astronomy-series-step" disabled={seriesPhase==='running'||seriesPhase==='complete'} onClick={stepSeries}>{t('Один шаг','Бір қадам')}</button>
       <button type="button" data-testid="astronomy-series-stop" disabled={seriesPhase==='edit'} onClick={series.stop}>{t('Остановить','Тоқтату')}</button>
       <button type="button" data-testid="astronomy-series-reset" disabled={seriesPhase==='edit'} onClick={resetSeries}>{t('Сбросить','Бастапқы күйге қайтару')}</button>
      </div>}
      {seriesLocked&&tool==='moon'&&!record&&<p role="status">{t('Условия A и B зафиксированы. Можно изменять текст наблюдения. Сброс возвращает к исходному углу.',
        'A және B шарттары бекітілді. Бақылау мәтінін өзгертуге болады. Қалпына келтіру бастапқы бұрышқа қайтарады.')}</p>}
      {!position&&!series.state.error&&!record&&<div className="studio-feedback" data-studio-state="empty">
       <strong>{t('Ряд пока не записан','Қатар әлі жазылмады')}</strong>
       <p>{t('Задай разные углы A и B с одинаковой широтой. Затем запусти ряд или построй его по одному шагу.',
        'A мен B үшін ендікті бірдей, бұрыштарды әртүрлі қой. Содан кейін қатарды іске қос немесе қадамдап құр.')}</p>
      </div>}
      {series.state.error&&!record&&<div className="studio-feedback" data-studio-state="error" role="alert" data-testid="astronomy-series-error">
       <strong>{t('Ряд не рассчитан','Қатар есептелмеді')}</strong>
       <p>{series.state.error==='different-latitudes'?t('Чтобы проверить влияние угла, выставь одинаковую широту для A и B.','Бұрыштың әсерін тексеру үшін A мен B ендіктерін бірдей қой.'):
        series.state.error==='same-angle'?t('Задай разные углы A и B.','A мен B бұрыштарын әртүрлі қой.'):
         t('Исходное сравнение осталось прежним.','Бастапқы салыстыру өзгерген жоқ.')}</p>
       {(series.state.error==='different-latitudes'||series.state.error==='same-angle')&&<button type="button" data-astro-fix-series
        onClick={()=>notebook.current?.querySelector<HTMLInputElement>(series.state.error==='different-latitudes'?
         '[data-testid=astronomy-latitude-b]':'[data-testid=astronomy-angle-b]')?.focus()}>
        {series.state.error==='different-latitudes'?t('К широте B','B ендігіне өту'):t('К углу B','B бұрышына өту')}
       </button>}
      </div>}
      {position?<><p><output aria-live="off" data-testid="astronomy-series-position" data-step={position.step} data-angle={position.angle} data-fraction={position.fraction}>
       {position.step}/{moonSeriesSteps} · {angle(position.angle)} · {percent(position.fraction)}</output></p>
       <MoonSeriesTable points={(record?savedSeries:points)!} language={language}/>
      </>:record?.series!==undefined?<p role="status">{t('Формат сохранённого ряда не поддерживается. Он не заменён новым.',
       'Сақталған қатардың пішіміне қолдау жоқ. Ол жаңасымен ауыстырылған жоқ.')}</p>:record&&
        <p>{t('Это сравнение A и B без записанной последовательности.','Бұл — жазылған қатарсыз A мен B салыстыруы.')}</p>}
     </section>
     <div className="astro-explainer">
      <h2>{t('Почему меняется фаза?','Ай фазасы неге өзгереді?')}</h2>
      <p>{t('Солнце освещает одну половину Луны. Когда меняется взаимное положение Луны, Земли и Солнца, с Земли видно больше или меньше этой половины. Обычные фазы не вызваны земной тенью.',
       'Күн Айдың бір жартысын жарықтандырады. Айдың, Жердің және Күннің өзара орны өзгергенде, сол жарық бөліктің Жерден көбірек не азырақ бөлігі көрінеді. Қалыпты фазалар Жердің көлеңкесінен туындамайды.')}</p>
      <button type="button" data-testid="astronomy-sources" aria-expanded={showSources} onClick={showModel}>{t('Допущения и источники','Модель шарттары мен дереккөздер')}</button>
      {showSources&&<div className="astro-sources">
       <p>{t('Далёкое Солнце, сферическая Луна, наблюдатель в центре Земли. Не учитываются затмения, реальная орбита, рельеф, рассеяние и ориентация наблюдателя. Видимые фазы приблизительны. Дата записи — не дата фазы.',
        'Күн алыс, Ай шар, бақылаушы Жердің ортасында деп алынды. Тұтылу, нақты орбита, жер бедері, жарық шашырауы және бақылаушы бағдары есептелмейді. Фазалар жуық. Жазба уақыты — фазаның күні емес.')}</p>
       {advanced&&<p><code>k = [1 − cos(θ) cos(β)] / 2</code>{' · '+t('θ — угол в плоскости модели; β — широта.','θ — модель жазықтығындағы бұрыш; β — ендік.')}</p>}
       <p><a href={AstronomySources.usno} target="_blank" rel="noopener noreferrer">USNO · {t('Определения фаз','Фаза анықтамалары')}</a></p>
       <p><a href={AstronomySources.measurement} target="_blank" rel="noopener noreferrer">USNO · {t('Расчёт реальной даты','Нақты күнді есептеу')}</a></p>
       <p><a href={AstronomySources.nasa} target="_blank" rel="noopener noreferrer">NASA SVS · {t('Фазы и либрация (видео)','Фазалар мен либрация (бейне)')}</a></p>
      </div>}
     </div>
    </section>
    <aside className="astro-notebook" ref={notebook} tabIndex={-1} aria-label={t('Журнал наблюдений','Бақылау журналы')}>
     <h2>{t('Журнал наблюдений','Бақылау журналы')}</h2>
     {record?<section className="astro-archived" data-testid="astronomy-record-open">
      <h3>{record.question}</h3><p><strong>{t('Прогноз:','Болжам:')}</strong> {record.prediction}</p>
      <p><strong>{t('Вывод:','Қорытынды:')}</strong> {record.conclusion}</p>
      <p>{t('Запись не меняется при следующих сравнениях.','Кейінгі салыстырулар бұл жазбаны өзгертпейді.')}</p>
     </section>:<>
      <label>{t('1. Вопрос','1. Сұрақ')}<input data-testid="astronomy-question" maxLength={240} value={project.question}
       placeholder={t('Например: что покажут углы 90° и 270°?','Мысалы: 90° пен 270° нені көрсетеді?')} onBlur={work.finishGroup} onChange={e=>update({...work.value(),question:e.currentTarget.value},'moon-question')}/></label>
      <label>{t('2. Прогноз','2. Болжам')}<textarea data-testid="astronomy-prediction" maxLength={600} rows={2} value={project.prediction}
       placeholder={t('Какая сторона диска будет светлой?','Дискінің қай бөлігі жарық болады?')} onBlur={work.finishGroup} onChange={e=>update({...work.value(),prediction:e.currentTarget.value},'moon-prediction')}/></label>
      {conditionControls('a',project.a)}
      {conditionControls('b',project.b)}
      <label>{t('3. Сравни и запиши вывод','3. Салыстыр және қорытынды жаз')}<textarea data-testid="astronomy-conclusion" maxLength={900} rows={2} value={project.conclusion}
       onBlur={work.finishGroup} onChange={e=>update({...work.value(),conclusion:e.currentTarget.value},'moon-conclusion')}/></label>
      <button type="button" className="astro-primary" data-testid="astronomy-record" disabled={seriesLocked} onClick={saveObservation}>
       {t('Добавить снимок и вывод','Өлшем мен қорытындыны қосу')}</button>
     </>}
     <details open>
      <summary>{t('Записи исследования','Зерттеу жазбалары')} · {project.records.length}/{ASTRO_RECORD_LIMIT}</summary>
      {project.records.length>0?<ul className="astro-history">{project.records.map(r=>
       <li key={r.id}><button type="button" data-testid="astronomy-snapshot" aria-pressed={chosen===r.id}
        onClick={()=>showRecord(r.id)}><strong>{r.question}</strong><time dateTime={r.at}>{date(r.at)}</time></button></li>)}</ul>:
       <p>{t('Сохрани первое сравнение, чтобы повторить опыт, не меняя прошлый результат.','Алдыңғы нәтижені өзгертпей тәжірибені қайталау үшін алғашқы салыстыруды сақта.')}</p>}
     </details>
     {project.records.length>0&&<details><summary>{t('Таблица и CSV','Кесте және CSV')}</summary>
      <StudioNotebook language={language} downloadName="bagyt-moon-observations.csv" entries={[...project.records].reverse().map(r=>({
       id:r.id,at:r.at,evidence:r.evidence,title:r.question,prediction:r.prediction,conclusion:r.conclusion,
       measures:[{label:'A',value:r.fractionA*100,unit:'%'},{label:'B',value:r.fractionB*100,unit:'%'}],
       ...(r.series===undefined||readMoonSeries(r.a,r.b,r.series)?{series:{origin:r.series===undefined?'derived' as const:'recorded' as const,label:t('Освещённая доля','Жарық үлесі'),unit:'%',xLabel:t('Условный угол','Шартты бұрыш'),xUnit:'°',
        points:readMoonSeries(r.a,r.b,r.series)?.map(point=>[point.angle,point.fraction*100] as const)??
         Array.from({length:37},(_,i)=>[i*10,readMoon({angle:i*10,latitude:r.a.latitude}).fraction*100] as const)}}:{}),
      }))}/>
     </details>}
    </aside>
   </div>}
   <p className="astro-footer" data-testid="astronomy-status" role={props.chrome?undefined:"status"}>{status}</p>
  </div>
  {transfer!==null&&<ProjectTransfer lang={language} document={transfer} close={()=>setTransfer(null)} onImport={()=>{}} decode={v=>v} fileName="bagyt-astronomy.json"/>}
 </div>
}
