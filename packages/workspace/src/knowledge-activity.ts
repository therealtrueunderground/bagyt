import {freezeDocumentData} from './studio-document-core.ts'
import type {ActivityId} from './knowledge-network'
type L=Readonly<Record<'ru'|'kk',string>>
const w=(ru:string,kk:string):L=>({ru,kk})
export const archives=[
 {title:w('Районный читальный зал «Дала»','«Дала» аудандық оқу залы'),
  question:w('В каком году посетители впервые получили доступ к залу?','Келушілер залға алғаш қай жылы кіре алды?'),
  choices:[1974,1976,1981],correct:1976,source:'D2',
  documents:[
   {id:'D1',date:1974,title:w('Проектная смета','Жоба сметасы'),body:w('Совет утвердил расчёт и предложил открыть зал после ремонта. Дата приёма посетителей не указана.','Кеңес есепті бекітіп, жөндеуден соң зал ашуды ұсынды. Келуші қабылдау күні көрсетілмеген.')},
   {id:'D2',date:1976,title:w('Журнал первого дня','Алғашқы күн журналы'),body:w('12 мая читальный зал впервые открыт для посетителей; выданы первые читательские билеты.','12 мамырда оқу залы келушілерге алғаш ашылды, алғашқы оқырман билеттері берілді.')},
   {id:'D3',date:1981,title:w('Афиша юбилея','Мерейтой афишасы'),body:w('Приглашаем на празднование пятилетия работы зала. Афиша не приводит журнал посещений.','Залдың бес жылдық мерейтойына шақырамыз. Афишада келушілер журналы берілмеген.')},
  ],limits:w('D2 подтверждает первый допуск, но не число постоянных читателей или качество работы. D3 — более позднее свидетельство, не независимое первичное подтверждение даты.','D2 алғашқы қабылдауды растайды, бірақ тұрақты оқырман санын не жұмыс сапасын көрсетпейді. D3 — кейінгі айғақ, күннің тәуелсіз бастапқы растауы емес.')},
 {title:w('Мастерская плаката «Сәуле»','«Сәуле» плакат шеберханасы'),
  question:w('Когда впервые показали завершённые плакаты группе посетителей?','Дайын плакаттар келуші топқа алғаш қашан көрсетілді?'),
  choices:[1991,1993,1996],correct:1993,source:'S2',
  documents:[
   {id:'S1',date:1991,title:w('Письмо о намерении','Ниет хаты'),body:w('Группа планирует подготовить плакаты и провести показ, если найдёт зал.','Топ зал табылса, плакаттар әзірлеп, көрсетілім өткізуді жоспарлайды.')},
   {id:'S2',date:1993,title:w('Отчёт смотрителя зала','Зал бақылаушысының есебі'),body:w('18 сентября состоялся первый показ готовых плакатов; прошла одна группа.','18 қыркүйекте дайын плакаттар алғаш көрсетілді, бір топ қатысты.')},
   {id:'S3',date:1996,title:w('Перепечатанная заметка','Қайта басылған мақала'),body:w('Материал повторяет содержание отчёта смотрителя, нового свидетельства не приводит.','Мақала бақылаушы есебін қайталайды, жаңа айғақ келтірмейді.')},
  ],limits:w('S2 подтверждает показ одной группе, но не популярность выставки. S3 зависит от S2, поэтому не усиливает независимость вывода.','S2 бір топқа көрсетілгенін растайды, бірақ көрменің танымалдығын дәлелдемейді. S3 — S2-ге тәуелді, қорытындыны тәуелсіз етпейді.')},
] as const
export const civicRoutes=[
 {id:'a',title:w('У лестницы','Баспалдақ тұсында'),walk:4,wait:2,ride:6,stepFree:false},
 {id:'b',title:w('Через библиотеку','Кітапхана арқылы'),walk:6,wait:3,ride:7,stepFree:true},
 {id:'c',title:w('Через площадь','Алаң арқылы'),walk:7,wait:2,ride:9,stepFree:true},
] as const
export type RouteAnswer=''|'a'|'b'|'c'|'none'
type Prediction={prediction?:string}
export type SourceDraft=Prediction&{kind:'source-trace';archive:0|1;date:number;source:string;line:string;note:string}
export type CivicDraft=Prediction&{kind:'fair-route';stepFree:boolean;delay:number;budget:number;choice:RouteAnswer;note:string}
export type PosterDraft=Prediction&{kind:'poster-lab';headline:string;body:string;foreground:string;background:string;compact:boolean;note:string}
export type PracticeDraft=SourceDraft|CivicDraft|PosterDraft
type SnapshotFields={id:string;title:string;date:string;draft:PracticeDraft}
type RouteObservation={id:'a'|'b'|'c';total:number;blocked:'stairs'|'budget'|null}
export type PracticeMeasure=(
 |{model:'evidence-check-v1';state:'pick'|'date'|'evidence'|'supported'}
 |{model:'route-eligibility-v1';state:'pick'|'revise'|'supported';choices:RouteAnswer[];rows:RouteObservation[]}
 |{model:'contrast-srgb-v1';ratio:number;passes:boolean}
)&{reviewed:boolean}
export type PracticeSnapshot=(SnapshotFields&{schema:1})|(SnapshotFields&{schema:2;measurement:PracticeMeasure})
export function newPractice(kind:ActivityId):PracticeDraft{
 switch(kind){
 case 'source-trace':return {kind,archive:0,date:0,source:'',line:'',note:''}
 case 'fair-route':return {kind,stepFree:true,delay:0,budget:24,choice:'',note:''}
 case 'poster-lab':return {kind,headline:'',body:'',foreground:'#777777',background:'#ffffff',compact:false,note:''}
 }
}
export function sourceOutcome(d:SourceDraft){
 const archive=archives[d.archive]
 if(!d.date||!d.source)return 'pick'
 if(d.date!==archive.correct)return 'date'
 if(d.source!==archive.source)return 'evidence'
 return 'supported'
}
export function civicOutcome(d:CivicDraft){
 const rows=civicRoutes.map(r=>{
  const wait=r.wait+(r.id==='b'?d.delay:0),total=r.walk+wait+r.ride
  const blocked=d.stepFree&&!r.stepFree?'stairs':total>d.budget?'budget':null
  return {...r,wait,total,blocked}
 })
 const eligible=rows.filter(r=>!r.blocked)
 const lowest=eligible.length?Math.min(...eligible.map(r=>r.total)):null
 const answers:RouteAnswer[]=lowest===null?['none']:eligible.filter(r=>r.total===lowest).map(r=>r.id)
 return {rows,answers,state:!d.choice?'pick':answers.includes(d.choice)?'supported':'revise'}
}
const hex=/^#[0-9a-f]{6}$/i
export function colorContrast(a:string,b:string){
 if(!hex.test(a)||!hex.test(b))return null
 const lum=(c:string)=>{
  const x=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)/255).map(s=>s<=.04045?s/12.92:((s+.055)/1.055)**2.4)
  return .2126*x[0]!+.7152*x[1]!+.0722*x[2]!
 }
 const x=lum(a),y=lum(b)
 return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)
}
const obj=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v)
const chars=(v:unknown,max:number):v is string=>typeof v==='string'&&v.length<=max
const whole=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max
/** New snapshots keep the calculation it actually used. Existing schema 1
 * stays readable as conditions only, not a retroactively recorded result. */
function measurePractice(d:PracticeDraft,reviewed:boolean):PracticeMeasure{
 switch(d.kind){
 case 'source-trace':return {model:'evidence-check-v1',state:sourceOutcome(d),reviewed}
 case 'fair-route':{
  const r=civicOutcome(d)
  return {model:'route-eligibility-v1',state:r.state as 'pick'|'revise'|'supported',choices:r.answers,
   rows:r.rows.map(({id,total,blocked})=>({id,total,blocked:blocked as RouteObservation['blocked']})),reviewed}
 }
 case 'poster-lab':{
  const ratio=colorContrast(d.foreground,d.background)!
  return {model:'contrast-srgb-v1',ratio,passes:ratio>=4.5,reviewed}
 }
 }
}
export function recordPractice(meta:Omit<SnapshotFields,'draft'>,d:PracticeDraft,reviewed:boolean):PracticeSnapshot{
 const draft=decodePractice(d)
 return freezeDocumentData({schema:2 as const,...meta,draft,measurement:measurePractice(draft,reviewed)})
}
const sameResult=(a:unknown,b:unknown):boolean=>{
 if(a===b)return true
 if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((v,i)=>sameResult(v,b[i]))
 return obj(a)&&obj(b)&&Object.keys(a).length===Object.keys(b).length&&
   Object.keys(a).every(k=>Object.hasOwn(b,k)&&sameResult(a[k],b[k]))
}
function readMeasure(raw:unknown,d:PracticeDraft):PracticeMeasure{
 if(!obj(raw)||typeof raw.reviewed!=='boolean')throw Error('FORMAT')
 // If a calculator changes, introduce a new model ID rather than changing
 // the v1 computation. Never accept unsupported or ill-formed measurements
 // as current observations or replace an old snapshot with a rerun.
 const expected=measurePractice(d,raw.reviewed)
 if(!sameResult(raw,expected))throw Error('FORMAT')
 return freezeDocumentData(structuredClone(raw)) as PracticeMeasure
}
export function decodePractice(v:unknown):PracticeDraft{
 if(!obj(v)||!chars(v.note,400)||(v.prediction!==undefined&&!chars(v.prediction,240)))throw Error('FORMAT')
 const prediction=typeof v.prediction==='string'?{prediction:v.prediction}:{}
 switch(v.kind){
 case 'source-trace':
  if((v.archive!==0&&v.archive!==1)||!whole(v.date,0,2100)||!chars(v.source,4)||!chars(v.line,180))throw Error('FORMAT')
  if(v.date!==0&&!(archives[v.archive].choices as readonly number[]).includes(v.date))throw Error('FORMAT')
  if(v.source&&!archives[v.archive].documents.some(d=>d.id===v.source))throw Error('FORMAT')
  return {kind:v.kind,archive:v.archive,date:v.date,source:v.source,line:v.line,note:v.note,...prediction}
 case 'fair-route':
  if(typeof v.stepFree!=='boolean'||!whole(v.delay,0,20)||!whole(v.budget,8,60)||!['','a','b','c','none'].includes(v.choice as string))throw Error('FORMAT')
  return {kind:v.kind,stepFree:v.stepFree,delay:v.delay,budget:v.budget,choice:v.choice as RouteAnswer,note:v.note,...prediction}
 case 'poster-lab':
  if(!chars(v.headline,65)||!chars(v.body,130)||!chars(v.foreground,7)||!chars(v.background,7)||!hex.test(v.foreground)||!hex.test(v.background)||typeof v.compact!=='boolean')throw Error('FORMAT')
  return {kind:v.kind,headline:v.headline,body:v.body,foreground:v.foreground,background:v.background,compact:v.compact,note:v.note,...prediction}
 default:throw Error('FORMAT')
 }
}
export function decodePracticeShelf(raw:string|null,kind:ActivityId):PracticeSnapshot[]{
 if(!raw)return []
 if(raw.length>36000)throw Error('FORMAT')
 const a:unknown=JSON.parse(raw)
 if(!Array.isArray(a)||a.length>8)throw Error('FORMAT')
 const used=new Set<string>()
 return a.map(v=>{
  if(!obj(v)||(v.schema!==1&&v.schema!==2)||!chars(v.id,48)||!v.id||used.has(v.id)||!chars(v.title,60)||!v.title.trim()||!chars(v.date,29)||!Number.isFinite(Date.parse(v.date)))throw Error('FORMAT')
  const draft=decodePractice(v.draft)
  if(draft.kind!==kind)throw Error('FORMAT')
  used.add(v.id)
  const meta={id:v.id,title:v.title,date:v.date,draft}
  if(v.schema===2)return freezeDocumentData({schema:2,...meta,measurement:readMeasure(v.measurement,draft)})
  if(Object.hasOwn(v,'measurement'))throw Error('FORMAT')
  return freezeDocumentData({schema:1,...meta})
 })
}
export function exportPractice(s:PracticeSnapshot){
 return JSON.stringify({type:'bagyt-knowledge-practice',record:s},null,2)+'\n'
}

