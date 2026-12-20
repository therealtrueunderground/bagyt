/** Studio document history. Commands publish one validated document, never
 * program instructions. Measurements and viewport previews don't own it. */
export type StudioWrite<T> = {readonly serial:number;readonly value:T;readonly fingerprint:string}
export type StudioHistory<T> = {
 readonly value:T;readonly old:readonly T[];readonly next:readonly T[];readonly dirty:boolean
 readonly committed:T
}
export type StudioWriteIntent=boolean|string
type Validate<T>=(value:unknown)=>value is T
type Entry<T>={value:T;fingerprint:string}

// Called only on a value already owned by the caller (fresh clone or parsed bytes).
// Studio documents contain JSON records, not mutable Maps, Dates or typed buffers.
export function freezeDocumentData<T>(value:T):T{
 if(value!==null&&typeof value==='object'&&!Object.isFrozen(value)){
  if(!Array.isArray(value)&&Object.getPrototypeOf(value)!==Object.prototype&&Object.getPrototypeOf(value)!==null)
   throw new TypeError('studio-document-json')
  Object.freeze(value)
  Object.values(value).forEach(freezeDocumentData)
 }
 return value
}
const clampHistory=(history:Entry<unknown>[],max:number,bytes:number)=>{
 let used=history.reduce((size,a)=>size+a.fingerprint.length,0)
 while(history.length>max || (history.length>1&&used>bytes))used-=history.shift()!.fingerprint.length
}
export function createStudioDocument<T>(initial:T,valid:Validate<T>,limits={steps:64,chars:6*1024*1024},carry?:(entry:T,live:T)=>T){
 const owned=new WeakSet<object>()
 const pending=new WeakSet<object>()
 function take(value:unknown):unknown{
  if(value===null||typeof value!=='object'||owned.has(value))return value
  if(pending.has(value))throw new TypeError('studio-document-json')
  if(!Array.isArray(value)&&Object.getPrototypeOf(value)!==Object.prototype&&Object.getPrototypeOf(value)!==null)
   throw new TypeError('studio-document-json')
  pending.add(value)
  try{
   const copy=Array.isArray(value)?value.map(take):Object.fromEntries(Object.entries(value).map(([k,v])=>[k,take(v)]))
   owned.add(copy)
   return Object.freeze(copy)
  }finally{pending.delete(value)}
 }
 function entry(value:T):Entry<T>{
  // Share only already-owned read-only subtrees, never a caller's original
  // object. Sparse scene edits must not invalidate every render feature.
  const snapshot=take(value)
  if(!valid(snapshot))throw new TypeError('studio-document-invalid')
  const fingerprint=JSON.stringify(snapshot)
  if(fingerprint===undefined)throw new TypeError('studio-document-json')
  return {value:snapshot,fingerprint}
 }
 let present=entry(initial),committed=present
 const receipts=new WeakMap<StudioWrite<T>,Entry<T>>()
 let serial=0, accepted=0, group:string|undefined
 const old:Entry<T>[] = [], next:Entry<T>[]=[]
 const snapshot=():StudioHistory<T>=>({value:present.value,old:old.map(a=>a.value),next:next.map(a=>a.value),
   dirty:present.fingerprint!==committed.fingerprint,committed:committed.value})
 return {
  snapshot,
  value:()=>present.value,
  // A control may preview successive valid values during one gesture. One
  // Undo restores the value from before that gesture, not every pointer move.
  write(value:T,intent:StudioWriteIntent=true){
   const step=entry(value)
   if(step.fingerprint===present.fingerprint)return false
   if(intent===false)group=undefined
   else{
    if(typeof intent==='string'&&group===intent){
     if(old.at(-1)?.fingerprint===step.fingerprint){old.pop();group=undefined}
    }else{
     old.push(present);clampHistory(old,limits.steps,limits.chars)
     group=typeof intent==='string'&&old.length>0?intent:undefined
    }
    next.length=0
   }
   present=step;return true
  },
  finishGroup(){group=undefined},
  undo(redo=false){
   group=undefined
   const step=redo?next[0]:old.at(-1)
   if(!step)return false
   const restored=carry?entry(carry(step.value,present.value)):step
   if(redo){next.shift();old.push(present);clampHistory(old,limits.steps,limits.chars)}
   else {old.pop();next.unshift(present)}
   present=restored;return true
  },
  stage():StudioWrite<T>{
   group=undefined
   const ticket=Object.freeze({serial:++serial,value:present.value,fingerprint:present.fingerprint})
   receipts.set(ticket,present)
   return ticket
  },
  acknowledge(write:StudioWrite<T>){
   const entry=receipts.get(write)
   if(!entry||write.serial<=accepted)return false
   // Only a receipt issued here acknowledges that exact revision, not later edits.
   receipts.delete(write);accepted=write.serial;committed=entry
   return true
  },
 }
}

