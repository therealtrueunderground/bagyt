import {useEffect,useRef,useState} from 'react'
import {createStudioDocument,type StudioHistory,type StudioWriteIntent} from './studio-document-core'
import {readDrafts,removeExact,stillCurrent,writeDraft,type DraftEntry,type DraftTool} from './local-draft-store'

export type StudioDraftPrompt<T>={
 entries:readonly DraftEntry<T>[];failed:boolean;issue:'unavailable'|'unsupported'|null
 matches:(entry:DraftEntry<T>)=>boolean
 resolve:(entry:DraftEntry<T>,operation:'restore'|'discard'|'copy')=>T|undefined
}
const equal=(a:unknown,b:unknown)=>a===b||JSON.stringify(a)===JSON.stringify(b)

/** One project lifetime. Use a React key scoped to shelf slot + document ID.
 * A changed optimistic "initial" after save must never replace a newer draft. */
export function useStudioDocument<T>(initial:T,validate:(v:unknown)=>v is T,services:{
 persist:(value:T,ack:()=>void)=>boolean
 dirty:(dirty:boolean)=>void
 onChange?:(h:StudioHistory<T>)=>void
 history?:{steps:number;chars:number}
 carry?:(entry:T,live:T)=>T
 recovery?:{slot:string;tool:DraftTool}
 unloadedWarning?:boolean
}){
 const svc=useRef(services);svc.current=services
 const manager=useRef<ReturnType<typeof createStudioDocument<T>>|null>(null)
 if(!manager.current)manager.current=createStudioDocument(initial,validate,services.history,services.carry)
 const mounted=useRef(false)
 const [state,setState]=useState(()=>manager.current!.snapshot())
 const [recoverable,setRecoverable]=useState(read),[failed,setFailed]=useState(false)
 const held=useRef<DraftEntry<T>|null>(null)
 const pending=recoverable.entries.length>0
 function read(){
  const r=svc.current.recovery
  return r?readDrafts(r.slot,r.tool,validate):{entries:[],issue:null}
 }
 function apply(reconcile=true){
  const value=manager.current!.snapshot()
  if(mounted.current)setState(value)
  svc.current.dirty(value.dirty)
  const r=svc.current.recovery
  if(reconcile&&r&&mounted.current){
   if(value.dirty){
    const next=writeDraft(r.slot,r.tool,validate,{base:value.committed,value:value.value},held.current)
    if(next)held.current=next
    setFailed(!next)
   }else if(held.current){
    const removed=removeExact(held.current)
    if(removed)held.current=null
    setFailed(!removed)
   }
  }
  return value
 }
 useEffect(()=>{
  mounted.current=true
  function close(e:BeforeUnloadEvent){
   if(svc.current.unloadedWarning!==false&&manager.current!.snapshot().dirty){e.preventDefault();e.returnValue=true}
  }
  window.addEventListener('beforeunload',close)
  return ()=>{mounted.current=false;window.removeEventListener('beforeunload',close)}
 },[])
 function write(next:T,history:StudioWriteIntent=true){
  if(pending||!manager.current!.write(next,history))return false
  const h=apply();svc.current.onChange?.(h)
  return true
 }
 function undo(redo=false){
  if(pending||!manager.current!.undo(redo))return false
  const h=apply();svc.current.onChange?.(h)
  return true
 }
 function save(value?:T,ack?:()=>void){
  if(pending)return false
  if(value!==undefined)write(value,false)
  const ticket=manager.current!.stage(),receipt=held.current
  return svc.current.persist(ticket.value,()=>{
   if(!manager.current!.acknowledge(ticket))return
   // Acknowledgement removes only the draft submitted with this write.
   // Any later edit is re-based on the newly committed version.
   const removed=!receipt||removeExact(receipt)
   if(removed&&held.current===receipt)held.current=null
   if(!mounted.current)return
   apply()
   if(!removed)setFailed(true)
   ack?.()
  })
 }
 const matches=(entry:DraftEntry<T>)=>equal(entry.base,manager.current!.snapshot().committed)
 function resolve(entry:DraftEntry<T>,operation:'restore'|'discard'|'copy'):T|undefined{
  if(!recoverable.entries.includes(entry))return
  if(!stillCurrent(entry)){setRecoverable(read());setFailed(true);return}
  if(operation==='copy')return entry.value
  if(operation==='discard'){
   const done=removeExact(entry)
   setRecoverable(read());setFailed(!done);return
  }
  if(!matches(entry))return
  held.current=entry
  setRecoverable({...recoverable,entries:[]})
  setFailed(false)
  manager.current!.write(entry.value,false)
  const h=apply(false)
  svc.current.onChange?.(h)
  return h.value
 }
 const recovery:StudioDraftPrompt<T>={entries:recoverable.entries,issue:recoverable.issue,failed,matches,resolve}
 return {state,write,undo,save,recovery,pending,finishGroup:()=>manager.current!.finishGroup(),
  value:()=>manager.current!.value(),current:()=>manager.current!.snapshot()}
}
