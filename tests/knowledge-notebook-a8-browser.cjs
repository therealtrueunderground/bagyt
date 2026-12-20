const assert=require('node:assert/strict')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const fs=require('node:fs/promises'),path=require('node:path')
const base=new URL(process.env.BAGYT_URL),out=process.env.BAGYT_EVIDENCE
assert.equal(base.hostname,'127.0.0.1');assert(out)
const migrationKey='bagyt.knowledge.v1.source-trace.'
const raw=JSON.stringify({kind:'source-trace',archive:0,date:0,source:'',line:'',note:'Ескі дерек — авторский черновик'})
;(async()=>{
 await fs.mkdir(out,{recursive:true})
 const browser=await chromium.launch({args:['--no-sandbox']})
 let p
 const errors=[],foreign=[]
 try{
  const open=async (lang,width)=>{
   const c=await browser.newContext({viewport:{width,height:900}})
   p=await c.newPage();p.setDefaultTimeout(10000)
   p.on('pageerror',e=>errors.push(String(e)))
   p.on('request',r=>{const u=new URL(r.url());if(/^https?:$/.test(u.protocol)&&u.origin!==base.origin)foreign.push(u.origin)})
   await p.goto(new URL('?lang='+lang+'#knowledge',base).href)
   return c
  }
  const q=s=>p.locator(s)
  const click=s=>q(s).click()
  const action=async name=>{
   const target='[data-knowledge-'+name+']'
   if(!await q(target).isVisible())await click('details[data-knowledge-actions] summary')
   await click(target)
  }
  const importJSON=async json=>{
   await action('import')
   await q('[data-transfer-json]').fill(json)
   await click('[data-transfer-submit]')
   await click('[data-action=accept-import]')
   await q('[data-practice-snapshot]').first().waitFor()
  }
  const shot=async name=>{assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' overflow');await p.screenshot({path:path.join(out,name+'.png')})}
  const a=await open('ru',1440)
  await p.evaluate(([key,content])=>{localStorage.setItem(key+'draft',content);localStorage.setItem(key+'shelf','{bad')},[migrationKey,raw])
  await click('[data-knowledge-notebook]')
  await q('[data-knowledge-workspace]').waitFor()
  await q('[data-practice-storage-error]').waitFor()
  await click('[data-knowledge-migrate]')
  assert.equal(await q('[data-field=note]').inputValue(),'Ескі дерек — авторский черновик')
  await q('[data-field=snapshot-title]').fill('Архив: ограничение доказательств')
  await click('[data-practice-save]')
  await click('[data-knowledge-save]')
  await q('[data-knowledge-save-status]').getByText('Проект сохранён.',{exact:true}).waitFor()
  assert.deepEqual(await p.evaluate(k=>[localStorage.getItem(k+'draft'),localStorage.getItem(k+'shelf')],migrationKey),[raw,'{bad'])
  await shot('01-ru-migrated')
  await action('export')
  const json=await q('[data-transfer-json]').inputValue()
  await fs.writeFile(path.join(out,'web-export.json'),json)
  assert(json.includes('bagyt-knowledge-notebook-v1'));assert(json.includes('Архив: ограничение доказательств'))
  await p.keyboard.press('Escape')
  await q('[data-field=note]').fill('Черновик вне сохранённой ревизии')
  await p.reload()
  await q('[data-studio-recover-edit=restore]').waitFor()
  await shot('02-ru-recovery')
  await click('[data-studio-recover-edit=restore]')
  assert.equal(await q('[data-field=note]').inputValue(),'Черновик вне сохранённой ревизии')
  await a.close()
  const b=await open('kk',390)
  await click('[data-knowledge-notebook]')
  await importJSON(json)
  assert.equal(await q('[data-field=note]').inputValue(),'Ескі дерек — авторский черновик')
  assert.match(await q('[data-practice-snapshot]').innerText(),/Архив: ограничение доказательств/)
  assert.equal(await q('[data-studio-recovery]').count(),0)
  await shot('03-kk-clean-import')
  await action('projects')
  await q('[data-project-slot]') .first().waitFor()
  await shot('04-kk-project-shelf')
  await b.close()
  let roundTrip=null
  const nativePath=process.env.BAGYT_NOTEBOOK_NATIVE_JSON
  if(nativePath){
   const sourcePath=process.env.BAGYT_NOTEBOOK_WEB_SOURCE_JSON
   assert(path.isAbsolute(nativePath)&&sourcePath&&path.isAbsolute(sourcePath),'Pin the exact Web file imported by Desktop')
   const native=await fs.readFile(nativePath,'utf8')
   const original=JSON.parse(await fs.readFile(sourcePath,'utf8'))
   const key='bagyt-knowledge-notebook-v1'
   assert.equal(JSON.parse(native).id,original.id)
   const source=original.extensions[key], returned=JSON.parse(native).extensions[key]
   const active=returned.active,expected=returned.pages[active]
   assert(expected.draft.note)
   assert.notEqual(expected.draft.note,source.pages[active].draft.note)
   assert.deepEqual(expected.snapshots,source.pages[active].snapshots)
   const c=await open('ru',390)
   await click('[data-knowledge-notebook]')
   await importJSON(native)
   const prove=async ()=>{
    assert.equal(await q('[data-knowledge-exercise="'+active+'"]').getAttribute('aria-pressed'),'true')
    assert.equal(await q('[data-field=note]').inputValue(),expected.draft.note)
    assert.equal(await q('[data-practice-snapshot]').count(),expected.snapshots.length)
    for(const [i,s] of expected.snapshots.entries()){
     const item=q('[data-practice-snapshot]').nth(i)
     assert((await item.innerText()).includes(s.title))
     await item.getByRole('checkbox').check()
     assert((await q('[data-practice-compare] article').allTextContents()).some(text=>text.includes(s.title)&&text.includes(s.draft.note)))
    }
   }
   await prove();await shot('05-roundtrip-native-import')
   await p.reload();await q('[data-practice-snapshot]').first().waitFor()
   await prove();await shot('06-roundtrip-native-reload')
   roundTrip={passed:true,active,snapshotCount:expected.snapshots.length,webReload:true}
   await c.close()
  }
  assert.deepEqual(errors,[]);assert.deepEqual(foreign,[])
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({passed:true,roundTripWebNativeWeb:roundTrip,migrationSourceUntouched:true,recoveredDraft:true,independentImport:true,platform:'Chromium',source:'/app/#knowledge',errors,foreign},null,2))
 }catch(e){if(p)await p.screenshot({path:path.join(out,'failure.png')}).catch(()=>{});throw e}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
