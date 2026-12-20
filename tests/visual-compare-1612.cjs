// Compare real local production screens, no login/download or editing needed.
const {writeFileSync,mkdirSync}=require('node:fs');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const origins={
  before:{site:process.env.BAGYT_BEFORE_SITE,web:process.env.BAGYT_BEFORE_WEB},
  after:{site:process.env.BAGYT_AFTER_SITE,web:process.env.BAGYT_AFTER_WEB},
};
for(const pair of Object.values(origins))for(const address of Object.values(pair))assert.equal(new URL(address).hostname,'127.0.0.1');
const evidence=process.env.BAGYT_EVIDENCE||'.cache/bagyt-local-visual-comparison';
const pages=[
  {key:'site',target:'site',suffix:'',ready:'.introduction',
    parts:['.header','.introduction','.introduction h1','.entry','.entry a.action','.entry a[href$="#create/cover"]']},
  {key:'home',target:'web',suffix:'#home',ready:'[data-entry-art]',
    parts:['.v1-top','.v1-nav','[data-section=learn]','.entry-exhibit','.entry-exhibit h1','[data-entry-art]','[data-entry-swap]','[data-create-entry=cover]']},
  {key:'cover',target:'web',suffix:'#create/cover',ready:'[data-print-canvas]',
    parts:['.v1-top','.v1-nav','.cover-play header h1','.cover-play-stage','.print-art','[data-print-canvas]','[data-print-cell="5"]','[data-cover-title]','[data-cover-observation]','[data-cover-lesson]','[data-cover-save]']},
  {key:'course',target:'web',suffix:'#learn/virtual-circuit',ready:'[data-lesson=virtual-circuit]',
    parts:['.bagyt-learning','.bagyt-learning__outline','.bagyt-learning h1','.bagyt-learning__intro','.lesson-experiment','.lesson-experiment input[type=range]','.bagyt-learning form','form legend','form button[type=submit]']},
  {key:'engineering-web',target:'web',suffix:'#studio/engineering',ready:'[data-testid=lab-viewport]',
    parts:['.bgl-studio','.bgl-studio h1','[data-testid=lab-viewport]','[data-testid=lab-stage]','[data-testid=lab-tools]','[data-testid=lab-board]','[data-testid=lab-run]','[data-testid=lab-diagnostic]']},
  {key:'downloads',target:'site',suffix:'',path:'/downloads/',ready:'main h1',
    parts:['.header','main h1','main h2','main button','main select','main a[href*="#home"]']},
];
const round=n=>Math.round(n*100)/100;
(async()=>{
  const b=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
  const output=[];
  try{
    for(const [when,urls] of Object.entries(origins)){
      const dir=join(evidence,when);
      mkdirSync(dir,{recursive:true});
      for(const [width,height,lang] of [[1440,900,'ru'],[390,844,'kk']]){
        const c=await b.newContext({viewport:{width,height},isMobile:width<500,hasTouch:width<500,deviceScaleFactor:1,locale:lang,reducedMotion:'reduce'});
        const p=await c.newPage();
        await c.route(u=>!Object.values(urls).map(v=>new URL(v).origin).includes(u.origin),r=>r.abort());
        for(const screen of pages){
          const u=new URL(screen.path||urls[screen.target],urls[screen.target]);
          u.searchParams.set('lang',lang);u.hash=screen.suffix;
          await p.goto(u.href);
          await p.locator(screen.ready).first().waitFor({timeout:9000});
          await p.evaluate(()=>document.fonts.ready);
          const state=await p.evaluate(parts=>{
            const r={scrollX,scrollY,dpr:devicePixelRatio,pageWidth:document.documentElement.scrollWidth,innerWidth,innerHeight};
            return { ...r, bounds:parts.map(selector=>{
              const el=[...document.querySelectorAll(selector)].find(n=>n.getClientRects().length);
              if(!el)return {selector,visible:false};
              const cs=getComputedStyle(el),{x,y,width:w,height:h}=el.getBoundingClientRect();
              return {selector,visible:true,x,y,w,h,inlineEnd:innerWidth-x-w,blockEnd:innerHeight-y-h,
                font:cs.fontSize,leading:cs.lineHeight,weight:cs.fontWeight,line:cs.borderTopWidth,radius:cs.borderTopLeftRadius,
                text:cs.color,background:cs.backgroundColor,padding:cs.padding};
            })};
          },screen.parts);
          assert(state.pageWidth<=state.innerWidth+1,when+' '+screen.key+' '+width);
          const image=join(dir,screen.key+'-'+width+'x'+height+'-'+lang+'.png');
          await p.screenshot({path:image,animations:'disabled'});
          output.push({when,screen:screen.key,lang,width,height,url:u.href,evidence:image,browser:b.version(),...state});
        }
        await c.close();
      }
    }
    const keys=['when','screen','lang','width','height','url','browser','dpr','scrollX','scrollY','evidence','selector','visible','x','y','w','h','inlineEnd','blockEnd','font','leading','weight','line','radius','text','background','padding'];
    const quote=v=>'"'+String(typeof v==='number'?round(v):v??'').replaceAll('"','""')+'"';
    const rows=output.flatMap(({bounds,...o})=>bounds.map(box=>keys.map(f=>quote({...o,...box}[f])).join(',')));
    writeFileSync(join(evidence,'bagyt_measurements.csv'),[keys.join(','),...rows].join('\n')+'\n');
    console.log(JSON.stringify({screenshots:output.length,rows:rows.length,visible:output.flatMap(o=>o.bounds).filter(b=>b.visible).length,browser:b.version()}));
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

