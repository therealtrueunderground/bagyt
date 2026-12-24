// Integration only. Actual compiled Desktop entry with a synthetic IPC adapter.
// No native launch, SQLite or real data. Run after desktop build, with
// PLAYWRIGHT_PACKAGE if Playwright is not in the invoking workspace.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium, firefox, webkit} = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
const {app} = require('../src-tauri/tauri.conf.json');

async function check(browser, base, lang, mode, width, height) {
  const page = await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
  page.setDefaultTimeout(4500);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(({lang,mode})=>{
    localStorage.setItem('bagyt-language',lang);
    localStorage.setItem('bagyt-help-mode',mode);
    window.violations = [];
    document.addEventListener('securitypolicyviolation', e=>window.violations.push(e.violatedDirective));
    window.writes = [];
    const initial = {v:1,id:'test',title:'Studio',room:{width:640,depth:420},
      items:[{id:'bench',kind:'bench',label:'Скамья',x:45,y:65,width:125,depth:40}]};
    const rows = new Map([['workspace',[[1,'test'],JSON.stringify(initial)]]]);
    const trash = new Set();
    window.__TAURI_INTERNALS__ = {async invoke(command, args){
      if (command === 'project_list') {
        if (!args.includeTrash) throw Error('missing explicit Trash request');
        return Array.from(rows,([slot,[head,doc]])=>[slot,JSON.parse(doc).title,...head,trash.has(slot)]);
      }
      if (command === 'project_trash') {
        const [token,doc]=rows.get(args.slot);
        if(JSON.stringify(token)!==JSON.stringify(args.expected)||JSON.parse(doc).title!==args.title||
           trash.has(args.slot)===args.trashed) throw 'conflict';
        if(args.trashed)trash.add(args.slot);else trash.delete(args.slot);
        rows.set(args.slot,[[token[0], crypto.randomUUID()],doc]);
        return;
      }
      if (trash.has(args.slot)) throw 'trashed';
      if (command === 'project_read') return rows.get(args.slot) ?? null;
      if (command !== 'project_write') throw new Error(command);
      const prior = rows.get(args.slot)?.[0] ?? null;
      if(JSON.stringify(prior)!==JSON.stringify(args.expected)) throw 'conflict';
      window.writes.push(args.document);
      const head=[(prior?.[0]??0)+1,String(window.writes.length)];
      rows.set(args.slot,[head,args.document]);
      return head;
    }};
  },{lang,mode});
  const q = selector => page.locator(selector);
  const pane = id => q('#'+id);
  const size = async id => (await pane(id).boundingBox()).width;
  const count = async () => page.evaluate(()=>window.writes.length);
  const button = side => q('button[aria-controls="'+side+'"]');
  const settled = () => page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  await page.goto(base + '/#plan');
  await q('[data-workbench] canvas[data-plan]').waitFor();
  await settled();
  // One row: the name, the sections and the search stand on the same line, in winter too.
  if (width >= 1180) {
    const middle = await page.evaluate(()=>['.v1-brand','.v1-nav > button','.v1-find'].map(s=>{
      const r=document.querySelector(s).getBoundingClientRect(); return r.y+r.height/2;
    }));
    assert.ok(Math.max(...middle)-Math.min(...middle)<=2,'header: '+JSON.stringify(middle));
  }
  // The helper stands in the header and never covers the readings of the plan.
  await q('#compact-guide-target [data-testid=guide-toggle]').waitFor();
  assert.equal(await q('.bg-floating-guide__trigger').count(),0);
  assert.ok(await page.evaluate(()=>{
    const helper=document.querySelector('[data-testid=guide-toggle]').getBoundingClientRect();
    const bar=document.querySelector('.v1-main').getBoundingClientRect();
    return helper.top>=0&&helper.bottom<=bar.top+1&&helper.right<=innerWidth&&bar.right>=document.documentElement.clientWidth-1;
  }),'the helper has left the header');
  const canvas = await q('[data-plan]').elementHandle();
  assert.equal(await q('[role=separator]').count(),2);
  assert.equal(await button('objects').getAttribute('aria-pressed'),'true');
  assert.ok(await q('[data-add=bench]').isVisible(),'tools must be reachable on first launch');
  assert.equal(await button('properties').getAttribute('aria-pressed'),mode==='guided'?'false':'true');
  if(mode === 'guided') await button('properties').click();
  assert.equal(await q('#inspect-heading').isVisible(),false);
  const bar=q('.dock-actions[role=toolbar]');
  assert.equal(await bar.locator('[tabindex="0"]').count(),1);
  await button('objects').press('ArrowRight');
  assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('aria-controls')),'properties');
  await page.keyboard.press('End');
  assert.ok(await q('[data-desk-keys]').evaluate(element=>element.matches(':focus')));
  await page.keyboard.press('Enter');
  await q('.desk-keys[open]').waitFor();
  await page.keyboard.press('Escape');
  assert.ok(await q('[data-desk-keys]').evaluate(element=>element.matches(':focus')));
  await page.keyboard.press('Home');
  assert.ok(await button('objects').evaluate(element=>element.matches(':focus')));
  assert.equal(await count(),0);
  await settled();
  if(width === 750) {
    const bounds = await canvas.boundingBox();
    assert.ok(bounds.height >= 165 && bounds.y + bounds.height <= height, JSON.stringify(bounds));
    const splitWords = await q('.object span:nth-child(2)').evaluateAll(labels => labels.flatMap(label =>
      Array.from(label.textContent.matchAll(/\S+/gu), match => {
        const range = document.createRange();
        range.setStart(label.firstChild,match.index);
        range.setEnd(label.firstChild,match.index + match[0].length);
        return range.getClientRects().length > 1 ? match[0] : null;
      }).filter(Boolean)));
    assert.deepEqual(splitWords,[]);
  }
  const grip = q('[role=separator]').first();
  if (width >= 1100) {
    const first = await size('objects');
    const rect = await grip.boundingBox();
    await page.mouse.move(rect.x + rect.width/2, rect.y + 100);
    await page.mouse.down();
    await page.mouse.move(rect.x + 60, rect.y + 100, {steps:5});
    await page.mouse.up();
    await settled();
    const after = await size('objects');
    assert.ok(after > first + 30, JSON.stringify({first,after}));
    await grip.press('ArrowLeft');
    await settled();
    assert.ok((await size('objects')) < after);
  }
  await q('button.object').first().click();
  const chosen = await q('[data-plan]').getAttribute('data-selected');
  assert.ok(chosen);
  assert.ok(await q('#inspect-heading').isVisible());
  assert.equal(await q('.dock-actions button,.project-bar button:not([hidden])').evaluateAll(
    buttons=>buttons.every(b=>b.querySelector('.desk-command-name')?.textContent&&getComputedStyle(b.querySelector('.desk-icon')).maskImage.startsWith('url("data:image/png'))),true);
  await q('[data-camera=in]').click();
  const zoom = await q('[data-zoom]').textContent();
  assert.notEqual(zoom,'100%');
  const start = await size('scene');
  await q('[data-canvas-focus]').click();
  await settled();
  assert.ok((await size('scene')) > start + 100);
  assert.equal(await pane('objects').getAttribute('inert'),'');
  await q('[data-canvas-focus]').press('Escape');
  await settled();
  assert.ok(Math.abs(await size('scene')-start) < 2);
  assert.equal(await canvas.evaluate(node=>node === document.querySelector('[data-plan]')),true);
  assert.equal(await q('[data-plan]').getAttribute('data-selected'),chosen);
  assert.equal(await q('[data-zoom]').textContent(),zoom);
  assert.equal(await count(),0, 'A view-only command saved a project');
  await q('[data-add=plant]').click();
  await q('[data-save=saved]').waitFor();
  const changed = await q('button.object').count();
  await q('[data-plan]').press('Control+z');
  assert.equal(await q('button.object').count(),changed-1);
  await q('[data-plan]').press('Control+Shift+z');
  await q('[data-save=saved]').waitFor();
  assert.equal(await q('button.object').count(),changed);
  assert.equal(await count(),3);
  await q('#project-title').press('Control+z');
  assert.equal(await count(),3, 'Native field undo changed the project');
  await q('button.object').last().click();
  await q('[data-selection-center]').click();
  await q('[data-save=saved]').waitFor();
  const center = await page.evaluate(()=>JSON.parse(window.writes.at(-1)).items.at(-1));
  assert.deepEqual([center.x,center.y],[297,187]);
  if (width === 1280) {
    // The plant is centered by the real command, no mocked hit test.
    const rect = await canvas.boundingBox();
    const cx=rect.x+rect.width/2, cy=rect.y+rect.height/2;
    await page.mouse.move(cx,cy);
    await page.mouse.down();
    await page.mouse.move(cx+16,cy-8);
    assert.equal(await q('[data-plan]').getAttribute('data-dragging'),'true');
    await page.keyboard.press('Shift+ArrowLeft');
    await page.keyboard.press('Control+d');
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await settled();
    assert.equal(await q('[data-plan]').getAttribute('data-dragging'),'false');
    assert.equal(await count(),4,'a cancelled gesture changed the document');
  }
  await q('[data-plan]').press('Control+d');
  await q('[data-save=saved]').waitFor();
  const copied = await page.evaluate(()=>JSON.parse(window.writes.at(-1)).items.at(-1));
  assert.notEqual(copied.id,center.id);
  assert.equal(copied.kind,center.kind);
  await q('[data-selection-aisle]').click();
  await q('[data-save=saved]').waitFor();
  assert.equal(await q('[data-passage]').getAttribute('data-passage'),'120');
  assert.equal(await count(),6);
  // Directional pan, title selection and visibility are not edits. Actions
  // on the active canvas are distinct 1 cm / 10 cm operations, both undoable.
  await q('[data-plan]').press('ArrowLeft');
  await q('#project-title').press('Shift+ArrowLeft');
  assert.equal(await count(),6);
  const lastXY=()=>page.evaluate(()=>JSON.parse(window.writes.at(-1)).items.at(-1)).then(({x,y})=>[x,y]);
  await q('[data-plan]').press('Shift+ArrowLeft');
  await q('[data-save=saved]').waitFor();
  assert.deepEqual(await lastXY(),[474,187]);
  await q('[data-plan]').press('Control+ArrowDown');
  await q('[data-save=saved]').waitFor();
  assert.deepEqual(await lastXY(),[474,197]);
  await q('[data-plan]').press('Control+z');
  await q('[data-save=saved]').waitFor();
  assert.deepEqual(await lastXY(),[474,187]);
  await q('[data-plan]').press('Control+z');
  await q('[data-save=saved]').waitFor();
  assert.deepEqual(await lastXY(),[475,187]);
  assert.equal(await count(),10);
  await q('[data-camera=fit]').click();
  assert.deepEqual(await page.evaluate(()=>window.violations),[]);
  assert.deepEqual(errors,[]);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth));
  if(process.env.BAGYT_DOCK_SHOTS) {
    await page.evaluate(()=>window.scrollTo(0,0));
    await settled();
    await page.screenshot({path:path.join(process.env.BAGYT_DOCK_SHOTS,'component-'+mode+'.png')});
  }
  await q('[data-doc-new]').click();
  await q('[data-v1-start-tool=guide]').click();
  await q('[data-guide-title]').waitFor();
  assert.equal(await q('[data-doc-open]').count(),2);
  await q('[data-guide-title]').fill('draft');
  assert.ok(await q('[data-doc-open]').first().isDisabled());
  await q('[data-guide-title]').press('Control+PageUp');
  assert.equal(await q('[data-guide-title]').inputValue(),'draft');
  await q('[data-guide-save]').click();
  await q('[data-save=saved]').waitFor();
  await q('[data-doc-open]').last().press('Control+PageUp');
  await q('[data-plan]').waitFor();
  assert.equal(await q('[data-passage]').getAttribute('data-passage'),'120');
  await q('[data-doc-open]').last().click();
  await q('[data-guide-title]').waitFor();
  assert.equal(await q('[data-guide-title]').inputValue(),'draft');
  const beforeClose=await count();
  await q('.desk-close').first().click();
  assert.equal(await q('[data-doc-open]').count(),1);
  await q('.desk-close').click();
  await q('[data-v1-project-search]').waitFor();
  assert.equal(await count(),beforeClose);
  assert.equal(await q('[data-project-slot]').count(),2);
  // Open two tabs again, remove the inactive one, and ensure neither its
  // title nor its keyboard target survives hidden in the document strip.
  await q('[data-project-slot="workspace"]').click();
  await q('[data-plan-ready=true]').waitFor();
  await q('[data-doc-projects]').click();
  await q('[data-project-slot^="project:"]').click();
  await q('[data-guide-title]').waitFor();
  await q('[data-doc-open]').nth(1).waitFor();
  await q('[data-doc-projects]').click();
  const remove = q('[data-trash-project="workspace"]');
  await remove.click();
  await q('[data-trash-cancel]').click();
  await remove.click();
  await q('[data-trash-confirm]').click();
  await q('[data-local-trash] summary').waitFor();
  assert.equal(await q('[data-project-slot]').count(),1);
  await q('[data-project-slot^="project:"]').click();
  await q('[data-guide-title]').waitFor();
  await q('[data-doc-open]').first().waitFor();
  assert.equal(await q('[data-doc-open]').count(),1);
  await q('[data-doc-projects]').click();
  await q('[data-local-trash] summary').click();
  await q('[data-restore-project="workspace"]').click();
  await q('[data-project-slot="workspace"]').click();
  await q('[data-plan-ready=true]').waitFor();
  assert.equal(await q('[data-passage]').getAttribute('data-passage'),'120');
  assert.equal(await count(),beforeClose);
  await q('[data-doc-projects]').click();
  await q('[data-v1-project-search]').waitFor();
  if (width===1280) {
    // The first object must not push an empty plan down or cover it, even before a scroll.
    await q('.v1-nav [data-section=workshop]').click();
    await q('[data-v1-start-tool=plan]').click();
    const plan=q('canvas[data-plan-ready=true]');
    await plan.waitFor();
    await q('[data-save=saved]').waitFor();
    await settled();
    const blank=await plan.boundingBox();
    await q('[data-add=bench]').click();
    await q('[data-save=saved]').waitFor();
    await settled();
    const populated=await plan.boundingBox();
    assert(Math.abs(populated.y-blank.y)<1 && populated.height>=400 && populated.y>=0 &&
      populated.y+populated.height<=height,JSON.stringify({blank,populated}));
    assert(await plan.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return [.05,.5,.95].every(p=>document.elementFromPoint(r.x+r.width*p,r.y+r.height*p)===el);
    }));
    await q('[data-doc-new]').click();
    await q('[data-v1-start-tool=light]').click();
    await q('[data-light-add]').click();
    await q('[data-light-depth]').waitFor();
    await settled();
    const live=await q('canvas[data-light-canvas=live]').boundingBox();
    const slider=await q('[data-light-depth]').boundingBox();
    const reading=await q('[data-light-width]').boundingBox();
    assert(live.y>=0 && live.y+live.height<=height && reading.y+reading.height<=height &&
      slider.x>=live.x+live.width && slider.x+slider.width<=width &&
      slider.y>=live.y && slider.y+slider.height<=live.y+live.height, JSON.stringify({live,slider,reading}));
  }
  assert.deepEqual(await page.evaluate(()=>window.violations),[]);
  assert.deepEqual(errors,[]);
  console.log({lang,mode,width,height,zoom,viewWrites:0,editWrites:beforeClose,guardedTabs:true});
  await page.close();
}

(async()=>{
  const {preview}=await import('vite');
  const server=await preview({
    configFile:false,root:path.resolve(__dirname,'..'),
    build:{outDir:process.env.BAGYT_DOCK_DIST || 'dist'},
    preview:{host:'127.0.0.1',port:0,headers:{'Content-Security-Policy':app.security.csp}},
  });
  try {
    const browser=await ({chromium,firefox,webkit})[process.argv[2] || 'chromium'].launch(
      process.env.BAGYT_BROWSER?{executablePath:process.env.BAGYT_BROWSER}:{});
    try {
      const base='http://127.0.0.1:'+server.httpServer.address().port;
      await check(browser,base,'ru','studio',1280,800);
      await check(browser,base,'kk','guided',750,520);
      await check(browser,base,'kk','studio',1440,900);
    } finally {await browser.close();}
  } finally {await server.close();}
})().catch(error=>{ console.error(error); process.exitCode=1; });
