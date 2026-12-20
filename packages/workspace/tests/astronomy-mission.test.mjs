import {test} from 'node:test'
import assert from 'node:assert/strict'
import {emptyAstronomy,isAstronomy} from '../src/astronomy-domain.ts'
import {emptyMission,exampleMission,finishMission,isSpectralMission,matchingPatterns,repeatMission,spent,takeSpectrum,summarizeSpectrum} from '../src/astronomy-mission-domain.ts'

test('bounded budget and changing optics yield distinct data and precision',()=>{
 const incomplete=emptyMission()
 assert.throws(()=>takeSpectrum(incomplete,'L-17','red',1),/missing-plan/)
 const draft=exampleMission(true);draft.plan.prediction='L-17 looks blue'
 const blue=takeSpectrum(draft,'L-17','blue',3)
 const narrow=takeSpectrum(blue,'L-17','blue',5)
 assert.equal(spent(narrow),8);assert.equal(blue.data.length,1)
 assert.ok(narrow.data[1].error<blue.data[0].error)
 assert.notEqual(narrow.data[1].value,blue.data[0].value)
 const red=takeSpectrum(narrow,'L-17','red',4)
 assert.equal(spent(red),12)
 assert.ok(red.data[2].value<red.data[0].value)
 assert.throws(()=>takeSpectrum(red,'V-04','green',1),/budget/)
 assert.deepEqual(matchingPatterns(red,'L-17'),['blue'])
 assert.equal(summarizeSpectrum(red.data)[0].n,2)
 assert.ok(isSpectralMission(red))
 assert.ok(!isSpectralMission({...red,data:[{...red.data[0],value:0}]}))
})
test('independent repeat and immutable history keep decisions and older Astronomy intact',()=>{
 let draft=exampleMission(false);draft.plan.prediction='Predicted red'
 draft=takeSpectrum(draft,'V-04','red',3)
 assert.throws(()=>finishMission({...draft,assessment:'V-04',classify:'red',conclusion:'conclusion'}),/result/)
 draft=takeSpectrum(draft,'V-04','blue',5)
 const done=finishMission({...draft,assessment:'V-04',classify:'red',conclusion:'Observed red template'},'2026-12-16T10:00:00.000Z','one')
 const fresh=repeatMission(done,'one')
 assert.equal(fresh.data.length,0)
 assert.equal(fresh.plan.budget,12)
 assert.equal(fresh.history[0].data.length,2)
 fresh.plan.sources.push('M-21')
 assert.equal(fresh.history[0].plan.sources.length,2)
 assert.ok(isAstronomy(emptyAstronomy()))
 assert.ok(isAstronomy(JSON.parse(JSON.stringify({...emptyAstronomy(),mission:done}))))
})

test('a mission checks the explicitly frozen toy station without spending budget on a failed capture',async()=>{
 const {bindMissionStation,missionStationStatus}=await import('../src/astronomy-mission-domain.ts')
 const {exampleStation}=await import('../src/astronomy-station-domain.ts')
 const s=exampleStation()
 const draft=exampleMission(true);draft.plan.prediction='Move the screen'
 const shaded=bindMissionStation(draft,s)
 assert.equal(missionStationStatus(shaded.plan),'shade')
 assert.throws(()=>takeSpectrum(shaded,'L-17','blue',3),/station-shade/)
 assert.equal(spent(shaded),0)
 const panel=s.objects.find(o=>o.kind==='panel')
 const unpowered=bindMissionStation(draft,{...s,objects:s.objects.filter(o=>o!==panel)})
 assert.throws(()=>takeSpectrum(unpowered,'L-17','red',4),/station-unpowered/)
 s.objects.find(o=>o.kind==='screen').z=2.25
 assert.equal(missionStationStatus(shaded.plan),'shade')
 const ready=bindMissionStation(shaded,s)
 assert.equal(missionStationStatus(ready.plan),'clear')
 let changed=takeSpectrum(ready,'L-17','blue',3)
 assert.throws(()=>bindMissionStation(changed,s),/locked/)
 changed=takeSpectrum(changed,'L-17','red',3)
 const saved=finishMission({...changed,assessment:'L-17',conclusion:'Both bands',classify:'blue'},'2026-12-16T10:00:00.000Z','linked')
 assert.ok(isAstronomy(JSON.parse(JSON.stringify({...emptyAstronomy(),station:s,mission:saved}))))
 s.objects.find(o=>o.kind==='screen').z=0
 const rerun=repeatMission(JSON.parse(JSON.stringify(saved)),'linked')
 assert.equal(missionStationStatus(rerun.plan),'clear')
 assert.deepEqual(takeSpectrum(rerun,'L-17','blue',3).data,changed.data.slice(0,1))
 assert.ok(!isSpectralMission({...saved,plan:shaded.plan}))
})
