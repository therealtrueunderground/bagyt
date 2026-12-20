// Synthetic local OBJ & glTF only; no referenced files, remote resources or user profile are read.
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const {createHash}=require('node:crypto');
const base=new URL(process.env.BAGYT_URL),out=path.resolve(process.env.BAGYT_EVIDENCE||'.cache/studio-asset-passports');
assert(base.protocol==='http:'&&base.hostname==='127.0.0.1'&&base.pathname==='/app/');assert(out.startsWith(path.resolve('.cache')+path.sep));
const source='https://example.org/archive/synthetic-model',name='neutral-tetra.obj';
const obj=Buffer.from('o science-tetra\nv 0 0 0\nv 1 0 0\nv 0 1 0\nv 0 0 1\nf 1 3 2\nf 1 2 4\nf 2 3 4\nf 3 1 4\n');
const pos=Buffer.alloc(9*4);[0,0,0,1,0,0,0,1,0].forEach((v,i)=>pos.writeFloatLE(v,i*4));
const gltf={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0}}]}],
 buffers:[{uri:'data:application/octet-stream;base64,'+pos.toString('base64'),byteLength:pos.length}],bufferViews:[{buffer:0,byteLength:pos.length}],
 accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[0,0,0],max:[1,1,0]}]};
function glbFixture(){
 const meta=structuredClone(gltf);delete meta.buffers[0].uri;
 const json=Buffer.from(JSON.stringify(meta));const size=(json.length+3)&~3;
 const out=Buffer.alloc(28+size+pos.length,0);
 out.writeUInt32LE(0x46546c67,0);out.writeUInt32LE(2,4);out.writeUInt32LE(out.length,8);
 out.writeUInt32LE(size,12);out.writeUInt32LE(0x4e4f534a,16);out.fill(0x20,20,20+size);json.copy(out,20);
 out.writeUInt32LE(pos.length,20+size);out.writeUInt32LE(0x004e4942,24+size);pos.copy(out,28+size);return out;
}
const sha=value=>createHash('sha256').update(value).digest('hex');
const ext=p=>Object.values(p.extensions).find(v=>v?.version===1&&Array.isArray(v.nodes)&&Array.isArray(v.program?.nodes));
const refusal={ru:/Модель не импортирована/,kk:/Үлгі импортталмады/};
(async()=>{
 await fs.mkdir(out,{recursive:true});
 const b=await chromium.launch({args:['--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const outside=[],missingRequests=[],errors=[];
 async function newProfile(lang,width){
  const c=await b.newContext({viewport:{width,height:900},locale:lang,reducedMotion:'reduce',acceptDownloads:true,serviceWorkers:'block'});
  await c.route('**/*',r=>{const address=new URL(r.request().url());
   if(address.pathname.endsWith('absent.bin'))missingRequests.push(address.pathname);
   if(address.origin===base.origin||address.protocol==='data:'||address.protocol==='blob:')return r.continue();
   outside.push(address.origin);return r.abort();
  });
  const p=await c.newPage();p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(10000);
  await p.goto(new URL('?lang='+lang+'#studio',base).href);return {c,p};
 }
 let active=await newProfile('ru',1440),{p}=active;
 const q=s=>p.locator(s),part=id=>q('[data-sp-object][data-id="'+id+'"]');
 const shot=name=>p.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
 const asset=q2=>q('[data-sp-asset-facts='+q2+']');
 const panel=async()=>{const button=q('[data-sp-panel=library]');if(await button.getAttribute('aria-expanded')!=='true')await button.click();};
 const show=async()=>{const inspector=q('[data-sp-inspector]');if(await inspector.getAttribute('aria-expanded')!=='true')await inspector.click();
  const d=q('[data-sp-asset-panel]');if(await d.getAttribute('open')===null)await d.locator('summary').click();};
 const project=async()=>{
  await q('[data-sp-studio] .sp-document').getByRole('button',{name:'Экспорт',exact:true}).click();
  const doc=JSON.parse(await q('dialog[open] [data-transfer-json]').inputValue());await p.keyboard.press('Escape');return doc;
 };
 const loadMesh=async(name,buffer,lang)=>{
  await panel();const event=p.waitForEvent('filechooser');
  await q('[data-sp-studio]').getByRole('button',{name:lang==='ru'?'Импорт GLB / glTF / OBJ':'GLB / glTF / OBJ импорттау',exact:true}).click();
  await (await event).setFiles({name,buffer,mimeType:'application/octet-stream'});
 };
 const palette=async(subject,rights,author,citation)=>{
  await show();await q('[data-sp-asset-edit='+subject+']').click();
  await q('[data-sp-asset-rights-input]').selectOption(rights);await q('[data-sp-asset-author]').fill(author);
  await q('[data-sp-asset-source-input]').fill(citation);await q('[data-sp-asset-apply]').press('Enter');
 };
 const persist=async(lang)=>{await q('[data-sp-save]').click();await q('[data-sp-save-status]').getByText(lang==='ru'?'Сохранено':'Сақталды',{exact:true}).waitFor();};
 const raster=async()=>{
  const canvas=q('[data-sp-preview=geometry] canvas');await canvas.waitFor();
  const bytes=await canvas.evaluate(n=>Array.from(n.getContext('2d').getImageData(0,0,n.width,n.height).data.filter((_,i)=>i%31===0)));
  assert(new Set(bytes).size>6);return sha(Buffer.from(bytes));
 };
 let data;
 try{
  await q('[data-hub-action=engineering-empty]').click();await q('[data-sp-studio]').waitFor();
  const absent=structuredClone(gltf);absent.buffers[0].uri='absent.bin';
  await loadMesh('missing.gltf',Buffer.from(JSON.stringify(absent)),'ru');
  await q('.sp-status [role=alert]').filter({hasText:refusal.ru}).waitFor();assert.equal(ext(await project()).nodes.length,0);
  await loadMesh(name,obj,'ru');await q('[data-sp-object=mesh]').waitFor();await show();
  await asset('mesh').locator('[data-sp-asset-source=missing]').waitFor();
  assert.equal(await asset('mesh').locator('a').count(),0);
  assert.equal(await asset('mesh').locator('[data-sp-file-digest]').textContent(),sha(obj));
  const initial=ext(await project()).nodes[0];assert.equal(initial.asset.file.bytes,obj.length);assert.equal(initial.asset.file.name,name);
  assert.equal(initial.asset.file.format,'obj');assert.equal(initial.asset.file.sha256,sha(obj));assert.equal(initial.mesh.length,36);
  await palette('mesh','own','Учебный автор','https://example.org/private?id=sample');
  await q('[data-sp-asset-invalid]').waitFor();assert.deepEqual(ext(await project()).nodes[0],initial);
  await q('[data-sp-asset-source-input]').fill(source);await q('[data-sp-asset-apply]').press('Enter');
  await asset('mesh').locator('a[href="'+source+'"]').waitFor();
  await palette('material','permission','Учебная палитра','');
  const working=ext(await project()).nodes[0];assert.equal(working.asset.mesh.rights,'own');assert.equal(working.asset.material.rights,'permission');
  assert.deepEqual(working.mesh,initial.mesh);
  const color=q('[data-sp-field=color]');await color.fill('#c43c46');await color.blur();
  await panel();await q('[data-sp-prefab]').click();const dialog=q('.sp-dialog[open]');
  await dialog.locator('input').fill('Учебная геометрия и палитра');await dialog.locator('textarea').fill('Заметка об источнике остаётся отдельной от чтения модели.');
  await dialog.locator('button[type=submit]').click();await dialog.waitFor({state:'hidden'});
  const local=q('[data-sp-component]');await local.waitFor();const optimistic=await local.getAttribute('data-sp-component');
  await local.locator('[data-sp-component-export]').waitFor();const originalRaster=await raster();
  await local.locator('[data-sp-material-values]').getByText(/#c43c46/).waitFor();
  const download=p.waitForEvent('download');await local.locator('[data-sp-component-export]').click();
  const original=JSON.parse(await fs.readFile(await (await download).path(),'utf8'));
  assert.equal(original.payload[0].asset.material.author,'Учебная палитра');
  await shot('01-real-obj-and-stated-rights');await persist('ru');await p.reload();await part(working.id).click();await show();
  assert.equal(await asset('mesh').locator('[data-sp-file-digest]').textContent(),sha(obj));
  assert.equal(await asset('mesh').locator('a').getAttribute('href'),source);
  // The second supported file is also read from a local picker. No network
  // fallback for the missing reference in the preceding fixture was used.
  await loadMesh('self-contained.gltf',Buffer.from(JSON.stringify(gltf)),'ru');await q('[data-sp-object=mesh]').nth(1).waitFor();
  const both=ext(await project()).nodes;assert.equal(both[1].asset.file.format,'gltf');assert.equal(both[1].mesh.length,9);
  const blb=glbFixture();await loadMesh('self-contained.glb',blb,'ru');await q('[data-sp-object=mesh]').nth(2).waitFor();
  const last=ext(await project()).nodes[2];assert.equal(last.asset.file.format,'glb');assert.equal(last.asset.file.sha256,sha(blb));
  assert.equal(last.mesh.length,9);
  await loadMesh('short-invalid.glb',Buffer.from('glTF synthetic malformed input'),'ru');
  await q('.sp-status [role=alert]').filter({hasText:refusal.ru}).waitFor();assert.equal(ext(await project()).nodes.length,3);
  await active.c.close();active=await newProfile('kk',1100);p=active.p;
  await q('[data-hub-action=engineering-empty]').click();await q('[data-sp-studio]').waitFor();await panel();
  const offline=structuredClone(original);offline.payload[0].asset.mesh.source='  reference copied without a URL  ';
  // A malformed credit must not suppress an otherwise readable component.
  await q('[data-sp-component-file]').setInputFiles({name:'portable-with-stale-credit.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(offline))});
  const row=q('[data-sp-component="'+optimistic+'"]');await row.waitFor();
  if(await row.locator('[data-sp-component-details]').getAttribute('aria-expanded')!=='true')await row.locator('[data-sp-component-details]').click();
  await row.locator('[data-sp-asset-facts=mesh] [data-sp-asset-source=invalid]').waitFor();
  assert.equal(await row.locator('[data-sp-asset-facts=mesh] a').count(),0);
  assert.equal(await raster(),originalRaster,'same embedded geometry/material must render without the original or attribution URL');
  await shot('02-damaged-reference-is-not-a-link');
  await row.locator('[data-sp-insert-component]').press('Enter');await q('[data-sp-object=mesh]').waitFor();await show();
  await q('[data-sp-asset-edit=mesh]').click();await q('[data-sp-asset-author]').fill('Жергілікті оқу авторы');await q('[data-sp-asset-apply]').press('Enter');
  const edit=ext(await project()).nodes[0];assert.equal(edit.asset.mesh.source,offline.payload[0].asset.mesh.source);
  assert.equal(edit.asset.mesh.author,'Жергілікті оқу авторы');assert.deepEqual(edit.mesh,original.payload[0].mesh);
  const event=p.waitForEvent('download');await row.locator('[data-sp-component-export]').click();
  assert.deepEqual(JSON.parse(await fs.readFile(await (await event).path(),'utf8')),offline,'editing the instance altered the archived credit');
  await persist('kk');await p.reload();const restored=ext(await project()).nodes[0];assert.deepEqual(restored.asset,edit.asset);
  assert.deepEqual(restored.mesh,initial.mesh);assert.deepEqual(missingRequests,[]);assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
  data={build:base.href,browser:b.version(),profiles:['RU-width1440','KK-width1100'],originalFileSha:sha(obj),embeddedObjTriangles:4,
   independentGltfTriangles:1,independentGlbTriangles:1,malformedAssetFileRejected:true,missingExternalBufferRequests:0,validCitationExplicitOnly:true,
   malformedStoredCitationRemainsReadableWithoutLinkOrAutomaticFetch:true,sourceNotNeeded:true,identicalRasterSha:originalRaster,
   fabricatedRights:false,explicitMetadataEditsPreserved:true,archivedRightsUnchanged:true,independentPackageAndReload:true};
 }finally{await active.c.close();await b.close();}
 await fs.writeFile(path.join(out,'result.json'),JSON.stringify(data,null,2)+'\n');
})().catch(e=>{console.error(e);process.exitCode=1;});
