import type {IndexedStore} from '@bagyt/project-store'
import {isAstronomy} from './astronomy-domain'
import {photometryRead} from './astronomy-photometry-domain'
import {isIntelligence} from './intelligence-domain'
import {sampleStudy} from './intelligence-experiments'
import {isSpatial} from './spatial-envelope'
import {photometryOutcome} from './learning-evidence.mjs'
import {labTracks,readLabTrackReport,type LabTrack,type LabTrackReport} from './learning-lab-tracks.mjs'

type Measurements={records:string[];values:number[]}
const matches=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
function findPair<T>(rows:readonly T[],compare:(a:T,b:T)=>Measurements|null){
 for(let j=rows.length-1;j>=1;j--)for(let i=j-1;i>=0;i--){
  const candidate=compare(rows[i]!,rows[j]!);
  if(candidate)return candidate;
 }
 return null;
}
export function labTrackMeasurements(track:LabTrack,value:unknown):Measurements|null{
 if(track==='space'&&isAstronomy(value)){
  for(const trial of [...value.photometry?.trials??[]].reverse()){
   const setup=trial.setup,result=photometryRead(setup);
   const a=setup.subtract?result.a.clean:result.a.raw,b=setup.subtract?result.b.clean:result.b.raw;
   if(photometryOutcome({version:1,kind:'photometry-v1',project:'local',revision:1,
    record:trial.id,recordVersion:trial.version,at:trial.at,distanceA:setup.a.distance,distanceB:setup.b.distance,
    luminosityA:setup.a.luminosity,luminosityB:setup.b.luminosity,background:setup.background,subtract:setup.subtract,signalA:a,signalB:b})==='controlled'&&
    trial.prediction.trim()&&trial.conclusion.trim()){
    return {records:[trial.id],values:[a,b,a/b]};
   }
  }
 }
 if(track==='engineering'&&isSpatial(value)){
  return findPair(value.experiments??[],(a,b)=>{
   const belt=a.tracks.belt;
   if(!belt||belt!==b.tracks.belt||a.endTick!==b.endTick||a.gravity!==b.gravity||!matches(a.tracks,b.tracks)||!matches(a.program,b.program)||
      !a.prediction.trim()||!b.prediction.trim()||!a.notes.trim()||!b.notes.trim())return null;
   const source=a.scene.find(n=>n.id===belt),changed=b.scene.find(n=>n.id===belt);
   if(!source||!changed||source.speed===changed.speed||!matches(a.scene,b.scene.map(n=>n.id===belt?{...n,speed:source.speed}:n)))return null;
   const first=a.samples.at(-1),second=b.samples.at(-1);
   if(!first||!second||first[0]!==a.endTick||second[0]!==b.endTick||first[1]===second[1])return null;
   return {records:[a.id,b.id],values:[first[1],second[1],a.endTick]};
  });
 }
 if(track==='intelligence'&&isIntelligence(value)){
  return findPair((value.studySnapshots??[]).map((snapshot,i)=>({snapshot,i})),(a,b)=>{
   const s=a.snapshot.settings,r=b.snapshot.settings,values=a.snapshot.values;
   if(s.kind!=='mean'||s.size>=values.length||s.seed===r.seed||!matches(values,b.snapshot.values)||
      !matches(s,{...r,seed:s.seed}))return null;
   const first=sampleStudy(values,s),second=sampleStudy(values,r);
   if(!first||!second)return null;
   return {records:['sample-'+(a.i+1),'sample-'+(b.i+1)],values:[first.point,second.point,first.full]};
  });
 }
 return null;
}
type Owner={open:()=>IndexedStore;isCurrent:()=>boolean;slot:string;document:string;kind:string;documentKey:string};
export async function readCommittedLabReport(owner:Owner,track:LabTrack,conclusion:string):Promise<LabTrackReport|null>{
 if(!Object.hasOwn(labTracks,track)||owner.kind!==labTracks[track].kind||!owner.isCurrent())return null;
 try{
  const reader=owner.open(),project=await reader.load(),revision=reader.revision;
  if(!owner.isCurrent()||!project||project.id!==owner.document||revision<1)return null;
  const measures=labTrackMeasurements(track,project.extensions?.[owner.documentKey]);
  if(!measures)return null;
  return readLabTrackReport({version:1,track,project:project.id,slot:owner.slot,revision,...measures,conclusion},track);
 }catch{return null;}
}
