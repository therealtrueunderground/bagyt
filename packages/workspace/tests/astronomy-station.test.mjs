import {test} from 'node:test'
import assert from 'node:assert/strict'
import {emptyAstronomy,isAstronomy} from '../src/astronomy-domain.ts'
import {emptyStation,exampleStation,isStation,measureStation,snapshotStation} from '../src/astronomy-station-domain.ts'

test('the station reacts to editable geometry and lamp settings, not a fixed output sequence',()=>{
 const s=exampleStation();assert.ok(isStation(s))
 assert.equal(measureStation(emptyStation()).status,'empty')
 assert.equal(measureStation({...s,objects:s.objects.filter(x=>x.kind!=='panel')}).status,'unpowered')
 assert.equal(measureStation(s).status,'shade')
 const changed={...s,objects:s.objects.map(x=>x.kind==='screen'?{...x,z:2.25}:x)}
 const bright=measureStation(changed)
 assert.equal(bright.status,'clear');assert.ok(bright.signal>40)
 const blue=measureStation({...changed,setup:{...s.setup,filter:'blue',exposure:1}})
 assert.equal(blue.status,'weak');assert.ok(blue.signal<bright.signal)
 assert.equal(measureStation({...changed,objects:changed.objects.map(x=>x.kind==='optics'?{...x,x:-9}:x)}).status,'distance')
 assert.equal(measureStation({...changed,objects:changed.objects.map(x=>x.kind==='sample'?{...x,tilt:88}:x)}).status,'shade')
})
test('journal stores an immutable failed and corrected scene, compatible with the older moon document',()=>{
 const at='2026-12-16T08:00:00.000Z'
 const failed=snapshotStation(exampleStation(),'Shade lowers the signal','Shade observed',at,'initial')
 assert.ok(isAstronomy(emptyAstronomy()))
 assert.ok(isAstronomy({...emptyAstronomy(),station:failed}))
 const current={...failed,objects:failed.objects.map(x=>x.kind==='screen'?{...x,z:2.25}:x)}
 const fixed=snapshotStation(current,'Move the screen','Signal restored',at,'fixed')
 assert.equal(fixed.journal[0].observation.status,'clear')
 assert.equal(fixed.journal[1].observation.status,'shade')
 assert.equal(fixed.journal[1].objects.find(x=>x.kind==='screen').z,0)
 assert.throws(()=>{fixed.journal[1].objects[0].y=4},TypeError)
 assert.ok(isStation(JSON.parse(JSON.stringify(fixed))))
 assert.ok(!isStation({...fixed,journal:[{...fixed.journal[0],observation:{...fixed.journal[0].observation,signal:99}}]}))
 assert.ok(!isStation({...fixed,setup:{...fixed.setup,exposure:1.4}}))
})

test('station catalogue placements keep exact definitions and cannot overwrite earlier experiments',async()=>{
 const {stationApplyParts,stationComponentLibrary,stationPrototype}=await import('../src/astronomy-station-components.ts')
 const stage=exampleStation()
 const panel=stage.objects.find(part=>part.kind==='panel')
 const preset=stationPrototype(panel)
 const definition=stationComponentLibrary.define('panel-a',1,'Музейная панель',preset)
 const replaced=stationComponentLibrary.define('panel-a',2,'Панель с новым углом',{...preset,angle:180})
 const frozen=stationComponentLibrary.write([definition,replaced].reduce(stationComponentLibrary.append,stationComponentLibrary.read(null)))
 const old=stationComponentLibrary.read(frozen)
 const selected=stationComponentLibrary.enableRevision(old,'panel-a@2',false)
 assert.equal(stationComponentLibrary.state(old.entries[0],selected),'ready')
 assert.equal(stationComponentLibrary.state(old.entries[1],selected),'disabled')
 const placed=stationApplyParts(stage,[{payload:preset,title:'Панель',origin:{id:definition.id,revision:definition.revision}}],()=> 'museum-panel-synthetic')
 assert.equal(placed.objects.at(-1).origin.revision,1)
 assert.deepEqual(placed.objects.slice(0,-1),stage.objects)
 const measured=snapshotStation(placed,'Прогноз с прежней деталью.','Панель осталась прежней.')
 const o=measured.journal[0].objects.at(-1).origin
 assert.deepEqual(o,{id:'panel-a',revision:1})
 assert(Object.isFrozen(o));assert.equal(isStation(measured),true)
 assert.equal(stationApplyParts(placed,[{payload:preset,title:'Панель',origin:{id:'panel-a',revision:1}}],()=>placed.objects[0].id),null)
 assert.equal(stationApplyParts(placed,[{payload:{...preset,angle:999},title:'Повреждение',origin:{id:'panel-a',revision:1}}]),null)
 assert.equal(stationApplyParts(placed,[{payload:preset,title:'Лишняя деталь',origin:{id:'stock:sample',revision:1}}]),null)
 assert.equal(stationComponentLibrary.write(old),frozen)
})
