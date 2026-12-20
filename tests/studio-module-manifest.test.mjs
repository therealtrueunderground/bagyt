import test from 'node:test'
import assert from 'node:assert/strict'
import {acceptModuleDefinitions,discoverStudioManifest,studioManifestLimit,studioModule} from '../packages/workspace/src/research-workspace-contract.ts'
import {astronomyProperties,studioAmount,trainingProperties} from '../packages/workspace/src/studio-properties.ts'
import {emptyAstronomy,isAstronomy} from '../packages/workspace/src/astronomy-domain.ts'
import {readTrainingParameters} from '../packages/workspace/src/intelligence-domain.ts'

const manifest=(id='museum-measures')=>({
 schema:1,id,version:3,kernel:1,documentKey:'bagyt-'+id+'-v1',formats:[1,2],route:'studio/'+id,
 workspace:'engineering',title:{ru:'Измерения в зале',kk:'Залдағы өлшеулер'},platforms:['desktop','web'],
 dependencies:[],capabilities:['measurement','journal'],
 properties:{angle:{kind:'number',label:{ru:'Угол',kk:'Бұрыш'},numeric:{unit:'degree',min:0,max:90,step:1}},
  task:{kind:'choice',label:{ru:'Режим',kk:'Режім'},choices:['compare','estimate']}},
 source:'Локальный учебный пример',license:'CC-BY-4.0',permissions:['canvas'],verification:'unreviewed',
})
const builtin=(id,version=1,dependencies=[])=>({...manifest(id),version,dependencies,
 source:'BAĞYT',verification:'bundled',permissions:['local-project']})
const parse=(v,known=[],platform='web')=>discoverStudioManifest(JSON.stringify(v),known,platform)
test('declarative discovery reads inert bilingual metadata with exact revisions, not a loader',()=>{
 const geometry=builtin('motion-lab',2),sample={...manifest(),dependencies:[{id:'motion-lab',version:2}]}
 let calls=0
 const def=studioModule(geometry,()=>{calls++;return {}},()=>{calls++;return true},()=>{calls++;return Promise.resolve({default:()=>null})})
 const result=parse(sample,Array.from(acceptModuleDefinitions([def]).values(),d=>d.manifest))
 assert.deepEqual(result.manifest,sample)
 assert.equal(calls,0)
 sample.title.kk='Кейін өзгертілген';sample.properties.angle.numeric.max=5;geometry.title.ru='Иная строка'
 assert.equal(result.manifest.title.kk,'Залдағы өлшеулер')
 assert.equal(result.manifest.properties.angle.numeric.max,90)
 assert.equal(def.manifest.title.ru,'Измерения в зале')
 assert.throws(()=>{result.manifest.dependencies[0].version=9},TypeError)
 assert.throws(()=>{def.manifest.formats.push(3)},TypeError)
 assert.deepEqual(parse({...sample,dependencies:[{id:'motion-lab',version:1}]},[def.manifest]),{issue:'dependency'})
 assert.deepEqual(parse({...sample,dependencies:[]},[],'mobile'),{issue:'compatibility'})
})
test('malformed, future, conflicting and over-sized declarations never become available modules',()=>{
 const sample=manifest(),local=builtin('motion-lab',2)
 for(const change of [{schema:2},{kernel:999}])assert.deepEqual(parse({...sample,...change}),{issue:'compatibility'})
 for(const change of [
  {title:{ru:'Есть',kk:''}},{title:{ru:'Предыдущее\u202e новое',kk:'Қазақша'}},{id:'name\n'},
  {documentKey:'bagyt-a-v00'},{route:'studio/museum/../known'},{formats:[]},{formats:[1,1]},
  {capabilities:['imaginary']},{previewMode:'unrecognized-setting'},
  {properties:{angle:{...sample.properties.angle,numeric:{unit:'degree',min:'0',max:90,step:1}}}},
  {properties:{angle:{...sample.properties.angle,numeric:{unit:'degree',min:0,max:1,step:2}}}},
  {properties:{angle:{...sample.properties.angle,numeric:{unit:'new-unit',min:0,max:1,step:.01}}}},
  {properties:{mode:{...sample.properties.task,choices:['compare','compare']}}},
  {dependencies:[{id:'motion-lab',version:1},{id:'motion-lab',version:2}]},
 ])assert.deepEqual(parse({...sample,...change}),{issue:'format'},JSON.stringify(change))
 for(const change of [{verification:'bundled'},{permissions:['network']},{permissions:['canvas','canvas']}])
  assert.deepEqual(parse({...sample,...change}),{issue:'policy'})
 for(const attr of ['id','route','documentKey'])assert.deepEqual(parse({...sample,[attr]:local[attr]},[local]),{issue:'collision'})
 assert.deepEqual(discoverStudioManifest('{bad',[],'web'),{issue:'format'})
 assert.deepEqual(discoverStudioManifest(JSON.stringify(sample)+' '.repeat(studioManifestLimit),[],'web'),{issue:'format'})
 assert.deepEqual(discoverStudioManifest('\uFEFF'+JSON.stringify(sample),[],'web').manifest,sample)
})
test('registry guards exact installed dependency, client, cycles and duplicate keys before any renderer',()=>{
 const geometry=builtin('motion-lab',2),different=builtin('other-tool',1,[{id:'motion-lab',version:2}])
 let loads=0
 const def=m=>({manifest:m,load:()=>{loads++;throw Error('not a declared action')}})
 assert.equal(acceptModuleDefinitions([def(geometry),def(different)]).size,2)
 assert.throws(()=>acceptModuleDefinitions([def(geometry),def({...different,route:geometry.route})]),/Unsupported/)
 assert.throws(()=>acceptModuleDefinitions([def(geometry),def({...different,dependencies:[{id:'motion-lab',version:1}]})]),/Unavailable/)
 assert.throws(()=>acceptModuleDefinitions([def({...geometry,platforms:['desktop']}),def(different)]),/Unavailable/)
 assert.throws(()=>acceptModuleDefinitions([def({...geometry,dependencies:[{id:'other-tool',version:1}]}),def(different)]),/Circular/)
 assert.equal(loads,0)
})
test('manifest scalar units are the same constraints enforced by Moon and training stores',()=>{
 const moon=emptyAstronomy(),{angle,latitude}=astronomyProperties
 for(const k of [angle.min,angle.max])assert(isAstronomy({...moon,a:{angle:k,latitude:latitude.min}}))
 for(const k of [angle.min-.01,angle.max+.01,'0',null])assert(!isAstronomy({...moon,a:{angle:k,latitude:0}}))
 assert(studioAmount(latitude.max,latitude))
 const {seed,epochs,rate}=trainingProperties
 const valid={kind:'regression',seed:seed.max,epochs:epochs.max,rate:rate.min}
 assert.deepEqual(readTrainingParameters(valid),valid)
 for(const patch of [{epochs:0},{epochs:12.5},{seed:'0'},{rate:rate.max+.001}])
  assert.throws(()=>readTrainingParameters({...valid,...patch}),/FORMAT/)
})
