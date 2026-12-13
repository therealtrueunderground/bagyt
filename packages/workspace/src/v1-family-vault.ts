/** Local, one-snapshot capability. No account, transport or project-store access.
 * A random AES key goes only to the sharer. Its digest indexes one ciphertext;
 * a separate opaque owner slot supports revocation without knowing the key. */
const DAY = 86_400_000
const LIMIT = 4 * 1024 * 1024
const BUCKET = 'grants'
const encoder = new TextEncoder()
const fail = () => new Error('Snapshot unavailable')
const hex = (bytes: Uint8Array) => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
const digest = async (bytes: Uint8Array<ArrayBuffer>) =>
  hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)))
const ownerSlot = (project: string) => digest(encoder.encode('bagyt:owner:1:' + project))

export type Grant = { owner: string; id: string; expires: number }
type Envelope = Grant & { iv: Uint8Array<ArrayBuffer>; ciphertext: ArrayBuffer }

function valid(record: Grant, now: number) {
  return Number.isSafeInteger(record.expires) && record.expires > now && record.expires <= now + DAY
}
function algorithm({owner,id,expires,iv}: Envelope) {
  return { name: 'AES-GCM', iv, additionalData: encoder.encode(JSON.stringify(['bagyt:png:1',owner,id,expires])) }
}
function checkPng(data: ArrayBuffer) {
  const bytes = new Uint8Array(data)
  if (data.byteLength < 33 || data.byteLength > LIMIT ||
      ![137,80,78,71,13,10,26,10].every((byte, i) => byte === bytes[i])) throw fail()
  const header = new DataView(data)
  const w = header.getUint32(16), h = header.getUint32(20)
  if (header.getUint32(8) !== 13 || header.getUint32(12) !== 0x49484452 ||
      !w || !h || w > 2048 || h > 2048) throw fail()
}

export async function captureCanvas(canvas: HTMLCanvasElement, downsample=false): Promise<Blob> {
  if (!canvas.isConnected || !canvas.getClientRects().length ||
      !canvas.width || !canvas.height || canvas.width > 8192 || canvas.height > 8192) throw fail()
  const ctx = canvas.getContext('2d')
  if (!ctx || ctx.isContextLost?.()) throw fail()
  let frame=canvas
  const edge=Math.max(canvas.width,canvas.height)
  if(edge>2048){
    if(!downsample)throw fail()
    frame=canvas.ownerDocument.createElement('canvas')
    frame.width=Math.max(1,Math.round(canvas.width*2048/edge))
    frame.height=Math.max(1,Math.round(canvas.height*2048/edge))
    const target=frame.getContext('2d');if(!target)throw fail()
    target.imageSmoothingQuality='high'
    target.drawImage(canvas,0,0,frame.width,frame.height)
  }
  const png = await new Promise<Blob>((resolve, reject) => {
    const timer = setTimeout(()=>reject(fail()),5000)
    try {
      frame.toBlob(blob => {
        clearTimeout(timer)
        if (blob?.type === 'image/png') resolve(blob)
        else reject(fail())
      }, 'image/png')
    } catch { clearTimeout(timer); reject(fail()) }
  })
  if (png.size > LIMIT) throw fail()
  checkPng(await png.arrayBuffer())
  return png
}

export async function sealPng(project: string, png: Blob, now: number) {
  if (!project || png.type !== 'image/png' || png.size > LIMIT) throw fail()
  const data = await png.arrayBuffer()
  checkPng(data)
  const secret = crypto.getRandomValues(new Uint8Array(16))
  const key = await crypto.subtle.importKey('raw',secret,'AES-GCM',false,['encrypt'])
  const record: Envelope = {
    owner: await ownerSlot(project), id: await digest(secret), expires: now + DAY,
    iv: crypto.getRandomValues(new Uint8Array(12)), ciphertext: new ArrayBuffer(0)
  }
  record.ciphertext = await crypto.subtle.encrypt(algorithm(record),key,data)
  const code = hex(secret).toUpperCase().match(/.{4}/g)!.join('-')
  secret.fill(0)
  return {record,code}
}

function decode(code: string) {
  const plain = code.replace(/[ -]/g,'')
  if (!/^[a-f0-9]{32}$/i.test(plain)) throw fail()
  return Uint8Array.from(plain.match(/../g)!, pair => parseInt(pair,16))
}

export async function unsealPng(record: Envelope, code: string, now: number) {
  const secret = decode(code)
  if (!valid(record,now) || record.id !== await digest(secret) ||
      record.iv.length !== 12 || record.ciphertext.byteLength > LIMIT + 16) throw fail()
  const key = await crypto.subtle.importKey('raw',secret,'AES-GCM',false,['decrypt'])
  secret.fill(0)
  const data = await crypto.subtle.decrypt(algorithm(record),key,record.ciphertext)
  checkPng(data)
  return new Blob([data],{type:'image/png'})
}

// Resolve only on commit. An open request cannot be cancelled: a late success
// must close the connection, never run a deferred share after a timeout.
type Job<T> = (store: IDBObjectStore, finish: (value:T) => void) => void
function transaction<T>(write: boolean, run: Job<T>): Promise<T> {
  return new Promise((resolve,reject) => {
    const request = indexedDB.open('bagyt:family:1',1)
    let tx: IDBTransaction | undefined
    let done = false
    const stop = () => {
      if (done) return
      done = true
      clearTimeout(timer)
      try { tx?.abort() } catch { /* already settled */ }
      reject(fail())
    }
    const timer = setTimeout(stop,5000)
    request.onblocked = request.onerror = stop
    request.onupgradeneeded = () => {
      if (done) { request.transaction?.abort(); return }
      const store = request.result.createObjectStore(BUCKET,{keyPath:'owner'})
      store.createIndex('id','id',{unique:true})
      store.createIndex('expires','expires')
    }
    request.onsuccess = () => {
      const db = request.result
      if (done) { db.close(); return }
      let result: T
      try {
        tx = db.transaction(BUCKET,write ? 'readwrite' : 'readonly')
        tx.onabort = stop
        tx.oncomplete = () => {
          if (done) return
          done = true
          clearTimeout(timer)
          resolve(result)
        }
        run(tx.objectStore(BUCKET), value => { result = value })
      } catch { stop() }
      finally { db.close() }
    }
  })
}

const summary = ({owner,id,expires}: Grant): Grant => ({owner,id,expires})

export async function currentGrant(project: string): Promise<Grant | null> {
  const owner = await ownerSlot(project)
  return transaction(true,(store,finish) => {
    // Purge expired snapshots opportunistically, including other closed works.
    const expired = store.index('expires').openKeyCursor(IDBKeyRange.upperBound(Date.now()))
    expired.onsuccess = () => {
      const cursor = expired.result
      if (cursor) { store.delete(cursor.primaryKey); cursor.continue(); return }
      const read = store.get(owner)
      read.onsuccess = () => {
        if (read.result && !Number.isSafeInteger(read.result.expires)) {
          store.transaction.abort()
          return
        }
        finish(read.result ? summary(read.result) : null)
      }
    }
  })
}

export async function sharePng(project: string, png: Blob) {
  const {record,code} = await sealPng(project,png,Date.now())
  // Never overwrite another tab's grant. The owner must explicitly revoke it first.
  await transaction<void>(true,store => { store.add(record) })
  return {grant:summary(record),code}
}

export function revokeGrant(grant: Grant): Promise<boolean> {
  return transaction(true,(store,finish) => {
    const read = store.get(grant.owner)
    read.onsuccess = () => {
      const matches = read.result?.id === grant.id
      if (matches) store.delete(grant.owner)
      finish(matches)
    }
  })
}

export function stillGranted(grant: Grant): Promise<boolean> {
  return transaction(false,(store,finish) => {
    const read = store.index('id').getKey(grant.id)
    read.onsuccess = () => finish(read.result === grant.owner && valid(grant,Date.now()))
  })
}

export async function openPng(code: string) {
  const id = await digest(decode(code))
  const record = await transaction<Envelope | undefined>(false,(store,finish) => {
    const read = store.index('id').get(id)
    read.onsuccess = () => finish(read.result)
  })
  if (!record) throw fail()
  const png = await unsealPng(record,code,Date.now())
  if (!await stillGranted(record)) throw fail()
  return {grant:summary(record),png}
}
