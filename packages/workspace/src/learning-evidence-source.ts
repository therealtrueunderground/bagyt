import {isAstronomy} from './astronomy-domain'
import {photometryRead} from './astronomy-photometry-domain'
import {readLearningEvidence} from './learning-evidence.mjs'
import type {LearningEvidence} from './learning-evidence.mjs'
import type {IndexedStore} from '@bagyt/project-store'

export type EvidenceChoice={document:string;revision:number;record:string;label:string}
type Access={
 open:()=>IndexedStore; document:string;
 // Rechecked after every asynchronous read; navigation is not permission.
 isCurrent:()=>boolean
}
const astroKey='bagyt-astronomy-study-v1'
async function safeVersion(access:Access,reader:IndexedStore,revision:number){
 if(!access.isCurrent())return
 const doc=await reader.readRevision(revision)
 const artifact=doc?.extensions?.[astroKey]
 if(access.isCurrent()&&doc?.id===access.document&&isAstronomy(artifact))return artifact.photometry
}
export async function listLearningExperiments(access:Access):Promise<EvidenceChoice[]>{
 try{
  if(!access.isCurrent())return []
  const reader=access.open(),head=await reader.load()
  if(!access.isCurrent()||head?.id!==access.document||!reader.revision)return []
  const first=reader.revision,choices:EvidenceChoice[]=[]
  for(let revision=first;revision>Math.max(0,first-8);revision--){
   const value=await safeVersion(access,reader,revision)
   for(const item of value?.trials??[])choices.push({document:access.document,revision,record:item.id,label:item.question})
  }
  return access.isCurrent()?choices:[]
 }catch{return []}
}
export async function verifyLearningExperiment(access:Access,pick:EvidenceChoice):Promise<LearningEvidence|null>{
 try{
  if(!access.isCurrent()||access.document!==pick.document||!Number.isSafeInteger(pick.revision)||pick.revision<1)return null
  const value=await safeVersion(access,access.open(),pick.revision)
  const trial=value?.trials.find(t=>t.id===pick.record)
  if(!trial||!access.isCurrent())return null
  const s=trial.setup,result=photometryRead(s)
  return readLearningEvidence({version:1,kind:'photometry-v1',project:access.document,revision:pick.revision,
    record:trial.id,recordVersion:trial.version,at:trial.at,distanceA:s.a.distance,distanceB:s.b.distance,
    luminosityA:s.a.luminosity,luminosityB:s.b.luminosity,background:s.background,subtract:s.subtract,
    signalA:s.subtract?result.a.clean:result.a.raw,signalB:s.subtract?result.b.clean:result.b.raw})
 }catch{return null}
}
