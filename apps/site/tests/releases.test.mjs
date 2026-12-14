import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {resolveConfig} from 'vite'
import {fileURLToPath} from 'node:url'
import {linkSync,mkdtempSync,realpathSync,rmSync,symlinkSync,unlinkSync,writeFileSync} from 'node:fs'
import {checkPublicDirectory,readPacket,siteReleaseGate,verifyPacket} from '../release-check.mjs'
import {isRelease,privateCatalogue,releaseFilename,releaseFor,releases} from '../src/releases.ts'

const origin='http://127.0.0.1:4180'
const digest=x=>createHash('sha256').update(x).digest('hex')
const data=Buffer.from('inert test fixture, not an installer')
const version='1.2.3'
function metadata(platform='linux'){
  const filename=releaseFilename(platform,version)
  return {platform,filename,version,date:'2025-03-04',bytes:data.length,sha256:digest(data),
    url:'/downloads/'+filename,requirements:{ru:'Проба',kk:'Сынақ'},install:{ru:'Проба',kk:'Сынақ'},
    changes:{ru:['Проверка'],kk:['Тексеру']}}
}

test('empty public registry; only an exact, pinned loopback origin can see reviewed metadata',()=>{
  assert.deepEqual(releases,[])
  for(const target of ['linux','android','windows','macos','ios'])assert.equal(releaseFor(target,origin),undefined)
  const list=[metadata(),metadata('android')]
  assert.deepEqual(privateCatalogue(list,origin,origin),list)
  for(const wrong of [origin+'/app',origin+'?test',origin+'#anchor','http://user@127.0.0.1:4180',
    'https://public.invalid','http://127.0.0.1.evil.invalid','file:///','not an origin'])
    assert.deepEqual(privateCatalogue(list,wrong,wrong),[])
  assert.deepEqual(privateCatalogue(list,origin,'http://127.0.0.1:5173'),[])
  for(const input of [[...list,list[0]],[list[0],list[0]],[list[0],null],new Array(1)])
    assert.deepEqual(privateCatalogue(input,origin,origin),[])
})

test('canonical names, safe URL, real calendar date and complete RU/KK release notes required',()=>{
  const base=metadata()
  assert.equal(base.filename,'bagyt-studio-1.2.3-amd64.deb')
  assert.equal(metadata('android').filename,'bagyt-mobile-1.2.3-arm64.apk')
  const patches=[
    {version:'1.2.3-debug'},{version:'1.2.4'},{date:'2025-02-29'},{date:'2099-01-01'},
    {platform:'ios'},{platform:'windows'},{platform:'macos'},{sha256:'short'},{status:'published'},
    {bytes:0},{bytes:512*1024**2+1},{bytes:80.5},{changes:{ru:['ОК'],kk:[]}},
    {requirements:{ru:'Linux'}},{install:{ru:'\n',kk:'OK'}},{filename:'../../file.apk'},
    ...['//other.invalid/site.apk','https://example.invalid/'+base.filename,'/downloads/../secret',
      '/downloads/%2e%2e/secret',base.url+'#hash',base.url+'?download',base.url+'\\other'].map(url=>({url})),
  ]
  for(const patch of patches)assert.equal(isRelease({...base,...patch}),false,JSON.stringify(patch))
})

// Signed release success is deliberately not simulated. A complete synthetic
// evidence envelope still cannot turn inert bytes into an approved package.
function packet(t,platform='linux'){
  const root=mkdtempSync(join(realpathSync(tmpdir()),'bagyt-site-release-test-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  const release=metadata(platform),path=join(root,release.filename)
  writeFileSync(path,data)
  function put(value){
    const json=JSON.stringify(value),hash=digest(json)
    writeFileSync(join(root,hash+'.json'),json)
    return hash
  }
  const proof={artifactSha256:release.sha256,platform,version,sourceRevision:'a'.repeat(40),device:'test',
    install:'pass',launch:'pass',offline:'pass',update:'pass',uninstall:'pass',restore:'pass',signature:'pass'}
  const manifest={status:'private-preview-approved',release,proofSha256:put(proof),signerSha256:digest('test')}
  return {root,path,release,put,proof,manifest,pin:put(manifest)}
}

test('proof and approval bind exact bytes; stale, missing or incomplete evidence fails closed',t=>{
  const {root,release,pin,put,proof,manifest}=packet(t)
  assert.deepEqual(readPacket(root,pin),{release,bytes:data,signerSha256:manifest.signerSha256})
  assert.throws(()=>readPacket(root,'../manifest'),/Invalid evidence pin/)
  assert.throws(()=>readPacket(root,put({...manifest,status:'debug'})),/Unapproved/)
  assert.throws(()=>readPacket(root,put({...manifest,signerSha256:''})),/Missing signer/)
  for(const patch of [{artifactSha256:digest('different')},{platform:'android'},{version:'1.0.0'},
      {sourceRevision:'draft'},{device:''},{install:'pending'},{restore:undefined},{signature:'failed'}]){
    const edited=put({...manifest,proofSha256:put({...proof,...patch})})
    assert.throws(()=>readPacket(root,edited))
  }
  writeFileSync(join(root,manifest.proofSha256+'.json'),JSON.stringify({...proof,sourceRevision:'b'.repeat(40)}))
  assert.throws(()=>readPacket(root,pin),/SHA-256/)
})

test('fake packages, tampering, stale size, missing and linked files cannot be distributed',t=>{
  for(const platform of ['linux','android']){
    const {root,path,pin}=packet(t,platform)
    assert.throws(()=>verifyPacket(root,pin),platform==='linux'?/Debian archive/:/APK container/)
    writeFileSync(path,Buffer.alloc(data.length,0))
    assert.throws(()=>readPacket(root,pin),/SHA-256/)
    writeFileSync(path,'short')
    assert.throws(()=>readPacket(root,pin),/size/)
    unlinkSync(path)
    assert.throws(()=>readPacket(root,pin),/ENOENT/)
    const other=join(root,'other')
    writeFileSync(other,data)
    for(const link of [symlinkSync,linkSync]){
      link(other,path)
      assert.throws(()=>readPacket(root,pin),/Regular unlinked file/)
      unlinkSync(path)
    }
  }
})

test('resolved Vite policy blocks worktree packages and private evidence alongside its own default deny list',async()=>{
  const root=fileURLToPath(new URL('..',import.meta.url))
  const config=await resolveConfig({root,configLoader:'runner',logLevel:'warn'},'serve')
  for(const name of ['../mobile/debug.apk','../desktop/build.DEB','../../.cache/site-releases/proof.json',
    '../../.cache/local.tar.zst','../../.env.private','../../.git/config'])
    assert.equal(config.fsDenyGlob(join(root,name)),true,name)
  assert.equal(config.fsDenyGlob(join(root,'src/downloads.tsx')),false)
})

test('Site refuses private builds, unpinned previews, copied installers and direct download URLs',t=>{
  const gate=siteReleaseGate(),mode='private-releases'
  const server={host:'127.0.0.1',port:4180,strictPort:true}
  const {define}=gate.config({},{command:'build',mode:'production'})
  assert.equal(define.__BAGYT_PRIVATE_RELEASES__,'[]')
  assert.equal(define.__BAGYT_RELEASE_ORIGIN__,'""')
  assert.throws(()=>gate.config({server},{command:'build',mode}),/Never bundle/)
  assert.throws(()=>gate.config({server},{command:'serve',mode,isPreview:true}),/static preview/)
  assert.throws(()=>gate.config({server:{...server,host:'0.0.0.0'}},{command:'serve',mode}),/loopback/)
  assert.throws(()=>gate.config({server},{command:'serve',mode}),/No approved/)
  const {root}=packet(t,'android')
  assert.throws(()=>checkPublicDirectory(root),/Native artifacts/)
  assert.throws(()=>gate.generateBundle({}, {'assets/local.TAR.gz':{}}),/Native artifacts/)
  let request
  gate.configureServer({middlewares:{use(fn){request=fn}}})
  for(const url of ['/downloads/','/downloads/?lang=kk','/downloads/index.html','/about/']){
    let passed=false
    request({url},{},()=>{passed=true})
    assert.equal(passed,true)
  }
  for(const url of [metadata().url,metadata('android').url,'/downloads/%2e%2e/secret']){
    let status,ended=false
    request({url},{writeHead(code){status=code},end(content){assert.equal(content,undefined);ended=true}},()=>assert.fail())
    assert.equal(status,404)
    assert.equal(ended,true)
  }
})
