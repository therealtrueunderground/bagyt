import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

// Exercise the actual React branches. No window, demo host, storage shim or
// native success claim: pointer input and Android Back need a separate device.
test('Mobile intent, saved slot and field-work controls render by mode in both languages',async t=>{
 const server=await createServer({
  root:fileURLToPath(new URL('../../',import.meta.url)),configFile:false,appType:'custom',
  server:{middlewareMode:true,hmr:false,ws:false,watch:null},optimizeDeps:{noDiscovery:true},
  ssr:{noExternal:/^@bagyt\//},logLevel:'error'
 });
 t.after(()=>server.close());
 const {MobileHome}=await server.ssrLoadModule('/apps/mobile/ui/mobile-home.tsx');
 const {V1Shell,V1Home}=await server.ssrLoadModule('/packages/workspace/src/v1-shell.tsx');
 const {v1Node}=await server.ssrLoadModule('/packages/journeys/src/v1-graph.ts');
 const {NatureStudio}=await server.ssrLoadModule('/packages/workspace/src/nature-studio.tsx');
 const noWrite=()=>assert.fail('Rendering cannot create or modify an artifact');
 const render=(C,props)=>renderToStaticMarkup(createElement(C,props));
 for (const lang of ['ru','kk']) for(const mode of ['guided','compare','studio']){
   const props={lang,mode,resume:{title:'A < B',open:noWrite},onSelectNode:noWrite,onStart:noWrite,navigate:noWrite,onMode:noWrite};
   const home=render(MobileHome,props);
   // No age field, account or onboarding side effect. The same choice must
   // change actual reachable actions in either Home, not just its CSS token.
   for(const markup of [home,render(V1Home,props)]){
     assert.match(markup,/<select data-home-mode/);
     assert.doesNotMatch(markup,/<input|<textarea|type="date"/);
     assert.match(markup,new RegExp('data-approach="'+mode+'"'));
     const links=Array.from(markup.matchAll(/data-(?:guided|compare|studio)-(?:choice|open|other)="([^"]+)"/g),m=>m[1]);
     assert.ok(links.length>=3);
     for(const id of links)assert.ok(v1Node(id,lang),'Missing route: '+id);
     assert.equal(markup.includes('data-guided-open="phenomenon:space-earth"'),mode==='guided');
     assert.equal(markup.includes('data-compare-other="phenomenon:space-earth"'),mode==='compare');
     assert.equal(markup.includes('data-studio-new="guide"'),mode==='studio');
   }
   const rail=render(V1Shell,{...props,platform:'desktop',section:'home',onFamily:noWrite,onSettings:noWrite,children:null});
   assert.equal((rail.match(/data-rail-example=/g)||[]).length,mode==='guided'?3:0);
   assert.equal((rail.match(/data-rail-catalog=/g)||[]).length,mode==='guided'?0:5);
   assert.match(home,/data-mobile-resume/);
   assert.match(home,/A &lt; B/);
   assert.match(home,/data-home-interest="interest:space"/);
   assert.match(home,/AS17-148-22727/);
   assert.match(home,lang==='ru'?/Продолжить/:/Жалғастыру/);
   assert.match(home,lang==='ru'?/Космос/:/Ғарыш/);
   assert.equal((home.match(/data-mobile-scene=/g)||[]).length,2);
   assert.deepEqual(Array.from(home.matchAll(/data-home-catalog="(\w+)"/g),m=>m[1]),
     ['interest','subject','concept','profession','template']);
   assert.doesNotMatch(render(MobileHome,{...props,resume:null}),/data-mobile-resume/);
   const locked=render(MobileHome,{...props,resume:null,recent:[props.resume],disabled:true});
   assert.match(locked,/data-mobile-resume[^>]*disabled/);
   if(mode==='studio')assert.match(locked,/data-studio-new="guide"[^>]*disabled/);
   assert.doesNotMatch(locked,/data-home-interest[^>]*disabled/);
   const studio={lang,mode,artifact:undefined,save:noWrite,setDirty:noWrite,mobile:true};
   const field=render(NatureStudio,studio);
   assert.equal((field.match(/data-nature-add/g)||[]).length,1);
   assert.ok(field.indexOf('data-nature-add')<field.indexOf('data-nature-page'));
   assert.equal((field.match(/data-field-panel=/g)||[]).length,3);
   assert.equal((field.match(/data-field-trait=/g)||[]).length,mode==='guided'?1:3);
   assert.doesNotMatch(field,/<textarea/);
   const unsupported=render(NatureStudio,{...studio,artifact:{v:9}});
   assert.match(unsupported,/data-nature-unsupported/);
   assert.doesNotMatch(unsupported,/data-nature-save/);
   const ordinary=render(NatureStudio,{...studio,mobile:false});
   assert.doesNotMatch(ordinary,/data-field-panel=/);
   assert.match(ordinary,/data-nature-evidence/);
 }
});
