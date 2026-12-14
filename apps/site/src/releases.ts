import {isLoopback} from './links.ts'

export type ReleasePlatform='linux'|'android'|'windows'|'macos'|'ios'
type Both<T>={ru:T;kk:T}
export type Release={
  platform:ReleasePlatform
  version:string
  date:string
  filename:string
  url:string
  bytes:number
  sha256:string
  requirements:Both<string>
  install:Both<string>
  changes:Both<string[]>
}

// Only package formats for which the host has implemented independent checks.
// The UI still lists other platforms with no download action.
export function releaseFilename(platform:ReleasePlatform,version:string) {
  if(!/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(version))return
  if(platform==='android')return 'bagyt-mobile-'+version+'-arm64.apk'
  if(platform==='linux')return 'bagyt-studio-'+version+'-amd64.deb'
}

function fields(x:unknown,names:string[]):x is Record<string,unknown>{
  return !!x&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype&&
    Object.keys(x).length===names.length&&names.every(k=>Object.hasOwn(x,k))
}
function phrase(s:unknown) {
  return typeof s==='string'&&s.length<=1000&&s.trim().length>0&&!/[\u0000-\u001f\u007f]/u.test(s)
}
function bilingual(value:unknown,valid:(x:unknown)=>boolean) {
  return fields(value,['ru','kk'])&&valid(value.ru)&&valid(value.kk)
}
export function isRelease(x:unknown):x is Release {
  if(!fields(x,['platform','version','date','filename','url','bytes','sha256','requirements','install','changes']))return false
  if(typeof x.version!=='string'||typeof x.date!=='string'||!/^20\d\d-\d\d-\d\d$/.test(x.date))return false
  const time=Date.parse(x.date)
  if(!Number.isFinite(time)||new Date(time).toISOString().slice(0,10)!==x.date||time>Date.now())return false
  const file=releaseFilename(x.platform as ReleasePlatform,x.version)
  return !!file&&x.filename===file&&x.url==='/downloads/'+file&&
    typeof x.bytes==='number'&&Number.isSafeInteger(x.bytes)&&x.bytes>0&&x.bytes<=512*1024**2&&
    typeof x.sha256==='string'&&/^[0-9a-f]{64}$/.test(x.sha256)&&
    bilingual(x.requirements,phrase)&&bilingual(x.install,phrase)&&
    bilingual(x.changes,v=>Array.isArray(v)&&v.length>0&&v.length<=40&&Array.from(v).every(phrase))
}

// Vite replaces these only in a deliberately enabled, loopback-only server.
// Never trust a query, browser global, runtime JSON fetch or user-agent alone.
declare const __BAGYT_PRIVATE_RELEASES__:unknown
declare const __BAGYT_RELEASE_ORIGIN__:string
export function privateCatalogue(input:unknown,approvedOrigin:string,actualOrigin:string):readonly Release[]{
  let origin:URL
  try{origin=new URL(actualOrigin)}catch{return []}
  if(origin.origin!==actualOrigin||approvedOrigin!==actualOrigin||!isLoopback(origin.hostname)||
    !['http:','https:'].includes(origin.protocol)||!Array.isArray(input)||input.length>2||!Array.from(input).every(isRelease)||
    new Set(input.map(r=>r.platform)).size!==input.length)return []
  return input
}
export const releases:readonly Release[]=privateCatalogue(
  typeof __BAGYT_PRIVATE_RELEASES__==='undefined'?[]:__BAGYT_PRIVATE_RELEASES__,
  typeof __BAGYT_RELEASE_ORIGIN__==='undefined'?'':__BAGYT_RELEASE_ORIGIN__,
  typeof location==='undefined'?'':location.origin)
export function releaseFor(platform:ReleasePlatform,origin:string):Release|undefined {
  if(typeof location==='undefined'||origin!==location.origin)return
  return releases.find(r=>r.platform===platform)
}
