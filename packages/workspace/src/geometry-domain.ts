import {matchesObservation,observationSheet,type ObservationSheet} from './studio-observation.ts'
import {geometryProperties as prop,studioAmount} from './studio-properties.ts'
export type GeometryPoint={ x:number;y:number }
export type GeometrySetup={a:GeometryPoint;b:GeometryPoint;axis:'x'|'y'}
export const geometryCalibrationId='geometry-unit-scale' as const
export type GeometryCalibration={provider:typeof geometryCalibrationId;version:1;unit:'grid'|'cm';scale:number}
type TrialBase={evidence?:ObservationSheet;id:string;at:string;setup:GeometrySetup;prediction:string;conclusion:string}
type LegacyTrial=TrialBase&{model:'cartesian-projection-v1'}
export type GeometryTrial=LegacyTrial|(TrialBase&{model:'cartesian-projection-v2';calibration:GeometryCalibration})
export type GeometryV1=GeometrySetup&{version:1;journal?:LegacyTrial[]}
export type GeometryV2=GeometrySetup&{version:2;calibration:GeometryCalibration;journal?:GeometryTrial[]}
export type GeometryProject=GeometryV1|GeometryV2
export type GeometryIssue='missing-dependency'|'incompatible-dependency'|'unsupported-version'|'invalid'
export const gridCalibration=():GeometryCalibration=>({provider:geometryCalibrationId,version:1,unit:'grid',scale:1})
export const geometryJournalLimit=12
const note=(value:unknown,max:number)=>typeof value==='string'&&value.length<=max&&!/[\u0000-\u001f\u007f-\u009f]/u.test(value)
const point=(p:unknown):p is GeometryPoint=>{
 const v=p as GeometryPoint|undefined
 return !!v&&typeof v==='object'&&[v.x,v.y].every(n=>studioAmount(n,prop.coordinate,'document'))
}
export const emptyGeometry=():GeometryV1=>({version:1,a:{x:-3,y:-1},b:{x:4,y:3},axis:'x'})
const setup=(d:unknown):d is GeometrySetup=>{
 const v=d as GeometrySetup|undefined
 return !!v&&typeof v==='object'&&point(v.a)&&point(v.b)&&(v.axis==='x'||v.axis==='y')
}
function calibrationIssue(input:unknown):GeometryIssue|null{
 if(input===null||typeof input!=='object')return 'invalid'
 const c=input as Partial<GeometryCalibration>
 if(typeof c.provider!=='string'||!/^[a-z][a-z0-9-]{2,52}$/.test(c.provider))return 'invalid'
 if(c.provider!==geometryCalibrationId)return 'missing-dependency'
 if(!Number.isSafeInteger(c.version)||Number(c.version)<1)return 'invalid'
 if(c.version!==1)return 'incompatible-dependency'
 if(c.unit==='grid')return c.scale===1?null:'invalid'
 return c.unit==='cm'&&studioAmount(c.scale,prop.calibration,'document')?null:'invalid'
}
/** Interpretation is bound to build-time code; a portable document only names
 * its calibration format. No user payload can resolve or run a module. */
export function geometryDocumentIssue(u:unknown):GeometryIssue|null{
 if(!u||typeof u!=='object')return 'invalid'
 const version=(u as {version?:unknown}).version
 if(version!==1&&version!==2)
  return typeof version==='number'&&Number.isSafeInteger(version)&&version>0?'unsupported-version':'invalid'
 const v=u as GeometryProject
 if(!setup(v))return 'invalid'
 // An older file using this now-reserved field is kept exactly as received.
 if(v.version===1&&Object.hasOwn(v,'calibration'))return 'invalid'
 if(v.version===2){
  const result=calibrationIssue(v.calibration)
  if(result)return result
 }
 if(v.journal===undefined)return null
 if(!Array.isArray(v.journal)||v.journal.length>geometryJournalLimit)return 'invalid'
 const ids=new Set<string>()
 for(const e of v.journal){
  if(!e||typeof e!=='object'||typeof e.id!=='string'||!/^[-A-Za-z0-9]{1,72}$/.test(e.id)||ids.has(e.id)||
     !note(e.at,32)||!Number.isFinite(Date.parse(e.at))||!setup(e.setup)||!note(e.prediction,240)||
     !note(e.conclusion,420)||!e.conclusion.trim())return 'invalid'
  if(e.model==='cartesian-projection-v2'&&v.version===2){
   const result=calibrationIssue(e.calibration)
   if(result)return result
  }else if(e.model!=='cartesian-projection-v1')return 'invalid'
  if(e.evidence!==undefined&&!matchesObservation(e.evidence,geometrySheet(e),true))return 'invalid'
  ids.add(e.id)
 }
 return null
}
export function isGeometry(u:unknown):u is GeometryProject{return geometryDocumentIssue(u)===null}
export function upgradeGeometry(doc:GeometryProject):GeometryV2{
 return doc.version===2?doc:{...doc,version:2,calibration:gridCalibration()}
}
export const newGeometry=()=>upgradeGeometry(emptyGeometry())
export function carryGeometry(old:GeometryProject,live:GeometryProject):GeometryProject{
 return live.version===2
  ?{...upgradeGeometry(old),...(live.journal?{journal:live.journal}:{})}
  :{...old,...(live.journal?{journal:live.journal}:{})}
}
export function trialOf(g:GeometryV1,id:string,at:string,prediction:string,conclusion:string):LegacyTrial
export function trialOf(g:GeometryProject,id:string,at:string,prediction:string,conclusion:string):GeometryTrial
export function trialOf(g:GeometryProject,id:string,at:string,prediction:string,conclusion:string):GeometryTrial{
 const single=(v:string)=>v.replace(/[\u0000-\u001f\u007f-\u009f]/gu,' ').trim()
 const common={id,at,setup:{a:{...g.a},b:{...g.b},axis:g.axis},prediction:single(prediction),conclusion:single(conclusion)}
 const trial:GeometryTrial=g.version===2?{...common,model:'cartesian-projection-v2',calibration:{...g.calibration}}:{...common,model:'cartesian-projection-v1'}
 return {...trial,evidence:geometrySheet(trial)}
}
function geometrySheet(e:GeometryTrial){
 const {a,b,axis}=e.setup,c=e.model==='cartesian-projection-v2'?e.calibration:gridCalibration()
 const m=geometryMeasurement(e.setup,c)
 return observationSheet('motion-lab',e.model,e.id,e.at,[
  ['A.x',a.x,'grid'],['A.y',a.y,'grid'],['B.x',b.x,'grid'],['B.y',b.y,'grid'],['axis',axis,''],
  ['scale',c.scale,c.unit+'/grid'],
 ],[['length',m.d,m.unit],['projection',m.projection,m.unit],...(m.angle===null?[]:[['angle',m.angle,'°'] as const])])
}
export function geometryMeasurement(g:GeometrySetup,c=gridCalibration()){
 const m=measure(g),s=c.scale
 return {dx:m.dx*s,dy:m.dy*s,d:m.d*s,projection:m.projection*s,angle:m.angle,unit:c.unit}
}
export function measure(g:GeometrySetup){
 const dx=g.b.x-g.a.x,dy=g.b.y-g.a.y,d=Math.hypot(dx,dy)
 return {dx,dy,d,angle:d?Math.atan2(dy,dx)*180/Math.PI:null,projection:g.axis==='x'?dx:dy}
}

