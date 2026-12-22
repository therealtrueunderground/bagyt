import test from 'node:test'
import assert from 'node:assert/strict'
import {studioExpression} from '../packages/workspace/src/studio-properties.ts'
import {cubeMatrix,scaleBar,simulationClock} from '../packages/workspace/src/spatial-view-tools.ts'

test('a numeric field understands school arithmetic and nothing else',()=>{
 for(const [text,value] of [['1.2 * 2',2.4],['1,5+0,25',1.75],['-(2+3)*2',-10],['10/4',2.5],['2--3',5],['.5',.5],['0.1+0.2',.3]])
  assert.equal(studioExpression(text),value,text)
 for(const text of ['','  ','1+','(2','2)','1/0','2 3','1.2.3','x','alert(1)','2**3','1e3','9'.repeat(90)])
  assert.equal(studioExpression(text),undefined,text)
})
test('the scale bar is a round length and exactly as long as it says',()=>{
 for(const unit of ['metre','centimetre','millimetre'])for(const metresPerPixel of [.00031,.0042,.01,.07,1.3]){
  const bar=scaleBar(metresPerPixel,unit)
  assert(bar.pixels<=110&&bar.pixels>43,unit+' '+metresPerPixel+' '+bar.pixels)
  assert(Math.abs(bar.pixels*metresPerPixel-bar.metres)<1e-9)
  assert(/^[125]0*$/.test(String(Number(bar.value.toPrecision(3))).replace(/^0\.0*/,'').replace('.','')),String(bar.value))
 }
 for(const broken of [0,-1,NaN,Infinity])assert.equal(scaleBar(broken,'metre'),null)
})
test('the clock keeps minutes, seconds and hundredths',()=>{
 assert.equal(simulationClock(0),'00:00.00');assert.equal(simulationClock(3.4166),'00:03.42')
 assert.equal(simulationClock(59.999),'01:00.00');assert.equal(simulationClock(754.5),'12:34.50')
})
test('the cube flips only the vertical axis of the screen',()=>{
 assert.equal(cubeMatrix([1,2,3,0,4,5,6,0,7,8,9,0,0,0,0,1]),'matrix3d(1,-2,3,0,-4,5,-6,0,7,-8,9,0,0,0,0,1)')
})
