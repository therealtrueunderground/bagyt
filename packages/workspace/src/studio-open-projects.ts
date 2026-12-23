/** Projects kept open as tabs of the Studio window. Only local slot names are stored, never titles. */
const key='bagyt.studio-open.v1',limit=8
const valid=(slot:unknown):slot is string=>typeof slot==='string'&&/^[\w:.-]{1,96}$/.test(slot)
export function readOpenProjects():string[]{
 try{
  const raw=localStorage.getItem(key)
  if(!raw||raw.length>1024)return []
  const saved:unknown=JSON.parse(raw)
  return Array.isArray(saved)?[...new Set(saved.filter(valid))].slice(0,limit):[]
 }catch{return []}
}
export function storeOpenProjects(slots:readonly string[]){
 try{localStorage.setItem(key,JSON.stringify(slots))}catch{ /* The tabs still work until the window closes. */ }
}
/** A tab keeps its place. A new one goes last, and beyond the limit the first one gives way. */
export function withOpenProject(open:readonly string[],slot:string):readonly string[]{
 return open.includes(slot)?open:[...open,slot].slice(-limit)
}
/** Where to go when a tab is closed: the next one, or the previous one at the end of the row. */
export function neighbourProject(open:readonly string[],slot:string):string|undefined{
 const at=open.indexOf(slot)
 return at<0?undefined:open[at+1]??open[at-1]
}
