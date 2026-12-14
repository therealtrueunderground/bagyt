import {PART_LIMIT,addPart,isDesign,removeParts,sockets,socketPosition,type Design,type Kind,type Part,type Slot} from './space-engineering.ts'

export type Placement={slot:Slot;point:Slot;row:number}
export const axis=(p:Slot)=>!p.x&&!p.z
const same=(a:Slot,b:Slot)=>a.x===b.x&&a.y===b.y&&a.z===b.z
function mirror({x,y,z}:Slot,symmetry:number):Slot[]{
  if(axis({x,y,z})||symmetry===1)return [{x,y,z}]
  const pair=[{x,y,z},{x:-x,y,z:-z}]
  return symmetry===4?[...pair,{x:z,y,z:-x},{x:-z,y,z:x}]:pair
}

// Insertion addresses belong to the reduced stack. Show the sockets on the
// current, unedited model, accounting for the position of the part being moved.
export function placements(d:Design,kind:Kind,symmetry:number,move?:Part){
  const base=move?removeParts(d,[move.id]):d
  const carry=move&&axis(move)&&d.parts.some(p=>p.y===move.y&&!axis(p))
  const options=sockets(base,kind)
  const result:Placement[]=[]
  for(const slot of options){
    if(move&&same(move,slot)||carry&&!axis(slot))continue
    if(!move&&symmetry>1&&!axis(slot)){
      if(d.parts.length+symmetry>PART_LIMIT||!mirror(slot,symmetry).every(t=>options.some(o=>same(o,t))))continue
    }
    const row=slot.y+Number(!!move&&axis(move)&&slot.y>=move.y)
    result.push({slot,point:socketPosition(d,kind,{...slot,y:row}),row})
  }
  return result
}

export function insert(d:Design,kind:Kind,where:Slot,symmetry:number){
  let next=d
  for(const {x,y,z} of mirror(where,symmetry)){
    const added=addPart(next,kind,x,y,z)
    if(next===added)return d
    next=added
  }
  return next
}
export function movePart(d:Design,part:Part,where:Slot){
  if(same(part,where))return d
  const base=removeParts(d,[part.id])
  const rest=axis(where)?base.parts.map(p=>p.y>=where.y?{...p,y:p.y+1}:p):base.parts
  const children=axis(part)?d.parts.filter(p=>!axis(p)&&p.y===part.y):[]
  if(children.length&&!axis(where))return d
  const next={parts:[...rest,{...part,...where},...children.map(p=>({...p,y:where.y}))]}
  return isDesign(next)?next:d
}
export function replacePart(d:Design,part:Part,kind:Kind){
  if(kind===part.kind)return d
  const {id,x,y,z,rotation}=part
  const replacement:Part={kind,id,x,y,z,rotation}
  if(kind==='tank')replacement.fill=1
  if(kind==='payload')replacement.payload=500
  const next={parts:d.parts.map(p=>p.id===part.id?replacement:p)}
  return isDesign(next)?next:d
}
export function duplicate(d:Design,ids:string[]){
  const originals=d.parts.filter(p=>ids.includes(p.id)).sort((a,b)=>a.y-b.y||Number(axis(b))-Number(axis(a)))
  // A selection is copied as one block. Interleaving old and new separators
  // would silently rearrange the user's stage boundaries.
  const newRows=new Map<number,number>()
  let insertion=Math.max(-1,...originals.filter(axis).map(p=>p.y))+1
  let next=d
  for(const part of originals){
    const host=axis(part)?undefined:d.parts.find(p=>axis(p)&&p.y===part.y)
    const hostRow=host?next.parts.find(p=>p.id===host.id)?.y:undefined
    const where=axis(part)?{x:0,y:insertion++,z:0}:newRows.has(part.y)?
      {x:part.x,y:newRows.get(part.y)!,z:part.z}:sockets(next,part.kind).find(p=>!axis(p)&&p.y===hostRow)
    if(!where)return d
    const added=addPart(next,part.kind,where.x,where.y,where.z)
    if(next===added)return d
    if(axis(part))newRows.set(part.y,where.y)
    const copy=added.parts.at(-1)!
    next={parts:[...added.parts.slice(0,-1),{...part,...where,id:copy.id}]}
  }
  return next
}
