const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs/promises')
const path=require('node:path')
const ROOT=process.env.BAGYT_URL||'http://127.0.0.1:46348/app/'
const dest=process.env.BAGYT_EVIDENCE||'.cache/qa-1612-a4/project-boundaries'
const sleep=n=>new Promise(r=>setTimeout(r,n))
const decoder=()=>new TextDecoder()
;(async()=>{
 await fs.mkdir(dest,{recursive:true})
 const profile=await fs.mkdtemp(path.join(path.resolve(dest),'profile-'))
 let context=await chromium.launchPersistentContext(profile,{headless:true,viewport:{width:1440,height:900},args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 let p=context.pages()[0]??await context.newPage(),errors=[],remote=[],results={}
 const watch=page=>{page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());page.on('request',r=>{
  if(/^https?:/.test(r.url())&&new URL(r.url()).origin!==new URL(ROOT).origin)remote.push(r.url())
 })}
 watch(p)
 const q=s=>p.locator(s)
 const click=async s=>q(s).first().click({timeout:9500})
 async function panel(name){const b=q('[data-sp-panel="'+name+'"]');if((await b.getAttribute('aria-expanded'))!=='true')await b.click()}
 const field=(key)=>q('[data-sp-field="'+key+'"]')
 async function set(key,v){const f=field(key);await f.fill(String(v));await f.press('Enter')}
 const item=(k,i=0)=>q('[data-sp-object="'+k+'"]').nth(i)
 const check=async(expression,arg)=>p.waitForFunction(expression,arg,{timeout:12000})
 async function saved(){await check(()=>document.querySelector('[data-sp-save-status]')?.textContent==='Сохранено')}
 async function shot(name){await p.screenshot({path:path.join(dest,name+'.png')})}
 try{
  await p.goto(ROOT+'#studio');await click('[data-hub-action=engineering]')
  await q('[data-sp-studio]').waitFor({timeout:9000})
  await panel('library')
  await click('[data-sp-insert=plane]')
  await click('[data-sp-insert=support]')
  await item('plane').click({modifiers:['Shift']})
  await click('[data-sp-group]');await click('[data-sp-prefab]')
  await q('.sp-dialog input').fill('Опора для измерений')
  await q('.sp-dialog button[type=submit]').click()
  await q('.sp-dialog').waitFor({state:'detached'})
  await click('[data-sp-save]');await saved()
  const previous=await item('group').getAttribute('data-id')
  await click('[data-sp-new]')
  await q('[data-sp-studio]').waitFor()
  await check(()=>document.querySelectorAll('[data-sp-object]').length===0)
  await panel('library')
  await q('.sp-prefabs button').getByText('Опора для измерений').click()
  assert.equal(await item('group').count(),1)
  assert.notEqual(await item('group').getAttribute('data-id'),previous)
  assert.equal(await item('support').count(),1)
  await panel('library')
  const input=q('.sp-studio input[type=file]:not([data-sp-component-file])')
  const invalid={asset:{version:'2.0'},scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0}}]}], buffers:[{
    byteLength:36,uri:'https://example.invalid/synthetic-mesh.bin'
  }],accessors:[{}],bufferViews:[{}]}
  await input.setInputFiles({name:'no-network.gltf',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(invalid))})
  await q('.sp-status [role=alert]').getByText(/не импортирована/).waitFor()
  assert.equal(await item('mesh').count(),0)
  const file='o Calibration\nv 0 0 0\nv 1 0 0\nv 0 1 0\nv 0 0 1\nf 1 3 2\nf 1 2 4\nf 2 3 4\nf 1 4 3\n'
  await input.setInputFiles({name:'neutral.obj',mimeType:'text/plain',buffer:Buffer.from(file)})
  await item('mesh').waitFor()
  await click('[data-sp-save]');await saved()
  await shot('01-component-reused-and-mesh')
  let savedUrl=p.url()
  await item('mesh').click();await set('positionX',.718)
  assert.match(await q('[data-sp-save-status]').innerText(),/несохранённые/)
  await p.close({runBeforeUnload:false})
  p=await context.newPage();watch(p)
  await p.goto(savedUrl)
  await click('[data-sp-restore-draft]')
  await item('mesh').click()
  if(await q('.sp-inspector').isHidden())await click('.sp-toolbar button[aria-controls]')
  assert.equal(Number(await field('positionX').inputValue()),.718)
  await click('[data-sp-save]');await saved()
  await shot('02-draft-restored')
  const first=p
  const second=await context.newPage();watch(second)
  await second.goto(savedUrl);p=second
  await item('mesh').click()
  if(await q('.sp-inspector').isHidden())await click('.sp-toolbar button[aria-controls]')
  await set('positionX',.975)
  p=first;await item('mesh').click();await set('positionX',.819)
  await click('[data-sp-save]');await saved()
  p=second;await click('[data-sp-save]')
  await check(()=>/Другая вкладка/.test(document.querySelector('[data-sp-save-status]')?.textContent??''))
  await q('.sp-document button').filter({hasText:'Экспорт'}).click()
  const recovered=JSON.parse(await q('dialog [data-transfer-json]').inputValue()).extensions['bagyt-spatial-scene-v1']
  assert.equal(recovered.nodes.find(x=>x.kind==='mesh').position[0],.975)
  await shot('03-cas-export')
  p=first;await first.reload();await item('mesh').click()
  assert.equal(Number(await field('positionX').inputValue()),.819)
  results.engineering={reusedComponent:true,importLocalOBJ:true,rejectedExternalGLTF:true,draftRecovered:.718,accepted:.819,conflictCopy:.975}
  await first.goto(ROOT+'#studio')
  await click('[data-hub-action=geometry]');await q('[data-geo-workspace]').waitFor({timeout:12000})
  assert.match(await q('[data-geo-distance]').innerText(),/^8[,.]062$/)
  const bx=q('[data-geo-coordinate=bx]');await bx.fill('0');await bx.press('Enter')
  assert.equal(await q('[data-geo-distance]').innerText(),'5')
  await q('[data-geo-axis]').selectOption('y')
  assert.equal(await q('[data-geo-projection]').innerText(),'4')
  await click('[data-geo-undo]');assert.equal(await q('[data-geo-projection]').innerText(),'3')
  await click('[data-geo-save]')
  await check(()=>document.querySelector('[data-geo-save-state]')?.textContent==='Сохранено')
  await first.reload()
  assert.equal(await q('[data-geo-distance]').innerText(),'5')
  assert.equal(await q('[data-geo-projection]').innerText(),'3')
  await shot('04-independent-geometry')
  results.registration={module:'motion-lab',distance:5,projection:3,coldReload:true}
  await context.waitForEvent('serviceworker',{timeout:1000}).catch(()=>{})
  await check(()=>!!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await first.reload()
  assert.equal(await q('[data-geo-distance]').innerText(),'5')
  assert.equal(await q('[data-geo-projection]').innerText(),'3')
  await context.setOffline(false)
  results.offlineGeometry=true
  assert.deepEqual(errors,[])
  assert.deepEqual(remote,[])
  await fs.writeFile(path.join(dest,'result.json'),JSON.stringify({...results,errors,remote},null,2))
  console.log(results)
 }catch(e){console.error(e);await shot('failed').catch(()=>{});process.exitCode=1}
 finally{
  await context.close()
  await fs.rm(profile,{recursive:true,force:true})
 }
})().catch(e=>{console.error(e);process.exitCode=1})

