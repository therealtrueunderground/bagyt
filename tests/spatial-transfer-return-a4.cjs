const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),crypto=require('node:crypto')
const root=process.env.BAGYT_URL||'http://127.0.0.1:46351/app/'
const out=process.env.BAGYT_EVIDENCE||'.cache/qa-1612-a4/final/transfer'
const native=process.env.BAGYT_NATIVE_EXPORT||'.cache/qa-1612-a4/native/run.Fxp7zT/native-export.json'
;(async()=>{
 await fs.mkdir(out,{recursive:true})
 const actual=await fs.readFile(native,'utf8'), original=await fs.readFile(out+'/web.json','utf8')
 assert.equal(actual,original)
 const b=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 try{
  const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:true})
  const q=s=>p.locator(s)
  p.setDefaultTimeout(10000)
  const capture=async(filename,button)=>{
   const [dl]=await Promise.all([p.waitForEvent('download'),button.click()])
   await dl.saveAs(out+'/'+filename)
   return await fs.readFile(out+'/'+filename,'utf8')
  }
  async function apply(raw){
   if(!await q('.vp-import-tools').evaluate(e=>e.open))await q('.vp-import-tools summary').click()
   await q('[data-shelf-paste]').click()
   await q('dialog [data-transfer-json]').fill(raw)
   await q('[data-transfer-submit]').click()
   await q('[data-action=accept-import]').click()
  }
  await p.goto(root+'#projects')
  await apply(actual)
  await q('[data-sp-studio]').waitFor()
  await q('[data-sp-object=conveyor]').first().click()
  const field=k=>q('[data-sp-field='+k+']').inputValue()
  assert.deepEqual([await field('positionX'),await field('rotationY'),await field('speed')],['-1.73','6.5','0.42'])
  await q('[data-sp-panel=program]').click()
  assert.match(await q('[data-logic-text]').inputValue(),/TRANSFER := TRUE;/)
  await p.screenshot({path:out+'/web-returned.png'})
  await q('.sp-document button').filter({hasText:'Экспорт'}).click()
  assert.equal(await capture('web-returned.json',p.locator('dialog').getByRole('button',{name:'Скачать файл'})),original)
  await p.locator('dialog').getByRole('button',{name:'Закрыть',exact:true}).click()
  await q('[data-sp-projects]').click()
  const future=JSON.parse(original)
  future.id=crypto.randomUUID()
  future.title='Контроль неизвестной версии'
  future.extensions['bagyt-spatial-scene-v1'].version=2
  const opaque='"future-extra":{"counter":9007199254740993,"origin":"future-schema"}'
  const content=JSON.stringify(future).replace('"extensions":{','"extensions":{'+opaque+',')
  await apply(content)
  await q('[data-view=preserved]').waitFor()
  assert.equal(await q('[data-sp-studio]').count(),0)
  const read=p.getByRole('button',{name:'Скачать проект',exact:true})
  const returned=await capture('future-returned.json',read)
  assert.ok(returned.includes(opaque))
  assert.equal(JSON.parse(returned).extensions['bagyt-spatial-scene-v1'].version,2)
  await p.screenshot({path:out+'/future-readonly.png'})
  await fs.writeFile(out+'/result.json',JSON.stringify({webToNative:true,nativeBackToWeb:true,bytesEqual:true,sha256:crypto.createHash('sha256').update(actual).digest('hex'),unknownVersionReadOnly:true,unknownExtensionPreserved:true},null,2))
  console.log('Web → Desktop → Web, exact JSON. Unknown v2 data preserved (read-only).')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

