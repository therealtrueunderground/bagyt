const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright')
const assert=require('node:assert/strict'), fs=require('node:fs/promises'), path=require('node:path')
const href=process.env.BAGYT_URL||'http://127.0.0.1:46350/app/'
const out=process.env.BAGYT_EVIDENCE||'.cache/qa-1612-a4/final/gizmo'
;(async()=>{
 await fs.mkdir(out,{recursive:true})
 const b=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 try{
 const p=await b.newPage({viewport:{width:1440,height:900}}),layout=async()=>{const c=await p.locator('.sp-graphics canvas').boundingBox();return {x:c.x+c.width/2,y:c.y+c.height/2,h:c.height}}
 const q=s=>p.locator(s)
 const click=s=>q(s).first().click()
 const field=async (s)=>Number(await q('[data-sp-field='+s+']').inputValue())
 const shot=n=>p.screenshot({path:path.join(out,n+'.png')})
 async function drag(x,y,a,z){await p.mouse.move(x,y);await p.waitForTimeout(100);await p.mouse.down();await p.mouse.move(a,z,{steps:8});await p.mouse.up();await p.waitForTimeout(170)}
 await p.goto(href+'#studio');await click('[data-hub-action=engineering]');await click('[data-sp-add]');await click('[data-sp-insert=box]');await click('[data-sp-panel=library]')
 await q('[data-sp-view]').selectOption('top');await click('.sp-view-tools button[title=F]')
 await shot('01-top-object')
 const before=await field('positionX')
 const c=await layout()
 await drag(c.x+c.h*.101,c.y,c.x+c.h*.101+58,c.y)
 const moved=await field('positionX')
 assert.ok(Math.abs(moved-before)>.1,JSON.stringify({moved,before,c}))
 await click('[data-sp-undo]')
 assert.equal(await field('positionX'),before)
 await click('[data-sp-redo]')
 assert.equal(await field('positionX'),moved)
 await click('.sp-view-tools button[title=F]')
 await click('[data-sp-tool=rotate]')
 await shot('02-rotation-control')
 const center=await layout()
 await drag(center.x+center.h*.081,center.y+center.h*.081,center.x-center.h*.024,center.y+center.h*.114)
 const rotated=await field('rotationY')
 assert.ok(Math.abs(rotated)>5,JSON.stringify({rotated,center}))
 await click('[data-sp-undo]')
 assert.equal(await field('rotationY'),0)
 await click('[data-sp-redo]')
 assert.equal(await field('rotationY'),rotated)
 await shot('03-pointer-result')
 await fs.writeFile(path.join(out,'result.json'),JSON.stringify({before,moved,rotated,pointerDrag:true,undoRedo:true,viewport:'1440×900 Chromium SwiftShader'},null,2))
 console.log({before,moved,rotated})
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

