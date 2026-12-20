import {studioVirtualSignal} from './studio-properties.ts'
import {freezeDocumentData} from './studio-document-core.ts'
import type {LibraryOrigin} from './studio-component-origin.ts'
export {isLibraryOrigin,type LibraryOrigin} from './studio-component-origin.ts'

export type ComponentPort=Readonly<{id:string;direction:'input'|'output';signal:'boolean';description?:string}>
export type LibrarySelection<T>=Readonly<{payload:T;origin:LibraryOrigin;title:string}>
export type StudioComponent<T>=Readonly<{
 schema:1;kind:string;id:string;revision:number;title:string;description:string
 author:'local';license:'unspecified-local';ports:readonly ComponentPort[];dependencies:readonly string[];payload:T
}>
export type ComponentCatalog<T>=Readonly<{
 entries:readonly StudioComponent<T>[];disabled:readonly string[]
} & ({version:1;disabledRefs?:never}|{version:2;disabledRefs:readonly string[]})>
type Validate<T>=(value:unknown)=>value is T
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype
const safeText=(v:unknown,max:number):v is string=>typeof v==='string'&&v.length<=max&&!/[\u0000-\u001f\u007f-\u009f\uD800-\uDFFF]/u.test(v)
const key=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,96}$/.test(v)
const symbol=(v:unknown):v is string=>typeof v==='string'&&studioVirtualSignal.test(v)
const revisionKey=(v:unknown):v is string=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,96}@[1-9][0-9]{0,3}$/.test(v)
const exact=(x:object,k:string[])=>Object.keys(x).every(name=>k.includes(name))&&k.every(name=>Object.hasOwn(x,name))
const portKeys=['id','direction','signal','description']
const maxChars=1_048_576
const budget=(text:string)=>{if(text.length>maxChars||new TextEncoder().encode(text).length>maxChars)throw new TypeError('component-budget');return text}
export const componentRef=(c:{id:string;revision:number})=>c.id+'@'+c.revision
export function studioComponents<T>(kind:string,valid:Validate<T>,legacy?:(o:Record<string,unknown>)=>T|null,
 rules:{metadata?:(entry:StudioComponent<T>)=>boolean;dependency?:(entry:T,required:T)=>boolean}={}){
 const ownedDefinitions=new WeakSet<object>()
 const ownedCatalogs=new WeakSet<object>()
 type Availability='ready'|'disabled'|'missing'
 const availability=new WeakMap<ComponentCatalog<T>,Map<string,Availability>>()
 function ownCatalog(entries:readonly StudioComponent<T>[],disabled:readonly string[],disabledRefs?:readonly string[]):ComponentCatalog<T>{
  const catalog=disabledRefs===undefined?freezeDocumentData({version:1 as const,entries,disabled}):
   freezeDocumentData({version:2 as const,entries,disabled,disabledRefs})
  ownedCatalogs.add(catalog)
  return catalog
 }
 function definition(value:unknown):StudioComponent<T>{
  if(record(value)&&ownedDefinitions.has(value))return value as StudioComponent<T>
  if(!record(value)||!exact(value,['schema','kind','id','revision','title','description','author','license','ports','dependencies','payload'])||
     value.schema!==1||value.kind!==kind||!key(value.id)||!Number.isSafeInteger(value.revision)||
     (value.revision as number)<1||(value.revision as number)>9999||!safeText(value.title,80)||!value.title.trim()||
     !safeText(value.description,350)||value.author!=='local'||value.license!=='unspecified-local'||
     !Array.isArray(value.ports)||value.ports.length>64||
     !value.ports.every(p=>record(p)&&Object.keys(p).every(k=>portKeys.includes(k))&&symbol(p.id)&&
        (p.direction==='input'||p.direction==='output')&&p.signal==='boolean'&&(p.description===undefined||safeText(p.description,120)))||
     !Array.isArray(value.dependencies)||value.dependencies.length>12||
     !value.dependencies.every(revisionKey)||
     !valid(value.payload))throw new TypeError('component-format')
  const ports=value.ports as ComponentPort[], dependencies=value.dependencies as string[]
  if(new Set(ports.map(p=>p.direction+':'+p.id)).size!==ports.length||
     new Set(dependencies).size!==dependencies.length)throw new TypeError('component-duplicate-port')
  // The caller may keep and edit its working scene, port list, or dependency
  // array. Only the validated immutable copy is a component revision.
  let bytes:string
  try{bytes=JSON.stringify(value)}catch{throw new TypeError('component-format')}
  budget(bytes)
  let owned:StudioComponent<T>
  try{owned=freezeDocumentData(structuredClone(value)) as StudioComponent<T>}
  catch{throw new TypeError('component-format')}
  if(!valid(owned.payload)||rules.metadata&&!rules.metadata(owned))throw new TypeError('component-format')
  ownedDefinitions.add(owned)
  return owned
 }
 function define(id:string,revision:number,title:string,payload:T,metadata:{description?:string;ports?:readonly ComponentPort[];dependencies?:readonly string[]}={}){
  return definition({schema:1,kind,id,revision,title,description:metadata.description??'',author:'local',
   license:'unspecified-local',ports:metadata.ports??[],dependencies:metadata.dependencies??[],payload})
 }
 function cleaned(raw:unknown):ComponentCatalog<T>{
  if(record(raw)&&ownedCatalogs.has(raw))return raw as ComponentCatalog<T>
  if(!record(raw)||(raw.version!==1&&raw.version!==2)||!Array.isArray(raw.entries)||raw.entries.length>64||
     !(raw.disabled===undefined||Array.isArray(raw.disabled)&&raw.disabled.every(key))||
     Object.keys(raw).some(k=>!['version','entries','disabled',...(raw.version===2?['disabledRefs']:[])].includes(k))||
     (raw.version===2&&(!Array.isArray(raw.disabledRefs)||!raw.disabledRefs.every(revisionKey))))
   throw new TypeError('component-catalog')
  const entries=raw.entries.map((v:unknown)=>{
   if(record(v)&&v.schema===undefined&&legacy){
    const data=legacy(v)
    if(data!==null&&key(v.id)&&safeText(v.title,80))return define(v.id,1,v.title,data)
   }
   return definition(v)
  })
  const ids=new Set(entries.map(componentRef))
  if(ids.size!==entries.length)throw new TypeError('component-duplicate')
  const disabled=[...((raw.disabled??[]) as string[])]
  if(disabled.length>64||new Set(disabled).size!==disabled.length||disabled.some(id=>!entries.some(c=>c.id===id)))throw new TypeError('component-disabled')
  const lookup=new Map(entries.map(e=>[componentRef(e),e]))
  const disabledRefs=raw.version===2?[...(raw.disabledRefs as string[])]:undefined
  if(disabledRefs&&(disabledRefs.length>64||new Set(disabledRefs).size!==disabledRefs.length||
    disabledRefs.some(ref=>!ids.has(ref)||disabled.includes(lookup.get(ref)!.id))))throw new TypeError('component-disabled')
  // Missing dependencies may be restored by a subsequent import; cycles may not.
  const complete=new Set<string>()
  function visit(ref:string,ancestors=new Set<string>()){
   if(ancestors.has(ref))throw new TypeError('component-cycle')
   if(complete.has(ref))return
   ancestors.add(ref)
   for(const d of lookup.get(ref)?.dependencies??[])visit(d,ancestors)
   ancestors.delete(ref);complete.add(ref)
  }
  for(const id of ids)visit(id)
  return ownCatalog(entries,disabled,disabledRefs)
 }
 function state(c:StudioComponent<T>,catalog:ComponentCatalog<T>){
  const checked=cleaned(catalog)
  const states=availability.get(checked)??new Map<string,Availability>()
  availability.set(checked,states)
  const byRef=new Map(checked.entries.map(entry=>[componentRef(entry),entry]))
  function check(entry:StudioComponent<T>):Availability{
   const ref=componentRef(entry),registered=byRef.get(ref)===entry
   const known=registered?states.get(ref):undefined
   if(known)return known
   const value=checked.disabled.includes(entry.id)||checked.disabledRefs?.includes(ref)?'disabled':
    entry.dependencies.some(d=>{
     const dependency=byRef.get(d)
     return !dependency||rules.dependency&&!rules.dependency(entry.payload,dependency.payload)||check(dependency)!=='ready'
    })?'missing':'ready'
   if(registered)states.set(ref,value)
   return value
  }
  return check(definition(c))
 }
 function read(raw:string|null){return raw===null?ownCatalog([],[]):cleaned(JSON.parse(budget(raw)))}
 function write(value:ComponentCatalog<T>){return budget(JSON.stringify(cleaned(value)))}
 function append(catalog:ComponentCatalog<T>,c:StudioComponent<T>){
  const checked=cleaned(catalog),next=definition(c),before=checked.entries.find(e=>componentRef(e)===componentRef(next))
  if(before){
   if(JSON.stringify(before)!==JSON.stringify(next))throw new TypeError('component-conflict')
   return checked
  }
  return cleaned({...checked,entries:[...checked.entries,next]})
 }
 function enable(catalog:ComponentCatalog<T>,id:string,enabled:boolean){
  const checked=cleaned(catalog),family=checked.entries.filter(e=>e.id===id).map(componentRef)
  if(!family.length)throw new TypeError('component-missing')
  const disabled=enabled?checked.disabled.filter(x=>x!==id):[...new Set([...checked.disabled,id])]
  const disabledRefs=checked.disabledRefs?.filter(ref=>!family.includes(ref))
  return cleaned({...checked,disabled,...(disabledRefs?{disabledRefs}:{})})
 }
 /** Split a pre-existing family-wide setting on an explicit per-revision
  * action. Other versions retain their prior availability, and their
  * definitions and existing instances are untouched. */
 function enableRevision(catalog:ComponentCatalog<T>,ref:string,enabled:boolean){
  const checked=cleaned(catalog),target=checked.entries.find(e=>componentRef(e)===ref)
  if(!target)throw new TypeError('component-missing')
  const disabled=new Set(checked.disabledRefs)
  if(checked.disabled.includes(target.id)){
   for(const item of checked.entries)if(item.id===target.id)disabled.add(componentRef(item))
  }
  if(enabled)disabled.delete(ref)
  else disabled.add(ref)
  return cleaned({version:2,entries:checked.entries,disabled:checked.disabled.filter(id=>id!==target.id),
   disabledRefs:checked.entries.map(componentRef).filter(key=>disabled.has(key))})
 }
 function importFile(raw:string){return definition(JSON.parse(budget(raw)))}
 function exportFile(c:StudioComponent<T>){return budget(JSON.stringify(definition(c)))}
 return {read,write,define,append,enable,enableRevision,state,importFile,exportFile}
}

