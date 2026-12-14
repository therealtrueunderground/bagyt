// Offline candidate review:
// node apps/site/release-check.mjs <directory> <approved-manifest-sha256>
// <digest>.json = {status:"private-preview-approved",release:Release,
//   proofSha256,signerSha256}. <proofSha256>.json records artifactSha256,
//   sourceRevision,device and pass results for the checks below.
// Only a separately reviewed pin here plus 'vite --mode private-releases'
// can expose bytes. A successful CLI check never approves or publishes them.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {lstatSync,readFileSync,readdirSync,realpathSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {isRelease,privateCatalogue} from './src/releases.ts'
import {aapt,checkApkDigest,checkElf,checkPackagedPrivacy,checkReleaseDex,nativeInventory,sdk} from '../mobile/apk-policy.mjs'

const reviewedPins=[] // No signed native package has completed release QA.
const host='127.0.0.1:4180',origin='http://'+host
const here=fileURLToPath(new URL('.',import.meta.url))
const directory=resolve(here,'../../.cache/site-releases')
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const digest=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value)

function checkedFile(root,filename,hash,size){
  assert(digest(hash),'Missing SHA-256 pin')
  assert.equal(realpathSync(root),resolve(root),'Symlink in release directory')
  const path=join(root,filename)
  const info=lstatSync(path)
  assert(info.isFile()&&info.nlink===1,'Regular unlinked file required')
  assert(size===undefined?info.size>0&&info.size<=65536:info.size===size,'Unexpected file size')
  const bytes=readFileSync(path)
  assert.equal(bytes.length,info.size,'File changed during check')
  assert.equal(sha(bytes),hash,'SHA-256 mismatch')
  return bytes
}

function checkedJSON(root,pin){
  assert(digest(pin),'Invalid evidence pin')
  return JSON.parse(checkedFile(root,pin+'.json',pin).toString('utf8'))
}

// This stage is reusable for inspecting a submitted packet. It does not grant
// permission to serve it. Never follow an artifact path supplied by an URL.
export function readPacket(root,pin){
  const manifest=checkedJSON(root,pin)
  assert.equal(manifest.status,'private-preview-approved','Unapproved release status')
  const {release,proofSha256,signerSha256}=manifest
  assert(isRelease(release),'Invalid release metadata or URL')
  assert(digest(signerSha256),'Missing signer pin')
  const proof=checkedJSON(root,proofSha256)
  assert.equal(proof.artifactSha256,release.sha256,'Evidence covers different bytes')
  assert.equal(proof.platform,release.platform,'Wrong evidence platform')
  assert.equal(proof.version,release.version,'Wrong evidence version')
  assert.match(proof.sourceRevision,/^[a-f0-9]{40}$/)
  assert(typeof proof.device==='string'&&proof.device.trim().length>0,'Missing tested device')
  for(const check of ['install','launch','offline','update','uninstall','restore','signature'])
    assert.equal(proof[check],'pass','Missing release check: '+check)
  const bytes=checkedFile(root,release.filename,release.sha256,release.bytes)
  return {release,bytes,signerSha256}
}

const run=(bin,args)=>execFileSync(bin,args,{encoding:'utf8',timeout:30000,maxBuffer:8*1024**2})
export function verifyPacket(root,pin){
  const {release,bytes,signerSha256}=readPacket(root,pin)
  const path=resolve(root,release.filename)
  if(release.platform==='android'){
    assert.equal(bytes.readUInt32LE(0),0x04034b50,'Invalid APK container')
    checkApkDigest(release.sha256)
    checkPackagedPrivacy(path,{release:true})
    const info=aapt('dump','badging',path)
    assert.equal(info.match(/^package: name='kz\.bagyt\.mobile' [^\n]*versionName='([^']+)'/m)?.[1],release.version,'APK identity mismatch')
    const cert=run(join(sdk,'build-tools/36.0.0/apksigner'),['verify','--print-certs',path])
    const signers=[...cert.matchAll(/^Signer #\d+ certificate SHA-256 digest: ([a-fA-F0-9]{64})$/gm)]
    assert.deepEqual(signers.map(m=>m[1].toLowerCase()),[signerSha256],'APK signer mismatch')
    assert.doesNotMatch(cert,/Android Debug/i)
    checkReleaseDex(execFileSync('unzip',['-p',path,'classes.dex'],{maxBuffer:32*1024**2}))
    assert(process.env.NDK_HOME,'NDK_HOME required for release ELF checks')
    const reader=join(process.env.NDK_HOME,'toolchains/llvm/prebuilt/linux-x86_64/bin/llvm-readelf')
    for(const name of nativeInventory(run('unzip',['-Z1',path]).split('\n'),'aarch64')){
      const input=execFileSync('unzip',['-p',path,name],{maxBuffer:96*1024**2})
      checkElf(execFileSync(reader,['-W','-h','-l','-'],{input,encoding:'utf8'}),'aarch64')
    }
    run(join(sdk,'build-tools/36.0.0/zipalign'),['-c','-P','16','4',path])
  }else{
    assert.equal(release.platform,'linux')
    assert.equal(bytes.subarray(0,8).toString(),'!<arch>\n','Not a Debian archive')
    const field=key=>run('dpkg-deb',['--field',path,key]).trim()
    assert.equal(field('Package'),'bagyt-desktop')
    assert.equal(field('Version'),release.version)
    assert.equal(field('Architecture'),'amd64')
    assert.match(run('dpkg-deb',['--contents',path]),/\.\/usr\/bin\/bagyt-desktop$/m)
    // The approval pins the exact public keyring. No ambient key trust or imports.
    const keyring=resolve(root,signerSha256+'.gpg')
    checkedFile(root,signerSha256+'.gpg',signerSha256)
    assert(lstatSync(path+'.sig').isFile(),'Missing detached package signature')
    run('gpgv',['--keyring',keyring,path+'.sig',path])
  }
  // Only the verified in-memory snapshot is served, never a later disk path.
  checkedFile(root,release.filename,release.sha256,release.bytes)
  return {release,bytes}
}

export function checkPublicDirectory(root){
  const children=readdirSync(root,{withFileTypes:true})
  for(const child of children){
    assert(!child.isSymbolicLink(),'Symlinks are not allowed in Site public assets')
    assert(!/^(?:downloads|releases)$/i.test(child.name)&&!isPackage(child.name),'Native artifacts are not public Site assets')
    if(child.isDirectory())checkPublicDirectory(join(root,child.name))
  }
}
const packages=['aab','apk','deb','rpm','appimage','ipa','dmg','pkg','exe','msi','msix',
  'zip','7z','tar','tgz','tar.xz','tar.gz','tar.zst','tar.bz2']
const isPackage=name=>packages.some(suffix=>name.toLowerCase().endsWith('.'+suffix))

export function siteReleaseGate(){
  let packets=[]
  return {
    name:'bagyt-site-release-gate',
    config(config,{command,mode,isPreview}){
      packets=[]
      checkPublicDirectory(join(here,'public'))
      if(mode==='private-releases'){
        assert.equal(command,'serve','Never bundle a private release')
        assert(!isPreview,'No package distribution via static preview')
        assert.equal(config.server?.host,'127.0.0.1','Use the approved loopback host')
        assert.equal(config.server?.port,4180,'Use the approved port')
        assert.equal(config.server?.strictPort,true,'Require a fixed address')
        assert(reviewedPins.length>0,'No approved private packages')
        packets=reviewedPins.map(pin=>verifyPacket(directory,pin))
      }
      const catalogue=privateCatalogue(packets.map(p=>p.release),origin,origin)
      assert.equal(catalogue.length,packets.length,'Invalid or duplicate private release')
      // Must precede Vite's fsDenyGlob compilation. Preserve the Vite defaults.
      const deny=['.env','.env.*','*.{crt,pem}','**/.git/**','**/.cache/site-releases/**','**/*.{'+packages.join(',')+'}']
      return {server:{fs:{deny}},define:{
        __BAGYT_PRIVATE_RELEASES__:JSON.stringify(catalogue),
        __BAGYT_RELEASE_ORIGIN__:JSON.stringify(packets.length?origin:''),
      }}
    },
    configResolved(config){
      assert(config.server.fs.strict&&config.fsDenyGlob(join(directory,'proof.json')),'Private release directory must not be served')
      assert(config.fsDenyGlob(join(here,'../mobile/debug.apk')),'Workspace artifacts must not be served')
    },
    configureServer(server){
      server.middlewares.use((req,res,next)=>{
        if(!req.url?.startsWith('/downloads/')||/^\/downloads\/(?:index\.html)?(?:\?|$)/.test(req.url))return next()
        const packet=packets.find(p=>p.release.url===req.url)
        if(!packet||req.headers.host!==host||req.socket.remoteAddress!=='127.0.0.1'||
          !['GET','HEAD'].includes(req.method)||(req.headers.origin&&req.headers.origin!==origin)||
          ![undefined,'none','same-origin'].includes(req.headers['sec-fetch-site'])){
          res.writeHead(404);res.end();return
        }
        res.writeHead(200,{
          'Content-Type':'application/octet-stream','Content-Length':packet.bytes.length,
          'Content-Disposition':'attachment; filename="'+packet.release.filename+'"',
          'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'
        })
        res.end(req.method==='HEAD'?undefined:packet.bytes)
      })
    },
    generateBundle(_,bundle){
      assert(!Object.keys(bundle).some(isPackage),'Native artifacts must not enter the Site build')
    },
  }
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [, ,root,pin]=process.argv
  if(!root||!pin||process.argv.length!==4)throw new Error('Usage: node apps/site/release-check.mjs <directory> <manifest-sha256>')
  const {release}=verifyPacket(resolve(root),pin)
  console.log(release.filename,release.bytes,release.sha256,'Local check only. Not published.')
}
