import { defineConfig } from 'vite'
import type { Plugin } from 'vite'

// Immutable release cache contains only our public shell. No project/API
// requests or arbitrary same-origin URLs enter this cache.
function offlineShell(): Plugin {
  let base = '/'
  return {
    configResolved(config) { base=config.base },
    name:'bagyt-offline-shell',
    apply:'build',
    enforce:'post',
    generateBundle(_options,bundle){
      if (!bundle['index.html']) throw new Error('offline shell: index.html missing')
      const files=Object.values(bundle).filter(entry=>entry.fileName==='index.html'||
        (entry.fileName.startsWith('assets/')&&!/\.(?:mp4|webm|ogv)$/.test(entry.fileName)))
      const paths=files.map(entry=>base+entry.fileName).sort()
      // Filenames of scripts and styles carry content hashes, include the HTML.
      const html=bundle['index.html']
      const identity=paths.join('|')+(html.type==='asset'?String(html.source):'')
      let value=2166136261
      for(let i=0;i<identity.length;i++) value=Math.imul(value^identity.charCodeAt(i),16777619)
      const prefix=base==='/'?'bagyt-shell-':'bagyt-scoped-shell:'+base+':'
      const name=prefix+'r2-'+(value>>>0).toString(16)
      this.emitFile({type:'asset',fileName:'sw.js',source:`
const RELEASE = ${JSON.stringify(name)};
const BASE = ${JSON.stringify(base)};
const PREFIX = ${JSON.stringify(prefix)};
const INDEX = BASE + 'index.html';
const PATHS = ${JSON.stringify(paths)};
const PUBLIC = new Set(PATHS);
self.addEventListener('install', event => {
 // Reuse immutable Vite assets already fetched during this navigation.
 // Reload every unversioned path, including the HTML.
 const requests=PATHS.map(path=>new Request(path,{
  cache:path.startsWith(BASE+'assets/')&&/-[a-z0-9_-]{8}[.][a-z0-9]+$/i.test(path)?'force-cache':'reload'
 }));
 event.waitUntil(caches.open(RELEASE).then(cache => cache.addAll(requests)).catch(async error=>{await caches.delete(RELEASE);throw error}));
});
self.addEventListener('activate', event => {
 event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith(PREFIX) && name !== RELEASE) await caches.delete(name);
  await self.clients.claim();
 })());
});
// Repair only missing release files. Neither the UI nor a message can
// name another URL, change a project, or force activation of a new worker.
async function missingReleaseFiles(){
 if(!await caches.has(RELEASE))return PATHS;
 const cache=await caches.open(RELEASE);
 const saved=new Set((await cache.keys()).map(item=>new URL(item.url).pathname));
 return PATHS.filter(path=>!saved.has(path));
}
let repairing;
function repairReleaseFiles(){
 if(!repairing)repairing=(async()=>{
  const missing=await missingReleaseFiles();
  if(missing.length){
   const cache=await caches.open(RELEASE);
   await cache.addAll(missing.map(path=>new Request(path,{cache:'reload'})));
  }
 })().finally(()=>{repairing=undefined;});
 return repairing;
}
self.addEventListener('message', event => {
 const reply=event.ports[0], kind=event.data?.type;
 if(!reply||(kind!=='bagyt-offline-check-v1'&&kind!=='bagyt-offline-repair-v1'))return;
 event.waitUntil((async()=>{
  let complete=false;
  try{
   if(kind==='bagyt-offline-repair-v1')await repairReleaseFiles();
   complete=(await missingReleaseFiles()).length===0;
  }catch{}
  reply.postMessage({type:'bagyt-offline-reply-v1',complete});
 })());
});
self.addEventListener('fetch', event => {
 const req=event.request, url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==self.location.origin) return;
 const document=req.mode==='navigate' && (url.pathname===BASE||url.pathname===INDEX);
 if(!document && (!PUBLIC.has(url.pathname)||url.search)) return;
 event.respondWith((async()=>{
  const cached=await caches.open(RELEASE).then(cache=>cache.match(document?INDEX:url.pathname));
  return cached || fetch(req);
 })());
});
`})
    }
  }
}
export default defineConfig({plugins:[offlineShell()]})
