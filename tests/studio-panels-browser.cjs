// The right column of the 3D editor on middle-sized windows: it stays open while the person works,
// and the list of objects keeps a row in sight even under the tallest bottom panel.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const base=new URL(process.env.BAGYT_URL||'http://127.0.0.1:47440/app/');
assert.equal(base.hostname,'127.0.0.1');
// Every control of the upper bar is whole: nothing is cut inside it and nothing lies on top of its edges.
const whole=()=>[...document.querySelectorAll('.sp-bars :is(button,select)')].filter(e=>e.checkVisibility()&&e.getClientRects().length).flatMap(e=>{
 const r=e.getBoundingClientRect(),y=r.y+r.height/2,mine=x=>{const top=document.elementFromPoint(x,y);return e===top||e.contains(top);};
 const name=e.innerText.trim().slice(0,18)||e.getAttribute('aria-label');
 return e.scrollWidth>e.clientWidth+1?[name+' is cut']:mine(r.x+5)&&mine(r.right-5)?[]:[name+' is covered'];
});
(async()=>{
 const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  for(const [width,height] of [[1024,900],[1100,900],[1179,900],[1280,720]])for(const lang of ['ru','kk']){
   const at=width+'x'+height+' '+lang,p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'}),q=s=>p.locator(s);
   p.setDefaultTimeout(12000);const errors=[];p.on('pageerror',e=>errors.push(e.message));
   await p.goto(new URL('?lang='+lang+'#studio',base).href);await q('[data-hub-action=engineering-empty]').click();
   await q('[data-sp-studio]').waitFor();
   if(await q('[data-sp-panel=library]').getAttribute('aria-expanded')!=='true')await q('[data-sp-panel=library]').click();
   await q('[data-sp-insert=box]').click();await q('[data-sp-panel=library]').click();
   await q('[data-sp-save]').click();await q('[data-sp-save-status]').getByText(lang==='ru'?'Сохранено':'Сақталды',{exact:true}).waitFor();
   await q('[data-sp-object]').first().click();
   const place=()=>p.evaluate(()=>{const box=s=>{const r=document.querySelector(s).getBoundingClientRect();return Math.round(r.height)};
    return {inspector:!!document.querySelector('.sp-inspector').checkVisibility(),scene:box('.sp-scene-row'),status:box('.sp-status')}});
   for(const w of width===1280?[1180,1240,1280,1366,1440]:[width]){await p.setViewportSize({width:w,height});await p.waitForTimeout(150);assert.deepEqual(await p.evaluate(whole),[],w+' '+lang);}
   await p.setViewportSize({width,height});await p.waitForTimeout(150);
   const before=await place();assert(before.inspector,at+': the inspector is open');
   const field=q('[data-sp-field=positionX]');await field.fill('1.25');await field.press('Enter');
   await q('[data-sp-save-status]').getByText(lang==='ru'?/несохран/i:/Сақталмаған/i).waitFor();
   assert.deepEqual(await place(),before,at+': an unsaved change moves nothing');
   assert.equal(await field.isVisible(),true);

   await q('[data-sp-panel=library]').click();await p.getByTestId('lab-resize-bottom').press('End');
   const low=await p.evaluate(()=>{const r=s=>document.querySelector(s).getBoundingClientRect(),tree=r('.sp-tree-scroll'),row=r('.sp-object'),side=r('.sp-inspector');
    return {room:tree.height,row:row.height,over:row.bottom-side.top}});
   assert(low.room>=low.row,at+': a whole row of the list is in sight '+JSON.stringify(low));
   assert(low.over<=0,at+': the inspector does not cover the row');
   await q('[data-sp-object]').first().click();
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,at+': no sideways scrolling');
   assert.deepEqual(errors,[]);await p.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
