import {guideRecords} from './guide-observations'
import type {GuideContext} from './guide-core'
import {StudioCommandStrip,type StudioToolCommand} from './studio-commands'
import {Fragment,useEffect,useId,useMemo,useRef,useState} from 'react'
import type {CSSProperties,ReactNode} from 'react'
import {SpatialViewport,type EditMode,type SpatialViewportHandle,type ViewAids} from './spatial-viewport'
import {SpatialViewAids} from './spatial-view-aids'
import {angleSteps,pivotModes,simulationClock,simulationRates,type AngleStep,type PivotMode,type SimulationRate,type Shading} from './spatial-view-tools'
import {SpatialLogicEditor} from './spatial-logic-editor'
import {compileSpatialProgram,decodeSpatialProgram,type LogicRuntime} from './spatial-logic'
import {createSpatialPhysics,physicsStep,type PhysicsFrame,type PhysicsObject} from './spatial-physics'
import {addSample,experimentCapacity,spatialSheet,type LabSample,type SpatialTrial} from './spatial-experiments'
import {bodies,components,isSpatial,MAX_SPATIAL_OBJECTS,newSpatialNode,signalName,validSpatialNodes,views,type CameraView,type SpatialKind,type SpatialNode,type SpatialScene,type Vec} from './spatial-envelope'
import {alterPivot,changeParent,copyNodes,descendants,groupNodes,nextPlacement,pasteNodes,toPhysics,translateSelection,sceneDistance,sceneAngle,scenePrimitiveExtents,transforms} from './spatial-geometry'
import {contestStorage} from './contest-storage'
import {StudioRecovery} from './studio-recovery'
import {StudioChrome,studioShortcut,type StudioActions,type StudioChromeProps} from './studio-chrome'
import {StudioSplitter,useStudioDock} from './studio-dock'
import {ProjectTransfer} from './project-transfer'
import {useStudioDocument} from './studio-document'
import {useStudioResource} from './studio-module-host'
import {StudioNumberField} from './studio-inspector'
import {engineeringProperties as prop,editMetres,isStudioLengthUnit,showMetres,studioExpression,studioLengthField,studioLengthUnits,unitName,type StudioLengthUnit,type StudioScalar} from './studio-properties'
import {StudioNotebook,type StudioNotebookEntry} from './studio-notebook'
import {linkStudioExperiment,type StudioRunDocuments} from './studio-knowledge-links'
import {SpatialKnowledgeEvidence,spatialRunKnowledge} from './spatial-knowledge'
import type {ModuleManifest} from './research-workspace-contract'
import {StudioContextStudy,type StudioStudyContext} from './studio-context-study'
import {SpatialComponentPassport,componentStateName} from './spatial-component-passport'
import {SpatialPartPicture} from './spatial-component-preview'
import {setStudioDark,useStudioDark} from './studio-theme'
import {SpatialShelf,type ShelfItem} from './spatial-shelf'
import {SpatialPortPanel} from './spatial-port-panel'
import {SpatialPortAuthor} from './spatial-port-author'
import {SpatialAssetPanel} from './spatial-asset-passport'
import {SpatialCuePanel} from './spatial-cue-panel'
import {inspectSpatialCue} from './spatial-component-behavior'
import type {MeshReceipt} from './spatial-asset-record'
import {alignMechanicalPorts} from './spatial-ports'
import {componentRef,type StudioComponent,type ComponentCatalog,type ComponentPort} from './studio-components'
import {engineeringComponents as assemblyCatalog,engineeringLibraryKey as libraryKey} from './spatial-component-library'
import './spatial.css'

type Lang='ru'|'kk'
type Text=(ru:string,kk:string)=>string
type State='stopped'|'running'|'paused'
type Panel='library'|'program'|'console'|'experiments'
type Library=ComponentCatalog<SpatialNode[]>
type PartFilter='all'|'stock'|'authored'
type Assembly=StudioComponent<SpatialNode[]>
const nativeSignals=['sensor','counter','switch','button','bin']
const actuators=['conveyor','roller','source','indicator','pusher','sorter']
const axis=['X','Y','Z'] as const
const fmt=(n:number)=>String(Math.round(n*1000)/1000)
const noMeasure:string[]=[]
const cards=(Object.keys(components) as SpatialKind[]).filter(k=>k!=='mesh'&&k!=='group')
const cardParts=Object.fromEntries(cards.map(kind=>[kind,[newSpatialNode(kind,'ru')]]))
const validateColor=/^#[0-9a-f]{6}$/i
const toolKeys:Partial<Record<string,EditMode>>={KeyQ:'select',KeyW:'translate',KeyG:'translate',KeyE:'rotate',KeyR:'rotate',KeyS:'scale'}
const nodeDrag='application/x-bagyt-node',partDrag='application/x-bagyt-part'
const lengthPreference='bagyt-engineering-length-display-v1'
function lengthUnitPreference():StudioLengthUnit{
 try{const choice=localStorage.getItem(lengthPreference);if(isStudioLengthUnit(choice))return choice}catch{ /* session controls still work */ }
 return 'metre'
}
const metrics:Record<CameraView,[string,string]>={
 perspective:['Перспектива','Перспектива'],ortho:['Ортографический','Ортографиялық'],
 top:['Сверху (+Y)','Үстінен (+Y)'],bottom:['Снизу (−Y)','Астынан (−Y)'],front:['Спереди (+Z)','Алдынан (+Z)'],
 back:['Сзади (−Z)','Артынан (−Z)'],left:['Слева (−X)','Солдан (−X)'],right:['Справа (+X)','Оңнан (+X)'],
}
// Every step of one drag carries the same name, so the history keeps the drag as one command.
let gesture:string|undefined
function NumberField({label,code,value,spec,onValue,language}:{
 label:string;code?:string;value:number;spec:StudioScalar;onValue:(value:number)=>void;language?:Lang
}){
 return <StudioNumberField language={language} label={label} code={code} attribute="data-sp-field" value={value}
  min={spec.min} max={spec.max} step={spec.step} unit={spec.unit} liveDrag={!code?.startsWith('batch')}
  onCommit={(next,drag)=>{gesture=drag;try{onValue(next)}finally{gesture=undefined}}}/>
}
function describe(kind:SpatialKind,t:Text){
 switch(kind){
 case 'conveyor':case 'roller':return t('Контактная поверхность переносит груз вдоль локальной +X. Укажи скорость, разгон и сигналы привода.','Жанасу беті жүкті жергілікті +X бойымен тасымалдайды. Жылдамдықты, үдеуді және жетек сигналдарын көрсет.')
 case 'source':return t('Подаёт новые коробки через заданный интервал. Без коллайдера выпуск находится под податчиком.','Жаңа қораптарды белгілі аралықпен береді. Коллайдер болмаса, шығу орны бергіштің астында.')
 case 'sensor':case 'counter':return t('Срабатывает при пересечении объёма динамическим телом. Счёт показывает число входов.','Динамикалық дене көлемді қиып өткенде іске қосылады. Есептегіш кіру санын көрсетеді.')
 case 'bin':return t('Удерживает коробки основанием и бортами. Вход можно связать с программой.','Қораптарды түбі мен ернеулері ұстайды. Кірісті бағдарламамен байланыстыруға болады.')
 case 'button':case 'switch':return t('Переключай сигнал в программе через панель «Диагностика» во время симуляции.','Симуляцияда «Диагностика» панелі арқылы бағдарлама сигналын ауыстыр.')
 case 'indicator':return t('Показывает состояние команды программы; не воздействует на тела.','Бағдарлама пәрменінің күйін көрсетеді; денелерге әсер етпейді.')
 case 'pusher':case 'sorter':return t('Кинематический механизм: сигнал управляет ходом толкателя или поворотом упора.','Кинематикалық механизм: сигнал итергіштің жүрісін не тіректің бұрылуын басқарады.')
 case 'mesh':return t('Локальная геометрия. Для физики используется габаритный короб.','Жергілікті геометрия. Физика үшін шектейтін қорап қолданылады.')
 case 'group':return t('Точка группы определяет систему координат дочерних объектов.','Топ нүктесі еншілес нысандардың координаттар жүйесін анықтайды.')
 default:return t('Форма сцены. Режим тела определяет её участие в столкновениях.','Көрініс пішіні. Дене режимі оның соқтығысқа қатысуын анықтайды.')
 }
}
function SignalField({t,code,label,value,onChange}:{t:Text;code:string;label:string;value:string;onChange:(n:string)=>void}){
 const [draft,setDraft]=useState<string|null>(null)
 const text=draft??value, good=signalName.test(text)
 return <label className="sp-signal">{label}
  <input autoCapitalize="characters" spellCheck={false} maxLength={24} data-sp-field={code} placeholder="—"
   value={text} aria-invalid={!good} onChange={e=>setDraft(e.target.value.toUpperCase())}
   onBlur={()=>{if(good)onChange(text);setDraft(null)}} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/>
  {!good&&<small>{t('Используй A–Z, цифры и _.','A–Z, сандарды және _ таңбасын қолдан.')}</small>}</label>
}
type Props={
 slot:string;language:Lang;complexity:'simple'|'advanced';initial:SpatialScene;title:string
 chrome?:StudioChromeProps;saveStatus:string;saveBusy:boolean;registration?:Pick<ModuleManifest,'id'|'version'>
 save:(value:SpatialScene,ack:()=>void)=>boolean;setDirty:(dirty:boolean)=>void
 newProject:()=>void;openProjects:()=>void;sample:()=>void;settings:()=>void;openLegacy:()=>void;lesson?:()=>void
 rename:(title:string,ack:()=>void)=>boolean;saveAs:(title:string,scene:SpatialScene)=>void;onExport:(scene:SpatialScene)=>string|null;onImport:()=>void
 onContext?:(patch:Partial<GuideContext>)=>void
}
export function SpatialStudio(props:Props){
 const {language,complexity,initial,title}=props
 const t:Text=(ru,kk)=>language==='ru'?ru:kk
 const [lengthUnit,setLengthUnit]=useState(lengthUnitPreference)
 const lengthLabel=unitName(lengthUnit,language)
 function changeLengthUnit(choice:unknown){
  if(!isStudioLengthUnit(choice))return
  setLengthUnit(choice)
  try{localStorage.setItem(lengthPreference,choice)}catch{ /* display is still available for this session */ }
 }
 const showLength=(value:number)=>showMetres(value,lengthUnit)

 const label=(kind:SpatialKind)=>components[kind].title[language==='ru'?0:1]
 const advanced=complexity==='advanced'
 const id=useId()
 const root=useRef<HTMLElement>(null), modelFile=useRef<HTMLInputElement>(null), packageFile=useRef<HTMLInputElement>(null), localWindow=useRef<HTMLDialogElement>(null)
 const work=useStudioDocument(initial,isSpatial,{
  carry:(before,live)=>({...before,...(live.experiments?{experiments:live.experiments}:{})}),
  persist:props.save,dirty:props.setDirty,recovery:{slot:props.slot,tool:'spatial'},
 })
 const {value:scene,old:past,next:future}=work.state,candidate=work.pending
 const [selection,setSelection]=useState<string[]>([]),[multi,setMulti]=useState(false),[tool,setTool]=useState<EditMode>('translate'),[space,setSpace]=useState<'world'|'local'>('world')
 const [cameraView,setCameraView]=useState<CameraView>(scene.camera.view)
 const [grid,setGrid]=useState(true),[colliders,setColliders]=useState(false),[vectors,setVectors]=useState(false),[shading,setShading]=useState<Shading>('material'),
  [proportions,setProportions]=useState(false),[dropRow,setDropRow]=useState<string|null>(null),dark=useStudioDark(),[notice,setNotice]=useState('')
 const [pivot,setPivot]=useState<PivotMode>('median'),[angleStep,setAngleStep]=useState<AngleStep>(15),[marquee,setMarquee]=useState(false)
 const [axisEntry,setAxisEntry]=useState<number|null>(null),[axisText,setAxisText]=useState(''),[axisInvalid,setAxisInvalid]=useState(false)
 const [rate,setRate]=useState<SimulationRate>(1),pace=useRef<SimulationRate>(1),aids=useRef<ViewAids|null>(null)
 const [transfer,setTransfer]=useState<string|null>(null),[library,setLibrary]=useState<Library|null>(null)
 const [prefabName,setPrefabName]=useState(''),[prefabNote,setPrefabNote]=useState(''),[prefabOpen,setPrefabOpen]=useState(false)
 const [prefabQuery,setPrefabQuery]=useState(''),[chosenPrefab,setChosenPrefab]=useState<string|null>(null)
 const [partFilter,setPartFilter]=useState<PartFilter>('all')
 const entryByRef=useMemo(()=>new Map(library?.entries.map(entry=>[componentRef(entry),entry])??[]),[library])
 const stockPreview=useMemo(()=>{
  const k=cards.find(kind=>chosenPrefab==='stock:'+kind)
  return k?[newSpatialNode(k,language)]:[]
 },[chosenPrefab,language])
 const [revise,setRevise]=useState<string|null>(null)
 const [documentName,setDocumentName]=useState(''),[fileCommand,setFileCommand]=useState<'rename'|'copy'|null>(null)
 const normalize=(text:string)=>text.normalize('NFC').toLocaleLowerCase(language)
 const words=normalize(prefabQuery.trim()).split(/\s+/)
 const match=(text:string)=>{const result=normalize(text);return words.every(word=>result.includes(word))}
 const currentCards=partFilter==='authored'?[]:cards.filter(kind=>match(label(kind)+' '+describe(kind,t)))
 const currentEntries=partFilter==='stock'?[]:(library?.entries??[]).filter(entry=>match([entry.title,entry.description,...entry.ports.map(port=>port.id)].join(' ')))
 const fileDialog=useRef<HTMLDialogElement>(null)
 const [expanded,setExpanded]=useState<Record<string,boolean>>({}), [findNode,setFindNode]=useState('')
 const [prediction,setPrediction]=useState(''),[notes,setNotes]=useState('')
 const evidenceRun=useRef<{tracks:SpatialTrial['tracks'];scene:PhysicsObject[];program:SpatialScene['program'];g:number; samples:LabSample[]; knowledge:StudioRunDocuments|null}|null>(null)
 const [context,setContext]=useState<{x:number;y:number}|null>(null),contextBox=useRef<HTMLDivElement>(null)
 const [runState,setRun]=useState<State>('stopped'), run=useRef<State>('stopped'), [frame,setFrame]=useState<PhysicsFrame|null>(null)
 const [trace,setTrace]=useState<{tick:number;text:string}[]>([])
 const [study,setStudy]=useState<{context:StudioStudyContext;paused:boolean;trigger:HTMLButtonElement}|null>(null)
 const [outputs,setOutputs]=useState<Record<string,boolean>>({}),[nodeSignals,setNodeSignals]=useState<Record<string,boolean>>({})
 const manual=useRef<Record<string,boolean>>(Object.create(null)), current=useRef<PhysicsFrame|null>(null)
 const engine=useRef<ReturnType<typeof createSpatialPhysics>|null>(null), logic=useRef<LogicRuntime|null>(null)
 const clipboard=useRef<SpatialNode[]|null>(null), api=useRef<SpatialViewportHandle|null>(null)
 const dock=useStudioDock<Panel>(true,'spatial',{share:.36,least:152,most:360,scene:230})
 const inspectorTitle=useRef<HTMLHeadingElement>(null),inspectorTrigger=useRef<HTMLButtonElement>(null)
 function revealProperties(){
  const opening=dock.maximized||!dock.right, previous=document.activeElement
  dock.toggleRight()
  if(opening&&window.matchMedia('(max-width: 675px)').matches)requestAnimationFrame(()=>{
   // Move to the opening panel only if the user has not reached a field.
   const active=document.activeElement
   if(active!==previous&&active!==document.body&&active!==inspectorTrigger.current)return
   const target=inspectorTitle.current
   if(target&&!target.closest('[hidden]'))target.focus()
  })
 }
 function closeProperties(){
  dock.toggleRight()
  inspectorTrigger.current?.focus()
 }
 const selectionHistory=useRef(new WeakMap<SpatialNode[],string[]>())
 const selected=selection.length===1?scene.nodes.find(n=>n.id===selection[0]):undefined
 const [secondaryTools,setSecondaryTools]=useState(false)
 const measureBox=useRef<HTMLElement>(null)
 const extentsBox=useRef<HTMLElement>(null)
 const angle=useMemo(()=>sceneAngle(scene.nodes,selection),[scene.nodes,selection])
 const extents=useMemo(()=>scenePrimitiveExtents(scene.nodes,selection),[scene.nodes,selection])
 const dimension=useMemo(()=>selection.length===2?sceneDistance(scene.nodes,selection[0]!,selection[1]!):null,[scene.nodes,selection])
 const initialFocus=useRef<HTMLButtonElement>(null)
 const lockedIds=useMemo(()=>descendants(scene.nodes,scene.nodes.filter(n=>n.locked).map(n=>n.id)),[scene.nodes])
 const affectedIds=useMemo(()=>descendants(scene.nodes,selection),[scene.nodes,selection])
 const locked=[...affectedIds].some(id=>lockedIds.has(id))
 const busy=runState!=='stopped', canSave=!props.saveBusy
 const compiled=useMemo(()=>compileSpatialProgram(scene.program),[scene.program])
 const signalInputs=useMemo(()=>Array.from(new Set(scene.nodes.filter(n=>nativeSignals.includes(n.kind)).map(n=>n.input).filter(Boolean))),[scene.nodes])
 const signalOutputs=useMemo(()=>Array.from(new Set(scene.nodes.flatMap(n=>[
  ...(actuators.includes(n.kind)?[n.output,n.reverse]:[]),n.behavior?.source==='output'?n.behavior.signal:'',
 ]).filter(Boolean))),[scene.nodes])

 function report(reason:string){
  setNotice(reason==='shear'?t('Такое сочетание поворота и неоднородного масштаба деформирует тело. Сначала выровняй масштаб родителя.','Бұрылыс пен біркелкі емес масштаб денені қисайтады. Алдымен ата-ананың масштабын теңестір.'):
   reason==='hierarchy'?t('Нельзя сделать объект родителем самого себя или своего родителя.','Нысанды өзіне немесе өзінің ата-анасына ата-ана ете алмайсың.'):
   reason==='dimensions'?t('Физика поддерживает коллайдеры от 0,025 до 100 м. Проверь итоговый размер с масштабом.','Физика 0,025–100 м коллайдерлерін қолдайды. Масштабтан кейінгі өлшемін тексер.'):
   reason==='world-position'?t('Итоговое положение за пределом учебного мира (±2000 м).','Нәтижелік орын оқу әлемінен тыс (±2000 м).'):
   reason==='locked'?t('В выборе есть заблокированный объект или его потомок. Сними блокировку в дереве.','Таңдауда құлыпталған нысан не оның еншісі бар. Құлыпты ағаштан аш.'):
   t('Изменение отклонено. Проверь размеры, структуру сцены и лимит объектов.','Өзгеріс қабылданбады. Өлшемдерді, көрініс құрылымын және нысандар шегін тексер.'))
 }
 useEffect(()=>{
  let active=true
  void contestStorage.get(libraryKey).then(raw=>assemblyCatalog.read(raw)).then(v=>{if(active)setLibrary(v)}).catch(()=>{})
  return ()=>{active=false;engine.current?.dispose()}
 },[])
 useEffect(()=>{
  props.onContext?.({localSlot:props.slot,project:title,selected:selected?.name,selectionKind:selected?.kind,
   research:{tool:dock.panel??'spatial',programError:compiled.diagnostics.length>0,
    records:guideRecords(scene.experiments?.length??0,scene.experiments?.at(-1)?.evidence)},
   goal:t('Проверить собственную модель в свободной 3D-сцене','Өз үлгіңді еркін 3D көріністе тексеру'),issue:notice||undefined,
   tools:['Engineering Studio','X/Y/Z','ST','LD','FBD','SFC','IL','Logic Gates']})
 // Avoid observing an unstable props object; the context only changes on user intent.
 },[title,selected?.name,selected?.kind,language,notice,props.onContext,props.slot,dock.panel,compiled.diagnostics.length,scene.experiments])
 function update(next:SpatialScene){
  if(candidate){setNotice(t('Сначала выбери, что делать с восстановленным черновиком.','Алдымен қалпына келген нобаймен не істеу керегін таңда.'));return false}
  if(run.current!=='stopped'){setNotice(t('Сначала останови симуляцию. Пауза сохраняет рабочий кадр.','Алдымен симуляцияны тоқтат. Кідіріс ағымдағы кадрды сақтайды.'));return false}
  try{if(work.write(next,gesture??true))setNotice('');return true}catch{report('invalid');return false}
 }
 function nodes(next:SpatialNode[],flags=false,after?:string[]){
  const before=work.value().nodes
  if(!flags){
   const byId=new Map(next.map(n=>[n.id,n]));
   if(work.value().nodes.some(o=>lockedIds.has(o.id)&&(!byId.has(o.id)||JSON.stringify(byId.get(o.id))!==JSON.stringify(o)))){report('locked');return false}
  }
  if(!update({...work.value(),nodes:next}))return false
  if(before!==work.value().nodes){
   selectionHistory.current.set(before,selection)
   selectionHistory.current.set(work.value().nodes,after??selection)
  }
  if(after)setSelection(after)
  return true
 }
 function select(next:string|null,add=false){
  setSelection(last=>next?((add||multi)?last.includes(next)?last.filter(id=>id!==next):[...last,next]:[next]):(add?last:[]))
 }
 function edit(id:string,delta:Partial<SpatialNode>){
  const o=work.value().nodes.find(n=>n.id===id)
  if(!o||Object.entries(delta).every(([k,v])=>JSON.stringify(o[k as keyof SpatialNode])===JSON.stringify(v)))return
  nodes(work.value().nodes.map(n=>n.id===id?{...n,...delta}:n),Object.keys(delta).every(k=>k==='hidden'||k==='locked'))
 }
 /** Where a part was dropped, on the step of the grid if snapping is on. */
 function dropPoint(at:Vec):Vec{
  const {snap,grid:step}=work.value(),place=(v:number)=>Number((snap&&step>0?Math.round(v/step)*step:v).toFixed(4))
  return [place(at[0]),at[1],place(at[2])]
 }
 function insert(kind:SpatialKind,mesh?:{mesh:number[];size:Vec;file:MeshReceipt},name?:string,at?:Vec|null){
  const data=nextPlacement(kind,language,work.value().nodes,api.current?.snapshot().target??[0,0,0])
  if(at){const [x,,z]=dropPoint(at);data.position[0]=x;data.position[2]=z}
  // Add at ground level; the user's camera focus determines X/Z only.
  data.position[1]=(mesh?.size[1]??data.size[1])/2
  if(kind==='switch'||kind==='button'||kind==='source')data.enabled=false
  if(mesh){
   data.mesh=mesh.mesh;data.size=mesh.size;data.asset={version:1,file:mesh.file}
   data.name=name?.replace(/[\u0000-\u001f\u007f-\u009f\uD800-\uDFFF]/gu,' ').slice(0,80).trim()||label('mesh')
  }
  if(nodes([...work.value().nodes,data],false,[data.id])){
   setContext(null)
   if(!dock.right&&!dock.compact)dock.showInspector()
  }
 }
 function history(redo=false){
  if(run.current!=='stopped'||candidate)return
  if(!work.undo(redo))return
  const restored=work.value()
  setContext(null);setSelection(ids=>(selectionHistory.current.get(restored.nodes)??ids).filter(id=>restored.nodes.some(n=>n.id===id)));setNotice('')
 }
 function asGroup(){
  try{
   const result=groupNodes(work.value().nodes,selection,language)
   nodes(result.nodes,false,[result.id])
  }catch(e){report((e as Error).message)}
 }
 function remove(){
  if(!selection.length)return
  const cutting=descendants(work.value().nodes,selection)
  nodes(work.value().nodes.filter(n=>!cutting.has(n.id)),false,[])
 }
 function copy(){
  try{
   if(selection.length){
    clipboard.current=copyNodes(work.value().nodes,selection)
    setNotice(t('Объекты скопированы внутри редактора.','Нысандар редактор ішінде көшірілді.'))
    return true
   }
  }catch(e){report((e as Error).message)}
  return false
 }
 function paste(incoming=clipboard.current){
  try{
   if(incoming?.length){
    const {nodes:next,ids}=pasteNodes(work.value().nodes,incoming)
    nodes(next,false,ids)
   }
  }catch(e){report((e as Error).message)}
 }
 function cut(){if(copy())remove()}
 function duplicate(){
  try{paste(copyNodes(work.value().nodes,selection))}catch(e){report((e as Error).message)}
 }
 function save(){
  if(!canSave||candidate)return
  const scene=work.value(),val={...scene,camera:api.current?.snapshot()??scene.camera}
  if(!isSpatial(val)){report('invalid');return}
  work.write(val,false)
  if(!work.save())report('invalid')
 }
 function documentAction(op:'rename'|'copy'){
  setDocumentName(op==='rename'?title:t('Копия · ','Көшірме · ')+title.slice(0,100))
  setFileCommand(op)
 }
 function commitFileName(){
  const next=documentName.trim().replace(/[\u0000-\u001f\u007f-\u009f\uD800-\uDFFF]/gu,' ')
  if(!next)return
  if(fileCommand==='copy'){
   props.saveAs(next,{...work.value(),camera:api.current?.snapshot()??work.value().camera})
   setFileCommand(null)
  }else if(next===title)setFileCommand(null)
  else if(!props.rename(next,()=>setFileCommand(null)))report('invalid')
 }
 useEffect(()=>{if(fileCommand&&!fileDialog.current?.open)fileDialog.current?.showModal()},[fileCommand])
 function dump(){
  const doc=props.onExport({...work.value(),camera:api.current?.snapshot()??work.value().camera})
  if(doc===null){report('invalid');return}
  setTransfer(doc)
 }
 function prepare(){
  if(candidate)return false
  if(engine.current)return true
  if(compiled.diagnostics.length){
   setNotice(t('Исправь программу перед запуском. Строка или блок показаны в редакторе.','Іске қоспас бұрын бағдарламаны түзет. Жол не блок редакторда көрсетілген.'));dock.open('program');return false
  }
  if(!work.value().nodes.some(n=>n.kind!=='group')){
   setNotice(t('Сцена пуста. Добавь тела или механизмы.','Көрініс бос. Денелер немесе механизмдер қос.'));return false
  }
  try{
   const draft=work.value(),world=toPhysics(draft)
   engine.current=createSpatialPhysics(world,{gravity:draft.gravity})
   const knowledge=spatialRunKnowledge(props.registration,draft.nodes,new Set(world.map(node=>node.id)))
   evidenceRun.current={tracks:{belt:world.find(n=>n.kind==='conveyor'||n.kind==='roller')?.id??null,
    box:world.find(n=>n.body==='dynamic')?.id??null},scene:world,program:draft.program,g:draft.gravity,samples:[],knowledge}
   current.current=engine.current.snapshot();logic.current=compiled.createRuntime()
   setFrame(current.current);setTrace([]);setNotice('');return true
  }catch(e){report((e as Error).message);return false}
 }
 function advance(){
  if(!engine.current||!current.current||!logic.current)return
  const out=logic.current.step(current.current.inputs)
  const result=engine.current.step(out,manual.current)
  current.current=result
  const sample=evidenceRun.current
  if(sample&&(result.tick===1||result.tick%12===0))sample.samples=addSample(sample.samples,result,sample.tracks)
  if(result.events?.length){
   const newEvents=result.events.map(text=>({tick:result.tick,text}))
   setTrace(events=>[...events,...newEvents].slice(-65))
  }
  return {result,out,nodes:logic.current.signals}
 }
 function publish(s:ReturnType<typeof advance>){
  if(!s)return
  setFrame(s.result);setOutputs(s.out);setNodeSignals(s.nodes)
 }
 function playback(next:State){run.current=next;setRun(next)}
 function play(){if(prepare()){setNotice('');playback('running')}}
 function pause(){if(run.current==='running')playback('paused')}
 function openStudy(context:StudioStudyContext,trigger:HTMLButtonElement){
  const paused=run.current==='running'
  pause()
  setStudy({context,paused,trigger})
 }
 function objectStudy(topic:'belt'|'coordinates',id:string,trigger:HTMLButtonElement){
  const nodes=work.value().nodes,node=nodes.find(n=>n.id===id)
  if(!node)return
  if(topic==='belt'){
   if(node.kind==='conveyor'||node.kind==='roller')openStudy({kind:'belt',name:node.name,speed:node.speed},trigger)
  }else openStudy({kind:'coordinates',name:node.name,position:[...node.position],parent:nodes.find(x=>x.id===node.parent)?.name},trigger)
 }
 useStudioResource({suspend:pause,dispose:()=>{engine.current?.dispose();engine.current=null;logic.current=null}})
 function step(){
  if(run.current==='running')return
  if(prepare()){setNotice('');playback('paused');publish(advance())}
 }
 function stop(){
  playback('stopped');engine.current?.dispose()
  engine.current=null;logic.current=null;current.current=null;evidenceRun.current=null;manual.current=Object.create(null)
  setFrame(null);setOutputs({});setNodeSignals({});setNotice('')
 }
 function reset(){
  if(candidate)return
  stop()
  if(prepare())playback('paused')
 }
 useEffect(()=>{
  if(runState!=='running')return
  let id=0,previous=performance.now(),carry=0
  const loop=(ts:number)=>{
   if(run.current!=='running')return
   carry+=Math.max(0,Math.min(.09,(ts-previous)/1000))*pace.current;previous=ts
   let last:ReturnType<typeof advance>, count=0
   try{
    while(carry>=physicsStep&&count++<6*Math.max(1,pace.current)){carry-=physicsStep;last=advance()}
    if(last!)publish(last)
   }catch{pause();setNotice(t('Симуляция остановлена из-за ошибки вычисления.','Есептеу қатесіне байланысты симуляция кідіртілді.'));return}
   id=requestAnimationFrame(loop)
  }
  id=requestAnimationFrame(loop)
  return ()=>cancelAnimationFrame(id)
 },[runState,language])

 function keepObservation(){
  const data=evidenceRun.current, f=current.current, prev=work.value(), history=prev.experiments??[]
  if(candidate||!data||!f||!f.tick||run.current!=='paused'||history.length>=experimentCapacity||!notes.trim())return
  // Include the exact paused frame even when it fell between regular samples.
  // Older snapshots keep their original series and recorded pause metadata.
  const id=crypto.randomUUID(),knowledge=data.knowledge?linkStudioExperiment(id,data.knowledge):null
  const value:SpatialTrial={id,recorded:new Date().toISOString(),model:'cannon-es@0.20.0/bagyt-contact-v1',
   gravity:data.g,prediction:prediction.trim(),notes:notes.trim(),endTick:f.tick,samples:addSample(data.samples,f,data.tracks),
   tracks:data.tracks,scene:data.scene,program:data.program,...(knowledge?{knowledge}:{})}
  value.evidence=spatialSheet(value)
  const next={...prev,experiments:[...history,value]}
  if(!isSpatial(next)){report('invalid');return}
  work.write(next,false);setNotes('');setPrediction('')
  setNotice(t('Наблюдение добавлено. Сохрани проект, чтобы оставить его в журнале.','Бақылау қосылды. Журналда қалуы үшін жобаны сақта.'))
 }
 async function libraryWrite(apply:(current:Library)=>Library){
  try{
   let next:Library|undefined
   await contestStorage.update(libraryKey,raw=>{
    next=apply(assemblyCatalog.read(raw))
    return assemblyCatalog.write(next)
   })
   if(next)setLibrary(next)
   return true
  }catch{
   setNotice(t('Компонент не записан. Исходная библиотека не изменена: проверь версию, размер и доступность хранилища.',
    'Компонент жазылмады. Бастапқы кітапхана өзгерген жоқ: нұсқаны, өлшемді және сақтау орнын тексер.'))
   return false
  }
 }
 function portSummary(data:readonly SpatialNode[]){
  const unique=new Map<string,ComponentPort>()
  for(const o of data){
   const add=(id:string,direction:ComponentPort['direction'])=>{
    if(id)unique.set(direction+':'+id,{id,direction,signal:'boolean'})
   }
   if(nativeSignals.includes(o.kind))add(o.input,'output')
   if(actuators.includes(o.kind)){add(o.output,'input');add(o.reverse,'input')}
   if(o.behavior)add(o.behavior.signal,'input')
  }
  return [...unique.values()]
 }
 async function storePrefab(){
  const text=prefabName.trim()
  if(!text||!selection.length||!library)return
  try{
   const copy=copyNodes(work.value().nodes,selection).map(({component:_provenance,...node})=>node)
   const ports=portSummary(copy),description=prefabNote.trim()
   let saved:string|null=null
   if(!await libraryWrite(current=>{
    const versions=current.entries.filter(e=>e.id===revise)
    if(revise&&!versions.length)throw new Error('component-missing')
    const revision=Math.max(0,...versions.map(e=>e.revision))+1
    const entry=assemblyCatalog.define(revise??crypto.randomUUID(),revision,text,copy,{description,ports})
    saved=componentRef(entry)
    return assemblyCatalog.append(current,entry)
   }))return
   setPrefabOpen(false);setPrefabName('');setPrefabNote('');setRevise(null);setChosenPrefab(saved);dock.open('library')
  }catch(e){report((e as Error).message)}
 }
 function showPrefab(older?:Assembly){
  const first=scene.nodes.find(n=>n.id===selection[0])
  setPrefabName(older?.title??first?.name??'');setPrefabNote(older?.description??'');setRevise(older?.id??null);setPrefabOpen(true)
 }
 function nest(moving:string,parent:string|null){
  const ids=selection.includes(moving)?selection:[moving]
  try{
   const before=work.value().nodes
   if(ids.every(id=>before.find(n=>n.id===id)?.parent===parent))return
   if(nodes(changeParent(before,ids,parent),false,ids)&&parent)setExpanded(rows=>({...rows,[parent]:true}))
  }catch(e){report((e as Error).message)}
 }
 function addPrefab(entry:Assembly,at?:Vec|null){
  if(!library||assemblyCatalog.state(entry,library)!=='ready')return
  try{
   const result=pasteNodes(work.value().nodes,entry.payload)
   const ids=new Set<string>(result.ids)
   let placed=result.nodes.map(n=>ids.has(n.id)?{...n,component:{id:entry.id,revision:entry.revision}}:n)
   if(at){
    const world=transforms(placed),to=dropPoint(at)
    for(const axis of [0,2] as const){
     const centre=result.ids.reduce((sum,id)=>sum+world.get(id)!.elements[12+axis]!,0)/result.ids.length
     placed=translateSelection(placed,result.ids,axis,to[axis]-centre)
    }
   }
   if(nodes(placed))setSelection(result.ids)
  }catch(e){report((e as Error).message)}
 }
 function saveFile(data:Blob,name:string){
  const url=URL.createObjectURL(data)
  const link=document.createElement('a');link.href=url;link.download=name
  document.body.appendChild(link);link.click();link.remove();window.setTimeout(()=>URL.revokeObjectURL(url),4000)
 }
 function exportPrefab(entry:Assembly){
  saveFile(new Blob([assemblyCatalog.exportFile(entry)],{type:'application/json'}),'bagyt-component-v'+entry.revision+'.json')
 }
 const fileTitle=()=>title.replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-+|-+$/g,'').slice(0,60)||'bagyt'
 async function exportPicture(){
  const picture=await api.current?.image()
  if(picture)saveFile(picture,fileTitle()+'.png')
  else setNotice(t('Картинка сцены не создана: трёхмерный вид недоступен.','Көрініс суреті жасалмады: үш өлшемді көрініс қолжетімсіз.'))
 }
 async function exportModel(){
  try{
   const model=await api.current?.model()
   if(!model)throw new Error('viewport')
   saveFile(new Blob([model],{type:'model/gltf-binary'}),fileTitle()+'.glb')
  }catch{setNotice(t('Модель GLB не создана. Проект и сцена не изменились.','GLB үлгісі жасалмады. Жоба мен көрініс өзгерген жоқ.'))}
 }
 async function importPrefab(file:File){
  try{
   if(file.size>1_048_576)throw new Error('component-budget')
   const entry=assemblyCatalog.importFile(await file.text())
   if(await libraryWrite(catalog=>assemblyCatalog.append(catalog,entry)))setChosenPrefab(componentRef(entry))
  }catch{
   setNotice(t('Пакет отклонён. Допустим только проверенный декларативный компонент Engineering v1; исходная библиотека сохранена.',
    'Пакет қабылданбады. Тек тексерілген Engineering v1 декларативті компоненті жарайды; кітапхана өзгермеді.'))
  }
 }
 useEffect(()=>{
  if(prefabOpen&&!localWindow.current?.open)localWindow.current?.showModal()
 },[prefabOpen])
 function view(v:CameraView){setCameraView(v);api.current?.view(v)}
 const toggleProjection=()=>view(cameraView==='perspective'?'ortho':'perspective')
 function isometric(){const next=api.current?.isometric();if(next)setCameraView(next)}
 function changeRate(value:SimulationRate){pace.current=value;setRate(value)}
 function chooseTool(next:EditMode){setTool(next);setAxisEntry(null)}
 function startAxis(axis:number){if(tool==='select')setTool('translate');setAxisText('');setAxisInvalid(false);setAxisEntry(axis)}
 function closeAxis(){setAxisEntry(null);root.current?.querySelector('canvas')?.focus({preventScroll:true})}
 /** Exact step along, around or by the gizmo axis the user has named. */
 function applyAxis(){
  const value=studioExpression(axisText)
  if(axisEntry===null||value===undefined||tool==='scale'&&value<=0){setAxisInvalid(true);return}
  api.current?.nudge(axisEntry,tool==='translate'?editMetres(value,lengthUnit):value)
  closeAxis()
 }
 function takeMarquee(ids:string[],add:boolean){
  setSelection(last=>add?[...last,...ids.filter(id=>!last.includes(id))]:ids);setMarquee(false)
 }
 const nameSelection=()=>{
  dock.showInspector()
  requestAnimationFrame(()=>{const field=root.current?.querySelector<HTMLInputElement>('[data-sp-field=name]');field?.focus();field?.select()})
 }
 const maximize=()=>dock.setMaximized(!dock.maximized),maximizeTitle=dock.maximized?t('Вернуть панели вокруг сцены','Көрініс айналасындағы панельдерді қайтару'):t('Сцена на всё окно','Көрініс бүкіл терезеге')
 const canAdd=!busy&&!candidate&&scene.nodes.length<MAX_SPATIAL_OBJECTS
 function measure(){
  if(dimension||angle){dock.showInspector();requestAnimationFrame(()=>(dimension?measureBox:extentsBox).current?.focus())}
  else setNotice(t('Линейка: выбери два объекта с Shift. Для угла выбери три, вершина вторая.','Сызғыш: Shift пернесімен екі нысанды таңда. Бұрыш үшін үшеуін таңда, төбесі екіншісі.'))
 }
 function connectPorts(){
  dock.showInspector()
  requestAnimationFrame(()=>{
   const ports=root.current?.querySelector<HTMLDetailsElement>('[data-sp-mechanical]')
   if(!ports){setNotice(t('Соединение: выбери деталь с точками крепления, например опору или конвейер.','Қосу: бекіту нүктелері бар бөлшекті таңда, мысалы тірек немесе конвейер.'));return}
   ports.open=true;ports.scrollIntoView({block:'nearest'});ports.querySelector('summary')?.focus({preventScroll:true})
  })
 }
 function openLibrary(){
  if(dock.maximized)dock.setMaximized(false)
  dock.open('library')
  requestAnimationFrame(()=>root.current?.querySelector<HTMLInputElement>('[data-sp-component-query]')?.focus())
 }
 const changeGrid=()=>setGrid(v=>!v)
 const groupTitle=t('В группу','Топтау'),duplicateTitle=t('Дублировать','Көшірмесін жасау')
 const where=selected&&(frame?.objects.find(body=>body.id===selected.id)?.position??transforms(scene.nodes).get(selected.id)?.elements.slice(12,15))
 const frameTitle=t('К выделенному','Таңдалғанға өту')
 const actions:StudioActions={
  ...props.chrome?.actions,new:props.newProject,open:props.openProjects,save:canSave&&!candidate?save:undefined,
  import:props.onImport,export:dump,saveAs:canSave?()=>documentAction('copy'):undefined, undo:!busy&&!candidate&&past.length?()=>history():undefined,
  redo:!busy&&!candidate&&future.length?()=>history(true):undefined,copy:selection.length?copy:undefined,cut:selection.length&&!busy&&!locked?cut:undefined,paste:clipboard.current&&!busy?()=>paste():undefined,
  duplicate:selection.length&&!busy?duplicate:undefined,delete:selection.length&&!busy?remove:undefined,
  exportImage:scene.nodes.length?()=>void exportPicture():undefined,exportModel:scene.nodes.some(n=>n.kind!=='group')?()=>void exportModel():undefined,
  grid:changeGrid,camera:toggleProjection,overlays:()=>setColliders(v=>!v),vectors:()=>setVectors(v=>!v),theme:()=>setStudioDark(!dark),
  selectAll:scene.nodes.length?()=>setSelection(scene.nodes.map(n=>n.id)):undefined,
  focus:scene.nodes.length?()=>api.current?.frameSelection():undefined,isometric:scene.nodes.length?isometric:undefined,
  add:busy?undefined:openLibrary,addBox:canAdd?()=>insert('box'):undefined,addConveyor:canAdd?()=>insert('conveyor'):undefined,
  addSensor:canAdd?()=>insert('sensor'):undefined,addSwitch:canAdd?()=>insert('switch'):undefined,addModel:canAdd?()=>modelFile.current?.click():undefined,
  group:selection.length&&!busy?asGroup:undefined,component:selection.length&&library&&!busy?()=>showPrefab():undefined,
  zoomIn:()=>api.current?.zoom(1.19),zoomOut:()=>api.current?.zoom(1/1.19),
  panels:dock.toggleRight, maximize,properties:dock.showInspector,restore:dock.restore,
  run:runState!=='running'&&!candidate?play:undefined,pause:runState==='running'?pause:undefined,stop:busy?stop:undefined,
  step:!candidate&&runState!=='running'&&scene.nodes.some(n=>n.kind!=='group')?step:undefined,
  reset:!candidate&&scene.nodes.some(n=>n.kind!=='group')?reset:undefined,
  simulationSettings:()=>dock.open('console'),projectSettings:canSave?()=>documentAction('rename'):undefined,
 }
 const shelf:readonly (readonly ShelfItem[])[]=[[
  {id:'select',icon:'select',label:t('Выбор','Таңдау'),keys:'Q',pressed:tool==='select'&&!marquee,disabled:busy,run:()=>chooseTool('select'),data:{'data-sp-tool':'select'}},
  {id:'marquee',icon:'marquee',label:t('Рамка','Жақтау'),keys:'B',pressed:marquee,disabled:busy||!scene.nodes.length,run:()=>setMarquee(on=>!on),data:{'data-sp-marquee':''}},
  {id:'translate',icon:'translate',label:t('Сдвиг','Жылжыту'),keys:'W, G',pressed:tool==='translate',disabled:busy,run:()=>chooseTool('translate'),data:{'data-sp-tool':'translate'}},
  {id:'rotate',icon:'rotate',label:t('Поворот','Бұру'),keys:'R, E',pressed:tool==='rotate',disabled:busy,run:()=>chooseTool('rotate'),data:{'data-sp-tool':'rotate'}},
  {id:'scale',icon:'scale',label:t('Масштаб','Масштаб'),keys:'S',pressed:tool==='scale',disabled:busy,run:()=>chooseTool('scale'),data:{'data-sp-tool':'scale'}},
 ],[
  {id:'measure',icon:'measure',label:t('Линейка','Сызғыш'),hint:t('Линейка и угломер','Сызғыш пен бұрыш өлшегіш'),keys:'M',run:measure,data:{'data-sp-measure-tool':''}},
  {id:'ports',icon:'ports',label:t('Соединить','Қосу'),hint:t('Соединить детали по точкам крепления','Бөлшектерді бекіту нүктелері бойынша қосу'),keys:'C',disabled:busy,run:connectPorts,data:{'data-sp-connect':''}},
 ],[
  {id:'add',icon:'add',label:t('Детали','Бөлшектер'),hint:t('Добавить из библиотеки','Кітапханадан қосу'),keys:'Shift+A',expanded:dock.panel==='library',buttonRef:initialFocus,run:()=>dock.open(dock.panel==='library'?null:'library'),data:{'data-sp-add':''}},
  {id:'group',icon:'group',label:groupTitle,keys:'Ctrl+G',disabled:!selection.length||busy,run:asGroup,data:{'data-sp-group':''}},
  {id:'component',icon:'component',label:t('В библиотеку','Кітапханаға'),hint:t('Сохранить как свой компонент','Өз компоненті ретінде сақтау'),disabled:!selection.length||!library||busy,run:()=>showPrefab(),data:{'data-sp-component-save':''}},
  {id:'duplicate',icon:'duplicate',label:duplicateTitle,keys:'Ctrl+D',disabled:!selection.length||busy,run:duplicate,data:{'data-sp-dup':''}},
  {id:'delete',icon:'delete',label:t('Удалить','Жою'),keys:'Delete',disabled:!selection.length||busy,run:remove,data:{'data-sp-delete':''}},
 ]]
 const panelCommand=(panel:Panel,label:StudioToolCommand['label'],detail:NonNullable<StudioToolCommand['detail']>):StudioToolCommand=>({
  id:panel,label,detail,active:dock.panel===panel,run:()=>dock.open(panel),
 })
 const tools=[
  panelCommand('library',['Библиотека компонентов','Компоненттер кітапханасы'],['Детали и пользовательские сборки','Бөлшектер мен пайдаланушы жинақтары']),
  panelCommand('program',['Редактор программы','Бағдарлама редакторы'],['Виртуальная автоматика и сигналы','Виртуалды автоматика мен сигналдар']),
  panelCommand('console',['Диагностика сцены','Көрініс диагностикасы'],['Компиляция, коллайдеры и предупреждения','Компиляция, коллайдерлер мен ескертулер']),
  panelCommand('experiments',['Журнал измерений','Өлшемдер журналы'],['Сравнить опыты и экспортировать CSV','Тәжірибелерді салыстыру және CSV экспорттау']),
  {id:'measure-pivots',label:['Измерить расстояние между объектами','Нысандардың арақашықтығын өлшеу'],
   detail:['Мировое расстояние между двумя опорными точками, не между поверхностями','Екі тірек нүктесінің әлемдік арақашықтығы, беттердің емес'],
   run:dimension?()=>{dock.showInspector();requestAnimationFrame(()=>measureBox.current?.focus())}:undefined,
   reason:['Выбери ровно два объекта: Shift и клик по второму','Дәл екі нысанды таңда: екіншісін Shift пернесімен бас']},
  {id:'measure-angle',label:['Измерить угол между опорными точками','Тірек нүктелері арасындағы бұрышты өлшеу'],
   run:angle?()=>{dock.showInspector();requestAnimationFrame(()=>extentsBox.current?.focus())}:undefined,
   reason:['Выбери три объекта по порядку: второй задаёт вершину.','Үш нысанды ретімен таңда: екіншісі бұрыштың төбесі.']},
  {id:'measure-extents',label:['Измерить мировые габариты','Әлемдік габариттерді өлшеу'],
   run:extents?()=>{dock.showInspector();requestAnimationFrame(()=>extentsBox.current?.focus())}:undefined,
   reason:['Выбери коробку или группу коробок.','Қорапты не қораптар тобын таңда.']},
  {id:'marquee',label:['Выделить рамкой','Жақтаумен таңдау'],detail:['Клавиша B, затем протяни рамку по сцене','B пернесі, содан кейін көріністе жақтау сал'],
   run:scene.nodes.length&&!busy?()=>setMarquee(true):undefined,reason:['Останови симуляцию или добавь объект','Симуляцияны тоқтат не нысан қос']},
  {id:'select-all',label:['Выделить всё','Бәрін таңдау'],detail:['Ctrl+A','Ctrl+A'],
   run:scene.nodes.length?()=>setSelection(scene.nodes.map(n=>n.id)):undefined,reason:['Сцена пуста','Көрініс бос']},
  {id:'isometric',label:['Изометрический вид','Изометриялық көрініс'],run:isometric},
  {id:'frame-selection',label:['Показать выбранный объект','Таңдалған нысанды көрсету'],
   run:selection.length?()=>api.current?.frameSelection():undefined,
   reason:['Сначала выбери объект в дереве или на сцене','Алдымен ағаштан не көріністен нысанды таңда']},
 ] satisfies StudioToolCommand[]
 useEffect(()=>{
  const keyboard=(e:KeyboardEvent)=>{
   if(e.defaultPrevented||e.altKey||e.isComposing||!(e.target instanceof Element)||!root.current?.contains(e.target))return
   if(e.key==='Escape'&&context){setContext(null);return}
   if(e.key==='Escape'&&marquee){setMarquee(false);return}
   if(e.target.closest('input,textarea,select,[contenteditable],dialog,[role=menu],.spatial-logic'))return
   const ctrl=e.ctrlKey||e.metaKey
   if(!ctrl&&e.shiftKey&&e.code==='KeyD'&&selection.length&&!busy){e.preventDefault();duplicate()}
   else if(!ctrl&&!e.shiftKey&&e.code==='KeyF'){e.preventDefault();api.current?.frameSelection()}
   else if(!ctrl&&!e.shiftKey&&toolKeys[e.code]&&!busy){e.preventDefault();chooseTool(toolKeys[e.code]!)}
   else if(!ctrl&&!e.shiftKey&&e.code==='KeyC'&&!busy){e.preventDefault();connectPorts()}
   else if(!ctrl&&['KeyX','KeyY','KeyZ'].includes(e.code)&&selection.length&&!busy&&!locked&&api.current){
    e.preventDefault();startAxis(['KeyX','KeyY','KeyZ'].indexOf(e.code))
   }else if(!ctrl&&e.code==='KeyB'&&scene.nodes.length&&!busy){e.preventDefault();setMarquee(on=>!on)}
   else if(!ctrl&&e.code==='KeyM'){e.preventDefault();measure()}
   else if(!ctrl&&e.key==='F2'&&selected){e.preventDefault();nameSelection()}
   else if(!ctrl&&e.code==='Space'&&e.target instanceof HTMLCanvasElement){
    e.preventDefault();if(e.repeat)return
    if(runState==='running')pause();else play()
   }else if(['Numpad1','Numpad3','Numpad7','Numpad5'].includes(e.code)){
    e.preventDefault()
    if(e.code==='Numpad5')toggleProjection()
    else view(e.code==='Numpad1'?ctrl?'back':'front':e.code==='Numpad3'?ctrl?'left':'right':ctrl?'bottom':'top')
   }else if(ctrl&&e.code==='KeyA'&&scene.nodes.length){e.preventDefault();setSelection(scene.nodes.map(n=>n.id))}
   else if(ctrl&&e.code==='KeyG'&&selection.length&&!busy){e.preventDefault();asGroup()}
   else if(!props.chrome){
    const command=studioShortcut(e)
    if(command&&actions[command]){e.preventDefault();actions[command]!()}
   }
  }
  window.addEventListener('keydown',keyboard)
  return ()=>window.removeEventListener('keydown',keyboard)
 })
 useEffect(()=>{
  if(!context)return
  contextBox.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
  const outside=(event:PointerEvent)=>{if(event.target instanceof Node&&!contextBox.current?.contains(event.target))setContext(null)}
  window.addEventListener('pointerdown',outside)
  return ()=>window.removeEventListener('pointerdown',outside)
 },[context])

 function revision(before:SpatialScene,after:SpatialScene){
  const old=new Map(before.nodes.map(n=>[n.id,n])),next=new Map(after.nodes.map(n=>[n.id,n]))
  const add=after.nodes.filter(n=>!old.has(n.id)),remove=before.nodes.filter(n=>!next.has(n.id))
  if(add.some(n=>n.kind==='group')&&after.nodes.some(n=>old.has(n.id)&&old.get(n.id)?.parent!==n.parent))return t('Группировка','Топтау')
  if(add.length)return t('Добавлено: ','Қосылды: ')+add.length
  if(remove.length)return t('Удалено: ','Жойылды: ')+remove.length
  const changed=after.nodes.filter(n=>old.get(n.id)!==n)
  const diff=(key:keyof SpatialNode)=>changed.some(n=>JSON.stringify(old.get(n.id)?.[key])!==JSON.stringify(n[key]))
  if(diff('parent'))return t('Изменена иерархия','Иерархия өзгерді')
  if(diff('hidden'))return t('Изменена видимость','Көріну өзгерді')
  if(diff('locked'))return t('Изменена блокировка','Құлып өзгерді')
  if(diff('name'))return t('Переименование','Атауын өзгерту')
  if(['position','rotation','scale','pivot','size'].some(key=>diff(key as keyof SpatialNode)))return t('Геометрия: ','Геометрия: ')+changed.length
  if(changed.length)return t('Свойства объектов','Нысан қасиеттері')
  if(before.program!==after.program)return t('Программа','Бағдарлама')
  return t('Настройки сцены','Көрініс параметрлері')
 }
 const revisions=useMemo(()=>{
  const timeline=[...past,scene,...future]
  return timeline.slice(1).map((after,i)=>({label:revision(timeline[i]!,after),undone:i>=past.length}))
 },[past,scene,future,language])
 function tree(parent:string|null,depth=0):ReactNode{
  const query=findNode.trim().toLocaleLowerCase(language==='ru'?'ru-KZ':'kk-KZ');
  const filtered=(n:SpatialNode)=>!query||(n.name+' '+label(n.kind)).toLocaleLowerCase(language==='ru'?'ru-KZ':'kk-KZ').includes(query)
  const shows=(n:SpatialNode)=>filtered(n)||[...descendants(scene.nodes,[n.id])].some(id=>{const child=scene.nodes.find(o=>o.id===id);return child&&filtered(child)})
  const rows=scene.nodes.filter(o=>o.parent===parent&&shows(o))
  if(!rows.length)return null
  return <ul>{rows.map(n=>{
   const has=scene.nodes.some(o=>o.parent===n.id),open=!!query||expanded[n.id]!==false
   return <li key={n.id}>
    <div className="sp-tree-row" style={{paddingInlineStart:depth*13}} data-sp-drop={dropRow===n.id||undefined} draggable={!busy&&!candidate}
     onDragStart={e=>{e.dataTransfer.setData(nodeDrag,n.id);e.dataTransfer.effectAllowed='move'}} onDragEnd={()=>setDropRow(null)}
     onDragOver={e=>{if(e.dataTransfer.types.includes(nodeDrag)){e.preventDefault();e.stopPropagation();setDropRow(n.id)}}}
     onDrop={e=>{const moving=e.dataTransfer.getData(nodeDrag);setDropRow(null);if(moving){e.preventDefault();e.stopPropagation();if(moving!==n.id)nest(moving,n.id)}}}>
     {has?<button className="sp-tree-toggle" type="button" title={open?t('Свернуть','Жию'):t('Развернуть','Кеңейту')} aria-label={(open?t('Свернуть','Жию'):t('Развернуть','Кеңейту'))+' '+n.name} aria-expanded={open} onClick={()=>setExpanded({...expanded,[n.id]:!open})}>{open?'▾':'▸'}</button>:<span className="sp-tree-gap" aria-hidden="true"/>}
     <button type="button" className="sp-object" data-sp-object={n.kind} data-id={n.id} data-sp-hidden={!!n.hidden} title={n.name+' · '+label(n.kind)}
      aria-pressed={selection.includes(n.id)} onClick={e=>select(n.id,e.shiftKey||e.ctrlKey||e.metaKey)}
      onContextMenu={e=>{e.preventDefault();if(!busy){if(!selection.includes(n.id))select(n.id);setContext({x:e.clientX,y:e.clientY})}}}>
      <span className="sp-node-symbol" style={{color:n.color}} aria-hidden="true">{n.kind==='group'?'⟐':n.kind==='conveyor'?'▥':n.kind==='sensor'?'⌁':'◆'}</span>{n.name}</button>
     {(advanced||n.hidden||n.locked)&&<>
      <button className="sp-node-flag" type="button" disabled={busy} aria-pressed={!!n.hidden}
       aria-label={t('Скрыть на холсте','Көріністе жасыру')+': '+n.name} title={t('Скрыть на холсте','Көріністе жасыру')} onClick={()=>edit(n.id,{hidden:!n.hidden})}>{n.hidden?'◌':'●'}</button>
      <button className="sp-node-flag" type="button" disabled={busy} aria-pressed={!!n.locked}
       aria-label={t('Блокировка','Құлыптау')+': '+n.name} title={t('Блокировка','Құлыптау')} onClick={()=>edit(n.id,{locked:!n.locked})}>{n.locked?'▣':'□'}</button>
     </>}
    </div>
    {has&&open&&tree(n.id,depth+1)}
   </li>
  })}</ul>
 }
 const selectedFrame=frame?.objects.find(o=>o.id===selected?.id)
 const selectedMechanism=selected?frame?.mechanisms[selected.id]:null
 const cueState=selected?.behavior?inspectSpatialCue(selected.behavior,frame?.tick,frame?.inputs??{},outputs):undefined
 const editable=!!selected&&!busy&&!locked
 const notebook:StudioNotebookEntry[]=(scene.experiments??[]).map((e,i)=>{
  const last=e.samples.at(-1)!
  const speed=t('Скорость ленты','Таспа жылдамдығы'),contacts=t('Контактные ограничения','Жанасу шектеулері')
  const height=t('Высота тела','Дене биіктігі'),hasBelt=!!e.tracks.belt,hasHeight=last[3]!==null
  const [seriesLabel,seriesUnit]=hasBelt?[speed,'m/s']:hasHeight?[height,'m']:[contacts,'']
  const points: [number,number][]=[]
  for(const [tick,speedValue,contactCount,boxY] of e.samples){
   const value=hasBelt?speedValue:hasHeight?boxY:contactCount
   if(value!==null)points.push([tick*physicsStep,value])
  }
  return {id:e.id,at:e.recorded,evidence:e.evidence,legacyModel:e.model,title:t('Опыт ','Тәжірибе ')+(i+1),prediction:e.prediction,conclusion:e.notes,
   details:<SpatialKnowledgeEvidence language={language} trial={e.id} raw={e.knowledge} registration={props.registration} catalog={library}
    openComponent={key=>{if(entryByRef.has(key)){setPartFilter('all');setPrefabQuery('');setChosenPrefab(key);dock.open('library')}}}/>,

   measures:[...(hasBelt?[{label:speed,value:last[1],unit:'m/s'}]:[]),
    {label:contacts,value:last[2],unit:''},...(last[3]===null?[]:[{label:height,value:last[3],unit:'m'}]),
    {label:t('Гравитация','Гравитация'),value:e.gravity,unit:'m/s²'},
    {label:t('Такт паузы','Кідіріс тактісі'),value:e.endTick,unit:''},
    ...(last[0]===e.endTick?[]:[{label:t('Последняя записанная точка','Соңғы жазылған нүкте'),value:last[0],unit:''}])],
   series:{origin:'recorded',label:seriesLabel,unit:seriesUnit,xLabel:t('Время','Уақыт'),xUnit:'s',points}}
 })

 const axes=(name:string,field:'position'|'rotation'|'scale'|'pivot'|'size')=>{
  if(!selected)return null
  const inMetres=prop[field].unit==='metre',spec=studioLengthField(prop[field],lengthUnit)
  const neutral=field==='rotation'?0:field==='scale'?1:null
  return <fieldset className="sp-axes"><legend>{name}{neutral!==null&&editable&&selected[field].some(v=>v!==neutral)&&
   <button type="button" className="sp-axes-reset" data-sp-neutral={field} aria-label={name+': '+t('вернуть','қайтару')+' '+neutral}
    onClick={()=>edit(selected.id,{[field]:[neutral,neutral,neutral]})}>{t('Сбросить','Бастапқыға')}</button>}</legend><div className="sp-axes-fields">{axis.map((a,i)=><NumberField language={language}
   key={a+spec.unit} label={name+' '+a} code={field+a} value={inMetres?showLength(selected[field][i]!):selected[field][i]!} spec={spec}
   onValue={input=>{
    const value=inMetres?editMetres(input,lengthUnit):input
    if(selected[field][i]===value)return
    const ratio=proportions&&(field==='size'||field==='scale')?value/selected[field][i]!:null
    const next=(ratio?selected[field].map(v=>Number((v*ratio).toFixed(6))):[...selected[field]]) as Vec;next[i]=value
    if(field==='pivot')nodes(alterPivot(selected,next,scene.nodes));else edit(selected.id,{[field]:next})
   }}/>)}</div></fieldset>
 }
 const mechanics=selected&&<fieldset disabled={!editable} className="sp-block">
  <legend>{t('Физическое тело','Физикалық дене')}</legend>
  <label>{t('Тип тела','Дене түрі')} <select data-sp-field="body" value={selected.body}
   onChange={e=>edit(selected.id,{body:e.target.value as SpatialNode['body']})}>
    {bodies.map((o,i)=><option key={o} value={o}>{[t('Статическое','Статикалық'),t('Динамическое','Динамикалық'),t('Кинематическое','Кинематикалық'),t('Нет коллайдера','Коллайдер жоқ')][i]}</option>)}
  </select></label>
  <NumberField language={language} label={t('Масса, кг','Масса, кг')} code="mass" value={selected.mass} spec={prop.mass} onValue={v=>edit(selected.id,{mass:v})}/>
  <NumberField language={language} label={t('Трение','Үйкеліс')} code="friction" value={selected.friction} spec={prop.friction} onValue={v=>edit(selected.id,{friction:v})}/>
  <NumberField language={language} label={t('Упругость','Серпімділік')} code="restitution" value={selected.restitution} spec={prop.restitution} onValue={v=>edit(selected.id,{restitution:v})}/>
 </fieldset>
 return <>
 {props.chrome&&<StudioChrome {...props.chrome} workspace="engineering" title={title} status={props.saveStatus} actions={actions} checked={{grid,maximize:dock.maximized,overlays:colliders,vectors,theme:dark}} sceneKeys={[
  [t('Выбор без стрелок','Көрсеткісіз таңдау'),'Q'],[t('Сдвиг, поворот, масштаб','Жылжыту, бұру, масштаб'),'W / R / S'],[t('Соединить детали','Бөлшектерді қосу'),'C'],[t('Точный шаг по оси','Ось бойымен дәл қадам'),'X / Y / Z'],
  [t('Выделить рамкой','Жақтаумен таңдау'),'B'],[t('Выделить всё','Бәрін таңдау'),'Ctrl+A'],[t('Линейка и угломер','Сызғыш пен бұрыш өлшегіш'),'M'],
  [t('Переименовать объект','Нысан атауын өзгерту'),'F2'],[t('К выделенному','Таңдалғанға өту'),'F'],[t('Запуск и пауза на сцене','Көріністе бастау және кідірту'),'Space'],
  [t('Спереди, справа, сверху','Алдынан, оңнан, үстінен'),'Num 1 / 3 / 7'],[t('Перспектива и ортографический вид','Перспектива және ортографиялық көрініс'),'Num 5'],
 ]}/>}
 <section ref={root} className="sp-studio" aria-label="Engineering Studio" lang={language} data-sp-studio data-sp-run={runState} data-sp-mode={complexity} data-sp-chrome={!!props.chrome} data-sp-theme={dark?'dark':'light'} data-sp-full={dock.maximized}>
  <div className="sp-bars">
  <header className="sp-top">
   <div className={props.chrome?'visually-hidden':'sp-name'}><span>{t('Инженерия','Инженерия')}</span><h1 title={title}>{title}</h1>
    <span className="sp-compact-document-state" aria-hidden="true">{props.saveStatus}</span>
   </div>
   <div className="sp-document" role="group" aria-label={t('Проект','Жоба')}>
    {/* With the window menu and the project tabs these live there. */}
    {!props.chrome&&<><button type="button" data-sp-new onClick={props.newProject}>{t('Создать','Жасау')}</button>
    <button type="button" data-sp-projects onClick={props.openProjects}>{t('Проекты','Жобалар')}</button></>}
    <button type="button" data-sp-save disabled={!canSave} className="sp-primary" onClick={save}>{t('Сохранить','Сақтау')}</button>
    {!props.chrome&&<><button type="button" data-sp-export onClick={dump}>{t('Экспорт','Экспорт')}</button>
    <button type="button" data-sp-rename disabled={!canSave} onClick={()=>documentAction('rename')} aria-label={t('Переименовать проект','Жоба атауын өзгерту')}>{t('Название','Атау')}</button></>}
    {props.lesson&&<button type="button" data-sp-return-lesson onClick={props.lesson}>{t('К уроку','Сабаққа')}</button>}
   </div>
  </header>
  <div className="sp-toolbar" data-sp-secondary={secondaryTools}>
   <button type="button" className="sp-more-tools" data-sp-more-tools aria-expanded={secondaryTools}
    aria-controls={id+'controls'} onClick={()=>setSecondaryTools(n=>!n)}>
    {t('Точность','Дәлдік')}
   </button>
   <StudioCommandStrip language={language} actions={actions} tools={tools} historyAttrs={['data-sp-undo','data-sp-redo']}/>
   <div className="sp-transform-options" id={id+'controls'} role="group" aria-label={t('Пространство и точность','Кеңістік пен дәлдік')}>
   <label className="sp-select"><select aria-label={t('Система координат','Координаттар жүйесі')} title={t('По каким осям двигать и поворачивать','Қай осьтер бойымен жылжыту және бұру')} value={space}
    disabled={busy} onChange={e=>setSpace(e.target.value as 'world'|'local')} data-sp-space><option value="world">{t('Мировые оси','Әлемдік осьтер')}</option><option value="local">{t('Локальные оси','Жергілікті осьтер')}</option></select></label>
   <label className="sp-select"><select aria-label={t('Точка опоры преобразования','Түрлендірудің тірек нүктесі')} title={t('Вокруг какой точки поворачивать и масштабировать','Қай нүктені айнала бұру және масштабтау')} value={pivot}
    disabled={busy} onChange={e=>setPivot(e.target.value as PivotMode)} data-sp-pivot-mode>{pivotModes.map((mode,i)=><option value={mode} key={mode}>
     {[t('Опора: середина','Тірек: орта'),t('Опора: габариты','Тірек: габарит'),t('Опора: ноль','Тірек: нөл')][i]}</option>)}</select></label>
    <button type="button" data-sp-snap disabled={busy} aria-pressed={scene.snap} onClick={()=>update({...scene,snap:!scene.snap})}>{t('Привязка','Байлау')}</button>
    <button type="button" data-sp-grid aria-pressed={grid} onClick={changeGrid}>{t('Сетка','Тор')}</button>
   </div>
  </div>
   <div className="sp-transport" role="group" aria-label={t('Управление симуляцией','Симуляцияны басқару')}>
    <button type="button" data-sp-play disabled={runState==='running'||candidate} onClick={play}>
     <span className="sp-transport-icon" aria-hidden="true">▶</span>
     <span>{runState==='paused'?t('Продолжить','Әрі қарай'):t('Запуск','Бастау')}</span>
    </button>
    <button type="button" data-sp-pause disabled={runState!=='running'} onClick={pause} title={t('Пауза','Кідірту')}>
     <span className="sp-transport-icon" aria-hidden="true">⏸</span><span>{t('Пауза','Кідірту')}</span>
    </button>
    <button type="button" data-sp-step disabled={runState==='running'||candidate} onClick={step} title={t('Один шаг расчёта','Есептеудің бір қадамы')}>
     <span className="sp-transport-icon" aria-hidden="true">▸|</span><span>{t('Шаг','Қадам')}</span>
    </button>
    <button type="button" data-sp-stop disabled={!busy} onClick={stop} title={t('Остановить и вернуться к редактированию','Тоқтатып, өңдеуге қайту')}>
     <span className="sp-transport-icon" aria-hidden="true">■</span><span>{t('Стоп','Тоқтату')}</span>
    </button>
    <button type="button" data-sp-reset disabled={!actions.reset} onClick={reset}
     title={t('Вернуть симуляцию к такту 0. Записанные измерения не меняются.','Симуляцияны 0-тактіге қайтару. Жазылған өлшемдер өзгермейді.')}>
     <span className="sp-transport-icon" aria-hidden="true">↺</span><span>{t('К началу','Басына')}</span>
    </button>
    <label className="sp-rate"><span className="visually-hidden">{t('Скорость симуляции','Симуляция жылдамдығы')}</span>
     <select data-sp-rate value={rate} title={t('Скорость симуляции. Шаг расчёта не меняется.','Симуляция жылдамдығы. Есептеу қадамы өзгермейді.')}
      onChange={e=>changeRate(Number(e.target.value) as SimulationRate)}>{simulationRates.map(n=><option key={n} value={n}>{String(n).replace('.',',')}×</option>)}</select></label>
   </div>
  <div className="sp-panel-tools" role="group" aria-label={t('Панели окна','Терезе панельдері')}>
   <button type="button" ref={inspectorTrigger} data-sp-inspector onClick={revealProperties}
    aria-expanded={dock.right} aria-controls={id+'inspector'}>{t('Свойства','Қасиеттер')}</button>
   <button type="button" data-sp-maximize aria-pressed={dock.maximized} title={maximizeTitle+' · Ctrl+Space'} onClick={maximize}>{dock.maximized?t('Вернуть панели','Панельдерді қайтару'):t('Развернуть','Кеңейту')}</button>
  </div>
  </div>
  <StudioRecovery language={language} source={work.recovery} historyAttrs={['data-sp-restore-draft','data-sp-discard-draft']}
   copy={value=>{const raw=props.onExport(value);if(raw)setTransfer(raw);else report('invalid')}}/>
  <div className="sp-work" ref={dock.host}>
   <div className="sp-scene-row">
    <SpatialShelf label={t('Инструменты сцены','Көрініс құралдары')} groups={shelf}/>
    <div className="sp-view" onDragOver={e=>{if(e.dataTransfer.types.includes(partDrag)&&canAdd){e.preventDefault();e.dataTransfer.dropEffect='copy'}}}
     onDrop={e=>{
      const part=e.dataTransfer.getData(partDrag),at=api.current?.groundAt(e.clientX,e.clientY)
      if(!part||!canAdd)return
      e.preventDefault()
      const kind=cards.find(k=>'stock:'+k===part),entry=entryByRef.get(part)
      if(kind)insert(kind,undefined,undefined,at);else if(entry)addPrefab(entry,at)
     }}>
     <SpatialViewport api={api} language={language} project={scene} tool={tool} space={space} frame={frame} outputs={outputs} selected={selection} grid={grid} colliders={colliders} vectors={vectors} shading={shading} dark={dark}
      pivot={pivot} angleStep={angleStep} axis={axisEntry} measure={selection.length===2||angle?.kind==='angle'?selection:noMeasure} marquee={marquee} onMarquee={takeMarquee} aids={aids}
      onSelect={select} onEdit={nodes} error={report} onContext={(x,y)=>setContext({x,y})}/>
     <label className="sp-view-label"><span className="visually-hidden">{t('Камера','Камера')}</span><select value={cameraView}
      data-sp-view onChange={e=>view(e.target.value as CameraView)}>{views.map(v=><option value={v} key={v}>{metrics[v][language==='ru'?0:1]}</option>)}</select></label>
     {!!scene.nodes.length&&<button type="button" className="sp-frame-button" data-sp-frame title={frameTitle+' · F'} onClick={()=>api.current?.frameSelection()}>
      <span aria-hidden="true">⌖</span><span>{frameTitle}</span></button>}
     <SpatialViewAids aids={aids} language={language} view={cameraView} unit={lengthUnit} onView={view} onIsometric={isometric} shading={shading} onShading={setShading}
      step={scene.snap?t('Привязка ','Байлау ')+fmt(showLength(scene.grid))+' '+lengthLabel+' · '+angleStep+'°':t('Без привязки','Байлаусыз')}
      dimension={busy?null:dimension?fmt(showLength(dimension.distance))+' '+lengthLabel:angle?.kind==='angle'?fmt(angle.degrees)+'°':null}/>
     <div className="sp-overlap-hint" data-marquee={marquee||undefined}>{marquee?t('Протяни рамку по сцене. Shift добавляет к выделению, Esc отменяет.','Көріністе жақтау сал. Shift таңдауға қосады, Esc болдырмайды.'):
      t('Alt + щелчок: перебор объектов под указателем','Alt + басу: меңзер астындағы нысандарды кезекпен таңдау')}</div>
     {axisEntry!==null&&<form className="sp-axis-entry" data-sp-axis-entry={'XYZ'[axisEntry]} onSubmit={e=>{e.preventDefault();applyAxis()}}
      onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeAxis()}}}>
      <label htmlFor={id+'axis'}>{tool==='translate'?t('Сдвиг по ','Жылжыту: '):tool==='rotate'?t('Поворот вокруг ','Бұру: '):t('Масштаб по ','Масштаб: ')}{'XYZ'[axisEntry]}{tool==='translate'?', '+lengthLabel:tool==='rotate'?', °':', ×'}</label>
      <input id={id+'axis'} key={axisEntry} autoFocus autoComplete="off" value={axisText} placeholder={tool==='scale'?'1,5':tool==='rotate'?'90':'1,2*2'} aria-invalid={axisInvalid||undefined}
       aria-describedby={axisInvalid?id+'axis-problem':undefined} onChange={e=>{setAxisText(e.target.value);setAxisInvalid(false)}}/>
      <button type="submit" className="sp-primary">{t('Применить','Қолдану')}</button>
      <button type="button" onClick={closeAxis}>{t('Отмена','Бас тарту')}</button>
      {axisInvalid&&<small id={id+'axis-problem'} role="alert">{t('Нужно число или выражение, например 1,2*2.','Сан не өрнек керек, мысалы 1,2*2.')}</small>}
     </form>}
     {!scene.nodes.length&&dock.panel!=='library'&&<div className="sp-empty">
      <h2>{t('Пустая рабочая сцена','Бос жұмыс көрінісі')}</h2>
      <p>{t('Добавь геометрию или конвейер. Положение не привязано к клеткам.','Геометрия не конвейер қос. Орын тор ұяшықтарымен шектелмейді.')}</p>
      <button type="button" className="sp-primary" onClick={()=>dock.open('library')}>{t('Добавить объект','Нысан қосу')}</button>
      <button type="button" onClick={props.sample}>{t('Открыть учебный пример','Оқу үлгісін ашу')}</button>
     </div>}
     {busy&&<span className="sp-live-badge">{runState==='running'?t('Симуляция','Симуляция'):t('Пауза','Кідіріс')} · t = {simulationClock(frame?.time??0)} {t('с','с')}{rate!==1&&' · '+String(rate).replace('.',',')+'×'}</span>}
    </div>
    {!dock.maximized&&<div className="sp-side" id={id+'side'} style={{width:dock.side.value,'--sp-tree':dock.top.value+'px'} as CSSProperties}>
     <StudioSplitter edge="side" size={dock.side} controls={id+'side'} label={t('Ширина правой колонки','Оң жақ бағанның ені')}/>
    <aside className="sp-outliner" id={id+'tree'} aria-label={t('Дерево сцены','Көрініс ағашы')}>
      <div className="sp-panel-title"><h2>{t('Сцена','Көрініс')}</h2><small>{scene.nodes.length}/{MAX_SPATIAL_OBJECTS}</small>
       <button type="button" data-sp-multi aria-pressed={multi} title={t('Режим добавления следующего объекта к выделению. Также работает Shift или Ctrl.','Келесі нысанды таңдауға қосу режимі. Shift не Ctrl де жұмыс істейді.')}
        onClick={()=>setMulti(v=>!v)}>{t('Несколько','Бірнешеуін')}</button></div>
      {!!scene.nodes.length&&<input className="sp-tree-search" data-sp-tree-search type="search" value={findNode} placeholder={t('Найти объект','Нысанды табу')} aria-label={t('Поиск по дереву','Ағаштан іздеу')} onChange={e=>setFindNode(e.target.value)}/>}
      <div className="sp-tree-scroll" data-sp-drop={dropRow===''||undefined}
       onDragOver={e=>{if(e.dataTransfer.types.includes(nodeDrag)){e.preventDefault();setDropRow('')}}} onDragLeave={()=>setDropRow(null)}
       onDrop={e=>{const moving=e.dataTransfer.getData(nodeDrag);setDropRow(null);if(moving){e.preventDefault();nest(moving,null)}}}>{tree(null)}{!scene.nodes.length&&<p>{t('Сцена пока пуста.','Көрініс әзірге бос.')}</p>}</div>
     {dock.right&&<StudioSplitter edge="tree" size={dock.top} controls={id+'tree'} label={t('Высота дерева сцены','Көрініс ағашының биіктігі')}/>}
    </aside>
    <aside id={id+'inspector'} hidden={!dock.right} className="sp-inspector" aria-label={t('Инспектор','Инспектор')}>
     <div className="sp-panel-title sp-inspector-title">
      <h2 ref={inspectorTitle} tabIndex={-1}>{t('Инспектор','Инспектор')}</h2><small>{selected?label(selected.kind):selection.length||'—'}</small>
      <button type="button" className="sp-inspector-close" data-sp-inspector-close onClick={closeProperties}
       aria-label={t('Закрыть свойства','Қасиеттерді жабу')}>×</button>
     </div>
     <label className="sp-length-preference">
      {t('Единицы длины','Ұзындық бірліктері')}
      <select data-sp-length-unit value={lengthUnit} onChange={event=>changeLengthUnit(event.currentTarget.value)}>
       {studioLengthUnits.map(unit=><option value={unit} key={unit}>{unitName(unit,language)}</option>)}
      </select>
     </label>
     <details className="sp-block sp-command-history" data-sp-command-history>
      <summary>{t('История команд','Пәрмендер тарихы')} · {revisions.length}</summary>
      {!revisions.length?<p>{t('В этой сессии ещё нет изменений.','Бұл сессияда өзгеріс жоқ.')}</p>:<ol>
       {revisions.map((step,i)=><li key={i} data-sp-revision={step.undone?'redo':'done'}>
        {step.label}{step.undone?' · '+t('отменено','болдырылмады'):''}</li>)}
      </ol>}
     </details>
     {extents&&<section tabIndex={-1} ref={extentsBox} className="sp-block sp-measurements" data-sp-extents>
      {extents.kind==='extents'||angle?<><h3>{t('Мировые измерения выделения','Таңдалған нысандардың әлемдік өлшемдері')}</h3>
      {angle&&<p>{t('Угол ABC (B — второй выбранный объект): ','ABC бұрышы (B — екінші таңдалған нысан): ')}
       {angle.kind==='angle'?<output data-sp-angle data-value={angle.degrees}>{fmt(angle.degrees)}°</output>:
        t('совпадают вершина и соседняя точка.','төбе мен көршілес нүкте беттеседі.')}</p>}
      <p>{t('Габариты вдоль мировых X / Y / Z: ','Әлемдік X / Y / Z бойындағы габариттер: ')}
       {extents.kind==='extents'?<output data-sp-extents-value data-value={extents.size.join(',')}>{extents.size.map(v=>fmt(showLength(v))).join(' / ')} {lengthLabel}</output>:
        extents.kind==='empty'?t('нет тел.','денелер жоқ.'):
         t('не считаются для специальной детали.','арнайы бөлшек үшін есептелмейді.')}</p>
      {extents.kind==='extents'&&<small>{t('Номинальная геометрия: без декоративных деталей и коллайдеров.','Номинал геометрия: сәндік бөлшектер мен коллайдерлер есептелмейді.')}</small>}</>:
       <small>{extents.kind==='empty'?t('Габариты: нет тел.','Габариттер: денелер жоқ.'):t('Габариты специальной детали не считаются.','Арнайы бөлшектің габариттері есептелмейді.')}</small>}
     </section>}
     {selected?<div className="sp-inspector-scroll" key={selected.id}>
      <fieldset disabled={!editable} className="sp-block">
       <legend>{t('Объект','Нысан')}</legend>
       <label>{t('Название','Атауы')} <input data-sp-field="name" maxLength={80} key={selected.name} defaultValue={selected.name} onBlur={e=>{
        const name=e.target.value.trim().replace(/[\u0000-\u001f\u007f-\u009f\uD800-\uDFFF]/gu,' ')
        if(name)edit(selected.id,{name});else e.target.value=selected.name
       }} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}}/></label>
       {axes(t('Позиция','Орны')+', '+lengthLabel,'position')}
       {axes(t('Поворот, °','Бұрылыс, °'),'rotation')}
       {selected.kind!=='group'&&axes(t('Размер','Өлшемі')+', '+lengthLabel,'size')}
       {(advanced||selected.kind==='group')&&axes(t('Масштаб','Масштаб'),'scale')}
       {(selected.kind!=='group'||advanced)&&<label className="sp-check"><input type="checkbox" data-sp-proportions checked={proportions} onChange={e=>setProportions(e.target.checked)}/>
        {t('Сохранять пропорции','Пропорцияны сақтау')}</label>}
       {advanced&&axes(t('Опорная точка','Тірек нүктесі')+', '+lengthLabel,'pivot')}
       {(advanced||scene.nodes.some(n=>n.kind==='group'))&&<label>{t('Родитель','Ата-ана')} <select data-sp-field="parent" value={selected.parent??''}
        onChange={e=>{try{nodes(changeParent(scene.nodes,[selected.id],e.target.value||null))}catch(e){report((e as Error).message)}}}>
        <option value="">{t('Корень сцены','Көрініс түбірі')}</option>
        {scene.nodes.filter(n=>!affectedIds.has(n.id)).map(n=><option key={n.id} value={n.id}>{n.name}</option>)}</select></label>}
      </fieldset>
      <SpatialPortAuthor language={language} node={selected} editable={editable}
       onChange={mechanical=>nodes(work.value().nodes.map(n=>n.id===selected.id?{...n,mechanical}:n))}/>
      <SpatialPortPanel language={language} moving={selected} nodes={scene.nodes} editable={editable}
       onAlign={(from,toId,to)=>{
        const current=work.value().nodes,result=alignMechanicalPorts(current,selected.id,from,toId,to)
        if(result.kind==='aligned'&&result.nodes!==current&&!nodes(result.nodes))return 'unavailable'
        return result.kind
       }} onDisconnect={()=>nodes(work.value().nodes.map(n=>{
        if(n.id!==selected.id)return n
        const {mate:_previous,...rest}=n;return rest
       }))}/>
      <div className="sp-block sp-study-links">
       <button type="button" data-sp-study-open="coordinates" aria-haspopup="dialog"
        onClick={e=>objectStudy('coordinates',selected.id,e.currentTarget)}>{t('Как читать координаты?','Координаталарды қалай оқимыз?')}</button>
       {(selected.kind==='conveyor'||selected.kind==='roller')&&<button type="button" data-sp-study-open="belt" aria-haspopup="dialog"
        onClick={e=>objectStudy('belt',selected.id,e.currentTarget)}>{t('Что меняет скорость ленты?','Таспа жылдамдығы нені өзгертеді?')}</button>}
      </div>
      {selected.component&&<section className="sp-block" data-sp-component-origin>
       <h3>{t('Снимок компонента','Компонент көшірмесі')} · v{selected.component.revision}</h3>
       <p>{t('Геометрия хранится в проекте. Выключение или обновление в библиотеке не меняет этот экземпляр.',
        'Геометрия жобада сақталады. Кітапханада өшіру не жаңарту бұл нұсқаны өзгертпейді.')}</p>
      </section>}
      {selected.kind!=='group'&&<fieldset disabled={!editable} className="sp-block">
       <legend>{t('Материал','Материал')}</legend>
       <label>{t('Цвет','Түс')} <input type="color" data-sp-field="color" value={selected.color} onBlur={e=>{if(validateColor.test(e.target.value))edit(selected.id,{color:e.target.value})}}
        onChange={e=>{if(validateColor.test(e.target.value))edit(selected.id,{color:e.target.value})}}/></label>
       {advanced&&<><NumberField language={language} label={t('Шероховатость','Кедір-бұдырлық')} code="roughness" value={selected.roughness} spec={prop.roughness} onValue={v=>edit(selected.id,{roughness:v})}/>
        <NumberField language={language} label={t('Металличность','Металдық')} code="metalness" value={selected.metalness} spec={prop.metalness} onValue={v=>edit(selected.id,{metalness:v})}/></>}
      </fieldset>}
      <SpatialAssetPanel language={language} node={selected} editable={editable}
       onApply={asset=>nodes(work.value().nodes.map(n=>n.id===selected.id?{...n,asset}:n))}/>
      <SpatialCuePanel language={language} node={selected} state={cueState} editable={editable} inputs={signalInputs} outputs={signalOutputs}
       onChange={next=>nodes(work.value().nodes.map(n=>{
        if(n.id!==selected.id)return n
        if(next)return {...n,behavior:next}
        const {behavior:_previous,...rest}=n;return rest
       }))} onLearn={trigger=>{
        if(selected.behavior)openStudy({kind:'cue',name:selected.name,signal:selected.behavior.signal,when:selected.behavior.when,
         question:selected.behavior.question,source:selected.behavior.source},trigger)
       }}/>
      {selected.kind!=='group'&&(advanced||actuators.includes(selected.kind)||selected.kind==='box')&&mechanics}
      {(nativeSignals.includes(selected.kind)||actuators.includes(selected.kind))&&<fieldset disabled={!editable} className="sp-block">
       <legend>{t('Механизм и сигналы','Механизм және сигналдар')}</legend>
       <p>{describe(selected.kind,t)}</p>
       {nativeSignals.includes(selected.kind)&&<SignalField t={t} code="input" label={t('Вход программы','Бағдарлама кірісі')} value={selected.input} onChange={x=>edit(selected.id,{input:x})}/>}
       {actuators.includes(selected.kind)&&<SignalField t={t} code="output" label={t('Выход программы','Бағдарлама шығысы')} value={selected.output} onChange={x=>edit(selected.id,{output:x})}/>}
       {['conveyor','roller'].includes(selected.kind)&&<>
        <SignalField t={t} code="reverse" label={t('Сигнал реверса','Кері жүріс сигналы')} value={selected.reverse} onChange={x=>edit(selected.id,{reverse:x})}/>
        <NumberField language={language} label={t('Скорость, м/с','Жылдамдық, м/с')} code="speed" value={selected.speed} spec={prop.speed} onValue={x=>edit(selected.id,{speed:x})}/>
        <NumberField language={language} label={t('Разгон, м/с²','Үдеу, м/с²')} code="acceleration" value={selected.acceleration} spec={prop.acceleration} onValue={x=>edit(selected.id,{acceleration:x})}/>
       </>}
       {selected.kind==='source'&&<NumberField language={language} label={t('Интервал, с','Аралық, с')} code="interval" value={selected.interval} spec={prop.interval} onValue={x=>edit(selected.id,{interval:x})}/>}
       <label className="sp-check"><input type="checkbox" data-sp-field="enabled" checked={selected.enabled} onChange={e=>edit(selected.id,{enabled:e.target.checked})}/>{t('Включён без сигнала','Сигналсыз қосулы')}</label>
      </fieldset>}
      {selectedFrame&&<div className="sp-block sp-readout" data-sp-pose={selected.id}>
       <h3>{t('Мировые показания','Әлемдік көрсеткіштер')}</h3>
       <span data-sp-live-position>{selectedFrame.position.map(fmt).join(' / ')} m</span>
       <span data-sp-live-velocity>{selectedFrame.velocity.map(fmt).join(' / ')} m/s</span>
      </div>}
      {selectedMechanism&&<div className="sp-block sp-readout">
       <span data-sp-live-speed>{fmt(selectedMechanism.speed)}</span><span data-sp-live-active>{selectedMechanism.active?'1':'0'}</span>
      </div>}
     </div>:<div className="sp-inspector-scroll sp-inspector-empty">
      <p>{selection.length?t('Выбрано несколько объектов. Преобразования применяются ко всему выделению.','Бірнеше нысан таңдалды. Түрлендіру барлық таңдауға қолданылады.'):t('Выбери объект на холсте или в дереве.','Холсттан немесе ағаштан нысан таңда.')}</p>
      {selection.length>1&&<fieldset disabled={busy||locked} className="sp-block">
      <legend>{t('Сместить выделение по мировым осям','Таңдалғандарды әлемдік осьтер бойымен жылжыту')} · {lengthLabel}</legend>
      {['X','Y','Z'].map((axis,i)=><NumberField key={axis+lengthUnit} language={language} label={'Δ'+axis} code={'batch'+axis} value={0} spec={studioLengthField(prop.position,lengthUnit)} onValue={value=>{
       try{nodes(translateSelection(work.value().nodes,selection,i,editMetres(value,lengthUnit)))}catch(e){report((e as Error).message)}
      }}/>) }
     </fieldset>}
     {dimension&&<section ref={measureBox} tabIndex={-1} data-sp-measure className="sp-block"
       aria-label={t('Измерение между опорными точками','Тірек нүктелерінің аралық өлшемі')}>
       <h3>{t('Расстояние между опорными точками','Тірек нүктелерінің арақашықтығы')}</h3>
       <p><output data-sp-measure-value data-value={dimension.distance}>{fmt(showLength(dimension.distance))} {lengthLabel}</output></p>
       <p>Δ XYZ (2 − 1): {dimension.delta.map(v=>fmt(showLength(v))).join(' / ')} {lengthLabel}</p>
       <p>{t('Мировые координаты, с учётом родителей. Не зазор между поверхностями.','Ата-аналары есептелген әлемдік координаталар. Беттер арасындағы саңылау емес.')}</p>
      </section>}
     </div>}
    </aside>
    </div>}
   </div>
   {!dock.maximized&&dock.panel&&<section className="sp-dock" style={{height:dock.bottom.value}} id={id+'dock'}>
    <StudioSplitter edge="bottom" size={dock.bottom} controls={id+'dock'} label={t('Высота нижней панели','Төменгі панель биіктігі')}/>
    <header className="sp-panel-title"><h2>{dock.panel==='library'?t('Библиотека компонентов','Компоненттер кітапханасы'):dock.panel==='program'?t('Управляющая логика','Басқару логикасы'):dock.panel==='experiments'?t('Наблюдения','Бақылаулар'):t('Диагностика','Диагностика')}</h2>
     {dock.panel==='library'&&<div className="sp-library-search">
      <input type="search" value={prefabQuery} data-sp-component-query maxLength={100} aria-label={t('Поиск компонентов','Компоненттерді іздеу')}
       placeholder={t('Найти деталь','Бөлшекті табу')} onChange={event=>setPrefabQuery(event.target.value)}/>
      <select value={partFilter} data-sp-component-filter aria-label={t('Источник','Дереккөзі')} onChange={e=>setPartFilter(e.target.value as PartFilter)}>
       <option value="all">{t('Все детали','Барлық бөлшек')}</option><option value="stock">{t('Встроенные','Кіріктірілген')}</option>
       <option value="authored">{t('Мои компоненты','Менің компоненттерім')}</option>
      </select>
     </div>}
     {dock.panel==='library'&&<div className="sp-library-bar">
      <button type="button" disabled={busy} title="GLB, glTF, OBJ" onClick={()=>modelFile.current?.click()}>{t('Импорт модели','Үлгіні импорттау')}</button>
      <button type="button" disabled={!selection.length||!library||busy} data-sp-prefab onClick={()=>showPrefab()}>{t('В библиотеку','Кітапханаға қосу')}</button>
      <button type="button" onClick={props.onImport}>{t('Импорт проекта JSON','JSON жобасын импорттау')}</button>
      <button type="button" data-sp-component-import disabled={busy||!library} onClick={()=>packageFile.current?.click()}>{t('Импорт компонента','Компонент импорттау')}</button>
     </div>}
     <button type="button" title={t('Закрыть панель','Панельді жабу')} aria-label={t('Закрыть панель','Панельді жабу')} onClick={()=>dock.open(null)}>×</button></header>
    <div className="sp-dock-body">
    {dock.panel==='library'?<>
     <p role="status" className={currentCards.length+currentEntries.length>0?'visually-hidden':undefined} data-sp-component-results={currentCards.length+currentEntries.length}>
      {currentCards.length+currentEntries.length>0?t('Показано: ','Көрсетілгені: ')+(currentCards.length+currentEntries.length):
       t('Ничего не найдено. Измени запрос или фильтр.','Ештеңе табылмады. Сұрауды не сүзгіні өзгерт.')}
     </p>
     {currentCards.length>0&&<div className="sp-parts" aria-label={t('Встроенные детали','Кіріктірілген бөлшектер')}>
      {currentCards.map(kind=>{
       const ref='stock:'+kind,show=chosenPrefab===ref
       return <Fragment key={kind}><div className="sp-stock-row" draggable={canAdd} onDragStart={e=>{e.dataTransfer.setData(partDrag,ref);e.dataTransfer.effectAllowed='copy'}}>
        <button type="button" disabled={busy||scene.nodes.length>=MAX_SPATIAL_OBJECTS}
         data-sp-insert={kind} title={describe(kind,t)} onClick={()=>insert(kind)}>
         <SpatialPartPicture nodes={cardParts[kind]!}/>{label(kind)}</button>
        <button type="button" data-sp-part-details={kind} aria-expanded={show} aria-controls={show?id+ref:undefined}
         aria-label={t('Паспорт: ','Паспорт: ')+label(kind)} onClick={()=>setChosenPrefab(show?null:ref)}>ⓘ</button>
       </div>
       {show&&<div className="sp-stock-passport" id={id+ref}>
        <SpatialComponentPassport language={language} lengthUnit={lengthUnit} nodes={stockPreview} title={label(kind)}
         description={describe(kind,t)} state="stock"/>
       </div>}</Fragment>
      })}
     </div>}
     {library&&currentEntries.length>0&&<div className="sp-prefabs">
      <h3>{t('Сохранённые компоненты','Сақталған компоненттер')}</h3>
      {currentEntries.map(e=>{
       const status=assemblyCatalog.state(e,library),ref=componentRef(e),show=chosenPrefab===ref
       const allDisabled=library.disabled.includes(e.id)||library.entries.every(item=>item.id!==e.id||library.disabledRefs?.includes(componentRef(item)))
       const state=componentStateName(status,language)
       return <div className="sp-prefab-row" data-sp-component={ref} key={ref} draggable={canAdd&&status==='ready'}
        onDragStart={e=>{e.dataTransfer.setData(partDrag,ref);e.dataTransfer.effectAllowed='copy'}}>
        <button type="button" data-sp-insert-component={ref} disabled={busy||status!=='ready'} title={state+' · v'+e.revision} onClick={()=>addPrefab(e)}><SpatialPartPicture nodes={e.payload}/>{e.title}</button>
        <button type="button" data-sp-component-details aria-expanded={show} aria-controls={show?id+ref:undefined} onClick={()=>setChosenPrefab(show?null:ref)}>v{e.revision} · {state}</button>
        {show&&<div className="sp-prefab-properties" id={id+ref}>
         <SpatialComponentPassport language={language} lengthUnit={lengthUnit} nodes={e.payload} title={e.title} revision={e.revision} state={status}
          description={e.description||t('Сборка из собственных объектов.','Өз нысандарыңнан жиналған құрастырылым.')} ports={e.ports}
          dependencies={e.dependencies.map(ref=>{
           const item=entryByRef.get(ref)
           return {ref,title:item?.title,state:item?assemblyCatalog.state(item,library):'absent'}
          })}/>
         <button type="button" data-sp-component-export onClick={()=>exportPrefab(e)}>{t('Экспорт определения','Анықтаманы экспорттау')}</button>
         <button type="button" data-sp-component-enable-revision disabled={busy}
          onClick={()=>void libraryWrite(catalog=>assemblyCatalog.enableRevision(catalog,ref,status==='disabled'))}>
          {status==='disabled'?t('Включить эту версию','Осы нұсқаны қосу'):t('Отключить эту версию','Осы нұсқаны өшіру')}</button>
         <button type="button" data-sp-component-enable disabled={busy} onClick={()=>void libraryWrite(catalog=>assemblyCatalog.enable(catalog,e.id,allDisabled))}>
          {allDisabled?t('Включить все версии','Барлық нұсқаны қосу'):t('Отключить все версии','Барлық нұсқаны өшіру')}</button>
         <button type="button" data-sp-component-revision disabled={busy||!selection.length} onClick={()=>showPrefab(e)}>
          {t('Новая версия из выделения','Таңдалғаннан жаңа нұсқа')}</button>
        </div>}
       </div>
      })}
     </div>}
    </>:dock.panel==='program'?
     <SpatialLogicEditor program={scene.program} language={language} onChange={program=>{
      try{update({...work.value(),program:decodeSpatialProgram(program)})}catch{report('program')}
     }} inputs={frame?.inputs} outputs={outputs} nodeSignals={nodeSignals} availableInputs={signalInputs} availableOutputs={signalOutputs}
      scanSeconds={physicsStep} programEditable={!busy}
      onExplain={(diagnostic,trigger)=>openStudy({kind:'logic',name:scene.program.language,message:diagnostic.message,
       line:diagnostic.line,column:diagnostic.column,block:diagnostic.node},trigger)}
      history={{undo:()=>history(),redo:()=>history(true),canUndo:past.length>0&&!busy,canRedo:future.length>0&&!busy}}
      debugScan={frame?{tick:frame.tick,inputs:frame.inputs,outputs}:undefined}/>
    :dock.panel==='experiments'?<div className="sp-trials">
      <div>
       <label>{t('Прогноз','Болжам')} <textarea data-sp-prediction rows={2} maxLength={750} value={prediction} onChange={e=>setPrediction(e.target.value)}/></label>
       <label>{t('Вывод из опыта','Тәжірибе қорытындысы')} <textarea data-sp-conclusion rows={2} maxLength={750} value={notes} onChange={e=>setNotes(e.target.value)}/></label>
       <button type="button" data-sp-keep-observation disabled={candidate||runState!=='paused'||!frame?.tick||!notes.trim()||(scene.experiments?.length??0)>=experimentCapacity}
        onClick={keepObservation}>{t('Записать кадр опыта','Тәжірибе кадрын жазу')}</button>
       <p>{t('График показывает скорость первой ленты, а без ленты — высоту первого подвижного тела или число контактов. Запись включает точный кадр паузы.',
        'График бірінші таспаның жылдамдығын көрсетеді. Таспа болмаса, бірінші қозғалатын дененің биіктігі не жанасу саны көрсетіледі. Жазбаға кідірістің дәл кадры кіреді.')}</p>
      </div>
      <StudioNotebook language={language} entries={notebook} title={t('Сравнить два опыта','Екі тәжірибені салыстыру')} downloadName="bagyt-engineering-observations.csv"/>
     </div>:<div className="sp-console">
     <div className="sp-console-settings">
      <label className="sp-check"><input type="checkbox" checked={colliders} data-sp-colliders onChange={e=>setColliders(e.target.checked)}/>{t('Показать коллайдеры','Коллайдерлерді көрсету')}</label>
      <label className="sp-check"><input type="checkbox" checked={vectors} data-sp-vectors onChange={e=>setVectors(e.target.checked)}/>{t('Стрелки скорости, 1 м/с = 0,5 м','Жылдамдық көрсеткілері, 1 м/с = 0,5 м')}</label>
      <fieldset disabled={busy} className="sp-block">
       <legend>{t('Параметры сцены','Көрініс параметрлері')}</legend>
       <NumberField language={language} label={t('Гравитация, м/с²','Гравитация, м/с²')} code="gravity" value={scene.gravity} spec={prop.gravity} onValue={v=>{if(v!==scene.gravity)update({...scene,gravity:v})}}/>
       <NumberField language={language} label={t('Шаг привязки, м','Байлау қадамы, м')} code="grid" value={scene.grid} spec={prop.grid} onValue={v=>{if(v!==scene.grid)update({...scene,grid:v})}}/>
       <label>{t('Шаг поворота','Бұрылыс қадамы')} <select data-sp-angle-step value={angleStep} onChange={e=>setAngleStep(Number(e.target.value) as AngleStep)}>
        {angleSteps.map(n=><option value={n} key={n}>{n}°</option>)}</select></label>
       <label className="sp-check" title={t('При перемещении тяни ось на нужную поверхность.','Жылжытқанда осьті қажетті бетке сүйре.')}>
        <input type="checkbox" data-sp-surface-snap checked={scene.surface} onChange={e=>update({...scene,surface:e.target.checked})}/>{t('Привязка к поверхности','Бетке байлау')}</label>
       <label className="sp-check"><input type="checkbox" data-sp-object-snap checked={scene.objectSnap} onChange={e=>update({...scene,objectSnap:e.target.checked})}/>{t('Привязка к центрам и граням','Орталар мен қырларға байлау')}</label>
      </fieldset>
     </div>
     <div className="sp-io">
      <h3>{t('Входы и выходы','Кірістер мен шығыстар')}</h3>
      {[[t('Вход','Кіріс'),signalInputs,frame?.inputs],[t('Выход','Шығыс'),signalOutputs,outputs]].map(([caption,ids,values],i)=>
       <div className="sp-bits" key={i}>{(ids as string[]).map(name=><span key={name} data-sp-signal={name}
        data-sp-value={frame?Number(!!(values as Record<string,boolean>|undefined)?.[name]):'-'}>{caption as string} · {name} <b>{frame?Number(!!(values as Record<string,boolean>|undefined)?.[name]):'—'}</b></span>)}</div>)}
      {scene.nodes.filter(n=>n.kind==='switch'||n.kind==='button').map(n=><button type="button" key={n.id} disabled={!busy}
       data-sp-manual={n.id} aria-pressed={!!frame?.mechanisms[n.id]?.active} onClick={()=>{
        manual.current[n.id]=!(manual.current[n.id]??n.enabled);if(run.current==='paused')publish(advance())
       }}>{n.name} · {frame?.mechanisms[n.id]?.active?'1':'0'}</button>)}
      {!signalInputs.length&&!signalOutputs.length&&<p>{t('Назначь имена сигналов в инспекторе.','Инспекторда сигнал атауларын тағайында.')}</p>}
      <p>{t('Контакты','Жанасулар')}: <b data-sp-contacts>{frame?.contacts??0}</b> · {t('Тела','Денелер')}: <b>{frame?.objects.length??0}</b></p>
     </div>
     <div className="sp-events"><h3>{t('Журнал симуляции','Симуляция журналы')}</h3>
      <ol>{trace.map(({tick,text},i)=>{
       const [op,id]=text.split(':'),item=scene.nodes.find(n=>n.id===id)
       const action=op==='enter'?t('Вход в датчик','Датчикке кіру'):op==='exit'?t('Выход из датчика','Датчиктен шығу'):op==='spawn'?t('Подача','Беру'):t('Вне сцены','Көріністен тыс')
       return <li key={tick+'-'+i}>{tick} · {action} · {item?.name??id}</li>
      })}</ol>
      {!trace.length&&<p>{t('Новые события появляются по мере расчёта.','Жаңа оқиғалар есептеу кезінде пайда болады.')}</p>}
     </div>
    </div>}
    </div>
   </section>}
  </div>
  <footer className="sp-status">
   <div role="group" aria-label={t('Панели','Панельдер')}>
    {([['library',t('Компоненты','Компоненттер')],['program',t('Программа','Бағдарлама')],['console',t('Диагностика','Диагностика')],['experiments',t('Наблюдения','Бақылаулар')]] as const).map(([panel,name])=>
      <button type="button" key={panel} data-sp-panel={panel} aria-expanded={dock.panel===panel} onClick={()=>dock.open(dock.panel===panel?null:panel)}>{name}</button>)}
    <button type="button" onClick={props.settings}>{advanced?t('Продвинутый','Кеңейтілген'):t('Упрощённый','Жеңілдетілген')} · {language.toUpperCase()}</button>
    <button type="button" onClick={props.openLegacy}>{t('Учебные схемы','Оқу сызбалары')}</button>
   </div>
   <span className="sp-keys" aria-hidden="true">{busy?t('Space пауза · F к объекту','Space кідірту · F нысанға'):
    selection.length?t('X Y Z точный шаг · F к объекту · M измерить','X Y Z дәл қадам · F нысанға · M өлшеу'):t('Shift+A добавить · B рамка','Shift+A қосу · B жақтау')}</span>
   {!!compiled.diagnostics.length&&<button type="button" data-sp-problems={compiled.diagnostics.length} onClick={()=>dock.open('program')}>
    {t('Ошибки в программе: ','Бағдарламадағы қателер: ')}{compiled.diagnostics.length}</button>}
   {where&&<output className="sp-where" data-sp-where={where.join(' ')} aria-label={t('Мировые координаты выделения','Таңдалғанның әлемдік координаттары')}>
    {where.map((value,i)=><span key={i}>{'XYZ'[i]} {fmt(showLength(value))}</span>)}<span>{lengthLabel}</span></output>}
   {selection.length>1&&<span data-sp-count={selection.length}>{t('Выделено: ','Таңдалды: ')}{selection.length}</span>}
   <span data-sp-phase={runState}>{runState==='stopped'?t('Редактирование','Өңдеу'):
    runState==='running'?t('Вычисление','Есептеу'):t('Пауза','Кідіріс')}</span>
   <span data-sp-tick={frame?.tick??0}>{frame&&frame.time.toFixed(2)+t(' с · шаг ',' с · қадам ')+frame.tick}</span>
   {notice&&<span className="sp-notice" role="alert">{notice}</span>}
   <span role="status" data-sp-save-status>{props.saveStatus}</span>
  </footer>
  {busy&&<p className="sp-run-policy" data-sp-run-policy>{t('Параметры сцены зафиксированы. В «Диагностике» доступны виртуальные сигналы. «Стоп» возвращает к редактированию; запись опыта остаётся в журнале.',
   'Көрініс параметрлері бекітілген. «Диагностикада» виртуалды сигналдар қолжетімді. «Тоқтату» өңдеуге қайтарады; тәжірибе жазбасы журналда қалады.')}</p>}
  {context&&<div className="sp-context" ref={contextBox} role="group" aria-label={t('Действия с объектом','Нысан әрекеттері')}
   style={{left:Math.max(4,Math.min(innerWidth-196,context.x)),top:Math.max(4,Math.min(innerHeight-224,context.y))}}
   onKeyDown={e=>{if(e.key==='Escape'){setContext(null);root.current?.querySelector('canvas')?.focus()}}}>
    <button type="button" onClick={()=>{dock.open('library');setContext(null)}}>{t('Добавить объект','Нысан қосу')}</button>
    <button type="button" disabled={!selection.length} onClick={()=>{copy();setContext(null)}}>{t('Копировать','Көшіру')}</button>
    <button type="button" disabled={!clipboard.current} onClick={()=>{paste();setContext(null)}}>{t('Вставить','Қою')}</button>
    <button type="button" disabled={!selection.length} onClick={()=>{duplicate();setContext(null)}}>{duplicateTitle}</button>
    <button type="button" disabled={!selection.length||!library} onClick={()=>{showPrefab();setContext(null)}}>{t('В библиотеку','Кітапханаға қосу')}</button>
    <button type="button" disabled={!selection.length} onClick={()=>{remove();setContext(null)}}>{t('Удалить','Жою')}</button>
  </div>}
  <input hidden type="file" ref={modelFile} accept=".glb,.gltf,.obj" onChange={async e=>{
   const f=e.target.files?.[0];e.target.value=''
   if(!f||busy)return
   try{
    const {importSpatialMesh}=await import('./spatial-import')
    insert('mesh',await importSpatialMesh(f),f.name.replace(/\.[^.]+$/,''))
   }catch{setNotice(t('Модель не импортирована. Нужна локальная статическая GLB/glTF/OBJ без внешних файлов и текстур.','Үлгі импортталмады. Сыртқы файлдар мен текстурасыз жергілікті статикалық GLB/glTF/OBJ қажет.'))}
  }}/>
  <input hidden type="file" data-sp-component-file ref={packageFile} accept=".json,application/json" onChange={e=>{
   const f=e.target.files?.[0];e.target.value='';if(f)void importPrefab(f)
  }}/>
  {prefabOpen&&<dialog className="sp-dialog" ref={localWindow} onCancel={()=>setPrefabOpen(false)}>
   <form onSubmit={e=>{e.preventDefault();void storePrefab()}}>
    <h2>{revise?t('Новая версия компонента','Компоненттің жаңа нұсқасы'):t('Сохранить компонент','Компонентті сақтау')}</h2>
    <label>{t('Название в библиотеке','Кітапханадағы атау')} <input autoFocus value={prefabName} maxLength={80} onChange={e=>setPrefabName(e.target.value)}/></label>
    <label>{t('Описание','Сипаттама')} <textarea rows={3} maxLength={350} value={prefabNote} onChange={e=>setPrefabNote(e.target.value.replace(/[\r\n]/g,' '))}/></label>
    <div><button type="button" onClick={()=>setPrefabOpen(false)}>{t('Отмена','Бас тарту')}</button><button type="submit" className="sp-primary" disabled={!prefabName.trim()}>{t('Сохранить','Сақтау')}</button></div>
   </form>
  </dialog>}
  {fileCommand&&<dialog className="sp-dialog" ref={fileDialog} onCancel={()=>setFileCommand(null)}>
   <form onSubmit={e=>{e.preventDefault();commitFileName()}}>
    <h2>{fileCommand==='copy'?t('Сохранить отдельный проект','Бөлек жобаны сақтау'):t('Переименовать проект','Жоба атауын өзгерту')}</h2>
    <label>{t('Название проекта','Жоба атауы')} <input autoFocus maxLength={120} value={documentName} onChange={e=>setDocumentName(e.target.value)}/></label>
    <div><button type="button" onClick={()=>setFileCommand(null)}>{t('Отмена','Бас тарту')}</button>
     <button type="submit" className="sp-primary" disabled={!documentName.trim()||!canSave}>{t('Сохранить','Сақтау')}</button></div>
   </form>
  </dialog>}
  {study&&<StudioContextStudy language={language} context={study.context} paused={study.paused} onClose={()=>{
   const trigger=study.trigger;setStudy(null);if(trigger.isConnected)trigger.focus({preventScroll:true})
  }}/>}
  {transfer&&<ProjectTransfer lang={language} document={transfer} close={()=>setTransfer(null)} decode={text=>text} onImport={()=>{}} fileName="bagyt-engineering.json"/>}
 </section>
 </>
}

