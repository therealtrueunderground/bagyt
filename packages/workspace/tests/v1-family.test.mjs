import test from 'node:test'
import assert from 'node:assert/strict'
import {captureCanvas, sealPng, unsealPng, revokeGrant, stillGranted} from '../src/v1-family-vault.ts'

const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=','base64')
const png = new Blob([image],{type:'image/png'})
const now = Date.UTC(2026,11,12,12)
const slot = 'project:synthetic-private-slot'

test('real WebCrypto: only the selected PNG is returned; the envelope contains no code, title or project',async()=>{
  const a = await sealPng(slot,png,now)
  const b = await sealPng(slot,png,now)
  assert.notEqual(a.code,b.code)
  assert.notEqual(a.record.id,b.record.id)
  assert.equal(a.record.owner,b.record.owner)
  assert.notEqual(a.record.owner,slot)
  assert.deepEqual(Object.keys(a.record).sort(),['ciphertext','expires','id','iv','owner'])
  assert.equal(a.record.ciphertext.byteLength,image.length+16)
  assert.notDeepEqual(Buffer.from(a.record.ciphertext).subarray(0,image.length),image)
  const restored = await unsealPng(a.record,a.code.toLowerCase().replaceAll('-',' '),now+1)
  assert.equal(restored.type,'image/png')
  assert.deepEqual(Buffer.from(await restored.arrayBuffer()),image)
  await assert.rejects(unsealPng(a.record,b.code,now))
  await assert.rejects(unsealPng(a.record,'',now))
})

test('wrong owner, modified pixels/expiry/nonce, clock rollback or elapsed access fail closed',async()=>{
  const {record,code} = await sealPng(slot,png,now)
  const copy = structuredClone(record)
  new Uint8Array(copy.ciphertext)[0] ^= 1
  const iv = record.iv.slice()
  iv[3] ^= 2
  for (const changed of [copy,{...record,iv},{...record,owner:'different'},
      {...record,expires:record.expires-1},{...record,id:'other'}]) {
    await assert.rejects(unsealPng(changed,code,now+100))
  }
  assert.equal(record.expires-now,24*60*60*1000)
  await assert.rejects(unsealPng(record,code,record.expires))
  await assert.rejects(unsealPng(record,code,now-1))
})

test('absence of visible canvas, failed capture, non-PNG, oversized or malformed data: no substitute image',async()=>{
  const stub = {isConnected:true,width:1,height:1,getContext:()=>({}),getClientRects:()=>[{}],toBlob:f=>f(png)}
  assert.equal(await captureCanvas(stub),png)
  for (const patch of [{isConnected:false},{getContext:()=>null},{getContext:()=>({isContextLost:()=>true})},{getClientRects:()=>[]},{height:0},
      {width:4096},{toBlob:f=>f(null)},{toBlob:()=>{throw Error('canvas read unavailable')}}]) {
    await assert.rejects(captureCanvas({...stub,...patch}))
  }
  const large = Buffer.from(image)
  large.writeUInt32BE(8192,16)
  for (const file of [new Blob([image]),new Blob(['not PNG'],{type:'image/png'}),
      new Blob([large],{type:'image/png'}),new Blob([new Uint8Array(4194305)],{type:'image/png'})]) {
    await assert.rejects(sealPng(slot,file,now))
  }
})

test('an unresponsive canvas encoder times out without a replacement',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const hung = captureCanvas({isConnected:true,width:1,height:1,getClientRects:()=>[{}],getContext:()=>({}),toBlob(){}})
  t.mock.timers.tick(5001)
  await assert.rejects(hung)
})

test('a high-DPI plan uses the real frame and preserves its aspect ratio',async()=>{
  let painted;
  const target={width:0,height:0,getContext:()=>({drawImage:(...args)=>{painted=args}}),toBlob:cb=>cb(png)};
  const source={isConnected:true,width:4096,height:3072,getClientRects:()=>[{}],getContext:()=>({}),
    ownerDocument:{createElement:()=>target}};
  assert.equal(await captureCanvas(source,true),png);
  assert.deepEqual(painted,[source,0,0,2048,1536]);
  assert.deepEqual([target.width,target.height],[2048,1536]);
});

// IDB fault doubles only. Actual end-to-end persistence must run in a browser.
function installStub(t,request) {
  const previous = Object.getOwnPropertyDescriptor(globalThis,'indexedDB')
  Object.defineProperty(globalThis,'indexedDB',{configurable:true,value:{open:()=>request}})
  t.after(()=>{
    if (previous) Object.defineProperty(globalThis,'indexedDB',previous)
    else delete globalThis.indexedDB
  })
}
test('blocked/late or timed out database opens never replay a revoke',async t=>{
  const request = {}
  installStub(t,request)
  let transactions=0,closed=0
  request.result = {transaction(){transactions++},close(){closed++}}
  const blocked = revokeGrant({owner:'A',id:'B',expires:now})
  request.onblocked()
  await assert.rejects(blocked)
  request.onsuccess()
  t.mock.timers.enable({apis:['setTimeout']})
  const stalled = revokeGrant({owner:'A',id:'B',expires:now})
  t.mock.timers.tick(5001)
  await assert.rejects(stalled)
  request.onsuccess()
  assert.equal(transactions,0)
  assert.equal(closed,2)
})

test('stale revocation cannot delete a replacement; deleted grant cannot pass a fresh viewer check',async t=>{
  const request = {}, grant = {owner:'slot',id:'old',expires:Date.now()+6000}
  installStub(t,request)
  let deletes=0
  const lookup = {result:{id:'new'}}
  const store = {get:()=>lookup,delete:()=>{deletes++},index:()=>({getKey:()=>lookup})}
  const tx = {objectStore:()=>store}
  request.result={transaction:()=>tx,close(){}}
  const revoke = revokeGrant(grant)
  request.onsuccess()
  lookup.onsuccess()
  tx.oncomplete()
  assert.equal(await revoke,false)
  assert.equal(deletes,0)
  lookup.result = undefined
  const check = stillGranted(grant)
  request.onsuccess()
  lookup.onsuccess()
  tx.oncomplete()
  assert.equal(await check,false)
})

test('aborted transaction cannot yield a successful revocation receipt',async t=>{
  const request={}, lookup={result:{id:'current'}}
  installStub(t,request)
  const tx={objectStore:()=>({get:()=>lookup,delete(){}}),abort(){}}
  request.result={transaction:()=>tx,close(){}}
  const revoked = revokeGrant({owner:'A',id:'current',expires:now})
  request.onsuccess()
  lookup.onsuccess()
  tx.onabort()
  await assert.rejects(revoked)
})
