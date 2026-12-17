import {matchesObservation,observationSheet,type ObservationSheet} from './studio-observation.ts'
import {isLibraryOrigin,type LibraryOrigin} from './studio-components.ts'
import {stationProperties,studioAmount} from './studio-properties.ts'
export type StationPart='bench'|'optics'|'sample'|'panel'|'screen'
export type StationPiece={id:string;kind:StationPart;name:string;x:number;y:number;z:number;angle:number;tilt:number;roll:number;origin?:LibraryOrigin}
export type StationFilter='red'|'green'|'blue'
export type StationReadout={status:'empty'|'unpowered'|'shade'|'distance'|'weak'|'clear';signal:number;quality:number;shadow:boolean;distance:number}
type Setup={angle:number;filter:StationFilter;exposure:number;optic:string;sample:string}
export type StationReading={evidence?:ObservationSheet;id:string;at:string;objects:StationPiece[];setup:Setup;observation:StationReadout;conclusion:string;prediction:string}
export type Station={version:1;objects:StationPiece[];setup:Setup;journal:StationReading[];prediction:string;conclusion:string}
export const stationParts:StationPart[]=['bench','optics','sample','panel','screen']
export const stationFilters:StationFilter[]=['red','green','blue']
const scale=[-.35,0,.45] as const
const object=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null&&Object.getPrototypeOf(v)===Object.prototype
const num=(v:unknown,a:number,b:number):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=a&&v<=b
const id=(v:unknown):v is string=>typeof v==='string'&&/^[a-z0-9-]{1,65}$/.test(v)
const note=(v:unknown,limit:number):v is string=>typeof v==='string'&&v.length<=limit&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\uD800-\uDFFF]/u.test(v)
const utc=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v
function validPiece(v:unknown):v is StationPiece{
 return object(v)&&id(v.id)&&stationParts.includes(v.kind as StationPart)&&note(v.name,45)&&
  Object.entries(stationProperties).every(([key,spec])=>studioAmount(v[key],spec,'document'))&&
  (v.origin===undefined||isLibraryOrigin(v.origin)&&
   (!v.origin.id.startsWith('stock:')||v.origin.id==='stock:'+v.kind&&v.origin.revision===1))
}
function pieces(v:unknown):v is StationPiece[]{
 return Array.isArray(v)&&v.length<=30&&v.every(validPiece)&&new Set(v.map(n=>n.id)).size===v.length
}
function validSetup(v:unknown,objects:StationPiece[]):v is Setup{
 return object(v)&&studioAmount(v.angle,stationProperties.angle,'document')&&stationFilters.includes(v.filter as StationFilter)
  &&num(v.exposure,1,8)&&Number.isInteger(v.exposure)&&
  (v.optic===''||objects.some(n=>n.kind==='optics'&&n.id===v.optic))&&
  (v.sample===''||objects.some(n=>n.kind==='sample'&&n.id===v.sample))
}
const positiveCos=(angle:number)=>Math.max(0,Math.cos(angle*Math.PI/180))
const facing=(p:StationPiece,a:number)=>positiveCos(p.angle-a)*positiveCos(p.tilt)
const round=(value:number)=>Math.round(value*100)/100
/** This models coloured chips in a fictional museum display using toy scores.
 * No apparatus moves during a trial. Angles describe lamps and static exhibits. */
export function measureStation(v:Pick<Station,'objects'|'setup'>):StationReadout{
 const p=v.setup,optic=v.objects.find(x=>x.kind==='optics'&&x.id===p.optic),sample=v.objects.find(x=>x.kind==='sample'&&x.id===p.sample)
 const fail=(status:StationReadout['status'],distance=0,shadow=false):StationReadout=>({status,distance,shadow,signal:0,quality:0})
 if(!sample||!optic)return fail('empty')
 const distance=Math.hypot(sample.x-optic.x,sample.y-optic.y,sample.z-optic.z)
 if(!v.objects.some(x=>x.kind==='panel'&&facing(x,p.angle)>.3))return fail('unpowered',round(distance))
 if(distance>4.2||distance<.15)return fail('distance',round(distance))
 const light=p.angle*Math.PI/180
 const coating=stationFilters.indexOf(p.filter)
 const shadow=v.objects.some(x=>{
  if(x.kind!=='screen'||Math.abs(x.y-sample.y)>.75)return false
  const dx=x.x-sample.x,dz=x.z-sample.z
  const width=.15+.75*Math.abs(Math.cos((x.angle-p.angle)*Math.PI/180))*positiveCos(x.roll)
  return dx*Math.cos(light)+dz*Math.sin(light)>.1 && Math.abs(-dx*Math.sin(light)+dz*Math.cos(light))<width
 })
 const direct=facing(sample,p.angle)
 if(shadow||direct<.07)return fail('shade',round(distance),true)
 const filter=[.90,.52,.25][coating]??0
 const yaw=facing(optic,p.angle) // orientation of the fixed polarising filter relative to the exhibit lamp
 const signal=round(Math.max(0,Math.min(100,filter*(.84+scale[coating]!*.12)*direct*(.45+.55*yaw)*p.exposure*31/(1+distance*.48))))
 const quality=round(Math.min(100,signal*(.9+Math.sqrt(p.exposure)*.16)))
 return {status:quality>=25?'clear':'weak',signal,quality,shadow:false,distance:round(distance)}
}
function stationSheet(e:StationReading){
 const s=e.setup,m=e.observation
 return observationSheet('astro-research','optical-station-v1',e.id,e.at,[
  ['lamp',s.angle,'°'],['filter',s.filter,''],['exposure',s.exposure,'step'],['objects',e.objects.length,'count'],
 ],[['signal',m.signal,'/100'],['quality',m.quality,'/100'],['distance',m.distance,'grid'],['status',m.status,'']])
}
function validReading(v:unknown):v is StationReading{
 if(!object(v)||!id(v.id)||!utc(v.at)||!pieces(v.objects)||!validSetup(v.setup,v.objects)||
  !note(v.prediction,360)||!v.prediction.trim()||!note(v.conclusion,480)||!v.conclusion.trim()||!object(v.observation))return false
 const m=measureStation({objects:v.objects,setup:v.setup}),old=v.observation
 return old.status===m.status&&old.signal===m.signal&&old.quality===m.quality&&old.shadow===m.shadow&&old.distance===m.distance&&
  (v.evidence===undefined||matchesObservation(v.evidence,stationSheet(v as StationReading)))
}
export function isStation(v:unknown):v is Station{
 return object(v)&&v.version===1&&pieces(v.objects)&&validSetup(v.setup,v.objects)&&note(v.prediction,360)&&note(v.conclusion,480)&&
  Array.isArray(v.journal)&&v.journal.length<=20&&v.journal.every(validReading)&&new Set(v.journal.map(n=>n.id)).size===v.journal.length
}
export const emptyStation=():Station=>({version:1,objects:[],setup:{angle:0,filter:'red',exposure:4,optic:'',sample:''},journal:[],prediction:'',conclusion:''})
export function stationPiece(kind:StationPart,idx:number):StationPiece{
 return {id:crypto.randomUUID(),kind,name:'',x:Math.min(9,Math.round(((idx%7)*.9-2.7)*10)/10),y:.55,z:Math.floor(idx/7)*1.1,angle:0,tilt:0,roll:0}
}
export function exampleStation():Station{
 const base=emptyStation()
 const p=(kind:StationPart,x:number,y:number,z:number):StationPiece=>({...stationPiece(kind,0),x,y,z})
 const optics=p('optics',-1.2,.9,0),sample=p('sample',.45,.95,0),panel=p('panel',-1.4,.6,1.55),screen=p('screen',1.4,.95,0)
 return {...base,objects:[p('bench',-.45,.25,0),optics,sample,panel,screen],setup:{...base.setup,optic:optics.id,sample:sample.id}}
}
export function snapshotStation(v:Station,prediction:string,conclusion:string,at=new Date().toISOString(),key=crypto.randomUUID()):Station{
 const setup={...v.setup},objects=v.objects.map(o=>Object.freeze({...o,...(o.origin?{origin:Object.freeze({...o.origin})}:{})}))
 const snapshot:StationReading={id:key,at,objects,setup,observation:measureStation({objects,setup}),prediction:prediction.trim(),conclusion:conclusion.trim()}
 if(v.journal.length>=20||v.journal.some(r=>r.id===key)||!validReading(snapshot))throw Error('station-observation')
 snapshot.evidence=stationSheet(snapshot)
 Object.freeze(setup);Object.freeze(objects);Object.freeze(snapshot.observation);Object.freeze(snapshot)
 return {...v,journal:[snapshot,...v.journal]}
}
