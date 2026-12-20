import {readMoon,type AstronomyProject,type MoonCondition,type ObservationKind} from './astronomy-domain.ts'
import {emptyPhotometry,lightLimits,photometryRead,type LightSetup} from './astronomy-photometry-domain.ts'
import {emptyMission,sources,takeSpectrum,type Source} from './astronomy-mission-domain.ts'
import {isLibraryOrigin,studioComponents,type LibrarySelection} from './studio-components.ts'

type SkyPair={a:MoonCondition;b:MoonCondition}
type SpectrumSetup={sources:Source[];budget:number}
export type ObservationConditions={kind:'moon';settings:SkyPair}|{kind:'photometry';settings:LightSetup}|
 {kind:'spectrum';settings:SpectrumSetup}
const plain=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype
const exact=(v:unknown,keys:readonly string[])=>plain(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k))
const finite=(n:unknown,min:number,max:number)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max
const lunar=(v:unknown)=>plain(v)&&exact(v,['angle','latitude'])&&finite(v.angle,0,360)&&finite(v.latitude,-5.2,5.2)
const light=(v:unknown)=>plain(v)&&exact(v,['distance','luminosity'])&&
 finite(v.distance,lightLimits.distance.min,lightLimits.distance.max)&&finite(v.luminosity,lightLimits.luminosity.min,lightLimits.luminosity.max)
export const observationLibraryKey='bagyt-space-observation-components'
export function isObservationConditions(input:unknown):input is ObservationConditions{
 if(!plain(input)||!exact(input,['kind','settings'])||!plain(input.settings))return false
 const v=input.settings
 if(input.kind==='moon')return exact(v,['a','b'])&&lunar(v.a)&&lunar(v.b)
 if(input.kind==='photometry')return exact(v,['a','b','background','subtract'])&&light(v.a)&&light(v.b)&&
  finite(v.background,lightLimits.background.min,lightLimits.background.max)&&typeof v.subtract==='boolean'
 if(input.kind==='spectrum')return exact(v,['sources','budget'])&&Array.isArray(v.sources)&&v.sources.length>=2&&v.sources.length<=3&&
  v.sources.every(s=>sources.includes(s))&&new Set(v.sources).size===v.sources.length&&Number.isInteger(v.budget)&&finite(v.budget,6,18)
 return false
}

export const observationRegistry=studioComponents('astronomy-conditions',isObservationConditions,undefined,{
 metadata:entry=>!entry.ports.length,dependency:(a,b)=>a.kind!==b.kind,
})
export function selectedConditions(p:AstronomyProject,kind:ObservationKind):ObservationConditions|null{
 const from=kind==='moon'?{kind,settings:{a:p.a,b:p.b}}:
  kind==='photometry'?{kind,settings:(p.photometry??emptyPhotometry()).setup}:
  {kind,settings:{sources:p.mission?.plan.sources??[],budget:p.mission?.plan.budget??10}}
 return isObservationConditions(from)?from:null
}
export type ObservationPlacementIssue='invalid'|'duplicate'|'active-spectrum'
export function applyObservationConditions(p:AstronomyProject,parts:readonly LibrarySelection<ObservationConditions>[]):
 {next:AstronomyProject;focus:ObservationKind;issue?:never}|{issue:ObservationPlacementIssue;next?:never;focus?:never}{
 if(!parts.length)return {issue:'invalid'}
 const next={...p},seen=new Set<ObservationKind>()
 for(const {payload,origin} of parts){
  if(!isObservationConditions(payload)||!isLibraryOrigin(origin))return {issue:'invalid'}
  if(seen.has(payload.kind))return {issue:'duplicate'}
  const value=structuredClone(payload)
  if(value.kind==='moon'){next.a=value.settings.a;next.b=value.settings.b;next.moonTemplate={...origin}}
  else if(value.kind==='photometry')next.photometry={...(p.photometry??emptyPhotometry()),setup:value.settings,template:{...origin}}
  else{
   const m=p.mission??emptyMission()
   // Never change the planned sources under already collected data.
   if(m.data.length>0)return {issue:'active-spectrum'}
   next.mission={...m,plan:{...m.plan,...value.settings,template:{...origin}},assessment:'',classify:'undecided'}
  }
  seen.add(value.kind)
 }
 return {next,focus:parts.at(-1)!.payload.kind}
}

/** Preview uses the same existing bounded science models. Spectral readings
 * are transient examples, not written to the working mission or a journal. */
export function previewMoon(s:SkyPair){return [readMoon(s.a),readMoon(s.b)] as const}
export function previewLight(s:LightSetup){return photometryRead(s)}
export function previewSpectrum(s:SpectrumSetup){
 if(!isObservationConditions({kind:'spectrum',settings:s}))return []
 const m=emptyMission()
 let example={...m,plan:{...m.plan,...s,goal:'Compare colour bands.',prediction:'The bands differ.'}}
 // Two observations per source, at the minimum exposure. With at most three
 // sources and budget >= 6 this preview never exhausts the copied plan.
 for(const source of s.sources)for(const band of ['blue','red'] as const)example=takeSpectrum(example,source,band,1)
 return example.data
}

export const stockObservations:readonly {id:string;revision:number;title:readonly [string,string];description:readonly [string,string];payload:ObservationConditions}[]=[
 {id:'moon-quarter-full',revision:1,title:['От четверти к полнолунию','Ширектен толған Айға дейін'],
  description:['Сравни долю освещённого диска при двух условных углах. Это учебная геометрия, не календарь.','Екі шартты бұрыштағы жарық дискінің үлесін салыстыр. Бұл күнтізбе емес, оқу геометриясы.'],
  payload:{kind:'moon',settings:{a:{angle:90,latitude:0},b:{angle:180,latitude:0}}}},
 {id:'photometry-background',revision:1,title:['Два расстояния без фона','Фонсыз екі қашықтық'],
  description:['Сравни одинаковые источники при расстояниях 2 и 4 r₀. Потом включи фон в итог.','Бірдей көздерді 2 және 4 r₀ қашықтықтарында салыстыр. Содан кейін фонды нәтижеге қос.'],
  payload:{kind:'photometry',settings:{a:{distance:2,luminosity:1},b:{distance:4,luminosity:1},background:.05,subtract:true}}},
 {id:'spectrum-colour-bands',revision:1,title:['Цветовые полосы двух макетов','Екі макеттің түс жолақтары'],
  description:['Сравни синий и красный каналы двух условных источников в неподвижной учебной экспозиции.','Қозғалмайтын оқу экспозициясындағы екі шартты көздің көк және қызыл арналарын салыстыр.'],
  payload:{kind:'spectrum',settings:{sources:['L-17','V-04'],budget:12}}},
]
