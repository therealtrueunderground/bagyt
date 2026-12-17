import {decodePractice,decodePracticeShelf,newPractice,type PracticeDraft,type PracticeSnapshot} from './knowledge-activity'
import type {ActivityId} from './knowledge-network'

export const notebookActivities=['source-trace','fair-route','poster-lab'] as const satisfies readonly ActivityId[]
export type NotebookPage={draft:PracticeDraft;snapshots:PracticeSnapshot[];copiedLegacy:boolean}
export type KnowledgeNotebook={version:1;active:ActivityId;pages:Record<ActivityId,NotebookPage>}
export function emptyKnowledgeNotebook(active:ActivityId='source-trace'):KnowledgeNotebook{
 const page=(id:ActivityId):NotebookPage=>({draft:newPractice(id),snapshots:[],copiedLegacy:false})
 return {version:1,active,pages:{'source-trace':page('source-trace'),'fair-route':page('fair-route'),'poster-lab':page('poster-lab')}}
}
export function isKnowledgeNotebook(value:unknown):value is KnowledgeNotebook{
 if(!value||typeof value!=='object')return false
 try{
  const v=value as KnowledgeNotebook
  return v.version===1&&notebookActivities.includes(v.active)&&notebookActivities.every(id=>{
   const p=v.pages?.[id]
   return p&&typeof p.copiedLegacy==='boolean'&&Array.isArray(p.snapshots)&&p.snapshots.length<=8&&
    decodePractice(p.draft).kind===id&&decodePracticeShelf(JSON.stringify(p.snapshots),id).length===p.snapshots.length
  })
 }catch{return false}
}
export function readPreviousNotebook(id:ActivityId,store:Pick<Storage,'getItem'>){
 let draft:PracticeDraft|null=null,snapshots:PracticeSnapshot[]=[]
 let damaged=false
 const key='bagyt.knowledge.v1.'+id
 try{
  const raw=store.getItem(key+'.draft')
  if(raw!==null){const decoded=decodePractice(JSON.parse(raw));if(decoded.kind!==id)throw Error('FORMAT');draft=decoded}
 }catch{damaged=true}
 try{snapshots=decodePracticeShelf(store.getItem(key+'.shelf'),id)}catch{damaged=true}
 return {draft,snapshots,damaged}
}
export function copyPreviousNotebook(id:ActivityId,page:NotebookPage,old:ReturnType<typeof readPreviousNotebook>):NotebookPage|null{
 if(page.copiedLegacy||(!old.draft&&!old.snapshots.length))return null
 const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b)
 const pristine=equal(page.draft,newPractice(id))
 // Do not replace an authored working copy, or silently truncate/overwrite a journal.
 const snapshots=[...page.snapshots]
 for(const row of old.snapshots){
  const existing=snapshots.find(x=>x.id===row.id)
  if(existing&&!equal(existing,row))return null
  if(!existing)snapshots.push(row)
 }
 if(old.draft&&!pristine&&!equal(page.draft,old.draft))return null
 if(snapshots.length>8)return null
 return structuredClone({draft:old.draft??page.draft,snapshots,copiedLegacy:true})
}
