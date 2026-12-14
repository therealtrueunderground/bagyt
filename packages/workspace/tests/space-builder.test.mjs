import {test} from 'node:test'
import assert from 'node:assert/strict'
import {addPart,emptyDesign,isDesign,positions,activeDesignAtStage,KINDS} from '../src/space-engineering.ts'
import {movePart,placements,insert,duplicate,replacePart} from '../src/space-edit.ts'
import {shipMesh,viewTransform} from '../src/space-mesh.ts'

const build=(...kinds)=>kinds.reduce((d,k)=>addPart(d,k),emptyDesign())
const order=d=>d.parts.filter(p=>!p.x&&!p.z).sort((a,b)=>a.y-b.y).map(p=>p.kind)

test('symmetry is atomic; a supported side assembly travels with its parent',()=>{
  const initial=build('command','tank','engine')
  const side={x:1,y:1,z:0}
  const four=insert(initial,'solar',side,4)
  assert.equal(four.parts.length,7)
  assert.equal(initial.parts.length,3)
  const single=insert(initial,'solar',side,1)
  assert.equal(insert(single,'solar',{...side,x:-1},2),single)
  const tank=four.parts[1]
  const bottom=placements(four,'tank',1,tank)[0]
  assert.equal(bottom.point.y,0)
  const moved=movePart(four,tank,bottom.slot)
  assert.ok(isDesign(moved))
  assert.deepEqual(order(moved),['command','engine','tank'])
  for(const p of moved.parts.filter(p=>p.kind==='solar'))assert.equal(p.y,2)
  assert.equal(replacePart(four,tank,'adapter'),four)
  const replaced=replacePart(four,tank,'body')
  assert.ok(isDesign(replaced))
  assert.equal('fill' in replaced.parts[1],false)
})
test('duplicate keeps a selected stack together, preserves configuration and does not reuse IDs',()=>{
  const craft=build('command','tank','engine')
  craft.parts[1].fill=.35
  const d=addPart(craft,'battery',1,1,0)
  const group=duplicate(d,['p2','p3','p4'])
  assert.ok(isDesign(group))
  assert.deepEqual(order(group),['command','tank','engine','tank','engine'])
  assert.equal(group.parts.filter(p=>p.fill===.35).length,2)
  assert.deepEqual(group.parts.filter(p=>p.kind==='battery').map(p=>p.y),[1,3])
  assert.equal(d.parts.length,4)
})
test('each legal drop yields a connected design at the advertised joint',()=>{
  const d=build('command','tank','engine','separator','tank','engine','legs','science')
  for(const part of d.parts)for(const option of placements(d,part.kind,1,part)){
    const next=movePart(d,part,option.slot)
    assert.notEqual(next,d)
    assert.ok(isDesign(next))
    assert.equal(next.parts.length,d.parts.length)
    const moved=next.parts.find(p=>p.id===part.id)
    assert.deepEqual({x:moved.x,y:moved.y,z:moved.z},option.slot)
    assert.ok(['x','y','z'].every(k=>Number.isFinite(option.point[k])))
  }
})
test('solid 3D picking respects occlusion and camera angle rather than bounding boxes',()=>{
  const d=addPart(build('command','tank','engine'),'payload',0,1,1)
  const mesh=shipMesh(d)
  const payload=positions(d).find(p=>p.kind==='payload')
  for(const [yaw,id] of [[0,'p4'],[Math.PI,'p2']]){
    const camera=viewTransform(mesh,800,520,{yaw,perspective:false})
    const dot=camera.project(payload)
    assert.equal(camera.pick(dot.x,dot.y),id)
    assert.equal(camera.pick(0,0),null)
  }
  const sideways=viewTransform(mesh,800,520,{nose:{x:1,y:0,z:0},right:{x:0,y:-1,z:0}})
  assert.ok(sideways.project({x:0,y:8,z:0}).x>sideways.project({x:0,y:0,z:0}).x)
})
test('all 15 modules are solid in every view, and separation removes the detached mesh',()=>{
  for(const k of KINDS)for(const view of ['solid','split','cut']){
    const {vertices}=shipMesh(emptyDesign(),view,k)
    assert.ok(vertices.length>0&&vertices.length%27===0&&vertices.every(Number.isFinite))
    for(let dim=0;dim<3;dim++){
      const coord=vertices.filter((_,i)=>i%9===dim)
      assert.ok(Math.max(...coord)>Math.min(...coord))
    }
  }
  const craft=build('command','tank','engine','separator','tank','engine')
  const active=shipMesh(craft)
  const later=shipMesh(activeDesignAtStage(craft,1))
  assert.deepEqual(active.ranges.filter(r=>r.jet).map(r=>r.id),['p6'])
  assert.deepEqual(later.ranges.filter(r=>!r.jet).map(r=>r.id),['p1','p2','p3'])
  assert.deepEqual(later.ranges.filter(r=>r.jet).map(r=>r.id),['p3'])
})
