// Captures actual, already-built BAĞYT in fresh Chromium profiles. The HTML
// below is a printable report of the captures, never a replacement UI.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const url=new URL(process.env.BAGYT_URL||'http://127.0.0.1:4179');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(url.hostname),'isolated localhost preview only');
const output=process.env.BAGYT_VISUAL_DIR;
assert.ok(output,'Set BAGYT_VISUAL_DIR to a fresh local directory');
const desktop={width:1366,height:900}, phone={width:380,height:820};
const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

(async()=>{
 await fs.mkdir(output,{recursive:false});
 const browser=await chromium.launch();
 const errors=[],frames=[];
 try{
  const context=await browser.newContext({viewport:desktop,reducedMotion:'reduce',acceptDownloads:true});
  const page=await context.newPage();
  page.setDefaultTimeout(7000);
  const monitor=p=>{
   p.on('pageerror',e=>errors.push(e.message));
   p.on('request',r=>{if(!r.url().startsWith(url.origin+'/')&&!/^(blob|data):/.test(r.url()))errors.push(r.url());});
  };
  monitor(page);
  const q=s=>page.locator(s);
  const go=(view,p=page)=>p.goto(new URL('#'+view,url).href);
  const mode=async key=>{await q('[data-mode='+key+']').click();await page.waitForFunction(k=>document.querySelector('.app-frame')?.dataset.helpMode===k,key);};
  const saved=()=>q('[data-save=saved]').waitFor();
  async function capture(key,title,note,p=page,fullPage=false,anchor){
   await p.evaluate(async a=>{await document.fonts.ready;if(a)document.querySelector(a)?.scrollIntoView({block:'start'});else window.scrollTo(0,0);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));},anchor);
   const width=p.viewportSize().width;
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),key+' overflow');
   const png=await p.screenshot({animations:'disabled',fullPage,path:path.join(output,key+'.png')});
   frames.push({key,title,note,width,height:p.viewportSize().height,data:'data:image/png;base64,'+png.toString('base64')});
  }
  await go('explore');
  await q('[data-journey]').first().waitFor();
  await capture('01-home','Главный экран','От вопроса к работе: сверху доступны исследование, инструменты и собственные проекты.');
  const paper=q('[data-journey=evidence] .bj-sheet');
  await paper.hover();
  assert.equal(await paper.evaluate(el=>getComputedStyle(el).translate),'none','no hover displacement with reduced motion');
  const bundle=await q('script[src]').first().getAttribute('src');
  assert.match(bundle,/^\/assets\//);
  await q('[data-entry=interest]').click();
  await q('.bj-compare summary').click();
  await capture('02-interests','Интересы и сравнение','Результат, предмет и профессиональная роль показаны для двух выбранных практик.');
  await q('.bj-compare summary').click();
  await q('[data-entry=subject]').click();
  if(!await q('#bj-query').isVisible())await q('.bj-find summary').click();
  await q('#bj-query').fill('биология');
  await q('[data-journey=nature]').waitFor();
  await capture('03-subject','Поиск по предмету','Запрос «биология» находит инструмент наблюдений. Это поиск по текущему каталогу, не полный школьный справочник.');
  await q('.lang select').selectOption('kk');
  await q('#bj-query').fill('аудармашы');
  await q('[data-journey=guide]').waitFor();
  await capture('04-profession','Поиск по профессии · KK','Запрос «аудармашы» находит двуязычную работу переводчика.');
  await q('.lang select').selectOption('ru');
  await go('library');
  await q('[data-tool]').nth(5).waitFor();
  await capture('05-tools','Библиотека инструментов','Шесть ссылок ведут к действующим инструментам. Нижние карточки остаются доступными прокруткой.',page,true);
  await go('evidence');
  await q('[data-source=diary]').click();await q('[data-claim=opened]').click();
  await q('[data-action=save-evidence]').click();await saved();
  await capture('06-sources','Стол источников','Афиша, перепечатка и дневник не считаются независимыми автоматически. Подпись относится к вымышленному событию.');
  await go('workshop');
  await q('[data-plan]').waitFor();
  await q('.route-lab summary').click();
  await q('[data-route-width]').selectOption('60');await q('[data-route-run]').click();
  await q('[data-route-state=found]').waitFor();
  await capture('07-plan','План и маршрут','Рабочая область после прокрутки: план, свойства объектов и путь A→B. Ширина модели 60 см; это не строительная норма.',page,false,'.board');
  async function newWork(kind){
   await go('projects');
   await q('[data-new-work='+kind+']:enabled').click();
   await q('[data-view='+kind+']').waitFor();
  }
  await newWork('light');
  await q('[data-light-depth]').fill('49');
  await q('[data-light-save]').click();await saved();
  await capture('08-light','Театр света','Своя расстановка фигур, управляемая лампа и расчёт ширины тени. Видны сцена и свойства выбранного объекта.');
  await newWork('guide');
  await q('[data-guide-title]').fill('Река');
  await q('[data-guide-text=ru]').fill('Послушай, как вода меняет камень.');
  await q('[data-guide-text=kk]').fill('Судың тасты қалай өзгертетінін тыңда.');
  await q('[data-guide-save]').click();await saved();
  await capture('09-guide','Двуязычный сценарий аудиогида','Один маршрут, два текста и отдельные аудитории. Справа репетиция; голос не записывается.');
  await newWork('nature');
  await q('[data-nature-title]').fill('Лист у дороги');
  await q('[data-nature-shape]').selectOption('oval');
  await q('[data-nature-trait=edge]').selectOption('toothed');
  await q('[data-nature-note]').fill('Край листа зубчатый; нужно сверить второй образец.');
  await q('[data-nature-add]').click();
  await q('[data-nature-title]').fill('Лист у ограды');
  await q('[data-nature-shape]').selectOption('narrow');
  await q('[data-nature-evidence]').fill('Заметил узкую форму, край не рассмотрел.');
  await q('[data-nature-save]').click();await saved();
  await capture('10-nature','Городской атлас природы','Карточка наблюдения с иллюстрацией и своим выводом. Нет геолокации и загрузки фото.');
  await newWork('print');
  await q('[data-print-title]').fill('Приглашение на прогулку');
  await q('[data-print-cell="0"]').click();
  await q('[data-print-count]').fill('24');
  assert.equal((await q('[data-print-total]').innerText()).replace(/\D/g,''),'3480');
  await q('[data-print-save]').click();await saved();
  await capture('11-print','Мастерская тиража','Обложка с редактируемым узором и смета: подготовка оплачивается один раз, печать зависит от количества.');
  await go('projects');
  await q('[data-project-slot]').nth(4).waitFor();
  await capture('12-projects','Личные проекты','Полка одного устройства. Разные работы открываются в своих инструментах; это синтетические примеры.');
  await page.evaluate(()=>Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('Offline shell not ready')),6000))]));
  await context.setOffline(true);
  const reopened=await context.newPage();monitor(reopened);
  await go('print',reopened);
  await reopened.locator('[data-print-title]').waitFor();
  assert.equal(await reopened.locator('[data-print-title]').inputValue(),'Приглашение на прогулку');
  assert.equal(await reopened.locator('[data-print-count]').inputValue(),'24');
  await go('projects',reopened);
  await reopened.locator('[data-project-slot]').filter({hasText:'Городской атлас природы'}).click();
  await reopened.getByRole('button',{name:/Лист у ограды/}).click();
  assert.equal(await reopened.locator('[data-nature-title]').inputValue(),'Лист у ограды');
  await reopened.close();
  await context.setOffline(false);

  const mobile=await browser.newContext({viewport:phone,reducedMotion:'reduce',isMobile:true,hasTouch:true});
  const mp=await mobile.newPage();monitor(mp);
  await go('explore',mp);
  await mp.locator('.lang select').selectOption('kk');
  for(const [n,key,title,note] of [
    [13,'guided','Ориентир 6–9 · вместе','Первый конкретный шаг вместо нескольких конкурирующих действий.'],
    [14,'compare','Ориентир 10–13 · пробую сам','Можно сравнить варианты и выбрать, что проверить.'],
    [15,'studio','Ориентир 14–18 · веду проект','Вход от собственного результата и больше видимых условий задачи.'],
  ]){
   await mp.locator('[data-mode='+key+']').click();
   await mp.locator('[data-help-mode='+key+']').waitFor();
   if(key==='compare')await mp.locator('.bj-compare summary').click();
   await capture(String(n)+'-'+key,title,note,mp);
  }
  assert.deepEqual(errors,[]);
  const report=await browser.newPage();
  const groups=frames.slice(0,12).map(f=>[f]).concat([frames.slice(12)]);
  for(const [id,title,note,scope] of [
   ['DESKTOP','Нативный Desktop','Фактический снимок отдельного запуска Tauri; версия и среда указаны в подписи.',process.env.BAGYT_DESKTOP_FRAME_SCOPE],
   ['ANDROID','Нативный Android','Фактический снимок приложения, не эмуляция страницы браузером.',process.env.BAGYT_ANDROID_FRAME_SCOPE]
  ]){
   const file=process.env['BAGYT_'+id+'_FRAME'];
   if(!file)continue;
   assert.ok(scope,'Native frame requires explicit build and environment scope');
   const png=await fs.readFile(file);
   assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
   groups.push([{key:'native-'+id,title,note,scope,data:'data:image/png;base64,'+png.toString('base64')}]);
  }
  const total=groups.length+1;
  const figure=f=>'<figure><img alt="'+escape(f.title)+'" src="'+f.data+'"><figcaption>'+escape(f.note)+'</figcaption></figure>';
  const sheets=groups.map((group,i)=>{
   const mobile=group.length>1, first=group[0];
   return '<article class="sheet '+(mobile?'triple':first.key==='05-tools'?'long':'')+'">'+
    '<header><span>BAĞYT / ФАКТИЧЕСКИЕ КАДРЫ</span><span>'+String(i+1).padStart(2,'0')+' / '+total+'</span></header>'+
    '<h1>'+escape(mobile?'Три режима помощи на узком экране':first.title)+'</h1>'+
    '<p class="scope">'+escape(first.scope??(mobile?'Web Chromium · 380 × 820 · сенсорный профиль, не Android. Возраст — ориентир, не блокировка.':'Web Chromium · 1366 × 900 · настольный viewport, не нативный Desktop.'))+'</p>'+
    '<div class="pictures">'+group.map(f=>mobile?'<section><h2>'+escape(f.title)+'</h2>'+figure(f)+'</section>':figure(f)).join('')+'</div>'+
    '<footer>'+escape(first.scope?'Изолированные синтетические данные':browser.version()+' / изолированные синтетические данные / '+bundle.split('/').pop())+'</footer></article>';
  }).join('')+'<article class="sheet editorial">'+
   '<header><span>BAĞYT / ГРАНИЦЫ ПРОВЕРКИ</span><span>'+total+' / '+total+'</span></header>'+
   '<h1>Платформы и независимое сравнение</h1>'+
   '<p class="scope">Веб-кадры и возможные нативные кадры подписаны раздельно. Все работы синтетические; размер окна не превращает Web в нативное приложение.</p>'+
   '<div class="review-grid">'+
   '<section><h2>Платформы</h2><p><b>Web:</b> показаны настольный и сенсорный размеры. Библиотека, работа, локальное сохранение и автономное открытие проверяются отдельно.</p>'+
   '<p><b>Desktop:</b> '+escape(process.env.BAGYT_VISUAL_DESKTOP||'Нативный запуск не подтверждён; настольные снимки выше относятся только к браузеру.')+'</p>'+
   '<p><b>Android:</b> '+escape(process.env.BAGYT_VISUAL_ANDROID||'Нативный запуск не подтверждён; узкие снимки выше относятся только к браузеру.')+'</p>'+
   '<p><b>Возраст:</b> выбирается уровень поддержки без даты рождения. Меняются порядок входа и глубина инструмента, а не права пользователя.</p></section>'+
   '<section><h2>Что проверили и поправили</h2><p><b>Навигация и плотность:</b> с ориентиром на <a href="https://blog.duolingo.com/core-tabs-redesign/">Duolingo</a> и <a href="https://brilliant.org/help/features/how-do-i-use-interactives-on-brilliant/">Brilliant</a> поиск и выбор поставлены перед дополнительным сравнением. Не добавлены награды, серии и блокировка занятий.</p>'+
   '<p><b>Рабочее поле:</b> ориентиры <a href="https://create.roblox.com/docs/tutorials/curriculums/studio/explore-ui">Roblox Studio</a> и <a href="https://help.figma.com/hc/en-us/articles/360039832014-Design-prototype-and-explore-layer-properties-in-the-right-sidebar">Figma</a> — сцена и инспектор рядом. В BAĞYT уменьшена шапка редактора, усилены границы полей, в репетиции отмечена активная остановка.</p>'+
   '<p><b>Природа и печать:</b> <a href="https://play.google.com/store/apps/details?id=org.inaturalist.seek&amp;hl=en">Seek</a> и <a href="https://docs.gimp.org/3.0/en/gimp-palette-dialog.html">GIMP</a> использованы как ориентиры для видимого объекта и выбранной краски. Здесь нет автоопределения видов и паритета с графическим редактором.</p>'+
   '<p>Конкуренты сопоставлены по официальным экранам и документации. Кадры не доказывают плавность, прохождение скринридером или эффект обучения.</p></section></div>'+
   '<footer>'+escape(browser.version())+' / без реальных детских данных</footer></article>';
  await report.setContent('<!doctype html><html lang="ru"><meta charset="utf-8"><style>'+
   '@page{size:A4 landscape;margin:0}*{box-sizing:border-box}body{margin:0;font:11px system-ui,sans-serif;background:#f8f5ec;color:#20263d}'+
   '.sheet{position:relative;width:297mm;height:210mm;break-after:page;padding:10mm 14mm 7mm;overflow:hidden}.sheet:last-child{break-after:auto}'+
   'header,footer{color:#3e5853;display:flex;justify-content:space-between;border-bottom:1px solid #a6b6ac;padding-bottom:5px;letter-spacing:.08em}'+
   'h1{font:700 28px/1.15 Georgia,serif;margin:8px 0 3px}h2{font-size:13px;margin:0 0 4px}.scope{margin:0 0 8px}.pictures{display:flex;justify-content:center;gap:15px}figure{margin:0;text-align:center}'+
   'img{display:block;max-width:100%;width:auto;height:auto;max-height:590px;border:1px solid #9dada4;margin:0 auto}figcaption{margin-top:5px;text-align:start;font-size:11px;color:#374943}'+
   '.long img{max-height:595px}.triple section{width:31%;min-width:0}.triple img{max-height:570px}.triple h2{text-align:center}.triple figcaption{text-align:center}'+
   '.review-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:22px}.review-grid section{padding:16px;border:1px solid #a7b4a6;border-radius:9px;background:#fffcf6}.review-grid p{font-size:15px;line-height:1.5}.review-grid h2{font-size:21px}.review-grid a{color:#225950}'+
   'footer{position:absolute;bottom:7mm;left:14mm;right:14mm;border-bottom:0;border-top:1px solid #a6b6ac;padding-top:4px;background:#f8f5ec}</style>'+sheets+'</html>',{waitUntil:'load'});
  await report.pdf({path:path.join(output,'BAGYT-visual-overview.pdf'),printBackground:true,preferCSSPageSize:true});
  console.log(JSON.stringify({build:bundle,browser:browser.version(),screenshots:frames.length,pdfPages:total,errors,output}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
