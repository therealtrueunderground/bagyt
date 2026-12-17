import {LEGACY_KITS,OFFICIAL_KITS,packageKey,type CommunityPackage,type InstalledPackage} from './community-schema.ts'
import type {Part} from './lab-system-model.ts'

type RecoveryMode='available'|'disabled'|'built-in'|'wrong-version'|'file-needed'|'component-missing'
type Reference=Pick<Part,'id'|'kind'> & {component:string}
export type CommunityDependency=Readonly<{
 key:string;id:string;version:string;nodes:readonly Reference[];mode:RecoveryMode;
 manifest?:CommunityPackage;otherVersions:readonly string[]
}>
const builtIns=new Map([...OFFICIAL_KITS,...LEGACY_KITS].map(manifest=>[packageKey(manifest),manifest]))

/** A compatible package must satisfy every referenced kind in its exact
 * revision. A similarly named kit, a newer release or a partial catalogue
 * match cannot silently stand in for the missing dependencies. */
export function communityDependencies(parts:readonly Pick<Part,'id'|'kind'|'kit'>[],installed:readonly InstalledPackage[]):CommunityDependency[]{
 const grouped=new Map<string,{id:string;version:string;nodes:Reference[]}>()
 const entries=new Map(installed.map(entry=>[packageKey(entry.manifest),entry]))
 for(const node of parts){
  if(!node.kit)continue
  const {packageId:id,version,componentId:component}=node.kit,key=packageKey({id,version})
  let row=grouped.get(key)
  if(!row){row={id,version,nodes:[]};grouped.set(key,row)}
  row.nodes.push({id:node.id,kind:node.kind,component})
 }
 return Array.from(grouped,([key,row])=>{
  const entry=entries.get(key),manifest=entry?.manifest??builtIns.get(key)
  const otherVersions=installed.filter(r=>r.manifest.id===row.id&&r.manifest.version!==row.version).map(r=>r.manifest.version)
  const mode:RecoveryMode=manifest?
    row.nodes.some(node=>!manifest.components.some(c=>c.componentId===node.component&&c.primitive===node.kind))?'component-missing':
    entry?(entry.enabled?'available':'disabled'):'built-in':
    otherVersions.length?'wrong-version':'file-needed'
  return {...row,key,mode,otherVersions,...(manifest&&(mode==='built-in'||mode==='disabled')?{manifest}:{})}
 })
}
