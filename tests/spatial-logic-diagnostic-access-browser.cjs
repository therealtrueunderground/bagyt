// Authored virtual lamp programs in the real editor; no external access or physical devices.
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs/promises')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const before=new URL(process.env.BAGYT_BEFORE),after=new URL(process.env.BAGYT_URL)
for(const u of [before,after])assert(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.pathname==='/app/')
assert.notEqual(before.origin,after.origin)
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/logic-editor-access')
assert(out.startsWith(path.resolve('.cache')+path.sep))
const result={before:before.href,after:after.href,checks:[],outside:[],errors:[]}
const textCases=[
 {id:'ST',start:'(* Строка учебного примера *)\n'.repeat(31),wrong:'LAMP := ;\n',correct:'LAMP := NOT SENSOR;\n',row:32,column:9},
 {id:'IL',start:'LD SENSOR\n'.repeat(27),wrong:'NOT SENSOR\nST LAMP\n',correct:'NOT\nST LAMP\n',row:28,column:5},
]
async function run(b,u,lang,width){
 const changed=u.href===after.href,narrow=width===320,tag=(changed?'after':'before')+'-'+lang+'-'+width
 const ctx=await b.newContext({locale:lang,viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block',
  forcedColors:narrow?'active':'none',colorScheme:narrow?'dark':'light'})
 await ctx.route('**/*',r=>{
  const url=new URL(r.request().url())
  if(url.origin===u.origin)return r.continue()
  result.outside.push(url.origin);return r.abort()
 })
 let p
 const open=async href=>{
  p=await ctx.newPage();p.setDefaultTimeout(9500);p.on('pageerror',e=>result.errors.push(String(e)))
  await p.goto(href)
  if(narrow)await p.evaluate(()=>document.documentElement.style.setProperty('font-size','200%','important'))
 }
 const q=s=>p.locator(s),logic=(name,value)=>q('[data-logic-'+name+(value===undefined?'':'="'+value+'"')+']')
 const code=()=>logic('text'),dialog=()=>q('dialog.sl-dialog[open]')
 const snapshot=async(label,element)=>{
  await element.evaluate(e=>e.scrollIntoView({block:'center'}))
  const bounds=await p.evaluate(()=>({doc:document.documentElement.scrollWidth,width:innerWidth,
   dialog:document.querySelector('.sl-dialog[open]')?.scrollWidth,client:document.querySelector('.sl-dialog[open]')?.clientWidth}))
  if(changed&&(bounds.doc>width+1||bounds.dialog>bounds.client+2)){
   result.overflow=await dialog().evaluate(root=>{
    root.scrollLeft=0
    const right=root.getBoundingClientRect().right
    return [...root.querySelectorAll('*')].flatMap(el=>{
     if(!el.clientWidth)return []
     const b=el.getBoundingClientRect(),cs=getComputedStyle(el)
     return b.right>right+2||el.scrollWidth>el.clientWidth+12?
      [{tag:el.tagName,cls:el.className,text:el.textContent?.trim().slice(0,42),right:b.right,width:el.clientWidth,content:el.scrollWidth,
        whiteSpace:cs.whiteSpace,overflow:cs.overflowX}]:[]
    }).slice(0,35)
   })
   assert.fail(JSON.stringify(bounds))
  }
  await p.screenshot({path:path.join(out,tag+'-'+label+'.png'),animations:'disabled'})
 }
 const editor=async()=>{
  const pane=q('[data-sp-panel=program]')
  if(await pane.getAttribute('aria-expanded')!=='true')await pane.click()
  await logic('expand').press('Enter')
  await dialog().waitFor()
 }
 const blank=async language=>{
  if(await logic('language').inputValue()!==language)await logic('language').selectOption(language)
  else await logic('example').press('Enter')
  await logic('blank').press('Enter')
 }
 const sandbox=async enabled=>{
  if(await logic('test-mode').isChecked()!==enabled)await logic('test-mode').setChecked(enabled)
 }
 const assertLamp=async(input,expected)=>{
  await logic('input','SENSOR').setChecked(input)
  await logic('step').press('Enter')
  assert.equal(await logic('output','LAMP').textContent(),String(expected))
 }
 await open(new URL('?lang='+lang+'#studio',u).href)
 await q('[data-hub-action=engineering]').click()
 await editor()
 const check={tag,code:[]}
 for(const c of textCases){
  await blank(c.id)
  const malformed=c.start+c.wrong
  await code().fill(malformed)
  const diagnostic=q('[data-logic-diagnostics] li button').first()
  assert((await diagnostic.innerText()).includes(c.row+':'+c.column))
  if(changed)assert((await diagnostic.boundingBox()).height>=44)
  await diagnostic.press('Enter')
  await logic('text').and(q(':focus')).waitFor()
  assert.equal(await code().evaluate(e=>e.selectionStart),c.start.length+c.column-1)
  const fonts=await code().evaluate((el,row)=>{
   const css=getComputedStyle(el),outer=el.closest('.sl-code'),gutter=outer.querySelector('.sl-lines'),mirror=outer.querySelector('.sl-buffer pre')
   const height=parseFloat(css.lineHeight),line=(row-1)*height+parseFloat(css.paddingTop)-el.scrollTop
   return {font:parseFloat(css.fontSize),height,line,client:el.clientHeight,
    mirrorFont:parseFloat(getComputedStyle(mirror).fontSize),gutterFont:parseFloat(getComputedStyle(gutter).fontSize),
    scroll:el.scrollTop,mirrorScroll:mirror.scrollTop,gutterScroll:gutter.scrollTop,mirrorVisibility:getComputedStyle(mirror).visibility}
  },c.row)
  assert(fonts.font===fonts.mirrorFont&&fonts.font===fonts.gutterFont)
  assert(fonts.line>=-1&&fonts.line+fonts.height<=fonts.client+2,JSON.stringify(fonts))
  if(narrow){
   assert.equal(fonts.mirrorVisibility,'hidden')
   assert.equal(fonts.font,changed?28:14)
  }
  await snapshot(c.id+'-diagnostic-jump',code())
  const correct=c.start+c.correct
  await code().fill(correct);assert.equal(await q('[data-logic-diagnostics] li').count(),0)
  await sandbox(true);await assertLamp(false,1);await assertLamp(true,0);await sandbox(false)
  check.code.push({language:c.id,fonts,sameCharacter:true,lamp:[1,0]})
 }
 await blank('GATES')
 for(const [kind,name] of [['INPUT','SENSOR'],['NOT',''],['OUTPUT','LAMP']]){
  await logic('add-kind').selectOption(kind);await logic('add').press('Enter')
  if(name)await logic('signal').fill(name)
 }
 await logic('fit').press('Enter')
 const node=q('[data-logic-node=n2] .sl-node-title')
 const location=q('[data-logic-diagnostics] li button').filter({hasText:/^n2 ·/}).first()
 await location.press('Enter')
 if(changed){
  await node.and(q(':focus')).waitFor()
  assert(await node.evaluate(el=>{
   const r=el.getBoundingClientRect(),hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)
   return el===hit||el.contains(hit)
  }))
 }
 assert.equal(await node.getAttribute('aria-pressed'),'true')
 await snapshot('GATES-diagnostic',q('[data-logic-canvas]'))
 const at=(name,value)=>logic(name,value)
 if(changed){
  const pane=q('.sl-connections>summary').first();await pane.press('Enter')
  const from=logic('link-from'),to=logic('link-to'),commit=logic('link-commit')
  const edge=async(a,c)=>{await from.selectOption(a);await to.selectOption(c);await commit.press('Enter')}
  for(const el of [from,to,commit])assert((await el.boundingBox()).height>=44)
  await edge('n2','n2');assert.equal(await at('edge').count(),0)
  assert.match(await logic('link-result').innerText(),lang==='ru'?/запрещена/:/жалғауға болмайды/)
  await edge('n1','n2');await edge('n1','n2');assert.equal(await at('edge').count(),1)
  assert.match(await logic('link-result').innerText(),lang==='ru'?/уже есть/:/бар/)
  await edge('n2','n3');assert.equal(await at('edge').count(),2)
  assert.equal(await q('[data-logic-diagnostics] li').count(),0)
  assert.equal(await to.locator('option:checked').innerText(),'n3 · LAMP')
  const long=lang==='ru'?'Блок контрольной проверки учебной лампы':'Оқу шамын жедел тексерудің басқару блогы'
  await node.press('Enter');await logic('label').fill(long)
  const detail=logic('link-from-detail')
  assert.equal(await detail.innerText(),long)
  assert.equal(await from.getAttribute('aria-describedby'),await detail.getAttribute('id'))
  await logic('undo').press('Enter')
  assert.equal(await detail.count(),0)
  await snapshot('GATES-connection-controls',q('.sl-connection-controls'))
  await logic('undo').press('Enter');assert.equal(await at('edge').count(),1)
  await logic('redo').press('Enter');assert.equal(await at('edge').count(),2)
  check.correctionAndList=true
 }else{
  for(const [a,c] of [['n1','n2'],['n2','n3']]){
   await at('wire',a).press('Enter');await at('port',c+':0').press('Enter')
  }
 }
 await sandbox(true)
 await assertLamp(false,1);await assertLamp(true,0)
 if(changed&&narrow){
  const cue=await q('.sl-wire.sl-high').first().evaluate(e=>getComputedStyle(e,'::before').borderTopStyle)
  assert.equal(cue,'dashed');check.signalUsesDashes=true
 }
 await p.keyboard.press('Escape');await dialog().waitFor({state:'hidden'})
 await q('[data-sp-save]').click()
 await q('[data-sp-save-status]').getByText(/Сохранено|Сақталды/).waitFor()
 const again=new URL(p.url());again.searchParams.set('lang',lang==='kk'?'ru':'kk')
 await p.close();await open(again.href);await editor()
 assert.equal(await logic('language').inputValue(),'GATES')
 assert.equal(await at('edge').count(),2);assert.equal(await q('[data-logic-diagnostics] li').count(),0)
 await sandbox(true);await assertLamp(false,1);await assertLamp(true,0)
 check.savedAndReopened=true;result.checks.push(check)
 await ctx.close()
}
;(async()=>{
 await fs.mkdir(out,{recursive:true})
 const b=await chromium.launch({args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 result.browser=b.version()
 try{
  for(const u of [before,after])for(const [lang,width] of [['ru',1440],['kk',320]]){
   if(process.env.BAGYT_DIAGNOSE_KK==='1'&&(u!==after||lang!=='kk'))continue
   console.log(u.href,lang,width);await run(b,u,lang,width)
  }
  assert.deepEqual(result.outside,[]);assert.deepEqual(result.errors,[]);result.passed=true
 }catch(e){
  result.failure=String(e.stack)
  const p=b.contexts().at(-1)?.pages().at(-1)
  if(p)await p.screenshot({path:path.join(out,'failure.png')}).catch(()=>{})
  throw e
 }finally{await fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2)+'\n');await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
