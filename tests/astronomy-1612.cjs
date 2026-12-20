const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const root=new URL(process.env.BAGYT_URL||'http://127.0.0.1:46346/');
assert.equal(root.hostname,'127.0.0.1');
const out=process.env.BAGYT_EVIDENCE||'.cache/qa-1612-a4/astronomy';
fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({args:['--no-sandbox']});
 try {
  const summaries=[];
  for(const profile of [{lang:'ru',mode:'guided',width:1440,height:900},{lang:'kk',mode:'studio',width:390,height:844}]){
   const {lang,mode,width,height}=profile;
   const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',hasTouch:width<600});
   await ctx.addInitScript(({lang,mode})=>{
    if(!localStorage.getItem('bagyt-language'))localStorage.setItem('bagyt-language',lang);
    if(!localStorage.getItem('bagyt-help-mode')) localStorage.setItem('bagyt-help-mode',mode);
   },{lang,mode});
   const page=await ctx.newPage(),errors=[];
   page.on('pageerror',err=>errors.push(err.message));
   const q=id=>page.getByTestId('astronomy-'+id);
   const same=async(a,b)=>{await page.waitForFunction(([a,b])=>
    document.querySelector('[data-testid=astronomy-fraction-a]')?.getAttribute('data-value')===a
       &&document.querySelector('[data-testid=astronomy-fraction-b]')?.getAttribute('data-value')===b,[a,b]);};
   const shot=async name=>{
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));
    await page.screenshot({path:path.join(out,lang+'-'+name+'.png'),animations:'disabled'});
   };
   const url=new URL(root.href);url.hash='studio/space/observations';
   await page.goto(url.href);await q('workspace').waitFor();
   assert.equal(await q('workspace').getAttribute('lang'),lang);
   assert.equal(await q('chart').count(),mode==='studio'?1:0);
   await shot('01-workspace');
   const first=await q('disc-a').evaluate(c=>c.toDataURL());
   await q('question').fill(lang==='ru'?'Равны ли две четверти?':'Екі ширек тең бе?');
   await q('prediction').fill(lang==='ru'?'Обе половины равны по площади.':'Екі жарты ауданы бойынша тең.');
   await q('angle-a-90').click();await q('angle-b-270').click();
   await same('0.500000','0.500000');
   assert.notEqual(await q('disc-a').evaluate(c=>c.toDataURL()),first);
   assert.notEqual(await q('disc-a').evaluate(c=>c.toDataURL()),await q('disc-b').evaluate(c=>c.toDataURL()));
   await q('conclusion').fill(lang==='ru'?'Две половины равны, освещены разные стороны.':'Екі жарты тең, бірақ жарық әр жақтан түседі.');
   await q('record').click();
   await q('record-open').waitFor();
   await same('0.500000','0.500000');
   await shot('02-observation');
   await q('live').click();
   await q('angle-a-0').click();await q('angle-b-180').click();
   await same('0.000000','1.000000');
   await q('snapshot').click();await same('0.500000','0.500000');
   await q('save').click();
   await q('status').getByText(lang==='ru'?'Проект сохранён.':'Жоба сақталды.',{exact:true}).waitFor();
   await page.reload();
   await q('snapshot').waitFor();
   await q('snapshot').click();
   await same('0.500000','0.500000');
   await q('sources').click();
   await page.getByRole('link',{name:/NASA SVS/}).waitFor();
   await shot('03-restored');
   assert.deepEqual(errors,[]);
   summaries.push({...profile,url:page.url(),snapshot:'A/B 0.500000 restored after cold navigation',errors});
   await ctx.close();
  }
  fs.writeFileSync(path.join(out,'web-result.json'),JSON.stringify(summaries,null,2)+'\n');
  console.log(summaries);
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
