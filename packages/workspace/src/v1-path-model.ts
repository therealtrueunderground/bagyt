// This device-local guest record is not a project, account field or family
// snapshot. Older v1 records have no noteRevision; the first edit advances 0→1.
export type PathState={v:1;pins:string[];note:string;noteRevision?:number}
export type PathNote={text:string;revision:number}
const pathKey='bagyt-private-path-v1'
const validSlot=/^[a-zA-Z0-9:_-]{1,100}$/
const validText=(text:unknown):text is string=>typeof text==='string'&&text.length<=800
const validRevision=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0

export function isPathNote(value:unknown):value is PathNote {
  if (!value||typeof value!=='object'||Array.isArray(value)) return false
  const field=value as Partial<PathNote>
  return Object.keys(field).length===2 && Object.hasOwn(field,'text') && Object.hasOwn(field,'revision') &&
    validText(field.text) && validRevision(field.revision)
}

function supported(value:unknown):value is PathState {
  const p=value as Partial<PathState>|null
  return p?.v===1 && Array.isArray(p.pins) && p.pins.length<=64 &&
    p.pins.every(id=>typeof id==='string'&&validSlot.test(id)) && validText(p.note) &&
    Object.keys(p).every(k=>['v','pins','note','noteRevision'].includes(k)) &&
    (!Object.hasOwn(p,'noteRevision')||validRevision(p.noteRevision))
}

export function readPath():PathState|null {
  try {
    const raw=localStorage.getItem(pathKey)
    if (raw===null) return {v:1,pins:[],note:''}
    // Includes the worst case of JSON-escaped text + 64 full slot IDs.
    if (raw.length>16384) return null
    const value:unknown=JSON.parse(raw)
    if (!supported(value)) return null
    return {...value,pins:[...new Set(value.pins)]}
  } catch {return null}
}

export const pathNote=(state:PathState):PathNote=>({text:state.note,revision:state.noteRevision??0})

export function changePathNote(current:PathState,text:string,base:PathNote):PathState|null {
  if (!validText(text)||!isPathNote(base)||base.text!==current.note||
    base.revision!==(current.noteRevision??0)||!validRevision(base.revision+1)) return null
  return {...current,note:text,noteRevision:base.revision+1}
}

// Best-effort two-tab check, not an atomic cross-process transaction. A pin
// change does not invalidate a draft, but never replace concurrent pin edits.
export function writePath(next:PathState,expected:PathState):boolean {
  if (!supported(next)||!supported(expected)) return false
  const changed=next.note!==expected.note
  if ((next.noteRevision??0)!==(expected.noteRevision??0)+(changed?1:0)) return false
  try {
    const raw=JSON.stringify(next)
    if (JSON.stringify(readPath())!==JSON.stringify(expected)) return false
    localStorage.setItem(pathKey,raw)
    return localStorage.getItem(pathKey)===raw
  } catch {return false}
}
