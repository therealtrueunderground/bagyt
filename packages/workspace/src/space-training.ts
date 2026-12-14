import type {Design} from './space-engineering.ts'
import type {Flight,Telemetry} from './space-physics.ts'

export const ORBIT_LESSON_TARGET=150_000
export const ORBIT_LESSON_TURN=71_000
export const ORBIT_LESSON_HEADING=94
export type OrbitLessonStep='ready'|'climb'|'turn'|'accelerate'|'cut'|'coast'|'retry'
const parts=['command','tank','engine'] as const

export function orbitLessonBuild(design:Design) {
  const sorted=[...design.parts].sort((a,b)=>a.y-b.y)
  if(sorted.length>parts.length||sorted.some((p,i)=>p.kind!==parts[i]||p.y!==i||
    p.x!==0||p.z!==0||p.kind==='tank'&&p.fill!==undefined&&p.fill!==1))return 'other'
  return parts[sorted.length]??'ready'
}

// This is an advisory plan for the named classroom craft, not a universal
// pitch program. Physical measurements select hints; only a learner commands
// the engine and steering. A checkpoint may stop the clock, never move a craft.
export const orbitLessonHeading=(f:Flight)=>180/Math.PI*Math.atan2(f.nose.x,f.nose.y)
export function orbitLessonStep(frame:Flight,data:Telemetry,armed:boolean):OrbitLessonStep {
  if(frame.body!=='earth'||frame.status==='crashed'||frame.status==='landed')return 'retry'
  if(frame.status==='pad')return 'ready'
  if(data.orbit&&data.periapsis>=ORBIT_LESSON_TARGET)return armed||data.thrust>0?'cut':'coast'
  if(frame.fuel<=0)return 'retry'
  if(data.altitude<ORBIT_LESSON_TURN&&orbitLessonHeading(frame)<30)return 'climb'
  if(orbitLessonHeading(frame)<ORBIT_LESSON_HEADING)return 'turn'
  return 'accelerate'
}
export function lessonCheckpoint(previous:OrbitLessonStep|undefined,next:OrbitLessonStep) {
  return previous!==next&&(next==='turn'||next==='accelerate'||next==='cut')
}
