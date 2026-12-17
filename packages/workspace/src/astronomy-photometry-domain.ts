import {relativePointFlux} from '@bagyt/journeys/relative-light'
import {matchesObservation,observationSheet,type ObservationSheet} from './studio-observation.ts'
import {isLibraryOrigin,type LibraryOrigin} from './studio-components.ts'
export type LightCondition={distance:number;luminosity:number}
export type LightSetup={a:LightCondition;b:LightCondition;background:number;subtract:boolean}
type Notes={question:string;prediction:string;conclusion:string}
type Trial=Notes&{evidence?:ObservationSheet;version:1;id:string;at:string;setup:LightSetup;template?:LibraryOrigin}
export type Photometry=Notes&{version:1;setup:LightSetup;trials:Trial[];template?:LibraryOrigin}
export const maxPhotometryTrials=24
export const lightLimits={distance:{min:1,max:20,step:.01},luminosity:{min:.1,max:8,step:.01},background:{min:0,max:1,step:.001}}
export const photometrySources={
 nasa:'https://imagine.gsfc.nasa.gov/educators/lessons/how_far/',
 unl:'https://astro.unl.edu/naap/distance/distance_modulus.html',
}
export function emptyPhotometry():Photometry{
 return {version:1,setup:{a:{distance:2,luminosity:1},b:{distance:4,luminosity:1},background:.05,subtract:false},
  trials:[],question:'',prediction:'',conclusion:''}
}
function number(v:unknown,min:number,max:number):v is number{
 return typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max
}
const object=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype
const text=(v:unknown,max:number)=>typeof v==='string'&&v.length<=max&&
 !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\uD800-\uDFFF]/u.test(v)
function condition(v:unknown):v is LightCondition{
 return object(v)&&number(v.distance,lightLimits.distance.min,lightLimits.distance.max)&&
  number(v.luminosity,lightLimits.luminosity.min,lightLimits.luminosity.max)
}
function setup(v:unknown):v is LightSetup{
 return object(v)&&condition(v.a)&&condition(v.b)&&number(v.background,lightLimits.background.min,lightLimits.background.max)&&typeof v.subtract==='boolean'
}
function notes(v:Record<string,unknown>){return text(v.question,160)&&text(v.prediction,240)&&text(v.conclusion,420)}
export function lightConditionsDiffer(s:LightSetup){return s.a.distance!==s.b.distance||s.a.luminosity!==s.b.luminosity}
function trial(v:unknown):v is Trial{
 return object(v)&&v.version===1&&(v.template===undefined||isLibraryOrigin(v.template))&&setup(v.setup)&&lightConditionsDiffer(v.setup)&&notes(v)&&
  typeof v.id==='string'&&/^[a-z0-9-]{1,70}$/.test(v.id)&&typeof v.at==='string'&&
  /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v.at)&&Number.isFinite(Date.parse(v.at))&&new Date(v.at).toISOString()===v.at&&
  (v.question as string).trim().length>0&&(v.prediction as string).trim().length>0&&(v.conclusion as string).trim().length>0&&
  (v.evidence===undefined||matchesObservation(v.evidence,lightSheet(v as Trial)))
}
export function isPhotometry(v:unknown):v is Photometry{
 return object(v)&&v.version===1&&(v.template===undefined||isLibraryOrigin(v.template))&&notes(v)&&setup(v.setup)&&Array.isArray(v.trials)&&v.trials.length<=maxPhotometryTrials&&
  v.trials.every(trial)&&new Set(v.trials.map(r=>r.id)).size===v.trials.length
}
/** Relative version of F=L/(4πr²): F0=L0/(4πr0²), hence F/F0=(L/L0)/(r/r0)².
 * An ideal linear instrument reports the sum of the source and a uniform background. */
export function lightFlux(c:LightCondition,background:number){
 const clean=relativePointFlux(c.distance,c.luminosity)
 return {clean,raw:clean+background}
}
export function photometryRead(s:LightSetup){
 const a=lightFlux(s.a,s.background),b=lightFlux(s.b,s.background)
 const rawRatio=a.raw/b.raw,sourceRatio=a.clean/b.clean
 return {a,b,rawRatio,sourceRatio,ratio:s.subtract?sourceRatio:rawRatio}
}
function lightSheet(e:Trial){
 const s=e.setup,m=photometryRead(s)
 return observationSheet('astro-research','relative-photometry-v1',e.id,e.at,[
  ['A.distance',s.a.distance,'r₀'],['A.luminosity',s.a.luminosity,'L₀'],
  ['B.distance',s.b.distance,'r₀'],['B.luminosity',s.b.luminosity,'L₀'],
  ['background',s.background,'F₀'],['subtract',Number(s.subtract),'0/1'],
 ],[['rawRatio',m.rawRatio,'×'],['sourceRatio',m.sourceRatio,'×'],['ratio',m.ratio,'×']])
}
export function recordLight(p:Photometry,id:string,at:string):Photometry{
 if(!isPhotometry(p)||p.trials.length>=maxPhotometryTrials||p.trials.some(x=>x.id===id))throw Error('limit')
 if(!lightConditionsDiffer(p.setup))throw Error('same')
 const current=p.setup,entry:Trial={version:1,id,at,setup:{...current,a:{...current.a},b:{...current.b}},
  ...(p.template?{template:{...p.template}}:{}),
  question:p.question.trim(),prediction:p.prediction.trim(),conclusion:p.conclusion.trim()}
 if(!trial(entry))throw Error('notes')
 return {...p,trials:[...p.trials,{...entry,evidence:lightSheet(entry)}]}
}
