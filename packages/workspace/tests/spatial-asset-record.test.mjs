import {test} from 'node:test'
import assert from 'node:assert/strict'
import {checkSourceAddress,isSpatialAssetRecord,meshReceipt} from '../src/spatial-asset-record.ts'
const rights={rights:'unverified',author:'',source:''}
test('missing and damaged versioned credits remain distinguishable without assigning a licence',()=>{
 assert(isSpatialAssetRecord({version:1,material:rights},false))
 assert.deepEqual(checkSourceAddress(''),{status:'missing'})
 assert(isSpatialAssetRecord({version:1,mesh:{...rights,source:'  archived reference  '}},true))
 assert.deepEqual(checkSourceAddress('  archived reference  '),{status:'invalid'})
 assert.equal(isSpatialAssetRecord({version:2,material:rights},true),false)
 assert.equal(isSpatialAssetRecord({version:1,material:{...rights,rights:'public'}},true),false)
 assert.equal(isSpatialAssetRecord({version:1,mesh:rights},false),false)
})
test('a usable citation is public-looking HTTPS with no credentials or parameters; it is not verified',()=>{
 assert.deepEqual(checkSourceAddress('https://example.org/archive/geometry'),{status:'unchecked',href:'https://example.org/archive/geometry'})
 for(const v of ['../local.obj','file:///archive/source.obj','https://example.org/file?token=sample','https://user@example.org/file',
  'https://localhost/file','https://private.internal/file','https://127.0.0.1/archive','http://example.org/archive','https://example.org/file#anchor']){
  assert.equal(checkSourceAddress(v).status,'invalid')
 }
})
test('original basename, format, size and byte hash are identified independently from the rendered mesh',async()=>{
 const bytes=new TextEncoder().encode('o demo\nv 0 0 0\nv 1 0 0\nv 0 0 1\nf 1 2 3\n').buffer
 const r=await meshReceipt('../private-prefix/mesh.obj','obj',bytes)
 assert.equal(r.name,'mesh.obj');assert.equal(r.bytes,bytes.byteLength);assert.match(r.sha256,/^[a-f0-9]{64}$/)
 assert(isSpatialAssetRecord({version:1,file:r},true))
 assert.equal(isSpatialAssetRecord({version:1,file:{...r,name:'../mesh.obj'}},true),false)
})
