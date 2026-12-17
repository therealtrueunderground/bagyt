import {stationParts,type Station,type StationPart,type StationPiece} from './astronomy-station-domain.ts'
import {isLibraryOrigin,studioComponents,type LibraryOrigin,type LibrarySelection} from './studio-components.ts'
import {stationProperties,studioAmount} from './studio-properties.ts'

export type StationPrototype=Omit<StationPiece,'id'|'origin'>
export const stationLibraryKey='bagyt-optical-station-components'
const shape=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype
export function isStationPrototype(value:unknown):value is StationPrototype{
 if(!shape(value)||Object.keys(value).length!==8||!stationParts.includes(value.kind as StationPart)||
  typeof value.name!=='string'||value.name.length>45||/[\u0000-\u001f\u007f-\u009f\uD800-\uDFFF]/u.test(value.name))return false
 return Object.entries(stationProperties).every(([key,spec])=>studioAmount(value[key],spec,'document'))
}
export const stationComponentLibrary=studioComponents('optical-station-part',isStationPrototype)
export function stationPrototype(piece:StationPiece):StationPrototype{
 const {kind,name,x,y,z,angle,tilt,roll}=piece
 return {kind,name,x,y,z,angle,tilt,roll}
}
export function stationPartOrigin(kind:StationPart):LibraryOrigin{
 return {id:'stock:'+kind,revision:1}
}
export function stationApplyParts(s:Station,parts:readonly LibrarySelection<StationPrototype>[],
 createId:()=>string=()=>crypto.randomUUID()):Station|null{
 if(!parts.length||s.objects.length+parts.length>30)return null
 const used=new Set(s.objects.map(p=>p.id)),added:StationPiece[]=[]
 for(const {payload,origin} of parts){
  if(!isStationPrototype(payload)||!isLibraryOrigin(origin)||
    (origin.id.startsWith('stock:')&&(origin.id!=='stock:'+payload.kind||origin.revision!==1)))return null
  const id=createId()
  if(!/^[a-z0-9-]{1,65}$/.test(id)||used.has(id))return null
  used.add(id)
  added.push({...payload,id,origin:Object.freeze({id:origin.id,revision:origin.revision})})
 }
 const setup={...s.setup}
 for(const p of added){
  if(p.kind==='sample')setup.sample=p.id
  if(p.kind==='optics')setup.optic=p.id
 }
 return {...s,setup,objects:[...s.objects,...added]}
}
