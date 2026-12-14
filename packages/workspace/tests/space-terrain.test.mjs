import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {paintTerrain} from '../src/space-terrain.ts'
import {flightEnvironment,horizonProfile} from '../src/space-environment.ts'
import {EARTH_RADIUS,MOON_RADIUS,moonPosition} from '../src/space-physics.ts'

// Capture the actual geometry sent to a minimal 2D context, not a picture.
// This also exercises the map-free fallback used while textures are loading.
function draw(body,altitude=0,onPad=false,longitude=0,width=360,height=244,labels=[]) {
  const moon=body==='moon',r=(moon?MOON_RADIUS:EARTH_RADIUS)+altitude
  const frame={body,time:0,position:{x:r*Math.sin(longitude),y:r*Math.cos(longitude)+(moon?moonPosition(0).y:0),z:0}}
  const env=flightEnvironment(frame),view=horizonProfile(env,width,height)
  const hash=createHash('sha256')
  let stack=0,path=[],contour
  function record(...values){
    for(const v of values)if(typeof v==='number')assert(Number.isFinite(v))
    hash.update(values.join(',')+';')
  }
  const gradient=(...args)=>{record(...args);return {addColorStop:record}}
  const g={canvas:{width,height},globalAlpha:1,
    save(){stack++},restore(){assert(--stack>=0)},beginPath(){path=[]},closePath(){},
    lineTo(x,y){path.push([x,y]);record(x,y)},clip(){contour??=path},
    createLinearGradient:gradient,createRadialGradient:gradient,
    fillText(text,...args){labels.push(text);record(text,...args)},
    moveTo:record,scale:record,translate:record,rotate:record,fillRect:record,fill:record,stroke:record}
  paintTerrain(g,Object.freeze({...env,...view,onPad,hazeOpacity:env.air,texture:null}))
  assert.equal(stack,0)
  assert(contour.length>10)
  for(const [x,y] of contour.slice(0,-2))assert(Math.abs(y-view.limbY(x))<1e-7)
  return hash.digest('hex')
}

test('Terrain follows the atmosphere silhouette at pad, low orbit and distant viewpoints',()=>{
  for(const body of ['earth','moon'])for(const altitude of [0,400,150000,400000000]){
    draw(body,altitude)
    draw(body,altitude,false,1,1024,620)
  }
})
test('The launch site is absent on return and never placed on the Moon',()=>{
  assert.notEqual(draw('earth',0,true),draw('earth'))
  assert.equal(draw('moon',0,true),draw('moon'))
  assert.equal(draw('earth',140,true),draw('earth',140))
})
test('The illustrative Baikonur sign stays on the pad and out of orbital and lunar views',()=>{
  const labels=[]
  draw('earth',0,true,0,1024,620,labels)
  assert.deepEqual(labels,['БАЙҚОҢЫР'])
  for(const [body,height,onPad] of [['earth',0,false],['earth',200000,true],['moon',0,true]]){
    const away=[]
    draw(body,height,onPad,0,1024,620,away)
    assert.deepEqual(away,[])
  }
})
test('Lunar relief is locked to position, independent of the order of previous draws',()=>{
  const first=draw('moon')
  assert.notEqual(first,draw('moon',0,false,50/MOON_RADIUS))
  assert.notEqual(first,draw('moon',40))
  assert.equal(draw('moon'),first)
})
