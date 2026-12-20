const assert=require('node:assert/strict');
async function verifyCareer(p,dialog,{cases,lesson,openLesson=false,missing=false,shot}){
 const previous=await dialog.locator('[data-sp-study-topic]:visible').getAttribute('data-sp-study-topic');
 const launch=dialog.locator('[data-sp-study-career]');
 const oldHash=p.url();
 const observations=[];
 await launch.press('Enter');
 const probe=dialog.locator('[data-studio-career]');await probe.waitFor();
 assert(await probe.locator('h3').evaluate(e=>e===document.activeElement));
 assert(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth+1),'career view should not scroll sideways');
 const compare=probe.locator('[data-career-compare]'),input=probe.locator('[data-career-control]');
 assert(await compare.isDisabled());
 for(const ex of cases){
  if(await input.evaluate(e=>e.tagName)==='SELECT')await input.selectOption(String(ex.value));
  else await input.fill(String(ex.value));
  assert(await compare.isDisabled());
  await probe.locator('[data-career-predict='+ex.guess+']').check();
  await compare.press('Enter');
  const result=probe.locator('[data-career-outcome='+ex.outcome+']');
  await result.waitFor();
  assert.equal(await result.getAttribute('data-career-match'),String(ex.guess===ex.outcome));
  const value=await result.getAttribute('data-career-value');
  if(ex.number===null)assert.equal(value,'unavailable');
  else assert(Math.abs(Number(value)-ex.number)<1e-7,JSON.stringify({value,ex}));
  observations.push({condition:ex.value,match:ex.guess===ex.outcome,outcome:ex.outcome,value:ex.number});
 }
 await probe.locator('[data-career-open-material]').press('Enter');
 if(missing){
  await probe.locator('[data-career-material-unavailable]').waitFor();
  assert.equal(await probe.locator('[data-career-material] a').count(),0);
 }else{
  const article=probe.locator('[data-career-material]');await article.waitFor();
  const anchor=article.locator('a');const address=new URL(await anchor.getAttribute('href'),p.url());
  assert.equal(address.origin,new URL(oldHash).origin);assert.equal(address.hash,'#learn/'+lesson);
  assert.deepEqual([...address.searchParams.keys()],['lang']);
  assert.equal(await anchor.getAttribute('rel'),'noopener noreferrer');
  if(openLesson){
   const created=p.context().waitForEvent('page');await anchor.press('Enter');const other=await created;
   try{await other.locator('[data-lesson='+lesson+']').waitFor();}finally{await other.close();}
  }
 }
 assert.equal(p.url(),oldHash);
 if(shot)await shot();
 await probe.locator('[data-career-back]').press('Enter');await probe.waitFor({state:'hidden'});
 await p.waitForFunction(()=>document.activeElement?.matches('dialog:modal [data-sp-study-career]'));
 assert(await launch.evaluate(e=>e===document.activeElement));
 await dialog.locator('[data-sp-study-topic='+previous+']').waitFor();
 return {observations,lesson:missing?null:lesson,missingMaterialNoAction:missing,openedSameLocalLesson:openLesson,returnedToSameExplanation:true};
}
module.exports={verifyCareer};
