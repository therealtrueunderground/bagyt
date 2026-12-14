import type {Flight,telemetry} from './space-physics.ts'

type Reading=Pick<ReturnType<typeof telemetry>,'pitch'|'speed'|'verticalSpeed'|'horizontalSpeed'|'velocity'>

// The near view follows the local surface. Use the same gravity centre as
// telemetry, including Moon-relative velocity, not the raw geocentric vector.
export function attitudeAngles(frame:Pick<Flight,'nose'>,reading:Reading){
  const {pitch,velocity:v,speed,verticalSpeed,horizontalSpeed}=reading
  const nose=90-pitch
  if(speed<1e-6)return {nose,track:null,error:null}
  const n=frame.nose
  const cosine=(n.x*v.x+n.y*v.y+n.z*v.z)/speed
  return {
    nose,
    track:Math.atan2(verticalSpeed,horizontalSpeed)*180/Math.PI,
    error:Math.acos(Math.max(-1,Math.min(1,cosine)))*180/Math.PI,
  }
}
