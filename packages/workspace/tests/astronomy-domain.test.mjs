import {test} from 'node:test'
import assert from 'node:assert/strict'
import {emptyAstronomy,isAstronomy,readMoon,moonLight,recordAstronomy,moonSeriesPoint,readMoonSeries,moonSeriesSteps} from '../src/astronomy-domain.ts'

test('cardinal phases accord with USNO conventions; complementary halves face different sides',()=>{
 const inputs=[0,45,90,135,180,225,270,315,360]
 const out=inputs.map(angle=>readMoon({angle,latitude:0}))
 assert.deepEqual(out.map(v=>v.phase),['new','waxing-crescent','first-quarter','waxing-gibbous','full','waning-gibbous','last-quarter','waning-crescent','new'])
 assert.deepEqual(out.map(v=>Math.round(v.fraction*100)),[0,15,50,85,100,85,50,15,0])
 assert.equal(out[2].growing,true); assert.equal(out[6].growing,false)
 assert.equal(moonLight({angle:90,latitude:0})[0],1)
 assert.equal(moonLight({angle:270,latitude:0})[0],-1)
 assert.equal(readMoon({angle:10,latitude:0}).phase,'waxing-crescent')
})
test('analytical fraction agrees with illuminated pixels of the orthographic disk',()=>{
 for(const v of [{angle:0,latitude:5.2},{angle:45,latitude:0},{angle:110,latitude:5.2},{angle:278,latitude:3.3},{angle:180,latitude:-4.8}]){
  const [sx,sy,sz]=moonLight(v)
  assert.ok(Math.abs(Math.hypot(sx,sy,sz)-1)<1e-12)
  let lit=0,all=0
  for(let i=-100;i<=100;i++)for(let j=-100;j<=100;j++){
   const x=i/100,y=j/100,z=Math.sqrt(1-x*x-y*y)
   if(!Number.isFinite(z))continue
   all++
   if(x*sx+y*sy+z*sz>0)lit++
  }
  const model=readMoon(v)
  assert.ok(Math.abs(model.fraction-lit/all)<.005)
  assert.ok(Math.abs(model.fraction-(1+sz)/2)<1e-12)
 }
})
test('journal validates model results, dates and unique ids; new observations cannot mutate older ones',()=>{
 const p={...emptyAstronomy(),question:'90° versus 270°?',prediction:'both halves',conclusion:'both 50%',
  a:{angle:90,latitude:0},b:{angle:270,latitude:0}}
 const at='2026-12-16T08:00:00.000Z'
 const initial=recordAstronomy(p,at,'first')
 const [saved]=initial.records
 p.a.angle=45
 assert.equal(saved.a.angle,90)
 assert.throws(()=>{saved.a.angle=12},TypeError)
 const more=recordAstronomy({...initial,a:{angle:180,latitude:0}},at,'next')
 assert.equal(more.records[1],saved)
 assert.equal(more.records[0].fractionA,1)
 assert.equal(initial.records.length,1)
 assert.ok(isAstronomy(JSON.parse(JSON.stringify(more))))
 assert.ok(!isAstronomy({...initial,records:[saved,saved]}))
 assert.ok(!isAstronomy({...initial,records:[{...saved,fractionA:.99}]}))
 assert.ok(!isAstronomy({...initial,records:[{...saved,at:'2026-02-31T08:00:00.000Z'}]}))
 assert.throws(()=>recordAstronomy({...p,b:p.a},at,'same'),/same-condition/)
 assert.throws(()=>recordAstronomy({...p,question:''},at,'empty'),/invalid-record/)
})

test('a completed geometric sequence owns its exact frames, accepts no partial or mixed condition series',()=>{
 const p={...emptyAstronomy(),question:'Does angle change fraction?',prediction:'Yes',conclusion:'The visible fraction changed',
  a:{angle:0,latitude:0},b:{angle:180,latitude:0}}
 const at='2026-12-17T01:00:00.000Z',points=Array.from({length:moonSeriesSteps+1},(_,i)=>moonSeriesPoint(p.a,p.b,i))
 assert.deepEqual(points[0],{step:0,angle:0,fraction:0})
 assert.deepEqual(points.at(-1),{step:12,angle:180,fraction:1})
 const run=recordAstronomy(p,at,'a-completed-row',{version:1,points});
 assert.equal(readMoonSeries(run.records[0].a,run.records[0].b,run.records[0].series).length,13)
 const frozen=JSON.stringify(run.records[0].series);points[2].fraction=.9
 assert.equal(JSON.stringify(run.records[0].series),frozen)
 assert.throws(()=>recordAstronomy(p,at,'bad-row',{version:1,points}),/invalid-series/)
 assert.equal(readMoonSeries(p.a,p.b,{version:1,points:points.slice(0,2)}),null)
 assert.equal(readMoonSeries(p.a,{...p.b,latitude:1},JSON.parse(frozen)),null)
 const future={...run,records:[{...run.records[0],series:{version:5,keep:'exact future metadata'}}]};
 assert(isAstronomy(future))
 assert.equal(readMoonSeries(future.a,future.b,future.records[0].series),null)
 assert.deepEqual(future.records[0].series,{version:5,keep:'exact future metadata'})
});
