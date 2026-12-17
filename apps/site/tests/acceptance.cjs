// Build & serve Site (4180) and Web (4179) on loopback. Synthetic profiles only.
const assert = require('node:assert/strict');
const { chromium, firefox, webkit } = require(process.env.PLAYWRIGHT_PACKAGE || 'playwright');
function loopback(name, port) {
  const address = new URL(process.env[name] || 'http://127.0.0.1:'+port);
  assert.equal(address.protocol,'http:');
  assert.equal(address.hostname,'127.0.0.1');
  assert.equal(address.pathname+address.search+address.hash,'/');
  assert.equal(address.username+address.password,'');
  return address.origin;
}
const site = loopback('BAGYT_SITE_ORIGIN',4180);
const web = loopback('BAGYT_WEB_ORIGIN',4179);
const targets = ['profession:guide', 'interest:nature', 'template:print'];
const sections = ['home','atlas','workshop','projects','path'];
const shots = process.env.BAGYT_SITE_SHOTS;
const widths = process.env.BAGYT_SITE_WIDTHS?.split(',').map(Number) || [320,390,901,1181,1440];

async function check(browser, width, lang) {
  const ctx = await browser.newContext({
    viewport: { width, height: width < 901 ? 760 : 900 },
    reducedMotion: 'reduce', acceptDownloads: false,
  });
  try {
    const page = await ctx.newPage();
    page.setDefaultTimeout(8500);
    const errors = [];
    const links = [];
    const sceneRequests = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', req => {
      const url = new URL(req.url());
      if (url.origin === site && /^\/assets\/(explore-earth-|earth-daymap-)/.test(url.pathname)) sceneRequests.push(url.pathname);
    });
    await ctx.route('**/*', route => {
      const url = new URL(route.request().url());
      if (![site, web].includes(url.origin) && !['data:', 'blob:'].includes(url.protocol)) {
        errors.push(url.origin);
        return route.abort();
      }
      return route.continue();
    });
    const q = s => page.locator(s);
    const checkPage = async name => {
      await q('html[lang=' + lang + '] main h1').waitFor();
      assert.equal(await q('main h1').count(),1,name);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
        'horizontal overflow on ' + name + ' at ' + width + ' ' + lang);
      if (shots) await page.screenshot({path: shots + '/' + name + '-' + lang + '-' + width + '.png',fullPage:true});
    };
    const openNav = async () => {
      if (await q('.menu-toggle').isVisible()) await q('.menu-toggle').click();
      await q('#site-sections').waitFor();
    };
    const visit = async name => {
      await q('footer a[href^="/' + name + '/"]').click();
      await q('[data-page="' + name + '"]').waitFor();
      assert.equal(new URL(page.url()).searchParams.get('project'),'print');
      await checkPage(name);
    };
    await page.goto(site + '/?token=irrelevant');
    await q('.languages button[lang=' + lang + ']').click();
    await checkPage('home');
    assert.equal(await q('.introduction .entry a.action').getAttribute('href'), web + '/?lang=' + lang + '#learn/conveyor-motion');
    assert.ok(!page.url().includes('irrelevant'));
    const charyn = new URL(await q('[data-site-story=charyn] a').getAttribute('href'));
    const flagship = new URL(await q('[data-site-story=flagship] a').getAttribute('href'));
    const lunar = new URL(await q('[data-site-story=lunar] a').getAttribute('href'));
    assert.equal(lunar.origin, charyn.origin);
    assert.equal(lunar.hash, '#lunar');
    assert.deepEqual([...lunar.searchParams.keys()],['lang']);
    assert.equal(flagship.origin, charyn.origin);
    assert.equal(flagship.searchParams.get('topic'), 'interest:space');
    assert.equal(flagship.hash, '#atlas');
    assert.deepEqual(Object.fromEntries(charyn.searchParams),{lang,topic:'phenomenon:evidence-charyn'});
    assert.equal(charyn.origin+charyn.hash,web+'#atlas');
    assert.deepEqual(sceneRequests, [], 'Earth code is not fetched at the first fold');
    await q('[data-site-story=earth]').click();
    assert.equal(new URL(page.url()).hash,'#earth');
    await q('#earth:focus').waitFor();
    assert.equal(await q('.openings li').count(),5);
    const study = await q('.openings a').evaluateAll(items=>items.map(a=>a.href));
    assert.deepEqual(study.map(url=>new URL(url).searchParams.get('topic')),[
      'interest:robot','subject:game','concept:print-contrast','profession:clinic','template:transit']);
    await q('[data-earth-view=photo]').press('Enter');
    const earth = q('#earth-view > figure img');
    await earth.scrollIntoViewIfNeeded();
    // Firefox schedules lazy requests after the scroll; decode() before that
    // request exists can reject even for an image the user can see a frame later.
    await page.waitForFunction(()=>document.querySelector('.earth-study img')?.naturalWidth>0);
    assert.equal(await earth.evaluate(async image=>{await image.decode();return image.naturalWidth}),540);
    if (shots) await q('.earth-study').screenshot({path:shots+'/earth-'+lang+'-'+width+'.png'});
    assert.equal(await q('#earth-view [data-earth=motion]').count(),0, 'archive does not retain a mounted renderer');
    const launch = new URL(await q('.earth-routes > .action').getAttribute('href'));
    assert.deepEqual(Object.fromEntries(launch.searchParams),{lang,topic:'phenomenon:space-earth'});
    assert.equal(launch.origin,web);
    assert.equal(launch.hash,'#atlas');
    study.push(launch.href);
    await q('[data-earth-view=model]').press('Enter');
    await q('#earth-view [data-earth=motion][data-compact]').waitFor();
    const renderer = q('#earth-view [data-earth-globe=webgl2], #earth-view [data-earth-globe=flat]');
    await renderer.waitFor();
    assert.ok(sceneRequests.some(url => url.includes('earth-daymap-')), 'missing map');
    assert.equal(await q('[data-earth-place]').inputValue(),'0');
    assert.equal(await q('[data-earth-hour]').inputValue(),'13');
    const elevation = async () => Number(await q('[data-earth-elevation]').getAttribute('data-earth-elevation'));
    const daylight = async () => Number(await q('[data-earth-daylight]').getAttribute('data-earth-daylight'));
    assert.ok(await elevation() > 19 && await daylight() > 16, 'Astana June');
    await q('[data-earth-day]').last().press('Space');
    assert.ok(await elevation() < -15 && await daylight() < 8, 'Astana December');
    await q('[data-earth-place]').selectOption('1');
    await q('[data-earth-tilt]').click();
    await q('[data-earth-hour]').press('Home');
    assert.ok(Math.abs(await daylight()-12) < .01,'untilted Earth');
    await page.waitForFunction(()=>
      new URL(document.querySelector('.earth-routes > .action').href).searchParams.get('earth')==='v1:-33.92:18.42:353.75:0:0');
    const seasons = new URL(await q('.earth-routes > .action').getAttribute('href'));
    assert.deepEqual(Object.fromEntries(seasons.searchParams),
      {lang,topic:'concept:space-seasons',earth:'v1:-33.92:18.42:353.75:0:0'});
    assert.equal(seasons.origin,web);
    assert.equal(seasons.hash,'#atlas');
    study.push(seasons.href);
    const linked = await ctx.newPage();
    try {
      const verifyInputs = async () => {
        await linked.locator('[data-earth=motion]').waitFor();
        assert.equal(await linked.locator('[data-earth-place]').inputValue(),'1');
        assert.equal(await linked.locator('[data-earth-day="353.75"]').getAttribute('aria-pressed'),'true');
        assert.equal(await linked.locator('[data-earth-tilt]').getAttribute('aria-pressed'),'true');
        assert.equal(await linked.locator('[data-earth-hour]').inputValue(),'0');
      };
      await linked.goto(seasons.href);
      await verifyInputs();
      await linked.reload();
      await verifyInputs();
      await linked.locator('[data-earth-tilt]').click();
      const observed = await linked.locator('[data-earth-daylight]').getAttribute('data-earth-daylight');
      assert.ok(Math.abs(Number(observed)-14.26)<.04,'Cape Town / December with tilt');
    } finally { await linked.close(); }
    await q('[data-earth-tilt]').click();
    await q('[data-earth-place]').selectOption('0');
    await q('[data-earth-day]').first().click();
    assert.ok(await q('#earth-view').evaluate(el => el.scrollWidth<=el.clientWidth &&
      [...el.querySelectorAll('button, output, select')].filter(c=>c.offsetWidth).every(c=> {
        const r=c.getBoundingClientRect(); return r.left>=0 && r.right<=innerWidth+.5;
      })), 'compact scene clips controls');
    if (shots) await q('.earth-study').screenshot({path:shots+'/earth-model-'+lang+'-'+width+'.png'});
    await q('[data-earth-view=photo]').click();
    await earth.waitFor();
    assert.equal(await q('[data-earth-canvas]').count(),0, 'scene remained mounted');
    assert.equal(await q('.earth-routes > .action').getAttribute('href'),launch.href);
    for (const [key,id] of [['reading','concept:guide-reading'],['orbit','phenomenon:space-orbit'],['sky','template:space-sky'],['year','phenomenon:space-planet']]) {
      const button = q('button[aria-controls=answer-'+key+']');
      if (await button.getAttribute('aria-expanded')!=='true') await button.press('Enter');
      await q('#answer-'+key+' a').waitFor();
      assert.equal(await q('.inquiry [aria-expanded=true]').count(),1);
      const dest = new URL(await q('#answer-'+key+' a').getAttribute('href'));
      assert.deepEqual(Object.fromEntries(dest.searchParams),{lang, topic:id});
      assert.equal(dest.origin,web);
      assert.equal(dest.hash,'#atlas');
      study.push(dest.href);
      await button.press('Space');
      await q('#answer-'+key).waitFor({state:'hidden'});
    }
    assert.equal(await q('.field-photo img').evaluate(async image => {
      await image.decode(); return image.naturalWidth;
    }), 1280);
    await q('.field-photo').click();
    await q('.field dialog[open]').waitFor();
    await page.keyboard.press('Escape');
    await q('.field dialog').waitFor({state:'hidden'});
    await q('.field-photo:focus').waitFor();
    await q('.entry [href="#workspaces"]').click();
    await q('#workspaces:focus').waitFor();
    const steps = {atlas:'profession:evidence-curator',light:'phenomenon:light',plan:'concept:plan',guide:'profession:guide',projects:null,path:null};
    for (const [name,topic] of Object.entries(steps)) {
      await q('[data-screen='+name+']').click();
      await q('[data-screen-open='+name+']').waitFor();
      assert.equal(await q('.tour-launch [aria-pressed=true]').count(),1);
      const img=q('.tour-capture img');
      await img.scrollIntoViewIfNeeded();
      assert.equal(await img.getAttribute('src'),'/workspaces/'+lang+'-'+name+'.png');
      assert.equal(await img.evaluate(async el=>{await el.decode();return el.naturalWidth}),1280);
      const link = new URL(await q('.tour-copy .action').getAttribute('href'));
      assert.equal(link.origin,web);
      assert.equal(link.hash,topic?'#atlas':'#'+name);
      assert.equal(link.searchParams.get('topic'),topic);
      assert.equal(link.searchParams.has('source'),name==='guide');
      assert.equal(link.searchParams.get('depth'),name==='light' ? '60' : null);
      if(name==='light') {
        assert.match(await q('.tour-compare output').textContent(),/32/);
        await q('.tour-compare button').last().click();
        assert.match(await q('.tour-compare output').textContent(),/48/);
        const nearby = new URL(await q('.tour-copy .action').getAttribute('href'));
        assert.deepEqual(Object.fromEntries(nearby.searchParams), {lang,topic,depth:'40'});
        assert.equal(await img.getAttribute('src'),'/workspaces/'+lang+'-near.png');
        await img.click();
        await q('.tour-lightbox[open]').waitFor();
        await q('.tour-lightbox button').first().click();
        await q('.tour-lightbox [data-actual=true]').waitFor();
        assert.equal(await q('.tour-lightbox img').evaluate(async el=>{await el.decode();return el.clientWidth}),1280);
        await page.keyboard.press('Escape');
        await q('.tour-capture button:focus').waitFor();
      }
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      if(shots && name==='light') await q('.tour').screenshot({path:shots+'/workspaces-'+lang+'-'+width+'.png'});
    }
    for (const [index, topic] of targets.entries()) {
      await q('.choices button').nth(index).click();
      assert.equal(await q('.choices button[aria-pressed=true]').count(), 1);
      const link = new URL(await q('#decision .action').getAttribute('href'));
      assert.equal(link.origin, web);
      assert.equal(link.hash, '#atlas');
      assert.deepEqual(Object.fromEntries(link.searchParams), { lang, topic, ...(index === 0 ? {source:'charyn'} : {}) });
      links.push(link.href);
      await q('#decision summary').click();
      await q('#decision details[open] p').waitFor();
    }
    if (await q('.menu-toggle').isVisible()) {
      await openNav();
      await page.keyboard.press('Escape');
      await q('.menu-toggle[aria-expanded=false]:focus').waitFor();
    }
    await openNav();
    // A fitting scrollWidth alone misses words broken into columns.
    const split = await q('.header a').evaluateAll(links => links.filter(link => {
      if (!link.clientWidth) return false;
      const range = document.createRange();
      range.selectNodeContents(link.firstChild);
      return new Set([...range.getClientRects()].map(rect => Math.round(rect.top))).size > 1;
    }).map(link => link.textContent));
    assert.deepEqual(split, [], 'wrapped label in the header');
    await q('nav a[href^="/features/"]').click();
    await q('#find-topic').waitFor();
    await checkPage('features');
    assert.equal(await q('[data-topic]').count(),13);
    await q('.filters .choices button').nth(1).click();
    assert.equal(await q('[data-topic]').count(),3);
    await q('.filters .choices button').nth(2).click();
    assert.equal(await q('[data-topic]').count(),1);
    assert.equal(new URL(await q('[data-topic=space] a').getAttribute('href')).searchParams.get('topic'),'interest:space');
    await q('#find-topic').fill('БОТАНИК');
    assert.equal(await q('[data-topic]').count(),0);
    await q('.filters .choices button').last().click();
    await q('[data-topic=nature]').waitFor();
    assert.equal(await q('[data-topic]').count(),1);
    assert.equal(await q('[data-topic=nature] a').getAttribute('href'),links[1]);
    assert(!decodeURIComponent(page.url()).includes('БОТАНИК'));
    await q('.filters .tally button').click();
    assert.equal(await q('[data-topic]').count(),13);
    const newLinks = await q('[data-topic] a').evaluateAll(nodes=>nodes.map(node=>node.href)
      .filter(url=>['interest:game','interest:game-code','interest:robot','interest:space','interest:clinic',
        'interest:transit','interest:print-art'].includes(new URL(url).searchParams.get('topic'))));
    assert.equal(new Set(newLinks).size,7);
    await visit('how-it-works');
    await q('.side-note button').last().click();
    assert.equal(await q('.steps li').count(),4);
    assert.equal(new URL(await q('.steps li a').first().getAttribute('href')).searchParams.get('topic'),'phenomenon:guide');
    await visit('parents');
    const prompts = new Set();
    for (const button of await q('button[aria-controls=conversation]').all()) {
      await button.click(); prompts.add(await q('#conversation h2').textContent());
    }
    assert.equal(prompts.size,3);
    await visit('about');
    await visit('legal');
    await visit('support');
    await q('.answers summary').last().click();
    await q('.answers details[open] p').waitFor();
    await visit('apps');
    for (const [i, device, file, w, h] of [[1,'arch','arch-plan',1280,800],[2,'mobile',lang+'-narrow',390,844],[0,'web',lang+'-plan',1280,900]]) {
      await q('.devices [role=group] button').nth(i).click();
      const capture=q('[data-device='+device+'] .tour-capture img');
      await capture.scrollIntoViewIfNeeded();
      assert.equal(await capture.getAttribute('src'),'/workspaces/'+file+'.png');
      assert.deepEqual(await capture.evaluate(async image=>{await image.decode();return [image.naturalWidth,image.naturalHeight]}),[w,h]);
      if (shots) await q('.devices').screenshot({path:shots+'/'+device+'-device-'+lang+'-'+width+'.png'});
      await capture.click();
      await q('.devices dialog[open]').waitFor();
      await page.keyboard.press('Escape');
      await q('.devices .tour-capture button:focus').waitFor();
    }
    const destinations = await q('.app-destination a').evaluateAll(links => links.map(a => a.href));
    assert.deepEqual(destinations,sections.map(section => web + '/?lang=' + lang + '#' + section));
    await q('.next-page a').click();
    await q('.availability').waitFor();
    await checkPage('downloads');
    assert.equal(await q('.availability .path').count(), 3);
    assert.equal(await q('.availability .path a').count(), 1, 'no pretend native downloads');
    assert.equal(await q('[download]').count(), 0);
    await q('footer a[href$="#family"]').click();
    await q('#family:focus').waitFor();
    await page.keyboard.press('Tab');
    await q('#family .plain-link:focus').waitFor();
    await q('footer a[href$="#idea"]').click();
    await q('#idea:focus').waitFor();
    await page.keyboard.press('Tab');
    await q('.field-photo:focus').waitFor();
    // Deterministic regression for the late hashchange after native focus.
    await page.evaluate(()=>window.dispatchEvent(new HashChangeEvent('hashchange')));
    assert.equal(await q('.field-photo:focus').count(),1,'late hashchange stole keyboard focus');
    assert.equal(await q('#decision .action').getAttribute('href'), links[2]);
    await q('#decision .action').click();
    await q('[data-atlas-node="template:print"]').waitFor();
    assert.equal(new URL(page.url()).origin, web);
    for (const url of newLinks) {
      const id = new URL(url).searchParams.get('topic');
      await page.goto(url);
      await q('[data-atlas-node="'+id+'"]').waitFor();
      assert.equal(await q('[data-atlas-blank]').count(),0,'false editor for '+id);
    }
    for (const url of study) {
      await page.goto(url);
      const id = new URL(url).searchParams.get('topic');
      await q('[data-atlas-node="'+id+'"]').waitFor();
      if (id==='phenomenon:space-earth') await q('[data-earth=surface]').waitFor();
      if (id==='concept:space-seasons') {
        await q('[data-earth=motion]').waitFor();
        await q('[data-earth-mode=interior]').click();
        await q('[data-earth-layer=mantle]').click();
        await q('[data-earth-layer=mantle][aria-pressed=true]').waitFor();
      }
      if (id==='concept:guide-reading') {
        await q('[data-reading="'+lang+'"]').waitFor();
        await q('[data-reading-detail=image]').check();
        await q('[data-reading-mark=image]').waitFor();
      }
      if (id==='phenomenon:space-orbit') {
        await q('[data-orbit-height]').first().click();
        const before = await q('[data-orbit-period]').textContent();
        await q('[data-orbit-height]').last().click();
        assert.notEqual(await q('[data-orbit-period]').textContent(),before);
      }
    }
    // Real navigation, not just screenshots or a URL read before toggling.
    const slot = () => page.evaluate(() => localStorage.getItem('bagyt-active-guest-project'));
    async function fromTour(distance, shadow) {
      await page.goto(site+'/?lang='+lang);
      await q('[data-screen=light]').click();
      await q('.tour-compare button').filter({hasText:distance+' см'}).click();
      await q('.tour-copy .action').click();
      const depth = q('[data-probe-distance]');
      assert.equal(await depth.inputValue(),String(distance));
      assert.equal((await q('[data-probe-width]').innerText()).trim(),shadow+' см');
      assert.equal(new URL(page.url()).searchParams.has('depth'),false,'hint must not follow later navigation');
      await page.waitForFunction(() => {
        const slider = document.querySelector('[data-probe-distance]');
        const rect = slider?.getBoundingClientRect();
        return rect && rect.top>=0 && rect.bottom<=innerHeight &&
          document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2)===slider;
      });
    }
    await fromTour(40,48);
    assert.equal(await slot(),null,'a link is not permission to create a project');
    await q('[data-probe-continue]').click();
    assert.equal(await q('[data-light-depth]').inputValue(),'40');
    assert.match(await q('[data-light-width]').innerText(),/^48\s/);
    await q('[data-save=saved]').waitFor();
    const original = await slot();
    assert.ok(original);
    await page.reload();
    assert.equal(await q('[data-light-depth]').inputValue(),'40');
    await fromTour(60,32);
    assert.equal(await slot(),original,'a new trial must not replace the remembered work');
    await q('[data-probe-distance]').fill('50');
    await q('[data-probe-continue]').click();
    assert.equal(await q('[data-light-depth]').inputValue(),'50','the latest user edit outranks a preset');
    await q('[data-save=saved]').waitFor();
    assert.notEqual(await slot(),original);
    await q('.v1-nav [data-section=projects]').click();
    await q('[data-project-slot="'+original+'"]').click();
    assert.equal(await q('[data-light-depth]').inputValue(),'40','older scene survives a second tour');
    assert.match(await q('[data-light-width]').innerText(),/^48\s/);
    await page.goto(web+'/?lang='+lang+'&topic=phenomenon%3Alight&depth=40&depth=60#atlas');
    assert.equal(await q('[data-probe-distance]').inputValue(),'60','ambiguous depth is ignored');
    assert.equal(new URL(page.url()).searchParams.has('depth'),false);
    await page.goto(links[1]);
    await q('[data-atlas-node="interest:nature"]').waitFor();
    await page.goto(links[0]);
    await q('[data-atlas-node="profession:guide"]').waitFor();
    await q('[data-atlas-blank=guide]').click();
    await q('[data-field-work=charyn] .tool-field summary').click();
    const photo = q('[data-field-work=charyn] .tool-field img');
    await photo.waitFor();
    assert.equal(await photo.evaluate(async img => { await img.decode(); return img.naturalWidth; }), 1280);
    await page.goto(links[0]);
    const probe = q('[data-probe=guide]');
    await probe.waitFor();
    assert.match(await probe.getAttribute('aria-label'), /20/);
    const sample = await probe.locator('[data-probe-text=' + lang + ']').inputValue();
    assert.doesNotMatch(sample, /шаңырақ|шанырак/i);
    assert.match(sample, /скал|жарта/i);
    await probe.locator('[data-probe-continue]').click();
    await q('[data-field-work=charyn] [data-guide-title]').waitFor();
    assert.equal(await q('[data-guide-title]').inputValue(), 'Шарын / Чарын');
    assert.equal(await q('[data-guide-text=' + lang + ']').inputValue(), sample);
    await page.reload();
    await q('[data-field-work=charyn] [data-guide-title]').waitFor();
    assert.equal(await q('[data-guide-title]').inputValue(), 'Шарын / Чарын');
    await q('button[data-section=workshop]').click();
    await q('[data-v1-start-tool=guide]').click();
    await q('[data-guide-title]').waitFor();
    assert.equal(await q('[data-guide-title]').inputValue(), '');
    assert.equal(await q('[data-field-work=charyn]').count(), 0);
    assert.deepEqual(errors, []);
    console.log(lang, width, 'pages, Web & Linux captures, Earth, reading, orbits, light handoff/retention and guide source OK');
  } finally {
    await ctx.close();
  }
}

(async () => {
  const engine = { chromium, firefox, webkit }[process.env.BAGYT_ENGINE || 'chromium'];
  assert.ok(engine, 'Unknown engine');
  const browser = await engine.launch(process.env.BAGYT_BROWSER ? {executablePath:process.env.BAGYT_BROWSER} : {});
  try {
    for (const width of widths)
      for (const lang of ['ru', 'kk']) await check(browser, width, lang);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
