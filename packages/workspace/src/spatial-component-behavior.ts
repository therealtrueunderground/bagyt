import {studioVirtualSignal} from './studio-properties.ts'

/** One declarative observation per supported part. It reads an existing
 *  virtual bit; it never runs user code or writes forces, signals or files. */
export type SpatialCue=Readonly<{
 version:1;kind:'appearance';source:'input'|'output';signal:string;when:0|1;colour:string;question:string;
}>
const keys=['version','kind','source','signal','when','colour','question']
const impossibleSignals=new Set(['TRUE','FALSE','NOT','AND','OR','XOR'])
export const supportsSpatialCue=(kind:unknown)=>kind==='box'||kind==='sphere'||kind==='cylinder'||kind==='plane'||kind==='support'||kind==='obstacle'||kind==='mesh'
export function isSpatialCue(value:unknown):value is SpatialCue {
 if(!value||typeof value!=='object'||Object.getPrototypeOf(value)!==Object.prototype)return false
 const v=value as Record<string,unknown>
 return Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k))&&v.version===1&&v.kind==='appearance'&&
  (v.source==='input'||v.source==='output')&&typeof v.signal==='string'&&studioVirtualSignal.test(v.signal)&&!impossibleSignals.has(v.signal)&&
  !(v.source==='output'&&v.signal.startsWith('M_'))&&(v.when===0||v.when===1)&&
  typeof v.colour==='string'&&/^#[0-9a-f]{6}$/i.test(v.colour)&&
  typeof v.question==='string'&&v.question.trim()===v.question&&v.question.length>0&&v.question.length<=240&&
  !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\uD800-\uDFFF]/u.test(v.question)
}
export type CueState=Readonly<{state:'editing'|'waiting'|'missing'|'active'|'inactive';colour?:string;bit?:0|1}>
export function inspectSpatialCue(cue:SpatialCue,tick:number|undefined,inputs:Record<string,boolean>,outputs:Record<string,boolean>):CueState{
 if(tick===undefined)return {state:'editing'}
 if(tick<1)return {state:'waiting'}
 const bus=cue.source==='input'?inputs:outputs
 if(!Object.hasOwn(bus,cue.signal)||typeof bus[cue.signal]!=='boolean')return {state:'missing'}
 const bit=bus[cue.signal]?1:0
 return bit===cue.when?{state:'active',colour:cue.colour,bit}:{state:'inactive',bit}
}
