import test from 'node:test'
import assert from 'node:assert/strict'
import { addPart, emptyDesign, isLunarDesign, rotatePart, starterDesign } from '../src/lunar-model.ts'
import { lunarProjection } from '../src/lunar-render.ts'

const approx=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} ≠ ${b}`)
const camera={yaw:0,pitch:30,zoom:1}

test('orthographic camera preserves horizontal lengths, projects height and orders overlapping tiles',()=>{
  const craft=starterDesign()
  const {at,scale,order}=lunarProjection(craft,640,480,camera,'solid',true,null)
  const [x,y]=at(4,4)
  approx(at(5,4)[0]-x,scale)
  approx(at(4,5)[1]-y,scale/2)
  approx(y-at(4,4,1)[1],scale*Math.sqrt(3)/2)
  assert.equal(order[0].y,2)
  assert.equal(order.at(-1).y,5)
  const flipped=lunarProjection(craft,640,480,{...camera,yaw:180},'solid',true,null)
  assert.equal(flipped.order[0].y,5)
  assert.equal(flipped.order.at(-1).y,2)
  const overhead=lunarProjection(craft,640,480,{...camera,pitch:90},'solid',true,null)
  approx(overhead.at(4,4)[1],overhead.at(4,4,1)[1])
})

test('a clockwise quarter turn moves the front notch and never changes part size or grid center',()=>{
  const design=starterDesign()
  const id=design.parts.find(p=>p.kind==='box').id
  const part=rotatePart(design,id).parts.find(p=>p.id===id)
  assert.equal(part.rotation,1)
  for(const view of ['solid','open','split']){
    const {at,local,scale}=lunarProjection(design,640,480,camera,view,true,id)
    const p=local(part)
    const [x,y]=at(part.x,part.y)
    approx(p(0,0,0)[0],x)
    approx(p(0,0,0)[1],y)
    approx(p(0,-.45,0)[0]-x,scale*.45)
    approx(p(0,-.45,0)[1],y)
    approx(at(part.x+1,part.y)[0]-x,scale*(view==='split'?1.5:1))
  }
})

test('at fit every prospective socket remains on screen, even with an asymmetric 20-tile layout',()=>{
  let largest=emptyDesign()
  for(let y=4;y>=1;y--)for(let x=4;x<=8;x++)if(x!==4||y!==4)largest=addPart(largest,'box',x,y)
  assert.equal(largest.parts.length,20)
  assert.ok(isLunarDesign(largest))
  for(const craft of [emptyDesign(),starterDesign(),largest])
    for(const [w,h] of [[224,172],[475,358],[850,520]])
      for(const view of ['solid','open','split'])
        for(const pitch of [26,43,90])for(const yaw of [-131,-29,0,66,135]){
          const {at}=lunarProjection(craft,w,h,{pitch,yaw,zoom:1},view,true,null)
          for(const p of craft.parts)for(const [dx,dy] of [[0,0],[-1,0],[1,0],[0,-1],[0,1]]){
            const [x,y]=at(p.x+dx,p.y+dy,.08)
            assert.ok(x>=12&&x<=w-12&&y>=12&&y<=h-12)
          }
        }
})

test('fit leaves the camera still on selection; zoom follows the chosen part',()=>{
  const design=starterDesign(), copy=structuredClone(design)
  const box=design.parts.find(p=>p.kind==='box')
  const at=(zoom,id)=>lunarProjection(design,480,340,{...camera,zoom},'solid',true,id).at
  assert.deepEqual(at(1,null)(4,4),at(1,box.id)(4,4))
  const [x,y]=at(2,box.id)(box.x,box.y,.305)
  approx(x,240);approx(y,170)
  assert.deepEqual(design,copy)
})
