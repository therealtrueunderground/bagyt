import {test} from 'node:test'
import assert from 'node:assert/strict'
import {carryGeometry,emptyGeometry,geometryCalibrationId,geometryDocumentIssue,geometryMeasurement,isGeometry,newGeometry,trialOf,upgradeGeometry} from '../packages/workspace/src/geometry-domain.ts'
import {createStudioDocument} from '../packages/workspace/src/studio-document-core.ts'
const stamp='2026-12-16T12:00:00.000Z'
test('V1 remains the committed base, and explicit V2 migration preserves an old trial without mutating it',()=>{
 const old=emptyGeometry()
 old.b={x:0,y:3}
 old.journal=[trialOf(old,'legacy',stamp,'Δx stays three','Hypotenuse equals five')]
 old.noteFromAnotherVersion={kept:true}
 const raw=JSON.stringify(old),work=createStudioDocument(old,isGeometry,undefined,carryGeometry)
 assert.equal(work.snapshot().committed.version,1)
 assert.equal(work.snapshot().dirty,false)
 const migrated=upgradeGeometry(work.value())
 assert(migrated!==old)
 assert(work.write(migrated,false))
 assert.equal(work.snapshot().committed.version,1)
 assert.equal(work.snapshot().dirty,true)
 assert.equal(JSON.stringify(old),raw)
 assert.deepEqual(migrated.journal,old.journal)
 assert.deepEqual(migrated.noteFromAnotherVersion,{kept:true})
 assert(work.acknowledge(work.stage()))
 assert.equal(work.snapshot().committed.version,2)
 assert.equal(work.snapshot().dirty,false)
 assert.deepEqual(geometryMeasurement(migrated,migrated.calibration),{dx:3,dy:4,d:5,projection:3,angle:Math.atan2(4,3)*180/Math.PI,unit:'grid'})
})
test('calibration changes distance, not the angle or historical interpretation; Undo preserves immutable trials',()=>{
 const old={...emptyGeometry(),b:{x:0,y:3}}
 const work=createStudioDocument(old,isGeometry,undefined,carryGeometry)
 const v2={...upgradeGeometry(old),calibration:{provider:geometryCalibrationId,version:1,unit:'cm',scale:2.5}}
 assert(work.write(v2))
 const snap=trialOf(v2,'cm',stamp,'Scale','Distance is 12.5 cm')
 assert(work.write({...v2,journal:[snap]},false))
 assert(work.undo())
 assert.deepEqual(work.value().journal,[snap])
 assert.equal(work.value().calibration.unit,'grid')
 assert.equal(geometryMeasurement(snap.setup,snap.calibration).d,12.5)
 assert.equal(geometryMeasurement(snap.setup,snap.calibration).projection,7.5)
 assert.equal(geometryMeasurement(snap.setup,snap.calibration).angle,geometryMeasurement(old).angle)
})
test('unknown versions and absent or incompatible local calibration cannot enter the editor',()=>{
 const v2=newGeometry()
 for(const [payload,issue] of [
  [{...v2,version:3},'unsupported-version'],
  [{...v2,calibration:{...v2.calibration,provider:'absent-calibrator'}},'missing-dependency'],
  [{...v2,calibration:{...v2.calibration,version:2}},'incompatible-dependency'],
  [{...v2,calibration:{...v2.calibration,scale:0}},'invalid'],
  [{...v2,calibration:{...v2.calibration,unit:'cm',scale:1e10}},'invalid'],
  [{...v2,journal:[{...trialOf(v2,'missing',stamp,'','Trial'),calibration:{...v2.calibration,version:2}}]},'incompatible-dependency'],
 ]){
  assert.equal(isGeometry(payload),false)
  assert.equal(geometryDocumentIssue(payload),issue)
 }
})
