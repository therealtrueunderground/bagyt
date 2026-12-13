import {useEffect,useState} from 'react'

// Private shelf cache only. A pin freezes one visible working surface, not a
// document, family grant, or live view. Failure never blocks saving the work.
const slots = /^[a-zA-Z0-9:_-]{1,100}$/
const pending = new Map<string,Promise<boolean>>()
const limit = 64
const edge = 320

function validPng(bytes:unknown): bytes is ArrayBuffer {
  if (!(bytes instanceof ArrayBuffer) || bytes.byteLength<33 || bytes.byteLength>512*1024) return false
  const data = new DataView(bytes)
  const w = data.getUint32(16), h = data.getUint32(20)
  return data.getUint32(0)===0x89504e47 && data.getUint32(4)===0x0d0a1a0a &&
    data.getUint32(8)===13 && data.getUint32(12)===0x49484452 && w>0 && h>0 && w<=edge && h<=edge
}

type ThumbTool='light'|'guide'|'plan'
async function shrink(tool:ThumbTool):Promise<ArrayBuffer|null> {
  const candidates = document.querySelectorAll<HTMLCanvasElement>(tool==='plan'?'canvas[data-plan][data-plan-ready="true"]':'canvas[data-'+tool+'-canvas="live"]')
  const source = candidates.length===1 ? candidates[0] : null
  if (!source || !source.isConnected || !source.clientWidth || !source.clientHeight ||
      getComputedStyle(source).visibility!=='visible' || !source.width || !source.height) return null
  const live = source.getContext('2d')
  if (!live || live.isContextLost?.()) return null
  const scale = Math.min(1,edge/Math.max(source.width,source.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1,Math.round(source.width*scale))
  canvas.height = Math.max(1,Math.round(source.height*scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.imageSmoothingQuality='high'
  // Capture synchronously before the workspace can unmount or switch projects.
  ctx.drawImage(source,0,0,canvas.width,canvas.height)
  const blob = await new Promise<Blob|null>(resolve=>{
    const timer = setTimeout(()=>resolve(null),4000)
    try { canvas.toBlob(value=>{clearTimeout(timer);resolve(value)},'image/png') }
    catch { clearTimeout(timer);resolve(null) }
  })
  if (!blob || blob.type!=='image/png' || blob.size>512*1024) return null
  const bytes = await blob.arrayBuffer()
  return validPng(bytes) ? bytes : null
}

// Undefined = read. Null = remove. A write removes excess entries in the same
// transaction; the derived thumbnail cache must never touch the guest database.
function cache(slot:string,value?:ArrayBuffer|null):Promise<ArrayBuffer|null> {
  return new Promise((resolve,reject)=>{
    const open = indexedDB.open('bagyt:private-thumbnails:1',1)
    let tx:IDBTransaction|undefined, result:ArrayBuffer|null=null, done=false
    const fail = ()=>{
      if (done) return
      done=true
      clearTimeout(timer)
      try {tx?.abort()} catch { /* already settled */ }
      reject(new Error('Local preview unavailable'))
    }
    const timer = setTimeout(fail,4000)
    open.onblocked=open.onerror=fail
    open.onupgradeneeded=()=>{
      if (done) open.transaction?.abort()
      else open.result.createObjectStore('png')
    }
    open.onsuccess=()=>{
      const db = open.result
      if (done) {db.close();return}
      try {
        tx=db.transaction('png',value===undefined?'readonly':'readwrite')
        tx.onabort=fail
        tx.oncomplete=()=>{
          if (done) return
          done=true;clearTimeout(timer);resolve(result)
        }
        const store = tx.objectStore('png')
        if (value===undefined) {
          const read=store.get(slot)
          read.onsuccess=()=>{if(validPng(read.result))result=read.result}
        } else if (value===null) store.delete(slot)
        else {
          const keys=store.getAllKeys()
          keys.onsuccess=()=>{
            const others=keys.result.filter(key=>key!==slot)
            for (const key of others.slice(limit-1)) store.delete(key)
            store.put(value,slot)
          }
        }
      } catch {fail()}
      finally {db.close()}
    }
  })
}

// Queue on-pin and unpin for the same slot, including a slow PNG encoder.
function change(slot:string,image:Promise<ArrayBuffer|null>,remove:boolean) {
  const prior=pending.get(slot)
  const job = (async()=>{
    const png=await image
    await prior
    try { await cache(slot,png);return remove || png!==null }
    catch { return false }
  })()
  pending.set(slot,job)
  void job.then(()=>{if(pending.get(slot)===job)pending.delete(slot)})
  return job
}

export function storeV1Thumbnail(slot:string,tool:ThumbTool):Promise<boolean> {
  if (!slots.test(slot) || (tool!=='light' && tool!=='guide' && tool!=='plan')) return Promise.resolve(false)
  return change(slot,shrink(tool).catch(()=>null),false)
}

export function removeV1Thumbnail(slot:string):Promise<boolean> {
  if (!slots.test(slot)) return Promise.resolve(false)
  return change(slot,Promise.resolve(null),true)
}

export function V1Thumb({slot,lang}:{slot:string;lang:'ru'|'kk'}) {
  const [picture,setPicture]=useState<{slot:string;url:string}|null>(null)
  useEffect(()=>{
    if (!slots.test(slot)) return
    let alive=true, url=''
    void (async()=>{
      try {
        await pending.get(slot)
        const bytes=await cache(slot)
        if (!alive || !bytes) return
        url=URL.createObjectURL(new Blob([bytes],{type:'image/png'}))
        setPicture({slot,url})
      } catch { /* no fabricated image if storage or decoding fails */ }
    })()
    return ()=>{alive=false;if(url)URL.revokeObjectURL(url)}
  },[slot])
  return picture?.slot===slot ? <img data-v1-thumb="" width={112} src={picture.url}
    alt={lang==='ru'?'Снимок при добавлении в «Мой путь»':'«Менің жолым» бөліміне қосқан кездегі сурет'}
    onError={()=>setPicture(null)}/> : null
}
