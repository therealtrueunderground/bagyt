import {earthModes, isEarthState, type EarthMode, type EarthState} from '@bagyt/journeys/earth-model'

// A camera is a private display preference, never a new Guide/launch format.
// Keep the anchor separate: turning the planet does not move the observation.
export type EarthCamera = Readonly<{lat:number;lon:number;zoom:number}>
export type EarthFrame = Readonly<{
  version:1; mode:EarthMode; latitude:number; longitude:number
  camera:EarthCamera; actualCrust:boolean; sunlight:boolean
}>

export function earthFrame({latitude,longitude,mode}:EarthState, previous?:EarthFrame):EarthFrame {
  const same = previous && previous.latitude===latitude && previous.longitude===longitude
  if (same && previous.mode===mode) return previous
  return {
    version:1, mode, latitude, longitude,
    camera:{
      lat:same?previous.camera.lat:latitude, lon:same?previous.camera.lon:longitude,
      zoom:mode==='atmosphere' && previous?.mode!==mode ? 1 : previous?.camera.zoom??1,
    },
    actualCrust:previous?.actualCrust??false, sunlight:previous?.sunlight??false,
  }
}

export const wrapLongitude=(deg:number)=>((deg+180)%360+360)%360-180
export const clamp=(x:number,min:number,max:number)=>Math.min(max,Math.max(min,x))
const maxZoom=(mode:EarthMode)=>mode==='atmosphere'?1.45:3.5
export const earthZoom=(mode:EarthMode,value:number)=>clamp(value,.8,maxZoom(mode))

const exact=(v:unknown,keys:string[])=>!!v && typeof v==='object' && !Array.isArray(v) &&
  Object.keys(v).length===keys.length && keys.every(k=>Object.hasOwn(v,k))
const coords=(lat:number,lon:number)=>Number.isFinite(lat)&&Math.abs(lat)<=90&&Number.isFinite(lon)&&Math.abs(lon)<=180

export function isEarthFrame(value:unknown):value is EarthFrame {
  if (!exact(value,['version','mode','latitude','longitude','camera','actualCrust','sunlight'])) return false
  const frame=value as EarthFrame
  const {camera}=frame
  return frame.version===1 && earthModes.includes(frame.mode) && coords(frame.latitude,frame.longitude) &&
    typeof frame.actualCrust==='boolean' && typeof frame.sunlight==='boolean' &&
    exact(camera,['lat','lon','zoom']) && coords(camera.lat,camera.lon) &&
    earthZoom(frame.mode,camera.zoom)===camera.zoom
}

type Span={x:number;y:number;distance:number}
const rad=Math.PI/180
// Midpoints in CSS px from the globe centre, positive y up. Recompute from
// the initial two contacts, so unequal pointer event rates and hitting a
// zoom limit don't accumulate drift. The camera stays north-up, without roll.
export function pinchCamera(mode:EarthMode, start:EarthCamera, radius:number, from:Span, to:Span):EarthCamera {
  if (radius<=0 || from.distance<5) return start
  const zoom=earthZoom(mode,start.zoom*to.distance/from.distance)
  const x=from.x/(radius*start.zoom), y=from.y/(radius*start.zoom)
  const u=to.x/(radius*zoom), v=to.y/(radius*zoom)
  // On a cut face or atmospheric ring a point is not on the reference
  // sphere. Zoom about the centre rather than inventing a surface position.
  if (mode==='interior'||mode==='atmosphere'||x*x+y*y>=1||u*u+v*v>=1) return {...start,zoom}
  const z=Math.sqrt(1-x*x-y*y), w=Math.sqrt(1-u*u-v*v)
  const a=start.lat*rad
  const north=y*Math.cos(a)+z*Math.sin(a), forward=z*Math.cos(a)-y*Math.sin(a)
  // Solve north = v cos(newLat) + w sin(newLat). A point very close to
  // a pole cannot be dragged arbitrarily far east without rolling the map.
  const sine=north/Math.hypot(v,w)
  if (Math.abs(sine)>1 || Math.abs(north)>1-1e-10) return {...start,zoom}
  const angle=Math.asin(sine)
  const lat=(forward<0?Math.sign(north)*Math.PI-angle:angle)-Math.atan2(v,w)
  if (Math.abs(lat)>Math.PI/2) return {...start,zoom}
  const change=Math.atan2(x,forward)-Math.atan2(u,w*Math.cos(lat)-v*Math.sin(lat))
  return {lat:lat/rad,lon:wrapLongitude(start.lon+change/rad),zoom}
}

export type EarthBookmark=Readonly<{version:1;state:EarthState;frame:EarthFrame}>
export type SavedView=Readonly<{key:string;raw:string;view:EarthBookmark}>
export const bookmarkPrefix='bagyt:guest:earth-view:v1:'

export function isEarthBookmark(value:unknown):value is EarthBookmark {
  if (!exact(value,['version','state','frame'])) return false
  const {version,state,frame}=value as EarthBookmark
  return version===1 && isEarthState(state) && isEarthFrame(frame) && earthFrame(state,frame)===frame
}

// Each explicit save gets an immutable key. Never overwrite a stale tab,
// a newer format or an unrelated draft; no pixels or derived results stored.
export function savedViews() {
  const entries:SavedView[]=[]
  let unsupported=false
  try {
    const storage=localStorage
    for (let i=0;i<storage.length;i++) {
      const key=storage.key(i)
      if (!key?.startsWith(bookmarkPrefix)) continue
      const raw=storage.getItem(key)
      if (raw===null) continue
      try {
        const view:unknown=raw.length<=1024 && JSON.parse(raw)
        if (isEarthBookmark(view)) entries.push({key,raw,view})
        else unsupported=true
      } catch { unsupported=true }
    }
  } catch { return {entries:[],status:'unavailable' as const} }
  return {entries:entries.sort((a,b)=>a.key.localeCompare(b.key)),status:unsupported?'unsupported' as const:'ready' as const}
}

export function saveView(view:EarthBookmark) {
  if (!isEarthBookmark(view)) return 'failed'
  const raw=JSON.stringify(view)
  try {
    const {entries,status}=savedViews()
    if (status==='unavailable') return 'failed'
    if (entries.some(entry=>entry.raw===raw)) return 'duplicate'
    if (entries.length>=8) return 'full'
    const key=bookmarkPrefix+crypto.randomUUID()
    if (localStorage.getItem(key)!==null) return 'failed'
    localStorage.setItem(key,raw)
    if (localStorage.getItem(key)===raw) return 'saved'
  } catch { /* Quota, denied access and uncertain commits are not success. */ }
  return 'failed'
}

export function forgetView({key,raw,view}:SavedView) {
  try {
    if (!key.startsWith(bookmarkPrefix)||!isEarthBookmark(view)||JSON.stringify(view)!==raw||
        localStorage.getItem(key)!==raw) return false
    localStorage.removeItem(key)
    return localStorage.getItem(key)===null
  } catch {return false}
}
