import test from 'node:test'
import assert from 'node:assert/strict'
import { template, part, moveTo, freeSlot, obstruction, decodeLibrary, trace, facing, joinError } from '../src/lab-system-model.ts'
import { simulationFrame, transported, drop } from '../src/lab-motion.ts'
import { buildScene } from '../src/lab-geometry.ts'
import { initialView, projection, faces, pick } from '../src/lab-render.ts'

const build=()=>{
  const p=template('empty',1,'Blank')
  for(const kind of ['source','conveyor','sensor','sorter','bin','bin']){
    const {col,row}=freeSlot(p,kind)
    p.parts.push(part(kind,p.parts.length+1,col,row))
  }
  for(const [a,out,b] of [[1,'out',2],[2,'out',3],[3,'out',4],[4,'yes',5],[4,'no',6]]){
    const w={from:a,output:out,to:b,input:'in'}
    assert.equal(joinError(p,w),null)
    p.wires.push(w)
  }
  return p
}
const archive=p=>JSON.stringify({version:1,active:1,projects:[p]})
const branches=p=>trace(p).steps.filter(s=>s.event==='bin').map(s=>s.branch).join('')

test('a hand-built line can differ from the template and is deterministic after moving and reopening',()=>{
  const p=build()
  assert.notDeepEqual(p.parts,template('line',1,'Template').parts)
  assert.equal(branches(p),'BAAA')
  assert.equal(trace(p).error,null)
  assert.deepEqual(trace(p),trace(decodeLibrary(archive(p)).projects[0]))
  const alt=moveTo(p,5,6,1)
  assert.equal(branches(alt),'BAAA')
  assert.notDeepEqual(alt,p)
  assert.equal(moveTo(p,2,1,3),'occupied')
  assert.equal(moveTo(p,2,1,-1),'outside')
  assert.equal(moveTo(p,2,3.1,2),'outside')
  assert.equal(moveTo(p,90,3,2),'missing')
  assert.equal(p.parts[1].col,2)
})
test('manual belt rotation and a local switch have physical consequences',()=>{
  const p=build()
  const belt=p.parts[1]
  assert.equal(facing(p,belt),0)
  belt.turn=1
  assert.equal(trace(p).error,'misaligned')
  belt.turn=2
  assert.equal(trace(p).fault,2)
  belt.turn=0
  belt.enabled=false
  assert.equal(trace(p).error,'disabled')
  assert.equal(trace(p).fault,2)
  belt.enabled=true
  assert.equal(branches(p),'BAAA')
  p.wires.pop()
  assert.equal(trace(p).error,'missing')
  assert.equal(trace(p).pin,'no')
})
test('the nearest physical obstruction blocks a route, but a crossed logical wire is not a collider',()=>{
  const p=build()
  p.parts[4].col=8;p.parts[4].row=3
  p.parts.push(part('chart',7,7,3),part('lamp',8,6,3))
  assert.equal(obstruction(p,p.parts[3],p.parts[4]),8)
  assert.equal(trace(p).obstruction,8)
  assert.equal(trace(p).error,'obstructed')
  p.parts[6].row=1;p.parts[7].row=6
  p.wires.push({from:3,output:'value',to:7,input:'x'})
  assert.equal(trace(p).error,null)
  assert.equal(branches(p),'BAAA')
})
test('legacy v1 remains readable and explicit placement metadata is validated',()=>{
  const p=build();delete p.spatial
  assert.deepEqual(decodeLibrary(archive(p)).projects[0],p)
  for(const field of [-1,4,1.5,'1',null]){
    p.parts[1].turn=field
    assert.equal(decodeLibrary(archive(p)),null)
  }
  p.parts[1].turn=3;p.parts[1].enabled=true
  assert.ok(decodeLibrary(archive(p)))
  p.parts[5].enabled=true
  assert.equal(decodeLibrary(archive(p)),null)
  delete p.parts[5].enabled;p.spatial='yes'
  assert.equal(decodeLibrary(archive(p)),null)
})
test('a slow belt advances for the whole interval; sensing precedes switching and landing',()=>{
  const p=build();p.parts[1].value=1
  const {steps}=trace(p)
  const poses=[2,3,4,5,6].map(i=>simulationFrame(p,steps,i).parcel.x)
  assert.equal(poses[0],2);assert.equal(poses.at(-1),3)
  assert.ok(poses.every((v,i)=>!i||v>poses[i-1]))
  const before=simulationFrame(p,steps,5,.999)
  const read=simulationFrame(p,steps,6)
  assert.ok(Math.abs(before.parcel.x-read.parcel.x)<.0001)
  assert.equal(before.readings.size,0)
  assert.equal(read.readings.get(3),2)
  assert.equal(simulationFrame(p,steps,8).gates.get(4),false)
  const falling=simulationFrame(p,steps,8,.97)
  assert.ok(falling.parcel.y<.55&&falling.parcel.y>=.185)
  assert.equal(simulationFrame(p,steps,9).bins.get(6),1)
  const finish=simulationFrame(p,steps,steps.length)
  assert.equal(finish.parcel,undefined)
  assert.deepEqual([...finish.bins],[[6,1],[5,3]])
  assert.deepEqual(simulationFrame(p,steps,steps.length),finish)
})
test('movement is constrained under acceleration; the carrier cannot pass below the bin floor',()=>{
  assert.equal(transported(-1),0);assert.equal(transported(1.1),1)
  assert.ok(transported(.12)<.12)
  assert.equal(drop(0,.55,.185),.55)
  assert.equal(drop(1,.55,.185),.185)
  assert.ok(drop(.12,.55,.185)<.55)
})
test('orthographic inverse projection works after moving, zooming, orbiting and refocusing',()=>{
  const p=build()
  for (const yaw of [0,.43,-.3,1.7,3.7])for(const tilt of [.27,.59,Math.PI/2]) {
    const view=projection(p.parts,{...initialView(),yaw,tilt,panX:-18,panY:43,zoom:1.5,focus:[3,3]},680,360,false)
    const pt=view.screen(2.66,.47,3.31),back=view.world(pt.x,pt.y,.47)
    assert.ok(Math.abs(back.col-2.66)<1e-8&&Math.abs(back.row-3.31)<1e-8)
  }
})
test('picking resolves the nearest solid rather than the insertion order',()=>{
  const view=projection([],{...initialView(),yaw:0,tilt:Math.PI/2},640,400,false)
  const box=(id,y)=>({centre:[4,y,3],size:[1,.1,1],angle:0,colour:'#445566',id})
  const pos=view.screen(4,.1,3)
  for (const order of [[box(1,.1),box(2,.8)],[box(2,.8),box(1,.1)]]) {
    const quads=faces(order,view)
    assert.equal(pick(quads,pos.x,pos.y),2)
    assert.equal(pick(quads,0,0),0)
  }
})

test('visual footprint is optional and bounded; geometry changes, not model, ports, or grid', () => {
  const p=template('line',1,'Footprint')
  const encode=project=>JSON.stringify({version:1,active:1,projects:[project]})
  const legacy=encode(p)
  assert.equal(JSON.stringify(decodeLibrary(legacy)),legacy)
  const scaled=structuredClone(p)
  const belt=scaled.parts.find(n=>n.kind==='conveyor')
  belt.footprintPct=80
  assert.deepEqual(decodeLibrary(encode(scaled)).projects[0],scaled)
  assert.deepEqual(trace(p),trace(scaled))
  const scene=project=>buildScene(project,simulationFrame(project,trace(project).steps,0),{invalid:[],grid:true,labels:true})
  const original=scene(p), next=scene(scaled)
  assert.deepEqual(original.solids.filter(s=>s.id!==belt.id),next.solids.filter(s=>s.id!==belt.id))
  const a=original.solids.filter(s=>s.id===belt.id), b=next.solids.filter(s=>s.id===belt.id)
  assert.ok(a.length>0)
  for(const [i,s] of a.entries()){
    assert.equal(b[i].size[0],s.size[0]*.8)
    assert.equal(b[i].size[2],s.size[2]*.8)
    assert.equal(b[i].centre[1],s.centre[1])
    assert.equal(b[i].size[1],s.size[1])
  }
  for(const value of [79,101,80.5,'80',null]){
    belt.footprintPct=value
    assert.equal(decodeLibrary(encode(scaled)),null)
  }
})
