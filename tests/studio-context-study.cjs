const assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const u=new URL(process.env.BAGYT_URL);
assert(u.protocol==='http:'&&u.hostname==='127.0.0.1'&&u.pathname==='/app/');
const out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/studio-context-study');
assert(out.startsWith(path.resolve('.cache')+path.sep));
const modal='dialog[data-sp-study][open]';
const {verifyCareer}=require('./studio-career-helper.cjs');

(async()=>{
 await fs.mkdir(out,{recursive:true});
 const b=await chromium.launch({args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const observations=[];
 try{
  for(const {lang,mode,width} of [{lang:'ru',mode:'guided',width:1440},{lang:'kk',mode:'studio',width:1100}]){
   const c=await b.newContext({viewport:{width,height:900},locale:lang,reducedMotion:'reduce',serviceWorkers:'block'});
   const foreign=[],errors=[],javascriptDialogs=[];
   await c.route('**/*',r=>{
    const origin=new URL(r.request().url()).origin;
    if(origin===u.origin)return r.continue();foreign.push(origin);return r.abort();
   });
   const p=await c.newPage(),q=s=>p.locator(s);p.setDefaultTimeout(10000);
   p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>{javascriptDialogs.push(d.type());void d.dismiss();});
   const shot=key=>p.screenshot({path:path.join(out,lang+'-'+mode+'-'+key+'.png'),animations:'disabled'});
   const enter=async(field,value)=>{await field.fill(value);await field.press('Enter');};
   const active=locator=>locator.evaluate(e=>e===document.activeElement);
   const getHeads=()=>p.evaluate(()=>new Promise((resolve,reject)=>{
    const r=indexedDB.open('bagyt:guest');
    r.onupgradeneeded=()=>r.transaction.abort();
    r.onerror=()=>reject(r.error);
    r.onsuccess=()=>{
     const db=r.result, tx=db.transaction(['heads','snapshots'],'readonly');
     const heads=tx.objectStore('heads');
     const names=heads.getAllKeys(), rows=heads.getAll(), versionKeys=tx.objectStore('snapshots').getAllKeys();
     tx.oncomplete=()=>{const result={names:names.result,rows:rows.result,versions:versionKeys.result};db.close();resolve(result);};
     tx.onerror=()=>{db.close();reject(tx.error);};
    };
   }));
   const belt=q('[data-sp-object=conveyor]'), speed=q('[data-sp-field=speed]');
   const coordinates=q('[data-sp-study-open=coordinates]'),open=q('[data-sp-study-open=belt]');
   const dialog=q(modal), level=id=>dialog.locator('[data-sp-study-level='+id+']');
   const setLevel=async id=>{
    await level(id).press('Enter');
    assert.equal(await level(id).getAttribute('aria-pressed'),'true');
    return dialog.locator('[data-sp-study-topic='+id+']').innerText();
   };
   const save=async()=>{
    await q('[data-sp-save]').click();
    await q('[data-sp-save-status]').getByText(lang==='ru'?'Сохранено':'Сақталды',{exact:true}).waitFor();
   };
   try{
    await p.goto(new URL('?lang='+lang+'#studio',u).href);
    await q('[data-hub-action=engineering]').click();
    await q('[data-sp-studio]').waitFor();
    if(mode==='studio'){
     await q('.sp-status button').filter({hasText:/Жеңілдетілген/}).click();
     const prefs=q('dialog.preferences-dialog[open]');
     await prefs.locator('input[name=web-depth][value=studio]').check();
     await prefs.locator('footer button').click();
    }
    await q('.app-frame[data-help-mode='+mode+']').waitFor();
    if(await q('[data-sp-panel=library]').getAttribute('aria-expanded')!=='true')await q('[data-sp-panel=library]').click();
    await q('[data-sp-insert=conveyor]').click();await q('[data-sp-insert=box]').click();
    assert.equal(await open.count(),0,'belt help must not be offered for a box');
    await belt.click();
    const id=await belt.getAttribute('data-id'), route=p.url();
    assert.ok(id);const initial=await speed.inputValue();
    await save();
    const before=await getHeads();
    assert(before.names.length>0);assert(before.versions.length>0);
    await enter(speed,'2.375');
    const pos=q('[data-sp-field=positionX]');
    await enter(pos,'1.625');
    const undo=q('[data-sp-undo]'),redo=q('[data-sp-redo]');
    await undo.click();
    const beforeRedo=await pos.inputValue();
    assert.notEqual(beforeRedo,'1.625');
    assert(await redo.isEnabled());
    await open.press('Enter');
    await dialog.waitFor();
    assert.equal(await dialog.getAttribute('data-sp-study'),'belt');
    assert.equal(await dialog.locator('h2').evaluate(e=>e===document.activeElement),true);
    assert.equal(await setLevel('plain'),await dialog.locator('[data-sp-study-topic=plain]').innerText());
    const content=[await setLevel('plain'),await setLevel('cause'),await setLevel('math'),await setLevel('research')];
    assert.equal(new Set(content).size,4);
    await setLevel('math');
    const field=dialog.locator('[data-sp-study-value=speed]');
    const measure=dialog.locator('[data-sp-study-displacement]');
    assert.equal(await field.inputValue(),'2.375');
    assert.equal(await measure.getAttribute('data-sp-study-displacement'),'7.125');
    await enter(field,'-2');
    assert.equal(await measure.getAttribute('data-sp-study-displacement'),'-6');
    assert.match(await measure.innerText(),/-6 м\..* 6 м/);
    await enter(field,'9');
    assert.equal(await field.getAttribute('aria-invalid'),'true');
    assert.equal(await measure.getAttribute('data-sp-study-displacement'),'-6');
    await field.press('Escape');assert.equal(await field.inputValue(),'-2');
    await enter(field,'0');assert.equal(await measure.getAttribute('data-sp-study-displacement'),'0');
    await enter(field,'8');assert.equal(await measure.getAttribute('data-sp-study-displacement'),'24');
    await shot('01-belt-four-levels');
    const career=process.env.BAGYT_CAREER_TRIALS==='1'?await verifyCareer(p,dialog,{
     cases:[{value:-2,guess:'more',outcome:'less',number:6},{value:4,guess:'more',outcome:'more',number:12}],
     lesson:'conveyor-motion',openLesson:true,shot:()=>shot('01b-engineer-trial-and-course')
    }):null;
    assert.equal(await measure.getAttribute('data-sp-study-displacement'),'24');
    await dialog.locator('[data-sp-study-return]').press('Enter');
    await dialog.waitFor({state:'detached'});assert(await active(open));
    assert.equal(await speed.inputValue(),'2.375');assert.equal(await pos.inputValue(),beforeRedo);
    assert.equal(await belt.getAttribute('data-id'),id);assert.equal(await belt.getAttribute('aria-pressed'),'true');
    assert.equal(p.url(),route);assert.deepEqual(await getHeads(),before);
    assert(await redo.isEnabled());await redo.click();assert.equal(await pos.inputValue(),'1.625');
    await undo.click();assert.equal(await pos.inputValue(),beforeRedo);assert.equal(await speed.inputValue(),'2.375');
    await undo.click();assert.equal(await speed.inputValue(),initial);
    await redo.click();assert.equal(await speed.inputValue(),'2.375');
    await redo.click();assert.equal(await pos.inputValue(),'1.625');
    await coordinates.press('Enter');await dialog.waitFor();
    assert.equal(await dialog.getAttribute('data-sp-study'),'coordinates');
    const co=[await setLevel('plain'),await setLevel('cause'),await setLevel('math'),await setLevel('research')];
    assert.equal(new Set(co).size,4);assert.match(await dialog.locator('[data-sp-study-position]').innerText(),/X 1[.,]625/);
    await p.keyboard.press('Escape');await dialog.waitFor({state:'detached'});assert(await active(coordinates));
    assert.deepEqual(await getHeads(),before);

    const tick=q('[data-sp-tick]');
    await q('[data-sp-play]').click();
    await p.waitForFunction(()=>Number(document.querySelector('[data-sp-tick]')?.getAttribute('data-sp-tick'))>2);
    await open.click();await dialog.waitFor();assert.equal(await dialog.getByRole('status').count(),1);
    const frozen=await tick.getAttribute('data-sp-tick');assert(Number(frozen)>0);
    await p.waitForTimeout(180);assert.equal(await tick.getAttribute('data-sp-tick'),frozen);
    await p.keyboard.press('Escape');assert.equal(await tick.getAttribute('data-sp-tick'),frozen);
    await q('[data-sp-play]').click();
    await p.waitForFunction(value=>Number(document.querySelector('[data-sp-tick]')?.getAttribute('data-sp-tick'))>value,Number(frozen));
    await q('[data-sp-stop]').click();

    await q('[data-sp-panel=program]').click();
    const program=q('textarea[data-logic-text]'), bad='MOTOR := ;';
    await program.fill(bad);
    const diagnostic=q('[data-logic-diagnostics]'), why=diagnostic.locator('[data-sp-study-open=logic]').first();
    await why.press('Enter');await dialog.waitFor();
    assert.equal(await dialog.getAttribute('data-sp-study'),'logic');
    assert.match(await dialog.locator('[data-sp-study-diagnostic]').innerText(),/1/);
    const logic=[await setLevel('plain'),await setLevel('cause'),await setLevel('math'),await setLevel('research')];
    assert.equal(new Set(logic).size,4);
    await shot('02-live-error-explanation');
    await dialog.locator('[data-sp-study-return]').press('Enter');await dialog.waitFor({state:'detached'});assert(await active(why));
    assert.equal(await program.inputValue(),bad);
    await diagnostic.locator('button').first().click();
    assert(await active(program));
    await program.fill('MOTOR := FALSE;');
    await q('[data-logic-check]').click();
    assert.equal(await why.count(),0);
    assert.equal(await speed.inputValue(),'2.375');assert.equal(await pos.inputValue(),'1.625');
    assert.equal(p.url(),route);assert.deepEqual(await getHeads(),before);
    await save();const explicit=await getHeads();
    assert.deepEqual(explicit.names,before.names);
    assert.equal(explicit.rows[0].revision,before.rows[0].revision+1);
    await p.reload();await q('[data-sp-studio]').waitFor();await belt.click();
    assert.equal(await belt.getAttribute('data-id'),id);assert.equal(await speed.inputValue(),'2.375');
    assert.equal(await pos.inputValue(),'1.625');
    assert.deepEqual(await getHeads(),explicit);
    assert.deepEqual(foreign,[]);assert.deepEqual(errors,[]);assert.deepEqual(javascriptDialogs,[]);
    await shot('03-same-object-after-explicit-save');
    observations.push({lang,mode,width,distinctLevels:{belt:content.length,coordinates:co.length,diagnostic:logic.length},
     sameSelectionAndAddress:true,undoAndRedoPreserved:true,localTrial:{positive:7.125,reverse:-6,zero:0,boundary:24,rejected:9},
     ...(career?{career}:{}),noImplicitSaves:true,savedRevisionDelta:1,coldReopen:true,realDiagnosticFixed:true,pauseAndResume:true,focusRestored:true});
   }catch(e){await shot('failure').catch(()=>{});throw e;}finally{await c.close();}
  }
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({browser:b.version(),build:u.href,observations},null,2));
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
