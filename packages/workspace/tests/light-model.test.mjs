import test from 'node:test'
import assert from 'node:assert/strict'
import {decodeProject,encodeProject,newProject,setProjectExtension} from '@bagyt/project-domain'
import {emptyLight,extent,firstLight,lightProbe,limits,place,project,validateLightArtifact} from '../src/light-model.ts'

test('Atlas → stage: the moving boat and comparison survive, blank entry never contains a starter',()=>{
  const work=lightProbe()
  const original=work.scene, boat=original.pieces.at(-1)
  assert.equal(boat.shape,'boat')
  assert.equal(project(original.lamp,boat).width,32)
  for (let z=limits.near;z<=limits.far;z++) {
    const p=project(original.lamp,{...boat,z})
    assert.equal(extent(p),'inside')
    assert.ok(Math.abs(p.width*z-1920)<1e-8)
  }
  work.before=original
  work.scene={...original,pieces:[...original.pieces.slice(0,-1),{...boat,z:30}]}
  const key='light-theatre-v1'
  const loaded=decodeProject(encodeProject(setProjectExtension(newProject('Сахна'),key,work))).extensions[key]
  assert.ok(validateLightArtifact(loaded))
  assert.deepEqual(loaded,work)
  assert.equal(loaded.before.pieces.at(-1).z,60)
  assert.equal(loaded.scene.pieces.at(-1).z,30)
  assert.ok(validateLightArtifact(emptyLight()))
  assert.deepEqual(emptyLight().scene.pieces,[])
  assert.equal(lightProbe().before,null)
})

test('parallel cutout halfway to the screen doubles about the lamp, not the origin',()=>{
  const {lamp,pieces}=firstLight().scene
  const boat={...pieces.at(-1),z:60}
  assert.deepEqual(project(lamp,boat),{x:84,y:63,width:44,scale:2})
  assert.deepEqual(project({x:90,y:35},boat),{x:74,y:73,width:44,scale:2})
})

test('both boundary rays cross the stencil edges; dragging inverts the projection on the cm grid',()=>{
  const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9)
  for(let z=24;z<=114;z++)for(const lamp of [{x:0,y:90},{x:160,y:0},{x:71,y:5}]){
    for(const [x,y,width] of [[0,0,8],[160,90,46],[80,45,15],[147,2,39]]){
      const p=project(lamp,{shape:'circle',x,y,width,z})
      // Collinearity of lamp, edge, and screen via a determinant in the XZ plane.
      for(const sign of [-1,1]){
        const edge=x+sign*width/2
        const end=p.x+sign*p.width/2
        close(lamp.x*(z-120)+edge*120-end*z,0)
      }
      close(lamp.y*(z-120)+y*120-p.y*z,0)
      assert.deepEqual(place(lamp,z,p),{x,y})
    }
  }
  assert.deepEqual(place({x:80,y:45},68,{x:-500,y:900}),{x:0,y:90})
})

test('do not clip the measured width or claim partial visibility based on an empty corner',()=>{
  assert.equal(extent({x:80,y:45,width:90}),'inside')
  assert.equal(extent({x:80,y:45,width:91}),'edge')
  assert.equal(extent({x:80,y:95,width:10}),'outside')
  assert.equal(extent({x:-4,y:45,width:10}),'edge')
  assert.equal(extent({x:165,y:45,width:10}),'outside')
  const p=project({x:0,y:0},{shape:'star',x:160,y:90,z:24,width:46})
  assert.equal(extent(p),'outside')
  assert.equal(p.width,230)
})

test('tangencies stay exact despite rounded projection on both axes',()=>{
  // Exact rational oracle supplied by independent review. Enumerate all
  // cm-grid contacts with a side while the other coordinate stays centred.
  let count=0
  for(const limit of [160,90])for(let a=0;a<=limit;a++)for(let z=24;z<=114;z++){
    for(let width=8;width<=46;width++)for(const sign of [-1,1])for(const edge of [0,limit]){
      const b=(edge*z+(120-z)*a+sign*width*60)/120
      if(!Number.isInteger(b) || b<0 || b>limit)continue
      const lamp=limit===160?{x:a,y:45}:{x:80,y:a}
      const piece={shape:'circle',width,z,x:limit===160?b:80,y:limit===90?b:45}
      const left=120*piece.x-(120-z)*lamp.x-60*width, right=left+120*width
      const top=120*piece.y-(120-z)*lamp.y-60*width, bottom=top+120*width
      const exact=left>=160*z || right<=0 || top>=90*z || bottom<=0 ? 'outside'
        : left<0 || right>160*z || top<0 || bottom>90*z ? 'edge' : 'inside'
      assert.equal(extent(project(lamp,piece)),exact)
      count++
    }
  }
  assert.equal(count,153046)
})

test('two scenes, empty composition and private bilingual text survive the actual domain codec',()=>{
  const a=firstLight()
  a.note='Көлеңке\nЛодка у горы'
  a.before=a.scene
  a.scene={...a.scene, pieces:[]}
  assert.equal(validateLightArtifact(a),true)
  let project=setProjectExtension(newProject('Жарық'),'other-work',{v:8,opaque:true})
  project=setProjectExtension(project,'light-theatre-v1',a)
  const saved=decodeProject(encodeProject(project))
  assert.deepEqual(saved.extensions['other-work'],{v:8,opaque:true})
  assert.deepEqual(saved.extensions['light-theatre-v1'],a)
  assert.equal(validateLightArtifact(saved.extensions['light-theatre-v1']),true)
  assert.equal(firstLight().scene.pieces.length,5)
})

test('future or malformed data is not the default scene, even in a secondary variant',()=>{
  for(const mutate of [
    a=>a.v=2, a=>a.filter={}, a=>a.note='\u0000', a=>a.note='\uD800',
    a=>a.note='a'.repeat(limits.note+1), a=>a.scene.lamp.z=2, a=>a.scene.lamp.x=NaN,
    a=>a.scene.palette='unknown',a=>a.scene.pieces[0].shape='unknown',
    a=>a.scene.pieces[0].z=0, a=>a.scene.pieces[0].width=46.1,
    a=>a.scene.pieces[0].x=-1, a=>a.scene.pieces[0].opacity=0.1,
    a=>a.before={...a.scene,pieces:[{...a.scene.pieces[0],y:Infinity}]},
    a=>a.scene.pieces=Array(11).fill(a.scene.pieces[0]),
    a=>delete a.scene.pieces[0], a=>delete a.note
  ]){
    const a=firstLight();mutate(a)
    assert.equal(validateLightArtifact(a),false,mutate.toString())
  }
  for(const value of [null,false,undefined,1,[],{},'abc'])assert.equal(validateLightArtifact(value),false)
})
