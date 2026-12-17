import {matchesObservation,observationSheet,type ObservationSheet} from './studio-observation.ts'
import {isPhotometry,type Photometry} from './astronomy-photometry-domain.ts'
import {isSpectralMission,type SpectralMission} from "./astronomy-mission-domain.ts"
import {isStation,type Station} from "./astronomy-station-domain.ts"
import {isLibraryOrigin,type LibraryOrigin} from './studio-components.ts'
import {astronomyProperties,studioAmount} from './studio-properties.ts'
type Condition = { angle:number; latitude:number }
export type MoonCondition=Condition
export const observationKinds=['moon','photometry','spectrum'] as const
export type ObservationKind=typeof observationKinds[number]
export type MoonPhase='new'|'waxing-crescent'|'first-quarter'|'waxing-gibbous'|'full'|'waning-gibbous'|'last-quarter'|'waning-crescent'
export type MoonReading={fraction:number; phase:MoonPhase; growing:boolean; solarElongation:number}
export type AstronomyObservation={
 evidence?:ObservationSheet;id:string; at:string; question:string; prediction:string; conclusion:string
 a:Condition; b:Condition; fractionA:number;fractionB:number; series?:unknown; template?:LibraryOrigin
}
export type AstronomyProject={
 version:1; question:string; prediction:string; conclusion:string; a:Condition; b:Condition
 records:AstronomyObservation[]; station?:Station; mission?:SpectralMission; photometry?:Photometry; moonTemplate?:LibraryOrigin
}
export const ASTRO_RECORD_LIMIT=60
export const AstronomySources={
 usno:'https://aa.usno.navy.mil/faq/moon_phases',
 measurement:'https://aa.usno.navy.mil/data/MoonFraction',
 nasa:'https://svs.gsfc.nasa.gov/5588/',
} as const
export const emptyAstronomy=():AstronomyProject=>({version:1,question:'',prediction:'',conclusion:'',
 a:{angle:55,latitude:0},b:{angle:110,latitude:0},records:[]})
const object=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype
const number=(v:unknown,min:number,max:number):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max
const condition=(v:unknown):v is Condition=>object(v)&&studioAmount(v.angle,astronomyProperties.angle)&&studioAmount(v.latitude,astronomyProperties.latitude)
const text=(v:unknown,max:number):v is string=>typeof v==='string'&&v.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\uD800-\uDFFF]/u.test(v)
const iso=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v
const fields=(v:Record<string,unknown>)=>text(v.question,240)&&text(v.prediction,600)&&text(v.conclusion,900)&&condition(v.a)&&condition(v.b)
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n))
const deg=Math.PI/180
function phaseAt(angle:number):MoonPhase{
 if(angle===0)return 'new'
 if(angle<90)return 'waxing-crescent'
 if(angle===90)return 'first-quarter'
 if(angle<180)return 'waxing-gibbous'
 if(angle===180)return 'full'
 if(angle<270)return 'waning-gibbous'
 return angle===270?'last-quarter':'waning-crescent'
}
/** Directed angle is relative to the Sun in the model ecliptic plane.
 * Sun at infinity; no eclipse, lunar terrain, brightness or calendar prediction. */
export function readMoon({angle,latitude}:Condition):MoonReading{
 const normalized=((angle%360)+360)%360
 const cos=clamp(Math.cos(normalized*deg)*Math.cos(latitude*deg),-1,1)
 return {phase:phaseAt(normalized),fraction:(1-cos)/2,growing:normalized>0&&normalized<180,
   solarElongation:Math.acos(cos)/deg}
}
export type MoonSeriesPoint={step:number;angle:number;fraction:number}
export const moonSeriesSteps=12
export function moonSeriesPoint(a:Condition,b:Condition,step:number):MoonSeriesPoint{
 const angle=step===moonSeriesSteps?b.angle:a.angle+(b.angle-a.angle)*step/moonSeriesSteps
 return {step,angle,fraction:readMoon({angle,latitude:a.latitude}).fraction}
}
export function readMoonSeries(a:Condition,b:Condition,raw:unknown):MoonSeriesPoint[]|null{
 if(a.latitude!==b.latitude||a.angle===b.angle||!object(raw)||raw.version!==1||
    !Array.isArray(raw.points)||raw.points.length!==moonSeriesSteps+1)return null
 const points:MoonSeriesPoint[]=[]
 for(let i=0;i<=moonSeriesSteps;i++){
  const point:unknown=raw.points[i],expected=moonSeriesPoint(a,b,i)
  if(!object(point)||point.step!==i||!number(point.angle,0,360)||!number(point.fraction,0,1)||
     Math.abs(point.angle-expected.angle)>1e-9||Math.abs(point.fraction-expected.fraction)>1e-9)return null
  points.push({step:i,angle:point.angle,fraction:point.fraction})
 }
 return points
}
/** Sun direction in an orthographic observer basis; z faces the observer. */
export function moonLight({angle,latitude}:Condition):[number,number,number]{
 const x=angle*deg,y=latitude*deg
 return [Math.sin(x),Math.sin(y)*Math.cos(x),-Math.cos(y)*Math.cos(x)]
}
function moonSheet(e:AstronomyObservation){
 return observationSheet('astro-research','moon-fraction-v1',e.id,e.at,[
  ['A.angle',e.a.angle,'°'],['A.latitude',e.a.latitude,'°'],['B.angle',e.b.angle,'°'],['B.latitude',e.b.latitude,'°'],
 ],[['A.fraction',e.fractionA*100,'%'],['B.fraction',e.fractionB*100,'%']])
}
function isRecord(v:unknown):v is AstronomyObservation{
 if(!object(v)||!fields(v)||(v.template!==undefined&&!isLibraryOrigin(v.template))||typeof v.id!=='string'||!/^[a-z0-9-]{1,70}$/.test(v.id)||!iso(v.at)||
  !number(v.fractionA,0,1)||!number(v.fractionB,0,1)||!condition(v.a)||!condition(v.b)||
  typeof v.question!=='string'||typeof v.prediction!=='string'||typeof v.conclusion!=='string'||
  !v.question.trim()||!v.prediction.trim()||!v.conclusion.trim())return false
 return Math.abs(v.fractionA-readMoon(v.a).fraction)<1e-9&&Math.abs(v.fractionB-readMoon(v.b).fraction)<1e-9&&
  (v.evidence===undefined||matchesObservation(v.evidence,moonSheet(v as AstronomyObservation)))
}
export function isAstronomy(v:unknown):v is AstronomyProject{
 if(!object(v)||v.version!==1||(v.moonTemplate!==undefined&&!isLibraryOrigin(v.moonTemplate))||(v.station!==undefined&&!isStation(v.station))||(v.mission!==undefined&&!isSpectralMission(v.mission))||(v.photometry!==undefined&&!isPhotometry(v.photometry))||!fields(v)||!Array.isArray(v.records)||v.records.length>ASTRO_RECORD_LIMIT||!v.records.every(isRecord))return false
 return new Set(v.records.map(r=>r.id)).size===v.records.length
}
export function recordAstronomy(p:AstronomyProject,at=new Date().toISOString(),id=crypto.randomUUID(),series?:unknown):AstronomyProject{
 if(!isAstronomy(p)||p.records.length>=ASTRO_RECORD_LIMIT)throw new Error('record-limit')
 const a={...p.a},b={...p.b}
 const points=series===undefined?null:readMoonSeries(a,b,series)
 if(series!==undefined&&!points)throw new Error('invalid-series')
 if(!points&&a.angle%360===b.angle%360&&a.latitude===b.latitude)throw new Error('same-condition')
 const entry:AstronomyObservation={id,at,question:p.question.trim(),prediction:p.prediction.trim(),conclusion:p.conclusion.trim(),
   a,b,fractionA:readMoon(a).fraction,fractionB:readMoon(b).fraction,
   ...(p.moonTemplate?{template:Object.freeze({...p.moonTemplate})}:{}),
   ...(points?{series:Object.freeze({version:1,points:Object.freeze(points.map(point=>Object.freeze(point)))})}:{})}
 if(!isRecord(entry)||p.records.some(r=>r.id===id))throw new Error('invalid-record')
 entry.evidence=moonSheet(entry)
 Object.freeze(a);Object.freeze(b);Object.freeze(entry)
 return {...p,records:[entry,...p.records]}
}
