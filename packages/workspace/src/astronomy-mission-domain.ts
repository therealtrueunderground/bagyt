import {matchesObservation,observationSheet,type ObservationSheet} from './studio-observation.ts'
import {emptyStation,isStation,measureStation,type Station} from "./astronomy-station-domain.ts"
import {isLibraryOrigin,type LibraryOrigin} from './studio-components.ts'
export type Band='blue'|'green'|'red'
export type Source='L-17'|'V-04'|'S-29'|'M-21'|'T-08'
export type Pattern='blue'|'mixed'|'red'|'undecided'
export type MissionPlan={sources:Source[];budget:number;goal:string;prediction:string;station?:Station;template?:LibraryOrigin}
export type SpectrumReading={source:Source;band:Band;exposure:number;value:number;error:number}
export type MissionRun={evidence?:ObservationSheet;id:string;at:string;plan:MissionPlan;data:SpectrumReading[];assessment:Source|'';classify:Pattern;conclusion:string}
export type SpectralMission={version:1;plan:MissionPlan;data:SpectrumReading[];assessment:Source|'';classify:Pattern;conclusion:string;history:MissionRun[]}
export const bands:Band[]=['blue','green','red']
export const sources:Source[]=['L-17','V-04','S-29','M-21','T-08']
export const patterns:Pattern[]=['blue','mixed','red','undecided']
export const spectralTemplates={blue:[80,55,31],mixed:[49,69,51],red:[29,51,82]} as const
const model:Record<Source,readonly number[]>={'L-17':[78,56,32],'V-04':[30,49,84],'S-29':[47,71,51],'M-21':[66,61,38],'T-08':[35,64,69]}
const object=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null&&Object.getPrototypeOf(v)===Object.prototype
const words=(v:unknown,vmax:number):v is string=>typeof v==='string'&&v.length<=vmax&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\uD800-\uDFFF]/u.test(v)
const id=(v:unknown):v is string=>typeof v==='string'&&/^[a-z0-9-]{1,65}$/.test(v)
const small=(v:unknown,l:number,h:number):v is number=>typeof v==='number'&&Number.isFinite(v)&&Number.isInteger(v)&&v>=l&&v<=h
export function emptyMission():SpectralMission{
 return {version:1,plan:{sources:[],budget:10,goal:'',prediction:''},data:[],assessment:'',classify:'undecided',conclusion:'',history:[]}
}
export function exampleMission(ru:boolean):SpectralMission{
 const init=emptyMission()
 return {...init,plan:{...init.plan,sources:['L-17','V-04'],budget:12,goal:ru?'Различить L-17 и V-04 по цветовым полосам':'L-17 мен V-04 көздерін түс жолақтары бойынша ажырату',prediction:''}}
}
function validPlan(v:unknown):v is MissionPlan{
 return object(v)&&Array.isArray(v.sources)&&v.sources.length<=3&&v.sources.every(x=>sources.includes(x))&&new Set(v.sources).size===v.sources.length&&
 small(v.budget,6,18)&&words(v.goal,240)&&words(v.prediction,400)&&(v.template===undefined||isLibraryOrigin(v.template))&&
  (v.station===undefined||(isStation(v.station)&&v.station.journal.length===0&&!v.station.prediction&&!v.station.conclusion))
}
const tenths=(n:number)=>Math.round(n*10)/10
function sampled(source:Source,band:Band,exposure:number,index:number):SpectrumReading{
 const i=bands.indexOf(band)
 const j=sources.indexOf(source)
 const error=tenths(18/Math.sqrt(exposure))
 const noise=(((j+7)*43+(i+3)*61+(index+5)*79)%113-56)/58
 return {source,band,exposure,value:tenths(Math.max(0,Math.min(100,model[source][i]!+noise*error))),error}
}
export const spent=(m:Pick<SpectralMission,'data'>)=>m.data.reduce((sum,x)=>sum+x.exposure,0)
function checkData(v:unknown,p:MissionPlan):v is SpectrumReading[]{
 if(!Array.isArray(v)||v.length>18||(v.length&&p.station&&missionStationStatus(p)!=='clear')||!v.every((x,i)=>{
  if(!object(x)||!p.sources.includes(x.source as Source)||!bands.includes(x.band as Band)||!small(x.exposure,1,5))return false
  const expected=sampled(x.source as Source,x.band as Band,x.exposure,i)
  return x.value===expected.value&&x.error===expected.error
 }))return false
 return spent({data:v})<=p.budget
}
const validAssessment=(x:unknown,p:MissionPlan)=>x===''||p.sources.includes(x as Source)
function missionSheet(e:MissionRun){
 return observationSheet('astro-research','classroom-spectrum-v1',e.id,e.at,[
  ['budget',e.plan.budget,'step'],['station',Number(!!e.plan.station),'0/1'],
  ...e.data.map((m,i)=>[i+'.'+m.source+'.'+m.band+'.exposure',m.exposure,'step'] as const),
 ],e.data.flatMap((m,i)=>[
  [i+'.'+m.source+'.'+m.band,m.value,'a.u.'] as const,[i+'.error',m.error,'a.u.'] as const,
 ]))
}
function validRun(v:unknown):v is MissionRun{
 return object(v)&&id(v.id)&&typeof v.at==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v.at)&&
 Number.isFinite(Date.parse(v.at))&&new Date(v.at).toISOString()===v.at&&validPlan(v.plan)&&!!v.plan.goal.trim()&&!!v.plan.prediction.trim()&&
 checkData(v.data,v.plan)&&new Set(v.data.map(x=>x.source+':'+x.band)).size>=2&&validAssessment(v.assessment,v.plan)&&(v.classify==='undecided'||v.data.some(x=>x.source===v.assessment))&&patterns.includes(v.classify as Pattern)&&words(v.conclusion,640)&&!!v.conclusion.trim()&&
 (v.evidence===undefined||matchesObservation(v.evidence,missionSheet(v as MissionRun)))
}
export function isSpectralMission(v:unknown):v is SpectralMission{
 return object(v)&&v.version===1&&validPlan(v.plan)&&checkData(v.data,v.plan)&&validAssessment(v.assessment,v.plan)&&patterns.includes(v.classify as Pattern)&&words(v.conclusion,640)&&
 Array.isArray(v.history)&&v.history.length<=16&&v.history.every(validRun)&&new Set(v.history.map(r=>r.id)).size===v.history.length
}
export function missionStationStatus(p:MissionPlan){return p.station?measureStation(p.station).status:null}
function stationCopy(s:Station):Station{
 return {...emptyStation(),objects:s.objects.map(x=>({...x})),setup:{...s.setup}}
}
function copyPlan(plan:MissionPlan):MissionPlan{
 return {...plan,sources:[...plan.sources],...(plan.template?{template:Object.freeze({...plan.template})}:{}),...(plan.station?{station:stationCopy(plan.station)}:{})}
}
export function bindMissionStation(m:SpectralMission,station?:Station):SpectralMission{
 if(m.data.length)throw new Error('locked')
 const plan=copyPlan(m.plan)
 if(station)plan.station=stationCopy(station);else delete plan.station
 return {...m,plan}
}
export function takeSpectrum(m:SpectralMission,source:Source,band:Band,exposure:number):SpectralMission{
 if(!m.plan.goal.trim()||!m.plan.prediction.trim()||!m.plan.sources.includes(source)||!bands.includes(band)||!small(exposure,1,5))throw new Error('missing-plan')
 const ready=missionStationStatus(m.plan)
 if(ready!==null&&ready!=='clear')throw new Error('station-'+ready)
 if(m.plan.budget-spent(m)<exposure)throw new Error('budget')
 return {...m,data:[...m.data,sampled(source,band,exposure,m.data.length)]}
}
export function summarizeSpectrum(data:readonly SpectrumReading[]){
 const groups=new Map<string,SpectrumReading[]>()
 for(const r of data){const t=r.source+':'+r.band;const items=groups.get(t)??[];items.push(r);groups.set(t,items)}
 return [...groups.values()].map(items=>{
  const n=items.reduce((sum,r)=>sum+r.exposure,0)
  // In the deliberately bounded noise model, averaging does not guarantee a
  // smaller worst-case error; use the weighted bound, not a confidence claim.
  const value=items.reduce((sum,r)=>sum+r.value*r.exposure,0)/n
  const error=items.reduce((sum,r)=>sum+r.error*r.exposure,0)/n
  return {source:items[0]!.source,band:items[0]!.band,value:tenths(value),error:Math.ceil(error*10)/10,n:items.length}
 })
}
export function finishMission(m:SpectralMission,at=new Date().toISOString(),key=crypto.randomUUID()):SpectralMission{
 const plan=copyPlan(m.plan),data=m.data.map(x=>Object.freeze({...x}))
 const r:MissionRun={id:key,at,plan,data,assessment:m.assessment,classify:m.classify,conclusion:m.conclusion.trim()}
 if(!validRun(r)||m.history.length>=16||m.history.some(h=>h.id===key))throw new Error('result')
 r.evidence=missionSheet(r)
 if(plan.station){
  plan.station.objects.forEach(x=>Object.freeze(x));Object.freeze(plan.station.objects);Object.freeze(plan.station.setup)
  Object.freeze(plan.station.journal);Object.freeze(plan.station)
 }
 Object.freeze(plan.sources);Object.freeze(plan);Object.freeze(data);Object.freeze(r)
 return {...m,history:[r,...m.history]}
}
export function repeatMission(m:SpectralMission,idValue?:string):SpectralMission{
 const source=idValue?m.history.find(x=>x.id===idValue)?.plan:m.plan
 return {...emptyMission(),plan:copyPlan(source??emptyMission().plan),history:m.history}
}

export function matchingPatterns(m:Pick<SpectralMission,'data'>,source:Source){
 const used=summarizeSpectrum(m.data).filter(r=>r.source===source)
 if(!used.length)return []
 return (Object.entries(spectralTemplates) as [Exclude<Pattern,'undecided'>,readonly number[]][]).filter(([,p])=>used.every(r=>
  Math.abs(r.value-p[bands.indexOf(r.band)]!)<=r.error)).map(([name])=>name)
}
