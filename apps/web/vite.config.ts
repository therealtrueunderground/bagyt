import { defineConfig } from 'vite'
import type { Plugin } from 'vite'

// Immutable release cache contains only our public shell. No project/API
// requests or arbitrary same-origin URLs enter this cache.
function offlineShell(): Plugin {
  return {
    name:'bagyt-offline-shell',
    apply:'build',
    enforce:'post',
    generateBundle(_options,bundle){
      if (!bundle['index.html']) throw new Error('offline shell: index.html missing')
      const files=Object.values(bundle).filter(entry=>entry.fileName==='index.html'||
        (entry.fileName.startsWith('assets/')&&!/\.(?:mp4|webm|ogv)$/.test(entry.fileName)))
      const paths=files.map(entry=>'/'+entry.fileName).sort()
      // Filenames of scripts and styles carry content hashes, include the HTML.
      const html=bundle['index.html']
      const identity=paths.join('|')+(html.type==='asset'?String(html.source):'')
      let value=2166136261
      for(let i=0;i<identity.length;i++) value=Math.imul(value^identity.charCodeAt(i),16777619)
      const name='bagyt-shell-r2-'+(value>>>0).toString(16)
      this.emitFile({type:'asset',fileName:'sw.js',source:`
const RELEASE = ${JSON.stringify(name)};
const PATHS = ${JSON.stringify(paths)};
const PUBLIC = new Set(PATHS);
self.addEventListener('install', event => {
 // Reuse immutable Vite assets already fetched during this navigation.
 // Reload every unversioned path, including the HTML.
 const requests=PATHS.map(path=>new Request(path,{
  cache:path.startsWith('/assets/')&&/-[a-z0-9_-]{8}[.][a-z0-9]+$/i.test(path)?'force-cache':'reload'
 }));
 event.waitUntil(caches.open(RELEASE).then(cache => cache.addAll(requests)).catch(async error=>{await caches.delete(RELEASE);throw error}));
});
self.addEventListener('activate', event => {
 event.waitUntil((async () => {
  for (const name of await caches.keys()) if (name.startsWith('bagyt-shell-') && name !== RELEASE) await caches.delete(name);
  await self.clients.claim();
 })());
});
self.addEventListener('fetch', event => {
 const req=event.request, url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==self.location.origin) return;
 const document=req.mode==='navigate' && (url.pathname==='/'||url.pathname==='/index.html');
 if(!document && (!PUBLIC.has(url.pathname)||url.search)) return;
 event.respondWith((async()=>{
  const cached=await caches.open(RELEASE).then(cache=>cache.match(document?'/index.html':url.pathname));
  return cached || fetch(req);
 })());
});
`})
    }
  }
}
export default defineConfig({plugins:[offlineShell()]})
