const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const web=new URL(process.env.BAGYT_URL||'http://127.0.0.1:4181/app/');
const out=process.env.BAGYT_EVIDENCE||'.cache/perf-1612';
assert.equal(web.hostname,'127.0.0.1');
fs.mkdirSync(out,{recursive:true});
const round=n=>Math.round(100*n)/100;
const distribution=data=>{
  const s=[...data].sort((a,b)=>a-b);
  const q=p=>round(s[Math.min(s.length-1,Math.max(0,Math.ceil(p*s.length)-1))]);
  return {n:s.length,min:q(0),p50:q(.5),p95:q(.95),max:q(1)};
};
async function trial(mode,flags,throttle,viewport){
  const b=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,args:['--no-sandbox','--disable-dev-shm-usage',...flags]});
  const c=await b.newContext({viewport,reducedMotion:'reduce',deviceScaleFactor:1});
  const p=await c.newPage(), d=await c.newCDPSession(p);
  try{
    await c.route(u=>u.origin!==web.origin&&!['data:','blob:'].includes(u.protocol),r=>r.abort());
    await d.send('Performance.enable');
    if(throttle>1)await d.send('Emulation.setCPUThrottlingRate',{rate:throttle});
    const app=fragment=>new URL('?lang=ru'+fragment,web).href;
    const began=performance.now();
    await p.goto(app('#home'),{waitUntil:'domcontentloaded'});
    await p.locator('[data-entry-art]').waitFor();
    const homeMs=round(performance.now()-began);
    const action=performance.now(),swap=p.locator('[data-entry-swap]');
    await swap.press('Enter');
    assert.equal(await swap.getAttribute('aria-pressed'),'true');
    const firstGestureMs=round(performance.now()-action);
    const nav=performance.now();
    await p.goto(app('&topic=phenomenon%3Aspace-earth#atlas'),{waitUntil:'domcontentloaded'});
    const expected=mode==='flat'?'flat':'webgl2';
    const surface=p.locator('[data-earth-globe='+expected+']');
    await surface.first().waitFor({timeout:13000});
    const sceneMs=round(performance.now()-nav);
    const renderer=await surface.first().evaluate(el=>{
      const canvas=el.matches('canvas')?el:el.querySelector('canvas');
      const gl=canvas?.getContext('webgl2');
      if(!gl)return null;
      const e=gl.getExtension('WEBGL_debug_renderer_info');
      return e?String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)):'webgl2 (driver identity hidden)';
    });
    await p.locator('[data-earth-mode=interior]').first().click();
    assert.equal(await p.locator('[data-earth-mode=interior]').first().getAttribute('aria-pressed'),'true');
    const target=p.locator('[data-earth-canvas]').first();
    let trace=null;
    if(mode!=='flat'){
      await target.scrollIntoViewIfNeeded();await target.focus();
      await p.evaluate(()=>{
        window.bagytMeasure=[];
        const canvas=document.querySelector('[data-earth-canvas]');
        canvas.addEventListener('keydown',event=>{
          if(event.key!=='ArrowRight')return;
          const t=performance.now();
          requestAnimationFrame(t1=>requestAnimationFrame(t2=>window.bagytMeasure.push([performance.now()-t,t2-t1])));
        });
      });
      const before=Object.fromEntries((await d.send('Performance.getMetrics')).metrics.map(o=>[o.name,o.value]));
      for(let i=0;i<45;i++){
        await p.keyboard.press('ArrowRight');
        await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
      }
      const after=Object.fromEntries((await d.send('Performance.getMetrics')).metrics.map(o=>[o.name,o.value]));
      const samples=await p.evaluate(()=>window.bagytMeasure);
      assert(samples.length>=40);
      trace={inputToSecondRAF:distribution(samples.map(s=>s[0])),RAFInterval:distribution(samples.map(s=>s[1])),
        rendererMainThreadMs:round((after.TaskDuration-before.TaskDuration)*1000),
        rendererJSHeapMiB:round(after.JSHeapUsedSize/2**20)};
    }else{
      const core=p.locator('[data-earth-layer=outer-core]').first();
      await core.click();assert.equal(await core.getAttribute('aria-pressed'),'true');
    }
    await p.screenshot({path:path.join(out,mode+'.png'),animations:'disabled'});
    return {mode,browser:b.version(),viewport,throttle,renderer,homeMs,firstGestureMs,sceneMs,trace,
      caveat:'Synthetic input. RAF is elapsed browser scheduling, not hardware FPS.'};
  }finally{await c.close();await b.close();}
}
(async()=>{
  const rows=[
    await trial('webgl-software',['--use-angle=swiftshader','--enable-unsafe-swiftshader'],1,{width:1440,height:900}),
    await trial('flat',['--disable-webgl'],4,{width:390,height:844}),
  ];
  fs.writeFileSync(path.join(out,'perf.json'),JSON.stringify(rows,null,2));
  console.log(JSON.stringify(rows,null,2));
})().catch(e=>{console.error(e);process.exitCode=1;});

