const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const u=new URL(process.env.BAGYT_URL);
assert(u.hostname==='127.0.0.1'&&u.pathname==='/app/');
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/studio-properties-browser');
const field='[data-geo-coordinate=bx]',outer='[data-geo-workspace]';
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const b=await chromium.launch({args:['--disable-dev-shm-usage']});
 const c=await b.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
 const p=await c.newPage(),q=s=>p.locator(s),errors=[];
 await c.route('**/*',r=>new URL(r.request().url()).origin===u.origin?r.continue():r.abort());
 p.on('pageerror',e=>errors.push(e.message));
 async function exportGeometry(){
  await q(outer).locator('header').getByRole('button',{name:'Экспорт',exact:true}).click();
  const raw=await q('dialog[open] [data-transfer-json]').inputValue();
  await p.keyboard.press('Escape');
  return JSON.parse(raw).extensions['bagyt-motion-study-v1'];
 }
 async function enter(v){await q(field).fill(v);await q(field).press('Enter');}
 try{
  await p.goto(new URL('?lang=ru#studio/geometry',u).href);
  const start=q('[data-start-work=motion-lab]');
  if(await Promise.race([q(outer).waitFor().then(()=>false),start.waitFor().then(()=>true)]))await start.click();
  await q(outer).waitFor();
  assert.equal(await q(field).getAttribute('data-studio-unit'),'grid');
  const exact='0.000023';await enter(exact);assert.equal(await q(field).inputValue(),exact);
  assert.equal((await exportGeometry()).b.x,Number(exact));
  await enter('17');assert.equal(await q(field).getAttribute('aria-invalid'),'true');
  assert.equal((await exportGeometry()).b.x,Number(exact));
  await q(field).press('Escape');assert.equal(await q(field).inputValue(),exact);
  await q('[data-geo-unit]').selectOption('cm');
  const calibration=q('[data-geo-scale]');
  assert.equal(await calibration.getAttribute('data-studio-unit'),'calibratedGrid');
  await calibration.fill('2.5');await calibration.press('Enter');
  assert.equal((await exportGeometry()).calibration.scale,2.5);
  await q('[data-geo-save]').click();
  await q('[data-geo-save-state]').getByText(/^Сохранено$/).waitFor();
  await p.reload();await q(outer).waitFor();
  assert.equal(await q(field).inputValue(),exact);
  assert.equal(await calibration.inputValue(),'2.5');
  await p.screenshot({path:path.join(out,'01-coordinate-precise-on-reopen.png')});
  assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({browser:b.version(),unit:'grid',precise:Number(exact),reopened:true,invalid17KeptCommittedCoordinate:true,calibration:{unit:'cm-per-cell',scale:2.5},errors},null,2));
 }finally{await c.close();await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
