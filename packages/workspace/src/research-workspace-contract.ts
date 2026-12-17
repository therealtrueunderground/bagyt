import type {GuideContext} from './guide-core'
import type {StudioChromeProps} from './studio-chrome'
import type {ComponentType} from 'react'
import {studioUnits,type StudioScalar} from './studio-properties.ts'

export type ResearchWorkspaceProps<T> = {
 language:'ru'|'kk';complexity:'simple'|'advanced';initial:T;title:string
 chrome?:StudioChromeProps;saveStatus:string;saveBusy:boolean;slot?:string
 save:(value:T,ack:()=>void)=>boolean;setDirty:(dirty:boolean)=>void
 newProject:()=>void;openProjects:()=>void;settings:()=>void;openLegacy:()=>void;lesson?:()=>void;openLesson?:(id:string)=>void;entryTool?:'photometry'
 onExport:(value:T)=>string|null;onExportCommitted?:()=>string|null;onImport:()=>void;onContext?:(patch:Partial<GuideContext>)=>void
}
export type StudioToolProps<T>=ResearchWorkspaceProps<T>&{
 slot:string;sample:()=>void;rename:(title:string,ack:()=>void)=>boolean;saveAs:(title:string,value:T)=>void
 /** Optional focus on entry, never authority to change or load a document. */
 entryTab?:string
 /** Build-time identity, never taken from an imported document. */
 registration?:Pick<ModuleManifest,'id'|'version'>
}
export const modulePlatforms=['desktop','web','mobile'] as const
export const modulePermissions=['local-project','canvas','local-files'] as const
export const moduleCapabilities=['canvas-2d','scene-3d','physics','virtual-logic','measurement','comparison','journal','data'] as const
export type ModulePlatform=typeof modulePlatforms[number]
type Localized=Readonly<{ru:string;kk:string}>
export type ModuleProperty=Readonly<{
 label:Localized;kind:'number';numeric:StudioScalar
}|{label:Localized;kind:'boolean'}|{label:Localized;kind:'choice';choices:readonly string[]}>
type Dependency=Readonly<{id:string;version:number}>
export type ModuleManifest=Readonly<{
 schema:1;id:string;version:number;kernel:1;documentKey:string;formats:readonly number[];route:string
 workspace:StudioChromeProps['workspace']; title:Localized
 platforms:readonly ModulePlatform[];dependencies:readonly Dependency[];capabilities:readonly (typeof moduleCapabilities[number])[]
 properties:Readonly<Record<string,ModuleProperty>>;source:string;license:string
 permissions:readonly (typeof modulePermissions[number])[];verification:'bundled'|'unreviewed'
}>
export type ManifestIssue='format'|'compatibility'|'policy'|'collision'|'dependency'
type ManifestFailure={issue:ManifestIssue}
const moduleId=/^[a-z][a-z0-9-]{2,51}$/
const key=/^bagyt-[a-z0-9]+(?:-[a-z0-9]+)*-v[1-9][0-9]{0,2}$/
const route=/^studio\/[a-z0-9]+(?:[/-][a-z0-9]+)*$/
const propertyId=/^[a-z][a-z0-9]*(?:[.-][a-z0-9]+)*$/
const maxManifestBytes=24*1024
export const studioManifestLimit=maxManifestBytes
const plain=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype
const exact=(v:Record<string,unknown>,keys:readonly string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k))
const token=(v:unknown,re:RegExp)=>typeof v==='string'&&v.length<=96&&v===v.trim()&&re.test(v)
const text=(v:unknown,limit=120)=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=limit&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(v)
const bilingual=(v:unknown)=>plain(v)&&exact(v,['ru','kk'])&&text(v.ru)&&text(v.kk)
const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)
const revision=(v:unknown)=>finite(v)&&Number.isSafeInteger(v)&&v>=1&&v<=999
function list(v:unknown,limit:number,item:(x:unknown)=>boolean){
 return Array.isArray(v)&&v.length<=limit&&v.every(item)&&new Set(v).size===v.length
}
function numeric(v:unknown){
 if(!plain(v)||!Object.keys(v).every(k=>['unit','min','max','step','compatibleMin','compatibleMax'].includes(k))||
  typeof v.unit!=='string'||!Object.hasOwn(studioUnits,v.unit)||!finite(v.min)||!finite(v.max)||!finite(v.step)||
  v.min>=v.max||v.step<=0||v.step>v.max-v.min)return false
 return (v.compatibleMin===undefined||(finite(v.compatibleMin)&&v.compatibleMin<=v.min))&&
  (v.compatibleMax===undefined||(finite(v.compatibleMax)&&v.compatibleMax>=v.max))
}
function property(v:unknown){
 if(!plain(v)||!bilingual(v.label))return false
 if(v.kind==='number')return exact(v,['label','kind','numeric'])&&numeric(v.numeric)
 if(v.kind==='boolean')return exact(v,['label','kind'])
 if(v.kind==='choice')return exact(v,['label','kind','choices'])&&list(v.choices,16,x=>token(x,propertyId))&&(v.choices as unknown[]).length>=2
 return false
}
const includes=(options:readonly string[])=>(value:unknown)=>options.some(option=>option===value)
function dependency(v:unknown):v is Dependency{
 return plain(v)&&exact(v,['id','version'])&&token(v.id,moduleId)&&revision(v.version)
}
function manifestIssue(v:unknown,verification:ModuleManifest['verification']):ManifestIssue|null{
 if(!plain(v))return 'format'
 if(!revision(v.schema)||!revision(v.kernel))return 'format'
 if(v.schema!==1||v.kernel!==1)return 'compatibility'
 if(v.verification!==verification||!list(v.permissions,3,includes(modulePermissions))||
  (verification==='bundled'&&!(v.permissions as string[]).includes('local-project')))return 'policy'
 if(!exact(v,['schema','id','version','kernel','documentKey','formats','route','workspace','title',
  'platforms','dependencies','capabilities','properties','source','license','permissions','verification'])||
  !token(v.id,moduleId)||!revision(v.version)||!token(v.documentKey,key)||!token(v.route,route)||
  !includes(['space','engineering','intelligence','studio'])(v.workspace)||!bilingual(v.title)||
  !text(v.source)||!token(v.license,/^[a-zA-Z0-9][a-zA-Z0-9.+-]*$/)||
  !list(v.formats,6,revision)||!(v.formats as unknown[]).length||
  !list(v.platforms,3,includes(modulePlatforms))||!(v.platforms as unknown[]).length||
  !list(v.dependencies,12,dependency)||
  new Set((v.dependencies as Dependency[]).map(d=>d.id)).size!==(v.dependencies as Dependency[]).length||
  !list(v.capabilities,8,includes(moduleCapabilities))||!(v.capabilities as unknown[]).length||
  !plain(v.properties)||Object.keys(v.properties).length>32||
  !Object.entries(v.properties).every(([id,field])=>token(id,propertyId)&&property(field)))return 'format'
 return null
}
function snapshot(manifest:ModuleManifest):ModuleManifest{
 const copy=structuredClone(manifest)
 const freeze=(v:object)=>{
  Object.values(v).forEach(item=>{if(item&&typeof item==='object')freeze(item)})
  Object.freeze(v)
 }
 freeze(copy)
 return copy
}

/** Inspect a local declarative identity. Never install it, load its route,
 * grant permissions, or probe the source string. A valid file is not trusted. */
export function discoverStudioManifest(textValue:string,installed:Iterable<ModuleManifest>,platform:ModulePlatform):
 {manifest:ModuleManifest;issue?:never}|(ManifestFailure&{manifest?:never}){
 if(new TextEncoder().encode(textValue).length>maxManifestBytes)return {issue:'format'}
 let raw:unknown
 try{raw=JSON.parse(textValue.replace(/^\uFEFF/u,''))}catch{return {issue:'format'}}
 const issue=manifestIssue(raw,'unreviewed')
 if(issue)return {issue}
 const m=raw as ModuleManifest
 if(!m.platforms.includes(platform))return {issue:'compatibility'}
 const available=[...installed]
 if(available.some(x=>x.id===m.id||x.route===m.route||x.documentKey===m.documentKey))return {issue:'collision'}
 if(m.dependencies.some(d=>!available.some(x=>x.id===d.id&&x.version===d.version&&x.platforms.includes(platform))))return {issue:'dependency'}
 return {manifest:snapshot(m)}
}

/** Registration is build-time only. A portable manifest or project cannot
 * choose executable code. Keep document validation light, renderers lazy. */
export function studioModule<T>(manifest:ModuleManifest,draft:()=>T,validate:(unknownValue:unknown)=>unknownValue is T,load:()=>Promise<{default:ComponentType<StudioToolProps<T>>}>){
 const issue=manifestIssue(manifest,'bundled')
 if(issue)throw new Error('Unsupported studio module: '+manifest.id+' ('+issue+')')
 return {manifest:snapshot(manifest),draft,validate,load}
}
export function acceptModuleDefinitions<T extends { manifest:ModuleManifest }>(defs:readonly T[]):ReadonlyMap<string,T>{
 const ids=new Set<string>(),routes=new Set<string>(),keys=new Set<string>()
 for(const {manifest:m} of defs){
  const issue=manifestIssue(m,'bundled')
  if(issue||ids.has(m.id)||routes.has(m.route)||keys.has(m.documentKey))throw new Error('Unsupported studio module: '+m.id)
  ids.add(m.id);routes.add(m.route);keys.add(m.documentKey)
 }
 const map=new Map(defs.map(d=>[d.manifest.id,d]))
 for(const {manifest:m} of defs)
  if(m.dependencies.some(d=>{
   const installed=map.get(d.id)?.manifest
   return !installed||installed.version!==d.version||m.platforms.some(platform=>!installed.platforms.includes(platform))
  }))throw new Error('Unavailable studio module dependency: '+m.id)
 const done=new Set<string>()
 function walk(id:string,active=new Set<string>()){
  if(active.has(id))throw new Error('Circular studio module dependency: '+id)
  if(done.has(id))return
  active.add(id)
  for(const child of map.get(id)!.manifest.dependencies)walk(child.id,active)
  active.delete(id);done.add(id)
 }
 for(const id of ids)walk(id)
 return map
}
