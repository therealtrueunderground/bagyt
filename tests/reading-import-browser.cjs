// Ordinary test-owned books, no code embedded in publications and no external
// upload. Binary fixtures are produced locally using Python's stdlib zipfile.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process'),{createHash}=require('node:crypto');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const web=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/reading-import-browser');
assert(web.protocol==='http:'&&web.hostname==='127.0.0.1'&&web.pathname==='/app/'&&out.startsWith(path.resolve('.cache')+path.sep));
const title='Авторская тестовая полка',links=[],errors=[],checks=[];
const notesText={earlier:'Не изменять прежнюю подтверждённую запись.',html:'Заметка только к HTML после смены режима.',epub:'Бұл жазба тек EPUB кітабының екінші тарауына тиесілі.'};
const id=(p,s)=>p.getByTestId('reading-'+s),key=(p,s)=>id(p,s).press('Enter'),reader=p=>p.locator('[data-reading-view]');
const shelf=p=>id(p,'import').waitFor(),saved=p=>p.locator('[data-testid=reading-root][data-reading-save=saved]').waitFor();
const shot=(p,n)=>p.screenshot({path:path.join(out,n+'.png'),animations:'disabled'});
const hash=s=>createHash('sha256').update(s).digest('hex');
const fileHtml='<!doctype html><html><head><title>'+title+'</title><meta name="author" content="Автор HTML"><meta name="language" content="ru-RU"><link rel="stylesheet" href="https://example.invalid/neutral-catalog.css"></head><body><main><h1>Первая HTML-глава</h1><p>HTML: Читаем параграф с цветом и <em>акцентом</em>.</p><ul><li>Пункт один.</li><li>Пункт два.</li></ul><h2>Отдельная HTML-глава</h2><p>HTML: Опыт со светом, проверка зависимости.</p><table><tr><th>Условия</th><th>Итог</th></tr><tr><td>Малый свет</td><td>Не видно</td></tr></table><p>HTML: Финальный абзац.</p><figure><img alt="Выносной снимок" src="https://example.invalid/neutral-cover.png"></figure></main></body></html>';
const htmlInvalid=new Uint8Array([255,254,0]);
const container='<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="Book/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>';
const metadata=(lang,additional='')=>'<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>'+title+'</dc:title><dc:creator>Автор EPUB</dc:creator><dc:language>'+lang+'</dc:language><dc:identifier id="bookid">urn:uuid:safe-reading-fixture</dc:identifier>'+additional+'</metadata>';
const item=(id,path,options='')=>'<item id="'+id+'" href="'+path+'" media-type="application/xhtml+xml" '+options+'/>';
const xhtml=(body,lang='kk-KZ')=>'<?xml version="1.0" encoding="UTF-8"?>\n<html xmlns="http://www.w3.org/1999/xhtml" xml:lang="'+lang+'"><head><title>Мәтіндік басылым</title></head><body>'+body+'</body></html>';
const chap1='EPUB: Бірінші бақылаудың толық мәтіні.';
const chap2='EPUB: Екінші бақылау мен қорытынды осы жерде.';
const nav1='Бақылау: бірінші тарау',nav2='Қорытынды: екінші тарау';
const nav=xhtml('<nav xmlns:epub="http://www.idpf.org/2007/ops" epub:type="toc"><ol><li><a href="../Text/part%201.xhtml">'+nav1+'</a></li><li><a href="../Text/part%202.xhtml#result">'+nav2+'</a></li></ol></nav>');
const fixed='<meta property="rendition:layout">pre-paginated</meta>';
const zipPy=`
import io,json,sys,zipfile
result=io.BytesIO()
with zipfile.ZipFile(result,'w') as z:
 z.writestr('mimetype', 'application/epub+zip', compress_type=zipfile.ZIP_STORED)
 for name,data in json.load(sys.stdin).items():
  z.writestr(name,data,compress_type=zipfile.ZIP_DEFLATED)
sys.stdout.buffer.write(result.getvalue())
`;
function epub(which){
 const manifest=item('p2','Text/part%202.xhtml')+item('nav','Nav/story.xhtml','properties="nav"')+
  item('cover','Text/cover.xhtml')+item('p1','Text/part%201.xhtml');
 const pkg='<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid">'+metadata('kk-KZ',which==='fixed'?fixed:'')+
  '<manifest>'+manifest+'</manifest><spine><itemref idref="cover"/><itemref idref="p1"/><itemref idref="p2"/></spine></package>';
 const data={'META-INF/container.xml':container,'Book/content.opf':pkg,'Book/Nav/story.xhtml':nav,
  'Book/Text/cover.xhtml':xhtml('<img src="https://example.invalid/neutral-cover.png" alt="Сурет"/>'),
  'Book/Text/part 1.xhtml':xhtml('<h1>Өңдеу алдындағы атау</h1><p>'+chap1+'</p><p>Өзге бөлімнің мәтіні қатар араласпайды.</p>'),
  'Book/Text/part 2.xhtml':xhtml('<h1 id="result">Қорытынды</h1><p>'+chap2+'</p>')};
 if(which==='missing')delete data['Book/Text/part 2.xhtml'];
 if(which==='protected')data['META-INF/encryption.xml']='<encryption/>';
 return execFileSync('python3',['-c',zipPy],{input:JSON.stringify(data),maxBuffer:2*1024*1024});
}
function epub2(){
 const pkg='<package xmlns="http://www.idpf.org/2007/opf" version="2.0" unique-identifier="bookid">'+metadata('fr-FR')+
  '<manifest><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>'+item('c','ancien.xhtml')+
  '</manifest><spine toc="ncx"><itemref idref="c"/></spine></package>';
 const ncx='<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><navMap>'+
  '<navPoint id="section1" playOrder="1"><navLabel><text>Chapitre du sommaire</text></navLabel><content src="ancien.xhtml"/></navPoint></navMap></ncx>';
 return execFileSync('python3',['-c',zipPy],{input:JSON.stringify({'META-INF/container.xml':container,'Book/content.opf':pkg,
  'Book/toc.ncx':ncx,'Book/ancien.xhtml':xhtml('<p>Ce chapitre reste lisible sans ressources externes.</p>','fr-FR')}),maxBuffer:2*1024*1024});
}
async function open(dir,locale,width){
 const c=await chromium.launchPersistentContext(dir,{locale,viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',acceptDownloads:true,
  args:['--disable-dev-shm-usage','--disable-background-networking']});
 c.setDefaultTimeout(13000);c.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
 await c.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===web.origin||u.protocol==='blob:'||u.protocol==='data:')return r.continue();
 links.push(u.href);return r.abort();});
 return c;
}
async function data(p,bookId){
 return p.evaluate(book=>new Promise((resolve,reject)=>{
  const req=indexedDB.open('bagyt-learning-records-v1');
  req.onupgradeneeded=()=>req.transaction.abort();req.onerror=()=>reject(req.error);
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('records'),store=tx.objectStore('records');
   const shelf=store.get('bagyt.reading.v1.shelf'),body=book?store.get('bagyt.reading.v1.body.'+book):null;
   const count=store.count();
   tx.oncomplete=()=>{db.close();resolve({shelf:shelf.result??null,body:body?.result??null,count:count.result});};
   tx.onabort=()=>{db.close();reject(tx.error);};
  };
 }),bookId??null);
}
const progress=async (p,id)=>JSON.parse((await data(p)).shelf).progress[id];
const latest=async p=>JSON.parse((await data(p)).shelf).imports[0];
async function panel(p,s){
 const more=id(p,'more');if(await more.getAttribute('aria-expanded')!=='true')await key(p,'more');
 await key(p,s);
}
async function saveNote(p,text,locale='ru'){
 await panel(p,'notes');await id(p,'note').fill(text);await key(p,'save-note');await saved(p);
 await id(p,'note').locator('xpath=ancestor::aside').getByRole('button',{name:locale==='kk'?'Мәтінге':'К тексту',exact:true}).press('Enter');
}
async function noteAt(p,expect,locale='ru'){
 await panel(p,'notes');assert.equal(await id(p,'note').inputValue(),expect);
 await id(p,'note').locator('xpath=ancestor::aside').getByRole('button',{name:locale==='kk'?'Мәтінге':'К тексту',exact:true}).press('Enter');
}
async function rights(p,format,lang='ru',omitted=0){
 const before=await data(p);await panel(p,'source');const panelView=id(p,'edition-details');
 const info=panelView.locator('[data-reading-conversion="'+format+'"]');
 await info.waitFor();assert.match(await info.innerText(),new RegExp(format.toUpperCase()));
 if(omitted)assert.match(await info.innerText(),lang==='kk'?/көшірілмеді: 1/:/без текста: 1/);
 assert.match(await panelView.innerText(),lang==='kk'?/құқықтары тексерілмеген/:/права не проверены/);
 assert.equal(await panelView.locator('a').count(),0);assert.deepEqual(await data(p),before);
 await panelView.getByRole('button',{name:lang==='kk'?'Мәтінге':'К тексту',exact:true}).press('Enter');
}
const body=p=>id(p,'text');
async function invalid(p,f,diagnosis){
 const before=await data(p);
 await id(p,'import').setInputFiles(f);
 await id(p,'notice').getByText(diagnosis,{exact:false}).waitFor();
 assert.equal(await body(p).count(),0);
 assert.deepEqual(await data(p),before);
}
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'bagyt-owned-reader-formats-')),profile=path.join(root,'profile');
 const htmlPath=path.join(root,'common.html'),epubPath=path.join(root,'common.epub'),oldPath=path.join(root,'classic.epub');
 const originals=await Promise.all([[htmlPath,fileHtml],[epubPath,epub('normal')],[oldPath,epub2()]].map(async ([f,bytes])=>{await fs.writeFile(f,bytes);return [f,hash(bytes)];}));
 let c,p;
 try{
  c=await open(profile,'ru',1440);p=await c.newPage();const browser=c.browser()?.version();
  await p.goto(new URL('?lang=ru#reading',web).href);await shelf(p);
  await key(p,'open-letter-ru');await body(p).waitFor();await saved(p);
  await key(p,'bookmark');await saveNote(p,notesText.earlier);const original=await progress(p,'letter-ru');
  assert.equal(original.notes[0],notesText.earlier);
  await key(p,'library');await shelf(p);
  await id(p,'import').setInputFiles(htmlPath);await body(p).getByText(/Читаем параграф/).waitFor();await saved(p);
  const html=await latest(p);
  assert.equal(html.title,title);assert.equal(html.language,'ru-RU');assert.equal(html.author,'Автор HTML');assert.equal(html.localFormat,'html');
  await body(p).getByText('• Пункт один.',{exact:true}).waitFor();
  assert.deepEqual(await id(p,'chapter').locator('option').allTextContents(),['Первая HTML-глава','Отдельная HTML-глава']);
  assert.equal(await body(p).locator('a, img, iframe, video, table, style').count(),0);
  await id(p,'chapter').selectOption('1');
  await body(p).getByText('HTML: Финальный абзац.',{exact:true}).waitFor();await saved(p);
  await body(p).getByText('Условия · Итог',{exact:true}).waitFor();
  await key(p,'bookmark');await saveNote(p,notesText.html);
  const htmlSaved=await progress(p,html.id);
  assert.deepEqual(htmlSaved.notes,{1:notesText.html});assert.deepEqual(htmlSaved.bookmarks,[1]);
  await rights(p,'html');
  await shot(p,'01-html-chapter-and-note-ru');

  await key(p,'library');await shelf(p);
  await id(p,'import').setInputFiles(epubPath);await body(p).getByText(chap1,{exact:true}).waitFor();await saved(p);
  const epubBook=await latest(p);assert.notEqual(epubBook.id,html.id);assert.equal(epubBook.title,title);
  assert.equal(epubBook.author,'Автор EPUB');assert.equal(epubBook.language,'kk-KZ');assert.equal(epubBook.localFormat,'epub');assert.equal(epubBook.textlessParts,1);
  assert.deepEqual(await id(p,'chapter').locator('option').allTextContents(),[nav1,nav2]);
  assert.equal(await body(p).getAttribute('lang'),'kk-KZ');
  await id(p,'chapter').selectOption('1');await body(p).getByText(chap2,{exact:true}).waitFor();await saved(p);
  await key(p,'bookmark');await saveNote(p,notesText.epub);
  await rights(p,'epub','ru',1);
  const epubSaved=await progress(p,epubBook.id);assert.deepEqual(epubSaved.notes,{1:notesText.epub});assert.deepEqual(epubSaved.bookmarks,[1]);
  assert.notEqual(epubSaved.edition,htmlSaved.edition);
  assert.deepEqual(await progress(p,html.id),htmlSaved);assert.deepEqual(await progress(p,'letter-ru'),original);
  await key(p,'settings');await id(p,'view-mode').selectOption('continuous');await p.getByRole('button',{name:'Готово',exact:true}).press('Enter');await saved(p);
  assert.equal(await reader(p).getAttribute('data-reading-view'),'continuous');await shot(p,'02-epub-navigation-ru-using-kk-metadata');

  await key(p,'library');await shelf(p);
  await invalid(p,{name:'broken.epub',mimeType:'application/epub+zip',buffer:Buffer.from('Несвязанные байты.')},'Архив EPUB повреждён');
  await invalid(p,{name:'changed.epub',mimeType:'application/epub+zip',buffer:epub('missing')},'В EPUB отсутствует необходимая глава');
  await invalid(p,{name:'protected.epub',mimeType:'application/epub+zip',buffer:epub('protected')},'EPUB содержит защищённые ресурсы');
  await invalid(p,{name:'fixed.epub',mimeType:'application/epub+zip',buffer:epub('fixed')},'Фиксированная разметка');
  await invalid(p,{name:'encoding.html',mimeType:'text/html',buffer:Buffer.from(htmlInvalid)},'Нужен текст UTF-8');
  await invalid(p,{name:'no-prose.html',mimeType:'text/html',buffer:Buffer.from('<!doctype html><title>Пустой экземпляр</title><p> </p>')},'В файле или главе нет текста');
  await invalid(p,{name:'reader.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n% Test only\n')},'PDF не импортируется');
  await shot(p,'03-format-refusal-keeps-library');
  assert.deepEqual(await progress(p,html.id),htmlSaved);assert.deepEqual(await progress(p,epubBook.id),epubSaved);
  assert.deepEqual(await progress(p,'letter-ru'),original);
  checks.push({earlierBookUnchanged:true,invalidImportsLeftBytesAndRecordCount:true,refusals:7,withExternalAssetNodesNoRequests:true});
  checks.push({htmlChapters:2,withListAndTableText:true,epub3SpineOrder:[nav1,nav2],locale:'kk-KZ',differentFilesSameTitle:true,separateEditionAndNotes:true,textlessCoverParts:1});

  // Real older EPUB shape and accurate BCP47 display; its file is also test-owned.
  await id(p,'import').setInputFiles(oldPath);await body(p).getByText('Ce chapitre reste lisible sans ressources externes.',{exact:true}).waitFor();await saved(p);
  const older=await latest(p);
  assert.equal(older.language,'fr-FR');assert.equal(await body(p).getAttribute('lang'),'fr-FR');
  assert.deepEqual(await id(p,'chapter').locator('option').allTextContents(),['Chapitre du sommaire']);
  checks.push({epub2Ncx:true,declaredLanguage:'fr-FR',chapters:1});
  await c.close();c=null;

  c=await open(profile,'kk',320);p=await c.newPage();
  await p.goto(new URL('?lang=kk#reading',web).href);await shelf(p);
  await c.setOffline(true);
  await key(p,'open-'+epubBook.id);await body(p).getByText(chap2,{exact:true}).waitFor();await saved(p);
  assert.equal(await reader(p).getAttribute('data-reading-view'),'continuous');
  assert.equal(await reader(p).getAttribute('data-reading-edition'),epubSaved.edition);
  await noteAt(p,notesText.epub,'kk');await rights(p,'epub','kk',1);
  assert.equal(await id(p,'bookmark').getAttribute('aria-pressed'),'true');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320);
  await shot(p,'04-offline-cold-epub-kk-320');
  // Download the actual portable file without closing the current editor.
  await panel(p,'notes');
  const unsaved='Әлі сақталмаған бөлек нобай. Ол расталған жазбаға қосылмауы керек.';
  await id(p,'note').fill(unsaved);
  const beforeExport=await data(p,epubBook.id);
  await key(p,'copy-progress');
  const dialog=p.locator('dialog.project-transfer[open]');await dialog.waitFor();
  const preview=await dialog.locator('[data-transfer-json]').inputValue();
  assert.equal(await dialog.getByRole('button',{name:'Файлды жүктеу',exact:true}).count(),1);
  const [download]=await Promise.all([p.waitForEvent('download'),
   dialog.getByRole('button',{name:'Файлды жүктеу',exact:true}).press('Enter')]);
  assert.equal(download.suggestedFilename(),'bagyt-reading-progress.json');
  const actual=path.join(out,download.suggestedFilename());await download.saveAs(actual);
  const content=await fs.readFile(actual,'utf8');assert.equal(content,preview);
  const backup=JSON.parse(content);
  assert.equal(backup.format,'bagyt.reading-progress/1');assert.equal(backup.savedSource,'storage');
  assert.deepEqual(backup.saved.progress[epubBook.id],epubSaved);
  assert.deepEqual(backup.saved.progress[html.id],htmlSaved);
  assert.deepEqual(backup.saved.progress['letter-ru'],original);
  assert.deepEqual(backup.saved.books.find(x=>x.id===epubBook.id),
   {id:epubBook.id,title,language:'kk-KZ',localFormat:'epub'});
  assert.deepEqual(backup.saved.books.find(x=>x.id===html.id),
   {id:html.id,title,language:'ru-RU',localFormat:'html'});
  assert.equal(backup.draft.text,unsaved);assert.equal(backup.draft.bookId,epubBook.id);assert.equal(backup.draft.index,1);
  assert(!JSON.stringify(backup.saved).includes(unsaved));assert(!content.includes(chap2));
  assert(!content.includes('/tmp/')&&!content.includes('https://example.invalid'));
  await shot(p,'06-actual-note-copy-kk');
  await p.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
  assert.equal(await p.evaluate(()=>document.activeElement?.getAttribute('data-testid')),'reading-copy-progress');
  assert.equal(await id(p,'note').inputValue(),unsaved);
  assert.deepEqual(await data(p,epubBook.id),beforeExport);
  checks.push({actualDownloadedFile:download.suggestedFilename(),sha256:hash(content),
   sameEditionsInDownloadedFile:true,notebookDraftSeparate:true,noBookBody:true,noOriginalPath:true,zeroWritesForExport:true});
  await id(p,'note').fill(notesText.epub);
  await id(p,'note').locator('xpath=ancestor::aside').getByRole('button',{name:'Мәтінге',exact:true}).press('Enter');
  await key(p,'library');await shelf(p);
  await key(p,'open-'+html.id);await body(p).getByText('HTML: Финальный абзац.',{exact:true}).waitFor();await saved(p);
  assert.equal(await reader(p).getAttribute('data-reading-edition'),htmlSaved.edition);await noteAt(p,notesText.html,'kk');await rights(p,'html','kk');
  await shot(p,'05-offline-cold-html-kk-320');
  for(const [file,sha] of originals)assert.equal(hash(await fs.readFile(file)),sha);
  checks.push({performedColdNewBrowser:true,networkDisabledBeforeReopeningBooks:true,outputWidth:320,
   htmlOriginalBytesUnchanged:true,epubOriginalBytesUnchanged:true,earlierBookUnchanged:true});
  assert.deepEqual(links,[]);assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify({outcome:'PASS WEB',url:web.href,browser,checks,
   outsideRequests:links,errors,limits:['text-only reflow and source format limits',
    'no scripts/typography/images/links from imports','PDF rejected','no DRM handling','current Arch/Mobile not tested',
    'offline after shell has loaded, not a fresh shell without network']},null,2)+'\n');
  console.log('PASS reading formats Web',JSON.stringify(checks));
 }catch(e){
  if(p)await shot(p,'failure').catch(()=>{});
  await fs.writeFile(path.join(out,'result.failure.json'),JSON.stringify({checks,error:String(e.stack??e)},null,2)+'\n');
  throw e;
 }finally{await c?.close();await fs.rm(root,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
