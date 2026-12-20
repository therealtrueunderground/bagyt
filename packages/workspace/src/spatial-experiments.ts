import {matchesObservation,observationSheet,type ObservationSheet} from './studio-observation.ts'
import type {PhysicsFrame,PhysicsObject} from './spatial-physics.ts'
import type {SpatialProgram} from './spatial-logic.ts'
import {decodeSpatialProgram} from './spatial-logic.ts'
export type LabSample=[tick:number, speed:number, contacts:number, boxY:number|null]
export type SpatialTrial={
 evidence?:ObservationSheet;id:string; recorded:string; model:'cannon-es@0.20.0/bagyt-contact-v1'; gravity:number
 prediction:string; notes:string; endTick:number; samples:LabSample[]
 tracks:{belt:string|null;box:string|null}; scene:PhysicsObject[]; program:SpatialProgram
 /** Optional, portable provenance. Legacy and future metadata don't replace measurements. */
 knowledge?:unknown
}
export function spatialSheet(r:SpatialTrial){
 const [tick,speed,contacts,y]=r.samples.at(-1)!
 return observationSheet('spatial',r.model,r.id,r.recorded,[
  ['gravity',r.gravity,'m/s²'],['language',r.program.language,''],['objects',r.scene.length,'count'],
  ['paused',r.endTick,'tick'],['samples',r.samples.length,'count'],
 ],[['sample',tick,'tick'],['contacts',contacts,'count'],
  ...(r.tracks.belt?[['speed',speed,'m/s'] as const]:[]),...(y===null?[]:[['height',y,'m'] as const])])
}
const maxSamples=150, maxTrials=10
const isNum=(x:unknown,a:number,b:number)=>typeof x==='number'&&Number.isFinite(x)&&x>=a&&x<=b
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const plain=(v:unknown):v is string=>typeof v==='string'&&v.length<=750&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\uD800-\uDFFF]/u.test(v)
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,96}$/.test(v)
export function isSpatialTrials(value:unknown):value is SpatialTrial[]{
 if(!Array.isArray(value)||value.length>maxTrials)return false
 const ids=new Set<string>()
 return value.every(s=>{
  if(!object(s)||!uuid(s.id)||ids.has(s.id)||s.model!=='cannon-es@0.20.0/bagyt-contact-v1'||typeof s.recorded!=='string'||
    !Number.isFinite(Date.parse(s.recorded))||!plain(s.prediction)||!plain(s.notes)||!isNum(s.gravity,0,25)||
    !Number.isSafeInteger(s.endTick)||!isNum(s.endTick,1,1e8)||
    !object(s.tracks)||![s.tracks.belt,s.tracks.box].every(k=>k===null||uuid(k))||
    !Array.isArray(s.scene)||s.scene.length>120||!s.scene.every(n=>object(n)&&uuid(n.id))||
    !Array.isArray(s.samples)||!s.samples.length||s.samples.length>maxSamples)return false
  try{decodeSpatialProgram(s.program)}catch{return false}
  ids.add(s.id)
  const end=s.endTick as number, samples=s.samples
  return samples.every((x,i)=>Array.isArray(x)&&x.length===4&&Number.isSafeInteger(x[0])&&
    isNum(x[0],i?Number(samples[i-1]?.[0])+1:0,end)&&isNum(x[1],-8.01,8.01)&&isNum(x[2],0,100000)&&
    (x[3]===null||isNum(x[3],-5000,5000)))&&
   (s.evidence===undefined||matchesObservation(s.evidence,spatialSheet(s as SpatialTrial)))
 })
}
export function addSample(data:LabSample[],frame:PhysicsFrame,tracks:SpatialTrial['tracks']):LabSample[]{
 const speed=tracks.belt?frame.mechanisms[tracks.belt]?.speed??0:0, body=frame.objects.find(b=>b.id===tracks.box)
 const sample:LabSample=[frame.tick,speed,frame.contacts,body?.position[1]??null]
 return [...data.slice(data.at(-1)?.[0]===frame.tick?-maxSamples:-maxSamples+1,data.at(-1)?.[0]===frame.tick?-1:undefined),sample]
}
export const experimentCapacity=maxTrials

