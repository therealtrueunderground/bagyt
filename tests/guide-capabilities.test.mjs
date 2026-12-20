import test from 'node:test'
import assert from 'node:assert/strict'
import {answerFor,initialTurn,nextTurn,recommend,createGuideAdapter,movesFor} from '../packages/workspace/src/guide-core.ts'
import {makeGuideRegistry,currentGuideTool,findGuideTool,researchGuideVersion} from '../packages/workspace/src/guide-capabilities.ts'
import {researchGuideLink} from '../packages/workspace/src/guide-research.ts'
import {guideRecords,guideRecordText} from '../packages/workspace/src/guide-observations.ts'
import {observationSheet} from '../packages/workspace/src/studio-observation.ts'
import {careerLesson} from '../packages/workspace/src/learning-catalog.mjs'

const manifest={schema:1,id:'astro-research',route:'studio/fixture',version:1,
 title:{ru:'Наблюдения',kk:'Бақылаулар'},platforms:['web']}
const fixture=(patch={},client='web',lesson=careerLesson)=>makeGuideRegistry(client,[{manifest:{...manifest,...patch}}],lesson,()=>undefined)
const host={section:manifest.id,client:'web',locale:'ru',registry:fixture(),research:{tool:'photometry'}}

test('Missing platform, module version, translation or route suppresses the action, not a guessed fallback',()=>{
 assert.equal(researchGuideVersion,2)
 assert.equal(host.registry.size,4)
 assert.equal(host.registry.get('photometry').open.href,'#studio/fixture')
 for(const registry of [fixture({},'desktop'),fixture({},'mobile'),fixture({version:2}),fixture({schema:2}),
  fixture({id:'future-module'}),fixture({route:'missing-route'}),fixture({route:'studio/../learn'}),fixture({title:{ru:'test'}}),
  fixture({},'web',(id,lang)=>lang==='ru'?careerLesson(id,lang):null)]){
  const context={...host,registry}
  assert.equal(registry.size,0)
  assert.equal(initialTurn(context,'Есть ли фотометрия?').unverified,true)
  assert.equal(researchGuideLink(context,false),undefined)
  assert.match(answerFor(context,initialTurn(context,'','plan')),/нет сведений/)
 }
 assert.equal(currentGuideTool({...host,research:{tool:'data'}},false),undefined)
 assert.equal(currentGuideTool({...host,research:{tool:'toString'}},false),undefined)
 assert.equal(findGuideTool({...host,assessed:true},'фотометрия'),undefined)
})

test('Lookup binds the full bilingual query, never private input or a partial keyword, and bypasses providers',async()=>{
 for(const [locale,questions] of [['ru',['Есть ли в BAĞYT фотометрия?','Как открыть фотометрию звёзд?','фотометрия']],
  ['kk',['BAĞYT ішінде фотометрия бар ма?','Жұлдыз фотометриясын қайдан табамын?']]]){
  const context={...host,locale,selected:'PRIVATE',project:'PRIVATE',diagnostic:'PRIVATE'}
  for(const q of questions){
   const turn=initialTurn(context,q)
   assert.equal(turn.feature,'photometry',q);assert.deepEqual(movesFor(turn),['question'])
   assert.doesNotMatch(answerFor(context,turn),/PRIVATE/)
   let calls=0
   await recommend(context,turn,createGuideAdapter(async()=>{calls++;return 'question'}),new AbortController().signal)
   assert.equal(calls,0)
  }
  for(const q of ['Есть ли фотометрия с голограммами?','Фотометрия мен голограмма бар ма?','Как открыть несуществующую вкладку?']){
   assert.equal(initialTurn(context,q).unverified,true,q)
  }
  assert.equal(findGuideTool(context,'фотометрия'+' '.repeat(500)),undefined)
 }
})

test('Record context uses only a known scalar, keeps a real zero, distinguishes selected / latest / legacy / empty',async()=>{
 const sheet=observationSheet('astro-research','moon-fraction-v1','PRIVATE','PRIVATE',[['PRIVATE','PRIVATE','']],[['B.fraction',0,'%']])
 const records=guideRecords(2,sheet,true)
 assert.deepEqual(records,{count:2,selected:true,reading:{name:'B.fraction',value:0,unit:'%'}})
 assert.equal(guideRecords(-1,sheet),undefined)
 assert.match(guideRecordText(records,'ru'),/Выбранная запись: доля света B 0%/)
 assert.match(guideRecordText(guideRecords(2,sheet),'kk'),/Соңғы жазба: B жарық үлесі 0%/)
 assert.match(guideRecordText(guideRecords(1),'ru'),/не передано/)
 assert.match(guideRecordText(guideRecords(0,sheet),'kk'),/жазба жоқ/)
 for(const [v,u] of [[1,'PRIVATE'],['PRIVATE','%'],[Infinity,'%']]){
  const bad=observationSheet('astro-research','moon-fraction-v1','PRIVATE','PRIVATE',[],[['B.fraction',v,u]])
  assert.equal(guideRecords(1,bad).reading,undefined)
 }
 const context={...host,research:{tool:'moon',records},localSlot:'PRIVATE',selected:'PRIVATE'}
 const turn=initialTurn(context,'','plan')
 assert.match(answerFor(context,turn),/доля света B 0%/)
 let received
 await recommend(context,turn,createGuideAdapter(async request=>{received=request;throw Error('offline')}),new AbortController().signal)
 assert(received);assert.doesNotMatch(JSON.stringify(received),/PRIVATE|fraction|records|reading|moon|registry|research|fixture/)
 assert.doesNotMatch(answerFor(context,turn),/PRIVATE/)
})

// Real accepted manifests, actual routes and learning materials, not source-text checks.
// The middleware-only server never opens a port or starts a client.
test('All 20 current Studio tools resolve on each accepted client in both languages',async()=>{
 const {createServer}=await import('vite')
 const server=await createServer({configFile:false,server:{middlewareMode:true,hmr:false,watch:null},
  optimizeDeps:{noDiscovery:true},cacheDir:'.cache/guide-capabilities/vite'})
 try{
  const {registeredModules,studioRoute}=await server.ssrLoadModule('/packages/workspace/src/workspace-modules.tsx')
  const {knowledgeNode,knowledgeAddress}=await server.ssrLoadModule('/packages/workspace/src/knowledge-network.ts')
  const required=['spatial','sensor','program','library','console','experiments','vector','moon','photometry','mission','station',
   'plot','data','circle','journal','study','algorithms','source-trace','fair-route','poster-lab']
  for(const client of ['web','desktop','mobile']){
   const registry=makeGuideRegistry(client,registeredModules.values(),careerLesson,knowledgeNode)
   assert.deepEqual([...registry.keys()].sort(),[...required].sort())
   assert.deepEqual(new Set([...registry.values()].map(row=>row.module)),new Set(registeredModules.keys()))
   for(const [id,row] of registry){
    const def=registeredModules.get(row.module)
    assert.equal(studioRoute(row.open.href.slice(1),client),row.module)
    assert.equal(row.revision,def.manifest.version)
    for(const locale of ['ru','kk']){
     const context={section:row.module,client,locale,registry,research:{tool:id}}
     const request=locale==='ru'?'Есть ли '+row.label.ru+'?':row.label.kk+' бар ма?'
     assert.equal(initialTurn(context,request).feature,id,request)
     assert(answerFor(context,initialTurn(context,request)).includes(row.label[locale]))
     const active=currentGuideTool(context,false);assert.equal(active,id)
     const link=researchGuideLink(context,false)
     const [prefix,material]=link.href.split('/')
     if(prefix==='#learn')assert(link[locale].includes(careerLesson(material,locale).title))
     else{
      assert.equal(knowledgeAddress(link.href),material)
      assert.equal(knowledgeNode(material).activity,id)
      assert(link[locale].includes(knowledgeNode(material).title[locale]))
     }
     const t=initialTurn(context,'','plan')
     assert.equal(t.topic,{'int-research':'data','astro-research':'sky','motion-lab':'workshop',spatial:'engineering','knowledge-notebook':'atlas'}[row.module])
     const steps=[t,nextTurn(t),nextTurn(nextTurn(t))].map(turn=>answerFor(context,turn))
     assert.equal(new Set(steps).size,3,id)
     assert(steps.every(s=>s.length>20&&!s.includes('undefined')))
    }
   }
  }
 }finally{await server.close()}
})
