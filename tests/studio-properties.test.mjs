import test from 'node:test'
import assert from 'node:assert/strict'
import {studioAmount,engineeringProperties,geometryProperties,studioUnits,studioVirtualSignal,studioOptionalVirtualSignal,unitName} from '../packages/workspace/src/studio-properties.ts'
import {emptyGeometry,geometryDocumentIssue,newGeometry} from '../packages/workspace/src/geometry-domain.ts'

test('document validity preserves compatible bounds, authoring keeps existing protective range',()=>{
 const {acceleration,interval,speed}=engineeringProperties
 assert(studioAmount(30,acceleration,'document'))
 assert(!studioAmount(30,acceleration))
 assert(studioAmount(.1,interval,'document'))
 assert(!studioAmount(.1,interval))
 assert(studioAmount(120,interval,'document'))
 assert(!studioAmount(120,interval))
 assert(studioAmount(20,acceleration))
 assert(studioAmount(30,interval))
 assert(!studioAmount(121,interval,'document'))
 for(const accepted of [-8,0,8])assert(studioAmount(accepted,speed))
 for(const rejected of [-9,9,NaN,Infinity,'3',null,undefined])assert(!studioAmount(rejected,speed))
 assert.throws(()=>{acceleration.max=30},TypeError)
})
test('calibration and coordinates use separate units; typed precision survives v1/v2 domain checks',()=>{
 const v=emptyGeometry(), value=.000023
 v.a.x=value
 assert.equal(geometryDocumentIssue(v),null)
 assert.equal(v.a.x,value)
 assert.equal(studioUnits[geometryProperties.coordinate.unit].quantity,'coordinate')
 assert.equal(studioUnits[geometryProperties.calibration.unit].quantity,'length-per-cell')
 assert.equal(unitName('grid','kk'),'бірл.')
 for(const scale of [.01,1000]){
  const next=newGeometry()
  next.calibration={...next.calibration,unit:'cm',scale}
  assert.equal(geometryDocumentIssue(next),null)
  assert.equal(next.calibration.scale,scale)
 }
 for(const scale of [.009999,1000.1,'10',Infinity]){
  const next=newGeometry()
  next.calibration={...next.calibration,unit:'cm',scale}
  assert.equal(geometryDocumentIssue(next),'invalid')
 }
})
test('physical scene, program and declaration use the same local Boolean symbol grammar',()=>{
 for(const s of ['READY','SENSOR_1','A'.repeat(24)])assert(studioVirtualSignal.test(s)&&studioOptionalVirtualSignal.test(s))
 for(const s of ['ready','1_ON','A'.repeat(25),'READY!','a b'])assert(!studioVirtualSignal.test(s)&&!studioOptionalVirtualSignal.test(s))
 assert(!studioVirtualSignal.test(''))
 assert(studioOptionalVirtualSignal.test(''))
})

test('Engineering length units are presentation, with mapped bounds and no change to physical scales',async()=>{
 const {studioLengthField,showMetres,editMetres,isStudioLengthUnit}=await import('../packages/workspace/src/studio-properties.ts')
 assert(isStudioLengthUnit('millimetre'));assert(!isStudioLengthUnit('km'))
 assert.equal(showMetres(.000023,'millimetre'),.023)
 assert.equal(showMetres(-9.875,'centimetre'),-987.5)
 assert.equal(showMetres(0.12345678901234567,'metre'),0.12345678901234567)
 assert.equal(editMetres(235.25,'centimetre'),2.3525)
 assert.deepEqual(studioLengthField(engineeringProperties.size,'millimetre'),{unit:'millimetre',min:10,max:100000,step:10})
 assert.equal(studioLengthField(engineeringProperties.rotation,'millimetre'),engineeringProperties.rotation)
 assert.equal(studioLengthField(engineeringProperties.speed,'centimetre'),engineeringProperties.speed)
})

test('per-laboratory passports share scalar contracts without converting educational positions into physical lengths',async()=>{
 const {studioDisplayNumber,stationProperties,circleProperties}=await import('../packages/workspace/src/studio-properties.ts');
 const {emptyStation,isStation,stationPiece}=await import('../packages/workspace/src/astronomy-station-domain.ts');
 const {stationPrototype,isStationPrototype}=await import('../packages/workspace/src/astronomy-station-components.ts');
 const {readCircle,evaluateCircle}=await import('../packages/workspace/src/intelligence-experiments.ts');
 assert.equal(studioDisplayNumber(1.25,'metre','centimetre'),125);
 assert.equal(studioDisplayNumber(125,'centimetre','metre'),1.25);
 assert.equal(studioDisplayNumber(.25,'grid','metre'),undefined);
 assert.equal(studioDisplayNumber(90,'degree','radian'),Math.PI/2);
 assert.equal(studioDisplayNumber(Math.PI/2,'radian','degree'),90);
 const piece=stationPiece('optics',0),base=emptyStation();
 for(const value of [stationProperties.tilt.min,20,stationProperties.tilt.max]){
  const next={...piece,tilt:value};
  assert(isStation({...base,objects:[next]}));
  const portable=stationPrototype(next);
  assert(isStationPrototype(portable));assert.equal(portable.tilt,value);
 }
 for(const value of [stationProperties.tilt.min-.001,stationProperties.tilt.max+.001,'20']){
  const next={...piece,tilt:value};
  assert(!isStation({...base,objects:[next]}));assert(!isStationPrototype(stationPrototype(next)));
 }
 const radians=readCircle({angle:90,radius:circleProperties.radius.max,unit:'rad'});
 assert.equal(radians.angle,90);assert.deepEqual(evaluateCircle(radians),evaluateCircle({...radians,unit:'deg'}));
 assert.throws(()=>readCircle({...radians,radius:'2'}),/FORMAT/);
});
