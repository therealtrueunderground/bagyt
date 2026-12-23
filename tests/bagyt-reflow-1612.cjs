const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const app=new URL(process.env.BAGYT_URL||'http://127.0.0.1:4181/app/');
assert.equal(app.hostname,'127.0.0.1');
const out=process.env.BAGYT_EVIDENCE||'.cache/a11y-1612';
fs.mkdirSync(out,{recursive:true});
const cases=[
  {view:'home',hash:'#home',ready:'[data-home-trial=sorting]'},
  {view:'workshop',hash:'#workshop',ready:'.v1-workshop'},
  {view:'cover',hash:'#create/cover',ready:'[data-print-canvas]'},
  {view:'reader',hash:'#learn/reading',ready:'[data-testid=reading-text]'},
];
(async()=>{
  const b=await chromium.launch({args:['--no-sandbox','--disable-dev-shm-usage']});
  const facts=[];
  try{
    for(const item of cases)for(const lang of ['ru','kk'])for(const mode of ['base','text200','forced']){
      const context=await b.newContext({viewport:{width:320,height:800},locale:lang,forcedColors:mode==='forced'?'active':'none'});
      try{
        const p=await context.newPage();
        await context.route(u=>u.origin!==app.origin&&!['data:','blob:'].includes(u.protocol),q=>q.abort());
        await p.goto(new URL('?lang='+lang+item.hash,app).href);
        await p.locator(item.ready).first().waitFor();
        if(mode==='text200')await p.addStyleTag({content:'html{font-size:200%!important}'});
        await p.evaluate(()=>document.fonts.ready);
        const layout=await p.evaluate(()=>{
          const el=document.querySelector('.v1-touch-nav');
          const nav=[...el.querySelectorAll(':scope > button')].map(e=>{
            const r=e.getBoundingClientRect();return {id:e.dataset.section||'more',x:r.x,y:r.y,w:r.width,h:r.height};
          });
          return {scrollWidth:document.documentElement.scrollWidth,rootFont:getComputedStyle(document.documentElement).fontSize,
            nav,rows:new Set(nav.map(n=>n.y)).size,reserve:document.documentElement.style.getPropertyValue('--v1-touch-bar-size'),
            obstructions:[...document.querySelectorAll('main *')].flatMap(e=>{
              const r=e.getBoundingClientRect();return r.width && r.right>innerWidth+.5?[e.tagName+':'+String(e.className).slice(0,50)]:[];
            }).slice(0,12)};
        });
        const ax=(await (await context.newCDPSession(p)).send('Accessibility.getFullAXTree')).nodes;
        const nameless=ax.filter(n=>!n.ignored&&['link','button','textbox','combobox','checkbox','slider'].includes(n.role?.value)&&!n.name?.value);
        const filename=[item.view,lang,mode].join('-');
        await p.screenshot({path:path.join(out,filename+'.png'),animations:'disabled'});
        facts.push({filename,locale:lang,layout,unnamedControls:nameless.length});
        if(item.view==='home'){
          await p.keyboard.press('Tab');
          assert.equal(await p.evaluate(()=>document.activeElement.matches('.v1-skip')),true);
          await p.keyboard.press('Enter');
          assert.equal(await p.evaluate(()=>document.activeElement.matches('main')),true);
        }
      }finally{await context.close();}
    }
    fs.writeFileSync(path.join(out,'reflow.json'),JSON.stringify({browser:b.version(),facts},null,2));
    console.log(facts.map(({filename,layout,unnamedControls})=>[filename,layout.scrollWidth,layout.rows,unnamedControls,layout.obstructions]));
    for(const f of facts){
      assert(f.layout.scrollWidth<=320,f.filename+' overflow: '+f.layout.obstructions.join(', '));
      assert.equal(f.unnamedControls,0,f.filename+' missing accessible name');
      assert(f.layout.nav.every(x=>x.w>=44&&x.h>=44),f.filename+' short navigation target');
      if(f.filename.endsWith('text200')) assert(f.layout.rows>=2||f.layout.nav.length===1&&f.layout.nav[0].id==='more',f.filename+' enlarged nav must wrap or fold');
    }
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

