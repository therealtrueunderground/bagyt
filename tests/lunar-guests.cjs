const assert = require('node:assert/strict');
const {randomUUID} = require('node:crypto');
const {join} = require('node:path');

// Inspect committed heads, not React state, session drafts or the text of a save notice.
function guest(page) {
  return page.evaluate(async () => {
    const done = request => new Promise((resolve,reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const request = indexedDB.open('bagyt:guest');
    request.onupgradeneeded = () => request.transaction.abort();
    const db = await done(request);
    try {
      const tx = db.transaction(['heads','snapshots'],'readonly');
      const heads = tx.objectStore('heads');
      const slots = await done(heads.getAllKeys());
      return await Promise.all(slots.map(async slot => {
        const {revision} = await done(heads.get(slot));
        const text = await done(tx.objectStore('snapshots').get([slot,revision]));
        return {slot,revision,text};
      }));
    } finally { db.close(); }
  });
}

// As in apps/mobile/tests/entry.cjs, only the bridge is simulated. Keep each
// revision so that history cannot accidentally return the current document.
async function mobileGuest(ctx,errors,base) {
  const dist = process.env.BAGYT_MOBILE_DIST || join(__dirname,'../apps/mobile/dist');
  const {app} = require('../apps/mobile/src-tauri/tauri.conf.json');
  await ctx.route(url=>url.origin===base.origin,route=>{
    const {pathname} = new URL(route.request().url());
    if (!/^\/(?:assets\/[\w-][\w.-]*)?$/.test(pathname)) {
      errors.push('unexpected bundle path '+pathname);
      return route.abort();
    }
    return route.fulfill({path:join(dist,pathname==='/'?'index.html':pathname),
      headers:{'Content-Security-Policy':app.security.csp}});
  });
  const rows = new Map();
  await ctx.exposeFunction('ipc',(name,args)=>{
    if (name==='project_list') {
      assert.equal(args.includeTrash,true);
      return [...rows].map(([slot,versions])=>{
        const [head,doc] = versions.at(-1);
        return [slot,JSON.parse(doc).title,...head,false];
      });
    }
    const versions = rows.get(args.slot) || [];
    if (name==='project_read') return versions.at(args.revision===null?-1:args.revision-1) ?? null;
    assert.equal(name,'project_write');
    assert.deepEqual(args.expected,versions.at(-1)?.[0] ?? null);
    const head = [versions.length+1,randomUUID()];
    versions.push([head,args.document]);
    rows.set(args.slot,versions);
    return head;
  });
  await ctx.exposeFunction('violation',rule=>errors.push('CSP '+rule));
  await ctx.addInitScript(()=>{
    window.__TAURI_INTERNALS__ = {invoke:window.ipc};
    document.addEventListener('securitypolicyviolation',e=>window.violation(e.violatedDirective));
  });
  return ()=>[...rows].map(([slot,versions])=>({slot,revision:versions.length,text:versions.at(-1)[1]}));
}

module.exports = {guest,mobileGuest};
