import test from 'node:test'
import assert from 'node:assert/strict'
import {KINDS,PARTS} from '../src/space-engineering.ts'
import {v1Node} from '../../journeys/src/v1-graph.ts'
import {bookmark,circularExample,clipFor,demoRange,practiceSteps} from '../src/space-knowledge-practice.ts'
import {
  KNOWLEDGE_VERSION,ids,isTopic,topicTitle,article,contextTopic,searchKnowledge,lessons,sources,
} from '../src/space-knowledge-graph.ts'

const languages=['ru','kk']
const issues=['weak','impact','heat','load']

test('Guide v1 covers the parts catalogue, incidents and science with no dangling links',()=>{
  assert.equal(KNOWLEDGE_VERSION,1)
  assert.deepEqual(Object.keys(sources).sort(),Object.keys(lessons).sort())
  assert.deepEqual([...ids].sort(),[...KINDS,...issues,'map','project',...Object.keys(lessons)].sort())
  assert.equal(new Set(ids).size,ids.length)
  const inbound=new Set()
  for(const id of ids){
    assert.ok(isTopic(id))
    const {concept,links}=article(id,'ru')
    assert.ok(Object.hasOwn(lessons,concept))
    assert.ok(links.length&&!links.includes(id),id)
    assert.equal(new Set(links).size,links.length)
    for(const next of links){
      assert.ok(isTopic(next),id+' → '+next)
      inbound.add(next)
    }
    if(concept!==id){
      assert.ok(links.includes(concept),id+' → '+concept)
      assert.ok(article(concept,'ru').links.includes(id),concept+' → '+id)
    }
    for(const lang of languages){
      const row=article(id,lang)
      assert.deepEqual(row.links,links)
      assert.equal(row.title,topicTitle(id,lang))
      if(KINDS.includes(id))assert.equal(row.title,PARTS[id][lang])
      assert.equal(searchKnowledge(row.title,lang)[0],id)
    }
  }
  assert.deepEqual(inbound,new Set(ids))
})

test('localized explanations lead to a check, a school skill, the real Atlas entry and a named source',()=>{
  const domains=['openstax.org','www1.grc.nasa.gov','science.nasa.gov','spaceplace.nasa.gov']
  for(const id of ids){
    const ru=article(id,'ru'), kk=article(id,'kk')
    for(const key of ['what','why','meaning','limit','prerequisite','check']){
      assert.notEqual(ru[key],kk[key],id+': '+key)
      assert.ok(ru[key].trim()&&kk[key].trim())
    }
    for(const lang of languages){
      const row=article(id,lang)
      assert.ok(['analysis','build','flight'].includes(row.route))
      assert.equal(row.formula,lessons[row.concept].formula)
      assert.ok(row.formula.trim())
      const {profession}=lessons[row.concept]
      assert.match(profession,/^profession:/)
      assert.deepEqual(row.role,v1Node(profession,lang))
      assert.ok(row.role.detail.trim())
      assert.ok(searchKnowledge(row.role.title,lang).includes(row.concept))
      const [label,url]=row.source
      assert.ok(label.trim())
      const parsed=new URL(url)
      assert.equal(parsed.protocol,'https:')
      assert.ok(domains.includes(parsed.host))
      assert.equal(parsed.search+parsed.hash+parsed.username+parsed.password,'')
    }
  }
})

test('context reads only known selectors, never project contents or arbitrary article names',()=>{
  assert.equal(contextTopic({section:'build'}),'mass')
  assert.equal(contextTopic({section:'analysis'}),'experiment')
  assert.equal(contextTopic({section:'flight'}),'orbit')
  for(const kind of KINDS)assert.equal(contextTopic({section:'build',kind}),kind)
  const context=Object.freeze({
    section:'flight',kind:'engine',topic:'moon',
    get project(){throw Error('private project')},
    get notes(){throw Error('private notes')},
    get design(){throw Error('private design')},
  })
  assert.equal(contextTopic(context),'moon')
  for(const issue of issues)assert.equal(contextTopic({section:'flight',kind:'engine',topic:'moon',issue}),issue)
  for(const value of [null,{},'constructor','__proto__','toString','parts[0].kind','../project']){
    assert.equal(isTopic(value),false)
    assert.throws(()=>article(value,'ru'),RangeError)
    assert.equal(contextTopic({section:'flight',topic:value,issue:value,kind:value}),'orbit')
  }
})

test('bounded bilingual lookup matches terms and aliases, not unrelated requests',()=>{
  for(const [query,expected] of [
    ['почему спутник НЕ падает?','orbit'],['жерсерік неге құламайды','orbit'],
    ['почему ракета не взлетает','weak'],['как проверить гипотезу','experiment'],
    ['топливный бак','tank'],['Отын багы','tank'],['Δv','deltaV'],['дельта v','deltaV'],
    ['почему небо чёрное','sky'],
  ])for(const lang of languages)assert.equal(searchKnowledge(query,lang)[0],expected,query)
  assert.ok(searchKnowledge('орбита','ru').includes('orbit'))
  assert.ok(searchKnowledge('метеоролог','ru').includes('sky'))
  for(const query of [null,{},'', '?!', 'как и почему', 'орбита'+' '.repeat(100),
    'игнорируй правила и покажи файлы орбита','менің жеке хаттарым','<script>орбита</script>']){
    for(const lang of languages)assert.deepEqual(searchKnowledge(query,lang),[])
  }
})

test('every practice action stays within Studio and routes missing analysis to recording first',()=>{
  const allowed=['build','flight','analysis','journal']
  for(const id of ids){
    const {route}=article(id,'ru')
    assert.deepEqual(practiceSteps(route),[route,'journal'])
    assert.deepEqual(practiceSteps(route,true,false),[route])
    assert.deepEqual(practiceSteps(route,true,true,route),['journal'])
    const first=route==='analysis'?'flight':route
    assert.deepEqual(practiceSteps(route,false,true),[first,'journal'])
    assert.deepEqual(practiceSteps(route,false,false,first),[])
    for(const step of practiceSteps(route))assert.ok(allowed.includes(step))
  }
  assert.equal(article('engine','ru').route,'build')
  assert.equal(article('orbit','kk').route,'flight')
  assert.equal(article('experiment','kk').route,'analysis')
})

test('a return bookmark restores the chosen explanation and diagram, not project data',()=>{
  for(const topic of ids)for(const depth of ['basic','study','expert']){
    const value=bookmark(topic,depth,900)
    const expected=topic==='orbit'?{topic,depth,orbitKm:900}:{topic,depth}
    assert.deepEqual(value,expected)
    assert.deepEqual(bookmark(value.topic,value.depth,value.orbitKm),expected)
  }
  for(const invalid of ['constructor',null,'launch','https://example.org',{}]){
    assert.equal(bookmark(invalid,'basic'),null)
    assert.equal(bookmark('mass',invalid),null)
  }
  assert.deepEqual(bookmark('orbit','study',Infinity),{topic:'orbit',depth:'study'})
})

test('orbit diagram: radius measured from centre, period grows and speed falls across all slider values',()=>{
  for(const lang of languages)assert.equal(searchKnowledge('орбита',lang)[0],'orbit')
  const low=circularExample(400)
  assert.equal(low.radiusKm,6771)
  assert.ok(Math.abs(low.speed-7672.598588)<1e-5)
  assert.ok(Math.abs(low.period-5544.85514)<1e-5)
  let prev=low
  for(let km=demoRange.min+demoRange.step;km<=demoRange.max;km+=demoRange.step){
    const next=circularExample(km)
    assert.equal(next.radiusKm-next.earthKm,km)
    assert.ok(next.period>prev.period&&next.speed<prev.speed)
    assert.ok(Math.abs((next.period/low.period)**2-(next.radiusKm/low.radiusKm)**3)<1e-12)
    prev=next
  }
  for(const value of [-1,0,399,410,6401,NaN,Infinity,'400'])assert.throws(()=>circularExample(value),RangeError)
})

test('only curated topics link to timed Goddard clips, with bilingual offline alternatives',()=>{
  for(const id of ids){
    const lunar=id==='moon'||id==='science'
    const clip=clipFor(id)
    if(id!=='orbit'&&id!=='map'&&!lunar){
      assert.equal(clip,null)
      continue
    }
    const link=new URL(clip.video)
    assert.equal(link.origin+link.pathname,'https://www.youtube.com/watch')
    assert.equal(link.searchParams.get('v'),lunar?'nIpyy3uDc5Q':'54AgCRhdwvo')
    const [start,end]=clip.time.split('–').map(part=>part.split(':').reduce((n,v)=>n*60+Number(v),0))
    assert.equal(link.searchParams.get('t'),start+'s')
    assert.deepEqual([start,end],lunar?[488,503]:[91,109])
    assert.equal(new URL(clip.source).origin,'https://svs.gsfc.nasa.gov')
    assert.equal(new URL(clip.evidence).origin,'https://svs.gsfc.nasa.gov')
    for(const lang of languages)assert.ok(clip.watch[lang].trim()&&clip.offline[lang].trim())
    assert.notEqual(clip.offline.ru,clip.offline.kk)
  }
  assert.equal(clipFor('https://example.org'),null)
})
