// Positive reflow check using full original titles, not a seeded user library.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const base=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/reader-title-reflow');
assert(base.protocol==='http:'&&base.hostname==='127.0.0.1'&&base.pathname==='/app/');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const cases=[
 {lang:'ru',width:1440,hash:'#learn/reading',title:'Война и мир'},
 {lang:'kk',width:390,hash:'#reading',book:'letter-kk',title:'Мекенжайы жоқ хат'},
];
const rows=[],errors=[],external=[];
let stage='setup';
async function save(){await fs.writeFile(path.join(out,'result.json'),JSON.stringify({stage,rows,errors,external},null,2)+'\n');}
async function run(browser,c){
 const context=await browser.newContext({locale:c.lang,viewport:{width:c.width,height:800},hasTouch:c.width<500,
  deviceScaleFactor:1,serviceWorkers:'block',reducedMotion:'reduce'});
 const p=await context.newPage();p.setDefaultTimeout(12000);
 const id=n=>p.getByTestId('reading-'+n),act=el=>c.width<500?el.tap():el.press('Enter');
 await context.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===base.origin||['data:','blob:'].includes(u.protocol))return r.continue();
  external.push(u.origin);return r.abort();});
 p.on('pageerror',e=>errors.push(e.message));
 const exact=p.locator('[data-reading-view] h1'),dock=p.locator('.bgr-dock');
 const screenshot=async suffix=>{
  await dock.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}));
  await p.screenshot({path:path.join(out,c.lang+'-'+suffix+'.png'),animations:'disabled',caret:'hide'});
 };
 const measure=()=>exact.evaluate(h=>{
  const bounds=r=>({x:r.left,y:r.top,w:r.width,h:r.height,right:r.right,bottom:r.bottom});
  const box=h.getBoundingClientRect(),back=h.closest('.bgr-dock').querySelector('[data-testid=reading-library]').getBoundingClientRect();
  const range=document.createRange();range.selectNodeContents(h);
  const lines=Array.from(range.getClientRects()).filter(r=>r.width>0&&r.height>0);
  return {title:h.textContent,titleBox:bounds(box),lines:lines.map(bounds),storedWidth:h.scrollWidth,availableWidth:h.clientWidth,
   storedHeight:h.scrollHeight,availableHeight:h.clientHeight,fullTitleBeforeControls:box.bottom<=back.top+1,
   everyLineVisible:lines.length>=1&&lines.every(r=>r.left>=box.left-1&&r.right<=box.right+1&&r.top>=box.top-2&&r.bottom<=box.bottom+2&&
    h.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))),documentWidth:document.documentElement.scrollWidth};
 });
 const narrow=async mode=>{
  stage=c.lang+' 320/200 '+mode;await dock.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}));
  const m=await measure();
  assert.equal(m.title,c.title);
  assert(m.fullTitleBeforeControls&&m.everyLineVisible&&m.storedWidth<=m.availableWidth+1&&m.storedHeight<=m.availableHeight+1&&m.documentWidth===320,JSON.stringify(m));
  await screenshot('320-200-'+mode);return m;
 };
 try{
  stage=c.lang+' normal '+c.width;await p.goto(new URL('?lang='+c.lang+c.hash,base).href);
  if(c.book){await id('open-'+c.book).and(p.locator(':enabled')).waitFor();await act(id('open-'+c.book));}
  await exact.waitFor();assert.equal(await exact.textContent(),c.title);
  await screenshot('normal');
  await p.setViewportSize({width:320,height:800});await p.evaluate(()=>{document.documentElement.style.fontSize='200%';});
  await p.evaluate(()=>document.fonts.ready);
  const normal=await narrow('normal');
  await act(id('more'));await act(id('contents'));await id('chapter-query').waitFor();
  await p.keyboard.press('Escape');
  await p.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='reading-more');
  await p.emulateMedia({reducedMotion:'reduce',forcedColors:'active'});
  const forced=await narrow('forced');
  await act(id('library'));await id('import').waitFor();
  rows.push({lang:c.lang,outerWidth:c.width,normal,forced,menuAndLibraryRetained:true});await save();
  console.log(c.lang,'all title lines actually visible with controls on next row');
 }catch(e){await p.screenshot({path:path.join(out,c.lang+'-failure.png'),animations:'disabled'}).catch(()=>{});throw e;}
 finally{await context.close();}
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const b=await chromium.launch({headless:true,args:['--disable-dev-shm-usage','--disable-background-networking']});
 try{
  for(const c of cases)await run(b,c);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  stage='complete';
 }finally{await b.close();await save();}
})().catch(e=>{console.error(stage,e);process.exitCode=1;});
