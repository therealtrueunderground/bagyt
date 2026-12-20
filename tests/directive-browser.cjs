const { chromium }=require(process.env.PLAYWRIGHT_PACKAGE || 'playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const http=require('node:http')
const path=require('node:path')
const root=path.resolve(process.env.BAGYT_PROD_DIR || '.cache/launch/web-4179')
const liveMedia=process.env.BAGYT_LIVE_MEDIA==='1'
const scenarios=new Set((process.env.BAGYT_SCENARIOS||'').split(',').filter(Boolean))
const proof=path.resolve(process.env.BAGYT_EVIDENCE || '.cache/directive-qa')
fs.mkdirSync(proof,{recursive:true})
const ext={'.js':'text/javascript','.html':'text/html; charset=utf-8','.css':'text/css','.jpg':'image/jpeg','.webm':'video/webm','.mp4':'video/mp4'}
const {pathToFileURL}=require('node:url')
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost'), n=url.pathname==='/'?'index.html':url.pathname.slice(1);
 if(!/^(assets\/)?[\w.-]+$/.test(n)||!fs.existsSync(path.join(root,n))){res.statusCode=404;return res.end()}
 res.setHeader('Content-Type',ext[path.extname(n)]||'application/octet-stream');
 fs.createReadStream(path.join(root,n)).pipe(res)
})
const results=[]
async function main(){
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 const base='http://127.0.0.1:'+server.address().port
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN || undefined,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl']})
 try {
 for(const locale of ['ru','kk']){
  const isMobile=locale==='kk';
  const ctx=await browser.newContext({viewport:isMobile?{width:360,height:740}:{width:1440,height:900},hasTouch:isMobile,isMobile});
  const page=await ctx.newPage();page.setDefaultTimeout(8000)
  const errors=[],extreq=[];page.on('pageerror',e=>errors.push(e.message))
  await ctx.route(u=>u.origin!==base&&!['blob:','data:'].includes(u.protocol),r=>{
   const host=new URL(r.request().url()).hostname;
   extreq.push(host);
   return liveMedia&&host==='assets.science.nasa.gov'?r.continue():r.abort();
  })
  const t=(ru,kk)=>isMobile?kk:ru
  const id=n=>page.getByTestId(n)
  const shown=loc=>loc.waitFor({state:'visible'})
  const nav=name=>page.locator('nav.v1-nav [data-section="'+name+'"]')
  const go=hash=>page.goto(base+'/?lang='+locale+hash,{waitUntil:'domcontentloaded'})
  const shot=name=>page.screenshot({path:path.join(proof,locale+'-'+name+'.png'),animations:'disabled'})
  const noPersistentMode=async()=>{
   assert.equal(await page.locator('.v1-learning-depth,[data-home-mode],.learn-modes,.bj-mode,input[name=web-depth]').count(),0);
  }
  const preferences=async(mode,verifyOnly=false)=>{
   await noPersistentMode();
   const prior=page.url();
   const opener=page.getByRole('button',{name:t('Настройки','Баптаулар'),exact:true});
   if(isMobile)await opener.tap();else await opener.press('Enter');
   const dialog=page.locator('dialog.preferences-dialog');await shown(dialog);
   const radios=dialog.locator('input[name=web-depth]');
   assert.deepEqual(await radios.evaluateAll(items=>items.map(r=>r.value)),['guided','studio']);
   const selected=dialog.locator('input[name=web-depth][value='+mode+']');
   if(!verifyOnly)await selected.check();
   assert.equal(await selected.isChecked(),true);
   if(verifyOnly)await shot('settings-restored');
   if(isMobile)await dialog.getByRole('button',{name:t('Готово','Дайын')}).tap();
   else await page.keyboard.press('Escape');
   await dialog.waitFor({state:'detached'});
   assert.equal(page.url(),prior,'Preferences must not navigate away from the active task');
   if(!isMobile)assert.ok(await opener.evaluate(el=>el===document.activeElement),'restore keyboard focus');
   assert.equal(await page.locator('.app-frame').getAttribute('data-help-mode'),mode);
   await noPersistentMode();
  }
  const check=async(code,run)=>{if(scenarios.size&&!scenarios.has(code))return;try{const fact=await run();results.push({locale,code,status:'PASS',fact})}catch(e){results.push({locale,code,status:'FAIL',detail:e.message.split('\n').slice(0,5).join('\n')});await shot(code.replaceAll('/','-')+'-failed').catch(()=>{})}}
  await check('A',async()=>{
   await go('');await shown(page.locator('[data-create-entry=cover]'));
   await shot('home');
   await page.locator('details.entry-library > summary').click();
   await shown(page.locator('.entry-feature h2').filter({hasText:t('Почему меняется вид Луны?','Айдың көрінісі неге өзгереді?')}));
   await page.locator('.entry-start button').click();
   await shown(page.getByRole('heading',{name:t('Почему меняется вид Луны?','Айдың көрінісі неге өзгереді?')}));
   assert.equal(await page.locator('main').count(),1);
   assert.deepEqual(extreq,[]);
   const disc=page.locator('[data-lesson-moon-disc]');
   assert.equal(await disc.getAttribute('data-lesson-moon-disc'),'1');
   await page.locator('[data-lesson-moon-select="2"]').press('Enter');
   assert.equal(await disc.getAttribute('data-lesson-moon-disc'),'2');
   await page.locator('[data-lesson-moon-select="0"]').click();
   assert.equal(await disc.getAttribute('data-lesson-moon-disc'),'0');
   await page.locator('form').first().getByRole('radio').first().check();
   await page.locator('form').first().getByRole('button',{name:t('Проверить','Тексеру'),exact:true}).click();
   await shown(page.locator('[data-status="incorrect"]'));
   await page.locator('form').first().getByRole('radio').nth(1).check();
   await page.locator('form').first().getByRole('button',{name:t('Проверить','Тексеру'),exact:true}).click();
   await shown(page.locator('[data-status="correct"]'));
   const video=page.getByRole('button',{name:t('Открыть фрагмент NASA','NASA үзіндісін ашу')}).first()
   await video.click();
   if(liveMedia){
    const media=page.locator('.bagyt-learning__player video');
    await shown(media);
    assert.match(await media.getAttribute('src'),/#t=17,68$/);
    await page.waitForFunction(()=>{const v=document.querySelector('.bagyt-learning__player video');return v?.readyState>=2&&Math.abs(v.currentTime-17)<0.2},null,{timeout:25000});
    await page.getByRole('button',{name:t('Повторить фрагмент','Үзіндіні қайталау')}).click();
    await page.waitForFunction(()=>{const v=document.querySelector('.bagyt-learning__player video');return !v.paused&&v.currentTime>17.25});
    await media.evaluate(v=>{v.textTracks[0].mode='hidden';v.currentTime=67.6});
    await page.waitForFunction(()=>{const v=document.querySelector('.bagyt-learning__player video');return v.paused&&Math.abs(v.currentTime-68)<0.3&&v.textTracks[0].cues?.length>0},null,{timeout:15000});
    await shot('official-video');
    await page.getByRole('button',{name:t('Открыть фрагмент NASA','NASA үзіндісін ашу')}).nth(1).click();
    assert.match(await media.getAttribute('src'),/#t=68,153$/);
    await page.waitForFunction(()=>{const v=document.querySelector('.bagyt-learning__player video');return v?.readyState>=2&&Math.abs(v.currentTime-68)<0.2},null,{timeout:25000});
   } else {
    await shown(page.getByRole('status').filter({hasText:t('Видео не загрузилось.','Бейне жүктелмеді.')}));
   }
   await page.getByRole('button',{name:t('Закрыть плеер','Ойнатқышты жабу')}).click()
   assert.deepEqual([...new Set(extreq)],['assets.science.nasa.gov'])
   await id('guide-toggle').click();await id('guide-start').click();await shown(id('guide-reply'));
   await page.keyboard.press('Escape');await id('guide-panel').waitFor({state:'hidden'});
   await shot('lesson');
   return liveMedia?'home→lesson, incorrect→correct, official stream started, stopped at 1:08, CC loaded, second excerpt seeks':'home→lesson, incorrect→correct, privacy opt-in and blocked official stream fallback';
  });
  await check('B',async()=>{
   await go('#learn/earth-layers');
   await page.getByRole('button',{name:t('Открыть Землю и сделать разрез','Жер моделін ашып, қиманы қосу')}).click();
   const cut=page.locator('[data-earth-mode="interior"]').first();await shown(cut);await cut.click();
   assert.equal(await cut.getAttribute('aria-pressed'),'true')
   const globe=page.locator('[data-earth-canvas]').first();await shown(globe);await globe.scrollIntoViewIfNeeded();
   await globe.focus();await globe.press('ArrowRight');await globe.press('ArrowRight');
   await shot('earth-cut');
   await page.getByRole('button',{name:t('Вернуться в урок','Сабаққа оралу')}).click();
   await page.locator('[data-lesson=earth-layers] form').last().getByRole('button',{name:t('Проверить','Тексеру'),exact:true}).click();
   await shown(page.locator('[data-lesson=earth-layers] form').last().locator('[data-status="correct"]'));
   return 'lesson→Atlas→section→rotate→return, practical observation certified by camera event';
  })
  await check('D',async()=>{
   await go('#studio');await shown(page.getByRole('heading',{name:'BAĞYT Studio'}));
   await page.locator('[data-hub-action=engineering-legacy]').click();
   await shown(id('lab-viewport'));await shown(id('lab-stage'));
   await shot('engineering');
   return 'production Web compact Engineering Lab reachable via Studio hub';
  })
  if(!isMobile)await check('D/E-full',async()=>{
   await go('#studio/engineering');await shown(id('lab-viewport'));
   await preferences('studio');
   const lab=n=>id('lab-'+n), click=n=>lab(n).click();
   await click('empty');
   assert.equal(await lab('board').getByRole('button').count(),0);
   for(const n of ['source','conveyor','sensor','sorter','bin','bin'])await click('add-'+n);
   const canvas=lab('viewport').locator('canvas[role=img]');
   const {projection,initialView}=await import(pathToFileURL(path.resolve(process.env.BAGYT_LAB_RENDER || 'packages/workspace/src/lab-render.ts')));
   const positions=[[1,3],[2,3],[3,3],[4,3],[5,2],[5,4]].map(([col,row])=>({col,row}));
   const select3D=async n=>{
    const r=await canvas.boundingBox(),c=projection(positions,initialView(),r.width,r.height,false);
    const point=positions[n-1],v=c.screen(point.col,n>4?.17:.405,point.row);
    await canvas.click({position:{x:v.x,y:v.y}});
   };
   await click('tools');await click('tool-wire');
   for(const [a,b] of [[1,2],[2,3],[3,4],[4,5],[4,6]]){
    await select3D(a);await select3D(b);
    await shown(lab('notice').filter({hasText:new RegExp('#'+a+' .*→ #'+b+' ')}));
   }
   await click('tool-select');await click('node-4');await click('finish');
   await shown(lab('output').filter({hasText:/A: 3 · B: 1/}));
   await lab('inspector').getByRole('button',{name:/Отсоединить #4 → #5/}).click();
   await shown(lab('diagnostic').filter({hasText:/Путь обрывается.*#4.*A/}));await shot('engineering-diagnostic');
   await lab('inspector').getByRole('combobox').last().selectOption('5:in');
   await lab('inspector').getByRole('button',{name:'Соединить',exact:true}).click();
   await click('finish');await shown(lab('output').filter({hasText:/A: 3 · B: 1/}));await click('save');
   await shown(lab('save-state').filter({hasText:/^Сохранено$/}));
   await id('guide-toggle').click();await id('guide-start').click();await shown(id('guide-reply'));
   await page.keyboard.press('Escape');await id('guide-panel').waitFor({state:'hidden'});
   await click('intelligence');await shown(lab('op-0'));await lab('op-0').selectOption('gt');
   for(let i=0;i<4;i++)await click('step');
   await shown(lab('variables').filter({hasText:/x=2.*false/}));
   await click('finish');await shown(lab('output').filter({hasText:/A: 1 · B: 3/}));await shot('intelligence-condition');
   return 'six objects built from empty, five links set through 3D, diagnosed broken branch, repaired and saved; actual Intelligence changed 3:1 to 1:3';
  });
  await check('F',async()=>{
   await go('#community');await shown(id('community'));
   await id('community-details-bagyt.conveyor').click();
   await shown(id('community-details'));
   assert.ok(await id('community-details').locator('canvas:visible').count());
   await id('community-install-bagyt.conveyor').click();
   await shown(id('community-example-bagyt.conveyor'));
   await shot('community');await id('community-example-bagyt.conveyor').click();
   await shown(id('lab-viewport'));
   return 'official 3D conveyor, installed, example opened in real Web Engineering Lab';
  })
  await check('G/H',async()=>{
   await go('#learn/reading-evidence');
   await page.getByRole('button',{name:t('Открыть «Войну и мир»','«Соғыс және бейбітшілік» романын ашу')}).click();
   await shown(id('reading-root'));
   await shown(id('reading-text'));assert.ok((await id('reading-text').innerText()).length>300);
   assert.equal(await id('reading-chapter').locator('option').count(),360);
   assert.equal(await id('floating-guide').count(),1);
   await id('guide-toggle').click();await shown(id('guide-panel'));
   await id('guide-start').click();await shown(id('guide-reply'));
   await shot('reading-guide');
   await page.keyboard.press('Escape');await id('guide-panel').waitFor({state:'hidden'});
   await shown(id('reading-text'));
   await id('reading-library').click();
   await id('reading-import').setInputFiles({name:'School check.txt',mimeType:'text/plain',buffer:Buffer.from('Утренняя заметка.\\n\\nНа столе лежала раскрытая книга. Это проверочный текст для импорта.','utf8')});
   await shown(page.getByText('School check',{exact:false}).first());
   return 'course, 360 chapters, contextual Guide and local TXT import in real Web';
  })
  await check('I',async()=>{
   await go('#learn/station-scale');await shown(page.locator('.bagyt-learning'));
   const draft=page.locator('.bagyt-learning input[type=text]').first();
   await preferences('guided');
   await draft.fill('0,48 м²');
   await preferences('studio');
   assert.equal(await draft.inputValue(),'0,48 м²');
   await page.reload();await shown(draft);assert.equal(await draft.inputValue(),'0,48 м²');
   await preferences('studio',true);
   assert.equal(await draft.inputValue(),'0,48 м²');
   return 'Preferences-only two modes; both the unsent answer and selected mode survive reload';
  })
  await check('J-layout',async()=>{
   await go('#learn/station-scale');await shown(page.locator('.bagyt-learning'));
   const a=await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth,document.documentElement.lang]);
   assert.ok(a[1]<=a[0]+1,JSON.stringify(a));assert.equal(a[2],locale);assert.deepEqual(errors,[]);
   return 'width '+a[0]+', document '+a[1]+', no page errors';
  })
  await ctx.close();
 }
 const summary={entry:fs.readFileSync(path.join(root,'index.html'),'utf8').match(/assets\/(index-[^"']+\.js)/)?.[1],browser:browser.version(),scope:'real production build; Chromium touch emulation only',results};
 fs.writeFileSync(path.join(proof,'web-production-qa.json'),JSON.stringify(summary,null,2)+'\n');
 console.log(JSON.stringify(summary,null,2));
 if(results.some(r=>r.status==='FAIL'))process.exitCode=1;
 }finally{await browser.close();server.close()}
}
main().catch(e=>{console.error(e);server.close();process.exitCode=1})
