import type { LightDistance } from '@bagyt/journeys/light-launch'

// Distances are in cm. Screen coordinates start at top left; z is measured
// from the point light towards the screen. Cutouts stay parallel to it.
export const screen = {width:160, height:90, z:120} as const
export const limits = {near:24, far:114, minWidth:8, maxWidth:46, count:10, note:480} as const
export const shapes = ['circle','boat','pine','peak','house','star'] as const
export const palettes = ['amber','lagoon','iris'] as const
export type Shape = typeof shapes[number]
export type Point = {x:number; y:number}
export type Cutout = Point & {shape:Shape; width:number; z:number}
export type Scene = {lamp:Point; palette:typeof palettes[number]; pieces:Cutout[]}
export type LightArtifact = {v:1; scene:Scene; before:Scene|null; note:string}

export function emptyLight():LightArtifact {
  return {v:1, note:'', before:null, scene:{palette:'amber',lamp:{x:80,y:45},pieces:[]}}
}

// Only the last stencil moves in the Atlas. The studio selects it on entry.
export function lightProbe(distance: LightDistance = 60):LightArtifact {
  const work=emptyLight()
  work.scene.pieces=[
    {shape:'peak',x:29,y:64,width:44,z:84},
    {shape:'peak',x:124,y:65,width:42,z:80},
    {shape:'boat',x:80,y:45,width:16,z:distance}
  ]
  return work
}

export function firstLight():LightArtifact {
  return {v:1, note:'', before:null, scene:{
    palette:'amber', lamp:{x:80,y:45},
    pieces:[
      {shape:'peak', x:42, y:59, width:44, z:72},
      {shape:'peak', x:117, y:62, width:42, z:77},
      {shape:'pine', x:54, y:56, width:15, z:53},
      {shape:'star', x:101, y:27, width:8, z:95},
      {shape:'boat', x:82, y:54, width:22, z:72}
    ]
  }}
}

export function project(lamp:Point, piece:Cutout) {
  const scale=screen.z/piece.z
  return {x:lamp.x+(piece.x-lamp.x)*scale, y:lamp.y+(piece.y-lamp.y)*scale,
    width:piece.width*scale, scale}
}

// A square contains each stencil, but its corners may be empty. Report a
// certain miss only when even the enclosing square has no screen overlap.
export function extent({x,y,width}:Point & {width:number}):'outside'|'edge'|'inside' {
  // A true nonzero edge distance is at least 1/114 cm on our integer
  // controls. Suppress only floating-point noise at exact tangencies.
  const r=width/2, eps=1e-9
  if(x+r<=eps || x-r>=screen.width-eps || y+r<=eps || y-r>=screen.height-eps)return 'outside'
  return x-r < -eps || x+r>screen.width+eps || y-r < -eps || y+r>screen.height+eps?'edge':'inside'
}

// Invert the same ray for dragging. Snap to the physical cm grid only once,
// never feed rounded screen coordinates back into the next movement.
export function place(lamp:Point, z:number, target:Point):Point {
  const snap=(value:number,max:number)=>Math.max(0,Math.min(max,Math.round(value)))
  return {x:snap(lamp.x+(target.x-lamp.x)*z/screen.z,screen.width),
    y:snap(lamp.y+(target.y-lamp.y)*z/screen.z,screen.height)}
}

function keys(value:unknown, names:string[]):value is Record<string,unknown> {
  return !!value && typeof value==='object' && !Array.isArray(value)
    && Object.keys(value).length===names.length && names.every(key=>Object.hasOwn(value,key))
}
function integer(value:unknown, min:number, max:number) {
  return typeof value==='number' && Number.isInteger(value) && value>=min && value<=max
}
function point(value:Record<string,unknown>) {
  return integer(value.x,0,screen.width) && integer(value.y,0,screen.height)
}
function validScene(scene:unknown) {
  if(!keys(scene,['lamp','palette','pieces']) || !keys(scene.lamp,['x','y']) || !point(scene.lamp)
    || !palettes.some(p=>p===scene.palette) || !Array.isArray(scene.pieces)
    || scene.pieces.length>limits.count) return false
  for(const p of scene.pieces) {
    if(!keys(p,['x','y','z','shape','width']) || !point(p) || !shapes.some(s=>s===p.shape)
      || !integer(p.z,limits.near,limits.far) || !integer(p.width,limits.minWidth,limits.maxWidth)) return false
  }
  return true
}
export function lightDraft(value:unknown):value is LightArtifact {
  if(!value || typeof value!=='object' || Array.isArray(value) || !('note' in value))return false
  // An invalid paste remains editable, but the clean record still requires validateLightArtifact.
  return typeof value.note==='string' && value.note.length<=limits.note && validateLightArtifact({...value,note:''})
}

// An unfamiliar field may belong to a more capable client. Never strip it.
export function validateLightArtifact(value:unknown):value is LightArtifact {
  return keys(value,['v','scene','before','note']) && value.v===1
    && validScene(value.scene) && (value.before===null || validScene(value.before))
    && typeof value.note==='string' && value.note.length<=limits.note
    && !/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\uD800-\uDFFF]/u.test(value.note)
}
