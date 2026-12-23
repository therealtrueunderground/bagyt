const studioMenu=require('./studio-menu.cjs')
const openHidden=require('./lesson-steps.cjs')
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright'),fs=require('node:fs/promises'),assert=require('node:assert/strict')
const out=process.env.BAGYT_EVIDENCE||'.cache/qa-1612-a4/final/transfer'
const url=process.env.BAGYT_URL||'http://127.0.0.1:46351/app/'
;(async()=>{
 await fs.mkdir(out,{recursive:true})
 const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 try{
  const p=openHidden(await b.newPage({viewport:{width:1440,height:900},acceptDownloads:true}))
  await p.goto(url+'#learn/conveyor-motion')
  await p.locator('[data-learning-open-studio]').click()
  const q=s=>p.locator(s)
  await q('[data-sp-object=conveyor]').first().click()
  await q('[data-sp-field=positionX]').fill('-1.73')
  await q('[data-sp-field=positionX]').press('Enter')
  await q('[data-sp-field=rotationY]').fill('6.5')
  await q('[data-sp-field=rotationY]').press('Enter')
  await q('[data-sp-field=speed]').fill('0.42')
  await q('[data-sp-field=speed]').press('Enter')
  await q('[data-sp-panel=program]').click()
  await q('[data-logic-text]').fill('MOTOR := START;\nREVERSE := BACK;\nLAMP := SENSOR;\nTRANSFER := TRUE;')
  await q('[data-sp-save]').click()
  await p.waitForFunction(()=>document.querySelector('[data-sp-save-status]')?.textContent==='Сохранено')
  await studioMenu(p,'export')
  const raw=await q('dialog [data-transfer-json]').inputValue()
  const [dump]=await Promise.all([p.waitForEvent('download'),p.locator('dialog').getByRole('button',{name:'Скачать файл'}).click()])
  await dump.saveAs(out+'/web.json')
  assert.equal(await fs.readFile(out+'/web.json','utf8'),raw)
  const document=JSON.parse(raw),engine=document.extensions['bagyt-spatial-scene-v1']
  const belt=engine.nodes.find(n=>n.kind==='conveyor')
  assert.deepEqual([belt.position[0],belt.rotation[1],belt.speed],[-1.73,6.5,.42])
  assert.match(engine.program.text,/TRANSFER := TRUE/)
  await p.screenshot({path:out+'/web-export.png'})
  console.log({version:document.v,id:document.id,name:document.title,coords:belt.position,angles:belt.rotation,speed:belt.speed})
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

