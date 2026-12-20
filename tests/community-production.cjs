/** BAĞYT F: real Web bundle, fresh browser context, application IndexedDB. Not native.
 * BAGYT_PROD_DIR=.cache/launch/web-4179 CHROMIUM_BIN=/path/to/chromium node tests/community-production.cjs
 * Optional BAGYT_EXPECTED_MANIFEST points to the original host file size and SHA256 map.
 */
'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const output=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/community-production');
const root=path.resolve(process.env.BAGYT_PROD_DIR||'.cache/launch/web-4179');
const diagnostics=[];
const hash=b=>createHash('sha256').update(b).digest('hex');
const content=new Map(),manifest={};
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp','.webm':'video/webm','.mp4':'video/mp4','.svg':'image/svg+xml','.woff2':'font/woff2','.json':'application/json'};
for(const file of fs.readdirSync(root,{recursive:true}).sort()){
  const name=file.split(path.sep).join('/');
  if(!/^(assets\/)?[\w.-]+$/.test(name))continue;
  const full=path.join(root,file);
  if(!fs.lstatSync(full).isFile())continue;
  const data=fs.readFileSync(full);
  content.set(name,data);
  manifest[name]=[data.length,hash(data)];
}
const expected=process.env.BAGYT_EXPECTED_MANIFEST;
if(expected)assert.deepEqual(manifest,JSON.parse(fs.readFileSync(expected,'utf8')),'Production asset mismatch.');
const document=content.get('index.html').toString();
const entry=document.match(/assets\/index-[^"']+\.js/)[0];
const mount=document.includes('src="/app/assets/')?'/app/':'/';
assert.ok(content.has(entry));
const server=http.createServer((req,res)=>{
  const requestPath=new URL(req.url,'http://127.0.0.1').pathname;
  if(!requestPath.startsWith(mount)){res.writeHead(404).end();return;}
  const key=requestPath.slice(mount.length)||'index.html';
  if(!content.has(key)){res.writeHead(404).end();return;}
  res.writeHead(200,{'Content-Type':mime[path.extname(key)]||'application/octet-stream'});
  res.end(content.get(key));
});
const reports=[];
async function run(browser,locale){
  const compact=locale==='kk', width=compact?360:1440, height=compact?740:900;
  const url='http://127.0.0.1:'+server.address().port;
  const ctx=await browser.newContext({locale:compact?'kk-KZ':'ru-RU',viewport:{width,height},hasTouch:compact,isMobile:compact,acceptDownloads:true});
  await ctx.route(x=>x.origin!==url && !['data:','blob:'].includes(x.protocol),r=>{diagnostics.push('network '+new URL(r.request().url()).origin);return r.abort()});
  const tab=await ctx.newPage();tab.setDefaultTimeout(6500);
  tab.on('pageerror',e=>diagnostics.push(e.message.slice(0,180)));
  const id=n=>tab.getByTestId(n), hit=async n=>compact?id(n).tap():id(n).click(), seen=async n=>id(n).waitFor({state:'visible'});
  const paint=()=>tab.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
  const shot=async(name,loc)=>{
    await paint();
    const local=path.join(output,locale+'-'+name+'.png');
    if(loc) await loc.screenshot({path:local,animations:'disabled'});else await tab.screenshot({path:local,animations:'disabled'});
  };
  const saved=async()=>id('lab-save-state').filter({hasText:/^(Сохранено|Сақталды)$/}).waitFor();
  const fit=async()=>assert.equal(await tab.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'horizontal overflow: '+locale);
  const go=async hash=>{await tab.goto(url+mount+'?lang='+locale+'#'+hash,{waitUntil:'domcontentloaded'});};
  const catalog=async()=>{
    const link=tab.locator('nav.v1-nav [data-section="community"]:visible').first();
    if(await link.isVisible()){
      if(compact)await link.tap();else await link.click();
    }else await go('community');
    await seen('community');
  };
  const engineering=async()=>{await go('studio/engineering');await seen('lab-finish');};
  const studioPreference=async verifyOnly=>{
    const before=tab.url();
    const oldControls='.v1-learning-depth,[data-home-mode],.learn-modes,.bj-mode,input[name=web-depth]';
    assert.equal(await tab.locator(oldControls).count(),0);
    const opener=tab.getByRole('button',{name:compact?'Баптаулар':'Настройки',exact:true});
    if(compact)await opener.tap();else await opener.press('Enter');
    const panel=tab.locator('dialog.preferences-dialog');
    await panel.waitFor();
    assert.deepEqual(await panel.locator('input[name=web-depth]').evaluateAll(items=>items.map(r=>r.value)),['guided','studio']);
    const advanced=panel.locator('input[name=web-depth][value=studio]');
    if(!verifyOnly)await advanced.check();
    assert.equal(await advanced.isChecked(),true);
    await panel.getByRole('button',{name:compact?'Дайын':'Готово'}).click();
    await panel.waitFor({state:'detached'});
    assert.equal(tab.url(),before);
    assert.equal(await tab.locator(oldControls).count(),0);
    assert.equal(await tab.locator('.app-frame').getAttribute('data-help-mode'),'studio');
  };
  const record=key=>tab.evaluate(async key=>{
    const request=indexedDB.open('bagyt-learning-records-v1');
    const db=await new Promise((resolve,reject)=>{
      request.onupgradeneeded=()=>request.transaction.abort();
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
    });
    try {
      const query=db.transaction('records','readonly').objectStore('records').get(key);
      return await new Promise((resolve,reject)=>{
        query.onsuccess=()=>resolve(JSON.parse(query.result??'null'));
        query.onerror=()=>reject(query.error);
      });
    }finally{db.close();}
  },key);
  const inventory=()=>record('bagyt.workbench.system.v1');
  const installed=async()=>((await record('bagyt.community.v1'))?.installed??[]);
  const quick=async n=>{
    const s=await inventory();
    const p=s.projects.find(p=>p.id===s.active);
    assert.equal(p.parts.filter(e=>!!e.kit).length,n);
    return p;
  };
  const report={locale,width,height,testSurface:'production Web, real navigation and IndexedDB, fresh browser profile',kits:[],status:'PARTIAL'};
  reports.push(report);
  try {
    await go('community');await seen('community');await paint();await fit();
    assert.equal(await tab.locator('main').count(),1);
    assert.equal((await installed()).length,0);
    const first=await tab.locator('.bc-grid [data-testid=community-preview] canvas[role=img]').evaluateAll(els=>els.map(canvas=>{
      const ctx=canvas.getContext('2d'),bytes=ctx.getImageData(0,0,canvas.width,canvas.height).data;
      const colors=new Set();
      for(let k=0;k<bytes.length;k+=36)if(bytes[k+3])colors.add(bytes[k]*65536+bytes[k+1]*256+bytes[k+2]);
      return {width:canvas.width,height:canvas.height,colors:colors.size};
    }));
    assert.equal(first.length,3);assert.ok(first.every(x=>x.colors>=12));
    report.catalogCanvases=first;
    await shot('catalog');
    const packages=[['bagyt.conveyor','sorter-observation','conveyor',6,/A: 3 .*B: 1/],
      ['bagyt.electronics','virtual-circuit','lamp',4,/0\.5 A.*0\.75 A/],
      ['bagyt.logic-data','logic-condition','compare',6,/A: 3 .*B: 9/]];
    for (const [name,lesson,component,count,check] of packages) {
      await hit('community-details-'+name);await seen('community-details');
      await fit();await paint();
      const timeline=id('community-frame');
      const telemetry=(await id('community-telemetry').innerText()).trim();
      assert.match(telemetry,check);
      const detail=id('community-details');
      await shot('detail-'+name.split('.')[1],compact?detail.locator('.bc-gallery'):detail);
      await timeline.focus();await tab.keyboard.press('Home');assert.equal(await timeline.inputValue(),'0');
      await tab.keyboard.press('End');assert.equal(await timeline.inputValue(),await timeline.getAttribute('max'));
      await hit('community-view-'+component);
      const canvas=detail.locator('.bc-gallery canvas[role=img]');
      await canvas.focus();await paint();
      const pixels=async()=>hash(await canvas.evaluate(el=>el.toDataURL()));
      const before=await pixels();
      await tab.keyboard.press('ArrowRight');await paint();
      const after=await pixels();assert.notEqual(before,after);
      if(name==='bagyt.conveyor')await shot('rotated-component',detail.locator('.bc-gallery'));
      await tab.keyboard.press('0');await paint();
      assert.equal(await pixels(),before);
      await hit('community-view-scene');
      await hit('community-lesson');await tab.locator('.bagyt-learning[data-lesson="'+lesson+'"]').waitFor();
      const lessonRoute=new URL(tab.url()).hash;
      assert.equal(lessonRoute,'#learn/'+lesson);
      await catalog();await hit('community-details-'+name);await seen('community-details');
      await hit('community-install-'+name);await seen('community-example-'+name);
      await hit('community-example-'+name);await seen('lab-finish');
      const project=await quick(count);
      const exact=(await installed()).find(item=>item.manifest.id===name);
      assert.equal(exact.enabled,true);assert.equal(exact.manifest.version,'2.0.0');
      assert.ok(project.parts.filter(n=>n.kit).every(n=>n.kit.packageId===name&&n.kit.version==='2.0.0'));
      assert.ok(project.parts.some(x=>x.kit?.packageId===name));
      await hit('lab-finish');await hit('lab-save');await saved();
      const result=(await id('lab-output').innerText()).trim();
      assert.match(result,check);
      await shot('run-'+name.split('.')[1],id('lab-output'));
      const labRoute=new URL(tab.url()).hash;
      assert.match(labRoute, name==='bagyt.logic-data'?/intelligence/:/engineering/);
      report.kits.push({name,lessonRoute,labRoute,telemetry,componentCameraChanged:before!==after,cameraReset:true,project:project.id,parts:project.parts.length,connected:project.wires.length,result});
      await catalog();await seen('community');
    }
    assert.equal((await installed()).length,3);
    await ctx.setOffline(true);
    await hit('community-create');await seen('community-editor');
    await id('community-primitive').selectOption('source');
    await id('community-name-ru').fill('Учебная подача');await id('community-name-kk').fill('Оқу бергіші');
    await hit('community-add-preset');await id('community-primitive').selectOption('conveyor');
    await id('community-param-speed').fill('3');
    await hit('community-add-preset');await id('community-primitive').selectOption('bin');
    await seen('community-assembly');await fit();
    await id('community-node').selectOption('0');await id('community-input').selectOption('2:in');await hit('community-connect');
    await id('community-node').selectOption('1');await id('community-input').selectOption('3:in');await hit('community-connect');
    assert.equal(await id('community-connections').locator('li').count(),2);
    assert.match(await id('community-telemetry').innerText(),/^(Доставлено|Жеткізілді): 4$/);
    await studioPreference(false);assert.equal(await id('community-connections').locator('li').count(),2);
    await shot('wiring',id('community-assembly'));
    await hit('community-save');await seen('community');
    const own=tab.locator('[data-package-id^="local."]').first();
    await own.waitFor();const key=await own.getAttribute('data-package-id');assert.ok(key.startsWith('local.'));
    const [download]=await Promise.all([tab.waitForEvent('download'),hit('community-export-'+key)]);
    const bytes=[];for await(const chunk of await download.createReadStream())bytes.push(chunk);
    const file=Buffer.concat(bytes), pkg=JSON.parse(file.toString('utf8'));
    assert.equal(pkg.api,2);assert.equal(pkg.layout.wires.length,2);assert.equal(pkg.components[1].defaults.speed,3);
    fs.writeFileSync(path.join(output,locale+'-class.bagyt.json'),file);
    assert.equal(pkg.id,key);assert.equal(pkg.components.length,3);
    await hit('community-remove-'+key);await hit('community-confirm-remove');await own.waitFor({state:'hidden'});
    const upload=buffer=>id('community-import').setInputFiles({name:'case.bagyt.json',mimeType:'application/json',buffer});
    const invalid=structuredClone(pkg);invalid.layout.wires[0].input='drive';
    await upload(Buffer.from(JSON.stringify(invalid)));await seen('community-error');
    assert.equal(await id('community-error').getAttribute('data-error-code'),'wires');assert.equal(await own.count(),0);
    await shot('import-error',id('community-error'));
    await upload(file);await seen('community-import-preview');await hit('community-confirm-import');await own.waitFor();
    assert.deepEqual((await installed()).find(x=>x.manifest.id===key).manifest,pkg);
    const ids=[];
    for(let i=0;i<2;i++){
      await hit('community-example-'+key);await seen('lab-finish');await hit('lab-finish');await hit('lab-save');await saved();
      const p=await quick(3);
      assert.equal(p.parts[1].value,3);assert.equal(p.wires.length,2);ids.push(p.id);
      await catalog();await own.waitFor();
    }
    assert.notEqual(ids[0],ids[1]);
    const originals=(await inventory()).projects.filter(p=>ids.includes(p.id));
    assert.equal(originals.length,2);
    await hit('community-toggle-'+key);await id('community-example-'+key).waitFor({state:'hidden'});
    await engineering();await seen('lab-finish');assert.ok(await id('lab-run').isDisabled());
    assert.match(await id('lab-diagnostic').innerText(),/версия пакета|нұсқасы қажет/);
    await shot('disabled',id('lab-diagnostic'));
    assert.equal((await installed()).find(x=>x.manifest.id===key).enabled,false);
    assert.deepEqual((await inventory()).projects.filter(p=>ids.includes(p.id)),originals);
    await id('lab-project').selectOption(String(ids[0]));
    await id('lab-diagnostic').filter({hasText:/версия пакета|нұсқасы қажет/}).waitFor();
    assert.ok(await id('lab-run').isDisabled());
    await id('lab-project').selectOption(String(report.kits[0].project));
    await tab.locator('[data-testid=lab-run]:enabled').waitFor();
    await hit('lab-finish');assert.match(await id('lab-output').innerText(),/A: 3 .*B: 1/);
    await catalog();await own.waitFor();await hit('community-toggle-'+key);await seen('community-example-'+key);
    await ctx.setOffline(false);await tab.reload();await own.waitFor();
    assert.equal((await installed()).find(x=>x.manifest.id===key).enabled,true);
    assert.deepEqual((await inventory()).projects.filter(p=>ids.includes(p.id)),originals);
    await studioPreference(true);
    await engineering();await seen('lab-finish');
    await tab.locator('[data-testid=lab-run]:enabled').waitFor();
    await id('lab-project').selectOption(String(ids[0]));await hit('lab-save');await saved();
    const restored=await quick(3);assert.equal(restored.id,ids[0]);assert.ok(await id('lab-run').isEnabled());
    await hit('lab-finish');assert.match(await id('lab-output').innerText(),/^(Доставлено|Жеткізілді): 4$/);
    await hit('lab-empty');await hit('lab-save');await saved();
    await quick(0);
    await hit('lab-assembly-'+key);await hit('lab-assembly-'+key);
    await hit('lab-finish');await hit('lab-save');await saved();
    const combined=await quick(6);
    assert.equal(combined.wires.length,4);
    assert.equal(new Set(combined.parts.map(n=>n.id)).size,6);
    assert.equal(new Set(combined.parts.map(n=>n.col+':'+n.row)).size,6);
    assert.match(await id('lab-output').innerText(),/^(Доставлено|Жеткізілді): 8$/);
    await shot('inserted',id('lab-viewport'));
    await shot('complete');
    await fit();
    report.reuse={id:combined.id,copies:2,parts:combined.parts.length,wires:combined.wires.length,result:await id('lab-output').innerText()};
    report.local={nodes:pkg.layout.nodes.length,wires:pkg.layout.wires.length,presetSpeed:pkg.components[1].defaults.speed,checkedExport:hash(file),
      rejectedInvalid:'wires',idRefs:ids,afterDisable:'both projects blocked, independent Conveyor remains runnable',bothProjectSnapshotsUnchanged:true,afterReenable:'restored',retainedComplexitySwitch:true,retainedAfterReload:true};
    report.status='PASS';
  } catch (e) {report.status='FAIL';report.detail=e.message.split('\n').slice(0,8).join('\n');await shot('failure').catch(()=>{});throw e;}
  finally{await ctx.close();}
}
(async()=>{
  fs.mkdirSync(output,{recursive:true});
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  let browser;
  try {
    browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_BIN||process.env.CHROMIUM_PATH||undefined,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
    for (const lang of ['ru','kk']) await run(browser,lang);
    assert.deepEqual(diagnostics,[]);console.log(JSON.stringify(reports,null,2));
  } finally {
    fs.writeFileSync(path.join(output,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
    const snapshot={entry,sha256:manifest[entry][1],comparedToExpectedManifest:!!expected,files:content.size,bytes:[...content.values()].reduce((n,b)=>n+b.length,0)};
    fs.writeFileSync(path.join(output,'community-production.json'),JSON.stringify({browser:browser?.version(),snapshot,checks:reports,diagnostics},null,2)+'\n');
    if(browser)await browser.close();server.close();
  }
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
