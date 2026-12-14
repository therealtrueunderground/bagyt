// Read-only Web front-end acceptance of Space journal navigation and draft save.
// A blank virtual project only: no templates, simulator, project model or hidden state.
const { chromium } = require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const fs = require('node:fs'), path=require('node:path'), crypto=require('node:crypto');
const assert=require('node:assert/strict');
const root=path.resolve(process.env.BAGYT_PROD_DIR||'.cache/launch/web-4179');
const proof=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/space-journal-qa');
const base='http://127.0.0.1:47381';
const hash=buf=>crypto.createHash('sha256').update(buf).digest('hex');
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.jpg':'image/jpeg','.webm':'video/webm'};
fs.mkdirSync(proof,{recursive:true});
function sizeMetrics(){
  const boxes={'document':document.documentElement,body:document.body,
    studio:document.querySelector('.space-studio'),top:document.querySelector('.space-top'),
    journal:document.querySelector('.sj'),paper:document.querySelector('.sj-paper'),list:document.querySelector('.sj-list')};
  const selector='.space-top button,.space-top select,.sj-paper textarea,.sj-head button,.sj-link select,.sj-actions button,.sj-list button,.sj summary';
  const clipped=[],outside=[],overlap=[];
  const elems=[...document.querySelectorAll(selector)].filter(i=>i.getBoundingClientRect().width);
  for(const el of elems){
    const b=el.getBoundingClientRect();
    const desc=(el.getAttribute('aria-label')||el.textContent||el.nodeName).trim().slice(0,30);
    if(el.scrollWidth>el.clientWidth+1)clipped.push([desc,el.clientWidth,el.scrollWidth]);
    if(b.left<-.5||b.right>innerWidth+.5)outside.push([desc,Math.round(b.left),Math.round(b.right)]);
    if(el.matches('[data-space-tab]')){
      const visible=[...el.querySelectorAll('span')].find(s=>s.getBoundingClientRect().width);
      if(visible){
        const sr=visible.getBoundingClientRect();
        if(sr.left<b.left-.5||sr.right>b.right+.5)overlap.push([visible.innerText,Math.round(b.width),Math.round(sr.width)]);
      }
    }
  }
  const overflow=Object.fromEntries(Object.entries(boxes).map(([key,e])=>[key,e?e.scrollWidth-e.clientWidth:null]));
  return {width:innerWidth,overflow,clipped,outside,overlap};
}
function contrastMetrics(){
 const lum=rgb=>{
   const [r,g,b]=rgb.match(/\d+(?:\.\d+)?/g).slice(0,3).map(n=>n/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
   return .2126*r+.7152*g+.0722*b;
 };
 const contrast=(a,b)=>+( (Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05) ).toFixed(2);
 const surface=el=>{
   let e=el;
   while(e&&getComputedStyle(e).backgroundColor==='rgba(0, 0, 0, 0)')e=e.parentElement;
   return e?getComputedStyle(e).backgroundColor:'rgb(255, 255, 255)';
 };
 const check=el=>{
   const css=getComputedStyle(el), paper=surface(el.parentElement), panel=surface(el);
   return {element:el.nodeName,edgeOuter:contrast(css.borderTopColor,paper),edgeInner:contrast(css.borderTopColor,panel),ink:contrast(css.color,panel),
           paper,panel,edge:css.borderTopColor,focus:css.outlineColor};
 };
 return [...document.querySelectorAll('.sj-paper textarea, .sj-paper select, .sj-list button[aria-pressed=true], .space-top nav button[aria-pressed=true]')].map(check);
}
async function main(){
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
  const details={entrySha256:hash(fs.readFileSync(path.join(root,'index.html'))),platform:'Web Chromium (not native)',profiles:[]};
  for(const locale of ['ru','kk']){
    const mobile=locale==='kk';
    const viewport=mobile?{width:360,height:740}:{width:1366,height:850};
    const ctx=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'});
    const errors=[],seen=new Set();
    const report={locale,errors,sizes:[],saved:false,reopened:false};
    details.profiles.push(report);
    const page=await ctx.newPage();page.setDefaultTimeout(4500);
    try{
      page.on('pageerror',e=>errors.push(e.message));
      await ctx.route('**/*',route=>{
        const u=new URL(route.request().url());
        if(u.origin!==base){errors.push('unexpected origin');return route.abort()}
        const n=u.pathname==='/'?'index.html':u.pathname.slice(1);
        if(!/^(?:assets\/)?[\w.-]+$/.test(n)||!fs.existsSync(path.join(root,n)))return route.fulfill({status:404});
        seen.add(n);
        const body=fs.readFileSync(path.join(root,n));
        return route.fulfill({status:200,contentType:mime[path.extname(n)]||'application/octet-stream',body});
      });
      const q=s=>page.locator(s);
      const hit=async s=>{const elem=q(s);await elem.waitFor({state:'visible'});return mobile?elem.tap():elem.click()};
      const projects='nav.v1-nav [data-section=projects]';
      const shot=name=>page.screenshot({path:path.join(proof,locale+'-'+name+'.png'),animations:'disabled'});
      await page.goto(base+'/?lang='+locale);
      await hit(projects);
      await hit('[data-new-work=lunar]');
      await hit('[data-space-tab=journal]');
      await hit('[data-journal-add]');
      const fields=['prediction','observation','question'];
      const values=mobile?['Айдың пішіні өзгере ме?','Айды екі кеште бақыладым.','Бір аптадан кейін не өзгереді?']:['Изменится ли вид Луны?','Я наблюдал Луну два вечера подряд.','Что изменится через неделю?'];
      for(const [i,s] of fields.entries())await q('[data-journal-'+s+']').fill(values[i]);
      await q('[data-space-depth]').selectOption('expert');
      await hit('[data-testid=guide-toggle]');
      await q('[data-testid=guide-panel]').waitFor();
      await page.keyboard.press('Escape');await q('[data-testid=guide-panel]').waitFor({state:'hidden'});
      report.guide=true;
      assert.equal(await q('[data-journal-question]').inputValue(),values[2]);
      await hit('[data-journal-delete]');await hit('[data-journal-cancel]');
      await hit('[data-space-save]');
      await q('[data-space-save]:disabled').waitFor();
      await q('[data-save=saved]').waitFor({state:'attached'});
      report.saved=true;
      await hit(projects);
      const project=q('[data-project-slot]').first();await project.waitFor();
      const slot=await project.getAttribute('data-project-slot');
      const title=(await project.innerText()).trim().slice(0,50);
      report.title=title;
      await page.reload();await hit('[data-project-slot="'+slot+'"]');
      await hit('[data-space-tab=journal]');
      for(const [i,s] of fields.entries())assert.equal(await q('[data-journal-'+s+']').inputValue(),values[i]);
      assert.equal(await q('[data-journal-entry]').count(),1);
      report.reopened=true;
      report.contrast=await page.evaluate(contrastMetrics);
      const f=q('[data-journal-prediction]');
      await f.focus();await page.keyboard.press('Tab');
      assert(await q('[data-journal-observation]').evaluate(el=>el===document.activeElement));
      await page.keyboard.press('Shift+Tab');
      assert(await f.evaluate(el=>el===document.activeElement));
      report.keyboard=true;
      assert.equal(report.contrast.length,6);
      for(const c of report.contrast)assert(c.edgeOuter>=3&&c.edgeInner>=3&&c.ink>=4.5,JSON.stringify(c));
      await q('.space-studio').evaluate(el=>el.scrollIntoView({block:'center'}));
      await shot('reopened');
      for(const width of [320,360,390,412,600,768,800,860,920,960,1024,1100,1280,1366]){
         await page.setViewportSize({width,height:width<600?740:850});
         await page.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok))));
         const m=await page.evaluate(sizeMetrics);report.sizes.push(m);
         if([320,360,860,1024].includes(width)){
           await q('.space-studio').evaluate(el=>el.scrollIntoView({block:'center'}));
           await shot('w'+width);
         }
      }
      await page.setViewportSize(viewport);
      await hit(projects);
      await hit('[data-new-work=lunar]');
      await hit('[data-space-tab=journal]');
      assert.equal(await q('[data-journal-entry]').count(),0,'new project inherited a journal');
      await hit('[data-journal-add]');
      await q('[data-journal-question]').fill(mobile?'Бір жылда неше ай бар?':'Сколько месяцев в году?');
      await hit('[data-space-save]');
      await q('[data-space-save]:disabled').waitFor();
      await q('[data-save=saved]').waitFor({state:'attached'});
      await hit(projects);
      await q('[data-project-slot]').nth(1).waitFor();
      await page.reload();
      await hit('[data-project-slot="'+slot+'"]');
      await hit('[data-space-tab=journal]');
      for(const [i,s] of fields.entries())assert.equal(await q('[data-journal-'+s+']').inputValue(),values[i]);
      report.isolation=true;
      report.assets=[...seen].filter(s=>/index-|space-studio-/.test(s)).sort().map(n=>[n,hash(fs.readFileSync(path.join(root,n)))]);
      console.log({locale,saved:report.saved,reopened:report.reopened,guide:report.guide,keyboard:report.keyboard,isolation:report.isolation,widths:report.sizes.length,errors});
      assert.deepEqual(errors,[]);
      assert(report.sizes.every(m=>Object.values(m.overflow).every(x=>x===0)&&!m.outside.length&&!m.overlap.length&&!m.clipped.length));
    }catch(e){report.error=String(e);console.log(e.message);await page.screenshot({path:path.join(proof,locale+'-blocked.png'),animations:'disabled'}).catch(()=>{});process.exitCode=1}
    finally{fs.writeFileSync(path.join(proof,'metrics.json'),JSON.stringify(details,null,2));await ctx.close()}
  }
 }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
