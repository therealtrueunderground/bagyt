import {engineeringProperties,studioAmount} from './studio-properties.ts'

export const mountFaces=['+X','-X','+Y','-Y','+Z','-Z'] as const
export const mountProfiles=['support','edge'] as const
export const mountRoles=['pin','seat'] as const
export const maximumAuthoredMounts=8
export type MountFace=typeof mountFaces[number]
export type AuthoredMount=Readonly<{
 id:string;name:string;face:MountFace;profile:typeof mountProfiles[number];role:typeof mountRoles[number];
 /** Fractions of the full part dimensions, from the nominal face centre. */
 u:number;v:number;
}>
export type MechanicalMounts=Readonly<{version:1;ports:readonly AuthoredMount[]}>
/** An authored pair for observation and deliberate re-alignment, not a physics joint. */
export type MechanicalPair=Readonly<{version:1;source:string;target:string|null;destination:string;label:string}>
// The first release supports nominal planar faces, not arbitrary mesh surface
// picks, round surfaces, simulation joints or physical fabrication tolerances.
export const canAuthorMounts=(kind:unknown)=>kind==='box'||kind==='plane'||kind==='support'||kind==='conveyor'||kind==='obstacle'
const record=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype
const exact=(o:object,keys:readonly string[])=>Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k))
const name=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=42&&v.trim()===v&&
 !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\uD800-\uDFFF]/u.test(v)
const stableId=/^mount-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
const portId=(v:unknown)=>typeof v==='string'&&(['top','base','edge','end'].includes(v)||stableId.test(v))
export function isMechanicalPair(v:unknown):v is MechanicalPair{
 return record(v)&&exact(v,['version','source','target','destination','label'])&&v.version===1&&
  portId(v.source)&&portId(v.destination)&&(v.target===null||typeof v.target==='string'&&/^[a-zA-Z0-9_-]{1,96}$/.test(v.target))&&
  typeof v.label==='string'&&v.label.length<=80&&!/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\uD800-\uDFFF]/u.test(v.label)
}
const pointKeys=['id','name','face','profile','role','u','v']
export function isAuthoredMount(v:unknown):v is AuthoredMount {
 return record(v)&&exact(v,pointKeys)&&typeof v.id==='string'&&stableId.test(v.id)&&name(v.name)&&
  mountFaces.some(f=>f===v.face)&&mountProfiles.some(p=>p===v.profile)&&mountRoles.some(r=>r===v.role)&&
  studioAmount(v.u,engineeringProperties.mountOffset)&&studioAmount(v.v,engineeringProperties.mountOffset)
}
export function isMechanicalMounts(v:unknown):v is MechanicalMounts{
 if(!record(v)||!exact(v,['version','ports'])||v.version!==1||!Array.isArray(v.ports)||v.ports.length>maximumAuthoredMounts)return false
 const ids=new Set<string>(),names=new Set<string>()
 for(const p of v.ports){
  if(!isAuthoredMount(p)||ids.has(p.id))return false
  const label=p.name.normalize('NFKC').toLowerCase()
  if(names.has(label))return false
  ids.add(p.id);names.add(label)
 }
 return true
}
export function mountAxes(face:MountFace){
 const axis=face.endsWith('X')?0:face.endsWith('Y')?1:2
 const tangent=axis===0?[1,2] as const:axis===1?[0,2] as const:[0,1] as const
 return {axis,sign:face.startsWith('+')?1:-1,tangent}
}
