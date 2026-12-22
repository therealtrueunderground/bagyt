// Real production browser captures: fresh profiles, no fixture changes to storage.
const openHidden = require('./lesson-steps.cjs');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const base=new URL(process.env.BAGYT_URL || 'http://127.0.0.1:4203/');
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/ux-workspace');
if(!['127.0.0.1','localhost'].includes(base.hostname))throw Error('Use a local production build.');
fs.mkdirSync(out,{recursive:true});

async function main(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const results=[];
 try {
  for(const [lang,width,height] of [['ru',1440,900],['kk',360,740],['ru',320,740]]){
   const ctx=await browser.newContext({viewport:{width,height},hasTouch:width<500,isMobile:width<500});
   const p=openHidden(await ctx.newPage());p.setDefaultTimeout(6000);
   const errors=[];p.on('pageerror',e=>errors.push(e.message));
   await ctx.route('**/*',r=>new URL(r.request().url()).origin===base.origin?r.continue():r.abort());
   const id=n=>p.getByTestId(n);
   const go=async hash=>{const url=new URL(base);url.searchParams.set('lang',lang);url.hash=hash;await p.goto(url.href);await p.locator('main').waitFor({state:'visible'});};
   const capture=async (name,selector)=>{
    const view=await p.evaluate(sel=>{
      const box=e=>{if(!e?.getClientRects().length) return null;const b=e.getBoundingClientRect();return {top:Math.round(b.top),height:Math.round(b.height),visible:Math.round(Math.max(0,Math.min(b.bottom,innerHeight)-Math.max(b.top,0)))}};
      return {language:document.documentElement.lang,width:innerWidth,scrollWidth:document.documentElement.scrollWidth,nav:box(document.querySelector('nav.v1-nav')),target:box(document.querySelector(sel)),headings:[...document.querySelectorAll('main h1,main h2')].map(x=>x.textContent.trim()).slice(0,6)};
    },selector);
    await p.screenshot({path:path.join(out,lang+'-'+width+'-'+name+'.png'),animations:'disabled'});
    assert.equal(view.language,lang);
    results.push({lang,width,height,screen:name,...view,errors:[...errors]});
   };
   await go(''); await p.locator('.bagyt-home h1').waitFor({state:'visible'});await capture('home','.bagyt-home h1');
   await p.getByRole('button',{name:lang==='ru'?'Начать обучение':'Оқуды бастау',exact:true}).click();
   await p.locator('[data-lesson]').waitFor({state:'visible'});await capture('lesson','#learning-theory');
   if(process.env.BAGYT_UX_EXPECT_MOON==='1'){
    await p.getByRole('button',{name:lang==='ru'?'Сравнить фазы в Атласе':'Атласта фазаларды салыстыру'}).click();
    const phase=p.locator('[data-moon-phase]').first();
    await phase.waitFor({state:'visible'});await phase.click();
    assert.equal(await phase.getAttribute('aria-pressed'),'true');
    await capture('atlas-moon','[data-moon-phase]');
    await p.getByRole('button',{name:lang==='ru'?'Вернуться в урок':'Сабаққа оралу'}).click();
    await p.locator('[data-lesson=moon-phases]').waitFor({state:'visible'});
   }
   await go('learn/earth-layers');
   await p.getByRole('button',{name:lang==='ru'?'Открыть Землю и сделать разрез':'Жер моделін ашып, қиманы қосу'}).click();
   await p.locator('[data-earth-mode="interior"]').first().click();
   await p.locator('[data-earth-canvas]').first().waitFor({state:'visible'});await capture('atlas-earth','[data-earth-canvas]');
   await go('studio');await p.getByRole('heading',{name:'BAĞYT Studio',exact:true}).waitFor({state:'visible'});await capture('studio','main h1');
   await go('projects');await p.locator('.vp-space h1').waitFor({state:'visible'});await capture('projects','.vp-launch');
   await go('studio/engineering');await id('lab-stage').waitFor({state:'visible'});await capture('engineering','[data-testid=lab-viewport] canvas');
   await go('studio/intelligence');await id('lab-stage').waitFor({state:'visible'});await capture('intelligence','[data-testid=lab-program], [data-testid=lab-viewport] canvas');
   await go('community');await id('community-details-bagyt.conveyor').waitFor({state:'visible'});await capture('community','[data-testid="community-details-bagyt.conveyor"]');
   await id('community-details-bagyt.conveyor').click();await id('community-details').waitFor({state:'visible'});await capture('community-detail','[data-testid=community-details] canvas');
   await go('learn/reading-evidence');await p.getByRole('button',{name:lang==='ru'?'Открыть «Войну и мир»':'«Соғыс және бейбітшілік» романын ашу'}).click();
   await id('reading-text').waitFor({state:'visible'});await capture('reading','[data-testid=reading-text]');
   await id('guide-toggle').click();await id('guide-panel').waitFor({state:'visible'});await capture('guide','[data-testid=guide-panel]');
   await p.keyboard.press('Escape');await id('guide-panel').waitFor({state:'hidden'});await id('reading-text').waitFor({state:'visible'});
   await ctx.close();
  }
  fs.writeFileSync(path.join(out,'result.json'),JSON.stringify({scope:'Production Chromium; touch Web is not native Android',browser:browser.version(),results},null,2)+'\n');
  if(results.some(r=>r.errors.length)) process.exitCode=1;
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
