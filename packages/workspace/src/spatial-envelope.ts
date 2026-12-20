import {engineeringProperties as prop,studioAmount,studioOptionalVirtualSignal,type StudioScalar} from './studio-properties.ts'
import {decodeSpatialProgram,type SpatialProgram} from './spatial-logic.ts'
import {isSpatialTrials,type SpatialTrial} from './spatial-experiments.ts'
import {canAuthorMounts,isMechanicalMounts,isMechanicalPair,type MechanicalMounts,type MechanicalPair} from './mechanical-port-definition.ts'
import {isSpatialAssetRecord,type SpatialAssetRecord} from './spatial-asset-record.ts'
import {isSpatialCue,supportsSpatialCue,type SpatialCue} from './spatial-component-behavior.ts'
export const SPATIAL_KEY = 'bagyt-spatial-scene-v1'
export const MAX_SPATIAL_OBJECTS = 120
export const MAX_MESH_COORDINATES = 18_000
export const components = {
  group:     { title:['Группа','Топ'], size:[1,1,1], color:'#7696a8', body:'none' },
  box:       { title:['Коробка','Қорап'], size:[.62,.52,.62], color:'#c99560', body:'dynamic' },
  sphere:    { title:['Сфера','Шар'], size:[.64,.64,.64], color:'#91aebe', body:'dynamic' },
  cylinder:  { title:['Цилиндр','Цилиндр'], size:[.65,.7,.65], color:'#879eb6', body:'dynamic' },
  plane:     { title:['Панель','Тақта'], size:[2,.14,1], color:'#8797a0', body:'static' },
  conveyor:  { title:['Конвейер','Конвейер'], size:[3,.34,1.16], color:'#375467', body:'static' },
  roller:    { title:['Ролик','Аунақша'], size:[.28,.28,1.06], color:'#aebfcb', body:'static' },
  sensor:    { title:['Датчик присутствия','Қатысу датчигі'], size:[.68,.82,1.24], color:'#e2b66b', body:'none' },
  switch:    { title:['Переключатель','Ауыстырып-қосқыш'], size:[.32,.17,.32], color:'#aabcca', body:'none' },
  button:    { title:['Кнопка','Түйме'], size:[.32,.17,.32], color:'#365a9c', body:'none' },
  indicator: { title:['Индикатор','Индикатор'], size:[.23,.32,.23], color:'#5aac81', body:'none' },
  counter:   { title:['Счётчик','Есептегіш'], size:[.6,.36,.76], color:'#376872', body:'none' },
  pusher:    { title:['Толкатель','Итергіш'], size:[.64,.24,.5], color:'#627d8b', body:'kinematic' },
  sorter:    { title:['Сортировщик','Сұрыптағыш'], size:[.74,.22,.54], color:'#986644', body:'kinematic' },
  source:    { title:['Подача коробок','Қорап бергіш'], size:[.78,.3,.78], color:'#417969', body:'none' },
  bin:       { title:['Приёмник','Қабылдағыш'], size:[1,.65,1.08], color:'#466589', body:'static' },
  support:   { title:['Опора','Тірек'], size:[.3,1,.3], color:'#708390', body:'static' },
  obstacle:  { title:['Барьер','Бөгет'], size:[.14,.5,1.18], color:'#af805d', body:'static' },
  mesh:      { title:['Импортированная модель','Импортталған үлгі'], size:[1,1,1], color:'#91aebe', body:'static' },
} as const
export type SpatialKind = keyof typeof components
export type Vec = [number,number,number]
export type Quat = [number,number,number,number]
export type CameraView = 'perspective'|'ortho'|'top'|'bottom'|'front'|'back'|'left'|'right'
export type SpatialCamera = { view:CameraView; position:Vec; target:Vec; zoom:number }
export type SpatialNode = {
  id:string; kind:SpatialKind; name:string; parent:string|null
  position:Vec; rotation:Vec; scale:Vec; pivot:Vec; size:Vec
  color:string; roughness:number; metalness:number
  body:'static'|'dynamic'|'kinematic'|'none'; mass:number; friction:number; restitution:number
  speed:number; acceleration:number; interval:number; enabled:boolean
  input:string; output:string; reverse:string; mesh?:number[]; hidden?:boolean; locked?:boolean; component?:{id:string;revision:number}
  mechanical?:MechanicalMounts;mate?:MechanicalPair;asset?:SpatialAssetRecord;behavior?:SpatialCue
}
export type SpatialScene = { version:1; nodes:SpatialNode[]; program:SpatialProgram; camera:SpatialCamera; gravity:number; grid:number; snap:boolean; surface:boolean; objectSnap:boolean; experiments?:SpatialTrial[] }
export const defaultCamera:SpatialCamera = {view:'perspective',position:[6.7,4.9,7.7],target:[0,.75,0],zoom:1}
export const emptySpatial = ():SpatialScene => ({
  version:1, nodes:[], program:{language:'ST',text:'',nodes:[],edges:[]},
  camera:defaultCamera, gravity:9.81, grid:.25, snap:false, surface:false, objectSnap:false,
})
export const views:CameraView[] = ['perspective','ortho','top','bottom','front','back','left','right']
export const bodies = ['static','dynamic','kinematic','none'] as const
export const signalName=studioOptionalVirtualSignal
const idPattern=/^[a-zA-Z0-9_-]{1,96}$/
const obj=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype
const isNum=(n:unknown,a:number,b:number)=>typeof n==='number'&&Number.isFinite(n)&&n>=a&&n<=b
const vec=(v:unknown,a:number,b:number):v is Vec=>Array.isArray(v)&&v.length===3&&v.every(n=>isNum(n,a,b))
const spatialNumber=(v:unknown,s:StudioScalar)=>studioAmount(v,s,'document')
const spatialVec=(v:unknown,s:StudioScalar)=>Array.isArray(v)&&v.length===3&&v.every(n=>spatialNumber(n,s))
const has=(v:unknown,a:object)=>typeof v==='string'&&Object.hasOwn(a,v)
const string=(v:unknown,n:number)=>typeof v==='string'&&v.length<=n&&!/[\u0000-\u001f\u007f-\u009f\uD800-\uDFFF]/u.test(v)
export function isSpatialNode(v:unknown):v is SpatialNode{
 if(!obj(v)||typeof v.id!=='string'||!idPattern.test(v.id)||!has(v.kind,components)||!string(v.name,80)||
  !(v.parent===null||(typeof v.parent==='string'&&idPattern.test(v.parent)))||
  !spatialVec(v.position,prop.position)||!spatialVec(v.rotation,prop.rotation)||!spatialVec(v.scale,prop.scale)||!spatialVec(v.pivot,prop.pivot)||!spatialVec(v.size,prop.size)||
  typeof v.color!=='string'||!/^#[0-9a-f]{6}$/i.test(v.color)||!spatialNumber(v.roughness,prop.roughness)||!spatialNumber(v.metalness,prop.metalness)||
  !bodies.some(x=>v.body===x)||!spatialNumber(v.mass,prop.mass)||!spatialNumber(v.friction,prop.friction)||!spatialNumber(v.restitution,prop.restitution)||
  !spatialNumber(v.speed,prop.speed)||!spatialNumber(v.acceleration,prop.acceleration)||!spatialNumber(v.interval,prop.interval)||typeof v.enabled!=='boolean'||
  ![v.hidden,v.locked].every(x=>x===undefined||typeof x==='boolean')||
  !(v.mechanical===undefined||canAuthorMounts(v.kind)&&isMechanicalMounts(v.mechanical))||
  !(v.mate===undefined||canAuthorMounts(v.kind)&&isMechanicalPair(v.mate)&&v.mate.target!==v.id)||
  !(v.asset===undefined||v.kind!=='group'&&isSpatialAssetRecord(v.asset,v.kind==='mesh'))||
  !(v.behavior===undefined||supportsSpatialCue(v.kind)&&isSpatialCue(v.behavior))||
  !(v.component===undefined||obj(v.component)&&typeof v.component.id==='string'&&idPattern.test(v.component.id)&&Number.isSafeInteger(v.component.revision)&&isNum(v.component.revision,1,9999))||
  ![v.input,v.output,v.reverse].every(s=>typeof s==='string'&&signalName.test(s)))return false
 return v.kind==='mesh' ? Array.isArray(v.mesh)&&v.mesh.length>0&&v.mesh.length%9===0&&
   v.mesh.length<=MAX_MESH_COORDINATES&&v.mesh.every(x=>isNum(x,-.501,.501)) : v.mesh===undefined
}
export function validSpatialNodes(nodes:unknown):nodes is SpatialNode[]{
 if(!Array.isArray(nodes)||nodes.length>MAX_SPATIAL_OBJECTS||!nodes.every(isSpatialNode))return false
 if(nodes.reduce((n,o)=>n+(o.mesh?.length??0),0)>MAX_MESH_COORDINATES*3)return false
 const entries=new Map<string,SpatialNode>(nodes.map(n=>[n.id,n]))
 if(entries.size!==nodes.length)return false
 for(const node of nodes){
  let parent=node.parent,depth=0
  while(parent!==null){
   const item=entries.get(parent)
   if(!item||++depth>18)return false
   parent=item.parent
  }
 }
 return true
}
export function isSpatial(v:unknown):v is SpatialScene {
 if(!obj(v)||v.version!==1||!validSpatialNodes(v.nodes)||!obj(v.program)||!obj(v.camera))return false
 const {program:p,camera:c}=v
 try{decodeSpatialProgram(p)}catch{return false}
 return (v.experiments===undefined||isSpatialTrials(v.experiments))&&views.some(x=>x===c.view)&&vec(c.position,-1000,1000)&&vec(c.target,-750,750)&&
   Math.hypot(...c.position.map((x,i)=>x-(c.target as Vec)[i]!))>.001&&isNum(c.zoom,.025,60)&&
   spatialNumber(v.gravity,prop.gravity)&&spatialNumber(v.grid,prop.grid)&&[v.snap,v.surface,v.objectSnap].every(b=>typeof b==='boolean')
}
export function newSpatialNode(kind:SpatialKind,lang:'ru'|'kk',focus:Vec=[0,0,0]):SpatialNode {
 const spec=components[kind]
 return {
  id:crypto.randomUUID(),kind,name:spec.title[lang==='ru'?0:1],parent:null,
  position:[focus[0],focus[1]+spec.size[1]/2,focus[2]],rotation:[0,0,0],scale:[1,1,1],pivot:[0,0,0],
  size:[...spec.size],color:spec.color,roughness:.65,metalness:0,
  body:spec.body,mass:1,friction:.62,restitution:.06,speed:1.2,acceleration:2.2,interval:1.8,enabled:true,input:'',output:'',reverse:'',
 }
}

export function sampleSpatial(lang:'ru'|'kk'):SpatialScene{
 const n=(kind:SpatialKind,change:Partial<SpatialNode>)=>({...newSpatialNode(kind,lang),...change})
 return {...emptySpatial(),nodes:[
  n('conveyor',{position:[-1.5,.97,0],size:[3,.32,1.28],output:'MOTOR',reverse:'REVERSE',speed:1.55}),
  n('conveyor',{position:[1.5,.96,-.11],rotation:[0,3,0],size:[3,.32,1.35],output:'MOTOR',reverse:'REVERSE',speed:1.55}),
  n('source',{position:[-2.5,1.72,0],enabled:true,interval:2.2,output:'MOTOR'}),
  n('sensor',{position:[.75,1.45,-.05],input:'SENSOR'}),
  n('switch',{position:[-2.9,.45,1.25],enabled:true,input:'START'}),
  n('button',{position:[-2.25,.45,1.25],enabled:false,input:'BACK'}),
  n('indicator',{position:[-.35,1.45,.75],output:'LAMP'}),
  n('bin',{position:[3.65,.42,-.15],size:[1.38,.78,1.38],input:'RECEIVED'}),
  n('support',{position:[-2,.405,0],size:[.32,.81,.32]}),
  n('support',{position:[1.55,.4,-.11],size:[.32,.8,.32]}),
 ],program:{language:'ST',text:'MOTOR := START;\nREVERSE := BACK;\nLAMP := SENSOR;',nodes:[],edges:[]}}
}
