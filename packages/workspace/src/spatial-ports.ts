import {Vector3} from 'three'
import {descendants,sceneSurfaceNormal,shapeMatrix,transforms} from './spatial-geometry'
import {validSpatialNodes,type SpatialNode,type SpatialKind,type Vec} from './spatial-envelope'
import {mountAxes,type AuthoredMount} from './mechanical-port-definition'

type Axis=readonly [number,number,number]
type MechanicalPort=Readonly<{
 id:string; profile:'support'|'edge'; role:'pin'|'seat'; outward:Axis;
 offset:Axis; title:readonly [ru:string,kk:string];
}>
// Declarative nominal layout anchors in part-relative coordinates. They
// are intentionally independent of the virtual Boolean input/output bus.
const pin={id:'top',profile:'support',role:'pin',outward:[0,1,0],offset:[0,.5,0],title:['Верхний штифт','Үстіңгі сұққыш']} as const
const seat={id:'base',profile:'support',role:'seat',outward:[0,-1,0],offset:[0,-.5,0],title:['Нижнее гнездо опоры','Тіректің астыңғы ұясы']} as const
const catalog:Partial<Record<SpatialKind,readonly MechanicalPort[]>>={
 support:[pin],
 plane:[seat,{id:'edge',profile:'edge',role:'seat',outward:[1,0,0],offset:[.5,0,0],title:['Торцевое гнездо','Бүйірлік ұя']}],
 conveyor:[seat],
 obstacle:[{id:'end',profile:'edge',role:'pin',outward:[-1,0,0],offset:[-.5,0,0],title:['Торцевой штифт','Бүйірлік сұққыш']}],
}
function authoredPort(m:AuthoredMount):MechanicalPort {
 const {axis,sign,tangent}=mountAxes(m.face)
 const outward:Vec=[0,0,0],offset:Vec=[0,0,0]
 outward[axis]=sign;offset[axis]=sign*.5
 offset[tangent[0]]=m.u;offset[tangent[1]]=m.v
 return {id:m.id,profile:m.profile,role:m.role,outward,offset,title:[m.name,m.name]}
}
export function mechanicalPorts(node:Pick<SpatialNode,'kind'|'mechanical'>):readonly MechanicalPort[]{
 const stock=catalog[node.kind]??[]
 return !node.mechanical?.ports.length?stock:[...stock,...node.mechanical.ports.map(authoredPort)]
}
type Failure='unavailable'|'profile'|'direction'|'range'
export type MechanicalAlignment={kind:'aligned';nodes:SpatialNode[];shift:number}|{kind:Failure}
const tolerance=.00001
// A shared measurement for both editing and the recorded explicit pair. It
// reads nominal anchor geometry only; there is no solver or implicit motion.
function proposal(nodes:SpatialNode[],fromId:string,fromPort:string,toId:string,toPort:string){
 const moving=nodes.find(n=>n.id===fromId),target=nodes.find(n=>n.id===toId)
 if(!moving||!target||moving.hidden||target.hidden||descendants(nodes,[moving.id]).has(target.id))return {kind:'unavailable'} as const
 const source=mechanicalPorts(moving).find(p=>p.id===fromPort),destination=mechanicalPorts(target).find(p=>p.id===toPort)
 if(!source||!destination)return {kind:'unavailable'} as const
 if(source.role===destination.role||source.profile!==destination.profile)return {kind:'profile'} as const
 const world=transforms(nodes)
 const a=shapeMatrix(moving,world.get(moving.id)!),b=shapeMatrix(target,world.get(target.id)!)
 const normal=(port:MechanicalPort,m:typeof a)=>sceneSurfaceNormal(new Vector3(...port.outward),m)
 const facing=normal(source,a).dot(normal(destination,b))<= -Math.cos(Math.PI/60)
 const anchor=(n:SpatialNode,port:MechanicalPort,m:typeof a)=>new Vector3(...port.offset).multiply(new Vector3(...n.size)).applyMatrix4(m)
 const delta=anchor(target,destination,b).sub(anchor(moving,source,a)),shift=delta.length()
 return {kind:'ready',moving,target,world,delta,shift,facing} as const
}
export function inspectMechanicalPair(nodes:SpatialNode[],moving:SpatialNode){
 const pair=moving.mate
 if(!pair)return undefined
 if(!pair.target)return {kind:'unavailable',label:pair.label} as const
 const test=proposal(nodes,moving.id,pair.source,pair.target,pair.destination)
 if(test.kind!=='ready')return {kind:test.kind,label:pair.label} as const
 return {kind:!test.facing?'direction':test.shift>tolerance?'offset':'aligned',label:test.target.name,shift:test.shift} as const
}
export function alignMechanicalPorts(nodes:SpatialNode[],fromId:string,fromPort:string,toId:string,toPort:string):MechanicalAlignment{
 const test=proposal(nodes,fromId,fromPort,toId,toPort)
 if(test.kind!=='ready')return {kind:test.kind}
 const {moving,target,world,delta,shift}=test
 if(moving.locked)return {kind:'unavailable'}
 if(!test.facing)return {kind:'direction'}
 // Link only explicit pairs, rejecting simple dependency cycles and leaving
 // dangling older records inspectable without assigning them a new target.
 const known=new Map(nodes.map(n=>[n.id,n])),visited=new Set([moving.id]);let next:SpatialNode|undefined=target
 while(next){if(visited.has(next.id))return {kind:'unavailable'};visited.add(next.id);next=known.get(next.mate?.target??'')}
 const mate={version:1,source:fromPort,target:target.id,destination:toPort,
  label:target.name.replace(/[\u202a-\u202e\u2066-\u2069]/gu,'')} as const
 const p=new Vector3().setFromMatrixPosition(world.get(moving.id)!).add(delta)
 if(moving.parent)p.applyMatrix4(world.get(moving.parent)!.clone().invert())
 const position=shift<1e-6?moving.position:p.toArray().map(v=>Math.round(v*1e6)/1e6) as Vec
 if(position.every((v,i)=>v===moving.position[i])&&JSON.stringify(mate)===JSON.stringify(moving.mate))return {kind:'aligned',nodes,shift:0}
 const result=nodes.map(n=>n===moving?{...n,position,mate}:n)
 return validSpatialNodes(result)?{kind:'aligned',nodes:result,shift}:{kind:'range'}
}
