/** Local declarations are not verified licences, and a source is never loaded
 * into a project. A re-open uses the geometry and material values it already owns. */
export const studioRights=['unverified','own','permission'] as const
export type AssetCredit=Readonly<{rights:typeof studioRights[number];author:string;source:string}>
export type MeshReceipt=Readonly<{format:'obj'|'gltf'|'glb';name:string;bytes:number;sha256?:string}>
export type SpatialAssetRecord=Readonly<{version:1;material?:AssetCredit;mesh?:AssetCredit;file?:MeshReceipt}>
const record=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype
const within=(v:unknown,max:number):v is string=>typeof v==='string'&&v.length<=max&&
 !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\uD800-\uDFFF]/u.test(v)
export const unknownAssetCredit:AssetCredit=Object.freeze({rights:'unverified',author:'',source:''})
export function checkSourceAddress(value:string){
 if(!value)return {status:'missing'} as const
 if(!within(value,320)||value.trim()!==value)return {status:'invalid'} as const
 try{
  const url=new URL(value)
  // Portable public citation, not a signed URL, a device path or network input.
  if(url.protocol==='https:'&&!url.username&&!url.password&&!url.search&&!url.hash&&
     /^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/i.test(url.hostname)&&!/(?:^|\.)localhost$|\.(?:local|internal|test)$/i.test(url.hostname))return {status:'unchecked',href:url.href} as const
 }catch{ /* Preserve the raw unusable citation without following it. */ }
 return {status:'invalid'} as const
}
export function isAssetCredit(v:unknown):v is AssetCredit{
 return record(v)&&Object.keys(v).length===3&&['rights','author','source'].every(k=>Object.hasOwn(v,k))&&studioRights.some(x=>x===v.rights)&&
  within(v.author,100)&&within(v.source,320)
}
function isMeshReceipt(v:unknown):v is MeshReceipt {
 return record(v)&&Object.keys(v).every(k=>['format','name','bytes','sha256'].includes(k))&&
  (v.format==='obj'||v.format==='gltf'||v.format==='glb')&&within(v.name,100)&&v.name.length>0&&!/[\\/]/.test(v.name)&&
  Number.isSafeInteger(v.bytes)&&typeof v.bytes==='number'&&v.bytes>=16&&v.bytes<=2_000_000&&
  (v.sha256===undefined||typeof v.sha256==='string'&&/^[0-9a-f]{64}$/.test(v.sha256))
}
export function isSpatialAssetRecord(v:unknown,mesh:boolean):v is SpatialAssetRecord{
 return record(v)&&Object.hasOwn(v,'version')&&Object.keys(v).every(k=>['version','material','mesh','file'].includes(k))&&v.version===1&&
  (v.material===undefined||isAssetCredit(v.material))&&(v.mesh===undefined||mesh&&isAssetCredit(v.mesh))&&
  (v.file===undefined||mesh&&isMeshReceipt(v.file))
}
export async function meshReceipt(name:string,format:MeshReceipt['format'],bytes:ArrayBuffer):Promise<MeshReceipt>{
 const label=(name.split(/[\\/]/).at(-1)??'').replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\uD800-\uDFFF]/gu,'').slice(0,98).trim()||'model.'+format
 let sha256:string|undefined
 try{if(globalThis.crypto?.subtle)sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('')}
 catch{ /* The format, size and geometry remain available without hashing. */ }
 return {format,name:label,bytes:bytes.byteLength,...sha256&&{sha256}}
}
