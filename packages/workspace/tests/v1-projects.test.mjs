import test from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {createElement as h} from 'react'
import {renderToStaticMarkup as html} from 'react-dom/server'
import {createServer} from 'vite'
import {matchingProjects, projectRows} from '../src/v1-projects-model.ts'

const shelf = [
  {slot:'legacy',title:'Гид 12',revision:21},
  {slot:'broken',title:null,revision:null},
  {slot:'second',title:'Гид 2',revision:1},
  {slot:'guide',title:'Гид 12',revision:9},
  {slot:'field',title:'Көлдегі Әуен',revision:3}
]
const rows = projectRows(shelf,['guide','legacy'])
const slots = found=>found.map(row=>row.slot)

test('Unreadable slots never become projects. Duplicate numbering survives filtering.',()=>{
  assert.equal(rows.length,4)
  assert.ok(!slots(rows).includes('broken'))
  assert.equal(rows[0].label,'Гид 12 · #1')
  assert.equal(rows[2].label,'Гид 12 · #4')
  assert.deepEqual(slots(matchingProjects(rows,'ru',' #4  ГИД ',true,'desc')),['guide'])
  assert.deepEqual(slots(matchingProjects(rows,'ru','',true,'asc')),['legacy','guide'])
  assert.equal(rows[2].pin,0)
  assert.equal(rows[0].pin,1)
})
test('Names sort naturally without reordering the shelf or claiming revisions are timestamps.',()=>{
  assert.deepEqual(slots(matchingProjects(rows,'ru','гид',false,'asc')),['second','legacy','guide'])
  assert.deepEqual(slots(matchingProjects(rows,'ru','гид',false,'desc')),['guide','legacy','second'])
  assert.deepEqual(slots(matchingProjects(rows,'ru','гид',false,'active','guide')),['guide','second','legacy'])
  assert.deepEqual(slots(rows),['legacy','second','guide','field'])
})
test('Kazakh search honours distinct letters and finds all query words in any order.',()=>{
  assert.deepEqual(slots(matchingProjects(rows,'kk',' ӘУЕН  көл ',false,'asc')),['field'])
  assert.deepEqual(slots(matchingProjects(rows,'kk','кол',false,'asc')),[])
  assert.deepEqual(slots(matchingProjects(rows,'kk','Әуен',true,'active')),[])
})

// Check the actual translated component states, not pixels or browser events.
test('Project + Path markup in both languages and all three modes',async()=>{
  const server=await createServer({
    root:fileURLToPath(new URL('../',import.meta.url)), configFile:false, appType:'custom',
    server:{middlewareMode:true,hmr:false,ws:false,watch:null},
    optimizeDeps:{noDiscovery:true,include:[]}
  })
  try {
    const {V1Projects}=await server.ssrLoadModule('/src/v1-projects.tsx')
    const {V1Path}=await server.ssrLoadModule('/src/v1-path.tsx')
    const entries=[{title:'<Көл>',slot:'project:1',revision:2},{title:'<Көл>',slot:'project:2',revision:55},{title:null,slot:'bad',revision:null}]
    for (const lang of ['ru','kk']) for (const mode of ['guided','compare','studio']) {
      const props={lang,mode,entries,activeSlot:'project:1',busy:false,blocked:false,failed:false,pins:['project:2'],
        tools:['light','guide','plan'].map(id=>({id,label:id}))}
      const result=html(h(V1Projects,props))
      assert.equal((result.match(/data-new-work=/g)||[]).length,3)
      assert.equal((result.match(/data-project-slot=/g)||[]).length,2)
      assert.equal((result.match(/data-duplicate-project=/g)||[]).length,2)
      assert.equal((result.match(/data-history=/g)||[]).length,2)
      assert.equal((result.match(/data-copy-version=/g)||[]).length,0,'no past document in the initial DOM')
      assert.ok(!html(h(V1Projects,{...props,entries:[{slot:'one',revision:1,title:'Одна'}]})).includes('data-history='))
      assert.ok(!result.includes('="bad"'))
      assert.ok(!result.includes('<img'))
      assert.ok(result.includes('&lt;Көл&gt; · #2'))
      const locked=html(h(V1Projects,{...props,blocked:true}))
      const actions=locked.match(/<button [^>]*data-(?:new-work|project-slot|duplicate-project|shelf-import|history)[^>]*>/g)
      assert.equal(actions.length,10)
      assert.ok(actions.every(button=>button.includes('disabled=')))
      assert.ok(html(h(V1Projects,{...props,entries:null,failed:true})).includes('role="alert"'))
      const view=html(h(V1Path,{lang,mode,entries,state:{v:1,pins:props.pins,note:'<private>'}}))
      assert.ok(view.includes('data-v1-path-project="project:2"') && !view.includes('project:1'))
      assert.ok(view.includes('&lt;private&gt;'))
    }
  } finally {await server.close()}
})
